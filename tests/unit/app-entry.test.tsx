import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { User } from "firebase/auth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SoftChallengeApp from "@/components/soft-challenge-app";
import { LanguageProvider } from "@/components/language-provider";
import { createInitialState } from "@/lib/soft-challenge";
import { createCloudRecords, type CloudSnapshot } from "@/lib/cloud-sync";

const firebase = vi.hoisted(() => ({
  subscribe: vi.fn(),
  popup: vi.fn(),
  load: vi.fn(),
  listen: vi.fn(),
  write: vi.fn(),
  create: vi.fn()
}));

vi.mock("@/lib/firebase-config", () => ({
  isFirebaseConfigured: () => true,
  getFirebaseServices: () => ({ db: {} })
}));
vi.mock("@/lib/firebase-auth", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/firebase-auth")>(),
  subscribeToAuth: firebase.subscribe,
  signInWithGoogle: firebase.popup
}));
vi.mock("@/lib/cloud-sync", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/cloud-sync")>(),
  loadCloudSnapshot: firebase.load,
  subscribeToCloud: firebase.listen,
  writeCloudRecords: firebase.write,
  createCloudChallenge: firebase.create
}));

const user = { uid: "test-google-user", displayName: "Test User", email: null, photoURL: null } as User;
const accountEmpty: CloudSnapshot = { state: null, records: new Map(), fromCache: false, hasPendingWrites: false };
let session: (value: User | null) => void;
let container: HTMLDivElement;
let root: Root;

async function click(label: string) {
  const control = [...container.querySelectorAll("button")].find((item) => item.textContent?.trim() === label || item.textContent?.trim().startsWith(label));
  expect(control).toBeDefined();
  await act(async () => { control?.click(); });
}

async function render(state = createInitialState()) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => state })));
  await act(async () => { root.render(<LanguageProvider><SoftChallengeApp /></LanguageProvider>); });
}

function cloudChallenge() {
  const state = createInitialState();
  state.settings = { ...state.settings, active: true, startDate: "2026-01-01" };
  state.logs["2026-01-01"] = { notes: "Existing cloud journal" };
  return { ...accountEmpty, state, records: createCloudRecords(state, user.uid, "other-device") };
}

describe("new-device entry and cloud restore", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem("75-soft-language", "en");
    firebase.subscribe.mockReset().mockImplementation((callback) => {
      session = callback;
      return () => undefined;
    });
    firebase.popup.mockReset();
    firebase.load.mockReset();
    firebase.listen.mockReset().mockReturnValue(() => undefined);
    firebase.write.mockReset().mockResolvedValue(undefined);
    firebase.create.mockReset().mockResolvedValue(undefined);
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => { root.unmount(); });
    vi.unstubAllGlobals();
  });

  it.each(["clean", "incomplete", "stale guest marker"])("waits for Firebase and offers sign-in for a %s browser", async (scenario) => {
    const state = createInitialState();
    if (scenario === "incomplete") state.settings.waterTarget = 2;
    if (scenario === "stale guest marker") window.localStorage.setItem("75-soft-entry-mode", "guest");
    await render(state);
    expect(container.textContent).toContain("Loading");
    expect(container.textContent).not.toContain("Continue with Google");
    await act(async () => { session(null); });
    expect(container.textContent).toContain("Continue with Google");
    expect(container.querySelector("[data-testid=start-challenge]")).toBeNull();
    expect(firebase.write).not.toHaveBeenCalled();
  });

  it("preserves access to an existing guest challenge", async () => {
    window.localStorage.setItem("75-soft-entry-mode", "guest");
    await render(cloudChallenge().state);
    await act(async () => { session(null); });
    expect(container.querySelector(".overview-hero")).not.toBeNull();
    expect(firebase.load).not.toHaveBeenCalled();
  });

  it("keeps a visible path back from guest setup and shows actionable popup errors", async () => {
    firebase.popup.mockRejectedValue({ code: "auth/popup-blocked" });
    await render();
    await act(async () => { session(null); });
    await click("Continue without signing in");
    expect(container.querySelector("[data-testid=start-challenge]")).not.toBeNull();
    await click("Back to sign-in options");
    await click("Continue with Google");
    expect(container.querySelector("[role=alert]")?.textContent).toMatch(/block|pop-up/i);
    expect(container.querySelector("[data-testid=start-challenge]")).toBeNull();
  });

  it.each(["new sign-in", "restored authentication"])("opens the cloud challenge without upload on %s", async (scenario) => {
    firebase.load.mockResolvedValue(cloudChallenge());
    firebase.popup.mockImplementation(async () => { session(user); return user; });
    const incomplete = createInitialState();
    incomplete.settings.waterTarget = 2;
    await render(incomplete);
    if (scenario === "new sign-in") {
      await act(async () => { session(null); });
      await click("Continue with Google");
    } else {
      await act(async () => { session(user); });
    }
    expect(container.querySelector(".overview-hero")).not.toBeNull();
    expect(container.querySelector("[role=dialog]")).toBeNull();
    expect(container.querySelector("[data-testid=start-challenge]")).toBeNull();
    expect(firebase.write).not.toHaveBeenCalled();
    expect(firebase.create).not.toHaveBeenCalled();
  });

  it.each(["network rejection", "cache-only empty account"])("does not onboard or write after %s", async (scenario) => {
    if (scenario === "network rejection") firebase.load.mockRejectedValue(new Error("offline"));
    else firebase.load.mockResolvedValue({ ...accountEmpty, fromCache: true });
    await render();
    await act(async () => { session(user); });
    expect(container.querySelector("[role=alert]")).not.toBeNull();
    expect(container.querySelector("[data-testid=start-challenge]")).toBeNull();
    expect(firebase.write).not.toHaveBeenCalled();
    expect(firebase.create).not.toHaveBeenCalled();
  });

  it("only offers setup after confirmed absence, without uploading an empty state", async () => {
    firebase.load.mockResolvedValue(accountEmpty);
    await render();
    await act(async () => { session(user); });
    expect(container.querySelector("[data-testid=start-challenge]")).not.toBeNull();
    expect(firebase.write).not.toHaveBeenCalled();
    expect(firebase.create).not.toHaveBeenCalled();
  });

  it("uses the guarded create path and recovers if a challenge appeared after the initial read", async () => {
    firebase.load.mockResolvedValueOnce(accountEmpty).mockResolvedValueOnce(cloudChallenge());
    firebase.create.mockRejectedValueOnce(new Error("The cloud challenge changed during setup."));
    await render();
    await act(async () => { session(user); });
    const date = container.querySelector<HTMLInputElement>("[data-testid=onboarding-start-date]")!;
    if (!date.value) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(date, "2026-01-01");
        date.dispatchEvent(new Event("input", { bubbles: true }));
        date.dispatchEvent(new Event("change", { bubbles: true }));
      });
    }
    await click("Start challenge");
    expect(firebase.create).toHaveBeenCalledOnce();
    expect(firebase.write).not.toHaveBeenCalled();
    expect(container.querySelector("[role=alert]")).not.toBeNull();
    await click("Try again");
    expect(container.querySelector(".overview-hero")).not.toBeNull();
    expect(firebase.write).not.toHaveBeenCalled();
  });

  it("retains the explicit guest migration choice and does not upload before confirmation", async () => {
    window.localStorage.setItem("75-soft-entry-mode", "guest");
    const guest = cloudChallenge().state;
    guest.logs["2026-01-01"] = { notes: "Different guest journal" };
    firebase.load.mockResolvedValue(cloudChallenge());
    firebase.popup.mockImplementation(async () => { session(user); return user; });
    await render(guest);
    await act(async () => { session(null); });
    await click("Guest mode");
    await click("Sign in with Google");
    expect(container.querySelector("[role=dialog]")).not.toBeNull();
    expect(firebase.write).not.toHaveBeenCalled();
    await click("Keep cloud data");
    expect(container.querySelector(".overview-hero")).not.toBeNull();
    expect(firebase.write).not.toHaveBeenCalled();
  });
});

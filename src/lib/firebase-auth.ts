import { deleteUser, GoogleAuthProvider, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signOut as firebaseSignOut, type User } from "firebase/auth";
import { getFirebaseServices } from "./firebase-config";

export type AuthErrorKey =
  | "A Firebase nincs konfigurálva ezen a példányon."
  | "Nincs aktív Google-fiók."
  | "A bejelentkezési ablakot a böngésző blokkolta. Engedélyezd a felugró ablakokat, majd próbáld újra."
  | "A bejelentkezést megszakítottad."
  | "A böngésző korlátozza a bejelentkezéshez szükséges tárhelyet. Próbálkozz másik böngészőben vagy böngészőprofilban."
  | "A Google-bejelentkezéshez nincs hálózati kapcsolat. Ellenőrizd a kapcsolatot, majd próbáld újra."
  | "A Google-bejelentkezés ezen a címen nem engedélyezett. Nyisd meg az alkalmazás hivatalos oldalát."
  | "A Google-bejelentkezés nem sikerült. Próbáld újra később.";

export function subscribeToAuth(listener: (user: User | null) => void, onError: (error: unknown) => void): () => void {
  const services = getFirebaseServices();
  if (!services) {
    listener(null);
    return () => undefined;
  }
  return onAuthStateChanged(services.auth, listener, onError);
}

export async function signInWithGoogle(): Promise<User> {
  const services = getFirebaseServices();
  if (!services) throw new Error("firebase-not-configured");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const result = await signInWithPopup(services.auth, provider);
  return result.user;
}

export async function signOutFromGoogle(): Promise<void> {
  const services = getFirebaseServices();
  if (services) await firebaseSignOut(services.auth);
}

export async function deleteCurrentGoogleAccount(): Promise<void> {
  const services = getFirebaseServices();
  const user = services?.auth.currentUser;
  if (!services || !user) throw new Error("firebase-user-not-found");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  await reauthenticateWithPopup(user, provider);
  await deleteUser(user);
}

export function authErrorKey(error: unknown): AuthErrorKey {
  if (error instanceof Error && error.message === "firebase-not-configured") return "A Firebase nincs konfigurálva ezen a példányon.";
  if (error instanceof Error && error.message === "firebase-user-not-found") return "Nincs aktív Google-fiók.";
  const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
  if (code === "auth/popup-blocked") return "A bejelentkezési ablakot a böngésző blokkolta. Engedélyezd a felugró ablakokat, majd próbáld újra.";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "A bejelentkezést megszakítottad.";
  if (code === "auth/web-storage-unsupported" || code === "auth/operation-not-supported-in-this-environment") return "A böngésző korlátozza a bejelentkezéshez szükséges tárhelyet. Próbálkozz másik böngészőben vagy böngészőprofilban.";
  if (code === "auth/network-request-failed") return "A Google-bejelentkezéshez nincs hálózati kapcsolat. Ellenőrizd a kapcsolatot, majd próbáld újra.";
  if (code === "auth/unauthorized-domain") return "A Google-bejelentkezés ezen a címen nem engedélyezett. Nyisd meg az alkalmazás hivatalos oldalát.";
  return "A Google-bejelentkezés nem sikerült. Próbáld újra később.";
}

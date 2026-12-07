import type { SoftState } from "@/lib/soft-challenge";
import { parseSoftState, serializeSoftState } from "@/lib/soft-state-io";

const DATABASE_NAME = "75-soft-challenge";
const DATABASE_VERSION = 1;
const STORE_NAME = "app-state";
const STATE_KEY = "current";
const STORAGE_KEY = "75-soft-state";
const LEGACY_STORAGE_KEY = "75-soft-fallback";
const ACCOUNT_KEY_PREFIX = "75-soft-account:";

export type BrowserPersistenceBackend = "indexeddb" | "localStorage";

export type BrowserStateResult = {
  state: SoftState | null;
  backend: BrowserPersistenceBackend;
};

function parseState(value: unknown): SoftState | null {
  return parseSoftState(value);
}

function localStorageState(uid?: string): SoftState | null {
  if (typeof window === "undefined") return null;
  const storage = window.localStorage;
  if (uid) return parseState(storage.getItem(ACCOUNT_KEY_PREFIX + uid));
  return parseState(storage.getItem(STORAGE_KEY)) ?? parseState(storage.getItem(LEGACY_STORAGE_KEY));
}

function openDatabase(indexedDb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDb.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onerror = () => reject(request.error ?? new Error("IndexedDB could not be opened."));
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

async function readIndexedDb(indexedDb: IDBFactory, key: string): Promise<SoftState | null> {
  const database = await openDatabase(indexedDb);
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(key);
    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error("IndexedDB state could not be read."));
    };
    request.onsuccess = () => {
      database.close();
      const value = request.result as string | undefined;
      resolve(parseState(value));
    };
  });
}

async function writeIndexedDb(indexedDb: IDBFactory, serializedState: string, key: string): Promise<void> {
  const database = await openDatabase(indexedDb);
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(serializedState, key);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("IndexedDB state could not be saved."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("IndexedDB state transaction was aborted."));
    };
  });
}

function deleteIndexedDb(indexedDb: IDBFactory): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDb.deleteDatabase(DATABASE_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("IndexedDB state could not be deleted."));
    request.onblocked = () => reject(new Error("IndexedDB state deletion was blocked."));
  });
}

function indexedDbAvailable(): IDBFactory | undefined {
  return typeof window !== "undefined" ? window.indexedDB : undefined;
}

export async function loadBrowserState(uid?: string): Promise<BrowserStateResult> {
  const indexedDb = indexedDbAvailable();
  if (indexedDb) {
    try {
      const state = await readIndexedDb(indexedDb, uid ? ACCOUNT_KEY_PREFIX + uid : STATE_KEY);
      return { state: state ?? localStorageState(uid), backend: "indexeddb" };
    } catch {}
  }

  if (typeof window === "undefined") throw new Error("Browser storage is unavailable outside the browser.");
  try {
    return { state: localStorageState(uid), backend: "localStorage" };
  } catch {
    throw new Error("Browser storage is unavailable.");
  }
}

async function saveBrowserStateNow(serializedState: string, uid?: string): Promise<BrowserPersistenceBackend> {
  const indexedDb = indexedDbAvailable();
  if (indexedDb) {
    try {
      await writeIndexedDb(indexedDb, serializedState, uid ? ACCOUNT_KEY_PREFIX + uid : STATE_KEY);
      return "indexeddb";
    } catch {}
  }

  if (typeof window === "undefined") throw new Error("Browser storage is unavailable outside the browser.");
  try {
    window.localStorage.setItem(uid ? ACCOUNT_KEY_PREFIX + uid : STORAGE_KEY, serializedState);
    return "localStorage";
  } catch {
    throw new Error("Browser storage is unavailable.");
  }
}

let browserSaveQueue: Promise<void> = Promise.resolve();

export function saveBrowserState(state: SoftState, uid?: string): Promise<BrowserPersistenceBackend> {
  const serializedState = serializeSoftState(state);
  const nextSave = browserSaveQueue.then(() => saveBrowserStateNow(serializedState, uid));
  browserSaveQueue = nextSave.then(() => undefined, () => undefined);
  return nextSave;
}

export async function clearBrowserState(): Promise<void> {
  await browserSaveQueue.catch(() => undefined);
  const indexedDb = indexedDbAvailable();
  if (indexedDb) {
    try {
      await deleteIndexedDb(indexedDb);
    } catch {
    }
  }
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    Object.keys(window.localStorage).filter((key) => key.startsWith(ACCOUNT_KEY_PREFIX)).forEach((key) => window.localStorage.removeItem(key));
  }
}

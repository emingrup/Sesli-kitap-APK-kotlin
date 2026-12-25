import { Storybook } from "../types";

const DB_NAME = "sesli-kitap-offline-db";
const DB_VERSION = 1;
const BOOKS_STORE = "epubs";
const AUDIO_STORE = "offlineAudio";

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB not available"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BOOKS_STORE)) {
        db.createObjectStore(BOOKS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        db.createObjectStore(AUDIO_STORE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB"));
  });
}

export async function loadSavedEpubBooks(): Promise<Storybook[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise<Storybook[]>((resolve, reject) => {
      const tx = db.transaction(BOOKS_STORE, "readonly");
      const store = tx.objectStore(BOOKS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as Storybook[]) : [];
        list.sort((a, b) => (b.importedAt || 0) - (a.importedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveEpubBookOffline(book: Storybook): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BOOKS_STORE, "readwrite");
      tx.objectStore(BOOKS_STORE).put(book);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort offline storage
  }
}

export async function deleteEpubBookOffline(bookId: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BOOKS_STORE, "readwrite");
      tx.objectStore(BOOKS_STORE).delete(bookId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function saveOfflineProgress(
  bookId: string,
  pageIdx: number,
  lineIdx: number,
  preferredNarrator?: string
): Promise<void> {
  try {
    localStorage.setItem(
      `seslikitap_pos_${bookId}`,
      JSON.stringify({ pageIdx, lineIdx, preferredNarrator, updatedAt: Date.now() })
    );
  } catch {}
}

export function loadOfflineProgress(
  bookId: string
): { pageIdx: number; lineIdx: number; preferredNarrator?: string } | null {
  try {
    const raw = localStorage.getItem(`seslikitap_pos_${bookId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.pageIdx === "number") {
      return {
        pageIdx: parsed.pageIdx,
        lineIdx: typeof parsed.lineIdx === "number" ? parsed.lineIdx : 0,
        preferredNarrator:
          typeof parsed.preferredNarrator === "string" ? parsed.preferredNarrator : undefined,
      };
    }
  } catch {}
  return null;
}

export async function cacheFolioWavOffline(
  bookId: string,
  pageIdx: number,
  narratorId: string,
  dataUri: string
): Promise<void> {
  try {
    const db = await openOfflineDb();
    const key = `${bookId}::${pageIdx}::${narratorId}`;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readwrite");
      tx.objectStore(AUDIO_STORE).put({ key, dataUri, savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function getCachedFolioWavOffline(
  bookId: string,
  pageIdx: number,
  narratorId: string
): Promise<string | null> {
  try {
    const db = await openOfflineDb();
    const key = `${bookId}::${pageIdx}::${narratorId}`;
    return await new Promise<string | null>((resolve) => {
      const tx = db.transaction(AUDIO_STORE, "readonly");
      const req = tx.objectStore(AUDIO_STORE).get(key);
      req.onsuccess = () => resolve(req.result?.dataUri || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

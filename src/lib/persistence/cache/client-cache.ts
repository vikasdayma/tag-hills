/**
 * Client-side High-Performance Cache for Spreadsheets
 * Uses browser IndexedDB with fallback to sessionStorage for sub-second sheet opening.
 */

const DB_NAME = "business_os_sheet_cache";
const STORE_NAME = "workbooks";
const DB_VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      return reject(new Error("IndexedDB not available"));
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveWorkbookToClientCache(workbookId: string, data: any): Promise<void> {
  if (typeof window === "undefined") return;

  // 1. Try IndexedDB
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record = {
        id: workbookId,
        cachedAt: Date.now(),
        data,
      };
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return;
  } catch {
    // Fallback to sessionStorage
    try {
      const sessionKey = `wb_cache_${workbookId}`;
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify({
          cachedAt: Date.now(),
          data,
        })
      );
    } catch {
      // Ignore quota exceeded
    }
  }
}

export async function getWorkbookFromClientCache(workbookId: string): Promise<any | null> {
  if (typeof window === "undefined") return null;

  // 1. Try IndexedDB
  try {
    const db = await openDB();
    const result = await new Promise<any>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(workbookId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (result && result.data) {
      // Cached data valid for up to 7 days on client device
      if (Date.now() - result.cachedAt < 7 * 24 * 60 * 60 * 1000) {
        return result.data;
      }
    }
  } catch {
    // Fallback to sessionStorage
    try {
      const sessionKey = `wb_cache_${workbookId}`;
      const raw = sessionStorage.getItem(sessionKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.data) {
          return parsed.data;
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function clearWorkbookClientCache(workbookId: string): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(workbookId);
  } catch {}
  try {
    sessionStorage.removeItem(`wb_cache_${workbookId}`);
  } catch {}
}

const DB_NAME = 'call_summarizer_dictation_audio';
const STORE = 'blobs';
const VERSION = 1;

let persistentStorageRequested = false;

function requestPersistentStorage(): void {
  if (persistentStorageRequested) return;
  persistentStorageRequested = true;
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
  void navigator.storage.persist();
}

function openDb(): Promise<IDBDatabase> {
  requestPersistentStorage();
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB konnte nicht geöffnet werden.'));
  });
}

export async function saveRecord(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadRecord<T>(key: string): Promise<T | null> {
  const db = await openDb();
  const value = await new Promise<T | null>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return value;
}

export async function saveAudioBlob(key: string, blob: Blob): Promise<void> {
  return saveRecord(key, blob);
}

export async function loadAudioBlob(key: string): Promise<Blob | null> {
  const value = await loadRecord<unknown>(key);
  return value instanceof Blob ? value : null;
}

export async function deleteAudioBlob(key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export const saveDictationAudio = saveAudioBlob;
export const loadDictationAudio = loadAudioBlob;
export const deleteDictationAudio = deleteAudioBlob;

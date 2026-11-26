// Keeps the official character sheet PDF that the DM loads in Settings, on this device only.
// IndexedDB, because a 350 KB file is too big for comfortable localStorage use.
const DB = 'comedians-in-a-dungeon';
const STORE = 'files';
const KEY = 'sheet-template';

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = action(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export const loadTemplate = () => run('readonly', (store) => store.get(KEY)).catch(() => null);
export const saveTemplate = (name, bytes) => run('readwrite', (store) => store.put({ name, bytes, saved: new Date().toISOString() }, KEY));
export const removeTemplate = () => run('readwrite', (store) => store.delete(KEY));

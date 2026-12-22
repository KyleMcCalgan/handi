// The live round's copy on this phone: every tap is written here at once, so closing the app or a flat battery loses
// nothing. IndexedDB, or localStorage where that is missing (some private windows). Values are plain objects.

const NAME = 'handi-live';
const STORE = 'kept';
let opening = null;

function database() {
  opening ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  opening.catch(() => (opening = null)); // try again next time
  return opening;
}

async function inDatabase(mode, work) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

const spare = (key) => `${NAME}.${key}`;

export async function readKept(key) {
  try {
    const newest = localStorage.getItem(spare(key)); // only there when the database refused the last write
    if (newest) return JSON.parse(newest);
  } catch {
    /* no localStorage */
  }
  try {
    return (await inDatabase('readonly', (s) => s.get(key))) ?? null;
  } catch {
    return null;
  }
}

/** Keeps `value`, or removes the key when it is null. Rejects only when the phone will store nothing at all. */
export async function keep(key, value) {
  try {
    await inDatabase('readwrite', (s) => (value === null ? s.delete(key) : s.put(value, key)));
  } catch {
    if (value === null) localStorage.removeItem(spare(key));
    else localStorage.setItem(spare(key), JSON.stringify(value));
    return;
  }
  try {
    localStorage.removeItem(spare(key));
  } catch {
    /* no localStorage */
  }
}

/** A name for this phone, so the database can tell who is scoring. */
export function deviceId() {
  const key = `${NAME}.device`;
  try {
    let id = localStorage.getItem(key);
    if (!id) localStorage.setItem(key, (id = Math.random().toString(36).slice(2, 12)));
    return id;
  } catch {
    return 'no-storage';
  }
}

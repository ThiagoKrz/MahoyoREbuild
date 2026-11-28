// mahoyo/store.js - saves in IndexedDB: a hundred slots with their pictures do not fit the 5 MB a page has in localStorage. Each value is kept
// under its own key ("slot.0" .. "slot.99", "autosaves", "quicksave"); where IndexedDB is not there (a private window) localStorage serves.
const DB = "mahoyo", STORE = "saves";
let opening = null;

function db() {
  if (!globalThis.indexedDB) return Promise.resolve(null);
  return (opening ||= new Promise((res) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(null);
  }));
}

function run(mode, fn) {
  return db().then((d) => {
    if (!d) return null;
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, mode), s = t.objectStore(STORE);
      const r = fn(s);
      t.oncomplete = () => res(r && "result" in r ? r.result : undefined);
      t.onerror = () => rej(t.error);
    });
  });
}

export const store = {
  async get(key) {
    const d = await db();
    if (!d) { try { return JSON.parse(localStorage.getItem(`mahoyo.${key}`) || "null"); } catch { return null; } }
    return (await run("readonly", (s) => s.get(key))) ?? null;
  },
  async set(key, value) {
    const d = await db();
    if (!d) { localStorage.setItem(`mahoyo.${key}`, JSON.stringify(value)); return; }
    await run("readwrite", (s) => s.put(value, key));
  },
  async del(key) {
    const d = await db();
    if (!d) { localStorage.removeItem(`mahoyo.${key}`); return; }
    await run("readwrite", (s) => s.delete(key));
  },
  async keys() {
    const d = await db();
    if (!d) return Object.keys(localStorage).filter((k) => k.startsWith("mahoyo.")).map((k) => k.slice(7));
    return (await run("readonly", (s) => s.getAllKeys())) || [];
  },
};

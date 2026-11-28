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
      let r;
      t.oncomplete = () => res(r && "result" in r ? r.result : undefined);
      t.onabort = () => rej(t.error || Error("The save transaction was interrupted."));
      try { r = fn(s); } catch (e) { t.abort(); rej(e); }
    });
  });
}

export const store = {
  // Read and replace a value in the same transaction. The synchronous callback returns undefined to skip the write.
  async mutate(key, change) {
    const d = await db();
    if (!d) {
      const write = async () => {
        const name = `mahoyo.${key}`;
        const value = change(JSON.parse(localStorage.getItem(name)));
        if (value === undefined) return false;
        localStorage.setItem(name, JSON.stringify(value));
        return true;
      };
      const locks = globalThis.navigator?.locks;
      return locks ? locks.request("mahoyo.save-data", write) : write();
    }
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, "readwrite"), s = t.objectStore(STORE);
      let written = false, error;
      t.oncomplete = () => res(written);
      t.onabort = () => rej(error ?? t.error ?? Error("The save transaction was interrupted."));
      const read = s.get(key);
      read.onsuccess = () => {
        try {
          const value = change(read.result ?? null);
          if (value === undefined) return;
          s.put(value, key);
          written = true;
        } catch (e) {
          error = e;
          t.abort();
        }
      };
    });
  },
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

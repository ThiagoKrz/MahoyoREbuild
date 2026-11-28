import assert from "node:assert/strict";
import test from "node:test";
import { store } from "../../../web/app/js/mahoyo/store.js";
import { MahoyoUI } from "../../../web/app/js/mahoyo/ui.js";

function storageFor(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  return storage;
}

test("concurrent read-and-write operations retain both records and can skip a write", async (t) => {
  storageFor(t);
  const insert = (value) => store.mutate("autosaves", (current) => [value, ...(current ?? [])]);

  assert.deepEqual(await Promise.all([insert("first"), insert("second")]), [true, true]);
  assert.deepEqual(await store.get("autosaves"), ["second", "first"]);
  assert.equal(await store.mutate("autosaves", () => undefined), false);
  assert.deepEqual(await store.get("autosaves"), ["second", "first"]);
});

test("a failed update preserves the previous record and permits a later write", async (t) => {
  const storage = storageFor(t);
  await store.set("autosaves", ["previous"]);
  const write = t.mock.method(storage, "setItem", () => { throw Error("Storage full"); });

  await assert.rejects(store.mutate("autosaves", () => ["failed"]), /Storage full/);
  assert.deepEqual(await store.get("autosaves"), ["previous"]);

  write.mock.restore();
  assert.equal(await store.mutate("autosaves", (list) => ["retry", ...list]), true);
  assert.deepEqual(await store.get("autosaves"), ["retry", "previous"]);
});

test("saving a bookmark signals success only after storage accepts the write", async (t) => {
  const storage = storageFor(t), calls = [];
  const save = { note: "bookmark" };
  const screen = {
    env: { makeSave: () => save, toast: (message) => calls.push(message) },
    word: (key) => key,
    confirm: async () => true,
    sound: (name) => calls.push(name),
  };
  const refresh = () => calls.push("refresh");
  const write = t.mock.method(storage, "setItem", () => { throw Error("Storage full"); });

  await MahoyoUI.prototype.saveTo.call(screen, 1, null, refresh);
  assert.deepEqual(calls, ["unable", "Storage full"]);
  assert.equal(await store.get("slot.1"), null);

  write.mock.restore();
  calls.length = 0;
  await MahoyoUI.prototype.saveTo.call(screen, 1, null, refresh);
  assert.deepEqual(calls, ["book", "refresh"]);
  assert.deepEqual(await store.get("slot.1"), save);
});

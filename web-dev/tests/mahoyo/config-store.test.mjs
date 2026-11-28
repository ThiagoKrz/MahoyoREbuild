import test from "node:test";
import assert from "node:assert/strict";
import { codesOf, htmlLangOf, layersOf, scriptsOf } from "../../../web/app/js/languages.js";
import { store } from "../../../web/app/js/mahoyo/store.js";

test("the built-in Portuguese, English and Japanese selections use the same script set", () => {
  const codes = codesOf();
  assert.equal(new Set(codes).size, codes.length);
  for (const code of ["pt", "en", "ja"]) {
    assert.ok(codes.includes(code));
    assert.equal(scriptsOf(code), "en");
  }
  assert.deepEqual(layersOf("pt"), ["pt"]);
  assert.deepEqual(layersOf("en"), []);
  assert.deepEqual(layersOf("ja"), ["ja"]);
  assert.equal(htmlLangOf("pt"), "pt-BR");
});

test("the storage fallback keeps bookmark, quicksave and autosave records under separate keys", async (t) => {
  const storage = {};
  Object.defineProperties(storage, {
    getItem: { value: (key) => storage[key] ?? null },
    setItem: { value: (key, value) => { storage[key] = String(value); } },
    removeItem: { value: (key) => { delete storage[key]; } },
  });
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  t.after(() => {
    if (oldStorage) Object.defineProperty(globalThis, "localStorage", oldStorage);
    else delete globalThis.localStorage;
  });
  storage.setItem("unrelated", "keep");
  const item = { pc: 8, script: 1, thumb: "test" };
  await store.set("slot.35", item);
  await store.set("quicksave", { ...item, pc: 32 });
  await store.set("autosaves", [{ ...item, pc: 54 }]);
  assert.deepEqual(await store.get("slot.35"), item);
  assert.equal((await store.get("quicksave")).pc, 32);
  assert.equal((await store.get("autosaves"))[0].pc, 54);
  await store.del("slot.35");
  assert.equal(await store.get("slot.35"), null);
  assert.deepEqual((await store.keys()).sort(), ["autosaves", "quicksave"]);
  assert.equal(storage.getItem("unrelated"), "keep");
});

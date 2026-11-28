import test from "node:test";
import assert from "node:assert/strict";
import { FORMAT, FILE_NAME, SUD, SWITCH, exportSaves, importSaves, importedLabel, readFiles, readPortFile,
  removeImported, snapshot } from "../../../web/app/js/mahoyo/savedata.js";

const point = { script: 3, pc: 12, layers: [], html: '<span class="seg" data-line="1" style="opacity: 0.9;">Test</span>',
  thumb: "data:image/jpeg;base64,AQID" };
const pointer = { jump: true, script: 4, until: 7 };
const owned = { "tsuki.read": "AQ==", "mahoyo.settings": '{"speed":1}', "mahoyo.slot.2": JSON.stringify(point),
  "mahoyo.keys": '{"advance":"Enter"}' };
const backup = (over = {}) => ({ format: FORMAT, version: 1, local: { "tsuki.read": "Aw==" }, saves: { "slot.0": pointer }, ...over });
const bytes = (value) => new TextEncoder().encode(JSON.stringify(value));
const external = (label, saves = { "slot.0": pointer }) => ({
  label, local: { "tsuki.read": "Aw==", "mahoyo.settings": '{"speed":2}' }, saves,
});

function memory(initial, rejects = () => false) {
  const storage = Object.assign(Object.create(null), initial);
  Object.defineProperties(storage, {
    getItem: { value: (key) => storage[key] ?? null },
    setItem: { value: (key, value) => {
      if (rejects(key, value)) throw Error("test storage refusal");
      storage[key] = String(value);
    } },
    removeItem: { value: (key) => { delete storage[key]; } },
  });
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  return storage;
}

test("export can read back the port's current save format, with settings and slots", async () => {
  const storage = memory(owned);
  const file = await exportSaves(storage);
  const roundtrip = readFiles([{ name: FILE_NAME, bytes: file }], {});
  assert.equal(roundtrip.local["mahoyo.settings"], owned["mahoyo.settings"]);
  assert.deepEqual(roundtrip.saves, { "slot.2": point });
  assert.equal(roundtrip.label, FILE_NAME);
  assert.equal(await exportSaves(memory({})), null);
  const padded = new TextEncoder().encode("\ufeff" + " ".repeat(20) + JSON.stringify(backup()));
  assert.deepEqual(readFiles([{ name: FILE_NAME, bytes: padded }], {}).saves["slot.0"], pointer);
});

test("unsupported or damaged backups are rejected before writing storage", () => {
  assert.throws(() => readPortFile(bytes(backup({ version: 2 }))), /not supported/);
  assert.throws(() => readPortFile(bytes(backup({ version: undefined }))), /not supported/);
  const invalid = [
    { local: null }, { local: [] }, { saves: null }, { saves: [] }, { local: { "tsuki.read": true } },
    { saves: { autosaves: point } }, { saves: { "slot.0": false } }, { saves: { quicksave: { ...point, layers: null } } },
    { saves: { quicksave: { ...point, html: '<span onclick="bad()">bad</span>' } } },
    { saves: { quicksave: { ...point, html: '<img src="https://example.org/a">' } } },
    { saves: { quicksave: { ...point, thumb: "https://example.org/a" } } },
  ];
  for (const value of invalid) assert.throws(() => readPortFile(bytes(backup(value))), /damaged/);
  const ignored = readPortFile(bytes(backup({ saves: { own: pointer, quicksave: null }, local: { "mahoyo.keys": "untrusted" } })));
  assert.deepEqual(ignored.saves, {});
  assert.equal(Object.hasOwn(ignored.local, "mahoyo.keys"), false);
});

test("native readers locate synthetic PC and Switch bookmarks without reading user files", () => {
  const message = new TextEncoder().encode("$000010");
  const names = ["example"], lines = { 10: [0, 12] };
  const sud = new Uint8Array(SUD.picture + SUD.w * SUD.h * 3 + 1);
  const pc = new DataView(sud.buffer);
  pc.setUint16(2, 1, true);
  [2026, 11, 0, 28, 2, 3, 4].forEach((n, i) => pc.setUint16(SUD.date + 2 * i, n, true));
  sud.set(message, SUD.msg);
  sud.set(new TextEncoder().encode("example.chs"), SUD.script);
  const gotPc = readFiles([{ name: "game002.sud", bytes: sud }], { names, lines });
  assert.equal(gotPc.kind, "pc");
  assert.deepEqual(gotPc.saves["slot.2"], { jump: true, script: 0, until: 12, msg: "$000010",
    when: new Date(2026, 10, 28, 2, 3, 4).getTime(), thumb: null });

  const sw = new Uint8Array(SWITCH.size);
  const date = SWITCH.records + SWITCH.date + 2 * SWITCH.stride;
  new DataView(sw.buffer).setUint16(date, 2026, true);
  sw.set([11, 28, 2, 3, 4], date + 2);
  sw.set(message, SWITCH.records + SWITCH.msg + 2 * SWITCH.stride);
  const gotSwitch = readFiles([{ name: "savedata000", bytes: sw }], { names, lines });
  assert.equal(gotSwitch.kind, "switch");
  const { thumb, ...bookmark } = gotPc.saves["slot.2"];
  assert.deepEqual(gotSwitch.saves["slot.2"], bookmark);
});

test("repeated concurrent imports serialize, then Remove restores the initial browser data", async () => {
  const storage = memory(owned);
  const before = await snapshot(storage);
  await Promise.all([
    importSaves(external("First"), storage),
    importSaves(external("Second", { "slot.4": pointer }), storage),
  ]);
  assert.equal(importedLabel(storage), "Second");
  assert.deepEqual((await snapshot(storage)).saves, { "slot.4": pointer });
  assert.equal(await removeImported(storage), true);
  assert.equal(importedLabel(storage), null);
  assert.deepEqual(await snapshot(storage), before);
  assert.deepEqual({ ...storage }, owned);
  assert.equal(await removeImported(storage), false);
});

test("an import can keep the current settings, progress, and occupied slots", async () => {
  const storage = memory(owned);
  await importSaves(external("Fill", { "slot.2": pointer, "slot.4": pointer }), storage,
    { keepProgress: true, keepSaves: true });
  assert.deepEqual((await snapshot(storage)).saves, { "slot.2": point, "slot.4": pointer });
  assert.equal(storage["tsuki.read"], owned["tsuki.read"]);
  assert.equal(storage["mahoyo.settings"], owned["mahoyo.settings"]);
  await removeImported(storage);
  assert.deepEqual({ ...storage }, owned);
});

test("a failed write restores previous slots and settings, and a later retry can succeed", async () => {
  let deny = "mahoyo.slot.1";
  const storage = memory(owned, (key) => key === deny);
  const incoming = external("Imported", { "slot.0": pointer, "slot.1": pointer });
  await assert.rejects(importSaves(incoming, storage), /nothing was changed/);
  assert.deepEqual({ ...storage }, owned);
  deny = "";
  await importSaves(incoming, storage);
  const imported = { ...storage };
  assert.equal(importedLabel(storage), "Imported");
  deny = "mahoyo.slot.2";
  await assert.rejects(removeImported(storage), /nothing was changed/);
  assert.deepEqual({ ...storage }, imported);
  deny = "";
  await removeImported(storage);
  assert.deepEqual({ ...storage }, owned);
});

test("refusal to set a preference rolls back the marker and leaves the initial backup unchanged", async () => {
  const storage = memory(owned, (key, value) => key === "mahoyo.settings" && value === '{"speed":2}');
  await assert.rejects(importSaves(external("Imported"), storage), /nothing was changed/);
  assert.deepEqual({ ...storage }, owned);
});

test("a missing original backup is reported without deleting the imported saves", async () => {
  const unexpected = { ...owned, "mahoyo.imported": '"Missing"' };
  const storage = memory(unexpected);
  await assert.rejects(removeImported(storage), /original saves could not be found/);
  await assert.rejects(importSaves(external("Another"), storage), /original saves could not be found/);
  assert.deepEqual({ ...storage }, unexpected);
});

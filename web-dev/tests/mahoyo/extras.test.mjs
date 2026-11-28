import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ExtrasUnlocks,
  CG_PER_PAGE,
  archiveUnlocked,
  archiveNew,
  bookUnlocked,
  bookHasNew,
  cgUnlocked,
  cgPageCount,
  cgPageSlice,
  musicUnlocked,
  musicTrackCell,
  formatTime,
  trackUnlocks,
} from "../../../web/app/js/mahoyo/unlocks.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const ASSETS = path.join(ROOT, "web", "assets");

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test("ExtrasUnlocks tracks images, music, scripts, opened entries and persists", () => {
  const storage = memoryStorage();
  const u = new ExtrasUnlocks(storage);

  u.image("img0122.avif");
  u.image("IMG0128");
  u.image("AOK_A_02_02_00"); // sprite, ignored
  u.played(3);
  u.played(0); // ignored
  u.played(-1); // ignored
  u.entered("1_0");
  u.open(0);
  u.save();

  assert.equal(cgUnlocked("IMG0122", u), true);
  assert.equal(cgUnlocked("img0128", u), true);
  assert.equal(cgUnlocked("IMG9999", u), false);
  assert.equal(musicUnlocked({ bgm: 3 }, u), true);
  assert.equal(musicUnlocked({ bgm: 4 }, u), false);
  assert.equal(musicUnlocked({ bgm: null }, u), false);

  // Reload from storage
  const reloaded = new ExtrasUnlocks(storage);
  assert.equal(cgUnlocked("IMG0122", reloaded), true);
  assert.equal(musicUnlocked({ bgm: 3 }, reloaded), true);
  assert.equal(reloaded.scripts.has("1_0"), true);
  assert.equal(reloaded.opened.has(0), true);
});

test("Archive unlock rules: script entered, line read, New badge, and book unlock", () => {
  const storage = memoryStorage();
  const u = new ExtrasUnlocks(storage);
  const entries = [
    { script: "1_0", line: 0, value: 200 },
    { script: "1_1", line: 100, value: 201 },
    { script: "1_2", line: null, value: 202 },
  ];
  const book = { button: 1, plate: "010", entries: [0, 1, 2] };
  const readSet = new Set();
  const read = (line) => readSet.has(line);

  assert.equal(bookUnlocked(book, entries, u, read), false);
  assert.equal(archiveUnlocked(entries[0], u, read), false);
  assert.equal(archiveNew(0, entries[0], u, read), false);

  // Unlock via read bitfield
  readSet.add(100);
  assert.equal(archiveUnlocked(entries[1], u, read), true);
  assert.equal(archiveNew(1, entries[1], u, read), true);
  assert.equal(bookUnlocked(book, entries, u, read), true);
  assert.equal(bookHasNew(book, entries, u, read), true);

  // Opening from Archive clears the "New" mark
  u.open(1);
  assert.equal(archiveNew(1, entries[1], u, read), false);
  assert.equal(bookHasNew(book, entries, u, read), false);

  // Unlock via script entered
  u.entered("1_2");
  assert.equal(archiveUnlocked(entries[2], u, read), true);
  assert.equal(archiveNew(2, entries[2], u, read), true);
});

test("Save 100% unlocks all Archive, CG, and mapped Soundmode tracks", () => {
  const storage = memoryStorage();
  const globals = {};
  const u = new ExtrasUnlocks(storage, globals);
  u.unlockAll();

  assert.equal(globals.MAHOYO_EXTRAS_ALL, 1);
  assert.equal(archiveUnlocked({ script: "13_1", line: 9999 }, u), true);
  assert.equal(cgUnlocked("IMG3642", u), true);
  assert.equal(musicUnlocked({ bgm: 64 }, u), true);
  // Track 57 (bgm: null) stays unavailable even on 100% save
  assert.equal(musicUnlocked({ bgm: null }, u), false);

  // Persists via globals even with fresh storage
  const fromGlobals = new ExtrasUnlocks(memoryStorage(), globals);
  assert.equal(fromGlobals.all, true);
});

test("trackUnlocks hooks VM image, playedMusic, and enter", async () => {
  const calls = { image: [], music: [], enter: [] };
  const vm = {
    globals: {},
    index: { names: ["1_0", "1_1", "archive"] },
    unlocks: {
      image: (name) => calls.image.push(name),
      playedMusic: (n) => calls.music.push(n),
    },
    async enter(i, label) { calls.enter.push([i, label]); },
  };
  const u = trackUnlocks(vm, new ExtrasUnlocks(memoryStorage(), vm.globals));

  vm.unlocks.image("IMG0122");
  vm.unlocks.playedMusic(12);
  await vm.enter(1, "L1");
  u.save();

  assert.deepEqual(calls.image, ["IMG0122"]);
  assert.deepEqual(calls.music, [12]);
  assert.deepEqual(calls.enter, [[1, "L1"]]);
  assert.equal(cgUnlocked("IMG0122", u), true);
  assert.equal(musicUnlocked({ bgm: 12 }, u), true);
  assert.equal(u.scripts.has("1_1"), true);
});

test("CG pagination and Soundmode cell layout helpers", () => {
  assert.equal(cgPageCount(401, CG_PER_PAGE), 21);
  assert.equal(cgPageCount(0, CG_PER_PAGE), 1);

  const list = Array.from({ length: 401 }, (_, i) => `IMG${String(i).padStart(4, "0")}`);
  assert.equal(cgPageSlice(list, 0).length, 20);
  assert.equal(cgPageSlice(list, 20).length, 1);
  assert.equal(cgPageSlice(list, 20)[0], "IMG0400");

  assert.deepEqual(musicTrackCell(0), { sheet: 1, col: 0, row: 0 });
  assert.deepEqual(musicTrackCell(13), { sheet: 1, col: 0, row: 13 });
  assert.deepEqual(musicTrackCell(14), { sheet: 1, col: 1, row: 0 });
  assert.deepEqual(musicTrackCell(23), { sheet: 1, col: 1, row: 9 });
  assert.deepEqual(musicTrackCell(24), { sheet: 2, col: 0, row: 0 });
  assert.deepEqual(musicTrackCell(38), { sheet: 2, col: 1, row: 0 });
  assert.deepEqual(musicTrackCell(48), { sheet: 3, col: 0, row: 0 });
  assert.deepEqual(musicTrackCell(56), { sheet: 3, col: 0, row: 8 });

  assert.equal(formatTime(0), "00:00");
  assert.equal(formatTime(193), "03:13");
});

test("extras.json data integrity (Archive, CGmode, Soundmode)", () => {
  const extrasPath = path.join(ASSETS, "extras.json");
  if (!fs.existsSync(extrasPath)) return; // skip when assets junction is absent

  const extras = JSON.parse(fs.readFileSync(extrasPath, "utf8"));
  const bgm = JSON.parse(fs.readFileSync(path.join(ASSETS, "bgm.json"), "utf8"));

  // Archive: 20 books covering all 73 entries 0..72
  assert.equal(extras.archive.books.length, 20);
  assert.equal(extras.archive.entries.length, 73);
  const covered = extras.archive.books.flatMap((b) => b.entries).sort((a, b) => a - b);
  assert.deepEqual(covered, Array.from({ length: 73 }, (_, i) => i));
  for (const e of extras.archive.entries) {
    assert.ok(Number.isInteger(e.value) && e.value >= 200, `invalid G008 value: ${e.value}`);
    assert.ok(typeof e.script === "string" && e.script.length > 0);
    assert.ok(e.title.ja && e.title.en && e.title.pt, `missing title for ${e.script}`);
  }

  // CGmode: 401 thumbnails
  assert.equal(extras.cg.length, 401);
  for (const id of extras.cg) {
    assert.match(id, /^IMG\d{4}$/);
  }

  // Soundmode: 57 tracks (56 mapped to bgm.json, 1 unmapped)
  assert.equal(extras.music.length, 57);
  const mapped = extras.music.filter((t) => t.bgm !== null);
  assert.equal(mapped.length, 56);
  for (const t of mapped) {
    assert.ok(bgm[String(t.bgm)], `BGM ${t.bgm} missing from bgm.json`);
  }
});

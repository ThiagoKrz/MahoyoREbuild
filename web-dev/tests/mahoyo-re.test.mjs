import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MahoyoVM, POST_CLEAR_RDST, TITLE_BGM, isPostClear } from "../../web/app/js/mahoyo/vm.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RE_DIR = path.resolve(HERE, "../tools/mahoyo/re");

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(RE_DIR, name), "utf8"));

test("RE JSON tables extracted from main.nso are present and well-formed", () => {
  const cg = readJson("cg_table.json");
  assert.equal(cg.total_slots, 420);
  assert.equal(cg.non_empty_slots, 401);
  assert.equal(cg.total_images, 1314);
  assert.equal(cg.slots[0].variants[0].image, "img1902");

  const music = readJson("music_table.json");
  assert.equal(music.count, 56);
  assert.equal(music.tracks.length, 56);
  assert.equal(music.title_bgm.default_bgm_id, 65);
  assert.equal(music.title_bgm.post_clear_bgm_id, 42);

  const layout = readJson("layout.json");
  assert.equal(layout.widget_tables.title_buttons.widgets.length, 12);
  assert.equal(layout.widget_tables.cg_grid_5x4.widgets.length, 20);
  assert.deepEqual(layout.title_screen.post_clear_rdst_ids, POST_CLEAR_RDST);
  assert.equal(layout.system_save.total_size, 0x1758);
  assert.equal(layout.archive_chapters.length, 73);

  const xcmds = readJson("xcommands.json");
  assert.equal(Object.keys(xcmds.commands).length, 37);
  assert.deepEqual(Object.keys(xcmds.engine_functions).sort(), ["S12f", "S130", "S131"]);
});

test("MahoyoVM records RDST, chapter clears, Tea Time, CG unlocks, and staffroll lock", () => {
  const events = [];
  const vm = new MahoyoVM({
    gfx: {},
    audio: {},
    text: {},
    onUnlock: (kind, val) => events.push([kind, val]),
  });

  vm.op_CHPT(2);
  assert.equal(vm.chapterMark, 2);

  vm.op_RDST(128);
  vm.op_RDST(-1);
  vm.op_RDST(300);
  assert.deepEqual([...vm.rdstSeen], [128]);

  vm.op_X138(14);
  assert.ok(vm.chaptersCleared.has(14));

  vm.skip = true;
  vm.auto = true;
  vm.op_X13c(8);
  assert.equal(vm.skip, false);
  assert.equal(vm.auto, false);
  assert.ok(vm.teatimeSeen.has(8));

  vm.op_X228("IMG0242");
  assert.ok(vm.cgUnlocked.has("img0242"));

  vm.skip = true;
  vm.op_X120();
  assert.equal(vm.staffrollLock, true);
  assert.equal(vm.skip, false);
  vm.op_X121();
  assert.equal(vm.staffrollLock, false);

  vm.op_X154(1);
  assert.equal(vm.windowType, 1);

  assert.deepEqual(events, [
    ["rdst", 128],
    ["chapter", 14],
    ["teatime", 8],
    ["cg", "img0242"],
  ]);
});

test("MahoyoVM engineValue (S12f, S130, S131) and post-clear title condition", () => {
  const vm = new MahoyoVM({ gfx: {}, audio: {}, text: {} });
  assert.equal(vm.getVar("S12f"), 0);
  assert.equal(vm.getVar("S130"), 0);
  assert.equal(vm.getVar("S131"), 0);

  vm.langId = 1;
  vm.fromArchive = true;
  assert.equal(vm.getVar("S12f"), 1);
  assert.equal(vm.getVar("S130"), 1);
  assert.equal(vm.getVar("S131"), 0);

  assert.equal(TITLE_BGM.default, 65);
  assert.equal(TITLE_BGM.postClear, 42);
  assert.equal(isPostClear(vm.rdstSeen), false);
  for (const id of POST_CLEAR_RDST.slice(0, -1)) vm.op_RDST(id);
  assert.equal(isPostClear(vm.rdstSeen), false);
  vm.op_RDST(POST_CLEAR_RDST.at(-1));
  assert.equal(isPostClear(vm.rdstSeen), true);
});

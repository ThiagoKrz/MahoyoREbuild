// Unit tests for Frente 03: Ploys balloons (nz1-nz6), Tea Time intermission (X13c), and WIK mode (SELS / X164 / JPSC).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
};

const { TextBox } = await import("../../../web/app/js/textbox.js");
const {
  BALLOON_ROW_PITCH,
  resolveBalloonStyle,
  balloonGeometry,
  balloonLayout,
  installBalloons,
} = await import("../../../web/app/js/mahoyo/balloons.js");
const {
  TEATIME_CHAPTERS,
  TEATIME_ACTIONS,
  teatimeInfo,
  teatimeTheme,
  teatimeSheet,
} = await import("../../../web/app/js/mahoyo/teatime.js");
const {
  WIK_SUSPECT_COUNT,
  wikPrompt,
  wikSuspectArt,
  wikTargets,
} = await import("../../../web/app/js/mahoyo/wik.js");
const { MahoyoVM } = await import("../../../web/app/js/mahoyo/vm.js");

const at = (rel) => new URL(`../../../${rel}`, import.meta.url);
const json = (rel) => JSON.parse(readFileSync(at(rel), "utf8"));
const there = (rel) => existsSync(at(rel));

function mockDom() {
  const make = () => {
    const n = {
      className: "",
      style: {},
      children: [],
      dataset: {},
      after() {},
      appendChild(c) { this.children.push(c); return c; },
      querySelector() { return null; },
    };
    n.classList = {
      add: (c) => { n.className = [...new Set([...n.className.split(" ").filter(Boolean), c])].join(" "); },
      remove: (c) => { n.className = n.className.split(" ").filter((x) => x && x !== c).join(" "); },
      contains: (c) => n.className.split(" ").includes(c),
    };
    return n;
  };
  const els = { text: make(), panel: make(), note: make() };
  globalThis.document = {
    getElementById: (id) => els[id] || null,
    createElement: make,
    createTextNode: (t) => ({ textContent: t }),
  };
  return els;
}

const SAMPLE_WINDOWS = {
  styles: [
    ["txtwindow00", 0, 0, 0, 0, 0],
    ["txtwindow01", 0, 0, 0, 0, 0],
    ["txtwindow02", 0, 0, 0, 0, 0],
    ["nz13cc", 337.5, 228.75, 57.5, 115.0, 261.9, 1.0, 1.0],
    ["nz13lb", 93.75, 413.75, 38.75, 128.75, 293.0334, 1.0, 1.0],
    ["nz19lb", 72.5, 360.0, 42.5, 165.0, 480.0, 1.11, 1.14],
  ],
  x: [0, 40, -40],
  y: [0, 20, -20],
};

// ---- 1. Balloons -----------------------------------------------------------------------------------------------
test("resolveBalloonStyle uses F1109 override in EN/PT and F1105 in Japanese", () => {
  assert.equal(resolveBalloonStyle({ style: 16, enStyle: 45 }, false), 45);
  assert.equal(resolveBalloonStyle({ style: 16, enStyle: 0 }, false), 16);
  assert.equal(resolveBalloonStyle({ style: 16, enStyle: 45 }, true), 16);
  assert.equal(resolveBalloonStyle({ style: 0, enStyle: 0 }, false), 0);
});

test("balloonGeometry computes stage coordinates, scale, width, and F1108 vertical centering", () => {
  const g1 = balloonGeometry(SAMPLE_WINDOWS, 3, { x: 1, y: 2, rows: 1 });
  assert.equal(g1.file, "nz13cc");
  assert.deepEqual(g1.pic, { path: "nz13cc", x: (337.5 + 40) * 1.5, y: (228.75 - 20) * 1.5, sx: 1, sy: 1 });
  assert.equal(g1.text.left, (337.5 + 57.5 + 40) * 1.5);
  assert.equal(g1.text.midY, (228.75 + 115.0 - 20) * 1.5);
  assert.equal(g1.text.top, g1.text.midY - BALLOON_ROW_PITCH / 2);
  assert.equal(g1.text.width, 261.9 * 3);

  const g3 = balloonGeometry(SAMPLE_WINDOWS, 5, { x: 0, y: 0, rows: 3 });
  assert.equal(g3.pic.sx, 1.11);
  assert.equal(g3.pic.sy, 1.14);
  assert.equal(g3.text.top, g3.text.midY - 3 * (BALLOON_ROW_PITCH / 2));
  assert.equal(balloonGeometry(SAMPLE_WINDOWS, 0, { x: 0, y: 0, rows: 1 }), null);
});

test("installBalloons integrates with TextBox.setWindow for balloons and full windows", () => {
  const els = mockDom();
  try {
    const tb = installBalloons(new TextBox(), { orig: false });
    tb.windows = SAMPLE_WINDOWS;
    tb.setWindow({ style: 3, x: 0, y: 0, rows: 2, enStyle: 5, style2: 0, x2: 0, y2: 0 });
    assert.equal(tb.balloon, true);
    assert.equal(els.text.classList.contains("balloon"), true);
    assert.equal(tb.pics.length, 1);
    assert.equal(tb.pics[0].path, "nz19lb");
    assert.equal(tb.pics[0].sx, 1.11);
    assert.equal(tb.pics[0].sy, 1.14);
    assert.equal(parseFloat(els.text.style.width), 480 * 3);

    tb.setWindow({ style: 0, x: 0, y: 0, rows: 0, enStyle: 0, style2: 0, x2: 0, y2: 0 });
    assert.equal(tb.balloon, false);
    assert.equal(els.text.classList.contains("balloon"), false);
    assert.equal(els.text.style.width, "");
    assert.equal(tb.pics[0].full, true);
  } finally {
    delete globalThis.document;
  }
});

test("system.json windows table has all 96 Mahoyo balloon styles (3..98)", { skip: !there("web/assets/system.json") && "no web/assets" }, () => {
  const w = json("web/assets/system.json").windows;
  assert.equal(w.styles.length, 99);
  for (let st = 3; st < 99; st++) {
    const lay = balloonLayout(w, { style: st, x: 0, y: 0, rows: 2, enStyle: 0 }, { orig: true });
    assert.equal(lay.balloon, true, `style ${st}`);
    assert.match(lay.pics[0].path, /^nz(13|19|26)(cc|lb|lu|rb|ru)$/, `style ${st}`);
    assert.ok(lay.first.width > 0, `style ${st} width`);
  }
});

// ---- 2. Tea Time -----------------------------------------------------------------------------------------------
test("Tea Time chapter table covers all 13 intermissions with correct themes and sheets", () => {
  assert.equal(Object.keys(TEATIME_CHAPTERS).length, 13);
  assert.deepEqual(TEATIME_ACTIONS, ["next", "save", "archive", "title"]);
  // Light backgrounds -> _b, dark backgrounds -> _w
  for (const id of [1, 3, 6, 7, 8, 9, 13]) assert.equal(teatimeTheme(id), "b", `id ${id}`);
  for (const id of [2, 4, 5, 10, 11, 12]) assert.equal(teatimeTheme(id), "w", `id ${id}`);
  assert.equal(teatimeInfo(1).next, "2_1");
  assert.equal(teatimeInfo(13).next, "d_1");
  assert.equal(teatimeSheet("next", 1, "pt"), "teatime_next_b_en");
  assert.equal(teatimeSheet("save", 2, "en"), "teatime_save_w_en");
  assert.equal(teatimeSheet("archive", 10, "ja"), "teatime_archive_w_ja");
});

test("MahoyoVM op_X13c invokes onTeaTime and handles Next vs Title", async () => {
  const seen = [];
  const vm = new MahoyoVM({
    gfx: {}, audio: {}, text: { setWindow() {}, clear() {}, lines: [] },
    onTeaTime: async (id) => { seen.push(id); return id === 2 ? "title" : "next"; },
  });
  vm.remember = () => {};
  vm.script = { ops: [["X13c", "1"], ["END_"]], labels: {} };
  vm.pc = 1;
  await vm.op_X13c("1");
  assert.deepEqual(seen, [1]);
  assert.equal(vm.pc, 1);

  await vm.op_X13c("2");
  assert.deepEqual(seen, [1, 2]);
  assert.equal(vm.pc, vm.script.ops.length);
});

// ---- 3. WIK mode -----------------------------------------------------------------------------------------------
test("WIK helpers resolve prompts, suspect art names, and target lists", () => {
  assert.equal(WIK_SUSPECT_COUNT, 14);
  assert.equal(wikPrompt("pt"), "Quem é o culpado?");
  assert.equal(wikPrompt("en"), "Who is the culprit?");
  assert.equal(wikPrompt("ja"), "犯人は誰？");
  assert.equal(wikSuspectArt(0, false), "wik_sel00_mono");
  assert.equal(wikSuspectArt(0, true), "wik_sel00");
  assert.equal(wikSuspectArt(13, true), "wik_sel13");
  assert.deepEqual(wikTargets(["L17", "L22", "-1", "-1"]), ["L17", "L22"]);
});

test("MahoyoVM op_SELS preserves all 3+ SELR rows, handles X164 14-suspect select, and JPSC jumps immediately", async () => {
  let receivedChoices = null;
  let receivedWikCount = 0;
  const jumped = [];
  const vm = new MahoyoVM({
    gfx: {}, audio: {}, text: { setWindow() {}, clear() {}, lines: [], logChoice() {} },
    onChoice: async (list) => { receivedChoices = list; return 2; },
    onWikSelect: async (count) => { receivedWikCount = count; return 2; },
  });
  vm.remember = () => {};
  vm.textOf = (id) => `txt:${id}`;
  vm.rowSkips = () => null;
  vm.index = { names: ["wik_select_b", "wik_b_1", "wik_b_2", "wik_b_3"] };
  vm.op_JUMP = async (i, lbl) => { jumped.push([i, lbl]); };
  vm.script = { ops: new Array(20).fill(["NOP"]), labels: { L11: 11, L13: 13, L16: 16 } };
  vm.pc = 10;

  // 3 SELR rows with SELS mode='2' must NOT truncate to 2 rows
  vm.op_SELR("0", "$1");
  vm.op_SELR("1", "$2");
  vm.op_SELR("2", "$3");
  await vm.op_SELS("2", "0", "L11", "L13", "L16", "-1");
  assert.equal(receivedChoices.length, 3);
  assert.equal(vm.pc, 16);

  // X164 + SELS with 14 targets invokes onWikSelect
  const labels = {};
  const targets = [];
  for (let i = 0; i < 14; i++) {
    const lbl = `L${10 + i}`;
    labels[lbl] = 10 + i;
    targets.push(lbl);
  }
  vm.script = { ops: new Array(30).fill(["NOP"]), labels };
  vm.op_X164("2", "0", "2", "0");
  await vm.op_SELS("2", "0", ...targets, "-1", "-1");
  assert.equal(receivedWikCount, 14);
  assert.equal(vm.pc, 12);

  // JPSC jumps immediately using nextLabel
  vm.op_JPLB("0");
  await vm.op_JPSC("WIK_B_1");
  assert.deepEqual(jumped, [["1", undefined]]);
});

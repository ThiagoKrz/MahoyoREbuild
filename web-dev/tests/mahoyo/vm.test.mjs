// Mahoyo's own commands (web/app/js/mahoyo/vm.js) on the port's interpreter: the jumps set ahead and taken by JPGO or a script's end, the page
// and the blank row, the four-argument STBR, the blurred picture of SNX4, the quake, RAND, the choices, the engine values and the default entry.
// The interpreter runs with stand-ins (a renderer that names what it is asked for, a text window that records what is done to it), as the
// port's own tests do; nothing here reads web/assets.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.localStorage = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); }, removeItem(k) { delete this.store[k]; } };

const { VM } = await import("../../../web/app/js/vm.js");
const { MahoyoVM } = await import("../../../web/app/js/mahoyo/vm.js");
const { Audio } = await import("../../../web/app/js/audio.js");
const { withContext } = await import("../fake-audio.mjs");

// The scripts the index names, as their files would hold them.
const SCRIPTS = {
  0: { name: "1_1", labels: { "": 0 }, ops: [["MSG", "$0"]] },
  1: { name: "1_2", labels: { "": 2, LBL_A: 4 }, ops: [["MSG", "$0"], ["MSG", "$0"], ["MSG", "$1"], ["MSG", "$0"], ["MSG", "$2"]] },
  2: { name: "wik_fin", labels: {}, ops: [["MSG", "$0"]] },
};

function machine(extra = {}) {
  const calls = [], asked = [];
  const text = new Proxy({ pageParts: [], typing: false, intro: false, closed: false, rate: 0, history: [], logged: 0, pagePending: false }, {
    get(t, k) { if (k in t) return t[k]; if (k === "then" || typeof k === "symbol") return undefined; return (...a) => { calls.push([String(k), ...a]); return undefined; }; } });
  const audio = new Audio();
  withContext(audio);
  const gfx = { images: { BG01: [1920, 1080, 1], BG01_04_04: [1960, 1120, 1] }, tex: new Map(), hold() {}, beginFade() {},
    load(name) { asked.push(name); return Promise.resolve({ tex: { name }, w: 2, h: 2, nw: 2, nh: 2 }); } };
  const vm = new MahoyoVM({ gfx, audio, text, ...extra });
  vm.index = { names: ["1_1", "1_2", "wik_fin"], jump: { 0: 0, 1: 1, 2: 2 }, start: 0 };
  vm.lines = ["zero", "one", "two", "Ir à cozinha", "Ficar"];
  vm.saveGlobals = () => {};
  vm.snapshot = () => ({ pc: vm.pc, script: 0, name: "T", logged: 0, vars: {} });   // (the real one reads the page's text window)
  vm.getScript = async (i) => structuredClone(SCRIPTS[i]);
  const run = (ops, labels = {}) => { vm.script = { name: "T", labels, ops }; vm.scriptIndex = -1; vm.pc = 0; };
  return { vm, calls, asked, text, run };
}

test("Mahoyo skips the unused navigation tables while the legacy VM loads and installs both", async (t) => {
  const tables = {
    "scripts/index": { names: ["scene"], start: 0 },
    text: ["Sample"], audio_tables: {}, images: {}, effects: { presets: [] },
    system: { volumeCurve: [0, 1] }, animations: { tracks: {} },
    gallery: { cg: [{ variants: [{ image: "GALLERY_EXAMPLE" }] }] },
    flowchart: { version: 2, transitions: [], groups: [] },
    faces: { FACE: "BODY" }, stacks: { PAGE: 540 },
  };
  const requested = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requested.push(url);
    const key = url.slice("/assets/".length, -".json".length);
    assert.ok(Object.hasOwn(tables, key), url);
    return Response.json(tables[key]);
  });

  const mahoyo = new MahoyoVM({ gfx: {}, audio: {}, text: {} });
  await mahoyo.init();
  assert.deepEqual(requested, [
    "/assets/scripts/index.json", "/assets/text.json", "/assets/audio_tables.json",
    "/assets/images.json", "/assets/effects.json", "/assets/system.json",
    "/assets/animations.json", "/assets/faces.json", "/assets/stacks.json",
  ]);
  assert.deepEqual(mahoyo.gfx.faces, tables.faces);
  assert.deepEqual(mahoyo.gfx.stacks, tables.stacks);
  assert.deepEqual(mahoyo.unlocks.known, new Set());
  assert.equal(mahoyo.flowChart, undefined);

  requested.length = 0;
  const legacy = new VM({ gfx: {}, audio: {}, text: {} });
  legacy.flow.storage = null;
  await legacy.init();
  assert.deepEqual(requested.slice(-2), ["/assets/gallery.json", "/assets/flowchart.json"]);
  assert.deepEqual(legacy.unlocks.known, new Set(["GALLERY_EXAMPLE"]));
  assert.deepEqual(legacy.flowChart, tables.flowchart);
  assert.equal(legacy.flow.migrated, true);
});

test("JPLB and JPSC set a jump ahead; JPGO takes it, to the script by its name (any case) and the label", async () => {
  const { vm } = machine();
  vm.script = { name: "T", labels: {}, ops: [] };
  vm.op_JPLB("LBL_A");
  vm.op_JPSC("1_2".toUpperCase());
  assert.equal(vm.nextScript, "1_2", "the name is kept in lower case, as the index has it");
  await vm.op_JPGO();
  assert.equal(vm.script.name, "1_2");
  assert.equal(vm.pc, 4, "at the label");
  assert.equal(vm.nextScript, null); assert.equal(vm.nextLabel, "", "a jump is taken once");
});

test("JPLB 0 is no label: the script is entered at its default entry, which may be past its top", async () => {
  const { vm } = machine();
  vm.script = { name: "T", labels: {}, ops: [] };
  vm.op_JPLB("0");
  vm.op_JPSC("1_2");
  await vm.op_JPGO();
  assert.equal(vm.pc, 2, "labels[''] of 1_2");
  await vm.enter(0);
  assert.equal(vm.pc, 0);
  await vm.enter(1, "LBL_A");
  assert.equal(vm.pc, 4, "a label given wins over the default entry");
});

test("JPGO with no script set, or one the index lacks, ends the story (the way back to the title); END_ takes a jump set ahead", async () => {
  const { vm, run } = machine();
  const warned = [], had = console.warn;
  console.warn = (...a) => warned.push(a.join(" "));
  try {
    run([["MSG", "$0"], ["MSG", "$0"]]);
    await vm.op_JPGO();
    assert.equal(vm.pc, 2, "past the last command: main.js onEnd goes to the title");
    run([["MSG", "$0"]]);
    vm.op_JPSC("no_such_script");
    await vm.op_JPGO();
    assert.equal(vm.pc, 1);
    assert.match(warned.join("\n"), /jump to unknown script no_such_script/);
  } finally { console.warn = had; }
  run([["END_"]]);
  vm.op_JPSC("wik_fin");
  await vm.op_END_();
  assert.equal(vm.script.name, "wik_fin", "a script's end goes where the jump set ahead says");
  run([["END_"], ["MSG", "$0"]]);
  await vm.op_END_();
  assert.equal(vm.pc, 2, "and with none set it is the story's end");
});

test("PAGE clears the text (the page's end); WREL is a blank row, after clearing a page that was waiting to go", () => {
  const { vm, calls, text } = machine();
  vm.op_PAGE();
  assert.deepEqual(calls.map((c) => c[0]), ["clear"]);
  calls.length = 0;
  vm.op_WREL();
  assert.deepEqual(calls, [["addBreak", 1]]);
  calls.length = 0;
  text.pagePending = true;
  vm.op_WREL();
  assert.deepEqual(calls, [["clear"], ["addBreak", 1]]);
  assert.equal(text.pagePending, false);
});

test("STBR(layer, n, _, m): the fourth argument, when not negative, is the blend; the third is never read", () => {
  const { vm, run } = machine();
  run([]);
  vm.op_STCH("1", "BG01", "0", "0");
  vm.op_STBR("1", "13", "99", "28");
  assert.equal(vm.layerFor(1).blend, 28);
  vm.op_STBR("1", "13", "99", "-1");
  assert.equal(vm.layerFor(1).blend, 13);
  vm.op_STBR("1", "5", "99");
  assert.equal(vm.layerFor(1).blend, 5);
});

test("SNX4 stages the layer again with the blurred picture `<name>_XX_YY`, and leaves it when the game has no such picture", () => {
  const { vm, asked, run } = machine();
  run([]);
  vm.op_STCH("2", "BG01", "0", "0");
  const shown = vm.layerFor(2);
  vm.layers.set(2, shown);   // as the commit leaves it: on screen
  vm.pending.delete(2);
  vm.op_SNX4("2", "4", "4");
  const l = vm.layerFor(2);
  assert.notEqual(l, shown, "a copy is staged; the one on screen stays until the commit");
  assert.equal(shown.blurX ?? 0, 0);
  assert.equal(l.image, "BG01");
  assert.equal(l.blurX, 4); assert.equal(l.blurY, 4);
  const before = asked.length;
  vm.op_SNX4("2", "4", "4");
  assert.equal(asked.length, before, "the same blur again changes nothing");
  vm.op_SNX4("2", "8", "8");
  assert.equal(vm.layerFor(2).blurX, 4, "no BG01_08_08 in the table: the layer keeps its picture");
  vm.op_SNX4("7", "4", "4");
  assert.equal(vm.layerFor(7), undefined, "a layer with nothing on it is left alone");
});

test("STQK / STQS are a layer's quake and its end (Tsukihime's SQK2 / SQS2)", () => {
  const { vm, run } = machine();
  run([]);
  vm.op_STCH("3", "BG01", "0", "0");
  vm.op_STQK("3", "10", "10", "1000", "0");
  assert.ok(vm.layerFor(3).effects.quake, "the quake is on the layer");
  vm.op_STQS("3");
  assert.equal(vm.layerFor(3).effects.quake, undefined);
});

test("RAND k n sets k to a whole number from 0 to n, both ends in", () => {
  const { vm } = machine();
  const seen = new Set(), had = Math.random;
  try {
    for (const r of [0, 0.3, 0.5, 0.999999]) { Math.random = () => r; vm.op_RAND("F100", "3"); seen.add(vm.vars.F100); }
  } finally { Math.random = had; }
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3]);
});

test("S12f / S130 / S131 are engine values the scripts test; until they are read from the engine they are 0", () => {
  const { vm } = machine();
  for (const k of ["S12f", "S130", "S131"]) assert.equal(vm.getVar(k), 0, k);
  vm.vars.F010 = 7;
  assert.equal(vm.getVar("F010"), 7, "other variables are the port's");
  assert.equal(vm.getVar("5"), 5, "and a number is itself");
});

test("SELR rows and SELS: the player's row takes its slot's address; the rows are the lines' own text", async () => {
  const shown = [];
  const { vm, run } = machine({ onChoice: async (list) => { shown.push(list.map((r) => r.label)); return 1; } });
  run([["SELR", "0", "$3"], ["SELR", "1", "$4"], ["SELS", "2", "0", "L_KITCHEN", "L_STAY"], ["MSG", "$0"], ["MSG", "$1"]], { L_KITCHEN: 3, L_STAY: 4 });
  vm.op_SELR("0", "$3");
  vm.op_SELR("1", "$4");
  vm.pc = 3;
  await vm.op_SELS("2", "0", "L_KITCHEN", "L_STAY");
  assert.deepEqual(shown, [["Ir à cozinha", "Ficar"]]);
  assert.equal(vm.pc, 4, "the second row: L_STAY");
  assert.equal(vm.lastChoice, 1);
  assert.equal(vm.choosing, null);
  assert.deepEqual(vm.selRows, [], "the rows are used once");
});

test("SELS with no rows asks nothing", async () => {
  let asked = 0;
  const { vm, run } = machine({ onChoice: async () => { asked++; return 0; } });
  run([["SELS", "0", "0"]]);
  vm.pc = 1;
  await vm.op_SELS("0", "0");
  assert.equal(asked, 0);
  assert.equal(vm.pc, 1);
});

test("the commands that change nothing the port shows are known, so a script never stops at them", () => {
  const { vm } = machine();
  for (const op of ["CHPT", "RDST", "SELC", "STCM", "X341", "X259", "X3a1"]) assert.equal(typeof vm[`op_${op}`], "function", op);
  assert.equal(vm.op_X341("1", "2"), undefined);
});

test("CLO4 / CLO5 with a negative time take the window's own (300 ms)", () => {
  const { vm } = machine();
  const got = [];
  const proto = Object.getPrototypeOf(Object.getPrototypeOf(vm));
  const had4 = proto.op_CLO4, had5 = proto.op_CLO5;
  proto.op_CLO4 = (ms) => got.push(["CLO4", ms]);
  proto.op_CLO5 = (ms) => got.push(["CLO5", ms]);
  try {
    vm.op_CLO4("-1"); vm.op_CLO4("120"); vm.op_CLO5("-1");
  } finally { proto.op_CLO4 = had4; proto.op_CLO5 = had5; }
  assert.deepEqual(got, [["CLO4", "300"], ["CLO4", "120"], ["CLO5", "300"]]);
});

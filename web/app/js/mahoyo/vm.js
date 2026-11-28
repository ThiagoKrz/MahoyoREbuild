// mahoyo/vm.js - the Tsukihime port's script machine (../vm.js) running WITCH ON THE HOLY NIGHT's scripts.
//
// The two games run on the same HuneX engine and their scripts are the same language: web-dev/tools/mahoyo decompiles Mahoyo's compiled
// scripts into the text commands ../vm.js already runs (STCH, SCH2, FADS, STZ4, STMA, MSG, SEPL ...). What is left here is what Mahoyo
// does its own way:
//   JPLB / JPSC / JPGO / END_   a jump is a label and a script name set ahead, made by JPGO or by the script's end; JPGO with none set
//                               ends the story (the scene replay's way back) and goes to the title
//   PAGE / WREL                 the end of a page (the text goes) and a blank row
//   STBR(layer, n, _, m)        m (when not negative) replaces n, as ../vm.js's third argument does
//   SNX4(layer, x, y)           the blurred picture `<name>_XX_YY` on the layer (Tsukihime has no SNX4)
//   STQK / STQS                 a layer's quake (Tsukihime's SQK2 / SQS2, the same arguments)
//   SELR / SELC / SELS          a choice: rows (slot, text), then SELS's code addresses by slot
//   RAND                        a variable set to a random number from 0 to n
//   S<n> variables              the engine functions the scripts test (0x12f, 0x130, 0x131)
import { VM } from "../vm.js";
import { blurName } from "../transform.js";

const num = (s) => (s === undefined || s === "" || s === null ? undefined : Number(s));

// 11 RDST scene IDs required for the post-ending title screen (main.nso 0x6b1d0):
// 7_ex (65), 8_ex (72), 8dot5 (73), d_9 (128), nz1..nz6 (129..134), wik_fin (206).
export const POST_CLEAR_RDST = [65, 72, 73, 128, 129, 130, 131, 132, 133, 134, 206];
// Title screen BGM IDs (main.nso 0x6b2b0): 65 (0x41) before full clear, 42 (0x2a) after.
export const TITLE_BGM = { default: 65, postClear: 42 };
export const isPostClear = (rdstSet) => !!rdstSet && POST_CLEAR_RDST.every((id) => rdstSet.has(id));

// Mahoyo's commands that remain no-ops in the VM (visual/UI effects handled by other fronts or native-only helpers).
// See web-dev/tools/mahoyo/re/xcommands.json and docs/frentes/01-engenharia-reversa.md for main.nso addresses.
const QUIET = ["SELC", "STCM", "X111", "X112", "X118", "X122", "X14b", "X158", "X220", "X221", "X222", "X223", "X258", "X259",
  "X25b", "X274", "X279", "X27a", "X300", "X340", "X341", "X380", "X381", "X390", "X391", "X392", "X3a0", "X3a1"];
const MAHOYO_WINDOW_VARS = new Set(["F1108", "F1109"]);

export class MahoyoVM extends VM {
  constructor(opts) {
    super(opts);
    this.nextScript = null;
    this.nextLabel = "";
    this.selRows = [];
    this.onUnlock = opts?.onUnlock || null;
    this.rdstSeen = new Set();
    this.chaptersCleared = new Set();
    this.teatimeSeen = new Set();
    this.cgUnlocked = new Set();
    this.chapterMark = 0;
    this.windowType = 0;
    this.staffrollLock = false;
    this.fromArchive = false;
    this.langId = opts?.langId ?? 0;
    this.wikSelectPending = false;
    this.onTeaTime = opts?.onTeaTime || null;
    this.onWikSelect = opts?.onWikSelect || null;
    for (const op of QUIET) if (!this[`op_${op}`]) this[`op_${op}`] = () => {};
  }

  async init() {
    await super.init({ loadLegacyNavigation: false });
    // The empty gallery still keeps the legacy IMG-name fallback from changing the unlocks.
    this.gallery = { cg: [] };
    this.unlocks.install(this.gallery);
    // a sprite's expression is drawn over its body: the renderer composes the two into the expression's picture (renderer.js load)
    try { this.gfx.faces = await (await fetch("/assets/faces.json")).json(); } catch { this.gfx.faces = {}; }
    // pictures with their four languages stacked (renderer.js upload)
    try { this.gfx.stacks = await (await fetch("/assets/stacks.json")).json(); } catch { this.gfx.stacks = {}; }
  }

  setVar(k, v) {
    super.setVar(k, v);
    if (MAHOYO_WINDOW_VARS.has(k)) this.applyWindow();
  }

  applyWindow() {
    const g = (k) => this.getVar(k);
    this.text.setWindow?.({
      style: g("F1105"), x: g("F1106"), y: g("F1107"), rows: g("F1108"), enStyle: g("F1109"),
      style2: g("F1111"), x2: g("F1112"), y2: g("F1113"),
    });
    if (!!this.text.intro !== (g("F1104") === 1)) this.text.setIntro?.(g("F1104") === 1);
    this.text.noteOn = g("F1110") >= 1;
  }

  getVar(k) {
    if (typeof k === "string" && /^S[0-9a-f]+$/.test(k)) return this.engineValue(k.slice(1));
    return super.getVar(k);
  }
  // Engine condition functions from main.nso:
  //   0x12f (IFLA, 0x5789c -> 0x10010): wik_fin credits variant (0 = JP/original img7020/7021, 1 = localized img7120/7121).
  //   0x130 (IFSC, 0x58e18 -> 0x295a0): returns 0 in Switch main.nso; 1 guards ambient SEPL when jumping into c_5/c_7/c_8/c_9.
  //   0x131 (IFP4, 0x58ce0): platform visual-tuning variant (0 = Switch baseline, 1 = PS4).
  engineValue(id) {
    if (id === "12f") return this.langId ? 1 : 0;
    if (id === "130") return this.fromArchive ? 1 : 0;
    if (id === "131") return 0;
    return 0;
  }

  // ---- progress, unlocks and system flags (main.nso) -----------------------------------------------------
  // CHPT (0x10e): chapter boundary marker (1, 2, or 8).
  op_CHPT(n) { this.chapterMark = num(n) ?? 0; }
  // RDST (0x128, main.nso 0x57b30 -> 0x6ecd0): marks scene id (0..255) read in system save bitmap (*0x6313d8 + 0x104).
  op_RDST(id) {
    const n = num(id);
    if (n === undefined || n < 0 || n > 255) return;
    this.rdstSeen.add(n);
    this.onUnlock?.("rdst", n);
  }
  // X138 (ATSV, main.nso 0x583c8): marks chapter/route clear (1..14 main, 18..24 side stories, 25=1dot5, 26=8dot5).
  op_X138(id) {
    const n = num(id);
    if (n === undefined) return;
    this.chaptersCleared.add(n);
    this.onUnlock?.("chapter", n);
  }
  // X228 (STCG, main.nso 0x5a718 -> 0x45010): explicitly unlocks a CG in CGmode seen bitmap (*0x631680).
  op_X228(name) {
    if (!name) return;
    const stem = String(name).toLowerCase();
    this.cgUnlocked.add(stem);
    this.onUnlock?.("cg", stem);
  }
  // X120 (XSOF, main.nso 0x588c8) / X121 (XRSM, main.nso 0x588a0): staffroll skip/auto lock and restore.
  op_X120() {
    this.staffrollLock = true;
    if (!this.forceSkip && !this.skipUntil) { this.skip = false; this.auto = false; }
  }
  op_X121() { this.staffrollLock = false; }
  // X154 (WNTY, main.nso 0x57d90 -> 0x1abc0): text window style (0 = teatime/special, 1 = standard ADV).
  op_X154(type) { this.windowType = num(type) ?? 0; }

  // A script entered with no label starts at its default entry (one script has it past its top).
  async enter(i, label) {
    await super.enter(i, label);
    const def = this.script?.labels?.[""];
    if (!label && def !== undefined) this.pc = def;
  }

  // ---- jumps ----------------------------------------------------------------------------------------------
  op_JPLB(label) { this.nextLabel = label && label !== "0" ? label : ""; }
  // In Mahoyo's CHS bytecode (wik_select_*, test_script, archive, teatime*), JPSC (0x0F3) jumps immediately using nextLabel.
  async op_JPSC(name) {
    this.nextScript = String(name || "").toLowerCase() || null;
    if (this.nextScript) return this.op_JPGO();
  }
  async op_JPGO() {
    const name = this.nextScript, label = this.nextLabel;
    this.nextScript = null;
    this.nextLabel = "";
    const i = name ? this.index.names.indexOf(name) : -1;
    if (i < 0) {
      if (name) console.warn("jump to unknown script", name);
      this.endInstant();
      this.pc = this.script.ops.length;   // the end: back to the title (main.js onEnd)
      return;
    }
    await this.op_JUMP(String(i), label || undefined);
  }
  async op_END_() {
    if (this.nextScript) return this.op_JPGO();
    this.endInstant();
    this.pc = this.script.ops.length;
  }

  // ---- text -----------------------------------------------------------------------------------------------
  op_PAGE() {
    this.text.pagePending = false;
    this.text.clear();
  }
  op_WREL() {
    if (this.text.pagePending) { this.text.pagePending = false; this.text.clear(); }
    // Single-row Ploys balloons (F1108 = 1) emit a leading WREL before MSG; balloonLayout already centres them on y.
    if (this.text.balloon === true && Array.isArray(this.text.lines) && !this.text.lines.length) return;
    this.text.addBreak(1);
  }
  // CLO4 / CLO5 with -1: the window's own time
  op_CLO4(ms) { return super.op_CLO4(num(ms) < 0 ? "300" : ms); }
  op_CLO5(ms) { return super.op_CLO5(num(ms) < 0 ? "300" : ms); }

  // ---- layers ---------------------------------------------------------------------------------------------
  op_STBR(id, a, _b, c) { return super.op_STBR(id, a, c); }
  // The layer is staged again with the blurred picture (the one on screen stays until the commit puts the new one up, as SCH2's do).
  op_SNX4(id, bx, by) {
    this.ringLayer?.();
    const n = Number(id), base = this.layerFor(n);
    if (!base || !base.image) return;
    const x = num(bx) ?? 0, y = num(by) ?? 0;
    if (base.blurX === x && base.blurY === y) return;
    // a pair the game has no picture for leaves the layer on the one it has (as a motion track's blur does: animation.js)
    if ((x || y) && !this.gfx.images?.[String(blurName(base.image, x, y)).toUpperCase()]) return;
    let l = base;
    if (this.layers.get(n) === base) {
      l = Object.assign(Object.create(Object.getPrototypeOf(base)), base);
      this.copyLayer(l, base, this.now());
      l.blend = base.blend;
    }
    l.blurX = x;
    l.blurY = y;
    this.setPicture(l, base.image, x, y);
    this.pending.set(n, l);
    this.removed.delete(n);
  }
  op_STQK(id, ...args) { this.layerEffect(id, "quake", args); }
  op_STQS(id) { this.stopEffect(id, "quake"); }

  // ---- variables ------------------------------------------------------------------------------------------
  op_RAND(k, n) { this.setVar(k, Math.floor(Math.random() * ((num(n) ?? 0) + 1))); }

  // ---- tea time & WIK choices -----------------------------------------------------------------------------
  // X13c (TTCT, main.nso 0x57c6c -> 0x73e50): chapter intermission Tea Time screen (teatime1..c, id = 1..13).
  async op_X13c(id) {
    const n = num(id);
    this.endInstant();
    if (!this.forceSkip && !this.skipUntil) {
      if (this.skip) this.onSkipEnd?.();
      this.skip = false;
      this.auto = false;
    }
    if (n !== undefined) {
      this.teatimeSeen.add(n);
      this.onUnlock?.("teatime", n);
    }
    if (this.skipUntil || !this.onTeaTime) return;
    if (this.script) this.remember?.(true);
    const choice = await this.onTeaTime(n ?? 1);
    if (choice === "title" && this.script) {
      this.pc = this.script.ops.length;
    }
  }

  // X164: WIK 14-suspect visual culprit selection (wik_select_v / wik_select_y), immediately followed by SELS.
  op_X164() { this.wikSelectPending = true; }

  // ---- choices --------------------------------------------------------------------------------------------
  op_SELR(slot, id) { this.selRows.push({ slot: num(slot) ?? this.selRows.length, text: this.textOf(id) }); }
  async op_SELS(_mode, _x, ...targets) {
    this.endInstant();
    const wikSelect = this.wikSelectPending;
    this.wikSelectPending = false;
    const rows = this.selRows.slice();
    this.selRows = [];
    if (wikSelect && !rows.length) {
      const valid = targets.filter((t) => t && t !== "-1");
      if (!valid.length) return;
      this.choosing = { pc: this.pc - 1, list: valid.map((_, i) => ({ value: i, text: `Suspect ${i + 1}` })) };
      this.remember?.(true);
      const n = this.skipUntil ? 0 : (this.onWikSelect ? await this.onWikSelect(valid.length) : 0);
      this.choosing = null;
      this.lastChoice = n;
      const label = valid[n] ?? valid[0];
      if (label && this.script.labels[label] !== undefined) this.goto(label);
      return;
    }
    if (!rows.length) return;
    this.choosing = { pc: this.pc - 1, list: rows.map((r) => ({ value: r.slot, text: r.text })) };
    this.remember?.(true);
    this.text.logChoice?.(rows.map((r) => r.text), this.rowSkips());
    const n = this.skipUntil ? 0 : (this.onChoice ? await this.onChoice(rows.map((r) => ({ label: r.text, locked: false }))) : 0);
    this.choosing = null;
    this.lastChoice = n;
    const label = targets[rows[n]?.slot ?? n];
    if (label && this.script.labels[label] !== undefined) this.goto(label);
  }
}

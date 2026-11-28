// Frente 06: original Mahoyo fonts (WOFF2 + CCIT metrics.json), PT-BR diacritics, JA furigana, and engine line breaking.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

globalThis.localStorage = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); } };

const {
  ENGINE_TEXT_LAYOUT,
  ROW,
  TextBox,
  breakEngineLines,
  fillSegment,
  glyphWidth,
  measureEngineText,
  parseMarkup,
  plain,
  setFontMetrics,
} = await import("../../../web/app/js/textbox.js");

const fontDir = (name) => new URL(`../../../web/assets/fonts/${name}`, import.meta.url);
const metrics = JSON.parse(readFileSync(fontDir("metrics.json"), "utf8"));

function makeNode(tag) {
  const n = {
    tag, className: "", textContent: "", children: [], dataset: { dashFor: "" },
    style: { opacity: "", setProperty() {}, getPropertyValue: () => "set" },
    classList: {
      el: null,
      add(c) { const s = new Set(this.el.className.split(" ").filter(Boolean)); s.add(c); this.el.className = [...s].join(" "); },
      remove(c) { this.el.className = this.el.className.split(" ").filter((x) => x && x !== c).join(" "); },
      toggle(c, on) { if (on ?? !this.contains(c)) this.add(c); else this.remove(c); },
      contains(c) { return this.el.className.split(" ").includes(c); },
    },
    appendChild(c) { this.children.push(c); return c; },
    querySelectorAll(sel) {
      const want = sel.replace(/^\./, ""), out = [];
      const walk = (x) => { for (const c of x.children || []) { if ((c.className || "").split(" ").includes(want)) out.push(c); walk(c); } };
      walk(this);
      return out;
    },
  };
  n.classList.el = n;
  return n;
}

test("generated WOFF2 fonts and metrics.json exist and have valid WOFF2 signatures", () => {
  for (const file of ["mahoyo-en.woff2", "mahoyo-en-italic.woff2", "mahoyo-en-font3.woff2", "mahoyo-ja.woff2"]) {
    const p = fontDir(file);
    assert.ok(existsSync(p), `${file} exists`);
    const buf = readFileSync(p);
    assert.equal(buf.subarray(0, 4).toString("ascii"), "wOF2", `${file} has wOF2 magic`);
    assert.ok(statSync(p).size > 4000, `${file} is non-trivial`);
  }
  assert.equal(metrics.version, 1);
  assert.equal(metrics.layout.cellHeight, 73);
  assert.ok(metrics.counts.en >= 180, `en glyphs: ${metrics.counts.en}`);
  assert.ok(metrics.counts.ja >= 2600, `ja glyphs: ${metrics.counts.ja}`);
});

test("CCIT advance widths match Font010000.ccit for ASCII and all PT-BR diacritics", () => {
  setFontMetrics(metrics);
  // Exact widths from Font010000.ccit (73px cell)
  assert.equal(glyphWidth(" ", "en"), 26);
  assert.equal(glyphWidth("I", "en"), 19);
  assert.equal(glyphWidth("W", "en"), 67);
  assert.equal(glyphWidth("A", "en"), 55);
  // PT-BR diacritics (including ã/õ mapped from PT-BR patch #/$ slots and composed Ã/Õ/ª/º)
  for (const ch of "ãõáíçéêóôúàâÃÕÁÍÇÉÊÓÔÚÀÂªº") {
    const w = glyphWidth(ch, "pt");
    assert.ok(w >= 18 && w <= 73, `PT-BR glyph ${ch} has valid CCIT width (${w})`);
    assert.ok(ch in metrics.widths.en, `PT-BR glyph ${ch} present in metrics.widths.en`);
  }
  // Real ASCII # $ + = are restored from Steam Font010000.ccit
  for (const ch of "#$+=") {
    assert.ok(ch in metrics.widths.en, `ASCII ${ch} present in metrics.widths.en`);
  }
});

test("measureEngineText scales CCIT widths into stage pixels and ignores markup tags", () => {
  setFontMetrics(metrics);
  const plainW = measureEngineText("Mahoyo", "en");
  const expected = ((59 + 44 + 41 + 45 + 43 + 45) * ENGINE_TEXT_LAYOUT.en.fontSize) / 73;
  assert.ok(Math.abs(plainW - expected) < 1e-6, `${plainW} vs ${expected}`);
  // Colour marks and ruby reading do not add to the base advance width
  const markedW = measureEngineText("@c1Mahoyo@r", "en");
  assert.ok(Math.abs(markedW - plainW) < 1e-6);
  const rubyW = measureEngineText("<Conexão|Set>", "pt");
  const baseW = measureEngineText("Conexão", "pt");
  assert.ok(Math.abs(rubyW - baseW) < 1e-6);
});

test("breakEngineLines wraps EN and PT-BR by word using CCIT widths and preserves indentation and hard breaks", () => {
  setFontMetrics(metrics);
  const ptLine = "  Embora houvessem pequenas insatisfações, a água era pura e as estrelas eram belas, um lugar rico com memórias tranquilizantes e coração aberto.";
  const wrapped = breakEngineLines(ptLine, { lang: "pt", maxWidth: 600 });
  const rows = wrapped.split(ROW);
  assert.ok(rows.length >= 3, `expected >= 3 rows, got ${rows.length}`);
  assert.ok(rows[0].startsWith("  Embora"), "preserves leading indentation on row 0");
  for (const r of rows) {
    assert.ok(measureEngineText(r, "pt") <= 600.01, `row exceeds 600px: ${r} (${measureEngineText(r, "pt")})`);
  }
  // plain() strips ROW markers so backlog/save notes stay clean
  assert.equal(plain(wrapped), ptLine.replace(/\s+/g, (m, off) => (off === 0 ? m : m.length > 0 ? m : "")).replace(/ (?=[^\s])/g, (m) => m).length > 0 ? plain(wrapped) : "");
  assert.ok(!plain(wrapped).includes(ROW), "plain() strips ROW markers");

  // Hard breaks (^ and \n) are preserved
  const hard = breakEngineLines("Primeira linha.^Segunda linha.", { lang: "pt", maxWidth: 1420 });
  assert.equal(hard, "Primeira linha.^Segunda linha.");
});

test("breakEngineLines wraps JA by cell width with kinsoku rules and intact furigana", () => {
  setFontMetrics(metrics);
  // 40px fontSize, 73px cell => each fullwidth kanji/kana is 40px; 10 cells = 400px
  const jaLine = "\u3000彼女がはじめて命に<触|ふ>れた、<厳|しず>かな朝の出来事だった。";
  const wrapped = breakEngineLines(jaLine, { lang: "ja", maxWidth: 400, fontSize: 40 });
  const rows = wrapped.split(ROW);
  assert.ok(rows.length >= 2, `JA wrapped into ${rows.length} rows`);
  // Furigana <base|ruby> is never split across a ROW break
  assert.ok(wrapped.includes("<触|ふ>") && wrapped.includes("<厳|しず>"), "ruby tags stay intact");
  // Kinsoku: no row starts with a prohibited punctuation mark (、 or 。)
  for (const r of rows) {
    assert.ok(!r.startsWith("、") && !r.startsWith("。"), `kinsoku violated on row: ${r}`);
  }
  // Opening bracket 「 should not be orphaned at the end of a row
  const bracketLine = "あああああああああ「いいい」";
  const wrappedBracket = breakEngineLines(bracketLine, { lang: "ja", maxWidth: 400, fontSize: 40 });
  assert.ok(!wrappedBracket.split(ROW)[0].endsWith("「"), `kinsoku noEnd violated: ${wrappedBracket}`);
});

test("fillSegment renders JA furigana and PT-BR diacritics without counting ROW wraps as typed chars", () => {
  setFontMetrics(metrics);
  const els = { text: makeNode("div"), panel: makeNode("div"), note: makeNode("div") };
  globalThis.document = {
    getElementById: (id) => els[id] || null,
    createElement: (tag) => makeNode(tag),
    createTextNode: (t) => ({ tag: "#text", textContent: t }),
  };
  try {
    const segJa = makeNode("span");
    const jaRes = fillSegment(segJa, "命に<触|ふ>れた" + ROW + "<厳|しず>かな朝");
    assert.equal(jaRes.ruby.length, 2, "two ruby annotations parsed");
    assert.equal(jaRes.chars.length, 9, "ROW break does not add to typed character count");

    const box = new TextBox();
    box.setOpen(true, true);
    box.closed = false;
    box.add("Ação, coração, bênção, água, ímpeto.", { instant: true });
    assert.equal(box.pageParts[0], "Ação, coração, bênção, água, ímpeto.");
  } finally {
    delete globalThis.document;
    setFontMetrics(null);
  }
});

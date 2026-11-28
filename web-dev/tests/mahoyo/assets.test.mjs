// Mahoyo's files in web/assets against what its scripts ask for: every command is one the port runs, and every picture, voice, sound effect and
// piece of music a script names is there. These read web/assets (made by web-dev/tools/mahoyo/build.py, not in the repository) and are skipped
// without it. The smoke test (web-dev/smoketest) runs the same scripts; this is the part of it that needs no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

globalThis.localStorage = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); }, removeItem(k) { delete this.store[k]; } };
const { MahoyoVM } = await import("../../../web/app/js/mahoyo/vm.js");

const ASSETS = new URL("../../../web/assets/", import.meta.url);
const has = existsSync(new URL("scripts/index.json", ASSETS)) && existsSync(new URL("stacks.json", ASSETS));
const skip = has ? false : "web/assets is not Mahoyo's (build.py makes it)";
const json = (p) => JSON.parse(readFileSync(new URL(p, ASSETS), "utf8"));
const names = (dir, ext) => new Set(readdirSync(new URL(dir, ASSETS)).filter((n) => n.endsWith(ext)).map((n) => n.slice(0, -ext.length)));

let index, scripts;
if (has) {
  index = json("scripts/index.json");
  scripts = index.names.map((_, i) => json(`scripts/${i}.json`));
}
const ops = function* (pick) { for (const s of scripts) for (const o of s.ops) if (pick.includes(o[0])) yield [s.name, o]; };

test("the index names the 250 scripts, each once, and each file is the script it names", { skip }, () => {
  assert.equal(index.names.length, 250);
  assert.equal(new Set(index.names).size, 250);
  index.names.forEach((n, i) => assert.equal(scripts[i].name.toLowerCase(), n.toLowerCase(), `scripts/${i}.json`));
  assert.ok(index.start >= 0 && index.start < 250, "the story's first script");
});

test("every command in every script is one the port runs (Mahoyo's own, the port's, or one known to change nothing on screen)", { skip }, () => {
  const vm = new MahoyoVM({ gfx: {}, audio: {}, text: {} });
  const unknown = new Map();
  for (const s of scripts) for (const o of s.ops) {
    if (typeof vm[`op_${o[0]}`] === "function") continue;
    unknown.set(o[0], (unknown.get(o[0]) || 0) + 1);
  }
  assert.deepEqual([...unknown], [], "commands with no op_ method");
});

test("every jump a script sets ahead (JPSC) names a script of the index, and every label it names (JPLB) is in that script", { skip }, () => {
  const byName = new Map(index.names.map((n, i) => [n.toLowerCase(), scripts[i]]));
  const bad = [];
  for (const s of scripts) {
    let label = "";
    for (const o of s.ops) {
      if (o[0] === "JPLB") label = o[1] && o[1] !== "0" ? o[1] : "";
      if (o[0] !== "JPSC") continue;
      const to = byName.get(String(o[1] || "").toLowerCase());
      if (!to) bad.push(`${s.name}: JPSC ${o[1]}`);
      else if (label && to.labels[label] === undefined) bad.push(`${s.name}: ${o[1]} has no label ${label}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("every picture STCH and SCH2 put up is in the picture table and has its file, or is an expression whose own tiles and body both do", { skip }, () => {
  const table = new Set(Object.keys(json("images.json")).map((k) => k.toUpperCase()));
  const faces = json("faces.json");
  const files = new Set([...names("img/", ".avif")].map((n) => n.toUpperCase()));
  const missing = new Set();
  for (const [name, o] of ops(["STCH", "SCH2"])) {
    const pic = String(o[2] || "").toUpperCase();
    if (!pic || /^-?\d+$/.test(pic) || pic.startsWith("$")) continue;
    if (!table.has(pic)) missing.add(`${name}: ${pic} (not in images.json)`);
    else if (!files.has(pic)) missing.add(`${name}: ${pic} (no file)`);
    else if (faces[pic] && !files.has(faces[pic].toUpperCase())) missing.add(`${name}: ${pic} (no body ${faces[pic]})`);
  }
  assert.deepEqual([...missing], []);
});

test("every voice, sound effect and piece of music a script plays has its file", { skip }, () => {
  const voices = names("voice/", ".ogg"), se = names("se/", ".ogg"), bgm = names("bgm/", ".ogg");
  const table = json("audio_tables.json").bgm;
  const missing = new Set();
  for (const [name, o] of ops(["VPLY", "VPL2", "SEPL", "MPLY"])) {
    if (o[0] === "SEPL") { if (o[3] && !se.has(o[3].toUpperCase())) missing.add(`${name}: se ${o[3]}`); continue; }
    if (o[0] === "MPLY") {
      // MPLY n plays the sound archive's entry n - 1 (CONTINUAR_AQUI.md: 1 = m01, 2 = m01s, the opening's)
      const file = table[String(Number(o[1]) - 1)];
      if (!file || !bgm.has(file)) missing.add(`${name}: MPLY ${o[1]} (${file})`);
      continue;
    }
    if (o[1] && !voices.has(o[1])) missing.add(`${name}: voice ${o[1]}`);
  }
  assert.deepEqual([...missing], []);
});

test("the pictures with their languages stacked are in the table, and their block is the table's height", { skip }, () => {
  const images = json("images.json"), stacks = json("stacks.json");
  assert.equal(Object.keys(stacks).length, 74);
  for (const [name, h] of Object.entries(stacks)) {
    assert.ok(images[name], name);
    assert.equal(images[name][1], h, `${name}: a block is the picture the table describes`);
  }
});

test("each expression in faces.json is drawn over a body of the same pose (`<pose>_00_B`)", { skip }, () => {
  const faces = json("faces.json");
  assert.ok(Object.keys(faces).length > 3000);
  for (const [face, body] of Object.entries(faces)) {
    assert.match(body, /_B$/, face);
    assert.equal(face.split("_").slice(0, 3).join("_"), body.split("_").slice(0, 3).join("_"), `${face} -> ${body}`);
  }
});

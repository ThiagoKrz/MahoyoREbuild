#!/usr/bin/env node
// check.mjs: the Tsukihime port's own tests, run against this repository.
//
//     node web-dev/tests/tsukihime/check.mjs            run them; fail only on a test that fails and is not in known-failures.json
//     node web-dev/tests/tsukihime/check.mjs --write    write known-failures.json from what fails now
//
// These are TsukiREbuild's tests as they came (web-dev/tests/tsukihime/*.test.mjs). Most of them check the shared engine and still pass here;
// the rest check what is Tsukihime's alone (its pictures, scripts and tables in web/assets, its flowchart, opening page, apps and languages)
// or what Mahoyo changed on purpose (the scale of 1, the three languages, the sprites' pivots), and fail against Mahoyo's files and code.
// Those are listed by name in known-failures.json, so this run still says when a change to the engine breaks one that passed. The default
// suite, `node --test web-dev/tests/*.test.mjs web-dev/tests/mahoyo/*.test.mjs`, leaves this folder out.
import { run } from "node:test";
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KNOWN = path.join(HERE, "known-failures.json");
const files = readdirSync(HERE).filter((n) => n.endsWith(".test.mjs")).sort().map((n) => path.join(HERE, n));
const failed = {};
let passed = 0, skipped = 0;
for await (const ev of run({ files, concurrency: true })) {
  if (ev.type === "test:pass" && ev.data.details?.type !== "suite") { if (ev.data.skip) skipped++; else passed++; }
  if (ev.type === "test:fail" && ev.data.details?.type !== "suite") {
    const file = path.basename(ev.data.file || "?");
    // A failure before the test file runs is reported with the file's absolute path as its name.
    const name = ev.data.name;
    const id = path.win32.isAbsolute(name) && path.win32.basename(name) === file ? "<test file>" : name;
    (failed[file] ||= []).push(id);
  }
}
for (const k of Object.keys(failed)) failed[k] = [...new Set(failed[k])].sort();
const count = (o) => Object.values(o).reduce((n, v) => n + v.length, 0);

if (process.argv.includes("--write")) {
  const sorted = Object.fromEntries(Object.keys(failed).sort().map((k) => [k, failed[k]]));
  writeFileSync(KNOWN, JSON.stringify(sorted, null, 1) + "\n");
  console.log(`${passed} pass, ${skipped} skipped, ${count(failed)} known failures written to known-failures.json`);
  process.exit(0);
}

const known = existsSync(KNOWN) ? JSON.parse(readFileSync(KNOWN, "utf8")) : {};
const fresh = [], mended = [];
for (const [file, names] of Object.entries(failed)) for (const n of names) if (!known[file]?.includes(n)) fresh.push(`${file}: ${n}`);
for (const [file, names] of Object.entries(known)) for (const n of names) if (!failed[file]?.includes(n)) mended.push(`${file}: ${n}`);
console.log(`${passed} pass, ${skipped} skipped, ${count(failed)} fail (${count(known)} known)`);
if (mended.length) console.log(`\nknown failures that pass now (run with --write to take them off the list):\n  ${mended.join("\n  ")}`);
if (fresh.length) console.log(`\nNEW failures:\n  ${fresh.join("\n  ")}`);
process.exit(fresh.length ? 1 : 0);

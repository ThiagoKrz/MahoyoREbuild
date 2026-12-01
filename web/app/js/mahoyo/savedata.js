// mahoyo/savedata.js - the opening page's SAVE DATA (mahoyo/home.js): the port's saves to and from a file, the original game's saves read in, the 100%
// save, and REMOVE DATA. The TsukiRe's savefile.js, for Mahoyo.
//
// What the port keeps, and where:
//   progress   localStorage tsuki.globals (the global flags), tsuki.readBlocks and tsuki.read (what has been read: vm.js), tsuki.unlocks.v1
//   config     localStorage mahoyo.settings (main.js), tsuki.volumes (audio.js)
//   saves      IndexedDB (store.js): slot.0 .. slot.35 (nine pages of four), autosaves, quicksave
// Never in a file, and left alone by everything here (LOCAL): the keys, the voice samples, the language, the page's and the touch hint's notes.
//
// The file Export writes is the port's own (mahoyo-saves.json, FORMAT): the original game's files cannot be written yet. The Switch version's
// savedata000 is plain (no compression, no cipher) but its system data, where progress and config are, has not been decoded; the PC version's
// .sud keeps everything after its header compressed or ciphered, and its progress is in Witch.gdb, ciphered (docs/frentes/05: "Formatos de
// save"). What can be read of them is read: each record's message and date (and on PC its picture), which become bookmarks of the port the way
// the 100% save's are (save100.json, steamsave.py): the script replayed fast from its start up to that message (main.js loadJump).
//
// Every import puts the browser's own state aside first (OWN: progress, config and saves as they were), unless something imported is already
// loaded (then they are aside already), and REMOVE DATA puts them back as they were. All of it then loads the page again (home.js).
import { store } from "./store.js";

export const FILE_NAME = "mahoyo-saves.json";
export const FORMAT = "MahoyoREbuild saves";
export const PROGRESS = ["tsuki.globals", "tsuki.readBlocks", "tsuki.read", "tsuki.unlocks.v1", "mahoyo.extras.v1", "mahoyo.cleared", "mahoyo.speakers"];
export const CONFIG = ["mahoyo.settings", "tsuki.volumes"];
export const LOCAL = ["mahoyo.keys", "tsuki.voiceSamples", "tsuki.lang", "tsuki.english", "mahoyo.home.tab", "mahoyo.touch.hint", "mahoyo.imported"];
export const SLOTS = 36;                            // nine pages of four (mahoyo/ui.js PAGES, PER_PAGE)
export const NOTE = "mahoyo.home.loaded";           // (session storage: the line SAVE DATA shows after the page loads again)
const OWN_LABEL = "mahoyo.imported";                 // localStorage: what is loaded before restoring the browser's own state
const OWN = "own";                                  // store.js: the browser's own state, put aside
const isSave = (k) => /^slot\.\d+$/.test(k) || k === "autosaves" || k === "quicksave";

const LOCAL_KEYS = [...PROGRESS, ...CONFIG];
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const VERSION = 1;
let replaced = false, writing = false, pending = Promise.resolve();
// Until the page reloads, its in-memory state must not be saved over a replacement.
export const savesReplaced = () => replaced || writing;

function withSaveData(action) {
  const locks = globalThis.navigator?.locks;
  const result = pending.then(() => locks ? locks.request("mahoyo.save-data", action) : action());
  pending = result.catch(() => {});
  return result;
}

// ---- the browser's state ---------------------------------------------------------------------------------------
// { local: { key: stored string or null }, saves: { key: value } }
export async function snapshot(storage = globalThis.localStorage) {
  const local = {};
  for (const k of LOCAL_KEYS) local[k] = storage.getItem(k);
  const saves = {};
  for (const k of (await store.keys()).filter(isSave)) saves[k] = await store.get(k);
  return { local, saves };
}

// Has the game been played here? A save of any kind, or a line read.
export function hasProgress(snap) {
  const s = snap.saves || {};
  if (Object.keys(s).some((k) => k.startsWith("slot.") && s[k]) || s.quicksave || (s.autosaves || []).length) return true;
  return readCount(snap.local?.["tsuki.read"]) > 0;
}
// The lines marked read in a tsuki.read value (base64 of a bit a line).
export function readCount(b64) {
  let n = 0;
  try { const s = atob(b64 || ""); for (let i = 0; i < s.length; i++) { let c = s.charCodeAt(i); while (c) { n += c & 1; c >>= 1; } } } catch { /* none */ }
  return n;
}

export function importedLabel(storage = globalThis.localStorage) {
  try {
    const label = JSON.parse(storage.getItem(OWN_LABEL) ?? "null");
    return typeof label === "string" ? label : null;
  } catch { return null; }
}
export const hasImported = (storage = globalThis.localStorage) => importedLabel(storage) !== null;

// ---- the port's own file ---------------------------------------------------------------------------------------
// The file of what the browser holds now, as UTF-8 bytes, or null when the game has not been played here.
export async function exportSaves(storage = globalThis.localStorage) {
  const snap = await withSaveData(() => snapshot(storage));
  if (!hasProgress(snap)) return null;
  const file = { format: FORMAT, version: VERSION, made: new Date().toISOString(), local: snap.local, saves: snap.saves };
  return new TextEncoder().encode(JSON.stringify(file));
}

// ---- reading a file --------------------------------------------------------------------------------------------
// What a file brings: { kind: "port" | "switch" | "pc", label, local?, saves }. Throws an Error whose message is for the player (in English: the
// page looks it up, sitewords). files: one or more { name, bytes }; tables: { names, lines } (scripts/index.json names, msgindex.json).
export function needsBookmarkIndex(files) {
  if (files.length === 1 && looksJson(files[0].bytes)) return false;
  return (files.length === 1 && files[0].bytes.length === SWITCH.size) || files.some((f) => isSud(f.bytes));
}

export function readFiles(files, tables) {
  if (files.length === 1 && looksJson(files[0].bytes)) return readPortFile(files[0].bytes);
  if (files.length === 1 && files[0].bytes.length === SWITCH.size) return readSwitch(files[0].bytes, tables);
  const sud = files.filter((f) => isSud(f.bytes));
  if (sud.length) return readSud(sud, tables);
  throw Error("That is not a save file this page can read.");
}
const looksJson = (bytes) => {
  const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  for (let i = start; i < bytes.length; i++) {
    const c = bytes[i];
    if (c !== 0x09 && c !== 0x0a && c !== 0x0d && c !== 0x20) return c === 0x7b;
  }
  return false;
};

// The VM restores this string as HTML. Allow the tags and inert attributes emitted by the textbox.
const TEXT_TAG = /<\/(?:span|i|sup|ruby|rt)>|<(?:span|i|sup|ruby|rt)(?: (?:class|data-(?:line|k|t|n|at|len|dash-for))="[\w -]*"| style="(?:(?:opacity|width|left|top|background-position|--dash-join|--dash-end|--n): [-.\d a-z%]+; ?)*")*>/g;
const safeText = (html) => html == null || (typeof html === "string" && !html.replace(TEXT_TAG, "").includes("<"));
const natural = (n) => Number.isSafeInteger(n) && n >= 0;
const optionalList = (v) => v == null || Array.isArray(v);

function validRecord(rec) {
  if (!isMap(rec) || !natural(rec.script) || !safeText(rec.html)) return false;
  if (rec.thumb != null && rec.thumb !== "" &&
      !(typeof rec.thumb === "string" && /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/]+=*$/i.test(rec.thumb))) return false;
  if (rec.jump === true) return natural(rec.until);
  return natural(rec.pc) && Array.isArray(rec.layers) && rec.layers.every(isMap) &&
    [rec.pending, rec.ghosts, rec.removed, rec.page, rec.choices].every(optionalList);
}

export function readPortFile(bytes) {
  const damaged = () => Error("That save file is damaged; nothing was changed.");
  let f;
  try { f = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { throw damaged(); }
  if (!isMap(f) || f.format !== FORMAT) throw Error("That is not a save file this page can read.");
  if (f.version !== VERSION) throw Error("This version of the save file is not supported.");
  if (!isMap(f.local) || !isMap(f.saves)) throw damaged();
  const local = {};
  for (const k of LOCAL_KEYS) {
    const v = f.local[k] ?? null;
    if (v !== null && typeof v !== "string") throw damaged();
    local[k] = v;
  }
  const saves = {};
  for (const [k, v] of Object.entries(f.saves)) {
    if (!isSave(k) || v === null) continue;
    if (k === "autosaves" ? !Array.isArray(v) || !v.every(validRecord) : !validRecord(v)) throw damaged();
    saves[k] = v;
  }
  return { kind: "port", label: FILE_NAME, local, saves };
}

// A message as the game keeps it ("@i$003023@i@a1$003024", "$024121"): its first line's number, which msgindex.json places.
export function lineOf(msg) { const m = /\$(\d+)/.exec(msg || ""); return m ? Number(m[1]) : null; }
// The record of a save made at that message: the script replayed from its start up to the command showing it (main.js loadJump). script: the
// script's number where the file names it (the PC's), else the line's own.
function jumpRecord(msg, when, tables, script = null) {
  const line = lineOf(msg), at = line === null ? null : tables.lines[String(line)];
  if (at && (script === null || at[0] === script)) return { jump: true, script: at[0], until: at[1], msg, when };
  if (script !== null) return { jump: true, script, until: 0, msg, when };   // (no message: the script's start, as steamsave.py makes it)
  return null;
}

// The Switch version's savedata000 (Ryujinx: bis/user/save/<folder of 010012a017f18000>/0/savedata000): the system data, then 138 records.
export const SWITCH = { size: 0x3fb800, records: 0x1c00, stride: 0x7600, count: 138, msg: 0x36c8, msgSize: 0x100, date: 0x6d88 };
const cstr = (b, at, n) => { let e = at; while (e < at + n && b[e]) e++; return new TextDecoder("utf-8", { fatal: false }).decode(b.subarray(at, e)); };
export function switchRecords(bytes) {
  const S = SWITCH, out = [];
  for (let k = 0; k < S.count; k++) {
    const r = S.records + k * S.stride, d = r + S.date;
    const year = bytes[d] | (bytes[d + 1] << 8);
    const msg = cstr(bytes, r + S.msg, S.msgSize);
    if (!year || lineOf(msg) === null) continue;   // (an empty record, or one with no message: k 122 of the file read, which has only a date)
    out.push({ k, msg, when: new Date(year, bytes[d + 2] - 1, bytes[d + 3], bytes[d + 4], bytes[d + 5], bytes[d + 6]).getTime() });
  }
  return out;
}
export function readSwitch(bytes, tables) {
  const saves = {}, autos = [];
  for (const r of switchRecords(bytes)) {
    const rec = jumpRecord(r.msg, r.when, tables);
    if (!rec) continue;
    // (the records past the bookmarks' 36: the quick and automatic ones, a guess: the file read had none with a message)
    if (r.k < SLOTS) saves[`slot.${r.k}`] = rec; else autos.push({ ...rec, auto: true });
  }
  if (!Object.keys(saves).length && !autos.length) throw Error("That save file has no bookmarks to bring in.");
  if (autos.length) saves.autosaves = autos.sort((a, b) => b.when - a.when);
  return { kind: "switch", label: "savedata000", saves };
}

// The PC version's records, WitchOnTheHolyNight000.sud .. 139.sud (UserData): 000-035 the bookmarks, 130-139 the automatic saves.
export const SUD = { date: 0x04, msg: 0x18, msgSize: 0x100, script: 0x11c, scriptSize: 0x80, picture: 0x200, w: 248, h: 141 };
const isSud = (b) => b.length > SUD.picture + SUD.w * SUD.h * 3 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0 && (b[4] | (b[5] << 8)) > 2000;
export function sudHeader(b) {
  const u16 = (o) => b[o] | (b[o + 1] << 8);
  return { when: new Date(u16(4), u16(6) - 1, u16(10), u16(12), u16(14), u16(16)).getTime(), msg: cstr(b, SUD.msg, SUD.msgSize),
    script: cstr(b, SUD.script, SUD.scriptSize).replace(/\.chs$/i, "").toLowerCase() };
}
// The record's picture, 248 x 141 BGR, as a JPEG address at the port's 320 x 180 (null without a canvas).
export function sudPicture(b) {
  if (typeof document === "undefined") return null;
  const { w, h, picture } = SUD, c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d"), im = g.createImageData(w, h);
  for (let i = 0, o = picture; i < w * h; i++, o += 3) { im.data[i * 4] = b[o + 2]; im.data[i * 4 + 1] = b[o + 1]; im.data[i * 4 + 2] = b[o]; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  const out = document.createElement("canvas");
  out.width = 320; out.height = 180;
  out.getContext("2d").drawImage(c, 0, 0, 320, 180);
  return out.toDataURL("image/jpeg", 0.8);
}
export function readSud(files, tables) {
  const saves = {}, autos = [];
  for (const f of files) {
    const m = /(\d{3})\.sud$/i.exec(f.name || ""), n = m ? Number(m[1]) : null, h = sudHeader(f.bytes);
    const script = tables.names.indexOf(h.script);
    const rec = jumpRecord(h.msg, h.when, tables, script >= 0 ? script : null);
    if (!rec) continue;
    rec.thumb = sudPicture(f.bytes);
    if (n !== null && n < SLOTS) saves[`slot.${n}`] = rec; else autos.push({ ...rec, auto: true });
  }
  if (!Object.keys(saves).length && !autos.length) throw Error("Those files have no bookmarks this page can place.");
  if (autos.length) saves.autosaves = autos.sort((a, b) => b.when - a.when);
  return { kind: "pc", label: files.length === 1 ? files[0].name : `${files.length} .sud`, saves };
}

// ---- loading, and putting back ---------------------------------------------------------------------------------
// What was read over the browser's own state, which goes aside first (unless something imported is loaded already).
//   keepProgress: the progress and config stay as they are (the original game's records bring bookmarks alone)
//   keepSettings: the config stays (the 100% save: somebody else's game, not their config)
//   keepSaves:    the saves made here stay, and the read ones fill only the empty places (the 100% save)
export function importSaves(got, storage = globalThis.localStorage, { keepProgress = false, keepSettings = false, keepSaves = false } = {}) {
  return withSaveData(async () => {
    writing = true;
    try {
      if (typeof got?.label !== "string" || !got.label) throw Error("This save has no label.");
      const now = await snapshot(storage), label = storage.getItem(OWN_LABEL);
      const first = !(await store.get(OWN));
      if (first && importedLabel(storage) !== null) throw Error("The original saves could not be found.");
      if (first) await store.set(OWN, now);

      const local = { [OWN_LABEL]: JSON.stringify(got.label) };
      if (!keepProgress && got.local) {
        const keys = keepSettings ? PROGRESS : LOCAL_KEYS;
        for (const k of keys) if (Object.hasOwn(got.local, k)) local[k] = got.local[k] ?? null;
      }
      const put = Object.entries(got.saves || {}).filter(([k]) => {
        if (!isSave(k)) return false;
        return !keepSaves || (k === "autosaves" ? !now.saves[k]?.length : !now.saves[k]);
      });
      const remove = keepSaves ? [] : Object.keys(now.saves);
      await writeState(storage, { ...now.local, [OWN_LABEL]: label }, local, put, remove, first);
      replaced = true;
    } finally { writing = false; }
  });
}

function writeLocal(storage, current, next) {
  const changed = Object.entries(next).filter(([key, value]) => value !== current[key]);
  for (const [key, value] of changed) if (value === null) storage.removeItem(key);
  for (const [key, value] of changed) if (value !== null) storage.setItem(key, value);
}

async function writeState(storage, previous, next, put, remove, first = false) {
  try {
    writeLocal(storage, previous, next);
    await store.update(put, remove);
  } catch (cause) {
    try {
      writeLocal(storage, next, Object.fromEntries(Object.keys(next).map((key) => [key, previous[key]])));
      if (first && !(cause instanceof AggregateError)) await store.del(OWN);
    } catch (rollback) {
      throw Error("The browser could not restore the previous data after a failed write.", { cause: new AggregateError([cause, rollback]) });
    }
    if (cause instanceof AggregateError) throw Error(cause.message, { cause });
    throw Error("This browser would not store the file; nothing was changed.", { cause });
  }
}

// REMOVE DATA restores the browser's own backup and deletes what was saved during the import.
export function removeImported(storage = globalThis.localStorage) {
  return withSaveData(async () => {
    writing = true;
    try {
      const own = await store.get(OWN);
      if (!own && !hasImported(storage)) return false;
      if (!own) throw Error("The original saves could not be found.");
      const now = await snapshot(storage);
      const local = { ...Object.fromEntries(LOCAL_KEYS.map((key) => [key, own.local?.[key] ?? null])), [OWN_LABEL]: null };
      await writeState(storage, { ...now.local, [OWN_LABEL]: storage.getItem(OWN_LABEL) }, local,
        Object.entries(own.saves), [...Object.keys(now.saves), OWN]);
      replaced = true;
      return true;
    } finally { writing = false; }
  });
}

// The 100% save (save100.json, steamsave.py): every line read, every global flag the scripts raise, and the bookmarks of a finished game in the
// empty places. lines: how many lines the game has (vm.lines.length); blocks: the read marks' size (vm.readBlocks.length).
export async function fullSave({ lines, blocks }, data = null) {
  data ||= await (await fetch("/assets/save100.json")).json();
  const b64 = (n) => { let s = ""; for (let i = 0; i < n; i++) s += "\xff"; return btoa(s); };
  let globals = {};
  try { globals = JSON.parse(localStorage.getItem("tsuki.globals") || "{}"); } catch { /* none */ }
  const local = { "tsuki.globals": JSON.stringify({ ...globals, ...(data.globals || {}) }), "tsuki.read": b64(Math.ceil(lines / 8)), "tsuki.readBlocks": b64(blocks) };
  const saves = {};
  for (const [n, rec] of Object.entries(data.slots || {})) saves[`slot.${n}`] = rec;
  if ((data.autosaves || []).length) saves.autosaves = data.autosaves.map((r) => ({ ...r, auto: true }));
  return { kind: "full", label: "100%", local, saves };
}

// ---- what the browser holds now, for SAVE DATA's page -----------------------------------------------------------
// { facts: [[figure, what]], file: the line saying what is loaded, or null }, or null when nothing has been played here. lines: the game's line count.
export async function loadedData(lines = 0, storage = globalThis.localStorage) {
  const [snap, label] = await withSaveData(async () => [await snapshot(storage), importedLabel(storage)]);
  if (!hasProgress(snap) && label === null) return null;
  const s = snap.saves, read = readCount(snap.local["tsuki.read"]);
  const marks = Object.keys(s).filter((k) => k.startsWith("slot.") && s[k]).length, autos = (s.autosaves || []).length;
  const facts = [
    [lines ? `${Math.min(100, Math.floor((read * 100) / lines))}%` : String(read), "of the text read"],
    [String(marks), "bookmarks"],
    [String(autos), "automatic saves"],
    [s.quicksave ? "1" : "0", "quick save"],
  ];
  return { facts, file: label !== null ? label : null };
}

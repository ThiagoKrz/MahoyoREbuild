// mahoyo/unlocks.js - what the Extra screens show (Archive, CGmode, Soundmode). The engine's own flags for this are not decoded
// yet (docs/frentes/01-engenharia-reversa.md), so the rule here is the port's, kept in this one module to be swapped for the
// game's once they are:
//   an Archive entry: its first line has been read (vm.read, so the progress from before this module counts too), or its
//     script was entered;
//   a CG: its picture has been shown on a layer or by STCG (the engine's commit reports every layer's picture: vm.unlocks.image);
//   a track: its music number has been played (MPLY: vm.unlocks.playedMusic).
// The 100% save opens everything. Kept in this browser under mahoyo.extras.v1.
const KEY = "mahoyo.extras.v1";
const GLOBAL_ALL = "MAHOYO_EXTRAS_ALL";

export const CG_PER_PAGE = 20;

export class ExtrasUnlocks {
  constructor(storage = globalThis.localStorage, globals = null) {
    this.storage = storage;
    this.globals = globals;
    let saved = {};
    try { saved = JSON.parse(storage?.getItem(KEY) || "{}"); } catch { /* nothing yet */ }
    this.scripts = new Set(saved.scripts || []);   // script names entered (lower case)
    this.images = new Set(saved.images || []);     // pictures shown (IMGnnnn)
    this.music = new Set(saved.music || []);       // MPLY numbers played
    this.opened = new Set(saved.opened || []);     // Archive entries opened from the Archive (the "New" mark goes)
    this.all = !!(saved.all || globals?.[GLOBAL_ALL]);   // the 100% save
    this.timer = null;
  }

  add(set, v) {
    if (set.has(v)) return;
    set.add(v);
    if (!this.timer) {
      this.timer = setTimeout(() => this.save(), 1000);
      this.timer?.unref?.();
    }
  }

  image(name) {
    const n = String(name || "").toUpperCase().split(".")[0];
    if (/^IMG\d{4}$/.test(n)) this.add(this.images, n);
  }

  played(n) {
    if (Number.isInteger(n) && n > 0) this.add(this.music, n);
  }

  entered(script) {
    if (script) this.add(this.scripts, String(script).toLowerCase());
  }

  open(n) {
    if (Number.isInteger(n) && n >= 0) this.add(this.opened, n);
  }

  unlockAll() {
    this.all = true;
    if (this.globals) this.globals[GLOBAL_ALL] = 1;
    this.save();
  }

  save() {
    clearTimeout(this.timer);
    this.timer = null;
    try {
      this.storage?.setItem(KEY, JSON.stringify({
        scripts: [...this.scripts],
        images: [...this.images],
        music: [...this.music],
        opened: [...this.opened],
        all: this.all,
      }));
    } catch { /* not saved */ }
  }
}

// read(line): whether a line has been read (vm.isRead)
export function archiveUnlocked(entry, u, read = () => false) {
  if (!entry) return false;
  return !!(u.all || u.scripts.has(entry.script) || (entry.line !== null && entry.line !== undefined && read(entry.line)));
}

// "New" (archive_unread): open in the Archive and not yet opened from it. (A guess at what the mark means.)
export const archiveNew = (n, entry, u, read) => archiveUnlocked(entry, u, read) && !u.opened.has(n);

// A book on the shelf can be taken when one of its entries is open (the dark cell of archive_bookbutton otherwise).
export const bookUnlocked = (book, entries, u, read) => !!book && book.entries.some((n) => archiveUnlocked(entries[n], u, read));

export const bookHasNew = (book, entries, u, read) => !!book && book.entries.some((n) => archiveNew(n, entries[n], u, read));

export const cgUnlocked = (name, u) => !!(name && (u.all || u.images.has(String(name).toUpperCase())));

export const cgPageCount = (total, perPage = CG_PER_PAGE) => Math.max(1, Math.ceil(total / perPage));

export const cgPageSlice = (cgs, page, perPage = CG_PER_PAGE) => {
  const p = Math.max(0, Math.min(cgPageCount(cgs.length, perPage) - 1, page));
  return cgs.slice(p * perPage, (p + 1) * perPage);
};

// A Soundmode track is unlocked when its BGM number has been played (or Save 100%). Track 57 ("Witch Chit-Chat") has bgm: null.
export const musicUnlocked = (track, u) => !!(track && track.bgm && (u.all || u.music.has(track.bgm)));

// Maps Soundmode track index (0..56) to its sprite sheet (mu_text1/2/3), row and column:
//   mu_text1: 0..13 col 0, 14..23 col 1 (24 tracks)
//   mu_text2: 24..37 col 0, 38..47 col 1 (24 tracks)
//   mu_text3: 48..56 col 0 (9 tracks)
export function musicTrackCell(index) {
  if (index < 24) return { sheet: 1, col: index < 14 ? 0 : 1, row: index < 14 ? index : index - 14 };
  if (index < 48) {
    const k = index - 24;
    return { sheet: 2, col: k < 14 ? 0 : 1, row: k < 14 ? k : k - 14 };
  }
  return { sheet: 3, col: 0, row: index - 48 };
}

export function formatTime(secs) {
  const s = Math.max(0, Math.floor(secs || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// Listens to the engine: the pictures its commit counts as seen and STCG (vm.unlocks.image), the music MPLY plays
// (vm.unlocks.playedMusic) and the scripts it enters (vm.enter). Called once by main.js.
export function trackUnlocks(vm, u = new ExtrasUnlocks(globalThis.localStorage, vm.globals)) {
  const base = vm.unlocks;
  if (base) {
    const image = base.image.bind(base), music = base.playedMusic.bind(base);
    base.image = (name) => { u.image(name); image(name); };
    base.playedMusic = (n) => { u.played(n); music(n); };
  }
  const enter = vm.enter.bind(vm);
  vm.enter = async (i, label) => { u.entered(vm.index?.names?.[i]); return enter(i, label); };
  vm.extras = u;
  return u;
}

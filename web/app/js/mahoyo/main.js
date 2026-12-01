// mahoyo/main.js - WITCH ON THE HOLY NIGHT on the Tsukihime port's engine: the window, input, the frame loop, settings and saves.
// The engine is the port's own (renderer.js, audio.js, textbox.js, vm.js through mahoyo/vm.js, animation.js, effects.js); this file is the port's
// main.js with what belongs to Tsukihime alone left out (its title movies, flowchart, gallery, Ciel-sensei, opening page), and the screens are
// mahoyo/ui.js.
import { Renderer } from "../renderer.js";
import { Audio } from "../audio.js";
import { TextBox } from "../textbox.js";
import { markSaved } from "../vm.js";
import { MahoyoVM, isPostClear } from "./vm.js";
import { MahoyoUI, QUICK_ZONE } from "./ui.js";
import { trackUnlocks } from "./unlocks.js";
import { KeyMap, keyName } from "../keys.js";
import { advanceRandom, textShakePixels } from "../effects.js";
import { LANG, ORIG, langReady } from "../lang.js";
import { HOST } from "../apphost.js";
import { Preloader, movieUrl } from "../preload.js";
import { store } from "./store.js";
import { savesReplaced } from "./savedata.js";
import { installStoryTouch } from "./touch.js";
import { mountLauncher, touchHint } from "./launcher.js";
import { installBalloons } from "./balloons.js";
import { openTeaTime } from "./teatime.js";
import { openWikSuspectSelect } from "./wik.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage"), launcher = $("mahoyo-launcher");
const showTouchHint = touchHint(LANG);

function fitStage() {
  const k = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px, ${(innerHeight - 1080 * k) / 2}px) scale(${k})`;
}
addEventListener("resize", fitStage);
fitStage();

const gfx = (() => {
  try { return new Renderer($("gl")); } catch (e) {
    $("ui").innerHTML = `<div class="m-fatal">WebGL 2 não está disponível neste navegador.<br>WebGL 2 is not available in this browser.</div>`;
    throw e;
  }
})();
const audio = new Audio();
const text = installBalloons(new TextBox(), { orig: ORIG });

function toast(msg, ms = 2000) {
  const t = $("toast");
  t.textContent = msg;
  t.style.display = "block";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.style.display = "none"; }, ms);
}

// ---- settings (the port's names and defaults; kept under mahoyo.*) ----------------------------------------------
const DEFAULTS = { textSpeed: 35, readSpeed: 15, autoPage: 3000, autoClick: 2200, skipRead: false, voiceOn: true, voiceStop: true,
  wholeUnread: false, wholeRead: false, skipConfirm: false, fastForward: "read", fadeUnread: true, fadeRead: true };
let settings = { ...DEFAULTS };
try { Object.assign(settings, JSON.parse(localStorage.getItem("mahoyo.settings") || "{}")); } catch { /* defaults */ }
function setSetting(k, v) {
  settings[k] = v;
  try { localStorage.setItem("mahoyo.settings", JSON.stringify(settings)); } catch { /* not saved */ }
  text.speed = settings.textSpeed;
  vm.textSpeed = settings.textSpeed;
  vm.readSpeed = settings.readSpeed;
  vm.wholeUnread = !!settings.wholeUnread;
  vm.wholeRead = !!settings.wholeRead;
  vm.fadeUnread = settings.fadeUnread !== false;
  vm.fadeRead = settings.fadeRead !== false;
  vm.fastForwardRead = settings.fastForward === "read";
  vm.skipRead = !!settings.skipRead;
  vm.skipConfirm = settings.skipConfirm !== false;
  vm.autoPage = settings.autoPage;
  vm.autoClick = settings.autoClick;
  vm.voiceOn = settings.voiceOn;
  vm.voiceStop = settings.voiceStop;
  audio.setVoiceSwitch(settings.voiceOn);
}

// The waiting mark after the text: the line mark, or the page mark at a page's end.
function onWait(on, pageEnd) {
  const m = $("click-mark");
  if (!on) { m.style.display = "none"; return; }
  const p = text.endOfTextPos();
  if (!p) return;
  showTouchHint();
  m.style.left = `${Math.min(1840, p.x + 8)}px`;
  m.style.top = `${p.y - 44}px`;
  m.classList.toggle("page", !!pageEnd);
  m.style.display = "block";
}

// ---- movies ---------------------------------------------------------------------------------------------------
let moviesDone = null;
function playMovie(name, opts = {}) {
  return new Promise((res) => {
    if (vm.skip && (!opts.story || vm.skipUntil || !vm.skipPaced)) { res(); return; }
    const v = $("movie");
    v.src = movieUrl(name);
    v.style.display = "block";
    v.loop = false;
    v.volume = audio.vol.bgmMute ? 0 : Math.max(0, Math.min(1, audio.vol.bgm * 2));
    v.muted = !!audio.muted;
    const started = performance.now();
    const finish = () => {
      v.pause();
      v.removeAttribute("src");
      v.load();
      v.style.display = "none";
      v.onended = v.onerror = null;
      moviesDone = null;
      res();
    };
    // a click passes the movie once it has played a moment
    moviesDone = () => { if (performance.now() - started > 800) finish(); };
    v.onended = v.onerror = finish;
    v.play().catch((e) => {
      if (e && e.name === "NotAllowedError" && !v.muted) { v.muted = true; v.play().catch(finish); } else finish();
    });
  });
}

// ---- the script machine ---------------------------------------------------------------------------------------
const vm = new MahoyoVM({
  gfx, audio, text, onWait, playMovie, toast,
  langId: ORIG ? 0 : 1,
  onUnlock: (kind, val) => {
    if (kind === "cg") vm.extras?.image(val);
    else if (kind === "rdst" && isPostClear(vm.rdstSeen)) markCleared();
  },
  onChoice: (list) => ui.choices(list),
  onTeaTime: (id) => openTeaTime({ ui, id }),
  onWikSelect: (count) => openWikSuspectSelect({ ui, count }),
  onConfirm: (question) => ui.confirm(question),
  onChoiceCancel: () => ui.cancelChoice?.(),
  onSkipEnd: () => setSkip(false),
  popup: { busy: () => false, hurry: () => {} },
  onAskSave: (question) => ui.confirm(question),
  onSceneSkip: () => Promise.resolve(true),
  onCountdown: () => {},
  onLock: () => {},
});
vm.externalTicks = true;
vm.useFrameTime();
trackUnlocks(vm);
HOST?.call("info").then((info) => {
  if (info?.text) text.onLine = (line) => { if (!vm.fast) HOST.call("text", { line }).catch(() => {}); };
}).catch(() => {});
const preload = new Preloader({ vm, gfx, audio });
vm.ahead = (script, pc) => preload.ahead(script, pc);
vm.scene = (script, pc) => preload.scene(script, pc);
let holdTimer = null, holdNote = null;
vm.onHold = (on) => {
  clearTimeout(holdTimer);
  holdTimer = null;
  if (!on) { holdNote?.close(); holdNote = null; return; }
  holdTimer = setTimeout(() => {
    const word = ui.word("loading");
    const live = () => { const p = preload.sceneProgress(); return p === null ? word : `${word}  ${Math.floor(p * 100)}%`; };
    holdNote = ui.notify(live(), { held: true, live });
  }, 400);
};

// ---- frame loop -----------------------------------------------------------------------------------------------
let lastFrame = null, frameDebt = 0;
function gameFrames(dt) {
  frameDebt += dt;
  const n = Math.floor(frameDebt + 0.25);
  frameDebt -= n;
  return n;
}
function windowPictures(tx, ty) {
  const c = stage.classList;
  if (c.contains("notext") || c.contains("in-log")) return [];
  const k = settings.windowAlpha ?? 1;   // the config's Window Opacity
  return text.pictures().map((p, i) => ({ ...p, alpha: p.alpha * k, dx: i === 0 ? tx : 0, dy: i === 0 ? ty : 0 }));
}
let lastDrawn = false;
async function frame(real) {
  const dt = lastFrame === null ? 0 : Math.min(30, ((real - lastFrame) * 60) / 1000);
  lastFrame = real;
  syncFastForward();
  $("mode-skip").classList.toggle("paused", !!vm.skipPaused);
  vm.voiceHeldCut();
  const n = gameFrames(dt);
  for (let i = 0; i < n; i++) {
    if (i) await vm.settleScript();
    vm.frameStep();
    await vm.settleScript();
    vm.tick();
    text.tick(1, vm.stepFrames);
    advanceRandom(vm.allLayers().values(), gfx.lines, gfx.focusLines, vm.now());
    vm.endFrame();
  }
  pollGamepads(real);
  if ((!n || vm.holdingFrame) && lastDrawn) { requestAnimationFrame(frame); return; }
  lastDrawn = true;
  const now = vm.now();
  gfx.drawLayers([...vm.layers.values()], now, vm.layers);
  gfx.setMenuBlur(stage.classList.contains("menu-blur"), real);
  const [tx, ty] = textShakePixels(gfx.textShake, now);
  gfx.windowPics = windowPictures(tx, ty);
  gfx.present(now);
  stage.classList.toggle("canvas-window", gfx.windowReady);
  $("text").style.transform = $("panel").style.transform = `translate(${tx}px, ${ty}px)`;
  requestAnimationFrame(frame);
}

document.addEventListener("visibilitychange", () => {
  vm.holdClocks("hidden", document.hidden);
  lastFrame = null;
  if (document.hidden) { globalThis.appSuspend(); audio.trim(0); gfx.release(); } else gfx.invalidate?.();
  if (!audio.ctx) return;
  if (document.hidden) audio.ctx.suspend(); else audio.ctx.resume();
});
addEventListener("pagehide", () => { globalThis.appSuspend(); if (audio.ctx) audio.ctx.close(); });
// The Android app calls this when it goes to the background, the desktop app when its window closes: the automatic save.
globalThis.appSuspend = () => {
  if (savesReplaced()) return Promise.resolve(false);
  vm.saveRead();
  return autosave();
};
// Android's Back: what the right button does (mahoyo/ui.js back, or the system menu over the story).
globalThis.appBack = () => {
  if (!launcher.hidden) { launcher.querySelector("dialog[open]")?.close("cancel"); return; }
  if (ui.open) { ui.back(); return; }
  if (moviesDone) { moviesDone(); return; }
  if (vm.running && !vm.locked && !ui.choosing) { setSkip(false); ui.system(); }
};

// ---- skip, fast forward and auto (main.js's) -------------------------------------------------------------------
function setSkip(on, force = false) {
  if (on && vm.locked) return;
  vm.skipToggle = on;
  if (!on) vm.fastForwardHeld = false;
  $("mode-skip").classList.toggle("on", on);
  if (vm.instantModes) { Object.assign(vm.instantModes, { skip: on, force: on && force, paused: null }); return; }
  vm.skipPaused = null;
  vm.skip = on;
  vm.forceSkip = on && force;
  if (on) { skipStarted(); ui.popup?.("skip"); }
  ui.modes?.();
}
function skipStarted() {
  if (vm.fastForwardRead && vm.msgPending && !vm.msgRead && (!vm.forceSkip || vm.fastForwardHeld)) { vm.pauseSkip(); return; }
  vm.advance(false);
}
let ffKey = false, ffTouch = false;
function fastForwardKey(down, touch = false) {
  if (touch) ffTouch = down;
  else ffKey = down;
  if (!ffKey && !ffTouch && vm.fastForwardHeld) releaseFastForward();
}
function holdFastForward() {
  vm.fastForwardHeld = true;
  vm.skipPaused = null;
  vm.skip = true;
  vm.forceSkip = true;
  $("mode-skip").classList.add("on");
  skipStarted();
}
function releaseFastForward() {
  vm.fastForwardHeld = false;
  const toggle = vm.skipToggle;
  $("mode-skip").classList.toggle("on", toggle);
  if (vm.instantModes) { Object.assign(vm.instantModes, { skip: toggle, force: false, paused: null }); return; }
  if (vm.skipPaused) vm.skipPaused = toggle ? { force: false, held: false } : null;
  else { vm.skip = toggle; vm.forceSkip = false; }
}
function syncFastForward() {
  if (vm.fastForwardHeld) { if (ui.open) releaseFastForward(); }
  else if ((ffKey || ffTouch) && vm.running && !vm.locked && !vm.instant && !ui.open && !moviesDone) holdFastForward();
}
function setAuto(on) {
  if (on && vm.locked) return;
  if (on && !vm.auto) ui.popup?.("auto");
  vm.auto = on;
  $("mode-auto").style.display = on ? "block" : "none";
  vm.armAuto();
  ui.modes?.();
}
function toggleAuto() { if (!vm.auto) setSkip(false); setAuto(!vm.auto); }
function toggleSkip(force = false) { const on = !vm.skipToggle; if (on) setAuto(false); setSkip(on, force); }

// ---- starting and saving --------------------------------------------------------------------------------------
async function startAt(i, label, { vars = null } = {}) {
  audio.start();
  vm.keepMusic = false;
  vm.stop();
  audio.stopAll({ keepMusic: false });
  vm.replay = false;
  vm.setLocked(false);
  vm.layers.clear();
  vm.pending.clear();
  vm.removed.clear();
  vm.clearAnimations();
  vm.nextScript = null;
  vm.nextLabel = "";
  vm.vars = vars ? { ...vars } : {};
  text.clear();
  text.setOpen(false);
  text.pagePending = false;
  text.history = [];
  text.logged = 0;
  text.dropped = false;
  stage.classList.remove("notext", "menu-blur");
  $("story-black")?.remove();
  await vm.start(i, label);
}

async function newGame() {
  ui.close();
  await startAt(vm.index.start);
}

// The story finished: the staff roll (staffroll.chs, after d_9) has played to its end. The title then takes its second look (mahoyo/ui.js
// titleLook). PALPITE: the engine's own mark is not known yet (staffroll's X120 / X121 are the likely ones: frente 01); this keeps it here.
const cleared = () => { try { return localStorage.getItem("mahoyo.cleared") === "1"; } catch { return false; } };
const markCleared = () => { try { localStorage.setItem("mahoyo.cleared", "1"); } catch { /* not kept */ } };

// A script that ends without a jump (the last chapter's, a scene replay's) goes back to the title through black.
vm.onEnd = async () => {
  if (vm.script?.name === "staffroll") markCleared();
  await fadeToBlack(0.02);
  toTitle();
};

function fadeToBlack(rate) {
  return new Promise((res) => {
    let el = $("story-black");
    if (!el) { el = document.createElement("div"); el.id = "story-black"; $("popup").before(el); }
    let a = 0;
    el.style.opacity = "0";
    el.style.display = "block";
    vm.everyFrame(() => {
      a = Math.min(1, a + rate);
      el.style.opacity = String(a);
      if (a >= 1) { res(); return false; }
    });
  });
}

function compactHtml(html) {
  const h = html || "";
  const lines = [...h.matchAll(/data-line="(\d+)"/g)];
  const last = lines.at(-1)?.[1];
  const cut = last === undefined ? h.length : lines.find((m) => m[1] === last).index;
  return h.slice(0, cut).replace(/<span class="ch on">([^<]{1,10})<\/span>/g, "$1") + h.slice(cut);
}
function thumbnail() {
  const c = document.createElement("canvas");
  c.width = 320; c.height = 180;
  gfx.present(vm.now(), false);
  c.getContext("2d").drawImage($("gl"), 0, 0, 320, 180);
  gfx.present(vm.now());
  return c.toDataURL("image/jpeg", 0.75);
}
function makeSave({ quick = false } = {}) {
  const p = vm.savePoint;
  if (!p) return null;
  const s = { ...p, html: compactHtml(p.html), when: Date.now(), lang: LANG };
  delete s.auto;
  if (!quick) s.vars = markSaved(p.vars);
  s.thumb = thumbnail();
  s.note = p.noteText ?? ((p.page || []).at(-1) || "");
  return s;
}
// Automatic saves: the newest first, up to AUTO_SLOTS, not twice at the same point.
const AUTO_SLOTS = 20;
async function autosave() {
  const p = vm.savePoint;
  if (savesReplaced() || !p || !(vm.running || vm.restoring)) return false;
  let written;
  try {
    const s = { ...p, html: compactHtml(p.html), auto: true, vars: markSaved(p.vars), when: Date.now(), lang: LANG };
    s.thumb = thumbnail();
    s.note = p.noteText ?? ((p.page || []).at(-1) || "");
    written = await store.mutate("autosaves", (list) => {
      if (savesReplaced()) return;
      const previous = list ?? [];
      if (previous[0]?.script === s.script && previous[0]?.pc === s.pc) return;
      return [s, ...previous.slice(0, AUTO_SLOTS - 1)];
    });
  } catch (e) {
    toast(e.message, 4000);
    return false;
  }
  if (written) { ui.saving?.(); ui.popup?.("autosave"); }
  return written;
}
// The system menu's System save: what the whole game keeps (the read text, the global flags, the settings), not a bookmark (mahoyo/ui.js system).
async function systemSave() {
  if (savesReplaced()) return;
  vm.saveRead();
  vm.saveGlobals();
  setSetting("textSpeed", settings.textSpeed);
}
function loadSave(s) {
  if (s.jump) { loadJump(s); return; }
  audio.start();
  ui.close();
  stage.classList.remove("menu-blur", "notext");
  $("story-black")?.remove();
  setSkip(false);
  setAuto(false);
  vm.restore(s).catch((e) => toast(e.message, 4000));
}

// A record brought from the PC version's saves (save100.json, steamsave.py): its script, replayed fast from the start up to the message it shows.
function loadJump(s) {
  audio.start();
  ui.close();
  stage.classList.remove("menu-blur", "notext");
  $("story-black")?.remove();
  setSkip(false);
  setAuto(false);
  if (s.until > 0) { vm.skip = true; vm.forceSkip = true; vm.skipUntil = s.until; }
  startAt(s.script).catch((e) => toast(e.message, 4000));
}

// The "100%" save: a finished game's progress (every line read, every global flag the scripts raise) and the bookmarks and automatic saves
// of the PC version's UserData (save100.json). Bookmarks already made here are kept; only empty slots are filled.
function decorateBookmark(rec) {
  if (rec.jump !== true || typeof rec.msg !== "string") return rec;
  const note = rec.msg.replace(/\$(\d+)/g, (_, n) => vm.lineText(Number(n)) || "")
    .replace(/@\w\d*/g, "").replace(/＆[^＆]*＆/g, "").trim();
  return { ...rec, note, lang: LANG };
}

async function complete() {
  const data = await (await fetch("/assets/save100.json")).json();
  markCleared();
  vm.read.fill(255);
  vm.saveRead();
  Object.assign(vm.globals, data.globals || {});
  vm.extras?.unlockAll();
  vm.saveGlobals();
  for (const [n, rec] of Object.entries(data.slots || {})) {
    if (await store.get(`slot.${n}`)) continue;
    await store.set(`slot.${n}`, decorateBookmark(rec));
  }
  const autos = (await store.get("autosaves")) || [];
  if (!autos.length) await store.set("autosaves", (data.autosaves || []).map((r) => ({ ...decorateBookmark(r), auto: true })));
}

async function toTitle(showTitle = true, { fromStory = false, fade = false } = {}) {
  if (fromStory) await autosave();
  if (fade) {
    text.closeWindow();
    onWait(false);
    ui.close();
    vm.paused = true;
    await fadeToBlack(0.03);
  }
  vm.keepMusic = false;
  vm.stop();
  vm.setLocked(false);
  vm.clearAnimations();
  audio.stopAll({ keepMusic: false });
  vm.layers.clear();
  vm.pending.clear();
  text.clear();
  text.setOpen(false);
  setSkip(false);
  setAuto(false);
  onWait(false);
  stage.classList.remove("notext", "menu-blur");
  $("story-black")?.remove();
  if (showTitle) ui.title();
}

const keys = new KeyMap(globalThis.localStorage, "mahoyo.keys");
const ui = new MahoyoUI({ vm, gfx, audio, text, keys, stage });
const _playVoice = audio.playVoice.bind(audio);
audio.playVoice = (name, ...rest) => {
  if (name) ui.markSpeakerSeen(name);
  return _playVoice(name, ...rest);
};
ui.env = {
  newGame, loadSave, makeSave, toTitle, toast, settings: () => settings, setSetting, autosave, startAt, complete, cleared,
  resetSettings: () => { settings = { ...DEFAULTS }; for (const [k, v] of Object.entries(settings)) setSetting(k, v); audio.resetVolumes(); },
  toggleAuto, toggleSkip, setSkip, setAuto,
  // the mode panel's |<: back to the message before (the port's rewind, vm.js)
  rewind: () => { if (vm.running && !vm.locked && vm.canRewind?.(false)) { setSkip(false); setAuto(false); vm.rewind(false).catch((e) => toast(e.message, 4000)); } },
  hideText: () => hideText(),
  fullscreen: () => toggleFullscreen(),
  quickSave: async () => {
    const s = makeSave({ quick: true });
    if (!s) { ui.sound("unable"); return; }
    try { await ui.saving(store.set("quicksave", s)); ui.popup("quicksave"); } catch (e) { toast(e.message, 4000); }
  },
  quickLoad: async () => {
    const s = await store.get("quicksave");
    if (!s) { ui.sound("unable"); return; }
    if (await ui.confirm(ui.word("quickLoadAsk"), { picture: s.thumb, quick: true })) loadSave(s);
  },
  systemSave,
  // archive: the Archive's screen (frente 02) sets it; while it is missing the system menu's Archive cannot be chosen
  latest: async () => {
    const a = (await store.get("autosaves"))?.[0] || null, q = await store.get("quicksave");
    return [a, q].filter(Boolean).sort((x, y) => (y.when || 0) - (x.when || 0))[0] || null;
  },
};

// ---- input ----------------------------------------------------------------------------------------------------
function hideText() {
  if (!vm.running || ui.open) return;
  stage.classList.toggle("notext");
}
const showText = () => { const hidden = stage.classList.contains("notext"); stage.classList.remove("notext"); return hidden; };
const choosing = () => ui.choosing;
function toggleFullscreen() {
  if (document.fullscreenElement) { document.exitFullscreen?.().catch(() => {}); return; }
  document.documentElement.requestFullscreen?.()?.catch?.(() => {});
}

installStoryTouch({
  stage, surface: $("gl"),
  active: () => vm.running && !vm.locked && !ui.open && !choosing() && !moviesDone,
  panelOpen: () => ui.quick?.classList.contains("on"),
  swipe: (direction) => {
    if (direction === "down") ui.hover(true, true);
    else if (ui.quick?.classList.contains("on")) ui.hover(false);
    else ui.backlog();
  },
  fast: (down) => fastForwardKey(down, true),
  hide: hideText,
});

addEventListener("pointerdown", () => { if (launcher.hidden) audio.start(); }, true);
stage.addEventListener("click", (e) => {
  audio.start();
  if (ui.open || choosing()) return;
  if (ui.quickBarHit?.(e)) return;
  if (moviesDone) { moviesDone(); return; }
  if (showText()) return;
  if (vm.running) vm.press();
});
stage.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (ui.open) { ui.back(); return; }
  if (moviesDone) return;
  if (showText()) return;
  if (vm.running && !vm.locked && !choosing()) { setSkip(false); ui.system(); }
});
stage.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });
stage.addEventListener("auxclick", (e) => { if (e.button === 1) { e.preventDefault(); hideText(); } });
let wheelAt = 0;
stage.addEventListener("wheel", (e) => {
  if (ui.open || !vm.running || choosing()) return;
  if (e.timeStamp - wheelAt < 180) return;
  wheelAt = e.timeStamp;
  if (e.deltaY < 0) ui.backlog();
  else if (!moviesDone && !showText()) vm.press();
}, { passive: true });
let idleTimer = null;
addEventListener("mousemove", (e) => {
  stage.classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (vm.running && !ui.open && !choosing()) stage.classList.add("idle"); }, 3000);
  const r = stage.getBoundingClientRect(), y = (e.clientY - r.top) * 1080 / r.height;
  ui.hover?.(y >= 0 && y < QUICK_ZONE && vm.running && !ui.open);
});

function runAction(act, e = {}) {
  if (vm.locked) return false;
  switch (act) {
    case "advance":
      if (e.repeat || choosing()) return true;
      if (moviesDone) moviesDone(); else if (!showText() && vm.running) vm.press();
      return true;
    case "menu": if (!moviesDone && !showText() && vm.running) { setSkip(false); ui.system(); } return true;
    case "save": case "load": case "config": if (vm.running && !moviesDone) ui.system(act); return true;
    case "skip": if (vm.running && !choosing()) toggleSkip(); return true;
    case "auto": if (vm.running) toggleAuto(); return true;
    case "log": if (vm.running && !choosing() && !moviesDone) ui.backlog(); return true;
    case "bar": if (vm.running) ui.hover?.(true, true); return true;
    case "hide": hideText(); return true;
    case "voice": vm.replayVoice(); return true;
    case "quickSave": if (vm.running && !moviesDone && !e.repeat) ui.env.quickSave(); return true;
    case "quickLoad": if (vm.running && !moviesDone && !e.repeat) ui.env.quickLoad(); return true;
    default: return false;
  }
}
const isFastKey = (e) => keys.byKey.get(keyName(e)) === "fast";
addEventListener("keydown", (e) => {
  if (!launcher.hidden) return;
  audio.start();
  if (isFastKey(e)) fastForwardKey(true);
  if (ui.open || choosing()) { ui.key(e); return; }
  const act = keys.action(e);
  if (act === "fullscreen") { if (!e.repeat) toggleFullscreen(); e.preventDefault(); return; }
  if (act === "fast") { e.preventDefault(); return; }
  if (act && runAction(act, e)) e.preventDefault();
});
addEventListener("keyup", (e) => { if (isFastKey(e)) fastForwardKey(false); });
addEventListener("blur", () => fastForwardKey(false));

// Controllers: A advance / confirm, B back, Y menu, X log, R skip, L auto, ZR fast forward while held.
const PAD = { 1: "A", 0: "B", 2: "Y", 3: "X", 12: "Up", 13: "Down", 14: "Left", 15: "Right", 5: "R", 4: "L", 9: "Y", 7: "ZR" };
const PAD_MENU = { A: "Enter", B: "Escape", Up: "ArrowUp", Down: "ArrowDown", Left: "ArrowLeft", Right: "ArrowRight" };
const PAD_STORY = { A: "advance", Down: "advance", Y: "menu", X: "log", R: "skip", L: "auto" };
const padHeld = new Map();
function padKey(btn, down = true) {
  if (btn === "ZR") { fastForwardKey(down); return; }
  if (!down) return;
  if (ui.open || choosing()) {
    const key = PAD_MENU[btn];
    if (key) dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    return;
  }
  if (btn === "B") { if (vm.skipToggle) setSkip(false); return; }
  if (PAD_STORY[btn]) runAction(PAD_STORY[btn]);
}
function pollGamepads(now) {
  if (!launcher.hidden) return;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const pressed = new Set();
  for (const pad of pads) {
    if (!pad || pad.mapping !== "standard") continue;
    pad.buttons.forEach((b, i) => { if (b.pressed && PAD[i]) pressed.add(i); });
  }
  for (const i of pressed) {
    const h = padHeld.get(i);
    if (!h) { padHeld.set(i, { next: now + 400 }); audio.start(); padKey(PAD[i]); }
    else if (i >= 12 && i <= 15 && now >= h.next) { h.next = now + 1000 / 12; padKey(PAD[i]); }
  }
  for (const i of [...padHeld.keys()]) if (!pressed.has(i)) { padHeld.delete(i); padKey(PAD[i], false); }
}

// ---- start ----------------------------------------------------------------------------------------------------
(async () => {
  await langReady;
  await vm.init();
  setSetting("textSpeed", settings.textSpeed);
  text.pageCounter = () => [0, 0];
  Object.assign(window, { vm, gfx, ui, gameText: text, keys, preload });
  requestAnimationFrame(frame);
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 3000))]);
  const q = new URLSearchParams(location.search);
  if (q.has("mute")) audio.muted = true;
  if (q.has("save100")) await complete();
  if (q.has("script")) {
    const name = q.get("script");
    const i = Number.isNaN(Number(name)) ? vm.index.names.indexOf(name) : Number(name);
    if (q.has("pc")) { vm.skip = true; vm.forceSkip = true; vm.skipUntil = Number(q.get("pc")); }
    await startAt(i, q.get("label") || undefined);
  } else {
    mountLauncher(launcher, { keys, vm, stage, decorateBookmark, onPlay: () => {
      audio.start();
      return ui.ready.then(() => ui.begin());
    } });
  }
})().catch((e) => {
  console.error(e);
  toast("Erro ao iniciar: " + e.message, 10000);
});

export { ORIG };

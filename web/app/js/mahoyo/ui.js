// mahoyo/ui.js - the screens of WITCH ON THE HOLY NIGHT around the port's engine, drawn with the game's own interface pictures (data00000:
// web/assets/ui, Portuguese's own in pt/ui) cut by their cells (ui/atlas.json, web-dev/tools/mahoyo/atlas.py): the title, the system menu,
// bookmarks (save / load), the config, the backlog, the mode panel (the bar at the top), questions, choices and the notices.
import { LANG, ORIG, asset, chooseLang, loadLayeredJson } from "../lang.js";
import { renderLogPage } from "../textbox.js";
import { HOST } from "../apphost.js";
import { BACKLOG, CONFIG, DialogFx, MENU_FADE, NoticeFx, ScrollBarFx, frameLoop } from "../uifx.js";
import { store } from "./store.js";
import { openExtraMenu, openArchive } from "./extras.js";

export const QUICK_ZONE = 48;   // the strip at the top of the picture the mouse brings the mode panel down from
const PAGES = 9, PER_PAGE = 4;  // bookmarks: pages 1-9 of four (save_page_btn), and the QUICK page
// the sheets' language: data00000 names each in the four (_en _ja _zc _zt); Portuguese lays its own over the English (pt/ui)
const SUFFIX = ["ja", "zc", "zt"].includes(LANG) ? LANG : "en";

// a voice's speaker (system.json voices, from the file's first letters): the row of face_on / back_cv
const SPEAKERS = { a1: 0, a4: 1, a3: 2, b7: 3, b1: 4, b5: 5, b6: 6, b4: 7, b3: 8, b2: 9, a2: 10, a5: 11, b8: 12, b9: 13 };
export const speakerOf = (voice) => SPEAKERS[String(voice || "").slice(0, 2).toLowerCase()] ?? 14;
// Index of the newest save (highest positive .when) in a list, or -1 if none.
export function newestSaveIndex(list) {
  let best = -1, bestWhen = 0;
  for (let i = 0; i < list.length; i++) {
    const w = list[i]?.when || 0;
    if (w > bestWhen) { bestWhen = w; best = i; }
  }
  return best;
}

const WORDS = {
  pt: { loading: "Carregando", quickLoadAsk: "Carregar o salvamento rápido?", saveAsk: "Salvar neste marcador?", overwriteAsk: "Substituir este marcador?",
    loadAsk: "Carregar este marcador?", titleAsk: "Voltar à tela de título?", quitAsk: "Sair do jogo?", complete: "Save 100%", completeAsk: "Marcar todo o texto como lido, liberar tudo e trazer os marcadores do save completo? Os marcadores que você já fez ficam.", completeDone: "Save 100% aplicado.", deleteAsk: "Apagar este marcador?",
    noPoint: "Ainda não há o que salvar.", noData: "NO DATA", quick: "Salvamento rápido", auto: "Automático",
    langAsk: "Trocar o idioma? O jogo será recarregado.", start: "Clique para começar" },
  en: { loading: "Loading", quickLoadAsk: "Load the quick save?", saveAsk: "Save to this bookmark?", overwriteAsk: "Overwrite this bookmark?",
    loadAsk: "Load this bookmark?", titleAsk: "Return to the title screen?", quitAsk: "Exit the game?", complete: "100% Save", completeAsk: "Mark all text as read, unlock everything and bring in the finished save's bookmarks? Bookmarks you made are kept.", completeDone: "100% save applied.", deleteAsk: "Delete this bookmark?",
    noPoint: "Nothing to save yet.", noData: "NO DATA", quick: "Quick save", auto: "Auto save",
    langAsk: "Change the language? The game will reload.", start: "Click to start" },
  ja: { loading: "Loading", quickLoadAsk: "クイックロードしますか？", saveAsk: "セーブしますか？", overwriteAsk: "上書きしますか？",
    loadAsk: "ロードしますか？", titleAsk: "タイトルへ戻りますか？", quitAsk: "ゲームを終了しますか？", complete: "100%セーブ", completeAsk: "すべてのテキストを既読にし、すべて解放して、クリアデータのしおりを読み込みますか？作成済みのしおりは残ります。", completeDone: "100%セーブを適用しました。", deleteAsk: "削除しますか？",
    noPoint: "まだセーブできません。", noData: "NO DATA", quick: "クイックセーブ", auto: "オートセーブ",
    langAsk: "言語を変更しますか？ ゲームは再読み込みされます。", start: "クリックしてスタート" },
  // (the port's own words in Chinese, as the others are the port's: the game's questions are pictures, system_popup*_zc/zt)
  zc: { loading: "Loading", quickLoadAsk: "要读取快速存档吗？", saveAsk: "要保存到这个书签吗？", overwriteAsk: "要覆盖这个书签吗？",
    loadAsk: "要读取这个书签吗？", titleAsk: "要返回标题画面吗？", quitAsk: "要结束游戏吗？", complete: "100%存档", completeAsk: "将所有文本设为已读、解锁全部内容，并导入通关存档的书签吗？已有的书签会保留。", completeDone: "已应用100%存档。", deleteAsk: "要删除这个书签吗？",
    noPoint: "现在还无法存档。", noData: "NO DATA", quick: "快速存档", auto: "自动存档",
    langAsk: "要更改语言吗？游戏将重新载入。", start: "点击开始" },
  zt: { loading: "Loading", quickLoadAsk: "要讀取快速存檔嗎？", saveAsk: "要儲存到這個書籤嗎？", overwriteAsk: "要覆蓋這個書籤嗎？",
    loadAsk: "要讀取這個書籤嗎？", titleAsk: "要返回標題畫面嗎？", quitAsk: "要結束遊戲嗎？", complete: "100%存檔", completeAsk: "將所有文本設為已讀、解鎖全部內容，並匯入通關存檔的書籤嗎？已有的書籤會保留。", completeDone: "已套用100%存檔。", deleteAsk: "要刪除這個書籤嗎？",
    noPoint: "現在還無法存檔。", noData: "NO DATA", quick: "快速存檔", auto: "自動存檔",
    langAsk: "要變更語言嗎？遊戲將重新載入。", start: "點擊開始" },
};
const LANG_PLATES = [["pt", "Português"], ["en", "English"], ["ja", "日本語"], ["zc", "简体中文"], ["zt", "繁體中文"]];
const SOUNDS = { decide: "ssedecided", cancel: "ssecancelled", move: "ssechoiced", page: "sseturnedpage", unable: "sseunable", book: "ssebookdecided" };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const place = (e, x, y) => { e.style.left = `${x}px`; e.style.top = `${y}px`; return e; };

export class MahoyoUI {
  constructor({ vm, gfx, audio, text, keys, stage }) {
    Object.assign(this, { vm, gfx, audio, text, keys, stage });
    this.root = document.getElementById("ui");
    this.sys = document.getElementById("sysui");
    this.stack = [];
    this.choosing = false;
    this.env = null;
    this.archiveHandler = null;
    this.extras = { archive: () => openArchive(this) };
    this.seenSpeakers = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem("mahoyo.speakers") || "[]");
      if (Array.isArray(saved)) saved.forEach((k) => { if (Number.isInteger(k)) this.seenSpeakers.add(k); });
    } catch { /* defaults */ }
    this.atlas = {};
    this.ready = loadLayeredJson("ui/atlas.json")
      .then((atlas) => { this.atlas = atlas; this.buildModePanel(); this.marks(); this.preload(); }).catch(() => {});
  }

  // Hook for Frente 02 (Extras / Archive): register a handler to open the Archive screen from the system menu.
  setArchiveHandler(fn) { this.archiveHandler = typeof fn === "function" ? fn : null; }
  openArchive() {
    const fn = this.archiveHandler || this.env?.archive || this.extras?.archive;
    if (typeof fn === "function") return fn();
    this.backlog();
  }
  archive() { return this.openArchive(); }
  markSpeakerSeen(voice) {
    const k = typeof voice === "number" ? voice : speakerOf(voice);
    if (k < 0 || k >= 14 || this.seenSpeakers.has(k)) return;
    this.seenSpeakers.add(k);
    try { localStorage.setItem("mahoyo.speakers", JSON.stringify([...this.seenSpeakers])); } catch { /* ignore */ }
  }
  syncSeenSpeakers() {
    for (const r of this.text?.history || []) if (r?.voice) this.markSpeakerSeen(r.voice);
  }
  isSpeakerSeen(k) {
    if (k >= 14) return true;   // "Other" has no silhouette in face2_on/off
    if (this.env?.cleared?.()) return true;
    try { if (new URLSearchParams(globalThis.location?.search || "").get("faces") === "all") return true; } catch { /* ignore */ }
    return this.seenSpeakers.has(k);
  }

  // the sheets the screens open with, fetched and decoded ahead (a first opening shows them at once)
  preload() {
    this.kept = [];
    for (const n of ["menu_window", this.named("menu_btn"), this.named("midasi_system"), "bg_save", "bg_load", "save_win", "thumb_frame",
      this.named("save_page_btn"), this.named("title"), this.named("newsave"), this.named("quick_auto"), this.named("thumbnail"),
      "dialog_win", this.named("dialog_btn"), this.named("qload_frame"), "autosave_ring", this.named("autosave_text"),
      "bg_backlog", "back_win", "back_cv", this.named("back_title"), "back_cursor", "scroll_bar",
      "conf_frame", "conf_band", "conf_line", "conf_sbar", "conf_sbar2", "conf_sbtn", "conf_stxt2", "btn_base3", "face_cursor",
      this.named("btn_base0"), this.named("conf_title"), this.named("panel1"), this.named("panel3"), this.named("panel4"),
      this.named("btn_base2"), this.named("btn_default"), this.named("popup"), "linebreak_a", "pagebreak_a",
      "title_bg2", this.named("title_titlelogo_b"), this.named("title_menu")]) {
      const img = new Image();
      img.src = this.url(n);
      img.decode?.().catch(() => {});
      this.kept.push(img);
    }
  }

  get open() { return this.stack.length > 0; }
  get screen() { return this.stack.at(-1)?.name || null; }
  word(k) { return (WORDS[LANG] || WORDS.en)[k] ?? WORDS.en[k] ?? k; }
  sound(kind) { this.audio.playSys(SOUNDS[kind] || kind)?.catch?.(() => {}); }

  // ---- the sheets -------------------------------------------------------------------------------------------
  // a sheet named with a language: the game's English or Japanese one (Portuguese lays its own over the English: lang.js asset)
  named(base) { return `${base}_${SUFFIX}`; }
  info(name) {
    const own = LANG === "pt" ? this.atlas[`pt/ui/${name}`] : null;
    return own || this.atlas[`ui/${name}`] || null;
  }
  url(name) { return asset(`/assets/ui/${name}.webp`); }
  cell(name, r, c) { return this.info(name)?.cells?.[r]?.[c] || null; }
  // An element showing a cell of a sheet; .show(r, c) changes the cell (a button's state).
  sprite(name, r = 0, c = 0, cls = "m-sp") {
    const e = el("div", cls), url = this.url(name), info = this.info(name);
    e.show = (rr, cc) => {
      const k = info?.cells?.[rr]?.[cc];
      if (!k) return;
      e.style.width = `${k[2]}px`; e.style.height = `${k[3]}px`;
      e.style.backgroundImage = `url("${url}")`;
      e.style.backgroundPosition = `${-k[0]}px ${-k[1]}px`;
      e.style.backgroundSize = `${info.size[0]}px ${info.size[1]}px`;
    };
    e.show(r, c);
    return e;
  }
  // A whole picture (a background, a frame).
  picture(name, cls = "m-pic") {
    const e = el("div", cls), info = this.info(name);
    e.style.backgroundImage = `url("${this.url(name)}")`;
    if (info?.size) { e.style.width = `${info.size[0]}px`; e.style.height = `${info.size[1]}px`; }
    return e;
  }
  // A button of a sheet: states { normal: [r, c], focus: [r, c], off: [r, c] } (off: not available); onClick.
  button(name, states, onClick, { off = false, cls = "" } = {}) {
    const b = this.sprite(name, ...(off && states.off ? states.off : states.normal), `m-sp m-btn m-focus ${cls}`);
    b.tabIndex = off ? -1 : 0;
    b.off = off;
    const set = (focus) => { if (b.off) { if (states.off) b.show(...states.off); return; } b.show(...(focus ? states.focus || states.normal : states.normal)); };
    b.addEventListener("focus", () => set(true));
    b.addEventListener("blur", () => set(false));
    b.addEventListener("mouseenter", () => { if (!b.off) { if (document.activeElement !== b) this.sound("move"); b.focus({ preventScroll: true }); } });
    b.addEventListener("click", (e) => { e.stopPropagation(); if (b.off) { this.sound("unable"); return; } this.sound("decide"); onClick(e); });
    return b;
  }

  // ---- screens --------------------------------------------------------------------------------------------
  push(name, node, back = () => this.pop(), { fade = 0 } = {}) {
    node.classList.add("m-screen");
    const under = this.stack.at(-1);
    if (under && name !== "dialog") under.el.style.visibility = "hidden";
    this.root.appendChild(node);
    const entry = { name, el: node, back };
    if (fade > 0) {
      let a = 0;
      node.style.opacity = "0";
      const stop = frameLoop((dt) => {
        a = Math.min(1, a + fade * dt);
        node.style.opacity = String(a);
        if (a >= 1) { stop(); entry.fadeStop = null; }
      });
      entry.fadeStop = stop;
    }
    this.stack.push(entry);
    this.root.style.pointerEvents = "auto";
    this.stage.classList.add("in-ui");
    this.focusFirst(node);
    this.hover(false);
    return node;
  }
  pop() {
    const s = this.stack.pop();
    s?.fadeStop?.();
    s?.cleanup?.();
    s?.el.remove();
    if (!this.stack.length) { this.root.style.pointerEvents = "none"; this.stage.classList.remove("in-ui", "menu-blur"); }
    else { const top = this.stack.at(-1).el; top.style.visibility = ""; this.focusFirst(top); }
  }
  close() { while (this.stack.length) this.pop(); this.stage.classList.remove("menu-blur", "in-log", "in-ui"); }
  back() { const s = this.stack.at(-1); if (s && s.name !== "title" && s.name !== "start" && s.name !== "caution") { this.sound("cancel"); s.back(); } }
  focusables(node = this.stack.at(-1)?.el || this.choiceEl) {
    return node ? [...node.querySelectorAll(".m-focus")].filter((e) => !e.off && e.offsetParent !== null) : [];
  }
  focusFirst(node) { requestAnimationFrame(() => (node.querySelector(".m-focus.m-first") || this.focusables(node)[0])?.focus({ preventScroll: true })); }
  key(e) {
    const top = this.stack.at(-1);
    if (top?.onKey && top.onKey(e)) { e.preventDefault(); return; }
    const list = this.focusables();
    const i = list.indexOf(document.activeElement);
    if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); if (!this.choosing) this.back(); return; }
    if (["ArrowDown", "ArrowRight", "Tab"].includes(e.key)) { e.preventDefault(); const n = list[(i + 1 + list.length) % list.length]; if (n) { n.focus(); this.sound("move"); } }
    else if (["ArrowUp", "ArrowLeft"].includes(e.key)) { e.preventDefault(); const n = list[(i - 1 + list.length) % list.length]; if (n) { n.focus(); this.sound("move"); } }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (i >= 0 ? list[i] : list[0])?.click(); }
  }

  // ---- notices: the popups (Quick Save, Auto, Skip, AutoSave) and a plain line -------------------------------
  popup(kind) {
    const row = { quicksave: 0, auto: 1, skip: 2, autosave: 3 }[kind];
    if (row === undefined || !this.info(this.named("popup"))) return;
    const p = this.sprite(this.named("popup"), row, 0, "m-sp m-popup");
    this.sys.appendChild(p);
    setTimeout(() => p.classList.add("out"), 1800);
    setTimeout(() => p.remove(), 2300);
  }
  notify(msg, { live = null } = {}) {
    const n = el("div", "m-notice", esc(msg));
    this.sys.appendChild(n);
    const timer = live ? setInterval(() => { n.textContent = live(); }, 250) : null;
    return { close: () => { clearInterval(timer); n.remove(); } };
  }
  // The "Saving..." mark while a save is written: autosave_ring turning with autosave_text over its middle, as the boot notice (autosave_img)
  // draws them. work: a promise (or nothing); the mark stays a second past its end and fades in and out in a quarter of a second.
  // PALPITE: the place (bottom right) and the turn (once a second, clockwise) are not taken from the engine.
  saving(work = null) {
    if (!this.info("autosave_ring")) return work;
    let s = this.savingEl;
    if (!s) {
      s = this.savingEl = el("div", "m-saving");
      s.append(this.picture("autosave_ring", "m-pic m-saving-ring"), this.picture(this.named("autosave_text"), "m-pic m-saving-text"));
      this.stage.appendChild(s);   // over the screens (#ui), as the toast is
    }
    this.savingCount = (this.savingCount || 0) + 1;
    s.classList.add("on");
    const end = () => setTimeout(() => { if (--this.savingCount <= 0) { this.savingCount = 0; s.classList.remove("on"); } }, 1000);
    Promise.resolve(work).then(end, end);
    return work;
  }
  // The story's notices in the system's frame: 1 system_popup "New book added to Archives.", 2 system_popup2 "New collection added.",
  // 3 system_popup3 "New collection added at your leisure.". What raises them in the scripts is not known yet (frente 01: one of the X
  // commands mahoyo/vm.js keeps quiet; frente 02 owns what they unlock): this is only their look. One at a time, each as the Tsukihime
  // port's notice comes and goes (uifx.js NoticeFx: 0.07 a frame, growing into place, 480 frames up), at the top in the middle (PALPITE).
  systemPopup(n = 1) {
    const name = this.named(n > 1 ? `system_popup${n}` : "system_popup"), info = this.info(name);
    if (!info) return Promise.resolve();
    this.popups = (this.popups || Promise.resolve()).then(() => new Promise((done) => {
      const p = place(this.picture(name, "m-pic m-syspop"), 960 - info.size[0] / 2, 96);
      this.stage.appendChild(p);   // over the screens too
      const fx = new NoticeFx();
      const stop = frameLoop((dt) => {
        fx.step(dt);
        p.style.opacity = String(fx.t);
        p.style.transform = `scale(${fx.scale})`;
        if (fx.closed) { stop(); p.remove(); done(); }
      });
    }));
    return this.popups;
  }

  // ---- questions (dialog_win, dialog_btn: Yes / No) ---------------------------------------------------------------
  // They open and close as the Tsukihime port's system question does (uifx.js DialogFx, the same engine: 0.07 a frame, the window
  // growing into place, a chosen button held 15 frames, Yes shrinking and No growing as it goes); the answer comes as it starts to go.
  // picture: a save's thumbnail over the window; quick: in the Quick Jump frame (qload_frame), as the quick load asks.
  confirm(question, { picture = null, quick = false } = {}) {
    return new Promise((res) => {
      const d = el("div", "m-dialog");
      const veil = el("div", "m-dialog-veil");
      d.appendChild(veil);
      const top = picture ? 560 : 372;
      let pic = null;
      if (picture && quick && this.info(this.named("qload_frame"))) {
        pic = place(this.picture(this.named("qload_frame"), "m-pic m-qload"), 800, top - 250);
        pic.appendChild(Object.assign(el("img", "m-qload-thumb"), { src: picture }));
      } else if (picture) pic = place(Object.assign(el("img", "m-dialog-thumb"), { src: picture }), 768, top - 250);
      if (pic) d.appendChild(pic);
      const win = place(this.picture("dialog_win", "m-pic m-dialog-win"), 496, top);
      win.appendChild(el("div", "m-dialog-q", esc(question).replace(/\^|\n/g, "<br>")));
      const fx = new DialogFx();
      let answered = false;
      const done = (v, pressed = true) => { if (fx.answerWith(v, pressed)) d.style.pointerEvents = "none"; };
      win.appendChild(place(this.button(this.named("dialog_btn"), { normal: [0, 0], focus: [0, 2] }, () => done(true)), 190, 230));
      win.appendChild(place(this.button(this.named("dialog_btn"), { normal: [1, 0], focus: [1, 2] }, () => done(false), { cls: "m-first" }), 564, 230));
      d.appendChild(win);
      const show = () => {
        veil.style.opacity = String(fx.t);
        win.style.opacity = String(fx.t);
        win.style.transform = `scale(${fx.scale})`;
        if (pic) pic.style.opacity = String(fx.t);
      };
      show();
      const stop = frameLoop((dt) => {
        fx.step(dt);
        show();
        if (fx.acting && !answered) { answered = true; this.leave(d); res(fx.answer); }
        if (fx.closed) { stop(); d.remove(); }
      });
      this.push("dialog", d, () => done(false, false));
      // closed with the screens under it (ui.close) before an answer: No
      this.stack.at(-1).cleanup = () => { stop(); if (!answered) { answered = true; res(false); } };
    });
  }
  // A screen going out by itself (a question fading after its answer): off the stack at once and the screen under it back, its picture
  // left where it is, over the rest, to its own fade.
  leave(node) {
    const i = this.stack.findIndex((s) => s.el === node);
    if (i < 0) return;
    this.stack.splice(i, 1);
    node.style.pointerEvents = "none";
    if (!this.stack.length) { this.root.style.pointerEvents = "none"; this.stage.classList.remove("in-ui", "menu-blur"); }
    else { const top = this.stack.at(-1).el; top.style.visibility = ""; this.focusFirst(top); }
  }
  confirmSystem(q, opts) { return this.confirm(q, opts); }

  // ---- choices (sel_win) --------------------------------------------------------------------------------------
  choices(list) {
    return new Promise((res) => {
      this.choosing = true;
      const c = el("div", "m-choices");
      const h = (this.cell("sel_win", 1, 0)?.[3] || 96) + 12, top = 540 - (list.length * h) / 2;
      list.forEach((row, i) => {
        const b = this.button("sel_win", { normal: [1, 0], focus: [3, 0] }, () => { c.remove(); this.choiceEl = null; this.choosing = false; res(i); },
          { cls: i === 0 ? "m-first" : "" });
        b.appendChild(el("span", "m-choice-text", this.render(row.label)));
        c.appendChild(place(b, 50, top + i * h));
      });
      this.choiceEl = c;
      this.sys.appendChild(c);
      this.focusFirst(c);
    });
  }
  cancelChoice() { this.choiceEl?.remove(); this.choiceEl = null; this.choosing = false; }
  render(s) {
    return esc(String(s || "").replace(/@[a-z]\d?/g, ""))
      .replace(/&lt;([^|&]+)\|([^&]+)&gt;/g, ORIG ? "<ruby>$1<rt>$2</rt></ruby>" : "$1").replace(/\^/g, " ");   // (the Chinese have rubies too)
  }

  // ---- start: the language (the first time), the caution, the logo ------------------------------------------------------
  start() {
    let chosen = null;
    try { chosen = localStorage.getItem("tsuki.lang"); } catch { /* none */ }
    if (chosen) { this.startClick(); return; }
    this.languages(true);
  }
  // the click the browser wants before it plays any sound
  startClick() {
    const s = el("div", "m-lang");
    s.appendChild(place(this.picture(this.named("title_titlelogo"), "m-pic m-start-logo"), 484, 300));
    const go = el("button", "m-press m-focus m-first", esc(this.word("start")));
    s.appendChild(go);
    s.addEventListener("click", (e) => { e.stopPropagation(); this.audio.start(); this.begin(); });
    this.push("start", s);
    this.stack.at(-1).onKey = () => { this.audio.start(); this.begin(); return true; };
  }
  async begin() {
    if (this.begun) return;
    this.begun = true;
    this.audio.start();
    this.close();
    await this.caution();
    await this.autosaveNotice();
    await this.vm.playMovie?.("logo", {});
    this.title();
  }
  caution() {
    return new Promise((res) => {
      const c = this.picture(this.named("caution"), "m-pic m-full m-fade");
      let done = false;
      const go = () => { if (done) return; done = true; c.style.opacity = "0"; setTimeout(() => { this.pop(); res(); }, 500); };
      c.addEventListener("click", (e) => { e.stopPropagation(); go(); });
      this.push("caution", c, go);
      this.stack.at(-1).onKey = () => { go(); return true; };
      requestAnimationFrame(() => requestAnimationFrame(() => { c.style.opacity = "1"; }));
      setTimeout(go, 5000);
    });
  }
  // The boot's notice that the game saves by itself (autosave_img: the text with the "Saving..." mark drawn in), after the caution and as
  // it: in over half a second, up to five seconds or a click, out over half a second. PALPITE: its place in the boot and its times are
  // the caution's (the engine's are not known).
  autosaveNotice() {
    const name = this.named("autosave_img");
    if (!this.info(name)) return Promise.resolve();
    return new Promise((res) => {
      const c = this.picture(name, "m-pic m-full m-fade m-black");
      let done = false;
      const go = () => { if (done) return; done = true; c.style.opacity = "0"; setTimeout(() => { this.pop(); res(); }, 500); };
      c.addEventListener("click", (e) => { e.stopPropagation(); go(); });
      this.push("caution", c, go);
      this.stack.at(-1).onKey = () => { go(); return true; };
      requestAnimationFrame(() => requestAnimationFrame(() => { c.style.opacity = "1"; }));
      setTimeout(go, 5000);
    });
  }
  // The languages (the first start, and Extra on the title): the game's own language list's look (mode1)
  languages(first = false) {
    const s = el("div", first ? "m-lang" : "m-lang m-lang-over");
    const list = el("div", "m-lang-list");
    for (const [code, label] of LANG_PLATES) {
      const b = el("button", `m-lang-item m-focus${code === LANG ? " m-first on" : ""}`, esc(label));
      b.addEventListener("mouseenter", () => b.focus({ preventScroll: true }));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        this.audio.start();
        this.sound("decide");
        if (chooseLang(code)) { location.reload(); return; }
        if (first) this.begin(); else this.pop();
      });
      list.appendChild(b);
    }
    if (!first) {   // Extra: the 100% save (main.js complete)
      const b = el("button", "m-lang-item m-lang-extra m-focus", esc(this.word("complete")));
      b.addEventListener("mouseenter", () => b.focus({ preventScroll: true }));
      b.addEventListener("click", async (e) => {
        e.stopPropagation();
        this.sound("decide");
        if (!(await this.confirm(this.word("completeAsk")))) return;
        try { await this.env.complete(); this.env.toast(this.word("completeDone"), 3000); this.title(); } catch (err) { this.env.toast(err.message, 4000); }
      });
      list.appendChild(b);
    }
    s.appendChild(list);
    this.push(first ? "start" : "languages", s);
  }

  // ---- the title ---------------------------------------------------------------------------------------------
  // The title's two looks. data00000 keeps them as pairs, and each pair is drawn for one background: title_bg1 (Misaki under the clouds,
  // sepia) with the plain logo, the brown rows of title_menu (0-5: normal brown, focused blue) and the cream cursor (titlecursor_a);
  // title_bg2 (the snow under the stars) with the white-glow logo (title_titlelogo_b), the light rows (6-11: normal light blue, focused
  // black with a white glow) and the cyan cursor (titlecursor_b). Which one shows when: the first look until the story is finished, the
  // second after its staff roll (env.cleared: main.js). PALPITE until the engine's flag is found (frente 01): the pairing comes from the art
  // (each set only reads on its own background), the order from the names (1 / a / first rows) and from the "no picture" thumbnail
  // (thumbnail_en, cell 1 0), which is the first look's logo over title_bg1.
  titleLook() {
    const forced = new URLSearchParams(location.search).get("title");   // ?title=1 / ?title=2: one look, for testing
    const second = forced ? forced === "2" : !!this.env.cleared?.();
    return second
      ? { bg: "title_bg2", logo: this.named("title_titlelogo_b"), row: 6, cursor: "titlecursor_b", intro: "title1st_b", bgm: 42 }
      : { bg: "title_bg1", logo: this.named("title_titlelogo"), row: 0, cursor: "titlecursor_a", intro: "title1st_w", bgm: 1 };
  }
  // The rows in title_menu's order (0 Start, 1 Search for bookmark, 2 Continue, 3 Config, 4 Extra, 5 Exit), one under the other in the
  // middle, 88 px apart as on the sheet; Continue (the newest automatic or quick save) is not available with none, and is focused first when
  // it is. The cursor (titlecursor_*: 32 frames in two rows of 16) turns on both sides of the focused row, the right one mirrored.
  // The first title of a visit opens from title1st_w / title1st_b (the logo's line on white / black) fading away. The logo and then the rows
  // come up as the Tsukihime port's title does them (uifx.js titleLogo / titleRowAlpha, the same engine): the logo at 1/120 a frame, the
  // rows after it. Mahoyo's own rates are not known (frente 01); a click or a key while they come up brings them up at once.
  async title() {
    this.close();
    this.begun = true;
    const look = this.titleLook();
    const t = el("div", "m-title");
    t.appendChild(this.picture(look.bg, "m-pic m-full m-title-bg"));
    const li = this.info(look.logo);
    const logo = place(this.picture(look.logo, "m-pic m-title-logo"), 960 - (li ? li.size[0] / 2 : 476), 140);
    t.appendChild(logo);
    const si = this.info("title_since");
    t.appendChild(place(this.picture("title_since", "m-pic"), 960 - (si ? si.size[0] / 2 : 98), 1014));
    const latest = await this.env.latest();
    const M = this.named("title_menu");
    const items = [
      [0, () => this.env.newGame(), false],
      [1, () => this.saves("load"), false],
      [2, () => { if (latest) this.env.loadSave(latest); }, !latest],
      [3, () => this.config(), false],
      [4, () => openExtraMenu(this), false],
      [5, async () => { if (await this.confirm(this.word("quitAsk"))) window.close(); }, !HOST],
    ];
    const left = this.sprite(look.cursor, 0, 0, "m-sp m-title-cursor");
    const right = this.sprite(look.cursor, 0, 0, "m-sp m-title-cursor m-flip");
    t.append(left, right);
    const aim = (x, y, w, h) => {
      left.style.display = right.style.display = "block";
      place(left, x - 85, y + h / 2 - 40);
      place(right, x + w + 10, y + h / 2 - 40);
    };
    const first = latest ? 2 : 0;
    const rows = items.map(([n, fn, off], i) => {
      const row = look.row + n;
      const k = this.cell(M, row, 0) || [0, 0, 200, 60];
      const x = Math.round(960 - k[2] / 2), y = Math.round(510 + i * 88 - k[3] / 2);
      const b = this.button(M, { normal: [row, 0], focus: [row, 1], off: [row, 0] }, fn, { off, cls: i === first ? "m-first" : "" });
      b.classList.add("m-title-row");
      if (off) b.classList.add("m-off");
      b.addEventListener("focus", () => aim(x, y, k[2], k[3]));
      if (i === first) aim(x, y, k[2], k[3]);   // where the focus starts (also when the page itself has no focus yet)
      t.appendChild(place(b, x, y));
      return b;
    });
    // the intro (title1st_*), the logo and the rows coming up
    let intro = null;
    if (!this.titleShown && this.info(look.intro)) { intro = this.picture(look.intro, "m-pic m-full m-title-intro"); t.appendChild(intro); }
    this.titleShown = true;
    let level = 0, white = intro ? 1 : 0, f = 0;
    const show = () => {
      if (intro) intro.style.opacity = String(Math.min(1, white));
      logo.style.opacity = String(level ** 3);
      const on = (level ** 3);
      rows.forEach((b, i) => { b.style.opacity = String(on * Math.max(0, Math.min(1, 2 * level - (i + 1) / rows.length)) * (b.off ? 0.45 : 1)); });
      left.style.opacity = right.style.opacity = String(on);
    };
    const hurry = () => { if (level < 1 || white > 0) { white = 0; level = 1; show(); return true; } return false; };
    const stop = frameLoop((dt) => {
      f += dt;
      if (white > 0) white = Math.max(0, white - dt / 60);   // the intro goes in a second
      else level = Math.min(1, level + dt / 120);
      show();
      const cell = Math.floor(f / 2) % 32;   // the cursor: a frame every two (as the click marks)
      left.show(cell >> 4, cell & 15);
      right.show(cell >> 4, cell & 15);
    });
    show();
    let hurried = false;   // the click that brought them up does not also choose a row
    t.addEventListener("pointerdown", (e) => { hurried = hurry(); if (hurried) e.stopPropagation(); }, true);
    t.addEventListener("click", (e) => { if (hurried) { hurried = false; e.stopPropagation(); } }, true);

    this.push("title", t, () => {});
    const top = this.stack.at(-1);
    top.cleanup = stop;
    top.onKey = () => hurry();
    this.audio.start();
    this.audio.playBGM(look.bgm, { "049": 1 });
  }

  // ---- the system menu (menu_window, midasi_system, menu_btn) ------------------------------------------------------
  // rows: 0 Place bookmark, 1 Search for bookmark, 2 Config, 3 System save, 4 Archive, 5 Title, 6 Back, 7 Exit; columns: focused, normal, -, off
  // System save writes what the whole game keeps (the read text, the global flags, the settings: env.systemSave) under the "Saving..." mark,
  // not a bookmark (PALPITE from its name and from the Switch's way: frente 01 looks for it in the engine). Archive opens the Archive
  // through setArchiveHandler / env.archive / extras.archive (frente 02), falling back to the backlog when no Archive screen is hooked yet.
  system(page = null) {
    if (page === "save" || page === 0) { this.saves("save"); return; }
    if (page === "load" || page === 1) { this.saves("load"); return; }
    if (page === "config" || page === 2) { this.config(); return; }
    this.stage.classList.add("menu-blur");
    const m = el("div", "m-system");
    m.appendChild(place(this.picture("menu_window", "m-pic"), 1220, 0));
    // the heading (midasi_system: SYSTEM over a line), in the window's top, its right end at the buttons' (PALPITE: the place)
    const H = this.named("midasi_system"), hk = this.cell(H, 0, 0);
    if (hk) m.appendChild(place(this.picture(H, "m-pic"), 1380 + 432 - (hk[0] + hk[2]), 70));
    const B = this.named("menu_btn");
    const items = [
      [0, () => this.saves("save")], [1, () => this.saves("load")], [2, () => this.config()],
      [3, () => this.saving(this.env.systemSave?.())], [4, () => this.openArchive()],
      [5, async () => { if (await this.confirm(this.word("titleAsk"))) this.env.toTitle(true, { fromStory: true, fade: true }); }],
      [6, () => this.close()],
      [7, async () => { if (await this.confirm(this.word("quitAsk"))) { await this.env.autosave(); window.close(); } }, !HOST],
    ];
    items.forEach(([row, fn, off], i) => {
      const b = this.button(B, { normal: [row, 1], focus: [row, 0], off: [row, 3] }, fn, { off: !!off, cls: i === 0 ? "m-first" : "" });
      m.appendChild(place(b, 1380, row < 6 ? 190 + i * 90 : row === 6 ? 740 : 890));
    });
    this.push("system", m, () => this.close(), { fade: MENU_FADE.open });
  }

  // ---- bookmarks: save / load (bg_save, bg_load, title_en, save_win, thumb_frame, thumbnail, newsave, quick_auto, save_page_btn) ----
  async saves(mode, page = 0) {
    const s = el("div", "m-saves");
    s.appendChild(this.picture(mode === "save" ? "bg_save" : "bg_load", "m-pic m-full"));
    s.appendChild(place(this.sprite(this.named("title"), mode === "save" ? 0 : 1, 0), 0, 34));
    const list = el("div", "m-slots");
    s.appendChild(list);
    const tabs = el("div", "m-pages");
    s.appendChild(tabs);
    const P = this.named("save_page_btn");
    const show = async (p) => {
      page = p;
      list.textContent = "";
      tabs.textContent = "";
      for (let k = 0; k <= PAGES; k++) {
        const b = this.button(P, { normal: k === p ? [1, k] : [0, k], focus: [2, k] }, () => { this.sound("page"); show(k); });
        b.classList.remove("m-focus");
        tabs.appendChild(place(b, 330 + k * 126, 4));
      }
      if (p === PAGES) {   // QUICK: the quick save and the automatic saves (shown to load)
        const q = await store.get("quicksave");
        const autos = (await store.get("autosaves")) || [];
        const rows = [[q, this.word("quick"), 0], ...autos.slice(0, PER_PAGE - 1).map((a) => [a, this.word("auto"), 1])];
        const newest = newestSaveIndex(rows.map((r) => r[0]));
        rows.forEach(([data, label, badge], i) => list.appendChild(this.slotRow(
          data, label, i, mode === "load" && data ? () => this.loadAsk(data) : null, null, { isNew: i === newest, badge },
        )));
        this.focusFirst(s);
        return;
      }
      const all = await Promise.all(Array.from({ length: PAGES * PER_PAGE }, (_, n) => store.get(`slot.${n}`)));
      const newest = newestSaveIndex(all);
      for (let i = 0; i < PER_PAGE; i++) {
        const n = p * PER_PAGE + i;
        const data = all[n];
        const act = mode === "save" ? () => this.saveTo(n, data, () => show(page)) : data ? () => this.loadAsk(data) : null;
        list.appendChild(this.slotRow(data, String(n + 1).padStart(2, "0"), i, act, data && mode === "save" ? async () => {
          if (await this.confirm(this.word("deleteAsk"))) { await store.del(`slot.${n}`); show(page); }
        } : null, { isNew: n === newest }));
      }
      this.focusFirst(s);
    };
    this.push(mode, s, () => this.pop(), { fade: CONFIG.pageRate });
    this.stack.at(-1).onKey = (e) => {
      if (e.key === "PageDown" || (e.key === "Tab" && !e.shiftKey)) { show((page + 1) % (PAGES + 1)); return true; }
      if (e.key === "PageUp" || (e.key === "Tab" && e.shiftKey)) { show((page + PAGES) % (PAGES + 1)); return true; }
      return false;
    };
    await show(page);
  }
  slotRow(data, label, i, act, del = null, { isNew = false, badge = null } = {}) {
    const b = this.button("save_win", { normal: [1, 0], focus: [0, 0] }, () => act?.(), { off: !act, cls: i === 0 ? "m-first" : "" });
    if (!act) b.show(1, 0);
    place(b, 216, 92 + i * 224);
    const frame = place(this.sprite("thumb_frame", 0, data ? 1 : 2), 40, 28);
    const thumbSheet = this.named("thumbnail");
    if (data?.thumb) {
      frame.appendChild(Object.assign(el("img", "m-slot-thumb"), { src: data.thumb }));
    } else if (this.info(thumbSheet)) {
      // thumbnail_en/ja: (1, 0) is the title-logo fallback for saves without a screenshot; (0, 0)/(0, 1) is NO DATA.
      const art = this.sprite(thumbSheet, data ? 1 : 0, 0, "m-sp m-slot-thumb-art");
      frame.appendChild(art);
      if (!data) {
        b.addEventListener("focus", () => art.show(0, 1));
        b.addEventListener("blur", () => art.show(0, 0));
      }
    }
    b.appendChild(frame);
    if (isNew && this.info(this.named("newsave"))) {
      b.appendChild(place(this.picture(this.named("newsave"), "m-pic m-slot-new"), 28, 14));
    }
    const info = el("div", "m-slot-info");
    const hasBadge = badge !== null && this.info(this.named("quick_auto"));
    if (data) {
      const when = new Date(data.when || 0).toLocaleString({ pt: "pt-BR", ja: "ja-JP", zc: "zh-CN", zt: "zh-TW" }[LANG] || "en-US");
      const head = hasBadge ? `<span class="m-slot-badge-gap"></span>` : esc(label);
      info.innerHTML = `<div class="m-slot-n">${head}<span class="m-slot-date">${esc(when)}</span></div><div class="m-slot-note">${this.render(data.note || "")}</div>`;
    } else {
      const head = hasBadge ? `<span class="m-slot-badge-gap"></span>` : esc(label);
      info.innerHTML = `<div class="m-slot-n">${head}</div><div class="m-slot-note m-empty">${this.word("noData")}</div>`;
    }
    if (hasBadge) info.appendChild(place(this.sprite(this.named("quick_auto"), badge, 0, "m-sp m-slot-badge"), 0, 6));
    b.appendChild(info);
    if (del) {
      const x = el("span", "m-slot-del", "✕");
      x.addEventListener("click", (e) => { e.stopPropagation(); del(); });
      b.appendChild(x);
    }
    return b;
  }
  async saveTo(n, old, refresh) {
    const s = this.env.makeSave();
    if (!s) { this.sound("unable"); this.env.toast(this.word("noPoint")); return; }
    if (!(await this.confirm(this.word(old ? "overwriteAsk" : "saveAsk")))) return;
    try {
      const write = store.set(`slot.${n}`, s);
      this.saving?.(write);
      await write;
    } catch (e) {
      this.sound("unable");
      this.env.toast(e.message, 4000);
      return;
    }
    this.sound("book");
    refresh();
  }
  async loadAsk(data) { if (await this.confirm(this.word("loadAsk"), { picture: data.thumb })) this.env.loadSave(data); }

  // ---- config (conf_frame, conf_band, conf_line, btn_base0/1/2/3/4, panel1/3/4, conf_sbar/2, conf_sbtn, conf_stxt*, face*/face2*/face_cursor) ---
  config(tab = 0, { fade = true } = {}) {
    const st = this.env.settings();
    const c = el("div", "m-config");
    c.appendChild(this.picture("bg_backlog", "m-pic m-full"));
    c.appendChild(place(this.picture(this.named("conf_title"), "m-pic"), 50, 20));
    c.appendChild(place(this.picture("conf_frame", "m-pic"), 50, 116));
    // conf_band: dark highlight behind the currently focused option row (tabs 0, 2, 3)
    const band = this.info("conf_band") ? place(this.picture("conf_band", "m-pic m-conf-band"), 84, 232) : null;
    if (band) c.appendChild(band);
    const focusBand = (y) => { if (band) { band.style.top = `${y}px`; band.style.opacity = "1"; } };
    const line = (y) => (this.info("conf_line") ? place(this.picture("conf_line", "m-pic m-conf-line"), 92, y) : el("div"));
    const T = this.named("btn_base0");
    // tabs: Audio Settings, Voice Settings, Text Settings, Control Settings, Control Description
    for (let k = 0; k < 5; k++) {
      const b = this.button(T, { normal: k === tab ? [3, k] : [0, k], focus: k === tab ? [3, k] : [1, k] }, () => { if (k !== tab) { this.pop(); this.config(k, { fade: false }); } },
        { cls: k === tab ? "m-first" : "" });
      c.appendChild(place(b, 120 + k * 336, 150));
    }
    const label = (sheet, row, y) => { const k = this.cell(sheet, row, 0); return place(this.sprite(sheet, row, 0), 500 - (k ? k[2] : 0), y); };
    const makeSlider = (x, y, sheet, value, onInput, bandY = null) => {
      const bar = place(this.sprite(sheet, 0, 0, "m-sp m-slider m-focus"), x, y);
      const knob = this.sprite("conf_sbtn", 1, 0, "m-sp m-knob");
      const k = this.cell(sheet, 0, 0), w = k ? k[2] : 892;
      const set = (v) => { value = Math.max(0, Math.min(1, v)); knob.style.left = `${value * w - 32}px`; };
      bar.appendChild(knob);
      bar.setValue = set;
      set(value);
      const drag = (e) => { const r = bar.getBoundingClientRect(); set((e.clientX - r.left) / r.width); onInput(value); };
      bar.addEventListener("pointerdown", (e) => { e.stopPropagation(); bar.setPointerCapture(e.pointerId); knob.show(0, 0); if (bandY !== null) focusBand(bandY); drag(e); bar.onpointermove = drag; });
      bar.addEventListener("pointerup", () => { bar.onpointermove = null; knob.show(1, 0); });
      bar.addEventListener("click", (e) => e.stopPropagation());
      bar.tabIndex = 0;
      bar.addEventListener("focus", () => { knob.show(0, 0); if (bandY !== null) focusBand(bandY); });
      bar.addEventListener("blur", () => knob.show(1, 0));
      bar.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.stopPropagation(); e.preventDefault(); set(value + (e.key === "ArrowRight" ? 0.05 : -0.05)); onInput(value); }
      });
      return bar;
    };
    const slider = (y, value, onInput, bandY = y - 46) => makeSlider(660, y, "conf_sbar", value, onInput, bandY);
    const ends = (y, sheet) => [place(this.sprite(this.named(sheet), 1, 0), 530, y + 26), place(this.sprite(this.named(sheet), 1, 1), 1570, y + 26)];
    const speakers = (y) => (this.info("conf_stxt2")
      ? [place(this.sprite("conf_stxt2", 0, 0), 612, y + 1), place(this.sprite("conf_stxt2", 0, 1), 1572, y + 1)]
      : []);
    // a row of switches: sheet btn_baseN, its columns, the one on now, onPick
    const switches = (y, sheet, cols, current, onPick, bandY = y - 16) => cols.map((col, i) => {
      const on = col === current;
      const b = place(this.button(this.named(sheet), { normal: on ? [1, col] : [3, col], focus: on ? [0, col] : [2, col] }, () => { onPick(col); this.pop(); this.config(tab, { fade: false }); }), 660 + i * 236, y);
      b.addEventListener("focus", () => focusBand(bandY));
      return b;
    });
    const v = this.audio.vol;
    if (tab === 0) {
      const P1 = this.named("panel1");
      c.append(label(P1, 0, 262), slider(270, v.bgm, (x) => this.audio.setVolume("bgm", x)), ...speakers(270), line(328));
      c.append(label(P1, 1, 352), slider(360, v.voice, (x) => this.audio.setVolume("voice", x)), ...speakers(360), line(418));
      c.append(label(P1, 2, 442), slider(450, v.se, (x) => this.audio.setVolume("se", x)), ...speakers(450), line(508));
      c.append(label(P1, 3, 532), slider(540, v.sys, (x) => { this.audio.setVolume("sys", x); this.sound("move"); }), ...speakers(540), line(598));
      c.append(label(P1, 5, 622), ...switches(608, "btn_base2", [0, 1], st.voiceOn === false ? 1 : 0, (k) => this.env.setSetting("voiceOn", k === 0)));
    } else if (tab === 1) {
      // the voices by character: face_on/off for heard characters (or cleared game), face2_on/off ("???") for unseen ones;
      // face_cursor frames the focused portrait and conf_sbar2 adjusts that character's individual volume.
      this.syncSeenSpeakers();
      let activeChar = 0;
      const cursor = this.info("face_cursor") ? place(this.picture("face_cursor", "m-pic m-face-cursor"), 149, 250) : null;
      const charSlider = this.info("conf_sbar2")
        ? makeSlider(806, 824, "conf_sbar2", (v.chars?.[0] ?? 50) / 100, (x) => this.audio.setCharacter(activeChar, { volume: Math.round(x * 100) }))
        : null;
      const selectChar = (k, fx, fy) => {
        activeChar = k;
        if (cursor) { place(cursor, fx - 1, fy); cursor.style.opacity = "1"; }
        charSlider?.setValue?.((this.audio.vol.chars?.[k] ?? 50) / 100);
      };
      for (let k = 0; k < 15; k++) {
        let on = v.charOn[k] !== false;
        const known = this.isSpeakerSeen(k);
        const sheetFor = (state) => this.named(known ? (state ? "face_on" : "face_off") : (state ? "face2_on" : "face2_off"));
        const fx = 150 + (k % 5) * 330, fy = 250 + Math.floor(k / 5) * 180;
        const b = this.button(sheetFor(on), { normal: [Math.floor(k / 3), k % 3] }, () => {
          on = !on;
          this.audio.setCharacter(k, { on });
          b.style.backgroundImage = `url("${this.url(sheetFor(on))}")`;
        }, { cls: `m-face${k === 0 ? " m-first" : ""}` });
        b.addEventListener("focus", () => selectChar(k, fx, fy));
        c.appendChild(place(b, fx, fy));
      }
      if (cursor) { c.appendChild(cursor); selectChar(0, 150, 250); }
      if (charSlider) {
        c.appendChild(line(792));
        c.appendChild(charSlider);
        if (this.info("conf_stxt2")) {
          c.append(place(this.sprite("conf_stxt2", 0, 0), 758, 825), place(this.sprite("conf_stxt2", 0, 1), 1134, 825));
        }
      }
    } else if (tab === 2) {
      const P3 = this.named("panel3");
      c.append(label(P3, 0, 262), slider(270, 1 - st.textSpeed / 100, (x) => { this.env.setSetting("textSpeed", Math.round((1 - x) * 100)); this.env.setSetting("readSpeed", Math.round((1 - x) * 60)); }), ...ends(240, "conf_stxt2"), line(332));
      c.append(label(P3, 1, 362), slider(370, 1 - (st.autoPage - 500) / 9500, (x) => { const ms = Math.round(500 + (1 - x) * 9500); this.env.setSetting("autoPage", ms); this.env.setSetting("autoClick", Math.round(ms * 0.75)); }), ...ends(340, "conf_stxt2"), line(432));
      c.append(label(P3, 2, 462), slider(470, st.windowAlpha ?? 1, (x) => this.env.setSetting("windowAlpha", x)), ...ends(440, "conf_stxt01"), line(532));
      c.append(label(P3, 4, 562));
      // Language selector using btn_base3 (wide plate + left/right arrows) when available, falling back to plain plates
      const curIdx = Math.max(0, LANG_PLATES.findIndex(([code]) => code === LANG));
      const pickLang = async (nextIdx) => {
        const [code] = LANG_PLATES[(nextIdx + LANG_PLATES.length) % LANG_PLATES.length];
        if (code !== LANG && await this.confirm(this.word("langAsk")) && chooseLang(code)) location.reload();
      };
      if (this.info("btn_base3")) {
        const plate = place(this.button("btn_base3", { normal: [1, 0], focus: [0, 0] }, () => pickLang(curIdx + 1), { cls: "m-langbar" }), 728, 544);
        plate.appendChild(el("span", "m-langbar-label", esc(LANG_PLATES[curIdx][1])));
        plate.addEventListener("focus", () => focusBand(528));
        plate.addEventListener("keydown", (e) => {
          if (e.key === "ArrowLeft") { e.stopPropagation(); e.preventDefault(); this.sound("decide"); pickLang(curIdx - 1); }
          else if (e.key === "ArrowRight") { e.stopPropagation(); e.preventDefault(); this.sound("decide"); pickLang(curIdx + 1); }
        });
        const prev = place(this.button("btn_base3", { normal: [2, 2], focus: [2, 4] }, () => pickLang(curIdx - 1)), 654, 550);
        const next = place(this.button("btn_base3", { normal: [2, 3], focus: [2, 5] }, () => pickLang(curIdx + 1)), 1282, 550);
        prev.addEventListener("focus", () => focusBand(528));
        next.addEventListener("focus", () => focusBand(528));
        c.append(prev, plate, next);
      } else {
        LANG_PLATES.forEach(([code, name], i) => {
          const b = el("button", `m-langbtn m-focus${code === LANG ? " on" : ""}`, esc(name));
          b.addEventListener("focus", () => focusBand(528));
          b.addEventListener("click", async (e) => { e.stopPropagation(); this.sound("decide"); if (code !== LANG && await this.confirm(this.word("langAsk")) && chooseLang(code)) location.reload(); });
          c.appendChild(place(b, 660 + i * 236, 552));
        });
      }
    } else if (tab === 3) {
      const P4 = this.named("panel4");
      // skip: all text / only what was read (btn_base1: All, Only When Read)
      c.append(label(P4, 0, 262), ...switches(248, "btn_base1", [0, 1], st.fastForward === "read" ? 1 : 0, (k) => this.env.setSetting("fastForward", k === 1 ? "read" : "full")), line(328));
      // the screen (btn_base4: Fullscreen, Windowed)
      c.append(label(P4, 1, 352), ...switches(338, "btn_base4", [0, 1], document.fullscreenElement ? 0 : 1, (k) => { if ((k === 0) !== !!document.fullscreenElement) this.env.fullscreen(); }), line(418));
      // a click stops the voice (btn_base2: OFF, ON)
      c.append(label(P4, 2, 442), ...switches(428, "btn_base2", [0, 1], st.voiceStop !== false ? 1 : 0, (k) => this.env.setSetting("voiceStop", k === 1)));
    } else {
      c.appendChild(place(this.picture(this.named("conf_manual1"), "m-pic"), 92, 230));
    }
    const D = this.named("btn_default");
    if (tab < 4) c.appendChild(place(this.button(D, { normal: [1, 0], focus: [0, 0] }, () => { this.env.resetSettings(); this.pop(); this.config(tab, { fade: false }); }), 820, 940));
    c.appendChild(place(this.button(this.named("menu_btn"), { normal: [6, 1], focus: [6, 0] }, () => this.pop()), 1430, 950));
    this.push("config", c, () => this.pop(), { fade: fade ? CONFIG.pageRate : 0 });
  }

  // ---- the backlog (bg_backlog, back_title, back_win, back_cv faces, back_cursor, scroll_bar) -----------------------------------
  backlog() {
    if (this.screen === "log") return;
    const records = this.text.history.slice(-200);
    const b = el("div", "m-log");
    b.appendChild(this.picture("bg_backlog", "m-pic m-full"));
    b.appendChild(place(this.picture(this.named("back_title"), "m-pic"), 0, 26));
    const list = place(el("div", "m-log-list"), 80, 116);
    const cursor = this.info("back_cursor") ? place(this.picture("back_cursor", "m-pic m-log-cursor"), 1784, 190) : null;
    const aimRow = (row) => {
      if (!cursor) return;
      const y = 116 + row.offsetTop - list.scrollTop + 78;
      if (y < 96 || y > 930) { cursor.style.opacity = "0"; return; }
      cursor.style.top = `${y}px`;
      cursor.style.opacity = "1";
    };
    let activeRow = null;
    for (const r of records) {
      const row = el("div", "m-log-row");
      const frame = this.sprite("back_win", 0, 0, "m-sp m-log-frame");
      row.appendChild(frame);
      const box = el("div", "m-log-text");
      try { renderLogPage(box, [r]); } catch { box.textContent = r.text; }
      row.appendChild(box);
      if (r.voice) {
        const k = speakerOf(r.voice);
        const face = this.sprite("back_cv", Math.floor(k / 5), k % 5, "m-sp m-log-face");
        face.addEventListener("click", (e) => { e.stopPropagation(); this.audio.playVoice(r.voice); });
        row.appendChild(face);
      }
      row.addEventListener("mouseenter", () => { frame.show(1, 0); activeRow = row; aimRow(row); });
      row.addEventListener("mouseleave", () => frame.show(0, 0));
      list.appendChild(row);
    }
    b.appendChild(list);
    if (cursor) b.appendChild(cursor);
    // Custom Mahoyo scroll_bar (track + thumb eased with uifx.js ScrollBarFx)
    let stopBar = null;
    if (this.info("scroll_bar")) {
      const trackH = 860, thumbH = 152, travel = trackH - thumbH;
      const bar = place(el("div", "m-scrollbar"), 1852, 116);
      const rail = this.sprite("scroll_bar", 0, 0, "m-sp m-scrollbar-rail");
      const thumb = el("div", "m-scrollbar-thumb");
      thumb.style.backgroundImage = `url("${this.url("scroll_bar")}")`;
      bar.append(rail, thumb);
      b.appendChild(bar);
      const fx = new ScrollBarFx(1);
      const fracOf = () => {
        const max = list.scrollHeight - list.clientHeight;
        return max > 0 ? Math.max(0, Math.min(1, list.scrollTop / max)) : 1;
      };
      const syncThumb = (now = false) => fx.set(fracOf(), { now });
      const paint = () => { thumb.style.top = `${Math.round(fx.shown() * travel)}px`; };
      stopBar = frameLoop((dt) => { fx.step(dt); paint(); });
      list.addEventListener("scroll", () => { syncThumb(false); if (activeRow) aimRow(activeRow); }, { passive: true });
      const dragTo = (e) => {
        const r = bar.getBoundingClientRect();
        const u = Math.max(0, Math.min(1, (e.clientY - r.top - (thumbH * r.height) / (2 * trackH)) / (r.height * (travel / trackH))));
        const max = Math.max(0, list.scrollHeight - list.clientHeight);
        list.scrollTop = u * max;
        fx.set(u, { now: true });
        paint();
      };
      bar.addEventListener("pointerdown", (e) => { e.stopPropagation(); bar.setPointerCapture(e.pointerId); dragTo(e); bar.onpointermove = dragTo; });
      bar.addEventListener("pointerup", () => { bar.onpointermove = null; });
      bar.addEventListener("click", (e) => e.stopPropagation());
    }
    b.appendChild(place(this.button(this.named("menu_btn"), { normal: [6, 1], focus: [6, 0] }, () => this.pop(), { cls: "m-first" }), 1500, 986));
    this.push("log", b, () => this.pop(), { fade: BACKLOG.rate });
    const top = this.stack.at(-1);
    top.cleanup = () => stopBar?.();
    top.onKey = (e) => {
      if (e.key === "ArrowUp") { list.scrollTop -= 206; return true; }
      if (e.key === "ArrowDown") { list.scrollTop += 206; return true; }
      if (e.key === "PageUp") { list.scrollTop -= 618; return true; }
      if (e.key === "PageDown") { list.scrollTop += 618; return true; }
      if (e.key === "Home") { list.scrollTop = 0; return true; }
      if (e.key === "End") { list.scrollTop = list.scrollHeight; return true; }
      return false;
    };
    requestAnimationFrame(() => {
      list.scrollTop = list.scrollHeight;
      if (list.lastElementChild) { activeRow = list.lastElementChild; aimRow(activeRow); }
    });
    list.addEventListener("wheel", (e) => { if (e.deltaY > 0 && list.scrollTop + list.clientHeight >= list.scrollHeight - 2) { this.pop(); e.preventDefault(); } }, { passive: false });
  }

  // ---- the mode panel (modepanel_window, mode_panel_btn: |< << > >> >| Q.Save Q.Load voice) and the mode marks ----------------------
  buildModePanel() {
    const q = el("div", "m-quick");
    q.appendChild(this.picture("modepanel_window", "m-pic"));
    const B = this.named("mode_panel_btn");
    const acts = [
      () => this.env.rewind?.(), () => this.backlog(), () => this.env.toggleAuto(), () => this.env.toggleSkip(),
      () => this.env.toggleSkip(true), () => this.env.quickSave(), () => this.env.quickLoad(), () => this.vm.replayVoice(),
    ];
    this.modeButtons = acts.map((fn, k) => {
      const b = this.button(B, { normal: [1, k], focus: [2, k] }, () => { if (this.vm.running) fn(); });
      b.classList.remove("m-focus");
      q.appendChild(place(b, 66 + k * 226, 18));
      return b;
    });
    q.addEventListener("mouseleave", () => this.hover(false));
    this.quick = q;
    this.sys.appendChild(q);
    for (const [id, col] of [["mode-skip", 3], ["mode-auto", 2]]) {
      const m = document.getElementById(id);
      if (m && !m.firstChild) m.appendChild(this.sprite("mode_disp", 0, col));
    }
  }
  quickBarHit(e) {
    if (!this.quick || !this.vm.running) return false;
    const r = this.stage.getBoundingClientRect(), y = ((e.clientY - r.top) * 1080) / r.height;
    const on = this.quick.classList.contains("on");
    if (y >= 0 && y < QUICK_ZONE) { this.hover(!on, true); return true; }
    if (on) { this.hover(false); return true; }
    return false;
  }
  hover(on, force = false) {
    if (!this.quick) return;
    if (on && (this.open || this.choosing) && !force) on = false;
    this.quick.classList.toggle("on", !!on);
    if (on) this.modes();
  }
  modes() {
    const lit = [false, false, !!this.vm.auto, !!this.vm.skipToggle && !this.vm.forceSkip, !!this.vm.skipToggle && !!this.vm.forceSkip];
    this.modeButtons?.forEach((b, k) => { if (lit[k]) b.show(3, k); else if (document.activeElement !== b) b.show(1, k); });
  }
  // the waiting marks: lineBreak_a / pageBreak_a, 40 frames each in two rows of twenty
  marks() {
    const m = document.getElementById("click-mark");
    if (!m) return;
    let f = 0;
    setInterval(() => {
      if (m.style.display !== "block") return;
      const name = m.classList.contains("page") ? "pagebreak_a" : "linebreak_a", info = this.info(name);
      if (!info) return;
      f = (f + 1) % 40;
      const k = info.cells[f >= 20 ? 1 : 0][f % 20];
      m.style.backgroundImage = `url("${this.url(name)}")`;
      m.style.backgroundSize = `${info.size[0]}px ${info.size[1]}px`;
      m.style.backgroundPosition = `${-k[0]}px ${-k[1]}px`;
      m.style.width = `${k[2]}px`;
      m.style.height = `${k[3]}px`;
    }, 1000 / 30);
  }
}

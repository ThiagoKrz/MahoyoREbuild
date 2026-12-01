import { APP, HOST, toBase64 } from "../apphost.js";
import { LANG, chooseLang, chosenLang } from "../lang.js";
import { htmlLangOf, playable } from "../languages.js";
import { keyLabel } from "../keys.js";
import { touchFirst } from "../touch.js";
import { launcherWords } from "./launcher-words.js";
import * as data from "./savedata.js";

const SECTIONS = ["about", "saves", "language", "controls"];
const SECTION_KEY = "mahoyo.launcher.section";
const NOTICE_KEY = "mahoyo.launcher.notice";
const TIP_KEY = "mahoyo.touch.hint";
const NAMES = { pt: "Português", en: "English", ja: "日本語", zc: "简体中文", zt: "繁體中文" };
const SOURCE = "https://github.com/ThiagoKrz/MahoyoREbuild";

function element(tag, klass, text) {
  const e = document.createElement(tag);
  if (klass) e.className = klass;
  if (text) e.textContent = text;
  return e;
}

function button(text, action, id, klass) {
  const b = element("button", klass, text);
  b.type = "button";
  if (id) b.dataset.action = id;
  b.addEventListener("click", action);
  return b;
}

function session(key, value) {
  try {
    if (value === undefined) return sessionStorage.getItem(key);
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch { /* the launcher still works without saved navigation */ }
}

function confirmBox(words) {
  const dialog = element("dialog", "ml-dialog");
  const form = element("form");
  form.method = "dialog";
  const question = element("p");
  question.id = "ml-question";
  dialog.setAttribute("aria-labelledby", question.id);
  const actions = element("div", "ml-actions");
  const cancel = element("button", "ml-button", words.cancel);
  cancel.value = "cancel";
  cancel.autofocus = true;
  const yes = element("button", "ml-button ml-accent", words.confirm);
  yes.value = "confirm";
  actions.append(cancel, yes);
  form.append(question, actions);
  dialog.append(form);

  return {
    dialog,
    ask(message) {
      if (!dialog.showModal) return Promise.resolve(window.confirm(message));
      if (dialog.open) return Promise.resolve(false);
      question.textContent = message;
      dialog.returnValue = "cancel";
      return new Promise((resolve) => {
        dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm"), { once: true });
        dialog.showModal();
      });
    },
  };
}

function controls(words, keys) {
  const list = (title, rows) => {
    const block = element("section", "ml-control-set");
    const labels = element("dl", "ml-controls");
    for (const [name, instruction] of rows) labels.append(element("dt", "", name), element("dd", "", instruction));
    block.append(element("h3", "", title), labels);
    return block;
  };
  const key = (id, extra) => [...keys.keys(id).map(keyLabel), extra].filter(Boolean).join(" / ");
  return [
    list(words.keyMouse, [
      [words.advance, key("advance", words.keyClick)], [words.log, key("log", words.keyWheel)],
      [words.menu, key("menu", words.keyRight)], [words.bar, key("bar", words.keyTop)],
      [words.fast, key("fast")], [words.hide, key("hide", words.keyMiddle)],
    ].filter(([, instruction]) => instruction)),
    list(words.touch, [
      [words.advance, words.tap], [words.log, words.swipeUp], [words.bar, words.swipeDown],
      [words.fast, words.hold], [words.hide, words.two],
    ]),
  ];
}

function changeLanguage(code, openSection) {
  const url = new URL(location.href);
  const changed = chooseLang(code);
  if (!changed && !url.searchParams.has("lang")) return;
  session(SECTION_KEY, openSection);
  if (APP || chosenLang() === code) url.searchParams.delete("lang");
  else url.searchParams.set("lang", code);
  location.replace(url.href);
}

async function downloadBackup(bytes) {
  if (HOST) {
    const result = await HOST.call("saveFile", { name: data.FILE_NAME, data: toBase64(bytes) });
    return !!result.saved;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/json" }));
  const a = element("a");
  a.href = url;
  a.download = data.FILE_NAME;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

export function mountLauncher(root, { keys, vm, stage, onPlay, decorateBookmark = (record) => record }) {
  const w = launcherWords(LANG);
  const shell = element("main", "ml-shell");
  const cover = element("div", "ml-cover");
  const name = element("h1", "ml-name");
  name.append("Mahoyo", element("span", "ml-name-end", "REbuild"));
  const play = button(w.play, () => playNow(), "play", "ml-play");
  const nav = element("nav", "ml-nav");
  nav.setAttribute("aria-label", w.nav);
  cover.append(name, play, nav);
  const panel = element("section", "ml-panel");
  panel.id = "ml-panel";
  panel.setAttribute("aria-labelledby", "ml-heading");
  const notice = element("p", "ml-notice");
  notice.setAttribute("role", "status");
  notice.hidden = true;
  const status = element("div", "ml-readout");
  const { dialog, ask } = confirmBox(w);
  const links = {};
  let active = session(SECTION_KEY);
  let busy = false;
  let tableRequest;
  let restoreButton;
  const say = (message, error = false) => {
    notice.textContent = message || "";
    notice.hidden = !message;
    notice.classList.toggle("ml-error", error);
  };

  function busyMode(on) {
    busy = on;
    for (const b of shell.querySelectorAll("button")) b.disabled = on;
    if (!on && restoreButton) restoreButton.disabled = !data.hasImported();
  }

  async function playNow() {
    if (busy) return;
    play.disabled = true;
    try {
      // Calling this directly in the click keeps the browser's audio activation.
      const entered = onPlay();
      root.hidden = true;
      stage.inert = false;
      await entered;
    } catch {
      root.hidden = false;
      stage.inert = true;
      say(w.gameError, true);
    } finally { play.disabled = false; }
  }

  async function withBusy(work, error = w.storageError) {
    if (busy) return;
    busyMode(true);
    say(w.preparing);
    try { await work(); } catch { say(error, true); }
    finally { busyMode(false); }
  }

  function reload(message) {
    session(SECTION_KEY, "saves");
    session(NOTICE_KEY, message);
    location.reload();
  }

  function withLabels(saves) {
    return Object.fromEntries(Object.entries(saves).map(([k, v]) =>
      [k, k === "autosaves" ? v.map(decorateBookmark) : decorateBookmark(v)]));
  }

  async function importFiles(files) {
    if (!files.length || !(await ask(w.askImport))) return;
    await withBusy(async () => {
      const entries = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
      let tables;
      if (data.needsBookmarkIndex(entries)) {
        tableRequest ||= fetch("/assets/msgindex.json").then((r) => {
          if (!r.ok) throw Error(r.status);
          return r.json();
        }).catch((error) => { tableRequest = null; throw error; });
        try { tables = { names: vm.index.names, lines: await tableRequest }; }
        catch { say(w.missingIndex, true); return; }
      }
      let proposed;
      try { proposed = data.readFiles(entries, tables); } catch (e) {
        say(/not supported/.test(e.message) ? w.badVersion : /no bookmarks/.test(e.message) ? w.noBookmarks : w.badFile, true);
        return;
      }
      proposed.saves = withLabels(proposed.saves);
      await data.importSaves(proposed);
      reload(w.loaded);
    });
  }

  async function refreshStatus() {
    try {
      const record = await data.loadedData(vm.lines.length);
      status.replaceChildren();
      if (!record) { status.append(element("p", "", w.empty)); return; }
      if (record.file) status.append(element("p", "ml-loaded", w.imported + " · " + record.file));
      const facts = element("dl", "ml-facts");
      [w.read, w.bookmarks, w.automatic, w.quick].forEach((title, i) => {
        const fact = element("div");
        fact.append(element("dt", "", title), element("dd", "", record.facts[i][0]));
        facts.append(fact);
      });
      status.append(facts);
    } catch { status.replaceChildren(element("p", "", w.storageError)); }
  }

  function saves() {
    const picker = element("input");
    picker.type = "file";
    picker.multiple = true;
    picker.hidden = true;
    picker.addEventListener("change", () => {
      const files = Array.from(picker.files);
      picker.value = "";
      importFiles(files);
    });
    const actions = element("div", "ml-actions ml-save-actions");
    const exportButton = button(w.export, () => withBusy(async () => {
      const bytes = await data.exportSaves();
      if (!bytes) { say(w.empty); return; }
      say(await downloadBackup(bytes) ? w.exported : "");
    }), "export", "ml-button ml-accent");
    restoreButton = button(w.restore, async () => {
      if (!(await ask(w.askRestore))) return;
      await withBusy(async () => {
        if (!(await data.removeImported())) throw Error();
        reload(w.restored);
      }, w.restoreError);
    }, "restore", "ml-button");
    restoreButton.disabled = !data.hasImported();
    const full = button(w.full, async () => {
      if (!(await ask(w.askFull))) return;
      await withBusy(async () => {
        const proposed = await data.fullSave({ lines: vm.lines.length, blocks: vm.readBlocks.length });
        proposed.saves = withLabels(proposed.saves);
        await data.importSaves(proposed, localStorage, { keepSaves: true, keepSettings: true });
        reload(w.fullLoaded);
      });
    }, "full", "ml-subtle");
    actions.append(exportButton, button(w.import, () => picker.click(), "import", "ml-button"), restoreButton);
    refreshStatus();
    return [element("p", "ml-copy", w.saveText), status, actions, picker, full];
  }

  function language() {
    const rows = element("div", "ml-languages");
    for (const { code, plate } of playable()) {
      const b = button(NAMES[code] || plate, () => changeLanguage(code, active), "language-" + code, "ml-language");
      b.lang = htmlLangOf(code);
      b.setAttribute("aria-pressed", String(code === LANG));
      if (code === LANG) {
        const pill = element("span", "ml-selected", w.selected);
        pill.lang = htmlLangOf(LANG);
        b.append(pill);
      }
      rows.append(b);
    }
    return [element("p", "ml-copy", w.languageText), rows];
  }

  function about() {
    const link = element("a", "ml-source", w.source);
    link.href = SOURCE;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    if (HOST) link.addEventListener("click", (e) => {
      e.preventDefault();
      HOST.call("open", { url: SOURCE }).catch(() => {});
    });
    return [element("p", "ml-intro", w.intro), element("p", "ml-copy", w.aboutText), link];
  }

  const views = { about, saves, language, controls: () => controls(w, keys) };
  function open(section) {
    active = section;
    session(SECTION_KEY, section);
    restoreButton = null;
    say("");
    for (const key of SECTIONS) {
      if (key === section) links[key].setAttribute("aria-current", "page");
      else links[key].removeAttribute("aria-current");
    }
    const heading = element("h2", "", w[section]);
    heading.id = "ml-heading";
    panel.replaceChildren(heading, ...views[section](), notice);
  }

  for (const key of SECTIONS) {
    links[key] = button(w[key], () => open(key), key, "ml-nav-button");
    links[key].setAttribute("aria-controls", panel.id);
    nav.append(links[key]);
  }
  shell.append(cover, panel, dialog);
  root.lang = htmlLangOf(LANG);
  root.replaceChildren(shell);
  root.hidden = false;
  stage.inert = true;
  open(SECTIONS.includes(active) ? active : "about");
  const message = session(NOTICE_KEY);
  if (message) { say(message); session(NOTICE_KEY, null); }
}

export function touchHint(lang) {
  const enabled = touchFirst() && !new URLSearchParams(location.search).has("script");
  let shown = !enabled;
  try { shown ||= !!localStorage.getItem(TIP_KEY); } catch { /* one hint for this visit */ }
  return () => {
    if (shown) return;
    shown = true;
    try { localStorage.setItem(TIP_KEY, "1"); } catch { /* one hint for this visit */ }
    const hint = element("aside", "ml-touch-hint", launcherWords(lang).tip);
    hint.setAttribute("role", "status");
    document.body.append(hint);
    setTimeout(() => hint.remove(), 6000);
  };
}

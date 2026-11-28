// mahoyo/extras.js - the Extra screens of WITCH ON THE HOLY NIGHT:
//   Extra Menu (extra_menu_en/ja + pt/ui/extra_menu_en): Archive / CGmode / Soundmode / Back (+ 100% Save)
//   Archive (archive_*): 20 books / 73 chapter entries, running archive.chs with G008 = entry.value (200+n)
//   CGmode (cg_* + th_img*): 21 pages of 20 thumbnails, fullscreen CG viewer with cycling
//   Soundmode (mu_*): 57 tracks with titles, composer, play/stop/prev/next/loop, progress bar
import { LANG, asset } from "../lang.js";
import {
  ExtrasUnlocks, CG_PER_PAGE, archiveUnlocked, archiveNew, bookUnlocked, bookHasNew,
  cgUnlocked, cgPageCount, cgPageSlice, musicUnlocked, musicTrackCell, formatTime,
} from "./unlocks.js";

const JA = LANG === "ja";
const SUFFIX = JA ? "ja" : "en";

const EXTRA_WORDS = {
  pt: {
    locked: "???",
    noCg: "Nenhuma imagem liberada ainda.",
    noTrack: "Nenhuma faixa liberada ainda.",
    notMapped: "Faixa indisponível",
    loopOn: "Repetir faixa: LIGADO",
    loopOff: "Repetir faixa: DESLIGADO",
    cgHint: "Clique / → próxima · ← anterior · Esc sair",
    archiveMissing: "Script de arquivo não encontrado.",
  },
  en: {
    locked: "???",
    noCg: "No CG unlocked yet.",
    noTrack: "No track unlocked yet.",
    notMapped: "Track unavailable",
    loopOn: "Repeat track: ON",
    loopOff: "Repeat track: OFF",
    cgHint: "Click / → next · ← prev · Esc close",
    archiveMissing: "Archive script not found.",
  },
  ja: {
    locked: "？？？",
    noCg: "まだ解放されたCGはありません。",
    noTrack: "まだ解放された曲はありません。",
    notMapped: "再生できません",
    loopOn: "1曲リピート：ON",
    loopOff: "1曲リピート：OFF",
    cgHint: "クリック / → 次へ · ← 前へ · Esc 閉じる",
    archiveMissing: "アーカイブスクリプトが見つかりません。",
  },
};

const ew = (k) => (EXTRA_WORDS[LANG] || EXTRA_WORDS.en)[k] ?? EXTRA_WORDS.en[k] ?? k;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
const place = (e, x, y) => { e.style.left = `${x}px`; e.style.top = `${y}px`; return e; };

let extrasCache = null;
export async function loadExtras() {
  if (!extrasCache) extrasCache = fetch("/assets/extras.json").then((r) => r.json());
  return extrasCache;
}

function getUnlocks(ui) {
  if (!ui.vm.extras) ui.vm.extras = new ExtrasUnlocks(globalThis.localStorage, ui.vm.globals);
  return ui.vm.extras;
}

function isLineRead(ui) {
  return (line) => (typeof ui.vm.isRead === "function" ? ui.vm.isRead(line) : false);
}

// ---- Extra Menu (extra_menu_en/ja, pt/ui/extra_menu_en) ----------------------------------------------------
// Rows 0-3 of extra_menu (dark brown normal col 0, deep blue focus col 1): Archive, CGmode, Soundmode, Back.
// Keeps Save 100% accessible below the four items.
export function openExtraMenu(ui) {
  const s = el("div", "m-extra");
  s.appendChild(ui.picture("title_bg2", "m-pic m-full"));
  const L = ui.named("title_titlelogo_b"), li = ui.info(L);
  s.appendChild(place(ui.picture(L, "m-pic"), 960 - (li ? li.size[0] / 2 : 476), 140));
  const si = ui.info("title_since");
  s.appendChild(place(ui.picture("title_since", "m-pic"), 960 - (si ? si.size[0] / 2 : 98), 1014));

  const M = ui.named("extra_menu");
  const items = [
    [0, () => openArchive(ui)],
    [1, () => openCGMode(ui)],
    [2, () => openSoundMode(ui)],
    [3, () => ui.pop()],
  ];

  const left = ui.sprite("titlecursor_b", 0, 0, "m-sp m-title-cursor");
  const right = ui.sprite("titlecursor_b", 0, 0, "m-sp m-title-cursor m-flip");
  let frame = 0;
  const spin = setInterval(() => {
    frame = (frame + 1) % 32;
    left.show(frame >> 4, frame & 15);
    right.show(frame >> 4, frame & 15);
  }, 45);
  s.append(left, right);

  items.forEach(([row, fn], i) => {
    const k = ui.cell(M, row, 0) || [0, 0, 280, 72];
    const x = 960 - k[2] / 2, y = 510 + i * 96 - k[3] / 2;
    const b = ui.button(M, { normal: [row, 0], focus: [row, 1] }, fn, { cls: i === 0 ? "m-first" : "" });
    place(b, x, y);
    b.addEventListener("focus", () => {
      left.style.display = right.style.display = "block";
      place(left, x - 80, y + k[3] / 2 - 40);
      place(right, x + k[2] + 5, y + k[3] / 2 - 40);
    });
    s.appendChild(b);
  });

  // Save 100% remains accessible from the Extra menu
  const save100 = el("button", "m-extra-save100 m-focus", esc(ui.word("complete")));
  save100.addEventListener("focus", () => { left.style.display = right.style.display = "none"; });
  save100.addEventListener("mouseenter", () => {
    if (document.activeElement !== save100) ui.sound("move");
    save100.focus({ preventScroll: true });
  });
  save100.addEventListener("click", async (e) => {
    e.stopPropagation();
    ui.sound("decide");
    if (!(await ui.confirm(ui.word("completeAsk")))) return;
    try {
      await ui.env.complete();
      getUnlocks(ui).unlockAll();
      ui.env.toast(ui.word("completeDone"), 3000);
    } catch (err) {
      ui.env.toast(err.message, 4000);
    }
  });
  s.appendChild(save100);

  ui.push("extra", s, () => ui.pop());
  ui.stack.at(-1).cleanup = () => clearInterval(spin);
}

// ---- Archive (archive_background, archive_frame, archive_bookbutton01-21, archive_window) ------------------
// 20 books on two shelves (10 top, 10 bottom). Opening a book shows its entries in archive_window; Read runs
// archive.chs with G008 = entry.value (200+n).
export async function openArchive(ui) {
  const data = await loadExtras();
  const u = getUnlocks(ui);
  const read = isLineRead(ui);
  const { books, entries } = data.archive;

  const s = el("div", "m-archive");
  s.appendChild(ui.picture("archive_background", "m-pic m-full"));

  const shelf = el("div", "m-archive-shelf");
  s.appendChild(shelf);

  // Place 10 books on the upper shelf (bottom y=514) and 10 on the lower shelf (bottom y=1016).
  // Scale each row so all books sit side-by-side inside the wooden shelf (x=140..1780, width=1640).
  const SHELF_LEFT = 140, SHELF_W = 1640;
  const rows = [
    { items: books.slice(0, 10), bottom: 514 },
    { items: books.slice(10), bottom: 1016 },
  ];

  let firstUnlocked = true;
  const bookButtons = [];

  for (const row of rows) {
    const widths = row.items.map((b) => {
      const sheet = `archive_bookbutton${String(b.button).padStart(2, "0")}`;
      return ui.cell(sheet, 0, 1)?.[2] || 180;
    });
    const rawW = widths.reduce((a, b) => a + b, 0);
    const scale = Math.min(1, SHELF_W / rawW);
    let x = SHELF_LEFT + (SHELF_W - rawW * scale) / 2;

    row.items.forEach((book, idx) => {
      const sheet = `archive_bookbutton${String(book.button).padStart(2, "0")}`;
      const cell = ui.cell(sheet, 0, 1) || [0, 0, 180, 380];
      const unlocked = bookUnlocked(book, entries, u, read);
      const cls = `m-archive-book${unlocked && firstUnlocked ? " m-first" : ""}`;
      if (unlocked && firstUnlocked) firstUnlocked = false;

      const btn = ui.button(sheet, { normal: [0, 1], focus: [0, 2], off: [0, 3] }, () => {
        openArchiveWindow(ui, book, entries, u, read);
      }, { off: !unlocked, cls });
      btn.style.transformOrigin = "left bottom";
      btn.style.transform = `scale(${scale.toFixed(4)})`;
      place(btn, Math.round(x), Math.round(row.bottom - cell[3]));

      if (unlocked && bookHasNew(book, entries, u, read)) {
        const badge = ui.picture(ui.named("archive_unread"), "m-pic m-archive-badge");
        btn.appendChild(badge);
      }

      shelf.appendChild(btn);
      bookButtons.push(btn);
      x += widths[idx] * scale;
    });
  }

  // Wooden frame on top of the shelf edges, title plate top-left, Back button bottom-right
  s.appendChild(ui.picture("archive_frame", "m-pic m-full m-archive-frame"));
  s.appendChild(place(ui.picture(ui.named("archive_title"), "m-pic"), 60, 24));
  const backBtn = place(
    ui.button(ui.named("archive_back"), { normal: [0, 0], focus: [0, 1] }, () => ui.pop(),
      { cls: firstUnlocked ? "m-first" : "" }),
    1680, 966,
  );
  s.appendChild(backBtn);

  ui.push("archive", s, () => ui.pop());
}

function openArchiveWindow(ui, book, entries, u, read) {
  const overlay = el("div", "m-archive-modal");
  const win = place(ui.picture(ui.named("archive_window"), "m-pic m-archive-win"), 312, 280);
  overlay.appendChild(win);

  // Chapter plate on the top-left folder tab
  const plateName = ui.named(`archive_${book.plate}`);
  if (ui.info(plateName)) {
    win.appendChild(place(ui.picture(plateName, "m-pic m-archive-plate"), 30, 8));
  }

  // Preview pane (right side of archive_window)
  const preview = el("div", "m-archive-preview");
  win.appendChild(preview);

  // Entry list (left box of archive_window)
  const list = el("div", "m-archive-list");
  win.appendChild(list);

  let selected = book.entries.find((n) => archiveUnlocked(entries[n], u, read)) ?? book.entries[0];

  const updatePreview = (n) => {
    const entry = entries[n];
    const open = archiveUnlocked(entry, u, read);
    preview.textContent = "";
    if (open && entry?.picture) {
      const img = el("img", "m-archive-thumb");
      img.src = asset(`/assets/ui/th_${entry.picture.toLowerCase()}.webp`);
      img.alt = "";
      preview.appendChild(img);
    } else {
      preview.appendChild(ui.picture(ui.named("cg_nodata"), "m-pic m-archive-nodata"));
    }
  };

  const rows = [];
  const selectRow = (n) => {
    selected = n;
    rows.forEach(({ idx, row, bg }) => {
      const active = idx === n;
      row.classList.toggle("selected", active);
      bg.show(active ? 1 : 0, 0);
    });
    updatePreview(n);
  };

  const startEntry = async (n) => {
    const entry = entries[n];
    if (!archiveUnlocked(entry, u, read)) { ui.sound("unable"); return; }
    const idx = ui.vm.index?.names?.indexOf("archive") ?? -1;
    if (idx < 0) { ui.env.toast(ew("archiveMissing"), 3000); return; }
    u.open(n);
    ui.sound("book");
    ui.vm.setVar("G008", entry.value);
    ui.close();
    await ui.env.startAt(idx);
  };

  book.entries.forEach((n) => {
    const entry = entries[n];
    const open = archiveUnlocked(entry, u, read);
    const row = el("button", `m-archive-row m-focus${n === selected ? " m-first" : ""}`);
    row.off = !open;
    row.tabIndex = open ? 0 : -1;

    const bg = ui.sprite("archive_txtsentaku", n === selected ? 1 : 0, 0, "m-sp m-archive-row-bg");
    row.appendChild(bg);

    const title = open ? (entry.title?.[LANG] || entry.title?.en || entry.script) : ew("locked");
    const label = el("span", `m-archive-row-title${open ? "" : " locked"}`, esc(title));
    row.appendChild(label);

    if (archiveNew(n, entry, u, read)) {
      row.appendChild(ui.picture(ui.named("archive_unread"), "m-pic m-archive-row-new"));
    }

    row.addEventListener("focus", () => { if (open) selectRow(n); });
    row.addEventListener("mouseenter", () => {
      if (!open) return;
      if (document.activeElement !== row) ui.sound("move");
      row.focus({ preventScroll: true });
    });
    row.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!open) { ui.sound("unable"); return; }
      selectRow(n);
      startEntry(n);
    });

    list.appendChild(row);
    rows.push({ idx: n, row, bg });
  });

  updatePreview(selected);

  // Read & Return buttons under the preview
  const readBtn = place(
    ui.button(ui.named("archive_read"), { normal: [0, 0], focus: [0, 1] }, () => startEntry(selected)),
    892, 376,
  );
  const returnBtn = place(
    ui.button(ui.named("archive_return"), { normal: [0, 0], focus: [0, 1] }, () => ui.pop()),
    1080, 376,
  );
  win.append(readBtn, returnBtn);

  overlay.addEventListener("click", (e) => { if (e.target === overlay) ui.pop(); });
  ui.push("archive-window", overlay, () => ui.pop());
  // Keep the bookshelf visible dimmed behind the parchment folder window
  const under = ui.stack.at(-2);
  if (under) under.el.style.visibility = "";
}

// ---- CGmode (cg_title, cg_page_win, cg_page_btn, cg_nodata, cg_cursol, th_img*) ----------------------------
// 21 pages of 20 thumbnails (5 columns x 4 rows). Clicking an unlocked thumbnail opens the fullscreen viewer.
export async function openCGMode(ui, startPage = 0) {
  const data = await loadExtras();
  const u = getUnlocks(ui);
  const cgs = data.cg || [];
  const totalPages = cgPageCount(cgs.length, CG_PER_PAGE);
  let page = Math.max(0, Math.min(totalPages - 1, startPage));

  const unlockedList = () => cgs.filter((id) => cgUnlocked(id, u));

  const s = el("div", "m-cg");
  s.appendChild(ui.picture("bg_backlog", "m-pic m-full"));
  s.appendChild(place(ui.picture(ui.named("cg_title"), "m-pic"), 50, 22));

  const counter = el("div", "m-cg-count", `${unlockedList().length} / ${cgs.length}`);
  s.appendChild(counter);

  const grid = el("div", "m-cg-grid");
  s.appendChild(grid);

  const cursor = ui.picture("cg_cursol", "m-pic m-cg-cursor");
  cursor.style.display = "none";
  grid.appendChild(cursor);

  const pager = el("div", "m-cg-pager");
  s.appendChild(pager);

  const backBtn = place(
    ui.button(ui.named("menu_btn"), { normal: [6, 1], focus: [6, 0] }, () => ui.pop()),
    1540, 974,
  );
  s.appendChild(backBtn);

  const renderPage = (p) => {
    page = ((p % totalPages) + totalPages) % totalPages;
    counter.textContent = `${unlockedList().length} / ${cgs.length}`;

    // Rebuild grid slots (keep cursor node)
    grid.textContent = "";
    cursor.style.display = "none";
    grid.appendChild(cursor);

    const slice = cgPageSlice(cgs, page, CG_PER_PAGE);
    let firstSet = false;
    slice.forEach((id, i) => {
      const col = i % 5, row = Math.floor(i / 5);
      const x = 72 + col * 360, y = 116 + row * 212;
      const open = cgUnlocked(id, u);

      const slot = el("button", `m-cg-slot m-focus${open && !firstSet ? " m-first" : ""}`);
      slot.off = !open;
      slot.tabIndex = open ? 0 : -1;
      place(slot, x, y);

      if (open) {
        firstSet = true;
        const img = el("img", "m-cg-thumb");
        img.src = asset(`/assets/ui/th_${id.toLowerCase()}.webp`);
        img.alt = id;
        img.loading = "lazy";
        slot.appendChild(img);

        const aim = () => {
          cursor.style.display = "block";
          place(cursor, x, y);
        };
        slot.addEventListener("focus", aim);
        slot.addEventListener("mouseenter", () => {
          if (document.activeElement !== slot) ui.sound("move");
          slot.focus({ preventScroll: true });
        });
        slot.addEventListener("click", (e) => {
          e.stopPropagation();
          ui.sound("decide");
          openCGViewer(ui, unlockedList(), id);
        });
      } else {
        slot.appendChild(ui.picture(ui.named("cg_nodata"), "m-pic m-cg-nodata"));
        slot.addEventListener("click", (e) => { e.stopPropagation(); ui.sound("unable"); });
      }
      grid.appendChild(slot);
    });

    // Page buttons (cg_page_win arrows + cg_page_btn 1..21)
    pager.textContent = "";
    const prev = ui.button("cg_page_win", { normal: [0, 0], focus: [1, 0] }, () => {
      ui.sound("page");
      renderPage(page - 1);
    });
    prev.classList.remove("m-focus");
    pager.appendChild(place(prev, 42, 16));

    const P = ui.named("cg_page_btn");
    for (let k = 0; k < totalPages; k++) {
      const active = k === page;
      const b = ui.button(P, { normal: active ? [1, k] : [0, k], focus: [1, k] }, () => {
        if (k === page) return;
        ui.sound("page");
        renderPage(k);
      });
      b.classList.remove("m-focus");
      pager.appendChild(place(b, 102 + k * 66, 12));
    }

    const next = ui.button("cg_page_win", { normal: [0, 1], focus: [1, 1] }, () => {
      ui.sound("page");
      renderPage(page + 1);
    });
    next.classList.remove("m-focus");
    pager.appendChild(place(next, 102 + totalPages * 66 + 8, 16));

    ui.focusFirst(s);
  };

  ui.push("cgmode", s, () => ui.pop());
  ui.stack.at(-1).onKey = (e) => {
    if (e.key === "PageDown" || (e.key === "Tab" && !e.shiftKey)) { ui.sound("page"); renderPage(page + 1); return true; }
    if (e.key === "PageUp" || (e.key === "Tab" && e.shiftKey)) { ui.sound("page"); renderPage(page - 1); return true; }
    return false;
  };
  renderPage(page);
}

// Full-screen CG viewer: cycles through unlocked CGs with click / Left / Right; falls back to thumbnail if
// the full-resolution .avif was not extracted (e.g. IMG3000+ CG-only images).
function openCGViewer(ui, list, startId) {
  if (!list.length) { ui.env.toast(ew("noCg"), 2500); return; }
  let index = Math.max(0, list.indexOf(startId));
  let hudVisible = true;

  const v = el("div", "m-cg-viewer");
  const img = el("img", "m-cg-full");
  const hud = el("div", "m-cg-hud");
  v.append(img, hud);

  const show = (i) => {
    index = ((i % list.length) + list.length) % list.length;
    const id = list[index];
    const thumbUrl = asset(`/assets/ui/th_${id.toLowerCase()}.webp`);
    const fullUrl = asset(`/assets/img/${id}.avif`);
    img.onerror = () => {
      img.onerror = null;
      img.src = thumbUrl;
    };
    img.src = fullUrl;
    img.alt = id;
    hud.textContent = `${id}  (${index + 1} / ${list.length})  —  ${ew("cgHint")}`;
  };

  v.addEventListener("click", (e) => {
    e.stopPropagation();
    if (list.length > 1) { ui.sound("page"); show(index + 1); }
    else ui.pop();
  });

  ui.push("cg-viewer", v, () => ui.pop());
  ui.stack.at(-1).onKey = (e) => {
    if (e.key === "Escape" || e.key === "Backspace") { ui.back(); return true; }
    if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === " " || e.key === "Enter") {
      if (list.length > 1) { ui.sound("page"); show(index + 1); }
      return true;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      if (list.length > 1) { ui.sound("page"); show(index - 1); }
      return true;
    }
    if (e.key === "h" || e.key === "H") {
      hudVisible = !hudVisible;
      hud.style.display = hudVisible ? "" : "none";
      return true;
    }
    return true;
  };
  show(index);
}

// ---- Soundmode (mu_title, mu_bar, mu_bartext_composer, mu_btn, mu_text0/1/2/3) -----------------------------
// 57 tracks displayed in a 3-column scrollable grid using the game's pill art (mu_text1/2/3), with playback
// powered by the game's audio engine (playBGM / stopBGM), loop-1 toggle, prev/next, and live progress bar.
export async function openSoundMode(ui) {
  const data = await loadExtras();
  const u = getUnlocks(ui);
  const tracks = data.music || [];

  const s = el("div", "m-sound");
  s.appendChild(ui.picture("bg_backlog", "m-pic m-full"));
  s.appendChild(place(ui.picture(ui.named("mu_title"), "m-pic"), 50, 22));

  // Now-playing bar
  const bar = el("div", "m-sound-bar");
  bar.appendChild(ui.picture("mu_bar", "m-pic m-sound-bar-line"));

  const nowTitle = el("div", "m-sound-now-title", "—");
  const composerEl = el("div", "m-sound-composer");
  const clockEl = el("div", "m-sound-clock", "00:00 / 00:00");
  const progTrack = el("div", "m-sound-prog");
  const progFill = el("div", "m-sound-prog-fill");
  progTrack.appendChild(progFill);
  bar.append(nowTitle, composerEl, clockEl, progTrack);
  s.appendChild(bar);

  let current = -1;
  let playing = false;
  let loopOne = true;
  const rows = [];

  const unlockedIndices = () => tracks.map((t, i) => (musicUnlocked(t, u) ? i : -1)).filter((i) => i >= 0);

  const setComposer = (comp) => {
    composerEl.style.backgroundImage = "";
    if (comp === null || comp === undefined || comp < 0 || comp > 3) return;
    const sheet = ui.named("mu_bartext_composer");
    composerEl.style.backgroundImage = `url("${ui.url(sheet)}")`;
    composerEl.style.backgroundPosition = `0px ${-comp * 58}px`;
    composerEl.style.backgroundSize = "616px 232px";
  };

  const refreshButtons = () => {
    rows.forEach(({ i, setVisual }) => setVisual(i === current && playing));
    btnLoop.show(loopOne ? 2 : 0, 4);
    btnPlay.show(playing ? 2 : 0, 1);
  };

  const stopTrack = () => {
    playing = false;
    ui.audio.stopBGM(180);
    progFill.style.width = "0%";
    const secs = current >= 0 ? (tracks[current]?.secs || 0) : 0;
    clockEl.textContent = `00:00 / ${formatTime(secs)}`;
    refreshButtons();
  };

  const playTrack = (i) => {
    const t = tracks[i];
    if (!t || !t.bgm) { ui.sound("unable"); ui.env.toast(ew("notMapped"), 2000); return; }
    if (!musicUnlocked(t, u)) { ui.sound("unable"); return; }
    current = i;
    playing = true;
    ui.audio.start();
    // Force restart even if the same track number was already in bgmState
    ui.audio.stopBGM(0);
    ui.audio.playBGM(t.bgm, { "049": loopOne ? 1 : 0, "017": 100 });
    nowTitle.textContent = `#${String(i + 1).padStart(2, "0")}`;
    setComposer(t.composer);
    clockEl.textContent = `00:00 / ${formatTime(t.secs)}`;
    progFill.style.width = "0%";
    refreshButtons();
  };

  const stepTrack = (dir) => {
    const list = unlockedIndices();
    if (!list.length) { ui.sound("unable"); ui.env.toast(ew("noTrack"), 2000); return; }
    const pos = list.indexOf(current);
    const nextIdx = pos < 0 ? list[0] : list[(pos + dir + list.length) % list.length];
    playTrack(nextIdx);
  };

  // Playback controls (mu_btn: 0 Prev, 1 Play, 2 Stop, 3 Next, 4 Repeat-1)
  const controls = el("div", "m-sound-controls");
  const MB = ui.named("mu_btn");
  const btnPrev = ui.button(MB, { normal: [0, 0], focus: [1, 0] }, () => stepTrack(-1));
  const btnPlay = ui.button(MB, { normal: [0, 1], focus: [1, 1] }, () => {
    if (current >= 0) playTrack(current);
    else stepTrack(1);
  });
  const btnStop = ui.button(MB, { normal: [0, 2], focus: [1, 2] }, () => stopTrack());
  const btnNext = ui.button(MB, { normal: [0, 3], focus: [1, 3] }, () => stepTrack(1));
  const btnLoop = ui.button(MB, { normal: [2, 4], focus: [1, 4] }, () => {
    loopOne = !loopOne;
    ui.env.toast(ew(loopOne ? "loopOn" : "loopOff"), 1500);
    if (playing && current >= 0) playTrack(current);
    else refreshButtons();
  });

  [btnPrev, btnPlay, btnStop, btnNext, btnLoop].forEach((b, k) => {
    b.classList.remove("m-focus");
    controls.appendChild(place(b, k * 140, 0));
  });
  s.appendChild(controls);

  // Track grid (57 tracks across 3 columns of native 524x72 pills)
  const listEl = el("div", "m-sound-list");
  s.appendChild(listEl);

  let firstSet = false;
  tracks.forEach((track, i) => {
    const open = musicUnlocked(track, u);
    const { sheet, row, col } = musicTrackCell(i);
    const normalSheet = ui.named(`mu_text${sheet}_b_select`);
    const focusSheet = ui.named(`mu_text${sheet}_select`);
    const playSheet = ui.named(`mu_text${sheet}_selecting`);

    const btn = el("button", `m-sound-item m-focus${open && !firstSet ? " m-first" : ""}`);
    btn.off = !open;
    btn.tabIndex = open ? 0 : -1;
    if (open && !firstSet) firstSet = true;

    const pill = open
      ? ui.sprite(normalSheet, row, col, "m-sp m-sound-pill")
      : ui.sprite("mu_text0", 0, 0, "m-sp m-sound-pill");
    btn.appendChild(pill);

    if (!open) {
      btn.appendChild(el("span", "m-sound-locked", `${String(i + 1).padStart(2, "0")}  ${ew("locked")}`));
    }

    const setSheet = (name) => {
      const info = ui.info(name), k = info?.cells?.[row]?.[col];
      if (!k) return;
      pill.style.backgroundImage = `url("${ui.url(name)}")`;
      pill.style.backgroundPosition = `${-k[0]}px ${-k[1]}px`;
      pill.style.backgroundSize = `${info.size[0]}px ${info.size[1]}px`;
    };

    const setVisual = (isPlaying) => {
      btn.classList.toggle("playing", isPlaying);
      if (!open) return;
      const focused = document.activeElement === btn;
      setSheet(isPlaying ? playSheet : focused ? focusSheet : normalSheet);
    };

    btn.addEventListener("focus", () => setVisual(i === current && playing));
    btn.addEventListener("blur", () => setVisual(i === current && playing));
    btn.addEventListener("mouseenter", () => {
      if (!open) return;
      if (document.activeElement !== btn) ui.sound("move");
      btn.focus({ preventScroll: true });
    });
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!open) { ui.sound("unable"); return; }
      ui.sound("decide");
      playTrack(i);
    });

    listEl.appendChild(btn);
    rows.push({ i, btn, setVisual });
  });

  // Back button
  const backBtn = place(
    ui.button(ui.named("menu_btn"), { normal: [6, 1], focus: [6, 0] }, () => ui.pop(),
      { cls: !firstSet ? "m-first" : "" }),
    1540, 974,
  );
  s.appendChild(backBtn);

  // Live progress & auto-advance timer
  const timer = setInterval(() => {
    if (!playing || current < 0) return;
    const t = tracks[current];
    const rec = ui.audio.bgm;
    const ctx = ui.audio.ctx;
    if (!rec) {
      if (!loopOne) stepTrack(1);
      else stopTrack();
      return;
    }
    const dur = rec.n?.s?.buffer?.duration || t?.secs || 0;
    const pos = rec.n && ctx ? Math.max(0, ui.audio.playedTo(rec.n, ctx.currentTime)) : 0;
    const shownDur = t?.secs || dur;
    clockEl.textContent = `${formatTime(pos)} / ${formatTime(shownDur)}`;
    progFill.style.width = `${shownDur > 0 ? Math.min(100, (pos / shownDur) * 100) : 0}%`;
  }, 200);

  const leave = () => {
    clearInterval(timer);
    // Restore title BGM if we changed or stopped music while in Soundmode
    if (current >= 0) {
      ui.audio.stopBGM(0);
      ui.audio.playBGM(1, { "049": 1 });
    }
  };

  ui.push("soundmode", s, () => ui.pop());
  ui.stack.at(-1).cleanup = leave;
  ui.stack.at(-1).onKey = (e) => {
    if (e.key === " ") {
      if (playing) stopTrack();
      else if (current >= 0) playTrack(current);
      else stepTrack(1);
      return true;
    }
    return false;
  };
}

// mahoyo/teatime.js - Tea Time chapter intermission screen (X13c in teatime1..9, 5a, 5b, a, b, c).
//
// At the end of each chapter the script jumps to teatime<N>, fades in the intermission illustration and chapter card,
// logs the title with MSG "$0241xx@e" + PAGE, and pauses on X13c(id) (1-13). The player may continue to the next
// chapter (Next), save a bookmark (Save), open Archive/Backlog (Archive), or return to the title screen (Title).
//
// Light illustrations (mean RGB > 180, layer 4 = img6032) use the dark buttons (_b); dark illustrations (mean RGB < 60,
// layer 4 = img6033) use the white buttons (_w). Each sheet has 4 rows: 0 normal, 1 focus, 2 active, 3 disabled.
import { LANG } from "../lang.js";

export const TEATIME_CHAPTERS = {
  1:  { script: "teatime1",  next: "2_1",  theme: "b" },
  2:  { script: "teatime2",  next: "3_1",  theme: "w" },
  3:  { script: "teatime3",  next: "4_1",  theme: "b" },
  4:  { script: "teatime4",  next: "5a_1", theme: "w" },
  5:  { script: "teatime5a", next: "5b_1", theme: "w" },
  6:  { script: "teatime5b", next: "6_1",  theme: "b" },
  7:  { script: "teatime6",  next: "7_1",  theme: "b" },
  8:  { script: "teatime7",  next: "8_1",  theme: "b" },
  9:  { script: "teatime8",  next: "9_0",  theme: "b" },
  10: { script: "teatime9",  next: "a_0",  theme: "w" },
  11: { script: "teatimea",  next: "b_1",  theme: "w" },
  12: { script: "teatimeb",  next: "c_0",  theme: "w" },
  13: { script: "teatimec",  next: "d_1",  theme: "b" },
};

export const TEATIME_ACTIONS = ["next", "save", "archive", "title"];

export function teatimeInfo(id) {
  return TEATIME_CHAPTERS[Number(id)] || { script: `teatime${id}`, next: null, theme: "b" };
}

export function teatimeTheme(id) {
  return teatimeInfo(id).theme;
}

export function teatimeSheet(action, id, lang = LANG) {
  const suffix = lang === "ja" ? "ja" : "en";
  return `teatime_${action}_${teatimeTheme(id)}_${suffix}`;
}

// Shows the Tea Time overlay over the live illustration and resolves when the player chooses Next ("next") or Title ("title").
export function openTeaTime({ ui, id, onArchive = null }) {
  return new Promise((resolve) => {
    const info = teatimeInfo(id);
    const root = document.createElement("div");
    root.className = `m-teatime m-teatime-${info.theme}`;
    root.dataset.teatimeId = String(id);

    const menu = document.createElement("div");
    menu.className = "m-teatime-menu";

    let settled = false;
    const finish = (choice) => {
      if (settled) return;
      settled = true;
      ui.pop();
      resolve(choice);
    };

    const handlers = {
      next: () => finish("next"),
      save: () => ui.saves("save"),
      archive: () => {
        if (onArchive) onArchive();
        else if (typeof ui.archive === "function") ui.archive();
        else ui.backlog();
      },
      title: async () => {
        if (await ui.confirm(ui.word("titleAsk"))) {
          finish("title");
          ui.env.toTitle(true, { fromStory: true, fade: true });
        }
      },
    };

    // Each teatime_* sheet is a 4-row vertical strip (row 0 normal, 1 focus, 2 active, 3 disabled) at full sheet width
    // (atlas.py splits multi-word labels like "next episode" into multiple horizontal cells, so slice by the 4 rows directly).
    const makeRowButton = (sheet, onClick, cls) => {
      const info = ui.info(sheet);
      const w = info?.size?.[0] || 440;
      const h = info?.size?.[1] || 457;
      const rowH = Math.floor(h / 4);
      const url = ui.url(sheet);
      const b = document.createElement("div");
      b.className = `m-sp m-btn m-focus ${cls}`;
      b.tabIndex = 0;
      b.style.width = `${w}px`;
      b.style.height = `${rowH}px`;
      b.style.backgroundImage = `url("${url}")`;
      b.style.backgroundSize = `${w}px ${h}px`;
      const showRow = (r) => { b.style.backgroundPosition = `0px ${-r * rowH}px`; };
      showRow(0);
      b.addEventListener("focus", () => showRow(1));
      b.addEventListener("blur", () => showRow(0));
      b.addEventListener("mouseenter", () => {
        if (document.activeElement !== b) ui.sound("move");
        b.focus({ preventScroll: true });
      });
      b.addEventListener("click", (e) => { e.stopPropagation(); ui.sound("decide"); onClick(e); });
      return b;
    };

    TEATIME_ACTIONS.forEach((act, idx) => {
      const sheet = teatimeSheet(act, id);
      const btn = makeRowButton(sheet, () => handlers[act](), `m-teatime-btn${idx === 0 ? " m-first" : ""}`);
      btn.dataset.action = act;
      btn.setAttribute("aria-label", act);
      menu.appendChild(btn);
    });

    root.appendChild(menu);
    // Right-click / Escape during Tea Time does not skip the intermission; Next advances to the next chapter.
    ui.push("teatime", root, () => {});
  });
}

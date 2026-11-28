// mahoyo/wik.js - WIK mode ("Who is Killer?", the detective extra chapter: wik_titlein, wik_robby, wik_select_a..z, wik_fin).
//
// Most decisions (wik_select_a..u, w, x, z) are standard SELR/SELC/SELS text choices. Two culprit-deduction screens
// (wik_select_v and wik_select_y) use X164 followed by SELS with 14 target labels and no SELR rows, letting the player
// pick one of the 14 suspects shown via wik_sel00..13 (color on focus/hover) and wik_sel00_mono..13_mono (unfocused).
import { LANG, asset } from "../lang.js";

export const WIK_SUSPECT_COUNT = 14;
export const WIK_ENTRY_SCRIPT = "wik_titlein";
export const WIK_LOBBY_SCRIPT = "wik_robby";

export const WIK_PROMPTS = {
  pt: "Quem é o culpado?",
  en: "Who is the culprit?",
  ja: "犯人は誰？",
};

export function wikPrompt(lang = LANG) {
  return WIK_PROMPTS[lang] || WIK_PROMPTS.en;
}

export function wikSuspectArt(index, focused = false) {
  const n = String(Math.max(0, Math.min(WIK_SUSPECT_COUNT - 1, Number(index) || 0))).padStart(2, "0");
  return focused ? `wik_sel${n}` : `wik_sel${n}_mono`;
}

// Filters valid (non-"-1") target labels from a SELS argument list.
export function wikTargets(targets, max = WIK_SUSPECT_COUNT) {
  return (targets || []).filter((t) => t && t !== "-1").slice(0, max);
}

// Opens the 14-suspect visual selection screen (X164 + SELS in wik_select_v / wik_select_y) and resolves to the chosen index (0..13).
export function openWikSuspectSelect({ ui, count = WIK_SUSPECT_COUNT }) {
  const total = Math.max(1, Math.min(WIK_SUSPECT_COUNT, Number(count) || WIK_SUSPECT_COUNT));
  return new Promise((resolve) => {
    ui.choosing = true;
    const screen = document.createElement("div");
    screen.className = "m-wik-select";

    const header = document.createElement("div");
    header.className = "m-wik-header";
    header.textContent = wikPrompt();
    screen.appendChild(header);

    const grid = document.createElement("div");
    grid.className = "m-wik-grid";

    let settled = false;
    const pick = (idx) => {
      if (settled) return;
      settled = true;
      ui.choosing = false;
      ui.pop();
      resolve(idx);
    };

    const cards = [];
    for (let i = 0; i < total; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `m-wik-card m-focus${i === 0 ? " m-first" : ""}`;
      btn.dataset.suspect = String(i);
      btn.setAttribute("aria-label", `Suspect ${i + 1}`);

      const img = document.createElement("img");
      img.className = "m-wik-portrait";
      img.alt = "";
      img.draggable = false;
      const monoUrl = asset(`/assets/ui/${wikSuspectArt(i, false)}.webp`);
      const colorUrl = asset(`/assets/ui/${wikSuspectArt(i, true)}.webp`);
      img.src = monoUrl;

      const setLit = (on) => {
        btn.classList.toggle("lit", on);
        img.src = on ? colorUrl : monoUrl;
      };
      btn.addEventListener("focus", () => setLit(true));
      btn.addEventListener("blur", () => setLit(false));
      btn.addEventListener("mouseenter", () => {
        if (document.activeElement !== btn) ui.sound("move");
        btn.focus({ preventScroll: true });
      });
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        ui.sound("decide");
        pick(i);
      });

      btn.appendChild(img);
      grid.appendChild(btn);
      cards.push(btn);
    }

    screen.appendChild(grid);
    ui.push("wik-select", screen, () => {});
    // 2 rows x 7 columns keyboard navigation
    const cols = 7;
    const top = ui.stack.at(-1);
    if (top) {
      top.onKey = (e) => {
        const cur = cards.indexOf(document.activeElement);
        const i = cur >= 0 ? cur : 0;
        let next = -1;
        if (e.key === "ArrowRight") next = (i + 1) % total;
        else if (e.key === "ArrowLeft") next = (i - 1 + total) % total;
        else if (e.key === "ArrowDown") next = (i + cols) % total;
        else if (e.key === "ArrowUp") next = (i - cols + total) % total;
        else if (e.key === "Enter" || e.key === " ") { cards[i]?.click(); return true; }
        else if (e.key === "Escape" || e.key === "Backspace") return true;
        if (next >= 0) {
          cards[next]?.focus({ preventScroll: true });
          ui.sound("move");
          return true;
        }
        return false;
      };
    }
  });
}

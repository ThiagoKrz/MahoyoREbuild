// mahoyo/balloons.js - speech balloons for the Ploys corners (nz1-nz6, styles 3-98 in system.json "windows").
//
// Coordinates and row layout come from the Switch main (1.0.2 update, web-dev/tools/mahoyo/balloons.py):
//   - F1105 is the style; when playing in a non-Japanese language (!orig) and F1109 > 0, native 0x1ad50 uses F1109.
//   - F1106 / F1107 pick x / y offsets from windows.x / windows.y (1280 x 720 units, x 1.5 -> 1920 x 1080 stage px).
//   - styles[n] = [picture, x, y, tx, ty, rowWidth, sx, sy], where (x, y) is the balloon's top-left, (tx, ty) is the
//     text origin relative to (x, y), rowWidth is in 640 units (x 3 -> px), and (sx, sy) scales the balloon from its
//     top-left (0x8a980 / 0x90730).
//   - F1108 is the balloon's row count: native 0x1b6d4 centres the rows on the text origin y, 82 px apart.
import { ORIG, asset } from "../lang.js";

export const BALLOON_ROW_PITCH = 82;   // 1080p px between balloon rows (native 0x1b6d4)
export const BALLOON_STAGE_SCALE = 1.5;   // 1280 x 720 units -> 1920 x 1080 stage px

// Effective window style: English/PT scripts override F1105 with F1109 when F1109 > 0 (native 0x1ad50).
export function resolveBalloonStyle(w, orig = ORIG) {
  if (!w) return 0;
  if (!orig && Number(w.enStyle) > 0) return Number(w.enStyle);
  return Number(w.style) || 0;
}

function offsetOf(table, axis, index) {
  const arr = table?.[axis];
  const i = Number(index);
  return Array.isArray(arr) && i >= 0 && i < arr.length ? arr[i] : 0;
}

// Resolves a single balloon style entry into stage-pixel picture and text geometry, or null if not a balloon.
export function balloonGeometry(windows, style, { x = 0, y = 0, rows = 1 } = {}) {
  const st = windows?.styles?.[style];
  if (!st || !st[0] || style < 3) return null;
  const [file, bx, by, tx, ty, width, sx = 1, sy = 1] = st;
  const ox = offsetOf(windows, "x", x);
  const oy = offsetOf(windows, "y", y);
  const picX = (bx + ox) * BALLOON_STAGE_SCALE;
  const picY = (by + oy) * BALLOON_STAGE_SCALE;
  const rowCount = Number(rows) > 0 ? Number(rows) : 1;
  const textLeft = (bx + tx + ox) * BALLOON_STAGE_SCALE;
  const textMidY = (by + ty + oy) * BALLOON_STAGE_SCALE;
  // Each CSS line box is BALLOON_ROW_PITCH tall, so placing the top at midY - rows * (pitch / 2) centres all rows on midY.
  const textTop = textMidY - rowCount * (BALLOON_ROW_PITCH / 2);
  return {
    style,
    file,
    pic: { path: file, x: picX, y: picY, sx, sy },
    text: { left: textLeft, top: textTop, midY: textMidY, width: width * 3, rows: rowCount },
  };
}

// Full window layout for TextBox.setWindow (textbox.js windowLayout hook).
export function balloonLayout(windows, w, { orig = ORIG } = {}) {
  const style = resolveBalloonStyle(w, orig);
  const first = balloonGeometry(windows, style, { x: w?.x, y: w?.y, rows: w?.rows });
  if (!first) {
    const st = windows?.styles?.[style];
    const file = (style >= 0 && style <= 2 && st?.[0]) || "txtwindow00";
    return {
      balloon: false,
      pics: [{ path: `DISP_PARTS_JA/${file}`, full: true }],
      first: null,
      second: null,
      panelBg: `url("${asset(`/assets/ui/DISP_PARTS_JA/${file}.webp`)}") 0 0 / 100% 100% no-repeat`,
      panel2Bg: null,
    };
  }
  const second = balloonGeometry(windows, Number(w?.style2) || 0, { x: w?.x2, y: w?.y2, rows: w?.rows });
  const pics = [first.pic];
  if (second) pics.push(second.pic);
  return {
    balloon: true,
    pics,
    first: { left: first.text.left, top: first.text.top, width: first.text.width },
    second: second ? { left: second.text.left, top: second.text.top, width: first.text.width } : null,
    panelBg: `url("${asset(`/assets/ui/${first.file}.webp`)}") ${first.pic.x}px ${first.pic.y}px no-repeat`,
    panel2Bg: second ? `url("${asset(`/assets/ui/${second.file}.webp`)}") ${second.pic.x}px ${second.pic.y}px no-repeat` : null,
  };
}

// Installs Mahoyo's balloon layout hook onto a TextBox instance.
export function installBalloons(text, { orig = ORIG } = {}) {
  text.windowLayout = (w) => balloonLayout(text.windows, w, { orig });
  return text;
}

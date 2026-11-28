"""font.py: extracts WITCH ON THE HOLY NIGHT's original bitmap fonts (data00100.hfa + PT-BR patch)
into WOFF2 webfonts and exact CCIT metrics JSON (web/assets/fonts/).

Why WOFF2 vector-traced from the original 73x73 antialiased MZP glyph sheets + metrics.json:
- Each MZP glyph sheet stores 73px tall 8-bit antialiased white alpha masks (top 7 rows = 98 normal glyphs,
  bottom 7 rows = 98 shadow/halo glyphs), which is nearly 2x the ~40px display size on 1920x1080.
- Sub-pixel marching squares at iso-level 127.5 with Ramer-Douglas-Peucker simplification recovers smooth,
  resolution-independent TrueType outlines (`glyf`) that preserve the exact silhouettes of the original faces.
- Every glyph's `hmtx` advance width is set to the exact CCIT width (scaled from 73px to 1000 UPM), so CSS
  layout and textbox.js engine line-breaking match the game's character widths.
- Unlike CBDT/CBLC color bitmaps (fixed white RGBA, ignoring CSS color) or a separate canvas text layer,
  WOFF2 works natively with DOM `.ch` per-character fade-in, `<ruby>`/`<rt>` furigana, `@c1-@c5` colors,
  `@c6-@c9` outlines, `text-shadow`, `endOfTextPos()` click-mark placement, backlog, and choices.

Outputs (web/assets/fonts/):
  mahoyo-en.woff2         regular EN + PT-BR (PT-BR patch FONT_en_H00/H01 + Steam # $ + = & FONT_en_000 + composed Ã Õ ª º)
  mahoyo-en-italic.woff2  italic EN + PT-BR (PT-BR patch FONT_en_italic_00)
  mahoyo-en-font3.woff2   nz/ploys font (PT-BR patch FONT_en_font3_00)
  mahoyo-ja.woff2         Japanese story font (Steam Font000000 + Font000001: 106 halfwidth + 2694 fullwidth)
  metrics.json            exact CCIT advance widths, cell height (73), engine text box layout & kinsoku rules
"""

from __future__ import annotations

import io
import json
import math
import os
import struct
import sys
from typing import Callable

import numpy as np
from PIL import Image
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

CELL = 73
UPM = 1000
# Measured on FONT_en_H00 (73px cell): capitals y=[10..55], descenders y=[22..69].
# Baseline sits at y=56 in the 73px cell (ascent = 56/73 * 1000 = 767, descent = -17/73 * 1000 = -233).
BASELINE_Y = 56.0
SCALE = UPM / CELL
ASCENT = round(BASELINE_Y * SCALE)       # 767
DESCENT = ASCENT - UPM                   # -233

# Engine text box layout on 1920x1080 stage:
# - EN/PT txtwindow00_en dark band alpha>100 spans x=[147..1773] (1626px); text sits centered at left=250, width=1420.
# - JA txtwindow00 dark band alpha>100 spans x=[239..1677] (1438px); text sits centered at left=300, width=1320 (33 cells @ 40px).
ENGINE_LAYOUT = {
    "cellHeight": CELL,
    "unitsPerEm": UPM,
    "baselineY": int(BASELINE_Y),
    "en": {
        "left": 250,
        "top": 92,
        "width": 1420,
        "fontSize": 39,
        "lineHeight": 58,
        "letterSpacing": 0.2,
    },
    "pt": {
        "left": 250,
        "top": 92,
        "width": 1420,
        "fontSize": 39,
        "lineHeight": 58,
        "letterSpacing": 0.2,
    },
    "ja": {
        "left": 300,
        "top": 92,
        "width": 1320,
        "fontSize": 40,
        "lineHeight": 60,
        "letterSpacing": 0,
        "cellsPerLine": 33,
    },
}

# PT-BR patch stand-in slots in FONT_en_H00.mzp -> real Unicode letters
PT_SLOT_TO_UNICODE = {"#": "ã", "$": "õ", "+": "á", "=": "í"}

# Japanese kinsoku (line-break prohibition) characters
KINSOKU_NO_START = "、。，．・：；？！゛゜´｀¨＾￣＿ヽヾゝゞ〃仝々〆〇ー―‐／＼～∥｜…‥’”）〕］｝〉》」』】°′″℃￠％‰ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ"
KINSOKU_NO_END = "‘“（〔［｛〈《「『【￥＄￡"


# ---- CCIT and MZP readers ---------------------------------------------------------------------------------------

def parse_ccit(raw: bytes) -> tuple[dict[str, int], dict[int, tuple[int, int, int, int, int]]]:
    """Parse a Font*.ccit file (decompressed or LenZu-compressed) into (char->index, index->(page,x,y,w,h))."""
    if len(raw) >= 8 and struct.unpack_from("<I", raw, 4)[0] not in (8, 12, 16):
        from mahoyo_tools.lenzu import lenzu_decompress
        raw = lenzu_decompress(io.BytesIO(raw), len(raw)).getvalue()
    n1, s1 = struct.unpack_from("<2I", raw, 0)
    off = 8
    chars: dict[str, int] = {}
    for _ in range(n1):
        code, idx = struct.unpack_from("<2I", raw, off)
        off += s1
        b = code.to_bytes(4, "big").lstrip(b"\x00")
        ch = b.decode("utf-8", "replace") if b else "\x00"
        chars[ch] = idx
    n2 = struct.unpack_from("<I", raw, off)[0] if off + 4 <= len(raw) else 0
    coords: dict[int, tuple[int, int, int, int, int]] = {}
    if n2 > 0:
        s2 = struct.unpack_from("<I", raw, off + 4)[0]
        off += 8
        for i in range(n2):
            coords[i] = struct.unpack_from("<5I", raw, off)
            off += s2
    return chars, coords


def decode_mzp_alpha(raw: bytes) -> np.ndarray:
    """Decode an MZP font sheet into a clean 2D uint8 ink-alpha array (0=background, 255=full ink).

    Steam's MZP font sheets have two palette conventions:
    - FONT_en_000.mzp: opaque black background [0,0,0,255], white glyphs [255,255,255,alpha].
    - FONT_en_H00/FONT_ja_*.mzp: white background with alpha=42 [255,255,255,42], black grid [0,0,0,255],
      and white glyphs [255,255,255,alpha>42].
    - PT-BR patched MZPs: transparent background [255,255,255,0] and white glyphs [255,255,255,alpha].
    """
    from mahoyo_tools.mzp import MzpImage
    im = Image.open(MzpImage(raw).img_write()).convert("RGBA")
    arr = np.array(im, dtype=np.uint8)
    r = arr[:, :, 0]
    a = arr[:, :, 3]
    corner_r, corner_a = int(arr[0, 0, 0]), int(arr[0, 0, 3])

    if corner_r < 32 and corner_a > 200:
        # Black-background sheet (e.g. FONT_en_000.mzp): white ink is where R > 128, intensity is A.
        out = np.where(r > 128, a, 0).astype(np.uint8)
    elif corner_a > 0:
        # Steam alpha=42 background sheet: remove dark grid pixels (R < 128) and rescale alpha from [corner_a..255] -> [0..255].
        scaled = np.clip((a.astype(np.float32) - corner_a) * (255.0 / max(1, 255 - corner_a)), 0, 255)
        out = np.where(r > 128, scaled, 0).astype(np.uint8)
    else:
        # Clean RGBA alpha sheet (PT-BR patch)
        out = np.where(r > 128, a, 0).astype(np.uint8)
    return out


# ---- Sub-pixel Marching Squares + RDP Contour Tracer ------------------------------------------------------------

# For each 4-bit cell configuration (tl=8, tr=4, br=2, bl=1), list of directed edges (entry_side -> exit_side)
# oriented so that the interior (val >= level) lies to the RIGHT of the directed edge (clockwise in image coords,
# which becomes clockwise in Y-up font coords after flipping Y, Wait: let's verify winding!).
# Sides: 0=top (tl-tr), 1=right (tr-br), 2=bottom (bl-br), 3=left (tl-bl).
_MS_TABLE: dict[int, list[tuple[int, int]]] = {
    0: [],
    1: [(2, 3)],
    2: [(1, 2)],
    3: [(1, 3)],
    4: [(0, 1)],
    5: [(0, 3), (2, 1)],
    6: [(0, 2)],
    7: [(0, 3)],
    8: [(3, 0)],
    9: [(2, 0)],
    10: [(3, 2), (1, 0)],
    11: [(1, 0)],
    12: [(3, 1)],
    13: [(2, 1)],
    14: [(3, 2)],
    15: [],
}


def _rdp(pts: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    """Ramer-Douglas-Peucker polyline simplification."""
    if len(pts) <= 2:
        return pts
    x1, y1 = pts[0]
    x2, y2 = pts[-1]
    dx, dy = x2 - x1, y2 - y1
    len_sq = dx * dx + dy * dy
    max_d = -1.0
    idx = 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        if len_sq == 0.0:
            d = math.hypot(px - x1, py - y1)
        else:
            d = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / math.sqrt(len_sq)
        if d > max_d:
            max_d = d
            idx = i
    if max_d > eps:
        left = _rdp(pts[: idx + 1], eps)
        right = _rdp(pts[idx:], eps)
        return left[:-1] + right
    return [pts[0], pts[-1]]


def _simplify_closed(loop: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    """Simplify a closed contour while keeping sharp corners intact."""
    if len(loop) <= 3:
        return loop
    # Split at the two points farthest apart so RDP handles closed loops symmetrically
    p0 = loop[0]
    far = max(range(1, len(loop)), key=lambda i: (loop[i][0] - p0[0]) ** 2 + (loop[i][1] - p0[1]) ** 2)
    a = _rdp(loop[: far + 1], eps)
    b = _rdp(loop[far:] + [loop[0]], eps)
    out = a[:-1] + b[:-1]
    return out if len(out) >= 3 else []


def trace_contours(alpha: np.ndarray, level: float = 127.5, eps: float = 0.35) -> list[list[tuple[float, float]]]:
    """Trace sub-pixel iso-contours of a 2D uint8 alpha patch using marching squares.
    Returns closed loops in pixel coordinates (x right, y down), with outer contours CCW in image coords
    (which becomes CW = positive/filled in Y-up TrueType coordinates) and holes reversed.
    """
    if alpha.size == 0 or alpha.max() < level:
        return []
    # Pad by 1px of zero so all contours close cleanly inside the grid
    grid = np.pad(alpha.astype(np.float32), 1, mode="constant", constant_values=0.0)
    h, w = grid.shape
    tl = grid[:-1, :-1]
    tr = grid[:-1, 1:]
    br = grid[1:, 1:]
    bl = grid[1:, :-1]
    code = ((tl >= level).astype(np.uint8) << 3) | ((tr >= level).astype(np.uint8) << 2) | ((br >= level).astype(np.uint8) << 1) | (bl >= level).astype(np.uint8)

    active = np.argwhere((code != 0) & (code != 15))
    if len(active) == 0:
        return []

    def edge_pt(r: int, c: int, side: int) -> tuple[float, float]:
        if side == 0:  # top: (r, c) -> (r, c+1)
            v0, v1 = float(grid[r, c]), float(grid[r, c + 1])
            t = (level - v0) / (v1 - v0) if v1 != v0 else 0.5
            return (c - 1.0 + t, r - 1.0)
        if side == 1:  # right: (r, c+1) -> (r+1, c+1)
            v0, v1 = float(grid[r, c + 1]), float(grid[r + 1, c + 1])
            t = (level - v0) / (v1 - v0) if v1 != v0 else 0.5
            return (c, r - 1.0 + t)
        if side == 2:  # bottom: (r+1, c) -> (r+1, c+1)
            v0, v1 = float(grid[r + 1, c]), float(grid[r + 1, c + 1])
            t = (level - v0) / (v1 - v0) if v1 != v0 else 0.5
            return (c - 1.0 + t, r)
        # side == 3: left: (r, c) -> (r+1, c)
        v0, v1 = float(grid[r, c]), float(grid[r + 1, c])
        t = (level - v0) / (v1 - v0) if v1 != v0 else 0.5
        return (c - 1.0, r - 1.0 + t)

    # Quantize vertex keys on grid edges so adjacent cells stitch cleanly:
    # horizontal edge key = (0, r, c), vertical edge key = (1, r, c)
    def edge_key(r: int, c: int, side: int) -> tuple[int, int, int]:
        if side == 0:
            return (0, r, c)
        if side == 2:
            return (0, r + 1, c)
        if side == 3:
            return (1, r, c)
        return (1, r, c + 1)

    next_edge: dict[tuple[int, int, int], tuple[tuple[int, int, int], tuple[float, float]]] = {}
    for r, c in active:
        r_i, c_i = int(r), int(c)
        cval = int(code[r_i, c_i])
        # Saddle disambiguation using cell center average
        if cval in (5, 10):
            avg = 0.25 * (float(grid[r_i, c_i]) + float(grid[r_i, c_i + 1]) + float(grid[r_i + 1, c_i + 1]) + float(grid[r_i + 1, c_i]))
            if cval == 5:
                segs = [(0, 1), (2, 3)] if avg >= level else [(0, 3), (2, 1)]
            else:
                segs = [(3, 0), (1, 2)] if avg >= level else [(3, 2), (1, 0)]
        else:
            segs = _MS_TABLE[cval]
        for s_in, s_out in segs:
            k_in = edge_key(r_i, c_i, s_in)
            k_out = edge_key(r_i, c_i, s_out)
            next_edge[k_in] = (k_out, edge_pt(r_i, c_i, s_in))

    visited: set[tuple[int, int, int]] = set()
    loops: list[list[tuple[float, float]]] = []
    for start in next_edge:
        if start in visited:
            continue
        cur = start
        pts: list[tuple[float, float]] = []
        while cur not in visited and cur in next_edge:
            visited.add(cur)
            nxt, pt = next_edge[cur]
            pts.append(pt)
            cur = nxt
        if len(pts) >= 3:
            simp = _simplify_closed(pts, eps)
            if len(simp) >= 3:
                loops.append(simp)
    return loops


def _build_tt_glyph(alpha: np.ndarray | None, eps: float = 0.35):
    """Build a TrueType glyph from a 2D uint8 alpha patch (73px tall)."""
    pen = TTGlyphPen(None)
    if alpha is not None and alpha.size > 0:
        loops = trace_contours(alpha, level=127.5, eps=eps)
        for loop in loops:
            # Convert pixel (x right, y down) -> TrueType font units (x right, y up from BASELINE_Y).
            # Because Y flips sign, our image-space CCW outer contours become TrueType CW (filled),
            # and image-space CW holes become TrueType CCW (cut-out).
            pts = [(round(x * SCALE), round((BASELINE_Y - y) * SCALE)) for x, y in loop]
            # Remove consecutive duplicate integer points
            dedup: list[tuple[int, int]] = []
            for p in pts:
                if not dedup or p != dedup[-1]:
                    dedup.append(p)
            if len(dedup) > 1 and dedup[0] == dedup[-1]:
                dedup.pop()
            if len(dedup) < 3:
                continue
            # Check signed area (non-degenerate)
            area2 = 0
            for i in range(len(dedup)):
                x1, y1 = dedup[i]
                x2, y2 = dedup[(i + 1) % len(dedup)]
                area2 += x1 * y2 - x2 * y1
            if abs(area2) < 4:
                continue
            pen.moveTo(dedup[0])
            for p in dedup[1:]:
                pen.lineTo(p)
            pen.closePath()
    return pen.glyph()


# ---- Synthetic composition for the few PT-BR glyphs not directly in Font010000 ----------------------------------

def _compose_upper_tilde(base_alpha: np.ndarray, tilde_src: np.ndarray) -> np.ndarray:
    """Compose Ã or Õ by placing the tilde from ã/õ above capital A/O."""
    out = base_alpha.copy()
    # Extract tilde region from top of ã/õ (rows 0..22)
    tilde = tilde_src[:22, :]
    ys = np.where(tilde.max(axis=1) > 40)[0]
    xs = np.where(tilde.max(axis=0) > 40)[0]
    if len(ys) == 0 or len(xs) == 0:
        return out
    t_crop = tilde[ys[0] : ys[-1] + 1, xs[0] : xs[-1] + 1]
    th, tw = t_crop.shape
    # Center horizontally over base ink, place just above cap top (y ~ 1..8)
    bxs = np.where(base_alpha.max(axis=0) > 40)[0]
    bys = np.where(base_alpha.max(axis=1) > 40)[0]
    cx = int(round((bxs[0] + bxs[-1]) / 2)) if len(bxs) else out.shape[1] // 2
    top_y = int(bys[0]) if len(bys) else 10
    y0 = max(0, top_y - th - 2)
    x0 = max(0, min(out.shape[1] - tw, cx - tw // 2))
    region = out[y0 : y0 + th, x0 : x0 + tw]
    out[y0 : y0 + th, x0 : x0 + tw] = np.maximum(region, t_crop[: region.shape[0], : region.shape[1]])
    return out


def _compose_ordinal(base_alpha: np.ndarray) -> np.ndarray:
    """Compose ª or º by scaling lowercase a/o to 58% at the cap top and adding an underline."""
    w = max(22, int(round(base_alpha.shape[1] * 0.65)))
    out = np.zeros((CELL, w), dtype=np.uint8)
    ys = np.where(base_alpha.max(axis=1) > 40)[0]
    xs = np.where(base_alpha.max(axis=0) > 40)[0]
    if len(ys) == 0 or len(xs) == 0:
        return out
    crop = Image.fromarray(base_alpha[ys[0] : ys[-1] + 1, xs[0] : xs[-1] + 1], mode="L")
    nw = max(8, int(round(crop.width * 0.56)))
    nh = max(8, int(round(crop.height * 0.56)))
    small = np.array(crop.resize((nw, nh), Image.Resampling.BICUBIC), dtype=np.uint8)
    x0 = max(0, (w - nw) // 2)
    y0 = 10
    out[y0 : y0 + nh, x0 : x0 + nw] = small[: CELL - y0, : w - x0]
    # Thin bar underneath
    uy = min(CELL - 3, y0 + nh + 3)
    out[uy : uy + 3, x0 : min(w, x0 + nw)] = 255
    return out


# ---- FontBuilder assembly ---------------------------------------------------------------------------------------

def build_woff2(
    glyph_map: dict[str, tuple[int, np.ndarray | None]],
    out_path: str,
    family: str,
    style: str = "Regular",
    eps: float = 0.35,
) -> dict[str, int]:
    """Build a WOFF2 font file from {char: (ccit_width, alpha_patch)} and return {char: ccit_width}."""
    ordered_chars = sorted(glyph_map.keys(), key=lambda c: ord(c))
    glyph_names = [".notdef"]
    cmap: dict[int, str] = {}
    name_for_char: dict[str, str] = {}
    for ch in ordered_chars:
        cp = ord(ch)
        gname = f"uni{cp:04X}"
        glyph_names.append(gname)
        cmap[cp] = gname
        name_for_char[ch] = gname

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(glyph_names)
    fb.setupCharacterMap(cmap)

    glyf: dict[str, object] = {".notdef": _build_tt_glyph(None)}
    metrics: dict[str, tuple[int, int]] = {".notdef": (round(44 * SCALE), 0)}
    widths_out: dict[str, int] = {}

    for ch in ordered_chars:
        w_px, alpha = glyph_map[ch]
        gname = name_for_char[ch]
        g = _build_tt_glyph(alpha, eps=eps)
        if getattr(g, "numberOfContours", 0) > 0:
            g.recalcBounds(None)
            lsb = int(g.xMin)
        else:
            lsb = 0
        glyf[gname] = g
        adv = max(0, round(w_px * SCALE))
        metrics[gname] = (adv, lsb)
        widths_out[ch] = int(w_px)

    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT, lineGap=0)
    fb.setupNameTable({"familyName": family, "styleName": style})
    fs_selection = (1 << 0) if style.lower() == "italic" else (1 << 6)
    mac_style = (1 << 1) if style.lower() == "italic" else 0
    fb.setupOS2(
        sTypoAscender=ASCENT,
        sTypoDescender=DESCENT,
        sTypoLineGap=0,
        usWinAscent=ASCENT,
        usWinDescent=abs(DESCENT),
        fsSelection=fs_selection,
    )
    fb.setupPost(italicAngle=-12.0 if style.lower() == "italic" else 0.0)
    fb.updateHead(macStyle=mac_style)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    tmp = out_path + ".tmp"
    fb.font.flavor = "woff2"
    fb.save(tmp)
    os.replace(tmp, out_path)
    return widths_out


# ---- Main extraction pipeline -----------------------------------------------------------------------------------

def _crop_glyph(pages: list[np.ndarray], coord: tuple[int, int, int, int, int]) -> np.ndarray:
    p, x, y, w, h = coord
    return pages[p][y : y + h, x : x + w]


def extract_fonts(
    hfa_read: Callable[[str], bytes],
    ptbr_dir: str,
    out_dir: str,
    say: Callable[..., None] = print,
) -> dict:
    """Extract EN/PT-BR (regular, italic, font3) and JA fonts into out_dir, returning metrics dict."""
    os.makedirs(out_dir, exist_ok=True)
    pt_data = os.path.join(ptbr_dir, "patch_ptbr_assets", "data00100")
    has_pt = os.path.isdir(pt_data)

    def read_pt_or_steam(filename: str) -> bytes:
        p = os.path.join(pt_data, filename)
        if has_pt and os.path.isfile(p):
            with open(p, "rb") as f:
                return f.read()
        return hfa_read(os.path.splitext(filename)[0].lower())

    # ---- 1. Regular EN + PT-BR font (mahoyo-en.woff2) ----
    pt_c0, pt_k0 = parse_ccit(read_pt_or_steam("Font010000.ccit"))
    pt_pages = [
        decode_mzp_alpha(read_pt_or_steam("FONT_en_H00.mzp")),
        decode_mzp_alpha(read_pt_or_steam("FONT_en_H01.mzp")),
    ]
    st_c0, st_k0 = parse_ccit(hfa_read("font010000"))
    st_page0 = decode_mzp_alpha(hfa_read("font_en_h00"))
    en_c1, _ = parse_ccit(hfa_read("font010001"))
    en_fw_page = decode_mzp_alpha(hfa_read("font_en_000"))

    # Also grab JA pages needed for shared symbols (‘, ☆, ♪, \u3000) and for mahoyo-ja.woff2
    ja_c0, ja_k0 = parse_ccit(hfa_read("font000000"))
    ja_h_pages = [decode_mzp_alpha(hfa_read("font_ja_h00")), decode_mzp_alpha(hfa_read("font_ja_h01"))]
    ja_c1, _ = parse_ccit(hfa_read("font000001"))
    ja_fw_pages = [decode_mzp_alpha(hfa_read(f"font_ja_{i:03d}")) for i in range(28)]

    en_glyphs: dict[str, tuple[int, np.ndarray | None]] = {}
    for ch, idx in pt_c0.items():
        if ch in "❶❷❸❹❺❻❼❽❾❿⓫⓬⓭⓮⓯":
            continue
        coord = pt_k0.get(idx)
        if not coord:
            continue
        patch = _crop_glyph(pt_pages, coord)
        w = coord[3]
        if has_pt and ch in PT_SLOT_TO_UNICODE:
            # Map PT-BR stand-in glyph (# -> ã, $ -> õ, + -> á, = -> í) to its real Unicode code point
            target = PT_SLOT_TO_UNICODE[ch]
            if target not in en_glyphs or ch in ("#", "$"):
                en_glyphs[target] = (w, patch)
        else:
            en_glyphs[ch] = (w, patch)

    # Restore real ASCII # $ + = from Steam's FONT_en_H00 so English/PT-BR text using them renders properly
    for ch in ("#", "$", "+", "="):
        if ch in st_c0 and st_c0[ch] in st_k0:
            coord = st_k0[st_c0[ch]]
            en_glyphs[ch] = (coord[3], _crop_glyph([st_page0], coord))

    # Add fullwidth EN punctuation from Font010001.ccit / FONT_en_000.mzp (— ― ’ “ ” … ■)
    for ch, idx in en_c1.items():
        col, row = idx % 14, (idx % 98) // 14
        patch = en_fw_page[row * CELL : (row + 1) * CELL, col * CELL : (col + 1) * CELL]
        # Smart quotes ’ “ ” are proportional in visual width; keep 73 for dashes/blocks/ellipsis
        en_glyphs[ch] = (CELL, patch)

    # Add shared symbols from JA fullwidth sheets (‘, ☆, ♪, ideographic space)
    for ch in ("‘", "☆", "♪", "\u3000"):
        if ch not in en_glyphs and ch in ja_c1:
            idx = ja_c1[ch]
            page, col, row = idx // 98, idx % 14, (idx % 98) // 14
            patch = ja_fw_pages[page][row * CELL : (row + 1) * CELL, col * CELL : (col + 1) * CELL]
            en_glyphs[ch] = (CELL, patch)

    # Compose Ã, Õ, ª, º from original glyph parts for 100% PT-BR coverage
    if "Ã" not in en_glyphs and "A" in en_glyphs and "ã" in en_glyphs:
        en_glyphs["Ã"] = (en_glyphs["A"][0], _compose_upper_tilde(en_glyphs["A"][1], en_glyphs["ã"][1]))
    if "Õ" not in en_glyphs and "O" in en_glyphs and "õ" in en_glyphs:
        en_glyphs["Õ"] = (en_glyphs["O"][0], _compose_upper_tilde(en_glyphs["O"][1], en_glyphs["õ"][1]))
    if "ª" not in en_glyphs and "a" in en_glyphs:
        ord_a = _compose_ordinal(en_glyphs["a"][1])
        en_glyphs["ª"] = (ord_a.shape[1], ord_a)
    if "º" not in en_glyphs and "o" in en_glyphs:
        ord_o = _compose_ordinal(en_glyphs["o"][1])
        en_glyphs["º"] = (ord_o.shape[1], ord_o)

    en_widths = build_woff2(en_glyphs, os.path.join(out_dir, "mahoyo-en.woff2"), "Mahoyo Story", "Regular", eps=0.30)
    say(f"font: mahoyo-en.woff2 ({len(en_widths)} glyphs)")

    # ---- 2. Italic EN + PT-BR font (mahoyo-en-italic.woff2) ----
    it_c, it_k = parse_ccit(read_pt_or_steam("Font010100.ccit"))
    it_page = decode_mzp_alpha(read_pt_or_steam("FONT_en_italic_00.mzp"))
    it_glyphs: dict[str, tuple[int, np.ndarray | None]] = {}
    for ch, idx in it_c.items():
        if ch in "❶❷❸❹❺❻❼❽❾❿⓫⓬⓭⓮⓯":
            continue
        coord = it_k.get(idx)
        if coord:
            it_glyphs[ch] = (coord[3], _crop_glyph([it_page], coord))
    it_widths = build_woff2(it_glyphs, os.path.join(out_dir, "mahoyo-en-italic.woff2"), "Mahoyo Story", "Italic", eps=0.30)
    say(f"font: mahoyo-en-italic.woff2 ({len(it_widths)} glyphs)")

    # ---- 3. Font3 / nz font (mahoyo-en-font3.woff2) ----
    f3_c, f3_k = parse_ccit(read_pt_or_steam("Font010200.ccit"))
    f3_page = decode_mzp_alpha(read_pt_or_steam("FONT_en_font3_00.mzp"))
    f3_glyphs: dict[str, tuple[int, np.ndarray | None]] = {}
    for ch, idx in f3_c.items():
        if ch in "❶❷❸❹❺❻❼❽❾❿⓫⓬⓭⓮⓯":
            continue
        coord = f3_k.get(idx)
        if coord:
            f3_glyphs[ch] = (coord[3], _crop_glyph([f3_page], coord))
    f3_widths = build_woff2(f3_glyphs, os.path.join(out_dir, "mahoyo-en-font3.woff2"), "Mahoyo Font3", "Regular", eps=0.30)
    say(f"font: mahoyo-en-font3.woff2 ({len(f3_widths)} glyphs)")

    # ---- 4. Japanese story font (mahoyo-ja.woff2) ----
    ja_glyphs: dict[str, tuple[int, np.ndarray | None]] = {}
    for ch, idx in ja_c0.items():
        coord = ja_k0.get(idx)
        if coord and coord[0] < len(ja_h_pages):
            ja_glyphs[ch] = (coord[3], _crop_glyph(ja_h_pages, coord))
    for ch, idx in ja_c1.items():
        page, col, row = idx // 98, idx % 14, (idx % 98) // 14
        if page < len(ja_fw_pages):
            patch = ja_fw_pages[page][row * CELL : (row + 1) * CELL, col * CELL : (col + 1) * CELL]
            ja_glyphs[ch] = (CELL, patch)
    # Slightly coarser RDP tolerance (0.45px on 73px cell = ~0.24px on screen) keeps 2,800 kanji compact
    ja_widths = build_woff2(ja_glyphs, os.path.join(out_dir, "mahoyo-ja.woff2"), "Mahoyo Story JA", "Regular", eps=0.45)
    say(f"font: mahoyo-ja.woff2 ({len(ja_widths)} glyphs)")

    # ---- 5. Exact CCIT metrics JSON ----
    # Keep metrics.json compact: for JA, store proportional Font000000 widths explicitly and default fullwidth to 73.
    ja_hw_widths = {ch: ja_widths[ch] for ch in ja_c0 if ch in ja_widths and ja_widths[ch] != CELL}
    metrics_data = {
        "version": 1,
        "source": "data00100.hfa" + (" + patch_ptbr_assets" if has_pt else ""),
        "layout": ENGINE_LAYOUT,
        "kinsoku": {
            "noStart": KINSOKU_NO_START,
            "noEnd": KINSOKU_NO_END,
        },
        "defaultWidth": {
            "en": 44,
            "pt": 44,
            "ja": CELL,
        },
        "widths": {
            "en": en_widths,
            "en_italic": it_widths,
            "en_font3": f3_widths,
            "ja_hw": ja_hw_widths,
        },
        "counts": {
            "en": len(en_widths),
            "en_italic": len(it_widths),
            "en_font3": len(f3_widths),
            "ja": len(ja_widths),
        },
    }
    metrics_path = os.path.join(out_dir, "metrics.json")
    tmp = metrics_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(metrics_data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, metrics_path)
    say(f"font: metrics.json written ({os.path.getsize(metrics_path)} bytes)")
    return metrics_data

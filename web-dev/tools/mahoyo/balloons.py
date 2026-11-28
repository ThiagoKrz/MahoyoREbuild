"""balloons.py: the text window's balloon styles (the Ploys corners, nz1-nz6), read from the Switch main (1.0.2 update).

The text window's style is F1105 (+0x8a2 of the state block), placed by F1106 / F1107 (x and y offsets), and the English game
takes F1109 instead when it is set (native 0x1ad50 and every reader of +0x8a2: `ldrsh +0x8a2`, then if 0x10440, the "language is
English" test, and F1109 > 0, F1109). F1108 is the balloon's number of rows. Styles 0-2 are the three full windows (uiart writes
them); 3-98 are balloons:

  0x1ae70(style)   the picture: a jump table at 0x25d38a (u16 per style - 1, in words from 0x1aeb4) whose cases set the picture's
                   slot, its place (x, y) and its scale (x, y); the common tail (0x1b48c) adds the x offset 0x25d4cc[F1106] and the y
                   offset 0x25d514[F1107]. Places are in 1024 x 576 units (x 640 / 1024 and y 448 / 576 into the engine's 640 x 448);
                   the picture is drawn from its top left, scaled from there (0x8a980 then 0x90730 at the place).
  0x25d568[style]  the text's origin (x, y), in the same units; the offsets are added to it too (0x1bec8). x is the rows' left
                   edge; y is the middle of the text: the first row's top is y - ((F1108 - 1) x 41 + 26) pixels (0x1b6d4, the
                   pixels x 448 / 1080), so a balloon's rows are centred on it, 82 px apart.
  0x25da28[style-3] the row width, in 640 units (x 3 = px), as the Tsukihime table at 0x34defc (0x1ad90).
  slots            85-99 are DISP_PARTS textures 35-49, the 15 balloon pictures, in the pack's order: for 13, 19 and 26 (their
                   widths) the middle one, then lower left, upper left, lower right, upper right (the textures' names in the
                   Switch's DISP_PARTS_EN.NXZ: "nzフキダシ13中央", "...左下", "...左上", "...右下", "...右上"); the PC game keeps them
                   as data00000's nz13CC, nz13LB, nz13LU, nz13RB, nz13RU (the same sizes), which uiart puts in ui/.

Output: system.json "windows", in the port's convention (textbox.js setWindow, the Tsukihime table): styles[n] = [picture, x, y,
text x, text y, row width, scale x, scale y] with places in 1280 x 720 units (x 1.5 = px; the 1024 x 576 units x 1.25), the text
origin relative to the picture's place, and the row width in 640 units; x / y the offsets F1106 / F1107 pick, in 1280 x 720 units.
"""
import struct

JUMPS, CASES, TAIL, DEFAULT = 0x25D38A, 0x1AEB4, 0x1B48C, 0x1B024
TEXT_ORIGINS, ROW_WIDTHS, X_OFFSETS, Y_OFFSETS = 0x25D568, 0x25DA28, 0x25D4CC, 0x25D514
STYLES = 99            # 0x1ae70 takes styles 1-98 (cmp style - 1, 0x61); 0x1ad90 widths for 3-98
X_COUNT, Y_COUNT = 18, 21   # F1106 <= 0x11, F1107 <= 0x14 (0x1b4a0, 0x1b4b8)
UNIT = 1.25            # 1024 x 576 units -> the port's 1280 x 720
SLOTS = {85 + 5 * k + i: f"nz{size}{tail}" for k, size in enumerate((13, 19, 26)) for i, tail in enumerate(("cc", "lb", "lu", "rb", "ru"))}


def _f32(u):
    return struct.unpack("<f", struct.pack("<I", u & 0xFFFFFFFF))[0]


def _vfp_imm(imm8):
    """FMOV's 8-bit immediate as a single (VFPExpandImm)."""
    a, b = imm8 >> 7, (imm8 >> 6) & 1
    exp = ((b ^ 1) << 7) | ((0x1F if b else 0) << 2) | ((imm8 >> 4) & 3)
    return _f32((a << 31) | (exp << 23) | ((imm8 & 0xF) << 19))


def _sx(v, bits):
    return v - (1 << bits) if v >> (bits - 1) else v


def picture(img, style, english=True, japanese_text=False):
    """Walk 0x1ae70's case for a style: (slot, x, y, scale x, scale y) before the offsets. Only the instructions its cases use are
    known here (an unknown one is an error, not a guess)."""
    w, s = {}, {}
    out = {"slot": None, "sx": 1.0, "sy": 1.0}
    if 0 <= style - 1 <= 0x61:
        pc = CASES + 4 * struct.unpack_from("<H", img, JUMPS + 2 * (style - 1))[0]
    else:
        pc = DEFAULT
    for _ in range(200):
        if pc == TAIL:
            return out["slot"], s["s0"], s["s1"], out["sx"], out["sy"]
        ins = struct.unpack_from("<I", img, pc)[0]
        nxt = pc + 4
        rd = ins & 31
        rn = (ins >> 5) & 31
        if ins & 0xFF800000 == 0x52800000:      # movz w
            w[rd] = ((ins >> 5) & 0xFFFF) << (16 * ((ins >> 21) & 3))
        elif ins & 0xFF800000 == 0x72800000:    # movk w
            sh = 16 * ((ins >> 21) & 3)
            w[rd] = (w[rd] & ~(0xFFFF << sh)) | (((ins >> 5) & 0xFFFF) << sh)
        elif ins & 0xFFE01FE0 == 0x1E201000:    # fmov s, #imm
            s[f"s{rd}"] = _vfp_imm((ins >> 13) & 0xFF)
        elif ins & 0xFFFFFC00 == 0x1E270000:    # fmov s, w (wzr)
            s[f"s{rd}"] = 0.0 if rn == 31 else _f32(w[rn])
        elif ins & 0xFFE0FC00 == 0x4EA01C00 and ((ins >> 16) & 31) == rn:   # mov v.16b, v.16b
            s[f"s{rd}"] = s[f"s{rn}"]
        elif ins & 0xFFC00000 == 0xB9000000 and (ins >> 10) & 0xFFF == 0:   # str w, [x]
            target = {21: "slot", 4: "sx", 5: "sy"}[rn]
            out[target] = w[rd] if target == "slot" else _f32(w[rd])
        elif ins & 0xFC000000 == 0x14000000:    # b
            nxt = pc + 4 * _sx(ins & 0x3FFFFFF, 26)
        elif ins & 0xFC000000 == 0x94000000:    # bl: 0x10440 English, 0x80050 the Japanese text test (only the full windows ask)
            target = pc + 4 * _sx(ins & 0x3FFFFFF, 26)
            w[0] = {0x10440: int(english), 0x80050: int(japanese_text)}[target]
        elif ins & 0x7E000000 == 0x36000000:    # tbz / tbnz
            bit = ((ins >> 19) & 31) | ((ins >> 31) << 5)
            taken = ((w[rd] >> bit) & 1) == ((ins >> 24) & 1)
            if taken:
                nxt = pc + 4 * _sx((ins >> 5) & 0x3FFF, 14)
        else:
            raise ValueError(f"0x1ae70: unknown instruction {ins:08x} at {pc:x}")
        pc = nxt
    raise ValueError(f"0x1ae70: style {style} did not reach the tail")


def windows(img, old=None):
    """The window table: the full windows' entries as uiart wrote them (old), then the balloons."""
    old_styles = (old or {}).get("styles") or []
    floats = lambda a, n: list(struct.unpack_from(f"<{n}f", img, a))
    styles = []
    for st in range(STYLES):
        if st < 3:
            styles.append(old_styles[st] if st < len(old_styles) else None)
            continue
        slot, x, y, sx, sy = picture(img, st)
        # the same case in Japanese: only the full windows differ by language
        assert picture(img, st, english=False)[:3] == (slot, x, y), st
        tx, ty = floats(TEXT_ORIGINS + 8 * st, 2)
        width = floats(ROW_WIDTHS + 4 * (st - 3), 1)[0]
        styles.append([SLOTS[slot], round(x * UNIT, 4), round(y * UNIT, 4), round((tx - x) * UNIT, 4), round((ty - y) * UNIT, 4),
                       round(width, 4), round(sx, 4), round(sy, 4)])
    return {"styles": styles, "x": [round(v * UNIT, 4) for v in floats(X_OFFSETS, X_COUNT)],
            "y": [round(v * UNIT, 4) for v in floats(Y_OFFSETS, Y_COUNT)]}

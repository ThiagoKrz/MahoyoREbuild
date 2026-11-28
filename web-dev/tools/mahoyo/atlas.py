"""atlas.py: the cells of the game's interface sheets (a button in its states, a row of numbers, an animation's frames), found from the
picture itself. Rows are the bands of rows that have any drawing, separated by empty ones. In a row the cells are the bands of columns,
as many as the sheet has (COLS: the bands are merged until they are that many, so the words of one button stay one cell), and then made
regular: the same width for every cell of the row, at an even pitch, so that the states of a button cut the same rectangle and the button
does not move when its state changes. A margin of PAD pixels keeps a glow that reaches past its neighbours' outline. Animation sheets
are cut evenly by their frame count (GRIDS)."""
import numpy as np

PAD = 4
# sheets cut evenly: name -> (columns, rows)
GRIDS = {
    "pagebreak_a": (20, 2), "linebreak_a": (20, 2), "selectcursor_a": (20, 2), "titlecursor_a": (16, 2), "titlecursor_b": (16, 2),
}
# cells per row (states, numbers): name without its language suffix -> columns
COLS = {
    "menu_btn": 4, "title_menu": 2, "dialog_btn": 3, "save_win": 1, "save_page_btn": 10, "save_page_win": 2, "thumb_frame": 3,
    "btn_base0": 5, "btn_base1": 4, "btn_base2": 4, "btn_base4": 4, "btn_default": 1, "conf_stxt01": 2, "conf_stxt2": 2, "conf_sbtn": 1,
    "back_win": 1, "mode_panel_btn": 8, "popup": 1, "sel_win": 1, "voice_icon": 2, "title": 1, "panel1": 1, "panel3": 1, "panel4": 1,
    "back_cv": 5, "mode_disp": 5, "extra_menu": 2, "quick_auto": 1, "face_on": 3, "face_off": 3, "system_popup": 1, "autosave_text": 1,
}


# sheets of words, whose accents (a Portuguese "Música") stand apart from their letters: rows need a wider gap between them
ROW_GAP = {"panel1": 12, "panel3": 12, "panel4": 12, "title_menu": 8, "extra_menu": 10, "conf_stxt01": 8, "conf_stxt2": 8, "title": 8,
           "menu_btn": 8, "btn_base0": 6, "save_page_btn": 6, "popup": 6, "dialog_btn": 6}


def bands(mask, min_gap=2, min_len=2):
    """[start, end) runs of True with gaps of at least min_gap False between them."""
    out, start, gap = [], None, 0
    for i, v in enumerate(mask):
        if v:
            if start is None:
                start = i
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                end = i - gap + 1
                if end - start >= min_len:
                    out.append([start, end])
                start, gap = None, 0
    if start is not None and len(mask) - gap - start >= min_len:
        out.append([start, len(mask) - gap])
    return out


def merge(bs, n):
    """bands merged across their smallest gaps until there are n."""
    bs = [list(b) for b in bs]
    while len(bs) > n:
        gaps = [bs[i + 1][0] - bs[i][1] for i in range(len(bs) - 1)]
        i = int(np.argmin(gaps))
        bs[i:i + 2] = [[bs[i][0], bs[i + 1][1]]]
    return bs


def kind(name):
    for suffix in ("_en", "_ja", "_zc", "_zt"):
        if name.endswith(suffix):
            return name[: -len(suffix)]
    return name


def cells(im, name=""):
    """[[ [x, y, w, h], ... ] per row] for a sheet (PIL image)."""
    w, h = im.size
    if name in GRIDS:
        cols, rows = GRIDS[name]
        cw, ch = w // cols, h // rows
        return [[[c * cw, r * ch, cw, ch] for c in range(cols)] for r in range(rows)]
    a = np.asarray(im.convert("RGBA").getchannel("A")) > 8
    n = COLS.get(kind(name))
    out = []
    for y0, y1 in bands(a.any(axis=1), min_gap=ROW_GAP.get(kind(name), 3)):
        xs = bands(a[y0:y1].any(axis=0), min_gap=2)
        if n and len(xs) > n:
            xs = merge(xs, n)
        if not xs:
            continue
        if len(xs) > 1:
            width = max(b[1] - b[0] for b in xs)
            pitch = (xs[-1][0] - xs[0][0]) / (len(xs) - 1)
            xs = [[round(xs[0][0] + i * pitch), round(xs[0][0] + i * pitch) + width] for i in range(len(xs))]
        row = []
        for x0, x1 in xs:
            ax, ay = max(0, x0 - PAD), max(0, y0 - PAD)
            row.append([ax, ay, min(w, x1 + PAD) - ax, min(h, y1 + PAD) - ay])
        out.append(row)
    return out

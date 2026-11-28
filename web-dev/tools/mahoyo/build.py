#!/usr/bin/env python3
"""build.py [steps...] [--jobs N]: makes web/assets for the Mahoyo port from the game on this PC.

Steps (all by default, in this order): switch, tables, scripts, msgindex, text, images, ui, uiart, audio, voices, movies, case, sizes, layers, clean.
Every step can run again; converted files that exist are kept.

Sources (see paths below; override with the environment variables):
  MAHOYO_GAME     the Steam installation (WoH.exe and data*.hfa)
  MAHOYO_PTBR     the mahoyo-pt-br repository (the revised PT-BR script and pictures)
  MAHOYO_SWITCH   the Switch update NSP (only to take its main executable once: motion tracks and colour presets),
                  read with the keys in Ryujinx's prod.keys and the PT-BR repository's NSP reader.
Output (not in git): web/assets/
  scripts/<name>.json, scripts/index.json   the decompiled scripts (chs.py)
  msgindex.json      messages' positions for importing bookmarks
  images.json        picture -> [w, h]; faces.json expression -> body
  animations.json    motion tracks (STMA); effects.json colour presets (STEC); bgm.json music files and loops
  img/<name>.avif    pictures (as stored: the picture from the top left of the file)
  pt/img/<name>.avif the PT-BR pictures that replace them
  ui/, rule/         interface pictures and transition masks
  bgm/, se/, voice/, sys/   Ogg Opus sound
  text.json, ja/text.json, pt/text.json
  system.json windows   the text window's styles: the three full windows (uiart) and the balloons 3-98 (balloons, mahoyo/balloons.py)
"""
import glob
import io
import json
import multiprocessing as mp
import os
import re
import shutil
import struct
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
sys.path.insert(0, TOOLS)

from mahoyo import tables as T          # noqa: E402
from mahoyo.chs import decompile        # noqa: E402
from mahoyo.msgindex import main as step_msgindex  # noqa: E402
from mahoyo.tsuki import convert        # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "../../.."))
OUT = os.path.join(ROOT, "web", "assets")
CACHE = os.path.join(ROOT, "web-dev", ".cache")
GAME = os.environ.get("MAHOYO_GAME", r"D:\SteamLibrary\steamapps\common\WITCH ON THE HOLY NIGHT")
PTBR = os.environ.get("MAHOYO_PTBR", r"D:\Tradução\mahoyo-pt-br")
SWITCH = os.environ.get("MAHOYO_SWITCH", r"G:\Meu Drive\DataBase Fate Café\Jogos\1- Jogos Nintendo Switch\Mahoyo - Switch"
                        r"\Witch On The Holy Night [010012A017F18800][v131072].nsp")
SWITCH_MAIN = os.path.join(CACHE, "switch", "main.nso")
SWITCH_MAIN_SHA = "938e1f2f8ebface0da733218b795db77ada6fd6fa6cb5bb1b6756ded1f17c16e"   # of the laid-out image
PT_DECODE = str.maketrans({"#": "ã", "$": "õ", "+": "á", "=": "í"})   # the PC patch's stand-ins for letters its font lacks
SCRIPT_HFAS = ["data01000.hfa", "data01100.hfa", "data01200.hfa", "data01300.hfa", "data01400.hfa"]
SPRITE = ("aok", "ari", "beo", "eir", "kin", "koj", "rid", "rit", "sou", "tob", "tok", "tou", "yam", "yui")
UI = ["title_bg1", "title_bg2", "title_titlelogo_en", "title_titlelogo_ja", "title_titlelogo_b_en", "title_titlelogo_b_ja",
      "title_since", "typemoon", "caution_en", "caution_ja", "txtwindow00", "txtwindow00_en", "pagebreak", "linebreak",
      "pagebreak_a", "linebreak_a", "sel_win", "selectcursor", "selectcursor_a", "titlecursor_a", "titlecursor_b",
      "voice_icon", "bg_backlog", "back_win", "save_win", "conf_frame", "menu_window", "dialog_win"]


def say(*a):
    print(*a, flush=True)


# ---- the game's archives --------------------------------------------------------------------------------------

_INDEX = None


def hfa_index():
    """stem (lower case) -> (archive, absolute offset, size, entry name), first archive wins."""
    global _INDEX
    if _INDEX is None:
        _INDEX = {}
        for path in sorted(glob.glob(os.path.join(GAME, "data*.hfa"))):
            with open(path, "rb") as f:
                assert f.read(12) == b"HUNEXGGEFA10", path
                n = struct.unpack("<I", f.read(4))[0]
                start = 16 + n * 128
                for _ in range(n):
                    e = f.read(128)
                    name = e[:96].split(b"\0")[0].decode("utf-8", "replace")
                    off, size = struct.unpack("<II", e[96:104])
                    _INDEX.setdefault(os.path.splitext(name)[0].lower(), (path, start + off, size, name))
    return _INDEX


def hfa_read(stem):
    path, off, size, _ = hfa_index()[stem.lower()]
    with open(path, "rb") as f:
        f.seek(off)
        return f.read(size)


def decode_picture(stem):
    from PIL import Image
    raw = hfa_read(stem)
    ext = hfa_index()[stem.lower()][3].rsplit(".", 1)[1].lower()
    if ext == "mzp":
        from mahoyo_tools.mzp import MzpImage
        im = Image.open(MzpImage(raw).img_write())
    elif ext == "cbg":
        from mahoyo_tools.cbg import CompressedBG
        im = Image.open(CompressedBG(raw).img_write())
    else:
        im = Image.open(io.BytesIO(raw))
    if im.mode == "P":
        im = im.convert("RGBA")
    elif im.mode not in ("RGB", "RGBA", "L"):
        im = im.convert("RGBA")
    return im


def write_json(path, data, pretty=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=None if pretty else (",", ":"), indent=1 if pretty else None)
    os.replace(tmp, path)


# ---- steps ----------------------------------------------------------------------------------------------------

def step_switch():
    if os.path.exists(SWITCH_MAIN):
        return
    say("switch: taking main from", SWITCH)
    sys.path.insert(0, os.path.join(PTBR, "ferramentas"))
    import nsp_switch_lib as L
    keys = L.read_keys()
    nca = L.open_nca(SWITCH, keys, 0)
    off, size = struct.unpack_from("<QQ", nca.fs[0], 0x40)
    pfs = nca.read(0, off, size)
    count, names = struct.unpack_from("<II", pfs, 4)
    start = 16 + 24 * count + names
    for i in range(count):
        o, s, n, _ = struct.unpack_from("<QQII", pfs, 16 + 24 * i)
        if pfs[16 + 24 * count + n:].split(b"\0")[0] == b"main":
            os.makedirs(os.path.dirname(SWITCH_MAIN), exist_ok=True)
            with open(SWITCH_MAIN, "wb") as f:
                f.write(pfs[start + o:start + o + s])
    nca.close()


def step_tables():
    exe = os.path.join(GAME, "WoH.exe")
    pics = T.pictures(exe)
    # the port keys pictures by their upper-case names (renderer.js load)
    fc = T.faces(exe)
    write_json(os.path.join(OUT, "picture_table.json"), {k.upper(): list(v) for k, v in sorted(pics.items())})
    write_sizes(pics, fc)
    write_json(os.path.join(OUT, "faces.json"), {k.upper(): v.upper() for k, v in sorted(fc.items())})
    img = T.switch_main(SWITCH_MAIN)
    if T.sha256(img) != SWITCH_MAIN_SHA:
        raise SystemExit("switch main: not the 1.0.2 executable these tables were read from")
    anim = T.motions(img)
    write_json(os.path.join(OUT, "animations.json"), anim)
    write_json(os.path.join(OUT, "effects.json"), T.presets(img))
    # the music: MPLY n plays the archive's entry n - 1 (the engine's sound index, as audio.js streamOf has it): 1 m01, 2 m01s (the opening
    # movie's song, 199 s against the movie's 197), 3 m02 ... 20 m19, 21 m21 (there is no m20) ... 64 x_m64
    bgm = {}
    path = os.path.join(GAME, "data03000.hfa")
    with open(path, "rb") as f:
        f.read(12)
        count = struct.unpack("<I", f.read(4))[0]
        start = 16 + count * 128
        entries = [f.read(128) for _ in range(count)]
        for i, e in enumerate(entries):
            name = e[:96].split(bytes(1))[0].decode()
            off = struct.unpack("<I", e[96:100])[0]
            f.seek(start + off)
            h = f.read(64)
            rate, ch, looped, a, b = struct.unpack_from("<5I", h, 16)
            bgm[i + 1] = {"file": os.path.splitext(name)[0].lower(), "rate": rate, "loop": [a / rate, b / rate] if looped else None}
    write_json(os.path.join(OUT, "bgm.json"), dict(sorted(bgm.items())))
    # audio_tables.json: the music by number from 1 (audio.js streamOf reads bgm[n - 1]) and the movies TOMP plays
    write_json(os.path.join(OUT, "audio_tables.json"), {
        "bgm": {str(n - 1): bgm[n]["file"] for n in sorted(bgm)}, "movies": {"1": "opening"}})
    # the sound effects that loop over a region of their own (the .hw header's loop flag): audio.js seLoops, [start, end, rate]
    se_loops = {}
    path = os.path.join(GAME, "data03100.hfa")
    with open(path, "rb") as f:
        f.read(12)
        count = struct.unpack("<I", f.read(4))[0]
        start = 16 + count * 128
        entries = [f.read(128) for _ in range(count)]
        for e in entries:
            name = e[:96].split(bytes(1))[0].decode()
            f.seek(start + struct.unpack("<I", e[96:100])[0])
            rate, ch, looped, a, b = struct.unpack_from("<5I", f.read(64), 16)
            if looped:
                se_loops[os.path.splitext(name)[0].upper()] = [a, b, rate]
    # system.json: what the port's tables hold that this game has: the music's loops (samples)
    old_sys = json.load(open(os.path.join(OUT, "system.json"), encoding="utf-8")) if os.path.exists(os.path.join(OUT, "system.json")) else {}
    write_json(os.path.join(OUT, "system.json"), {**{k: old_sys[k] for k in ("voices", "windows") if k in old_sys},
        "version": 1, "game": "mahoyo", "volumeCurve": T.volume_curve(img),
        "seLoops": se_loops,
        "musicLoops": {b["file"]: [round(b["loop"][0] * b["rate"]), round(b["loop"][1] * b["rate"])] for b in bgm.values() if b["loop"]}})
    # the Tsukihime tables the port's script machine asks for, empty: no CG gallery list, no flowchart (vm.js init)
    write_json(os.path.join(OUT, "gallery.json"), {"cg": []})
    write_json(os.path.join(OUT, "flowchart.json"), {"version": 0})
    say(f"tables: {len(pics)} pictures, {len(fc)} expressions, {len(anim['tracks'])} motion tracks, {len(bgm)} songs")


def write_sizes(pics=None, fc=None):
    """images.json as the port's renderer reads it: NAME -> [stored width, stored height, 1, pivot x, pivot y], the pivot as fractions of
    the stored size. The engine draws a picture at its stored size with the table's pivot a fixed point from its top left (the table's own
    size is often not the stored one: a sprite body of 1638 in the table is stored 2018 wide with drawing out to 1924, so the table size
    places, the stored size draws). An expression is its body's picture; a blurred `_XX_YY` entry (not converted: the port blurs the
    base picture itself) is placed as its base."""
    import re
    from PIL import Image
    exe = os.path.join(GAME, "WoH.exe")
    pics = pics if pics is not None else T.pictures(exe)
    fc = fc if fc is not None else T.faces(exe)
    table = {k.upper(): v for k, v in pics.items()}
    faces = {k.upper(): v.upper() for k, v in fc.items()}
    d = os.path.join(OUT, "img")
    stored = {}
    if os.path.isdir(d):
        for f in os.listdir(d):
            if f.endswith(".avif"):
                with Image.open(os.path.join(d, f)) as im:
                    stored[f[:-5].upper()] = im.size
    # pictures with their four languages stacked (flag 0x2000000): the engine shows one block, Japanese the first, English the second
    # (the PT-BR patch drew its text in the English block): stacks.json NAME -> the block's height in the stored picture
    stacks = {}
    for name, (w, h, px, py, flags) in table.items():
        if flags & 0x2000000 and name in stored and name.lower() in hfa_index():
            from mahoyo_tools.mzp import MzpImage
            m = MzpImage(hfa_read(name.lower()))
            if m.tile_y_count % 4 == 0:
                stacks[name] = (m.tile_y_count // 4) * (m.tile_height - 2 * m.tile_crop)
    out = {}
    for name, (w, h, px, py, flags) in table.items():
        if name in stored:
            sw, sh = stored[name]
            sh = stacks.get(name, sh)
            out[name] = [sw, sh, 1, round(px * 3 / sw, 6), round(py * 1080 / 362 / sh, 6)]
    for name, body in faces.items():
        if body in out:
            out[name] = out[body]
    for name, (w, h, px, py, flags) in table.items():
        if name in out:
            continue
        m = re.match(r"^(.*)_\d\d_\d\d$", name)
        base = m.group(1) if m else None
        out[name] = out[base] if base in out else [w, h]
    write_json(os.path.join(OUT, "images.json"), dict(sorted(out.items())))
    write_json(os.path.join(OUT, "stacks.json"), dict(sorted(stacks.items())))
    return out


def step_sizes():
    out = write_sizes()
    say(f"sizes: {len(out)} pictures")


def script_sources():
    from mahoyo_tools.lenzu import lenzu_decompress
    os.makedirs(os.path.join(CACHE, "chs"), exist_ok=True)
    out = {}
    for hfa in SCRIPT_HFAS:
        # read the archive itself: some script names are also picture names (nz1-nz6), which hfa_index keeps for the pictures
        path = os.path.join(GAME, hfa)
        with open(path, "rb") as f:
            f.read(12)
            n = struct.unpack("<I", f.read(4))[0]
            start = 16 + n * 128
            entries = []
            for _ in range(n):
                e = f.read(128)
                entries.append((e[:96].split(b"\0")[0].decode(), *struct.unpack("<II", e[96:104])))
            for name, off, size in entries:
                cached = os.path.join(CACHE, "chs", name)
                if not os.path.exists(cached):
                    f.seek(start + off)
                    raw = f.read(size)
                    with open(cached, "wb") as g:
                        g.write(lenzu_decompress(io.BytesIO(raw), len(raw)).getvalue())
                out[os.path.splitext(name)[0].lower()] = cached
    return out


def step_scripts():
    """The scripts as the port's script machine reads them: scripts/<n>.json numbered by name order, index.json with the names, the
    jump table (here every script's own number) and the start, START_SCRIPT. scripts/raw/<name>.json keeps the decompiled form."""
    srcs = script_sources()
    os.makedirs(os.path.join(OUT, "scripts", "raw"), exist_ok=True)
    for old in glob.glob(os.path.join(OUT, "scripts", "*.json")):
        os.remove(old)
    names = sorted(srcs)
    for i, n in enumerate(names):
        prog = decompile(open(srcs[n], "rb").read(), n)
        write_json(os.path.join(OUT, "scripts", "raw", n + ".json"), prog)
        write_json(os.path.join(OUT, "scripts", "%d.json" % i), convert(prog))
    write_json(os.path.join(OUT, "scripts", "index.json"),
               {"names": names, "jump": {str(i): i for i in range(len(names))}, "start": names.index("start_script")})
    say(f"scripts: {len(names)}")


def step_text():
    from mahoyo_tools.lenzu import lenzu_decompress

    def ctd(name):
        raw = hfa_read(name)
        return lenzu_decompress(io.BytesIO(raw), len(raw)).getvalue().decode("utf-8-sig").splitlines()

    en, ja = ctd("script_text_en"), ctd("script_text_ja")
    with open(os.path.join(PTBR, "MAHOYO REMASTERED", "data00200 - Scripts", "script_text_en.ctd"), encoding="utf-8-sig") as f:
        pt = [line.translate(PT_DECODE) for line in f.read().splitlines()]
    assert len(en) == len(ja) == len(pt), (len(en), len(ja), len(pt))
    write_json(os.path.join(OUT, "text.json"), en)
    write_json(os.path.join(OUT, "ja", "text.json"), ja)
    write_json(os.path.join(OUT, "pt", "text.json"), pt)
    say(f"text: {len(en)} lines x 3")


def needed_pictures():
    """Every picture the scripts can show: named ones, sprite bodies, and the blurred `_XX_YY` entries that
    STCH / SCH2 (args 9-10), SNX4 and the motion tracks' blur fields ask for on a layer's picture."""
    idx = hfa_index()
    faces = {k.lower(): v.lower() for k, v in json.load(open(os.path.join(OUT, "faces.json"))).items()}
    tracks = json.load(open(os.path.join(OUT, "animations.json")))["tracks"]
    blurs_of_track = {}
    for k, t in tracks.items():
        pairs = set()
        for fr in t["frames"]:
            bx, by = fr[9], fr[10]
            if bx != -32767 or by != -32767:
                pairs.add((max(0, bx if bx != -32767 else 0), max(0, by if by != -32767 else 0)))
        blurs_of_track[int(k)] = pairs
    names, blurred = set(), set()
    for path in glob.glob(os.path.join(OUT, "scripts", "raw", "*.json")):
        layer = {}
        for op in json.load(open(path, encoding="utf-8"))["ops"]:
            o = op[0]
            if o in ("STCH", "SCH2") and len(op) > 2:
                img = op[2] if isinstance(op[2], str) and op[2] else layer.get(op[1])
                if not img:
                    continue
                img = img.lower()
                layer[op[1]] = img
                names.add(img)
                bx = op[10] if len(op) > 10 and isinstance(op[10], int) else 0
                by = op[11] if len(op) > 11 and isinstance(op[11], int) else 0
                if bx or by:
                    blurred.add((img, bx, by))
            elif o in ("X220", "X222") and len(op) > 2 and isinstance(op[2], str):
                names.add(op[2].lower())
            elif o == "X228" and isinstance(op[1], str):
                names.add(op[1].lower())
            elif o == "SNX4" and op[1] in layer and isinstance(op[2], int) and isinstance(op[3], int):
                blurred.add((layer[op[1]], op[2], op[3]))
            elif o == "STMA" and op[1] in layer and isinstance(op[2], int):
                for bx, by in blurs_of_track.get(op[2], ()):
                    blurred.add((layer[op[1]], bx, by))
    # (the blurred `_XX_YY` entries are not converted: the port blurs the picture itself, renderer.js blurred; images.json keeps
    # their table sizes, which place the blurred layer)
    names |= {"black", "white", "red", "blue", "green", "orange", "yellow"}
    for n in list(names):
        if n in faces:
            names.add(faces[n])
    return sorted(n for n in names if n in idx)


def _convert(job):
    stem, dest, quality = job
    try:
        if os.path.exists(dest):
            return stem, None
        im = decode_picture(stem)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        tmp = dest + ".tmp"
        if dest.endswith(".avif"):
            im.save(tmp, format="AVIF", quality=quality, speed=8)
        elif dest.endswith(".webp"):
            im.save(tmp, format="WEBP", quality=quality, method=4)
        else:
            im.save(tmp, format="PNG", optimize=True)
        os.replace(tmp, dest)
        return stem, None
    except Exception as e:   # noqa: BLE001
        return stem, repr(e)[:200]


def run_jobs(jobs, n, label):
    done, errors = 0, []
    with mp.Pool(n) as pool:
        for stem, err in pool.imap_unordered(_convert, jobs, chunksize=4):
            done += 1
            if err:
                errors.append((stem, err))
            if done % 200 == 0 or done == len(jobs):
                say(f"  {label}: {done}/{len(jobs)}")
    for e in errors[:20]:
        say("  ERROR", *e)
    return errors


def step_images(jobs_n):
    need = needed_pictures()
    jobs = [(n, os.path.join(OUT, "img", n + ".avif"), 70) for n in need]
    todo = [j for j in jobs if not os.path.exists(j[1])]
    say(f"images: {len(need)} needed, {len(todo)} to convert")
    errors = run_jobs(todo, jobs_n, "images")
    write_json(os.path.join(OUT, "img", "index.json"), sorted(n.upper() for n in need if os.path.exists(os.path.join(OUT, "img", n + ".avif"))))
    # the PT-BR pictures (the revised PNGs of the PC patch)
    zpath = os.path.join(PTBR, "MAHOYO REMASTERED", "Imagens PT-BR", "entrega", "MAHOYO_Imagens_PT-BR_PNG.zip")
    from PIL import Image
    owned = []
    with zipfile.ZipFile(zpath) as z:
        for m in z.namelist():
            if not m.lower().endswith(".png"):
                continue
            stem = os.path.splitext(os.path.basename(m))[0].lower()
            owned.append(stem)
            dest = os.path.join(OUT, "pt", "img", stem + ".avif")
            if not os.path.exists(dest):
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                im = Image.open(io.BytesIO(z.read(m)))
                im = im.convert("RGBA") if im.mode != "RGB" else im
                im.save(dest, format="AVIF", quality=80, speed=6)
    write_json(os.path.join(OUT, "pt", "img", "index.json"), sorted(o.upper() for o in owned))
    say(f"images: PT-BR {len(owned)}; errors {len(errors)}")


def step_ui(jobs_n):
    idx = hfa_index()
    jobs = []
    for n in UI:
        if n in idx:
            jobs.append((n, os.path.join(OUT, "ui", n + ".webp"), 92))
    # the panels' feathered edges: the engine's alpha blobs, where the port's renderer takes them (BORDER_PARTS/alphagradation*)
    for n in sorted(idx):
        if n.startswith("alphagradation") and idx[n][0].endswith("data00000.hfa"):
            jobs.append((n, os.path.join(OUT, "ui", "BORDER_PARTS", n + ".webp"), 100))
    # FADS's rule masks, where the port's renderer loads a rule from: the picture RULE_NN (renderer.js load, vm.js ruleName)
    for n in sorted(idx):
        if n.startswith("rule_") and idx[n][0].endswith("data00010.hfa"):
            jobs.append((n, os.path.join(OUT, "img", n.upper() + ".avif"), 90))
    run_jobs([j for j in jobs if not os.path.exists(j[1])], jobs_n, "ui")
    # the text window where the port's text box takes it (textbox.js setWindow: DISP_PARTS_JA/txtwindow01-1920): Mahoyo's dark band, the
    # English one (wider) for English and Portuguese, the original's for Japanese (ja/ lays it over)
    from PIL import Image
    for src, dest in (("txtwindow00_en", os.path.join(OUT, "ui", "DISP_PARTS_JA", "txtwindow01-1920.webp")),
                      ("txtwindow00", os.path.join(OUT, "ja", "ui", "DISP_PARTS_JA", "txtwindow01-1920.webp"))):
        if not os.path.exists(dest):
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            im = decode_picture(src).convert("RGBA").crop((0, 0, 1920, 1080))
            im.save(dest, format="WEBP", lossless=True)
    say(f"ui: {len(jobs)} pictures")


def step_audio():
    src = os.path.join(CACHE, "audio")
    lists = {}
    for kind, folder in (("se", "se"), ("voice", "voice"), ("sys", "ui")):
        dst = os.path.join(OUT, kind)
        os.makedirs(dst, exist_ok=True)
        names = []
        for f in sorted(os.listdir(os.path.join(src, folder))):
            if not f.endswith(".ogg"):
                continue
            target = os.path.join(dst, f.lower())
            if not os.path.exists(target):
                shutil.copyfile(os.path.join(src, folder, f), target)
            names.append(f[:-4].lower())
        lists[kind] = names
    lists["bgm"] = sorted(f[:-4] for f in os.listdir(os.path.join(OUT, "bgm")) if f.endswith(".ogg"))
    write_json(os.path.join(OUT, "audio.json"), lists)
    say("audio:", {k: len(v) for k, v in lists.items()})


# The interface's pictures (data00000) the screens are made of (mahoyo/ui.js): those named with a language are taken in English and
# Japanese (Portuguese has the patch's own: pt/ui), the rest once.
UI_LANG = ["menu_btn", "title_menu", "dialog_btn", "save_page_btn", "btn_base0", "btn_base1", "btn_base2", "btn_base4", "btn_default",
           "conf_stxt01", "conf_stxt2", "conf_title", "back_title", "mode_panel_btn", "popup", "title", "panel1", "panel3", "panel4", "face_on",
           "face_off", "caution", "conf_manual1", "midasi_system", "newsave", "thumbnail", "qload_frame", "quick_auto", "system_popup",
           "extra_menu", "autosave_text", "autosave_img", "title_titlelogo", "title_titlelogo_b"]
UI_ONE = ["menu_window", "bg_save", "bg_load", "bg_backlog", "save_win", "save_page_win", "thumb_frame", "conf_frame", "conf_band", "conf_line",
          "conf_sbar", "conf_sbar2", "conf_sbtn", "back_win", "back_cv", "back_cursor", "scroll_bar", "dialog_win", "modepanel_window", "mode_disp",
          "mode_ring_0", "mode_ring_1", "sel_win", "selectcursor_a", "pagebreak_a", "linebreak_a", "voice_icon", "title_bg1", "title_bg2",
          "title1st_w", "title1st_b", "titlecursor_a", "titlecursor_b", "title_since", "typemoon", "btn_base3", "autosave_ring", "effect"]
WINDOWS = ["txtwindow00", "txtwindow01", "txtwindow02"]


def _ui_job(job):
    """(source, dest, name): a picture (an archive name or a PNG path) to a lossless WebP, and its cells."""
    src, dest, name = job
    try:
        from PIL import Image
        from mahoyo.atlas import cells
        im = Image.open(dest) if os.path.exists(dest) else Image.open(src) if os.path.isfile(src) else decode_picture(src)
        im = im.convert("RGBA")
        if not os.path.exists(dest):
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            im.save(dest + ".tmp", format="WEBP", lossless=True, method=4)
            os.replace(dest + ".tmp", dest)
        return name, {"size": list(im.size), "cells": cells(im, os.path.basename(name))}, None
    except Exception as e:   # noqa: BLE001
        return name, None, repr(e)[:200]


# The rest of data00000's interface (the Extras: Archive, CGmode with its th_img thumbnails, Soundmode, tea time, WIK, the balloons;
# the title after the ending; the other popups): every picture there that is not a story picture (chapter titles, help pages), a
# border, a text window or a Chinese one, so the screens still to be made find their sheets in ui/ (atlas.json).
UI_SKIP = re.compile(r"^(\d|[a-d]-|alphagradation|txtwindow|rule_)|_help|_(zc|zt)$")


def ui_more(idx):
    lang, one = set(), set()
    for stem, (path, _, _, _) in idx.items():
        if not path.endswith("data00000.hfa") or UI_SKIP.search(stem):
            continue
        m = re.match(r"^(.*)_(en|ja)$", stem)
        if m:
            lang.add(m.group(1))
        else:
            one.add(stem)
    return sorted(lang - set(UI_LANG)), sorted(one - set(UI_ONE) - {f"{b}_{l}" for b in UI_LANG for l in ("en", "ja")})


def step_uiart(jobs_n):
    idx = hfa_index()
    more_lang, more_one = ui_more(idx)
    UI_LANG.extend(more_lang)
    UI_ONE.extend(more_one)
    jobs = []
    for base in UI_LANG:
        for lang in ("en", "ja"):
            n = f"{base}_{lang}"
            if n in idx:
                jobs.append((n, os.path.join(OUT, "ui", n + ".webp"), "ui/" + n))
    for n in UI_ONE:
        if n in idx:
            jobs.append((n, os.path.join(OUT, "ui", n + ".webp"), "ui/" + n))
    # Portuguese: the patch's own pictures of the same names (from its PNGs), laid over the English (lang.js asset)
    zpath = os.path.join(PTBR, "MAHOYO REMASTERED", "Imagens PT-BR", "entrega", "MAHOYO_Imagens_PT-BR_PNG.zip")
    tmpdir = os.path.join(CACHE, "pt_ui")
    pt_files = []
    with zipfile.ZipFile(zpath) as z:
        for m in z.namelist():
            stem = os.path.splitext(os.path.basename(m))[0].lower()
            if m.lower().endswith(".png") and any(stem == f"{b}_en" for b in UI_LANG):
                os.makedirs(tmpdir, exist_ok=True)
                src = os.path.join(tmpdir, stem + ".png")
                if not os.path.exists(src):
                    with open(src, "wb") as f:
                        f.write(z.read(m))
                jobs.append((src, os.path.join(OUT, "pt", "ui", stem + ".webp"), "pt/ui/" + stem))
                pt_files.append(f"ui/{stem}.webp")
    atlas, errors = {}, []
    with mp.Pool(jobs_n) as pool:
        for name, info, err in pool.imap_unordered(_ui_job, jobs):
            if err:
                errors.append((name, err))
            else:
                atlas[name] = info
    for e in errors[:10]:
        say("  ERROR", *e)
    write_json(os.path.join(OUT, "ui", "atlas.json"), dict(sorted(atlas.items())))
    write_json(os.path.join(CACHE, "pt_ui_files.json"), sorted(pt_files))
    # the text window's three styles (F1105 0-2: the plain band, and two with ornaments), where the port's text box takes them
    # (textbox.js setWindow: DISP_PARTS_JA/<file>, from system.json windows); Japanese has its narrower bands of the same names
    for w in WINDOWS:
        for src, dest in ((w + "_en", os.path.join(OUT, "ui", "DISP_PARTS_JA", w + ".webp")),
                          (w, os.path.join(OUT, "ja", "ui", "DISP_PARTS_JA", w + ".webp"))):
            if not os.path.exists(dest):
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                decode_picture(src).convert("RGBA").crop((0, 0, 1920, 1080)).save(dest, format="WEBP", lossless=True)
    sysp = os.path.join(OUT, "system.json")
    sysj = json.load(open(sysp, encoding="utf-8"))
    sysj["windows"] = {"styles": [[w, 0, 0, 0, 0, 0] for w in WINDOWS], "x": [], "y": []}
    write_json(sysp, sysj)
    say(f"uiart: {len(atlas)} sheets, PT {len(pt_files)}, errors {len(errors)}")


def _encode_movie(src, dest):
    """H.264 at the original's size and rate, about 8 Mbps (NVENC where there is one, else x264), video only (the opening's song is the
    script's MPLY 2)."""
    import av
    import tempfile
    # (libav cannot open a path with letters outside ASCII, as this repository's "Tradução": it works in the system's temporary folder)
    work = os.path.join(tempfile.gettempdir(), "mahoyo_movie")
    os.makedirs(work, exist_ok=True)
    local = os.path.join(work, "src.mp4")
    shutil.copyfile(src, local)
    src = local
    tmp = os.path.join(work, "out.mp4")
    for codec in ("h264_nvenc", "libx264"):
        try:
            inp = av.open(src)
            vin = inp.streams.video[0]
            out = av.open(tmp, "w")
            v = out.add_stream(codec, rate=vin.average_rate)
            v.width, v.height, v.pix_fmt = vin.codec_context.width, vin.codec_context.height, "yuv420p"
            v.options = {"preset": "p6", "rc": "vbr", "cq": "19"} if codec == "h264_nvenc" else {"crf": "19", "preset": "slow"}
            if codec == "h264_nvenc":
                v.bit_rate = 8_000_000
            from fractions import Fraction
            rate = Fraction(vin.average_rate)
            v.time_base = 1 / rate
            for n, frame in enumerate(inp.decode(vin)):
                frame.pts = n   # (frame by frame: the source's own times are not all in order)
                frame.time_base = 1 / rate
                for pkt in v.encode(frame):
                    out.mux(pkt)
            for pkt in v.encode(None):
                out.mux(pkt)
            out.close()
            inp.close()
            shutil.move(tmp, dest)
            return codec
        except Exception as e:   # noqa: BLE001
            say("  movie encoder", codec, "failed:", repr(e)[:120])
    raise SystemExit("no H.264 encoder")


def step_movies():
    """The movies at the game's quality: the logo copied as it is (H.264 with its sound), the openings encoded again."""
    os.makedirs(os.path.join(OUT, "movie"), exist_ok=True)
    os.makedirs(os.path.join(OUT, "ja", "movie"), exist_ok=True)
    with open(os.path.join(OUT, "movie", "logo.mp4"), "wb") as f:
        f.write(hfa_read("logo"))
    for stem, dest in (("opening_en", os.path.join(OUT, "movie", "opening.mp4")), ("opening_ja", os.path.join(OUT, "ja", "movie", "opening.mp4"))):
        src = os.path.join(CACHE, stem + ".mp4")
        if not os.path.exists(src):
            path, off, size, _ = hfa_index()[stem]
            with open(path, "rb") as f, open(src, "wb") as g:
                f.seek(off)
                left = size
                while left:
                    b = f.read(min(left, 1 << 24))
                    g.write(b)
                    left -= len(b)
        codec = _encode_movie(src, dest)
        say(f"movies: {stem} -> {os.path.getsize(dest) >> 20} MB ({codec})")


def step_zh(jobs_n):
    """Simplified and Traditional Chinese, the game's own (zc/, zt/: text, interface sheets, opening): mahoyo/zh.py."""
    from mahoyo import zh
    zh.run(None, jobs_n)


def upper_names(folder, ext):
    """Files named in upper case, as the port asks for them (renderer.js img/, audio.js se/); a case-only rename goes through a
    temporary name (Windows keeps the old case otherwise)."""
    d = os.path.join(OUT, folder)
    if not os.path.isdir(d):
        return 0
    n = 0
    for f in os.listdir(d):
        if f.endswith(ext) and f != f[:-len(ext)].upper() + ext:
            tmp = os.path.join(d, f + ".case")
            os.replace(os.path.join(d, f), tmp)
            os.replace(tmp, os.path.join(d, f[:-len(ext)].upper() + ext))
            n += 1
    return n


# Who speaks, by a voice file's first two letters (found from which character's sprite is on screen at each line): the rows of the config's
# Voice page and of the backlog's faces (face_on, back_cv: Aoko, Alice, Soujuro, Tobimaru, Kojika, Housuke, Kazuki, Eiri, Ritsuka, Yuika,
# Touko, Lugh, May Riddell, Yurihiko, others).
SPEAKERS = {"a1": 0, "a4": 1, "a3": 2, "b7": 3, "b1": 4, "b5": 5, "b6": 6, "b4": 7, "b3": 8, "b2": 9, "a2": 10, "a5": 11, "b8": 12, "b9": 13}
CHARACTERS = 15


def step_voices():
    """system.json voices, as audio.js reads them: prefixes (a file's first three letters) -> speaker, speakers -> the row's bit, and the
    globals that mark a row heard."""
    names = os.listdir(os.path.join(OUT, "voice"))
    prefixes = {}
    for f in names:
        p3 = f[:3].upper()
        prefixes[p3] = SPEAKERS.get(f[:2].lower(), CHARACTERS - 1) + 1
    sysp = os.path.join(OUT, "system.json")
    sysj = json.load(open(sysp, encoding="utf-8"))
    sysj["voices"] = {"prefixes": dict(sorted(prefixes.items())), "speakers": [0] + [1 << i for i in range(CHARACTERS)],
                      "rowFlags": [900 + i for i in range(CHARACTERS)], "characters": CHARACTERS}
    write_json(sysp, sysj)
    say(f"voices: {len(prefixes)} prefixes")


def step_case():
    say("case:", {f: upper_names(f, e) for f, e in (("img", ".avif"), ("pt/img", ".avif"), ("se", ".ogg"))})


def step_layers():
    """pt/index.json and ja/index.json: what each language folder has of its own (lang.js asset / overlays)."""
    pt = ["text.json"] + ["img/%s.avif" % n for n in json.load(open(os.path.join(OUT, "pt", "img", "index.json")))]
    ptui = os.path.join(CACHE, "pt_ui_files.json")
    if os.path.exists(ptui):
        pt += json.load(open(ptui))
    write_json(os.path.join(OUT, "pt", "index.json"), {"files": pt})
    ja = ["text.json", "ui/DISP_PARTS_JA/txtwindow01-1920.webp"] + [f"ui/DISP_PARTS_JA/{w}.webp" for w in WINDOWS] + (["movie/opening.mp4"] if os.path.exists(os.path.join(OUT, "ja", "movie", "opening.mp4")) else [])
    write_json(os.path.join(OUT, "ja", "index.json"), {"files": ja})
    say(f"layers: pt {len(pt)}, ja {len(ja)}")


def step_font():
    from mahoyo.font import extract_fonts
    extract_fonts(hfa_read, PTBR, os.path.join(OUT, "fonts"), say=say)


def step_clean():
    for p in ("pack", "needed.json"):
        q = os.path.join(OUT, p)
        if os.path.isdir(q):
            shutil.rmtree(q)
        elif os.path.exists(q):
            os.remove(q)


def step_balloons():
    """The balloon styles 3-98 of the text window (the Ploys corners), from the Switch main (mahoyo/balloons.py), into system.json
    windows next to the three full windows uiart wrote (so it runs after uiart, which writes those again)."""
    from mahoyo import balloons
    img = T.switch_main(SWITCH_MAIN)
    if T.sha256(img) != SWITCH_MAIN_SHA:
        raise SystemExit("switch main: not the 1.0.2 executable the balloon table was read from")
    sysp = os.path.join(OUT, "system.json")
    sysj = json.load(open(sysp, encoding="utf-8"))
    sysj["windows"] = balloons.windows(img, sysj.get("windows"))
    write_json(sysp, sysj)
    say(f"balloons: {sum(1 for s in sysj['windows']['styles'][3:] if s)} balloon styles")


STEPS = ["switch", "tables", "scripts", "msgindex", "text", "font", "images", "ui", "uiart", "balloons", "audio", "voices", "movies",
         "zh", "case", "sizes", "layers", "clean"]


def main():
    args = sys.argv[1:]
    jobs = max(1, (os.cpu_count() or 4) - 2)
    if "--jobs" in args:
        i = args.index("--jobs")
        jobs = int(args[i + 1])
        del args[i:i + 2]
    steps = args or STEPS
    for s in steps:
        say("==", s)
        fn = globals()["step_" + s]
        fn(jobs) if s in ("images", "ui", "uiart", "zh") else fn()
    say("done")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""zh.py [parts...] [--jobs N]: the game's two official Chinese translations, Simplified (zc) and Traditional (zt), as language folders
laid over Japanese (languages.js: layers ["ja", "zc"] / ["ja", "zt"]; lang.js asset).

The PC release carries both in the same files as English and Japanese, named with the language (`_zc`, `_zt`), so each folder holds only
what that name gives (build.py's `zh` step runs every part; parts: text ui movies index):
  <l>/text.json            script_text_<l>.ctd (data00200): 24,134 lines, one for one with English's and Japanese's, in Japanese's
                           markup (rubies <base|reading>, @o, ^), so the port sets them as it sets Japanese (the table's `original`)
  <l>/ui/<name>_<l>.webp   every interface sheet of data00000 named with the language (the help pages aside, as build.py uiart leaves
                           English's and Japanese's), and <l>/ui/atlas.json their cells, keyed as ui/atlas.json keys the others
                           (ui/<name>_<l>): mahoyo/ui.js lays it over the shared atlas (lang.js overlays)
  <l>/movie/opening.mp4    opening_<l>.mp4 (data02900), encoded again as build.py movies encodes English's and Japanese's
  <l>/index.json           the files above (lang.js reads it to know what the folder has of its own)
What the game has no Chinese copy of is Japanese's: the text window (data00000 has txtwindow00-02 and txtwindow00-02_en only, so the
engine's `_<language>` name falls back to the plain one, Japanese's narrower band: an inference from the names, not seen in the engine's
code), and the 74 pictures with their four languages stacked take their Chinese blocks in renderer.js (stacks.json: 2 zc, 3 zt).
The fonts (font_zc_*, font_zt_* in data00100) are not converted here: the page sets the text in the system's Chinese faces (mahoyo.css).
"""
import io
import json
import multiprocessing as mp
import os
import re
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

from mahoyo import build as B   # noqa: E402

LANGS = ("zc", "zt")
# the sheets build.py uiart leaves out for every language (the help pages, story pictures, borders, windows, masks)
SKIP = re.compile(r"^(\d|[a-d]-|alphagradation|txtwindow|rule_)|_help")


def say(*a):
    print(*a, flush=True)


def part_text():
    from mahoyo_tools.lenzu import lenzu_decompress
    lines = {}
    for l in ("en",) + LANGS:
        raw = B.hfa_read(f"script_text_{l}")
        lines[l] = lenzu_decompress(io.BytesIO(raw), len(raw)).getvalue().decode("utf-8-sig").splitlines()
    for l in LANGS:
        # (line n of every language is the same message: the scripts' MSG numbers index all four)
        assert len(lines[l]) == len(lines["en"]), (l, len(lines[l]), len(lines["en"]))
        B.write_json(os.path.join(B.OUT, l, "text.json"), lines[l])
    say(f"zh text: {len(lines['en'])} lines x {len(LANGS)}")


def sheets(lang):
    """data00000's interface sheets named with the language: stem -> the stem."""
    out = []
    for stem, (path, _, _, name) in B.hfa_index().items():
        if path.endswith("data00000.hfa") and stem.endswith("_" + lang) and not SKIP.search(stem) and name.lower().endswith((".cbg", ".mzp", ".png")):
            out.append(stem)
    return sorted(out)


def part_ui(jobs_n):
    for l in LANGS:
        jobs = [(s, os.path.join(B.OUT, l, "ui", s + ".webp"), "ui/" + s) for s in sheets(l)]
        atlas, errors = {}, []
        with mp.Pool(jobs_n) as pool:
            for name, info, err in pool.imap_unordered(B._ui_job, jobs):
                if err:
                    errors.append((name, err))
                else:
                    atlas[name] = info
        for e in errors[:10]:
            say("  ERROR", *e)
        B.write_json(os.path.join(B.OUT, l, "ui", "atlas.json"), dict(sorted(atlas.items())))
        say(f"zh ui: {l} {len(atlas)} sheets, errors {len(errors)}")


def part_movies():
    for l in LANGS:
        dest = os.path.join(B.OUT, l, "movie", "opening.mp4")
        if os.path.exists(dest):
            continue
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        # (taken out of the archive into the system's temporary folder: libav cannot open this repository's path, build.py _encode_movie)
        src = os.path.join(tempfile.gettempdir(), f"mahoyo_opening_{l}.mp4")
        path, off, size, _ = B.hfa_index()[f"opening_{l}"]
        if not os.path.exists(src) or os.path.getsize(src) != size:
            with open(path, "rb") as f, open(src, "wb") as g:
                f.seek(off)
                left = size
                while left:
                    b = f.read(min(left, 1 << 24))
                    g.write(b)
                    left -= len(b)
        codec = B._encode_movie(src, dest + ".part")
        os.replace(dest + ".part", dest)
        os.remove(src)
        say(f"zh movies: opening_{l} -> {os.path.getsize(dest) >> 20} MB ({codec})")


def part_index():
    for l in LANGS:
        root = os.path.join(B.OUT, l)
        files = []
        if os.path.exists(os.path.join(root, "text.json")):
            files.append("text.json")
        ui = os.path.join(root, "ui")
        if os.path.isdir(ui):
            files += [f"ui/{f}" for f in sorted(os.listdir(ui)) if f.endswith(".webp")]
            if os.path.exists(os.path.join(ui, "atlas.json")):
                files.append("ui/atlas.json")
        if os.path.exists(os.path.join(root, "movie", "opening.mp4")):
            files.append("movie/opening.mp4")
        B.write_json(os.path.join(root, "index.json"), {"files": files})
        say(f"zh index: {l} {len(files)} files")


PARTS = ["text", "ui", "movies", "index"]


def run(parts=None, jobs_n=None):
    jobs_n = jobs_n or max(1, (os.cpu_count() or 4) - 2)
    for p in parts or PARTS:
        fn = globals()["part_" + p]
        fn(jobs_n) if p == "ui" else fn()


if __name__ == "__main__":
    args = sys.argv[1:]
    n = None
    if "--jobs" in args:
        i = args.index("--jobs")
        n = int(args[i + 1])
        del args[i:i + 2]
    run(args, n)

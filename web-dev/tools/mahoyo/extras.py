#!/usr/bin/env python3
"""extras.py: makes web/assets/extras.json, the tables of the title's Extra screens (Archive, CGmode, Soundmode).

Sources:
  scripts/raw/archive.json     archive.chs: variable 8 (G008) = 200 + n picks the chapter it jumps to, and the order it tests
                               them in sets F026 1..73, the entry's number (SYSMES_ARCHIVE_000..072 name them in that order).
  scripts/<n>.json             each entry's first line (MSG $n: what "read" means for the entry) and its first picture that has a
                               CG thumbnail (shown in the entry's window).
  TEXT_5 (the PC exe's SYSMES table, as the mahoyo-pt-br repository keeps it: executavel/TEXT_5_original.bin for Japanese and
          English, TEXT_5_ptbr_unicode.bin for Portuguese): the entries' titles.
  ui/th_img*.webp              the CG thumbnails: one CGmode entry each, in number order (401: 21 pages of 20, cg_page_btn).
  the Switch main (web-dev/.cache/switch/main.nso), 0x25f318: the Soundmode table, 56 records of six int32 (see MUSIC below).

The books of the Archive shelf (BOOKS) are read from the art: each archive_bookbuttonNN shows the spines of its entries' titles
(bookbutton01: "First Star Mistake Cat", "The winter morning", "A day in her life I / II", "Girl in the manor" = entries 0-4).
"""
import json
import os
import re
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from mahoyo import tables as T          # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "../../.."))
OUT = os.path.join(ROOT, "web", "assets")
CACHE = os.environ.get("MAHOYO_CACHE", os.path.join(ROOT, "web-dev", ".cache"))   # (a worktree points it at the main checkout's)
PTBR = os.environ.get("MAHOYO_PTBR", r"D:\Tradução\mahoyo-pt-br")
EXE_TEXT = os.path.join(PTBR, "MAHOYO REMASTERED", "Arquivos para alterar", "executavel")

# The shelf: button number -> (chapter plate archive_NNN, entries). Read from the spines on each button (see above); which
# plate the window shows for the books past chapter 13 (the Ploys, the honey, WIK, "An Incident One Day") is a guess: Extra.
BOOKS = [
    (1, "010", range(0, 5)), (3, "015", range(5, 9)), (4, "020", range(9, 12)), (5, "030", [12]), (6, "040", range(13, 17)),
    (7, "050", range(17, 22)), (8, "055", range(22, 31)), (9, "060", range(31, 37)), (10, "070", range(37, 41)),
    (11, "080", range(41, 46)), (12, "085", [46]), (13, "090", range(47, 52)), (14, "extra", range(52, 58)),
    (15, "100", range(58, 63)), (16, "110", range(63, 67)), (17, "120", range(67, 69)), (18, "130", [69]),
    (19, "extra", [70]), (20, "extra", [71]), (21, "extra", [72]),
]

# The Soundmode table in the Switch main: 56 records of six int32 at 0x25f318 (the run of music numbers 2..65 found by a
# scan; nothing else in the image has it). Fields: the music number MPLY plays (1 m01, 2 m01s, 3 m02 ... 20 m19, 21 m21 ...),
# the Switch art's sheet and row, two copies of a length in seconds, the composer (1-4: mu_bartext_composer rows KATE,
# James Harris, hil, Hideyuki Fukasawa). The music numbers check against the loop ends of the PC files (3 m02 134 s,
# 5 m04 192 s, 23 m23 120 s, 24 m24 117 s, 26 m26 163 s, 27 m27 139 s, 38 m38 64 s, 42 m42 110 s, 49 m49 190 s).
MUSIC_TABLE, MUSIC_COUNT = 0x25F318, 56
# The PC's art lists 57 tracks (mu_text1 24, mu_text2 24, mu_text3 9); the table has 56. Track k is record k (the PC lists
# them in the same order, it is assumed); the Switch's 65 is past the PC's 64 files, and its 113 s is the loop end of the
# PC's last file x_m64 (112.5 s), so it is taken as 64; the 57th track ("Witch Chit-Chat") has no record: no music known.
PC_MUSIC = {65: 64}


def sysmes():
    def read(name):
        with open(os.path.join(EXE_TEXT, name), encoding="utf-8-sig") as f:
            rows = {}
            for line in f.read().splitlines():
                if not line.startswith("SYSMES_"):
                    continue
                parts = next_csv(line)
                rows[parts[0]] = parts[1:]
            return rows
    return read("TEXT_5_original.bin"), read("TEXT_5_ptbr_unicode.bin")


def next_csv(line):
    out, cur, q = [], "", False
    for ch in line:
        if ch == '"':
            q = not q
        elif ch == "," and not q:
            out.append(cur)
            cur = ""
        else:
            cur += ch
    out.append(cur)
    return out


def main():
    raw = json.load(open(os.path.join(OUT, "scripts", "raw", "archive.json"), encoding="utf8"))
    index = json.load(open(os.path.join(OUT, "scripts", "index.json"), encoding="utf8"))
    names = index["names"]
    thumbs = sorted(f[3:10].upper() for f in os.listdir(os.path.join(OUT, "ui")) if re.match(r"th_img\d{4}\.webp$", f))
    thumbset = set(thumbs)
    orig, pt = sysmes()

    # archive.chs: IF G008 == value ... WKST F026 = number ... JPSC script
    entries = {}
    value = number = None
    for op in raw["ops"]:
        if op[0] == "IF" and isinstance(op[1], list) and op[1][1] == ["$var", 1, 8]:
            value = op[1][2]
        elif op[0] == "WKST" and op[1] == 0 and op[2] == 26:
            number = op[4]
        elif op[0] == "JPSC" and value is not None:
            entries[number - 1] = {"value": value, "script": op[1].lower()}
            value = None
    assert sorted(entries) == list(range(73)), sorted(entries)

    for n, e in entries.items():
        key = f"SYSMES_ARCHIVE_{n:03d}"
        e["title"] = {"ja": orig[key][0], "en": orig[key][1], "pt": pt[key][1]}
        script = json.load(open(os.path.join(OUT, "scripts", f"{names.index(e['script'])}.json"), encoding="utf8"))
        line = next((int(m.group(1)) for op in script["ops"] if op[0] == "MSG"
                     for m in [re.match(r"\$(\d+)", str(op[1]))] if m), None)
        pic = next((p.upper() for op in script["ops"] if op[0] in ("STCH", "SCH2") for p in op[2:3]
                    if isinstance(p, str) and p.upper() in thumbset), None)
        e["line"], e["picture"] = line, pic

    img = T.switch_main(os.path.join(CACHE, "switch", "main.nso"))
    music = []
    for k in range(MUSIC_COUNT):
        bgm, sheet, row, secs, _, composer = struct.unpack_from("<6i", img, MUSIC_TABLE + k * 24)
        music.append({"bgm": PC_MUSIC.get(bgm, bgm), "switch": bgm, "secs": secs, "composer": composer - 1})
    assert music[0]["bgm"] == 2 and music[-1]["switch"] == 65, music[:1] + music[-1:]
    music.append({"bgm": None, "switch": None, "secs": 0, "composer": None})
    bgm = json.load(open(os.path.join(OUT, "bgm.json"), encoding="utf8"))
    for t in music:
        if t["bgm"] is not None:
            assert str(t["bgm"]) in bgm, t

    out = {
        "archive": {
            "entries": [entries[n] for n in range(73)],
            "books": [{"button": b, "plate": p, "entries": list(r)} for b, p, r in BOOKS],
        },
        "cg": thumbs,
        "music": music,
    }
    assert sorted(n for b in BOOKS for n in b[2]) == list(range(73))
    with open(os.path.join(OUT, "extras.json"), "w", encoding="utf8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"extras.json: {len(entries)} archive entries in {len(BOOKS)} books, {len(thumbs)} CGs, {len(music)} tracks")


if __name__ == "__main__":
    main()

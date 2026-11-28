"""steamsave.py: the port's "100%" save, made from a finished game's saves (the PC version's UserData folder).

The game's slots (WitchOnTheHolyNight000-019.sud: bookmarks, 130-139: the automatic ones) begin with a header:
  0x04  year, month, weekday, day, hour, minute, second (u16 each)
  0x18  the message shown when it was made ("$024121")
  0x11c the script ("TEATIME1.chs")
  0x19c the byte offset, in the script file, of that message's MSG instruction
and then the picture, 248 x 141 BGR. What follows (the variables, the backlog) is compressed and is not read here: the port
replays the script from its start up to that message instead (main.js loadSave, a record's "jump").

The progress shared by every save (the text read, the extras) is in Witch.gdb, which is encrypted. A finished game has read
everything, so the port marks every line read and sets every global flag the scripts raise (WKST Gnnn eq 1).

    python -X utf8 web-dev/tools/mahoyo/steamsave.py [UserData folder]

writes web/assets/save100.json."""
import base64
import datetime
import io
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import build                                    # noqa: E402
from mahoyo.chs import decompile                # noqa: E402

THUMB = (248, 141)


def header(d):
    y, mo, _wd, day, h, mi, sec = struct.unpack_from("<7H", d, 4)
    return {
        "when": int(datetime.datetime(y, mo, day, h, mi, sec).timestamp() * 1000),
        "msg": d[0x18:0x118].split(b"\0")[0].decode("utf-8", "replace"),
        "script": os.path.splitext(d[0x11c:0x19c].split(b"\0")[0].decode())[0].lower(),
        "offset": struct.unpack_from("<I", d, 0x19c)[0],
    }


def thumbnail(d):
    from PIL import Image
    im = Image.frombytes("RGB", THUMB, d[0x200:0x200 + THUMB[0] * THUMB[1] * 3], "raw", "BGR").resize((320, 180), Image.LANCZOS)
    b = io.BytesIO()
    im.save(b, "JPEG", quality=85)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()


def main():
    user = sys.argv[1] if len(sys.argv) > 1 else os.path.join(build.GAME, "UserData")
    index = json.load(open(os.path.join(build.OUT, "scripts", "index.json"), encoding="utf-8"))
    names = index["names"]
    sources = build.script_sources()
    cache = {}

    def place(script, offset):
        """the index of the message the save shows (its MSG), in the port's script"""
        if script not in cache:
            at = {}
            prog = decompile(open(sources[script], "rb").read(), script, at)
            cache[script] = (prog, at, sorted(at))
        prog, at, offs = cache[script]
        code = offset - 0x30                     # the instructions start after the file's 0x30-byte header
        later = [o for o in offs if o >= code]
        i = at[later[0]] if later else len(prog["ops"])
        i = min(i, len(prog["ops"]) - 1)
        while i > 0 and prog["ops"][i][0] != "MSG":
            i -= 1
        return i

    slots, autos = {}, []
    for f in sorted(os.listdir(user)):
        if not (f.startswith("WitchOnTheHolyNight") and f.endswith(".sud")):
            continue
        n = int(f[19:22])
        d = open(os.path.join(user, f), "rb").read()
        h = header(d)
        if h["script"] not in names or h["script"] not in sources:
            print("skipped", f, h["script"])
            continue
        rec = {"jump": True, "script": names.index(h["script"]), "until": place(h["script"], h["offset"]),
               "msg": h["msg"], "when": h["when"], "thumb": thumbnail(d)}
        if n < 100:
            slots[str(n)] = rec
        else:
            autos.append(rec)
        print(f, h["script"], hex(h["offset"]), "->", rec["until"], h["msg"])
    autos.sort(key=lambda r: -r["when"])

    flags = set()
    for i in range(len(names)):
        for op in json.load(open(os.path.join(build.OUT, "scripts", "%d.json" % i), encoding="utf-8"))["ops"]:
            if op[0] == "WKST" and op[1][:1] == "G" and op[2] == "eq" and op[3] == "1":
                flags.add(op[1])
    out = {"globals": {g: 1 for g in sorted(flags)}, "slots": slots, "autosaves": autos}
    path = os.path.join(build.OUT, "save100.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(path, len(flags), "flags,", len(slots), "slots,", len(autos), "automatic")


if __name__ == "__main__":
    main()

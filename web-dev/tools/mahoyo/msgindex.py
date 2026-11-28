"""msgindex.py: where each line of the story is shown, for the opening page's import of the original game's saves (web/app/js/mahoyo/savedata.js).

A save of the original game names the message on screen by its line, "$024121": the PC version's .sud at 0x18, the Switch version's savedata000
in each record at +0x36c8 (docs/frentes/05-abertura-saves-toque.md). The port's scripts show a line with MSG "$024121..." (chs.py keeps the
game's own argument), so the line gives the script and the command, and the port recreates the save as steamsave.py's records are: the
script replayed fast from its start up to that command (main.js loadJump).

    python -X utf8 web-dev/tools/mahoyo/msgindex.py

reads web/assets/scripts/<n>.json and writes web/assets/msgindex.json: { "24121": [script number, command], ... }, the first command that
shows each line (9 lines are shown twice in the game's scripts: the first one is kept)."""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "../../../web/assets"))


def main():
    names = json.load(open(os.path.join(OUT, "scripts", "index.json"), encoding="utf-8"))["names"]
    lines, again = {}, 0
    for n in range(len(names)):
        ops = json.load(open(os.path.join(OUT, "scripts", "%d.json" % n), encoding="utf-8"))["ops"]
        for k, op in enumerate(ops):
            if op[0] != "MSG" or len(op) < 2:
                continue
            for line in re.findall(r"\$(\d+)", op[1]):
                key = str(int(line))
                if key in lines:
                    again += 1
                else:
                    lines[key] = [n, k]
    path = os.path.join(OUT, "msgindex.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(lines, f, separators=(",", ":"))
    print(path, len(lines), "lines,", again, "shown again")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""mahoyo_build_core.py: Extracts Mahoyo PC scripts (.chs), 3-language text (EN/JA/PT-BR),
and asset manifest from the Steam installation + mahoyo-pt-br repository into web/assets/."""
import glob
import io
import json
import os
import struct
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from mahoyo_tools.lenzu import lenzu_decompress

GAME_DIR = sys.argv[1] if len(sys.argv) > 1 else r"D:\SteamLibrary\steamapps\common\WITCH ON THE HOLY NIGHT"
PTBR_REPO = sys.argv[2] if len(sys.argv) > 2 else r"D:\Tradução\mahoyo-pt-br"
OUT = os.path.normpath(os.path.join(HERE, "../../web/assets"))
CACHE_CHS = os.path.normpath(os.path.join(HERE, "../.cache/chs"))

PTBR_DECODE = str.maketrans({"#": "ã", "$": "õ", "+": "á", "=": "í"})

TWO_DW = {0x00, 0x01, 0x02, 0x03, 0x08, 0x09, 0x0A, 0x19, 0x3F}
THREE_DW = {0x7F}
FOUR_DW = {0x7B}

SCRIPT_HFAS = ["data01000.hfa", "data01100.hfa", "data01200.hfa", "data01300.hfa", "data01400.hfa"]


def read_hfa_index(hfa_path):
    entries = []
    with open(hfa_path, "rb") as f:
        magic = f.read(12)
        assert magic == b"HUNEXGGEFA10", f"Bad HFA magic in {hfa_path}: {magic!r}"
        count = struct.unpack("<I", f.read(4))[0]
        data_start = 16 + count * 128
        for _ in range(count):
            e = f.read(128)
            name = e[:96].split(b"\0")[0].decode("utf-8", "replace")
            off, sz = struct.unpack("<II", e[96:104])
            entries.append((name, data_start + off, sz))
    return entries


def read_hfa_entry(hfa_path, target_name):
    for name, abs_off, sz in read_hfa_index(hfa_path):
        if name.lower() == target_name.lower():
            with open(hfa_path, "rb") as f:
                f.seek(abs_off)
                return f.read(sz)
    raise KeyError(f"{target_name} not found in {hfa_path}")


def ensure_cached_chs():
    os.makedirs(CACHE_CHS, exist_ok=True)
    names = []
    for hfa in SCRIPT_HFAS:
        p = os.path.join(GAME_DIR, hfa)
        entries = read_hfa_index(p)
        with open(p, "rb") as f:
            for name, abs_off, sz in entries:
                names.append(name)
                outp = os.path.join(CACHE_CHS, name)
                if not os.path.exists(outp):
                    f.seek(abs_off)
                    raw = f.read(sz)
                    dec = lenzu_decompress(io.BytesIO(raw), len(raw)).getvalue()
                    with open(outp, "wb") as out:
                        out.write(dec)
    return names


def compile_chs(dec):
    """Compiles decompressed HunexCompiledScriptVer1.00 into a compact JSON-serializable VM program.
    Instructions are [op] or [op, arg] or [op, arg1, arg2], with byte offsets mapped to instruction indices.
    """
    code = dec[0x30:]
    end = len(code)
    raw_ins = []  # (byte_pc, op, args...)
    pc = 0
    while pc + 4 <= end:
        op = struct.unpack_from("<I", code, pc)[0]
        if op in TWO_DW:
            arg = struct.unpack_from("<I", code, pc + 4)[0]
            if op == 0x03:
                if arg < end:
                    end = arg
                s = code[arg : code.index(b"\0", arg)].decode("utf-8", "replace")
                raw_ins.append((pc, op, s))
            elif op == 0x00:
                # Signed 32-bit int except 0x80000000 sentinel
                val = arg if arg == 0x80000000 else struct.unpack("<i", struct.pack("<I", arg))[0]
                raw_ins.append((pc, op, val))
            else:
                raw_ins.append((pc, op, arg))
            pc += 8
        elif op in THREE_DW:
            soff = struct.unpack_from("<I", code, pc + 4)[0]
            if soff < end:
                end = soff
            # Debug line info (0x7f) is skipped in runtime VM, but keep pc mapping intact
            raw_ins.append((pc, op, None))
            pc += 12
        elif op in FOUR_DW:
            msg_idx = struct.unpack_from("<I", code, pc + 8)[0]
            soff = struct.unpack_from("<I", code, pc + 12)[0]
            if soff < end:
                end = soff
            s = code[soff : code.index(b"\0", soff)].decode("utf-8", "replace")
            raw_ins.append((pc, op, msg_idx, s))
            pc += 16
        else:
            raw_ins.append((pc, op))
            pc += 4

    # Map byte offsets -> instruction index (skipping 0x7f debug opcodes)
    ops = []
    byte_to_idx = {}
    for item in raw_ins:
        bpc, op = item[0], item[1]
        byte_to_idx[bpc] = len(ops)
        if op == 0x7F:
            continue
        if len(item) == 2:
            ops.append([op])
        elif len(item) == 3:
            ops.append([op, item[2]])
        else:
            ops.append([op, item[2], item[3]])
    byte_to_idx[end] = len(ops)

    # Resolve PushOffset (0x01) byte offsets -> instruction index
    # Also find entry labels from the 0x00f7 dispatch chain at the top of the script
    labels = {}
    for idx, ins in enumerate(ops):
        if ins[0] == 0x01:
            target_bpc = ins[1]
            ins[1] = byte_to_idx.get(target_bpc, len(ops))

    # Detect label dispatch pattern: [0x03, "LABEL"], [0x00f7], [0x01, target_idx], [0x19, 1]
    for i in range(len(ops) - 3):
        if ops[i][0] == 0x03 and ops[i + 1][0] == 0x00F7 and ops[i + 2][0] == 0x01 and ops[i + 3][0] == 0x19:
            labels[ops[i][1].upper()] = ops[i + 2][1]
        elif ops[i][0] == 0x00 and ops[i][1] == 0 and ops[i + 1][0] == 0x00F7 and ops[i + 2][0] == 0x01 and ops[i + 3][0] == 0x19:
            labels[""] = ops[i + 2][1]

    # Collect string literals for asset dependency analysis
    strings = [ins[1] for ins in ops if ins[0] == 0x03]
    return {"ops": ops, "labels": labels}, strings


def build_texts():
    print("Building 3-language text tables (EN, JA, PT-BR)...")
    hfa200 = os.path.join(GAME_DIR, "data00200.hfa")

    def decode_ctd(name):
        raw = read_hfa_entry(hfa200, name)
        dec = lenzu_decompress(io.BytesIO(raw), len(raw)).getvalue()
        return dec.decode("utf-8-sig", "replace").splitlines()

    en_lines = decode_ctd("script_text_en.ctd")
    ja_lines = decode_ctd("script_text_ja.ctd")

    pt_ctd_path = os.path.join(PTBR_REPO, "MAHOYO REMASTERED", "data00200 - Scripts", "script_text_en.ctd")
    with open(pt_ctd_path, encoding="utf-8-sig") as f:
        pt_lines = [line.translate(PTBR_DECODE) for line in f.read().splitlines()]

    assert len(en_lines) == len(ja_lines) == len(pt_lines), (len(en_lines), len(ja_lines), len(pt_lines))

    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.join(OUT, "ja"), exist_ok=True)
    os.makedirs(os.path.join(OUT, "pt"), exist_ok=True)

    with open(os.path.join(OUT, "text.json"), "w", encoding="utf-8") as f:
        json.dump(en_lines, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "ja", "text.json"), "w", encoding="utf-8") as f:
        json.dump(ja_lines, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "pt", "text.json"), "w", encoding="utf-8") as f:
        json.dump(pt_lines, f, ensure_ascii=False, separators=(",", ":"))

    print(f"  EN / JA / PT-BR text.json written ({len(en_lines)} lines each).")


def main():
    os.makedirs(os.path.join(OUT, "scripts"), exist_ok=True)

    # 1. Index all HFA assets
    hfa_index = {}  # stem_lower -> (hfa_name, entry_name, abs_off, size)
    bgm_list = []
    ui_se_list = []
    for path in sorted(glob.glob(os.path.join(GAME_DIR, "data*.hfa"))):
        hfa_name = os.path.basename(path)
        for name, abs_off, sz in read_hfa_index(path):
            stem = os.path.splitext(name)[0].lower()
            hfa_index.setdefault(stem, (hfa_name, name, abs_off, sz))
            if hfa_name == "data03000.hfa":
                bgm_list.append(stem)
            elif hfa_name == "data00300.hfa":
                ui_se_list.append(stem)

    # 2. Compile all 250 scripts
    chs_names = ensure_cached_chs()
    script_names = []
    name_to_idx = {}
    needed_imgs = set()
    needed_se = set()
    needed_voices = set()

    for i, chs_name in enumerate(sorted(chs_names)):
        stem = os.path.splitext(chs_name)[0].lower()
        script_names.append(stem)
        name_to_idx[stem] = i
        dec = open(os.path.join(CACHE_CHS, chs_name), "rb").read()
        prog, strings = compile_chs(dec)
        prog["name"] = stem
        with open(os.path.join(OUT, "scripts", f"{i}.json"), "w", encoding="utf-8") as f:
            json.dump(prog, f, ensure_ascii=False, separators=(",", ":"))
        for s in strings:
            sl = s.lower()
            if sl in hfa_index:
                hfa_name = hfa_index[sl][0]
                if hfa_name.startswith("data02"):
                    needed_imgs.add(sl)
                elif hfa_name == "data03100.hfa":
                    needed_se.add(sl)
                elif hfa_name == "data04000.hfa":
                    needed_voices.add(sl)

    # Ensure solid colors and title art are included
    for extra in ["black", "white", "red", "blue", "green", "orange", "yellow"]:
        if extra in hfa_index:
            needed_imgs.add(extra)

    with open(os.path.join(OUT, "scripts", "index.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "names": script_names,
                "byName": name_to_idx,
                "start": name_to_idx.get("start_script", 0),
                "bgm": bgm_list,
                "uiSe": ui_se_list,
            },
            f,
            separators=(",", ":"),
        )
    print(f"Compiled {len(script_names)} scripts -> web/assets/scripts/")

    # 3. Build 3-language texts
    build_texts()

    # 4. Scan PT-BR localized PNGs from mahoyo-pt-br
    pt_zip = os.path.join(PTBR_REPO, "MAHOYO REMASTERED", "Imagens PT-BR", "entrega", "MAHOYO_Imagens_PT-BR_PNG.zip")
    pt_imgs = []
    if os.path.exists(pt_zip):
        with zipfile.ZipFile(pt_zip) as z:
            for member in z.namelist():
                if member.lower().endswith(".png"):
                    base = os.path.splitext(os.path.basename(member))[0].lower()
                    pt_imgs.append({"member": member, "stem": base})

    # 5. Write needed.json for mahoyo_convert.py
    needed = {
        "game_dir": GAME_DIR,
        "ptbr_repo": PTBR_REPO,
        "pt_zip": pt_zip,
        "images": sorted(needed_imgs),
        "bgm": sorted(bgm_list),
        "se": sorted(needed_se),
        "ui_se": sorted(ui_se_list),
        "voices": sorted(needed_voices),
        "movies": ["logo", "opening_en", "opening_ja"],
        "pt_images": pt_imgs,
    }
    with open(os.path.join(OUT, "needed.json"), "w", encoding="utf-8") as f:
        json.dump(needed, f, indent=2)
    print(
        f"needed.json: {len(needed_imgs)} imgs, {len(bgm_list)} bgm, {len(needed_se)} se, "
        f"{len(needed_voices)} voices, {len(ui_se_list)} ui_se, {len(pt_imgs)} pt_imgs."
    )


if __name__ == "__main__":
    main()

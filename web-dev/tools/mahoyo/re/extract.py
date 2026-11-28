"""extract.py: extracts Mahoyo engine tables from the Switch main.nso into JSON files in this directory.

Outputs:
  cg_table.json      420 CGmode slots (401 non-empty, 1314 images) from 0x3b1720..0x3b2440
  music_table.json   56 Soundmode tracks from 0x25f318..0x25f858 + title BGM IDs from 0x6b2b0
  layout.json        UI widget layout tables (title, archive, cg_tabs, cg_grid), title swap table,
                     post-ending RDST condition (0x6b1d0), and system save layout (0x8f910, 0x458300)
  xcommands.json     4-letter dispatcher map (0x57530, 0x4ff1c) cross-referenced with PC .chs QUIET opcodes
                     and S12f/S130/S131 engine functions

Run: python web-dev/tools/mahoyo/re/extract.py
"""
import collections
import glob
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import nso  # noqa: E402


def write_json(name, obj):
    path = os.path.join(HERE, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
    print(f"wrote {name} ({os.path.getsize(path):,} bytes)")


def extract_cg_table(img):
    """420 slots (21 pages x 20) at 0x3b1720..0x3b2440; each points to a null-terminated array of 0x38-byte records."""
    data = img.img
    ro_lo, ro_hi = img.rodata[0], img.rodata[0] + img.rodata[1]
    base, end = 0x3b1720, 0x3b2440
    empty_sentinel = 0x3ca200
    n_slots = (end - base) // 8
    slots = []
    total_images = 0
    for idx in range(n_slots):
        ptr = struct.unpack_from("<Q", data, base + idx * 8)[0]
        variants = []
        if ptr and ptr != empty_sentinel:
            q = ptr
            while True:
                sp = struct.unpack_from("<Q", data, q)[0]
                if sp == 0:
                    break
                name = img.cstr(sp) if ro_lo <= sp < ro_hi else None
                w, h = struct.unpack_from("<II", data, q + 8)
                sx, sy = struct.unpack_from("<ff", data, q + 16)
                stem = name[:-4].lower() if name and name.upper().endswith(".MZP") else name
                variants.append({
                    "image": stem,
                    "width": w,
                    "height": h,
                    "scale_x": round(sx, 4),
                    "scale_y": round(sy, 4),
                })
                q += 0x38
                total_images += 1
        if variants:
            slots.append({
                "slot": idx,
                "page": idx // 20,
                "row": (idx % 20) // 5,
                "col": (idx % 20) % 5,
                "ptr": hex(ptr),
                "variants": variants,
            })
    return {
        "source": "main.nso",
        "pointer_table": hex(base),
        "total_slots": n_slots,
        "non_empty_slots": len(slots),
        "total_images": total_images,
        "pages": n_slots // 20,
        "per_page": 20,
        "unlock": {
            "bitmap_got": "0x631680",
            "max_image_id": 0xc7f,
            "check_fn": "0x57480",
            "resolve_base_fn": "0x45010",
            "stcg_cmd_addr": "0x5a718",
            "note": "Each displayed image (STCH/SCH2/STCG) sets bit (base_id & 7) in bitmap[base_id >> 3].",
        },
        "slots": slots,
    }


def extract_music_table(img):
    """56 Soundmode tracks at 0x25f318..0x25f858 (24-byte records) + title BGM IDs from 0x6b2b0."""
    data = img.img
    base = 0x25f318
    count = 0x38  # 56 tracks (checked at 0x27ff0: mov w9, #0x38)
    tracks = []
    for k in range(count):
        bgm_id, page, row, dur1, dur2, composer = struct.unpack_from("<6i", data, base + k * 0x18)
        tracks.append({
            "index": k,
            "bgm_id": bgm_id,
            "page": page,
            "row": row,
            "duration_sec": dur1,
            "composer_id": composer,
        })
    return {
        "source": "main.nso",
        "table_addr": hex(base),
        "record_size": 0x18,
        "count": count,
        "title_bgm": {
            "fn": "0x6b2b0",
            "default_bgm_id": 0x41,
            "post_clear_bgm_id": 0x2a,
            "condition_fn": "0x6b1d0",
        },
        "unlock": {
            "bitmap_got": "0x631680",
            "bit_offset": 0xc80,
            "max_bgm_id": 0x207,
            "set_fn": "0x45ac0",
            "check_fn": "0x574f0",
            "note": "MPLY and Title screen call 0x45ac0(bgm_id), setting bit ((bgm_id + 0xc80) & 7) in bitmap[(bgm_id + 0xc80) >> 3].",
        },
        "tracks": tracks,
    }


def _read_widgets(data, start, count):
    out = []
    for k in range(count):
        a = start + k * 0x30
        w_id, w_type, w_flags, pad, w_w, w_h = struct.unpack_from("<IIIIHH", data, a)
        fx, fy, fscale = struct.unpack_from("<fff", data, a + 0x14)
        ptr = struct.unpack_from("<Q", data, a + 0x20)[0]
        out.append({
            "id": w_id,
            "type": w_type,
            "flags": w_flags,
            "w": w_w,
            "h": w_h,
            "x": round(fx, 4),
            "y": round(fy, 4),
            "scale": round(fscale, 4),
            "desc_ptr": hex(ptr) if ptr else None,
        })
    return out


def extract_layout(img):
    """UI widget layout tables, title swap table, post-ending RDST condition, system save layout, and archive chapters."""
    data = img.img

    # Persistent word indices in system save (0x458300, -1 terminated, referenced by *0x631678 at 0x2f388)
    p_persist = img.u64(0x631678)
    persist_words = []
    for k in range(256):
        v = img.i32(p_persist + k * 4)
        if v < 0:
            break
        persist_words.append(v)

    # Title sprite swap tables (0x4592f0 post-clear vs 0x4593f8 default)
    def read_title_parts(base):
        entries = []
        for k in range(0, 0xf0, 0x18):
            slot = struct.unpack_from("<I", data, base + k + 4)[0]
            part_idx = struct.unpack_from("<h", data, base + k + 16)[0]
            entries.append({"slot": hex(slot), "part_index": part_idx})
        return entries

    # Archive chapters from web/assets/scripts/raw/archive.json (if available)
    archive_chapters = []
    arch_path = os.path.join(ROOT, "web", "assets", "scripts", "raw", "archive.json")
    if os.path.exists(arch_path):
        ops = json.load(open(arch_path, encoding="utf-8")).get("ops", [])
        for i, op in enumerate(ops):
            if op[0] == "IF" and isinstance(op[1], list) and op[1][0] == "==" and op[1][1] == ["$var", 1, 8]:
                var8_val = op[1][2]
                chapter_num = None
                script_name = None
                for j in range(i + 1, min(len(ops), i + 7)):
                    if ops[j][0] == "WKST" and ops[j][1:3] == [0, 26]:
                        chapter_num = ops[j][4]
                    elif ops[j][0] == "JPSC":
                        script_name = ops[j][1].lower()
                archive_chapters.append({"var8": var8_val, "chapter": chapter_num, "script": script_name})

    return {
        "source": "main.nso",
        "widget_tables": {
            "title_buttons": {"addr": "0x459500", "widgets": _read_widgets(data, 0x459500, 12)},
            "archive_buttons": {"addr": "0x2e9238", "widgets": _read_widgets(data, 0x2e9238, 27)},
            "cg_tabs_and_sound": {"addr": "0x3b2440", "widgets": _read_widgets(data, 0x3b2440, 29)},
            "cg_grid_5x4": {"addr": "0x3cbff8", "widgets": _read_widgets(data, 0x3cbff8, 20)},
        },
        "title_screen": {
            "post_clear_check_fn": "0x6b1d0",
            "post_clear_rdst_ids": [65, 72, 73, 128, 129, 130, 131, 132, 133, 134, 206],
            "post_clear_scripts": [
                "7_ex", "8_ex", "8dot5", "d_9", "nz1", "nz2", "nz3", "nz4", "nz5", "nz6", "wik_fin"
            ],
            "bgm_fn": "0x6b2b0",
            "bgm_default": 65,
            "bgm_post_clear": 42,
            "sprite_swap_fn": "0x6b280",
            "default_parts_addr": "0x4593f8",
            "post_clear_parts_addr": "0x4592f0",
            "default_parts": read_title_parts(0x4593f8),
            "post_clear_parts": read_title_parts(0x4592f0),
        },
        "system_save": {
            "buffer_got": "0x631670",
            "total_size": 0x1758,
            "load_fn": "0x8f910",
            "merge_fn": "0x2f37c",
            "config_offset": 0x004,
            "config_size": 0x140,
            "config_got": "0x631358",
            "flags_offset": 0x144,
            "flags_size": 0x294,
            "flags_got": "0x6313d8",
            "persistent_word_table_addr": hex(p_persist),
            "persistent_word_indices": persist_words,
            "known_flag_offsets": {
                "0x12": "current_teatime_or_chapter_u16 (0x744e0, 0x74578, 0x74d64)",
                "0x14": "title_or_save_state_u16 (0x6b734)",
                "0x34": "teatime_unlock_bitmask_u16 (bits 1, 8, 9 set by TTCT 0x73f10)",
                "0x104..0x123": "rdst_256bit_bitmap (16 u16 words, words 130..145, set by RDST 0x6ecd0, read by 0x6ed50)",
            },
            "cg_bgm_bitmap_got": "0x631680",
        },
        "archive_chapters": archive_chapters,
    }


def extract_xcommands(img):
    """Document every QUIET opcode + S12f/S130/S131 with main.nso addresses and raw script counts."""
    raw_dir = os.path.join(ROOT, "web", "assets", "scripts", "raw")
    counts = collections.Counter()
    arg_lens = collections.defaultdict(collections.Counter)
    sample_files = collections.defaultdict(list)
    if os.path.isdir(raw_dir):
        for f in sorted(glob.glob(os.path.join(raw_dir, "*.json"))):
            fn = os.path.basename(f)[:-5]
            ops = json.load(open(f, encoding="utf-8")).get("ops", [])
            for op in ops:
                name = op[0]
                counts[name] += 1
                arg_lens[name][len(op) - 1] += 1
                if len(sample_files[name]) < 5 and fn not in sample_files[name]:
                    sample_files[name].append(fn)

    defs = [
        # Named QUIET commands
        ("CHPT", "0x10e", "ATSV/CHPT", "0x583c8", "chapter", "Marks chapter boundary (args: 1, 2, or 8); triggers auto-save/chapter state in native engine.", "record_chapter"),
        ("RDST", "0x128", "RDST", "0x57b30 -> 0x6ecd0", "unlock", "Marks scene ID (0..255) as read in system save 256-bit bitmap (*0x6313d8 + 0x104). All 11 ending/extra IDs unlock post-clear title.", "record_rdst"),
        ("SELC", "0x161", "SELD/SEWI", "0x5f320 / 0x5f398", "choice", "Choice window configuration before SELS (count, style, layout, flags).", "noop"),
        ("STCM", "0x244", "STCM/STCL", "0x5a780 -> 0x42760", "layer", "Layer camera/clip movement (3 uses in 8dot5/nz4, always paired with STGS).", "noop"),
        # System / flow / unlock X-commands
        ("X111", "0x111", "WTTM/TOMW", "0x58570 / 0x5ee40", "timing", "Extended timed wait with skip-window (nz6 only: 60000ms, 5000ms).", "noop"),
        ("X112", "0x112", "VCWT", "0x583b8", "voice", "Wait for current voice playback to finish (18 uses across chapters).", "noop"),
        ("X118", "0x118", "KWRS", "0x57a74", "wik", "Resets WIK keyword/mystery state counter (*0x6317d0 = 0) between WIK scenes (8 uses, all wik_*).", "noop"),
        ("X120", "0x120", "XSOF", "0x588c8", "staffroll", "Disables skip/auto mode for staffroll/credits (clears *0x631450 and *0x631488; d_8, staffroll, wik_fin).", "noop"),
        ("X121", "0x121", "XRSM", "0x588a0", "staffroll", "Restores normal input/skip state after staffroll/credits (d_8, staffroll, wik_fin).", "noop"),
        ("X122", "0x122", "XSKR", "0x57ddc", "staffroll", "Sets staffroll skip target (rdst_id, target_addr); (-1, -1) disables it. Allows skipping credits if rdst_id is already read.", "noop"),
        ("X138", "0x138", "ATSV", "0x583c8", "unlock", "Chapter/route clear mark & auto-save trigger (1..14 main chapters, 18..24 nz1..nz6/sp1, 25=1dot5, 26=8dot5; 35 uses).", "record_chapter_clear"),
        ("X13c", "0x13c", "TTCT", "0x57c6c -> 0x73e50", "teatime", "Tea Time chapter display & unlock (1..13 in teatime1..c). Sets bit (1<<n) in system save +0x34 for n in {1,8,9}; clears skip/auto.", "record_teatime"),
        ("X14b", "0x14b", "VCLR", "0x589f4", "voice", "Clears voice/backlog pending state (16 uses).", "noop"),
        ("X154", "0x154", "WNTY", "0x57d90 -> 0x1abc0", "window", "Sets text window style/type (0=teatime/special, 1=standard ADV; writes [0x647478] and [state+0x63e]).", "noop"),
        ("X158", "0x158", "ATST", "0x576bc", "system", "Auto-save / system state guard at top of archive, start_script, teatime1..c, test_script (always arg=1).", "noop"),
        ("X164", "0x164", "SELD", "0x5f320", "choice", "WIK-specific choice layout config before SELS (2 uses: wik_select_v, wik_select_y).", "noop"),
        # Graphics / CG / layer X-commands
        ("X220", "0x220", "SPRC", "0x5a984 -> 0x905e0", "graphics", "Stages multi-tile/blurred sprite pre-render cache (layer, image, bx1, by1, bx2, by2; 32 uses).", "noop"),
        ("X221", "0x221", "SPRD", "0x5a9d0", "graphics", "Clears/releases sprite pre-render cache (38 uses, paired with X220/X222).", "noop"),
        ("X222", "0x222", "SPFC", "0x5ad50", "graphics", "Stages sprite/CG composite effect layer (8 args: layer, image, 6 params; 84 uses).", "noop"),
        ("X223", "0x223", "SPRD", "0x5a9d0", "graphics", "Releases single composite effect cache (1 use: 9_0).", "noop"),
        ("X228", "0x228", "STCG", "0x5a718 -> 0x45010", "unlock", "Explicitly unlocks a CG image in CGmode seen bitmap (*0x631680) without displaying it (img0242, img1333, img0299).", "record_cg"),
        ("X258", "0x258", "SHAF", "0x5a858 -> 0x108a0", "graphics", "Layer shader/afterimage/blur effect mode (layer, mode, param; 54 uses).", "noop"),
        ("X259", "0x259", "SOXY", "0x5acfc", "graphics", "Layer offset/parallax/scroll parameters (7 args: layer, x, y, ...; 182 uses).", "noop"),
        ("X25b", "0x25b", "STTR", "0x5aeec", "graphics", "Layer transition/alpha ramp (4 args: layer, src, dst, time; 26 uses).", "noop"),
        ("X274", "0x274", "SHAK", "0x585f0 -> 0x40660", "graphics", "Stops/resets layer shake/effect (1 use: nz3, layer 18).", "noop"),
        ("X279", "0x279", "SPMA", "0x59fb8 -> 0x729e0", "motion", "Preloads/prepares motion track on layer immediately before STMA (layer, track_id; 19 uses).", "noop"),
        ("X27a", "0x27a", "SGMA", "0x5a844 -> 0x733b0", "motion", "Global motion/camera sync step (3 uses, all wik_z_3 with arg=1).", "noop"),
        # Mahoyo-specific 0x3xx commands
        ("X300", "0x300", "STSS/STSW", "0x5a970 / 0x59a74", "graphics", "Special battle/particle screen effect sync (29 uses, only 5b_14 & 5b_15, always arg=0).", "noop"),
        ("X340", "0x340", "SHAK/SE-sync", "0x585f0", "graphics", "Screen/layer impact shake or flash synchronized with SEPL (5 args; 87 uses).", "noop"),
        ("X341", "0x341", "CHJC", "0x58a14", "system", "Scene/chapter entry reset (always arg=0, immediately before CHPT in 193 scripts).", "noop"),
        ("X380", "0x380", "FLOP", "0x5934c -> 0x6ea90", "effect", "Full-screen particle/petal/snow emitter start (7 args: layer, type, count, x, y, scale, speed; 21 uses).", "noop"),
        ("X381", "0x381", "FLSP/FCSP", "0x58758 / 0x5931c", "effect", "Updates/stops full-screen particle emitter (3 args: layer, type, param; 12 uses).", "noop"),
        ("X390", "0x390", "FLNT", "0x57ffc -> 0x6ea20", "effect", "Initializes special WIK visual effect (1 use: wik_g_a).", "noop"),
        ("X391", "0x391", "FCLN", "0x58620 -> 0x6eba0", "effect", "Steps special WIK visual effect (2 uses: wik_g_a, args 5 and 10).", "noop"),
        ("X392", "0x392", "FCCL", "0x59334 -> 0x6ec80", "effect", "Clears special WIK visual effect (1 use: wik_g_a).", "noop"),
        ("X3a0", "0x3a0", "TOMP", "0x581c0", "effect", "Special WIK minigame/visual overlay start (5 args: 421, 200, 1800, 80, 80; 1 use: wik_q_a).", "noop"),
        ("X3a1", "0x3a1", "TOMW", "0x5ee40", "effect", "Ends special WIK overlay (1 use: wik_q_a).", "noop"),
    ]

    commands = {}
    for name, op_hex, sw_cmd, addr, cat, effect, vm_act in defs:
        commands[name] = {
            "opcode": op_hex,
            "switch_cmd": sw_cmd,
            "nso_addr": addr,
            "category": cat,
            "script_count": counts.get(name, 0),
            "arg_lengths": dict(arg_lens.get(name, {})),
            "sample_files": sample_files.get(name, []),
            "effect": effect,
            "vm_action": vm_act,
        }

    engine_functions = {
        "S12f": {
            "opcode": "0x12f",
            "switch_cmd": "IFLA / platform credits variant",
            "nso_addr": "0x5789c -> 0x10010",
            "uses": 1,
            "files": ["wik_fin"],
            "returns": "0 for Japanese/original credits (img7020/img7021), non-zero for localized/alternate credits (img7120/img7121). In Switch main.nso, IFLA calls 0x10010 which reads [config+0x24] (0=ja, 1=en, 2=zh-s, 3=zh-t).",
        },
        "S130": {
            "opcode": "0x130",
            "switch_cmd": "IFSC",
            "nso_addr": "0x58e18 -> 0x295a0",
            "uses": 6,
            "files": ["c_5", "c_7", "c_8", "c_9"],
            "returns": "Returns 0 in Switch main.nso (0x295a0 is `mov w0, wzr; ret`). In PC scripts, guards ambient SEPL loops when jumping directly into c_5/c_7/c_8/c_9 (1 = entered via scene/chapter jump where previous scene's loop isn't playing, 0 = normal sequential flow).",
        },
        "S131": {
            "opcode": "0x131",
            "switch_cmd": "IFP4",
            "nso_addr": "0x58ce0",
            "uses": 39,
            "files": ["1_1", "1_3", "4_1", "4_2", "5a_3", "5a_4", "5a_8", "5b_5", "5b_15", "6_2", "7_1", "8_6", "a_3", "a_4", "c_3", "c_6", "c_10", "d_6", "wik_*"],
            "returns": "Platform/remaster visual-tuning selector (0 = Switch/standard, 1 = PS4/high-res variant: e.g. 1_1 opening img1936 alpha 192/zoom 140 vs alpha 200/zoom 160). Returning 0 selects the Switch baseline.",
        },
    }

    return {
        "source": "main.nso",
        "main_dispatcher_addr": "0x57530",
        "aux_dispatcher_addr": "0x4ff1c",
        "commands": commands,
        "engine_functions": engine_functions,
    }


def main():
    img = nso.Image()
    write_json("cg_table.json", extract_cg_table(img))
    write_json("music_table.json", extract_music_table(img))
    write_json("layout.json", extract_layout(img))
    write_json("xcommands.json", extract_xcommands(img))


if __name__ == "__main__":
    main()

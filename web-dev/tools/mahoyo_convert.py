#!/usr/bin/env python3
"""mahoyo_convert.py [--jobs N] [img] [pt_img] [bgm] [se] [voice] [movie] [pack]:
Converts all Mahoyo PC assets into compact AVIF / Ogg Opus / AV1 under web/assets/.
Resumable: skips any output file that already exists."""
import glob
import hashlib
import io
import json
import multiprocessing as mp
import os
import struct
import sys
import time
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

OUT = os.path.normpath(os.path.join(HERE, "../../web/assets"))
CACHE_AUDIO = os.path.normpath(os.path.join(HERE, "../.cache/audio"))


def read_hfa_index(hfa_path):
    entries = []
    with open(hfa_path, "rb") as f:
        f.read(12)
        count = struct.unpack("<I", f.read(4))[0]
        data_start = 16 + count * 128
        for _ in range(count):
            e = f.read(128)
            name = e[:96].split(b"\0")[0].decode("utf-8", "replace")
            off, sz = struct.unpack("<II", e[96:104])
            entries.append((name, data_start + off, sz))
    return entries


def build_hfa_lookup(game_dir):
    lookup = {}
    for path in sorted(glob.glob(os.path.join(game_dir, "data*.hfa"))):
        for name, abs_off, sz in read_hfa_index(path):
            stem = os.path.splitext(name)[0].lower()
            ext = os.path.splitext(name)[1].lower()
            lookup.setdefault(stem, (path, abs_off, sz, ext))
    return lookup


def convert_img_job(args):
    stem, hfa_path, abs_off, sz, ext, out_path = args
    try:
        from PIL import Image
        if os.path.exists(out_path):
            with Image.open(out_path) as im:
                return (stem, True, list(im.size), None)
        with open(hfa_path, "rb") as f:
            f.seek(abs_off)
            raw = f.read(sz)
        if ext == ".mzp":
            from mahoyo_tools.mzp import MzpImage
            im = Image.open(MzpImage(raw).img_write())
        elif ext == ".cbg":
            from mahoyo_tools.cbg import CompressedBG
            im = Image.open(CompressedBG(raw).img_write())
        else:
            im = Image.open(io.BytesIO(raw))
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA" if "transparency" in im.info or im.mode in ("LA", "PA", "P") else "RGB")
        size = list(im.size)
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        tmp = out_path + ".tmp"
        im.save(tmp, format="AVIF", quality=70, speed=8)
        os.replace(tmp, out_path)
        return (stem, True, size, None)
    except Exception as e:
        return (stem, False, None, repr(e)[:160])


def convert_hw_to_opus(args):
    stem, hfa_path, abs_off, sz, out_path, bitrate = args
    try:
        if os.path.exists(out_path) and os.path.getsize(out_path) > 0:
            return (stem, True, None)
        import av
        with open(hfa_path, "rb") as f:
            f.seek(abs_off)
            raw = f.read(sz)
        ogg_pos = raw.find(b"OggS")
        if ogg_pos < 0:
            return (stem, False, "No OggS header in .hw")
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        tmp = out_path + ".tmp"
        in_container = av.open(io.BytesIO(raw[ogg_pos:]))
        in_stream = in_container.streams.audio[0]
        layout = "mono" if in_stream.channels == 1 else "stereo"
        out_container = av.open(tmp, mode="w", format="ogg")
        out_stream = out_container.add_stream("libopus", rate=48000)
        out_stream.layout = layout
        out_stream.bit_rate = bitrate
        resampler = av.AudioResampler(format="s16", layout=layout, rate=48000)
        for frame in in_container.decode(in_stream):
            for rf in resampler.resample(frame):
                for pkt in out_stream.encode(rf):
                    out_container.mux(pkt)
        for rf in resampler.resample(None):
            for pkt in out_stream.encode(rf):
                out_container.mux(pkt)
        for pkt in out_stream.encode(None):
            out_container.mux(pkt)
        out_container.close()
        in_container.close()
        os.replace(tmp, out_path)
        return (stem, True, None)
    except Exception as e:
        return (stem, False, repr(e)[:160])


def convert_movie_to_av1(hfa_path, abs_off, sz, out_path):
    if os.path.exists(out_path) and os.path.getsize(out_path) > 0:
        print(f"  movie exists: {out_path}")
        return True
    import av
    print(f"  encoding AV1 movie -> {out_path} ...", flush=True)
    t0 = time.time()
    with open(hfa_path, "rb") as f:
        f.seek(abs_off)
        raw = f.read(sz)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    tmp = out_path + ".tmp.mp4"
    in_c = av.open(io.BytesIO(raw))
    in_v = in_c.streams.video[0]
    in_a = in_c.streams.audio[0] if in_c.streams.audio else None

    out_c = av.open(tmp, mode="w", format="mp4")
    out_v = out_c.add_stream("libsvtav1", rate=in_v.average_rate or 30)
    out_v.width = in_v.width
    out_v.height = in_v.height
    out_v.pix_fmt = "yuv420p"
    out_v.options = {"crf": "28", "preset": "8"}

    out_a = None
    if in_a:
        out_a = out_c.add_stream("aac", rate=in_a.rate or 48000)
        out_a.layout = "stereo" if in_a.channels >= 2 else "mono"
        out_a.bit_rate = 128000

    for packet in in_c.demux([s for s in (in_v, in_a) if s]):
        if packet.dts is None:
            continue
        if packet.stream == in_v:
            for frame in packet.decode():
                for opkt in out_v.encode(frame):
                    out_c.mux(opkt)
        elif in_a and packet.stream == in_a:
            for frame in packet.decode():
                for opkt in out_a.encode(frame):
                    out_c.mux(opkt)

    for opkt in out_v.encode(None):
        out_c.mux(opkt)
    if out_a:
        for opkt in out_a.encode(None):
            out_c.mux(opkt)
    out_c.close()
    in_c.close()
    os.replace(tmp, out_path)
    mb = os.path.getsize(out_path) / (1024 * 1024)
    print(f"  done movie {os.path.basename(out_path)}: {mb:.1f} MB in {time.time()-t0:.1f}s", flush=True)
    return True


def convert_pt_images(needed):
    pt_zip = needed.get("pt_zip")
    if not pt_zip or not os.path.exists(pt_zip):
        return []
    from PIL import Image
    pt_dir = os.path.join(OUT, "pt", "img")
    os.makedirs(pt_dir, exist_ok=True)
    owned = ["text.json"]
    with zipfile.ZipFile(pt_zip) as z:
        for item in needed.get("pt_images", []):
            stem = item["stem"]
            out_path = os.path.join(pt_dir, f"{stem}.avif")
            if not os.path.exists(out_path):
                with z.open(item["member"]) as mf:
                    im = Image.open(mf)
                    if im.mode not in ("RGB", "RGBA"):
                        im = im.convert("RGBA")
                    tmp = out_path + ".tmp"
                    im.save(tmp, format="AVIF", quality=75, speed=8)
                    os.replace(tmp, out_path)
            owned.append(f"img/{stem}.avif")
    with open(os.path.join(OUT, "pt", "index.json"), "w", encoding="utf-8") as f:
        json.dump(sorted(set(owned)), f, separators=(",", ":"))
    print(f"PT-BR overlay images ready: {len(owned)-1} files -> web/assets/pt/img/", flush=True)
    return owned


def build_audio_packs():
    """Packs all voices, SE, and UI SE from CACHE_AUDIO into ~1.5 MB packs in web/assets/pack/."""
    pack_dir = os.path.join(OUT, "pack")
    os.makedirs(pack_dir, exist_ok=True)
    items = []
    for folder in ("ui", "se", "voice"):
        d = os.path.join(CACHE_AUDIO, folder)
        if not os.path.isdir(d):
            continue
        for fn in sorted(os.listdir(d)):
            if fn.endswith(".ogg"):
                items.append((f"{folder}/{fn}", os.path.join(d, fn)))

    TARGET = 1500 * 1024
    packs = []
    entries = {}
    cur = bytearray()
    cur_list = []

    def flush():
        nonlocal cur, cur_list
        if not cur_list:
            return
        h = hashlib.sha256(cur).hexdigest()[:12]
        pname = f"p{len(packs):03d}_{h}.pack"
        ppath = os.path.join(pack_dir, pname)
        if not os.path.exists(ppath):
            with open(ppath, "wb") as f:
                f.write(cur)
        pidx = len(packs)
        packs.append(pname)
        for key, off, sz in cur_list:
            entries[key] = [pidx, off, sz]
        cur = bytearray()
        cur_list = []

    for key, fpath in items:
        data = open(fpath, "rb").read()
        if cur and len(cur) + len(data) > TARGET:
            flush()
        off = len(cur)
        cur.extend(data)
        cur_list.append((key, off, len(data)))
    flush()

    with open(os.path.join(pack_dir, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"packs": packs, "files": entries}, f, separators=(",", ":"))
    print(f"Packed {len(entries)} audio files into {len(packs)} packs -> web/assets/pack/", flush=True)


def main():
    args = sys.argv[1:]
    jobs_n = max(1, min(10, (os.cpu_count() or 4) - 2))
    if "--jobs" in args:
        i = args.index("--jobs")
        jobs_n = int(args[i + 1])
        del args[i : i + 2]
    kinds = set(args) or {"img", "pt_img", "bgm", "se", "voice", "movie", "pack"}

    needed = json.load(open(os.path.join(OUT, "needed.json"), encoding="utf-8"))
    lookup = build_hfa_lookup(needed["game_dir"])

    if "pt_img" in kinds:
        convert_pt_images(needed)

    if "img" in kinds:
        jobs = []
        for stem in needed["images"]:
            if stem not in lookup:
                continue
            hfa_path, abs_off, sz, ext = lookup[stem]
            out_path = os.path.join(OUT, "img", f"{stem}.avif")
            jobs.append((stem, hfa_path, abs_off, sz, ext, out_path))
        print(f"Converting {len(jobs)} images with {jobs_n} workers...", flush=True)
        t0 = time.time()
        sizes = {}
        fails = 0
        with mp.Pool(jobs_n) as pool:
            for k, (stem, ok, size, err) in enumerate(pool.imap_unordered(convert_img_job, jobs, chunksize=8), 1):
                if ok:
                    sizes[stem] = size
                else:
                    fails += 1
                    print(f"  IMG FAIL {stem}: {err}", flush=True)
                if k % 500 == 0 or k == len(jobs):
                    print(f"  img {k}/{len(jobs)} ({time.time()-t0:.1f}s, fails={fails})", flush=True)
        with open(os.path.join(OUT, "images.json"), "w", encoding="utf-8") as f:
            json.dump(sizes, f, separators=(",", ":"))

    if "bgm" in kinds:
        jobs = []
        for stem in needed["bgm"]:
            if stem in lookup:
                hfa_path, abs_off, sz, _ = lookup[stem]
                jobs.append((stem, hfa_path, abs_off, sz, os.path.join(OUT, "bgm", f"{stem}.ogg"), 96000))
        print(f"Converting {len(jobs)} BGMs to Opus...", flush=True)
        t0 = time.time()
        with mp.Pool(jobs_n) as pool:
            fails = sum(1 for _, ok, _ in pool.imap_unordered(convert_hw_to_opus, jobs, chunksize=2) if not ok)
        print(f"  bgm done ({time.time()-t0:.1f}s, fails={fails})", flush=True)

    if "se" in kinds:
        jobs = []
        for stem in needed["ui_se"]:
            if stem in lookup:
                hfa_path, abs_off, sz, _ = lookup[stem]
                jobs.append((stem, hfa_path, abs_off, sz, os.path.join(CACHE_AUDIO, "ui", f"{stem}.ogg"), 48000))
        for stem in needed["se"]:
            if stem in lookup:
                hfa_path, abs_off, sz, _ = lookup[stem]
                jobs.append((stem, hfa_path, abs_off, sz, os.path.join(CACHE_AUDIO, "se", f"{stem}.ogg"), 48000))
        print(f"Converting {len(jobs)} SE/UI sounds to Opus...", flush=True)
        t0 = time.time()
        with mp.Pool(jobs_n) as pool:
            fails = sum(1 for _, ok, _ in pool.imap_unordered(convert_hw_to_opus, jobs, chunksize=8) if not ok)
        print(f"  se done ({time.time()-t0:.1f}s, fails={fails})", flush=True)

    if "voice" in kinds:
        jobs = []
        for stem in needed["voices"]:
            if stem in lookup:
                hfa_path, abs_off, sz, _ = lookup[stem]
                jobs.append((stem, hfa_path, abs_off, sz, os.path.join(CACHE_AUDIO, "voice", f"{stem}.ogg"), 32000))
        print(f"Converting {len(jobs)} voices to Opus...", flush=True)
        t0 = time.time()
        fails = 0
        with mp.Pool(jobs_n) as pool:
            for k, (stem, ok, err) in enumerate(pool.imap_unordered(convert_hw_to_opus, jobs, chunksize=16), 1):
                if not ok:
                    fails += 1
                if k % 1000 == 0 or k == len(jobs):
                    print(f"  voice {k}/{len(jobs)} ({time.time()-t0:.1f}s, fails={fails})", flush=True)

    if "pack" in kinds:
        build_audio_packs()

    if "movie" in kinds:
        ja_owned = ["text.json"]
        for mname, out_rel in [
            ("logo", "movie/logo.mp4"),
            ("opening_en", "movie/opening.mp4"),
            ("opening_ja", "ja/movie/opening.mp4"),
        ]:
            if mname in lookup:
                hfa_path, abs_off, sz, _ = lookup[mname]
                convert_movie_to_av1(hfa_path, abs_off, sz, os.path.join(OUT, out_rel))
                if out_rel.startswith("ja/"):
                    ja_owned.append("movie/opening.mp4")
        with open(os.path.join(OUT, "ja", "index.json"), "w", encoding="utf-8") as f:
            json.dump(sorted(set(ja_owned)), f, separators=(",", ":"))

    print("ALL CONVERSIONS COMPLETE!", flush=True)


if __name__ == "__main__":
    main()

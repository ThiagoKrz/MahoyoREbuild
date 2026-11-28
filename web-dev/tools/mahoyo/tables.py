"""tables.py: the engine tables the port needs, read from the game's own executables.

From the PC executable (WoH.exe, whose code is encrypted by Steam's DRM but whose data is not):
  pictures()  every picture the engine knows: name -> (width, height, pivot x, pivot y): the size in screen pixels at zoom 1000 and the
              pivot in 640 x 362 units (3 and 1080 / 362 px each) from the top left, and flags: 0x2000000 marks a picture holding its four
              languages one under the other (Japanese, English, Chinese simplified, traditional), each in whole rows of tiles. The records are
              72 bytes: a pointer to the name, 16 bytes the engine fills in, -1 x 2, 0, the size in 640 x 362 units
              (u16 x 2), the size in pixels (u16 x 2), the pivot in 640 x 362 units (u32 x 2; always the centre), flags.
              A stored MZP is the picture from its top left; it can be shorter than this size (empty tiles at the right
              or bottom are not stored) or longer (tile padding), so the size here is the picture's.
  faces()     a sprite expression -> its body: the expression's MZP holds only the tiles that differ, drawn over the
              body `<pose>_00_b` from the top left. Records of the same layout with two name pointers (body, face).

From the Switch executable (main of the 1.0.2 update; its code is not encrypted):
  motions()   STMA's motion tracks, in the layout the Tsukihime port reads (web/app/js/animation.js): track n
              (1-based, n = STMA's second argument) is keyframes [END[n-2], END[n-1]) of 64 bytes each, lasting
              DURATION[n-1] ms. A keyframe: time u32, ease, mode, x, y, alpha, pivot x, pivot y (s16), rotation (s32,
              -100001 = hold), then s16: zoom x, zoom y, panel x, y, width, height, frame style, edge width, blend,
              colour preset, red, green, blue, blur x, blur y, brightness, contrast, film grain, depth.
  presets()   STEC's 83 colour presets, 20 floats each (-9 = not set): gamma / black / white per channel, a mode
              (1 grayscale, 2 silhouette in the layer's colour, 3 white silhouette) and two colour layers.
"""
import hashlib
import struct

import numpy as np

PE_BASE = 0x140000000


class Pe:
    def __init__(self, path):
        self.d = open(path, "rb").read()
        d = self.d
        pe = struct.unpack_from("<I", d, 0x3C)[0]
        n = struct.unpack_from("<H", d, pe + 6)[0]
        opt = struct.unpack_from("<H", d, pe + 20)[0]
        self.secs = []
        for i in range(n):
            s = pe + 24 + opt + i * 40
            name = d[s:s + 8].rstrip(b"\0").decode()
            vs, va, rs, ra = struct.unpack_from("<IIII", d, s + 8)
            self.secs.append((name, va, max(vs, rs), ra, rs))

    def v2f(self, va):
        r = va - PE_BASE
        for _, sva, vs, ra, rs in self.secs:
            if sva <= r < sva + min(vs, rs):
                return ra + r - sva
        return None

    def f2v(self, off):
        for _, sva, vs, ra, rs in self.secs:
            if ra <= off < ra + rs:
                return PE_BASE + sva + off - ra
        return None

    def cstr(self, va):
        if not PE_BASE < va < PE_BASE + 0x10000000:
            return None
        o = self.v2f(va)
        if o is None:
            return None
        e = self.d.find(b"\0", o, o + 200)
        if e < 0:
            return None
        try:
            return self.d[o:e].decode("ascii")
        except UnicodeDecodeError:
            return None


def _mzp_name(pe, off):
    s = pe.cstr(struct.unpack_from("<Q", pe.d, off)[0])
    return s[:-4].lower() if s and s.upper().endswith(".MZP") else None


def pictures(exe):
    pe = Pe(exe)
    d = pe.d
    at = d.find(b"BLACK.mzp\0")
    assert at >= 0, "picture table: BLACK.mzp not found"
    ptr = struct.pack("<Q", pe.f2v(at))
    q = d.find(ptr)
    assert q >= 0, "picture table: no pointer to BLACK.mzp"
    while _mzp_name(pe, q - 72):
        q -= 72
    out = {}
    while True:
        name = _mzp_name(pe, q)
        if not name:
            break
        uw, uh, w, h, px, py, flags = struct.unpack_from("<HHHHIII", d, q + 8 + 28)
        out.setdefault(name, (w, h, px, py, flags))
        q += 72
    assert len(out) > 7000, len(out)
    return out


def faces(exe):
    """expression -> body, from the records holding two picture names (body, face)."""
    pe = Pe(exe)
    d = pe.d
    out = {}
    lo, hi = next((ra, ra + rs) for name, _, _, ra, rs in pe.secs if name == ".data")
    a = np.frombuffer(d[lo:hi - (hi - lo) % 8], dtype="<u8")
    cand = np.where((a > PE_BASE) & (a < PE_BASE + 0x1000000))[0]
    cset = set(cand.tolist())
    for i in cand.tolist():
        if i + 1 not in cset:
            continue
        body = _mzp_name(pe, lo + i * 8)
        if not body or not body.endswith("_b"):
            continue
        face = _mzp_name(pe, lo + i * 8 + 8)
        if face and not face.endswith("_b"):
            out[face] = body
    assert len(out) > 1000, len(out)
    return out


def switch_main(nso_path):
    """The Switch main NSO, its segments laid out in memory."""
    import lz4.block
    d = open(nso_path, "rb").read()
    assert d[:4] == b"NSO0"
    flags = struct.unpack_from("<I", d, 0xC)[0]
    segs = []
    for i in range(3):
        foff, moff, size, _ = struct.unpack_from("<IIII", d, 0x10 + i * 16)
        csize = struct.unpack_from("<I", d, 0x60 + i * 4)[0]
        segs.append((foff, moff, size, csize))
    img = bytearray(max(m + s for _, m, s, _ in segs))
    for i, (foff, moff, size, csize) in enumerate(segs):
        raw = d[foff:foff + csize]
        img[moff:moff + size] = lz4.block.decompress(raw, uncompressed_size=size) if flags & (1 << i) else raw
    return bytes(img)


HOLD, ROT_HOLD = -32767, -100001
# The order animation.js reads a frame in: native fields 0-5, 8-10, 22, 23, then EXTRA (27, 17, 18, 11-16, 19-21, 24, 25, 6, 7, 26).
BASE = (0, 1, 2, 3, 4, 5, 8, 9, 10, 22, 23)
EXTRA = (27, 17, 18, 11, 12, 13, 14, 15, 16, 19, 20, 21, 24, 25, 6, 7, 26)


def _field(img, p, k):
    if k == 0:
        return struct.unpack_from("<I", img, p)[0]
    if k == 8:
        return struct.unpack_from("<i", img, p + 0x14)[0]
    return struct.unpack_from("<h", img, p + (4 + 2 * (k - 1) if k <= 7 else 0x18 + 2 * (k - 9)))[0]


def _ends_array(img):
    """The track end-index array: the longest run of non-decreasing u32 with small steps."""
    a = np.frombuffer(img[:len(img) // 4 * 4], dtype="<u4").astype(np.int64)
    diff = np.diff(a)
    ok = (diff >= 0) & (diff <= 2000)
    bad = np.where(~ok)[0]
    starts = np.concatenate(([0], bad + 1))
    ends = np.concatenate((bad, [len(ok)]))
    k = int(np.argmax(ends - starts))
    s, n = int(starts[k]), int(ends[k] - starts[k] + 1)
    assert n > 5000, n
    return s * 4, a[s:s + n]


# The write flags animation.js reads ([low, high], the engine's 64-bit mask): set for the fields a track gives somewhere (a value that is not
# a hold), so a track writes only those. Native field -> its bits.
FIELD_BITS = {3: (0x40880, 0), 4: (0x5100000, 0), 5: (0x4000, 0), 6: (0x10002, 0), 7: (0x20004, 0), 8: (0x88000, 0), 9: (0x80200000, 0),
              10: (0x400000, 1), 11: (0x10000080, 0), 13: (0x10000080, 0), 12: (0x4000400, 0), 14: (0x4000400, 0), 15: (0x10, 0), 16: (0x20, 0),
              17: (0x2000000, 0), 18: (0x200, 0), 19: (0, 2), 20: (0, 2), 21: (0, 2), 22: (0x20000000, 0), 23: (0x40000000, 0), 24: (0x40, 0),
              25: (0x100, 0), 26: (0x1000, 0), 27: (1, 0)}


def _flags(img, base, start, end):
    lo = hi = 0
    for i in range(start, end):
        p = base + i * 64
        for f, (a, b) in FIELD_BITS.items():
            v = _field(img, p, f)
            if v != (ROT_HOLD if f == 8 else HOLD):
                lo |= a
                hi |= b
    return [lo - (1 << 32) if lo & 0x80000000 else lo, hi]


def motions(img):
    at, ends = _ends_array(img)
    n = len(ends)
    durations = np.frombuffer(img[at - 4 * n:at], dtype="<u4")
    total = int(ends[-1])
    # the keyframes: the base where every track's first key has time 0 (search the area dense with holds)
    hold = struct.pack("<h", HOLD)
    first = img.find(hold * 4)
    base = None
    for cand in range(first - 0x40000, first + 0x40000, 4):
        if cand < 0:
            continue
        good = True
        for t in (1, 2, 3, n // 3, n // 2, n - 1):
            s = int(ends[t - 2]) if t >= 2 else 0
            if struct.unpack_from("<I", img, cand + s * 64)[0] != 0:
                good = False
                break
            if s and struct.unpack_from("<I", img, cand + (s - 1) * 64)[0] == 0 and t > 3:
                pass
        if good and all(struct.unpack_from("<I", img, cand + (int(ends[t - 2]) if t >= 2 else 0) * 64)[0] == 0 for t in range(1, n + 1)):
            base = cand
            break
    assert base is not None, "motion keyframes not found"
    tracks = {}
    start = 0
    for t in range(1, n + 1):
        end = int(ends[t - 1])
        frames = []
        for i in range(start, end):
            p = base + i * 64
            extra = [_field(img, p, k) for k in EXTRA]
            while extra and extra[-1] == HOLD:
                extra.pop()
            frames.append([_field(img, p, k) for k in BASE] + extra)
        tracks[t] = {"duration": int(durations[t - 1]), "loop": 0, "flags": _flags(img, base, start, end), "frames": frames}
        start = end
    return {"version": 2, "extra": list(EXTRA), "tracks": tracks, "keyframes": total}


def presets(img):
    m9 = struct.pack("<f", -9.0)
    i = 0
    while True:
        i = img.find(m9 * 9, i)
        assert i >= 0, "colour presets not found"
        f0 = struct.unpack_from("<20f", img, i)
        f1 = struct.unpack_from("<20f", img, i + 80)
        if f0[9] == 0 and f1[9] == 2 and f0[:9] == (-9.0,) * 9:
            break
        i += 4
    out = []
    for k in range(83):
        f = struct.unpack_from("<20f", img, i + k * 80)
        val = lambda j: None if f[j] == -9.0 else round(f[j], 6)
        p = {}
        for name, j in (("gamma", 0), ("black", 1), ("white", 2)):
            v = [val(j), val(j + 3), val(j + 6)]
            if any(x is not None for x in v):
                p[name] = v
        if val(9):
            p["mode"] = int(f[9])
        for name, j in (("layer1", 10), ("layer2", 15)):
            if f[j + 4] >= 1:
                p[name] = [max(0, int(f[j + m])) for m in range(4)] + [int(f[j + 4])]
        out.append(p)
    return {"version": 1, "presets": out}


def volume_curve(img):
    """The mixer's 101-value volume curve (audio.js ca0: system.json volumeCurve): 0, 0.00144231, ... 1."""
    i = img.find(struct.pack("<f", 0.001442310051061213))
    assert i >= 4, "volume curve not found"
    v = struct.unpack_from("<101f", img, i - 4)
    assert v[0] == 0 and abs(v[100] - 1) < 1e-6, v[:3]
    return [round(x, 9) for x in v]


def sha256(b):
    return hashlib.sha256(b).hexdigest()

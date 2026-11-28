"""nso.py: the Switch main (web-dev/.cache/switch/main.nso) as a flat image at base 0, with its relocations applied, its
dynamic symbols, and an ARM64 disassembler over it (capstone).

The NSO's three segments (code, read-only data, data) are LZ4 blocks; tables.switch_main lays them out. The engine is a
position-independent executable: every pointer stored in its data is 0 in the file and filled in at load time from
.rela.dyn (R_AARCH64_RELATIVE: base + addend). Applying them with base 0 makes a stored pointer equal to the address
it points to in this image, which is what the dispatch tables need.
"""
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", ".."))
from mahoyo.tables import switch_main  # noqa: E402

# web-dev/.cache is not in git: a worktree uses the main checkout's
NSO = next((p for p in (os.path.join(HERE, "..", "..", "..", ".cache", "switch", "main.nso"),
                        r"D:\Tradução\MahoyoREbuild\web-dev\.cache\switch\main.nso") if os.path.exists(p)), None)

DT_NULL, DT_STRTAB, DT_SYMTAB, DT_RELA, DT_RELASZ, DT_JMPREL, DT_PLTRELSZ = 0, 5, 6, 7, 8, 23, 2
R_RELATIVE, R_GLOB_DAT, R_JUMP_SLOT, R_ABS64 = 1027, 1025, 1026, 257


class Image:
    def __init__(self, path=NSO):
        d = open(path, "rb").read()
        self.segs = []
        for i in range(3):
            foff, moff, size = struct.unpack_from("<III", d, 0x10 + i * 16)
            self.segs.append((moff, size))
        self.text, self.rodata, self.data = self.segs
        bss = struct.unpack_from("<I", d, 0x3C)[0]
        img = bytearray(switch_main(path))
        self.bss = (len(img), bss)
        img += bytes(bss + 0x1000)
        mod = struct.unpack_from("<I", img, 4)[0]
        dyn = mod + struct.unpack_from("<i", img, mod + 4)[0]
        tags = {}
        p = dyn
        while True:
            t, v = struct.unpack_from("<qQ", img, p)
            if t == DT_NULL:
                break
            tags.setdefault(t, v)
            p += 16
        self.tags = tags
        self.syms = {}     # address -> name (defined symbols)
        self.imports = {}  # got/slot address -> imported name
        symtab, strtab = tags.get(DT_SYMTAB), tags.get(DT_STRTAB)
        nsym = (strtab - symtab) // 24 if symtab and strtab and strtab > symtab else 0
        names = []
        for i in range(nsym):
            st_name, info, other, shndx, value, size = struct.unpack_from("<IBBHQQ", img, symtab + i * 24)
            e = img.index(b"\0", strtab + st_name)
            nm = img[strtab + st_name:e].decode("latin1")
            names.append(nm)
            if value and shndx:
                self.syms[value] = nm
        for start, size in ((tags.get(DT_RELA), tags.get(DT_RELASZ)), (tags.get(DT_JMPREL), tags.get(DT_PLTRELSZ))):
            if not start:
                continue
            for q in range(start, start + size, 24):
                off, info, add = struct.unpack_from("<QQq", img, q)
                typ, sym = info & 0xFFFFFFFF, info >> 32
                if typ == R_RELATIVE:
                    struct.pack_into("<Q", img, off, add)
                elif typ in (R_GLOB_DAT, R_JUMP_SLOT, R_ABS64) and sym < len(names):
                    self.imports[off] = names[sym]
        self.img = bytes(img)
        self._md = None

    def u32(self, a):
        return struct.unpack_from("<I", self.img, a)[0]

    def i32(self, a):
        return struct.unpack_from("<i", self.img, a)[0]

    def u64(self, a):
        return struct.unpack_from("<Q", self.img, a)[0]

    def cstr(self, a, enc="utf-8"):
        e = self.img.index(b"\0", a)
        return self.img[a:e].decode(enc, "replace")

    def in_text(self, a):
        return self.text[0] <= a < self.text[0] + self.text[1]

    @property
    def md(self):
        if self._md is None:
            import capstone
            self._md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
            self._md.detail = True
        return self._md

    def dis(self, a, n=64):
        """n instructions from address a."""
        return list(self.md.disasm(self.img[a:a + 4 * n], a))

    def func(self, a, limit=4000):
        """The instructions of the function at a, read linearly until a ret / b / br past every forward branch target
        seen so far (a heuristic good enough for the engine's handlers)."""
        out = []
        far = a
        for ins in self.md.disasm(self.img[a:a + 4 * limit], a):
            out.append(ins)
            m = ins.mnemonic
            if m in ("b", "cbz", "cbnz", "tbz", "tbnz") or m.startswith("b."):
                t = ins.operands[-1].imm
                if a <= t < a + 4 * limit:
                    far = max(far, t)
            if m in ("ret", "b", "br") and ins.address >= far:
                break
        return out

"""chs.py: decompiles a HuneX compiled script (HunexCompiledScriptVer1.00, decompressed) into the command list
the port runs.

The bytecode is the stack machine of BGI/Ethornell: a command's arguments are pushed last-first (the top of the stack
is the first argument), negative numbers are written 0 - n, and 0x80000000 is a blank argument ("keep what is there").
Each source line is one command (the 0x7f markers carry file and line). Control flow is only:
  - the entry dispatch at the top: push LABEL, 0xf7, pushoff T, jc 1 per label (0 = no label), then 0xf9 (not found)
  - if-blocks: <expr>, pushoff T, jc 0 (jump when the condition is false), and pushoff T, jmp
  - 0x1b at the very end.
Expressions are constants, 0xea (a variable's value) and the comparison / arithmetic opcodes.

Output: {"name", "ops": [[NAME, arg, ...], ...], "labels": {label: op index}}
  args: numbers, strings, null for blank; an expression is ["$var", scope, id] or [operator, a, b].
  flow ops: ["IF", expr, target] (go to target when expr is false), ["GOTO", target].
"""
import struct

KEEP = 0x80000000
TWO = {0x00, 0x01, 0x02, 0x03, 0x08, 0x09, 0x0A, 0x19, 0x3F}
BINOPS = {0x20: "+", 0x21: "-", 0x22: "*", 0x23: "/", 0x24: "%", 0x25: "&", 0x26: "|", 0x27: "^", 0x29: "<<", 0x2A: ">>",
          0x2B: ">>", 0x30: "==", 0x31: "!=", 0x32: "<=", 0x33: ">=", 0x34: "<", 0x35: ">", 0x38: "&&", 0x39: "||"}
FOLD = {"+": lambda a, b: a + b, "-": lambda a, b: a - b, "*": lambda a, b: a * b}
# Syscalls that give a value (used in conditions), with how many arguments they take; the rest take the whole stack.
RETURNS = {0x0EA: 2, 0x0F7: 1, 0x12F: 0, 0x130: 0, 0x131: 0}

# Syscall number -> command name. The names are the HuneX script language's (Tsukihime's text scripts use the same
# commands with the same arguments); the numbers are this engine's. Unnamed ones keep their number, "X<hex>".
NAMES = {
    0x0E9: "WKST", 0x0EA: "WKGT", 0x0EB: "RAND", 0x0F3: "JPSC", 0x0F4: "JPGO", 0x0F6: "JPLB", 0x0F7: "LBCK", 0x0F9: "LBER",
    0x10E: "CHPT", 0x110: "WTTM", 0x128: "RDST", 0x12A: "PGST", 0x12C: "END_",
    0x140: "MSG", 0x141: "PAGE", 0x142: "WREL", 0x151: "CLO3", 0x152: "CLO4", 0x153: "CLO5",
    0x160: "SELR", 0x161: "SELC", 0x162: "SELS",
    0x180: "MPLY", 0x184: "MSTP", 0x185: "MFAD", 0x186: "MVOL",
    0x190: "SEPL", 0x194: "SESP", 0x195: "SEFD", 0x196: "SEVL", 0x197: "SEPX",
    0x1A0: "VPLY", 0x1A8: "VPL2", 0x1C0: "MOVS", 0x1C1: "MOVW",
    0x200: "FADS", 0x201: "FAD2",
    0x240: "STCH", 0x241: "STCC", 0x242: "SCH2", 0x243: "STCL", 0x244: "STCM", 0x245: "STGS", 0x246: "STZ4", 0x247: "STRT",
    0x250: "STPV", 0x251: "STCP", 0x252: "STBR", 0x253: "STEC", 0x254: "SNX3", 0x255: "SNX2", 0x256: "SNX4", 0x257: "STNS",
    0x25A: "SACL", 0x270: "STQK", 0x272: "STQS", 0x278: "STMA", 0x27F: "STCF",
}


def _signed(v):
    return v - 0x100000000 if v & 0x80000000 else v


def _cstr(code, off):
    return code[off:code.index(b"\0", off)].decode("utf-8", "replace")


def disassemble(data):
    """[(byte offset, kind, value)] for the instruction area, strings resolved."""
    code = data[0x30:]
    end = len(code)
    out = []
    pc = 0
    while pc + 4 <= end:
        op = struct.unpack_from("<I", code, pc)[0]
        if op in TWO:
            a = struct.unpack_from("<I", code, pc + 4)[0]
            if op == 0x03:
                end = min(end, a)
                out.append((pc, "str", _cstr(code, a)))
            elif op == 0x00:
                out.append((pc, "int", None if a == KEEP else _signed(a)))
            elif op == 0x01:
                out.append((pc, "off", a))
            elif op == 0x19:
                out.append((pc, "jc", a))
            else:
                out.append((pc, "raw%02x" % op, a))
            pc += 8
        elif op == 0x7F:
            s, line = struct.unpack_from("<II", code, pc + 4)
            end = min(end, s)
            out.append((pc, "line", (_cstr(code, s), line)))
            pc += 12
        elif op == 0x7B:
            _magic, idx, s = struct.unpack_from("<III", code, pc + 4)
            end = min(end, s)
            out.append((pc, "mark", (idx, _cstr(code, s))))
            pc += 16
        else:
            out.append((pc, "op", op))
            pc += 4
    return out


def decompile(data, name="", offsets=None):
    """offsets: a dict to fill with byte offset -> index of the first op at or after it (a save's position, steamsave.py)."""
    ins = disassemble(data)
    ops = []
    at = {}          # byte offset -> index of the first op emitted at or after it
    fixups = []      # (op index, position in the op, byte target)
    labels = {}
    stack = []
    for pc, kind, v in ins:
        at.setdefault(pc, len(ops))
        if kind in ("int", "str"):
            stack.append(v)
        elif kind == "off":
            stack.append(("off", v))
        elif kind in ("line", "mark"):
            continue
        elif kind == "jc":
            target = stack.pop()
            cond = stack.pop()
            assert target[0] == "off", (name, pc, target)
            if isinstance(cond, tuple) and cond[0] == "label":
                labels[cond[1]] = target[1]   # the entry dispatch
            else:
                assert v in (0, 1), (name, pc, v)
                ops.append(["IF", cond if v == 0 else ["!", cond], None])
                fixups.append((len(ops) - 1, 2, target[1], False))
            stack = []
        elif kind == "op":
            op = v
            if op >= 0x80:
                if op in RETURNS:
                    n = RETURNS[op]
                    args = list(reversed(stack[len(stack) - n:])) if n else []
                    del stack[len(stack) - n:]
                else:
                    args = list(reversed(stack))
                    stack = []
                if op == 0xF7:
                    stack.append(("label", args[0] if args[0] else ""))
                elif op == 0xEA:
                    stack.append(["$var", args[0], args[1]])
                elif op in RETURNS:
                    stack.append(["$sys", NAMES.get(op, "X%03x" % op)] + args)
                elif op != 0xF9:
                    o = [NAMES.get(op, "X%03x" % op)]
                    for a in args:
                        if isinstance(a, tuple) and a[0] == "off":   # a code address: ["$at", op index]
                            fixups.append((len(ops), len(o), a[1], True))
                            a = None
                        o.append(a)
                    ops.append(o)
            elif op in BINOPS:
                b = stack.pop()
                a = stack.pop()
                o = BINOPS[op]
                if o in FOLD and isinstance(a, int) and isinstance(b, int):
                    stack.append(FOLD[o](a, b))
                else:
                    stack.append([o, a, b])
            elif op == 0x3A:
                stack.append(["!", stack.pop()])
            elif op == 0x28:
                a = stack.pop()
                stack.append(~a if isinstance(a, int) else ["~", a])
            elif op == 0x18:
                target = stack.pop()
                assert target[0] == "off", (name, pc, target)
                ops.append(["GOTO", None])
                fixups.append((len(ops) - 1, 1, target[1], False))
                stack = []
            elif op == 0x1B:
                stack = []
            else:
                raise ValueError("%s: opcode %#x at %#x" % (name, op, pc))
        else:
            raise ValueError("%s: %s at %#x" % (name, kind, pc))
    end = len(ops)
    offs = sorted(at)

    def index_of(b):
        if b in at:
            return at[b]
        later = [o for o in offs if o >= b]
        return at[later[0]] if later else end

    for i, k, b, wrap in fixups:
        ops[i][k] = ["$at", index_of(b)] if wrap else index_of(b)
    labels = {k: index_of(b) for k, b in labels.items()}
    for o in ops:
        for a in o:
            assert not isinstance(a, tuple), (name, o)
    if offsets is not None:
        offsets.update(at)
    return {"name": name, "ops": ops, "labels": labels}

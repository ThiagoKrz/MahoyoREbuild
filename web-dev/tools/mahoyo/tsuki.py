"""tsuki.py: a decompiled Mahoyo script (chs.py) in the form the Tsukihime port's script machine runs (web/app/js/vm.js):
{"name", "ops": [[NAME, "arg", ...]], "labels": {label: op index}}, every argument a string ("" for a blank).

The commands are the same language, so most go across as they are. What the compiler turned into numbers goes back to
the text scripts' way of writing it:
  variables     scope 0, n -> "F%03d"; scope 1 (kept across plays) -> "G%03d"
  IF expr, t    IF__(a, cmp, b, "Lt"): goes to the label when the condition does not hold, as Mahoyo's jump does
  GOTO t        GOTO("Lt")
  sounds        the positional arguments as the port's options: `017 level, `018 pan, `001 fade (ms), `068 delay (ms),
                `049 loop: MPLY(n, level, loop, fade), MVOL(_, ms, level), MFAD(_, ms), SEPL(ch, loop, name, level, pan,
                fade, delay), SEVL(ch, _, _, level, ms, delay), SEFD(ch, _, ms, delay)
  voices        lower case, as the files are named
  the opening   MOVS / MOVW -> TOMP 1 / TOMW (audio_tables.json movies: 1 = opening)
Mahoyo's own commands (JPLB / JPSC / JPGO / END_, PAGE, WREL, SNX4, STQK ...) stay, for the port's MahoyoVM.
"""

CMP = {"==": "eq", "!=": "ne", "<": "lt", ">": "gt", "<=": "le", ">=": "ge"}
NOT = {"eq": "ne", "ne": "eq", "lt": "ge", "ge": "lt", "gt": "le", "le": "gt"}


def var(scope, n):
    return ("G" if scope == 1 else "F") + "%03d" % n


def value(e):
    """An operand: a number, a variable or a function's value (S + its number: MahoyoVM.getVar)."""
    if isinstance(e, int):
        return str(e)
    if isinstance(e, list) and e[0] == "$var":
        return var(e[1], e[2])
    if isinstance(e, list) and e[0] == "$sys":
        return "S" + e[1][1:]
    raise ValueError("operand %r" % (e,))


def condition(e):
    neg = False
    while isinstance(e, list) and e[0] == "!":
        neg = not neg
        e = e[1]
    if not (isinstance(e, list) and e[0] in CMP):
        e = ["!=", e, 0]
    cmp = CMP[e[0]]
    a, b = value(e[1]), value(e[2])
    return a, NOT[cmp] if neg else cmp, b


def s(a):
    if a is None:
        return ""
    if isinstance(a, list) and a[0] == "$at":
        return "L%d" % a[1]
    return str(a)


def opt(code, v, keep_zero=False):
    if v is None or (v == 0 and not keep_zero):
        return None
    return "`%s:%d" % (code, v)


def convert(prog):
    ops, labels = [], dict(prog["labels"])
    for o in prog["ops"]:
        name, a = o[0], o[1:]
        g = lambda i: a[i] if i < len(a) else None
        if name == "IF":
            x, cmp, y = condition(a[0])
            out = ["IF__", x, cmp, y, "L%d" % a[1]]
            labels["L%d" % a[1]] = a[1]
        elif name == "GOTO":
            out = ["GOTO", "L%d" % a[0]]
            labels["L%d" % a[0]] = a[0]
        elif name == "WKST":
            out = ["WKST", var(a[0], a[1]), str(a[2]), s(a[3])]
        elif name == "RAND":
            out = ["RAND", var(a[0], a[1]), s(a[2])]
        elif name == "MSG":
            out = ["MSG", s(a[0])]
        elif name in ("VPLY", "VPL2"):
            out = [name, s(a[0]).lower()]
        elif name == "MPLY":
            out = ["MPLY", s(a[0])] + [x for x in (opt("017", g(1), True), "`049:%d" % (1 if g(2) else 0), opt("001", g(3))) if x]
        elif name == "MSTP":
            out = ["MFAD"]
        elif name == "MFAD":
            out = ["MFAD"] + [x for x in (opt("001", g(1)),) if x]
        elif name == "MVOL":
            out = ["MVOL"] + [x for x in (opt("017", g(2), True), opt("001", g(1))) if x]
        elif name == "SEPL":
            out = ["SEPL", s(a[0]), "1" if g(1) else "0", s(a[2])] + [x for x in (
                opt("017", g(3), True), opt("018", g(4), True), opt("001", g(5)), opt("068", g(6))) if x]
        elif name == "SEPX":   # (ch, name, loop, level, pan, ...): played as SEPL
            out = ["SEPL", s(a[0]), "1" if g(2) else "0", s(a[1])] + [x for x in (opt("017", g(3), True), opt("018", g(4), True)) if x]
        elif name == "SEVL":
            out = ["SEVL", s(a[0])] + [x for x in (opt("017", g(3), True), opt("001", g(4)), opt("068", g(5))) if x]
        elif name == "SEFD":
            out = ["SEFD", s(a[0])] + [x for x in (opt("001", g(2)), opt("068", g(3))) if x]
        elif name == "SESP":
            out = ["SESP", s(a[0])]
        elif name == "MOVS":
            out = ["TOMP", "1"]
        elif name == "MOVW":
            out = ["TOMW"]
        elif name == "FAD2":
            out = ["FADS"] + [s(x) for x in a[:4]]
        elif name == "FADS":
            out = ["FADS"] + [s(x) for x in a[:4]]
        else:
            out = [name] + [s(x) for x in a]
        ops.append(out)
    return {"name": prog["name"], "ops": ops, "labels": labels}

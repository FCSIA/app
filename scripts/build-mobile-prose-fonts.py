"""Rebuild IA Compact from the bundled Work Sans fonts with fontTools 4.60.1.

Run manually with python3 scripts/build-mobile-prose-fonts.py.
The source and derived fonts share the license in assets/fonts/ia-compact/OFL.txt.
"""

from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables.ttProgram import Program
from fontTools.misc.roundTools import otRound

root = Path(__file__).resolve().parents[1] / "apps/mobile/assets/fonts"
styles = ["Regular", "Medium", "SemiBold", "Bold"]
family = "IA Compact"


def load(i):
    return TTFont(root / ("WorkSans-" + styles[i] + ".ttf"), recalcTimestamp=False)


ratio = 0.92


def scale(x):
    return otRound(ratio * x)


def stem(font):
    p = font["glyf"]["H"].coordinates
    return p[0][0] - p[2][0]


def adjust(node, seen):
    if id(node) in seen:
        return
    seen.add(id(node))
    if isinstance(node, (tuple, list)):
        for sub in node:
            adjust(sub, seen)
    elif hasattr(node, "__dict__"):
        for key, value in vars(node).items():
            if key in [
                "XAdvance",
                "XPlacement",
                "XCoordinate",
                "Coordinate",
            ] and isinstance(value, int):
                setattr(node, key, scale(value))
            elif isinstance(value, (list, tuple)) or hasattr(value, "__dict__"):
                adjust(value, seen)


for i in (0, 2):
    style = styles[i]
    a = load(i)
    b = load(i + 1)
    f = load(i)
    # Interpolate only horizontally. Keep original advance ratios and vertical coordinates.
    t = (1 / ratio - 1) * stem(a) / (stem(b) - stem(a))
    for name in a.getGlyphOrder():
        g = f["glyf"][name]
        orig = a["glyf"][name]
        width, bearing = a["hmtx"][name]
        new = scale(width)
        if orig.numberOfContours == 0:
            f["hmtx"][name] = (new, scale(bearing))
            continue
        pts, ends, flags = orig.getCoordinates(a["glyf"])
        ref, rends, rflags = b["glyf"][name].getCoordinates(b["glyf"])
        assert ends == rends and list(flags) == list(rflags)
        delta = (b["hmtx"][name][0] - width) / 2

        def interp(x, bx):
            return otRound(new / 2 + ratio * (x - width / 2 + t * (bx - x - delta)))

        g.numberOfContours = len(ends)
        g.coordinates = GlyphCoordinates(
            [(interp(x, bx), y) for (x, y), (bx, by) in zip(pts, ref)]
        )
        g.endPtsOfContours = ends
        g.flags = flags
        if hasattr(g, "components"):
            del g.components
        g.program = Program()
        g.program.fromBytecode([])
        g.recalcBounds(f["glyf"])
        f["hmtx"][name] = (new, g.xMin + scale(bearing - orig.xMin))
    for key in ["fpgm", "prep", "cvt ", "gasp"]:
        del f[key]
    for key in ["GPOS", "GDEF"]:
        adjust(f[key].table, set())
    os = f["OS/2"]
    os.usWidthClass = 4
    for k in [
        "ySubscriptXSize",
        "ySuperscriptXSize",
        "ySubscriptXOffset",
        "ySuperscriptXOffset",
    ]:
        setattr(os, k, scale(getattr(os, k)))
    os.recalcAvgCharWidth(f)
    f["head"].fontRevision = 1.0
    names = f["name"]
    for n in [1, 2, 3, 4, 5, 6, 16, 17, 18, 25]:
        names.removeNames(nameID=n)
    full = family + " " + style
    ps = "IACompact-" + style
    for n, v in {
        1: family if i in [0, 3] else full,
        2: style if i in [0, 3] else "Regular",
        3: "1.000;IA;" + ps,
        4: full,
        5: "Version 1.000; IA prototype based on Work Sans 2.009",
        6: ps,
        16: family,
        17: style,
    }.items():
        names.setName(v, n, 3, 1, 0x409)
    dest = root / "ia-compact" / (ps + ".ttf")
    f.save(dest)
    check = TTFont(dest, checkChecksums=2)
    assert check.getBestCmap() == a.getBestCmap()
    for g in check.getGlyphOrder():
        assert check["hmtx"][g][0] == scale(a["hmtx"][g][0])
        assert [y for x, y in check["glyf"][g].getCoordinates(check["glyf"])[0]] == [
            y for x, y in a["glyf"][g].getCoordinates(a["glyf"])[0]
        ]
    print(ps, len(check.getGlyphOrder()), stem(a), stem(check))

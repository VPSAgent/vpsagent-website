"""Warp Dela Gothic One into hand-set film-title lettering.

    uv run --with fonttools --with brotli tools/lettering.py

Prints one SVG path per title. Paste the result into the matching <path> in index.html.
"""
import math
import pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen

FONT = TTFont(pathlib.Path(__file__).resolve().parent.parent / "fonts" / "dela-gothic-one-latin.woff2")
GS, CMAP, HMTX = FONT.getGlyphSet(), FONT.getBestCmap(), FONT["hmtx"]
W = 1000


def line(text, y0, y1, track=-18):
    """Outline `text` stretched to fill 0..W wide and y0..y1 tall (y down)."""
    segs, x = [], 0
    for ch in text:
        name = CMAP[ord(ch)]
        pen = DecomposingRecordingPen(GS)
        GS[name].draw(pen)
        segs += [(op, [(px + x, py) for px, py in pts]) for op, pts in pen.value]
        x += HMTX[name][0] + track
    xs = [p[0] for _, pts in segs for p in pts]
    ys = [p[1] for _, pts in segs for p in pts]
    fx = lambda v: (v - min(xs)) / (max(xs) - min(xs)) * W
    fy = lambda v: y1 - (v - min(ys)) / (max(ys) - min(ys)) * (y1 - y0)
    return [(op, [(fx(a), fy(b)) for a, b in pts]) for op, pts in segs]


def emit(segs, warp, steps=5):
    out, cur, start = [], None, None
    f = lambda p: "{:.0f} {:.0f}".format(*warp(*p))
    mix = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    for op, pts in segs:
        if op == "moveTo":
            cur = start = pts[0]
            out.append("M" + f(cur))
        elif op in ("lineTo", "closePath"):
            end = start if op == "closePath" else pts[0]
            n = max(1, int(math.dist(cur, end) / 45))
            if op == "lineTo" or math.dist(cur, end) > 1:
                out += ["L" + f(mix(cur, end, i / n)) for i in range(1, n + 1)]
            cur = end
            if op == "closePath":
                out.append("Z")
        elif op == "qCurveTo":
            for i, c in enumerate(pts[:-1]):
                end = pts[-1] if i == len(pts) - 2 else mix(c, pts[i + 1], 0.5)
                out.append("Q" + f(c) + " " + f(end))
                cur = end
        elif op == "curveTo":
            out.append("C" + " ".join(f(p) for p in pts))
            cur = pts[-1]
    return "".join(out)


def poster(x, y):
    """Big at the left edge, racing away to the right, with a swell through the middle."""
    u = x / W
    k = 1.12 - 0.3 * u + 0.1 * math.sin(math.pi * u)
    return x + (y - 240) * -0.1, 240 + (y - 240) * k - 40 * math.sin(math.pi * u) - 30 * u


def arch(x, y):
    u = x / W * 2 - 1
    k = 0.82 + 0.42 * u * u
    return 500 + (x - 500) * (1 + 0.0001 * y), 200 + (y - 200) * k + 26 * u * u


TITLES = {
    "island": (line("GIVE IT", 0, 262) + line("AN ISLAND", 288, 482), poster),
    "end": (line("THE END?", 40, 330), arch),
}
for name, (segs, warp) in TITLES.items():
    print(name, emit(segs, warp))

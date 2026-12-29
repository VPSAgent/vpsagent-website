"""Sculpt the monster: smooth-blended distance fields -> skinned mesh -> world/monster.bin

    uv run --with numpy --with scikit-image tools/sculpt.py

File layout: uint32 header length, JSON header (padded to 4 bytes), then the buffers it lists.
"""
import json
import pathlib
import numpy as np
from skimage.measure import marching_cubes

STEP = 0.135
OUT = pathlib.Path(__file__).resolve().parent.parent / "world" / "monster.bin"

# name, parent, head position (rest pose), segment end used for skin weights, radius
BONES = [
    ("hips", None, (0, 2.5, 0), (0, 3.0, 0.1), 1.7),
    ("spine", "hips", (0, 3.6, 0.1), (0, 4.4, 0.1), 1.5),
    ("chest", "spine", (0, 4.8, 0.05), (0, 5.5, 0.05), 1.25),
    ("neck", "chest", (0, 6.0, 0.05), (0, 6.6, 0.2), 0.95),
    ("head", "neck", (0, 7.0, 0.3), (0, 7.6, 1.2), 1.0),
    ("jaw", "head", (0, 6.98, 0.55), (0, 6.75, 1.9), 0.5),
    ("armL", "chest", (1.25, 5.45, 0.1), (2.15, 4.6, 0.35), 0.5),
    ("foreL", "armL", (2.25, 4.45, 0.4), (2.4, 3.75, 1.4), 0.42),
    ("armR", "chest", (-1.25, 5.45, 0.1), (-2.15, 4.6, 0.35), 0.5),
    ("foreR", "armR", (-2.25, 4.45, 0.4), (-2.4, 3.75, 1.4), 0.42),
    ("legL", "hips", (1.1, 2.2, 0.0), (1.4, 0.5, 0.4), 0.9),
    ("legR", "hips", (-1.1, 2.2, 0.0), (-1.4, 0.5, 0.4), 0.9),
    ("tail1", "hips", (0, 1.9, -1.1), (0, 1.55, -2.1), 1.15),
    ("tail2", "tail1", (0, 1.5, -2.3), (0, 1.2, -3.3), 0.9),
    ("tail3", "tail2", (0, 1.15, -3.5), (0, 0.95, -4.5), 0.68),
    ("tail4", "tail3", (0, 0.9, -4.7), (0, 0.8, -5.6), 0.5),
    ("tail5", "tail4", (0, 0.8, -5.8), (0, 0.85, -6.7), 0.33),
    ("tail6", "tail5", (0, 0.88, -6.9), (0, 1.1, -7.9), 0.18),
]


def v(*a):
    return np.array(a, dtype=np.float64)


def ellipsoid(p, c, r):
    q = (p - v(*c)) / v(*r)
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / v(*r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def capsule(p, a, b, ra, rb):
    a, b = v(*a), v(*b)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def rbox(p, c, h, r):
    q = np.abs(p - v(*c)) - (v(*h) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def body(p):
    m = p.copy()
    m[..., 0] = np.abs(m[..., 0])  # mirror
    d = ellipsoid(m, (0, 2.6, -0.05), (1.95, 1.75, 1.7))
    d = smin(d, ellipsoid(m, (0, 3.5, 0.4), (1.75, 1.8, 1.55)), 0.6)
    d = smin(d, ellipsoid(m, (0, 5.05, 0.0), (1.55, 1.25, 1.15)), 0.7)
    d = smin(d, capsule(m, (0, 5.6, 0), (0, 7.0, 0.25), 1.12, 0.9), 0.5)
    # legs and feet
    d = smin(d, capsule(m, (1.15, 2.2, 0), (1.42, 0.7, 0.15), 1.05, 0.78), 0.45)
    foot = ellipsoid(m, (1.45, 0.38, 0.65), (0.88, 0.5, 1.15))
    d = smin(d, smax(foot, -m[..., 1] - 0.0, 0.1), 0.3)
    for tx in (-0.5, 0.0, 0.5):
        d = smin(d, ellipsoid(m, (1.45 + tx, 0.32, 1.55 - abs(tx) * 0.35), (0.3, 0.3, 0.42)), 0.16)
    # arms
    d = smin(d, capsule(m, (1.2, 5.45, 0.1), (2.2, 4.5, 0.38), 0.62, 0.5), 0.35)
    d = smin(d, capsule(m, (2.25, 4.45, 0.4), (2.4, 3.8, 1.35), 0.5, 0.4), 0.2)
    d = smin(d, ellipsoid(m, (2.42, 3.72, 1.55), (0.48, 0.42, 0.5)), 0.2)
    # tail
    pts = [((0, 2.0, -0.9), 1.4), ((0, 1.5, -2.2), 1.02), ((0, 1.15, -3.5), 0.74), ((0, 0.88, -4.7), 0.52),
           ((0, 0.8, -5.8), 0.35), ((0, 0.88, -6.9), 0.21), ((0, 1.15, -8.0), 0.07)]
    for (a, ra), (b, rb) in zip(pts, pts[1:]):
        d = smin(d, capsule(m, a, b, ra, rb), 0.25)
    # head: skull, muzzle, cheeks, brow
    h = ellipsoid(m, (0, 7.6, 0.35), (1.22, 1.0, 1.22))
    h = smin(h, rbox(m, (0, 7.38, 1.55), (0.82, 0.42, 0.85), 0.34), 0.4)
    h = smin(h, ellipsoid(m, (0.88, 7.15, 0.55), (0.5, 0.5, 0.7)), 0.3)
    h = smin(h, capsule(m, (0.2, 8.12, 1.42), (0.98, 8.42, 0.85), 0.2, 0.25), 0.2)
    h = smin(h, ellipsoid(m, (0.36, 7.72, 2.2), (0.24, 0.2, 0.24)), 0.16)
    h = smax(h, -ellipsoid(m, (0.38, 7.76, 2.43), (0.1, 0.08, 0.14)), 0.05)
    # eye sockets
    h = smax(h, -ellipsoid(m, (0.66, 7.9, 1.32), (0.36, 0.33, 0.3)), 0.12)
    # flat palate so the jaw can close against it
    h = smax(h, -rbox(m, (0, 6.35, 1.9), (1.3, 0.62, 1.32), 0.08), 0.08)
    d = smin(d, h, 0.32)
    return smax(d, -p[..., 1], 0.12)


def jaw(p):
    m = p.copy()
    m[..., 0] = np.abs(m[..., 0])
    d = rbox(m, (0, 6.72, 1.35), (0.76, 0.24, 0.98), 0.22)
    d = smin(d, ellipsoid(m, (0, 6.62, 2.1), (0.42, 0.24, 0.3)), 0.15)
    return smin(d, ellipsoid(m, (0.7, 6.85, 0.45), (0.32, 0.34, 0.5)), 0.2)


def mesh(fn, lo, hi, step):
    axes = [np.arange(l, h + step, step) for l, h in zip(lo, hi)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    vol = np.stack([fn(slab) for slab in grid])
    verts, faces, _, _ = marching_cubes(vol, 0.0, spacing=(step,) * 3, gradient_direction="ascent")
    verts = verts + np.array([a[0] for a in axes])
    e = 1e-3
    n = np.stack([fn(verts + np.eye(3)[i] * e) - fn(verts - np.eye(3)[i] * e) for i in range(3)], -1)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    # Drop slivers, then make sure faces point outwards.
    a, b, c = (verts[faces[:, i]] for i in range(3))
    fnrm = np.cross(b - a, c - a)
    faces = faces[np.linalg.norm(fnrm, axis=-1) > 1e-7]
    a, b, c = (verts[faces[:, i]] for i in range(3))
    if (np.cross(b - a, c - a) * n[faces[:, 0]]).sum() < 0:
        faces = faces[:, ::-1]
    return verts, n, faces


def skin(verts, only=None):
    names = [b[0] for b in BONES]
    if only:
        idx = np.zeros((len(verts), 4), np.uint8)
        idx[:, 0] = names.index(only)
        w = np.zeros((len(verts), 4), np.uint8)
        w[:, 0] = 255
        return idx, w
    dist = []
    for name, _, a, b, r in BONES:
        d = capsule(verts, a, b, 0, 0) / r
        if name == "jaw":
            d += 99
        if name[:3] in ("arm", "for"):  # keep arms from dragging the ribs along
            side = 1 if name.endswith("L") else -1
            d = d + np.where(verts[:, 0] * side < 1.15, 3.0 * (1.15 - verts[:, 0] * side), 0)
        if name[:3] == "leg":
            side = 1 if name.endswith("L") else -1
            d = d + np.where(verts[:, 0] * side < 0.1, 4.0, 0) + np.maximum(verts[:, 1] - 2.1, 0) * 1.2
        if name in ("hips", "spine", "chest", "neck", "head"):  # hands belong to the forearms alone
            d = d + np.maximum(np.abs(verts[:, 0]) - 2.0, 0) * 8
        if name[:4] == "tail":
            d = d + np.maximum(verts[:, 2] + 0.9, 0) * 3
        dist.append(d)
    dist = np.stack(dist, -1)
    w = np.exp(-(dist - dist.min(-1, keepdims=True)) * 4.5)
    idx = np.argsort(-w, axis=-1)[:, :4]
    w = np.take_along_axis(w, idx, -1)
    w = np.round(w / w.sum(-1, keepdims=True) * 255)
    w[:, 0] += 255 - w.sum(-1)
    return idx.astype(np.uint8), w.astype(np.uint8)


parts = [
    (*mesh(body, (-3.2, -0.3, -8.4), (3.2, 9.0, 3.2), STEP), None),
    (*mesh(jaw, (-1.4, 6.1, -0.3), (1.4, 7.6, 2.9), 0.1), "jaw"),
]
pos, nrm, idx, wgt, tri, base = [], [], [], [], [], 0
for verts, n, faces, only in parts:
    i, w = skin(verts, only)
    pos.append(verts); nrm.append(n); idx.append(i); wgt.append(w); tri.append(faces + base)
    base += len(verts)
assert base < 65536
SCALE = 10.0
pos = np.concatenate(pos)
buffers = {
    "position": (np.round(np.c_[pos, np.zeros(base)] / SCALE * 32767)).astype("<i2"),
    "normal": np.round(np.c_[np.concatenate(nrm), np.zeros(base)] * 127).astype("i1"),
    "skinIndex": np.concatenate(idx),
    "skinWeight": np.concatenate(wgt),
    "index": np.concatenate(tri).astype("<u2"),
}
head = {"scale": SCALE, "bones": [[n, p, list(a)] for n, p, a, _, _ in BONES], "buffers": {}}
blob, off = b"", 0
for name, arr in buffers.items():
    raw = np.ascontiguousarray(arr).tobytes()
    head["buffers"][name] = [off, int(arr.size)]
    raw += b"\0" * (-len(raw) % 4)
    blob += raw
    off += len(raw)
h = json.dumps(head, separators=(",", ":")).encode()
h += b" " * (-len(h) % 4)
OUT.write_bytes(len(h).to_bytes(4, "little") + h + blob)
print(f"{base} vertices, {len(buffers['index']) // 1} indices, {OUT.stat().st_size / 1024:.0f} KB")

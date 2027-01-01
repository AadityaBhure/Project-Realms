# Makes the boats that are met at sea, for ../models. Run it with
#   blender -b --factory-startup -P boats.py            (all of them)
#   blender -b --factory-startup -P boats.py -- skiff   (one)
# A fishing boat, a gaff cutter, a dhow and a rowing boat. Their crews come from crew.py.

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402, F403

SIDES = (-1, 1)


def skin(m, hull, along, up, stuff='hull', planks=14, low=0.0, high=1.0, step=0.0):
    """The outside of a hull. `step` laps every plank over the one below it."""
    for side in SIDES:
        rows = m.few(up)
        if step and m.fine:
            # Every plank with a sharp lower edge.
            rows = planks
            for k in range(planks):
                def one(u, v, k=k):
                    a = (k + v) / planks
                    return hull.at(u, a, side, step * (1 - v) + 0.001)
                m.sheet(along, 2, one, stuff, made=lambda u, v, k=k: (k + 0.06 + 0.88 * v, u * 9), way=lambda c, s=side: (s, 0.15 * np.sign(c[1]), 0))
                m.sheet(along, 1, lambda u, v, k=k: hull.at(u, k / planks, side, step * v), stuff, made=lambda u, v, k=k: (k + 0.02, u * 9), way=(side * 0.3, -1, 0))
            continue
        m.sheet(along, up, lambda u, v: hull.at(u, low + (high - low) * v, side), stuff,
                made=lambda u, v: ((low + (high - low) * v) * planks, u * 9), way=lambda c, s=side: (s, 0.2 * np.sign(c[1]), 0))


def lid(hull):
    """The upper edge from bow to stern, starboard side: the sea is kept out below it."""
    return [[round(float(v), 3) for v in hull.at(t, 1, 1) - np.array([0.01, 0.02, 0])] for t in np.linspace(0, 1, 14)]


def cap(m, hull, thick=0.07, stuff='hull', high=1.0):
    """Closes a stern that is cut off flat."""
    a = np.linspace(0, high, m.few(12) + 1)
    left = [hull.at(1, v, -1) for v in a]
    right = [hull.at(1, v, 1) for v in a[1:]]
    ring = left[::-1] + right
    m.add(ring, [tuple(range(len(ring)))], stuff, made=lambda p: (p[1] * 6, p[0]), way=(0, 0, 1))


def bulwark(m, hull, deck, thick=0.05, stuff='paint', along=60, start=0.0, end=1.0):
    """The inside of what stands above the deck."""
    for side in SIDES:
        def f(u, v):
            t = start + (end - start) * u
            y = deck(t) + (smooth(hull.sheer, t) - deck(t)) * v
            p = hull.at(t, hull.rise(t, y), side)
            p[0] -= side * min(thick, abs(p[0]))
            return p
        m.sheet(along, 2, f, stuff, way=lambda c, s=side: (-s, 0.1, 0))


def stem(m, hull, thick, stuff, beyond=()):
    """The post at the bow, from the keel to the edge and perhaps a little further."""
    line = [hull.at(0, a) * np.array([0, 1, 1]) - np.array([0, 0, 0.3 * thick]) for a in np.linspace(0, 1, 12)] + [np.array(p) for p in beyond]
    m.tube(line, thick, stuff, sides=8)


def rail(m, hull, wide=0.13, thick=0.05, stuff='varnish', along=60, over=0.03, start=0.0, end=1.0, gap=None):
    """The cap on the edge all round."""
    for side in SIDES:
        rows = []
        for u in np.linspace(start, end, m.few(along) + 1):
            p = hull.at(u, 1, side)
            out = over if u < 0.985 else over
            x = p[0] * side
            rows.append([[side * (x + out), p[1], p[2]], [side * (x + out), p[1] + thick, p[2]], [side * max(0.0, x + out - wide), p[1] + thick, p[2]], [side * max(0.0, x + out - wide), p[1], p[2]]])
        places = np.array(rows).reshape(-1, 3)
        n = len(rows)
        faces = [(4 * j + k, 4 * j + (k + 1) % 4, 4 * (j + 1) + (k + 1) % 4, 4 * (j + 1) + k) for j in range(n - 1) for k in range(4)] + [(0, 1, 2, 3), tuple(4 * (n - 1) + k for k in (3, 2, 1, 0))]
        m.add(places, faces, stuff, bevel=0.012)


def strake(m, hull, a, high=0.07, out=0.05, stuff='trim', along=60, start=0.0, end=1.0):
    """A rubbing strake along the hull at some share of its height."""
    for side in SIDES:
        rows = []
        for u in np.linspace(start, end, m.few(along) + 1):
            y = smooth(hull.sheer, u) - a
            low, top = hull.rise(u, y - high / 2), hull.rise(u, y + high / 2)
            rows.append([hull.at(u, low, side), hull.at(u, low, side, out), hull.at(u, top, side, out), hull.at(u, top, side)])
        places = np.array(rows).reshape(-1, 3)
        n = len(rows)
        faces = [(4 * j + k, 4 * j + k + 1, 4 * (j + 1) + k + 1, 4 * (j + 1) + k) for j in range(n - 1) for k in range(3)]
        m.add(places, faces, stuff, bevel=0.01, way=lambda c, s=side: (s, 0.02 * np.sign(c[1]), 0))


def deck(m, hull, high, z0, z1, along=24, inner=None, stuff='deck', inset=0.04):
    for side in SIDES:
        def f(u, v):
            z = z0 + (z1 - z0) * u
            t = 0.5
            for _ in range(4):
                y = high(t)
                t = float(np.clip(hull.t(z, y), 0, 1))
            x1 = max(0.0, hull.width(t, y) - inset)
            x0 = min(x1, inner(z) if inner else 0.0)
            x = x0 + (x1 - x0) * v
            return [side * x, y + 0.05 * (1 - (x / max(x1, 0.3)) ** 2), z]
        m.sheet(along, 4, f, stuff, way=(0, 1, 0))


def wall(m, a, b, low, high, holes, thick=0.06, stuff='paint', frame='varnish', panes=(), glow='glass'):
    """An upright wall from a to b (x, z) with holes (from, to, low, high) in metres. Holes whose number is in `panes` have glass."""
    a, b = np.array([a[0], 0, a[1]], dtype=float), np.array([b[0], 0, b[1]], dtype=float)
    long = np.linalg.norm(b - a)
    way = (b - a) / long
    turn = np.stack([way, [0, 1, 0], np.cross(way, [0, 1, 0])], 1)

    def piece(u0, u1, v0, v1, d=thick, what=stuff, off=0.0, bevel=0.006):
        if u1 - u0 > 1e-3 and v1 - v0 > 1e-3:
            m.box(a + way * (u0 + u1) / 2 + np.array([0, (v0 + v1) / 2, 0]) + turn[:, 2] * off, [u1 - u0, v1 - v0, d], what, turn=turn, bevel=bevel)
    at = 0.0
    for i, (u0, u1, v0, v1) in enumerate(sorted(holes)):
        piece(at, u0, low, high)
        piece(u0, u1, low, v0)
        piece(u0, u1, v1, high)
        at = u1
        e = 0.045
        for q in ((u0 - e, u1 + e, v1, v1 + e), (u0 - e, u1 + e, v0 - e, v0), (u0 - e, u0, v0, v1), (u1, u1 + e, v0, v1)):
            piece(*q, d=thick + 0.04, what=frame, bevel=0.008)
        if i in panes:
            piece(u0, u1, v0, v1, d=0.012, what=glow, bevel=0)
    piece(at, long, low, high)


def lifebuoy(m, at, way, wide=0.36):
    turn = facing(way)
    ring = [np.asarray(at) + turn @ np.array([np.cos(t) * wide, np.sin(t) * wide, 0]) for t in np.linspace(0, 2 * np.pi, m.few(28) + 1)[:-1]]
    m.tube(ring, 0.062, 'float', sides=10, loop=True)
    for k in range(4):
        t = np.pi / 4 + k * np.pi / 2
        part = [np.asarray(at) + turn @ np.array([np.cos(s) * wide, np.sin(s) * wide, 0]) for s in np.linspace(t - 0.16, t + 0.16, 4)]
        m.tube(part, 0.066, 'canvas', sides=10)


def tyre(m, at, way, wide=0.24):
    turn = facing(way)
    m.tube([np.asarray(at) + turn @ np.array([np.cos(t) * wide, np.sin(t) * wide, 0]) for t in np.linspace(0, 2 * np.pi, m.few(20) + 1)[:-1]], 0.085, 'rubber', sides=10, loop=True)


def lantern(m, at, stuff='brass'):
    x, y, z = at
    m.lathe([x, y - 0.1, z], [0, 1, 0], [(0, 0.07), (0.03, 0.075), (0.04, 0.055)], stuff, sides=12)
    m.lathe([x, y - 0.06, z], [0, 1, 0], [(0, 0.045), (0.06, 0.055), (0.12, 0.045)], 'lamp', sides=12)
    m.lathe([x, y + 0.06, z], [0, 1, 0], [(0, 0.055), (0.02, 0.08), (0.06, 0.04), (0.09, 0.012)], stuff, sides=12)


def block(m, at, size=0.07, way=(0, 1, 0)):
    m.ball(at, [size * 0.55, size, size * 0.8], 'varnish', sides=10)


def stays(m, pairs, radius=0.008, stuff='iron'):
    for a, b in pairs:
        m.rope(between(a, b, 2), radius, stuff)


def shrouds(m, top, feet, rungs=True, step=0.38):
    """Ropes to the side of a mast, with a lashing at their feet and rope steps between them."""
    for f in feet:
        f = np.asarray(f, dtype=float)
        up = unit(np.asarray(top) - f)
        m.rope([f + up * 0.55, top], 0.012, 'iron')
        for d in (0.04, 0.5):
            m.ball(f + up * d, [0.03, 0.055, 0.05], 'varnish', sides=8)
        for k in (-0.03, 0, 0.03):
            m.rope([f + up * 0.05 + np.array([0, 0, k]), f + up * 0.5 + np.array([0, 0, k])], 0.005, 'rope')
    if rungs and m.fine and len(feet) > 1:
        a, b = np.asarray(feet[0], dtype=float), np.asarray(feet[-1], dtype=float)
        n = int((top[1] - a[1]) * 0.75 / step)
        for i in range(2, n):
            y = a[1] + 0.55 + i * step
            s = (y - a[1]) / (top[1] - a[1])
            m.rope([a + (np.asarray(top) - a) * s, b + (np.asarray(top) - b) * s], 0.006, 'rope')


# ---------------------------------------------------------------- the fishing boat

def fisher(m):
    hull = Hull(
        beam=[(0, 0.03), (0.05, 0.72), (0.14, 1.62), (0.3, 2.36), (0.5, 2.6), (0.7, 2.5), (0.85, 2.02), (0.94, 1.3), (0.985, 0.62), (1, 0.05)],
        sheer=[(0, 2.85), (0.2, 2.08), (0.5, 1.48), (0.8, 1.52), (1, 1.86)],
        keel=[(0, -0.5), (0.1, -1.4), (0.5, -1.75), (0.9, -1.85), (1, -0.9)],
        full=[(0, 1.2), (0.2, 0.86), (0.5, 0.55), (0.75, 0.7), (1, 1.05)],
        stem=[(-1.9, -6.7), (-0.5, -7.75), (0.6, -8.15), (2.9, -8.75)],
        stern=[(-1.9, 7.3), (-0.8, 7.45), (0, 8.0), (0.9, 8.45), (1.9, 8.6)], flare=[(0, 0.5), (0.2, 0.2), (0.45, 0), (1, 0)])
    high = lambda t: smooth([(0, 1.72), (0.2, 1.15), (0.5, 0.64), (0.8, 0.68), (1, 1.0)], t)
    skin(m, hull, 72, 26, planks=17)
    bulwark(m, hull, high)
    rail(m, hull, 0.18, 0.06, 'trim', over=0.05)
    strake(m, hull, 0.62, 0.1, 0.06)
    strake(m, hull, 0.14, 0.05, 0.025)
    stem(m, hull, 0.075, 'trim')
    m.tube([hull.at(1, a) * np.array([0, 1, 1]) - np.array([0, 0, 0.02]) for a in np.linspace(0, 1, 10)], 0.07, 'trim', sides=8)
    deck(m, hull, high, -8.2, 8.1, 30)
    # Posts along the inside of the bulwark.
    for t in np.linspace(0.2, 0.9, 17 if m.fine else 0):
        for side in SIDES:
            y0, y1 = high(t), smooth(hull.sheer, t)
            low, top = (hull.at(t, hull.rise(t, y), side) - np.array([side * 0.09, 0, 0]) for y in (y0, y1))
            m.tube([low, top], 0.045, 'paint', sides=4)
    # A shelter over the bow, with its own deck, rail and anchor gear.
    def fore(t):
        return smooth(hull.sheer, t) + 0.02
    deck(m, hull, fore, -8.45, -4.9, 10)
    w = hull.width(hull.t(-4.9, 1.3), 1.3) - 0.04
    wall(m, (-w, -4.9), (w, -4.9), high(0.22), fore(0.22) + 0.02, [(w - 1.05, w - 0.4, 0.95, 2.0)], stuff='paint')
    for side in SIDES:
        top = [hull.at(t, 1, side) + np.array([-side * 0.08, 0.68, 0]) for t in np.linspace(0.02, 0.23, 7)]
        m.tube(top, 0.022, 'iron', sides=6)
        m.tube([p - np.array([0, 0.34, 0]) for p in top], 0.013, 'iron', sides=5)
        for p in top:
            m.tube([p - np.array([0, 0.68, 0]), p], 0.02, 'iron', sides=6)
    m.lathe([-0.35, fore(0.12) + 0.2, -6.7], [1, 0, 0], [(0, 0.22), (0.05, 0.22), (0.06, 0.11), (0.3, 0.09), (0.55, 0.11), (0.56, 0.22), (0.7, 0.22)], 'iron')
    m.box([0, fore(0.12) + 0.1, -6.55], [0.55, 0.24, 0.5], 'iron')
    m.tube([[0.12, fore(0.05) + 0.12, -8.3], [0.12, fore(0.05) + 0.14, -7.5]], 0.035, 'iron')
    for s in SIDES:
        m.tube([[0.12, fore(0.05) + 0.12, -8.3], [0.12 + s * 0.2, fore(0.05) + 0.2, -8.16], [0.12 + s * 0.27, fore(0.05) + 0.24, -7.95]], [0.03, 0.03, 0.012], 'iron')
    m.coil([-0.75, fore(0.15), -6.1], 0.3)
    # The hatch to the hold, with boxes of fish beside it.
    m.box([0, 0.88, -2.75], [1.7, 0.5, 1.5], 'trim', bevel=0.03)
    m.box([0, 1.16, -2.75], [1.82, 0.08, 1.62], 'canvas', bevel=0.03)
    for x in (-0.5, 0.5):
        m.box([x, 1.22, -2.75], [0.08, 0.05, 1.6], 'iron')
    fishy = [((-1.62, 0.74, -2.1), 0.1), ((-1.62, 0.74, -2.95), -0.05), ((-1.6, 1.0, -2.95), 0.12), ((-1.5, 0.74, -3.8), 0.2)]
    fishy.append(((0.5, 0.74, -1.66), 0.05))
    for (x, y, z), turn in fishy:
        tray(m, [x, y, z], turn)
    # Winch in front of the house, mast and derrick.
    m.box([0, 0.92, 0.55], [1.5, 0.42, 0.62], 'iron', bevel=0.03)
    for x0, x1 in ((-0.95, -0.25), (0.25, 0.95)):
        m.lathe([x0, 1.22, 0.55], [1, 0, 0], [(0, 0.34), (0.04, 0.34), (0.05, 0.2), ((x1 - x0) - 0.05, 0.2), ((x1 - x0) - 0.04, 0.34), (x1 - x0, 0.34)], 'iron')
        m.lathe([x0 + 0.07, 1.22, 0.55], [1, 0, 0], [(0, 0.24), ((x1 - x0) - 0.14, 0.24)], 'rope')
    for x in (-1.15, 1.0):
        m.lathe([x, 1.22, 0.55], [1, 0, 0], [(0, 0.14), (0.05, 0.1), (0.13, 0.14)], 'brass')
    m.lathe([0, 0.7, -4.2], [0, 1, 0.02], [(0, 0.17), (0.6, 0.16), (4.5, 0.12), (6.2, 0.07), (6.3, 0.0)], 'varnish', sides=16)
    m.lathe([0, 5.15, -4.13], [0, 1, 0], [(0, 0.14), (0.05, 0.17), (0.2, 0.17), (0.25, 0.14)], 'iron')
    tip = np.array([0.7, 4.4, 0.05])
    m.lathe([0, 1.6, -4.0], tip - np.array([0, 1.6, -4.0]), [(0, 0.05), (1.5, 0.09), (3.6, 0.08), (float(np.linalg.norm(tip - np.array([0, 1.6, -4.0]))), 0.045)], 'varnish', sides=12)
    stays(m, [([0, 5.3, -4.1], tip), ([0, 6.7, -4.05], [0, fore(0) + 0.1, -8.6]), ([0, 6.7, -4.05], [0, 5.95, 4.3])])
    block(m, tip - np.array([0, 0.1, 0]))
    m.rope([tip - np.array([0, 0.15, 0]), [0.6, 2.3, 0.0], [0.55, 1.4, 0.3]], 0.012)
    m.rope([[0, 5.2, -4.05], [0.08, 1.25, -4.02]], 0.01)
    for side in SIDES:
        shrouds(m, [0, 5.2, -4.1], [hull.at(hull.t(z, 1.7), 1, side) + np.array([-side * 0.02, 0.06, 0]) for z in (-4.0, -3.45)], rungs=side > 0)
    # The wheelhouse. Its front windows are open, so that whoever steers can be seen.
    x, z0, z1, y0, y1 = 1.18, 2.7, 5.7, 0.62, 2.95
    wall(m, (-x, z0), (x, z0), y0, y1, [(0.14, 0.76, 1.92, 2.62), (0.87, 1.49, 1.92, 2.62), (1.6, 2.22, 1.92, 2.62)], panes=(2,))
    for side in SIDES:
        wall(m, (side * x, z0), (side * x, z1), y0, y1, [(0.2, 0.85, 1.92, 2.62), (1.1, 1.75, 0.95, 2.6), (2.1, 2.75, 1.92, 2.62)], panes=(2,))
    wall(m, (-x, z1), (x, z1), y0, y1, [(0.4, 0.95, 1.95, 2.55)], panes=(0,))
    m.box([0, 0.72, (z0 + z1) / 2], [2 * x, 0.06, z1 - z0], 'deck')
    m.box([0, y1 + 0.05, (z0 + z1) / 2 - 0.12], [2 * x + 0.42, 0.1, z1 - z0 + 0.62], 'trim', bevel=0.035)
    m.box([0, 1.35, z0 + 0.3], [2.1, 1.1, 0.42], 'varnish')
    wheel(m, [0.35, 1.72, z0 + 0.62], [0, 0.12, 1], 0.33)
    # On its roof: a rail, a raft in its case, lamps, the radar and the pipe.
    for s in SIDES:
        m.tube([[s * 1.2, y1 + 0.1, 2.75], [s * 1.2, y1 + 0.42, 2.75], [s * 1.2, y1 + 0.42, 5.7], [s * 1.2, y1 + 0.1, 5.7]], 0.018, 'iron', sides=6)
    m.lathe([-0.75, y1 + 0.36, 3.6], [0, 0, 1], [(0, 0.1), (0.04, 0.23), (0.12, 0.27), (0.5, 0.27), (0.52, 0.285), (0.58, 0.285), (0.6, 0.27), (0.98, 0.27), (1.06, 0.23), (1.1, 0.1)], 'canvas')
    m.lathe([0.72, y1 + 0.02, 4.9], [0, 1, 0.05], [(0, 0.13), (1.25, 0.13), (1.3, 0.145), (1.42, 0.145), (1.42, 0.1)], 'iron')
    m.lathe([0, y1 + 0.08, 4.3], [0, 1, 0], [(0, 0.075), (1.7, 0.055), (3.0, 0.03)], 'paint', sides=12)
    m.box([0, y1 + 0.98, 4.05], [0.3, 0.07, 0.5], 'iron')
    m.lathe([0, y1 + 1.02, 3.95], [0, 1, 0], [(0, 0.12), (0.14, 0.12)], 'paint')
    m.box([0, y1 + 1.22, 3.95], [1.25, 0.09, 0.14], 'canvas', turn=0.5, bevel=0.03)
    m.tube([[-0.5, y1 + 2.0, 4.3], [0.5, y1 + 2.0, 4.3]], 0.018, 'iron')
    for s in SIDES:
        m.rope([[s * 0.45, y1 + 2.0, 4.3], [s * 0.47, y1 + 3.6, 4.35]], 0.007, 'canvas')
        m.lathe([s * 0.95, y1 + 0.24, 2.72], [0, 0, -1], [(0, 0.06), (0.05, 0.12), (0.12, 0.13)], 'iron')
        m.lathe([s * 0.95, y1 + 0.24, 2.6], [0, 0, -1], [(0, 0.11), (0.012, 0.08)], 'lamp')
        m.box([s * 1.32, 2.75, 3.1], [0.1, 0.2, 0.4], 'iron')
        lifebuoy(m, [s * 1.26, 1.45, 5.15], [s, 0, 0])
    # The stern: heaps of net and rope, buoys, boxes, and tyres hung over the side.
    heap(m, [0, 0.68, 7.0], [1.0, 0.55, 0.62], 7)
    m.coil([-0.95, 0.74, 6.35], 0.34, thick=0.018)
    for k, (bx, by, bz, r) in enumerate([(0.75, 1.0, 6.3, 0.2), (0.42, 0.92, 6.18, 0.16), (1.05, 0.93, 6.6, 0.17), (0.8, 1.28, 6.45, 0.17), (-1.95, 0.95, 4.4, 0.19), (-1.95, 0.93, 4.0, 0.17)]):
        m.ball([bx, by, bz], [r, r * 1.12, r], 'float', sides=14)
        m.lathe([bx, by + r, bz], [0, 1, 0], [(0, 0.05), (0.07, 0.03)], 'rubber', sides=8)
    for z in (-3.0, 0.9, 3.9):
        for s in SIDES if z != -3.0 else (-1,):
            p = hull.edge(z, 0.85, s, 0.1)
            tyre(m, p, [s, 0, 0])
            m.rope([p + np.array([0, 0.2, 0]), hull.edge(z, 1.5, s, 0.04)], 0.011)
    # Hauling gear on the starboard rail, and the net that comes over it.
    m.box([2.42, 1.62, -0.95], [0.22, 0.2, 0.2], 'iron')
    m.tube([[2.42, 1.5, 0.72], [2.42, 2.0, 0.72]], 0.05, 'iron')
    roller = [(0, 0.09), (0.03, 0.12), (1.45, 0.12), (1.48, 0.09)]
    m.lathe([2.5, 1.68, -0.82], [0, 0, 1], roller, 'iron')
    low, top = NET['low'], NET['top']
    long = np.linalg.norm(top - low)
    down = (low - top) / long
    # It goes on past the roller, for `draw.ts` to lay over the rail and down to the heap.
    n = int(long / NET['step']) + 2 + PAST
    side = np.array([0, 0, 1.0])
    out = unit(np.cross(side, down))
    out = out if out[0] > 0 else -out

    def drape(u, v):
        s = v * n * NET['step']
        w = 0.62 + 0.1 * min(max(s - (PAST - 1) * NET['step'], 0), 6)
        fold = 0.07 * np.sin(u * 19 + 4 * np.sin(2 * np.pi * v * n)) + 0.03 * np.sin(u * 47)
        return top + down * (s - PAST * NET['step']) + side * (2 * u - 1) * w + out * fold
    m.sheet(26, 6 * n, drape, 'net', part=2, made=lambda u, v: (u * 1.9, v * n * NET['step']), way=out)
    for k in range(n * 2):
        s = (k + 0.25) * NET['step'] / 2 - PAST * NET['step']
        edge = top + down * s + side * (0.63 + 0.1 * min(max(s + NET['step'], 0), 6))
        m.ball(edge, [0.055, 0.055, 0.085], 'float', sides=8, part=2)
    for k in range(n):
        # The same few fish in every length of net, as the net goes round and round.
        for j, (u, v, turn) in enumerate(((0.2, 0.3, 0.4), (0.55, 0.62, 2.0), (0.78, 0.15, 1.1))):
            s = (k + v - PAST) * NET['step']
            fish(m, top + down * s + side * (2 * u - 1) * 0.55 + out * 0.05, 0.26, facing(unit(side * np.cos(turn) + down * np.sin(turn)), out), part=2)
    m.rope([top + side * 0.7, low + down * 1.2 + side * 1.2], 0.014, part=2)
    heap(m, [1.22, 0.66, -0.1], [0.62, 0.5, 0.72], 11)
    for k in range(9):
        a = rng.uniform(0, 6.28)
        fish(m, [1.35 + 0.34 * np.cos(a), 0.72 + rng.uniform(0, 0.1), -1.62 + 0.24 * np.sin(a)], 0.3, facing([np.cos(a * 3), 0, np.sin(a * 3)]))
    return dict(net=dict(low=low.tolist(), top=top.tolist(), step=NET['step']), lid=lid(hull))


# Where the net leaves the water and comes over the rail, and how much of it goes by before it looks the same again.
NET = dict(low=np.array([4.9, -1.1, -0.1]), top=np.array([2.56, 1.82, -0.1]), step=0.9)
PAST = 3


def tray(m, at, turn=0.0, stuff='crate', full=True):
    """An open box, mostly with fish and ice in it."""
    x, y, z = at
    r = matrix(turn)
    for size, off in (((0.72, 0.03, 0.44), (0, -0.11, 0)), ((0.72, 0.24, 0.025), (0, 0, 0.21)), ((0.72, 0.24, 0.025), (0, 0, -0.21)), ((0.025, 0.24, 0.44), (0.35, 0, 0)), ((0.025, 0.24, 0.44), (-0.35, 0, 0))):
        m.box(np.array([x, y + 0.02, z]) + r @ np.array(off), size, stuff, turn=r, bevel=0.006)
    if full:
        for k in range(9 if m.fine else 3):
            fish(m, np.array([x, y + 0.06 + 0.012 * (k % 3), z]) + r @ np.array([rng.uniform(-0.14, 0.14), 0, -0.15 + 0.0375 * k]), 0.36, r @ facing([1 if k % 2 else -1, 0, rng.uniform(-0.12, 0.12)]))


def fish(m, at, long, turn, part=0):
    if not m.fine:
        return m.ball(at, [long * 0.09, long * 0.13, long * 0.5], 'fish', sides=6, turn=turn, part=part, shade=False)
    rings, sides = 7, 6
    places = []
    for i in range(rings + 1):
        u = i / rings
        w = 0.105 * np.sin(np.pi * min(1, u * 1.04) ** 0.72) + 0.012
        for k in range(sides):
            a = 2 * np.pi * k / sides
            places.append([np.cos(a) * w * 0.55, np.sin(a) * w, u * 0.86 - 0.5])
    faces = [(j * sides + k, (j + 1) * sides + k, (j + 1) * sides + (k + 1) % sides, j * sides + (k + 1) % sides) for j in range(rings) for k in range(sides)]
    c = len(places)
    places += [[0, 0.1, 0.5], [0, -0.1, 0.5], [0.004, 0, 0.3], [-0.004, 0, 0.3]]
    faces += [(c + 2, c, c + 1), (c + 3, c + 1, c), tuple(range(sides))]
    m.add(np.array(places) * long @ np.asarray(turn).T + np.asarray(at), faces, 'fish', part=part, sharp=60, shade=False)


def heap(m, at, size, seed):
    """A net lying in a heap: folds over folds."""
    r = np.random.default_rng(seed)
    waves = [(r.uniform(2, 9), r.uniform(2, 9), r.uniform(0, 6.28), r.uniform(0.3, 1)) for _ in range(9)]

    def f(u, v):
        a, d = u * 2 * np.pi, v
        x, z = np.cos(a) * d, np.sin(a) * d
        bumps = sum(w * np.sin(p * x + q * z + o) for p, q, o, w in waves) / 9
        y = (1 - d**2.4) * (0.72 + 0.5 * bumps) + 0.05 * abs(np.sin(9 * a + 5 * d)) * d
        rim = 1 + 0.12 * np.sin(3 * a + seed) + 0.06 * np.sin(8 * a)
        return [at[0] + x * size[0] * rim, at[1] + max(0, y) * size[1], at[2] + z * size[2] * rim]
    m.sheet(48, 16, f, 'cloth', made=lambda u, v: (u * 6, v * 2), way=(0, 1, 0))


def wheel(m, at, way, wide):
    turn = facing(way)
    at = np.asarray(at, dtype=float)
    spot = lambda t, r: at + turn @ np.array([np.cos(t) * r, np.sin(t) * r, 0])
    m.tube([spot(t, wide) for t in np.linspace(0, 2 * np.pi, m.few(28) + 1)[:-1]], 0.02, 'varnish', loop=True)
    for k in range(8):
        t = k * np.pi / 4
        m.tube([spot(t, 0.04), spot(t, wide), spot(t, wide + 0.11)], [0.014, 0.014, 0.019], 'varnish', sides=6)
    m.lathe(at + turn @ np.array([0, 0, -0.05]), turn @ np.array([0, 0, 1]), [(0, 0.05), (0.08, 0.055), (0.1, 0.03)], 'brass', sides=12)


# ---------------------------------------------------------------- the gaff cutter

MAST = dict(z=-1.55, foot=0.5, top=9.6, boom=1.62, long=6.3)


def cutter(m):
    hull = Hull(
        beam=[(0, 0.03), (0.08, 0.52), (0.28, 1.36), (0.5, 1.7), (0.7, 1.64), (0.88, 1.25), (1, 0.86)],
        sheer=[(0, 1.62), (0.3, 1.12), (0.6, 0.92), (0.85, 0.96), (1, 1.08)],
        keel=[(0, -0.25), (0.14, -1.05), (0.5, -1.55), (0.9, -1.7), (1, -0.3)],
        full=[(0, 1.3), (0.25, 1.05), (0.5, 0.78), (0.8, 1.05), (1, 0.85)],
        stem=[(-1.7, -4.4), (-0.4, -5.3), (0.3, -5.5), (1.65, -5.72)],
        stern=[(-1.7, 4.4), (-0.4, 4.7), (0.2, 5.0), (1.1, 5.45)])
    high = lambda t: smooth([(0, 1.28), (0.3, 0.8), (0.6, 0.6), (0.85, 0.62), (1, 0.72)], t)
    skin(m, hull, 60, 22, planks=15)
    cap(m, hull)
    bulwark(m, hull, high, 0.04)
    rail(m, hull, 0.12, 0.045, over=0.03)
    strake(m, hull, 0.3, 0.06, 0.035, 'varnish')
    well = (2.35, 4.15, 0.62)
    deck(m, hull, high, -5.5, well[0], 20)
    deck(m, hull, high, well[0], well[1], 8, inner=lambda z: well[2])
    deck(m, hull, high, well[1], 5.35, 6)
    # The well: a floor low down, benches, and boards round its edge.
    m.box([0, 0.14, 3.25], [1.24, 0.05, 1.8], 'deck')
    for s in SIDES:
        m.box([s * 0.62, 0.4, 3.25], [0.04, 0.55, 1.8], 'varnish')
        m.box([s * 0.62, 0.78, 3.25], [0.05, 0.3, 1.9], 'varnish', bevel=0.015)
        m.box([s * 0.44, 0.44, 3.25], [0.34, 0.05, 1.8], 'varnish')
    for z in (well[0], well[1]):
        m.box([0, 0.5, z], [1.24, 0.75, 0.05], 'varnish')
    m.box([0, 0.78, well[1]], [1.29, 0.3, 0.05], 'varnish', bevel=0.015)
    # The cabin, with round windows, a hatch and a rail to hold.
    def side_of(z):
        return smooth([(-0.95, 0.62), (0.4, 0.86), (2.35, 0.86)], z)
    for s in SIDES:
        m.sheet(16, 2, lambda u, v: [s * side_of(-0.95 + 3.3 * u) * (1 - 0.03 * v), high(0.5) - 0.02 + 0.6 * v, -0.95 + 3.3 * u], 'varnish', way=(s, 0, 0))
        for z in (-0.35, 0.6, 1.55):
            x = side_of(z)
            m.lathe([s * (x - 0.03), 0.92, z], [s, 0, 0], [(0, 0.13), (0.045, 0.13), (0.055, 0.115), (0.045, 0.1)], 'brass', sides=18)
            m.lathe([s * (x - 0.025), 0.92, z], [s, 0, 0], [(0, 0.1), (0.045, 0.1)], 'glass', sides=18)
        m.tube([[s * 0.55, 1.3, z] for z in np.linspace(-0.6, 1.4, 5)], 0.018, 'varnish', sides=6)
    m.box([0, 0.9, -0.95], [1.22, 0.6, 0.05], 'varnish')
    m.box([0, 0.9, 2.35], [1.7, 0.6, 0.05], 'varnish')
    m.sheet(16, 8, lambda u, v: [(2 * v - 1) * (side_of(-1.0 + 3.42 * u) + 0.05), 1.19 + 0.085 * (1 - (2 * v - 1) ** 2), -1.0 + 3.42 * u], 'canvas', way=(0, 1, 0))
    for s in SIDES:
        m.tube([[s * (side_of(z) + 0.05), 1.185, z] for z in np.linspace(-1.0, 2.42, 10)], 0.022, 'varnish', sides=6)
    m.box([0.12, 1.33, 1.75], [0.72, 0.09, 1.0], 'varnish', bevel=0.02)
    m.box([0, 1.31, -0.25], [0.55, 0.1, 0.55], 'varnish', bevel=0.02)
    m.box([0, 1.37, -0.25], [0.4, 0.03, 0.4], 'glass')
    m.lathe([-0.42, 1.25, 1.2], [0, 1, 0], [(0, 0.05), (0.3, 0.05), (0.31, 0.11), (0.35, 0.09), (0.37, 0.0)], 'brass', sides=12)
    # Mast, bowsprit and all that holds them up.
    z = MAST['z']
    m.lathe([0, MAST['foot'], z], [0, 1, 0], [(0, 0.115), (5.6, 0.1), (6.2, 0.085), (MAST['top'] - MAST['foot'] - 0.1, 0.045), (MAST['top'] - MAST['foot'], 0.0)], 'varnish', sides=16)
    m.lathe([0, 6.85, z], [0, 1, 0], [(0, 0.1), (0.03, 0.13), (0.1, 0.13), (0.13, 0.1)], 'iron')
    m.lathe([0, 0.62, z], [0, 1, 0], [(0, 0.2), (0.12, 0.18), (0.15, 0.13)], 'varnish')
    end = np.array([0, 1.95, -8.1])
    start = np.array([0, 1.52, -4.6])
    m.lathe(start, end - start, [(0, 0.1), (1.2, 0.1), (float(np.linalg.norm(end - start)), 0.055)], 'varnish')
    for a in (1.2,):
        m.box([0, 1.45, -4.75], [0.34, 0.5, 0.16], 'varnish', bevel=0.02)
    stays(m, [(end, [0, 6.95, z]), ([0, 1.68, -5.65], [0, 6.6, z]), (end, [0, 0.1, -5.5]), ([0, 9.4, z], end)], 0.009)
    for s in SIDES:
        stays(m, [(end, hull.at(0.14, 0.93, s))], 0.007)
        feet = [hull.edge(q, 0.98, s, 0.06) + np.array([0, 0.05, 0]) for q in (-1.5, -1.0, -0.5)]
        shrouds(m, [s * 0.06, 6.8, z], feet)
        stays(m, [([0, 6.9, z], hull.edge(3.0, 1.0, s, 0.03))], 0.007)
        # Pins with their ropes, coiled.
        for q in (-1.4, -1.15):
            p = hull.edge(q, 0.95, s) - np.array([s * 0.12, 0, 0])
            m.coil([p[0] - s * 0.1, p[1] - 0.3, p[2]], 0.13, turns=4, layers=1)
    # Mainsail with its spars: part 1 swings with the boom.
    b, long = MAST['boom'], MAST['long']
    m.lathe([0, b, z + 0.12], [0, 0.03, 1], [(0, 0.05), (2.5, 0.072), (long, 0.05), (long + 0.02, 0)], 'varnish', part=1)
    peak = np.array([0, 9.15, z + 3.35])
    throat = np.array([0, 6.0, z + 0.12])
    m.lathe(throat, peak - throat, [(0, 0.05), (1.8, 0.06), (float(np.linalg.norm(peak - throat)) + 0.1, 0.035)], 'varnish', part=1)
    foot0, foot1 = np.array([0, b + 0.12, z + 0.16]), np.array([0, b + 0.28, z + long - 0.15])
    head0, head1 = throat + np.array([0, -0.12, 0.05]), peak + np.array([0, -0.12, 0.03])

    def main(u, v):
        p = (foot0 * (1 - u) + foot1 * u) * (1 - v) + (head0 * (1 - u) + head1 * u) * v
        belly = 0.62 * np.sin(np.pi * min(1, u**0.72)) * np.sin(np.pi * (0.12 + 0.8 * v)) ** 0.8
        p[0] += belly + 0.16 * v * u
        p[1] -= 0.22 * np.sin(np.pi * u) * (1 - v)
        # The free edge hollows a little, and small creases run from its corners.
        p[2] -= 0.12 * u * np.sin(np.pi * v)
        p[0] += 0.012 * np.sin(26 * (u + 0.35 * v)) * (1 - u) * (1 - v)
        return p
    m.sheet(38, 44, main, 'sail', part=1, made=lambda u, v: (u * 6.2, v * 7), way=(1, 0, 0), sharp=80)
    for k in range(12):
        v = (k + 0.5) / 12
        p = foot0 * (1 - v) + head0 * v
        m.tube([[np.cos(t) * 0.14, p[1], z + 0.02 + np.sin(t) * 0.15] for t in np.linspace(0, 2 * np.pi, 15)[:-1]], 0.009, 'varnish', sides=4, loop=True, part=1)
    for r in (0.13, 0.26):
        for u in np.linspace(0.08, 0.92, 14 if m.fine else 0):
            p = main(u, r)
            m.rope([p + np.array([0.02, 0, 0]), p + np.array([0.035, -0.24, 0])], 0.006, 'rope', part=1)
    stays(m, [(peak * 0.65 + throat * 0.35, [0, 8.2, z]), (peak * 0.3 + throat * 0.7, [0, 7.5, z])], 0.009, 'rope')
    # The sheet hangs from the boom, its other end fast to the boat.
    for k, x in enumerate((-0.05, 0.05)):
        ends = np.array([[x, b + 0.2, z + long - 0.9], [x * 2, 0.95, 4.75]])
        m.tube(ends, 0.011, 'rope', sides=4, thin=0.011, close=False, weights=np.repeat([[1, 1, 255], [0, 0, 255]], m.few(4), 0))
    block(m, [0, 0.98, 4.75])

    def headsail(tack, head, clew, belly, part=2):
        tack, head, clew = (np.asarray(p, dtype=float) for p in (tack, head, clew))

        def f(u, v):
            a = tack + (head - tack) * v
            c = clew + (head - clew) * v
            p = a + (c - a) * u
            p = p + np.array([belly * np.sin(np.pi * u**0.8) * (1 - v) ** 0.6 * (0.25 + v) * 1.6 + 0.3 * u * (1 - v), -0.18 * np.sin(np.pi * u) * (1 - v), 0])
            return p
        m.sheet(20, 26, f, 'sail', part=part, made=lambda u, v: (u * 3, v * 5), way=(1, 0, 0), sharp=80)
        m.rope([f(1, 0), [0.75, 1.0, clew[2] + 1.6]], 0.01, 'rope', part=part)
    headsail([0, 1.85, -5.55], [0, 6.3, z - 0.25], [0.35, 1.75, z - 0.45], 0.42)
    headsail([0, 2.15, -7.9], [0, 6.75, z - 0.35], [0.5, 2.0, -3.4], 0.5)
    # Tiller, lamps, anchor, a lifebuoy, and a flag at the stern.
    m.tube([[0, 0.98, 4.95], [0, 1.02, 4.4], [0, 1.06, 3.75]], [0.045, 0.036, 0.026], 'varnish', part=3)
    m.box([0, 0.55, 5.05], [0.07, 1.0, 0.12], 'varnish')
    for s in SIDES:
        m.box([s * 1.17, 2.3, z + 0.3], [0.05, 0.24, 0.5], 'varnish')
        lantern(m, [s * 1.26, 2.28, z + 0.3])
    m.tube([[0.35, 0.95, -4.4], [0.38, 1.0, -3.5]], 0.028, 'iron')
    m.tube([[0.12, 0.98, -4.25], [0.3, 0.92, -4.42], [0.5, 0.92, -4.42], [0.68, 1.0, -4.2]], 0.026, 'iron')
    m.coil([-0.4, 0.86, -3.6], 0.26)
    lifebuoy(m, [0, 1.18, 4.9], [0, 0.25, 1], 0.3)
    m.tube([[0.35, 1.1, 5.3], [0.4, 2.45, 5.75]], 0.016, 'varnish', sides=6)
    m.sheet(14, 5, lambda u, v: [0.4 + 0.09 * np.sin(5 * u) * u, 1.85 + 0.55 * v - 0.12 * u, 5.66 + 0.16 * v + 0.85 * u], 'cloth', made=lambda u, v: (u, v), way=(1, 0, 0), sharp=80)
    return dict(mast=[0, b, z], tiller=[0, 0.98, 4.95], lid=lid(hull))


# ---------------------------------------------------------------- the dhow

YARD = dict(low=np.array([0, 2.35, -7.1]), high=np.array([0, 12.6, 3.7]), mast=np.array([0, 8.0, -1.05]))


def dhow(m):
    hull = Hull(
        beam=[(0, 0.03), (0.1, 0.72), (0.28, 1.68), (0.5, 2.15), (0.7, 2.2), (0.87, 1.92), (1, 1.5)],
        sheer=[(0, 2.45), (0.22, 1.42), (0.5, 1.08), (0.75, 1.42), (1, 2.25)],
        keel=[(0, 0.0), (0.2, -0.85), (0.5, -1.1), (0.9, -1.25), (1, -0.6)],
        full=[(0, 1.35), (0.25, 1.0), (0.5, 0.66), (0.8, 0.85), (1, 0.7)],
        stem=[(-1.3, -3.7), (0, -5.4), (1.2, -6.9), (2.5, -8.3)],
        stern=[(-1.3, 6.4), (-0.3, 6.8), (0.8, 7.2), (2.3, 7.8)])
    high = lambda t: smooth([(0, 1.9), (0.2, 0.95), (0.5, 0.56), (0.7, 0.62), (1, 0.85)], t)
    skin(m, hull, 64, 24, planks=16)
    cap(m, hull)
    bulwark(m, hull, high, 0.06, 'varnish')
    rail(m, hull, 0.16, 0.07, 'varnish', over=0.05)
    strake(m, hull, 0.2, 0.09, 0.05, 'trim')
    strake(m, hull, 0.52, 0.07, 0.04, 'trim')
    stem(m, hull, 0.1, 'varnish', [[0, 2.8, -8.62], [0, 2.95, -8.78]])
    m.ball([0, 2.98, -8.8], [0.1, 0.13, 0.13], 'trim')
    deck(m, hull, high, -7.4, 3.4, 26)
    # The raised deck at the stern, with a rail of turned posts and a carved, painted end.
    poop = lambda t: 1.62
    deck(m, hull, poop, 3.4, 7.45, 10)
    w = hull.width(hull.t(3.4, 0.6), 0.6) - 0.05
    wall(m, (-w, 3.4), (w, 3.4), 0.56, 1.66, [(w - 0.38, w + 0.38, 0.66, 1.5)], stuff='varnish', frame='trim')
    for s in SIDES:
        for z in np.linspace(3.7, 7.2, 12 if m.fine else 4):
            p = hull.edge(z, 1.6, s) if z < 7.6 else None
            top = smooth(hull.sheer, float(np.clip(hull.t(z, 2.0), 0, 1)))
            m.lathe([p[0] * 0.985 + s * 0.02, top + 0.05, z], [0, 1, 0], [(0, 0.03), (0.08, 0.045), (0.14, 0.022), (0.26, 0.04), (0.36, 0.024), (0.42, 0.035)], 'varnish', sides=8)
        line = [hull.at(float(np.clip(hull.t(z, 2.0), 0, 1)), 1, s) + np.array([0, 0.5, 0]) for z in np.linspace(3.6, 7.6, 8)]
        m.tube(line, 0.045, 'varnish')
    for k, (y, wide) in enumerate(((1.95, 1.42), (1.35, 1.36), (0.85, 1.2))):
        zed = smooth(hull.stern, y) + 0.03
        m.box([0, y, zed], [2 * wide, 0.09, 0.07], 'trim', turn=facing([0, -0.25, 1]), bevel=0.02)
        if k < 2:
            for x in np.linspace(-wide + 0.2, wide - 0.2, 7 if m.fine else 3):
                m.lathe([x, y - 0.28, zed - 0.08], [0, -0.3, 1], [(0, 0.15), (0.04, 0.15), (0.05, 0.12), (0.035, 0.09), (0.06, 0.05), (0.075, 0)], 'brass' if k == 0 else 'trim', sides=16)
    # Mast, yard and the great sail, which all belong to part 1.
    foot, top = np.array([0, 0.5, 0.2]), YARD['mast']
    lean = top - foot
    m.lathe(foot, lean, [(0, 0.17), (2, 0.165), (float(np.linalg.norm(lean)), 0.1), (float(np.linalg.norm(lean)) + 0.5, 0.075), (float(np.linalg.norm(lean)) + 0.52, 0)], 'varnish', sides=16)
    m.box([0, 0.72, 0.2], [0.6, 0.32, 0.6], 'varnish', bevel=0.03)
    low, peak = YARD['low'], YARD['high']
    bend = lambda t: low + (peak - low) * t + np.array([0.16, 0.55 * np.sin(np.pi * t), 0])
    m.tube([bend(t) for t in np.linspace(0, 1, 22)], [0.05 + 0.05 * np.sin(np.pi * t) for t in np.linspace(0, 1, 22)], 'varnish', sides=10, part=1)
    for t in np.linspace(0.12, 0.9, 16):
        # Lashings where its pieces are joined.
        p, q = bend(t), bend(t + 0.012)
        m.tube([p, q], 0.1, 'rope', sides=8, part=1)
    clew = np.array([0.0, 1.95, 4.9])

    def lateen(u, v):
        # v along the yard, u from the yard to the clew.
        a = bend(0.02 + 0.96 * v) - np.array([0.0, 0.1, 0])
        p = a + (clew - a) * u
        belly = 1.15 * np.sin(np.pi * u**0.85) * np.sin(np.pi * (0.08 + 0.84 * v)) ** 0.7
        p = p + np.array([belly - 0.1 * (1 - u), -0.35 * np.sin(np.pi * u) * (1 - v) * 0.8, 0.0])
        p[0] += 0.015 * np.sin(40 * v) * (1 - u) ** 2
        return p
    m.sheet(40, 48, lateen, 'sail', part=1, made=lambda u, v: (u * 8 + 3 * v, v * 12), way=(1, 0, 0), sharp=80)
    m.rope([clew + np.array([0.05, 0, 0]), [0.6, 1.95, 6.3]], 0.016, part=1)
    m.rope([bend(0.03), [0.2, 1.7, -6.0]], 0.013, part=1)
    for s in SIDES:
        stays(m, [([s * 0.05, 7.9, -1.0], hull.edge(z, 1.1, s, 0.04) + np.array([0, 0.1, 0])) for z in (0.4, 1.5, 2.6)], 0.013, 'rope')
    m.rope([[0.05, 8.1, -1.05], [0.3, 0.9, 0.95]], 0.015)
    m.rope([[-0.05, 8.1, -1.05], [-0.25, 0.9, 1.0]], 0.015)
    # An awning over part of the stern, on four poles.
    for x in (-1.25, 1.25):
        for z in (3.75, 5.6):
            m.tube([[x, 1.6, z], [x * 0.97, 3.5, z]], 0.03, 'varnish', sides=6)
    m.sheet(18, 14, lambda u, v: [(2 * u - 1) * 1.45, 3.5 + 0.22 * np.cos((2 * u - 1) * 1.5) - 0.08 * np.sin(np.pi * v) - 0.13 * (abs(2 * u - 1) > 0.95) , 3.55 + 2.25 * v], 'canvas', way=(0, 1, 0), sharp=80)
    # Tiller and cargo: jars, sacks, baskets, a chest, a mat, ropes and an anchor.
    m.tube([[0, 2.12, 7.6], [0, 2.3, 6.9], [0, 2.42, 6.0]], [0.07, 0.055, 0.035], 'varnish', part=3)
    m.box([0, 0.55, 7.42], [0.1, 3.4, 0.5], 'varnish', turn=facing([0, -0.36, 1]))
    jar = [(0, 0.12), (0.08, 0.2), (0.26, 0.27), (0.45, 0.22), (0.54, 0.11), (0.62, 0.1), (0.66, 0.14), (0.68, 0.13)]
    for x, z, k in ((-1.45, 2.7, 1), (-1.5, 2.1, 0.85), (-0.95, 2.95, 0.9)):
        m.lathe([x, 0.62, z], [0, 1, 0], [(a * k, b * k) for a, b in jar], 'cloth', sides=20)
    for i, (x, y, z, a) in enumerate(((1.35, 0.78, 1.7, 0.2), (1.4, 0.78, 2.4, -0.2), (0.8, 0.78, 2.1, 1.3), (1.2, 1.06, 2.05, 0.6), (-1.3, 0.76, -1.6, 0.3), (-1.2, 0.76, -2.2, 1.2))):
        sack(m, [x, y, z], a, i)
    for x, z in ((1.35, -1.6), (1.1, -2.3)):
        basket(m, [x, 0.64, z])
    m.box([-0.2, 0.86, -3.4], [0.95, 0.5, 0.55], 'varnish', bevel=0.02)
    for x in (-0.55, 0.15):
        m.box([x, 0.87, -3.4], [0.05, 0.53, 0.58], 'brass', bevel=0.006)
    m.coil([0.75, 0.82, -3.9], 0.36, thick=0.02)
    m.coil([0.2, 1.68, 4.4], 0.26)
    m.tube([[-0.6, 1.2, -5.1], [-0.5, 1.25, -4.2]], 0.035, 'iron')
    for a in range(4):
        t = a * np.pi / 2 + 0.6
        m.tube([[-0.6, 1.2, -5.1], [-0.6 + 0.22 * np.cos(t), 1.22 + 0.16 * np.sin(t), -5.0], [-0.6 + 0.3 * np.cos(t), 1.24 + 0.24 * np.sin(t), -4.78]], [0.03, 0.028, 0.01], 'iron', sides=6)
    m.tube([[0.9, 2.3, 7.55], [0.95, 4.6, 8.2]], 0.025, 'varnish', sides=6)
    m.sheet(16, 6, lambda u, v: [0.95 + 0.14 * np.sin(5.5 * u) * u, 3.72 + 0.8 * v - 0.18 * u, 7.98 + 0.22 * v + 1.25 * u], 'cloth', made=lambda u, v: (u, v), way=(1, 0, 0), sharp=80)
    # By one of the poles, clear of whoever steers.
    lantern(m, [0.95, 3.24, 5.5])
    m.rope([[0.95, 3.38, 5.5], [0.95, 3.63, 5.5]], 0.006)
    return dict(mast=(YARD['mast'] * np.array([1, 0, 1])).tolist(), tiller=[0, 2.12, 7.6], lid=lid(hull))


def sack(m, at, turn, seed):
    r = np.random.default_rng(seed)
    o = r.uniform(0, 6.28, 4)

    def f(u, v):
        a, b = u * 2 * np.pi, (v - 0.5) * np.pi
        k = 1 + 0.06 * np.sin(3 * a + o[0]) + 0.05 * np.sin(5 * b + 2 * a + o[1])
        x, y, z = np.cos(b) ** 0.55 * np.cos(a), np.cos(b) ** 0.55 * np.sin(a), np.sin(b)
        return np.asarray(at) + matrix(turn) @ np.array([0.24 * x * k, np.clip(0.17 * y * k, -0.15, 1), 0.42 * z])
    m.sheet(20, 14, f, 'canvas', way=lambda c: c - np.asarray(at), sharp=80)


def basket(m, at):
    wide = lambda v: 0.22 + 0.1 * np.sin(1.9 * v)
    for k in range(9 if m.fine else 4):
        v = k / (8 if m.fine else 3)
        m.tube([[at[0] + np.cos(t) * wide(v), at[1] + 0.03 + 0.36 * v, at[2] + np.sin(t) * wide(v)] for t in np.linspace(0, 2 * np.pi, 21)[:-1]], 0.027 if m.fine else 0.06, 'rope', sides=6, loop=True)
    m.ball([at[0], at[1] + 0.3, at[2]], [0.27, 0.12, 0.27], 'cloth', sides=14)


# ---------------------------------------------------------------- the rowing boat

LOCK = (0.86, 0.6, 0.62)


def skiff(m):
    hull = Hull(
        beam=[(0, 0.02), (0.1, 0.36), (0.32, 0.74), (0.55, 0.86), (0.8, 0.76), (1, 0.56)],
        sheer=[(0, 0.86), (0.25, 0.62), (0.55, 0.5), (0.8, 0.53), (1, 0.63)],
        keel=[(0, -0.02), (0.14, -0.2), (0.5, -0.24), (1, -0.14)],
        full=[(0, 1.2), (0.25, 0.9), (0.55, 0.68), (1, 0.66)],
        stem=[(-0.25, -2.1), (0.1, -2.35), (0.88, -2.5)],
        stern=[(-0.25, 2.25), (0.2, 2.36), (0.65, 2.45)])
    skin(m, hull, 40, 18, planks=9, step=0.016)
    cap(m, hull)
    t0 = 0.03
    # Inside: the same skin a little further in, ribs, the floor, and seats across.
    for side in SIDES:
        m.sheet(36, 12, lambda u, v: hull.at(t0 + (0.985 - t0) * u, 0.1 + 0.9 * v, side, 0) - np.array([side * min(0.022, abs(hull.section(t0 + (0.985 - t0) * u, 0.1 + 0.9 * v)[0])), -0.012, 0]), 'varnish',
                made=lambda u, v: (v * 8, u * 4.6), way=lambda c, s=side: (-s, 0.7, 0))
        for t in np.linspace(0.12, 0.94, 15 if m.fine else 0):
            m.tube([hull.at(t, a, side) - np.array([side * 0.04, -0.015, 0]) for a in np.linspace(0.12, 0.985, 9)], 0.017, 'varnish', sides=6)
    rail(m, hull, 0.07, 0.035, over=0.028, along=44)
    stem(m, hull, 0.035, 'varnish', [[0, 0.92, -2.52]])
    m.box([0, 0.24, 2.36], [0.98, 0.72, 0.035], 'varnish', turn=facing([0, -0.13, 1]))
    m.tube([hull.at(t, 0) * np.array([0, 1, 1]) - np.array([0, 0.03, 0]) for t in np.linspace(0.02, 1, 12)], 0.035, 'varnish', sides=4)
    for x in (-0.36, -0.18, 0, 0.18, 0.36):
        m.box([x, 0.035, 0.15], [0.15, 0.022, 3.0], 'deck', bevel=0.005)
    for z, y, deep in ((-1.05, 0.3, 0.26), (0.28, 0.27, 0.27), (1.55, 0.3, 0.3)):
        w = hull.width(hull.t(z, y), y) - 0.03
        m.box([0, y, z], [2 * w, 0.032, deep], 'varnish', bevel=0.01)
        for s in SIDES:
            m.box([s * (w - 0.05), y + 0.07, z], [0.05, 0.14, 0.05], 'varnish')
    for s in SIDES:
        m.box([s * 0.84, 0.545, LOCK[2]], [0.08, 0.05, 0.26], 'varnish')
        m.tube([[s * LOCK[0], 0.56, LOCK[2]], [s * LOCK[0], 0.6, LOCK[2]]], 0.013, 'brass', sides=6)
        m.tube([[s * LOCK[0], 0.6 + 0.05 * (1 - np.cos(t)), LOCK[2] + 0.055 * np.sin(t)] for t in np.linspace(-2.3, 2.3, 9)], 0.011, 'brass', sides=6)
        # An oar, lying flat out to its side; it turns about the rowlock.
        out = np.array([s, 0.0, 0.0])
        lock = np.array([s * LOCK[0], LOCK[1] + 0.055, LOCK[2]])
        m.tube([lock - out * 0.78, lock - out * 0.56, lock - out * 0.55, lock + out * 1.2, lock + out * 1.35], [0.018, 0.02, 0.028, 0.025, 0.02], 'varnish', sides=8, part=1 if s < 0 else 2)
        m.lathe(lock - out * 0.1, out, [(0, 0.029), (0.0, 0.034), (0.2, 0.034), (0.2, 0.029)], 'rubber', sides=8, part=1 if s < 0 else 2)
        blade = lambda u, v, o=out, k=lock: k + o * (1.3 + 0.62 * u) + np.array([0, 0.012 * np.cos(np.pi * (v - 0.5)), (v - 0.5) * (0.05 + 0.11 * min(1, 2.4 * u))])
        m.sheet(8, 4, blade, 'trim', part=1 if s < 0 else 2, way=(0, 1, 0))
        m.sheet(8, 4, lambda u, v, b=blade: b(u, v) - np.array([0, 0.022, 0]), 'trim', part=1 if s < 0 else 2, way=(0, -1, 0))
    # The rod: from its butt at 0 along -z, moved by whoever holds it.
    m.tube([[0, 0, 0.32], [0, 0, 0.1], [0, 0, -0.18]], [0.013, 0.012, 0.012], 'rubber', part=3)
    m.tube([[0, 0, -z] for z in np.linspace(0.15, 2.5, 9)], np.linspace(0.008, 0.0022, 9), 'varnish', sides=6, part=3, thin=0.004)
    m.lathe([-0.03, -0.05, 0.0], [1, 0, 0], [(0, 0.036), (0.008, 0.036), (0.01, 0.022), (0.05, 0.022), (0.052, 0.036), (0.06, 0.036)], 'brass', sides=14, part=3)
    # A box of tackle, a bucket, a basket, a lantern, the anchor rope over the bow, and a landing net.
    m.box([-0.32, 0.14, 0.95], [0.4, 0.2, 0.24], 'crate', turn=0.2, bevel=0.015)
    m.lathe([0.4, 0.05, -0.5], [0, 1, 0], [(0, 0.11), (0.26, 0.14), (0.265, 0.15), (0.25, 0.13), (0.03, 0.1)], 'iron', sides=16)
    m.tube([[0.4 + 0.145 * np.cos(t), 0.31 + 0.1 * np.sin(t), -0.5] for t in np.linspace(0, np.pi, 9)], 0.005, 'iron', sides=4)
    basket(m, [0.05, 0.05, -1.65])
    m.tube([[0, 0.8, -2.25], [0, 1.45, -2.25]], 0.014, 'iron', sides=6)
    lantern(m, [0, 1.5, -2.25])
    m.coil([0.0, 0.18, -1.95], 0.15, turns=4)
    m.rope([[0.06, 0.88, -2.35], [0.1, 0.84, -2.58], [0.25, -0.9, -4.3]], 0.011)
    for k in range(3):
        fish(m, [-0.05 + 0.1 * k, 0.09, 1.2 + 0.03 * k], 0.3, facing([0.3 - 0.3 * k, 0, 1]))
    return dict(lock=[LOCK[0], LOCK[1] + 0.055, LOCK[2]], lid=lid(hull))


ALL = dict(fisher=fisher, cutter=cutter, dhow=dhow, skiff=skiff)


def boat(name):
    meshes, more = {}, {}
    for key, fine in (('near', True), ('far', False)):
        global rng
        rng = np.random.default_rng(27)
        m = Model(fine)
        more = ALL[name](m)
        meshes[key] = m.done()
    pack(name, meshes, marks=more)
    return meshes


if __name__ == '__main__':
    asked = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for name in asked or ALL:
        boat(name)

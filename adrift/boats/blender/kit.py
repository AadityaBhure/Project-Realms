# Tools for modelling the other boats and their crews. Everything is in metres and in the page's own directions:
# x to the right (starboard), y up, z towards the stern. The water is at y = 0.

import gzip
import json
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), 'models')

# What things are made of; `draw.ts` knows how each of them looks.
STUFF = {name: i for i, name in enumerate(
    'hull paint deck varnish iron rope sail net glass rubber float fish lamp trim crate canvas brass wet '
    'skin hair coat trousers boots hat shirt eye glove cloth'.split())}
# Added to what is as thin as a rope: it never gets thinner than a pixel.
THIN = 100
rng = np.random.default_rng(27)


class Model:
    """Gathers shapes. `fine` is False for the plain copy that is drawn far away."""

    def __init__(self, fine=True):
        self.fine = fine
        self.groups = []

    def few(self, many, least=3):
        return many if self.fine else max(least, round(many * 0.45))

    def add(self, places, faces, stuff, part=0, made=None, bevel=0.0, sharp=38, weights=None, thin=0.0, shade=True, way=None):
        """Faces may have any number of corners. `made` are two numbers for every place, such as metres along a plank.
        `way` says which way an open surface faces: a direction, or a function of the place. Closed ones know it."""
        places = np.asarray(places, dtype=float)
        faces = turned(places, faces, way)
        mesh = bpy.data.meshes.new('m')
        mesh.from_pydata([tuple(p) for p in places], [], [tuple(int(i) for i in f) for f in faces])
        if bevel and self.fine:
            b = bmesh.new()
            b.from_mesh(mesh)
            bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
            b.normal_update()
            edges = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.6]
            if edges:
                bmesh.ops.bevel(b, geom=edges, offset=bevel, segments=2, profile=0.6, affect='EDGES', clamp_overlap=True)
            b.to_mesh(mesh)
            b.free()
        mesh.validate()
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=np.radians(sharp))
        mesh.calc_loop_triangles()
        n = len(mesh.vertices)
        at = np.empty(n * 3)
        mesh.vertices.foreach_get('co', at)
        at = at.reshape(-1, 3)
        loops = np.empty(len(mesh.loops), dtype=np.int64)
        mesh.loops.foreach_get('vertex_index', loops)
        normals = np.empty(len(mesh.loops) * 3)
        mesh.corner_normals.foreach_get('vector', normals)
        normals = normals.reshape(-1, 3)
        tri = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int64)
        mesh.loop_triangles.foreach_get('loops', tri)
        bpy.data.meshes.remove(mesh)
        use = loops[tri]
        p, q = at[use], normals[tri]
        if made is None:
            m = np.stack([p[:, 0], p[:, 2]], 1)
        elif callable(made):
            m = np.array([made(v) for v in p])
        elif len(at) == len(places):
            m = np.asarray(made, dtype=float)[use]
        else:
            raise ValueError('Bevelled shapes need a function for `made`.')
        if thin:
            m = np.stack([m[:, 0], np.full(len(m), thin)], 1)
        bones = np.tile([part, part, 255], (len(p), 1)) if weights is None else np.asarray(weights)[use]
        self.groups.append(dict(p=p, n=q, m=m, stuff=np.full(len(p), STUFF[stuff] + (THIN if thin else 0)), bones=bones, shade=shade and not thin))

    # ------------------------------------------------------------ shapes

    def sheet(self, nu, nv, f, stuff, both=False, **more):
        """A surface: f(u, v) gives its places, u and v from 0 to 1. `both` closes it round in u."""
        nu, nv = self.few(nu, 1), self.few(nv, 1)
        places = [f(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
        made = more.pop('made', None)
        if callable(made):
            made = [made(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        self.add(places, faces, stuff, made=made, **more)

    def box(self, middle, size, stuff, turn=None, bevel=0.012, most=0.6, **more):
        """`turn` is a 3 x 3 matrix, or an angle round the upright."""
        size = np.asarray(size, dtype=float) / 2
        n = [max(1, int(np.ceil(2 * s / most))) if self.fine else 1 for s in size]
        places, faces, index = [], [], {}

        def spot(i, j, k):
            key = (i, j, k)
            if key not in index:
                index[key] = len(places)
                places.append([(2 * a / b - 1) * s for a, b, s in zip(key, n, size)])
            return index[key]
        for a in range(3):
            u, v = (a + 1) % 3, (a + 2) % 3
            for side in (0, n[a]):
                for i in range(n[u]):
                    for j in range(n[v]):
                        ring = []
                        for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1)):
                            key = [0, 0, 0]
                            key[a], key[u], key[v] = side, i + di, j + dj
                            ring.append(spot(*key))
                        faces.append(ring if side else ring[::-1])
        self.add(np.asarray(places) @ matrix(turn).T + np.asarray(middle), faces, stuff, bevel=min(bevel, 0.3 * size.min()), **more)

    def tube(self, points, radius, stuff, sides=8, close=True, loop=False, **more):
        """A round bar along points. `radius` may differ from point to point."""
        points = np.asarray(points, dtype=float)
        radius = np.broadcast_to(np.asarray(radius, dtype=float), len(points))
        sides = self.few(sides)
        ahead = np.gradient(points, axis=0) if not loop else np.roll(points, -1, 0) - np.roll(points, 1, 0)
        ahead /= np.linalg.norm(ahead, axis=1, keepdims=True) + 1e-12
        side = np.cross(ahead[0], [0, 1, 0] if abs(ahead[0][1]) < 0.9 else [1, 0, 0])
        places, made, along = [], [], 0
        for i, (p, r, a) in enumerate(zip(points, radius, ahead)):
            side = side - a * side.dot(a)
            side /= np.linalg.norm(side)
            up = np.cross(a, side)
            along += np.linalg.norm(p - points[i - 1]) if i else 0
            for k in range(sides):
                t = 2 * np.pi * k / sides
                places.append(p + (side * np.cos(t) + up * np.sin(t)) * r)
                made.append((along, k / sides))
        rings = len(points)
        faces = [(j * sides + k, j * sides + (k + 1) % sides, ((j + 1) % rings) * sides + (k + 1) % sides, ((j + 1) % rings) * sides + k)[::-1]
                 for j in range(rings - (0 if loop else 1)) for k in range(sides)]
        if close and not loop:
            faces += [tuple(range(sides)), tuple((rings - 1) * sides + k for k in range(sides))[::-1]]
        self.add(places, faces, stuff, made=made, **more)

    def rope(self, points, radius=0.009, stuff='rope', sides=4, **more):
        self.tube(points, radius, stuff, sides=sides, thin=radius, close=False, **more)

    def lathe(self, at, way, steps, stuff, sides=24, **more):
        """Turned round the line from `at` along `way`: steps are (how far, how wide)."""
        way = unit(way)
        side = unit(np.cross(way, [0, 1, 0] if abs(way[1]) < 0.9 else [1, 0, 0]))
        up = np.cross(way, side)
        at, sides = np.asarray(at, dtype=float), self.few(sides, 6)
        places = [at + way * far + (side * np.cos(t) + up * np.sin(t)) * max(r, 1e-4) for far, r in steps for t in np.arange(sides) * 2 * np.pi / sides]
        faces = [(j * sides + k, (j + 1) * sides + k, (j + 1) * sides + (k + 1) % sides, j * sides + (k + 1) % sides)[::-1] for j in range(len(steps) - 1) for k in range(sides)]
        if steps[0][1] > 1e-3:
            faces.append(tuple(range(sides)))
        if steps[-1][1] > 1e-3:
            faces.append(tuple((len(steps) - 1) * sides + k for k in range(sides))[::-1])
        self.add(places, faces, stuff, **more)

    def ball(self, at, size, stuff, sides=12, turn=None, **more):
        size = np.broadcast_to(np.asarray(size, dtype=float), 3)
        n, m = self.few(sides, 5), self.few(sides // 2 + 1, 3)
        places = [[np.sin(b) * np.cos(a), np.cos(b), np.sin(b) * np.sin(a)] for b in np.linspace(1e-3, np.pi - 1e-3, m + 1) for a in np.arange(n) * 2 * np.pi / n]
        faces = [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(m) for k in range(n)]
        self.add(np.asarray(places) * size @ matrix(turn).T + np.asarray(at), faces, stuff, **more)

    def coil(self, at, wide, turns=5, thick=0.014, stuff='rope', layers=2):
        """A rope laid down in rounds."""
        n = self.few(14, 6)
        points = []
        for layer in range(layers):
            for i in range(turns * n):
                t = i / (turns * n)
                r = wide * (0.42 + 0.58 * (t if layer % 2 == 0 else 1 - t))
                a = 2 * np.pi * i / n
                points.append([at[0] + np.cos(a) * r, at[1] + thick * (1 + 1.8 * layer), at[2] + np.sin(a) * r])
        self.tube(points, thick, stuff, sides=5, close=False)

    # ------------------------------------------------------------ the finished mesh

    def done(self, shade=True, far=2.2, rays=40):
        p, n, m, s, b = (np.concatenate([g[k] for g in self.groups]) for k in ('p', 'n', 'm', 'stuff', 'bones'))
        key = np.round(np.concatenate([p * 2000, n * 60, m * 200, s[:, None], b], 1)).astype(np.int64)
        _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
        tri = back.ravel().reshape(-1, 3)
        tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        # Corners in the order in which they are first used, without those that nothing uses.
        used, at, again = np.unique(tri.ravel(), return_index=True, return_inverse=True)
        order = np.argsort(at)
        place = np.empty(len(order), dtype=np.int64)
        place[order] = np.arange(len(order))
        first, tri = first[used[order]], place[again.ravel()].reshape(-1, 3)
        p, n, m, s, b = p[first], n[first], m[first], s[first], b[first]
        light = np.ones(len(p))
        if shade:
            solid = np.concatenate([np.full(len(g['p']) // 3, g['shade']) for g in self.groups])
            whole = np.concatenate([g['p'] for g in self.groups]).reshape(-1, 3, 3)[solid]
            tree = BVHTree.FromPolygons([Vector(v) for v in whole.reshape(-1, 3)], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(whole))])
            around = fan(rays if self.fine else rays // 2)
            for i in range(len(p)):
                if s[i] >= THIN:
                    continue
                light[i] = open_share(tree, p[i], n[i], around, far)
        # Neighbouring corners next to each other in memory, for the graphics card and for packing.
        return dict(p=p, n=n, m=m, s=s, b=b, light=light, tri=tri)


def turned(places, faces, way):
    """Has every face look outwards."""
    def spread(f):
        q = places[list(f)]
        return sum(np.cross(q[i] - q[0], q[i + 1] - q[0]) for i in range(1, len(q) - 1)) / 2, q.mean(0)
    if way is None:
        middle = places.mean(0)
        whole = sum(a.dot(c - middle) for a, c in map(spread, faces))
        return [f[::-1] for f in faces] if whole < 0 else faces
    done = []
    for f in faces:
        a, c = spread(f)
        done.append(f[::-1] if a.dot(np.asarray(way(c) if callable(way) else way, dtype=float)) < 0 else f)
    return done


def fan(many):
    """Directions spread over half a ball, more of them near its pole."""
    i = np.arange(many) + 0.5
    r, t = np.sqrt(i / many), i * 2.399963
    return np.stack([r * np.cos(t), r * np.sin(t), np.sqrt(1 - r * r)], 1)


def open_share(tree, at, n, around, far):
    side = unit(np.cross(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0]))
    ways = around @ np.stack([side, np.cross(n, side), n])
    start = Vector(at + n * 0.006)
    free = 0
    for w in ways:
        hit = tree.ray_cast(start, Vector(w), far)
        free += 1 if hit[0] is None else (hit[3] / far) ** 0.7
    return free / len(ways)


def unit(v):
    v = np.asarray(v, dtype=float)
    return v / (np.linalg.norm(v) + 1e-12)


def matrix(turn):
    if turn is None:
        return np.eye(3)
    if np.isscalar(turn):
        c, s = np.cos(turn), np.sin(turn)
        return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return np.asarray(turn)


def facing(way, up=(0, 1, 0)):
    """Turns x to the right, y up and z back along -way."""
    back = -unit(way)
    right = unit(np.cross(up, back))
    return np.stack([right, np.cross(back, right), back], 1)


def between(a, b, n=2, sag=0.0):
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    return [a + (b - a) * t - np.array([0, 4 * sag * t * (1 - t), 0]) for t in np.linspace(0, 1, n)]


def smooth(keys, t):
    """A curve through (t, value) pairs without corners."""
    x, y = np.array([k[0] for k in keys], dtype=float), np.array([k[1] for k in keys], dtype=float)
    d = np.gradient(y, x)
    i = int(np.clip(np.searchsorted(x, t) - 1, 0, len(x) - 2))
    h = x[i + 1] - x[i]
    s = np.clip((t - x[i]) / h, 0, 1)
    return (2 * s**3 - 3 * s**2 + 1) * y[i] + (s**3 - 2 * s**2 + s) * h * d[i] + (3 * s**2 - 2 * s**3) * y[i + 1] + (s**3 - s**2) * h * d[i + 1]


class Hull:
    """
    A hull from a few curves. Along it t goes from 0 at the bow to 1 at the stern: half its width `beam`, the height
    of its edge `sheer` and of its keel `keel`; `full` is how round its sections are; `stem` and `stern` say where
    its ends are at each height.
    """

    def __init__(self, beam, sheer, keel, full, stem, stern, flare=((0, 0), (1, 0))):
        self.beam, self.sheer, self.keel, self.full, self.stem, self.stern, self.flare = beam, sheer, keel, full, stem, stern, flare

    def z(self, t, y):
        a, b = smooth(self.stem, y), smooth(self.stern, y)
        return a + (b - a) * t

    def section(self, t, a):
        """a from 0 at the keel to 1 at the edge."""
        b, s, k, m = smooth(self.beam, t), smooth(self.sheer, t), smooth(self.keel, t), smooth(self.full, t)
        q = a * np.pi / 2
        x = max(b, 0.0) * np.sin(q) ** m
        y = s - (s - k) * np.cos(q) ** 1.25
        x *= 1 - smooth(self.flare, t) * (1 - a) * a * 2.2
        return x, y

    def at(self, t, a, side=1, out=0.0):
        x, y = self.section(t, a)
        p = np.array([x, y, self.z(t, y)])
        if out:
            e = 1e-3
            x2, y2 = self.section(t, min(1, a + e) if a < 1 - e else a - e)
            x3, y3 = self.section(min(1, t + e) if t < 1 - e else t - e, a)
            up = np.array([x2 - x, y2 - y, self.z(t, y2) - p[2]]) * (1 if a < 1 - e else -1)
            along = np.array([x3 - x, y3 - y, self.z(min(1, t + e) if t < 1 - e else t - e, y3) - p[2]]) * (1 if t < 1 - e else -1)
            n = np.cross(up, along)
            n = unit(n)
            p = p + (n if n[0] > 0 else -n) * out
            p[0] = max(p[0], 0.0)
        return p * np.array([side, 1, 1])

    def rise(self, t, y):
        """How far round the section lies a height."""
        low, high = 0.0, 1.0
        for _ in range(24):
            mid = (low + high) / 2
            low, high = (mid, high) if self.section(t, mid)[1] < y else (low, mid)
        return (low + high) / 2

    def width(self, t, y):
        return self.section(t, self.rise(t, y))[0]

    def t(self, z, y):
        a, b = smooth(self.stem, y), smooth(self.stern, y)
        return (z - a) / (b - a)

    def edge(self, z, y, side=1, out=0.0):
        """The skin at a place along the boat and a height."""
        t = float(np.clip(self.t(z, y), 0, 1))
        return self.at(t, self.rise(t, y), side, out)


def flat(verts):
    return np.asarray(verts, dtype=float)


# ---------------------------------------------------------------- writing

def pack(name, meshes, **more):
    """Many meshes in one file: places 3 x 16 bits, normals 3 x 8, light 8, stuff 8, bones 2 x 8, weight 8, made 2 x 16."""
    os.makedirs(OUT, exist_ok=True)
    head, pieces, corners, count = [], [], 0, 0
    span = max(np.abs(m['p']).max() for m in meshes.values()) * 1.001
    for key, m in meshes.items():
        head.append(dict(name=key, first=corners, corners=len(m['p']), from_=count, count=m['tri'].size))
        corners += len(m['p'])
        count += m['tri'].size
    p, n, mm, s, b, light = (np.concatenate([m[k] for m in meshes.values()]) for k in ('p', 'n', 'm', 's', 'b', 'light'))
    columns = [(np.round(p[:, i] / span * 32767).astype(np.int64), 16) for i in range(3)]
    columns += [(np.round(n[:, i] * 127).astype(np.int64), 8) for i in range(3)]
    columns += [(np.round(np.clip(light, 0, 1) * 255).astype(np.int64), 8), (s.astype(np.int64), 8)]
    columns += [(b[:, i].astype(np.int64), 8) for i in range(3)]
    columns += [(np.round(np.clip(mm[:, i], -31.9, 31.9) * 1024).astype(np.int64), 16) for i in range(2)]
    for values, bits in columns:
        step = np.diff(values, prepend=0) & (2**bits - 1)
        pieces.append((step & 255).astype(np.uint8).tobytes())
        if bits == 16:
            pieces.append((step >> 8).astype(np.uint8).tobytes())
    tri = np.concatenate([m['tri'].reshape(-1) for m in meshes.values()]).astype(np.int64)
    # Written as how far back in the list a corner was first used: mostly small numbers.
    newest, back, start = 0, np.empty(len(tri), dtype=np.int64), {h['from_'] for h in head}
    for i, v in enumerate(tri):
        if i in start:
            newest = 0
        back[i] = newest - v
        if v >= newest:
            newest = v + 1
    assert back.min() >= 0
    for shift in (0, 8, 16):
        pieces.append(((back >> shift) & 255).astype(np.uint8).tobytes())
    words = json.dumps(dict(span=span, corners=corners, count=count, meshes=[{('from' if k == 'from_' else k): v for k, v in h.items()} for h in head], **more)).encode()
    words += b' ' * (-len(words) % 4)
    data = gzip.compress(len(words).to_bytes(4, 'little') + words + b''.join(pieces), 9, mtime=0)
    with open(os.path.join(OUT, name + '.bin'), 'wb') as f:
        f.write(data)
    print('BOATS', name, {k: (len(m['p']), m['tri'].size // 3) for k, m in meshes.items()}, f'{len(data) / 1000:.0f} kB', flush=True)

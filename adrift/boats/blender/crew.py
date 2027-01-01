# Makes the people on the other boats, for ../models/crew.bin. Run it with
#   blender -b --factory-startup -P crew.py
# A body is a sum of soft round shapes, from which one smooth skin is made. They stand with their arms a little out,
# facing -z, with their soles at y = 0. `crew.ts` knows the same joints and bends them.

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import openvdb  # noqa: E402
from kit import *  # noqa: E402, F403

SIDES = (-1, 1)

BONES = ['pelvis', 'chest', 'head', 'arm-l', 'arm-r', 'fore-l', 'fore-r', 'hand-l', 'hand-r', 'thigh-l', 'thigh-r', 'shin-l', 'shin-r', 'foot-l', 'foot-r']
PARENT = [-1, 0, 1, 1, 1, 3, 4, 5, 6, 0, 0, 9, 10, 11, 12]


def joints(wide=0.185, hips=0.095):
    """Where every bone begins, and where the last of each limb ends."""
    j = {'pelvis': [0, 0.95, 0], 'chest': [0, 1.13, 0], 'head': [0, 1.5, 0.005]}
    d = unit([0.64, -0.768, -0.02])
    for s, n in ((-1, 'l'), (1, 'r')):
        m = np.array([s, 1, 1])
        shoulder = np.array([wide, 1.415, 0.0])
        elbow = shoulder + d * 0.285
        wrist = elbow + d * 0.255
        j.update({f'arm-{n}': shoulder * m, f'fore-{n}': elbow * m, f'hand-{n}': wrist * m, f'tip-{n}': (wrist + d * 0.17) * m})
        j.update({f'thigh-{n}': [s * hips, 0.93, 0], f'shin-{n}': [s * (hips + 0.008), 0.5, -0.012], f'foot-{n}': [s * (hips + 0.012), 0.085, 0.018], f'toe-{n}': [s * (hips + 0.03), 0.03, -0.17]})
    j['top'] = [0, 1.76, 0]
    return {k: np.asarray(v, dtype=float) for k, v in j.items()}


# ---------------------------------------------------------------- soft shapes: how far a place is from each

def cone(a, b, ra, rb):
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    ab = b - a

    def f(p):
        t = np.clip((p - a) @ ab / ab.dot(ab), 0, 1)
        return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
    return f


def egg(at, size, turn=None):
    at, size, r = np.asarray(at, dtype=float), np.asarray(size, dtype=float), matrix(turn)

    def f(p):
        q = (p - at) @ r
        k = np.linalg.norm(q / size, axis=-1)
        return k * (k - 1) / (np.linalg.norm(q / size**2, axis=-1) + 1e-9)
    return f


def ring(at, wide, deep, thick, tilt=0.0):
    """Lies flat round the body, wider across than deep."""
    at = np.asarray(at, dtype=float)
    c, s = np.cos(tilt), np.sin(tilt)

    def f(p):
        q = p - at
        y, z = q[..., 1] * c - q[..., 2] * s, q[..., 1] * s + q[..., 2] * c
        k = np.hypot(q[..., 0] / wide, z / deep)
        return np.hypot((k - 1) * min(wide, deep), y) - thick
    return f


def both(*shapes, k=0.03):
    """Runs shapes into each other."""
    def f(p):
        d = shapes[0](p)
        for s in shapes[1:]:
            e = s(p)
            h = np.clip(0.5 + 0.5 * (e - d) / k, 0, 1)
            d = e * (1 - h) + d * h - k * h * (1 - h)
        return d
    return f


def within(shape, *cuts):
    """Only where all cuts are below 0."""
    return lambda p: np.maximum(shape(p), np.max([c(p) for c in cuts], axis=0))


def less(shape, *holes, k=0.012):
    def f(p):
        d = shape(p)
        for s in holes:
            e = -s(p)
            h = np.clip(0.5 - 0.5 * (d - e) / k, 0, 1)
            d = d * (1 - h) + e * h + k * h * (1 - h)
            d = np.maximum(d, e) if k <= 0 else d
        return d
    return f


grown = lambda shape, by: (lambda p: shape(p) - by)
above = lambda y: (lambda p: y - p[..., 1])
below = lambda y: (lambda p: p[..., 1] - y)
before = lambda z: (lambda p: p[..., 2] - z)
behind = lambda z: (lambda p: z - p[..., 2])


def bigger(shape, by=1.07, at=np.array([0, 1.5, 0.0])):
    return lambda p: shape((p - at) / by + at) * by


def creased(shape, much=0.004, seed=0.0, where=None):
    """Folds in cloth, mostly where it bends."""
    def f(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        w = np.sin(48 * y + 9 * np.sin(17 * x + seed) + 7 * np.sin(23 * z + 2 * seed)) + 0.6 * np.sin(31 * y - 40 * z + 26 * x + 5 * np.sin(19 * y + seed))
        d = shape(p)
        amount = much * (0.45 if where is None else where(p))
        return d - amount * w * np.exp(-np.abs(d) * 40)
    return f


# ---------------------------------------------------------------- three people

def body(who, j):
    """Shapes by what they are made of, in three pieces that are made separately: the body, the head and the hands."""
    woman, dhow, oil = who == 'sailor', who == 'hand', who == 'fisher'
    J = {k: np.asarray(v) for k, v in j.items()}
    broad = 0.93 if woman else 1.0
    chest = both(
        egg([0, 1.315, 0.004], [0.158 * broad, 0.2, 0.118]), egg([0, 1.1, -0.004], [0.13 * broad, 0.2, 0.106]),
        cone(J['arm-l'] * [0.84, 1, 1], J['arm-r'] * [0.84, 1, 1], 0.055, 0.055),
        *(cone([0, 1.485, 0.012], J[f'arm-{n}'] + [0, 0.004, 0.004], 0.05, 0.05) for n in 'lr'),
        *((egg([s * 0.075, 1.31, -0.085], [0.07, 0.07, 0.06]) for s in SIDES) if woman else ()), k=0.034)
    loose = 0.017 if dhow else 0.01
    elbows = lambda p: 0.3 + 1.0 * np.exp(-(np.min([np.linalg.norm(p - J[f'fore-{n}'], axis=-1) for n in 'lr'], axis=0) / 0.09) ** 2) + 0.7 * np.exp(-((p[..., 1] - 1.05) / 0.08) ** 2)
    knees = lambda p: 0.35 + 0.9 * np.exp(-((p[..., 1] - 0.5) / 0.1) ** 2) + 0.8 * np.exp(-((p[..., 1] - 0.88) / 0.06) ** 2)
    sleeve, wear = [], {}
    for s, n in zip(SIDES, 'lr'):
        a, b, c = J[f'arm-{n}'], J[f'fore-{n}'], J[f'hand-{n}']
        if dhow:
            sleeve += [cone(a, b * 0.9 + a * 0.1, 0.066, 0.07)]
        else:
            sleeve += [cone(a, b, 0.063 * broad, 0.053 * broad), cone(b, c - (c - b) * 0.05, 0.053 * broad, 0.041), cone(c - (c - b) * 0.16, c - (c - b) * 0.04, 0.045, 0.045)]
    trunk = both(grown(chest, loose), *sleeve, k=0.035)
    skirt = within(both(egg([0, 0.97, 0.008], [0.188, 0.17, 0.152]), egg([0, 1.12, -0.002], [0.152 * broad, 0.2, 0.126]), k=0.05), above(0.985 if dhow else 0.93))
    trunk = both(trunk, skirt, k=0.03)
    legs = [egg([0, 0.93, 0.012], [0.155 if not woman else 0.163, 0.135, 0.126])]
    for s, n in zip(SIDES, 'lr'):
        a, b, c = J[f'thigh-{n}'], J[f'shin-{n}'], J[f'foot-{n}']
        if dhow:
            legs += [cone(a, b, 0.098, 0.088), cone(b, b + (c - b) * 0.42, 0.088, 0.094)]
        else:
            legs += [cone(a, b, 0.09, 0.066), cone(b, c + [0, 0.05, 0], 0.066, 0.062)]
    legs = both(*legs, k=0.045)
    if dhow:
        # Wide legs must stay apart, or they would be sewn to each other.
        legs = within(legs, above(0.33), lambda p: np.minimum(0.011 - np.abs(p[..., 0]), 0.83 - p[..., 1]))
    shape = {'trousers': creased(legs, 0.0055, 1.0, knees)}
    shape['shirt' if (oil or woman) else 'coat'] = creased(within(trunk, below(1.53)), 0.005 if not oil else 0.0035, 0.0, elbows)
    neck = J['head']
    if oil:
        # A bib with braces over a thick jumper, and boots to the knee.
        front = lambda p: np.abs(p[..., 0]) - (0.125 - 0.25 * np.clip(p[..., 1] - 1.18, 0, 0.2))
        strap = lambda p: np.abs(np.abs(p[..., 0]) - 0.082) - 0.02
        shell = grown(trunk, 0.008)
        region = lambda p: np.minimum(np.maximum.reduce([front(p), p[..., 1] - 1.36]), np.maximum(strap(p), 1.3 - p[..., 1]))
        waist = below(1.12)
        away = lambda p: np.abs(p[..., 0]) - 0.215
        shape['coat'] = lambda p: np.minimum(np.maximum(shell(p), region(p)), np.maximum.reduce([shell(p), waist(p), away(p), above(0.95)(p)]))
        shape['trousers'], shape['coat'] = None, (lambda old, new: lambda p: np.minimum(old(p), new(p)))(creased(grown(legs, 0.008), 0.006, 1.0, knees), shape['coat'])
        shape['collar'] = ('shirt', ring([0, 1.515, 0.006], 0.07, 0.072, 0.021, 0.12))
    elif woman:
        # A warm waistcoat over a jumper.
        vest = grown(both(chest, skirt, k=0.03), 0.026)
        vest = within(vest, above(0.95), lambda p: np.abs(p[..., 0]) - 0.146 - 0.32 * np.clip(1.25 - p[..., 1], 0, 0.3), lambda p, f=egg([0, 1.545, 0.0], [0.078, 0.07, 0.08]): -f(p))
        shape['coat'] = creased(vest, 0.004, 2.0)
        # What lies under it is left out, or folds would come through.
        shape['shirt'] = within(shape['shirt'], lambda p: -vest(p) - 0.013, above(0.975))
        shape['collar'] = ('coat', ring([0, 1.505, 0.008], 0.072, 0.07, 0.024, 0.16))
    else:
        shape['collar'] = ('coat', ring([0, 1.492, 0.008], 0.072, 0.066, 0.012, 0.2))
        shape['sash'] = ('cloth', creased(within(grown(trunk, 0.011), above(0.985), below(1.05)), 0.004, 5.0))
        shape['arms'] = ('skin', both(*(cone(J[f'arm-{n}'], J[f'fore-{n}'], 0.045, 0.041) for n in 'lr'), *(cone(J[f'fore-{n}'], J[f'hand-{n}'], 0.043, 0.029) for n in 'lr'), k=0.02))
        shape['shins'] = ('skin', both(*(cone(J[f'shin-{n}'], J[f'foot-{n}'], 0.055, 0.038) for n in 'lr'), *(egg(J[f'shin-{n}'] * [1, 0.72, 1] + [0, 0, 0.018], [0.048, 0.09, 0.05]) for n in 'lr'), k=0.02))
    feet = []
    for s, n in zip(SIDES, 'lr'):
        a, t, k = J[f'foot-{n}'], J[f'toe-{n}'], J[f'shin-{n}']
        slim = 0.8 if dhow else 0.92 if woman else 1.0
        feet += [cone(a + [0, -0.012, 0.028], a + [s * 0.012, -0.035, -0.08], 0.05 * slim, 0.05 * slim), cone(a + [s * 0.012, -0.035, -0.08], t + [0, 0.008, 0.0], 0.05 * slim, 0.04 * slim), cone(a + [0, 0.05, 0], a, 0.052 * slim, 0.05 * slim)]
    boots = within(both(*feet, k=0.03), above(0.0))
    shape['boots' if not dhow else 'feet'] = boots if not dhow else ('skin', boots)
    wear['body'] = shape

    # The head: a skull, a jaw, and a face with real relief.
    y = 1.655
    face = both(
        egg([0, y + 0.018, 0.016], [0.076, 0.094, 0.096]), egg([0, y - 0.045, -0.03], [0.056, 0.07, 0.062]), egg([0, y - 0.092, -0.058], [0.03, 0.022, 0.026]),
        *(egg([s * 0.045, y - 0.03, -0.052], [0.024, 0.022, 0.026]) for s in SIDES),
        cone([-0.036, y + 0.027, -0.074], [0.036, y + 0.027, -0.074], 0.013, 0.013),
        cone([0, 1.46, 0.012], [0, y - 0.05, 0.012], 0.055 * broad, 0.052 * broad), k=0.022)
    face = less(face, *(egg([s * 0.032, y + 0.004, -0.0925], [0.0175, 0.0095, 0.0165]) for s in SIDES), k=0.014)
    face = both(face, cone([0, y + 0.014, -0.082], [0, y - 0.03, -0.107], 0.008, 0.0125), *(egg([s * 0.012, y - 0.034, -0.094], [0.008, 0.007, 0.01]) for s in SIDES),
                egg([0, y - 0.058, -0.086], [0.023, 0.007, 0.01]), egg([0, y - 0.069, -0.084], [0.019, 0.007, 0.01]), k=0.009)
    # Lids over the eyes.
    face = both(face, *(egg([s * 0.031, y + 0.0125, -0.0745], [0.0145, 0.0062, 0.0122]) for s in SIDES), k=0.002)
    face = both(face, *(egg([s * 0.078, y - 0.006, 0.012], [0.009, 0.031, 0.019], facing([s * 0.35, 0, -1])) for s in SIDES), k=0.006)
    head = {'skin': face, 'eye': both(*(egg([s * 0.031, y + 0.004, -0.0728], [0.0115, 0.0105, 0.0105]) for s in SIDES), k=0.001),
            'pupils': ('hair', both(*(egg([s * 0.0305, y + 0.004, -0.0802], [0.0062, 0.0062, 0.0046]) for s in SIDES), k=0.001))}
    crown = egg([0, y + 0.024, 0.02], [0.084, 0.098, 0.103])
    hairline = lambda p: (p[..., 2] + 0.058) * 0.75 + (p[..., 1] - y - 0.055) * 0.66
    strands = lambda f, much=0.0022: (lambda p: f(p) - much * np.sin(210 * p[..., 0] + 60 * p[..., 1] + 14 * np.sin(40 * p[..., 1])) - much * np.sin(330 * p[..., 0]))
    fall = lambda p: -hairline(p) * 1.0
    hair = within(crown, fall, above(y - 0.055))
    if woman:
        tail = both(egg([0, y + 0.03, 0.125], [0.026, 0.028, 0.026]), cone([0, y + 0.02, 0.135], [0, y - 0.1, 0.155], 0.027, 0.016), cone([0, y - 0.1, 0.155], [0.01, y - 0.17, 0.14], 0.016, 0.005), k=0.02)
        hair = lambda p, a=within(crown, fall, above(y - 0.075)), b=tail: np.minimum(a(p), b(p))
    head['hair'] = strands(hair)
    if not woman:
        full = 0.011 if oil else 0.005
        beard = within(grown(both(egg([0, y - 0.05, -0.03], [0.06, 0.07, 0.064]), egg([0, y - 0.098, -0.056], [0.034, 0.03, 0.03]), k=0.02), full), below(y - 0.034), above(y - 0.15), before(0.012))
        beard = less(beard, egg([0, y - 0.064, -0.1], [0.02, 0.0085, 0.03]), k=0.004)
        lip = both(*(cone([s * 0.004, y - 0.046, -0.098], [s * 0.032, y - 0.058, -0.084], 0.0065, 0.006) for s in SIDES), k=0.004)
        head['beard'] = ('hair', strands(lambda p, a=beard, b=lip: np.minimum(a(p), b(p)), 0.0016))
    head['brows'] = ('hair', both(*(cone([s * 0.016, y + 0.0285, -0.0885], [s * 0.046, y + 0.029, -0.0755], 0.0042, 0.003) for s in SIDES), k=0.001))
    if oil:
        # A knitted hat with its edge turned up.
        knit = lambda p: 0.0014 * np.sin(np.arctan2(p[..., 0], p[..., 2] - 0.015) * 40) * np.clip((y + 0.13 - p[..., 1]) / 0.05, 0, 1)
        dome = within(both(egg([0, y + 0.05, 0.02], [0.089, 0.108, 0.108]), egg([0, y + 0.15, 0.035], [0.04, 0.03, 0.04]), k=0.03), lambda p: y + 0.03 - p[..., 1] + 0.25 * (p[..., 2] - 0.02))
        edge = ring([0, y + 0.058, 0.02], 0.088, 0.104, 0.017, 0.24)
        head['hat'] = lambda p: np.minimum(dome(p), edge(p)) - knit(p)
    elif woman:
        # A cap with a peak.
        dome = within(egg([0, y + 0.046, 0.018], [0.09, 0.088, 0.107]), lambda p: y + 0.05 - p[..., 1] - 0.12 * (p[..., 2] - 0.02))
        peak = within(egg([0, y + 0.036, -0.118], [0.078, 0.03, 0.085]), lambda p: -(p[..., 1] - (y + 0.0565 - 6.5 * p[..., 0] ** 2 * 1.0 + 0.16 * (p[..., 2] + 0.09))), lambda p: p[..., 1] - (y + 0.0635 - 6.5 * p[..., 0] ** 2 + 0.16 * (p[..., 2] + 0.09)))
        head['hat'] = lambda p: np.minimum(dome(p), peak(p))
    else:
        # A cloth wound round the head.
        rolls = [ring([0, y + 0.05 + 0.024 * i, 0.02 + 0.004 * i], 0.086 - 0.006 * i, 0.104 - 0.008 * i, 0.022, t) for i, t in enumerate((0.28, -0.05, 0.2))]
        top = within(egg([0, y + 0.055, 0.02], [0.084, 0.09, 0.101]), lambda p: y + 0.035 - p[..., 1] + 0.28 * (p[..., 2] - 0.02))
        end = cone([0.06, y + 0.04, 0.1], [0.075, y - 0.07, 0.115], 0.02, 0.012)
        head['hat'] = creased(both(top, *rolls, end, k=0.008), 0.002, 3.0)
    # A little larger than life would have it, as heads look under thick clothes.
    wear['head'] = {k: (v[0], bigger(v[1])) if isinstance(v, tuple) else bigger(v) for k, v in head.items()}

    # Hands closed halfway, as round a rope or an oar. The bar they hold runs along z, 8 cm from the wrist.
    grip = {}
    for s, n in zip(SIDES, 'lr'):
        w, d = J[f'hand-{n}'], unit(J[f'tip-{n}'] - J[f'hand-{n}'])
        ahead = np.array([0, 0, -1.0])
        palm = unit(np.cross(ahead, d) * s)
        palm = palm if palm[0] * s < 0 else -palm
        spot = lambda a, b, c, w=w, d=d, palm=palm: w + d * a + palm * b + ahead * c
        turn = np.stack([ahead, d, palm], 1)
        parts = [egg(spot(0.045, 0.0, 0), [0.04, 0.052, 0.0165], turn), cone(spot(-0.03, 0, 0), spot(0.02, 0, 0), 0.028, 0.026)]
        for i, (c, long) in enumerate(((0.03, 0.92), (0.0105, 1.0), (-0.009, 0.95), (-0.027, 0.8))):
            a, b, e, g = spot(0.078, -0.002, c), spot(0.078 + 0.036 * long, 0.012, c), spot(0.078 + 0.034 * long, 0.042, c * 0.95), spot(0.078 + 0.008, 0.055, c * 0.93)
            parts += [both(cone(a, b, 0.0098, 0.0092), cone(b, e, 0.0092, 0.0085), cone(e, g, 0.0085, 0.0072), k=0.004)]
        parts += [both(cone(spot(0.018, 0.008, 0.03), spot(0.05, 0.026, 0.05), 0.0135, 0.0115), cone(spot(0.05, 0.026, 0.05), spot(0.078, 0.045, 0.036), 0.0112, 0.0088), k=0.006)]
        grip[f'hand-{n}'] = both(*parts, k=0.008)
    stuff = 'glove' if oil else 'skin'
    wear['hands-l'] = {stuff: grip['hand-l']}
    wear['hands-r'] = {stuff: grip['hand-r']}
    return wear


def weights(p, j, piece, stuff):
    """Which two bones move a place, and how much of it the first one does."""
    names = {n: i for i, n in enumerate(BONES)}
    ends = dict(zip(BONES, ['chest', 'head', 'top', 'fore-l', 'fore-r', 'hand-l', 'hand-r', 'tip-l', 'tip-r', 'shin-l', 'shin-r', 'foot-l', 'foot-r', 'toe-l', 'toe-r']))
    soft = {'chest': 0.11, 'head': 0.035, 'arm': 0.06, 'fore': 0.045, 'hand': 0.02, 'thigh': 0.09, 'shin': 0.055, 'foot': 0.03}
    fat = {'pelvis': 0.15, 'chest': 0.16, 'arm': 0.055, 'fore': 0.045, 'thigh': 0.08, 'shin': 0.06, 'foot': 0.045, 'head': 0.09, 'hand': 0.04}
    far = np.full((len(p), len(BONES)), 9.0)
    for n, i in names.items():
        a, b = j[n], j[ends[n]]
        ab = b - a
        t = np.clip((p - a) @ ab / ab.dot(ab), 0, 1)
        far[:, i] = np.linalg.norm(p - a - t[:, None] * ab, axis=1) - fat[n.split('-')[0]]
    if piece == 'head':
        far[:, [i for n, i in names.items() if n != 'head']] = 9
    elif piece.startswith('hands'):
        far[:, [i for n, i in names.items() if n != 'hand-' + piece[-1]]] = 9
    else:
        far[:, [names['head'], names['hand-l'], names['hand-r']]] = 9
        # Left limbs never take hold of the right side, or legs of the other leg.
        for n, i in names.items():
            if n[-2:] in ('-l', '-r'):
                far[:, i] += np.clip(-p[:, 0] * (1 if n.endswith('r') else -1), 0, None) * 8
    main = far.argmin(1)
    out = np.zeros((len(p), 3), dtype=np.int64)
    for v in range(len(p)):
        i = main[v]
        n = BONES[i]
        best = (i, i, 1.0)
        # Across the joint where this bone begins, its parent helps; across the one where it ends, its child.
        for other, joint, sign in [(PARENT[i], n, 1)] + [(k, BONES[k], -1) for k in range(len(BONES)) if PARENT[k] == i]:
            if other < 0 or (piece == 'head') or (piece == 'body' and BONES[other].startswith(('head', 'hand')) and sign < 0):
                continue
            kid = n if sign > 0 else BONES[other]
            wide = soft[kid.split('-')[0]]
            up = unit(j[ends[kid]] - j[kid]) + unit(j[ends[BONES[PARENT[names[kid]]]]] - j[BONES[PARENT[names[kid]]]]) * (0 if kid.startswith(('arm', 'thigh', 'head', 'chest')) else 1)
            if kid.startswith('arm'):
                up = np.array([np.sign(j[kid][0]), -0.35, 0])
            if kid.startswith('thigh'):
                up = np.array([0.25 * np.sign(j[kid][0]), -1, 0])
            s = float((p[v] - j[kid]) @ unit(up)) * sign / wide
            share = np.clip(0.5 + 0.5 * s, 0.5 if other != i else 0, 1)
            if share < best[2]:
                best = (i, other, share)
        out[v] = (best[0], best[1], round(best[2] * 255))
    return out


GRID = {'body': 0.0085, 'head': 0.0042, 'hands-l': 0.0036, 'hands-r': 0.0036}
MANY = {'near': {'body': 9000, 'head': 9500, 'hands-l': 1300, 'hands-r': 1300}, 'far': {'body': 900, 'head': 420, 'hands-l': 60, 'hands-r': 60}}
BOX = {'body': ([-0.62, -0.03, -0.26], [0.62, 1.6, 0.24]), 'head': ([-0.13, 1.42, -0.23], [0.13, 1.89, 0.22])}


def person(who):
    j = joints(0.168 if who == 'sailor' else 0.185)
    wear = body(who, j)
    done = {}
    for detail in ('near', 'far'):
        m = Model(True)
        for piece, shapes in wear.items():
            shapes = {k: (v if isinstance(v, tuple) else (k, v)) for k, v in shapes.items() if v is not None}
            if piece in BOX:
                low, high = map(np.array, BOX[piece])
            else:
                a, b = j[f'hand-{piece[-1]}'], j[f'tip-{piece[-1]}']
                low, high = np.minimum(a, b) - 0.09, np.maximum(a, b) + 0.09
            step = GRID[piece] * (1 if detail == 'near' else 1.6)
            size = np.ceil((high - low) / step).astype(int)
            # Each stuff has a skin of its own, so that a hat has an edge and a collar stands off the neck.
            total = 0
            made = []
            for key, (stuff, f) in shapes.items():
                field = np.empty(size, dtype=np.float32)
                ys, zs = np.meshgrid(low[1] + np.arange(size[1]) * step, low[2] + np.arange(size[2]) * step, indexing='ij')
                for i in range(size[0]):
                    q = np.stack([np.full_like(ys, low[0] + i * step), ys, zs], -1)
                    field[i] = np.clip(f(q), -0.05, 0.05)
                grid = openvdb.FloatGrid(0.05)
                grid.copyFromArray(field)
                points, _, quads = grid.convertToPolygons(isovalue=0.0, adaptivity=0.0)
                if len(points) < 4:
                    continue
                total += len(quads)
                made.append((key, stuff, f, points * step + low, quads))
            for key, stuff, f, points, quads in made:
                want = MANY[detail][piece]
                mesh = bpy.data.meshes.new('p')
                mesh.from_pydata(points.tolist(), [], quads.tolist())
                thing = bpy.data.objects.new('p', mesh)
                bpy.context.collection.objects.link(thing)
                mod = thing.modifiers.new('d', 'DECIMATE')
                # Small things such as eyes would be gone if they gave as much as all others.
                mod.ratio = min(1, max(want / (2 * total), (150 if detail == 'near' else 12) / (2 * len(quads))))
                slim = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
                slim.calc_loop_triangles()
                p = np.empty(len(slim.vertices) * 3)
                slim.vertices.foreach_get('co', p)
                p = p.reshape(-1, 3)
                tri = np.empty(len(slim.loop_triangles) * 3, dtype=np.int64)
                slim.loop_triangles.foreach_get('vertices', tri)
                tri = tri.reshape(-1, 3)
                bpy.data.objects.remove(thing)
                if not len(tri):
                    continue
                e = 0.002 if piece != 'body' else 0.004
                n = np.stack([f(p + np.eye(3)[a] * e) - f(p - np.eye(3)[a] * e) for a in range(3)], 1)
                n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
                face = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
                wrong = (face * n[tri].sum(1)).sum(1) < 0
                tri[wrong] = tri[wrong][:, ::-1]
                b = weights(p, j, piece, stuff)
                t = tri.reshape(-1)
                made_at = np.stack([p[:, 0] * 4, p[:, 1] * 4], 1)
                m.groups.append(dict(p=p[t], n=n[t], m=made_at[t], stuff=np.full(len(t), STUFF[stuff]), bones=b[t], shade=True))
        done[f'{who}-{detail}'] = m.done(far=0.35, rays=32)
    return done, j


if __name__ == '__main__':
    meshes, bones = {}, {}
    for who in ('fisher', 'sailor', 'hand'):
        made, j = person(who)
        meshes.update(made)
        bones[who] = {k: [round(float(x), 4) for x in v] for k, v in j.items()}
    pack('crew', meshes, joints=bones)

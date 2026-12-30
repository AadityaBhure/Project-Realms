/* A lighthouse, a sailing boat, a bottle and a dolphin, made from numbers. Needs no browser. */

import type { Vector } from '../boat/shapes.ts'
import type { Shape } from '../fishing/shapes.ts'
import { builder, NUMBERS } from '../fishing/shapes.ts'

/** What things are made of. `draw.ts` knows how each of them looks. */
export const STUFF = { white: 0, red: 1, iron: 2, pane: 3, lens: 4, slate: 5, stone: 6, wood: 7, hull: 8, sail: 9, bottle: 10, cork: 11, flag: 12, skin: 13, fin: 14, coat: 15, face: 16, window: 17, deck: 18 }
/** Added to what is as thin as a rope, so that it never gets thinner than a pixel. Its place on the picture then says how thin it is. */
export const THIN = 100

/** How high the lamp is above the rock, and the whole tower. */
export const [LAMP, TOWER] = [19.6, 23]

function start() {
  const b = builder()
  const thin: [from: number, to: number, round: number][] = []
  return {
    ...b,
    /** Ropes, rails and spars. */
    rope(points: Vector[], round: number, stuff: number, sides = 5) {
      const from = b.count()
      b.wire(points, round, stuff, sides)
      thin.push([from, b.count(), round])
    },
    done(): Shape {
      const shape = b.done()
      for (const [from, to, round] of thin) {
        for (let i = from; i < to; i++) {
          shape.corners[i * NUMBERS + 7] = round
          shape.corners[i * NUMBERS + 8] += THIN
        }
      }
      return shape
    },
  }
}
const UP: Vector = [0, 1, 0]
const turnedBy = (angle: number, far: number, y: number): Vector => [Math.cos(angle) * far, y, Math.sin(angle) * far]

/** The tower with its lantern, and the keeper's house beside it. The rock is at 0, and the door faces +z. */
export function lighthouse(): Shape {
  const b = start()
  const { white, red, iron, pane, lens, slate, stone, wood, window: lit } = STUFF
  b.lathe([0, 0, 0], UP, [[-2, 4.3], [0.7, 4.2], [0.72, 3.5], [1, 3.4]], stone, 32)
  const wide = (y: number) => 3.1 - 1.15 * (y / 16.4) ** 0.8
  const steps = Array.from({ length: 13 }, (_, i): [number, number] => [1 + (i / 12) * 15.4, wide(1 + (i / 12) * 15.4)])
  b.lathe([0, 0, 0], UP, steps, (y) => (y > 7.3 && y < 11.2 ? red : white), 40)
  // The gallery on its brackets, with a rail.
  b.lathe([0, 0, 0], UP, [[16.4, 1.95], [16.7, 2.1], [17.15, 2.85], [17.4, 2.9], [17.42, 1.4]], white, 32)
  const posts = 16
  for (let i = 0; i < posts; i++) b.rope([turnedBy((i / posts) * 2 * Math.PI, 2.78, 17.4), turnedBy((i / posts) * 2 * Math.PI, 2.78, 18.5)], 0.028, iron)
  for (const y of [17.8, 18.15, 18.5]) b.rope(Array.from({ length: 33 }, (_, i) => turnedBy((i / 32) * 2 * Math.PI, 2.78, y)), y > 18.4 ? 0.032 : 0.018, iron)
  // The lantern: a low wall, panes between bars, the lens, and a roof with a ball on it.
  b.lathe([0, 0, 0], UP, [[17.4, 1.62], [18.4, 1.62], [18.45, 1.72], [18.52, 1.72], [18.52, 1.5]], red, 24)
  b.lathe([0, 0, 0], UP, [[18.5, 0.5], [18.7, 0.62], [19.6, 0.74], [20.5, 0.62], [20.7, 0.4]], lens, 20)
  b.lathe([0, 0, 0], UP, [[18.5, 1.5], [20.8, 1.5]], pane, 12, true)
  for (let i = 0; i < 12; i++) b.rope([turnedBy((i / 12) * 2 * Math.PI, 1.52, 18.5), turnedBy((i / 12) * 2 * Math.PI, 1.52, 20.8)], 0.035, iron, 4)
  b.lathe([0, 0, 0], UP, [[20.75, 1.5], [20.75, 1.95], [20.95, 1.95], [21.5, 1.5], [21.95, 0.85], [22.15, 0.3], [22.3, 0.24], [22.45, 0.34], [22.62, 0.3], [22.75, 0]], red, 24)
  b.rope([[0, 22.6, 0], [0, 24.4, 0]], 0.02, iron, 4)
  // Windows one above the other, turning with the stairs, and the door.
  for (const [k, y] of [4.2, 7.9, 11.8, 14.6].entries()) {
    const angle = Math.PI / 2 + (k % 2 ? 0.5 : -0.35) + k * 1.9
    const [r, side] = [wide(y) + 0.02, [-Math.sin(angle), 0, Math.cos(angle)] as Vector]
    const out = turnedBy(angle, 1, 0)
    for (const [half, tall, deep, what] of [[0.42, 0.62, 0.05, stone], [0.28, 0.48, 0.09, lit]] as const) {
      b.sheet(1, 1, what, (u, v) => ({ at: [0, 1, 2].map((i) => out[i] * (r + deep) + side[i] * half * (2 * u - 1) + (i === 1 ? y + tall * (2 * v - 1) : 0)) as Vector, out }))
    }
  }
  b.box([-0.75, 0.7, 2.9], [0.75, 3.3, 3.42], stone)
  b.box([-0.52, 0.8, 3.3], [0.52, 2.95, 3.47], wood)
  b.box([-1.1, -0.6, 3.3], [1.1, 0.72, 4.9], stone)

  // The house stands behind the tower.
  const [x0, x1, z0, z1, wall, ridge] = [-4.4, 4.4, -9.1, -4.4, 2.7, 4.7]
  b.box([x0 - 0.15, -2, z0 - 0.15], [x1 + 0.15, 0.25, z1 + 0.15], stone)
  b.box([x0, 0.2, z0], [x1, wall, z1], white)
  const middle = (z0 + z1) / 2
  for (const x of [x0, x1]) b.sheet(2, 1, white, (u, v) => ({ at: [x, wall + v * (ridge - wall) * (1 - Math.abs(2 * u - 1)), z0 + u * (z1 - z0)], out: [Math.sign(x), 0, 0] }))
  for (const side of [-1, 1]) {
    const eaves = middle + side * ((z1 - z0) / 2 + 0.35)
    const slope = (ridge - wall) / ((z1 - z0) / 2)
    const out: Vector = [0, 1 / Math.hypot(1, slope), (side * slope) / Math.hypot(1, slope)]
    b.sheet(1, 1, slate, (u, v) => ({ at: [x0 - 0.3 + u * (x1 - x0 + 0.6), ridge + 0.12 - v * (ridge - wall + 0.35 * slope), middle + (eaves - middle) * v], out, made: [u * 9, v * 3] }))
    b.sheet(1, 1, stone, (u, v) => ({ at: [x0 - 0.3 + u * (x1 - x0 + 0.6), ridge - v * (ridge - wall + 0.35 * slope), middle + (eaves - middle) * v], out: [0, -out[1], -out[2]] }))
  }
  for (const x of [x0 + 0.6, x1 - 1.2]) b.box([x, 3.4, middle - 0.35], [x + 0.6, ridge + 1.2, middle + 0.35], stone)
  for (const x of [-2.7, 0, 2.7]) {
    for (const [z, side] of [[z0, -1], [z1, 1]]) {
      if (side > 0 && Math.abs(x) < 2) continue
      b.box([x - 0.52, 0.95, z - 0.03], [x + 0.52, 2.15, z + 0.03], stone)
      b.box([x - 0.42, 1.05, z - 0.05], [x + 0.42, 2.05, z + 0.05], lit)
    }
  }
  return b.done()
}

/** Half the width of the cutter at a station, -1 at the stern to 1 at the bow, and how high her deck is there. */
const beam = (s: number) => 1.5 * (s > -0.1 ? Math.max(0, 1 - ((s + 0.1) / 1.1) ** 2.4) : 1 - 0.42 * ((-0.1 - s) / 0.9) ** 2)
const sheer = (s: number) => 0.95 + 0.5 * Math.max(0, s) ** 2 + 0.18 * Math.min(0, s) ** 2
const LONG = 10.4
/** Where her mast stands, and how high the boom is. */
export const MAST = { z: -1, boom: 2.05 }

/** The cutter without what swings: her bow points to -z and the water is at 0. */
export function cutter(): Shape {
  const b = start()
  const { hull, deck, white, wood, iron, window: lit, coat, face } = STUFF
  b.sheet(14, 26, hull, (u, v) => {
    const s = 2 * v - 1
    const angle = (u - 0.5) * Math.PI
    const [w, top] = [beam(s) + 0.02, sheer(s)]
    const deep = 0.95 * (1 - 0.6 * Math.max(0, s) ** 3) * (1 - 0.35 * Math.max(0, -s) ** 3)
    const round = Math.sign(angle) * Math.abs(Math.sin(angle)) ** 0.62
    const y = top - (top + deep) * Math.cos(angle) ** 1.35
    // The stem and the stern lean out over the water.
    const reach = s > 0 ? 0.07 * (y + deep) * s ** 6 : 0.1 * (y + deep) * s ** 6
    return { at: [w * round, y, (-s * LONG) / 2 - Math.sign(s) * reach], out: [Math.sin(angle), -Math.cos(angle) * 0.6 + 0.1, -0.5 * Math.max(0, s) ** 2], made: [y, s] }
  })
  b.sheet(6, 26, deck, (u, v) => {
    const s = 2 * v - 1
    return { at: [(2 * u - 1) * beam(s), sheer(s) - 0.1, (-s * LONG) / 2], out: UP }
  })
  // The flat end of her stern.
  b.sheet(6, 4, hull, (u, v) => ({ at: [(2 * u - 1) * beam(-1), -0.4 + v * (sheer(-1) + 0.4), LONG / 2 + 0.1 * (0.2 + v * 1.4)], out: [0, 0, 1], made: [-0.4 + v * 1.4, -1] }))
  for (const side of [-1, 1]) b.rope(Array.from({ length: 21 }, (_, i): Vector => {
    const s = i / 10 - 1
    return [side * (beam(s) + 0.02), sheer(s) + 0.03, (-s * LONG) / 2]
  }), 0.045, wood)
  b.box([-0.8, 0.8, -0.2], [0.8, 1.62, 2.1], white)
  b.box([-0.88, 1.6, -0.3], [0.88, 1.68, 2.2], wood)
  for (const side of [-1, 1]) for (const z of [0.3, 1.0, 1.65]) b.box([side * 0.8 - 0.015, 1.18, z - 0.2], [side * 0.8 + 0.015, 1.46, z + 0.2], lit)
  // Mast, bowsprit and what holds them up.
  b.rope([[0, 0.8, MAST.z], [0, 6, MAST.z], [0, 10.6, MAST.z]], 0.085, wood, 8)
  b.rope([[0, 1.35, -4.4], [0, 1.75, -7.3]], 0.07, wood, 8)
  for (const side of [-1, 1]) for (const z of [-0.6, -0.1]) b.rope([[side * 1.42, 1.05, z], [0, 8.2, MAST.z]], 0.012, iron, 4)
  b.rope([[0, 1.75, -7.3], [0, 9.6, MAST.z]], 0.012, iron, 4)
  b.rope([[0, 0.4, -5.2], [0, 1.7, -7.2]], 0.012, iron, 4)
  // Whoever steers, in a yellow coat, one hand on the tiller.
  b.lathe([0.35, 0.95, 3.7], UP, [[0, 0.22], [0.35, 0.25], [0.62, 0.21], [0.78, 0.08]], coat, 12)
  b.lathe([0.35, 1.72, 3.7], UP, [[0, 0.05], [0.05, 0.1], [0.14, 0.115], [0.2, 0.1]], face, 12)
  b.lathe([0.35, 1.86, 3.7], UP, [[0, 0.19], [0.02, 0.18], [0.03, 0.12], [0.12, 0.1], [0.15, 0]], coat, 12)
  b.rope([[0.2, 1.55, 3.7], [0.05, 1.3, 3.95], [0, 1.2, 4.15]], 0.055, coat, 6)
  b.rope([[0, 1.2, 4.0], [0, 1.1, 5]], 0.03, wood, 5)
  return b.done()
}
/** Cloth between four corners, bellied to starboard by so many metres. */
function cloth(b: ReturnType<typeof start>, [tack, clew, peak, throat]: Vector[], belly: number) {
  const mix = (p: Vector, q: Vector, t: number) => p.map((v, i) => v + (q[i] - v) * t) as Vector
  b.sheet(10, 14, STUFF.sail, (u, v) => {
    const at = mix(mix(tack, clew, u), mix(throat, peak, u), v)
    const [s, r] = [Math.sin(Math.PI * u ** 0.75), Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * v))]
    at[0] += belly * s * r
    return { at, out: [1, 0.12, -1.9 * belly * Math.cos(Math.PI * u) * r * 0.4], made: [u, v] }
  })
}
/** Her mainsail with boom and gaff, around the mast at 0. The boom points to +z. */
export function mainsail(): Shape {
  const b = start()
  b.rope([[0, 0, 0.1], [0, 0.1, 5.7]], 0.06, STUFF.wood, 6)
  b.rope([[0, 5.3, 0.1], [0, 8.1, 3.9]], 0.05, STUFF.wood, 6)
  cloth(b, [[0, 0.12, 0.14], [0, 0.24, 5.5], [0, 7.95, 3.75], [0, 5.2, 0.14]], 0.42)
  return b.done()
}
/** Her two sails in front of the mast, in her own places. */
export function headsails(): Shape {
  const b = start()
  cloth(b, [[0, 1.95, -7.1], [0.45, 1.75, -1.6], [0.02, 8.3, -1.62], [0, 8.4, -1.66]], 0.4)
  cloth(b, [[0, 1.5, -4.75], [0.4, 1.7, -0.6], [0.02, 6.1, -1.5], [0, 6.2, -1.54]], 0.28)
  return b.done()
}

/** A bottle that floats upright, with a letter in it and a flag on a cane. The water is at 0. */
export function bottle(): Shape {
  const b = start()
  b.lathe([0, 0, 0], UP, [[-0.17, 0], [-0.17, 0.034], [-0.16, 0.041], [0.03, 0.041], [0.065, 0.03], [0.09, 0.0165], [0.15, 0.0145], [0.152, 0.018], [0.165, 0.018], [0.167, 0.013]], STUFF.bottle, 20)
  b.lathe([0, 0, 0], UP, [[0.15, 0.012], [0.185, 0.0135], [0.187, 0]], STUFF.cork, 12)
  b.rope([[0.02, 0.02, 0], [0.03, 0.35, 0.01], [0.036, 0.72, 0.015]], 0.004, STUFF.wood)
  for (const y of [0.06, 0.12]) b.rope(Array.from({ length: 13 }, (_, i) => turnedBy((i / 12) * 2 * Math.PI, y > 0.1 ? 0.021 : 0.036, y)), 0.003, STUFF.cork, 4)
  b.sheet(8, 5, STUFF.flag, (u, v) => ({ at: [0.036 + 0.3 * u, 0.5 + 0.2 * v + (0.5 - v) * 0.09 * u, 0.015], out: [0, 0, 1], made: [u, v] }))
  return b.done()
}

/** How thick a dolphin is along its body, 0 at the tip of its beak to 1 at its tail, and how high its middle is. */
const BODY: [at: number, wide: number, tall: number, y: number][] = [
  [0, 0.004, 0.004, -0.035], [0.012, 0.016, 0.014, -0.034], [0.05, 0.026, 0.021, -0.031], [0.066, 0.034, 0.034, -0.022], [0.09, 0.07, 0.076, 0], [0.14, 0.104, 0.112, 0.004], [0.22, 0.142, 0.15, 0.002],
  [0.32, 0.17, 0.182, 0], [0.43, 0.176, 0.192, 0], [0.55, 0.156, 0.174, 0], [0.67, 0.112, 0.134, 0.004], [0.78, 0.066, 0.094, 0.01], [0.88, 0.032, 0.062, 0.012], [0.95, 0.018, 0.036, 0.01], [1, 0.006, 0.008, 0.008],
]
/** A common dolphin, 2.2 metres from beak to tail, its beak towards -z. */
export const DOLPHIN = 2.2
export function dolphin(): Shape {
  const b = start()
  const ring = (t: number) => {
    const i = Math.min(BODY.length - 2, Math.max(0, BODY.findIndex(([at]) => at > t) - 1))
    const [p, q] = [BODY[i], BODY[i + 1]]
    const u = Math.min(1, (t - p[0]) / (q[0] - p[0]))
    const e = u * u * (3 - 2 * u) * 0.4 + u * 0.6
    return [1, 2, 3].map((k) => p[k] + (q[k] - p[k]) * e)
  }
  b.sheet(24, 46, STUFF.skin, (u, v) => {
    const t = v < 0.3 ? v * 0.5 : 0.15 + ((v - 0.3) / 0.7) * 0.85
    const [w, h, y] = ring(t)
    const a = u * 2 * Math.PI
    const [w2] = ring(Math.min(1, t + 0.015))
    const out: Vector = [Math.cos(a) * h, Math.sin(a) * w, ((w - w2) / (0.015 * DOLPHIN)) * h]
    const long = Math.hypot(...out) || 1
    return { at: [Math.cos(a) * w, y + Math.sin(a) * h, (t - 0.5) * DOLPHIN], out: out.map((c) => c / long) as Vector, made: [t, Math.sin(a)] }
  })
  /** A fin: from where it is joined, how long it is there, which way it reaches, and how far its tip lies back. */
  const fin = (root: Vector, chord: number, reach: Vector, back: number, thick: number, tip = 0.12) => {
    const far = Math.hypot(...reach)
    const side = [reach[1] / far, -reach[0] / far, 0]
    for (const s of [-1, 1]) {
      b.sheet(8, 9, STUFF.fin, (u, v) => {
        const long = chord * (1 - (1 - tip) * v ** 0.85) * (v > 0.98 ? 0.4 : 1)
        const z = root[2] + back * v ** 1.35 + long * u
        const bulge = thick * (1 - 0.8 * v) * Math.sin(Math.PI * u ** 0.6)
        return { at: [root[0] + reach[0] * v + side[0] * s * bulge, root[1] + reach[1] * v + side[1] * s * bulge, z], out: [side[0] * s, side[1] * s, 0.3 * (u - 0.4)] as Vector, made: [(root[2] + chord / 2) / DOLPHIN + 0.5, v] }
      })
    }
  }
  fin([0, 0.165, -0.02], 0.33, [0, 0.24, 0], 0.27, 0.018)
  for (const s of [-1, 1]) {
    fin([s * 0.12, -0.08, -0.5], 0.17, [s * 0.25, -0.17, 0], 0.17, 0.014)
    fin([s * 0.004, 0.012, 0.93], 0.2, [s * 0.29, 0, 0], 0.17, 0.012, 0.08)
  }
  return b.done()
}

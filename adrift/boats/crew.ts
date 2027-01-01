/*
 * How the people on other boats move. Each act says at every moment where hips, feet and hands are, and where the eyes
 * look; from that the bend of every joint is worked out. All places are in the boat's own directions: right, up, back.
 * Needs no browser.
 */

import type { Vector } from '../boat/shapes.ts'

export const BONES = ['pelvis', 'chest', 'head', 'arm-l', 'arm-r', 'fore-l', 'fore-r', 'hand-l', 'hand-r', 'thigh-l', 'thigh-r', 'shin-l', 'shin-r', 'foot-l', 'foot-r'] as const
/** Three rows of four numbers for every bone. */
export const ROWS = 12
type Matrix = [number, number, number, number, number, number, number, number, number]
export type Joints = Record<string, Vector>

const add = (a: Vector, b: Vector, by = 1): Vector => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by]
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const long = (a: Vector) => Math.hypot(a[0], a[1], a[2])
const unit = (a: Vector): Vector => {
  const l = long(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const between = (a: Vector, b: Vector, t: number): Vector => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Row by row. */
const turn = (m: Matrix, v: Vector): Vector => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
function times(a: Matrix, b: Matrix): Matrix {
  const c = [] as number[]
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c.push(a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j])
  return c as Matrix
}
const about = (yaw: number): Matrix => [Math.cos(yaw), 0, Math.sin(yaw), 0, 1, 0, -Math.sin(yaw), 0, Math.cos(yaw)]
/** Leaning ahead, towards -z. */
const ahead = (a: number): Matrix => [1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)]
/** Leaning to the left. */
const aside = (a: number): Matrix => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1]
/** Turns what pointed along `a`, with its hinge towards `b`, so that it points along `c` and its hinge towards `d`. */
function carry(a: Vector, b: Vector, c: Vector, d: Vector): Matrix {
  const frame = (one: Vector, two: Vector) => {
    const x = unit(one)
    let y = add(two, x, -dot(two, x))
    if (long(y) < 1e-4) y = add([x[1], x[2], x[0]], x, -dot([x[1], x[2], x[0]], x))
    y = unit(y)
    return [x, y, cross(x, y)]
  }
  const [from, to] = [frame(a, b), frame(c, d)]
  const m = [] as number[]
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m.push(to[0][i] * from[0][j] + to[1][i] * from[1][j] + to[2][i] * from[2][j])
  return m as Matrix
}

/** Something round that a hand holds: where, and which way it runs. */
export interface Hold {
  at: Vector
  along: Vector
}
/** What someone looks like at one moment. */
export interface Stance {
  /** Where the hips are, and which way they face: 0 to the bow, more to port. */
  hips: Vector
  yaw: number
  /** How far the back bends forward, leans to the left and twists to the left. */
  bend: number
  side: number
  twist: number
  /** Where the eyes look, against the hips: more to the left, more up. */
  look: [yaw: number, pitch: number]
  /** Where the ankles are. */
  feet: [Vector, Vector]
  hands: [Hold, Hold]
}

/** Bends every bone. `into` gets three rows of four numbers for each. */
export function bend(j: Joints, s: Stance, into: Float32Array, from = 0): void {
  const put = (bone: number, m: Matrix, joint: Vector, to: Vector) => {
    const moved = turn(m, joint)
    for (let i = 0; i < 3; i++) into.set([m[3 * i], m[3 * i + 1], m[3 * i + 2], to[i] - moved[i]], from + bone * ROWS + i * 4)
  }
  const pelvis = times(about(s.yaw), ahead(s.bend * 0.3))
  // Legs reach only so far: if the feet are too low, the hips come down.
  let { hips } = s
  const [upper, lower] = [long(add(j['shin-l'], j['thigh-l'], -1)), long(add(j['foot-l'], j['shin-l'], -1))]
  const reach = (upper + lower) * 0.995
  for (const [i, n] of (['l', 'r'] as const).entries()) {
    const hip = add(hips, turn(pelvis, add(j[`thigh-${n}`], j.pelvis, -1)))
    const flat = Math.hypot(hip[0] - s.feet[i][0], hip[2] - s.feet[i][2])
    const most = s.feet[i][1] + Math.sqrt(Math.max(0.01, reach * reach - flat * flat))
    if (hip[1] > most) hips = [hips[0], hips[1] - (hip[1] - most), hips[2]]
  }
  put(0, pelvis, j.pelvis, hips)
  const middle = add(hips, turn(pelvis, add(j.chest, j.pelvis, -1)))
  const chest = times(times(about(s.yaw + s.twist), aside(s.side)), ahead(s.bend))
  put(1, chest, j.chest, middle)
  const neck = add(middle, turn(chest, add(j.head, j.chest, -1)))
  put(2, times(about(s.yaw + s.look[0]), ahead(-s.look[1])), j.head, neck)

  /** Two bones that reach from one place to another, with the joint between them towards `pole`. */
  function limb(bones: [number, number], names: [string, string, string], start: Vector, to: Vector, was: Vector, pole: Vector): { way: Vector } {
    const [a, b, c] = names.map((n) => j[n])
    const [one, two] = [long(add(b, a, -1)), long(add(c, b, -1))]
    const off = add(to, start, -1)
    const far = Math.min((one + two) * 0.998, Math.max(Math.abs(one - two) * 1.05, long(off)))
    const way = unit(off)
    const along = (one * one - two * two + far * far) / (2 * far)
    const out = Math.sqrt(Math.max(0, one * one - along * along))
    const side = unit(add(pole, way, -dot(pole, way)))
    const knee = add(add(start, way, along), side, out)
    const end = add(start, way, far)
    put(bones[0], carry(add(b, a, -1), was, add(knee, start, -1), side), a, start)
    put(bones[1], carry(add(c, b, -1), was, add(end, knee, -1), side), b, knee)
    return { way: unit(add(end, knee, -1)) }
  }
  for (const [i, n] of (['l', 'r'] as const).entries()) {
    const out = i ? 1 : -1
    const hip = add(hips, turn(pelvis, add(j[`thigh-${n}`], j.pelvis, -1)))
    const knees = turn(about(s.yaw), [out * 0.22, 0.12, -1])
    limb([9 + i, 11 + i], [`thigh-${n}`, `shin-${n}`, `foot-${n}`], hip, s.feet[i], [0, 0, -1], knees)
    put(13 + i, about(s.yaw - out * 0.16), j[`foot-${n}`], s.feet[i])

    const shoulder = add(middle, turn(chest, add(j[`arm-${n}`], j.chest, -1)))
    const { at, along } = s.hands[i]
    const names: [string, string, string] = [`arm-${n}`, `fore-${n}`, `hand-${n}`]
    const hand = unit(add(j[`tip-${n}`], j[`hand-${n}`], -1))
    // Closed fingers lie round something that runs along z, a little way inside of the palm.
    const palm = unit(cross([0, 0, -out], hand))
    const grip = add([hand[0] * 0.082, hand[1] * 0.082, hand[2] * 0.082], palm[0] * out < 0 ? palm : add([0, 0, 0], palm, -1), 0.03)
    const elbows = turn(times(about(s.yaw + s.twist * 0.7), ahead(s.bend * 0.6)), [out * 0.8, -0.5, 0.42])
    const thumb = turn(about(s.yaw), [out * 0.7, -0.5, 0.5])
    // First as if the wrist were where the hand holds, which tells how the hand must lie, then with the wrist in its place.
    // Trying more often would be closer, but then a hand can jump from one way of holding to another.
    const { way } = limb([3 + i, 5 + i], names, shoulder, at, [0, 0, 1], elbows)
    // A hand takes hold with its thumb up or inwards, and bends little at the wrist.
    const bar = dot(thumb, along) < 0 ? add([0, 0, 0], along, -1) : along
    const turned = carry([0, 0, 1], hand, bar, add(way, bar, -0.75 * dot(way, bar)))
    limb([3 + i, 5 + i], names, shoulder, add(at, turn(turned, grip), -1), [0, 0, 1], elbows)
    // The hand goes on where the arm ends, even if it could not reach that far.
    const row = from + (5 + i) * ROWS
    const [x, y, z] = j[`hand-${n}`]
    const end = [0, 4, 8].map((r) => into[row + r] * x + into[row + r + 1] * y + into[row + r + 2] * z + into[row + r + 3]) as Vector
    put(7 + i, turned, j[`hand-${n}`], end)
  }
}

export function mix(a: Stance, b: Stance, t: number): Stance {
  if (t <= 0) return a
  const line = (x: number, y: number) => x + (y - x) * t
  const hold = (x: Hold, y: Hold): Hold => ({ at: between(x.at, y.at, t), along: unit(between(x.along, dot(x.along, y.along) < 0 ? add([0, 0, 0], y.along, -1) : y.along, t)) })
  return {
    hips: between(a.hips, b.hips, t), yaw: line(a.yaw, b.yaw), bend: line(a.bend, b.bend), side: line(a.side, b.side), twist: line(a.twist, b.twist),
    look: [line(a.look[0], b.look[0]), line(a.look[1], b.look[1])],
    feet: [between(a.feet[0], b.feet[0], t), between(a.feet[1], b.feet[1], t)],
    hands: [hold(a.hands[0], b.hands[0]), hold(a.hands[1], b.hands[1])],
  }
}

// ---------------------------------------------------------------- what they do

/** Seconds, and whatever differs from one person to the next, 0 to 1. */
export interface Now {
  t: number
  seed: number
  /** How far the boat rolls to the left, and how far her wheel or tiller is over, -1 to 1. */
  roll: number
  helm: number
}
const TAU = 2 * Math.PI
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
/** Goes from one place to the next, resting at each: pairs of when, 0 to 1, and where. */
function path(t: number, stops: [number, Vector][]): Vector {
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) return between(stops[i - 1][1], stops[i][1], smooth((t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])))
  }
  return stops[stops.length - 1][1]
}
/** Wanders slowly between -1 and 1. */
const idle = (t: number, seed: number) => 0.6 * Math.sin(t * 0.37 + seed * 40) + 0.4 * Math.sin(t * 0.83 + seed * 17)

/** Standing at a place with the arms down. */
export function stand([x, y, z]: Vector, yaw: number, { t, seed, roll }: Now, apart = 0.17): Stance {
  const own = about(yaw)
  const spot = (v: Vector) => add([x, y, z], turn(own, v))
  const sway = 0.02 * idle(t * 1.7, seed)
  return {
    // Whoever stands on a rolling deck stays upright.
    hips: spot([sway - 0.24 * roll, 0.93, 0.02]), yaw, bend: 0.05 + 0.02 * Math.sin(t * 1.4 + seed * 9), side: -0.75 * roll, twist: 0.05 * idle(t * 0.7, seed + 0.3),
    look: [0.5 * idle(t * 0.6, seed), -0.04 + 0.05 * idle(t * 0.5, seed + 0.6)],
    feet: [spot([-apart, 0.085, 0.04]), spot([apart, 0.085, -0.03])],
    hands: [{ at: spot([-0.3, 0.8, -0.06]), along: turn(own, [0, 0, 1]) }, { at: spot([0.3, 0.8, -0.06]), along: turn(own, [0, 0, 1]) }],
  }
}
/** Sitting on something this high above the floor. */
export function sit([x, y, z]: Vector, yaw: number, high: number, now: Now, out = 0.44): Stance {
  const own = about(yaw)
  const spot = (v: Vector) => add([x, y, z], turn(own, v))
  const it = stand([x, y, z], yaw, now)
  return {
    ...it, hips: spot([0, high + 0.11, 0]), bend: 0.16 + 0.02 * Math.sin(now.t * 1.3 + now.seed * 9), side: -0.6 * now.roll,
    feet: [spot([-0.15, 0.085, -out]), spot([0.15, 0.085, -out - 0.05])],
    hands: [{ at: spot([-0.13, high + 0.21, -0.32]), along: turn(own, [1, 0, 0.35]) }, { at: spot([0.13, high + 0.21, -0.34]), along: turn(own, [1, 0, -0.35]) }],
  }
}

/** At a wheel whose middle is at `hub`, facing the bow. */
export function steers(floor: Vector, hub: Vector, wide: number, now: Now): Stance {
  const it = stand(floor, 0, now)
  const over = now.helm * 1.4 + 0.1 * Math.sin(now.t * 0.9 + now.seed * 5)
  const rim = (a: number): Hold => ({ at: [hub[0] - Math.cos(a) * wide, hub[1] + Math.sin(a) * wide, hub[2]], along: [Math.sin(a), Math.cos(a), 0] })
  // Hands let go and take the wheel again when they have turned too far.
  const near = (a: number) => Math.max(-0.6, Math.min(0.9, a))
  return { ...it, bend: 0.1, look: [0.35 * idle(now.t * 0.7, now.seed), -0.02], hands: [rim(near(0.25 + over)), rim(Math.PI - near(0.25 - over))] }
}

/** Two hands at a net that comes over the rail at `at`, from `way`: one pulls while the other reaches out. */
export function hauls(floor: Vector, yaw: number, at: Vector, way: Vector, pace: number, now: Now): Stance {
  const beat = now.t * pace + now.seed
  const it = stand(floor, yaw, now, 0.2)
  const side = turn(about(yaw), [1, 0, 0])
  const own = about(yaw)
  const back = turn(own, [0, 0, 1])
  const one = (k: number, out: number): Hold => {
    const p = (((beat + k * 0.5) % 1) + 1) % 1
    const base = add(at, side, out)
    return {
      at: path(p, [
        [0, add(add(base, way, 0.16), [0, 0.02, 0])],
        [0.55, add(add(base, back, 0.3), [0, -0.2, 0])],
        [0.72, add(add(base, back, 0.24), [0, -0.02, 0])],
        [0.88, add(base, [0, 0.12, 0])],
        [1, add(add(base, way, 0.16), [0, 0.02, 0])],
      ]),
      along: unit(add(side, way, 0.25)),
    }
  }
  const pull = Math.sin(beat * 2 * TAU + 0.6)
  return {
    ...it, hips: add(it.hips, turn(own, [0, -0.07 + 0.012 * pull, 0.06 + 0.05 * pull])), bend: 0.42 - 0.16 * pull, twist: 0.16 * Math.sin(beat * TAU), look: [0.12 * idle(now.t, now.seed), -0.42],
    hands: [one(0, -0.17), one(1, 0.17)],
    feet: [add(it.feet[0], turn(own, [0, 0, -0.13])), add(it.feet[1], turn(own, [0, 0, 0.16]))],
  }
}

/** Bends down over a heap at `from`, takes something out and throws it into a box at `to`. */
export function sorts(floor: Vector, yaw: number, from: Vector, to: Vector, now: Now): Stance {
  const p = (now.t / 3.4 + now.seed) % 1
  const it = stand(floor, yaw, now, 0.2)
  const rise = smooth(p / 0.2) - smooth((p - 0.78) / 0.2)
  const across = smooth((p - 0.25) / 0.3) - smooth((p - 0.72) / 0.22)
  const middle = between(from, to, across)
  const high = 0.2 + 0.18 * Math.sin(Math.PI * Math.min(1, across)) + 0.1 * rise
  const side = turn(about(yaw), [1, 0, 0])
  const own = about(yaw)
  const angle = Math.atan2(-(middle[0] - floor[0]), -(middle[2] - floor[2])) - yaw
  const turns = Math.atan2(Math.sin(angle), Math.cos(angle))
  return {
    ...it, hips: add(it.hips, turn(own, [0, -0.55 + 0.22 * rise, 0.12 - 0.04 * rise])), bend: 1.2 - 0.3 * rise, twist: turns * 0.6, look: [turns * 0.7, -0.9 + 0.2 * rise],
    hands: [{ at: add(add(middle, side, -0.12), [0, high, 0]), along: turn(own, [0.3, 0, 1]) }, { at: add(add(middle, side, 0.12), [0, high, 0]), along: turn(own, [-0.3, 0, 1]) }],
  }
}

/** Holds a rope that comes down from `top` to `foot`, and now and then pulls on it, hand over hand. */
export function pulls(floor: Vector, yaw: number, foot: Vector, top: Vector, now: Now): Stance {
  const work = smooth(Math.sin(now.t * 0.21 + now.seed * 30) * 3 + 0.4)
  const beat = now.t * 0.62 + now.seed
  const it = stand(floor, yaw, now, 0.2)
  const way = unit(add(top, foot, -1))
  const base = floor[1] + 1.2 - foot[1]
  const one = (k: number): Hold => {
    const p = (((beat + k * 0.5) % 1) + 1) % 1
    const up = p < 0.6 ? 0.42 - 0.72 * smooth(p / 0.6) : -0.3 + 0.72 * smooth((p - 0.6) / 0.4)
    return { at: add(add(foot, way, (base + 0.06 * (k ? 1 : -1) * (1 - work) + up * work) / Math.max(0.3, way[1])), turn(about(yaw), [0, 0, p >= 0.6 ? 0.07 * Math.sin((Math.PI * (p - 0.6)) / 0.4) * work : 0])), along: way }
  }
  const pull = work * Math.sin(beat * 2 * TAU)
  return { ...it, hips: add(it.hips, [0, -0.05 * work + 0.02 * pull, 0]), bend: 0.08 + 0.12 * work - 0.08 * pull, look: [0.1 * idle(now.t, now.seed), 0.35 - 0.2 * work], hands: [one(0), one(1)] }
}

/** At a tiller: `end` is where its end is now. Sitting if `seat` is above 0. */
export function tills(floor: Vector, yaw: number, end: Vector, along: Vector, seat: number, now: Now, left = true): Stance {
  const it = seat ? sit(floor, yaw, seat, now) : stand(floor, yaw, now)
  const hold = { at: end, along }
  const ahead_ = Math.atan2(Math.sin(-yaw), Math.cos(-yaw))
  return { ...it, ...(seat ? {} : { hips: add(it.hips, [0, -0.1, 0]), bend: 0.24 }), look: [ahead_ * 0.8 + 0.3 * idle(now.t * 0.5, now.seed), 0.06 + 0.1 * idle(now.t * 0.4, now.seed + 0.2)], twist: ahead_ * 0.25, hands: left ? [hold, it.hands[1]] : [it.hands[0], hold] }
}

/** Looks out with a hand over the eyes, the other on a rope or rail. */
export function watches(floor: Vector, yaw: number, holds: Vector | null, now: Now): Stance {
  const it = stand(floor, yaw, now)
  const shades = smooth(Math.sin(now.t * 0.17 + now.seed * 20) * 4 - 0.4)
  const own = about(yaw)
  const brow = add(floor, turn(own, [0.09, 1.68, -0.15]))
  const [l, r] = it.hands
  return { ...it, look: [0.6 * idle(now.t * 0.5, now.seed), 0.0], hands: [holds ? { at: holds, along: [0, 1, 0] } : l, { at: add(between(r.at, brow, shades), turn(own, [0.24, -0.05, -0.24]), Math.sin(Math.PI * shades)), along: unit(between(r.along, turn(own, [1, 0, 0.1]), shades)) }] }
}

/** Seconds that one stroke of the oars takes. */
export const STROKE = 2.9
/**
 * Where the oars are in a stroke: how far they are swung, as their blades go towards the bow, and how deep their blades
 * are dipped, radians.
 */
export function oars(t: number): { swing: number; dip: number; pull: number } {
  const p = (((t / STROKE) % 1) + 1) % 1
  // Slowly forward through the air, quickly back through the water.
  const pull = p < 0.42 ? smooth(p / 0.42) : 1 - smooth((p - 0.42) / 0.58)
  const wet = smooth(p / 0.06) - smooth((p - 0.4) / 0.07)
  return { swing: 0.62 - 0.84 * pull, dip: -0.07 + 0.24 * wet, pull }
}
/** Rows with the back to the bow. `handles` are where the oars' ends are now. */
export function rows(seat: Vector, handles: [Vector, Vector], pull: number, now: Now): Stance {
  const it = sit([seat[0], 0.05, seat[2]], Math.PI, seat[1] - 0.05, now, 0.62)
  // Seen from whoever rows, the oar on the boat's right is at the left hand.
  return {
    ...it, hips: add(it.hips, [0, 0, 0.02]), bend: 0.55 - 0.78 * pull, twist: 0, look: [0.12 * idle(now.t * 0.5, now.seed), 0.0],
    hands: [{ at: handles[1], along: [1, 0, 0] }, { at: handles[0], along: [1, 0, 0] }],
  }
}

/** A rod: where its handle is and which way it points. */
export interface Rod {
  at: Vector
  way: Vector
}
/** Fishes from a seat, facing `yaw`: waits, lifts the rod now and then, and reels in. */
export function angles(floor: Vector, yaw: number, high: number, now: Now): { stance: Stance; rod: Rod; reels: number } {
  const it = sit(floor, yaw, high, now)
  const own = about(yaw)
  const round = (now.t / 23 + now.seed) % 1
  const lifts = smooth((round - 0.62) / 0.03) - smooth((round - 0.93) / 0.04)
  const reels = smooth((round - 0.66) / 0.02) - smooth((round - 0.9) / 0.03)
  const rise = 0.22 + 0.03 * Math.sin(now.t * 0.8) + lifts * (0.42 + 0.12 * Math.sin(now.t * 2.6))
  const at = add(floor, turn(own, [0.05, high + 0.36 + 0.1 * lifts, -0.36]))
  const way = turn(own, [0.04, Math.sin(rise), -Math.cos(rise)])
  const crank = now.t * 9
  const reel = add(add(at, turn(own, [-0.085, -0.05, -0.01])), turn(own, [0, 0.035 * Math.sin(crank) * reels, 0.035 * Math.cos(crank) * reels]))
  const rest = add(floor, turn(own, [-0.14, high + 0.21, -0.3]))
  return {
    stance: { ...it, bend: 0.2 - 0.14 * lifts, look: [0.12 * idle(now.t * 0.4, now.seed), -0.22 + 0.2 * lifts], hands: [{ at: between(rest, reel, Math.max(reels, lifts * 0.9)), along: turn(own, [1, 0, 0]) }, { at, along: way }] },
    rod: { at, way }, reels,
  }
}

/** Waves to someone who is seen towards `towards`, 0 at the bow and more to port. The other hand keeps on with what it does. */
export function waves(it: Stance, towards: number, now: Now): Stance {
  const off = Math.atan2(Math.sin(towards - it.yaw), Math.cos(towards - it.yaw))
  const turns = Math.max(-1.25, Math.min(1.25, off))
  const face = about(it.yaw + turns * 0.7)
  const swing = Math.sin(now.t * 7.5 + now.seed * 6)
  const hand = add(it.hips, turn(face, [0.3 + 0.13 * swing, 0.93 - 0.05 * Math.abs(swing), -0.14]))
  return { ...it, bend: Math.min(it.bend, 0.12), twist: turns * 0.5, look: [turns, 0.05], hands: [it.hands[0], { at: hand, along: turn(face, [0.25 * swing, 0.15, 1]) }] }
}

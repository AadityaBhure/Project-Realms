/*
 * The other boats at sea, with people on them who work, steer, row, fish and wave. `fleet.ts` says where they are and
 * what they are about, `crew.ts` how people move, `draw.ts` how it all looks; the models come from `blender/`.
 */

import type { Bench, Moment } from '../bench.ts'
import type { Vector } from '../boat/shapes.ts'
import type { Context } from '../picture/gl.ts'
import type { View } from '../sea/water.ts'
import type { Joints, Now, Stance } from './crew.ts'
import { angles, bend, hauls, mix, oars, pulls, rows, ROWS, sit, sorts, stand, steers, tills, watches, waves } from './crew.ts'
import type { Colours, Figure } from './draw.ts'
import { createBoatDrawing, palette, still } from './draw.ts'
import type { Kind, Vessel } from './fleet.ts'
import { createFleet, HAULS } from './fleet.ts'
import type { Packed } from './models.ts'
import { load } from './models.ts'

const add = (a: Vector, b: Vector, much = 1): Vector => [a[0] + b[0] * much, a[1] + b[1] * much, a[2] + b[2] * much]
const cross = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: Vector): Vector => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const soft = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
/** Right, up and back of something that points this way, leans to port and lifts its bow. */
function axesOf(heading: number, roll: number, pitch: number): [Vector, Vector, Vector] {
  const back: Vector = [Math.sin(heading) * Math.cos(pitch), -Math.sin(pitch), Math.cos(heading) * Math.cos(pitch)]
  const level: Vector = [Math.cos(heading), 0, -Math.sin(heading)]
  const up = cross(back, level)
  const [c, s] = [Math.cos(roll), Math.sin(roll)]
  return [add(level.map((v) => v * c) as Vector, up, s), add(up.map((v) => v * c) as Vector, level, -s), back]
}
/** Three rows of a part that has turned by `yaw` and then leant, about a place, and may be mirrored or squeezed across. */
function part(into: Float32Array, i: number, [x, y, z]: Vector, yaw: number, lean = 0, across = 1) {
  const [c, s, a, b] = [Math.cos(yaw), Math.sin(yaw), Math.cos(lean), Math.sin(lean)]
  const m = [c * a * across, -c * b, s, b * across, a, 0, -s * a * across, s * b, c]
  for (let r = 0; r < 3; r++) into.set([m[3 * r], m[3 * r + 1], m[3 * r + 2], [x, y, z][r] - m[3 * r] * x - m[3 * r + 1] * y - m[3 * r + 2] * z], i * ROWS + r * 4)
}
const turn = (m: Float32Array, i: number, [x, y, z]: Vector) => [0, 4, 8].map((r) => m[i * ROWS + r] * x + m[i * ROWS + r + 1] * y + m[i * ROWS + r + 2] * z + m[i * ROWS + r + 3]) as Vector

/** Metres that a rowing boat goes in each second of a stroke. */
const STRIDE = 1.25
type Wear = 'fisher' | 'sailor' | 'hand'
interface Person {
  wears: Wear
  seed: number
  colours: Float32Array<ArrayBuffer>
  bones: Float32Array<ArrayBuffer>
  /** Whether the right hand is free to wave. */
  waves: boolean
  act(now: Now, boat: Boat): Stance
}
interface Boat {
  it: Vessel
  at: Vector
  axes: [Vector, Vector, Vector]
  roll: number
  pitch: number
  afloat: boolean
  colours: Float32Array<ArrayBuffer>
  parts: Float32Array<ArrayBuffer>
  crew: Person[]
  /** Places she has been, newest first: x, z, metres sailed, and seconds ago. */
  trail: { x: number; z: number; gone: number; old: number }[]
  /** Metres of net in the water. */
  out: number
  far: number
  /** Where the rod points, for its line. */
  rod: { tip: Vector; to: Vector } | null
}

/** Half her length and width where she floats, how long she takes to follow the water, s, how large and how high she is, m, and how old. */
const HULLS: Record<Kind, { long: number; wide: number; lazy: number; round: number; high: number; worn: number }> = {
  fisher: { long: 6.4, wide: 2.1, lazy: 0.7, round: 9.6, high: 3.2, worn: 0.75 },
  cutter: { long: 4, wide: 1.3, lazy: 0.45, round: 8, high: 4.6, worn: 0.1 },
  dhow: { long: 5, wide: 1.7, lazy: 0.55, round: 10.5, high: 5, worn: 0.35 },
  skiff: { long: 1.7, wide: 0.6, lazy: 0.16, round: 3.2, high: 0.8, worn: 0.3 },
}
/** What they are called through the telescope, and what they do. */
const NAMES: Record<Kind, string> = { fisher: 'A fishing boat', cutter: 'A gaff cutter', dhow: 'A dhow', skiff: 'A rowing boat' }
const DOES = { steams: 'on her way', hauls: 'hauling her net', rides: 'riding out the gale', sails: 'under sail', rows: 'being rowed', anchors: 'at anchor, fishing' }

const HULL_COLOURS: Record<Kind, Colours[]> = {
  fisher: [{ hull: [0.04, 0.14, 0.27], trim: [0.55, 0.5, 0.42] }, { hull: [0.3, 0.045, 0.035], trim: [0.6, 0.57, 0.5] }, { hull: [0.035, 0.085, 0.07], trim: [0.48, 0.4, 0.24] }],
  cutter: [{ hull: [0.62, 0.6, 0.54], sail: [0.36, 0.115, 0.055], stripe: [0.05, 0.1, 0.2] }, { hull: [0.02, 0.05, 0.1], sail: [0.68, 0.63, 0.52] }, { hull: [0.02, 0.065, 0.05], sail: [0.66, 0.6, 0.48] }],
  dhow: [{ hull: [0.21, 0.1, 0.045], trim: [0.05, 0.3, 0.33], sail: [0.63, 0.57, 0.45], stripe: [0.62, 0.6, 0.53], bottom: [0.42, 0.41, 0.37], canvas: [0.5, 0.4, 0.25], cloth: [0.45, 0.13, 0.06] }],
  skiff: [{ hull: [0.045, 0.24, 0.29], trim: [0.5, 0.06, 0.04] }, { hull: [0.6, 0.58, 0.5], trim: [0.05, 0.2, 0.36] }, { hull: [0.45, 0.26, 0.04], trim: [0.05, 0.16, 0.26] }],
}
const SKINS: Vector[] = [[0.55, 0.33, 0.23], [0.42, 0.24, 0.15], [0.27, 0.14, 0.08], [0.15, 0.08, 0.05]]
const HAIR: Vector[] = [[0.03, 0.02, 0.014], [0.1, 0.05, 0.025], [0.28, 0.26, 0.24], [0.2, 0.11, 0.045]]
const HATS: Vector[] = [[0.03, 0.055, 0.12], [0.35, 0.06, 0.04], [0.42, 0.3, 0.06], [0.07, 0.14, 0.1], [0.4, 0.39, 0.35]]
const COATS: Record<Wear, Vector[]> = {
  fisher: [[0.66, 0.27, 0.015], [0.62, 0.42, 0.03], [0.06, 0.2, 0.13]],
  sailor: [[0.34, 0.05, 0.035], [0.035, 0.07, 0.15], [0.5, 0.33, 0.05]],
  hand: [[0.6, 0.57, 0.5], [0.1, 0.24, 0.32], [0.42, 0.17, 0.05]],
}

/** What the boats need from the rest of Adrift. */
export interface Around {
  latitude: number
  /** How brightly lamps burn: 0 by day, 1 at night. */
  dark: number
  waves: number
  shallow(x: number, z: number): boolean
  isles: { x: number; z: number; round: number }[]
}

export function createBoats(context: Context, bench: Bench) {
  const { body } = bench
  const fleet = createFleet()
  const drawing = createBoatDrawing(context)
  const boats = new Map<Vessel, Boat>()
  const loaded = new Map<string, Packed | 'coming'>()
  let time = 0
  let figures: Figure[] = []
  let wakes: number[][] = []
  let lines: number[][] = []
  let lids: number[][] = []

  /** Fetches a model as soon as it is wanted. A boat that cannot be fetched is not there. */
  function wants(name: string): Packed | null {
    const it = loaded.get(name)
    if (it) return it === 'coming' ? null : it
    loaded.set(name, 'coming')
    load(name).then((packed) => {
      drawing.keep(name, packed)
      loaded.set(name, packed)
    }, () => undefined)
    return null
  }

  // ---------------------------------------------------------------- who is on board, and what they do

  const pick = <T>(all: T[], seed: number) => all[Math.floor((((Math.sin(seed * 127.1 + 1) * 43758.5) % 1) + 1) * 97) % all.length]
  function person(wears: Wear, seed: number, act: Person['act'], waves = true): Person {
    const skin = pick(wears === 'hand' ? SKINS.slice(1) : SKINS, seed)
    const coat = pick(COATS[wears], seed * 1.37)
    const colours: Colours = { skin, hair: pick(HAIR, seed * 2.1), hat: pick(HATS, seed * 3.3), coat }
    // On a dhow shirts are light, and trousers a cloth round the hips.
    if (wears === 'hand') Object.assign(colours, { shirt: coat, trousers: pick([[0.42, 0.4, 0.34], [0.13, 0.1, 0.08], [0.09, 0.13, 0.2]] as Vector[], seed * 1.9), hat: pick([[0.62, 0.6, 0.54], [0.48, 0.13, 0.06], [0.6, 0.4, 0.1]] as Vector[], seed * 4.7) })
    return { wears, seed, colours: palette(colours), bones: still(0), waves, act }
  }
  const WEST = -Math.PI / 2
  const crews: Record<Kind, (seed: number) => Person[]> = {
    fisher: (seed) => {
      const works = (boat: Boat) => boat.it.doing === 'hauls'
      const hauler = (z: number, reach: number, k: number) => person('fisher', (seed + k) % 1, (now, boat) => {
        const floor: Vector = [1.84, 0.665, z]
        return works(boat) && boat.out > 0.3 ? hauls(floor, WEST, [2.16, 1.6, z + reach], [1, 0.12, 0], HAULS / 0.62, now) : stand(floor, k > 0.5 ? 0 : WEST, now)
      }, k > 0.5)
      return [
        person('sailor', seed, (now) => steers([0.35, 0.755, 3.66], [0.35, 1.72, 3.36], 0.3, now)),
        hauler(-0.68, 0.3, 0.31),
        hauler(0.52, -0.3, 0.62),
        person('fisher', (seed + 0.17) % 1, (now, boat) => (works(boat) ? sorts([0.92, 0.665, -1.12], 0, [1.35, 0.76, -1.6], [0.52, 0.8, -1.66], now) : watches([-1.35, 0.665, -0.9], Math.PI / 2, null, now))),
      ]
    },
    cutter: (seed) => [
      person('sailor', seed, (now, boat) => tills([-0.44, 0.165, 3.55], WEST, turn(boat.parts, 3, [0, 1.055, 3.82]), [0, 0.05, 1], 0.3, now, false), false),
      person(seed > 0.5 ? 'fisher' : 'sailor', (seed + 0.41) % 1, (now) => {
        const [floor, busy]: [Vector, number] = [[0.12, 0.71, -2.08], soft(Math.sin(now.t * 0.09 + now.seed * 20) * 4)]
        return mix(watches(floor, Math.PI, null, now), pulls(floor, Math.PI, [0.12, 0.72, -1.74], [0.06, 6.8, -1.62], now), busy)
      }),
    ],
    dhow: (seed) => [
      person('hand', seed, (now, boat) => tills([-0.33, 1.655, 6.2], 0, turn(boat.parts, 3, [0, 2.4, 6.1]), [0, -0.1, 1], 0, now, false), false),
      person('hand', (seed + 0.29) % 1, (now) => pulls([0.27, 0.6, 1.16], 0, [0.3, 0.9, 0.95], [0.05, 8.1, -1.05], now)),
      person('hand', (seed + 0.55) % 1, (now) => sit([-0.2, 0.61, -3.6], 0, 0.5, now)),
      person('hand', (seed + 0.83) % 1, (now) => watches([0.35, 0.78, -5.0], 0.2, null, now)),
    ],
    skiff: (seed) => {
      let rod: ReturnType<typeof angles>['rod'] | null = null
      return [
        person('fisher', seed, (now, boat) => {
          const { it, parts } = boat
          const handles = ([-1, 1] as const).map((s, i) => turn(parts, 1 + i, [s * 0.18, 0.655, 0.62])) as [Vector, Vector]
          if (it.doing === 'rows') return rows([0, 0.27, 0.28], handles, oars(it.gone / STRIDE).pull, now)
          return sit([0, 0.05, 0.28], Math.PI, 0.24, now, 0.5)
        }),
        person('sailor', (seed + 0.37) % 1, (now, boat) => {
          // Fishes over the stern while they lie at anchor, and otherwise faces whoever rows.
          if (boat.it.doing === 'rows') {
            boat.rod = null
            return sit([0, 0.05, 1.55], 0, 0.27, now, 0.4)
          }
          const { stance, rod: held } = angles([0, 0.05, 1.55], Math.PI, 0.27, now)
          rod = held
          const back = unit(rod.way.map((v) => -v) as Vector)
          const right = unit(cross([0, 1, 0], back))
          const up = cross(back, right)
          for (let r = 0; r < 3; r++) boat.parts.set([right[r], up[r], back[r], rod.at[r]], 3 * ROWS + r * 4)
          const tip = add(rod.at, rod.way, 2.5)
          boat.rod = { tip, to: [tip[0] + 0.3 * Math.sin(now.t * 0.2), 0, tip[2] + 2.6 + 0.5 * Math.sin(now.t * 0.13)] }
          return stance
        }),
      ]
    },
  }

  function board(it: Vessel): Boat {
    const { x, z, seed } = it
    return {
      it, at: [x, 0, z], axes: axesOf(it.heading, 0, 0), roll: 0, pitch: 0, afloat: false, colours: palette(pick(HULL_COLOURS[it.kind], seed)), parts: still(4), crew: crews[it.kind](seed),
      trail: [], out: it.doing === 'hauls' ? 3.9 : 0, far: 1e9, rod: null,
    }
  }

  // ---------------------------------------------------------------- each picture

  /** Lies on the water, a little behind it in time, as heavy things do. */
  function floats(boat: Boat, dt: number) {
    const { it, axes } = boat
    const { long, wide, lazy } = HULLS[it.kind]
    const [s, c] = [Math.sin(it.heading), Math.cos(it.heading)]
    const high = (ahead: number, right: number) => bench.water(it.x - s * ahead + c * right, it.z - c * ahead - s * right)
    const [bow, stern, port, starboard, middle] = [high(long, 0), high(-long, 0), high(0, -wide), high(0, wide), high(0, 0)]
    const y = 0.22 * (bow + stern + port + starboard) + 0.12 * middle
    const pitch = Math.atan2(bow - stern, 2 * long) * 0.85
    const roll = it.leans + Math.atan2(starboard - port, 2 * wide) * 0.7
    const soon = boat.afloat ? 1 - Math.exp(-dt / lazy) : 1
    boat.afloat = true
    boat.pitch += (pitch - boat.pitch) * soon
    boat.roll += (roll - boat.roll) * soon
    boat.at = [it.x, boat.at[1] + (y - boat.at[1]) * soon, it.z]
    axes.splice(0, 3, ...axesOf(it.heading, boat.roll, boat.pitch))
  }
  const placed = ({ at, axes }: Boat, v: Vector) => add(add(add(at, axes[0], v[0]), axes[1], v[1]), axes[2], v[2])
  const inside = ({ at, axes }: Boat, v: Vector): Vector => {
    const off = add(v, at, -1)
    return [dot(off, axes[0]), dot(off, axes[1]), dot(off, axes[2])]
  }

  /** How sails, tillers, oars and nets stand now. */
  function sets(boat: Boat, dt: number) {
    const { it, parts } = boat
    if (it.kind === 'cutter' || it.kind === 'dhow') {
      const marks = (loaded.get(it.kind) as Packed).marks!
      // The belly of each sail is on the side away from the wind.
      const side = -Math.max(-1, Math.min(1, it.boom / 0.15))
      const luffs = 0.012 * Math.sin(time * 2.3 + it.seed * 9)
      part(parts, 1, marks.mast!, -it.boom + luffs, 0, side)
      if (it.kind === 'cutter') part(parts, 2, [0, 0, 0], 0, 0, side)
      part(parts, 3, marks.tiller!, -0.42 * it.helm)
    } else if (it.kind === 'skiff') {
      const [x, y, z] = (loaded.get('skiff') as Packed).marks!.lock!
      const { swing, dip } = it.doing === 'rows' ? oars(it.gone / STRIDE) : { swing: -1.18, dip: -0.1 }
      part(parts, 1, [-x, y, z], -swing, dip)
      part(parts, 2, [x, y, z], swing, -dip)
      if (it.doing === 'rows') parts.fill(0, 3 * ROWS, 4 * ROWS)
    } else {
      // The net goes out over the side when work begins, and its end comes in as it ends.
      const goal = it.doing === 'hauls' ? (it.left > 14 ? 3.9 : it.left * HAULS - 0.4) : -3
      boat.out += Math.max(-dt * 1.2, Math.min(dt * 0.7, goal - boat.out))
    }
  }

  /** The water she has stirred up, as strips of foam that widen and fade. */
  function wake(boat: Boat, dt: number) {
    const { it, trail } = boat
    const { long, wide } = HULLS[it.kind]
    for (const p of trail) p.old += dt
    const [ax, az] = [-Math.sin(it.heading), -Math.cos(it.heading)]
    if (!trail.length || it.gone - trail[0].gone > long * 0.3) trail.unshift({ x: it.x + ax * long, z: it.z + az * long, gone: it.gone, old: 0 })
    const lasts = it.kind === 'skiff' ? 9 : 22
    while (trail.length > 1 && trail[trail.length - 1].old > lasts) trail.pop()
    const strong = Math.min(1, Math.max(0, (it.speed - 0.5) / 2.4)) * (it.kind === 'skiff' ? 0.6 : 1)
    if (strong < 0.03 || boat.far > 700 || trail.length < 3) return
    const across = [-1, -0.62, 0, 0.62, 1]
    let last: number[][] | null = null
    for (const [i, p] of trail.entries()) {
      const next = trail[Math.min(i + 1, trail.length - 1)]
      const was = trail[Math.max(0, i - 1)]
      const way = unit([was.x - next.x, 0, was.z - next.z])
      const age = Math.min(1, p.old / lasts)
      // As wide as the hull beside it, and wider behind.
      const half = wide * Math.min(1, 0.25 + (it.gone - p.gone) / (long * 0.9)) + 0.12 + 0.24 * p.old
      const row = across.map((u) => {
        const [x, z] = [p.x - way[2] * u * half, p.z + way[0] * u * half]
        return [x, bench.water(x, z) + 0.035, z, strong * (i === 0 ? 0 : 1), u, p.gone, age, -half]
      })
      if (last) for (let k = 0; k < 4; k++) wakes.push(last[k], last[k + 1], row[k], row[k], last[k + 1], row[k + 1])
      last = row
    }
  }

  /** A thin line between two places, as wide as a pixel at least. */
  function line(view: View, a: Vector, b: Vector, thick: number) {
    const way = unit(add(b, a, -1))
    const ends = [a, b].map((p) => {
      const off = add(p, view.eye, -1)
      const far = Math.hypot(...off)
      const least = (1.1 * far * Math.tan(view.halfAngle)) / view.height
      const side = unit(cross(way, off))
      const half = Math.max(thick, least)
      return [-1, 1].map((k) => [...add(p, side, half * k), Math.max(0.12, Math.min(1, thick / half)), k, 0, 0, 1])
    })
    lines.push(ends[0][0], ends[0][1], ends[1][0], ends[1][0], ends[0][1], ends[1][1])
  }

  function step({ view, dt, t }: Moment, around: Around) {
    time = t
    const { x: wx, z: wz } = bench.wind()
    fleet.step(dt, { x: body.x, z: body.z, heading: body.heading, vx: body.vx, vz: body.vz, gaze: view.yaw, sees: Math.atan((Math.tan(view.halfAngle) * view.width) / view.height), wind: [wx, wz], ...around })
    for (const it of [...boats.keys()]) if (!fleet.ships.includes(it)) boats.delete(it)
    figures = []
    wakes = []
    lines = []
    lids = []
    let nearest: Boat | null = null
    const { dark } = around
    for (const it of fleet.ships) {
      const boat = boats.get(it) ?? board(it)
      boats.set(it, boat)
      const [model, crew] = [wants(it.kind), wants('crew')]
      if (!model || !crew) continue
      floats(boat, dt)
      sets(boat, dt)
      wake(boat, dt)
      const off = add(boat.at, view.eye, -1)
      const far = (boat.far = Math.hypot(...off))
      const { round, high, worn } = HULLS[it.kind]
      // Nothing is drawn behind the viewer, or so far off that it is less than a pixel.
      const [ax, az] = [-Math.sin(view.yaw), -Math.cos(view.yaw)]
      if (far > round * 2.5 && Math.abs(view.pitch) < 0.7 && off[0] * ax + off[2] * az < -round) continue
      /** How many pixels a metre there takes. */
      const pixels = view.height / (2 * Math.tan(view.halfAngle) * Math.max(1, far))
      if (pixels * high < 0.7) continue
      if (far < 170 && (!nearest || far < nearest.far)) nearest = boat
      const lamp: [number, number, number, number] = it.kind === 'fisher' ? [0, 3.3, 2.3, it.doing === 'hauls' ? 3.4 * dark : 0.8 * dark] : it.kind === 'cutter' ? [0, 1.6, 3.0, 0.16 * dark] : it.kind === 'dhow' ? [0.95, 3.15, 5.5, 0.5 * dark] : [0, 1.55, -2.25, 0.35 * dark]
      const same = { at: boat.at, axes: boat.axes, lamp, lit: [0.75 * dark, 1.3 * dark] as [number, number], shaded: false }
      figures.push({ ...same, model: it.kind, mesh: pixels > 11 ? 'near' : 'far', colours: boat.colours, bones: boat.parts, worn, net: it.kind === 'fisher' ? [it.hauled, boat.out] : undefined })
      if (pixels > 2.2) {
        const greets = Math.min(soft(it.greets / 0.8), soft((7 - it.greets) / 0.8))
        const towards = turned(Math.atan2(-(body.x - it.x), -(body.z - it.z)) - it.heading)
        for (const [i, one] of boat.crew.entries()) {
          const now: Now = { t: t + one.seed * 50, seed: one.seed, roll: boat.roll, helm: it.helm }
          let stance = one.act(now, boat)
          const w = one.waves && greets > 0 ? greets * soft((7 - it.greets) * 1.5 - i * 0.6) : 0
          if (w > 0) stance = mix(stance, waves(stance, towards, now), w)
          bend(crew.joints![one.wears] as Joints, stance, one.bones)
          figures.push({ ...same, model: 'crew', mesh: `${one.wears}-${pixels > 24 ? 'near' : 'far'}`, colours: one.colours, bones: one.bones, worn: 0 })
        }
      }
      if (boat.rod && pixels > 5) {
        const from = placed(boat, boat.rod.tip)
        const to = placed(boat, boat.rod.to)
        line(view, from, [to[0], bench.water(to[0], to[2]), to[2]], 0.0012)
      }
      const edge = model.marks?.lid
      if (edge && far < 400) {
        const sides = edge.map(([x, y, z]) => [placed(boat, [-x, y, z]), placed(boat, [x, y, z])])
        for (let i = 1; i < sides.length; i++) for (const p of [sides[i - 1][0], sides[i - 1][1], sides[i][0], sides[i][0], sides[i - 1][1], sides[i][1]]) lids.push([...p, 1, 0, 0, 0, 1])
      }
    }
    if (nearest) for (const f of figures) f.shaded = f.at === nearest.at
    shaded = nearest
  }
  let shaded: Boat | null = null

  return {
    fleet,
    step,
    /** All that can be seen now, the nearest first: what they are called and what they do, and how large. */
    get all() {
      return [...boats.values()].filter((b) => b.afloat).map((b) => ({ it: b.it, at: b.at, far: Math.hypot(b.at[0] - body.x, b.at[2] - body.z), wide: HULLS[b.it.kind].round, says: `${NAMES[b.it.kind]}, ${DOES[b.it.doing]}` })).sort((a, b) => a.far - b.far)
    },
    /** Lamps that shine from her, and which way she shows them: red to port, green to starboard, white astern. */
    lamps(eye: Vector): { at: Vector; colour: Vector; strong: number; size: number }[] {
      return [...boats.values()].filter((b) => b.afloat).flatMap((b) => {
        const from = inside(b, eye)
        const { kind, doing } = b.it
        const white: Vector = [1, 0.86, 0.62]
        if (kind === 'skiff') return [{ at: placed(b, [0, 1.6, -2.25]), colour: white, strong: 0.8, size: 0.3 }]
        const astern = from[2] > 0.4 * Math.abs(from[0])
        const side: { at: Vector; colour: Vector; strong: number; size: number }[] = astern
          ? [{ at: placed(b, kind === 'fisher' ? [0, 3.1, 5.8] : [0, kind === 'dhow' ? 3.2 : 1.5, 5.6]), colour: white, strong: 1.2, size: 0.3 }]
          : [{ at: placed(b, kind === 'fisher' ? [from[0] > 0 ? 1.36 : -1.36, 2.78, 2.95] : kind === 'dhow' ? [from[0] > 0 ? 2 : -2, 2.1, 3.6] : [from[0] > 0 ? 1.28 : -1.28, 2.3, -1.3]), colour: from[0] > 0 ? [0.1, 1, 0.4] : [1, 0.12, 0.05], strong: 1, size: 0.25 }]
        // Whoever fishes with nets shows a green light over a white one; and works in the light of a lamp.
        if (kind === 'fisher') side.push({ at: placed(b, [0, 5.95, 4.3]), colour: doing === 'hauls' ? [0.1, 1, 0.45] : white, strong: 1.4, size: 0.3 })
        if (kind === 'fisher' && doing === 'hauls') side.push({ at: placed(b, [0, 5.3, 4.3]), colour: white, strong: 1.4, size: 0.3 }, ...(from[2] < 2 ? [-0.95, 0.95].map((x) => ({ at: placed(b, [x, 3.19, 2.55]), colour: white, strong: 1.7, size: 0.35 })) : []))
        return side
      })
    },
    /** Those on the nearest boats wave and look, as when the horn sounds. */
    greet(it: Vessel) {
      it.greets = 7
      it.greeted = true
    },
    prepare: drawing.prepare,
    set lamp(to: Float32Array<ArrayBuffer>) { drawing.lamp = to },
    castShadow(light: Vector) {
      if (!shaded) return
      const { axes, it } = shaded
      const { round, high } = HULLS[it.kind]
      drawing.castShadow(figures, axes.map((a) => dot(a, light)) as Vector, [0, high, it.kind === 'cutter' ? -1 : 0], round, time)
    },
    solid: (view: View) => drawing.solid(view, figures, lids, time),
    air: (view: View) => drawing.air(view, figures, wakes, lines, time),
    boats,
    get figures() { return figures },
  }
}
export type Boats = ReturnType<typeof createBoats>

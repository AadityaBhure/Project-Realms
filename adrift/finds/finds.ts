/*
 * Things to find at sea: islands with lighthouses, bottles with letters, and dolphins. The chart
 * says what lies where; the rest here lets it be seen, heard, reached and run into.
 */

import type { Bench, Gaze, Moment } from '../bench.ts'
import { createBoats } from '../boats/boats.ts'
import type { Vector } from '../boat/shapes.ts'
import type { Kind } from '../boats/fleet.ts'
import type { Target } from '../boat/things.ts'
import type { Hands } from '../hands/hands.ts'
import type { Use } from '../hands/together.ts'
import type { Tools } from '../page/page.ts'
import type { Context } from '../picture/gl.ts'
import { EARTH } from '../picture/light.ts'
import type { View } from '../sea/water.ts'
import { createBottles, LETTERS } from './bottle.ts'
import { createChart } from './chart.ts'
import { createDolphins } from './dolphins.ts'
import type { Beam, Glow, Spray, Thing } from './draw.ts'
import { createDrawing } from './draw.ts'
import type { Found } from '../visit/journey.ts'
import type { Isle } from './isle.ts'
import { groundAt, shoreAt } from './isle.ts'
import { clear, touching } from './rocks.ts'
import { bottle, dolphin, LAMP, lighthouse } from './shapes.ts'
import type { Post, Shore } from './shore.ts'
import { createFindSounds } from './sounds.ts'

/** What the rest of Adrift lends. */
export interface Rest {
  /** Something is in the hands. */
  full(): boolean
  note(text: string): void
  splash(at: Vector, hard: number, moves: Vector): void
  /** How far one sees, km. */
  sight(): number
  /** Degrees north. */
  latitude(): number
}

/** How far off islands are drawn, and how far off their names can be told, m. */
const [SEEN, NAMED] = [13_000, 9000]
/** How far a boathook reaches from the eyes, m. */
const HOOK = 6.5
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
/** Half the angle of a lighthouse's beam, radians. */
const NARROW = 0.075
const WARM: Vector = [1, 0.84, 0.58]
/** What the water mirrors of other boats: how long, wide and high they stand on it, m, and in which colour. */
const MIRRORED: Record<Kind, { long: number; beam: number; high: number; colour: Vector }> = {
  fisher: { long: 7.4, beam: 2.4, high: 2.2, colour: [0.2, 0.22, 0.24] },
  cutter: { long: 4.4, beam: 1.6, high: 7, colour: [0.42, 0.32, 0.25] },
  dhow: { long: 5.4, beam: 2.2, high: 6.5, colour: [0.45, 0.4, 0.32] },
  skiff: { long: 2.2, beam: 0.9, high: 0.6, colour: [0.12, 0.16, 0.17] },
}

const add = (a: Vector, b: Vector, much = 1): Vector => [a[0] + b[0] * much, a[1] + b[1] * much, a[2] + b[2] * much]
const cross = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vector): Vector => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
/** Right, up and back of something that points this way, 0 to -z, and leans to port and lifts its bow. */
function axesOf(heading: number, roll = 0, pitch = 0): [Vector, Vector, Vector] {
  const back = [Math.sin(heading) * Math.cos(pitch), -Math.sin(pitch), Math.cos(heading) * Math.cos(pitch)] as Vector
  const level: Vector = [Math.cos(heading), 0, -Math.sin(heading)]
  const up = cross(back, level)
  const [c, s] = [Math.cos(roll), Math.sin(roll)]
  return [add(level.map((v) => v * c) as Vector, up, s), add(up.map((v) => v * c) as Vector, level, -s), back]
}
export const distance = (m: number) => (m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(m < 5000 ? 1 : 0)} km`)

export function createFinds(context: Context, shore: Shore, bench: Bench, hands: Hands, rest: Rest, found: Found) {
  const { body, afloat, ship, things } = bench
  const { person } = things
  const chart = createChart(27, found.begins)
  const drawing = createDrawing(context)
  const dolphins = createDolphins()
  const boats = createBoats(context, bench)
  const bottles = createBottles()
  let on = true
  let gaze: Gaze = { eye: [0, 2, 0], ahead: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0] }
  let said = { text: '', left: 0 }
  const say = (text: string, secs = 5) => (said = { text, left: secs })
  let status: HTMLElement | null = null

  for (const [name, shape] of Object.entries({ lighthouse: lighthouse(), bottle: bottle(), dolphin: dolphin() })) drawing.keep(name, shape)

  // ---------------------------------------------------------------- islands and lighthouses

  let near: { isle: Isle; far: number }[] = []
  let looked = 1
  /** Those that were already written down. */
  const met = new Set(found.met)
  let seconds = 0
  let dark = 0
  let waves = 0.5
  let sun: Vector = [0, 1, 0]
  let glows: Glow[] = []
  let beams: Beam[] = []
  let sprays: (Spray & { v: Vector; age: number; life: number; most: number })[] = []
  let owed = 0
  let rubbed = 0
  let blows = 12

  const shallow = (x: number, z: number) => on && chart.around(x, z, 260).some(({ isle, far }) => far < isle.round * 1.7 + 40)
  /** A place in words, from the boat. */
  function whereabouts(x: number, z: number): string {
    const [dx, dz] = [x - body.x, z - body.z]
    const point = POINTS[Math.round((((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360) / 45) % 8]
    return `${distance(Math.hypot(dx, dz))} to the ${point}`
  }

  /** The turning light: how brightly it shines towards the eyes now, and its beams. */
  function shine(isle: Isle, eye: Vector, bright: number) {
    const { flashes, every } = isle.light!
    const at: Vector = [isle.at[0], isle.high + 0.6 + LAMP, isle.at[1]]
    const to = add(eye, at, -1)
    const far = Math.hypot(...to)
    const seen = Math.atan2(to[0], to[2])
    let strong = 0.05
    for (let i = 0; i < flashes; i++) {
      // Panels of the lens close together make a group of flashes.
      const angle = ((seconds / every) * 2 * Math.PI + i * 0.55 + isle.seed) % (2 * Math.PI)
      const off = Math.atan2(Math.sin(seen - angle), Math.cos(seen - angle))
      strong += Math.exp(-((off / NARROW) ** 2))
      if (far < 5000 && bright > 0.1) beams.push({ at, way: [Math.sin(angle), -0.004, Math.cos(angle)], strong: 0.1 * bright * bright * Math.min(1, 1.4 - far / 5000), long: Math.min(700, 400 * rest.sight()) })
    }
    const mist = Math.exp((-far * 0.0022) / Math.max(0.4, rest.sight()))
    glows.push({ at, colour: WARM, strong: 14 * bright * strong * mist, size: 3.2 + 5 * strong, least: 5 + 9 * Math.min(1, strong) })
    return { at, strong: strong * bright * mist, far }
  }

  /** Where the nearest rocks are, seen from the boat, and what waves do there. */
  function surf(dt: number) {
    const one = near[0]
    if (!one || one.far > one.isle.round + 900 || !drawing.carved(one.isle)) return sounds.surf(null, 0)
    const { isle } = one
    const angle = Math.atan2(body.z - isle.at[1], body.x - isle.at[0])
    const edge = shoreAt(isle, angle)
    const there: Vector = [isle.at[0] + Math.cos(angle) * edge, 0, isle.at[1] + Math.sin(angle) * edge]
    sounds.surf(ship.aboard(there), waves)
    const { x, z } = bench.wind()
    owed += dt * Math.max(0, waves - 0.45) * 2.2
    while (owed > 1) {
      owed--
      // Mostly where the wind drives the waves onto it, and on the side that can be seen.
      const a = Math.atan2(-z, -x) + (Math.random() + Math.random() - 1) * 1.9
      const r = shoreAt(isle, a) + 1
      const [sx, sz] = [isle.at[0] + Math.cos(a) * r, isle.at[1] + Math.sin(a) * r]
      const hard = Math.min(2.2, waves) * (0.5 + 0.7 * Math.random())
      for (let k = 0; k < 3 && sprays.length < 40; k++) {
        sprays.push({
          at: [sx + (Math.random() - 0.5) * 5, 0.2, sz + (Math.random() - 0.5) * 5], v: [Math.cos(a) * -1.2 + x * 0.1, 2.2 + 3 * hard * (0.6 + 0.5 * Math.random()), Math.sin(a) * -1.2 + z * 0.1],
          size: 0.8 + 0.7 * hard, thick: 0, seed: Math.random(), age: 0, life: 1.2 + 0.9 * hard, most: 0.5 + 0.3 * Math.random(),
        })
      }
    }
  }
  function fly(dt: number) {
    for (const s of sprays) {
      s.age += dt
      s.v[1] -= 6.5 * dt
      s.at = add(s.at, s.v, dt)
      s.size += dt * 1.1
      const t = Math.min(1, s.age / s.life)
      s.thick = s.most * Math.min(1, t * 7) * (1 - t) ** 1.2
    }
    sprays = sprays.filter((s) => s.age < s.life)
  }

  function rocks(dt: number) {
    const isle = near[0]?.isle ?? null
    const hit = touching(on ? isle : null, body, afloat.mass, afloat.rock)
    rubbed = Math.max(0, rubbed - dt)
    if (!hit) return
    if (!rubbed) {
      bench.sounds.strike('wood', { name: 'loose-crate', on: 'side', at: hit.at, speed: 1 + 1.6 * hit.hard })
      if (hit.hard > 0.7) body.slam = Math.max(body.slam, Math.min(0.9, hit.hard / 4))
      if (said.left <= 0) rest.note(`Touched the rocks of ${isle!.name}.`)
      say(things.drive.throttle > 0 ? 'Rocks under her keel! Go astern' : 'She lies on the rocks. Go astern to get off', 6)
    }
    rubbed = 2.5
  }

  // ---------------------------------------------------------------- the horn, and who answers

  let answers = -1
  /** The nearest boat that would hear it. */
  const hears = () => (on ? boats.all.find(({ far, it }) => far < 900 && it.kind !== 'skiff') : undefined)
  const sounds = createFindSounds(() => {
    if (!on) return
    // Everyone near looks up and waves, and one of them has a horn as well.
    for (const { it, far } of boats.all) if (far < 400) boats.greet(it)
    if (hears() && answers < 0) answers = 2.6
  })
  function greets(dt: number) {
    if (answers < 0) return
    answers -= dt
    const one = hears()
    if (answers >= 0 || !one) return
    sounds.answer(ship.aboard([one.at[0], one.at[1] + 2, one.at[2]]))
    say('They answer', 4)
    if (!met.has('sail')) rest.note('Sounded the horn to another boat, and she answered.')
    met.add('sail')
  }

  // ---------------------------------------------------------------- bottles and letters

  let open = 0
  let reading = false
  /** Those that were read come round again only after all the others. */
  const read = found.letters.filter((i) => i < LETTERS.length)
  const waiting = [...LETTERS.map((_, i) => i).filter((i) => !read.includes(i)).sort(() => Math.random() - 0.5), ...read]
  function take() {
    const which = waiting.shift()!
    waiting.push(which)
    read.splice(0, read.length, ...read.filter((i) => i !== which), which)
    const [light] = chart.around(body.x, body.z, 40_000).filter(({ isle }) => isle.light)
    const letter = LETTERS[which](light ? `${light.isle.name}, ${whereabouts(...light.isle.at)} from here` : 'keep the wind on your cheek and go on looking')
    drawing.write(written(letter.text, letter.from))
    bottles.take()
    sounds.pop([gaze.eye[0], gaze.eye[1] - 0.4, gaze.eye[2]])
    setTimeout(() => sounds.rustle(gaze.eye), 500)
    rest.note(`Fished a bottle out of the sea and read a letter ${letter.about}.`)
    reading = true
  }
  const usual = () => person.doing === 'walk' && !things.gliding && !hands.busy && !hands.holds && !rest.full()
  /** Which find lies along a line of sight. */
  function spots(from: Vector, way: Vector): Target | null {
    const { bottle: it } = bottles
    const scope = person.doing === 'scope'
    if (it) {
      const at = ship.aboard([it.x, bench.water(it.x, it.z) + 0.25, it.z])
      const to = add(at, from, -1)
      const far = Math.hypot(...to)
      const off = Math.hypot(...cross(unit(to), way))
      const ahead = to[0] * way[0] + to[1] * way[1] + to[2] * way[2] > 0
      if (ahead && off < Math.max(0.035, 0.7 / far) && far < 150 && bench.walker.sight(from, way) > Math.min(far - 0.6, 12)) {
        const target = (label: string, act?: () => void): Target => ({ name: 'bottle', part: 'none', label, act })
        if (far < HOOK && usual()) {
          if (Math.abs(body.speed) > 3.2) return target('Too fast to reach the bottle. Slow down')
          return target('Fish the bottle out with the boathook', take)
        }
        return target(far < 30 ? 'A bottle with a letter in it. Come closer' : `A bottle with a red flag, ${Math.round(far / 10) * 10} m away`)
      }
    }
    // Names are for whoever looks through the telescope.
    if (!scope) return null
    const out = ship.out(way)
    const all = near.filter(({ far }) => far < NAMED).map(({ isle, far }) => ({ label: `${isle.name}${isle.light ? ', a lighthouse' : ''}, ${distance(far)} away`, x: isle.at[0], z: isle.at[1], wide: isle.round, far }))
    for (const { it, far, wide, says } of boats.all) all.push({ label: `${says}, ${distance(far)} away`, x: it.x, z: it.z, wide, far })
    const yaw = Math.atan2(out[0], out[2])
    const [found] = all.filter((one) => {
      const off = Math.atan2(one.x - body.x, one.z - body.z) - yaw
      return Math.abs(out[1]) < 0.12 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < one.wide / one.far + 0.015
    }).sort((a, b) => a.far - b.far)
    return found ? { name: 'said', label: found.label, low: true } : null
  }

  // ---------------------------------------------------------------- each picture

  let solids: Thing[] = []
  let swimming: Thing[] = []
  let paperReads = 0

  /** Before each picture, once the weather is known. */
  function step(moment: Moment, toSun: Vector) {
    const { view, dt, state } = moment
    seconds += dt
    waves = Math.hypot(state.swellHeight, 0.021 * Math.min(state.wind, 25) ** 2)
    sun = toSun
    // Eyes used to daylight hardly notice a lamp.
    const [, , , lamps] = ship.lamps
    dark = Math.min(1, Math.max(0, (lamps - 0.1) / 0.5))
    glows = []
    beams = []
    solids = []
    swimming = []
    if (said.left > 0) said.left -= dt
    open = Math.min(1, Math.max(0, open + (reading ? dt / 0.55 : -dt / 0.3)))
    paperReads = 0.1 + 0.32 * lamps
    if (!on) {
      afloat.rock.force.fill(0)
      sounds.surf(null, 0)
      sounds.engine(null, 0)
      Object.assign(shore, { isle: null, posts: [] })
      shore.lantern(0, 0, 0, 0)
      return
    }
    if ((looked += dt) > 0.5 || !near.length) {
      looked = 0
      near = chart.around(body.x, body.z, SEEN)
      tell()
      const [one] = near
      if (one && one.far < 700 && !met.has(one.isle.name)) {
        met.add(one.isle.name)
        rest.note(`${one.isle.name} close by${one.isle.light ? ', with its lighthouse' : ''}.`)
      }
    }
    for (const one of near) one.far = Math.hypot(one.isle.at[0] - body.x, one.isle.at[1] - body.z)
    // The nearest is worked out first, a little in every picture.
    for (const { isle } of near) if (!drawing.carve(isle, 1.5)) break

    // Lamps burn from dusk on, and in fog.
    const fog = rest.sight() < 3
    const bright = Math.max(dark, fog ? 0.25 : 0)
    let nearest: ReturnType<typeof shine> | null = null
    for (const { isle, far } of near) {
      if (!isle.light || !drawing.carved(isle)) continue
      const burns = bright > 0.02
      const shown = burns ? shine(isle, view.eye, bright) : null
      nearest ??= shown
      if (far < 9000) solids.push({ shape: 'lighthouse', at: [isle.at[0], isle.high + 0.6, isle.at[1]], axes: axesOf(isle.seed), lit: [burns ? 1.2 * bright + 1.5 * Math.min(1, shown!.strong) : 0, 0.9 * dark] })
    }
    const [first] = near
    const close = first && first.far < 4000 && drawing.carved(first.isle) ? first.isle : null
    shore.isle = close
    if (nearest && nearest.far < 9000) shore.lantern(nearest.at[0], nearest.at[1] - nearest.far ** 2 / (2 * EARTH), nearest.at[2], 0.55 * nearest.strong)
    else shore.lantern(0, 0, 0, 0)
    if (fog && first?.isle.light && first.far < 6000 && (blows -= dt) < 0) {
      blows = 32
      sounds.fog(ship.aboard([first.isle.at[0], 20, first.isle.at[1]]))
    }
    surf(dt)
    fly(dt)
    rocks(dt)
    greets(dt)

    const { x: wx, z: wz } = bench.wind()
    bottles.step(dt, body.x, body.z, body.vx, body.vz, bench.flows, shallow)
    const { bottle: it } = bottles
    if (it) {
      const [y, a, b] = [bench.water(it.x, it.z), bench.water(it.x + 0.6, it.z), bench.water(it.x, it.z + 0.6)]
      // It leans with the water, and the wind in its flag pushes it over a little.
      const up = unit([-(a - y) / 0.6 + 0.14 * Math.sin(seconds * 1.7 + it.seed * 9) + 0.015 * wx, 1, -(b - y) / 0.6 + 0.12 * Math.sin(seconds * 1.3) + 0.015 * wz])
      const flat = unit([wx + 1e-3, 0, wz])
      const back = unit(cross(flat, up))
      solids.push({ shape: 'bottle', at: [it.x, y + 0.03, it.z], axes: [cross(up, back), up, back] })
    }

    dolphins.step(dt, body.speed, waves)
    const [s, c] = [Math.sin(body.heading), Math.cos(body.heading)]
    const world = (x: number, z: number): [number, number] => [body.x + x * c + z * s, body.z - x * s + z * c]
    for (const d of dolphins.pod) {
      const [x, z] = world(d.x, d.z)
      const level = bench.water(x, z)
      const v: Vector = [d.v[0] * c + d.v[2] * s + body.vx, d.v[1], -d.v[0] * s + d.v[2] * c + body.vz]
      const flat = Math.hypot(v[0], v[2])
      if (flat > 0.3) swimming.push({ shape: 'dolphin', at: [x, level + d.y, z], axes: axesOf(Math.atan2(-v[0], -v[2]), 0.25 * Math.sin(d.beat * 0.13 + 9 * d.seed), Math.atan2(v[1], Math.max(3.4, flat))), size: d.size, swims: [d.beat, level] })
    }
    for (const { what, x, z, hard } of dolphins.signs.splice(0)) {
      const [wide, deep] = world(x, z)
      const at: Vector = [wide, bench.water(wide, deep), deep]
      const there = ship.aboard(at)
      if (what === 'breath') sounds.breath(there)
      else sounds.falls(there, hard)
      rest.splash(at, what === 'breath' ? 0.05 : 0.32 * hard, [body.vx * 0.7, 0, body.vz * 0.7])
    }
    if (dolphins.pod.length && !met.has('dolphins')) {
      met.add('dolphins')
      rest.note(`Dolphins at the bow, ${['three', 'four', 'five'][dolphins.pod.length - 3]} of them.`)
    }

    const posts: Post[] = []
    if (close?.light) posts.push({ at: close.at, wide: 2.4, high: close.high + 22, colour: [0.62, 0.5, 0.46] })
    const isles = near.filter(({ far }) => far < 2500).map(({ isle }) => ({ x: isle.at[0], z: isle.at[1], round: isle.round }))
    boats.step(moment, { latitude: rest.latitude(), dark, waves, shallow, isles })
    for (const { at, colour, strong, size } of dark > 0.05 ? boats.lamps(view.eye) : []) glows.push({ at, colour, strong: strong * 1.6 * dark, size, least: 3.5 })
    const others = boats.all
    // The water mirrors whatever is nearest.
    for (const { it, at, far } of others) {
      if (far > 1500 || posts.length > 1) break
      const { long, beam, high, colour } = MIRRORED[it.kind]
      const seen = Math.atan2(at[0] - view.eye[0], at[2] - view.eye[2]) - it.heading
      posts.push({ at: [at[0], at[2]], wide: long * Math.abs(Math.sin(seen)) + beam * Math.abs(Math.cos(seen)), high, colour })
    }
    shore.posts = posts
    const works = others.find(({ it }) => it.kind === 'fisher')
    sounds.engine(works ? ship.aboard([works.at[0], works.at[1] + 1, works.at[2]]) : null, works?.it.doing === 'steams' ? 1 : 0.6)
    const [close_] = others
    if (close_ && close_.far < 260 && !met.has(close_.it.kind)) {
      met.add(close_.it.kind)
      rest.note(`Close by: ${close_.says.replace(/^A/, 'a')}.`)
    }
    // Without a lighthouse near, a lamp on another boat lies on the water.
    if (!nearest && works && works.it.doing === 'hauls' && works.far < 900) shore.lantern(works.at[0], works.at[1] + 3.3, works.at[2], 0.05 * dark)
    shore.posts = posts
  }

  function tell() {
    if (!status) return
    const [one] = near
    const parts = [one ? `${one.isle.name}${one.isle.light ? ' (lighthouse)' : ''}: ${whereabouts(...one.isle.at)}.` : 'Nothing but water for 13 km around.']
    for (const { it, says } of boats.all.slice(0, 2)) parts.push(`${says}: ${whereabouts(it.x, it.z)}.`)
    const text = on ? parts.join(' ') : ''
    if (status.textContent !== text) status.textContent = text
  }

  const all = {
    sounds: sounds.own,
    step,
    /** What was met so far, to be kept for the next visit. */
    kept: (): Found => ({ begins: found.begins, met: [...met], letters: read }),
    /** What lies nearest, in a sentence. */
    nearest(): string {
      const [one] = on ? chart.around(body.x, body.z, SEEN) : []
      return one ? `${one.isle.name}${one.isle.light ? ' and its lighthouse lie' : ' lies'} ${whereabouts(...one.isle.at)}.` : ''
    },
    /** Moves the boat off any rocks that she was left on. */
    float() {
      const push = { force: [0, 0, 0] as [number, number, number], ahead: 0, up: 0 }
      const [one] = chart.around(body.x, body.z, 400)
      for (let i = 0; one && i < 600 && touching(one.isle, { ...body, y: -0.6, vx: 0, vz: 0 }, 1, push); i++) {
        const [x, z] = [body.x - one.isle.at[0], body.z - one.isle.at[1]]
        const far = Math.hypot(x, z) || 1
        body.x += (0.5 * x) / far
        body.z += (0.5 * z) / far
      }
    },
    /** The nearest place to swim that is free of rocks. */
    clear: (x: number, z: number) => clear(on ? near[0]?.isle ?? null : null, x, z),
    prepare() {
      drawing.prepare()
      boats.prepare()
    },
    /** Shadows on the nearest boat, from the brighter of sun and moon. */
    castShadow(from: Vector) {
      if (on) boats.castShadow(from)
    },
    /**
     * Makes the nearest island, once all shaders are there: in Firefox whatever is large has to wait for them, with the
     * page standing still.
     */
    rise() {
      // Whoever arrives should see the first lighthouse at once, not a moment later.
      const [first] = chart.around(body.x, body.z, SEEN)
      if (first) drawing.carve(first.isle, 2000)
    },
    /** Solid things, with the boat and before the water. */
    solid(view: View) {
      if (!on) return
      drawing.lamp = lampFrom(view)
      const wash = Math.min(2.6, 0.75 * waves)
      for (const { isle, far } of near) {
        if (far > SEEN) continue
        drawing.isle(view, isle, sun, isle.light ? 0.02 * dark : 0, wash)
      }
      drawing.solid(view, solids, seconds)
      boats.lamp = drawing.lamp
      boats.solid(view)
    },
    /** What is seen through the water or through itself, after the water and the sky. */
    air(view: View) {
      if (!on) return
      drawing.solid(view, swimming, seconds)
      boats.air(view)
      drawing.spray(view, sprays)
      drawing.lights(view, glows, beams)
    },
    /** What is held before the eyes, last of all. */
    held(view: View) {
      if (open > 0) drawing.paper(view, { ahead: ship.out(gaze.ahead), right: ship.out(gaze.right), up: ship.out(gaze.up) }, open, paperReads)
    },
    /** `more` is for what is seldom changed. */
    controls(tools: Tools, more: Tools) {
      status = tools.note()
      more.tick('Islands, boats, dolphins and bottles', on, (to) => {
        on = to
        near = []
        tell()
      })
      tell()
    },
    use: {
      aim(from, way, next) {
        if (reading) return { name: 'said', label: 'Click to fold the letter up', low: true }
        const found = next()
        if (!on || found?.act) return found
        const spot = spots(from, way)
        if (spot) return spot
        return said.left > 0 ? { name: 'said', label: said.text } : found
      },
      press(target, next) {
        if (reading) {
          reading = false
          sounds.rustle(gaze.eye)
          return true
        }
        if (target?.name === 'bottle') {
          target.act?.()
          return true
        }
        return next()
      },
      pulls: (target, next) => !reading && target?.name !== 'bottle' && next(),
      step(_dt, now) {
        gaze = now
      },
    } satisfies Use,
  }
  function lampFrom(view: View): Float32Array<ArrayBuffer> {
    const [x, y, z] = ship.place([0, 2.95, -2.3])
    return new Float32Array([x - view.eye[0], y - view.eye[1], z - view.eye[2], ship.lamps[1] * ship.lamps[3]])
  }
  // For automated checks; not in the published site.
  if (import.meta.env.DEV) {
    Object.assign(window, {
      __finds: {
        chart, dolphins, boats, bottles, take, drawing, spots, usual, groundAt, sounds, shore,
        get near() { return near }, get glows() { return glows }, get dark() { return dark }, get said() { return said }, get reading() { return reading },
        at: (to: number) => (seconds = to), now: () => seconds, get solids() { return solids }, get swimming() { return swimming }, get sprays() { return sprays },
      },
    })
  }
  return all
}

/** A letter by hand on old paper. */
function written(text: string, from: string): HTMLCanvasElement {
  const [w, h] = [900, 1215]
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#e9dcbd'
  pen.fillRect(0, 0, w, h)
  const edge = pen.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.72)
  edge.addColorStop(0, 'rgba(150, 105, 50, 0)')
  edge.addColorStop(1, 'rgba(130, 85, 35, 0.4)')
  pen.fillStyle = edge
  pen.fillRect(0, 0, w, h)
  const hand = '"Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Neue", cursive'
  pen.fillStyle = '#10152b'
  /** The lines of the letter when it is written so large. */
  const rows = (size: number) => {
    pen.font = `${size}px ${hand}`
    return text.split('\n').flatMap((part) => {
      const all: string[] = []
      let row = ''
      for (const word of part.split(' ')) {
        const longer = row ? `${row} ${word}` : word
        if (row && pen.measureText(longer).width > w - 160) {
          all.push(row)
          row = word
        } else row = longer
      }
      return [...all, row]
    })
  }
  const tall = (size: number) => rows(size).reduce((sum, row) => sum + size * (row ? 1.52 : 0.6), 0) + 2.4 * size
  // As large as the sheet allows.
  let size = 56
  while (size > 30 && tall(size) > h - 190) size--
  const all = rows(size)
  let y = 70 + size
  let k = 0
  const line = (words: string, x = 84) => {
    pen.save()
    pen.translate(x, y + 2 * Math.sin(k * 2.1))
    pen.rotate(0.006 * Math.sin(k++ * 1.7))
    pen.fillText(words, 0, 0)
    pen.restore()
    y += size * 1.52
  }
  for (const row of all) {
    if (row) line(row)
    else y += size * 0.6
  }
  y += size * 0.7
  line(from, Math.max(84, w - 100 - pen.measureText(from).width))
  return canvas
}

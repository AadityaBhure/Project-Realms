/*
 * The other boats and what they are about: a fishing boat steams from place to place and hauls her net, a cutter and a
 * dhow sail past, and two people fish from a rowing boat near an island. There is one of each at most. They come and go
 * where nobody looks, keep clear of rocks and of the yacht, and wave to her. Needs no browser.
 */

export type Kind = 'fisher' | 'cutter' | 'dhow' | 'skiff'
export type Doing = 'steams' | 'hauls' | 'rides' | 'sails' | 'rows' | 'anchors'

export interface Vessel {
  kind: Kind
  x: number
  z: number
  /** The way she points, as for the yacht: 0 to the north, more to port. */
  heading: number
  speed: number
  doing: Doing
  /** Seconds left of it. */
  left: number
  /** Which way she wants to go, or where. */
  course: number
  goal: [number, number] | null
  /** How often she will still stop and work before she leaves. */
  rounds: number
  /** How far she leans away from the wind, radians, and how far her sails are out, more to port. */
  leans: number
  boom: number
  /** How far the wheel or tiller is over, -1 to 1. */
  helm: number
  /** Metres of net that came in, and metres sailed. */
  hauled: number
  gone: number
  /** Seconds that her people still wave, and whether they did so at this meeting. */
  greets: number
  greeted: boolean
  seed: number
}
export interface Around {
  x: number
  z: number
  heading: number
  /** How fast the yacht goes, m/s. */
  vx: number
  vz: number
  /** The way someone looks, as headings are given, and how wide they see, radians. */
  gaze: number
  sees: number
  /** How it blows, m/s, and how high the waves are, m. */
  wind: [number, number]
  waves: number
  /** Degrees north. Dhows sail in warm seas. */
  latitude: number
  /** Whether a boat could not go there, such as near an island. */
  shallow(x: number, z: number): boolean
  isles: { x: number; z: number; round: number }[]
}

/** Half of each boat's length and width, m. */
export const SIZES: Record<Kind | 'yacht', [number, number]> = { fisher: [8.6, 2.7], cutter: [5.7, 1.8], dhow: [7.8, 2.3], skiff: [2.5, 0.95], yacht: [7, 2.1] }
/** Moving boats keep this far from the yacht, m. */
export const CLOSEST = 55
/** Where boats appear out of sight, and in sight, and beyond which they are gone when nobody looks, m. */
const [HIDDEN, SEEN, GONE] = [1150, 2700, 1900]
/** How fast a net comes in, m/s. */
export const HAULS = 0.32

const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const way = (heading: number): [number, number] => [-Math.sin(heading), -Math.cos(heading)]
const towards = (dx: number, dz: number) => Math.atan2(-dx, -dz)

export function createFleet(chance: () => number = Math.random) {
  const ships: Vessel[] = []
  const wait: Record<Kind, number> = { fisher: 0, cutter: 0, dhow: 0, skiff: 0 }
  let begun = false
  /** How the yacht has moved during the last few minutes, m/s. */
  let [vx, vz] = [0, 0]
  const some = (from: number, to: number) => from + (to - from) * chance()

  function make(kind: Kind, x: number, z: number, heading: number, doing: Doing, more: Partial<Vessel> = {}): Vessel {
    const ship: Vessel = { kind, x, z, heading, speed: 0, doing, left: 0, course: heading, goal: null, rounds: 0, leans: 0, boom: 0, helm: 0, hauled: 0, gone: 0, greets: 0, greeted: false, seed: chance(), ...more }
    ships.push(ship)
    return ship
  }
  const free = (x: number, z: number, a: Around, room = 90) => !a.shallow(x, z) && ships.every((s) => Math.hypot(s.x - x, s.z - z) > room)
  /** Whether someone who looks around now would see that place. */
  const inView = (x: number, z: number, a: Around) => Math.abs(turned(towards(x - a.x, z - a.z) - a.gaze)) < a.sees + 0.2

  /** Where the yacht will be when someone from out of sight could meet her. */
  const later = (a: Around, secs: number): [number, number] => [a.x + vx * secs, a.z + vz * secs]
  /** A place from which a boat may come: from anywhere, or mostly from ahead while the yacht is under way. */
  function comes(a: Around): [number, number] | null {
    const pace = Math.hypot(vx, vz)
    for (let n = 0; n < 16; n++) {
      const from = pace > 1.5 ? towards(vx, vz) + (chance() < 0.5 ? -1 : 1) * some(0, 1.4) : a.heading + (chance() - 0.5) * 2 * Math.PI
      const near = !inView(a.x + way(from)[0] * 900, a.z + way(from)[1] * 900, a)
      const far = near ? HIDDEN * some(1, 1.25) : SEEN
      const [x, z] = [a.x + way(from)[0] * far, a.z + way(from)[1] * far]
      if (free(x, z, a, 250)) return [x, z]
    }
    return null
  }
  /** Whether a boat can sail that way, and nothing lies in it. */
  function sails(x: number, z: number, course: number, long: number, a: Around): boolean {
    const [ax, az] = way(course)
    const blows = Math.hypot(...a.wind)
    if (blows > 1.5 && (ax * a.wind[0] + az * a.wind[1]) / blows < -0.66) return false
    for (let d = 0; d < long; d += 60) if (a.shallow(x + ax * d, z + az * d)) return false
    return true
  }
  /** Somewhere to work, within sight of the yacht. */
  function ground(a: Around, least = 150, most = 360, secs = 0): [number, number] | null {
    const [mx, mz] = later(a, secs)
    for (let n = 0; n < 16; n++) {
      const from = a.heading + (chance() - 0.5) * 3.4
      const far = some(least, most)
      const [x, z] = [mx + way(from)[0] * far, mz + way(from)[1] * far]
      if (free(x, z, a, 120)) return [x, z]
    }
    return null
  }
  const calm = (a: Around) => Math.hypot(...a.wind) < 8.8 && a.waves < 1.5
  /** A place off an island, a little farther out than its rocks. */
  function off({ x, z, round }: Around['isles'][0], angle: number, a: Around): [number, number] | null {
    for (let far = round * 1.7 + 50; far < round * 1.7 + 200; far += 20) {
      const [px, pz] = [x + Math.cos(angle) * far, z + Math.sin(angle) * far]
      if (!a.shallow(px, pz)) return [px, pz]
    }
    return null
  }

  function brings(kind: Kind, a: Around): boolean {
    if (kind === 'skiff') {
      const [isle] = a.isles.filter((i) => Math.hypot(i.x - a.x, i.z - a.z) < 1300)
      if (!isle || !calm(a)) return false
      const at = off(isle, Math.atan2(a.z - isle.z, a.x - isle.x) + some(-0.9, 0.9), a)
      if (!at || (inView(at[0], at[1], a) && Math.hypot(at[0] - a.x, at[1] - a.z) < 700) || !free(at[0], at[1], a)) return false
      make('skiff', at[0], at[1], towards(-a.wind[0], -a.wind[1]), 'anchors', { left: some(120, 300) })
      return true
    }
    if (kind === 'dhow' && Math.abs(a.latitude) > 32) return false
    const from = comes(a)
    if (!from) return false
    const [x, z] = from
    if (kind === 'fisher') {
      const goal = ground(a, 150, 360, 190)
      if (!goal) return false
      make('fisher', x, z, towards(goal[0] - x, goal[1] - z), 'steams', { goal, speed: 3.6, rounds: 2 + Math.floor(3 * chance()) })
      return true
    }
    const far = Math.hypot(x - a.x, z - a.z)
    const [mx, mz] = later(a, far / (3 + Math.hypot(vx, vz)))
    const meets = Math.max(300, Math.hypot(mx - x, mz - z))
    const course = towards(mx - x, mz - z) + Math.asin((some(95, 260) * (chance() < 0.5 ? -1 : 1)) / meets)
    if (!sails(x, z, course, far + 900, a)) return false
    make(kind, x, z, course, 'sails', { speed: 2.4 })
    return true
  }

  /** Whoever comes on board finds company: a fishing boat at work, and a sail that passes. */
  function first(a: Around) {
    const at = ground(a, 230, 340)
    if (at) make('fisher', at[0], at[1], lying(at[0], at[1], a), Math.hypot(...a.wind) > 16 ? 'rides' : 'hauls', { left: some(200, 320), rounds: 2, hauled: some(0, 90) })
    const kind: Kind = Math.abs(a.latitude) > 32 || chance() < 0.4 ? 'cutter' : 'dhow'
    for (let n = 0; n < 30; n++) {
      const from = a.heading + some(-1.3, 1.3)
      const far = some(380, 620)
      const [x, z] = [a.x + way(from)[0] * far, a.z + way(from)[1] * far]
      const course = towards(a.x - x, a.z - z) + some(0.35, 1.2) * (chance() < 0.5 ? -1 : 1)
      if (!free(x, z, a, 200) || !sails(x, z, course, 900, a)) continue
      make(kind, x, z, course, 'sails', { speed: 2.6 })
      break
    }
    for (const k of ['cutter', 'dhow'] as const) if (k !== kind) wait[k] = some(150, 330)
    wait.skiff = 4
  }
  /** Her net side towards the yacht, so that people can watch. */
  const lying = (x: number, z: number, a: Around) => towards(a.x - x, a.z - z) + Math.PI / 2

  /** The least distance between two boats' sides, and which way the second lies from the first. */
  function apart(p: { x: number; z: number; heading: number }, a: [number, number], q: { x: number; z: number; heading: number }, b: [number, number]) {
    const [px, pz] = way(p.heading)
    const [qx, qz] = way(q.heading)
    let best = { far: 1e9, x: 1, z: 0 }
    for (let i = -2; i <= 2; i++) {
      const s = (i / 2) * (a[0] - a[1])
      const [x, z] = [p.x + px * s, p.z + pz * s]
      // The nearest place on the line through the middle of the other.
      const t = Math.max(-1, Math.min(1, ((x - q.x) * qx + (z - q.z) * qz) / (b[0] - b[1]))) * (b[0] - b[1])
      const [dx, dz] = [q.x + qx * t - x, q.z + qz * t - z]
      const far = Math.hypot(dx, dz)
      if (far - a[1] - b[1] < best.far) best = { far: far - a[1] - b[1], x: dx / (far || 1), z: dz / (far || 1) }
    }
    return best
  }

  function moves(s: Vessel, dt: number, a: Around) {
    const [wx, wz] = a.wind
    const blows = Math.hypot(wx, wz)
    const [dx, dz] = [s.x - a.x, s.z - a.z]
    const far = Math.hypot(dx, dz)
    let wanted = s.course
    let goal = 0
    let quick = 0.16
    s.left -= dt
    if (s.doing === 'steams') {
      goal = blows > 16 ? 2.2 : 3.8
      if (s.goal) {
        const [gx, gz] = [s.goal[0] - s.x, s.goal[1] - s.z]
        const to = Math.hypot(gx, gz)
        wanted = towards(gx, gz)
        if (to < 90) goal = Math.max(0.9, goal * (to / 90))
        // The yacht may have gone there meanwhile, or gone away.
        if (Math.hypot(s.goal[0] - a.x, s.goal[1] - a.z) < 70) s.goal = ground(a)
        else if (to < 22) Object.assign(s, { doing: blows > 16 ? 'rides' : 'hauls', left: some(230, 420), goal: null, rounds: s.rounds - 1 })
      }
    } else if (s.doing === 'hauls' || s.doing === 'rides') {
      quick = 0.035
      if (s.doing === 'hauls') {
        s.hauled += dt * HAULS
        goal = 0.12
        wanted = far < 700 ? lying(s.x, s.z, a) : s.heading
        if (blows > 17) s.doing = 'rides'
      } else {
        // In a gale she keeps her bow to the waves, and hardly moves.
        goal = 0.5
        wanted = towards(-wx, -wz) + 0.3
        if (blows < 14) s.doing = 'hauls'
      }
      s.x += wx * 0.008 * dt
      s.z += wz * 0.008 * dt
      if (s.left < 0) {
        const next = s.rounds > 0 && far < 900 ? ground(a, 150, 360, 60) : null
        s.doing = 'steams'
        s.goal = next
        if (!next) s.course = towards(dx, dz) + some(-0.5, 0.5)
      }
    } else if (s.doing === 'sails') {
      const [ax, az] = way(s.course)
      const along = ax * wx + az * wz
      // If the wind has turned, she falls off until her sails fill.
      if (blows > 1.5 && along / blows < -0.68) s.course += Math.sign(-az * wx + ax * wz || 1) * -0.12 * dt
      wanted = s.course
      goal = Math.min(s.kind === 'dhow' ? 4.3 : 3.9, 0.9 + 0.42 * blows)
    } else if (s.doing === 'rows') {
      goal = 1.25
      quick = 0.3
      if (s.goal) {
        const [gx, gz] = [s.goal[0] - s.x, s.goal[1] - s.z]
        wanted = towards(gx, gz)
        if (Math.hypot(gx, gz) < 8) Object.assign(s, { doing: 'anchors', left: some(180, 380), goal: null })
      }
    } else {
      // At anchor she swings to the wind, a little to and fro.
      quick = 0.05
      wanted = blows > 0.6 ? towards(-wx, -wz) + 0.2 * Math.sin(s.gone + s.left * 0.04) : s.heading
      const [isle] = [...a.isles].sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z))
      if (s.left < 0) {
        s.left = 120
        const angle = isle && Math.atan2(s.z - isle.z, s.x - isle.x) + some(0.25, 0.6) * (chance() < 0.5 ? -1 : 1)
        const next = isle && Math.hypot(isle.x - s.x, isle.z - s.z) < 700 ? off(isle, angle, a) : null
        if (next && free(...next, a, 60)) Object.assign(s, { doing: 'rows', goal: next })
      }
    }

    // She turns away in good time if the yacht or another boat is in her way.
    const [hx, hz] = way(s.heading)
    const moving = s.doing === 'steams' || s.doing === 'sails' || s.doing === 'rows'
    if (moving) {
      const room = s.kind === 'skiff' ? 22 : CLOSEST
      for (const o of [{ x: a.x, z: a.z, room }, ...ships.filter((q) => q !== s).map((q) => ({ x: q.x, z: q.z, room: 45 }))]) {
        const [ox, oz] = [o.x - s.x, o.z - s.z]
        const off = Math.hypot(ox, oz)
        if (off > 2.4 * o.room || (hx * ox + hz * oz < 0 && off > 1.2 * o.room)) continue
        const right = (-hz * ox + hx * oz) / off
        // Past it on the side where it is not: straight away from it when it is close, beside it when it is not.
        wanted = towards(ox, oz) + (right > 0 ? 1 : -1) * (Math.PI / 2 + 0.6 * Math.max(0, 1.4 - off / o.room))
      }
      // Rocks matter most.
      if (a.shallow(s.x + hx * 90, s.z + hz * 90) || a.shallow(s.x + hx * 45, s.z + hz * 45)) {
        const open = [0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1].find((q) => {
          const [qx, qz] = way(s.heading + q)
          return !a.shallow(s.x + qx * 90, s.z + qz * 90) && !a.shallow(s.x + qx * 45, s.z + qz * 45)
        })
        if (open !== undefined) wanted = s.heading + open
        if (s.doing === 'steams' && s.goal && chance() < dt * 0.05) s.goal = ground(a)
        if (s.doing === 'sails') s.course = wanted
      }
    }
    const off_ = turned(wanted - s.heading)
    const helm = Math.max(-1, Math.min(1, off_ * 2.2)) * (moving ? 1 : 0.35)
    s.helm += (helm - s.helm) * (1 - Math.exp(-dt / 1.2))
    s.heading += Math.sign(off_) * Math.min(Math.abs(off_), quick * Math.abs(s.helm) * dt)
    s.speed += (goal - s.speed) * (1 - Math.exp(-dt / (s.kind === 'skiff' ? 2.5 : 6)))
    s.x += way(s.heading)[0] * s.speed * dt
    s.z += way(s.heading)[1] * s.speed * dt
    s.gone += s.speed * dt

    // Which side the wind comes from, and from how far ahead.
    const [ax, az] = way(s.heading)
    const [along, across] = [ax * wx + az * wz, -az * wx + ax * wz]
    const running = Math.atan2(Math.abs(across), -along)
    const soon = 1 - Math.exp(-dt / 2.5)
    const under = s.doing === 'sails' ? 1 : 0
    s.leans += (-Math.sign(across) * (s.kind === 'dhow' ? 0.2 : 0.32) * under * Math.min(1, blows / 11) * Math.sin(running) - s.leans) * soon
    s.boom += (-Math.sign(across) * Math.min(1.25, Math.max(0.16, (running - 0.45) * 0.62)) - s.boom) * soon

    if (far > 320) s.greeted = false
    if (far < 135 && !s.greeted) Object.assign(s, { greeted: true, greets: 7 })
    s.greets = Math.max(0, s.greets - dt)
  }

  return {
    ships,
    /** Forgets all of them; the next step brings new ones, as on a first visit. */
    clear() {
      ships.length = 0
      begun = false
      for (const kind of Object.keys(wait) as Kind[]) wait[kind] = 0
    },
    /** For checks: has one come as soon as it can. */
    soon: (kind: Kind) => (wait[kind] = 0),
    step(dt: number, a: Around) {
      if (dt <= 0) return
      if (!begun) {
        begun = true
        ;[vx, vz] = [a.vx, a.vz]
        first(a)
      }
      vx += ((a.vx - vx) * dt) / (dt + 200)
      vz += ((a.vz - vz) * dt) / (dt + 200)
      for (const kind of Object.keys(wait) as Kind[]) {
        if (ships.some((s) => s.kind === kind)) continue
        if ((wait[kind] -= dt) < 0 && !brings(kind, a)) wait[kind] = 12
      }
      for (const s of [...ships]) {
        moves(s, dt, a)
        const far = Math.hypot(s.x - a.x, s.z - a.z)
        // Left behind by a yacht under way.
        const behind = far > 750 && (s.x - a.x) * vx + (s.z - a.z) * vz < -1.5 * far
        if (far > SEEN * 1.05 || (behind && !inView(s.x, s.z, a)) || (far > GONE && !inView(s.x, s.z, a)) || (s.kind === 'skiff' && !calm(a) && !inView(s.x, s.z, a))) {
          ships.splice(ships.indexOf(s), 1)
          wait[s.kind] = some(70, 240)
        }
      }
      // Sides that would touch are kept apart, as if by fenders. The yacht goes where she wants.
      const yacht = { x: a.x, z: a.z, heading: a.heading }
      for (const s of ships) {
        const near = Math.hypot(s.x - a.x, s.z - a.z) < 25 ? apart(yacht, SIZES.yacht, s, SIZES[s.kind]) : null
        if (near && near.far < 0.4) {
          s.x += near.x * (0.4 - near.far)
          s.z += near.z * (0.4 - near.far)
        }
        for (const o of ships) {
          if (o === s || Math.hypot(s.x - o.x, s.z - o.z) > 25) continue
          const gap = apart(o, SIZES[o.kind], s, SIZES[s.kind])
          if (gap.far < 0.5) {
            s.x += gap.x * (0.5 - gap.far) * 0.5
            s.z += gap.z * (0.5 - gap.far) * 0.5
          }
        }
      }
    },
  }
}
export type Fleet = ReturnType<typeof createFleet>

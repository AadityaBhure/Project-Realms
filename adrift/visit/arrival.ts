/*
 * The first look at the boat, from over the water, and the way on board: over the rail and down to where someone
 * stands. Whoever stands below deck, or wants less motion, gets there through a moment of darkness instead.
 */

import type { Bench } from '../bench.ts'
import type { Vector } from '../boat/shapes.ts'

/** How far off she is seen from, how high above the water, and how fast the eyes drift round her, m and radians a second. */
const [FAR, HIGH, DRIFTS] = [15.5, 3.3, 0.011]
/** What they look at: a place on board. */
const MIDDLE: Vector = [0, 0.8, 0.2]
/** How long the way on board takes, and each half of the darkness, s. */
const [COMES, DARK] = [4.2, 0.45]

export interface Look {
  /** In the world. */
  eye: Vector
  yaw: number
  pitch: number
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const soft = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
const turned = (from: number, to: number, t: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t

/** `sun` is the way to it, `clear` the nearest place that no rock is in. */
export function createArrival({ body, ship, things, walker, water }: Bench, sun: number[], clear: (x: number, z: number) => [number, number], still: boolean) {
  let doing: 'waits' | 'comes' | 'darkens' | 'aboard' = 'waits'
  let since = 0
  let level = 0
  let was: Look | null = null
  /** The side that the sun is on. */
  const lit = Math.atan2(sun[0], sun[2])
  let angle = lit
  const dark = Object.assign(document.createElement('div'), { className: 'dark' })
  document.body.append(dark)

  function outside(dt: number): Look {
    if (!still) angle += DRIFTS * dt
    const [x, z] = clear(body.x + Math.sin(angle) * FAR, body.z + Math.cos(angle) * FAR)
    // The eyes do not bob with every wave, but no wave washes over them either.
    const sea = water(x, z)
    level += (sea - level) * (1 - Math.exp(-dt / 2.5))
    const eye: Vector = [x, Math.max(level + HIGH, sea + 1), z]
    const to = [body.x + MIDDLE[0], MIDDLE[1], body.z + MIDDLE[2]].map((v, i) => v - eye[i])
    return { eye, yaw: Math.atan2(-to[0], -to[2]), pitch: Math.atan2(to[1], Math.hypot(to[0], to[2])) }
  }
  /** The eyes on their way on board, `e` from 0 to 1: up and over the rail, not through it. */
  function between(from: Vector, e: number): Vector {
    const own = ship.place(things.eye)
    return from.map((v, i) => mix(v, own[i], e) + (i === 1 ? 1.5 * Math.sin(Math.PI * e) : 0)) as Vector
  }
  /** Whether nothing stands in the way on board. */
  function free(from: Vector): boolean {
    const points = [0, 0.4, 0.6, 0.72, 0.82, 0.9, 0.96, 1].map((e) => ship.aboard(between(from, e)))
    return points.slice(1).every((to, i) => {
      const way = to.map((v, k) => v - points[i][k]) as Vector
      const long = Math.hypot(...way)
      return long < 1e-3 || walker.sight(points[i], way.map((v) => v / long) as Vector) > long + 0.15
    })
  }
  function aboard() {
    doing = 'aboard'
  }

  return {
    get over() { return doing === 'aboard' },
    /** Someone wants to go on board. */
    goes() {
      if (doing !== 'waits') return
      since = 0
      doing = still || !was || !free(was.eye) ? 'darkens' : 'comes'
      if (doing === 'darkens') dark.classList.add('on')
    },
    /** On board at once. */
    skip: aboard,
    /** Where the eyes are, before each picture. Null as soon as they are someone's own. */
    step(dt: number): Look | null {
      if (doing === 'aboard') return null
      since += dt
      if (!was) {
        // The sun a little behind her, and from where there is a way on board if there is one.
        for (const turn of [-2, 2, -1.3, 1.3, -0.75, 0.75, 0.2]) {
          angle = lit + turn
          was = outside(0)
          if (free(was.eye)) break
        }
      }
      if (doing === 'waits' || !was) return (was = outside(dt))
      if (doing === 'darkens') {
        if (since < DARK) return was
        dark.classList.remove('on')
        aboard()
        return null
      }
      const t = Math.min(1, since / COMES)
      if (t === 1) {
        aboard()
        return null
      }
      const e = soft(t)
      const to = { yaw: body.heading + things.person.yaw, pitch: things.person.pitch }
      const turns = soft(Math.min(1, Math.max(0, (t - 0.25) / 0.75)))
      return { eye: between(was.eye, e), yaw: turned(was.yaw, to.yaw, turns), pitch: mix(was.pitch, to.pitch, turns) - 0.12 * Math.sin(Math.PI * e) }
    },
  }
}

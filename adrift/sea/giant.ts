/* A giant wave, for whoever asks for one: when it comes and from where, and how high it was. Needs no browser. */

import type { Settings } from './options.ts'
import type { Surface } from './surface.ts'
import type { Gathering } from './waves.ts'

/** Seconds until it is there, which is long enough to find something to hold on to. */
export const COMES = 18
/** How high its crest stands above the level sea at least, and at most, m. */
const [LEAST, MOST] = [6, 11]

interface Around {
  surface(): Surface
  state: Settings
  /** Where the boat is, and how fast she goes. */
  body: { x: number; z: number; vx: number; vz: number }
  /** The way someone looks, radians, 0 to the north and more to port. */
  yaw(): number
  water(x: number, z: number): number
  say(text: string): void
  /** Once it has passed: from its trough to its crest, m. */
  passed(high: number): void
}

export function createGiant({ surface, state, body, yaw, water, say, passed }: Around) {
  let wave: Gathering | null = null
  let shown = -1
  let [low, high] = [0, 0]
  let now = 0

  /** Where it comes from, as someone stands there now. */
  function side(angle: number): string {
    // It travels towards its angle, so it comes from the other way.
    const off = Math.atan2(Math.cos(angle), Math.sin(angle)) - yaw()
    const turned = Math.atan2(Math.sin(off), Math.cos(off))
    return Math.abs(turned) < 0.8 ? 'ahead' : Math.abs(turned) > 2.35 ? 'behind you' : turned > 0 ? 'your left' : 'your right'
  }
  return {
    get wave() { return wave },
    call() {
      if (wave) return
      // It rolls in as the largest waves do now.
      const swell = state.swellHeight > 0.021 * Math.min(state.wind, 25) ** 2
      const height = Math.min(MOST, Math.max(LEAST, 1.4 * surface().waveHeight))
      wave = { x: body.x + body.vx * COMES, z: body.z + body.vz * COMES, t: now + COMES, height, angle: swell ? state.swellAngle : state.windAngle }
      ;[low, high] = [0, 0]
      surface().send(wave)
    },
    /** The sea was made anew: if there is time left, it comes all the same. */
    again() {
      if (wave && wave.t - now > 5) surface().send(wave)
    },
    step(t: number) {
      now = t
      if (!wave) return
      const left = Math.ceil(wave.t - t)
      if (left < 9) {
        const at = water(body.x, body.z)
        low = Math.min(low, at)
        high = Math.max(high, at)
      }
      if (left > 0 && left !== shown) say(`A giant wave comes from ${side(wave.angle)}: ${left} s`)
      else if (left === 0 && shown) say('Here it is. Hold on!')
      shown = left
      if (left > -9) return
      wave = null
      say(`That one was ${Math.round(high - low)} metres from trough to crest`)
      passed(high - low)
    },
  }
}

/*
 * Dolphins that come to play at the bow when she is under way, and leave again after some minutes. They are worked out
 * in the boat's own directions (right, back), as they keep up with her. Needs no browser.
 */

export interface Dolphin {
  /** To the right of the boat's middle and behind it, and how high above the water, m. */
  x: number
  z: number
  y: number
  /** How fast each of those changes, m/s. */
  v: [number, number, number]
  size: number
  /** Where it is in the stroke of its tail. */
  beat: number
  seed: number
  /** What it does now, and since when: a leap over the water, or a breath with only its back out. */
  jump: { high: number; long: number; since: number; done: number } | null
  next: number
}
/** What can be seen and heard of them, at a place beside the boat. */
export interface Sign {
  what: 'breath' | 'splash'
  x: number
  z: number
  hard: number
}

const G = 9.81
/** How deep they swim, and how far they keep from the hull. */
const [DEEP, ROOM] = [0.95, 2.6]
/** She has to do this many m/s for them to come, and they stay for about so many seconds. */
export const [SWIFT, STAY] = [2.1, 210]
/** Seconds under way until they come, on average. */
export const COMES = 260

export function createDolphins(chance: () => number = Math.random) {
  let pod: Dolphin[] = []
  let left = 0
  let wait = COMES * (0.35 + 0.5 * chance())
  /** 0 while they are far off, 1 beside the bow. */
  let near = 0
  let side = 1
  let seconds = 0
  const signs: Sign[] = []

  function come() {
    side = chance() < 0.5 ? -1 : 1
    near = 0
    left = STAY * (0.6 + 0.8 * chance())
    pod = Array.from({ length: 3 + Math.floor(3 * chance()) }, () => ({ x: side * 90, z: 40, y: -DEEP, v: [0, 0, 0], size: 0.85 + 0.3 * chance(), beat: 6 * chance(), seed: chance(), jump: null, next: 1 + 5 * chance() }))
  }
  return {
    signs,
    get pod(): readonly Dolphin[] { return pod },
    come,
    /** `fast` is her speed ahead, m/s; `rough` how high the waves are, m. */
    step(dt: number, fast: number, rough: number) {
      if (dt <= 0) return
      seconds += dt
      if (!pod.length) {
        if (fast > SWIFT && rough < 2.6 && (wait -= dt) < 0) come()
        return
      }
      left -= dt * (fast > SWIFT ? 1 : 4)
      near += (left > 0 ? 1 : -1) * dt / 16
      if (near < 0) {
        pod = []
        wait = COMES * (0.6 + 0.8 * chance())
        return
      }
      near = Math.min(1, near)
      const e = near * near * (3 - 2 * near)
      pod.forEach((d, i) => {
        // Each has a place of its own near the bow, and never stays quite there.
        const own = i % 2 ? -side : side
        const sway = seconds * (0.22 + 0.1 * d.seed) + 40 * d.seed
        const x = own * (ROOM + 0.9 + 1.1 * (i >> 1) + 0.9 * Math.sin(sway)) * e + side * 90 * (1 - e)
        const z = (-9.4 + 2.7 * (i >> 1) + 2.2 * Math.sin(0.7 * sway + 2)) * e + (left > 0 ? 45 : -70) * (1 - e)
        // It crosses under the bow only ahead of it.
        const soon = 1 - Math.exp(-dt / 0.9)
        const before = [d.x, d.y, d.z]
        d.x += (x - d.x) * soon
        d.z += (z - d.z) * soon
        if (d.z > -8.2 && Math.abs(d.x) < ROOM) d.x = Math.sign(d.x || own) * ROOM
        if (d.jump) {
          const j = d.jump
          const was = j.done
          j.done = Math.min(1, j.done + dt / j.long)
          const high = (t: number) => -DEEP + (j.high + DEEP) * 4 * t * (1 - t)
          d.y = high(j.done)
          if (high(was) < 0.05 && d.y >= 0.05) signs.push({ what: 'breath', x: d.x, z: d.z, hard: j.high > 0.5 ? 0.6 : 1 })
          if (high(was) > 0 && d.y <= 0 && j.high > 0.5) signs.push({ what: 'splash', x: d.x, z: d.z, hard: Math.min(1, 0.35 + 0.35 * j.high) })
          if (j.done === 1) {
            d.jump = null
            d.next = 2.5 + 7 * chance()
          }
        } else {
          d.y += (-DEEP - 0.25 * Math.sin(sway * 1.7) - d.y) * soon
          if ((d.next -= dt) < 0) {
            const leaps = chance() < 0.42
            const top = leaps ? 0.7 + 1.1 * chance() : 0.1 + 0.08 * chance()
            d.jump = { high: top, long: 2 * Math.sqrt((2 * (top + DEEP)) / G) * (leaps ? 1 : 1.7), since: seconds, done: 0 }
          }
        }
        d.v = [(d.x - before[0]) / dt, (d.y - before[1]) / dt, (d.z - before[2]) / dt]
        d.beat += dt * (d.jump && d.y > 0 ? 3 : 7 + 1.4 * fast)
      })
      signs.splice(12)
    },
  }
}

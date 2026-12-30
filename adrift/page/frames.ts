/* One picture after another, as fast as the screen takes them, and an eye on how well the device keeps up. */

import { phone } from './device.ts'

/**
 * `each` makes a picture, so many seconds after the last. `second` hears once a second how many there
 * were, and which share took more milliseconds than `limit`.
 */
export function createFrames(each: (dt: number) => void, limit: () => number, second: (many: number, late: number) => void) {
  /** The next picture that was asked for. */
  let asked = 0
  let previous = 0
  let since = 0
  let [frames, late] = [0, 0]

  function frame(at: number) {
    asked = requestAnimationFrame(frame)
    if (phone && at - previous < 1000 / 30 - 3) return
    const passed = Math.max(0, at - previous)
    previous = at
    each(Math.min(0.1, passed / 1000))
    frames++
    if (passed > limit()) late++
    // Browsers hold back pages that are out of sight. That says nothing about the device.
    if (passed > 700) {
      frames = late = 0
      since = at
    }
    if (at - since < 1000) return
    second((frames * 1000) / (at - since), late / frames)
    frames = late = 0
    since = at
  }
  return {
    start() {
      cancelAnimationFrame(asked)
      previous = since = performance.now()
      asked = requestAnimationFrame(frame)
    },
    stop: () => cancelAnimationFrame(asked),
  }
}

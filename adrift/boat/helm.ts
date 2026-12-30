/* Steering her from the wheel: keys move the levers and turn the wheel, and the autopilot holds a course. */

import type { Vector } from './shapes.ts'
import type { Things } from './things.ts'
import type { Yacht } from './yacht.ts'
import type { Sounds } from '../sound/sounds.ts'

const towards = (from: number, to: number, most: number) => from + Math.sign(to - from) * Math.min(Math.abs(to - from), most)
const within = (v: number) => Math.min(1, Math.max(-1, v))

export function createHelm({ drive, person }: Things, body: Yacht, sounds: Sounds) {
  /** Seconds that the levers rest in the middle before they go on. */
  let rests = 0

  /** `turned` says that a hand is on the wheel. The levers stay where they are left. */
  return (dt: number, eye: Vector, { ahead, right, hurry }: { ahead: number; right: number; hurry: boolean }, turned: boolean) => {
    const steering = person.doing === 'helm'
    const twisting = steering && hurry && drive.engine
    if (steering && drive.engine) {
      const was = drive.throttle
      if (!ahead) rests = 0
      else if (rests > 0) rests -= dt
      else drive.throttle = within(was + ahead * dt * 0.4)
      // The levers click into the middle, out of gear, before they go on the other way.
      if (was * drive.throttle < 0) {
        drive.throttle = 0
        rests = 0.5
        sounds.click({ kind: 'lever', at: eye })
      }
      // Levers that were moved one by one come together again.
      if (ahead) drive.apart = towards(drive.apart, 0, dt * 0.8)
    }
    drive.twist = towards(drive.twist, twisting ? -right : 0, dt * 2.5)
    if (steering && right) {
      drive.course = null
      if (!twisting) drive.wheel = within(drive.wheel - right * dt * 0.5)
    } else if (drive.course !== null) {
      const off = Math.atan2(Math.sin(drive.course - body.heading), Math.cos(drive.course - body.heading))
      drive.wheel = towards(drive.wheel, within(2.2 * off - 3 * body.turning), dt * 0.35)
      // Left alone, water past the rudder brings the wheel back.
    } else if (!turned) drive.wheel = towards(drive.wheel, 0, dt * 0.4 * Math.min(1, Math.abs(body.speed) / 2.5))
  }
}

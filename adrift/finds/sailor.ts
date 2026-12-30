/*
 * Another boat: a small gaff cutter that comes over the horizon now and then, sails past and goes on. She keeps clear
 * of islands and of the yacht. Needs no browser.
 */

export interface Sailing {
  x: number
  z: number
  /** The way she points, as for the yacht: 0 to the north, more to port. */
  heading: number
  speed: number
  /** How far she leans away from the wind, radians, and how far her sails are out, more to port. */
  leans: number
  boom: number
}
interface Around {
  x: number
  z: number
  heading: number
  /** How it blows, m/s. */
  wind: [number, number]
  /** Whether she could not sail at a place, such as near an island. */
  shallow(x: number, z: number): boolean
}

/** Where she appears and where she is gone again, and how close she passes, m. */
const [COMES, GONE] = [1050, 1700]
export const PASSES = [150, 330]
/** She never comes closer than this to the yacht. */
export const CLOSEST = 60

export function createSailor(chance: () => number = Math.random) {
  let ship: Sailing | null = null
  let wait = 50 + 60 * chance()
  let course = 0

  /** A course that passes at some distance, on which nothing is in the way. */
  function find({ x, z, heading, wind, shallow }: Around): boolean {
    for (let n = 0; n < 14; n++) {
      // Mostly from ahead, where someone sees her.
      const from = heading + (chance() - 0.5) * 2.4
      const [sx, sz] = [x - Math.sin(from) * COMES, z - Math.cos(from) * COMES]
      const off = (PASSES[0] + (PASSES[1] - PASSES[0]) * chance()) * (chance() < 0.5 ? -1 : 1)
      const towards = Math.atan2(sx - x, sz - z) + Math.asin(off / COMES)
      // No boat sails straight into the wind.
      const [ax, az] = [-Math.sin(towards), -Math.cos(towards)]
      const blows = Math.hypot(...wind)
      if (blows > 1.5 && (ax * wind[0] + az * wind[1]) / blows < -0.68) continue
      let free = true
      for (let d = 0; d < COMES + GONE && free; d += 60) free = !shallow(sx + ax * d, sz + az * d)
      if (!free) continue
      course = towards
      ship = { x: sx, z: sz, heading: towards, speed: 2.5, leans: 0, boom: 0 }
      return true
    }
    return false
  }

  return {
    get ship() { return ship },
    /** Has her come now, for checks. */
    soon: () => (wait = 0),
    step(dt: number, around: Around) {
      if (dt <= 0) return
      if (!ship) {
        if ((wait -= dt) < 0 && !find(around)) wait = 20
        return
      }
      const [dx, dz] = [ship.x - around.x, ship.z - around.z]
      const far = Math.hypot(dx, dz)
      if (far > GONE) {
        ship = null
        wait = 240 + 420 * chance()
        return
      }
      // She turns away in good time if the yacht comes at her.
      let wanted = course
      const [ax, az] = [-Math.sin(ship.heading), -Math.cos(ship.heading)]
      if (far < 2.4 * CLOSEST) {
        const right = (-az * dx + ax * dz) / far
        wanted = Math.atan2(-dx, -dz) + (right > 0 ? 0.5 : -0.5) * Math.min(1, Math.max(0, far / CLOSEST - 1))
      }
      if (around.shallow(ship.x + ax * 90, ship.z + az * 90)) wanted = ship.heading + 0.9
      const off = Math.atan2(Math.sin(wanted - ship.heading), Math.cos(wanted - ship.heading))
      ship.heading += Math.sign(off) * Math.min(Math.abs(off), 0.16 * dt)
      const [wx, wz] = around.wind
      const blows = Math.hypot(wx, wz)
      const goal = Math.min(3.9, 0.9 + 0.42 * blows) * (far < CLOSEST * 1.3 ? 1.5 : 1)
      ship.speed += (goal - ship.speed) * (1 - Math.exp(-dt / 6))
      ship.x += ax * ship.speed * dt
      ship.z += az * ship.speed * dt
      // Which side the wind comes from, and from how far ahead.
      const [along, across] = [ax * wx + az * wz, -az * wx + ax * wz]
      const running = Math.atan2(Math.abs(across), -along)
      const soon = 1 - Math.exp(-dt / 2.5)
      const press = Math.min(1, blows / 11)
      ship.leans += (-Math.sign(across) * 0.34 * press * Math.sin(running) - ship.leans) * soon
      ship.boom += (-Math.sign(across) * Math.min(1.25, Math.max(0.16, (running - 0.45) * 0.62)) - ship.boom) * soon
    },
  }
}

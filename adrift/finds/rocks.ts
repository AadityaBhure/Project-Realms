/* What rocks do to the boat: they lift and stop her, and hold her until she backs off. Needs no browser. */

import type { Vector } from '../boat/shapes.ts'
import type { Isle } from './isle.ts'
import { downhill, groundAt } from './isle.ts'

/** Where her bottom can touch: ahead and to starboard, and how far below the waterline. */
const TOUCHES: [ahead: number, right: number, deep: number][] = [[6.4, 0, 0.35], [4.5, 0.8, 0.75], [4.5, -0.8, 0.75], [1.5, 1.45, 0.7], [1.5, -1.45, 0.7], [-2.5, 1.45, 0.7], [-2.5, -1.45, 0.7], [-6.4, 1.1, 0.5], [-6.4, -1.1, 0.5]]
/** How hard rock pushes back for every metre, and how much of her way it takes, both for each kilogram of her. */
const [STIFF, DULL, RUBS] = [42, 9, 2.2]

export interface Hull {
  x: number
  y: number
  z: number
  heading: number
  vx: number
  vz: number
}
/** Something that pushes her: newtons in the world, and where, ahead and up. */
export interface Push {
  force: [number, number, number]
  ahead: number
  up: number
}
/** The nearest place with water enough to swim. */
export function clear(isle: Isle | null, x: number, z: number): [number, number] {
  if (!isle || Math.hypot(x - isle.at[0], z - isle.at[1]) > isle.round * 1.6 + 5) return [x, z]
  for (let i = 0; i < 2; i++) {
    const over = groundAt(isle, x - isle.at[0], z - isle.at[1]) + 1.3
    if (over <= 0) break
    const [ox, oz] = downhill(isle, x - isle.at[0], z - isle.at[1])
    const by = Math.min(0.1, 0.01 + 0.2 * over)
    x += ox * by
    z += oz * by
  }
  return [x, z]
}

/** `hard` is how fast she runs onto it, m/s, and `at` where on board, or null while nothing touches. */
export function touching(isle: Isle | null, { x, y, z, heading, vx, vz }: Hull, mass: number, push: Push): { hard: number; at: Vector } | null {
  push.force.fill(0)
  if (!isle || Math.hypot(x - isle.at[0], z - isle.at[1]) > isle.round * 1.6 + 30) return null
  const [fx, fz] = [-Math.sin(heading), -Math.cos(heading)]
  let [ahead, weight, hard] = [0, 0, 0]
  let at: Vector | null = null
  for (const [a, right, deep] of TOUCHES) {
    const [px, pz] = [x + fx * a - fz * right - isle.at[0], z + fz * a + fx * right - isle.at[1]]
    const over = groundAt(isle, px, pz) - (y - deep)
    if (over <= 0) continue
    const [ox, oz] = downhill(isle, px, pz)
    const inwards = -(vx * ox + vz * oz)
    const much = mass * Math.max(0, STIFF * Math.min(2.2, over) + DULL * Math.min(1, over * 3) * inwards) * 0.5
    push.force[0] += ox * much - vx * mass * RUBS * 0.2
    push.force[2] += oz * much - vz * mass * RUBS * 0.2
    push.force[1] += mass * 1.1 * Math.min(1, over)
    ahead += a * much
    weight += much
    if (inwards > hard || !at) at = [right, -deep, -a]
    hard = Math.max(hard, inwards)
  }
  if (!at) return null
  push.ahead = weight ? ahead / weight : 0
  push.up = -0.5
  return { hard, at }
}

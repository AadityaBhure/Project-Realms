/* What the boat does to the water: where her hull lies, how deep, and what her propellers stir up. wake.ts makes the waves of it. */

import type { Bench } from '../bench.ts'
import type { Context } from '../picture/gl.ts'
import { STATIONS } from '../sea/hull.ts'
import type { Settings } from '../sea/options.ts'
import type { Hull } from '../sea/wake.ts'
import { createWake } from '../sea/wake.ts'
import type { Patch } from '../sea/water.ts'
import { HULL } from './hull.ts'

export function createTrail(context: Context, { afloat, body }: Pick<Bench, 'afloat' | 'body'>) {
  const wake = createWake(context, 256, 128)
  const hull = { x: 0, z: 0, dx: 0, dz: -1, length: HULL.length, beam: HULL.beam, speed: 0, slam: 0, depths: new Float32Array(STATIONS), wash: new Float32Array(8) } satisfies Hull
  return {
    step(dt: number, sea: Settings): Patch {
      const [sy, cy] = [Math.sin(body.heading), Math.cos(body.heading)]
      Object.assign(hull, { x: body.x, z: body.z, dx: -sy, dz: -cy, speed: Math.abs(body.speed) })
      hull.depths.set(afloat.depths)
      const { apart, at } = afloat.propellers
      for (const i of [0, 1]) {
        const [x, z] = [i ? apart : -apart, -at]
        const fast = afloat.wash[i]
        const white = Math.min(1, Math.max(0, (Math.abs(fast) - 0.4) / 5))
        hull.wash.set([body.x + cy * x + sy * z, body.z - sy * x + cy * z, fast, white * (2 - white)], i * 4)
      }
      // She leaves more behind her than ahead.
      return wake.step(dt, hull, [body.x + sy * 25, body.z + cy * 25], sea)
    },
    dispose: wake.dispose,
  }
}
export type Trail = ReturnType<typeof createTrail>

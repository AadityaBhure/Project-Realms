/* Draws the finished sea in one call: water, foam, breaking crests, spray and the sky behind them. */

import type { Roll } from './breakers.ts'
import { createBreakers } from './breakers.ts'
import type { FoamField } from './foam.ts'
import { createFoam } from './foam.ts'
import type { Context, createTimer } from '../picture/gl.ts'
import type { Quality } from '../picture/quality.ts'
import type { Settings } from './options.ts'
import type { Surface } from './surface.ts'
import type { Patch, View } from './water.ts'
import { createWater, foamCover } from './water.ts'

export interface Extras {
  /** Ripples around something moving. */
  patch: Patch | null
  /** The colour of this sea, beside the usual. */
  water: readonly number[]
  /** Solid things, drawn first. */
  before(): void
  /** See-through things, drawn after the sky. */
  after(): void
}

export function createWholeSea(context: Context, timer: ReturnType<typeof createTimer>, start: Pick<Quality, 'foam' | 'mesh'>) {
  const { gl } = context
  const water = createWater(context, start.mesh)
  let foam: ReturnType<typeof createFoam> | null = null
  let breakers: ReturnType<typeof createBreakers> | null = null
  let detail = start.foam

  /** The way most breaking waves travel: with the wind, unless swell is much the stronger. */
  function heading(surface: Surface, state: Settings): [number, number] {
    const swell = state.swellHeight ** 2
    const cross = state.crossHeight ** 2
    const wind = 3 * Math.max(0.05, surface.waveHeight ** 2 - swell - cross)
    const x = wind * Math.cos(state.windAngle) + swell * Math.cos(state.swellAngle) + cross * Math.cos(state.crossAngle)
    const z = wind * Math.sin(state.windAngle) + swell * Math.sin(state.swellAngle) + cross * Math.sin(state.crossAngle)
    const long = Math.hypot(x, z) || 1
    return [x / long, z / long]
  }

  /** Violent seas carry water metres sideways, so the mesh is centred on the water that is below the viewer now. */
  function middle(surface: Surface, view: View, t: number): [number, number] {
    const [x, , z] = view.eye
    const at = surface.rest(x, z, t)
    const far = Math.hypot(at[0] - x, at[1] - z)
    const share = Math.min(1, Math.max(0, (far - 0.5) / 1.5))
    return [x + (at[0] - x) * share, z + (at[1] - z) * share]
  }

  const newFoam = () => createFoam(context, detail, 0.45)
  const newBreakers = () => createBreakers(context, detail > 512 ? { cells: 512, drops: 224 } : { cells: 256, drops: 112 })

  return {
    /** Starts everything this sea needs, ahead of the first picture. */
    prepare(surface: Surface) {
      water.prepare(surface)
      ;(foam ??= newFoam()).prepare(surface)
      ;(breakers ??= newBreakers()).prepare(surface)
    },
    quality({ foam: next, mesh }: Pick<Quality, 'foam' | 'mesh'>) {
      water.mesh = mesh
      if (next === detail) return
      detail = next
      foam?.dispose()
      breakers?.dispose()
      foam = breakers = null
    },
    draw(surface: Surface, state: Settings, view: View, t: number, dt: number, { patch, water: colour, before, after }: Extras): void {
      const look = { wind: state.wind, windAngle: state.windAngle, sharp: state.sharp, foam: state.foam, water: colour, middle: middle(surface, view, t) }
      const blows: [number, number] = [Math.cos(state.windAngle) * state.wind, Math.sin(state.windAngle) * state.wind]
      const here: [number, number] = [view.eye[0], view.eye[2]]
      let field: FoamField | null = null
      let roll: Roll | null = null
      surface.soften(detail <= 512)
      foam ??= newFoam()
      timer.measure('foam', () => (field = foam!.step(surface, dt, here, {
        cover: foamCover(look), life: state.foamLife, sharp: state.sharp,
        // The top of the sea moves at about 3% of the wind.
        drift: [blows[0] * 0.03, blows[1] * 0.03],
      })))
      breakers ??= newBreakers()
      timer.measure('breaking', () => (roll = breakers!.step(surface, dt, here, {
        // About a seventh of whitecap cover is water breaking now; the rest is what it leaves behind.
        cover: foamCover(look) * 0.15,
        heading: heading(surface, state), wind: blows, gravity: state.gravity, sharp: state.sharp, curl: state.curl, spray: state.spray,
      })))

      gl.bindFramebuffer(gl.FRAMEBUFFER, context.frame ?? null)
      gl.viewport(0, 0, view.width, view.height)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      timer.measure('drawing', () => {
        before()
        water.draw(surface, view, look, patch, field, roll)
        water.drawSky(view)
        after()
        if (roll) breakers!.draw(view)
      })
    },
  }
}

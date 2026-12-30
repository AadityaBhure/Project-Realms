/* How the scene becomes a picture: the sky under its clouds, all of their light kept, and the finishing stage. */

import type { Extra } from '../boat/ship.ts'
import type { Tools } from '../page/page.ts'
import type { Between } from '../sky/clouds.ts'
import { createCloudySky } from '../sky/clouds.ts'
import type { CloudSettings, Turning } from '../sky/kinds.ts'
import { DETAILS } from '../sky/kinds.ts'
import type { Context } from './gl.ts'
import type { Light } from './light.ts'
import type { Effect } from './studio.ts'
import type { Quality } from './quality.ts'
import { createStudio, EFFECTS, undeveloped } from './studio.ts'
import { DANCING, SOFT_MIRROR } from './water-light.ts'

/** The boat has names of its own for some things that the clouds also name. */
const RENAMED: Record<string, string> = { uShade: 'uCloudShade', uEyes: 'uCloudEyes' }
function renamed(light: Light): Light {
  const names = Object.keys(RENAMED)
  return {
    glsl: light.glsl.replace(new RegExp(`\\b(${names.join('|')})\\b`, 'g'), (name) => RENAMED[name]),
    bind: (p) => light.bind({ ...p, at: (name) => p.at(RENAMED[name] ?? name) }),
  }
}

/** `start` is what the weather brings: its clouds, and what is in the air under them. */
export function createPicture(context: Context, start: { clouds: CloudSettings; turning: Turning; between: Between }, quality: Pick<Quality, 'share' | 'clouds'>) {
  const { gl } = context
  let level = quality.clouds
  const clouds = createCloudySky(context, { ...start, detail: DETAILS[level] }, start.between)
  // The same sky, through a light that keeps everything.
  const light = undeveloped(renamed(clouds.sky.light))
  const on = Object.fromEntries(Object.keys(EFFECTS).map((k) => [k, true])) as Record<Effect, boolean>
  const studio = createStudio(context, light, on)
  /** What someone set by hand, in place of what the quality asks for. */
  let fixed: { share?: number; clouds?: number } = {}
  function apply() {
    studio.share = fixed.share ?? quality.share
    const next = fixed.clouds ?? quality.clouds
    if (next !== level) clouds.redraw(DETAILS[(level = next)])
  }
  apply()
  /** What the shaders of the boat and of the water around it are told: the time, and how high she lies. */
  let told: [number, number] = [0, 0]

  return {
    light,
    /** To stars, cloud is a sky too bright to shine through. */
    starlight: undeveloped(renamed(clouds.sky.starlight!)),
    sky: clouds.sky,
    clouds, studio,
    /** Light off the water, and her mirror image in it. */
    onWater: {
      glsl: DANCING,
      mirrored: SOFT_MIRROR,
      bind(p) {
        gl.uniform3f(p.at('uDance'), ...told, on.dancing ? 1 : 0)
        gl.uniform1f(p.at('uSoft'), on.mirror ? 1 : 0)
      },
    } satisfies Pick<Extra, 'glsl' | 'mirrored' | 'bind'>,
    tell: (t: number, lift: number) => void (told = [t % 600, lift]),
    /** Which share of the page's pixels are drawn, along one side. */
    get drawn() { return studio.share },
    /** How fine clouds are now, 0 to 3. */
    get level() { return level },
    quality(to: Pick<Quality, 'share' | 'clouds'>) {
      quality = to
      apply()
    },
    /** Pixels drawn along one of the page's, and how fine clouds are, 0 to 3, whatever the quality. */
    fix(share?: number, clouds?: number) {
      fixed = { share, clouds }
      apply()
    },
    controls(tools: Tools) {
      for (const [effect, name] of Object.entries(EFFECTS) as [Effect, string][]) tools.tick(name, on[effect], (to) => (on[effect] = to))
    },
    on,
  }
}
export type Picture = ReturnType<typeof createPicture>

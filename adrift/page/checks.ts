/* For automated checks while building. None of this is in the published site. */

import type { Vector } from '../boat/shapes.ts'
import type { Things } from '../boat/things.ts'
import type { Walker } from '../boat/walker.ts'
import { HOME, find, MOMENTS } from '../sky/moments.ts'
import type { createFrames } from './frames.ts'
import type { createInput } from './input.ts'

interface Shot { at?: Vector; yaw?: number; pitch?: number; when?: string; secs?: number; closer?: number }
interface Parts {
  canvas: HTMLCanvasElement
  things: Things
  walker: Walker
  input: ReturnType<typeof createInput>
  frames: ReturnType<typeof createFrames>
  /** On board at once, without the way there. */
  skip(): void
  each(dt: number): void
  goTo(time: number): void
  now(): number
}

export function letCheck({ canvas, things, walker, input, frames, skip, each, goTo, now }: Parts, more: object) {
  const own = {
    begin() {
      skip()
      input.enter()
    },
    use: input.use, held: input.held, things, walker,
    /** A picture from one place, looking one way, after some seconds. */
    shot({ at, yaw = 0, pitch = 0, when, secs = 1, closer }: Shot = {}) {
      frames.stop()
      own.begin()
      if (when) goTo(find(MOMENTS.find((m) => m.name === when)!, now(), HOME))
      if (at) walker.put(...at)
      Object.assign(things.person, { yaw, pitch, closer: closer ?? things.person.closer })
      for (let i = Math.ceil(secs * 30); i > 0; i--) each(1 / 30)
      return canvas.toDataURL('image/jpeg', 0.92)
    },
    resume: frames.start,
  }
  Object.defineProperties(own, Object.getOwnPropertyDescriptors(more))
  Object.defineProperty(own, 'target', { get: () => input.target })
  Object.assign(window, { __aboard: own })
}

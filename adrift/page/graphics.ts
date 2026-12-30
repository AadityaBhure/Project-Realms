/* The choice of graphics in the panel. Automatic looks for the best picture that the device can keep up with. */

import type { Quality } from '../picture/quality.ts'
import { FIRST, NAMED, PHONE, STEPS } from '../picture/quality.ts'
import { phone } from './device.ts'
import type { Tools } from './page.ts'

const steps = phone ? PHONE : STEPS

function kept(): string | null {
  try {
    return localStorage.getItem('graphics')
  } catch {
    return null
  }
}

/** `apply` is told whenever the quality changes. */
export function createGraphics(apply: (quality: Quality) => void) {
  let chosen = phone ? -1 : NAMED.findIndex(([name]) => name === kept())
  let at = phone ? 0 : chosen < 0 ? FIRST : NAMED[chosen][1]
  let [slow, easy, struggled] = [0, 0, false]
  let said: HTMLElement | null = null

  function go(to: number) {
    ;[at, slow, easy] = [to, 0, 0]
    apply(steps[at])
  }
  /** Something cheaper; false when nothing is left. */
  function lighten(): boolean {
    struggled = true
    if (at === steps.length - 1) return false
    go(at + 1)
    return true
  }
  return {
    get quality() { return steps[at] },
    lighten,
    /** What was drawn in the last second, and which share of it came late. */
    second(many: number, late: number) {
      if (said) said.textContent = `${Math.round(many)} frames a second${chosen < 0 && !phone ? `, now ${steps[at].name}` : ''}`
      if (chosen >= 0) return
      slow = late > 0.5 ? slow + 1 : 0
      if (slow >= 2) lighten()
      // Finer clouds, where there has been time for them for a while.
      else if (!phone && !struggled && at === FIRST && !late && ++easy >= 4) go(FIRST - 1)
    },
    controls(tools: Tools) {
      if (!phone) {
        tools.choice('Graphics', ['Automatic', ...NAMED.map(([name]) => name)], chosen + 1, (i) => {
          chosen = i - 1
          struggled = false
          try {
            if (i) localStorage.setItem('graphics', NAMED[chosen][0])
            else localStorage.removeItem('graphics')
          } catch {
            // Storage is blocked: the choice lasts until the page closes.
          }
          go(i ? NAMED[chosen][1] : FIRST)
        })
      }
      said = tools.note()
    },
  }
}

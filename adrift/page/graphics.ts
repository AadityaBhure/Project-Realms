/* The choice of graphics in the panel. Automatic looks for the best picture that the device can keep up with. */

import type { Quality } from '../picture/quality.ts'
import { FIRST, NAMED, PHONE, STEPS } from '../picture/quality.ts'
import { phone } from './device.ts'
import type { Tools } from './page.ts'

const steps = phone ? PHONE : STEPS

function kept(what: 'graphics' | 'graphics-found'): string | null {
  try {
    return localStorage.getItem(what)
  } catch {
    return null
  }
}

/** `apply` is told whenever the quality changes. `least` begins with as little work as there is. */
export function createGraphics(apply: (quality: Quality) => void, least: boolean) {
  let chosen = phone ? -1 : NAMED.findIndex(([name]) => name === kept('graphics'))
  /**
   * Where Automatic begins: one step better than where it ended at the last visit, in case something else was running
   * then. A picture that begins too heavy stutters until it has found its way down.
   */
  const first = phone ? 0 : least ? steps.length - 1 : Math.min(steps.length - 1, Math.max(FIRST, Math.floor(Number(kept('graphics-found'))) - 1 || 0))
  let at = chosen < 0 ? first : NAMED[chosen][1]
  let [slow, easy, struggled] = [0, 0, false]
  let steady = 0
  let said: HTMLElement | null = null

  function go(to: number) {
    ;[at, slow, easy] = [to, 0, 0]
    apply(steps[at])
  }
  function keep() {
    try {
      localStorage.setItem('graphics-found', String(at))
    } catch {
      // Storage is blocked: the next visit finds its way down again.
    }
  }
  /** Something cheaper; false when nothing is left. */
  function lighten(): boolean {
    struggled = true
    if (at === steps.length - 1) return false
    go(at + 1)
    if (chosen < 0) keep()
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
      // It began better than last time, and has kept up: that is where the next visit begins.
      else if (!struggled && at === first && at > FIRST && ++steady === 12) keep()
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

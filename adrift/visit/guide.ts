/*
 * A short introduction on the first visit: one line at a time, which goes as soon as someone has done what it says.
 * What they found out by themselves is not said at all.
 */

import type { Bench } from '../bench.ts'
import { phone } from '../page/device.ts'

/** What someone has done so far. */
export interface Did {
  /** How far the eyes have turned, radians, how far they walked, m, and how many things they used. */
  looked: number
  walked: number
  used: number
}
interface Hint {
  text(): string
  done(did: Did): boolean
  /** Goes by itself after so many seconds. */
  secs: number
}
const KEY = 'introduced'

function known(): boolean {
  try {
    return localStorage.getItem(KEY) === 'yes'
  } catch {
    return false
  }
}

/** `near` says what lies closest, for the last line. */
export function createGuide({ things }: Bench, near: () => string, drags: () => boolean) {
  const { person, drive } = things
  const line = Object.assign(document.createElement('p'), { className: 'hint', hidden: true })
  line.setAttribute('role', 'status')
  document.body.append(line)

  const hints: Hint[] = phone ? [
    { text: () => 'Drag to look around. Tap something to use it.', done: ({ used }) => used > 0, secs: 25 },
  ] : [
    { text: () => (drags() ? 'Drag to look around' : 'Move the mouse to look around'), done: ({ looked }) => looked > 1.2, secs: 30 },
    { text: () => 'Walk with W, A, S and D', done: ({ walked }) => walked > 2.5, secs: 40 },
    { text: () => 'Look at something, and click to use it', done: ({ used }) => used > 0, secs: 45 },
    {
      text: () => (person.doing !== 'helm' ? 'To sail, take the wheel in the wheelhouse' : !drive.engine ? 'Look at the key beside the wheel, and click to start the engines' : 'W goes ahead, S astern, A and D steer'),
      done: () => person.doing === 'helm' && drive.engine && drive.throttle > 0.05, secs: 90,
    },
    { text: () => `${near()} ${drags() ? 'The panel' : 'Esc'} shows all keys, and everything you can change`, done: () => false, secs: 14 },
  ]
  let at = known() ? hints.length : 0
  let since = 0
  let rests = 1.2
  let wrote = ''
  /** What had been done before it was asked for again, and up to now. */
  let before: Did = { looked: 0, walked: 0, used: 0 }
  let all = before

  function write(text: string) {
    if (text === wrote) return
    wrote = text
    if (text) line.textContent = text
    line.hidden = !text
  }
  return {
    /** Shows all of it from the beginning. */
    again() {
      before = all
      at = 0
      since = 0
      rests = 0.5
    },
    /** `sees` is whether someone is on board and the picture is theirs. */
    step(dt: number, sees: boolean, now: Did) {
      all = { ...now }
      if (at >= hints.length) return
      if (!sees) return write('')
      if ((rests -= dt) > 0) return write('')
      const hint = hints[at]
      const did = { looked: all.looked - before.looked, walked: all.walked - before.walked, used: all.used - before.used }
      since += dt
      if (!hint.done(did) && since < hint.secs) return write(hint.text())
      // A moment of quiet before the next, or none for what was known already.
      rests = since > 0.1 ? 1.4 : 0
      since = 0
      at++
      write('')
      if (at < hints.length) return
      try {
        localStorage.setItem(KEY, 'yes')
      } catch {
        // It will be shown again next time.
      }
    },
  }
}

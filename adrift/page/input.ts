/* Keys, mouse and touch: walking, looking about, and using what is looked at. */

import type { Bench } from '../bench.ts'
import type { Vector } from '../boat/shapes.ts'
import type { Target } from '../boat/things.ts'
import type { Hands } from '../hands/hands.ts'
import type { View } from '../sea/water.ts'
import { phone } from './device.ts'
import type { Page } from './page.ts'

type Way = 'ahead' | 'back' | 'left' | 'right' | 'hurry'
const KEYS: Record<string, Way> = {
  KeyW: 'ahead', ArrowUp: 'ahead', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'hurry', ShiftRight: 'hurry',
}

interface Around {
  /** The picture as it was last drawn. */
  view(): View
  /** The way into the picture, in the boat's own directions. */
  aboard(way: Vector): Vector
  /** For keys that nothing on board uses. */
  key(code: string): boolean
  /** Someone wants to go on board. */
  boards(): void
}

export function createInput({ canvas, board }: Page, { things, body, sounds }: Bench, hands: Hands, { view, aboard, key, boards }: Around) {
  const { person, drive } = things
  const held = new Set<Way>()
  let locked = false
  let started = false
  /** How often something was used. */
  let used = 0
  /** The browser does not let the page have the mouse. Dragging and pressing still work. */
  let refused = false
  let caught = false
  let target: Target | null = null
  /** Where the pointer is while it is free, as shares of the picture from its middle. */
  let pointer: [number, number] = [0, 0]
  /** A finger or the free pointer pulls something, or turns the eyes. */
  let pulling: { id: number; x: number; y: number } | null = null
  let finger: { id: number; x: number; y: number; far: number } | null = null

  /** Finds what is looked at: along the middle of the picture, or towards the pointer while it is free. */
  function aim() {
    const { halfAngle, width, height, yaw, pitch } = view()
    const t = Math.tan(halfAngle)
    const [px, py] = locked ? [0, 0] : [(pointer[0] * t * width) / height, pointer[1] * t]
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]
    const way: Vector = [cy * px + sy * sp * py - sy * cp, cp * py + sp, -sy * px + cy * sp * py - cy * cp]
    const long = Math.hypot(...way)
    const to = aboard(way.map((v) => v / long) as Vector)
    target = started ? hands.aim(things.eye, to, things.aim(things.eye, to)) : null
  }
  function look(dx: number, dy: number) {
    person.yaw -= dx
    // The telescope looks straight up, too.
    person.pitch = Math.min(person.doing === 'scope' ? 1.565 : 1.45, Math.max(-1.45, person.pitch - dy))
  }
  function use() {
    if (target?.act) used++
    if (hands.press(target)) return
    if (target?.act) target.act()
    else if (person.doing === 'scope') things.leave()
  }

  async function begin() {
    if (!started) boards()
    started = true
    board.hidden = true
    sounds.open()
    if (phone) return
    // Without it the page still works: drag to look, press things to use them.
    try {
      await canvas.requestPointerLock()
    } catch {
      // Right after Esc a browser may say no once; that is not a refusal.
      refused = !caught
    }
  }
  board.addEventListener('click', () => void begin())
  document.addEventListener('pointerlockerror', () => (refused = !caught))
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas
    caught ||= locked
    held.clear()
    hands.release()
    pointer = [0, 0]
    document.body.classList.toggle('locked', locked)
  })
  window.addEventListener('blur', () => {
    held.clear()
    hands.release()
  })

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !started) return
    if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
    if (KEYS[e.code]) {
      held.add(KEYS[e.code])
      // Walking off is the natural way to get up.
      if (person.doing === 'seat' && !e.repeat && !e.code.startsWith('Shift')) things.leave()
    } else if (e.repeat) return
    else if (hands.key(e.code, true)) return e.preventDefault()
    else if (e.code === 'KeyE') use()
    else if (e.code === 'Space') things.leave()
    else if (e.code === 'KeyH' && person.doing === 'helm') drive.course = drive.course === null && drive.engine ? body.heading : null
    else if (!key(e.code)) return
    e.preventDefault()
  })
  window.addEventListener('keyup', (e) => {
    held.delete(KEYS[e.code])
    if (!hands.key(e.code, false) && e.code === 'KeyE') hands.release()
  })

  document.addEventListener('mousemove', (e) => {
    if (!locked) return
    // Some systems report one huge jump as the pointer is caught.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return
    const [dx, dy] = [e.movementX, e.movementY].map((v) => (v * 0.0022) / (hands.closer ?? person.closer))
    if (!hands.move(dx, dy)) look(dx, dy)
  })
  document.addEventListener('mousedown', (e) => locked && e.button === 2 && hands.throws())
  document.addEventListener('mouseup', (e) => e.button === 0 && hands.release())
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    if (hands.wheel(-Math.sign(e.deltaY))) return
    if (person.doing === 'scope') person.closer = Math.min(person.zooms[1], Math.max(person.zooms[0], person.closer * Math.exp(-e.deltaY * 0.002)))
  }, { passive: false })

  const share = (e: PointerEvent): [number, number] => [(e.clientX / canvas.clientWidth) * 2 - 1, 1 - (e.clientY / canvas.clientHeight) * 2]
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    if (locked) return use()
    if (!started) return
    canvas.setPointerCapture(e.pointerId)
    pointer = share(e)
    aim()
    if (hands.pulls(target)) {
      pulling = { id: e.pointerId, x: e.clientX, y: e.clientY }
      return use()
    }
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (locked) return
    const scale = (2 * view().halfAngle) / canvas.clientHeight
    if (pulling?.id === e.pointerId) {
      hands.move((e.clientX - pulling.x) * scale, (e.clientY - pulling.y) * scale)
      pulling = { id: pulling.id, x: e.clientX, y: e.clientY }
      // What is held up follows the pointer itself.
      pointer = share(e)
    } else if (finger?.id === e.pointerId) {
      const [dx, dy] = [e.clientX - finger.x, e.clientY - finger.y]
      finger = { id: finger.id, x: e.clientX, y: e.clientY, far: finger.far + Math.hypot(dx, dy) }
      // Dragging moves what is seen, as everywhere in REALMS.
      if (finger.far > 5) look(-dx * scale, -dy * scale)
    } else if (started && e.pointerType === 'mouse') pointer = share(e)
  })
  canvas.addEventListener('pointerup', (e) => {
    if (pulling?.id === e.pointerId) {
      pulling = null
      aim()
      return hands.release()
    }
    if (finger?.id !== e.pointerId) return
    const pressed = finger.far <= 5
    finger = null
    if (!pressed) return
    aim()
    use()
  })
  canvas.addEventListener('pointercancel', () => {
    finger = pulling = null
    hands.release()
  })

  return {
    held, aim, use,
    /** What is looked at now. */
    get target() { return target },
    get locked() { return locked },
    get started() { return started },
    get refused() { return refused },
    get used() { return used },
    /** Where the keys want to go: ahead or back, right or left, and whether in a hurry. */
    get going() {
      const way = (one: Way, other: Way) => (held.has(one) ? 1 : 0) - (held.has(other) ? 1 : 0)
      return { ahead: way('ahead', 'back'), right: way('right', 'left'), hurry: held.has('hurry') }
    },
    /** For automated checks: as if someone had stepped aboard. */
    enter() {
      started = true
      board.hidden = true
    },
  }
}

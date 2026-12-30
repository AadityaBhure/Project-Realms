/* Sound on or off, by a button or a key, and remembered. */

import type { Sounds } from '../sound/sounds.ts'

export function createVolume(sounds: Sounds) {
  let button: HTMLButtonElement | null = null
  const write = () => button && (button.textContent = sounds.muted ? 'Sound on' : 'Mute')
  try {
    sounds.muted = localStorage.getItem('sound') === 'off'
  } catch {
    sounds.muted = false
  }
  function turn() {
    sounds.muted = !sounds.muted
    write()
    try {
      localStorage.setItem('sound', sounds.muted ? 'off' : 'on')
    } catch {
      // Storage is blocked: the choice lasts until the page closes.
    }
  }
  return {
    turn,
    set button(to: HTMLButtonElement) {
      button = to
      write()
    },
    key(code: string): boolean {
      if (code === 'KeyM') turn()
      return code === 'KeyM'
    },
  }
}

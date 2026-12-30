/* What is written over the picture: what someone looks at, and how the boat goes while they stand at the wheel. */

import type { Bench } from '../bench.ts'
import type { Target } from '../boat/things.ts'
import { bearing, levers, running } from '../boat/things.ts'
import { phone } from './device.ts'
import type { Page } from './page.ts'

export function createWords({ aimed, helm, dot, board, canvas }: Page, { things, body, afloat }: Bench) {
  const { person, drive } = things
  let wrote = ''

  function going(): string {
    const power = Math.round(Math.abs(drive.throttle) * 100)
    const angle = Math.round(Math.abs(afloat.rudder) * 57.3)
    const engines = !drive.engine ? 'Engines off'
      : !running(drive)[1] ? 'Starting the engines'
      : Math.abs(drive.twist) > 0.2 ? `Turning to ${drive.twist > 0 ? 'port' : 'starboard'} with the engines`
      : Math.abs(drive.apart) > 0.05 ? `Levers at ${levers(drive).map((v) => `${Math.round(v * 100)}%`).join(' and ')}`
      : power < 5 ? 'Out of gear' : `${drive.throttle < 0 ? 'Astern' : 'Ahead'} ${power}%`
    const steers = drive.course !== null ? `autopilot holds ${bearing(drive.course)}°` : angle ? `rudder ${angle}° ${afloat.rudder > 0 ? 'port' : 'starboard'}` : 'rudder amidships'
    return `${engines}, ${Math.abs(things.going.knots).toFixed(1)} knots, ${steers}, heading ${bearing(body.heading)}°`
  }

  /** `refused` is a browser that does not let the page have the mouse; `busy` is something held up to be used. */
  return (target: Target | null, { locked, started, refused }: { locked: boolean; started: boolean; refused: boolean }, busy: boolean) => {
    const label = target?.label ?? ''
    const steering = person.doing === 'helm'
    const text = steering ? going() : ''
    const all = `${label}|${text}|${target?.act ? 1 : 0}|${locked}|${started}|${busy ? 1 : 0}|${person.doing}`
    if (all === wrote) return
    wrote = all
    aimed.hidden = !label
    aimed.textContent = label
    aimed.classList.toggle('only', !target?.act)
    aimed.classList.toggle('low', !!target?.low)
    canvas.style.cursor = !locked && target?.act ? 'pointer' : ''
    helm.hidden = !steering
    helm.textContent = text
    dot.hidden = !locked || person.doing === 'scope' || busy
    // After Esc, the way back in.
    board.hidden = locked || (started && (phone || refused || busy))
    if (started) board.textContent = 'Carry on walking'
  }
}

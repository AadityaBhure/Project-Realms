/* Brings the radio, the phone and the speaker together: who plays, what is heard from where, and what hands do with them. */

import type { Band } from '../sound/ears.ts'
import type { Gadget, Hands } from '../hands/hands.ts'
import type { Use } from '../hands/together.ts'
import type { Vector } from '../boat/shapes.ts'
import type { Bench } from '../bench.ts'
import { loudness } from '../boat/things.ts'
import { createDial } from './dial.ts'
import { createPhone } from './phone.ts'
import { createPlayer } from './player.ts'
import { createReceiver } from './receiver.ts'
import { STATIONS } from './stations.ts'
import { createTele } from './tele.ts'

export function createMusic() {
  const receiver = createReceiver()
  const player = createPlayer()
  const tele = createTele(player)
  let bench: Bench | null = null
  let radio: { level: number } | null = null
  const lost = (name: string) => bench?.ship.hidden.has(name) ?? false
  const phone = createPhone({
    player, receiver, hours: () => bench?.things.going.hours ?? 12, radio: () => bench?.things.radio.on ?? false, speaker: () => !lost('loose-speaker'),
    muted: () => bench?.sounds.muted ?? false, tv: () => tele.on,
  })
  const dial = createDial(receiver)
  let was = { radio: false, player: false }
  let hands: Hands | null = null
  let select: HTMLSelectElement | null = null

  const place = (name: string): Vector => {
    const m = bench!.ship.matrices.get(name)!
    return [m[12], m[13], m[14]]
  }

  /** Every picture, whether or not anything is heard. */
  function step(dt: number) {
    const set = bench!.things.radio
    // Only one of the two plays.
    if (set.on && !was.radio && player.playing) player.pause()
    else if (player.playing && !was.player && set.on) set.on = false
    // What was on television goes on once the radio is off again.
    if (was.radio && !set.on && tele.on && player.held) player.play()
    // A phone on the sea bed plays nothing.
    if (lost('loose-phone') && player.playing && !tele.on) player.pause()
    was = { radio: set.on, player: player.playing }
    receiver.step(dt, set.on)
    if (radio) radio.level = 2 * loudness(set.loud)
    const small = lost('loose-speaker')
    player.step(dt, place(small ? 'loose-phone' : 'loose-speaker'), small)
    phone.step(dt)
    dial.step()
    tele.step(dt, bench!, phone.gadget.up)
    bench!.ship.move('part-tuner', { axis: [0, 0, 1], angle: -1.4 * (receiver.at - 98) })
    if (select) {
      const s = receiver.station
      select.selectedIndex = set.on ? (s ? STATIONS.indexOf(s) + 1 : select.options.length - 1) : 0
    }
  }

  const band: Band = {
    open(context, box, stand, make) {
      radio = stand
      receiver.open(context, box)
      player.open(context, make)
    },
    // The other tab is where its songs are chosen.
    get stays() {
      return player.sharing && player.playing
    },
    rest() {
      receiver.rest()
      player.audio.pause()
    },
    wake() {
      if (!player.held && !player.sharing && player.song >= 0) player.play()
    },
    controls({ choice }) {
      select = choice('Radio', ['Off', ...STATIONS.map((s) => s.short), 'Between two'], 0, (i) => {
        if (!bench) return
        const s = STATIONS[i - 1]
        bench.things.radio.on = i > 0
        if (s) receiver.set(s)
      })
      select.options[select.options.length - 1].disabled = true
    },
  }

  /** What stands under the knob, and what a click on it does. */
  function tuner() {
    const { state, station: s } = receiver
    const next = () => receiver.set(STATIONS[(STATIONS.findIndex((x) => x.at > receiver.at + 0.05) + STATIONS.length) % STATIONS.length])
    const where = s ? `${s.name}, ${s.from}` : ''
    const label = {
      off: 'The radio is off. Its button is under the loudspeaker', between: 'Nothing here. Drag to tune, click for the next station', coming: `Looking for ${where}`,
      playing: `${where}. Drag to tune, click for the next station`, silent: `${where}, does not answer now`,
    }[state]
    return { label, act: next }
  }

  return {
    band,
    live: { screen: phone.live, dial: dial.live },
    /** The picture on the television, and its light. */
    tv: tele.screen,
    /** What is held up to be used. */
    gadgets: [phone.gadget] as Gadget[],
    /** Before each picture: how wide the eyes see, and which share of its pixels are drawn. */
    look(halfAngle: number, drawn: number) {
      phone.sharpen(drawn < 0.8 && phone.gadget.up && !!hands?.busy && (hands.closer ?? 0) > 1.05, halfAngle)
    },
    /** What hands do with the radio, the phone and the television. */
    use(with_: Bench, all: Hands): Use {
      bench = with_
      hands = all
      const { things, sounds, model } = bench
      const at = model.parts.find((p) => p.name === 'part-tuner')!.at
      things.added.set('tuner', tuner)
      things.knobs.set('tuner', (by) => {
        const before = Math.floor(receiver.at * 2.5)
        receiver.turn(by * 9)
        if (Math.floor(receiver.at * 2.5) !== before) sounds.click({ kind: 'knob', at })
      })
      things.added.set('tv', tele.press)
      things.added.set('switch-tv', tele.use)
      if (import.meta.env.DEV) Object.assign(all, { receiver, player, phone, tele })
      return {
        closer: (usual) => tele.closer(usual),
        get tilt() { return tele.tilt },
        get busy() { return tele.watching },
        aim(from, way, next) {
          const found = next()
          if (tele.watching) return tele.hint()
          if (all.busy || (all.closer ?? 0) > 2 || things.gliding || things.person.doing === 'scope') return found
          // It can be used from across the cabin, also with something in the hand. It is too large to light up when looked at.
          const far = tele.hit(from, way)
          return far === null || (found?.far ?? Infinity) < far - 0.02 ? found : { name: 'tv', part: 'none', far, ...tele.press() }
        },
        press(_target, next) {
          if (!tele.watching) return next()
          tele.look()
          return true
        },
        wheel(up, next) {
          if (!tele.watching) return next()
          tele.volume(up)
          return true
        },
        key(code, down, next) {
          // While something is held up, its keys are not the television's.
          if (next() || (down && (tele.watching || !all.busy) && tele.key(code))) return true
          if (!tele.watching || !down || code !== 'KeyE') return false
          tele.look()
          return true
        },
        move(_right, _down, next) {
          if (!tele.watching) return next()
          tele.stir()
          return true
        },
        step,
        keys: [['E, with the phone', 'hold it up, or lower it'], ['T, in the aft cabin', 'turn the TV on or off'], ['C, with the TV on', 'watch something else']],
      }
    },
  }
}

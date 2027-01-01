/* What is heard of the finds: surf on rocks, a fog horn, an answer from another boat, dolphins, and paper. All soft. */

import type { Vector } from '../boat/shapes.ts'
import { plop } from '../fishing/sounds.ts'
import type { More, Stand } from '../sound/ears.ts'
import { breath, ring } from '../sound/struck.ts'

const LOUD = { engine: 0.34, surf: 0.55, fog: 0.5, answer: 0.5, dolphin: 0.42, paper: 0.3, bottle: 0.4 }

/** Waves that run up rocks one after the other and drain off them, as a loop of eleven seconds. */
export function surf(rate: number): Float32Array {
  const [secs, over] = [11, 1.5]
  const raw = new Float32Array(Math.ceil((secs + over) * rate))
  breath(raw, rate, 0, 60, 420, 0.01, 1e4, 0.5)
  for (const [at, hard] of [[0.6, 0.8], [3.1, 1], [4.4, 0.6], [6.9, 1.1], [9.2, 0.75]]) {
    breath(raw, rate, Math.floor(at * rate), 70, 900 + 500 * hard, 0.55, 0.5, 1.5 * hard)
    breath(raw, rate, Math.floor((at + 0.7) * rate), 400, 2100, 0.6, 0.55, 0.3 * hard)
  }
  const [n, m] = [Math.floor(secs * rate), Math.floor(over * rate)]
  const out = raw.slice(0, n)
  for (let i = 0; i < m; i++) out[i] = raw[i] * Math.sqrt(i / m) + raw[n + i] * Math.sqrt(1 - i / m)
  return out
}
/** A slow diesel heard over water: soft thumps, no two alike, as a loop of six seconds. */
export function thumps(rate: number): Float32Array {
  const [secs, beats] = [6, 33]
  const out = new Float32Array(Math.floor(secs * rate))
  for (let k = 0; k < beats; k++) {
    const [from, hard, pitch] = [((k + 0.06 * Math.sin(k * 5.1)) * secs) / beats, 0.75 + 0.25 * Math.sin(k * 2.4 + 1), 58 + 5 * Math.sin(k * 1.7)]
    for (let i = 0; i < rate * 0.3; i++) {
      const t = i / rate
      const swell = Math.min(1, t / 0.014) * Math.exp(-t * 17) * hard
      out[(Math.floor(from * rate) + i + out.length) % out.length] += 0.5 * swell * (Math.sin(2 * Math.PI * pitch * t) + 0.35 * Math.sin(2 * Math.PI * pitch * 2.02 * t + 0.6) + 0.12 * Math.sin(2 * Math.PI * pitch * 3.9 * t))
    }
  }
  return out
}
/** A deep pipe blown for three seconds, far away: its edge is lost on the way. */
export function fogHorn(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * 5.2))
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const swell = Math.min(1, t / 0.35) * (t < 3 ? 1 : Math.exp(-(t - 3) * 2.2))
    const f = 2 * Math.PI * (104 * t - (t > 2.8 ? 5 * (t - 2.8) ** 2 : 0))
    out[i] = 0.3 * swell * (Math.sin(f) + 0.42 * Math.sin(2 * f + 0.4) + 0.2 * Math.sin(3 * f + 1) + 0.07 * Math.sin(4 * f))
  }
  return out
}
/** Two short notes on a small horn that is blown by mouth. */
export function answer(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * 2.4))
  for (const [from, long, pitch] of [[0, 0.42, 233], [0.62, 1, 233]]) {
    for (let i = Math.floor(from * rate); i < out.length; i++) {
      const t = i / rate - from
      const swell = Math.min(1, t / 0.06) * (t < long ? 1 : Math.exp(-(t - long) * 9))
      const f = 2 * Math.PI * pitch * (t + 0.0012 * Math.sin(5 * t))
      out[i] += 0.22 * swell * (Math.sin(f) + 0.6 * Math.sin(2 * f + 0.7) + 0.4 * Math.sin(3 * f + 0.2) + 0.16 * Math.sin(4 * f + 2) + 0.08 * Math.sin(5 * f))
    }
  }
  return out
}
/** A dolphin breathes out and in again. */
export function puff(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * 0.9))
  breath(out, rate, 0, 260, 1500, 0.02, 0.09, 1.1)
  breath(out, rate, Math.floor(rate * 0.24), 500, 1900, 0.09, 0.05, 0.35)
  return out
}
function rustle(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * 0.8))
  for (let k = 0; k < 6; k++) breath(out, rate, Math.floor(rate * 0.09 * k), 500, 2300, 0.03, 0.035, 0.25 + 0.2 * Math.random())
  return out
}
function pop(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * 0.5))
  ring(out, rate, 0, 410, 32, 0.4, 0.003, 1.2)
  ring(out, rate, 0, 830, 46, 0.12, 0.003, 1)
  breath(out, rate, 0, 200, 1200, 0.004, 0.02, 0.5)
  return out
}

export function createFindSounds(horn: () => void) {
  let context: AudioContext | null = null
  let shore: Stand | null = null
  let motor: Stand | null = null
  let places: Stand[] = []
  let next = 0
  const made = new Map<string, AudioBuffer>()
  function buffer(name: string, make: (rate: number) => Float32Array) {
    const was = made.get(name)
    if (was) return was
    const samples = make(context!.sampleRate)
    const it = context!.createBuffer(1, samples.length, context!.sampleRate)
    it.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
    made.set(name, it)
    return it
  }
  /** Far things are put 20 metres off in their own direction, as loud as they are from where they really are. */
  function towards(at: Vector, carries: number): { at: Vector; share: number } {
    const far = Math.hypot(...at)
    return { at: far > 20 ? (at.map((v) => (v * 20) / far) as Vector) : at, share: Math.min(1, carries / Math.max(far, 1)) }
  }
  function play(name: string, make: (rate: number) => Float32Array, at: Vector, loud: number, carries: number, late = 0) {
    if (!context || context.state !== 'running' || !places.length) return
    const stand = places[next++ % places.length]
    const from = context.createBufferSource()
    from.buffer = buffer(name, make)
    const to = towards(at, carries)
    from.playbackRate.value = 0.97 + 0.06 * Math.random()
    from.connect(stand.gain)
    Object.assign(stand, { at: to.at, level: loud * to.share })
    from.start(context.currentTime + 0.02 + late)
  }
  const own: More = {
    open(c, stand) {
      context = c
      shore = stand([0, 1, -20], 'out', LOUD.surf, 20)
      shore.level = 0
      const from = c.createBufferSource()
      Object.assign(from, { buffer: buffer('surf', surf), loop: true })
      from.connect(shore.gain)
      from.start()
      motor = stand([0, 1, -20], 'out', LOUD.engine, 20)
      motor.level = 0
      const runs = c.createBufferSource()
      Object.assign(runs, { buffer: buffer('thumps', thumps), loop: true })
      runs.connect(motor.gain)
      runs.start()
      places = Array.from({ length: 5 }, () => stand([0, 1, -20], 'out', 1, 20))
    },
    step() {},
    horn,
  }
  return {
    own,
    /** Surf at a place on board's own directions, and how high the waves are there, m. */
    surf(at: Vector | null, waves: number) {
      if (!shore) return
      const to = at && towards(at, 45)
      if (to) shore.at = to.at
      shore.level = to && at ? to.share * Math.min(1, 0.25 + 0.45 * waves) * Math.min(1, Math.max(0, (700 - Math.hypot(...at)) / 300)) : 0
    },
    /** Another boat's engine, and how hard it works, 0 to 1. */
    engine(at: Vector | null, hard: number) {
      if (!motor) return
      const to = at && towards(at, 38)
      if (to) motor.at = to.at
      motor.level = to && at ? to.share * hard * Math.min(1, Math.max(0, (420 - Math.hypot(...at)) / 200)) : 0
    },
    fog: (at: Vector) => play('fog', fogHorn, at, LOUD.fog, 700),
    answer: (at: Vector) => play('answer', answer, at, LOUD.answer, 260),
    breath: (at: Vector) => play(`breath ${next % 3}`, puff, at, LOUD.dolphin, 14),
    falls: (at: Vector, hard: number) => play(`falls ${next % 3}`, (r) => plop(r, 0.6 + 0.4 * hard), at, LOUD.dolphin * 1.3 * hard, 14),
    pop: (at: Vector) => play('pop', pop, at, LOUD.bottle, 4),
    rustle: (at: Vector) => play('rustle', rustle, at, LOUD.paper, 4),
  }
}

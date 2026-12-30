/*
 * The living set of waves behind a spectral sea. Changing the wind, the depth or the gravity never
 * restarts the sea: every wave keeps its place and grows, shrinks or changes speed from there.
 */

import type { Band, SeaState, Spectrum } from './spectrum.ts'
import { createSpectrum, initialAmplitudes } from './spectrum.ts'

export interface Waves {
  bands: Band[]
  resolution: number
  spectrum: Spectrum
  /** The sea before the latest change. */
  previous: Spectrum
  /** Amplitudes before and after the latest change, per band: h0(k) and conj(h0(-k)). */
  from: Float32Array[]
  to: Float32Array[]
  /** When the amplitudes were last blended, and for how long. */
  start: number
  length: number
  /** Amplitudes count time from here, to keep numbers small on the graphics card. */
  base: number
  /** Raised whenever the arrays change. */
  version: number
  /** Blends to a new sea. While one blend runs, only the newest request waits its turn. */
  change(state: SeaState, now: number, seconds: number): void
  /** Finishes the present blend within this many seconds, going on from where it is. */
  hurry(now: number, seconds: number): void
  /** Call once a frame: starts a waiting change, and moves the time origin forward now and then. */
  tidy(now: number): void
}

export const mixAt = (w: Pick<Waves, 'start' | 'length'>, t: number) => {
  const f = w.length > 0 ? Math.min(1, Math.max(0, (t - w.start) / w.length)) : 1
  return f * f * (3 - 2 * f)
}

/** Changes begin this much later, after the moments the processor has already worked out. */
const LEAD = 0.26

const signed = (n: number, N: number) => (n < N / 2 ? n : n - N)

export function createWaves(state: SeaState, bands: Band[], N: number): Waves {
  const spectrum = createSpectrum(state)
  const first = bands.map((band, i) => initialAmplitudes(spectrum, band, i, N))
  const omegas = bands.map(() => new Float64Array(N * N))
  /** Extra phase each wave has gathered from changes of speed. */
  const phases = bands.map(() => new Float64Array(N * N))

  function writeOmegas(s: Spectrum) {
    bands.forEach((band, b) => {
      const dk = (2 * Math.PI) / band.size
      for (let i = 0; i < N * N; i++) {
        const k = Math.hypot(signed(i % N, N), signed(Math.floor(i / N), N)) * dk
        omegas[b][i] = k > 0 ? s.omega(k) : 0
      }
    })
  }
  writeOmegas(spectrum)

  /** Turns each wave by an angle: h0(k) one way and conj(h0(-k)) the other. */
  function turn(arrays: Float32Array[], angle: (band: number, i: number) => number) {
    arrays.forEach((a, b) => {
      for (let i = 0; i < N * N; i++) {
        const o = i * 4
        if (a[o] === 0 && a[o + 1] === 0 && a[o + 2] === 0 && a[o + 3] === 0) continue
        const c = Math.cos(angle(b, i))
        const s = Math.sin(angle(b, i))
        const [p, q, r, v] = [a[o], a[o + 1], a[o + 2], a[o + 3]]
        a[o] = p * c - q * s
        a[o + 1] = p * s + q * c
        a[o + 2] = r * c + v * s
        a[o + 3] = v * c - r * s
      }
    })
  }

  let waiting: [SeaState, number] | null = null

  const waves: Waves = {
    bands, resolution: N, spectrum, previous: spectrum, from: first, to: first, start: 0, length: 0, base: 0, version: 0,
    change(next, now, seconds) {
      if (mixAt(waves, now) < 1) {
        waiting = [next, seconds]
        return
      }
      waiting = null
      const from = waves.to
      const was = waves.spectrum.state
      waves.previous = waves.spectrum
      waves.spectrum = createSpectrum(next)
      if (next.depth !== was.depth || next.gravity !== was.gravity) {
        // The old waves keep their speeds and the new ones have theirs. Both are in step halfway through.
        const before = omegas.map((o) => o.slice())
        writeOmegas(waves.spectrum)
        const middle = now + LEAD + seconds / 2 - waves.base
        const gained = (b: number, i: number) => ((omegas[b][i] - before[b][i]) * middle) % (2 * Math.PI)
        phases.forEach((p, b) => p.forEach((_, i) => (p[i] += gained(b, i))))
      }
      const to = bands.map((band, i) => initialAmplitudes(waves.spectrum, band, i, N))
      turn(to, (b, i) => phases[b][i])
      Object.assign(waves, { from, to, start: now + LEAD, length: seconds, version: waves.version + 1 })
    },
    hurry(now, seconds) {
      const f = Math.min(1, Math.max(0, (now - waves.start) / Math.max(1e-6, waves.length)))
      if (f >= 1 || (1 - f) * waves.length <= seconds) return
      waves.length = seconds / (1 - f)
      waves.start = now - f * waves.length
    },
    tidy(now) {
      if (mixAt(waves, now) < 1) return
      if (waiting) return waves.change(waiting[0], now, waiting[1])
      if (now - waves.base < 600) return
      const passed = now - waves.base
      const by = (b: number, i: number) => -((omegas[b][i] * passed) % (2 * Math.PI))
      turn(waves.to, by)
      phases.forEach((p, b) => p.forEach((_, i) => (p[i] += by(b, i))))
      Object.assign(waves, { from: waves.to, previous: waves.spectrum, length: 0, base: now, version: waves.version + 1 })
    },
  }
  return waves
}

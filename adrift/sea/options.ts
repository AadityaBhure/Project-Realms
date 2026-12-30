/* Every way the sea can be changed. */

import type { SeaState } from './spectrum.ts'
import { DEEP, GRAVITY, REFERENCE } from './spectrum.ts'

/** The whole sea as the page's controls describe it. */
export interface Settings extends SeaState {
  sharp: number
  /** Foam compared with the measured amount. */
  foam: number
  foamLife: number
  /** How far breaking crests are thrown forward, and how much spray they toss, compared with the design. */
  curl: number
  spray: number
}

export const DEFAULTS: Settings = { ...REFERENCE, sharp: 1, foam: 1, foamLife: 4, curl: 1, spray: 1 }

type Key = keyof Settings

export interface Option {
  key: Key
  label: string
  min: number
  max: number
  step: number
  /** Between the setting and the slider's own position, where they differ. */
  toSlider?(value: number): number
  toValue?(position: number): number
  show(value: number): string
}

/** Compass bearing, 0 to 359, of a direction on the water. The camera first looks north. */
const bearing = (angle: number) => (((Math.round((angle * 180) / Math.PI) + 90) % 360) + 360) % 360
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
const direction = (key: Key, label: string): Option => ({
  key, label, min: 0, max: 355, step: 5,
  toSlider: bearing,
  toValue: (degrees) => ((degrees - 90) * Math.PI) / 180,
  show: (angle) => `${bearing(angle)}°, ${POINTS[Math.round(bearing(angle) / 45) % 8]}`,
})
const height = (key: Key, label: string): Option => ({ key, label, min: 0, max: 8, step: 0.25, show: (v) => (v ? `${v} m` : 'none') })
const period = (key: Key, label: string): Option => ({ key, label, min: 5, max: 18, step: 0.5, show: (v) => `${v} s` })

export const GROUPS: { name: string; options: Option[] }[] = [
  {
    name: 'Wind waves',
    options: [
      { key: 'wind', label: 'Wind speed', min: 1, max: 28, step: 1, show: (v) => `${v} m/s` },
      direction('windAngle', 'Wind blows towards'),
      {
        key: 'fetch', label: 'Open water upwind', min: 0, max: 60, step: 1,
        toSlider: (m) => Math.round(20 * Math.log10(m / 1000)),
        toValue: (p) => 1000 * 10 ** (p / 20),
        show: (m) => `${m < 9950 ? (m / 1000).toFixed(1) : Math.round(m / 1000)} km`,
      },
      {
        key: 'align', label: 'Waves follow the wind', min: -10, max: 10, step: 1,
        toSlider: (v) => Math.round(10 * Math.log10(v) * 1.25),
        toValue: (p) => 10 ** (p / 12.5),
        show: (v) => (v < 0.4 ? 'hardly' : v < 0.8 ? 'loosely' : v < 1.3 ? 'as measured' : v < 3 ? 'closely' : 'very closely'),
      },
    ],
  },
  { name: 'Swell', options: [height('swellHeight', 'Height'), period('swellPeriod', 'Time between waves'), direction('swellAngle', 'Travels towards')] },
  { name: 'Second swell', options: [height('crossHeight', 'Height'), period('crossPeriod', 'Time between waves'), direction('crossAngle', 'Travels towards')] },
  {
    name: 'Water',
    options: [
      {
        key: 'depth', label: 'Depth', min: 3, max: 27, step: 1,
        toSlider: (m) => Math.round(10 * Math.log10(m)),
        toValue: (p) => (p >= 27 ? DEEP : 10 ** (p / 10)),
        show: (m) => (m >= DEEP ? 'deep ocean' : `${m < 10 ? m.toFixed(1) : Math.round(m)} m`),
      },
      { key: 'gravity', label: 'Gravity', min: 1.6, max: 20, step: 0.1, show: (v) => (Math.abs(v - GRAVITY) < 0.06 ? 'Earth' : `${(v / GRAVITY).toFixed(2)} of Earth`) },
    ],
  },
  {
    name: 'Crests and foam',
    options: [
      { key: 'sharp', label: 'Crest sharpness', min: 0, max: 1.3, step: 0.1, show: (v) => (v === 1 ? 'natural' : v.toFixed(1)) },
      { key: 'foam', label: 'Foam', min: 0, max: 4, step: 0.25, show: (v) => (v === 1 ? 'as measured' : v ? `${v} times` : 'none') },
      { key: 'foamLife', label: 'Foam lasts', min: 1, max: 25, step: 1, show: (v) => `${v} s` },
      { key: 'curl', label: 'Breaking crests curl', min: 0, max: 2, step: 0.25, show: (v) => (v === 1 ? 'natural' : v ? `${v} times` : 'not at all') },
      { key: 'spray', label: 'Spray from crests', min: 0, max: 3, step: 0.25, show: (v) => (v === 1 ? 'natural' : v ? `${v} times` : 'none') },
    ],
  },
]

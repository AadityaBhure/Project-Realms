/* Worlds: a few ready-made ones, and those that a visitor keeps in the browser. Needs no browser to be checked. */

import { WEATHERS } from '../weather/weathers.ts'
import { SEAS } from '../sky/moments.ts'
import type { Swell } from '../weather/weather.ts'
import { FASTEST } from './clock.ts'
import type { Changes } from './fine.ts'
import { sensible } from './fine.ts'

/** The first one leaves the swell to the weather. */
export const SWELLS: [Swell | null, string][] = [[null, 'As the weather brings it'], [[0.25, 9], 'Hardly any'], [[1, 11], 'Low, 1 metre'], [[3, 14], 'Long, 3 metres'], [[5.5, 16], 'Huge, 5.5 metres']]

export interface World {
  name: string
  /** Which sea it is, by its short name. Without one it is the first. */
  sea?: string
  /** One of the moments that the sky knows, or an exact time. */
  at: string | number
  /** Seconds that pass in one of ours. */
  pace: number
  weather: string
  /** Whether other places have other weather. */
  alone: boolean
  /** Its place in `SWELLS`. */
  swell: number
  magic: number
  /** Which lamps are lit: in the cabins, on deck, and for others to see her by. */
  lamps: [boolean, boolean, boolean]
  /** Everything that was changed under Advanced. */
  fine?: Changes
}

export const READY: World[] = [
  { name: 'Evening turns to magic', at: 'Golden hour', pace: 72, weather: 'Fair', alone: true, swell: 0, magic: 1, lamps: [true, false, false] },
  { name: 'An ordinary day', at: 'Sunrise', pace: 72, weather: 'Fair', alone: true, swell: 0, magic: 0, lamps: [false, false, false] },
  { name: 'Night of magic', at: 'Milky Way', pace: 0, weather: 'Clear', alone: false, swell: 1, magic: 1, lamps: [true, false, false] },
  { name: 'Sunset over a huge swell', at: 'Sunset', pace: 0, weather: 'Clear', alone: false, swell: 4, magic: 0, lamps: [false, false, false] },
  { name: 'Moonlit gale', at: 'Full moon', pace: 1, weather: 'Gale', alone: false, swell: 0, magic: 0.5, lamps: [true, false, true] },
  { name: 'Lights in the fog', at: 'First light', pace: 0, weather: 'Sea fog', alone: false, swell: 1, magic: 0.7, lamps: [true, false, true] },
]

export const MOST = 20
const KEY = 'worlds'
const among = <T,>(list: readonly T[], i: unknown): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < list.length

/** What was kept may be old, or changed by hand. What makes no sense is left out. */
export function readable(found: unknown): World[] {
  if (!Array.isArray(found)) return []
  return found.filter((w): w is World => !!w && typeof w === 'object'
    && typeof w.name === 'string' && w.name.length > 0 && w.name.length <= 40
    // Within a few hundred years, for which the sky's sums are made.
    && typeof w.at === 'number' && Math.abs(w.at) < 1e13
    && typeof w.pace === 'number' && w.pace >= 0 && w.pace <= FASTEST
    && WEATHERS.some(({ name }) => name === w.weather)
    && typeof w.alone === 'boolean' && among(SWELLS, w.swell)
    && typeof w.magic === 'number' && w.magic >= 0 && w.magic <= 1
    && Array.isArray(w.lamps) && w.lamps.length === 3 && w.lamps.every((l: unknown) => typeof l === 'boolean')).slice(0, MOST)
    .map(({ sea, ...w }) => ({ ...w, ...(SEAS.some(({ slug }) => slug === sea) ? { sea } : {}), fine: sensible(w.fine) }))
}
export function kept(): World[] {
  try {
    return readable(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return []
  }
}
/** False if the browser does not let us keep anything. */
export function keep(worlds: World[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(worlds))
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- worlds in a link

const MARK = '#world='
/** A link to this page that brings a world along. Nothing is stored anywhere: all of it is in the link. */
export function linkTo(world: World, page: string): string {
  const { name, sea, at, pace, weather, alone, swell, magic, lamps, fine } = world
  const short = JSON.stringify({ name, sea, at, pace, weather, alone, swell, magic, lamps, ...(Object.keys(fine ?? {}).length ? { fine } : {}) }, (_key, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v))
  const bytes = Array.from(new TextEncoder().encode(short), (b) => String.fromCharCode(b)).join('')
  return page + MARK + btoa(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
/** The world that a link brings along, if there is one and it makes sense. */
export function worldFrom(hash: string): World | null {
  if (!hash.startsWith(MARK) || hash.length > 9000) return null
  try {
    const bytes = atob(hash.slice(MARK.length).replaceAll('-', '+').replaceAll('_', '/'))
    const only = JSON.parse(new TextDecoder().decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0)))) as World
    const [world] = readable([{ ...only, pace: Math.max(0, Number(only.pace)) }])
    return world ?? null
  } catch {
    return null
  }
}
/** Keeps the world of an unfinished journey among someone's own before another one takes its place, if it would be lost. */
export function rescue(world: World): string | null {
  const mine = kept()
  if (mine.length >= MOST || [...READY, ...mine].some((w) => w.name === world.name)) return null
  const name = 'My last world'
  return keep([...mine.filter((w) => w.name !== name), { ...world, name }]) ? name : null
}

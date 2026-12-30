/*
 * A journey that goes on where it was left: where the boat lies, what hour and weather it is, what was moved on board
 * and what was met at sea. It is kept in the browser and sent nowhere. Needs no browser to be checked.
 */

import type { Vector } from '../boat/shapes.ts'
import type { World } from '../world/worlds.ts'
import { readable } from '../world/worlds.ts'

/** Something on board that is no longer in its place. */
export interface Moved {
  name: string
  at: Vector
  q: [number, number, number, number]
}
/** What was met at sea, and which letters were read. */
export interface Found {
  /** Which way she pointed when the journey began: the first lighthouse lies ahead of that. */
  begins: number
  met: string[]
  letters: number[]
}
export interface Journey {
  /** The day it began, and how far she has gone since, m. */
  day: string
  sailed: number
  boat: { x: number; z: number; heading: number }
  person: { at: Vector; yaw: number; pitch: number }
  world: World
  anchor: { x: number; z: number; chain: number } | null
  /** Doors, drawers and the hatch, as far as they are open. */
  open: Record<string, number>
  moved: Moved[]
  found: Found
}

const KEY = 'journey'
const number = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most
const numbers = (v: unknown, many: number, most: number) => Array.isArray(v) && v.length === many && v.every((n) => number(n, most))
/** On board, or not far from it. */
const near = (v: unknown): v is Vector => numbers(v, 3, 9)
const ten = (v: number, by = 1000) => Math.round(v * by) / by

/** What was kept may be old, or changed by hand. A journey that makes no sense is not gone on with. */
export function sound(found: unknown): Journey | null {
  if (!found || typeof found !== 'object') return null
  const { day, sailed, boat, person, world, anchor, open, moved, found: things } = found as Partial<Journey>
  const [air] = readable([world])
  if (!air || typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day) || !number(sailed, 1e9) || sailed < 0) return null
  if (!boat || !number(boat.x, 1e7) || !number(boat.z, 1e7) || !number(boat.heading, 1e4)) return null
  if (!person || !near(person.at) || !number(person.yaw, 1e4) || !number(person.pitch, 1.5)) return null
  if (!things || !number(things.begins, 1e4)) return null
  const holds = anchor && number(anchor.x, 1e7) && number(anchor.z, 1e7) && number(anchor.chain, 90) && anchor.chain > 1 && Math.hypot(anchor.x - boat.x, anchor.z - boat.z) < 110
  return {
    day, sailed, boat, person, world: air,
    anchor: holds ? anchor : null,
    open: open && typeof open === 'object' ? Object.fromEntries(Object.entries(open).filter(([, v]) => number(v, 1) && v >= 0)) : {},
    moved: Array.isArray(moved) ? moved.filter((m) => m && typeof m.name === 'string' && near(m.at) && numbers(m.q, 4, 1.01) && Math.abs(Math.hypot(...m.q) - 1) < 0.02) : [],
    found: {
      begins: things.begins,
      met: Array.isArray(things.met) ? things.met.filter((m) => typeof m === 'string').slice(0, 2000) : [],
      letters: Array.isArray(things.letters) ? things.letters.filter((n) => Number.isInteger(n)).slice(0, 100) : [],
    },
  }
}

export function lastJourney(): Journey | null {
  try {
    return sound(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return null
  }
}

/** `write` is asked for the journey as it is, now and then and when the page is left. */
export function keepJourney(write: () => Journey) {
  let ended = false
  let since = 0
  function keep() {
    if (ended) return
    try {
      localStorage.setItem(KEY, JSON.stringify(write(), (_key, v: unknown) => (typeof v === 'number' ? ten(v, 1e5) : v)))
    } catch {
      // Storage is blocked: the journey lasts until the page closes.
    }
  }
  return {
    keep,
    step(dt: number) {
      if ((since += dt) < 5) return
      since = 0
      keep()
    },
    /** Forgets it, so that the next visit begins anew. */
    end() {
      ended = true
      try {
        localStorage.removeItem(KEY)
      } catch {
        // Nothing was kept.
      }
    },
  }
}

export const today = () => {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((v) => String(v).padStart(2, '0')).join('-')
}
/** What is said to whoever comes back. */
export function welcome({ day, sailed }: Journey, distance: (m: number) => string): string {
  const began = day === today() ? 'today' : `on ${new Date(`${day}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(day.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) })}`
  return `Your boat is where you left her. You set out ${began}${sailed < 100 ? '.' : ` and have come ${distance(sailed)} since.`}`
}

/*
 * What lies where in the endless sea. Every few kilometres there is an island, or there is none, and some of them have
 * a lighthouse. The same place always has the same island. Needs no browser.
 */

import type { Isle } from './isle.ts'

/** The sea is divided into squares this wide, with at most one island in each, m. */
export const APART = 5000
/** How many of them have an island, and how many islands a lighthouse. */
const [ISLANDS, LIGHTS] = [0.72, 0.5]
/** The first lighthouse: how far from the start, and how far to port of where she points. */
const FIRST = { far: 1650, aside: 0.42 }
/** No other island is this close to the start. */
const CLEAR = 3400

const [BEFORE, AFTER] = [
  ['Gannet', 'Old Tom', 'Kettle', 'Herring', 'Widow', 'Lantern', 'Saint Brannoc', 'Grey Seal', 'Cormorant', 'Bell', 'Long Meg', 'Puffin', 'Tinder', 'Black Hen', 'Marrow', 'Three Cousins', 'Whistling', 'Salt', 'Drowsy', 'Finch', 'Oyster', 'Tern', 'Hollow', 'Winter'],
  ['Rock', 'Skerry', 'Holm', 'Isle', 'Stone', 'Head'],
]

export function createChart(seed: number, heading: number) {
  const chance = (i: number, j: number, which: number) => {
    let n = (Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(which, 2147483647) ^ Math.imul(seed, 1274126177)) >>> 0
    n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0
    n = Math.imul(n ^ (n >>> 16), 2246822519 | 0) >>> 0
    return ((n ^ (n >>> 15)) >>> 0) / 4294967296
  }
  function made(i: number, j: number, at: [number, number], light: boolean): Isle {
    const c = (which: number) => chance(i, j, which)
    const round = 42 + 66 * c(3) ** 1.4
    // Neighbours never share a name, nor a part of one if that can be helped.
    const which = (((i * 5 + j * 11 + seed) % 24) + 24) % 24
    const name = `${BEFORE[which]} ${AFTER[(((i + 2 * j + Math.floor(i / 24) + Math.floor(j / 24)) % 6) + 6) % 6]}`
    return {
      name, at, round, high: 7 + 0.11 * round + 5 * c(6), seed: Math.floor(c(7) * 1e6),
      bends: [0.24, 0.12, 0.08, 0.05, 0.035].map((most, k) => [most * (0.35 + 0.65 * c(10 + k)), 2 * Math.PI * c(20 + k)]),
      light: light ? { flashes: 1 + Math.floor(3 * c(8)), every: [10, 12, 15][Math.floor(3 * c(9))] } : null,
    }
  }
  const angle = heading + FIRST.aside
  const first: Isle = { ...made(0, 0, [-Math.sin(angle) * FIRST.far, -Math.cos(angle) * FIRST.far], true), round: 58, high: 13, light: { flashes: 2, every: 12 } }

  const known = new Map<string, Isle | null>()
  function square(i: number, j: number): Isle | null {
    const id = `${i} ${j}`
    const was = known.get(id)
    if (was !== undefined) return was
    const at: [number, number] = [(i + 0.5 + 0.62 * (chance(i, j, 1) - 0.5)) * APART, (j + 0.5 + 0.62 * (chance(i, j, 2) - 0.5)) * APART]
    const clear = Math.hypot(...at) > CLEAR && Math.hypot(at[0] - first.at[0], at[1] - first.at[1]) > CLEAR
    const isle = clear && chance(i, j, 0) < ISLANDS ? made(i, j, at, chance(i, j, 30) < LIGHTS) : null
    if (known.size > 400) known.clear()
    known.set(id, isle)
    return isle
  }
  return {
    first,
    /** All islands within so many metres of a place, the nearest first. */
    around(x: number, z: number, far: number): { isle: Isle; far: number }[] {
      const [a, b] = [Math.floor((x - far) / APART), Math.floor((x + far) / APART)]
      const [c, d] = [Math.floor((z - far) / APART), Math.floor((z + far) / APART)]
      const all: Isle[] = [first]
      for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) {
        const isle = square(i, j)
        if (isle) all.push(isle)
      }
      return all.map((isle) => ({ isle, far: Math.hypot(isle.at[0] - x, isle.at[1] - z) })).filter((one) => one.far < far).sort((p, q) => p.far - q.far)
    },
  }
}
export type Chart = ReturnType<typeof createChart>

/*
 * Which weather lies where. The air over the sea is divided into regions a few kilometres wide, each with weather
 * of its own, and all of them drift with the wind. Neighbours are mostly alike: it gets rougher from region to
 * region, not all at once. Needs no browser.
 */

export type Spot = [number, number]
export interface Region {
  /** Its place in the grid. */
  id: string
  /** Its middle, in kilometres. */
  at: Spot
  /** Its place in `WEATHERS`. */
  weather: number
}
/** Two regions, and how far it is from a place in the first to where the second begins, in kilometres. */
export interface Border {
  own: Region
  next: Region
  /** From the first towards the second. */
  way: Spot
  far: number
}

/** How far apart the middles of regions are, in kilometres. */
export const APART = 8
/** The most that one weather reaches into the next to either side, in kilometres. */
export const SOFT = 1.3

/**
 * The weathers from settled to stormy: up to which share of all regions each goes, and its place in `WEATHERS`.
 * Two in one line are alike in that, and a second chance tells which it is.
 */
const KINDS: [number, [number, number][]][] = [
  [0.18, [[0.3, 9], [1, 0]]],
  [0.46, [[1, 1]]],
  [0.64, [[0.55, 2], [1, 3]]],
  [0.83, [[0.6, 5], [1, 4]]],
  [0.95, [[0.45, 7], [1, 6]]],
  [1, [[1, 8]]],
]

/** How far it is from a place to the line halfway between two regions, below 0 past it. */
export function borderOf(p: Spot, own: Region, next: Region): Border {
  const [x, z] = [next.at[0] - own.at[0], next.at[1] - own.at[1]]
  const apart = Math.hypot(x, z)
  const far = (Math.hypot(p[0] - next.at[0], p[1] - next.at[1]) ** 2 - Math.hypot(p[0] - own.at[0], p[1] - own.at[1]) ** 2) / (2 * apart)
  return { own, next, way: [x / apart, z / apart], far }
}

export function createPlaces(seed: number) {
  /** The region that was given its weather by hand. */
  let given: { id: string; weather: number } | null = null

  const chance = (i: number, j: number, which: number) => {
    let n = (Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801 | 0) ^ Math.imul(which, 2798796415 | 0) ^ Math.imul(seed, 1103515245)) >>> 0
    n = Math.imul(n ^ (n >>> 15), 2246822519 | 0) >>> 0
    n = Math.imul(n ^ (n >>> 13), 3266489917 | 0) >>> 0
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  /** Slow hills over the grid, evened out so that every value is about as common. */
  function unrest(i: number, j: number): number {
    const [x, y] = [i / 2.6, j / 2.6]
    const [a, b] = [Math.floor(x), Math.floor(y)]
    const [u, v] = [x - a, y - b].map((f) => f * f * (3 - 2 * f))
    const hill = (chance(a, b, 1) * (1 - u) + chance(a + 1, b, 1) * u) * (1 - v) + (chance(a, b + 1, 1) * (1 - u) + chance(a + 1, b + 1, 1) * u) * v
    const mixed = 0.72 * hill + 0.28 * chance(i, j, 2)
    return 1 / (1 + Math.exp(-(mixed - 0.5) * 9))
  }
  function region(i: number, j: number): Region {
    const id = `${i} ${j}`
    const at: Spot = [(i + 0.6 * (chance(i, j, 3) - 0.5)) * APART, (j + 0.6 * (chance(i, j, 4) - 0.5)) * APART]
    if (given?.id === id) return { id, at, weather: given.weather }
    const [rough, kind] = [unrest(i, j), chance(i, j, 5)]
    const [, kinds] = KINDS.find(([most]) => rough <= most) ?? KINDS[KINDS.length - 1]
    return { id, at, weather: (kinds.find(([most]) => kind <= most) ?? kinds[0])[1] }
  }
  const distance = (p: Spot, r: Region) => Math.hypot(p[0] - r.at[0], p[1] - r.at[1])
  function around(p: Spot): Region[] {
    const [i, j] = p.map((v) => Math.round(v / APART))
    const found: Region[] = []
    for (let b = j - 3; b <= j + 3; b++) for (let a = i - 3; a <= i + 3; a++) found.push(region(a, b))
    return found.sort((a, b) => distance(p, a) - distance(p, b))
  }

  return {
    /** The region a place is in. */
    at: (p: Spot) => around(p)[0],
    /** The nearest region with other weather, as seen from a place in `own`. */
    beside(p: Spot, own: Region): Border | null {
      const others = around(p).filter((r) => r.weather !== own.weather).map((r) => borderOf(p, own, r))
      return others.reduce<Border | null>((best, b) => (best && best.far <= b.far ? best : b), null)
    },
    /** Somewhere new, in the middle of a region that has this weather and other weather near it. */
    settle(weather: number, turn = Math.random()): Spot {
      const [i, j] = [Math.floor(turn * 4000) - 2000, Math.floor(((turn * 4000) % 1) * 4000) - 2000]
      given = { id: `${i} ${j}`, weather }
      return [...region(i, j).at]
    },
    /** The same, but with one of these weathers next to it, and that not too near. */
    settleBy(weather: number, beside: number[]): Spot {
      let spot: Spot
      let tries = 0
      do {
        spot = this.settle(weather)
        const border = this.beside(spot, this.at(spot))
        if (border && border.far > 3 && beside.includes(border.next.weather)) break
      } while (++tries < 200)
      return spot
    },
  }
}
export type Places = ReturnType<typeof createPlaces>

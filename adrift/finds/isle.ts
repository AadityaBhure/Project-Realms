/*
 * The shape of an island: a round of granite with a shore that bends in and out, cracked into blocks, with room for a
 * lighthouse on top. The water knows only its shore, from the few numbers in `shoreAt`. Needs no browser.
 */

import type { Vector } from '../boat/shapes.ts'

/** How a lighthouse shows itself: so many flashes, one after the other, every so many seconds. */
export interface Signal {
  flashes: number
  every: number
}
export interface Isle {
  name: string
  /** Its middle in the world, m: to the east and to the south. */
  at: [number, number]
  /** How far the shore is from there on average, and how high the rock is. */
  round: number
  high: number
  seed: number
  /** How the shore bends 2, 3, 4, 5 and 6 times on its way round: how much, and from where. */
  bends: [much: number, from: number][]
  light: Signal | null
}

/** The top of the rock is flat this far from its middle, where a lighthouse stands. */
export const FLAT = 9
/** How far under the water its foot is drawn, and how far out that is, m. */
const [DEEP, FOOT] = [11, 17]

/** How far the shore is from the middle in a direction, the angle being that of (x, z). */
export function shoreAt({ round, bends }: Isle, angle: number): number {
  return round * bends.reduce((sum, [much, from], i) => sum + much * Math.cos((i + 2) * angle + from), 1)
}

function dice(x: number, y: number, seed: number): number {
  let n = (Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801 | 0) ^ Math.imul(seed, 1103515245)) >>> 0
  n = Math.imul(n ^ (n >>> 15), 2246822519 | 0) >>> 0
  n = Math.imul(n ^ (n >>> 13), 3266489917 | 0) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function hills(x: number, y: number, seed: number): number {
  const [a, b] = [Math.floor(x), Math.floor(y)]
  const [p, q] = [x - a, y - b]
  const [u, v] = [p * p * (3 - 2 * p), q * q * (3 - 2 * q)]
  return (dice(a, b, seed) * (1 - u) + dice(a + 1, b, seed) * u) * (1 - v) + (dice(a, b + 1, seed) * (1 - u) + dice(a + 1, b + 1, seed) * u) * v
}
/** Rock that has cracked into blocks: how high the nearest block stands, 0 to 1, and how close its edge is, 0 on it. */
function blocks(x: number, y: number, seed: number): [number, number] {
  const [a, b] = [Math.floor(x), Math.floor(y)]
  let [first, second, high] = [9, 9, 0]
  for (let i = a - 1; i <= a + 1; i++) {
    for (let j = b - 1; j <= b + 1; j++) {
      const far = Math.hypot(i + 0.15 + 0.7 * dice(i, j, seed) - x, j + 0.15 + 0.7 * dice(i, j, seed + 1) - y)
      if (far < first) [second, first, high] = [first, far, dice(i, j, seed + 2)]
      else if (far < second) second = far
    }
  }
  return [high, second - first]
}
const soft = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** How high the ground stands above the sea at a place, measured from the island's middle. Below 0 it lies under water. */
export function groundAt(isle: Isle, x: number, z: number): number {
  const far = Math.hypot(x, z)
  const shore = shoreAt(isle, Math.atan2(z, x))
  const off = far - shore
  if (off > FOOT * 1.6) return -DEEP * 2
  const { seed, high } = isle
  // Under water it goes down like a ramp of boulders, and on land it rises quickly, then slowly.
  const inside = Math.max(0, -off)
  let y = off > 0 ? -0.62 * off - 0.004 * off * off : 3.2 * (1 - Math.exp(-inside / 2.2)) + (high - 3.2) * (1 - Math.min(1, far / shore) ** 2.7) * (0.72 + 0.56 * hills(x / 34 + 9, z / 34 + 3, seed + 3))
  // Long ridges, worn round, and blocks between cracks. Close to the water less of both, so that the shore stays where it is.
  const much = 0.25 + 0.75 * soft(0.5, 14, inside)
  const ridge = 1 - Math.abs(2 * hills(x / 19 + 40, z / 11 + 7, seed) - 1)
  y += much * ((ridge - 0.5) * 5.4 + (hills(x / 7, z / 7, seed + 5) - 0.5) * 2.4)
  const [stands, edge] = blocks(x / 4.6 + 0.8 * hills(x / 5, z / 5, seed + 9), z / 3.4, seed + 11)
  y += much * ((stands - 0.5) * 2.5 - 1.1 * (1 - soft(0, 0.16, edge)))
  if (off > 0) y = Math.min(y, -0.25 * off + 0.4)
  if (isle.light) y += (high + 0.6 - y) * (1 - soft(FLAT, FLAT + 9, far))
  return Math.max(-DEEP, y)
}

/** The way that is down the slope at a place, level. */
export function downhill(isle: Isle, x: number, z: number): [number, number] {
  const e = 1.5
  const [a, b] = [groundAt(isle, x - e, z) - groundAt(isle, x + e, z), groundAt(isle, x, z - e) - groundAt(isle, x, z + e)]
  const [r, long] = [Math.hypot(x, z) || 1, Math.hypot(a, b)]
  // Never into the island, whatever a crack may say.
  const [u, v] = [(long ? a / long : 0) + (1.2 * x) / r, (long ? b / long : 0) + (1.2 * z) / r]
  const l = Math.hypot(u, v) || 1
  return [u / l, v / l]
}

/** Corners drawn round it and from its middle outwards, on land and under water. */
const [ROUND, LAND, WET] = [288, 58, 9]
/** Points along one side of the picture of its heights, with which it finds its shadows. */
export const HEIGHTS = 128
export interface Rock {
  /** Seven numbers for each corner: its place, the way it faces, and how much of the sky it sees. */
  corners: Float32Array
  triangles: Uint32Array
  heights: Float32Array
  /** Half the width of that picture, m. */
  span: number
}
/** Works out the rock bit by bit, so that no picture has to wait for it. */
export function* carve(isle: Isle): Generator<void, Rock> {
  const rings = LAND + WET
  const corners = new Float32Array((ROUND + 1) * (rings + 1) * 7)
  let k = 0
  for (let i = 0; i <= ROUND; i++) {
    const angle = ((i % ROUND) / ROUND) * 2 * Math.PI
    const [c, s, shore] = [Math.cos(angle), Math.sin(angle), shoreAt(isle, angle)]
    for (let j = 0; j <= rings; j++) {
      const far = j <= LAND ? shore * (1 - (1 - j / LAND) ** 1.6) : shore + FOOT * ((j - LAND) / WET) ** 1.4
      const [x, z] = [c * far, s * far]
      const y = groundAt(isle, x, z)
      const e = 0.7
      const n: Vector = [groundAt(isle, x - e, z) - groundAt(isle, x + e, z), 2 * e, groundAt(isle, x, z - e) - groundAt(isle, x, z + e)]
      const long = Math.hypot(...n)
      // Hollows see less of the sky than what stands out.
      let round = 0
      for (const [a, b] of [[2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]]) round += groundAt(isle, x + a, z + b)
      corners.set([x, y, z, n[0] / long, n[1] / long, n[2] / long, Math.min(1, Math.max(0.25, 0.82 + 0.34 * (y - round / 4)))], k)
      k += 7
    }
    if (i % 2) yield
  }
  const triangles = new Uint32Array(ROUND * rings * 6)
  let q = 0
  for (let i = 0; i < ROUND; i++) {
    for (let j = 0; j < rings; j++) {
      const a = i * (rings + 1) + j
      const b = a + rings + 1
      triangles.set([a, a + 1, b, b, a + 1, b + 1], q)
      q += 6
    }
  }
  const span = isle.round * (1 + isle.bends.reduce((sum, [much]) => sum + Math.abs(much), 0)) + 4
  const heights = new Float32Array(HEIGHTS * HEIGHTS)
  for (let j = 0; j < HEIGHTS; j++) {
    for (let i = 0; i < HEIGHTS; i++) heights[j * HEIGHTS + i] = groundAt(isle, ((i + 0.5) / HEIGHTS * 2 - 1) * span, ((j + 0.5) / HEIGHTS * 2 - 1) * span)
    if (j % 2) yield
  }
  return { corners, triangles, heights, span }
}

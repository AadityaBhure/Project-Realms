/*
 * How much work a picture may take, from what looks best to what weak graphics can still keep up with. Every step
 * changes only things that are hard to see, as long as that is possible.
 */

export interface Quality {
  name: string
  /** The most pixels drawn along one of the page's, and the fewest. */
  most: number
  least: number
  /** Which part of those the scene itself gets, along one side. */
  share: number
  /** How fine clouds are, 0 to 3. */
  clouds: number
  /** Points along one side of the picture that shadows are found with. */
  shade: number
  /** Frames between two sides of what varnish and brass mirror. */
  mirror: number
  /** Whether the northern lights are painted finely. */
  fine: boolean
  /** Points along one side of the foam around the viewer, and of each sheet of waves. */
  foam: 512 | 1024
  waves: 128 | 256
  /** How closely the water is divided into triangles. */
  mesh: 'close' | 'wide' | 'widest'
  /** Whether the boat makes waves of her own. */
  wake: boolean
  /** A picture that takes longer than this comes late, ms. */
  late: number
}

const best: Quality = { name: 'Ultra', most: 2, least: 1.5, share: 1, clouds: 3, shade: 4096, mirror: 1, fine: true, foam: 1024, waves: 256, mesh: 'close', wake: true, late: 20 }
const high: Quality = { ...best, name: 'High', least: 1, clouds: 2, shade: 2048 }
const medium: Quality = { ...high, name: 'Medium', most: 1.5, clouds: 1, mirror: 4, fine: false, foam: 512, mesh: 'wide' }
const low: Quality = { ...medium, name: 'Low', most: 1, share: 0.56, clouds: 0, mirror: 8, waves: 128, mesh: 'widest', late: 36 }

export const STEPS: Quality[] = [
  best,
  high,
  { ...high, clouds: 1 },
  medium,
  // From here on 30 pictures a second are enough.
  { ...medium, share: 0.8, late: 36 },
  { ...low, most: 1.25, share: 0.67, waves: 256, mesh: 'wide' },
  low,
  { ...low, share: 0.5 },
  { ...low, share: 0.5, wake: false },
]
/** Where a computer begins, and the steps to choose from. */
export const FIRST = 2
export const NAMED: [string, number][] = [['Low', 6], ['Medium', 4], ['High', 1], ['Ultra', 0]]

/** Phones get a lighter picture at most. */
export const PHONE: Quality[] = [0.67, 0.5].map((share) => ({ ...low, most: 1.5, share, wake: false, late: 37 }))

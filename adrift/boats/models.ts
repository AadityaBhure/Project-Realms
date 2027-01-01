/* The other boats and the people on them, as Blender made them. `blender/` has the scripts, `kit.py` says how they are packed. */

import type { Vector } from '../boat/shapes.ts'

const files = import.meta.glob<string>('./models/*.bin', { query: '?url', import: 'default', eager: true })

/** Place 3 x 16 bits, stuff 8, light 8, direction 3 x 8, weight 8, two bones 8 each, place on the stuff 2 x 16, spare 16. */
export const CORNER = 20

export interface Mesh {
  name: string
  from: number
  count: number
}
export interface Packed {
  /** What the largest whole number stands for, m. */
  span: number
  meshes: Mesh[]
  corners: ArrayBuffer
  triangles: Uint32Array
  /** Where the net runs, or the mast stands. */
  marks?: { net?: { low: Vector; top: Vector; step: number }; mast?: Vector; tiller?: Vector; lock?: Vector; lid?: Vector[] }
  /** Where the joints of each person are. */
  joints?: Record<string, Record<string, Vector>>
}

export async function unpack(answer: Blob): Promise<Packed> {
  const data = await new Response(answer.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const bytes = new Uint8Array(data)
  const long = new DataView(data).getUint32(0, true)
  const words = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + long))) as Omit<Packed, 'corners' | 'triangles' | 'meshes'> & { corners: number; count: number; meshes: (Mesh & { first: number })[] }
  let from = 4 + long
  const n = words.corners
  const corners = new ArrayBuffer(n * CORNER)
  const [small, wide] = [new Uint8Array(corners), new Uint16Array(corners)]
  const column = (at: number, bits: 8 | 16) => {
    let value = 0
    if (bits === 8) for (let i = 0; i < n; i++) small[i * CORNER + at] = value = (value + bytes[from + i]) & 255
    else for (let i = 0; i < n; i++) wide[(i * CORNER + at) / 2] = value = (value + bytes[from + i] + (bytes[from + n + i] << 8)) & 65535
    from += (n * bits) / 8
  }
  for (const at of [0, 2, 4]) column(at, 16)
  for (const at of [8, 9, 10, 7, 6, 12, 13, 11]) column(at, 8)
  for (const at of [14, 16]) column(at, 16)
  const triangles = new Uint32Array(words.count)
  for (const mesh of words.meshes) {
    let newest = 0
    for (let i = mesh.from; i < mesh.from + mesh.count; i++) {
      const v = newest - (bytes[from + i] | (bytes[from + words.count + i] << 8) | (bytes[from + 2 * words.count + i] << 16))
      triangles[i] = v + mesh.first
      if (v >= newest) newest = v + 1
    }
  }
  return { ...words, corners, triangles }
}
export async function load(name: string): Promise<Packed> {
  const answer = await fetch(files[`./models/${name}.bin`])
  if (!answer.ok) throw new Error('A boat could not be loaded.')
  return unpack(await answer.blob())
}

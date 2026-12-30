/* Places and boxes on board. */

/** Right, up and back in metres, from the middle of the boat at the waterline. */
export type Vector = [number, number, number]

export interface Box {
  kind: 'solid' | 'use' | 'spot'
  name: string
  at: Vector
  half: Vector
  /** Turn to port, radians. */
  turn: number
  /** A railing or a pane of glass: it stops people but not their eyes. */
  rail?: boolean
  pane?: boolean
}

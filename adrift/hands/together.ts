/*
 * One pair of hands for everything on board. Hands themselves carry and pull (hands.ts); fishing, swimming and the rest
 * add what they do with them. Whoever was added last is asked first, and passes on what is not theirs.
 */

import type { Gaze } from '../bench.ts'
import type { Vector } from '../boat/shapes.ts'
import type { Target } from '../boat/things.ts'
import type { Hands } from './hands.ts'

/** What someone does with the hands. `next` asks whoever comes after. */
export interface Use {
  aim?(from: Vector, way: Vector, next: () => Target | null): Target | null
  pulls?(target: Target | null, next: () => boolean): boolean
  press?(target: Target | null, next: () => boolean): boolean
  move?(right: number, down: number, next: () => boolean): boolean
  wheel?(up: number, next: () => boolean): boolean
  key?(code: string, down: boolean, next: () => boolean): boolean
  throws?(next: () => void): void
  release?(): void
  /** After the hands themselves have moved. */
  step?(dt: number, gaze: Gaze): void
  closer?(next: number | null): number | null
  readonly tilt?: number
  readonly busy?: boolean
  keys?: [string, string][]
}
type Asked = 'aim' | 'pulls' | 'press' | 'move' | 'wheel' | 'key' | 'throws'

export function together(own: Hands): Hands & { add(use: Use): void } {
  const uses: Use[] = []
  function ask<R>(what: Asked, all: unknown[], last: () => R, i = uses.length - 1): R {
    if (i < 0) return last()
    const next = () => ask(what, all, last, i - 1)
    const mine = uses[i][what] as ((...all: unknown[]) => R) | undefined
    return mine ? mine.call(uses[i], ...all, next) : next()
  }
  return {
    add: (use) => void uses.push(use),
    aim: (from, way, other) => ask('aim', [from, way], () => own.aim(from, way, other)),
    pulls: (target) => ask('pulls', [target], () => own.pulls(target)),
    press: (target) => ask('press', [target], () => own.press(target)),
    move: (right, down) => ask('move', [right, down], () => own.move(right, down)),
    wheel: (up) => ask('wheel', [up], () => own.wheel(up)),
    key: (code, down) => ask('key', [code, down], () => own.key(code, down)),
    throws: () => ask('throws', [], () => own.throws()),
    release() {
      for (const use of uses) use.release?.()
      own.release()
    },
    step(dt, gaze) {
      own.step(dt, gaze)
      for (const use of uses) use.step?.(dt, gaze)
    },
    get closer() { return uses.reduce((closer, use) => (use.closer ? use.closer(closer) : closer), own.closer) },
    get tilt() { return uses.reduce((tilt, use) => tilt + (use.tilt ?? 0), 0) },
    get busy() { return own.busy || uses.some((use) => use.busy) },
    get steers() { return own.steers },
    get fire() { return own.fire },
    get holds() { return own.holds },
    get keys() { return [...own.keys, ...uses.flatMap((use) => use.keys ?? [])] },
    lying: (name) => own.lying(name),
    cooks: (name) => own.cooks(name),
    drop: () => own.drop(),
    tidy: () => own.tidy(),
    moved: () => own.moved(),
    lay: (moved) => own.lay(moved),
    // For automated checks; not in the published site.
    ...(import.meta.env.DEV ? { base: own } : {}),
  }
}

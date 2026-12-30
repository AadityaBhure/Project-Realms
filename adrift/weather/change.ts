/*
 * One weather turning into another: everywhere at once when someone asks for it, or from place to place, when she
 * sails or the wind carries it past. Everything that weather consists of is known for both, and every place has its
 * own share of the second. That share is all that moves, so nothing can jump. Needs no browser.
 */

import type { Turning } from '../sky/kinds.ts'
import type { Border, Places, Region, Spot } from './places.ts'
import { borderOf, SOFT } from './places.ts'
import type { Weather } from './weathers.ts'
import { between, sizes } from './weathers.ts'

/** Seconds in which far weather comes into sight, or makes room for other weather. */
const APPEARS = 30
/** The same when someone chose another weather and waits for it. */
const SOON = 4
/** How much nearer another border has to be before it is shown instead, in kilometres. */
const NEARER = 0.7
/** Seconds that the sea takes for each quarter of the way into other weather. */
const SEA = 25

const ease = (from: number, to: number, x: number) => {
  const f = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return f * f * (3 - 2 * f)
}

/** `fit` gives a weather by its place in the list, with whatever someone set by hand. */
export function createChange(first: Weather, places: Places, fit: (weather: number) => Weather, events: { sea(to: Weather, seconds: number): void }) {
  let from = first
  let to = first
  let scales: Turning['scales'] = [sizes(first), sizes(first)]

  // ---------------------------------------------------------------- everywhere at once

  let next: { weather: Weather; seconds: number } | null = null
  /** How much of the change is done, how long it takes, and how much faster it goes because another waits. */
  let done = 1
  let seconds = 60
  let haste = 1
  let told = true

  function begin(weather: Weather, length: number) {
    to = weather
    scales = [scales[0], sizes(weather)]
    done = 0
    seconds = length
    haste = 1
    told = false
    next = null
  }

  // ---------------------------------------------------------------- from place to place

  /** Whether weather belongs to places, and where the viewer is among them, in kilometres. */
  let placed = false
  let at: Spot = [0, 0]
  /** Where the viewer is put as soon as no border is in sight. */
  let there: Spot | null = null
  let own: Region | null = null
  /** The border in sight. How much of the weather behind it there is, 0 to 1, and how much of it on this side too. */
  let edge: Border | null = null
  let [most, least] = [0, 0]
  /** Which way it makes room: all of the first weather, or all of the second. */
  let leaves: 'first' | 'second' | null = null
  let rest = 0
  /** Whether the first border has been there since before the visitor came. */
  let early = true
  let quarter = 0
  let sea = ''

  const shaped = (step: number) => Math.max(ease(0, 1, most) * step, ease(0, 1, least))
  /** The same sum as the graphics card does, for the viewer's own place or any other, in kilometres from there. */
  function share(x = 0, z = 0): number {
    if (edge) {
      const [a, b] = edge.way
      const [along, across] = [-(x * a + z * b), -(z * a - x * b)]
      const [pa, pc] = past()
      const bends = (SOFT / 3.5) * (1.1 * Math.sin((across + pc) * 0.31 + 1) + 0.7 * Math.sin((across + pc) * 0.83 + 0.12 * (along + pa)))
      return shaped(ease(-SOFT, SOFT, -edge.far - along + bends))
    }
    return done >= 1 ? 0 : ease(0, 1, done)
  }
  /** Where the viewer is along the border's way and across it, so that its bends stay where they are. */
  const past = (): Spot => (edge ? [-(at[0] * edge.way[0] + at[1] * edge.way[1]), -(at[1] * edge.way[0] - at[0] * edge.way[1])] : [0, 0])

  /** Shows a border, with the weather behind it still to come. */
  function show(border: Border) {
    edge = border
    ;[most, least] = [early ? 1 : 0, 0]
    leaves = null
    to = fit(border.next.weather)
    scales = [scales[0], sizes(to)]
    early = false
  }
  /** One of both weathers is everywhere now. */
  function drop() {
    if (leaves === 'second' && edge) {
      own = edge.next
      from = to
      scales = [scales[1], scales[1]]
    }
    to = from
    scales = [scales[0], scales[0]]
    edge = null
    leaves = null
    ;[most, least] = [0, 0]
  }
  const leave = () => (leaves ??= share() < 0.5 ? 'first' : 'second')

  /** Looks around for the border that should be in sight. */
  function look() {
    const here = places.at(at)
    if (!edge) {
      own ??= here
      // The region she is in by now may have other weather than the one she comes from.
      const border = here.weather !== own.weather ? borderOf(at, own, here) : places.beside(at, (own = here))
      if (border) show(border)
      return
    }
    if (leaves) return
    const near = Math.abs(edge.far)
    const mine = edge.far > 0 ? edge.own : edge.next
    if (![edge.own.id, edge.next.id].includes(here.id) && here.weather !== mine.weather) return void (near > 0.4 && leave())
    // While she is on the border it stays, whatever else is near.
    if (near < 1.6 * SOFT) return
    const best = places.beside(at, here)
    if (best && best.far < near - NEARER && !(best.next.id === edge.own.id || best.next.id === edge.next.id)) leave()
  }

  function step(dt: number) {
    if (next && edge) leave()
    if (!edge && (there || !placed)) {
      own = null
      at = there ?? at
      there = null
    }
    if ((rest -= dt) <= 0 && placed && !next && done >= 1) {
      rest = 0.5
      look()
    }
    if (!edge) return
    Object.assign(edge, borderOf(at, edge.own, edge.next))
    const by = dt / (next || !placed ? SOON : APPEARS)
    if (leaves === 'second') least = Math.min(1, least + by)
    else most = Math.min(1, Math.max(0, most + (leaves ? -by : by)))
    // The sea follows in quarters, since each needs a while of its own.
    const s = share()
    if (Math.abs(4 * s - quarter) > 0.6) quarter = Math.round(4 * s)
    const name = quarter === 0 ? from.name : quarter === 4 ? to.name : `${from.name} ${quarter} ${to.name}`
    if (sea !== name) {
      sea = name
      events.sea(between(from, to, quarter / 4), SEA)
    }
    if ((leaves === 'first' && most <= 0) || (leaves === 'second' && least >= 1)) {
      quarter = 0
      drop()
    }
  }

  return {
    /** The one here, or the one it comes from, and the other. Both are the same when there is only one. */
    get from() { return from },
    get to() { return to },
    /** Where things are heading, counting what still waits. */
    get aim() { return next?.weather ?? (edge ? between(from, to, share()) : to) },
    /** Whether nothing changes by itself or is waiting. */
    get settled() { return done >= 1 && !next },
    get edge() { return edge && !leaves && most > 0.5 ? edge : null },
    /** The region whose weather there is here, in a world of places. */
    get region() { return edge ? (share() < 0.5 ? edge.own : edge.next) : own },
    share,
    /** Weather where the viewer is. */
    here: () => between(from, to, share()),
    at: (x: number, z: number) => between(from, to, share(x, z)),
    /** Lets weather belong to places from now on, or no longer. With a spot, the viewer is there as soon as no border shows it. */
    place(on: boolean, to?: Spot) {
      placed = on
      if (to) there = to
      if (!on && edge) leave()
    },
    /** Another weather, everywhere. A border has to go first. */
    start(weather: Weather, length: number) {
      early = false
      if (edge) return void (next = { weather, seconds: length })
      if (done >= 1) return begin(weather, length)
      if (weather.name === from.name) {
        // Turning back needs no new start.
        ;[from, to] = [to, weather]
        scales = [scales[1], scales[0]]
        // Not all the way, or a change that has only just begun would count as over.
        done = Math.min(0.9999, 1 - done)
        seconds = length
        next = null
        haste = 1
        told = false
        return
      }
      next = { weather, seconds: length }
      haste = Math.max(1, (seconds * (1 - done)) / Math.min(8, length / 3))
    },
    /** Moves on, and the viewer by so many kilometres through the air. */
    step(dt: number, by: Spot) {
      at = [at[0] + by[0], at[1] + by[1]]
      if (done >= 1) {
        step(dt)
        if (next && !edge) begin(next.weather, next.seconds)
        return
      }
      done = Math.min(1, done + (dt * haste) / seconds)
      if (!told) {
        told = true
        sea = to.name
        events.sea(to, ((1 - done) * seconds) / haste)
      }
      if (done < 1) return
      from = to
      scales = [scales[1], scales[1]]
      if (next) begin(next.weather, next.seconds)
    },
    turning(): Turning {
      const { way, far } = edge ?? { way: [1, 0], far: 0 }
      const moves = edge ? (leaves || most < 1 ? 9 / (next || !placed ? SOON * 3 : APPEARS) : 0) : done >= 1 ? 0 : ((9 * haste) / seconds) * Math.min(1, 12 * done, 12 * (1 - done))
      return {
        clouds: [from.clouds, to.clouds], scales, heading: edge ? [-way[0], -way[1]] : [1, 0], past: past(),
        come: edge ? -far : share(),
        soft: edge ? SOFT : 0,
        most: edge ? ease(0, 1, most) : 1,
        least: edge ? ease(0, 1, least) : 0,
        here: share(),
        pace: Math.min(1, moves),
      }
    },
  }
}

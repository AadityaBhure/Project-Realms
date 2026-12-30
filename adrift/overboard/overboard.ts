/*
 * Going over the side: when it happens, what is seen, heard and said, and how the boat is called back. The swimming itself is in swimmer.ts.
 */

import type { Context } from '../picture/gl.ts'
import { phone } from '../page/device.ts'
import type { Tools } from '../page/page.ts'
import { spaceOf } from '../sound/rooms.ts'
import type { Vector } from '../boat/shapes.ts'
import type { Bench, Gaze } from '../bench.ts'
import type { Hands } from '../hands/hands.ts'
import type { Use } from '../hands/together.ts'
import type { Target } from '../boat/things.ts'
import { running } from '../boat/things.ts'
import { createEyes } from './eyes.ts'
import { createWaterSounds } from './sounds.ts'
import type { Hull, Sea } from './swimmer.ts'
import { createBalance, createReturn, createSwimmer, overTheSide, REACH, toPlatform } from './swimmer.ts'

/** What the rest of Adrift lends. */
export interface Rest {
  /** The rod, or a fish, is in the hands. */
  full(): boolean
  /** Lets go of what the pastimes hold. */
  lose(): void
  /** The chain is out. */
  anchored(): boolean
  /** Writes a line in the logbook. */
  note(text: string): void
  /** Throws up water at a place in the world, 0 to 1. */
  splash(at: Vector, hard: number, moves: Vector): void
  /** The nearest place to swim that is free of rocks. */
  clear(x: number, z: number): [number, number]
  /** Wets the deck, at a place on board, with so many litres. */
  drips(x: number, z: number, litres: number): void
}

export function createOverboard(context: Context, bench: Bench, hands: Hands, rest: Rest) {
  const { ship, things, body } = bench
  const { person } = things
  const swimmer = createSwimmer()
  const comes = createReturn()
  const balance = createBalance()
  const sounds = createWaterSounds()
  const eyes = createEyes(context)
  let gaze: Gaze = { eye: [0, 2, 0], ahead: [0, 0, 1], right: [-1, 0, 0], up: [0, 1, 0] }
  /** Whether a lurch can throw someone over the rail. */
  let risky = true
  let called = false
  let heading = 0
  let minutes = 0
  /** Seconds that clothes still drip, and until the next wave in the face. */
  let dripping = 0
  let slap = 6
  let before: { turn: Float32Array; at: Vector } | null = null
  let tick = 1 / 60
  let speed: Vector = [0, 0, 0]
  let pull: Vector = [0, 0, 0]
  let pace = 0
  let said = { text: '', left: 0 }
  const say = (text: string, secs = 5) => (said = { text, left: secs })
  /** What to do next, said once the head is clear. */
  let tip = ''
  /** How fast the platform moves through the world. */
  let stern: Vector = [0, 0, 0]
  const coming = () => comes.phase !== 'no'

  const turned = (m: Float32Array, v: Vector): Vector => [0, 1, 2].map((r) => m[r] * v[0] + m[r + 3] * v[1] + m[r + 6] * v[2]) as Vector
  const hull: Hull = {
    out: ship.out,
    place: ship.place,
    aboard: ship.aboard,
    moves(v) {
      if (!before) return [body.vx, body.vy, body.vz]
      const was = turned(before.turn, v)
      return hull.place(v).map((c, i) => (c - was[i] - before!.at[i]) / tick) as Vector
    },
  }
  const sea: Sea = { height: (x, z) => bench.water(x, z), flows: (x, z) => bench.flows(x, z), clear: rest.clear }

  function goes(way: Vector, far: number, thrown: boolean) {
    const { drive } = things
    if (hands.holds) hands.drop()
    rest.lose()
    swimmer.goes(gaze.eye, way, far, thrown)
    person.doing = 'swim'
    things.swims.eye = [...gaze.eye]
    heading = body.heading
    called = false
    minutes = 0
    // A small sender on the belt takes the engines out of gear when it goes into the water.
    const driven = drive.throttle !== 0 || Math.abs(body.speed) > 1.2
    Object.assign(drive, { throttle: 0, twist: 0, apart: 0, course: null })
    rest.note(thrown ? 'Fell overboard.' : 'Went for a swim.')
    say(thrown ? 'Overboard!' : '', thrown ? 2.5 : 0)
    tip = driven ? 'The engines are out of gear now. Swim to the stern, or press Space to call her back' : 'Swim to the platform at the stern to climb out'
  }
  function call() {
    const { wind, sounds: board } = bench
    const [x, , z] = swimmer.at
    if (coming()) {
      comes.stop()
      Object.assign(things.drive, { throttle: 0, twist: 0, course: null })
      return say('She stops', 3)
    }
    if (rest.anchored()) return say('She lies at anchor and cannot come. Swim to her, faster with Shift', 6)
    if (Math.hypot(body.x - x, body.z - z) < 15) return say('She is close enough. Swim to the stern, faster with Shift', 5)
    const { drive } = things
    if (!drive.engine) {
      Object.assign(drive, { engine: true, since: 0, throttle: 0, twist: 0, apart: 0, course: null })
      drive.cranks.forEach((until, i) => board.crank(i ? drive.cranks[0] + 0.5 : 0.15, until))
    }
    called = true
    comes.call(body, [x, z], wind())
    say('The autopilot brings her back. She stops beside you', 7)
  }

  /** The boat steers herself to whoever is in the water. */
  function steer(dt: number) {
    const { drive } = things
    if (!coming() || !running(drive).every(Boolean)) return
    const [x, , z] = swimmer.at
    const { course, throttle, twist } = comes.step(dt, body, [x, z])
    drive.course = course
    drive.throttle += Math.sign(throttle - drive.throttle) * Math.min(Math.abs(throttle - drive.throttle), dt * 0.5)
    drive.twist = twist
    if (!coming()) {
      Object.assign(drive, { throttle: 0, twist: 0, course: null })
      say('She has stopped. Swim to the platform at the stern', 6)
    }
  }

  function swim(dt: number, going: { ahead: number; right: number; hurry: boolean }): Vector {
    const { walker, wind } = bench
    tick = dt || tick
    const { doing } = swimmer
    // In the water one no longer turns with the boat.
    if (doing === 'falling' || doing === 'swimming') person.yaw -= body.heading - heading
    heading = body.heading
    const { x, z } = wind()
    const blows = Math.hypot(x, z)
    const eye = swimmer.step(dt, body.heading + person.yaw, going, hull, sea, blows)
    minutes += dt / 60
    steer(dt)
    for (const { sign, at, hard } of swimmer.heard.splice(0)) {
      if (sign === 'plunge') {
        sounds.plunge(eye, hard)
        rest.splash(hull.place(at), hard, [0.4 * swimmer.v[0], 0, 0.4 * swimmer.v[2]])
        eyes.fill(1)
        slap = 7
      } else if (sign === 'stroke') {
        const flat: Vector = [-Math.sin(person.yaw), 0, -Math.cos(person.yaw)]
        const hand: Vector = [eye[0] + flat[0] * 0.5, eye[1] - 0.25, eye[2] + flat[2] * 0.5]
        sounds.stroke(hand, hard)
        if (hard > 0.8) rest.splash(hull.place(hand), 0.06, [swimmer.v[0], 0, swimmer.v[2]])
      } else if (sign === 'out') {
        sounds.runs(at)
        dripping = 45
      } else {
        walker.put(0.5, 0.34, 7.45)
        person.doing = 'walk'
        comes.stop()
        Object.assign(things.drive, { throttle: 0, twist: 0, course: null })
        const long = Math.round(minutes)
        rest.note(`Back on board after ${long < 1 ? 'less than a minute' : long === 1 ? 'a minute' : `${long} minutes`} in the water.`)
        say('Back on board. The ladder leads up on deck', 5)
      }
    }
    if (tip && swimmer.doing === 'swimming' && swimmer.since > 2) {
      say(tip, 8)
      tip = ''
    }
    if (swimmer.doing === 'swimming' && blows > 10 && (slap -= dt) < 0) {
      // Every so often a wave breaks in one's face.
      slap = (5 + 9 * Math.random()) * (16 / blows)
      eyes.fill(0.78)
      sounds.face(eye)
    }
    return eye
  }

  /** How steeply the deck seems to lean towards a side, for someone who stands there. */
  function leans(way: Vector): number {
    const felt = ship.back([-pull[0], -9.81 - pull[1], -pull[2]])
    return (felt[0] * way[0] + felt[2] * way[2]) / Math.max(2, -felt[1])
  }
  const standing = () => person.doing === 'walk' && !things.gliding && spaceOf(gaze.eye) === 'out'

  /** What leads into the sea from here, if someone looks down over the side. */
  function dive(way: Vector): Target | null {
    const flat = Math.hypot(way[0], way[2])
    if (phone || !standing() || way[1] > -0.4 || flat < 0.2) return null
    const level: Vector = [way[0] / flat, 0, way[2] / flat]
    const far = overTheSide(gaze.eye, level)
    // Looking at the deck is not looking at the sea.
    if (far === null || (1.65 * flat) / -way[1] < far - 0.3) return null
    if (bench.walker.sight([gaze.eye[0], gaze.eye[1] - 0.3, gaze.eye[2]], level) < far) return null
    return { name: 'sea', part: 'none', label: gaze.eye[2] > 7 ? 'Go for a swim' : 'Jump into the sea', act: () => goes(level, far, false) }
  }

  const wet = () => person.doing === 'swim'

  if (import.meta.env.DEV) {
    Object.assign(window, {
      __overboard: {
        swimmer, comes, balance, goes, call, hull, dive, leans, sounds,
        eyes,
        get pace() { return pace },
        get said() { return said },
        get dripping() { return dripping },
      },
    })
  }

  return {
    sounds: sounds.own,
    /** Moves someone who is in the water, and says where their eyes are, in the boat's own directions. */
    swim,
    /** What water does to the eyes, over all the rest. */
    draw: eyes.draw,
    controls(tools: Tools) {
      if (!phone) tools.tick('A big wave can throw me overboard', risky, (on) => (risky = on))
    },
    /** Makes the programs before the first picture. */
    prepare: eyes.prepare,
    use: {
      aim(from, way, next) {
        const spoken = said.left > 0 && said.text ? { name: 'said', label: said.text } : null
        if (!wet()) {
          const found = next()
          if (found?.act || hands.busy || hands.holds || rest.full()) return found
          return dive(way) ?? spoken ?? found
        }
        if (swimmer.doing !== 'swimming') return spoken
        if (toPlatform(from) < REACH && swimmer.since > 0.8) {
          const { v } = swimmer
          if (Math.hypot(v[0] - stern[0], v[2] - stern[2]) > 2.4) return { name: 'climb', label: 'She moves too fast to climb on board' }
          return { name: 'climb', part: 'none', label: 'Climb out', act: () => swimmer.climbs(hull) }
        }
        if (spoken) return spoken
        if (coming()) return { name: 'said', label: 'She is coming back for you' }
        const far = Math.hypot(from[0], from[2])
        return far > 30 && !rest.anchored() ? { name: 'said', label: called ? 'Space calls her again' : 'Space calls the boat back' } : null
      },
      press(target, next) {
        if (target?.name === 'sea' || wet()) {
          target?.act?.()
          return true
        }
        return next()
      },
      pulls: (target, next) => !wet() && target?.name !== 'sea' && next(),
      throws(next) {
        if (!wet()) next()
      },
      move: (_right, _down, next) => !wet() && next(),
      wheel: (_up, next) => wet() || next(),
      key(code, down, next) {
        if (!wet() || !down) return next()
        if (code !== 'Space') return false
        if (swimmer.doing === 'swimming') call()
        return true
      },
      step(dt, now) {
        const was = gaze.eye
        gaze = now
        if (said.left > 0) said.left -= dt
        if (dt <= 0) return
        tick = dt
        // Someone who started again is no longer in the water.
        if (!wet() && swimmer.doing !== 'aboard') {
          swimmer.rest()
          comes.stop()
          eyes.clear()
          Object.assign(things.drive, { throttle: 0, twist: 0, course: null })
        }
        sounds.around(swimmer.doing === 'swimming' ? 1 : 0)

        // ---------------------------------------------------------- how the deck throws people about
        // Measured at one place, or someone's own steps would count as lurches.
        const moving = hull.moves([0, 1.2, 0])
        const soon = 1 - Math.exp(-dt / 0.12)
        if (before) pull = pull.map((p, i) => p + ((moving[i] - speed[i]) / dt - p) * soon) as Vector
        speed = moving
        stern = hull.moves([0, 0.3, 7.5])
        const { turn, at } = ship.pose
        before = { turn: Float32Array.from(turn), at: [...at] as Vector }
        const went = Math.hypot(now.eye[0] - was[0], now.eye[2] - was[2]) / dt
        pace += ((went < 5 ? went : 0) - pace) * soon
        if (!wet() && dripping > 0) {
          dripping -= dt
          if (standing()) rest.drips(now.eye[0], now.eye[2], 0.02 * dt * Math.min(1, dripping / 20))
        }
        if (phone || !risky || !standing() || hands.busy || Math.abs(now.eye[2]) > 6.4) return
        const side: Vector = [Math.sign(now.eye[0]) || 1, 0, 0]
        const far = overTheSide(now.eye, side)
        // Only right at the rail: anywhere else there is something to hold on to.
        if (far === null || far > 1.15) return
        if (balance.step(dt, leans(side), pace)) goes(side, far, true)
        else if (balance.near > 0.12) say('Stand still and hold on!', 1.2)
      },
      keys: [['Space, in the water', 'call the boat back']],
    } satisfies Use as Use,
  }
}

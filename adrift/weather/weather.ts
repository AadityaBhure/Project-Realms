/* The weather: clouds, rain, fog, wind, sea and lightning, and what rain does on board. */

import type { Bench, Moment } from '../bench.ts'
import type { Ship } from '../boat/ship.ts'
import { phone } from '../page/device.ts'
import type { Tools } from '../page/page.ts'
import type { Context } from '../picture/gl.ts'
import type { Clouds } from '../sky/clouds.ts'
import type { CloudSettings } from '../sky/kinds.ts'
import type { Settings } from '../sea/options.ts'
import { DEFAULTS } from '../sea/options.ts'
import type { Pose } from '../sea/water.ts'
import { createBirds } from './birds.ts'
import { createChange } from './change.ts'
import { createDrips } from './drips.ts'
import { createDrops } from './drops.ts'
import type { Gull } from './gulls.ts'
import { createGulls } from './gulls.ts'
import { createLightning } from './lightning.ts'
import type { Border } from './places.ts'
import { createPlaces } from './places.ts'
import { createShipped } from './shipped.ts'
import { createSkies } from './sounds.ts'
import { createThrown } from './thrown.ts'
import { createVeil } from './veil.ts'
import type { Weather } from './weathers.ts'
import { WEATHERS } from './weathers.ts'
import { createWet } from './wet.ts'

/** How long a change may take, in seconds. */
const LENGTHS: [number, string][] = [[20, '20 seconds'], [40, '40 seconds'], [90, 'a minute and a half'], [300, '5 minutes'], [900, '15 minutes']]
/** Swell from far away, which comes whatever the wind does here: its height in metres and seconds between waves. */
export type Swell = [number, number]
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
/** Where the nearest other weather is, in words. */
function whereabouts(edge: Border | null): string {
  if (!edge) return 'Sail on, or wait for the wind, and other weather comes.'
  const past = edge.far < 0
  const name = WEATHERS[(past ? edge.own : edge.next).weather].name
  const [x, z] = edge.way.map((v) => (past ? -v : v))
  const point = POINTS[Math.round((((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360) / 45) % 8]
  const far = Math.abs(edge.far)
  return far < 1 ? `${name}: right here, to the ${point}.` : `${name}: ${Math.round(far)} km to the ${point}.`
}
/** What someone set by hand, which stays whatever weather comes. What is left out comes with the weather. */
export interface Tuning {
  clouds: Partial<CloudSettings>
  air: Partial<Pick<Weather, 'rain' | 'showery' | 'sight' | 'fogTop' | 'wind' | 'swell' | 'period' | 'fetch' | 'strikes'>>
  /** What no weather changes here: where wind and waves go, a second swell, foam, depth and gravity. */
  sea: Partial<Settings>
  /** Spray that waves throw up along her side, compared with the usual. */
  spray: number
}
/** What the picture and the boat read from the sea in every frame. */
const EASED = ['align', 'windAngle', 'swellAngle', 'crossHeight', 'crossPeriod', 'crossAngle', 'depth', 'gravity', 'sharp', 'foam', 'foamLife', 'curl', 'spray'] as const
/** What may be set from outside; what is left out stays as it is. */
export interface Steering {
  /** Its place in `WEATHERS`. */
  weather?: number
  /** Whether other places have other weather. */
  alone?: boolean
  /** Null leaves it to the weather. */
  swell?: Swell | null
  tuning?: Tuning
}

/** What a newcomer sees next to the weather it begins with. A wall of rain or fog would fill half of the first picture. */
const MILD = ['Clear', 'Fair', 'Fresh breeze']

/**
 * `first` is what to begin with: the weather by its name, what someone has set by hand, and whether nobody has been
 * here before.
 */
export function createWeather(context: Context, first: { weather: string; alone: boolean; swell: Swell | null; tuning: Tuning; newcomer: boolean }) {
  let chosen = WEATHERS.findIndex((w) => w.name === first.weather)
  let length = 1
  let { alone } = first
  let turnSea: (to: Settings, seconds: number) => void = () => undefined
  let refresh = () => {}
  /** Says where other weather lies, now and then. */
  let tell = () => {}
  let since = 0

  // ---------------------------------------------------------------- what someone set, and what the weather brings

  let far = first.swell
  /** The swell as it is now, once someone has chosen another. */
  let rolls: Swell | null = null
  let tuned = first.tuning
  let count = 0
  const swellOf = (w: Weather): Swell => [tuned.air.swell ?? far?.[0] ?? w.swell, tuned.air.period ?? far?.[1] ?? w.period]
  const seaOf = (w: Weather): Settings => {
    const [swellHeight, swellPeriod] = swellOf(w)
    return { ...DEFAULTS, wind: w.wind, fetch: w.fetch, swellHeight, swellPeriod, ...tuned.sea }
  }
  /** A weather with what was set by hand. Each has a name of its own, or a change between two would count as turning back. */
  function fit(w: Weather): Weather {
    if (!Object.keys(tuned.clouds).length && !Object.keys(tuned.air).length && !count) return w
    return { ...w, ...tuned.air, clouds: { ...w.clouds, ...tuned.clouds }, name: `${w.name} ${++count}` }
  }

  // ---------------------------------------------------------------- what it is made of

  const skies = createSkies()
  const places = createPlaces(Math.floor(Math.random() * 1e6))
  const change = createChange(fit(WEATHERS[chosen]), places, (i) => fit(WEATHERS[i]), { sea: (to, seconds) => turnSea(seaOf(to), seconds) })
  change.place(alone, first.newcomer ? places.settleBy(chosen, MILD.map((name) => WEATHERS.findIndex((w) => w.name === name))) : places.settle(chosen))
  const veil = createVeil(context)
  const lightning = createLightning(context, window.matchMedia('(prefers-reduced-motion: reduce)').matches, (strike) => skies.struck(strike))
  const shipped = createShipped()
  const thrown = createThrown(context, phone ? 1200 : 4000, shipped)
  thrown.much = tuned.spray
  if (far) rolls = swellOf(WEATHERS[chosen])
  const wet = createWet(context, shipped)
  const drops = createDrops(context, phone ? 5000 : 18_000, wet.shelter)
  const drips = createDrips(context)
  const birds = createBirds(context)
  const gulls = createGulls()

  let here = change.here()
  let blows: [number, number] = [0, 0]
  let felt: [number, number] = [0, 0]
  let pose: Pose | null = null
  let strong = 0
  let lamps = 0
  /** Seconds in which rain means that it rained before the visitor came. */
  let early = 3

  /** Where a gull is from the boat, in her own directions. */
  function seen({ at }: Gull): [number, number, number] {
    if (!pose) return [0, 10, 40]
    const [x, y, z] = at.map((v, i) => v - pose!.at[i])
    return [0, 3, 6].map((i) => pose!.turn[i] * x + pose!.turn[i + 1] * y + pose!.turn[i + 2] * z) as [number, number, number]
  }
  function begin(i: number, seconds = LENGTHS[length][0]) {
    chosen = i
    change.start(fit(WEATHERS[i]), seconds)
    change.place(alone, places.settle(i))
    refresh()
  }

  /** Before each picture: moves the clouds on, turns the sea, and lets rain and spray fall. */
  function step(clouds: Clouds, { view, dt, state, sun, turnSea: turn }: Moment, { ship, body, afloat, things, water }: Bench) {
    turnSea = turn
    blows = [Math.cos(state.windAngle) * here.wind, Math.sin(state.windAngle) * here.wind]
    // Wind up there is stronger than at the sea. Clouds and weather go past with it, and as she sails.
    const passes: [number, number] = [1.3 * blows[0] - body.vx, 1.3 * blows[1] - body.vz]
    change.step(dt, [(-passes[0] * dt) / 1000, (-passes[1] * dt) / 1000])
    here = change.here()
    // She came into other weather.
    if (change.region && change.settled && change.region.weather !== chosen) {
      chosen = change.region.weather
      refresh()
    }
    if ((since += dt) > 1) {
      since = 0
      tell()
    }
    Object.assign(state, { wind: here.wind, swellHeight: here.swell, swellPeriod: here.period, fetch: here.fetch })
    if (rolls) {
      const goal = swellOf(here)
      rolls = rolls.map((v, i) => v + Math.sign(goal[i] - v) * Math.min(Math.abs(goal[i] - v), 0.4 * dt)) as Swell
      Object.assign(state, { swellHeight: rolls[0], swellPeriod: rolls[1] })
    }
    const soon = 1 - Math.exp(-dt / 0.8)
    for (const key of EASED) {
      const off = (tuned.sea[key] ?? DEFAULTS[key]) - state[key]
      // Directions turn the shorter way round.
      if (off) state[key] += key.endsWith('Angle') ? Math.atan2(Math.sin(off), Math.cos(off)) * soon : off * soon
    }

    veil.set({ from: change.from, to: change.to, wind: blows })
    const flash = lightning.step(dt, Math.max(change.from.strikes, change.to.strikes), (x, z) => {
      const at = change.at(x, z)
      // No lightning before the clouds for it are there.
      return at.clouds.tall > 3 ? at.strikes : 0
    }, here.clouds.base)
    strong = flash.strong
    veil.light(flash)
    clouds.turnTo(change.turning(), here.clouds)
    clouds.step(dt, passes, view)

    const rain = veil.now.rain
    if (early > 0) {
      early -= dt
      if (rain > 0.05) wet.settle(rain)
    }
    pose = ship.pose
    const m = pose.turn
    const [x, z] = [blows[0] - body.vx, blows[1] - body.vz]
    felt = [m[0] * x + m[2] * z, m[6] * x + m[8] * z]
    gulls.step({ x: body.x, z: body.z, vx: body.vx, vz: body.vz, heading: body.heading, wind: blows, sun, rain, water }, dt)
    // Without sound nobody listens to them either.
    for (const gull of gulls.cries.splice(0)) skies.calls.push(() => seen(gull))
    skies.calls.splice(2)
    thrown.step(dt, afloat, pose)
    shipped.step(dt, [m[1], m[4], m[7]], 0.0035 + 0.0006 * Math.hypot(...blows))
    wet.step(dt, { rain, wind: blows }, [body.vx, body.vz], things.wiper)
    lamps = ship.lamps[1] * ship.lamps[3]
    const { deck, glass, sea } = thrown.beats
    // Without sound nobody empties the list.
    skies.slaps.push(...thrown.slaps.splice(0))
    skies.slaps.splice(4)
    skies.tell({ rain, running: wet.running, wind: Math.hypot(...felt), deck, glass, sea })
  }

  if (import.meta.env.DEV) {
    Object.assign(window, {
      __weather: {
        change, places, veil, lightning, gulls, wet, skies, blows: () => blows, shipped, thrown,
        set(i: number) {
          chosen = i
          early = 3
          change.start(WEATHERS[i], 0.001)
        },
        settle: (mm: number) => wet.settle(mm),
        turn: (i: number, seconds: number) => change.start(WEATHERS[i], seconds),
      },
    })
  }

  return {
    /** What the sky begins with, and what is under its clouds. */
    sky: { clouds: change.from.clouds, turning: change.turning(), between: veil.between },
    /** The sea to begin with. */
    sea: seaOf(WEATHERS[chosen]),
    /** Rain on the boat, for her own shaders. */
    wet: { glsl: wet.glsl, bind: wet.bind },
    sounds: skies,
    step,
    /** See-through things in the air, after the sea and the sky. */
    draw(view: Moment['view'], t: number, dt: number) {
      birds.draw(view, gulls.birds)
      lightning.draw(view, strong)
      drops.draw(view, t, dt, veil.now.rain, blows)
      if (!pose) return
      drips.draw(view, pose, t, wet.running, felt)
      thrown.draw(view, pose, lamps)
    },
    /** `more` is for what is seldom changed. */
    controls(tools: Tools, more: Tools) {
      const kinds = tools.choice('Weather', WEATHERS.map((w) => w.name), chosen, (i) => begin(i))
      const about = tools.note()
      const changes = tools.choice('Other weather', ['Only when I choose it', 'In other places'], 0, (i) => {
        alone = i === 1
        change.place(alone, alone ? places.settle(chosen) : undefined)
        tell()
      })
      const beside = tools.note()
      tell = () => {
        const text = alone ? whereabouts(change.edge) : ''
        if (beside.textContent !== text) beside.textContent = text
      }
      more.choice('A change takes', LENGTHS.map(([, name]) => name), length, (i) => (length = i))
      refresh = () => {
        kinds.selectedIndex = chosen
        about.textContent = WEATHERS[chosen].about
        changes.selectedIndex = alone ? 1 : 0
        tell()
      }
      refresh()
    },
    /** What it is, or is becoming. */
    get name() { return WEATHERS[chosen].name },
    /** What is chosen, how much of the sky is covered, and how far one sees, in km. */
    get now() { return { weather: chosen, alone, cover: here.clouds.cover, sight: here.sight, here, swell: rolls ?? swellOf(here) } },
    /** Another weather or swell, in so many seconds. */
    set(to: Steering, seconds?: number) {
      if (to.alone !== undefined && to.alone !== alone) {
        alone = to.alone
        change.place(alone, alone ? places.settle(chosen) : undefined)
      }
      let [shape, sea] = [false, false]
      if (to.tuning) {
        const own = ({ clouds, air }: Tuning) => JSON.stringify([clouds, air])
        shape = own(to.tuning) !== own(tuned)
        sea = JSON.stringify(to.tuning.sea) !== JSON.stringify(tuned.sea)
        tuned = to.tuning
        thrown.much = tuned.spray
      }
      if (to.swell !== undefined && String(to.swell) !== String(far)) {
        rolls ??= [here.swell, here.period]
        far = to.swell
        sea = true
      }
      // If the weather changes as well, that turns the sea.
      if (to.weather !== undefined && to.weather !== chosen) begin(to.weather, seconds)
      else if (shape) change.start(fit(WEATHERS[chosen]), change.settled ? 3 : 9)
      else if (sea) turnSea(seaOf(change.aim), to.tuning ? 4 : 12)
      refresh()
    },
    /** Rain and fog in every picture, or in every second one. */
    quality: (fine: boolean) => (veil.always = fine),
    /** Something falls into the sea, at a place in the world. */
    splash: thrown.burst,
    /** Someone wet drips on the deck: so many litres. */
    drips: (x: number, z: number, litres: number) => shipped.add(x, z, litres / 1000, 0, 0.22),
    /** Someone landed a fish, which gulls notice. */
    landed: gulls.fish,
    /** Tells the rain what it falls on. */
    shelter(ship: Ship) {
      wet.ship = ship
      // Or the page would stand still at the first drop and the first flash.
      for (const it of [birds, drops, drips, lightning, thrown]) it.prepare()
    },
  }
}
export type Weathering = ReturnType<typeof createWeather>

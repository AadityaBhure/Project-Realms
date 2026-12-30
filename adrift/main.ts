/*
 * Adrift: a wooden yacht of your own on an endless sea. Everything is put together here, and render() says in which
 * order a picture is made. What each folder does stands in the README.
 */

import type { Bench, Moment } from './bench.ts'
import { createHelm } from './boat/helm.ts'
import { loadModel } from './boat/model.ts'
import type { Vector } from './boat/shapes.ts'
import { createShip } from './boat/ship.ts'
import { createThings, levers, running } from './boat/things.ts'
import type { Trail } from './boat/trail.ts'
import { createTrail } from './boat/trail.ts'
import { createWalker } from './boat/walker.ts'
import { createYacht } from './boat/yacht.ts'
import { createFinds } from './finds/finds.ts'
import { createShore } from './finds/shore.ts'
import { createFishing } from './fishing/fishing.ts'
import type { Gadget } from './hands/hands.ts'
import { createHands } from './hands/hands.ts'
import { createProbes } from './hands/probes.ts'
import { together } from './hands/together.ts'
import { createMagic } from './magic/magic.ts'
import { createMusic } from './music/music.ts'
import { createOverboard } from './overboard/overboard.ts'
import { letCheck } from './page/checks.ts'
import { phone } from './page/device.ts'
import { createFrames } from './page/frames.ts'
import { createGraphics } from './page/graphics.ts'
import { createInput } from './page/input.ts'
import type { Page } from './page/page.ts'
import { createPage } from './page/page.ts'
import { createVolume } from './page/volume.ts'
import { createWords } from './page/words.ts'
import { createPastimes } from './pastimes/pastimes.ts'
import type { Context } from './picture/gl.ts'
import { createContext, createTimer, settled } from './picture/gl.ts'
import { createPicture } from './picture/picture.ts'
import type { Quality } from './picture/quality.ts'
import { createOcean } from './sea/ocean.ts'
import type { Settings } from './sea/options.ts'
import type { Patch, View } from './sea/water.ts'
import { lookFrom } from './sea/water.ts'
import { createWholeSea } from './sea/whole-sea.ts'
import { heavens, shipHours } from './sky/heavens.ts'
import { createStars } from './sky/night.ts'
import type { More } from './sound/ears.ts'
import { createEars } from './sound/ears.ts'
import { createWeather } from './weather/weather.ts'
import { createWorld } from './world/world.ts'
import { READY } from './world/worlds.ts'

async function start(page: Page, context: Context) {
  const { canvas, board } = page
  const { gl } = context
  const detail = phone ? 'low' : 'high'
  // The phone and the radio write with these on their screens.
  const fonts = Promise.allSettled([450, 500, 600, 650, 700].map((weight) => document.fonts.load(`${weight} 20px "Archivo Variable"`)))
  const model = await loadModel(detail).catch(() => null)
  await fonts
  if (!model) return page.stop('The boat could not be loaded. Check the connection and reload the page.')

  // ---------------------------------------------------------------- the sky, the boat, and the sea around her
  // Whatever is lit is made after the light, and the water after the boat, which keeps it out.

  const graphics = createGraphics(draws)
  const { quality } = graphics
  const timer = createTimer(gl)
  const weather = createWeather(context, READY[0])
  const picture = createPicture(context, weather.sky, quality)
  const magic = createMagic(context, picture.light, READY[0].magic)
  const music = createMusic()
  context.light = magic.light
  const { onWater } = picture
  // Reads the pictures of the light, which the ship then hands to the graphics card.
  const probes = createProbes(model)
  const ship = createShip(context, model, detail, {
    glsl: `${onWater.glsl}\n${magic.glsl}`,
    mirrored: `${onWater.mirrored}\n${magic.mirrored}`,
    bind(program) {
      onWater.bind(program)
      magic.bind(program)
    },
    wet: weather.wet, live: music.live, tv: music.tv(context, picture.studio),
  })
  context.hollow = ship.hollow
  const shore = (context.shore = createShore())
  weather.shelter(ship)
  magic.prepare()

  const state: Settings = { ...weather.sea }
  let waves = quality.waves
  let surface = createOcean(context, state, { resolution: waves })
  const sea = createWholeSea(context, timer, quality)
  const stars = createStars(context, picture.starlight)
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // ---------------------------------------------------------------- someone on board, and all there is to do

  const heard: More[] = []
  const ears = createEars(music.band, heard)
  const walker = createWalker(model.boxes, model.boxes.find((b) => b.name === 'start')!)
  const things = createThings(model, ship, walker, ears)
  things.drive.cranks = ears.cranks
  const { person } = things

  /** Seconds since the sea began to move. */
  let t = 20
  const afloat = createYacht({ x: 0, z: 0, heading: 0 })
  const { body } = afloat
  const bench: Bench = {
    model, ship, walker, things, sounds: ears, afloat, body,
    water: (x, z) => surface.height(x, z, t),
    flows(x, z) {
      const [was, now] = [surface.rest(x, z, t - 0.05), surface.rest(x, z, t)]
      return [(was[0] - now[0]) / 0.05, (was[1] - now[1]) / 0.05]
    },
    wind: () => ({ x: Math.cos(state.windAngle) * state.wind, z: Math.sin(state.windAngle) * state.wind }),
  }
  const world = createWorld(weather, magic, picture, ears, bench)
  let now = heavens(world.pass(0), world.own.place)
  // The low sun ahead and a little to starboard, so the first view has light on the sea.
  body.heading = Math.atan2(-now.sun[0], -now.sun[2]) + 0.5
  body.y = bench.water(0, 0)

  const gadgets: Gadget[] = [...music.gadgets]
  const hands = together(createHands(bench, probes, gadgets))
  const pastimes = createPastimes(context, bench, hands, probes, () => weather.name)
  const fishing = createFishing(context, bench, hands, pastimes.kitchen, weather.landed)
  const finds = createFinds(context, shore, bench, hands, {
    full: () => fishing.holding || pastimes.holding, note: pastimes.note, splash: weather.splash, sight: () => weather.now.sight,
  })
  const overboard = createOverboard(context, bench, hands, {
    full: () => fishing.holding || pastimes.holding,
    lose: pastimes.lose,
    anchored: () => pastimes.anchored,
    note: pastimes.note,
    splash: weather.splash,
    clear: finds.clear,
    drips: weather.drips,
  })
  gadgets.push(...pastimes.gadgets)
  // The last is asked first: whoever swims can do nothing else.
  for (const use of [music.use(bench, hands), pastimes.use, fishing.use, finds.use, overboard.use]) hands.add(use)
  heard.push(weather.sounds, magic.sounds, pastimes.sounds, fishing.sounds, finds.sounds, overboard.sounds)
  for (const it of [fishing, pastimes, finds, overboard]) it.prepare()

  let trail: Trail | null = null
  const steer = createHelm(things, body, ears)

  // ---------------------------------------------------------------- the page around it

  let view: View = lookFrom([0, 3, 0], 0, 0, 1, 1)
  const volume = createVolume(ears)
  const input = createInput(page, bench, hands, {
    view: () => view,
    aboard: ship.back,
    key: (code) => volume.key(code) || world.key(code),
  })
  const write = createWords(page, bench)
  world.controls(page, graphics.controls, (more) => {
    finds.controls(page.tools, more)
    for (const it of [picture, fishing, pastimes, overboard, ears]) it.controls(more)
  })
  volume.button = page.buttons([['Back to the start', things.restart], ['Put everything back', hands.tidy], ['', volume.turn]])[2]
  if (phone) {
    page.keys([['Drag', 'look around'], ['Tap', 'use what you tap']])
    page.tools.note('Walking needs a keyboard. On this device you can look around and use what is in reach.')
  } else {
    page.keys([['W A S D', 'walk'], ['Shift', 'walk faster'], ['Mouse', 'look around'], ['Click or E', 'use what you look at'], ...hands.keys, ['Space', 'get up, or let go'], ['M', 'sound on or off'], ...world.keys, ['Esc', 'free the mouse']])
    page.tools.note('At the wheel, with the engines started:')
    page.keys([['W S', 'both engines, ahead or astern'], ['A D', 'steer'], ['Shift + A D', 'one engine ahead, one astern: turn on the spot'], ['H', 'autopilot holds this heading']])
  }

  // ---------------------------------------------------------------- each picture

  /** Pixels drawn along one of the page's. */
  let ratio = 1
  let steps = 0

  /** Moves the boat, everything on her and whoever is on board. */
  function live(dt: number) {
    const { going } = input
    steer(dt, things.eye, going, hands.steers)
    if (dt > 0) afloat.step(surface, t, dt, { levers: levers(things.drive), running: running(things.drive), wheel: things.drive.wheel }, bench.wind(), state.gravity)
    ship.lay(body)
    if (person.doing === 'walk' && !things.gliding) walker.step(dt, person.yaw, going)
    if (person.doing === 'swim') things.swims.eye = overboard.swim(dt, going)
    Object.assign(things.going, { heading: body.heading, knots: body.speed * 1.944, hours: shipHours(world.pass(0), world.own.place.longitude), rpm: afloat.engines.map((e) => e.rpm) })

    // The flag streams away from the wind that is felt on board.
    const wind = ship.back([afloat.air.x - body.vx, 0, afloat.air.z - body.vz])
    const strength = Math.min(1, Math.hypot(wind[0], wind[2]) / 8)
    ship.flap = [t * (0.6 + strength), 0.3 + strength]
    things.step(dt, Math.atan2(wind[0], wind[2]))

    const [a, b] = [body.heading + person.yaw, person.pitch]
    const [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)]
    hands.step(dt, { eye: things.eye, ahead: ship.back([-sa * cb, sb, -ca * cb]), right: ship.back([ca, 0, -sa]), up: ship.back([sa * sb, cb, ca * sb]) })

    const treads = walker.walked - steps > 0.72
    if (treads) steps = walker.walked
    ears.hear({
      dt, eye: things.eye, yaw: person.yaw, pitch: person.pitch, body, engines: afloat.engines, things, wind, sea: state.wind,
      deep(at) {
        const [x, y, z] = ship.place(at)
        return bench.water(x, z) - y
      },
      steps: treads && person.doing === 'walk', hurry: going.hurry,
    })
  }

  function render(dt: number) {
    const [wide, high] = [canvas.clientWidth, canvas.clientHeight].map((v) => Math.max(1, Math.round(v * ratio)))
    if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high })
    const [w, h] = picture.studio.open(wide, high)
    const { own } = world
    now = heavens(world.pass(dt), own.place)
    walker.pace = own.pace
    live(dt)

    // Where the eyes are, and what they look at.
    view = lookFrom(ship.place(things.eye) as Vector, body.heading + person.yaw, person.pitch, w, h, person.doing === 'scope' ? person.closer : hands.closer ?? own.wide, hands.tilt)
    input.aim()

    // The light of this moment. Eyes used to daylight hardly notice a lamp; in the dark it fills the room.
    const { cabin, deck, nav } = things.lights
    ship.lamps.set([cabin ? 1 : 0, deck ? 1 : 0, nav ? 1 : 0, Math.min(0.9, 0.06 + 150 / picture.sky.candelas) * own.lamps])
    timer.measure('sky', () => picture.sky.update(now, 0.5, (2 * view.halfAngle) / h))
    const moment: Moment = {
      view, dt, t, state, sun: now.sun[1],
      turnSea(to, seconds) {
        // A change still under way has to finish first, so it is not given long.
        surface.hurry(5)
        surface.setState(to, seconds)
      },
    }
    world.step(dt)
    picture.tell(t, body.y)
    timer.measure('clouds', () => weather.step(picture.clouds, moment, bench))
    magic.step(moment, bench)
    finds.step(moment, now.sun)
    picture.studio.look.exposure = magic.exposure
    timer.measure('sky', magic.paint)
    music.look(view.halfAngle, picture.drawn)

    // The sea, the boat's own waves on it, and her shadow.
    timer.measure('sea', () => surface.step(t, dt))
    let patch: Patch | null = null
    if (trail && dt > 0) timer.measure('wake', () => (patch = trail!.step(dt, state)))
    timer.measure('shadow', () => ship.castShadow(things.eye))

    // Solid things first, then water and sky, then all that is seen through.
    sea.draw(surface, state, view, t, dt, {
      patch,
      before() {
        ship.draw(view, input.target?.act ? input.target.part ?? `part-${input.target.name}` : null)
        finds.solid(view)
      },
      after() {
        stars.draw(view, now, picture.sky.candelas / Math.max(1e-3, own.stars), still ? 0 : t, ratio, view.halfAngle < 0.3 ? person.closer : 1)
        finds.air(view)
        pastimes.draw(view)
        fishing.draw(view)
        weather.draw(view, t, dt)
        magic.draw(view, t)
        overboard.draw(view, dt)
        ship.drawGlass(view)
        finds.held(view)
      },
    })
    timer.measure('finishing', () => picture.studio.finish(view, ship.hollow, dt))
  }

  // ---------------------------------------------------------------- how fast it runs

  function draws(to: Quality) {
    ratio = Math.min(to.most, Math.max(to.least, window.devicePixelRatio))
    magic.quality(to.fine)
    weather.quality(to.fine)
    picture.quality(to)
    ship.quality(to)
    sea.quality(to)
    if (to.waves !== waves) {
      waves = to.waves
      surface.dispose()
      surface = createOcean(context, state, { resolution: waves })
    }
    if (to.wake) trail ??= createTrail(context, bench)
    else {
      trail?.dispose()
      trail = null
    }
  }
  draws(quality)
  function each(dt: number) {
    t += dt
    render(dt)
    write(input.target, input, hands.busy)
  }
  const frames = createFrames(each, () => graphics.quality.late, (many, late) => {
    if (import.meta.env.DEV) timer.collect()
    graphics.second(many, late)
  })
  canvas.addEventListener('webglcontextlost', () => {
    frames.stop()
    page.stop('The graphics device stopped. Reload the page to start again.')
  })
  document.addEventListener('visibilitychange', () => (document.hidden ? ears.rest() : input.started && ears.wake()))

  sea.prepare(surface)
  await settled(gl)
  board.disabled = false
  board.textContent = phone ? 'Look around' : 'Step aboard'
  frames.start()

  if (import.meta.env.DEV) {
    letCheck({ canvas, things, walker, input, frames, each, now: () => world.pass(0), goTo: (to) => Object.assign(world, { time: to }) }, {
      body, afloat, timer, ship, sky: picture.sky, model, drive: things.drive, hands, ears, back: ship.back, lighten: graphics.lighten, draws,
      looks: { studio: picture.studio, clouds: picture.clouds, set: (name: keyof typeof picture.on, to: boolean) => (picture.on[name] = to), magic, world, lighten: graphics.lighten },
      get view() { return view },
    })
  }
}

const page = createPage()
const context = createContext(page.canvas)
if (context) void start(page, context)
else page.stop('Adrift needs WebGL2 with floating-point textures, which this browser does not offer.')

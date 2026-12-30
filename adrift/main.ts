/* The boat and everything on it. Copied from Labs, aboard/world-settings/your-world/, on 30 December 2026. */

import { createEars } from './sound/sounds-on-board/shared/ears.ts'
import { createMagic } from './visuals/mystical/shared/magic.ts'
import { createFishing } from './aboard/fishing/shared/fishing.ts'
import { createMusic } from './aboard/radio-and-phone/shared/music.ts'
import type { AbleHands } from './aboard/switches-and-objects/shared/hands.ts'
import type { Probes } from './aboard/switches-and-objects/shared/probes.ts'
import { createProbes } from './aboard/switches-and-objects/shared/probes.ts'
import { loadDetailed } from './aboard/the-boat/shared/model.ts'
import type { Extra } from './aboard/the-boat/shared/ship.ts'
import { createDetailedShip } from './aboard/the-boat/shared/ship.ts'
import { show } from './aboard/walking-on-deck/shared/show.ts'
import { createWeather } from './aboard/weather-on-board/shared/weather.ts'
import { createOverboard } from './aboard/overboard/shared/overboard.ts'
import { createPastimes } from './aboard/pastimes/shared/pastimes.ts'
import { PATH, TESTS } from './aboard/world-settings/shared/tests.ts'
import { createWorld, together } from './aboard/world-settings/shared/world.ts'
import { READY } from './aboard/world-settings/shared/worlds.ts'

let extra: Extra | undefined
let probes: Probes
await Promise.allSettled([450, 500, 600, 650, 700].map((weight) => document.fonts.load(`${weight} 20px "Archivo Variable"`)))
const music = createMusic()
const weather = createWeather('fair')
const magic = createMagic(READY[0].magic)
const world = createWorld(weather, magic)
const pastimes = createPastimes({ skies: together(weather.skies, magic.skies), get name() { return weather.name } })
const fishing = createFishing(pastimes.skies, pastimes.kitchen)
const overboard = createOverboard({
  skies: fishing.skies, splash: weather.splash, drips: weather.drips, note: pastimes.note, lose: pastimes.lose,
  full: () => fishing.holding || pastimes.holding,
  anchored: () => pastimes.anchored,
})
void show(TESTS[0].name, {
  tests: TESTS,
  path: PATH,
  looks(context) {
    const looks = world.looks(context, overboard.looks(context, pastimes.looks(context, fishing.looks(context, magic.looks(context, weather.looks(context))))))
    extra = { ...looks.extra, live: music.live, tv: music.tv(context, looks) }
    const prepare = looks.prepare.bind(looks)
    looks.prepare = (moment) => {
      prepare(moment)
      music.look(moment.view.halfAngle, looks.drawn)
    }
    return looks
  },
  async load(detail) {
    const model = await loadDetailed(detail)
    probes = createProbes(model)
    return {
      model,
      build(context) {
        const ship = createDetailedShip(context, model, detail, extra)
        weather.shelter(ship)
        magic.prepare()
        fishing.prepare()
        pastimes.prepare()
        overboard.prepare()
        return ship
      },
    }
  },
  ears(model) {
    const ears = createEars(model, music.band, overboard.skies)
    world.hears(ears)
    return Object.create(ears, { controls: { value: (tools: Parameters<typeof ears.controls>[0]) => ears.controls(world.fold(tools)) } }) as typeof ears
  },
  hands: (bench) => overboard.hands(bench, fishing.hands(bench, pastimes.hands(bench, music.hands(bench, probes, pastimes.gadgets), probes) as AbleHands) as AbleHands),
})

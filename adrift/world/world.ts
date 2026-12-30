/*
 * One place to change the world from: the hour and how fast it passes, the weather, the swell and the magic, and whole
 * worlds to go back to. It makes the controls of the panel, and sends what someone changes to where it belongs.
 */

import { heavens, shipHours } from '../sky/heavens.ts'
import { find, HOME, midnight, MOMENTS } from '../sky/moments.ts'
import { WEATHERS } from '../weather/weathers.ts'
import type { Place } from '../sky/heavens.ts'
import type { Bench } from '../bench.ts'
import type { Magic } from '../magic/magic.ts'
import type { Page, Tools } from '../page/page.ts'
import { toolsIn } from '../page/page.ts'
import type { Picture } from '../picture/picture.ts'
import type { Ears } from '../sound/ears.ts'
import type { Weathering } from '../weather/weather.ts'
import type { Direct } from './advanced.ts'
import { createAdvanced } from './advanced.ts'
import { createClock, DAY, FASTEST, PACES } from './clock.ts'
import type { Changes } from './fine.ts'
import { ALL, of, tuningOf } from './fine.ts'
import type { World } from './worlds.ts'
import { keep, kept, MOST, READY, SWELLS } from './worlds.ts'

const HOUR = 3_600_000
/** Where on Earth. Someone may sail her north or south. */
const place: Place = { ...HOME }
/** Seconds that the weather takes to become that of another world. */
const TURNS = 14

const clockFace = (hours: number) => `${String(Math.floor(hours) % 24).padStart(2, '0')}:${String(Math.floor((hours % 1) * 60)).padStart(2, '0')}`
/** How fast time passes, in words. */
function speed(pace: number): string {
  const known = PACES.find(([p]) => p === pace)
  if (known) return known[1].toLowerCase()
  const minutes = DAY / 60_000 / pace
  return minutes >= 90 ? `a day in ${Math.round(minutes / 60)} hours` : minutes >= 1.5 ? `a day in ${Math.round(minutes)} minutes` : 'a day in a minute'
}
const percent = (part: number) => `${Math.round(part * 100)}%`

/** `first` is the world to begin with. Its weather and magic are there already. */
export function createWorld(weather: Weathering, magic: Magic, picture: Picture, ears: Ears, { things, afloat }: Bench, first: World) {
  const clock = createClock(first.pace)
  const moment = ({ at }: World) => (typeof at === 'number' ? at : find(MOMENTS.find((m) => m.name === at)!, Date.now(), place))
  let time = moment(first)
  let { swell } = first
  let mine = kept()
  /** The place in the list of the world that was chosen, from 1 on, or 0 for one that was changed by hand. */
  let at = 1 + [...READY, ...mine].findIndex((w) => w.name === first.name)
  let refresh = () => {}
  let fine: Changes = first.fine ?? {}
  /** What is read in every picture: where on Earth, how wide the eyes see, and shares of the usual brightness and pace. */
  const own = { place, wide: 0.76, lamps: 1, stars: 1, pace: 1 }

  const tuning = () => tuningOf(fine)
  /** Sends what was changed to where it belongs. The weather is told apart, since it turns slowly. */
  function apply(what: string) {
    if (what === 'magic') magic.taste(of(fine, 'magic'))
    else if (what === 'look') Object.assign(picture.studio.taste, of(fine, 'look', true))
    else if (what === 'sound') ears.mix(of(fine, 'sound'))
    else if (what === 'quality') picture.fix(fine['quality.share'], fine['quality.level'])
    else if (what === 'boat') afloat.power = fine['boat.power'] ?? 1
    else if (what === 'own') {
      const { latitude, ...rest } = of(fine, 'own', true)
      Object.assign(own, rest)
      place.latitude = latitude
    }
  }
  const applyAll = () => ['magic', 'look', 'sound', 'boat', 'own'].forEach(apply)
  if (Object.keys(fine).length) applyAll()

  const note = Object.assign(document.createElement('p'), { className: 'world__note', hidden: true })
  note.setAttribute('role', 'status')
  let left = 0
  function say(text: string) {
    if (!note.isConnected) document.body.append(note)
    note.textContent = text
    note.hidden = false
    left = 2.5
  }

  const light = (lamps: World['lamps']) => void ([things.lights.cabin, things.lights.deck, things.lights.nav] = lamps)
  light(first.lamps)
  function enter(world: World) {
    // What the device can draw is no part of a world.
    fine = { ...world.fine, ...Object.fromEntries(Object.entries(fine).filter(([key]) => key.startsWith('quality.'))) }
    applyAll()
    clock.pace = world.pace
    clock.goTo(moment(world))
    swell = world.swell
    weather.set({ weather: WEATHERS.findIndex((w) => w.name === world.weather), alone: world.alone, swell: SWELLS[swell][0], tuning: tuning() }, TURNS)
    magic.set(world.magic)
    light(world.lamps)
    refresh()
  }
  const now = (name: string): World => ({
    name, at: Math.round(time), pace: clock.pace, weather: WEATHERS[weather.now.weather].name, alone: weather.now.alone, swell, magic: magic.wanted,
    lamps: [things.lights.cabin, things.lights.deck, things.lights.nav],
    fine: Object.fromEntries(Object.entries(fine).filter(([key]) => !key.startsWith('quality.'))),
  })
  function pause() {
    const was = clock.pace
    clock.pace = was ? 0 : before
    if (was) before = was
    say(was ? 'Time stands still' : `Time goes on: ${speed(clock.pace)}`)
    refresh()
  }
  let before = first.pace || READY[0].pace

  /** What nobody has touched, as it is at this moment. */
  function live(key: string): number {
    const [what, name] = key.split('.')
    const { here, swell: rolls } = weather.now
    if (what === 'clouds') return here.clouds[name as keyof typeof here.clouds]
    if (key === 'air.swell') return rolls[0]
    if (key === 'air.period') return rolls[1]
    if (what === 'air') return here[name as 'wind']
    if (key === 'quality.share') return picture.drawn
    if (key === 'quality.level') return picture.level
    return ALL.get(key)!.usual!
  }
  const shipDay = () => new Date(time + (place.longitude / 15) * HOUR)
  const dayOfYear = () => Math.floor((shipDay().getTime() - Date.UTC(shipDay().getUTCFullYear(), 0, 1)) / DAY) + 1

  /** `graphics` adds its choice, and `others` puts what is seldom changed under More. */
  function controls({ form, tools }: Page, graphics: (tools: Tools) => void, others: (tools: Tools) => void) {
    const chosen = tools.choice('World', [], 0, (i) => {
      const world = [...READY, ...mine][i - 1]
      if (world) enter(world)
      about.textContent = ''
      forget.hidden = i - 1 < READY.length
      at = i
    })
    function list() {
      // The first line is for a world that someone changed and has not kept.
      chosen.replaceChildren(Object.assign(new Option('Changed by you'), { disabled: true, hidden: true }))
      const group = (label: string, worlds: World[]) => {
        if (!worlds.length) return
        const box = Object.assign(document.createElement('optgroup'), { label })
        box.append(...worlds.map((w) => new Option(w.name)))
        chosen.append(box)
      }
      group('Ready-made', READY)
      group('Yours', mine)
      chosen.selectedIndex = at
      forget.hidden = at - 1 < READY.length
    }
    /** Something was changed by hand, so it is no longer the world that was chosen. */
    function changed() {
      chosen.selectedIndex = at = 0
      forget.hidden = true
      refresh()
    }

    const row = document.createElement('div')
    row.className = 'world__keep'
    const name = Object.assign(document.createElement('input'), { type: 'text', maxLength: 40, placeholder: 'Name' })
    name.setAttribute('aria-label', 'Name for this world')
    const button = (text: string, act: () => void) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text })
      b.addEventListener('click', () => {
        act()
        b.blur()
      })
      return b
    }
    const about = Object.assign(document.createElement('p'), { className: 'help' })
    about.setAttribute('role', 'status')
    function store() {
      const world = now(name.value.trim() || `${clockFace(shipHours(time, place.longitude))}, ${weather.name.toLowerCase()}`)
      const same = mine.findIndex((w) => w.name === world.name)
      if (same < 0 && mine.length >= MOST) return void (about.textContent = `There is room for ${MOST} worlds. Delete one first.`)
      const next = same < 0 ? [...mine, world] : mine.map((w, i) => (i === same ? world : w))
      if (!keep(next)) return void (about.textContent = 'This browser does not let the page keep anything.')
      mine = next
      at = 1 + READY.length + (same < 0 ? mine.length - 1 : same)
      name.value = ''
      about.textContent = `Saved as “${world.name}”, in this browser only.`
      list()
    }
    const forget = button('Delete', () => {
      const gone = mine[at - 1 - READY.length]
      if (!gone || !keep(mine.filter((w) => w !== gone))) return
      mine = mine.filter((w) => w !== gone)
      at = 0
      about.textContent = `“${gone.name}” is deleted.`
      list()
    })
    name.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return
      store()
      name.blur()
    })
    row.append(name, button('Save', store), forget)
    chosen.parentElement!.after(row, about)
    list()

    function slider(label: string, most: number, act: (value: number) => void) {
      const box = document.createElement('label')
      box.innerHTML = '<span></span><output></output><input type="range" min="0" step="any">'
      box.firstElementChild!.textContent = label
      const [input, output] = [box.querySelector('input')!, box.querySelector('output')!]
      input.max = String(most)
      input.addEventListener('input', () => act(Number(input.value)))
      // Or the walking keys would go on moving it.
      input.addEventListener('change', () => input.blur())
      form.append(box)
      return { input, output }
    }
    const hour = slider('Time', 23.99, (h) => {
      clock.goTo(midnight(time, place.longitude) + h * HOUR, true)
      changed()
    })
    const pace = tools.choice('Time passes', PACES.map(([, text]) => text), 0, (i) => {
      clock.pace = PACES[i][0]
      changed()
    })
    // For a speed that was set under Advanced.
    pace.add(Object.assign(new Option('At your own speed'), { disabled: true, hidden: true }))
    const jump = tools.choice('Go to', ['Choose a moment', ...MOMENTS.map((m) => m.name)], 0, (i) => {
      if (i) clock.goTo(find(MOMENTS[i - 1], time, place))
      jump.selectedIndex = 0
      changed()
    })

    const more = document.createElement('details')
    more.innerHTML = '<summary>More</summary>'
    const under = toolsIn(more)
    weather.controls({
      ...tools,
      choice: (label, names, i, act) => tools.choice(label, names, i, (to) => {
        act(to)
        changed()
      }),
    }, under)
    const waves = tools.choice('Swell', SWELLS.map(([, text]) => text), swell, (i) => {
      swell = i
      delete fine['air.swell']
      delete fine['air.period']
      weather.set({ swell: SWELLS[i][0], tuning: tuning() })
      changed()
    })
    const spell = slider('Magic', 1, (part) => {
      magic.set(part)
      changed()
    })
    const day = tools.note('Magic shows after sunset.')
    graphics(tools)
    others(under)
    const direct: Direct[] = [
      {
        label: 'Speed of time', min: 0, max: 100, step: 1,
        get: () => (clock.pace ? 1 + (99 * Math.log(Math.max(1, clock.pace))) / Math.log(FASTEST) : 0),
        set(p) {
          clock.pace = p < 1 ? 0 : FASTEST ** ((p - 1) / 99)
          changed()
        },
        show: () => speed(clock.pace),
      },
      {
        label: 'Day of the year', min: 1, max: 365, step: 1, get: dayOfYear,
        set(p) {
          const to = time + (p - dayOfYear()) * DAY
          clock.goTo(to, true)
          time = to
          changed()
        },
        show: () => `${shipDay().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}, moon ${percent(heavens(time, place).lit)}`,
      },
    ]
    put = (key, value, done = true) => {
        // Weather takes its time, so it is told only where the slider ends up.
        if (ALL.get(key)!.slow && !done) return
        fine = { ...fine }
        if (value === undefined) delete fine[key]
        else fine[key] = value
        const [what] = key.split('.')
        if (['clouds', 'air', 'sea'].includes(what) || key === 'boat.spray') weather.set({ tuning: tuning() })
        else apply(what)
        if (what === 'quality') refresh()
        else changed()
    }
    const advanced = createAdvanced({
      changes: () => fine, live, direct, set: put,
      reset() {
        fine = {}
        for (const what of ['magic', 'look', 'sound', 'boat', 'own', 'quality']) apply(what)
        weather.set({ tuning: tuning() })
        changed()
      },
    })
    form.append(more, advanced.box)

    refresh = () => {
      if (document.activeElement !== spell.input) spell.input.value = String(magic.wanted)
      spell.output.textContent = percent(magic.wanted)
      const known = PACES.findIndex(([p]) => p === clock.pace)
      pace.selectedIndex = known < 0 ? PACES.length : known
      advanced.write()
      waves.selectedIndex = swell
    }
    let shown = ''
    let since = 0
    tick = () => {
      if (performance.now() - since > 250) {
        since = performance.now()
        advanced.write()
      }
      const h = shipHours(time, place.longitude)
      const text = clockFace(h)
      if (text === shown) return
      shown = hour.output.textContent = text
      if (document.activeElement !== hour.input) hour.input.value = String(h)
      day.hidden = !magic.wanted || magic.much > 0.02
    }
    refresh()
  }
  let tick = () => {}
  let put: (key: string, value: number | undefined, done?: boolean) => void = () => {}

  const all = {
    own,
    /** All of it as it is now, to go on with at the next visit. */
    kept: () => now([...READY, ...mine][at - 1]?.name ?? 'Changed by you'),
    /** The moment it is now, so many seconds after the last. */
    pass: (dt: number) => (time = clock.step(time, dt)),
    /** Before each picture. */
    step(dt: number) {
      const { cover, sight } = weather.now
      magic.air(cover, sight)
      if (left > 0 && (left -= dt) <= 0) note.hidden = true
      tick()
    },
    controls,
    key(code: string): boolean {
      if (code === 'KeyP') pause()
      else if (code === 'KeyV') {
        magic.set(magic.wanted ? 0 : magic.last)
        say(magic.wanted ? `Magic ${percent(magic.wanted)}${magic.much < 0.02 ? ', after sunset' : ''}` : 'No magic')
        refresh()
      } else return false
      return true
    },
    keys: [['P', 'stops time, and lets it go on'], ['V', 'with and without magic']] as [string, string][],
  }
  // For automated checks; not in the published site.
  if (import.meta.env.DEV) Object.defineProperties(all, Object.getOwnPropertyDescriptors({ clock, enter, now, get fine() { return fine }, put: (key: string, value?: number) => put(key, value), live, magic, weather, READY, get time() { return time }, set time(to: number) { time = to } }))
  return all
}

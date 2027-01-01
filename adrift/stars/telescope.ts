/*
 * The night sky, and the telescope on deck to look at it with. By eye it is only a sky. In the telescope, whatever is
 * in the middle tells what it is, and a finder turns it to a planet, a star or a constellation. It rides on a steady
 * mount: it keeps pointing at the same place while the boat rolls and turns under it, and while the sky turns above.
 */

import type { Bench } from '../bench.ts'
import type { Use } from '../hands/together.ts'
import type { Context } from '../picture/gl.ts'
import type { Light } from '../picture/light.ts'
import type { View } from '../sea/water.ts'
import type { Heavens, Place, Vector } from '../sky/heavens.ts'
import { days, dot, heavens, next } from '../sky/heavens.ts'
import type { Catalogue, Constellation } from './catalogue.ts'
import { loadCatalogue } from './catalogue.ts'
import { createLights, gain } from './lights.ts'
import type { JupiterNow, Wanderer } from './planets.ts'
import { jupiterNow, MOONS, planet, PLANETS, turned, turnedBack } from './planets.ts'
import type { Story } from './stories.ts'
import { clock, comings, famous, MOON, planetStory, starStory } from './stories.ts'

const DEGREE = Math.PI / 180
/** Share of the picture's height that the round view in the telescope fills, unless the window is narrow. */
const ROUND = 0.84
export const roundIn = (w: number, h: number) => Math.min(ROUND, (0.94 * w) / h)
/** Magnification for one step closer: the round view looks 52 degrees wide, as in a common eyepiece. */
const POWER = 52 / (48.1 * ROUND)
/** How close the telescope brings the sea, and the sky, at least and at most. */
const SEA: [number, number] = [3, 40]
const SKY: [number, number] = [1.25, 1000 / POWER]
/** Seconds between two looks at what is in the middle. */
const ASKS = 0.25
const FONT = "'Archivo Variable', system-ui, sans-serif"

/** Between two directions. An arc cosine would be far too rough for the small angles that a telescope sees. */
const angle = (a: Vector, b: Vector) => 2 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2))
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase()
const ahead = (yaw: number, pitch: number): Vector => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]

/** The faintest star that eyes can see at each height of the sun, degrees. */
const EYES: [number, number][] = [[-18, 6.2], [-12, 4.8], [-6, 1.2], [-1, -2.6], [4, -4.2]]
export function eyesSee(sun: number): number {
  if (sun <= EYES[0][0]) return EYES[0][1]
  for (let i = 1; i < EYES.length; i++) {
    const [[a, low], [b, high]] = [EYES[i - 1], EYES[i]]
    if (sun < b) return low + ((high - low) * (sun - a)) / (b - a)
  }
  return EYES[EYES.length - 1][1]
}

interface Around {
  time(): number
  place: Place
  /** Share of the sky that clouds hide. */
  hidden(): number
  /** Something worth writing in the logbook. */
  note(text: string): void
  still: boolean
}

export function createTelescope(context: Context, light: Light, { things, body }: Bench, { time, place, hidden, note, still }: Around) {
  const { person } = things
  const lights = createLights(context, light)
  let stars: Catalogue | null = null
  /** How far the stars have come in after loading, 0 to 1. */
  let out = 0
  let stories: Story[] = famous(null)
  let wanderers: Wanderer[] = []
  let jupiter: JupiterNow = jupiterNow(0)
  let reckoned = NaN
  let now: Heavens = heavens(time(), place)
  let dark = 6

  // ---------------------------------------------------------------- what is written beside the round view

  const make = <K extends keyof HTMLElementTagNameMap>(kind: K, name: string) => Object.assign(document.createElement(kind), { className: name })
  const rim = make('div', 'eyepiece')
  const over = make('canvas', 'over')
  const card = make('section', 'sighted')
  rim.hidden = over.hidden = card.hidden = true
  rim.setAttribute('aria-hidden', 'true')
  over.setAttribute('aria-hidden', 'true')
  card.innerHTML = '<div aria-live="polite"><h2></h2><p></p><p></p><p></p></div><p class="sighted__hint"></p><button type="button">Find a star or planet</button>'
  const [title, [kind, about, far], hint, opener] = [card.querySelector('h2')!, [...card.querySelectorAll('p')], card.querySelector<HTMLElement>('.sighted__hint')!, card.querySelector('button')!]
  const finder = make('form', 'finder')
  finder.hidden = true
  finder.innerHTML = '<label>Find in the sky<input type="search" autocomplete="off" spellcheck="false" placeholder="Saturn, Sirius, Orion"></label><p></p><ul></ul><p class="sighted__hint">Enter turns the telescope there. The arrow keys choose.</p>'
  const [box, offered, list] = [finder.querySelector('input')!, finder.querySelector('p')!, finder.querySelector('ul')!]
  document.querySelector('canvas')!.after(rim, over, card, finder)
  const ink = over.getContext('2d')!

  // ---------------------------------------------------------------- what there is to find

  const all = (): Story[] => [MOON, ...PLANETS.map((id) => planetStory(id, time())), ...stories]
  const here = (it: Story): Vector => (it.at ? turned(now.turn, it.at) : now.moon)
  /** Whether it is bright enough for this sky, seen through the telescope. */
  const bright = (it: Story) => it.magnitude === null || it.magnitude < dark + gain(Math.max(person.closer, it.power / POWER)) - 1
  const storyOf = (star: number): Story => {
    const own = starStory(stars!, star)
    return stories.find((s) => s.id === own.id || (s.at && own.at && s.at[0] === own.at[0] && s.at[1] === own.at[1])) ?? own
  }
  /** The most likely thing meant by a place in the sky. `reach` is in radians. */
  function nearest(towards: Vector, reach: number): Story | null {
    let best: { score: number; it: () => Story } | null = null
    const offer = (off: number, magnitude: number, it: () => Story) => {
      if (off > reach) return
      const score = (off / reach) * 4 + magnitude * 0.45
      if (!best || score < best.score) best = { score, it }
    }
    for (const it of all()) {
      if (!bright(it)) continue
      const off = angle(here(it), towards)
      // Wide things are hit anywhere on them, but give way to a star right in the middle.
      const wide = (it.wide * DEGREE) / 2
      offer(Math.max(0, off - wide * 0.7) + Math.min(off, wide) * 0.2 * (reach / Math.max(reach, wide)), (it.magnitude ?? -5) - 1, () => it)
    }
    if (stars) {
      const among = turnedBack(now.turn, towards)
      // Without help, only stars that people have given a name or a letter are worth telling about.
      const plain = person.closer * POWER < 8 ? 4.6 : 99
      const faintest = Math.min(plain, dark + gain(person.closer))
      for (let i = 0; i < stars.count; i++) {
        const magnitude = stars.data[i * 5 + 3]
        if (magnitude > faintest) break
        const x = Math.abs(stars.data[i * 5] - among[0])
        if (x < reach) offer(Math.hypot(x, stars.data[i * 5 + 1] - among[1], stars.data[i * 5 + 2] - among[2]), magnitude, () => storyOf(i))
      }
    }
    return (best as { it: () => Story } | null)?.it() ?? null
  }
  function constellationStory(c: Constellation): Story {
    // Its middle, so that the lines fill the round view.
    const sum = c.lines.flat().reduce<number[]>((s, v) => s.map((x, i) => x + v[i]), [0, 0, 0])
    const long = Math.hypot(...sum)
    const star = stars!.named.find((n) => n.constellation === c)
    const name = star && (star.name || starStory(stars!, star.star).name)
    return {
      id: `constellation-${c.id}`, name: c.name, kind: c.english === c.name ? 'Constellation' : `Constellation, the ${c.english}`,
      about: name ? `Its brightest star is ${name}.` : 'A faint one, without bright stars.',
      at: sum.map((x) => x / long) as Vector, wide: 20, magnitude: 3, far: 'Its stars only seem to belong together. They lie at many distances.', power: 1.8, worth: 0,
    }
  }
  function search(text: string): Story[] {
    const wanted = plain(text.trim())
    if (!wanted) return []
    const found: { it: Story; rank: number }[] = []
    const rank = (name: string) => {
      const n = plain(name)
      return n === wanted ? 0 : n.startsWith(wanted) ? 1 : n.split(/[\s,]+/).some((w) => w.startsWith(wanted)) ? 2 : 9
    }
    for (const it of all()) found.push({ it, rank: rank(it.name) - 0.5 })
    const known = new Set(found.map((f) => f.it.name))
    for (const n of stars?.named ?? []) {
      const best = n.name ? rank(n.name) : 9
      if (best < 9 && !known.has(n.name)) found.push({ it: starStory(stars!, n.star), rank: best + stars!.magnitude(n.star) / 20 })
    }
    for (const c of stars?.constellations ?? []) {
      const best = Math.min(rank(c.name), rank(c.english))
      if (best < 9) found.push({ rank: best - 0.2, it: constellationStory(c) })
    }
    if (found.every((f) => f.rank >= 8)) {
      // Not a name, so perhaps a letter and a constellation, as in Alpha Lyrae.
      for (const n of stars?.named ?? []) {
        const it = starStory(stars!, n.star)
        if (plain(`${it.name} ${it.kind}`).includes(wanted)) found.push({ it, rank: 3 })
        if (found.length > 60) break
      }
    }
    return found.filter((f) => f.rank < 8).sort((a, b) => a.rank - b.rank).slice(0, 7).map((f) => f.it)
  }

  // ---------------------------------------------------------------- the finder

  let rows: Story[] = []
  let at = 0
  function offer() {
    const typed = box.value.trim() !== ''
    const up = (it: Story) => here(it)[1] > 0
    rows = typed ? search(box.value) : all().filter((it) => here(it)[1] > 0.14 && bright(it)).sort((a, b) => b.worth - a.worth).slice(0, 7)
    at = Math.min(at, Math.max(0, rows.length - 1))
    const day = now.sunTrue > -7
    const comes = !typed && day ? next(time(), (t) => heavens(t, place).sunTrue < -9, 600_000, 86_400_000 * 2) : null
    offered.textContent = !stars && typed ? 'The stars are still loading.' : typed ? (rows.length ? '' : 'Nothing by that name.')
      : day ? `${now.sunTrue > 0 ? 'The sun is up.' : 'It is not dark yet.'}${comes ? ` The stars come out at about ${clock(comes, place)}.` : ''}` : 'Up now, and worth a look'
    list.replaceChildren(...rows.map((it, i) => {
      const item = document.createElement('li')
      const b = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1 })
      b.append(Object.assign(document.createElement('span'), { textContent: it.name }), Object.assign(document.createElement('span'), { textContent: !up(it) ? 'not up now' : !bright(it) ? 'the sky is too bright' : it.kind.split(',')[0] }))
      b.classList.toggle('chosen', i === at)
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        shut()
        choose(it)
      })
      item.append(b)
      return item
    }))
  }
  function open() {
    finder.hidden = false
    card.hidden = true
    box.value = ''
    at = 0
    offer()
    box.focus()
  }
  function shut() {
    if (finder.hidden) return
    finder.hidden = true
    box.blur()
  }
  opener.addEventListener('click', open)
  box.addEventListener('input', () => {
    at = 0
    offer()
  })
  box.addEventListener('blur', () => (finder.hidden = true))
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      at = (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % Math.max(1, rows.length)
      offer()
    } else if (e.key === 'Escape') shut()
  })
  finder.addEventListener('submit', (e) => {
    e.preventDefault()
    const it = rows[at]
    if (!it) return
    shut()
    choose(it)
  })

  // ---------------------------------------------------------------- turning, and staying on what it points at

  let turning: { from: Vector; it: Story; at: number; long: number; near: number; goal: number; back: number } | null = null
  /** What stands beside the round view, and for how long something else is said there. */
  let shown: Story | null = null
  let said = { text: '', left: 0 }
  /** The constellation whose lines are drawn, until it is left or looked at from too near. */
  let drawn: Constellation | null = null
  const noted = new Set<string>()
  /** The way the telescope pointed after the last picture, as someone would have to turn to see it, and what the sky was like. */
  let last: { yaw: number; pitch: number; heading: number; turn: Float32Array; moon: Vector } | null = null

  function choose(it: Story) {
    const up = here(it)[1] > 0
    if (!up) {
      const { rises } = comings(it, time(), place)
      said = { text: `${it.name} is below the horizon now. ${rises ? `It rises at ${clock(rises, place)}.` : 'It never rises here at this time of the year.'}`, left: 7 }
      return
    }
    drawn = stars?.constellations.find((c) => it.id === `constellation-${c.id}`) ?? null
    const from = ahead(body.heading + person.yaw, person.pitch)
    const apart = angle(from, here(it))
    const [near, goal] = [person.closer, Math.min(SKY[1], Math.max(SKY[0], it.power / POWER))].map(Math.log)
    // It steps back on the way, so that the sky does not rush past.
    turning = { from, it, at: 0, long: still ? 0.01 : Math.min(4.5, 1.6 + apart * 1.1), near, goal, back: apart > 0.1 ? Math.max(0, (near + goal) / 2 - Math.log(3)) : 0 }
    said.left = 0
  }

  function face(to: Vector) {
    person.pitch = Math.asin(Math.min(1, Math.max(-1, to[1])))
    if (Math.hypot(to[0], to[2]) < 1e-6) return
    const off = Math.atan2(-to[0], -to[2]) - body.heading - person.yaw
    person.yaw += Math.atan2(Math.sin(off), Math.cos(off))
  }
  function follow(dt: number) {
    const moved = last && (Math.abs(last.yaw - person.yaw) > 1e-9 || Math.abs(last.pitch - person.pitch) > 1e-9)
    if (moved) turning = null
    if (turning) {
      turning.at = Math.min(1, turning.at + dt / turning.long)
      const s = turning.at * turning.at * (3 - 2 * turning.at)
      const to = here(turning.it)
      const apart = angle(turning.from, to)
      const [a, b] = apart < 1e-6 ? [0, 1] : [Math.sin((1 - s) * apart) / Math.sin(apart), Math.sin(s * apart) / Math.sin(apart)]
      face(turning.from.map((v, i) => v * a + to[i] * b) as Vector)
      person.closer = Math.exp(turning.near + (turning.goal - turning.near) * s - turning.back * Math.sin(Math.PI * s))
      if (turning.at === 1) turning = null
    } else if (last) {
      // Whatever the boat did meanwhile, it still points where it did.
      let way = ahead(last.heading + person.yaw, person.pitch)
      if (way[1] > 0.02) {
        // The moon wanders among the stars, so it is followed for itself.
        const moon = angle(way, last.moon) < 0.0045
        way = moon ? way.map((v, i) => v + now.moon[i] - last!.moon[i]) as Vector : turned(now.turn, turnedBack(last.turn, way))
      }
      face(way)
    }
    const skyward = person.pitch > 0.03
    const [least, most] = skyward ? SKY : SEA
    person.zooms = [least, most]
    if (!turning) {
      const goal = Math.min(most, Math.max(least, person.closer))
      person.closer = Math.exp(Math.log(person.closer) + (Math.log(goal) - Math.log(person.closer)) * Math.min(1, dt * 4))
    }
    last = { yaw: person.yaw, pitch: person.pitch, heading: body.heading, turn: now.turn, moon: now.moon }
  }

  let asked = 0
  function tell(dt: number) {
    if ((said.left -= dt) > 0) shown = null
    if ((asked += dt) < ASKS) return
    asked = 0
    if (!finder.hidden) return
    const skyward = person.pitch > 0.02
    const covered = skyward && hidden() > 0.93
    if (drawn && !turning && (person.closer > 5 || angle(here(constellationStory(drawn)), ahead(body.heading + person.yaw, person.pitch)) > 0.12)) drawn = null
    if (said.left <= 0) shown = turning ? turning.it : drawn ? constellationStory(drawn) : skyward && !covered ? nearest(ahead(body.heading + person.yaw, person.pitch), Math.atan(Math.tan(0.42) / person.closer) * ROUND * 0.22) : null
    if (shown && !turning && shown.worth >= 6 && person.closer * POWER > 12 && !noted.has(shown.id)) {
      noted.add(shown.id)
      note(`Looked at ${shown.name === 'The moon' ? 'the moon' : shown.id.includes('-') ? `the ${shown.name}`.replace('the Omega', 'Omega') : shown.name} through the telescope.`)
    }
    const write = (to: HTMLElement, text: string) => {
      if (to.textContent !== text) to.textContent = text
    }
    card.hidden = false
    write(title, said.left > 0 ? '' : shown?.name ?? '')
    write(kind, said.left > 0 ? said.text : shown?.kind ?? (covered ? 'Clouds cover the sky.' : ''))
    write(about, shown && !turning ? shown.about : '')
    write(far, shown && !turning ? shown.far.replace(/^About /, '').replace(/^./, (l) => l.toUpperCase()) + (/years$|km$/.test(shown.far) ? ' away' : '') + (shown.photo ? `. Photograph: ${shown.photo}` : '') : '')
    write(hint, `${skyward && !covered && hidden() > 0.55 ? 'Clouds hide much of the sky. ' : ''}${person.closer * POWER < 10 ? (person.closer * POWER).toFixed(1) : Math.round(person.closer * POWER)} times closer. Scroll to change it, F finds a star or planet.`)
  }

  function leave() {
    last = null
    turning = drawn = shown = null
    said.left = 0
    shut()
    rim.hidden = over.hidden = card.hidden = true
  }

  // ---------------------------------------------------------------- lines and names over the round view

  function overlay(view: View) {
    const moons = shown?.id === 'jupiter' && !turning ? wanderers.find((w) => w.id === 'jupiter') : undefined
    over.hidden = !drawn && !moons
    if (over.hidden) return
    const [w, h] = [over.clientWidth, over.clientHeight]
    const dots = Math.min(2, window.devicePixelRatio)
    if (over.width !== Math.round(w * dots) || over.height !== Math.round(h * dots)) Object.assign(over, { width: Math.round(w * dots), height: Math.round(h * dots) })
    ink.setTransform(dots, 0, 0, dots, 0, 0)
    ink.clearRect(0, 0, w, h)
    ink.save()
    ink.beginPath()
    ink.arc(w / 2, h / 2, (h / 2) * roundIn(w, h), 0, Math.PI * 2)
    ink.clip()
    const [cy, sy, cp, sp] = [Math.cos(view.yaw), Math.sin(view.yaw), Math.cos(view.pitch), Math.sin(view.pitch)]
    const [right, up, front] = [[cy, 0, -sy], [sy * sp, cp, cy * sp], ahead(view.yaw, view.pitch)] as Vector[]
    const scale = h / 2 / Math.tan(view.halfAngle)
    const spot = (v: Vector): [number, number] | null => {
      const deep = dot(v, front)
      return deep < 0.05 || v[1] < 0 ? null : [w / 2 + (dot(v, right) / deep) * scale, h / 2 - (dot(v, up) / deep) * scale]
    }
    if (drawn) {
      ink.strokeStyle = 'rgb(160 190 205 / 45%)'
      ink.lineWidth = 1.2
      ink.beginPath()
      for (const line of drawn.lines) {
        let before: [number, number] | null = null
        for (const v of line) {
          const to = spot(turned(now.turn, v))
          if (to && before) {
            // A little room is left around each star.
            const gap = Math.min(0.4, 7 / Math.max(1, Math.hypot(to[0] - before[0], to[1] - before[1])))
            ink.moveTo(before[0] + (to[0] - before[0]) * gap, before[1] + (to[1] - before[1]) * gap)
            ink.lineTo(to[0] - (to[0] - before[0]) * gap, to[1] - (to[1] - before[1]) * gap)
          }
          before = to
        }
      }
      ink.stroke()
      ink.font = `500 13px ${FONT}`
      ink.fillStyle = 'rgb(226 236 236 / 80%)'
      const written: [number, number][] = []
      for (const n of stars!.named.filter((n) => n.constellation === drawn && n.name && stars!.magnitude(n.star) < 3.4).sort((a, b) => a.star - b.star)) {
        const to = spot(turned(now.turn, stars!.at(n.star)))
        if (!to || written.some(([x, y]) => Math.abs(x - to[0]) < 80 && Math.abs(y - to[1]) < 16)) continue
        ink.fillText(n.name, to[0] + 9, to[1] + 4)
        written.push(to)
      }
    }
    if (moons && moons.radius / ((2 * view.halfAngle) / view.height) > 2) {
      const long = (v: Vector): Vector => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l] }
      const along = dot(moons.pole, moons.at)
      const north = long(moons.pole.map((v, i) => v - along * moons.at[i]) as Vector)
      const west: Vector = [north[2] * moons.at[1] - north[1] * moons.at[2], north[0] * moons.at[2] - north[2] * moons.at[0], north[1] * moons.at[0] - north[0] * moons.at[1]]
      ink.font = `500 13px ${FONT}`
      ink.fillStyle = 'rgb(195 208 210 / 80%)'
      ink.textAlign = 'center'
      let written: [number, number][] = [spot(turned(now.turn, moons.at)) ?? [0, 0]]
      jupiter.moons.forEach((m, i) => {
        const to = m.hidden ? null : spot(turned(now.turn, long(moons.at.map((v, k) => v + (west[k] * m.west + north[k] * m.north) * moons.radius) as Vector)))
        if (!to) return
        // Moons close together would write over each other.
        const side = written.some(([x, y]) => Math.abs(x - to[0]) < 60 && Math.abs(y - to[1]) < 30) ? 44 : 0
        ink.fillText(MOONS[i], to[0] + side, to[1] + (side ? 0 : 16))
        written = [...written, to]
      })
    }
    ink.restore()
  }

  const own = {
    /** Fetches the list of stars. Until it is there the night is only a sky. */
    load() {
      loadCatalogue().then((catalogue) => {
        stars = catalogue
        lights.use(catalogue)
        stories = famous(catalogue)
      }).catch(() => undefined)
    },
    /** After the sky, before all that is seen through. `candelas` is what one unit of shown light stands for. */
    draw(view: View, candelas: number, t: number, dots: number, closer: number, dt: number) {
      if (stars) out = Math.min(1, out + dt / 1.5)
      if (dark > -4) lights.draw(view, { turn: now.turn, wanderers, jupiter, candelas, time: still ? 0 : t, dots, closer, faintest: dark + 1, share: out })
      if (last) overlay(view)
    },
    use: {
      press(_target, next) {
        if (finder.hidden) return next()
        shut()
        return true
      },
      key(code, down, next) {
        if (person.doing !== 'scope' || code !== 'KeyF') return next()
        if (down) open()
        return true
      },
      step(dt) {
        now = heavens(time(), place)
        dark = eyesSee(now.sunTrue)
        // Planets hardly move, so now and then is enough.
        if (!(Math.abs(time() - reckoned) < 60_000)) {
          reckoned = time()
          wanderers = PLANETS.map((id) => planet(id, days(reckoned)))
          jupiter = jupiterNow(days(reckoned))
        }
        if (person.doing !== 'scope') {
          if (last) leave()
          return
        }
        rim.hidden = false
        follow(dt)
        tell(dt)
      },
    } satisfies Use,
  }
  // For automated checks; not in the published site.
  if (import.meta.env.DEV) Object.assign(window, { __stars: { choose, search, nearest, all, here, lights, open, get stars() { return stars }, get shown() { return shown }, get turning() { return turning }, get now() { return now }, get drawn() { return drawn }, POWER } })
  return own
}

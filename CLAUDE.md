# CLAUDE.md

Persistent context for Claude Code sessions in this repository.

## Project identity

- **Name:** REALMS (internal: Project Realms). Subtitle: *Interactive Realities*.
- **Author:** Aaditya Bhure. **Parent brand:** Vogelkop27.
- **Repository:** https://github.com/AadityaBhure/Project-Realms (public, MIT).
- **Site:** https://realms.vogelkop27.com, on Vercel project `project-realms`. `main` is production.
- The owner creates and manages the Vercel project and DNS by hand. Do not deploy, create Vercel projects, or touch DNS.

## Long-term vision

An open-source collection of photorealistic, real-time 3D simulations running in the browser, covering physics, nature, engineering, procedural generation and cinematic environments. The homepage eventually becomes an explorable architectural gallery (Realm 000) with a portal to each simulation.

## Current phase: Realm 001, Adrift

The homepage is one view: a doorway in a dark hall that opens onto Adrift. **Do not build other realms or the interactive gallery, and do not add dependencies for them, until the owner starts that phase.**

A calm place to be: a true-to-size wooden yacht of your own on an endless sea, to walk on, use and sail. PC and laptop come first; do not cut visual quality or mechanics to suit phones, but weak laptop graphics matter. Six steps, each started only when the owner says so:

1. **Move** the finished boat from Labs unchanged (done 30 December 2026).
2. **Tidy and speed up:** the layers that grew test by test are one program, with graphics levels from Low to Ultra. It looks the same (done 30 December 2026).
3. **Make sailing count:** sky and weather belong to places. She sails under the clouds, and into or away from other weather (done 30 December 2026).
4. **Things to find** at sea: islands, lighthouses, bottles with letters, dolphins, another boat (done 30 December 2026).
5. **The visit:** arrival, introduction, the boat and the journey kept for next time (done 30 December 2026).
6. **Release:** other browsers, weak graphics, and the link on the homepage (done 30 December 2026). A real weak laptop and Safari on a Mac are still to be tried by hand.

After that, on the owner's wish: the real night sky from Labs, worlds sent as a link, a giant wave on demand, five seas, and several other boats with crews (built 1 January 2027).

## Adrift

- `adrift/index.html` is its page, at `/adrift/`. The homepage links to it through the doorway and in words.
- `adrift/main.ts` puts it together. No React there, and nothing is shared with `src/`.
- The boat's Blender scripts are still only in [Labs](https://github.com/AadityaBhure/Project-Labs), in `aboard/the-boat/blender/`. Never change `boat-*.bin` by hand. Comments that name `the-boat/blender/` mean that folder; numbers they mention must stay the same as there.
- Labs and Adrift are separate copies. Experiments happen in Labs; do not change that repository from here.
- Mute automated browsers on this page.

### How it fits together

- `main.ts` makes the parts in order (light, boat, sea, then what someone can do) and `render()` makes each picture in order. `Bench` and `Moment` in `bench.ts` are what parts are given. Nothing wraps or replaces another part's functions.
- **Hands:** each pastime adds a `Use` (`hands/together.ts`). The last one added is asked first and may pass on to `next`. Whoever swims can do nothing else.
- **Sounds:** each part has a `More` for `createEars`. Everything is synthesised, never a recording. On board it stays soft and cosy.
- **Light:** `picture.ts` takes the sky under its clouds and keeps all of its light; `magic.ts` adds its own by taking over the names `sky`, `beyond`, `finish` and `SKYLIGHT` in GLSL. `studio.ts` turns it into a picture. The television is drawn after that, never through `finish()`, which bleaches it.
- **Weather lies in regions** about 8 km apart (`weather/places.ts`) that drift with the wind, 1.3 times as fast as it blows at the sea, like the clouds. At most two weathers are drawn at a time, with a border between them (`weather/change.ts`); the shaders work it out for every place in `turnedAt()` with the same sum as `share()`, so change both together. A border far off may come and go within 30 seconds; the weather around her changes only by crossing one, or when someone chooses another.
- **Things to find** are in `finds/`. `chart.ts` says what lies where: squares of 5 km from one seed, always the same, and the first lighthouse near the start. `isle.ts` makes the land from numbers and carves it a little in every picture. `shore.ts` tells the water where the shore is, through `context.shore`. `rocks.ts` stops the boat (`afloat.rock` in `yacht.ts`) and swimmers. `dolphins.ts` and `bottle.ts` (with the letters) are how those move. `finds.ts` joins them, `draw.ts` draws them and `sounds.ts` makes what is heard.
- **Other boats** are in `boats/`. `fleet.ts` says where they are and what they are about: they come from ahead of where she has been going for the last few minutes, so that she does not leave them all behind, turn away in good time, and are held off alongside as if by fenders. `crew.ts` says where hips, feet and hands of each person are and works out every joint. Both run in Node. `boats.ts` gives each boat its crew, and `draw.ts` draws boats, people, wakes and the lids that keep the sea out of open hulls. Models are fetched only when a boat is coming.
- **Their models** are made by `boats/blender/boats.py` and `crew.py`, with Blender in the background: `blender -b --factory-startup -P boats.py -- dhow` makes one boat, `crew.py` all people. Never change `boats/models/` by hand. Where crews stand, hold on and have their lamps is written in `boats.ts`: after moving something in Blender, change it there too.
- **The night sky** is in `stars/`: 61,320 stars, planets, the moon and the Milky Way where they really are, and the telescope, which keeps pointing at the sky while the boat rolls. The night is drawn into the sky in `sky/night.ts`. The ESO pictures need their credit in `stories.ts`.
- **Seas** are `SEAS` in `sky/moments.ts`: latitude and longitude give the light, and `water` tints the sea. **A world in a link** is all in the part after `#world=` (`worlds.ts`); `readable()` there refuses what makes no sense, so every new field of `World` needs a check in it. The address is made plain again once someone is on board. A journey that a link interrupts keeps its world as “My last world”.
- **The giant wave** is many long waves that gather at one place (`gather` in `sea/waves.ts`, called by `sea/giant.ts`), so the boats and the water's picture know it without anything of their own.
- The rock's noise is a solid picture on unit 5, whose flat picture is the water's: one program may not use both.
- **Graphics levels** are one list, `STEPS` in `picture/quality.ts`. `draws()` in `main.ts` applies one. Automatic (`page/graphics.ts`) goes down the list when half of the pictures come late for two seconds. A new way to save work belongs in that list.
- Shaders are made in the background: `createProgram` only asks for one, and `settled` waits for all of them. Do not use a program while the page is being built, or it stands still. In Firefox anything large that is handed over (an island, a solid picture), and most questions to the graphics card, also wait for all shaders. So `settled` starts them last there, all together, and `finds.rise()` comes after it.
- **Browsers:** Chrome, Edge, Firefox and Safari's engine draw the same picture. Firefox turns the listener only through `setOrientation`, and can share no sound. `OffscreenCanvas` is not everywhere. When the browser draws without a graphics card (`withoutCard`), the page says so.
- Automatic graphics remember where they ended (`graphics-found`), and begin one step better next time.
- A newcomer begins beside mild weather only (`settleBy` in `places.ts`), so that no wall of rain or fog fills the first picture.
- A shader can read 16 pictures. The boat's and the water's use all of them, so `CROWDED` gives the boat a soft glow in place of the northern lights. The sky and weather own unit 4 and all from 9 up while the boat is drawn; the boat has the rest, and `wet` unit 0 and 16.
- Never compare depth (`sampler2DShadow`) in a vertex shader: Direct3D then loses the graphics device.
- `createProbes` must read the light's pictures before `createShip` hands them over.
- **A visit** is in `visit/`. `journey.ts` keeps the journey every five seconds and when the page is left, but not before someone is on board: place, world, anchor, open doors, moved things, and what was met. `sound()` in it refuses anything damaged; give every new field a check there. The engines are off and the boat lies still on return. The chart hangs on the heading at which the journey began (`found.begins`), so never replace that with where she points now. `arrival.ts` shows her from over the water and brings the eyes on board, through a moment of darkness if something is in the way or someone wants less motion. `guide.ts` is the introduction: one line at a time, gone once it is done.
- Kept in the browser only, and sent nowhere: `journey`, `introduced`, `worlds`, `logbook`, `patience`, `fishing`, `graphics`, `graphics-found` and `sound`. A new journey forgets only the first.
- Every setting under Advanced (`world/fine.ts`) is neutral until someone touches it.

### After changing something

Most of it runs in Node without a browser. Do these checks as long as they apply; the tables of numbers are on the pages of the tests in Labs.

- **How she moves** (`yacht.ts`): speed, turning and rolling in every sea. Mix extreme settings: she must not turn over.
- **Loose things** (`falling.ts`, `touching.ts`): at rest nothing may move; in a roll of 30 degrees nothing may leave the boat.
- **Fishing** (`tackle.ts`, `fish.ts`): a few hundred trips; compare waits, fights and broken lines.
- **Anchor** (`anchor.ts`): ten minutes in a light wind, a breeze and a gale, with 45 and 90 metres of chain.
- **Overboard** (`swimmer.ts`): fall in while under way, eight times in each wind. Everyone gets back, never with the eyes under water or near a turning propeller.
- **Weather in regions** (`places.ts`, `change.ts`): sail for hours in Node, still, against the wind and with it, and also choose weathers in quick succession. Nothing may jump. At about 8 knots straight towards other weather, she should reach it in 5 to 15 minutes.
- **Things to find:** run her onto the rocks fast, slowly and at an angle, then astern: she must stop, stay upright and come off. Let dolphins swim for hours (never through the hull). With the tick for them off, every picture must look as it did without them.
- **Other boats** (`fleet.ts`): 90 minutes at a time, with her still, slow, fast and in circles, in wind from 3 to 19 m/s, also beside an island. None may go aground or jump, and none should appear or vanish in plain view. Company within 900 metres most of the time.
- **Crews** (`crew.ts`): each act for minutes, with the boat rolling. No elbow may jump between two pictures, and hands must reach what they hold.
- **The giant wave:** in a calm, a breeze and a gale, from every side: she must not turn over.
- **Links:** thousands of worlds there and back, and damaged or hostile ones. None may break the page.
- **Magic's small lights and gulls** (`lights.ts`, `gulls.ts`): none may go through the boat. The lights belong to the sea, so she sails past them.
- **Light:** let dusk and dawn pass at a day in 5 minutes. The brightness may not jump.
- **Picture:** the same places in all ready-made worlds, before and after, on Low and High. In development `window.__aboard.shot()` makes a picture from any place, and `page/checks.ts` has the rest.
- **Speed:** time each draw with `EXT_disjoint_timer_query_webgl2` on weak graphics. Leaving parts out one at a time misleads, because the chip changes its pace.

## Technology stack

Vite, React, TypeScript (strict), plain CSS, npm, ESLint (flat config), static output. One shader in raw WebGL2. No backend, database, authentication or paid APIs.

Adrift is plain TypeScript with raw WebGL2 and Web Audio.

TypeScript is held at 6.0 because `typescript-eslint` does not yet support 7.

## Commands

- `npm run dev` — development server
- `npm run typecheck` — `tsc -b`
- `npm run lint` — ESLint
- `npm run build` — type-check, then build to `dist/`
- `npm run preview` — serve `dist/`
- `npm run ship-check` — fresh install, lint and build; run it before every push, with the development server stopped

Run lint and build before committing.

## Deployment (global rule)

Nothing pushed may break the Vercel build or the live site.

- `engines.node` names one major version that Vercel offers, such as `26.x`. Never a range or an exact patch.
- File names in links and imports match the real case exactly.
- Static pages only: no servers, no secrets, no file over about 1 MB without asking.
- `vercel.json` lets browsers keep everything in `/assets/` for good, since its file names change with the contents.
- A new page needs a line in `input` in `vite.config.ts`.
- Do not send bursts of requests to the live site.

## Git workflow

- Commit and push only when the owner asks.
- Work goes straight to `main`, with no feature branches or pull requests unless asked. Every push to `main` is a production release, so run lint and build first.
- The owner's GitHub username is `AadityaBhure`; the commit identity is set in this repository's local Git config.
- Never force push.

## Architecture conventions

- `src/pages/` holds screens, `src/components/` their parts, `src/styles/` the CSS. There is no router yet; add one only when a second page exists.
- Keep React for structure. Rendering loops live in plain TypeScript modules (`hallRenderer.ts`) that take DOM elements and return a cleanup function, never in React state.
- CSS owns layout. The renderer reads the doorway's position from `.hall__doorway`, so `--threshold` and `--door-height` in `home.css` are the only places to move it.
- `exhibitionHall.glsl.ts` works in metres with analytic intersections; no textures or meshes. `sea()` in it is what lies through the doorway: the yacht's outline follows the real one.
- The doorway is a link too, hidden from keyboards and screen readers because the link in words does the same.
- Future realms should be code-split and lazy-loaded, each in its own folder, so the homepage stays small.
- Add folders and abstractions when there is something to put in them.

## Visual design principles

- Brutalist gallery, contemporary art museum, science-fiction title sequence. Mysterious, restrained, expensive.
- Monochrome: near-black (`--void`), charcoal, bone and white. Tokens are in `global.css`.
- One memorable element per view (here, the doorway). Generous negative space.
- One type family, Archivo; REALMS is set wide (`font-stretch: 125%`), light and widely tracked, and is always the dominant type.
- Motion is slow and barely noticeable. No audio autoplay, fake loading, progress bars or countdowns.
- Avoid: SaaS layouts, cards and feature grids, colourful gradients, neon, glassmorphism, emojis, stock photography, unnecessary buttons.

## Accessibility and performance expectations

- Honour `prefers-reduced-motion`: a still frame, no parallax, no CSS animation.
- Every GPU feature has a readable fallback. The decorative canvas is `aria-hidden`.
- The homepage renders at most about 2 million pixels per frame at 30 fps and needs no asset downloads beyond the font.
- Keep initial JavaScript near its current size (about 75 kB gzipped).
- Check 2560×1440, 1920×1080, 1366×768, 1024×768, 390×844 and 360×800.

## Roadmap

000 The Gallery · 001 Adrift (ocean) · 002 Above (aviation) · 003 Monsoon (weather) · 004 Perigee (orbit) · 005 Beacon (lighthouse) · 006 Ignition (engine). Only Adrift has been started.

## Assets and licensing

Use original or appropriately licensed assets, and record third-party ones in `THIRD_PARTY_NOTICES.md`. They are not covered by the project's MIT licence. `public/og-image.png` is a 1200×630 render of the homepage scene, and `public/adrift.jpg` of the arrival in Adrift on Ultra; redo them if those change noticeably.

Never commit secrets or environment files.

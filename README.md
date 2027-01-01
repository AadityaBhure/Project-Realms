# REALMS — Interactive Realities

An open-source collection of photorealistic, real-time 3D simulations and interactive environments that run directly in the browser.

**Website:** <https://realms.vogelkop27.com>
**Author:** Aaditya Bhure · a [Vogelkop27](https://github.com/AadityaBhure) project

## Vision

REALMS explores physics, nature, engineering, procedural generation, computer graphics and immersive cinematic experiences. The future homepage is a fully interactive, photorealistic architectural exhibition gallery, with a portal to each simulated environment. The gallery itself is Realm 000.

## Current status: the first realm is open

### Implemented

- **001 Adrift** (<https://realms.vogelkop27.com/adrift/>): a wooden yacht of your own on an endless sea, with weather that lies in places you can sail to or away from, day and night, fishing, music, lighthouses and other things to find, and a world to set yourself. Fishing boats, sailing boats and rowing boats go about their work around you, with people aboard. A telescope on deck shows the real night sky, with 61,320 measured stars. You can choose one of five seas, ask for a giant wave, and send your world to someone else as a link. The boat waits where you left her: the journey is kept in your browser and sent nowhere. It began as a set of experiments in [Labs](https://github.com/AadityaBhure/Project-Labs) and is now one program of its own, with graphics from Low to Ultra. It is made for computers; phones get a lighter version.
- A full-viewport homepage: a doorway in a dark exhibition hall that opens onto Adrift.
- The hall is drawn by one dependency-free WebGL2 fragment shader, with floor light and a reflection derived from the doorway's geometry.
- Slow atmospheric drift, a breathing doorway light, subtle cursor parallax and film grain.
- Reduced-motion support: a single still frame and no animation.
- A CSS-only doorway when WebGL2 or GPU acceleration is unavailable.
- Responsive layout, social metadata, favicon and preview image.

### Planned

Of the following, only Adrift has been started.

| Realm | Name        | Experience                                  |
| ----- | ----------- | ------------------------------------------- |
| 000   | The Gallery | Interactive architectural exhibition        |
| 001   | Adrift      | Photorealistic ocean and maritime simulation |
| 002   | Above       | Atmosphere and aviation                     |
| 003   | Monsoon     | Dynamic Indian monsoon and weather          |
| 004   | Perigee     | Low Earth orbit and planetary visualisation |
| 005   | Beacon      | Lighthouse and coastal environment          |
| 006   | Ignition    | Interactive mechanical engine               |

## Technology

In use: [Vite](https://vite.dev), [React](https://react.dev), TypeScript, plain CSS, raw WebGL2, ESLint, npm.

Adrift is written in raw WebGL2 and the Web Audio API, without a framework or an engine. Its boat was made in Blender.

Under consideration for later phases, and not installed: Three.js, WebGPU and Rapier physics.

There is no backend, database, authentication or paid API. The site builds to static files.

## Getting started

Requires Node.js 26 and npm.

```sh
git clone https://github.com/AadityaBhure/Project-Realms.git
cd Project-Realms
npm install
npm run dev
```

The development server prints its address, usually <http://localhost:5173>.

| Command             | What it does                             |
| ------------------- | ---------------------------------------- |
| `npm run dev`       | Start the development server             |
| `npm run typecheck` | Run the TypeScript checks                |
| `npm run lint`      | Run ESLint                               |
| `npm run build`     | Type-check and build into `dist/`        |
| `npm run preview`   | Serve the production build locally       |
| `npm run ship-check` | Fresh install, lint and build, before every push |

## Project structure

```text
public/            favicon, social preview, robots.txt, font licence
src/
  components/      header, footer, exhibition hall (shader and renderer)
  pages/           Home
  styles/          global tokens and homepage styles
  App.tsx
  main.tsx
index.html         metadata
adrift/            Realm 001, Adrift
  main.ts          puts everything together and makes each picture
  boat/            the yacht: her model, how she moves and what can be used on her
  sea/  sky/       waves, foam and wake; sun, moon, stars and clouds
  stars/           the measured night sky, and the telescope to look at it with
  weather/  magic/ rain, fog, lightning and gulls; nights with northern lights
  hands/           what someone on board can pick up and do
  music/  fishing/  pastimes/  overboard/
  finds/           islands, lighthouses, dolphins and letters in bottles
  boats/           other boats and their crews, with the Blender scripts that make them
  sound/           engines, water and everything that is struck, all made as it plays
  picture/         from light to screen, and the graphics levels
  visit/           how someone arrives, a short introduction, and the journey kept for next time
  world/  page/    the world settings; the page, its panel and its keys
CLAUDE.md          persistent project context
```

## Roadmap

- **Phase 00 (done):** identity, placeholder homepage, repository and deployment setup.
- **Open:** Realm 001, Adrift.
- **Later:** Realm 000, the gallery, as the navigable homepage, and realms 002 to 006, one at a time, each loaded only when visited.

The roadmap has no dates and may change.

## Contributing

Issues and pull requests are welcome.

1. Open an issue first for anything larger than a small fix, so the direction can be agreed.
2. Branch from `main`.
3. Run `npm run lint` and `npm run build` before opening the pull request.
4. Only add assets that are original or whose licence permits redistribution, and record them in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Contributions are accepted under the MIT License.

## Credits and licence

Designed and built by Aaditya Bhure.

Source code is licensed under the [MIT License](LICENSE). Copyright (c) 2026 Aaditya Bhure (Vogelkop27).

Third-party software and fonts keep their own licences and are **not** covered by this project's MIT licence. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

# REALMS — Interactive Realities

An open-source collection of photorealistic, real-time 3D simulations and interactive environments that run directly in the browser.

**Website:** <https://realms.vogelkop27.com> (live once the deployment and domain are connected)
**Author:** Aaditya Bhure · a [Vogelkop27](https://github.com/AadityaBhure) project

## Vision

REALMS explores physics, nature, engineering, procedural generation, computer graphics and immersive cinematic experiences. The future homepage is a fully interactive, photorealistic architectural exhibition gallery, with a portal to each simulated environment. The gallery itself is Realm 000.

## Current status: Phase 00, initialisation

### Implemented

- A full-viewport placeholder homepage: a lit doorway standing in a dark exhibition hall.
- The hall is drawn by one dependency-free WebGL2 fragment shader, with floor light and a reflection derived from the doorway's geometry.
- Slow atmospheric drift, a breathing doorway light, subtle cursor parallax and film grain.
- Reduced-motion support: a single still frame and no animation.
- A CSS-only doorway when WebGL2 or GPU acceleration is unavailable.
- Responsive layout, social metadata, favicon and preview image.

### Planned

None of the following exists yet.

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

Under consideration for later phases, and not installed: Three.js, WebGPU, custom shader pipelines, Rapier physics, the Web Audio API and Blender-authored GLB assets.

There is no backend, database, authentication or paid API. The site builds to static files.

## Getting started

Requires Node.js 20.19+, 22.13+ or 24+, and npm.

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
CLAUDE.md          persistent project context
```

## Roadmap

- **Phase 00 (current):** identity, placeholder homepage, repository and deployment setup.
- **Next:** Realm 000, the gallery, as the navigable homepage.
- **Later:** Realms 001 to 006, one at a time, each loaded only when visited.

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

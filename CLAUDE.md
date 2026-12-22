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

## Current phase: 00, initialisation

A lightweight placeholder homepage that establishes the visual identity. **Do not build the simulations or the interactive gallery, and do not add dependencies for them, until the owner starts that phase.**

## Technology stack

Vite, React, TypeScript (strict), plain CSS, npm, ESLint (flat config), static output. One shader in raw WebGL2. No backend, database, authentication or paid APIs.

Later phases may bring Three.js, WebGPU/WebGL2, custom shaders, Rapier, Web Audio and Blender GLB assets.

TypeScript is held at 6.0 because `typescript-eslint` does not yet support 7.

## Commands

- `npm run dev` — development server
- `npm run typecheck` — `tsc -b`
- `npm run lint` — ESLint
- `npm run build` — type-check, then build to `dist/`
- `npm run preview` — serve `dist/`

Run lint and build before committing.

## Git workflow

- Commit and push only when the owner asks.
- Work goes straight to `main`, with no feature branches or pull requests unless asked. Every push to `main` is a production release, so run lint and build first.
- The owner's GitHub username is `AadityaBhure`; the commit identity is set in this repository's local Git config.
- Never force push.

## Architecture conventions

- `src/pages/` holds screens, `src/components/` their parts, `src/styles/` the CSS. There is no router yet; add one only when a second page exists.
- Keep React for structure. Rendering loops live in plain TypeScript modules (`hallRenderer.ts`) that take DOM elements and return a cleanup function, never in React state.
- CSS owns layout. The renderer reads the doorway's position from `.hall__doorway`, so `--threshold` and `--door-height` in `home.css` are the only places to move it.
- `exhibitionHall.glsl.ts` works in metres with analytic intersections; no textures or meshes.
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

000 The Gallery · 001 Adrift (ocean) · 002 Above (aviation) · 003 Monsoon (weather) · 004 Perigee (orbit) · 005 Beacon (lighthouse) · 006 Ignition (engine). Plans only; none is built.

## Assets and licensing

Use original or appropriately licensed assets, and record third-party ones in `THIRD_PARTY_NOTICES.md`. They are not covered by the project's MIT licence. `public/og-image.png` is a 1200×630 render of the homepage scene; redo it if the scene changes noticeably.

Never commit secrets or environment files.

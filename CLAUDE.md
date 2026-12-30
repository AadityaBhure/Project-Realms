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

The homepage is still the placeholder of phase 00. **Do not build other realms or the interactive gallery, and do not add dependencies for them, until the owner starts that phase.**

A calm place to be: a true-to-size wooden yacht of your own on an endless sea, to walk on, use and sail. PC and laptop come first; do not cut visual quality or mechanics to suit phones, but weak laptop graphics matter. Six steps, each started only when the owner says so:

1. **Move** the finished boat from Labs unchanged (done 30 December 2026).
2. **Tidy and speed up:** merge the layers that grew test by test into one program, with graphics levels. It must look the same.
3. **Make sailing count:** sky and weather belong to places. Today only the wind moves the clouds, not the boat.
4. **Things to find** at sea.
5. **The visit:** arrival, introduction, the boat and the journey kept for next time.
6. **Release:** real laptops, other browsers, then the link on the homepage.

## Adrift

- `adrift/index.html` is its page, at `/adrift/`. It has `noindex` and no link from the homepage until step 6.
- `adrift/main.ts` puts it together. No React there, and nothing is shared with `src/`.
- The folders under `adrift/` keep the layout of Labs (`aboard`, `fluid-dynamics`, `sky`, `sound`, `visuals`), so that each file can be compared with its original until step 2. How they work together, and what to test after changing them, is in the `CLAUDE.md` of [Project-Labs](https://github.com/AadityaBhure/Project-Labs).
- The boat's Blender scripts are still only in Labs, in `aboard/the-boat/blender/`. Never change `boat-*.bin` by hand.
- Labs and Adrift are separate copies. Experiments happen in Labs; do not change that repository from here.
- Mute automated browsers on this page.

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

000 The Gallery · 001 Adrift (ocean) · 002 Above (aviation) · 003 Monsoon (weather) · 004 Perigee (orbit) · 005 Beacon (lighthouse) · 006 Ignition (engine). Only Adrift has been started.

## Assets and licensing

Use original or appropriately licensed assets, and record third-party ones in `THIRD_PARTY_NOTICES.md`. They are not covered by the project's MIT licence. `public/og-image.png` is a 1200×630 render of the homepage scene; redo it if the scene changes noticeably.

Never commit secrets or environment files.

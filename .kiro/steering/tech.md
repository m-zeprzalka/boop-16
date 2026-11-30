---
inclusion: always
---

# Tech

## Stack
- Vite, TypeScript (strict), Phaser 3.90.0 (pinned exact version, no `^` or `~`), Vitest, fast-check.
- Hosting: GitHub Pages (static, HTTPS). Vite base path `"/kiroween-2026/"` (the repo name).
- Multi-page build: `index.html` (the console), `debug.html` and every `apps/<id>/index.html`, found by `vite.pages.ts`.
- Installable web app that works offline after the first load (spec `pwa-offline`). The Vite plugin in `skeleton/pwa/` (build time, Node, no dependency) does four things:
  - adds the install head tags to every page,
  - writes `manifest.webmanifest` and the icons (drawn in code, PNG made with `node:zlib`, no image file in the repo) at the base root,
  - writes `sw.js`, which precaches every built file in a cache versioned by a hash of the build,
  - serves the manifest and icons from memory in dev.
- Every page calls `registerServiceWorker()` from the public API. It registers the worker in production builds only (`import.meta.env.PROD`), so dev and tests never run one. The worker answers from the cache first. A page request ignores the query string, so a settings link opens offline. A new deploy takes over at once (`skipWaiting`, `clients.claim`).

## Architecture
```
signal source -> adapter -> signal engine (therapist filters) -> events: press / release / hold -> game
```
- Games only know three events: press, release, hold. Every signal source works in every game. A new game never knows where the signal comes from.
- Phaser only draws and animates. It never reads input for games.
- The signal engine is pure TypeScript: no DOM, no Phaser, so it can be property-tested.
- Each game has a pure logic module (no Phaser, no DOM), driven only by signal events and elapsed time.
- The Phaser scene only renders the logic state.
- Tests never import Phaser.

## Signal sources
- press (must have): any keyboard key, a tap or click anywhere, or an assistive switch that acts as a key.
- sound (must have): microphone level above a calibrated gate, with hysteresis. Audio is never recorded or sent.
- motion (should have): phone tilt angle from a start position, using the gravity vector.
- blow and "sss"/"shh" sounds (only if time allows): later adapters on the same engine.
- Adapters are thin wrappers. They only turn a source into an on/off timeline for the engine.

## Therapist filters (all adjustable)
- acceptance delay: 0-2000 ms. The signal must stay on this long before it counts.
- ignore-repeat window: 0-3000 ms. New presses are ignored for this time after a press.
- hold threshold: 300-5000 ms. How long an on-signal must last to count as a hold.

## Audio
- Sound effects and music are synthesized with Web Audio. No audio files.
- Output limiter on all sound.
- In sound mode: no background music. The microphone is ignored while the app plays its own sound, plus 150 ms.

## Microphone
- `getUserMedia` with `echoCancellation`, `noiseSuppression` and `autoGainControl` all set to false.
- Needs HTTPS.

## Motion
- DeviceMotion with the gravity vector.
- On iOS, ask for permission from a user gesture.

## Hard rules
- No accounts. No data leaves the device. Audio is never recorded. No LLM or AI at runtime.
- No secrets in the repo. MIT license.
- Every library is listed in README.
- The `.kiro` folder is never git-ignored.
- Original art and sound only. No third-party trademarks, characters or music.
- Nothing flashes more than 3 times per second.

## Properties proven with tests
1. An on-signal shorter than the acceptance delay never produces a press.
2. Two presses are never closer than the ignore-repeat window.
3. The same on/off timeline gives the same events through every adapter.
4. Silence below the gate never produces an event.
5. Every game can be completed with one signal, for any filter settings in the allowed ranges.
6. Progress never goes down. The repetition count in the summary equals the number of accepted signals: accepted presses, or accepted holds in a hold game, or catches in a timing game (a press outside the window is a try).
7. The motion adapter counts one repetition for one pass over the target angle and back.
8. Every cartridge on the shelf can be chosen with one signal at any scanning speed. Every valid `cartridge.json` appears on the shelf.

---
inclusion: always
---

# Tech

## Stack
- Vite, TypeScript (strict), Phaser 3.90.0 (pinned exact version, no `^` or `~`), Vitest, fast-check.
- MediaPipe Tasks Vision 0.10.35 (`@mediapipe/tasks-vision`, pinned exact; the 1.x releases log usage to a Google endpoint) and the float16 Face Landmarker model (`skeleton/face/face_landmarker.task`, pinned by its SHA-256): the face source only, on the device, loaded lazily (see "Camera and the face model").
- Hosting: GitHub Pages (static, HTTPS), Vite base path `"/kiroween-2026/"` (the repo name); or Vercel at the domain root (`vercel.json` builds with `BASE_PATH=/`; a build with `VERCEL` set also uses `/`).
- Multi-page build: `index.html` (the console), `debug.html` and every `apps/<id>/index.html`, found by `vite.pages.ts`.
- Installable web app that works offline after the first load (spec `pwa-offline`). The Vite plugin in `skeleton/pwa/` (build time, Node, no dependency) does four things:
  - adds the install head tags to every page,
  - writes `manifest.webmanifest` and the icons (drawn in code, PNG made with `node:zlib`, no image file in the repo) at the base root,
  - writes `sw.js`, which precaches every built file in a cache versioned by a hash of the build, except the face model's files under `face/`, which it keeps in a runtime cache on their first use,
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
- motion (should have): phone tilt angle from a start position, using the gravity vector. Offered as a way to play only when it is turned on in the Advanced settings (`motion=1`) and the device has a touch screen and a motion sensor.
- face: a face gesture seen by the front camera, for a child who can neither tap nor speak: the mouth opening (`jawOpen`, default) or the eyes opening wide (the mean of `eyeWideLeft` and `eyeWideRight`; `gesture=eyes`), with a face sensitivity (`fsens=0..100`, default 50). Offered wherever there is a camera. The pure face gate (`face-gate.ts`) smooths the score, applies hysteresis, a short hold (150 ms mouth, 200 ms eyes) so a natural movement does not count, a release time (100 ms, 250 ms) so a blink or a missed frame does not break a hold, and is never on without a face. At the start of a face game nothing counts until a 3-second countdown (3, 2, 1 on the camera picture) with the face in view is over; after that a face must settle (600 ms seen steadily, again after 500 ms away or without frames) and a hold needs three frames, because a face's first readings jump. A model that fails on the GPU on the frames moves to the CPU once (`face-fallback.ts`), and the device remembers it (`skeleton-key.face-cpu`).
- blow: withdrawn on 2026-11-30 (blowing hard can make a child dizzy). An old `src=blow` link opens with the voice. `blow-detector.ts` stays as a documented, unused module with its tests; nothing wires it to a source.
- Which source listens: only a game listens to the chosen way to play (`activeSignalSource` in `control-choice.ts`); on the games list and on "How do you want to play?" only a tap or a key is a signal. The microphone, the motion sensor and the camera start from the click that chooses them and stop when the game ends. With motion or the face, a tap or a key still counts too.
- "sss"/"shh" sounds: a possible later adapter on the same engine.
- Adapters are thin wrappers. They only turn a source into an on/off timeline for the engine.

## Therapist filters (all adjustable)
- acceptance delay: 0-2000 ms. The signal must stay on this long before it counts.
- ignore-repeat window: 0-3000 ms. New presses are ignored for this time after a press.
- hold threshold: 300-5000 ms. How long an on-signal must last to count as a hold.

## Audio
- Sound effects and music are synthesized with Web Audio. No audio files.
- Output limiter on all sound.
- With the voice: no background music. While the app plays its own sound, plus 150 ms, the voice gate is raised (`duckedGate`: at least 2.5 times the gate and at least 0.06 above it), so the app's music does not count but a child speaking over it does (the Music Box).
- Soft by design: one voice peaks at a gain of 0.065 at full volume, no square or saw waves, default volume 50.
- Reading the instructions aloud: the browser's own `speechSynthesis`, only on a click on the read-aloud key, with a voice of the console language (`en` or `pl`) that runs on the device (`localService`, so the sentence never leaves it and it works offline); with the voice as the signal, the engine is muted while the app speaks (`read-aloud.ts`, `boot.ts`).

## Device and input safety
- In a game Space is always a signal (assistive switches send it), never a console-button action; Enter is the keyboard's menu key.
- While a menu is shown (the games list, "How do you want to play?", the completion choice, the summary) the arrow keys and Tab move between buttons and never count as a signal. With scanning off, Space on the focused way-to-play button chooses it (it was focused because it is the way played last).
- Nothing starts on its own: with one-switch scanning off (the default) no highlight moves by itself and no signal chooses in a menu; the settings panel never opens by itself.
- The Screen Wake Lock keeps the screen on while the console is open; touch guards stop the long-press menu, selection and double-tap zoom outside the therapist panel.
- With the motion source, each game start makes the phone's position the rest position (`motion-rest.ts`).

## Microphone
- `getUserMedia` with `echoCancellation` on (it takes the app's own sound out of the microphone) and `noiseSuppression` and `autoGainControl` off.
- The default gate before calibration is 0.05 (margin 0.018): a little over a quiet room.
- Needs HTTPS.

## Motion
- DeviceMotion with the gravity vector.
- On iOS, ask for permission from a user gesture.

## Camera and the face model
- `getUserMedia` for the front camera only (`facingMode: user`, about 640x480, no audio), from the click that chose Face; the camera stops when the game ends. Needs HTTPS.
- MediaPipe Face Landmarker in VIDEO mode with blendshapes, one face, GPU delegate with a CPU fallback, at most one detection every 50 ms. Frames go from the video element into the model in memory: never stored, recorded or sent.
- Self-hosted: the WebAssembly runtime (with and without SIMD) and the model are served from `<base>face/` by `skeleton/face/vite-plugin.ts` (dev: from the package and `skeleton/face/`; build: unhashed assets); the library and `face-landmarker.ts` are one lazy chunk under `face/`, imported only by boot's `import('./face-landmarker')`. No CDN.
- The service worker never precaches `face/` (about 15 MB); it keeps those files in a runtime cache on first use, so only a child who plays with the face downloads them, and the face then works offline.
- While playing, a small mirrored camera picture on the art grid and a meter of the gesture stand in the instruction region next to the read-aloud key, never on the game, and never making the TV smaller (`art/face-preview-layout.ts`, `face-preview.ts`): in the compact strip under the TV at its right end with an upright meter, exactly as tall as the strip; in a column beside the TV at its bottom. In the compact hints the instructions say "Move into the camera view" until a face is found; on a desktop the preview has its own status line. Reading the instructions aloud mutes only the voice: the camera cannot hear it. A failure (no camera, denied, no API, the model) shows a short notice, falls back to tapping and puts the reason and the steps in the settings (`camera-help.ts`).

## Hard rules
- No accounts. No data leaves the device. Audio and camera pictures are never recorded, stored or sent. No LLM and no cloud AI at runtime: the only machine-learning model is the on-device face model (MediaPipe Face Landmarker), served by the site and loaded only when a child plays with the face.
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
9. With one-switch scanning off no signal and no time picks a game or moves a highlight; the microphone and the motion sensor never listen on the games list.
10. The big-screen layout keeps the TV at 320 x 240, its keys apart and at least 44 CSS px, and the TV at least as large as in the whole-console layout.
11. The three console keys are one height, the three wall keys (day/night, language, sticker album) are one size, at least 44 CSS px and apart from every other key, and the zoom into the TV ends exactly on the big screen's TV, dimming once.
12. The game's instructions never lie on the TV picture, the strip under the TV stays compact, and every shipped sentence fits its region with its icon and the read-aloud key at 16 CSS px or more (20 where the region is not compact).
13. While the app plays its own sound the voice must be at least 2.5 times the gate and 0.06 above it to count.
14. The face adapter counts one repetition for one face gesture made and relaxed, and gives the same engine events as the press adapter for the same timeline.
15. With no face found the face signal is never on; it turns on only after the hold time over the on line and off only after the release time.
16. The face preview never lies on the TV picture, its keys or a cartridge, and the instruction sentence still fits beside it.
17. The face model's files are never precached, and the library has no usage logging or other sender.
18. A finished game adds exactly one new sticker to the album until it is full; the album never holds an animal twice and reads back what it wrote; its pages show every animal once.
19. An animal on a plate keeps the plate's size, lands wholly on it, and step i shows animal (i - 1) mod 24 in both languages.

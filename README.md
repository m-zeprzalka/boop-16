# BOOP-16

**One boop. Every game.**

[Wersja polska](README.pl.md)

![BOOP-16: a cozy pixel-art room with a TV showing six games, a 16-bit console with big End and settings keys, and a shelf of cartridges](docs/images/boop-16-console.png)

Children with disabilities are mostly left out of games. Most games need two fast hands. Many children in therapy can make one movement, one sound, or only move their mouth.

**BOOP-16** is a retro game console in the browser where every game is played with **one signal**. The therapist picks the signal that fits the child: one tap or one key, a sound, a phone movement, or opening the mouth.

- **Play it:** https://boop-16.vercel.app/ (in the browser on a computer, tablet or phone; nothing to install)
- **Video:** https://youtu.be/yuscpShbJCQ
- **Guide for therapists and parents** (EN and PL): https://boop-16.vercel.app/guide.html
- **Signal test page:** https://boop-16.vercel.app/debug.html

*Developed as "Skeleton Key", released as BOOP-16.* A "boop" is a light tap: the one signal a child plays every game with. It hides the ghost's "boo", and 16 stands for the 16-bit console. The working name stays in `.kiro/`, which records the work as it happened.

## Who it is for

- **Children with cerebral palsy and weak hands:** one tap or one key, a fun way to practise hand and eye–hand work.
- **Children who cannot use their hands well:** play with their voice.
- **Children who cannot make sounds easily:** play by opening their mouth (on-device camera, nothing recorded).

**Therapy at home.** The therapist sets the game in the center and sends one link. At home the child keeps practising with the same settings, like other kids play games.

**Hand and speech exercises.** The games support hand therapy and speech therapy exercises set by a therapist: one movement at the right moment, a long hold, and letters, numbers or animals to say out loud. Not a medical device.

In Poland I found very few games made for these children.

## What it does

BOOP-16 is a friendly retro game console with six small Halloween games. Every game is played with **one on/off signal**: a tap (any key, a tap on the screen, or an assistive switch that acts as a key), the child's voice, a face gesture seen by the front camera (the mouth opening, or the eyes opening wide: for a child who can neither tap nor speak), or, on a phone or a tablet, a movement of the phone. You choose the way to play on the TV at the start of every game. A therapist can fine-tune the timing and the number of repetitions, then send the parent a link, so the child can play the same exercise at home.

## What the therapists said

The therapists who tried BOOP-16 were very happy with it as a way to support therapy and to keep working with children at home. They want to keep developing the app, because they see a lot of potential in it. What they valued most: every game can be matched to what each child can do. And new games can always be added; the only limit is our imagination.

## Why Skeleton Crew

I submit to **Skeleton Crew**. The retro console and the friendly Halloween style are design choices that make the template easy to understand for children, parents and therapists.

| Layer | What it is | Role |
| --- | --- | --- |
| **Template (Skeleton Crew)** | The console in `skeleton/`; every game is a cartridge in `apps/` | **The core of the entry** |
| Retro | A 16-bit console, cartridges, the insert animation, a CRT TV | A design choice: an easy picture of "one console, many games" |
| Halloween | Friendly ghosts, pumpkins, candles | A design choice: fun without fear ("scare me, then make it easy") |

The console is the template. Every game is a cartridge in its own folder. A new folder with a `cartridge.json` appears on the shelf by itself. The console, the signal engine, the settings panel and the shared art live in `skeleton/`; the six games in `apps/` import only from `skeleton/src/index.ts` and never from each other. See [How the template works](#how-the-template-works) and [Add a new cartridge](#add-a-new-cartridge).

## Try it

**Live:** https://boop-16.vercel.app/

Nothing starts on its own. Every step is a click or a tap:

1. **Choose a game** on the TV (or click a cartridge on the shelf). The cartridge slides into the console and the view zooms into the TV.
2. **How do you want to play?** Tap **Tap** (tap the screen or press any key), **Voice** (make a sound; the browser asks for the microphone now, and only now) or, where there is a camera, **Face** (open the mouth; the browser asks for the camera now, and only now). With the face, a small mirrored camera picture with a meter of the gesture stands with the instructions, next to their speaker key, never on the game.
3. **Read the instructions under the TV** (a small strip on a phone or tablet held upright, a tablet and a computer; a column beside the TV on a phone held sideways; the plaque by the shelf when the big screen is off). They tell you what to do, for example "Tap to make the ghost hop!", and never cover the game, which stays the biggest thing on the screen. The first time, a calm animated icon shows the way for the first few repetitions; then the same sentence stays, quieter. Tap the **speaker key** on the instructions to hear them read aloud, with the device's own voice in the console's language (with the voice as the way to play, it also says the letter or word to say, "Say: A!"). It reads only when you tap it, and the microphone never takes its words for the child's voice.
4. **End** (the orange key; a little house on the big-screen strip) stops the game and shows the summary, with **Play again** and **Back to the games**.
5. **Finish a game and get a sticker.** Every finished game gives a cute animal sticker (24 to collect). The **sticker book** key on the wall opens the album on the TV: the stickers you have, with their names, and the silhouettes of the ones still to come.

- On the wall: a **sun/moon switch** for the day or night look of the console and every game, a small **EN/PL** key, and the **sticker book** that opens the sticker album. The console starts in English; Polish comes only from that key, the settings or a link with `lang=pl` (the browser's language is not used).
- On the TV and the shelf the games stand in one order: Candle Keeper, Pumpkin Catch, Ghost Hop, Ghost Glide, Magic Pot, Music Box. After a game (on the completion screen or the summary) a click on another cartridge starts it straight away: the one in the console goes back to the shelf.
- The **gear** key opens the settings: language, day or night, volume, high contrast and "Reset to default settings". A number changes only with big **−** and **+** buttons (no sliders, so a finger scrolling the panel never changes anything), and every change shows **Undo** for a few seconds. Everything else waits in a folded **Advanced settings (for therapists)** section: microphone calibration and sensitivity, the timing filters, a test area, repetitions, letters, numbers or **animals** on the steps, the timing window, game speed, the music box song, **one-switch scanning** (a highlight moves by itself and one signal picks), **phone movement** (phones and tablets), the **face gesture** (mouth open or eyes wide) and its sensitivity, big screen, less movement, the sticker album (how many stickers, and "Clear the sticker album"), the link for the parent (also as a QR code to scan with the parent's phone) and the guide. With the defaults you never need them.
- Each game also runs on its own page, for example `apps/music-box/`.
- **Signal test page:** [`debug.html`](https://boop-16.vercel.app/debug.html) shows the live microphone level, the gate and every signal event (press, release, hold), so a therapist can check a child's tap, voice or switch before a game.

**Guide for therapists and parents** (one page, EN and PL): [`guide.html`](https://boop-16.vercel.app/guide.html).

**Install and offline.** BOOP-16 is an installable web app. Open it once while online, then choose "Install app" (Chrome, Edge, Android) or Share, then "Add to Home Screen" (Safari on iPhone and iPad). After that first visit the console, every game and the therapist's settings links work with no network. The app caches only its own files, and nothing is sent anywhere.

## Features

- **One signal, four bodies.** A key or switch, the voice, a face gesture and a tilt of the phone all become the same on/off timeline. One pure signal engine turns it into `press`, `release` and `hold`, so every game works with every source, and a game never knows where the signal came from.
- **The therapist's timing, in every game.** Acceptance delay (tremor, accidental touches), ignore-repeat window (double hits) and hold threshold are applied once, in the engine, before any game sees a signal.
- **One link instead of an account.** All settings travel in the URL. The therapist copies one link for the parent, or lets the parent scan it as a QR code; nothing is stored on a server, because there is none.
- **Play with the face** (for a child who can neither tap nor speak). Choose **Face** and the child opens the mouth (or, in the Advanced settings, opens the eyes wide): the front camera and a small face model running on the device turn that into the same one signal, so all six games work with it. A small mirrored camera picture with a meter stands with the instructions (they say "Move into the camera view" until the face is in view); the gesture must be held a moment, so talking or a glance does not count, and with no face nothing counts. Nothing leaves the device: the model comes from this site and is downloaded only the first time a child plays with the face.
- **A sticker album, and animals on the steps.** 24 cute animal stickers, drawn in code like everything else. A finished game earns a new one ("New sticker!"), and a sticker book on the wall opens the album on the TV; it is kept on this device only. A hidden option in the advanced settings puts the same animals on the game plates instead of letters (Ghost Hop's clouds, Candle Keeper's signs, Ghost Glide's lanterns, Magic Pot's cards); with the voice, the Music Box and Pumpkin Catch cards then show an animal to name. Letters stay the default.
- **Playable with one signal, proven.** Property-based and invariant tests find every cartridge on disk and prove that it can be finished with one signal for any filter settings, that progress never goes down and that the summary counts every accepted signal.
- **Made for the child who plays it.** In a game, Space from an assistive switch is always a signal, never a menu action; the screen never sleeps during a game; long touches open no menus; the game zooms to fill the screen on phones and tablets; a day and a night look; high contrast; reduced motion; soft, quiet sounds; defaults that suit small children (a voice close to the device counts, quiet talk across the room does not; a short hold, a small tilt, the alphabet on the steps); no losing and no flashing.
- **A template.** A new folder in `apps/` with a `cartridge.json` is a new cartridge on the shelf. The `new-cartridge` Kiro skill writes the spec and the files.

### Changed after testing with children and a therapist

- **Simple and fool-proof** (after a therapist tried it). Nothing moves, starts or listens until you click: the highlight no longer walks over the cartridges, a stray signal never starts a game, the microphone is on only during a game played with the voice, and the settings never open by themselves. The TV shows the games with their names, the way to play is chosen at the start of every game, every game tells the child what to do, EJECT is now **End**, and the settings show five things, with the rest folded away for therapists. One-switch scanning is still there, as an Advanced option. Blowing was withdrawn as a signal: a child blowing hard into the microphone can get dizzy.
- **Clearer while playing** (after the first tests with children). The game's instructions moved off the TV picture, beside it or above it, so they never hide the game. The settings change only with big − and + buttons, with Undo after every change. A child can speak over the Music Box: the microphone runs with echo cancellation, and while the console plays its own sound the voice must be clearly louder than the gate instead of being ignored. Softer sounds, a slightly higher voice gate against room noise, a click on another cartridge after a game starts it, English by default, the games in a fixed order and a clear microphone icon for the voice.
- **The game first** (after trying it on phones). On a phone or a tablet held upright, and on a 4:3 tablet, the instructions are now a small strip under the TV in plain body text with a small icon, so the game is the biggest thing on the screen; on a phone held sideways they are a compact column, and on a computer they are the same small strip under the TV. A **speaker key** on the instructions reads them aloud with the browser's own voice (English or Polish, a voice on the device only), only when tapped; while it speaks, the microphone does not count it. The link for the parent also shows as a **QR code** in the settings.
- **A voice close to the device** (after testing in a therapy room). A therapist's quiet voice across the room moved the ghost, so the default voice gate is now about 7 dB higher: a normal voice close to the device counts, quiet talk across the room does not. For a very quiet child, **Microphone sensitivity** in the Advanced settings brings the lower level back. While the console plays its own music, the voice must now be only a little louder than usual (1.5 times the gate), so a child can say the letters over the Music Box instead of waiting for each phrase to end.

## The games

| Cartridge | What the child does | Therapy goal | Best signals |
| --- | --- | --- | --- |
| **Ghost Hop** | Every signal makes the friendly ghost hop onto the next big pumpkin, which lights up. Big letters (the whole alphabet by default) or numbers appear on clouds the moment it lands. You cannot lose. | Cause and effect | press, sound |
| **Candle Keeper** | Hold the signal (a short 0.3 s by default): the glow ring over the ghost's head fills and the next lantern lights at once, with a big letter on its tag; then the ghost floats on. Stopping early is a rest, not a failure. | Long holds | sound, press |
| **Music Box** | Every repetition turns the key of a haunted music box one notch and plays the next phrase of a lullaby: nine traditional tunes, one chosen in the panel or a new one each game. Quick repetitions all count at once; at most one phrase waits. With the voice, a big card shows the letter to say. | Counting repetitions | motion, press |
| **Pumpkin Catch** | Give the signal when the big rolling pumpkin is over the trapdoor above the basket, and it drops in. The trapdoor is the window (its width follows the Timing window setting) and the roll follows the Game speed. The pumpkin lights up over the trapdoor and hops at a signal anywhere else; after misses the trapdoor widens and the pumpkin waits. With the voice, a card shows the letter to say. | Timing | press |
| **Ghost Glide** | While the signal is on, the ghost rises gently; when it is off, it drifts down like a feather. Lift it into the glow of the paper lanterns that float in at three heights. A missed lantern comes back and waits; landing is a rest. With the voice each lantern shows a letter to say. | Holding and timing | press, sound |
| **Magic Pot** | The ghost wishes for an ingredient (a big picture in a thought bubble). A light moves from cubby to cubby; a signal while the wanted one is lit drops it into the cauldron. A wrong one wiggles and stays; after misses the light waits on the wanted one. The finale: a rainbow and a witch's hat. | Choosing (by scanning, the single-switch skill behind communication aids) | press, sound, motion |

Each session ends with a summary: repetitions, session time and the longest hold.

## How the template works

```
signal source -> adapter -> signal engine (therapist filters) -> press / release / hold -> game
```

- **Adapters** (`skeleton/src/adapters/`) turn a source into an on/off timeline: the press adapter (keys, pointer, touch), the sound adapter (microphone level over a calibrated gate, with hysteresis), the motion adapter (the phone's tilt from a start position, from the gravity vector, with hysteresis) and the face adapter (a face gesture from the front camera: the on-device face model's `jawOpen` or `eyeWide` score, smoothed, with hysteresis, a short hold so a natural movement does not count, a calm moment first (after the face is found, a gesture counts only once the reading has been calm for 0.8 s, so a camera still setting its light never makes a move; the hints say "Get ready…" meanwhile), and never on without a face; a model that fails on the graphics chip moves to the processor; the pure rules are in `face-gate.ts`).
- **The signal engine** (`skeleton/src/engine/`) is pure TypeScript with no DOM and no clock: it applies the acceptance delay, the ignore-repeat window and the hold threshold, and emits only `press`, `release` and `hold`. So every source works in every game, and a game never knows where the signal came from.
- **The console** (`skeleton/src/console/`) finds the cartridges, shows them on the TV and the shelf, plays the insert animation, asks how to play, runs the game on the TV screen with its instructions under or beside it (never on the game; a speaker key reads them aloud), and shows the settings and the summary. The microphone, the motion sensor and the camera listen only during a game. All settings travel in the URL.
- **A game** is a cartridge: `cartridge.json` (id, titles and therapy goal in EN and PL, best signals, label colours and art, `howTo`: one short sentence for tapping and one for the voice, for the instructions, and an optional `order`, the game's place on the games list), `logic.ts` (pure: `create`, `update(state, events, elapsedMs)`, `progress`, `isComplete`; optionally `sayPrompt`, the letter or word the game shows the child to say, which the speaker key reads after the instructions), `scene.ts` (a Phaser scene that only draws the state and never reads input), `index.html` and `main.ts`. Apps import only from `skeleton/src/index.ts` and never from each other.

### Add a new cartridge

1. Create `apps/<id>/` with `cartridge.json`, `logic.ts`, `scene.ts`, `index.html` and `main.ts` (copy `index.html` and `main.ts` from another app and change the id).
2. Implement the contract in `skeleton/src/cartridge.ts`. Keep `logic.ts` pure and driven only by `press`, `release`, `hold` and elapsed time.
3. Run the tests: the invariant suite in `tests/invariants/` finds the new cartridge by itself and proves it can be completed with one signal for any filter settings.

The cartridge appears on the shelf with no change to the console code. In Kiro, the `new-cartridge` skill (`.kiro/skills/new-cartridge/SKILL.md`) runs these steps with a design-first spec.

## Run and test locally

```
npm install
npm run dev          # http://localhost:5173/
```

```
npm run typecheck    # TypeScript, strict
npm test             # every test: unit, property-based (fast-check) and invariant
npm run test:skeleton    # unit and property tests
npm run test:invariants  # every cartridge is playable with one signal
npm run build        # static build in dist/
```

Hosting: the live app runs on Vercel at the domain root, https://boop-16.vercel.app (`vercel.json` builds with `BASE_PATH=/`). Any static host works; for a host that serves the site from a sub-folder, build with that folder, for example `BASE_PATH=/boop-16/ npm run build` for GitHub Pages.

The microphone, the camera and the motion sensor need HTTPS (or localhost). Phone movement is offered on phones and tablets once it is turned on in the Advanced settings; on iPhone it asks for permission when you tap **Move**. **Face** is offered wherever the browser sees a camera. The face model's files (about 15 MB: the MediaPipe WebAssembly runtime and `skeleton/face/face_landmarker.task`) are served by the site itself from `face/` and downloaded only the first time a child plays with the face; the offline cache keeps them from then on, and nobody else ever downloads them.

## Privacy

No accounts. Nothing is recorded or sent. Everything runs on your device.

The microphone gives only a level, which is never stored, and it is on only during a game played with the voice. The camera is on only during a game played with the face: its picture goes into a face model that runs on this device (MediaPipe Face Landmarker, in the browser), which gives back only a few numbers (how far the mouth or the eyes are open); no picture is ever stored, recorded or sent, and the model's files come from this site, not from a cloud service. The last settings, which games already showed their first-time instructions, the sticker album (which animal stickers were earned), and, if this device's graphics chip could not run the face model, a note to run it on the processor are kept in this browser's local storage, on this device only. Reading the instructions aloud uses only a voice that runs on the device (the browser's speech synthesis), so the sentence never leaves it. There is no LLM and no cloud AI at runtime; the only machine-learning model is that small on-device face model, and only when the child plays with the face.

## Not a medical device

Not a medical device. It supports exercises set by a therapist.

## What's next

I built a console and six cartridges in nine days with Kiro. With longer tests with children and therapists, the same template can grow into a library of games for different needs.

## Libraries

| Library | Use | License |
| --- | --- | --- |
| [Phaser](https://phaser.io) 3.90.0 | Drawing and animation | MIT |
| [Vite](https://vite.dev) | Dev server and build | MIT |
| [TypeScript](https://www.typescriptlang.org) | Language | Apache-2.0 |
| [Vitest](https://vitest.dev) | Test runner | MIT |
| [fast-check](https://fast-check.dev) | Property-based tests | MIT |
| @types/node | Node types for the tests | MIT |
| [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js) (`@mediapipe/tasks-vision`) 0.10.35 | The face model's runtime (WebAssembly), on the device, loaded only for the face; this version has no usage logging | Apache-2.0 |
| [MediaPipe Face Landmarker model](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) (`face_landmarker.task`, float16, version 1) | Face blendshapes (`jawOpen`, `eyeWide`) for the Face way to play; kept in `skeleton/face/` | Apache-2.0 |

All art is drawn in code as pixel arrays (the app icons too: they are rendered at build time) and all sound is synthesized in Web Audio: no image or audio files, no third-party characters or music. The lullabies are traditional public-domain tunes in my own arrangement.

The QR code of the parent link comes from my own small encoder (`skeleton/src/console/qr-code.ts`, checked against the standard's test vectors), and reading aloud uses the browser's built-in speech synthesis: no library for either.

The type is my own too: **BOOP Pixel**, a proportional pixel font with a regular and a bold cut (Polish letters included), drawn as pixel data in `skeleton/src/console/art/font.ts`. The canvas draws its pixels; the build turns the same pixels into two small TrueType files for the settings panel and the guide, so every word in the app, on the TV and in the DOM, is set in one face. No font files from elsewhere.

## Disclosure

BOOP-16 (working name "Skeleton Key") was built for Kiroween 2026, starting on 2026-11-25, with **Kiro in collaboration with Claude Opus 5.5** (Anthropic).

- **Kiro** (CLI) did the larger part of the initial work and gave the project its spec-driven backbone: the specs, steering, hooks, custom agents, the `new-cartridge` skill and the MCP setup in `.kiro/`, and the first versions of the signal engine, the console, the therapist panel, the design system and the first games. The specs `signal-engine`, `console-shell`, `therapist-panel`, `retro-redesign`, `ghost-hop` and `candle-keeper` were made in Kiro. See `KIRO_USAGE.md`.
- **Claude Opus 5.5** built on that work, following Kiro's specs and steering. From 2026-11-28, when my Kiro credits ran out, it did the refinements, fixes and later features: the remaining spec tasks, the later requirements, and the specs for the later features in the same `.kiro/specs` format, with pixel art, tests, reviews and English editing, keeping to the checks the Kiro hooks run (typecheck, tests, invariants).
- All art is drawn in code and all sound is synthesized in Web Audio: no third-party characters, music or images. The libraries are listed above. No AI runs inside the app except an on-device face model, used only when a child plays with the face; nothing leaves the device.

## License

MIT. See `LICENSE`.

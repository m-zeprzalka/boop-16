# Skeleton Key

**"One signal opens every game."**

[Wersja polska](README.pl.md)

Skeleton Key is a friendly retro game console in the browser, with small Halloween games for children with motor or speech difficulties. Every game is played with **one on/off signal**, and the therapist chooses what that signal is: a button press (any key, a tap, or an assistive switch that acts as a key), the child's voice, or a movement of the phone. The therapist also sets the timing filters and the number of repetitions, then sends the parent a link, so the child can play the same exercise at home. It supports exercises set by a therapist.

It is also a template: the console, the signal engine, the therapist panel and the shared art live in `skeleton/`, and every game is a separate app in `apps/`. A new folder with a valid `cartridge.json` appears on the shelf by itself.

## Try it

**Live:** https://m-zeprzalka.github.io/kiroween-2026/

Press any key, or allow the microphone and make a sound.

- Pick a cartridge on the shelf: the highlight moves by itself, and one signal picks the highlighted cartridge. A click, a tap or the arrow keys and Enter also work.
- The small hatch on the right side of the console opens the **therapist panel**: signal source (button press, sound, phone movement), sound calibration, the three timing filters, repetition target, timing window, scanning speed, language (EN/PL), high contrast, reduced motion, volume, and "Copy link for parent".
- **EJECT** shows the session summary and puts the cartridge back on the shelf.
- Each game also runs on its own page, for example `apps/music-box/`.
- `debug.html` shows the live microphone level, the gate and every signal event.

## The games

| Cartridge | What the child does | Therapy goal | Best signals |
| --- | --- | --- | --- |
| **Ghost Hop** | Every signal makes the friendly ghost hop to the next gravestone and light a pumpkin. You cannot lose. | Cause and effect | press, sound |
| **Candle Keeper** | Hold the signal: the glow ring round the ghost's candle fills, and when it is full the ghost floats on and lights the next lantern. Stopping early is a rest, not a failure. | Holding a signal | sound, press |
| **Music Box** | Every repetition turns the key of a haunted music box one notch and plays the next phrase of a lullaby (Twinkle Twinkle Little Star, Brahms' Lullaby, "Aaa, kotki dwa"). Quick repetitions are queued, never lost. | Counting repetitions | motion, press |
| **Pumpkin Catch** | Give the signal when the rolling pumpkin passes the basket, and it drops in. Wide, adjustable window; a miss just rolls round again, and the window grows after misses. | Timing | press |

Each session ends with a summary: repetitions, active time and the longest hold.

## How the template works

```
signal source -> adapter -> signal engine (therapist filters) -> press / release / hold -> game
```

- **Adapters** (`skeleton/src/adapters/`) turn a source into an on/off timeline: the press adapter (keys, pointer, touch), the sound adapter (microphone level over a calibrated gate, with hysteresis) and the motion adapter (the phone's tilt from a start position, from the gravity vector, with hysteresis).
- **The signal engine** (`skeleton/src/engine/`) is pure TypeScript with no DOM and no clock: it applies the acceptance delay, the ignore-repeat window and the hold threshold, and emits only `press`, `release` and `hold`. So every source works in every game, and a game never knows where the signal came from.
- **The console** (`skeleton/src/console/`) finds the cartridges, scans the shelf, plays the insert animation, runs the game on the TV screen, and shows the therapist panel and the summary. All settings travel in the URL.
- **A game** is a cartridge: `cartridge.json` (id, titles and therapy goal in EN and PL, best signals, label colours and art), `logic.ts` (pure: `create`, `update(state, events, elapsedMs)`, `progress`, `isComplete`), `scene.ts` (a Phaser scene that only draws the state and never reads input), `index.html` and `main.ts`. Apps import only from `skeleton/src/index.ts` and never from each other.

### Add a new cartridge

1. Create `apps/<id>/` with `cartridge.json`, `logic.ts`, `scene.ts`, `index.html` and `main.ts` (copy `index.html` and `main.ts` from another app and change the id).
2. Implement the contract in `skeleton/src/cartridge.ts`. Keep `logic.ts` pure and driven only by `press`, `release`, `hold` and elapsed time.
3. Run the tests: the invariant suite in `tests/invariants/` finds the new cartridge by itself and proves it can be completed with one signal for any filter settings.

The cartridge appears on the shelf with no change to the console code. In Kiro, the `new-cartridge` skill (`.kiro/skills/new-cartridge/SKILL.md`) runs these steps with a design-first spec.

## Run and test locally

```
npm install
npm run dev          # http://localhost:5173/kiroween-2026/
```

```
npm run typecheck    # TypeScript, strict
npm test             # every test: unit, property-based (fast-check) and invariant
npm run test:skeleton    # unit and property tests
npm run test:invariants  # every cartridge is playable with one signal
npm run build        # static build for GitHub Pages in dist/
```

The microphone and the motion sensor need HTTPS (or localhost). On iPhone, the motion source asks for permission when the therapist taps "Enable motion".

## Privacy

No accounts. Nothing is recorded or sent. Everything runs on your device.

The microphone gives only a level, which is never stored. The last settings are kept in this browser's local storage, on this device only. There is no AI or LLM at runtime.

## Not a medical device

Not a medical device. It supports exercises set by a therapist.

## Therapist feedback

<!-- To be filled in. -->

## Libraries

| Library | Use | License |
| --- | --- | --- |
| [Phaser](https://phaser.io) 3.90.0 | Drawing and animation | MIT |
| [Vite](https://vite.dev) | Dev server and build | MIT |
| [TypeScript](https://www.typescriptlang.org) | Language | Apache-2.0 |
| [Vitest](https://vitest.dev) | Test runner | MIT |
| [fast-check](https://fast-check.dev) | Property-based tests | MIT |
| @types/node | Node types for the tests | MIT |

All art is drawn in code as pixel arrays and all sound is synthesized in Web Audio: no image or audio files, no third-party characters or music. The three lullabies are traditional public-domain tunes in our own arrangement.

## Disclosure

<!-- To be filled in. -->

## License

MIT. See `LICENSE`.

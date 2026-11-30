# Design Document

## Overview

GHOST HOP turns `apps/ghost-hop/` from the placeholder step-counter into the first real game of Skeleton Key. The friendly ghost floats through a cosy autumn night; every accepted press hops it onto the next big pumpkin with a soft boing and a star puff, and that pumpkin lights up; reaching the last pumpkin plays a short happy celebration and a music-box jingle, then the console shows the session summary. The child cannot lose. A therapist option reveals a number or a letter on a small cloud over each step the ghost reaches.

The work splits into five layers, each honouring the project's hard rules (pure logic, Phaser only draws, one on/off signal, no data leaves the device, nothing flashes more than 3×/s):

1. **A new shared game-art module `skeleton/src/art/`** — pure, Phaser-free, DOM-free, exported through `skeleton/src/index.ts`. It holds the 32-colour `GAME_PALETTE` (the 16 console tokens plus four 4-tone material ramps), the 32×32 `HD_GHOST` frame tables, the autumn-night tiles and particle frames, and the pure geometry helpers `rowLayout`, `cameraOffset` and `revealAt`. CANDLE KEEPER will later reuse the ghost and tiles from here without importing another app (structure rule: apps never import each other).
2. **Pure game logic `apps/ghost-hop/logic.ts`** — a small state machine driven only by `press`/`release`/`hold` events and elapsed time: position along the row, hop clock, idle clock, celebration clock, ready flag, and a step-reveal kind fixed at creation. Plus pure `hopPath` and `soundCues` helpers.
3. **Render-only scene `apps/ghost-hop/scene.ts`** — layered parallax, the HD ghost, lit pumpkins, star puffs, the scrolling view offset, the step reveals, the celebration and the sound. It reads the logic state and the live view settings each frame and reads no input.
4. **Two small contract extensions** — an optional `isReadyForSummary(state)` on `GameLogic` (so the summary waits for the celebration), and a `getViewSettings()` argument on the `GameScene` constructor (so high contrast and reduced motion reach the game live). Both are additive; CANDLE KEEPER and MUSIC BOX keep building and running unchanged.
5. **Console plumbing** — the `stepReveal` setting threads through the settings codec, the therapist panel and i18n; the controller shows the completion view on *ready*, keeps stepping through the celebration, and counts a repetition only for a press that moved the ghost; the shared beep player gains a pitch glide and a one-report jingle phrase; the two steering files gain the game-palette and jingle rules.

This feature supports exercises set by a therapist. It is not a medical device.

Out of scope (unchanged here): the gameplay and art migration of CANDLE KEEPER and MUSIC BOX, spoken reveals, other reveal kinds, and the motion adapter.

### Research and key findings

Read of the real code the feature changes, with the facts that shaped the design:

- **Cartridge contract** (`skeleton/src/cartridge.ts`): `GameLogic<S>` = `create/update/progress/isComplete`; `GameSceneCtor<S>` = `new (args: { getState; soundVolume }) => Phaser.Scene`. Phaser is imported **as a type only** (`import type Phaser`), so the file stays runtime-Phaser-free (Req 12.5). Both extensions below keep that property.
- **Controller** (`skeleton/src/console/console-controller.ts`): `stepGame` opens the completion scanner the instant `isComplete` is true and counts every press via `updateSessionTracker`. Two precise edits give the new behaviour (ready-gated completion; moving-press-only count) without touching the signal gate, the scanner or the shell flow. While the panel is open `frame()` returns early, so **the celebration clock already pauses** (Req 10.5) — no change needed there.
- **Phaser host** (`skeleton/src/console/phaser-host.ts`): `mountGame` constructs the scene with `{ getState, soundVolume }`; `setViewSettings` already tracks `highContrast`. It sets the game camera to the layout's 320×240 `tvScreen` at zoom = prescale and `cam.setBounds(0,0,320,240)` — so the scene must scroll with **its own offset inside 320×240** and must not touch the camera (Req 6.9, 8 of the glossary). The host loads only through boot's dynamic `import('./phaser-host')`, keeping `index.ts`/`boot.ts` static-Phaser-free (public-api invariant).
- **Frame timing**: `onFrame → controller.frame(deltaMs, performance.now())`. Phaser's `TimeStep` smooths and clamps delta (`smoothStep`, `_min = 1000/minFps`), so a slow headless frame can report a large delta; the logic therefore treats `elapsedMs` as authoritative and never assumes 60 fps. At ≥30 fps a frame is ≤33 ms, within the 100 ms feedback budget (Req 3.3, 6 of the decisions).
- **Beep player** (`skeleton/src/console/beep.ts`): one shared player, one limiter, `onSound(interval)` drives the mic mute. `beep` takes `{frequency, durationMs, type}` and peak gain 0.25. The glide and the jingle extend this without a second `AudioContext` (Req 15.1–15.3).
- **Settings codec** (`skeleton/src/settings/console-settings.ts`): fixed parameter order, each non-default field written once, `v=1`; `decodeConsoleSettings` never throws and clamps. `stepReveal` slots in after `sens`, written only when not `none`, defaulted to `none` on any missing/invalid value — so pre-feature `v=1` links decode to `none` (Req 8.1–8.4).
- **Panel** (`therapist-panel-view.ts`): `buildChoice<F>` already renders radio groups for `signalSource`/`language`; a third choice group for `stepReveal` reuses it. `panel-reducer.ts` validates fields by set membership; `stepReveal` joins a string-field set. `settings-sync.ts#diffSettings` gains a `stepReveal` flag.
- **Font** (`skeleton/src/console/art/font.ts`): `kiro8` covers `A–Z a–z 0–9`, the Polish diacritic letters and `! % ( ) , - . / : ?` + apostrophe. The EN and PL reveal alphabets use only covered glyphs; `revealAt` returns only those characters (Req 7.12).
- **Phaser texture generation** (seen in the current `apps/ghost-hop/scene.ts`): `scene.textures.generate(key, { data, palette, pixelWidth })` reads exactly the `spriteTextureData` row-string + char→hex-colour shape, with single-char palette keys working at runtime. The game palette's `gameTextureData` helper mirrors `spriteTextureData` for the 32-colour sprites.
- **Playwright clock** (for the screenshot harness): `page.clock.install()` then `runFor(ms)` ticks `requestAnimationFrame`, `performance.now`, timers and `Date.now` deterministically, so the idle-wave and long-run-scroll shots are reached by advancing virtual time rather than sleeping 10 s — no debug URL parameter is added to production.

---

## Architecture

```mermaid
graph TD
    subgraph pure["pure: no Phaser, no DOM (tested with fast-check)"]
        ART["skeleton/src/art/*<br/>GAME_PALETTE, HD_GHOST, tiles,<br/>rowLayout, cameraOffset, revealAt"]
        LOGIC["apps/ghost-hop/logic.ts<br/>Ghost_Hop_State machine<br/>hopPath, soundCues"]
        CODEC["console-settings.ts (+ stepReveal)"]
        SYNC["settings-sync, panel-reducer (+ stepReveal)"]
        I18N["i18n.ts (+ reveal keys)"]
        CART["cartridge.ts<br/>+ isReadyForSummary?<br/>+ getViewSettings()"]
    end
    subgraph phaser["Phaser side (render only)"]
        SCENE["apps/ghost-hop/scene.ts<br/>parallax, ghost, pumpkins,<br/>reveals, celebration, sound"]
        HOST["phaser-host.ts<br/>passes getViewSettings into the ctor"]
    end
    subgraph orchestration["pure orchestration + DOM"]
        CTRL["console-controller.ts<br/>ready-gated completion,<br/>moving-press count"]
        BEEP["beep.ts<br/>pitch glide + jingle phrase"]
        PANEL["therapist-panel-view.ts<br/>stepReveal choice"]
    end

    ART --> LOGIC
    ART --> SCENE
    CART --> LOGIC
    CART --> SCENE
    LOGIC --> SCENE
    CODEC --> CTRL
    CTRL -->|getState| SCENE
    HOST -->|getViewSettings| SCENE
    BEEP --> SCENE
    CODEC --> PANEL
```

Boundaries preserved: `logic.ts` and `skeleton/src/art/` import no Phaser and no DOM; Phaser lives only in `scene.ts` and `skeleton/src/console/`; apps import only from `skeleton/src/index.ts` and their own folder; the console brand `KIRO-8` stays in `brand.ts`. The shared art module is a **new** peer of `skeleton/src/console/art/` (console art) — console art keeps its 16-colour palette, its sprites and the 16×16 `GHOST` for console screens (Req 16.12).

### What changes, and what must not

| File | Change | Interface preserved |
|---|---|---|
| `skeleton/src/art/*` | **New** pure modules: `game-palette.ts`, `ghost.ts`, `night-world.ts`, `scene-layout.ts`, `index.ts` | exported from `skeleton/src/index.ts` |
| `skeleton/src/cartridge.ts` | Add optional `isReadyForSummary(state)` to `GameLogic`; add `getViewSettings()` to the `GameScene` ctor args; add `stepReveal` to `GameSettings` | still `import type Phaser`; `getState` + `soundVolume` kept |
| `skeleton/src/console/console-controller.ts` | Completion opens on *ready* (falls back to `isComplete`); keep stepping while complete & not ready; count a tracker repetition only for a press received while `isComplete` is false | `ConsoleController`, `ControllerView`, `ControllerDeps` shapes unchanged |
| `skeleton/src/console/phaser-host.ts` | Track `reducedMotion`; pass `getViewSettings` into the scene ctor | `PhaserHost`, `MountOptions`, `createPhaserHost` signatures unchanged |
| `skeleton/src/console/beep.ts` | `BeepOptions.endFrequency` (pitch glide); `playPhrase(notes)` that reports one `SoundInterval` | `BeepPlayer` gains members; existing members unchanged |
| `skeleton/src/settings/console-settings.ts` | `stepReveal` field, `reveal` param after `sens`, default/invalid → `none`, `v=1` kept | `ConsoleSettings` gains a field |
| `skeleton/src/settings/settings-sync.ts`, `console/panel-reducer.ts` | `stepReveal` in the diff and the validated-field set | shapes unchanged |
| `skeleton/src/console/therapist-panel-view.ts` | A `stepReveal` choice (none / numbers / letters) + description | `TherapistPanelView` props unchanged |
| `skeleton/src/i18n/i18n.ts` | New reveal string keys in EN and PL | `t`, `STRING_KEYS` unchanged |
| `skeleton/src/console/art/sprites.ts` | Redraw the `ghost` cartridge spine (still 12×28, 16 console chars) | `SPRITES`, `labelArtSprite` shapes unchanged |
| `apps/ghost-hop/{logic,scene}.ts` | Replace the placeholder with the real game | `GameLogic` / `GameSceneCtor` contract |
| `apps/ghost-hop/cartridge.json`, `main.ts`, `index.html` | `labelColors` from console PALETTE hex; otherwise unchanged | id `ghost-hop`, standalone |
| `.kiro/steering/design-system.md`, `structure.md` | Game-palette, jingle/boing and `skeleton/src/art/` rules | front-matter fileMatch gains `skeleton/src/art/**` |
| `scripts/screenshots.mjs` | A ghost-hop scenario (states driven via the Playwright clock) | env-based, dev-only, not in build |

Not modified: the signal engine, the adapters, the shell flow, the scanner, the session tracker, the settings store/resolver, the discovery and manifest modules, and every console-shell / therapist-panel test that already passes. The placeholder-logic property test drops `ghost-hop` (it stays for the two apps that still ship the placeholder); a new ghost-hop property suite replaces its coverage.

---

## Components and Interfaces

### Cartridge contract (`skeleton/src/cartridge.ts`)

```typescript
export interface GameSettings {
  readonly repetitionTarget: number;
  readonly acceptanceDelayMs: number;
  readonly ignoreRepeatMs: number;
  readonly holdThresholdMs: number;
  readonly language: 'en' | 'pl';
  readonly stepReveal: StepReveal;        // NEW: 'none' | 'numbers' | 'letters'
}

export type StepReveal = 'none' | 'numbers' | 'letters';

export interface GameLogic<GameState> {
  create(settings: GameSettings): GameState;
  update(state: GameState, events: readonly SignalEvent[], elapsedMs: number): GameState;
  progress(state: GameState): number;      // 0..1
  isComplete(state: GameState): boolean;
  /** NEW (optional): true when the ending is finished and the summary may show. */
  isReadyForSummary?(state: GameState): boolean;
}

export interface GameSceneCtor<GameState> {
  new (args: {
    getState: () => GameState;
    soundVolume: number;                   // ConsoleSettings.volume / 100
    getViewSettings: () => ViewSettings;    // NEW: live high contrast / reduced motion
  }): Phaser.Scene;
}

export interface ViewSettings {
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
}
```

`isReadyForSummary` is optional, so a logic without it is read through `isComplete` (Req 10.3). `getViewSettings` is a function, read every frame, so a change applies on the next frame without restarting the run (Req 12.2, 12.3). `GameSettings.stepReveal` is a required field the controller fills from the current console settings (Req 8.8); the one-signal and placeholder test helpers that build a bare `GameSettings` add `stepReveal: 'none'`.

### Shared game-art module (`skeleton/src/art/`, pure)

`game-palette.ts`

```typescript
export type GameToken = PaletteToken      // the 16 console tokens
  | 'mossDeep' | 'mossShade' | 'mossMid' | 'mossLight'
  | 'stoneDeep' | 'stoneShade' | 'stoneMid' | 'stoneLight'
  | 'nightDeep' | 'nightShade' | 'nightMid' | 'nightLight'
  | 'warmDeep' | 'warmShade' | 'warmMid' | 'warmLight';

export const GAME_PALETTE: Readonly<Record<GameToken, string>>;     // 32 hex colours
export const GAME_HIGH_CONTRAST: Readonly<Record<GameToken, string>>; // each -> hcBg/hcInk/hcAccent/hcWarn
export const GAME_SPRITE_PALETTE: Readonly<Record<string, GameToken>>; // one char per colour
export const GAME_RAMPS: Readonly<Record<'moss'|'stone'|'nightSky'|'warmLight', readonly GameToken[]>>;

export function gameHexOf(token: GameToken, highContrast: boolean): string;
export function gameTextureData(sprite: Sprite, highContrast: boolean): TextureData; // mirrors spriteTextureData
```

The 16 console tokens re-use the console `PALETTE`, `HIGH_CONTRAST` and `SPRITE_PALETTE` char keys unchanged (Req 16.2–16.4); the 16 game tokens add four material ramps and 16 new sprite characters. Each game token maps to exactly one high-contrast colour (Req 16.3). `gameTextureData` returns the `{ data, palette }` shape Phaser's `textures.generate` accepts, so the scene makes one `generate` call per sprite and never writes a raw hex.

`ghost.ts`

```typescript
export type HdGhostAnim = 'idle' | 'hopUp' | 'hopAir' | 'land' | 'wave' | 'happyLoop' | 'carry';
export const HD_GHOST: Readonly<Record<HdGhostAnim, readonly Sprite[]>>; // 32x32 frames, 2..6 per anim
export const HD_GHOST_ANIMS: readonly AnimSpec[];  // one AnimSpec per animation (frame 0 = calm rest)
```

The HD ghost keeps the console ghost's look — round dome head, wide body, three scalloped hem bumps, two big `ink` eyes, one `pumpkin` cheek mark under the left eye, the ghost ramp `dusk → mint → cream`, no mouth, no teeth (Req 16.7). A small round hand nub appears only in `wave` and `carry` (Req 16.8). `idle`, `wave` and the star twinkle are looping `AnimSpec`s at ≤3 fps; `hopUp/hopAir/land/happyLoop` are one-shot pose sequences whose frames keep the same colours and never flash (Req 11 of the decisions, Req 16.6, 16.14).

`night-world.ts`

```typescript
export const NIGHT_WORLD = {
  skyBands, moon, clouds, farHills, cottage, nearHills, trees /* green, autumn */, pumpkinPatch, fence /* picket */,
  ground, groundFill, path, grassTufts, mushrooms, firefly,
  stump, stepUnlit, stepLit, stepGlow /* >=3 variants each */, pumpkinUnlit, pumpkinLit, pumpkinGlow,
  lightPool, glowPool, stepHalo, starParticle /* 4 frames */,
};
export function stepPumpkinSprite(variant: number, look: 'unlit' | 'lit' | 'glow', highContrast: boolean): Sprite;
export function stumpSprite(highContrast: boolean): Sprite;
export function revealCloud(text: string, step: 1 | 2): Sprite;
```

All autumn-night tiles follow the design rules: 1-px `ink` outline, moonlight from top-left, each material on its ramp, ordered (Bayer) dithering for the sky and glows, no gradient/alpha/blur/anti-aliasing (Req 17). There are no graves of any kind: the backdrop is a cosy autumn night (Req 17.5, 22.1); every pumpkin smiles with round or happy eyes and no sharp teeth (Req 17.6). The art is original and copies no existing game's character, sprite, tile or trademark (Req 17.7).

`scene-layout.ts` (pure geometry; importable without Phaser)

```typescript
export interface RowLayout {
  readonly startX: number;              // whole art px, centre of the Start_Stump
  readonly stepX: readonly number[];    // centre x of Step_Pumpkins 1..count
  readonly start: Rect;                 // the Start_Stump
  readonly steps: readonly Rect[];      // the Step_Pumpkins
  readonly reveals: readonly Rect[];    // the Reveal_Cloud slot over each step
  readonly ghostRest: readonly Rect[];
  readonly worldLeft: number;           // World_Bounds
  readonly worldRight: number;
}
export function rowLayout(stepCount: number): RowLayout;               // Req 6.1, 6.2
export function cameraOffset(layout: RowLayout, position: number): number; // Req 6.2–6.4 whole-px View_Offset
export const STEP_VARIANTS: number;                                    // >=3; variant = (index-1) % count (Req 2.4)
export function revealCloudWidth(text: string): number;               // Req 22.4: 30..44 px
export function revealAt(kind: StepReveal, language: 'en'|'pl', index: number): string; // Req 7.1–7.5, 7.12
export const EN_ALPHABET: readonly string[];   // 26
export const PL_ALPHABET: readonly string[];   // 32
```

`rowLayout` lays the Start_Stump at position 0 and `count` Step_Pumpkins to its right at a fixed spacing, all on whole art pixels, with the World_Bounds a fixed margin beyond the ends. When the world is ≤320 px wide the row is centred and `cameraOffset` returns 0 for every position (Req 6.2). Otherwise `cameraOffset` keeps the resting ghost and the next Step_Pumpkin (with its Reveal_Cloud) inside the 320-px view, clamped so the view never leaves the World_Bounds (Req 6.3, 6.4). `revealAt` returns the decimal digits of the index for `numbers`, the `((index-1) mod 26/32)`-th alphabet letter for `letters`, and `''` for `none` — only glyphs `kiro8` covers, and the same output for the same input (Req 7.2–7.5, 7.12). Reveal placement in `rowLayout` floats each Reveal_Cloud over its step, `cloudGap` above the resting ghost, and keeps the clouds from overlapping each other, the resting ghost, a step or the progress display (Req 7.10, 22.3).

`index.ts` of the module re-exports the above, and `skeleton/src/index.ts` re-exports the module (Req 16.1).

### Ghost Hop logic (`apps/ghost-hop/logic.ts`, pure)

```typescript
export interface GhostHopState {
  readonly steps: number;            // Step_Count, 1..100
  readonly position: number;         // 0..steps
  readonly hopClockMs: number;       // since the last moving press
  readonly idleMs: number;           // since the last moving press, or since create
  readonly idleWaveActive: boolean;  // reported each update (Req 5.2, 5.3)
  readonly complete: boolean;        // position === steps
  readonly celebrationMs: number;    // elapsed since completion (0 before)
  readonly readyForSummary: boolean;
  readonly reveal: StepReveal;       // fixed at create
  readonly language: 'en' | 'pl';    // fixed at create
}

export const HOP_MS = 350;
export const IDLE_WAIT_MS = 10_000;
export const WAVE_MS = 2_000;
export const CELEBRATION_MS = 3_000;
export const SCROLL_MS = 600;
export const STAR_PUFF_MS = 600;
export const HAPPY_LOOP_MS = 1_200;

export const logic: GameLogic<GhostHopState>;
export function hopPath(hopClockMs: number, fromX: number, toX: number): number; // Req 3.4, 3.8
export function soundCues(prev: GhostHopState, next: GhostHopState): { boing: boolean; jingle: boolean }; // Req 15.9, 15.10
```

`create` clamps `repetitionTarget` to the whole numbers 1..100, sets position/clocks to 0, `readyForSummary` false, and fixes `reveal`/`language` from the settings (Req 2.1, 2.2, 7.6). `update(state, events, elapsedMs)`:

- Drops `release` and `hold` events (only `press` matters), so `update(state, events, dt)` equals `update(state, pressesOnly, dt)` (Req 4.1, 4.2).
- For each `press` while `position < steps`, increments `position` by 1 and resets `hopClockMs`/`idleMs` to 0; several presses in one update each advance by one up to the count (Req 3.1, 3.2). The press that makes `position === gravestones` sets `complete` and `celebrationMs = 0` (Req 9.1).
- A `press` while already `complete` and not ready sets `readyForSummary = true` and leaves position, reached steps and reveal unchanged (Req 11.1, 11.2).
- Advances `hopClockMs`, `idleMs` and (while complete & not ready) `celebrationMs` by `elapsedMs`; when `celebrationMs` reaches `CELEBRATION_MS`, sets `readyForSummary = true` (Req 5.1, 9.2, 9.3). Once true, `readyForSummary` stays true (Req 10.9).
- Recomputes `idleWaveActive`: while `position < steps`, active when `idleMs >= IDLE_WAIT_MS` and `(idleMs - IDLE_WAIT_MS) mod IDLE_WAIT_MS < WAVE_MS`; always inactive at `position === steps` or during/after the celebration (Req 5.3, 5.4).
- Returns a new object and never mutates its input (Req 21.2).

`progress = position / steps`, clamped 0..1 and never decreasing (Req 21.9, 21.10). `isComplete = complete`. `isReadyForSummary = readyForSummary`; for every state where it is true, `isComplete` is also true (Req 10.7). `hopPath` eases horizontally from `fromX` to `toX` over `HOP_MS` with a monotonic non-decreasing x (Req 3.8). `soundCues` returns a boing exactly when `next.position > prev.position`, and a jingle exactly on the update where `celebrationMs` first crosses `HOP_MS` (so the final hop lands first), at most once per run (Req 15.9, 15.10).

### Ghost Hop scene (`apps/ghost-hop/scene.ts`, render only)

A `Phaser.Scene` built from `{ getState, soundVolume, getViewSettings }`. It generates its textures once from `gameTextureData` (separate normal and `:hc` keys), draws the parallax world, the ghost, the step pumpkins, the reveal clouds, the progress HUD, the celebration and the sound, and reads `getState()` and `getViewSettings()` every frame. It reads no keyboard, pointer, microphone or motion input (Req 20.6). It leaves the host camera (viewport, zoom, bounds) untouched and scrolls only its own `View_Offset` applied to its world layers (Req 6.9). Its camera background is a `GAME_PALETTE` colour (Req 2.6).

**The 320×240 scene, planned as a pixel artist (Moonlighter / Children of Morta polish):**

1. **Far sky** — ordered-dither bands of the night-sky ramp (`nightDeep` at the top down to `nightMid`), a field of 1-px `periwinkle`/`cream` stars with a few 2-px twinkle stars. Twinkle is a 2-frame change at ≤1 Hz (never a flash), ground-fraction 0 (does not scroll).
2. **The moon** — about 48–64 px, a `cream`/`gold` face with closed happy eyes and a blush, crater shading on the warm-light ramp, a steady dithered halo pool (off in high contrast). Parallax fraction ~0.1.
3. **Distant hills** — a cool bluish silhouette with a cosy cottage, its windows lit. Fraction ~0.2.
4. **Mid layer** — a whitewashed picket fence, round trees (green and autumn) and little pumpkin patches. Fraction ~0.5.
5. **Path layer (fraction 1)** — the Start_Stump, the big Step_Pumpkins (≥3 smiling variants), grass tufts, small mushrooms and slowly drifting fireflies; the lit steps' steady glow rings and warm dithered ground pools; the Reveal_Clouds over the reached steps; the resting/hopping ghost.
6. **Foreground grass** — darker blades on the moss ramp, slight extra parallax.

**Ghost ~32×32**, a 4–5 tone ramp, animation through careful frame design: idle float (gentle hem lift), anticipation squash into `hopUp`, stretched `hopAir`, `land` squash, `wave` (hand nub), `happyLoop` (loop-the-loop over ≤`HAPPY_LOOP_MS`, fully inside 320×240), `carry` frames reserved for Candle Keeper. The scene starts the hop and the boing on the first frame it renders after the logic's `position` grows (Req 3.3), eases along `hopPath`, lights the reached Step_Pumpkin on landing (Req 3.5), and shows a 4–8-particle star puff that ends within `STAR_PUFF_MS` (Req 3.6). A press mid-hop lights the Step_Pumpkin the running hop was heading to and starts the next hop from the ghost's current drawn position (Req 3.7).

**Step_Pumpkins** are unlit (a dark ember body, a dark carved face), lit (warm light shining through the carved face, a steady dithered glow ring and a ground pool) and — during/after the celebration — `Glow` (a brighter steady light switched on once, Req 20.2, 22.2). **Reveals** appear on a small `cream` Reveal_Cloud floating over the step, in `kiro8` at glyph scale ≥2 in `ink` (≥7:1) in normal mode and black on a white cloud in high contrast, in two steps (the empty cloud, then its text; no flash), kept shown until the run ends (Req 7.7–7.11, 22.3, 22.4). The **progress HUD** is a pumpkin icon with "reached / total" at glyph scale ≥2 plus the design-system pixel meter (Req 2.7).

**No graves (Requirement 22).** The first build of this game hopped along gravestones and carved the reveals into them. The project owner's feedback was clear ("graves are not for kids"), so the row and its world were redrawn: the steps are big smiling pumpkins that light up when the ghost lands on them (the reward), the reveals float on small clouds over the steps, the start is a tree stump, and the backdrop is a cosy autumn night (a cottage with lit windows, round trees, a picket fence, a pumpkin patch) under the same smiling moon. The logic, the timings, the camera and every one-signal guarantee are unchanged; only names and art moved: `Gravestone_Count` became `Step_Count` (`GhostHopState.steps`), `graveyard.ts` became `night-world.ts` (`NIGHT_WORLD`; every scene now reads it under that name), `engravedReveal` became `revealCloud`. Layout bands: clouds 101..129, resting ghost 132..164, step pumpkins 168..204 on the path; the ghost may fly in front of a cloud during a hop or the happy loop, never behind it.

**View offset**: each frame the scene asks `cameraOffset(layout, position)` for the target, moves toward it in whole pixels over ≤`SCROLL_MS` with no overshoot when reduced motion is off, and jumps in one frame when it is on (Req 6.5, 6.6). Each parallax layer moves by its own fixed fraction of the offset, rounded to whole pixels, ground and row at fraction 1, every layer covering the whole World_Bounds with no visible seam (Req 6.7, 6.8).

**Modes** (read live from `getViewSettings`): reduced motion draws the resting ghost with no idle float, shows each hop as a one-frame move or a ≤200 ms fade with no arc, moves no parallax/star/cloud except on an offset change, shows no star puff, but keeps the boing, pumpkin lighting, glow, reveals and jingle (Req 13). High contrast draws every sprite with the game palette's HC mapping, no light pool / dither / CRT-like effect, the unlit pumpkin face in `hcBg` and the lit/glowing face in `hcAccent`, reveals and count in `hcInk`/`hcAccent` on `hcBg` (Req 14).

**Sound**: every sound goes through `getSharedBeepPlayer()`, no `AudioContext` created (Req 15.1). `soundCues(prev, next)` decides the cues; a boing is a 100–160 ms triangle/sine starting at `440 + 40 × (position mod 8)` Hz with a pitch glide, peak gain ≤0.25 (Req 15.4); the jingle is an original music-box phrase of ≤8 notes and ≤2500 ms played once via `playPhrase`, which reports one sound interval so the mic mute covers the whole jingle +150 ms (Req 15.3, 15.5, 15.6). No background music in any mode; nothing plays at volume 0 (Req 15.7, 15.8).

### Console controller (`console-controller.ts`)

Two edits inside the existing module, no signature change:

```typescript
function readyForSummary(logic: GameLogic<unknown>, state: unknown): boolean {
  return logic.isReadyForSummary ? logic.isReadyForSummary(state) : logic.isComplete(state);
}

function stepGame(events, deltaMs) {
  const wasComplete = loaded.logic.isComplete(gameState);        // state that receives the events
  gameState = loaded.logic.update(gameState, events, deltaMs);
  // Count a repetition only for a press received while not complete (Req 11.3); keep release/hold + time (11.4).
  const counted = wasComplete ? events.filter((e) => e.type !== 'press') : events;
  tracker = updateSessionTracker(tracker, counted, deltaMs);
  if (completionScanner === null && readyForSummary(loaded.logic, gameState)) {
    completionScanner = createScanner();                          // show the completion view on ready (Req 10.2)
    shownChoice = undefined;
    syncChoice();
  }
}
```

While `isComplete` is true but not ready, `completionScanner` stays null, so `processGamePath` keeps stepping the game with each frame's elapsed time and events (Req 10.4) and the celebration advances. The panel-open early return in `frame()` already withholds elapsed time, pausing the celebration (Req 10.5). A press that flips ready is consumed by the game before the completion scanner exists, so it performs no choice (Req 11.5) and, since `isComplete` was already true, is not counted (Req 11.3). `eject` while `isComplete` already shows the summary with the target marked reached via the existing `targetReached = completionScanner !== null` — refined so it is also true when complete-but-not-yet-ready (Req 10.6): `targetReached = completionScanner !== null || (gameMounted && loaded?.logic.isComplete(gameState))`.

### Phaser host (`phaser-host.ts`)

Track `reducedMotion` beside `highContrast`, and pass a live `getViewSettings` into the scene constructor:

```typescript
let reducedMotion = options.props.settings.reducedMotion;
// in setViewSettings: if (partial.reducedMotion !== undefined) reducedMotion = partial.reducedMotion;
// in mountGame:
const instance = new Ctor({
  getState: mount.getState,
  soundVolume: mount.soundVolume,
  getViewSettings: () => ({ highContrast, reducedMotion }),
});
```

`boot.ts` already calls `host.setViewSettings({ highContrast, reducedMotion })` on any settings change, so the scene's next `getViewSettings()` returns the new values (Req 12.2). `MountOptions` is unchanged; the host reads its own mode state, so `mountGame`'s caller in `console-controller.ts`/`boot.ts` is untouched.

### Beep player (`beep.ts`)

```typescript
export interface BeepOptions {
  frequency?: number;
  endFrequency?: number;   // NEW: glide target; frequency glides to it over the beep (Req 15.2)
  durationMs?: number;
  type?: OscillatorType;
}
export interface BeepPlayer {
  beep(options?: BeepOptions): void;
  playPhrase(notes: readonly PhraseNote[]): void;   // NEW: schedules notes, reports ONE SoundInterval (Req 15.3)
  setVolume(volume: number): void;
  getVolume(): number;
  onSound(listener: SoundIntervalListener): () => void;
}
export interface PhraseNote { frequency: number; startMs: number; durationMs: number; type?: OscillatorType; }
```

`beep` glides the oscillator frequency with `setValueAtTime(frequency)` then `exponentialRampToValueAtTime(endFrequency)` across the beep ([MDN AudioParam.exponentialRampToValueAtTime](https://developer.mozilla.org/en-US/docs/Web/API/AudioParam/exponentialRampToValueAtTime); content rephrased for licensing). `playPhrase` schedules each note on the shared `AudioContext` clock relative to `t0`, keeps the per-note peak gain ≤0.25 before the one limiter, and fires `onSound` once with `{ startMs: now(), durationMs: lastNote.startMs + lastNote.durationMs }` so the console mutes the mic for the whole jingle +150 ms (Req 15.6). At volume 0 it schedules nothing.

### Settings, panel, i18n

- `console-settings.ts`: add `stepReveal: StepReveal` to `ConsoleSettings`, default `'none'` in `DEFAULT_CONSOLE_SETTINGS`; `clampConsoleSettings` coerces any non-`numbers`/`letters` value to `none`; `encodeConsoleSettings` pushes `reveal=<value>` **after `sens`**, only when not `none`; `decodeConsoleSettings` reads `reveal` as `none` when missing or not one of the three (Req 8.1–8.4). `v=1` is unchanged, so a pre-feature link decodes to `stepReveal: 'none'` with all else intact (Req 8.4).
- `settings-sync.ts#diffSettings`: add a `stepReveal` flag and include it in `any`. `panel-reducer.ts`: add `'stepReveal'` to a `STRING_FIELDS` set validated against `['none','numbers','letters']`.
- `console-controller.ts#toGameSettings`: pass `stepReveal: settings.stepReveal` into `GameSettings` (Req 8.8); the running state keeps its own kind (Req 8.10) because logic fixes it at `create`.
- `therapist-panel-view.ts`: a `buildChoice(displaySection /* or game */, 'stepReveal', 'control.stepReveal', 'control.stepReveal.desc', [none, numbers, letters])`. The control always shows; games that ignore reveals are unaffected (Req 8.9).
- `i18n.ts`: new keys `control.stepReveal`, `control.stepReveal.none`, `control.stepReveal.numbers`, `control.stepReveal.letters`, `control.stepReveal.desc`, all non-empty in EN and PL with identical placeholder names (none here) (Req 8.12).

### Cartridge label (`sprites.ts`)

Redraw `CART_GHOST` so the icon area (≥8×10 art px) shows the ghost above a gravestone as two separate `ink`-outlined shapes with both ghost eyes visible, still 12×28 and using only the 16 console sprite characters; the other spines and the default spine are unchanged (Req 18). `cartridge.json#labelColors` take hex values from the console PALETTE: `background` `#261b52` (indigoDeep), `accent` `#ff8f2e` (pumpkin), `text` `#fff3cf` (cream) (Req 1.3).

### Steering

- `design-system.md`: state that the console keeps its 16 colours while Game_Scenes and `skeleton/src/art/` may use the 32-colour game palette; list the 16 game tokens with hex and HC values; allow layered parallax, dithered light pools, small particles, the 32×32 HD ghost (2–6 frames/anim) and pose sequences; state that looping anims change ≤3×/s while a signal-started pose sequence may change faster because its frames keep the same colours and do not flash; allow one end-of-game jingle (≤8 notes, ≤2500 ms) and the boing (100–160 ms, pitch glide) beside the existing blip/chime rules; name `skeleton/src/art/` as the source of truth for game art and add `skeleton/src/art/**` to the fileMatch list (Req 19.1–19.5).
- `structure.md`: list `skeleton/src/art/` as the pure shared game-art module exported through `skeleton/src/index.ts`, keeping `skeleton/src/console/art/` for console art (Req 19.6).

---

## Data Models

### Ghost Hop state

`GhostHopState` (above) is the whole mutable model: a step count, an integer position, three millisecond clocks, two booleans and the fixed reveal kind and language. It changes only through `create`, signal events and elapsed time (Req 21.1), and `update` returns a fresh object (Req 21.2). `progress`, the reached-gravestone set (positions `1..position`), `isComplete` and `readyForSummary` are derived and monotonic (Req 21.8–21.10).

### Game palette

32 colours = the 16 console tokens + four 4-tone material ramps, each with a high-contrast mapping. Hex values chosen so all 32 are distinct and each ramp runs shadow → light; every colour is lighter than `ink`.

| Token | Hex | Role (material ramp) | High contrast |
|---|---|---|---|
| `mossDeep` | `#1c3438` | grass/foliage shadow | `hcBg` `#000000` |
| `mossShade` | `#2b5245` | grass mid-shadow | `hcBg` `#000000` |
| `mossMid` | `#4d7f4f` | grass body | `hcInk` `#ffffff` |
| `mossLight` | `#8fc27a` | grass highlight, tufts | `hcInk` `#ffffff` |
| `stoneDeep` | `#2f2f52` | stone shadow (path, lantern) | `hcBg` `#000000` |
| `stoneShade` | `#4f5482` | stone mid-shadow | `hcBg` `#000000` |
| `stoneMid` | `#7f86b3` | stone body, moonlit picket | `hcInk` `#ffffff` |
| `stoneLight` | `#b9bedb` | stone lit face, picket lit edge | `hcInk` `#ffffff` |
| `nightDeep` | `#151b40` | sky zenith | `hcBg` `#000000` |
| `nightShade` | `#172d55` | sky upper band | `hcBg` `#000000` |
| `nightMid` | `#22456f` | sky lower band | `hcBg` `#000000` |
| `nightLight` | `#3b6a8f` | horizon haze | `hcBg` `#000000` |
| `warmDeep` | `#6e6235` | warm pool shadow | `hcBg` `#000000` |
| `warmShade` | `#d4905c` | warm pool mid | `hcWarn` `#ff8f2e` |
| `warmMid` | `#ffb347` | lit-pumpkin glow | `hcAccent` `#ffff00` |
| `warmLight` | `#fff1a6` | glow highlight / moon core | `hcInk` `#ffffff` |

Rationale: moss is a cool green ramp for living foliage; stone is a blue-grey ramp whose lit faces read as `hcInk` white so the path edge and the picket fence stay a clear silhouette in high contrast (Req 14.5); the night-sky ramp is a deep blue field that collapses entirely to `hcBg` (the sky is background); the warm-light ramp carries the candle-warm pumpkin glow and moon core, mapping its brightest tone to `hcInk` and the pumpkin-glow tone to `hcAccent` so a lit pumpkin face is `hcAccent` in high contrast (Req 14.3). The 16 console tokens keep their hex, HC and sprite characters (Req 16.2–16.4). Sixteen new sprite characters (e.g. `f r n j` moss, `s t x y` stone, `z 1 2 3` sky, `4 5 6 7` warm) each map to exactly one game colour and never clash with the 16 console characters (Req 16.4, 16.13).

### Row and camera geometry

`rowLayout(count)` → integer x of the Start_Stump (position 0), Step_Pumpkins `1..count`, their Reveal_Clouds, and the World_Bounds; a pure function of the count, so the same count always yields the same row (Req 2.4, 6.1). `cameraOffset(layout, position)` → the whole-pixel View_Offset: 0 for a row that fits (Req 6.2), otherwise clamped inside the World_Bounds and framing the ghost + next Step_Pumpkin (Req 6.3, 6.4). Step variant = `(index - 1) mod STEP_VARIANTS` with `STEP_VARIANTS ≥ 3` (Req 2.4). `revealAt(kind, language, index)` returns the reveal text for index `1..100`, deterministic and glyph-covered (Req 7.1–7.5, 7.12).

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Each property is implemented by a single fast-check test (≥100 runs), tagged `// Feature: ghost-hop, Property N: <title>`. These cover the input-varying behaviour of the pure code (logic, geometry, reveal, codec, sound cues, palette and sprites) and the end-to-end counting through the real engine and controller with a fake clock. Appearance (parallax beauty, ghost cuteness, CRT readability) is not a numeric property and is covered by the visual verification plan.

### Property 1: Hop count equals the clamped press count

*For all* `GhostHopState` with `isComplete` false, any list of signal events and any elapsed time, the `position` after `update` equals `min(steps, positionBefore + numberOfPressEvents)`, and the state's `steps` equals `clamp(round(repetitionTarget), 1, 100)` at creation.

**Validates: Requirements 2.1, 2.2, 3.1, 3.2, 21.8**

### Property 2: Release and hold events change nothing

*For all* `GhostHopState`, all elapsed times and all lists made only of `release` and `hold` events, `update(state, events, elapsedMs)` equals `update(state, [], elapsedMs)`.

**Validates: Requirements 4.1, 4.2**

### Property 3: Update is pure (input state unchanged)

*For all* `GhostHopState`, event lists and elapsed times, `update` returns a new state and leaves its input state deeply unchanged.

**Validates: Requirements 21.1, 21.2**

### Property 4: Progress is the position fraction and never decreases

*For all* sequences of events and elapsed times from a created state, `progress(state)` equals `position / steps` within `[0, 1]`, and `position`, the reached-step set, `progress`, `isComplete` and `readyForSummary` never decrease across the sequence.

**Validates: Requirements 3.8, 3.9, 20.3, 21.9, 21.10**

### Property 5: Idle wave follows the idle clock

*For all* sequences of elapsed times and presses from a created state, `idleMs` increases by each update's elapsed time and resets to 0 on a moving press; while `position < steps` the wave is active exactly when `idleMs >= IDLE_WAIT_MS` and `(idleMs - IDLE_WAIT_MS) mod IDLE_WAIT_MS < WAVE_MS`, and it is inactive once `position === gravestones`; with no press the first update whose `idleMs` reaches `IDLE_WAIT_MS` is the first that reports the wave active.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.8**

### Property 6: hopPath advances monotonically

*For all* `fromX <= toX` and all non-decreasing sequences of `hopClockMs`, `hopPath` returns a horizontal position that is non-decreasing, equals `fromX` at clock 0 and `toX` at `hopClockMs >= HOP_MS`.

**Validates: Requirements 3.4, 3.8**

### Property 7: Completion and ready behave correctly

*For all* sequences of events and elapsed times: the press that makes `position === steps` sets `isComplete` true, `progress` 1 and `celebrationMs` 0; while complete and not ready `celebrationMs` grows by the elapsed time; `readyForSummary` becomes true when `celebrationMs` reaches `CELEBRATION_MS` or on any press received while complete and not ready, and once true it stays true and leaves `position`, the reached set and `reveal` unchanged; every state with `readyForSummary` true has `isComplete` true; and any complete state becomes ready within `CELEBRATION_MS` of further elapsed time with no new signal.

**Validates: Requirements 9.1, 9.2, 9.3, 10.7, 10.8, 10.9, 11.1, 11.2**

### Property 8: Reveal sequence is total, deterministic and glyph-covered

*For all* step-reveal kinds, both languages and all step indices `1..100`, `revealAt` returns the same output for the same input using only characters `kiro8` covers: `''` for `none`, the decimal digits of the index for `numbers`, `EN_ALPHABET[(index-1) mod 26]` for `letters`+`en`, and `PL_ALPHABET[(index-1) mod 32]` for `letters`+`pl`.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.12**

### Property 9: The reveal kind and language are fixed for the run

*For all* created states and all sequences of events and elapsed times (including presses while complete), the state's `reveal` and `language` equal the values given at `create`.

**Validates: Requirements 7.6, 8.10**

### Property 10: Reveals never overlap other row elements

*For all* step counts `1..100`, reveal kinds and languages, no Reveal_Cloud rectangle from `rowLayout` overlaps another cloud, the resting ghost, a step or the progress display, and every cloud floats over its own step just above the ghost resting there.

**Validates: Requirements 7.10**

### Property 11: Camera offset keeps the view in bounds and frames the next step

*For all* step counts `1..100` and positions `0..count`, `cameraOffset` returns a whole-pixel offset that keeps the 320-px view inside the World_Bounds; for a row whose world is ≤320 px wide it returns 0 for every position; and for every position below the count the resting ghost and the next gravestone with its pumpkin and reveal lie fully inside the 320-px view. `rowLayout` returns whole-pixel positions as a pure function of the count, and the gravestone variant equals `(index-1) mod GRAVESTONE_VARIANTS`.

**Validates: Requirements 2.4, 6.1, 6.2, 6.3, 6.4**

### Property 12: Settings round-trip and decode safely with stepReveal

*For all* valid `ConsoleSettings` with every `stepReveal` value, `decodeConsoleSettings(encodeConsoleSettings(s))` equals `s` (round trip) and `encodeConsoleSettings(decodeConsoleSettings(encodeConsoleSettings(s)))` equals `encodeConsoleSettings(s)` (idempotence); and *for all* query strings `decodeConsoleSettings` yields a `stepReveal` in `{none, numbers, letters}` without throwing.

**Validates: Requirements 8.2, 8.3, 8.5, 8.6, 8.7**

### Property 13: Sound cues mark hops and one jingle

*For all* sequences of `update` steps, `soundCues(prev, next)` returns a boing exactly for the updates where `next.position > prev.position`, and a jingle exactly on the one update where `celebrationMs` first reaches `HOP_MS` — at most one jingle per run.

**Validates: Requirements 15.3, 15.9, 15.10**

### Property 14: Game palette is well-formed

*For all* game tokens: the palette holds the 16 console tokens plus 16 game tokens in four named 4-tone ramps, all 32 colours distinct; each token maps to exactly one high-contrast colour and the 16 console tokens map as the console `HIGH_CONTRAST` does; each colour has one unique sprite character and the 16 console characters are unchanged.

**Validates: Requirements 16.2, 16.3, 16.4**

### Property 15: Game sprites and animations are well-formed

*For all* sprites of the shared art module every character is transparent or a game sprite character, all frames of one animation share width and height, every opaque pixel next to a transparent pixel is `ink` (one outline), and at least half of the opaque pixels inside the outline of every prop sprite map to a high-contrast colour other than `hcBg`; and *for all* animations in `HD_GHOST_ANIMS` there are 2–6 frames with frame 0 the calm resting look, and every looping animation passes `withinFlashLimit`.

**Validates: Requirements 14.5, 16.6, 16.10, 16.13, 16.14, 17.1, 20.1**

### Property 16: Every run completes and becomes ready on one signal

*For all* repetition targets `1..100` and all filter settings in the allowed ranges, the Ghost Hop logic driven by the real `SignalEngine` reports `isComplete` after exactly `repetitionTarget` accepted signals and reports `readyForSummary` within `CELEBRATION_MS` of further elapsed time with no new signal.

**Validates: Requirements 20.4, 10.8**

### Property 17: Summary repetitions equal the final position

*For all* raw on/off timelines and all filter settings in the allowed ranges, a Ghost Hop run driven through the `ConsoleController` with a fake clock ends with a `SessionSummary` repetition count equal to the number of presses that moved the ghost, which equals the final position.

**Validates: Requirements 11.3, 11.6, 21.11**

### Property 18: Phrase playback reports one covering interval

*For all* non-empty note lists, `playPhrase` reports exactly one `SoundInterval` whose start is the first note's start and whose duration covers through the last note's end.

**Validates: Requirements 15.3**

### Property 19: The edge framing and the clouds never cover the moon, the HUD, the row or the hop path

*For all* step counts `1..100` and every View_Offset the camera can show for that row (each camera target and every whole-pixel step between `0` and the farthest offset), no `EDGE_FRAMING` rect (branch, bush, lantern post) overlaps the moon disc from `moonDisc`, the progress display, any row element on screen (the Start_Stump, the Step_Pumpkins, the Reveal_Cloud slots, resting ghosts) or the ghost's flight band from `ghostFlightBand`; every framing rect lies inside the 320×240 view; the moon and its halo stay off the progress display; the moon never drifts right of its rest; and the clouds are drawn behind the moon's face (`SKY_DEPTH.clouds < SKY_DEPTH.moon`), so no cloud covers the disc.

**Validates: Requirements 2.1, 20.1**

### Property 20: Step pumpkins light up in colour only, and every reveal fits its cloud

*For all* Step_Pumpkin variants, looks (`unlit`, `lit`, `glow`) and both modes, the sprite keeps the same 44×36 silhouette (lighting up changes colours only); the unlit face is dark and the lit and glowing faces carry warm light (`hcAccent` in high contrast). *For all* reveals of step indices `1..100` in both kinds and languages, `revealCloud(text, 2)` is `revealCloudWidth(text)` × `REVEAL_CLOUD.height` (at most 44 px wide), every glyph pixel lies on the cloud at least one cloud pixel inside its outline (acute, dot and ogonek included), step 1 is the same cloud without its text, and the cloud maps to white and black only in high contrast.

**Validates: Requirements 22.2, 22.3, 22.4, 22.6**


### Property 21: The day look is a parallel palette and high contrast wins

*For all* game tokens, both values of High_Contrast_Mode and every theme (`night`, `day` or missing), `gameHexOf(token, highContrast, theme)` is the high-contrast colour whenever high contrast is on, else the day colour by day and the night colour otherwise (missing is night); `gameLook` gives `highContrast`, `day` or `night` in that order of precedence, each look has its own texture key suffix, and `lookTextureData` of any sprite keeps its rows and maps every character to its token's colour in that look.

**Validates: Requirements 23.1, 23.2**

### Property 22: Reveals are big and clear and keep their clouds apart

*For all* reveals of step indices `1..100` in both kinds and languages, `revealScaleOf(text)` is 4 (3 for "100"), `revealCloudWidth(text)` is at most `REVEAL_CLOUD.maxWidth` (60), and `maxWidth + 4` is at most the row spacing, so neighbouring clouds keep 4 px of sky; a letter's ink on its cloud is `tightTextWidth(letter, 4)` wide and 24 px tall (its capital), and an acute or a dot is lifted `REVEAL_MARK_LIFT` (2) px off the cap. `tests/unit/scene-layout.test.ts`, `tests/unit/night-world-tiles.test.ts`.

**Validates: Requirements 24.1, 24.2, 24.4**

---

## Error Handling

- **Theme change mid-run**: the scene turns `getViewSettings()` into a look (`gameLook`) every frame; a new look generates its textures on first use (`lookKeySuffix` keys) and swaps every object's texture, nothing else, so the run, the view and the sound go on (Req 23.4).
- **Out-of-range or non-finite repetition target**: `create` rounds and clamps to `1..100`; a `NaN`/`Infinity` target becomes 1. The run is always completable.
- **Invalid `stepReveal` in a link**: `clampConsoleSettings` and `decodeConsoleSettings` coerce any value other than `numbers`/`letters` to `none`; decoding never throws for any query string (Req 8.3, 8.7). A pre-feature `v=1` link simply has no `reveal` param and decodes to `none` (Req 8.4).
- **Reveal index past the alphabet**: `letters` wraps with `(index-1) mod 26` (EN) or `mod 32` (PL), so indices up to 100 never fall off the alphabet and never request a missing glyph (Req 7.4, 7.5, 7.12).
- **Press during a running hop**: the scene reads the logic position (already advanced) and re-aims the hop from the ghost's current drawn x, lighting the pumpkin the previous hop was heading to; the logic simply advances the position, so no event is lost (Req 3.7).
- **Press during the celebration**: handled by the logic (sets ready, no position change) and by the controller (not counted, performs no completion choice); ejecting during the celebration shows the summary with the target reached (Req 10.6, 11.1, 11.2, 11.5).
- **A logic without `isReadyForSummary`**: the controller falls back to `isComplete`, so CANDLE KEEPER and MUSIC BOX keep the therapist-panel completion behaviour (Req 10.3).
- **Mode change mid-run**: `getViewSettings` is read each frame, so high-contrast / reduced-motion changes apply on the next frame without restarting the run or changing the state (Req 12.3).
- **Volume 0 or no `AudioContext`**: the shared beep player plays nothing at volume 0 and no-ops when the context cannot be created; the scene never creates its own context (Req 15.1, 15.8).
- **Texture already registered / play again**: the scene checks `textures.exists(key)` before generating, and rebuilds the row from the fresh state on a new `GhostHopState` (every pumpkin unlit, no reveal, no hop, no sound) (Req 2.8).
- **Degenerate `elapsedMs`** (0, negative, non-finite): the logic treats a non-positive or non-finite elapsed time as 0, so clocks never run backwards and `readyForSummary` stays monotonic.

---

## Testing Strategy

**Dual approach.** Property tests (fast-check, ≥100 runs each, Phaser-free) verify the universal behaviour above; unit tests pin concrete examples and edges; invariant tests guard the boundaries. No test imports Phaser (Req 21.4). Property-based testing fits here because the logic, geometry, reveal mapping, settings codec, sound cues and palette/sprite data are pure functions over large input spaces (numbers, event sequences, query strings, sprite grids) — exactly "for all inputs X, P(X) holds". Phaser rendering, DOM styling and the exact look are thin consumers of the tested layer and are verified visually, consistent with the existing specs.

### Property tests (`tests/property/`, fast-check)

- `ghost-hop-logic.property.test.ts` — Properties 1–7, 9, 13 (hop count, release/hold, purity, progress monotonicity, idle wave, hopPath, completion/ready, reveal-fixed, sound cues).
- `ghost-hop-reveal.property.test.ts` — Property 8 (reveal sequence), Property 10 (reveal placement) + Property 11 (row/camera) alongside, or a dedicated `ghost-hop-layout.property.test.ts` for 10–11.
- `console-settings.property.test.ts` — extend the existing file with Property 12 (round trip / idempotence / decode safety now including `stepReveal`).
- `ghost-hop-sound.property.test.ts` — Property 18 (phrase interval) with a fake `AudioContext` and clock.
- `ghost-hop-framing.property.test.ts` — Property 19 (edge framing and clouds keep clear of the moon, the HUD, the row and the hop path).
- `art-game-palette.property.test.ts` — Property 14 (palette structure).
- `art-game-sprites.property.test.ts` — Property 15 (sprite/animation well-formedness).
- `one-signal.test.ts` (invariants) — already drives every app's logic through the real engine; Properties 16 and 17 are added as a ghost-hop-specific property driving the `ConsoleController` with a fake clock and the real `SignalEngine`.

Each test is tagged `// Feature: ghost-hop, Property N: <text>` and references its design property. We use fast-check (already a dependency); property-based testing is not re-implemented.

### Unit tests (`tests/unit/`)

- `ghost-hop-logic.test.ts`: create defaults; a single press hops once; the completing press sets complete/progress 1; a press during the celebration sets ready without moving; reduced elapsed handling.
- `console-controller.test.ts` (extend): ready-gated completion view; fallback to `isComplete` when `isReadyForSummary` is absent; keeps stepping while complete-not-ready; panel-open pauses the celebration; eject while complete marks the target reached; a celebration-ending press is not counted and performs no choice.
- `console-settings.test.ts` (extend): `reveal` placed after `sens`, omitted when `none`, invalid → `none`, pre-feature link → `none`.
- `beep.test.ts` (new or extend): glide schedules start then end frequency; `playPhrase` reports one interval and plays nothing at volume 0.
- `i18n.test.ts` / existing i18n property: the new reveal keys exist in EN and PL (inherited parity/placeholder check) (Req 8.12).
- `sprites.test.ts` (extend): the `ghost` spine is 12×28, uses only the 16 console chars, shows two ghost eyes; other spines unchanged.
- `design-system-steering.test.ts` (extend): the fileMatch list now includes `skeleton/src/art/**`; every game-palette hex and HC value appears in the steering file (Req 19.7).

### Invariant tests (`tests/invariants/`)

- `art-boundary.test.ts` (extend): scan `skeleton/src/art/**` and `apps/ghost-hop/logic.ts` for Phaser imports and DOM use; keep the "KIRO-8 only in brand.ts" check (Req 21.5).
- `public-api.test.ts` (extend): `skeleton/src/index.ts` exports the shared art module (`GAME_PALETTE`, `HD_GHOST`, `rowLayout`, `cameraOffset`, `revealAt`, …) and still has no static Phaser import (Req 21.6).
- `one-signal.test.ts`, `storage-boundary.test.ts`, `screenshot-harness.test.ts`, `structure-privacy.test.ts`: keep passing unchanged — the game stores/sends no data, uses no AI, reads no input (Req 20.6, 20.8).
- `placeholder-logic.property.test.ts`: drop `ghost-hop` from its app list, leaving CANDLE KEEPER and MUSIC BOX (Req 21.7).

### Why these boundaries

The counting guarantee (summary = moving presses = final position) and the one-signal completion guarantee must hold for every timing and every filter setting, so they are driven through the real engine and controller as properties. The pixel-accurate appearance — do the moonlight ramps read, is the ghost cute, do reveals sit cleanly on the stones, does the celebration delight — is not expressible numerically and is covered below.

---

## Verification (visual)

Automated tests cannot judge beauty, so every visual task ends by looking at screenshots and fixing what looks wrong, using the existing dev-only harness `scripts/screenshots.mjs` (not shipped, not in the build, not a dependency). It reads the Chromium executable path from `SK_CHROMIUM_PATH` and the `playwright-core` module path from `SK_PLAYWRIGHT_CORE`, sets `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD`, writes PNGs to the git-ignored `.screenshots/` folder, and may copy selected shots into `docs/kiro-log/`.

**Ghost-hop scenario (added to the harness).** Reaching the idle wave (10 s) and a long scrolled row must be deterministic without slowing the run and **without any debug URL parameter in production**. The harness drives virtual time with the Playwright clock: `page.clock.install()` before load, then `page.clock.runFor(ms)` to advance `requestAnimationFrame`, `performance.now` and timers, so the logic's own elapsed time reaches the wave and the celebration on demand. The shots:

- **start** — the ghost resting on the Start_Stump, the full row ahead, all pumpkins unlit.
- **mid-hop** — captured a frame after a press, showing the arc, the lighting pumpkin and the star puff.
- **idle wave** — after `runFor(10_000)` with no press, the ghost waving (one static pose under reduced motion).
- **long row scrolled** — a high repetition target (e.g. 40) at a mid position, showing the scrolled parallax and the next pumpkin framed.
- **celebration** — all pumpkins glowing, the happy loop, captured during `CELEBRATION_MS`.
- **reveals** — `reveal=numbers` and `reveal=letters` in EN and PL, showing the digits/letters on their clouds (and the PL diacritic letters).
- **completion** and **summary** — the completion choices and the session summary.

Matrix: normal, high-contrast and reduced-motion modes, at least at **1280×630** and **390×844** (the harness defaults also cover 1280×720, 1920×1080 and 844×390). Each visual task reviews its slice and corrects contrast, alignment, silhouettes, the pixel grid, CRT readability and the reveal legibility before it is done; findings and before/after shots go in `docs/kiro-log/`.

---

## Dependencies

No new dependency. Phaser stays pinned at 3.90.0; Vite, TypeScript, Vitest and fast-check are already present and listed in the README. All art and sound remain original and generated in code (no image or audio files). The screenshot script reads a locally present `playwright-core` and a headless Chromium path from environment variables; it is a dev tool, not a project dependency, and adds nothing to `package.json` or the build.

## Preserved constraints

- One on/off signal does everything; the game sees only `press`/`release`/`hold` and never learns the source; every run completes with one signal for any filter settings in range.
- No losing, no penalty, no fail state; progress never goes down; the summary repetition count equals the accepted moving presses.
- Nothing changes brightness more than 3×/s (pumpkins, light pools, stars, glow, particles, twinkle, wave); the glow is a steady light switched on once; reduced motion removes arcs/particles/parallax but keeps the boing, lighting, glow, reveals and jingle; high contrast turns off light pools, dither and CRT-like effects.
- Original pixel art and synthesized sound only; a friendly Halloween autumn night; no graves, skulls, bones or crosses; no NES look, no Nintendo names or logos, no third-party trademarks, characters or music.
- All UI text flows through I18n in EN and PL; audio goes through one limiter and the mic is ignored during the app's own sound +150 ms with no background music; no accounts, no network for user data, no AI/LLM at runtime, no data leaves the device.
- Every public interface the console flow depends on keeps its shape; the engine, adapters, shell flow, scanner, session tracker, settings store/resolver and all existing tests are untouched (the placeholder property test only drops ghost-hop).

## Owner feedback: big letters, at once, the moon on top (Requirements 24-27)

- **Plates, not a zoom.** A camera zoom of 2 would show 160 x 120 art px: the ghost and the next step fit, but the moon, the HUD and most of the row leave the view, and any zoom below 2 scales the pixel art unevenly. Bigger plates keep the composition: `ROW_METRICS.revealScale` is 4, `revealScaleOf(text)` drops "100" to 3, `REVEAL_CLOUD` is 50 px tall (`bodyTop` 10, `glyphTop` 12, `margin` 7, `minWidth` 42, `maxWidth` 60), so the cloud band is y 79..129, 4 px under the moon's halo at its rest. `revealCloud(text, withText = true)` draws the cloud and its text in one sprite; `revealInk(text, scale)` lifts the mark row 2 px at scale 4 and draws the kiro8 acute as a slanted stroke (shared with CANDLE KEEPER's tags). The cloud's silhouette is a round-cornered body inset 2 px with round lumps: three or four puffs on top and one on each side.
- **At once.** `REVEAL_STEP_MS` and `RevealStep` are gone from the public API. The scene shows the cloud with its text in the render the hop lands, and lets it settle up 3 px over 200 ms (a move, never a brightness change; none under reduced motion).
- **Sky order.** `SKY_DEPTH` is clouds 2, halo 2.3, moon 3; the framing test checks clouds < halo < moon.

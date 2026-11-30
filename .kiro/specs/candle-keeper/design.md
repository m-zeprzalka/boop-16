# Design Document

## Overview

CANDLE KEEPER turns `apps/candle-keeper/` from the placeholder step-counter into game 2 of Skeleton Key: the holding game. The friendly ghost of GHOST HOP stands at the start of a windy path that rises through a cosy autumn night toward a little old house. While the child's signal is **on**, the ghost lifts its candle and shields the flame; the flame grows and a warm ring of light fills over its head. When the signal has stayed on for the **hold threshold** (a `hold` event from the signal engine), the ghost floats to the next lantern and lights it — one repetition. Letting go early is a **rest**, not a failure: the ghost lowers the candle, the ring waits and then drains, and the flame shrinks but never goes out. When the last lantern is lit, the house windows light up one by one, a warm jingle plays, and the console shows the session summary with the longest hold.

The work reuses everything GHOST HOP already built and adds only what a hold game needs. It splits into the same layers, each honouring the hard rules (pure logic, Phaser only draws, one on/off signal, audio never recorded, nothing flashes more than 3×/s, no data leaves the device):

1. **Shared game-art additions in `skeleton/src/art/`** (pure, Phaser-free, DOM-free, exported through `skeleton/src/index.ts`): the `Candle_Keeper_Tiles` (path lanterns, the old house, wind leaves, grass sway, the candle flame in four sizes, the glow-ring segments, a lantern progress icon), two new `HD_GHOST` animations (`lift`, `shield`) with a `Wick_Anchor` on every candle frame, and the pure geometry helpers `candlePathLayout`, `candleCameraOffset`, `floatPath` and `ringSegmentsLit`. CANDLE KEEPER reaches all of this through `skeleton/src/index.ts`; it never imports another app.
2. **Pure game logic `apps/candle-keeper/logic.ts`** — the `Candle_Keeper_Logic` state machine driven only by `press`/`release`/`hold` events and elapsed time: the open press and its hold clock, the ring-start / rest-clock / float-clock / celebration-clock, the lit count, the spent-hold condition, the pending sound cues, the finale flags, and the fixed reveal kind and language. Plus the pure `ringFill`, `flameSize`, `candlePose` and `soundCues` helpers.
3. **Render-only scene `apps/candle-keeper/scene.ts`** — the parallax autumn night, the rising path, the lanterns and the house, the HD ghost with its candle, the glow ring and flame drawn from the state, the scrolling view, the step reveals on the lantern tags, the wind, the celebration and the sound. It reads the logic state and the live view settings each frame and reads no input.
4. **One additive contract extension** — an optional `repetitions(state)` on `GameLogic`, so the summary repetition count can come from the lit count rather than the raw press count. Ghost Hop and Music Box, which do not implement it, are unchanged.
5. **Console plumbing** — the controller takes the summary repetition count from `repetitions(state)` when the logic provides it (active time and longest hold still come from the `Session_Tracker`), and it turns a sound-mode `Direct_Press` into a tap (a `press` and a `release` at the same timestamp). Three tests move off the Candle Keeper placeholder; the candle cartridge spine is redrawn; the two game steering files gain the hold-game repetition rule and the design-system file gains a short Candle Keeper note.

This feature supports exercises set by a therapist. It is not a medical device.

Out of scope (unchanged here): MUSIC BOX, PUMPKIN CATCH, any change to the `Signal_Engine`, new console settings, an idle invitation animation, spoken reveals, wind sound or any other ambient sound, and the motion adapter.

### Research and key findings

Read of the real code the feature changes or reuses, with the facts that shaped the design:

- **Cartridge contract** (`skeleton/src/cartridge.ts`) already carries `isReadyForSummary?(state)`, `stepReveal` on `GameSettings`, and `getViewSettings()` on the `GameScene` ctor (added by GHOST HOP). Phaser is imported **as a type only**, so the file stays runtime-Phaser-free (Req 1.6, 21.1). The one new member, `repetitions?(state)`, is optional and keeps that property.
- **Controller** (`skeleton/src/console/console-controller.ts`): `trackedEvents` already counts only presses whose receiving state was not complete, and `readyForSummary` already falls back to `isComplete` for a logic without `isReadyForSummary`. For the summary the controller currently reads `tracker.summary` wholesale. The change is surgical: when the mounted logic has `repetitions`, the repetition **count** of every summary it emits (completion view, eject summary, `gameSummary`) is `logic.repetitions(state)`, while `activeMs` and `longestHoldMs` stay from the tracker (Req 11.2, 11.3). `directPress` currently pushes one `press` into `pending`; Decision 10 adds a `release` at the same timestamp right after it (Req 12.1).
- **Session tracker** (`skeleton/src/session/session-tracker.ts`): `repetitions` = number of `press` events seen, `longestHoldMs` = longest `press`→`release` interval, `activeMs` = time a press was open. A same-timestamp tap records a 0 ms hold, so it never changes `longestHoldMs` or `activeMs` (Req 12.2). The tracker is unchanged; only how the controller reads the repetition count changes.
- **Signal engine** (`skeleton/src/engine/signal-engine.ts`): at most **one `hold` per on-period** (`holdFired` latches), and a `hold` fires at `pressTimestamp + holdThreshold`. A `release` is emitted only at a raw change to off while `accepted`. A `Mute_Window` that starts while a period is `accepted` emits the `release` at the window **start** and then treats the raw signal as off until the next change to on. These are exactly the facts Decision 2 and Req 13.12 rely on: the game's own sound cue, which opens a mute window, cannot manufacture or move a `release` away from a real raw-off timestamp — so no chime ever ends a child's hold.
- **Beep player** (`skeleton/src/console/beep.ts`): one shared player, one limiter, `onSound(interval)` drives the mic mute, `beep({frequency,endFrequency,durationMs,type})` and `playPhrase(notes)` (reports **one** interval covering the whole phrase) already exist, as does `FINALE_JINGLE`. The lantern chime and the Candle Keeper jingle reuse `playPhrase`, so each reports one interval and the mic is muted for its whole span +150 ms; no second `AudioContext` is created (Req 13.1, 13.6, 13.7, 13.10).
- **Shared ghost** (`skeleton/src/art/ghost.ts`): `HD_GHOST` is 32×32, frame 0 is the calm rest, and the `carry` loop already draws the candle on a dish held by a hand nub at the right side, with its `gold`/`pumpkin` flame baked in. Decision 7 removes the drawn flame from the `carry` frames and adds a `Wick_Anchor` so the **scene** draws the flame at the live `Flame_Size`; `lift` (a one-shot pose sequence) and `shield` (a loop) are new. The hand nub appears only in `wave`, `carry`, `lift` and `shield` (Req 16.8, 16.9, 16.14). The non-`carry` frames and every shared night-world tile stay byte-for-byte unchanged so the Ghost Hop scene and its tests keep working.
- **Row geometry** (`skeleton/src/art/scene-layout.ts`): GHOST HOP's `rowLayout`/`cameraOffset`/`moonRect`/`EDGE_FRAMING` lay a flat row of steps and keep the 320-px view inside the `World_Bounds`. CANDLE KEEPER needs a **rising** path with a house at the right end, so it gets its own pure `candlePathLayout`/`candleCameraOffset` in a new `skeleton/src/art/candle-layout.ts`; it still reuses `GAME_VIEW_W/H`, the game palette, the moon and the parallax rules. The reveal mapping `revealAt(kind, language, index)` is reused unchanged (Req 8.2).
- **Scene pattern** (`apps/ghost-hop/scene.ts`): a `Phaser.Scene` built from `{ getState, soundVolume, getViewSettings }` that generates its textures once from `gameTextureData` (separate `:hc` keys), draws layered parallax with per-layer parallax fractions, scrolls its **own** `View_Offset` and never touches the host camera, plays `soundCues(prev, next)` in the same render that changes the state, reads `getViewSettings()` every frame, and rebuilds the row on a fresh state (play again). The Candle Keeper scene follows this pattern exactly; the host mounts the game as a back scene and steps it once per frame.
- **Screenshot harness** (`scripts/screenshots.mjs`): a dev-only tool (not shipped, not in `package.json`, not type-checked) that drives virtual time with the Playwright clock (`page.clock.install()` before load, then `runFor(ms)`), reaching long-run states through the settings link and `Space` presses with **no debug URL parameter**. A `ck-*` scenario is added the same way, driving holds with `keyboard.down`/`up` across the clock so the ring fill, the hold, the float, the rest and the celebration are deterministic.

---

## Architecture

```mermaid
graph TD
    subgraph pure["pure: no Phaser, no DOM (tested with fast-check)"]
        ART["skeleton/src/art/*<br/>+ Candle_Keeper_Tiles<br/>+ HD_GHOST lift/shield + Wick_Anchor<br/>+ candlePathLayout, candleCameraOffset,<br/>floatPath, ringSegmentsLit"]
        LOGIC["apps/candle-keeper/logic.ts<br/>Candle_Keeper_State machine<br/>ringFill, flameSize, candlePose, soundCues"]
        CART["cartridge.ts<br/>+ repetitions?(state)"]
    end
    subgraph phaser["Phaser side (render only)"]
        SCENE["apps/candle-keeper/scene.ts<br/>path, lanterns, house, ghost,<br/>glow ring, flame, wind, reveals,<br/>celebration, sound"]
        HOST["phaser-host.ts (unchanged)<br/>passes getViewSettings into the ctor"]
    end
    subgraph orchestration["pure orchestration + DOM"]
        CTRL["console-controller.ts<br/>repetitions(state) -> summary count;<br/>Direct_Press -> press + release tap"]
        BEEP["beep.ts (unchanged)<br/>playPhrase for chime + jingle"]
    end

    ART --> LOGIC
    ART --> SCENE
    CART --> LOGIC
    CART --> SCENE
    LOGIC --> SCENE
    CART --> CTRL
    CTRL -->|getState| SCENE
    HOST -->|getViewSettings| SCENE
    BEEP --> SCENE
```

Boundaries preserved: `apps/candle-keeper/logic.ts` and everything new in `skeleton/src/art/` import no Phaser and no DOM; Phaser lives only in `scene.ts` and `skeleton/src/console/`; the app imports only from `skeleton/src/index.ts` and its own folder; shared game art stays in `skeleton/src/art/` (console art stays in `skeleton/src/console/art/`); the brand `KIRO-8` stays in `brand.ts`.

### What changes, and what must not

| File | Change | Interface preserved |
|---|---|---|
| `skeleton/src/art/candle-keeper-tiles.ts` | **New** pure module: lanterns, old house, wind leaves, grass sway, candle flames (4 sizes), glow-ring segments, lantern icon; `CANDLE_KEEPER_ANIMS` | exported from `skeleton/src/index.ts` |
| `skeleton/src/art/candle-layout.ts` | **New** pure module: `candlePathLayout`, `candleCameraOffset`, `floatPath`, `ringSegmentsLit`, ring geometry, timing constants | exported from `skeleton/src/index.ts` |
| `skeleton/src/art/ghost.ts` | Add `lift` and `shield` anims + `WICK_ANCHOR`; remove the drawn flame from the three `carry` frames; keep every other frame unchanged | `HD_GHOST`, `HD_GHOST_ANIMS`, `hdGhostSprite` shapes unchanged |
| `skeleton/src/art/index.ts` | Re-export the two new modules, the new ghost members and `GAME_ANIMATIONS` gains the new specs | existing exports unchanged |
| `skeleton/src/cartridge.ts` | Add optional `repetitions(state): number` to `GameLogic` | still `import type Phaser`; all existing members unchanged |
| `skeleton/src/console/console-controller.ts` | Summary repetition count from `repetitions(state)` when present; `directPress` queues a `release` after the `press` | `ConsoleController`, `ControllerView`, `ControllerDeps` shapes unchanged |
| `apps/candle-keeper/{logic,scene}.ts` | Replace the placeholder with the real game | `GameLogic` / `GameSceneCtor` contract |
| `apps/candle-keeper/cartridge.json` | `labelColors` from console PALETTE hex | id `candle-keeper`, all other fields unchanged |
| `skeleton/src/console/art/sprites.ts` | Redraw the `candle` cartridge spine (still 12×28, 16 console chars) | `SPRITES`, `labelArtSprite` shapes unchanged |
| `skeleton/src/i18n/i18n.ts` | New Candle Keeper string keys in EN and PL | `t`, `STRING_KEYS` unchanged |
| `.kiro/steering/design-system.md`, `tech.md`, `one-signal-rules.md` | Hold-game notes (see Steering) | `structure.md` unchanged |
| `scripts/screenshots.mjs` | A `ck-*` scenario (holds driven via the Playwright clock) | env-based, dev-only, not in build |
| `tests/property/console-flow.property.test.ts`, `tests/unit/console-controller.test.ts`, `tests/property/placeholder-logic.property.test.ts` | Use the Music Box placeholder or a test-local placeholder instead of the Candle Keeper logic | — |

Not modified: the signal engine, the adapters, the shell flow, the scanner, the session tracker, the settings modules, the beep player, the Phaser host, the discovery and manifest modules, the shared night-world tiles, the Ghost Hop and Music Box cartridges, and every test that does not reference the Candle Keeper placeholder.

---

## Components and Interfaces

### Cartridge contract (`skeleton/src/cartridge.ts`)

```typescript
export interface GameLogic<GameState> {
  create(settings: GameSettings): GameState;
  update(state: GameState, events: readonly SignalEvent[], elapsedMs: number): GameState;
  progress(state: GameState): number;      // 0..1
  isComplete(state: GameState): boolean;
  isReadyForSummary?(state: GameState): boolean;
  /**
   * NEW (optional): the repetition count for the session summary. A whole
   * number >= 0 that never decreases during a run. When present, the console
   * takes the summary's repetition count from it; when absent, the console
   * counts accepted presses as before. Candle Keeper returns the Lit_Count.
   */
  repetitions?(state: GameState): number;
}
```

`repetitions` is optional and additive. Ghost Hop and Music Box do not implement it, so their summaries are unchanged (Req 11.4). The number is the count of **accepted holds** for a hold game, which keeps the steering rule "the repetition count equals the number of accepted signals: accepted presses, or accepted holds in a hold game" (Decision 1, Req 19.4, 19.5).

### Candle Keeper logic (`apps/candle-keeper/logic.ts`, pure)

```typescript
export interface CandleKeeperState {
  readonly lanternCount: number;     // 1..100, fixed at create
  readonly holdThresholdMs: number;  // 300..5000, fixed at create
  readonly litCount: number;         // 0..lanternCount; the ghost's Stop
  // The open press (null when no press is open):
  readonly openPress: { readonly holdClockMs: number; readonly ringStart: number } | null;
  readonly spentHold: boolean;       // from a lantern-lighting hold until the next press (or run end)
  readonly floatClockMs: number;     // since the last lantern-lighting hold (>= FLOAT_MS when idle)
  readonly restClockMs: number;      // since the release that began the current Rest
  readonly resting: boolean;         // a Rest is running (early release, no hold)
  readonly restRing: number;         // the Ring_Fill captured at that release (drains during the Rest)
  readonly finaleStarted: boolean;
  readonly celebrationMs: number;    // since the Finale started
  readonly readyForSummary: boolean;
  // Sound cues, set for the single update that produces them (read by soundCues):
  readonly chimeDueIndex: number | null; // the lantern index whose chime is due this update
  readonly jingleDue: boolean;            // the Finale started this update
  readonly pendingChimeIndex: number | null; // a lit non-last lantern waiting for the release
  readonly reveal: StepReveal;       // fixed at create
  readonly language: 'en' | 'pl';    // fixed at create
}

export const logic: GameLogic<CandleKeeperState>;

export function ringFill(state: CandleKeeperState): number;   // 0..1
export function flameSize(state: CandleKeeperState): number;  // whole 1..4
export function candlePose(state: CandleKeeperState): 'resting' | 'lifted' | 'floating' | 'celebrating';
export function soundCues(prev: CandleKeeperState, next: CandleKeeperState): { chime: number | null; jingle: boolean };
export function lanternChime(index: number): readonly PhraseNote[];  // <=2 notes, <=250 ms
export const CANDLE_KEEPER_JINGLE: readonly PhraseNote[];            // <=8 notes, <=2500 ms, != GHOST_HOP_JINGLE
```

`create` clamps `repetitionTarget` to the whole numbers 1..100 for `lanternCount`, clamps `holdThresholdMs` to 300..5000, sets `litCount` 0, `openPress`/`resting`/`spentHold`/`finaleStarted`/`readyForSummary` to their empty/false values, `floatClockMs` to `FLOAT_MS` (so the ghost is not mid-float at the start), and fixes `reveal`/`language` (Req 2.1, 2.2, 2.3, 8.1). `isComplete = litCount === lanternCount`; `isReadyForSummary = readyForSummary`; `progress = litCount / lanternCount` clamped to [0,1]; `repetitions = litCount` (Req 11.5, 21.10).

`update(state, events, elapsedMs)` — mirroring the Ghost Hop ordering, clocks first, then events, then derive — with `dt = elapsedMs` treated as 0 when non-positive or non-finite:

1. **Advance clocks.** Add `dt` to the open press's `holdClockMs` (if any), to `floatClockMs` (capped so it does not overflow), to `restClockMs` (if resting), and to `celebrationMs` while `finaleStarted && !readyForSummary`; set `readyForSummary` when `celebrationMs >= CELEBRATION_MS` (Req 3.2, 5.3, 9.3, 9.4). During a Rest past `RING_REST_MS`, lower `restRing` by `dt / RING_DRAIN_MS` down to 0 (Req 5.2, 5.3).
2. **Clear the per-update cue fields** (`chimeDueIndex = null`, `jingleDue = false`).
3. **Apply events in order.** For a `press` while not complete: start an `openPress` with `holdClockMs = 0` and `ringStart = spentHold ? 0 : ringFill(current)`, end any Rest, and end a `spentHold` (Req 3.1). For a `press` while complete and not ready: set `readyForSummary` (Req 10.1). For a `hold` while `litCount < lanternCount`: `litCount += 1`, `floatClockMs = 0`, `spentHold = true`, and if the newly lit lantern is **not** the last, set `pendingChimeIndex = litCount`; if it **is** the last, drop any `pendingChimeIndex` (Req 4.1, 4.2, 13.2, 13.3). For a `release` while an `openPress` runs **outside** a spent hold: end the press, start a Rest with `restClockMs = 0` and `restRing = ringFill(beforeRelease)` (Req 5.1); **inside** a spent hold: end the press, keep the spent hold, start no Rest (Req 5.5); with no open press: a no-op (Req 5.6).
4. **Emit the pending chime.** In the first returned state after a lantern-lighting hold that has **no open press**, move `pendingChimeIndex` into `chimeDueIndex` and clear it (Decision 2, Req 13.2) — so the chime waits for the release.
5. **Start the Finale.** When `isComplete`, `floatClockMs >= FLOAT_MS`, no open press, and `finaleStarted` is false (and not ready), set `finaleStarted = true`, `celebrationMs = 0`, `jingleDue = true` (Req 9.2, 13.4). While complete **with** an open press, `finaleStarted` stays false (Req 9.9).
6. **Return a fresh object**, leaving the input unchanged (Req 21.2).

`ringFill(state)` is the single source of the ring value:
- Open press outside a spent hold: `ringStart + (1 − ringStart) × min(1, holdClockMs / holdThresholdMs)` (Req 3.3).
- Spent hold: `1` while `floatClockMs < FLOAT_MS`, else `0` (Req 5.4).
- Resting: `restRing` (held for `RING_REST_MS`, then drained) (Req 5.2, 5.3).
- Otherwise (idle, no press, not resting, not in a spent-hold float): `0`.
Always clamped to [0,1] (Req 21.11).

`flameSize(state) = clamp(1 + floor(3 × ringFill(state)), 1, 4)` — a whole number 1..4, never 0, so the flame never goes out (Req 3.8, 5.9, 21.11).

`candlePose(state)`: `celebrating` while `finaleStarted`; else `floating` while `floatClockMs < FLOAT_MS`; else `lifted` while an open press runs outside a spent hold; else `resting` (Req 3.4, 4.4, 5.7, 9.5).

`soundCues(prev, next)` is pure in the two states: `{ chime: next.chimeDueIndex, jingle: next.jingleDue }`, and returns **no** cue when `next.openPress !== null` (Decision 2, Req 13.4, 13.5). The scene plays the chime with `playPhrase(lanternChime(index))` and the jingle with `playPhrase(CANDLE_KEEPER_JINGLE)`.

`lanternChime(index)` builds at most two soft triangle/sine notes, ≤250 ms total, the first at `440 + 40 × (index mod 8)` Hz, peak gain ≤0.25 (Req 13.6). `CANDLE_KEEPER_JINGLE` is an original warm phrase of ≤8 notes and ≤2500 ms, triangle/sine, peak gain ≤0.25, distinct from `GHOST_HOP_JINGLE` (Req 13.7).

### Shared art additions (`skeleton/src/art/`)

`candle-keeper-tiles.ts` — the `Candle_Keeper_Tiles`, drawn in the same 16-bit style as the shared night-world tiles, each a `Sprite` of game sprite characters with a 1-px `ink` outline (Req 16, 17):

```typescript
export const CANDLE_KEEPER_TILES = {
  lanternUnlit, lanternLit,       // post lantern: cold iron / dark glass vs warm flame
  lanternTag,                     // wooden tag under the lantern, wide enough for "100" at scale 2
  houseUnlit, houseLit,           // crooked cottage; >=2 windows + round attic window, each unlit/lit
  windLeaves,                     // 2..4 flutter frames
  grassSway,                      // 2..3 frames; tiles sideways with no seam
  candleFlames,                   // 4 sizes, each 2..4 sway frames of the same colours; size 1 >= 3px tall
  ringSegmentLit, ringSegmentUnlit,
  lanternIcon,                    // progress-display icon size
} as const;
export const CANDLE_KEEPER_ANIMS: readonly AnimSpec[]; // windLeaves, grassSway, each flame sway, the ring; loops within flash limit
```

`candle-layout.ts` — the pure path geometry, camera, float path and ring geometry (Decision 6, 7; Req 7, 16.6):

```typescript
export const FLOAT_MS = 800;
export const RING_REST_MS = 500;
export const RING_DRAIN_MS = 1500;
export const RING_SEGMENTS = 12;
export const CELEBRATION_MS = 3000;
export const SCROLL_MS = 600;
export const SPARK_PUFF_MS = 600;
export const HAPPY_LOOP_MS = 1200;

export interface CandlePathLayout {
  readonly count: number;
  readonly startStop: Point;                 // Stop 0, no lantern
  readonly stops: readonly Point[];           // Stop 1..count (rising y toward the house)
  readonly lanterns: readonly Rect[];
  readonly lanternTags: readonly Rect[];
  readonly house: Rect;                       // right of the last lantern
  readonly worldLeft: number;
  readonly worldRight: number;
  readonly scrolls: boolean;
}
export function candlePathLayout(lanternCount: number): CandlePathLayout; // pure, whole px, count only (Req 2.6, 7.1)
export function candleCameraOffset(layout: CandlePathLayout, stop: number): number; // whole-px View_Offset (Req 7.2-7.5)
export function floatPath(floatClockMs: number, from: Point, to: Point): Point;     // arc, whole px, x non-decreasing (Req 4.6, 4.10)
export function ringSegmentsLit(fill: number): number; // floor(fill * RING_SEGMENTS), clamped 0..RING_SEGMENTS (Req 3.6)
export const RING_RADIUS = 14;                          // Requirement 22.3
export const RING_CENTRE_IN_FRAME: Point;               // { x: 16, y: -18 }: over the ghost's head (Requirement 22.1)
export const RING_IN_FRAME: Rect;                       // the ring's box in the ghost frame, wholly above it
```

`candlePathLayout` lays Stop 0 (the `Start_Stop`, no lantern) at the left, `count` stops to its right at a fixed spacing with each stop's `y` set by its index alone (the path rises toward the house), one lantern and one tag beside each stop, and the house a fixed gap right of the last lantern; the `World_Bounds` reach a fixed margin beyond the `Start_Stop` and the house. A world ≤320 px wide is centred and `candleCameraOffset` returns 0 for every stop (Req 7.2); otherwise the offset holds the resting ghost at a fixed screen anchor, clamped so the 320-px view never leaves the `World_Bounds`, which keeps the ghost, the ring and the next lantern with its tag in view for stops below the count (Req 7.3, 7.4) and the ghost, the last lantern and the whole house in view at the last stop (Req 7.5). The tags are placed so no tag overlaps another tag, the resting ghost, the glow ring, a lantern's glass, the house or the progress HUD (Req 8.5). `floatPath` eases the ghost along a shallow whole-pixel arc from `from` to `to` over `FLOAT_MS`, with the horizontal position non-decreasing as the clock grows (Req 4.6, 4.10).

`ghost.ts` additions: a `lift` one-shot pose sequence (rest → raise the candle, 2–3 frames) and a `shield` loop (the candle held up, the hand nub cupped toward the wind, the flame-less wick, 2–4 frames). The three `carry` frames lose their drawn `gold`/`pumpkin` flame (the wick stays), and every `carry`/`lift`/`shield` frame gets a `WICK_ANCHOR` (a whole-pixel point, relative to the frame, where the scene draws the `Candle_Flame`) (Req 16.8, 16.9). The hand nub now appears in `wave`, `carry`, `lift` and `shield` only. `HD_GHOST_ANIMS` and `GAME_ANIMATIONS` gain the two new specs; `withinFlashLimit` holds for `shield` (a loop) (Req 16.10, 16.12).

### Candle Keeper scene (`apps/candle-keeper/scene.ts`, render only)

A `Phaser.Scene` built from `{ getState, soundVolume, getViewSettings }`, following the Ghost Hop scene exactly. It generates its textures once from `gameTextureData` (separate `:hc` keys), draws the world, reads `getState()` and `getViewSettings()` every frame, scrolls only its own `View_Offset`, leaves the host camera untouched (Req 7.9), and sets its camera background to a `GAME_PALETTE` colour (Req 2.7).

**The 320×240 scene (Moonlighter / Children of Morta polish):**

1. **Sky, moon, hills, clouds** — the same `NIGHT_WORLD` sky bands, star field, moon (with its steady dithered halo, off in high contrast) and drifting clouds as Ghost Hop, so the two games share one world. Chimney smoke is a thin slow wisp of 2–3 position-only frames at ≤3/s (Req 6.4, 20.1).
2. **Parallax hills and trees** — at least four parallax layers, each moving by a fixed fraction of the `View_Offset` (ground and path at fraction 1), covering the whole `World_Bounds` with no seam (Req 2.4, 7.8).
3. **The rising path** — from the `Start_Stop` up toward the house, lanterns on wooden posts beside each stop (unlit: cold iron, dark glass; lit: warm flame with a steady dithered light pool on the path, switched on once, never flickering faster than 3/s), a tag under each lantern for the reveal (Req 2.4, 17.2, 20.3).
4. **The old house** — a friendly crooked cottage on the hill at the right end: two or three windows plus a round attic window in unlit dark-violet glass, a door, a chimney; the windows light warm one by one at the Finale (Req 2.4, 16.3, 17.6).
5. **The ghost with its candle** — the HD ghost at the stop equal to `litCount` (Req 2.5): `resting` plays the `carry` rest/loop (candle low), `lifted`/holding plays `lift` then the `shield` loop (candle up, hand nub cupping the flame), `floating` glides along `floatPath` with a short ember trail, `celebrating` flies one happy loop then rests by the house. The scene draws the `Candle_Flame` at `flameSize(state)` on the drawn frame's `WICK_ANCHOR` (Req 3.5, 3.7, 4.6, 5.8, 9.7).
6. **The glow ring** — `ringSegmentsLit(ringFill(state))` of the `RING_SEGMENTS` segments drawn lit (warm gold), the rest dim, round a little flame that lights while any segment is lit; the ring floats over the ghost's head at `RING_CENTRE_IN_FRAME` and rides with the ghost's frame, so it never covers the ghost or the flame (Requirement 22); it fills as information, never pulses (Req 3.6, 20.2).
7. **Wind** — leaves drifting right-to-left in slow gusts, grass tufts swaying, the flame leaning; all position/pose only, ≤3 changes/s, drawn behind the ghost, flame, ring, lanterns, tags, windows and HUD, and all gone under reduced motion (Req 6.1, 6.4, 6.5, 14.3).
8. **Progress HUD** — a lantern icon with "lit / total" in `kiro8` at glyph scale ≥2, plus the design-system pixel meter (Req 2.8).

**Reveals** appear on the lit lantern's tag: `revealAt(state.reveal, state.language, k)` when lantern `k` is lit, kept until the run ends, drawn at glyph scale ≥2, ≥4.5:1 against the tag in normal mode and a `TEXT_PAIRS` pair on a solid backing (≥7:1) in high contrast, text only (Req 8.2, 8.3, 8.4, 8.6).

**Owner feedback (Requirements 22 and 23).** In the first build the ring circled the candle, in front of the ghost's body, and covered the ghost while the child held. The ring now floats over the ghost's head: radius 14 (up from 12), centred over the head at `RING_CENTRE_IN_FRAME`, at least one px of sky from the ghost and the largest flame in every candle frame, with a little flame in its middle that lights while the ring holds any light, so it still reads as the candle's light. It rides with the ghost's frame (not the wick), so it stays steady while the ghost bobs and follows it on a Float. To keep the ring under the moon on the highest Stops, the path rises at most 30 px (`maxRise`, down from 38), and `candleFlightBand` counts the ring for rests and Floats but not for the Happy_Loop, when the ring is gone. The start slab and the graveyard backdrop shared with GHOST HOP are replaced too: the Start_Stop shows the shared Start_Stump, and the backdrop is the cosy autumn night of `NIGHT_WORLD` (a cottage with lit windows, round trees, pumpkin patches, the picket fence stepping up the lawn).

**Float / scroll**: each frame the scene asks `candleCameraOffset(layout, litCount)` for the target and eases toward it in whole pixels over ≤`SCROLL_MS` (no overshoot) with motion on, or jumps in one frame with reduced motion (Req 7.6, 7.7). A `hold` during a running float lights the lantern the float was heading to and re-aims from the ghost's current drawn position (Req 4.9); the float arc, the spark puff (≤`SPARK_PUFF_MS`) and the lit light pool grow once (Req 4.7, 4.8).

**Modes** (read live from `getViewSettings`): reduced motion removes the wind, the star twinkle, the idle float, the spark puff and parallax movement (except on an offset change), shows each float as a one-frame move or ≤200 ms fade, shows `lifted` as one static shield pose and `resting` as the static `carry` rest frame, and draws the ring and flame straight from the state with no pulse — but keeps the lantern lighting, the reveals, the house windows, the chime and the jingle (Req 14.3–14.7). High contrast draws every sprite with the game palette's HC mapping and `hdGhostSprite(frame, true)`, drops light pools, dither, the CRT effect and the wind leaves, draws each lit ring segment as a solid `hcAccent` shape on `hcBg` and each unlit segment as an `hcInk` outline (≥7:1), and draws the flame, lit lantern glass and lit window in `hcAccent` and their unlit forms in `hcBg` inside an `hcInk` outline (Req 15).

**Sound**: every sound goes through `getSharedBeepPlayer()`, no `AudioContext` created (Req 13.1). `soundCues(prev, next)` decides the cues; the chime plays after the release (never while a press is open), the jingle once at the Finale start; no background music, wind sound or any other sound; nothing at volume 0 (Req 13.5, 13.8, 13.9).

### Console controller (`console-controller.ts`)

Two edits inside the existing module, no signature change:

```typescript
/** The summary a run shows: the tracker's active time and longest hold, but the repetition
 *  count from the logic's repetitions(state) when it provides one (Req 11.2, 11.3). */
function gameSummaryOf(logic: GameLogic<unknown>, state: unknown, tracker: SessionTrackerState): SessionSummary {
  const base = tracker.summary;
  return logic.repetitions !== undefined ? { ...base, repetitions: logic.repetitions(state) } : base;
}
```

Every place that previously used `tracker.summary` for a mounted game — the completion view (`syncChoice`), the eject summary, and the `gameSummary` getter — uses `gameSummaryOf(loaded.logic, gameState, tracker)` instead (Req 11.2). A logic without `repetitions` (Ghost Hop, Music Box) gets exactly today's count (Req 11.4). `directPress` gains the queued release:

```typescript
directPress(timestamp: number): void {
  if (panelOpen) return;
  pending.push({ type: 'press', timestamp });
  pending.push({ type: 'release', timestamp });   // Decision 10 / Req 12.1: a tap, never a stuck press
},
```

Ghost Hop and the scanners ignore the trailing `release`; the session tracker records a 0 ms hold (no change to the longest hold or active time); the Candle Keeper logic ends the update with no open press and `litCount` unchanged (Req 12.2, 12.3).

### Cartridge label, i18n and steering

- **`sprites.ts`**: redraw the `candle` cartridge spine as a full custom 12×28 sprite (like `CART_GHOST`) showing a lit lantern — an `ink`-outlined lantern with `gold` glass and a `pumpkin`/`gold` flame in an icon area of at least 8×10 art px — using only the 16 console sprite characters; the other spines and the default spine stay unchanged (Req 18).
- **`cartridge.json`**: `labelColors` from console PALETTE hex — `background` `#261b52` (indigoDeep), `accent` `#ffd54f` (gold), `text` `#fff3cf` (cream) (Req 1.3).
- **`i18n.ts`**: new Candle Keeper keys (e.g. the therapy-goal and any scene labels this feature adds) in EN and PL, non-empty with identical placeholder names (Req 20.11).
- **`design-system.md`**: a short Candle Keeper note in "Game art" (the `Candle_Keeper_Tiles`, the `lift`/`shield` anims, the `Wick_Anchor`; the ring and flame grow only while a press is open, wait `RING_REST_MS` then drain during a Rest, and reset once per lit lantern), a "Sound" note (a hold game plays no sound while a press is open, its cues wait for the release), and listing the Candle Keeper scene as a user of the HD ghost (no longer the 16×16 console `GHOST`) (Req 19.1–19.3); the file keeps every existing palette hex so the steering unit test passes (Req 19.7). **`tech.md`** property 6 and **`one-signal-rules.md`** gain the "accepted presses, or accepted holds in a hold game" wording (Req 19.4, 19.5). **`structure.md`** is unchanged (Req 19.6).

---

## Data Models

### Candle Keeper state

`CandleKeeperState` (above) is the whole model: two fixed sizes (`lanternCount`, `holdThresholdMs`), the integer `litCount`, the open press (hold clock + ring start), the rest and spent-hold condition, four clocks, the finale flags, the per-update cue fields, and the fixed reveal kind and language. It changes only through `create`, signal events and elapsed time (Req 6.3, 21.1); `update` returns a fresh object (Req 21.2). It holds no wind value (Req 6.2). `litCount`, the lit-lantern set (`1..litCount`), `progress`, `repetitions`, `isComplete`, `finaleStarted` and `readyForSummary` are monotonic (Req 21.9).

### Ring fill (piecewise, pure)

| Condition | Ring_Fill |
|---|---|
| open press, outside spent hold | `ringStart + (1 − ringStart) × min(1, holdClockMs / holdThresholdMs)` |
| spent hold, `floatClockMs < FLOAT_MS` | `1` |
| spent hold, `floatClockMs ≥ FLOAT_MS` | `0` |
| resting, `restClockMs < RING_REST_MS` | `restRing` (its value at the release) |
| resting, `restClockMs ≥ RING_REST_MS` | `restRing` lowered by `dt / RING_DRAIN_MS` per update, floored at 0 |
| idle (no press, not resting, not spent-hold float) | `0` |

`ringStart` is `0` when the press began during a spent hold, else the `Ring_Fill` at that press, so a press during a Rest continues the ring instead of dropping it to 0 (Decision 4). This equals the plain `holdClockMs / holdThresholdMs` whenever the ring starts empty and reaches 1 at the same moment. The ring snaps to 1 on a lantern-lighting hold (Req 4.1). `Flame_Size = clamp(1 + floor(3 × Ring_Fill), 1, 4)`.

### Path and camera geometry

`candlePathLayout(count)` → whole-pixel `Start_Stop`, stops `1..count` (each `y` from its index, so the path rises deterministically), lanterns, tags, house and `World_Bounds`; a pure function of the count (Req 2.6, 7.1). `candleCameraOffset(layout, stop)` → 0 for a world that fits, else a whole-pixel offset clamped inside the `World_Bounds` that frames the ghost + next lantern (and the house at the last stop) (Req 7.2–7.5). `floatPath(clock, from, to)` → the drawn ghost point along a shallow arc, horizontal position non-decreasing (Req 4.6, 4.10). The reveal text is `revealAt(kind, language, index)`, reused from the shared art module (Req 8.2).

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Each property is implemented by a single fast-check test (≥100 runs), tagged `// Feature: candle-keeper, Property N: <title>`. They cover the input-varying behaviour of the pure code (the logic state machine, the ring/flame/pose helpers, the path/camera/float geometry, the sound cues, the sprite data) and the end-to-end counting and sound-safety driven through the real `SignalEngine` and `ConsoleController` with a fake clock. Appearance (the parallax beauty, the ghost's cuteness, the CRT readability, the warmth of the lit house) is not a numeric property and is covered by the visual verification plan. The three headline properties come first.

### Property 1: Every run completes and becomes ready on one signal

*For all* repetition targets 1..100 and all filter settings in the allowed ranges (acceptance delay 0..2000 ms, ignore-repeat 0..3000 ms, hold threshold 300..5000 ms), the Candle Keeper logic driven by the real `SignalEngine` with a Timeline of `repetitionTarget` on-periods — each longer than the acceptance delay plus the hold threshold, each starting at least the ignore-repeat window after the previous press and at least 500 ms after the previous off — reports `isComplete` after exactly `repetitionTarget` `hold` events, reports `readyForSummary` within `FLOAT_MS + CELEBRATION_MS` of further elapsed time with no new signal, and never enters any fail state, penalty or early-ending timer.

**Validates: Requirements 4.11, 20.4, 20.5, 10.7**

### Property 2: Summary repetitions equal the lit count and progress never goes down

*For all* raw on/off timelines, all repetition targets 1..100 and all filter settings in range, a Candle Keeper run driven through the `ConsoleController` with a fake clock ends with a `Session_Summary` repetition count equal to the final `Lit_Count`, which equals the number of `hold` events received while `isComplete` was false; and *for all* sequences of events and elapsed times the `Lit_Count`, the lit-lantern set, `progress`, `repetitions`, `isComplete`, `Finale_Started` and `Ready_For_Summary` never decrease, with `progress` equal to `Lit_Count / Lantern_Count` in [0,1] and `repetitions(state)` equal to `Lit_Count`.

**Validates: Requirements 11.5, 11.6, 21.9, 21.10**

### Property 3: One lantern per hold, never on the ring or clock

*For all* `Candle_Keeper_State` with `isComplete` false, all lists of signal events and all elapsed times, the `Lit_Count` after `update` equals `min(Lantern_Count, litCountBefore + numberOfHoldEvents)`; and *for all* lists of only `press` and `release` events (no hold) and all elapsed times, the `Lit_Count` is unchanged — the count changes only on a `hold` event, independent of the `Ring_Fill`, the `Hold_Clock` and the `Hold_Threshold`.

**Validates: Requirements 4.1, 4.2, 4.3, 21.7, 21.8**

### Property 4: Create clamps the lantern count and hold threshold

*For all* numbers (including fractions, `NaN` and `Infinity`), `create` sets `Lantern_Count` to `clamp(round(repetitionTarget), 1, 100)` and `Hold_Threshold` to `clamp(holdThresholdMs, 300, 5000)`, and *for all* later sequences of events and elapsed times both stay equal to their created values.

**Validates: Requirements 2.1, 2.2**

### Property 5: update is pure (input state unchanged)

*For all* `Candle_Keeper_State`, event lists and elapsed times, `update` returns a new state and leaves its input state deeply unchanged, and a `release` received while no `Open_Press` runs returns the state the same update returns with that event left out.

**Validates: Requirements 5.6, 6.3, 21.2**

### Property 6: Ring_Fill follows its piecewise definition and stays in range

*For all* `Candle_Keeper_State`, `Ring_Fill` equals its piecewise definition — `Ring_Start + (1 − Ring_Start) × min(1, Hold_Clock / Hold_Threshold)` during an open press outside a spent hold; `1` for a spent-hold `Float_Clock` below `FLOAT_MS` and `0` from `FLOAT_MS` on; the rest value held for `RING_REST_MS` then drained; `0` when idle — and lies within [0,1].

**Validates: Requirements 3.3, 5.2, 5.3, 5.4, 21.11**

### Property 7: Ring_Fill grows and drains only by the allowed sources

*For all* sequences of events and elapsed times, `Ring_Fill` increases only in an update whose returned state has an `Open_Press` or whose events include a lantern-lighting `hold`, and equals `1` in the returned state of an update whose last `press` or `hold` event is a lantern-lighting `hold`; and it decreases only during a Rest whose `Rest_Clock` is at least `RING_REST_MS`, by at most `elapsedMs / RING_DRAIN_MS` per update, or by the single reset of a spent hold.

**Validates: Requirements 20.2, 21.12, 21.13**

### Property 8: Flame_Size is the clamped ring step and never 0

*For all* `Candle_Keeper_State`, `Flame_Size` equals `clamp(1 + floor(3 × Ring_Fill), 1, 4)`, a whole number from 1 to 4 (the flame never goes out), and the lit-segment count equals `clamp(floor(Ring_Fill × RING_SEGMENTS), 0, RING_SEGMENTS)`.

**Validates: Requirements 3.6, 3.8, 5.9, 21.11**

### Property 9: Candle_Pose matches the state

*For all* `Candle_Keeper_State`, `candlePose` is `celebrating` exactly while `Finale_Started`; else `floating` exactly while `Float_Clock < FLOAT_MS`; else `lifted` exactly while an `Open_Press` runs outside a spent hold; else `resting`.

**Validates: Requirements 3.4, 4.4, 5.7, 9.5**

### Property 10: Rest keeps the lit lanterns and the open-press rules hold

*For all* `Candle_Keeper_State` and events, a `release` outside a spent hold ends the `Open_Press`, starts a Rest and keeps the `Lit_Count`; a `release` inside a spent hold ends the `Open_Press`, keeps the spent hold and starts no Rest; and a `press` starts an `Open_Press` with `Hold_Clock` 0 and `Ring_Start` equal to 0 during a spent hold or the current `Ring_Fill` otherwise.

**Validates: Requirements 3.1, 5.1, 5.5**

### Property 11: Celebration gating and ready monotonicity

*For all* sequences of events and elapsed times: the `hold` that makes `Lit_Count` equal `Lantern_Count` sets `isComplete` and `progress` 1; `Finale_Started` becomes true only when complete with `Float_Clock ≥ FLOAT_MS` and no open press, and stays false while complete with an open press; `readyForSummary` becomes true when `Celebration_Clock` reaches `CELEBRATION_MS` or on a `press` received while complete and not ready; every state with `readyForSummary` true has `isComplete` true; and any event received while complete leaves the `Lit_Count`, the reveal kind and the language unchanged.

**Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.9, 10.1, 10.2, 10.5**

### Property 12: The reveal kind and language are fixed for the run

*For all* created states and all sequences of events and elapsed times (including events while complete), the state's reveal kind and language equal the values given at `create`.

**Validates: Requirements 8.1, 8.7**

### Property 13: Path layout is whole-pixel and a pure function of the count

*For all* lantern counts 1..100, `candlePathLayout` returns whole-pixel positions for the `Start_Stop`, every stop, every lantern, every tag, the house and the `World_Bounds`, with each stop's height fixed by its index, and two calls for the same count return deeply equal layouts.

**Validates: Requirements 2.6, 7.1**

### Property 14: Camera offset keeps the view in bounds and frames the path

*For all* lantern counts 1..100 and all stops 0..count, `candleCameraOffset` returns a whole-pixel offset that keeps the 320-px view inside the `World_Bounds`; returns 0 for every stop when the world is ≤320 px wide; shows the resting ghost, the glow ring and the next lantern with its tag fully inside the view for every stop below the count; and shows the ghost, the last lantern and the whole house inside the view at the last stop.

**Validates: Requirements 7.2, 7.3, 7.4, 7.5**

### Property 15: Float path advances monotonically

*For all* sequences of hold timings within one run and all non-decreasing `Float_Clock` values, `floatPath` returns a horizontal drawn position that does not decrease, equal to the start at clock 0 and to the next stop at `Float_Clock ≥ FLOAT_MS`.

**Validates: Requirements 4.6, 4.10**

### Property 16: Lantern tags never overlap other elements

*For all* lantern counts 1..100, no lantern-tag rectangle from `candlePathLayout` overlaps another tag, the resting ghost, the glow ring, a lantern's glass, the house or the progress HUD.

**Validates: Requirements 8.5**

### Property 17: Sound cues fire after the release, once per lantern, never during a hold

*For all* sequences of `update` steps, `soundCues(prev, next)` returns a `Lantern_Chime` cue exactly for the update in which a chime becomes due — the first update with no open press after a hold that lit a lantern other than the last — and a `Jingle` cue exactly for the update in which `Finale_Started` becomes true; it returns no cue for any update whose returned state has an `Open_Press`; and over one run it returns at most one jingle and at most `Lantern_Count − 1` lantern chimes (the last-lantern hold drops any not-yet-due chime).

**Validates: Requirements 13.2, 13.3, 13.4, 13.5, 13.11**

### Property 18: Lantern chime note data stays within the sound bounds

*For all* lantern indices, `lanternChime(index)` has at most two triangle/sine notes totalling at most 250 ms, with the first note at `440 + 40 × (index mod 8)` Hz and every note's peak gain at most 0.25.

**Validates: Requirements 13.6**

### Property 19: The game's own sound never ends a hold

*For all* raw on/off timelines and all filter settings in range, in a run where the `SignalEngine` receives a `Mute_Window` from the start of each sound cue to 150 ms after its end, the engine still emits every `release` at the timestamp of a raw change to off, so no sound of the game ends an `Open_Press`.

**Validates: Requirements 13.12**

### Property 20: Summary active time and longest hold come from the tracker

*For all* raw on/off timelines and all filter settings in range, a Candle Keeper run driven through the `ConsoleController` with a fake clock ends with a `Session_Summary` whose active time and longest hold equal the `Session_Tracker` values, and whose longest hold equals the longest interval from a `press` received while `isComplete` was false to its `release`; and a logic without `repetitions` (the placeholder) keeps the accepted-press count unchanged.

**Validates: Requirements 11.3, 11.4, 11.7**

### Property 21: A direct press is a single tap

*For all* timestamps, a `Direct_Press` makes the `ConsoleController` queue a `press` immediately followed by a `release` at the same timestamp, leaving the Ghost Hop move, the scanner choice and the session-tracker repetition exactly as before this feature and the longest hold and active time unchanged; and *for all* `Candle_Keeper_State`, an update that receives a `press` and its same-timestamp `release` ends with no `Open_Press` and the `Lit_Count` unchanged.

**Validates: Requirements 12.1, 12.2, 12.3**

### Property 22: The Candle Keeper tiles and new ghost frames are well-formed

*For all* sprites of the `Candle_Keeper_Tiles` and the new `lift`/`shield`/flame-less `carry` HD-ghost frames: every character is transparent or a game sprite character; all frames of one animation share width and height; every opaque pixel next to a transparent pixel is `ink` (one 1-px outline); at least half of the opaque pixels inside the outline of every prop sprite map to a high-contrast colour other than `hcBg`; the `carry`/`lift`/`shield` frames carry a candle and wick with no flame and provide a `Wick_Anchor` inside the frame; the candle flame comes in 4 sizes (size 1 at least 3 px tall) with 2–4 same-coloured sway frames; the ring has `RING_SEGMENTS` whole-pixel segments; the lantern tag is wide enough for "100" at glyph scale 2; the grass-sway frames tile sideways with no seam; every new `AnimSpec` in `GAME_ANIMATIONS` has 2–6 frames with frame 0 the calm look; and every new looping spec satisfies `withinFlashLimit`.

**Validates: Requirements 15.6, 16.2, 16.4, 16.5, 16.6, 16.8, 16.9, 16.10, 16.11, 16.12, 17.3, 20.1**

### Property 23: The Glow_Ring floats over the ghost's head, clear of the ghost and the flame

For every bead of the Glow_Ring at `RING_CENTRE_IN_FRAME` and every `carry`, `lift` and `shield` frame with the Candle_Flame of every size and sway frame on its `WICK_ANCHOR`, no bead pixel touches (8-neighbour) a ghost or flame pixel; the ring's little flame core stays clear of the beads and the ghost; and *for all* lantern counts 1..100 and runs of holds, the ring's box (`layout.rings[p]`, `RING_IN_FRAME`) lies wholly above the ghost frame at every Stop and on every drawn Float, centred over the ghost.

**Validates: Requirements 22.1, 22.2, 22.3**

### Property 24: A short sound lights a lantern at the default settings

*For all* sequences of 300 to 400 ms on-periods at the console's default filters (0 ms acceptance delay, 0 ms ignore-repeat, 300 ms Hold_Threshold), each starting after the previous Lantern_Chime's mute window (chime plus 150 ms) by any gap, during the Float or later, with or without the sound-mode mute and for all frame timings, the real Signal_Engine and the Candle_Keeper_Logic light exactly one Lantern per on-period, the Glow_Ring is full when it lights, and no press stays open after the release. `tests/property/candle-keeper-short-sound.property.test.ts`.

**Validates: Requirements 25.1, 25.2, 25.3**

---

## Error Handling

- **Out-of-range or non-finite repetition target / hold threshold**: `create` rounds and clamps the count to 1..100 (a `NaN`/`Infinity` target becomes 1) and the threshold to 300..5000, so the run is always completable (Req 2.1, 2.2).
- **Degenerate `elapsedMs`** (0, negative, non-finite): treated as 0, so the clocks never run backwards, the ring never grows or drains from a bad delta, and `readyForSummary` stays monotonic.
- **Several holds in one update** (e.g. a long batch across on-periods): each `hold` lights one lantern, clamped at the `Lantern_Count`; a `hold` while already complete lights nothing (Req 4.2, 10.2).
- **Press during a running float / spent hold**: a new press starts a fresh ring at once with `Ring_Start = 0` (spent hold) so no input is lost, and the ghost re-aims from its drawn position in the scene; the logic simply advances state (Decision 3, Req 4.9).
- **Quick taps during a Rest**: the ring holds for `RING_REST_MS` before draining, and a press during a Rest continues the ring from its current value rather than dropping to 0, so the ring and flame never blink faster than 3/s (Decision 4, Req 20.2).
- **Live hold-threshold change mid-run**: reaches the `SignalEngine` for later on-periods but not the running `Candle_Keeper_State` (threshold fixed at `create`), so the ring may wait at full or jump to full; progress is never affected (Decision 4, Req 2.2).
- **Sound-mode click (`Direct_Press`)**: the controller queues a `press` and a same-timestamp `release`, so the candle never stays stuck up and no cue is ever blocked by a never-closing press; Ghost Hop and the scanners ignore the release (Decision 10, Req 12).
- **A chime would cut a hold**: the chime waits for the release and opens a mute window of at most 250 + 150 ms while the child breathes in; the engine still emits every real `release` at its raw-off timestamp, so no sound ends a hold (Decision 2, Req 13.12).
- **Press during the celebration**: sets `readyForSummary` at once; the house windows light with no jingle; it is not a repetition (Decision 5, Req 10.1).
- **Child keeps holding after the last lantern**: `Finale_Started` stays false while the press is open; the ghost waits by the house; `EJECT` still shows the summary with the target marked reached (Req 9.9, 10.4).
- **Mode change mid-run**: `getViewSettings` is read each frame, so high-contrast / reduced-motion changes apply on the next frame without restarting the run or changing the state (Req 14.1, 14.2).
- **Volume 0 / no `AudioContext`**: the shared beep player plays nothing at volume 0 and no-ops when the context cannot be created; the scene never creates its own context (Req 13.1, 13.9).
- **Texture already registered / play again**: the scene checks `textures.exists(key)` before generating and rebuilds the path from a fresh `Candle_Keeper_State` (every lantern and window unlit, no reveal, no float, no sound) (Req 2.9).

---

## Testing Strategy

**Dual approach.** Property tests (fast-check, ≥100 runs each, Phaser-free) verify the universal behaviour above; unit tests pin concrete examples and edges; invariant tests guard the boundaries. No test imports Phaser (Req 21.4). Property-based testing fits here because the logic, the ring/flame/pose helpers, the path/camera/float geometry, the sound cues and the sprite data are pure functions over large input spaces (targets, thresholds, event sequences, timelines, sprite grids) — exactly "for all inputs X, P(X) holds". Phaser rendering, DOM styling and the exact look are thin consumers of the tested layer and are verified visually.

**Property-based testing library**: fast-check (already a dependency). Each property is one property-based test of ≥100 runs, tagged `// Feature: candle-keeper, Property N: <text>`. PBT is not re-implemented.

### Property tests (`tests/property/`, fast-check)

- `candle-keeper-logic.property.test.ts` — Properties 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 (the state machine, ring, flame, pose, rest, celebration gating, fixed reveal).
- `candle-keeper-layout.property.test.ts` — Properties 13, 14, 15, 16 (path layout, camera, float path, tag non-overlap).
- `candle-keeper-sound.property.test.ts` — Properties 17, 18 (sound cues, chime note data).
- `candle-keeper-one-signal.property.test.ts` (or extend `tests/invariants/one-signal.test.ts`) — Property 1 (one-signal completion via the real engine) and Property 19 (mute invariance via the real engine).
- `candle-keeper-summary.property.test.ts` — Properties 2, 20, 21 driving the real `ConsoleController` with a fake clock and the real `SignalEngine`.
- `art-game-sprites.property.test.ts` (extend) — Property 22 (the new tiles and ghost frames).

### Unit tests (`tests/unit/`)

- `candle-keeper-logic.test.ts`: create defaults; a hold lights one lantern; an early release rests and keeps the lantern; the ring continues from a Rest on the next press; a press during the celebration sets ready without lighting; reduced/negative elapsed handling.
- `candle-keeper-cartridge.test.ts`: the five files exist; the manifest fields (id/title/goal/bestSignals/labelArt) and `labelColors` from PALETTE; `main.ts` inserts `candle-keeper`; the logic has `repetitions`/`isReadyForSummary`.
- `console-controller.test.ts` (extend, off the Candle Keeper placeholder): the summary count uses `repetitions(state)` when present and the tracker count when absent; `directPress` queues a press then a release; active time and longest hold stay from the tracker.
- `hd-ghost.test.ts` / `sprites.test.ts` (extend): the `carry` frames have no flame and a `Wick_Anchor`; `lift`/`shield` exist with the hand nub; the `candle` spine is 12×28, uses the 16 console chars, shows a lit lantern; other spines unchanged.
- `design-system-steering.test.ts` (extend): the Candle Keeper and hold-game notes are present and every palette hex still appears (Req 19.7).
- `beep.test.ts` (extend): `CANDLE_KEEPER_JINGLE` is ≤8 notes/≤2500 ms and differs from `GHOST_HOP_JINGLE`; `lanternChime` note data (also covered by Property 18).

### Invariant tests (`tests/invariants/`)

- `art-boundary.test.ts` (extend): scan the new `skeleton/src/art/` files and `apps/candle-keeper/logic.ts` for Phaser imports and DOM use (Req 21.5).
- `public-api.test.ts` (extend): `skeleton/src/index.ts` exports the new tiles, ghost members and layout helpers and still has no static Phaser import (Req 21.3).
- `one-signal.test.ts`, `storage-boundary.test.ts`, `structure-privacy.test.ts`, `screenshot-harness.test.ts`: keep passing — the game stores/sends no data, uses no AI, reads no input (Req 20.7, 20.9), and no medical claim appears (Req 20.10).
- `placeholder-logic.property.test.ts`: drop `candle-keeper` from its app list, leaving Ghost Hop (already real) and Music Box on the placeholder; the three named tests use the Music Box placeholder or a test-local placeholder (Req 21.6).
- The existing i18n parity property covers the new EN/PL keys (Req 20.11).

---

## Verification (visual)

Automated tests cannot judge beauty, so every visual task ends by looking at screenshots and fixing what looks wrong, using the dev-only harness `scripts/screenshots.mjs` (not shipped, not in the build, not a dependency). It reads `SK_CHROMIUM_PATH` and `SK_PLAYWRIGHT_CORE` from the environment, writes PNGs to the git-ignored `.screenshots/` folder, and may copy shots into `docs/kiro-log/`.

**Candle Keeper scenario (`ck-*`, added to the harness).** Like the Ghost Hop scenario, it drives virtual time with the Playwright clock (`page.clock.install()` before load, then `runFor(ms)`), reaches states only through the settings link and `Space` presses — holds driven with `page.keyboard.down('Space')` / `up('Space')` across the clock — and uses no debug URL parameter. The shots:

- **ck-start** — the ghost at the `Start_Stop`, the rising path of unlit lanterns leading to the dark house.
- **ck-holding** — a press held partway: the candle lifted (`shield`), the flame larger, the glow ring about half full.
- **ck-full** — the ring full at the hold threshold, the moment before the float.
- **ck-float** — mid-float to the next lantern, the ember trail, the lantern about to light.
- **ck-rest** — after an early release: the ghost resting, the candle low, the flame small, the ring waiting/draining (not a failure).
- **ck-scroll** — a long row (e.g. 30 lanterns) at a mid stop, the scrolled parallax with the next lantern and tag framed.
- **ck-celebration** — all lanterns lit, the house windows lit, the happy loop, during `CELEBRATION_MS`.
- **ck-reveal** — `stepReveal=numbers` and `stepReveal=letters` in EN and PL, showing the tags (and the PL diacritic letters).
- **ck-completion** and **ck-summary** — the completion choices and the session summary with the longest hold.

Matrix: normal, high-contrast and reduced-motion modes, at least at **1280×630** and **390×844** (the harness defaults also cover 1280×720, 1920×1080 and 844×390). Each visual task reviews its slice and corrects contrast, alignment, silhouettes, the pixel grid, CRT readability, the ring legibility and the reveal legibility before it is done; findings and before/after shots go in `docs/kiro-log/`.

---

## Dependencies

No new dependency. Phaser stays pinned at 3.90.0; Vite, TypeScript, Vitest and fast-check are already present and listed in the README. All art and sound stay original and generated in code (no image or audio files). The screenshot script reads a locally present `playwright-core` and a headless Chromium path from environment variables; it is a dev tool, not a project dependency, and adds nothing to `package.json` or the build.

## Preserved constraints

- One on/off signal does everything; the game sees only `press`/`release`/`hold` and never learns the source; every run completes with one signal for any filter settings in range (hold threshold included), because the engine fires at most one `hold` per on-period and the child releases and presses again for the next lantern.
- No losing, no penalty, no fail state; stopping early is a rest; progress never goes down; the summary repetition count equals the accepted holds (the lit count).
- Nothing changes brightness more than 3×/s (wind loops, flame sway, light pools, the ring); the ring and flame change only by growth during an open press, the drain during a Rest, and the one reset per lit lantern; light pools and lit windows switch on once; reduced motion removes arcs, particles and parallax but keeps the ring, flame, lighting, reveals, chime and jingle; high contrast turns off light pools, dither and the CRT effect.
- Original pixel art and synthesized sound only; a friendly Halloween autumn night with no graves and a warm, un-scary house; no third-party trademarks, characters or music; no NES look.
- Audio is only read as a level, never recorded or sent; the app plays no sound while a press is open, and the mic is ignored during the app's own sound +150 ms with no background music in sound mode; all UI text flows through I18n in EN and PL; no accounts, no network for user data, no AI/LLM at runtime, no data leaves the device.
- Every public interface the console flow depends on keeps its shape; the engine, adapters, shell flow, scanner, session tracker, settings modules, beep player and Phaser host are untouched; the shared night-world tiles and every non-`carry` HD-ghost frame are unchanged, so the Ghost Hop scene and its tests keep working; only the Candle Keeper placeholder tests move.

## Owner feedback: big letters and short sounds (Requirements 25-28)

- **Big tags.** `TAG_REVEAL_SCALE` is 4. `lanternTagWidth(text)` sizes a tag (36 px for no reveal or one glyph, the ink plus 12 for a longer number, at most 58 px; "100" drops to scale 3 through `tagRevealScale`); the tag is 46 px tall. `revealInk(text, scale)` in `night-world.ts` sets the ink for both games: the mark row lifted 2 px at scale 4 and the kiro8 acute drawn as a slanted stroke. The lantern becomes a 17 x 76 lamp post; the path spacing grows from 72 to 92 and `lanternDx` from 35 to 46, so a 58 px tag fits between the ring of its own Stop (right edge at Stop + 17) and the next ghost (left edge at Stop + 76) beside the resting ghost. `layout.lanternTags` reserves the widest tag per index (a table worked out once); `lanternTagRect(layout, index, text)` centres the drawn tag on the post inside it. Unlit tags are the bare plank in a dithered moonlit wood (half its inner pixels stay visible in high contrast), as wide as the tag they become.
- **Short sounds.** Nothing in the logic changed: the hold event is the only thing that lights a Lantern, and the ring is only a view of the Hold_Clock. The scene now lights the Lantern in the render of the hold (with its Spark_Puff) and floats the ghost there afterwards, so the visible reward no longer waits FLOAT_MS after the threshold; a child who stops at the threshold sees the lantern already lit. The Lantern_Chime is 160 ms (two notes, 70 + 90 ms).
- **Sky order.** `SKY_DEPTH` is clouds 2, halo 2.3, moon 3 (shared with GHOST HOP).

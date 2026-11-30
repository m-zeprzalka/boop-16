# Implementation Plan: Candle Keeper

## Overview

The plan follows design.md. It first adds the shared art to `skeleton/src/art/`: `candle-keeper-tiles.ts`, the `lift` and `shield` frames and `WICK_ANCHOR` in `ghost.ts`, and the ring geometry in `candle-layout.ts`. Next come the pure path helpers in `candle-layout.ts` and the optional `repetitions?` contract member. Then the controller changes (summary count from `repetitions`, a `directPress` followed by a `release` at the same timestamp), with the placeholder-dependent tests moved to the Music Box placeholder. After that come the real `apps/candle-keeper/logic.ts` with its sound cues, the manifest and the console spine, the scene in three steps, the steering files, the `ck-*` screenshot scenario and a final visual review. All code is TypeScript (strict). Tests never import Phaser. Property numbers and titles are the 22 Correctness Properties of design.md.

Every visual task ends with a screenshot review. Set `SK_CHROMIUM_PATH` (a headless Chromium already on the machine) and `SK_PLAYWRIGHT_CORE` (a `playwright-core` folder already on the machine) in your own shell, then run `node scripts/screenshots.mjs` with the task's slice. Open every PNG, fix what looks wrong (contrast, alignment, silhouettes, pixel grid, seams, clipped or unreadable text, flashing, anything scary), and re-run until the images look right. Never install anything, and never commit a machine path.

## Tasks

- [x] 1. Shared Candle Keeper art in `skeleton/src/art/`
  - [x] 1.1 Draw the Candle_Keeper_Tiles in `skeleton/src/art/candle-keeper-tiles.ts` and start `skeleton/src/art/candle-layout.ts` with the ring geometry
    - `CANDLE_KEEPER_TILES`: `lanternUnlit`, `lanternLit` (post lantern, cold iron and dark glass vs warm flame), `lanternTag` wide enough for "100" in `tightText` at glyph scale 2, `houseUnlit`, `houseLit` (friendly crooked cottage with a door, a chimney, >= 2 whole windows plus a round attic window, no faces or broken parts), `windLeaves` (2-4 frames), `grassSway` (2-3 frames that tile sideways with no seam), a thin chimney-smoke wisp (2-3 position-only frames), `candleFlames` (4 sizes, each 2-4 sway frames of the same colours, size 1 >= 3 art px tall), `ringSegmentLit`, `ringSegmentUnlit` and `lanternIcon` at the progress HUD icon size
    - `CANDLE_KEEPER_ANIMS`: AnimSpecs for the leaf, grass, smoke and flame-sway loops at <= 3 frame changes per second, frame 0 the calm look
    - `GAME_SPRITE_PALETTE` characters only; one 1-px `ink` outline on every Prop_Sprite; moonlight from the top-left and warm lights lit from inside; glows in ordered (Bayer) dither with no gradient, alpha edge, blur or anti-aliasing; at least half of each Prop_Sprite's inner pixels map to a high-contrast colour other than `hcBg`
    - `candle-layout.ts`: `RING_SEGMENTS = 12`, the whole-pixel positions of the 12 segments around a centre, and `ringSegmentsLit(fill)` = floor(fill × RING_SEGMENTS) clamped to 0-12; `candle-layout.ts` may import tile sizes from `candle-keeper-tiles.ts`, never the other way round
    - No Phaser, no DOM
    - _Requirements: 3.6, 15.6, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.11, 16.12, 16.13, 17.3, 17.4, 17.5, 17.6, 17.7, 20.8_
  - [x] 1.2 Add `lift`, `shield` and `WICK_ANCHOR` to the HD ghost in `skeleton/src/art/ghost.ts`
    - Before editing, copy the rows of `idle`, `hopUp`, `hopAir`, `land`, `wave` and `happyLoop` into `tests/helpers/hd-ghost-frames.fixture.ts` so task 1.4 can prove they are unchanged
    - `lift` one-shot Pose_Sequence (rest to candle raised, 2-3 frames) and `shield` loop (candle held up, hand nub cupping the wick on the windward side, 2-4 frames), 32x32, frame 0 the calm look, the HD_Ghost look kept; add both to `HdGhostAnim`, `HD_GHOST`, `HD_GHOST_ANIM_SPECS` and `HD_GHOST_ANIMS`
    - Remove the drawn `gold`/`pumpkin` flame from the `carry` frames, keeping the candle and wick; export `WICK_ANCHOR` (a whole-pixel wick point per frame of `carry`, `lift` and `shield`); the hand nub appears only in `wave`, `carry`, `lift` and `shield`
    - _Requirements: 16.8, 16.9, 16.10, 16.12, 16.14_
  - [x] 1.3 Export the new art through `skeleton/src/art/index.ts` and `skeleton/src/index.ts`
    - Re-export `CANDLE_KEEPER_TILES`, `CANDLE_KEEPER_ANIMS`, `WICK_ANCHOR`, `RING_SEGMENTS`, the ring segment positions and `ringSegmentsLit`; `GAME_ANIMATIONS` becomes `[...HD_GHOST_ANIMS, ...GRAVEYARD_ANIMS, ...CANDLE_KEEPER_ANIMS]`; `skeleton/src/index.ts` keeps no static Phaser import
    - _Requirements: 16.1, 16.10_
  - [x] 1.4 Write the art tests
    - Extend `tests/property/art-game-sprites.property.test.ts`
    - **Property 22: The Candle Keeper tiles and new ghost frames are well-formed**
    - **Validates: Requirements 15.6, 16.2, 16.4, 16.5, 16.6, 16.8, 16.9, 16.10, 16.11, 16.12, 17.3, 20.1**
    - Extend `tests/unit/hd-ghost.test.ts`: `lift` and `shield` exist with the hand nub; `carry`, `lift` and `shield` have no flame colour and every `WICK_ANCHOR` sits on the wick inside the frame; the nub rule; the six other animations equal the fixture from 1.2; replace any old check that `carry` draws a flame
    - _Requirements: 16.8, 16.9, 16.14_

- [x] 2. Pure path helpers in `skeleton/src/art/candle-layout.ts`
  - [x] 2.1 Implement `candlePathLayout`, `candleCameraOffset` and `floatPath` with the timing constants
    - `FLOAT_MS = 800`, `RING_REST_MS = 500`, `RING_DRAIN_MS = 1500`, `CELEBRATION_MS = 3000`, `SCROLL_MS = 600`, `SPARK_PUFF_MS = 600`, `HAPPY_LOOP_MS = 1200`
    - `candlePathLayout(count)` returns a `CandlePathLayout`: whole-pixel `startStop`, `stops` 1-N (each `y` from its index alone, rising toward the house), `lanterns`, `lanternTags`, `house`, `worldLeft`, `worldRight` and `scrolls`. A world <= 320 px is centred. No tag overlaps another tag, the resting ghost, the glow ring, a lantern's glass, the house or the `PROGRESS_HUD` rect
    - `candleCameraOffset(layout, stop)`: 0 for a centred world, else a whole-pixel View_Offset inside the World_Bounds that shows the resting ghost, the ring and the next lantern with its tag, and at the last stop the ghost, the last lantern and the whole house
    - `floatPath(floatClockMs, from, to)`: a shallow whole-pixel arc over `FLOAT_MS`, x non-decreasing, equal to `from` at 0 and to `to` from `FLOAT_MS` on
    - Export everything through `skeleton/src/art/index.ts` and `skeleton/src/index.ts`; reuse `GAME_VIEW_W`, `GAME_VIEW_H` and `revealAt` unchanged; no Phaser, no DOM
    - _Requirements: 2.6, 4.6, 4.10, 7.1, 7.2, 7.3, 7.4, 7.5, 8.5, 16.1, 16.13, 21.3_
  - [x] 2.2 Write the path-helper tests
    - New `tests/property/candle-keeper-layout.property.test.ts` with four properties
    - **Property 13: Path layout is whole-pixel and a pure function of the count**
    - **Validates: Requirements 2.6, 7.1**
    - **Property 14: Camera offset keeps the view in bounds and frames the path**
    - **Validates: Requirements 7.2, 7.3, 7.4, 7.5**
    - **Property 15: Float path advances monotonically**
    - **Validates: Requirements 4.6, 4.10**
    - **Property 16: Lantern tags never overlap other elements**
    - **Validates: Requirements 8.5**
    - Extend `tests/invariants/public-api.test.ts`: `skeleton/src/index.ts` exports the new tiles, ghost members, ring geometry and layout helpers and still has no static Phaser import
    - _Requirements: 16.1, 21.3, 21.4_

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck` and `npx vitest run`.

- [x] 4. Contract extension, controller and placeholder test moves
  - [x] 4.1 Add `repetitions?` to the contract and move the placeholder-dependent tests
    - `skeleton/src/cartridge.ts`: optional `repetitions?(state): number` on `GameLogic` (whole number >= 0, never decreasing in a run), still `import type Phaser` only
    - `tests/property/placeholder-logic.property.test.ts`: drop `candle-keeper`, keep `music-box`
    - `tests/property/console-flow.property.test.ts`, `tests/unit/console-controller.test.ts` and `tests/unit/settings-sync.test.ts` (it also imports the Candle Keeper placeholder): import `logic` and `PlaceholderState` from `apps/music-box/logic`; keep the loader-path assertions
    - `tests/invariants/one-signal.test.ts`: today it feeds on-periods of only the acceptance delay plus up to 400 ms, which can never finish a hold game. Make every on-period longer than the acceptance delay plus the hold threshold, start each one at least the ignore-repeat window after the previous press and at least 500 ms after the previous off, and where the logic has `repetitions`, check it equals the `hold` events received before completion
    - _Requirements: 11.1, 20.5, 21.6_
  - [x] 4.2 Change `skeleton/src/console/console-controller.ts`
    - Add `gameSummaryOf(logic, state, tracker)`: the tracker summary with `repetitions` replaced by `logic.repetitions(state)` when the logic has it; use it in the completion view (`syncChoice`), the eject summary and the `gameSummary` getter; active time and longest hold stay from the tracker; a logic without `repetitions` keeps today's count
    - `directPress(timestamp)` pushes `{ type: 'press', timestamp }` then `{ type: 'release', timestamp }`; keep the panel-open early return
    - Update any existing test expectation that a direct press queues a press alone
    - _Requirements: 10.3, 10.4, 11.2, 11.3, 11.4, 12.1, 12.2_
  - [x] 4.3 Extend `tests/unit/console-controller.test.ts`
    - A fake logic with `repetitions`: the completion view, the eject summary and `gameSummary` show its value; active time and longest hold come from the tracker; eject while complete marks the target reached
    - The Music Box placeholder (no `repetitions`): the accepted-press count as before
    - `directPress`: the logic receives a press then a release at one timestamp; the real Ghost Hop logic still hops once; a Scanner choice is still picked; the tracker counts one repetition and keeps longest hold and active time unchanged
    - _Requirements: 10.4, 11.2, 11.3, 11.4, 12.1, 12.2_

- [x] 5. Candle Keeper logic and sound cues
  - [x] 5.1 Replace the placeholder in `apps/candle-keeper/logic.ts`
    - `CandleKeeperState` exactly as in design.md and `logic: GameLogic<CandleKeeperState>` with `create`, `update`, `progress`, `isComplete`, `isReadyForSummary` and `repetitions` (the `litCount`)
    - `create`: `lanternCount` = round and clamp `repetitionTarget` to 1-100 (`NaN`/`Infinity` give 1), `holdThresholdMs` clamped to 300-5000, `litCount` 0, no open press, rest, spent hold, finale, ready or cue, `floatClockMs = FLOAT_MS`, `reveal` and `language` fixed
    - `update` in the design order: advance the clocks (non-positive or non-finite elapsed counts as 0) and drain `restRing` after `RING_REST_MS` by `dt / RING_DRAIN_MS`; clear the per-update cue fields; apply events in order (press, hold, release rules of design.md); emit the pending chime in the first returned state with no open press; start the Finale when complete, `floatClockMs >= FLOAT_MS`, no open press and not ready; return a fresh object and never mutate the input
    - Pure readers `ringFill`, `flameSize`, `candlePose` per the Ring fill table and the pose order of design.md
    - `soundCues(prev, next)` → `{ chime, jingle }`, no cue while `next.openPress` is set; `lanternChime(index)` (<= 2 soft triangle or sine notes, <= 250 ms, first note `440 + 40 × (index mod 8)` Hz, peak gain <= 0.25) and `CANDLE_KEEPER_JINGLE` (original warm phrase, <= 8 notes, <= 2,500 ms, triangle or sine, peak gain <= 0.25, unlike `GHOST_HOP_JINGLE`) as `PhraseNote`s
    - No fail state, penalty, run-ending timer or Wind value; import only from `skeleton/src/index.ts`; no Phaser, no DOM
    - Bridge the current `apps/candle-keeper/scene.ts` to the new state (`lanternCount` for `target`, `litCount` for `step`) with the smallest edit, so typecheck and build stay green until task 8.1 rewrites it
    - _Requirements: 1.1, 1.4, 1.6, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 3.8, 4.1, 4.2, 4.3, 4.4, 4.11, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 6.2, 6.3, 8.1, 8.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.9, 10.1, 10.2, 11.5, 12.3, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 20.4, 21.1, 21.2, 21.3_
  - [x] 5.2 Write the user's three headline property tests
    - Shared arbitraries in new `tests/helpers/candle-keeper-arbs.ts` (settings, filters, event lists, elapsed times, reachable states, raw timelines)
    - New `tests/property/candle-keeper-one-signal.property.test.ts`, real `SignalEngine`
    - **Property 1: Every run completes and becomes ready on one signal**
    - **Validates: Requirements 4.11, 20.4, 20.5, 10.7**
    - New `tests/property/candle-keeper-summary.property.test.ts`, real `ConsoleController` and `SignalEngine` with a fake clock
    - **Property 2: Summary repetitions equal the lit count and progress never goes down**
    - **Validates: Requirements 11.5, 11.6, 21.9, 21.10**
    - New `tests/property/candle-keeper-logic.property.test.ts`
    - **Property 3: One lantern per hold, never on the ring or clock**
    - **Validates: Requirements 4.1, 4.2, 4.3, 21.7, 21.8**
  - [x] 5.3 Write the other logic property tests in `tests/property/candle-keeper-logic.property.test.ts`
    - **Property 4: Create clamps the lantern count and hold threshold**
    - **Validates: Requirements 2.1, 2.2**
    - **Property 5: update is pure (input state unchanged)**
    - **Validates: Requirements 5.6, 6.3, 21.2**
    - **Property 6: Ring_Fill follows its piecewise definition and stays in range**
    - **Validates: Requirements 3.3, 5.2, 5.3, 5.4, 21.11**
    - **Property 7: Ring_Fill grows and drains only by the allowed sources**
    - **Validates: Requirements 20.2, 21.12, 21.13**
    - **Property 8: Flame_Size is the clamped ring step and never 0**
    - **Validates: Requirements 3.6, 3.8, 5.9, 21.11**
    - **Property 9: Candle_Pose matches the state**
    - **Validates: Requirements 3.4, 4.4, 5.7, 9.5**
    - **Property 10: Rest keeps the lit lanterns and the open-press rules hold**
    - **Validates: Requirements 3.1, 5.1, 5.5**
    - **Property 11: Celebration gating and ready monotonicity**
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.9, 10.1, 10.2, 10.5**
    - **Property 12: The reveal kind and language are fixed for the run**
    - **Validates: Requirements 8.1, 8.7**
  - [x] 5.4 Write the sound, mute and summary property tests
    - New `tests/property/candle-keeper-sound.property.test.ts`
    - **Property 17: Sound cues fire after the release, once per lantern, never during a hold**
    - **Validates: Requirements 13.2, 13.3, 13.4, 13.5, 13.11**
    - **Property 18: Lantern chime note data stays within the sound bounds**
    - **Validates: Requirements 13.6**
    - Extend `tests/property/candle-keeper-one-signal.property.test.ts`, real `SignalEngine` with a Mute_Window from each cue's start to 150 ms after its end
    - **Property 19: The game's own sound never ends a hold**
    - **Validates: Requirements 13.12**
    - Extend `tests/property/candle-keeper-summary.property.test.ts`
    - **Property 20: Summary active time and longest hold come from the tracker**
    - **Validates: Requirements 11.3, 11.4, 11.7**
    - **Property 21: A direct press is a single tap**
    - **Validates: Requirements 12.1, 12.2, 12.3**
  - [x] 5.5 Write the logic unit tests and the boundary check
    - New `tests/unit/candle-keeper-logic.test.ts`: create defaults (`NaN` target gives 1, 250 gives 100, threshold 100 gives 300); a hold lights one lantern and sets the ring to 1; an early release rests and keeps the lanterns; the ring waits `RING_REST_MS`, then drains; the next press continues the ring from the Rest; press and release in one update leave no open press; the chime waits for the release; the last hold drops a pending chime; a press during the celebration sets ready without lighting; zero, negative and non-finite elapsed times
    - Extend `tests/unit/beep.test.ts`: `CANDLE_KEEPER_JINGLE` has <= 8 notes, <= 2,500 ms, triangle or sine, peak gain <= 0.25, and differs from `GHOST_HOP_JINGLE`
    - Extend `tests/invariants/art-boundary.test.ts`: scan `skeleton/src/art/candle-keeper-tiles.ts`, `skeleton/src/art/candle-layout.ts` and `apps/candle-keeper/logic.ts` for Phaser imports and DOM use
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.3, 5.1, 5.2, 5.3, 10.1, 12.3, 13.2, 13.3, 13.7, 21.4, 21.5_

- [x] 6. Manifest and cartridge label art
  - [x] 6.1 Update `apps/candle-keeper/cartridge.json` and check the README
    - `labelColors` from console `PALETTE` hex: `background` `#261b52` (indigoDeep), `accent` `#ffd54f` (gold), `text` `#fff3cf` (cream); keep id, titles, therapy goals, best signals `sound` then `press`, and `labelArt: "candle"`; keep `index.html` and `main.ts` (the Standalone_Page opens with the cartridge inserted)
    - The README's Candle Keeper line has no medical claim and says "supports exercises set by a therapist" where it describes purpose
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 20.10_
  - [x] 6.2 Redraw the `candle` spine in `skeleton/src/console/art/sprites.ts`
    - A full custom 12x28 spine (like `CART_GHOST`) with a lit lantern in an icon area >= 8x10 art px: `ink` outline, `gold` glass, `pumpkin` or `gold` flame; only the 16 console sprite characters; every other spine and the default spine unchanged
    - Screenshot review: `--screens=home,highlight --viewports=1280x630,390x844`, all three modes; check the spine reads as a glowing lantern on the shelf and under the highlight
    - _Requirements: 18.1, 18.2, 18.3, 18.4_
  - [x] 6.3 Write the manifest and spine tests
    - New `tests/unit/candle-keeper-cartridge.test.ts`: the five files exist; the manifest validates and keeps every field of Requirement 1.2; every `labelColors` value is a `PALETTE` hex; `main.ts` inserts `candle-keeper`; the logic has `repetitions` and `isReadyForSummary`
    - Extend `tests/unit/sprites.test.ts`: the `candle` spine is 12x28, uses only console characters and has an `ink`-outlined lantern with `gold` glass and a `pumpkin` or `gold` flame; the other spines and the default spine are unchanged
    - _Requirements: 1.2, 1.3, 1.5, 1.6, 18.1, 18.2, 18.3, 18.4_

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck`, `npx vitest run` and `npm run build`; GHOST HOP and MUSIC BOX still build and run unchanged.

- [x] 8. Candle Keeper scene `apps/candle-keeper/scene.ts`
  - [x] 8.1 Rewrite the scene: world, path, house and wind
    - `Phaser.Scene` built from `{ getState, soundVolume, getViewSettings }`, following the Ghost Hop scene; reads both every frame; no keyboard, pointer, microphone or motion input; host camera viewport, zoom and bounds untouched; camera background from `GAME_PALETTE`; textures generated once from `gameTextureData` under normal and `:hc` keys (checked with `textures.exists`); whole art-pixel positions
    - The `GRAVEYARD` sky bands, stars, moon with its steady halo and clouds; >= 4 Parallax_Layers at fixed fractions with the ground and path at 1, covering the World_Bounds with no seam; the rising path from `candlePathLayout`; the old house with unlit windows right of the last stop and its chimney-smoke wisp
    - Wind: leaves drifting right to left behind every game element, grass sway on the ground, position and pose changes only, <= 3 frame changes per second
    - High contrast: HC palette, no Light_Pool, dither, Wind_Leaves or CRT-like effect. Reduced motion: no leaf drift, grass sway, smoke, star twinkle or drifting layer
    - Fix tile art in `skeleton/src/art/` if it looks wrong, keeping the task 1 and 2 tests green
    - Screenshot review: `--screens=playing --games=candle-keeper --viewports=1280x630,390x844,1920x1080,844x390`, all three modes; check the sky, the moon, the layer silhouettes, the path, the house, the leaves and the pixel grid
    - _Requirements: 1.7, 2.4, 2.7, 6.1, 6.4, 6.5, 7.8, 7.9, 14.1, 14.2, 14.3, 15.1, 15.2, 17.1, 20.1, 20.7, 20.8, 20.9_
  - [x] 8.2 Draw the lanterns, reveals, camera and HUD
    - One lantern per stop 1-N, lit for stops up to the `litCount` with a steady dithered Light_Pool switched on once (HC: `hcAccent` lit glass, `hcBg` unlit glass in an `hcInk` outline)
    - Reveals `revealAt(state.reveal, state.language, k)` on the tags of lit lanterns only, `kiro8` at glyph scale >= 2, >= 4.5:1 on the tag in normal mode, a `TEXT_PAIRS` pair on a solid backing in HC, kept until the run ends, text only
    - View_Offset toward `candleCameraOffset(layout, litCount)` in whole pixels within `SCROLL_MS` with no overshoot; a one-frame jump under reduced motion
    - HUD: `lanternIcon`, "lit / total" at glyph scale >= 2 and the design-system pixel meter (HC: `hcInk` or `hcAccent` on `hcBg`); a fresh state (play again) redraws from the Start_Stop with every lantern and window unlit, no reveal, no float and no sound
    - Any new string key in `skeleton/src/i18n/i18n.ts` in `en` and `pl`, and `tests/unit/i18n.test.ts` extended for it
    - Screenshot review: `--screens=playing,completion --games=candle-keeper --viewports=1280x630,390x844`, all three modes, `--lang=en` and `--lang=pl`; check the lanterns, the pools, the scroll framing and the HUD (reveal shots come with `ck-reveal` in task 10)
    - _Requirements: 2.4, 2.8, 2.9, 7.6, 7.7, 8.2, 8.3, 8.4, 8.6, 15.4, 15.5, 17.2, 20.3, 20.6, 20.11_
  - [x] 8.3 Animate the ghost, candle, ring, float, celebration and sound
    - HD ghost at the stop of the `litCount`; `lifted` starts `lift` in the same render, then loops `shield`; `resting` lowers to the `carry` rest frame, then loops `carry`; HC via `hdGhostSprite(frame, true)`
    - Candle_Flame from `candleFlames` at `flameSize(state)` on the drawn frame's `WICK_ANCHOR`, with a shape-only sway; Glow_Ring with `ringSegmentsLit(ringFill(state))` lit segments; ring and flame change only by growth, drain and the one reset (HC: solid `hcAccent` lit segments, `hcInk` outline unlit, on `hcBg`; flame in `hcAccent`)
    - On a larger `litCount` start the float in the same render along `floatPath` over `FLOAT_MS`, candle held up, with a short ember trail; at the float end light the lantern and show a 4-8 particle Spark_Puff ending within `SPARK_PUFF_MS`; a hold mid-float lights the target lantern at once and re-aims from the drawn position
    - Finale: light every house window once (also when ready comes before the Finale), one Happy_Loop <= `HAPPY_LOOP_MS` inside 320x240, then rest by the house; keep drawing under the Completion_View
    - Reduced motion: the float as a one-frame move or a <= 200 ms fade, static shield and `carry` poses, no flame sway, idle float, Spark_Puff or loop, one static happy pose; ring, flame, lighting, reveals, windows and sounds kept
    - Sound from `soundCues(prev, next)` through `getSharedBeepPlayer()` only: `playPhrase(lanternChime(index))` and `playPhrase(CANDLE_KEEPER_JINGLE)`; no AudioContext, music, wind or other sound; no failure wording or sound on a Rest
    - Screenshot review: `--screens=insert,playing,completion,summary --games=candle-keeper --viewports=1280x630,390x844`, all three modes; check the ghost silhouette and candle, the flame on the wick, the ring, the lit lanterns, the house windows and the summary
    - _Requirements: 2.5, 3.5, 3.6, 3.7, 4.5, 4.6, 4.7, 4.8, 4.9, 5.8, 5.9, 5.10, 6.6, 9.6, 9.7, 9.8, 9.10, 13.1, 13.8, 13.9, 13.10, 14.4, 14.5, 14.6, 14.7, 15.1, 15.3, 15.4, 20.1, 20.2, 20.4_

- [x] 9. Steering documents
  - [x] 9.1 Update the steering files
    - `.kiro/steering/design-system.md`, "Game art": a Candle Keeper note naming the Candle_Keeper_Tiles, `lift`, `shield` and the Wick_Anchor, stating that the ring and flame grow only while a press is open, wait `RING_REST_MS`, then drain during a Rest and reset once per lit lantern; add `lift` and `shield` to the HD ghost animation list and say `carry` has no drawn flame. "Sound": a hold game plays no sound while a press is open and its cues wait for the release. "The friendly ghost": list the Candle Keeper scene as an HD ghost user, no longer a user of the 16x16 console `GHOST`. Keep every palette hex
    - `.kiro/steering/tech.md` property 6: "Progress never goes down. The repetition count in the summary equals the number of accepted signals: accepted presses, or accepted holds in a hold game."
    - `.kiro/steering/one-signal-rules.md`: "Repetition count in the summary equals the number of accepted signals: accepted presses, or accepted holds in a hold game."
    - Leave `.kiro/steering/structure.md` unchanged
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6_
  - [x] 9.2 Extend `tests/unit/design-system-steering.test.ts`
    - The Candle Keeper note names `lift`, `shield` and the Wick_Anchor; the Sound section has the hold-game rule; `tech.md` and `one-signal-rules.md` contain the new wording; the existing checks still pass
    - _Requirements: 19.1, 19.2, 19.4, 19.5, 19.7_

- [x] 10. Screenshot harness `ck-*` scenario
  - [x] 10.1 Add the Candle Keeper scenario to `scripts/screenshots.mjs`
    - Screens for `--games=candle-keeper`: `ck-start` (ghost at the Start_Stop, unlit path to the dark house), `ck-holding` (mid-hold, `shield`, ring about half full), `ck-full` (ring full at the hold threshold, just before the float), `ck-float` (mid-float), `ck-rest` (after an early release, ring waiting or draining), `ck-scroll` (a 30-lantern path at a mid stop, settled), `ck-celebration` (house windows lit, during `CELEBRATION_MS`), `ck-reveal` (`stepReveal=numbers` and `letters`, honouring `--lang`, PL diacritics), `ck-completion` and `ck-summary` (with the longest hold)
    - Drive time with `page.clock.install()` before load and `page.clock.runFor(ms)`; holds with `page.keyboard.down('Space')` and `up('Space')` across the clock; state only through the settings link and signals; read timings from `apps/candle-keeper/logic.ts` or `skeleton/src/art/candle-layout.ts`; no debug URL parameter or production code path
    - Keep `SK_CHROMIUM_PATH`, `SK_PLAYWRIGHT_CORE`, `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` and output under `.screenshots/`; no machine path; update the header comment
    - Run the new screens at 1280x630 in normal mode, open the PNGs and fix the harness until every shot shows its intended state
    - _Requirements: 3.5, 4.5, 5.8, 7.4, 8.2, 9.7_
  - [x] 10.2 Extend `tests/invariants/screenshot-harness.test.ts`
    - The script lists the `ck-*` screens and uses `page.clock`; it still reads both env variables, has no absolute home or cache path and no install command; `package.json` still has no Playwright dependency or harness script
    - _Requirements: 20.9, 21.4_

- [x] 11. Final visual review
  - Run the full Candle Keeper matrix: `--games=candle-keeper` with `insert,playing,completion,summary` and every `ck-*` screen, plus `home,highlight,panel`; all three modes; the default viewports plus 1280x630 and 390x844; `--lang=en` and `--lang=pl`; also re-run `--games=ghost-hop --screens=gh-start,gh-celebration` at 1280x630 to confirm the shared art left GHOST HOP unchanged
  - Open every PNG; fix contrast, alignment, silhouettes, the pixel grid, parallax seams, CRT readability, ring and reveal legibility (PL diacritics), the scroll framing, the flame on the wick, the house and anything that flashes or looks scary; keep all tests green after each fix
  - Re-run the affected slices until they look right; copy selected shots with `--copy-to=docs/kiro-log/candle-keeper`
  - _Requirements: 2.4, 8.4, 14.3, 15.2, 17.1, 17.2, 17.6, 17.7, 20.1, 20.6, 20.8_

- [x] 12. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck`, `npx vitest run` and `npm run build`; every existing test still passes.

- [x] 13. Owner feedback: the ring over the head and a friendly backdrop
  - [x] 13.1 Move the Glow_Ring over the ghost's head in `skeleton/src/art/candle-layout.ts` and `skeleton/src/art/candle-keeper-tiles.ts`
    - `RING_CENTRE_IN_FRAME` over the head (replacing `RING_CENTRE_FROM_WICK`), `RING_RADIUS` 14, `RING_IN_FRAME`; `layout.rings` is the ring's box over each resting ghost; `candleFlightBand` counts the ring for rests and Floats only; `maxRise` 30 so the ring stays under the moon
    - Add the ring's little flame core (`ringCoreLit`, `ringCoreUnlit`, `ringCoreUnlitHc`)
    - Add Property 23 to `tests/property/candle-keeper-layout.property.test.ts` (bead and core clearance from every ghost and flame pixel, the ring above the frame on every Stop and Float) and the cores to the outline check
    - _Requirements: 22.1, 22.2, 22.3, 22.4_
  - [x] 13.2 Draw the ring over the head and the friendly backdrop in `apps/candle-keeper/scene.ts`
    - The ring and its core ride with the ghost's frame; the core lights while any segment is lit; gone in the Finale
    - The Start_Stump at the Start_Stop; the cottage, round trees and pumpkin patches from `NIGHT_WORLD`; the picket fence along the lawn; cottage, trees and patches left out in high contrast
    - Screenshot review: `--screens=ck-start,ck-holding,ck-full,ck-float,ck-rest,ck-celebration` at 1280x720 and 390x844, normal, high-contrast and reduced-motion
    - _Requirements: 3.6, 20.2, 22.1, 22.2, 22.5, 22.6, 23.1, 23.2, 23.3_

- [x] 14. The day look that follows the console's theme
  - [x] 14.1 Day tiles in `skeleton/src/art/candle-keeper-tiles.ts`
    - `lanternSprite(lit, highContrast, theme)`: the unlit glass shows the sky by day; `houseSprite(lit, theme)`: the dark windows show the sky by day, the lit windows glow as at night
    - Unit tests in `tests/unit/day-look.test.ts`: the shapes kept, the sky in the glass, high contrast unchanged
    - _Requirements: 24.2, 24.3_
  - [x] 14.2 Follow the theme in `apps/candle-keeper/scene.ts`
    - Read the look every frame; textures per look, generated on first use (the ground chunks too); the day world from `DAY_WORLD`; no stars by day
    - Screenshot review: `--modes=normal,day,high-contrast --screens=ck-holding,ck-celebration` at 1280x720 and 390x844
    - _Requirements: 24.1, 24.3, 24.4_

- [x] 15. Owner feedback: big letters, short sounds, the moon on top
  - [x] 15.1 Big lantern tags in `skeleton/src/art/candle-keeper-tiles.ts`, `skeleton/src/art/night-world.ts` and `skeleton/src/art/candle-layout.ts`
    - `TAG_REVEAL_SCALE` 4, `tagRevealScale`, `lanternTagWidth`, 46 px tags as wide as their reveal, the bare tag in dithered moonlit wood; `revealInk` (lifted marks, slanted acute) shared with GHOST HOP's clouds
    - The 17 x 76 lamp post; path spacing 92, `lanternDx` 46, `tagDy` 26; `layout.lanternTags` reserves the widest tag per index; `lanternTagRect`; both exported through the public API
    - Update `tests/unit/candle-keeper-tiles.test.ts` and the tag face check in `tests/property/art-game-sprites.property.test.ts`; Properties 13, 14 and 16 keep passing on the new path
    - _Requirements: 26.1, 26.2, 26.3, 26.4, 8.4, 8.5_
  - [x] 15.2 Light the lantern at the hold and draw the big tags in `apps/candle-keeper/scene.ts`
    - The lantern lights with its Spark_Puff in the render of the hold, then the ghost floats to it; tags from `lanternTagRect`, bare until lit, none when the run reveals nothing; ground details re-placed for the wider spacing
    - _Requirements: 25.2, 26.1, 26.2, 26.5_
  - [x] 15.3 A short sound is enough
    - `LANTERN_CHIME_MS` 160 in `apps/candle-keeper/logic.ts`; Property 24 in `tests/property/candle-keeper-short-sound.property.test.ts` (default filters, 300-400 ms signals, the sound-mode mute, signals during the Float)
    - _Requirements: 25.1, 25.3, 25.4, 13.6_
  - [x] 15.4 The sun and the moon on top
    - `SKY_DEPTH` clouds 2, halo 2.3, moon 3 in `skeleton/src/art/scene-layout.ts`; the scene draws the clouds behind the halo
    - _Requirements: 27.1_
  - [x] 15.5 The alphabet length and the screenshot harness
    - `scripts/screenshots.mjs` writes a scenario's own length into the link (`repetitionsAuto` off), so the default 26 / 32 lanterns apply elsewhere
    - Screenshot review: `--modes=normal,day,high-contrast --screens=ck-holding,ck-float,ck-celebration,ck-reveal` at 1280x720, 1024x768 and 390x844, `--lang=en` and `--lang=pl`
    - _Requirements: 28.1, 28.2_

## Notes

- All test sub-tasks are required and sit right after the code they test.
- Property numbers and titles are the Correctness Properties of design.md. Each property test uses fast-check with at least 100 runs and the tag `// Feature: candle-keeper, Property N: <title>`.
- Tests never import Phaser. `scene.ts` is checked by typecheck, build and the screenshot reviews.
- Two findings beyond design.md, handled in task 4.1: `tests/unit/settings-sync.test.ts` also imports the Candle Keeper placeholder, and `tests/invariants/one-signal.test.ts` feeds on-periods too short to reach any hold threshold, so it could never finish a hold game.
- The ring geometry (`RING_SEGMENTS`, segment positions, `ringSegmentsLit`) is written in task 1.1 so the tile test can check it; `candle-layout.ts` imports tile sizes, and the tiles import nothing from it, so there is no import cycle.
- Sub-tasks in one wave write disjoint files; the three `scene.ts` sub-tasks are in separate waves.
- Screenshot runs need `SK_CHROMIUM_PATH` and `SK_PLAYWRIGHT_CORE` set in your own shell. Nothing is installed and no machine path is committed.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3"] },
    { "id": 2, "tasks": ["1.4", "2.1"] },
    { "id": 3, "tasks": ["2.2"] },
    { "id": 4, "tasks": ["3"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["4.2"] },
    { "id": 7, "tasks": ["4.3", "5.1"] },
    { "id": 8, "tasks": ["5.2", "5.5", "6.1", "6.2"] },
    { "id": 9, "tasks": ["5.3", "5.4", "6.3"] },
    { "id": 10, "tasks": ["7"] },
    { "id": 11, "tasks": ["8.1"] },
    { "id": 12, "tasks": ["8.2"] },
    { "id": 13, "tasks": ["8.3"] },
    { "id": 14, "tasks": ["9.1", "10.1"] },
    { "id": 15, "tasks": ["9.2", "10.2"] },
    { "id": 16, "tasks": ["11"] },
    { "id": 17, "tasks": ["12"] },
    { "id": 18, "tasks": ["13.1"] },
    { "id": 19, "tasks": ["13.2"] },
    { "id": 20, "tasks": ["14.1"] },
    { "id": 21, "tasks": ["14.2"] },
    { "id": 22, "tasks": ["15.1"] },
    { "id": 23, "tasks": ["15.2", "15.3", "15.4"] },
    { "id": 24, "tasks": ["15.5"] }
  ]
}
```

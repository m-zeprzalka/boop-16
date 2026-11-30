# Implementation Plan: Ghost Hop

## Overview

The plan builds the pure shared game-art module `skeleton/src/art/` first (game palette, HD ghost frames, graveyard tiles and particles, then the pure row layout, camera offset, hop path and reveal helpers), testing each part right after it is written. `hopPath` and `HOP_MS` live in `skeleton/src/art/scene-layout.ts` with the other geometry helpers, and `apps/ghost-hop/logic.ts` re-exports them, so the design's logic exports stay true. Next come the additive contract extensions (`isReadyForSummary`, `getViewSettings`) with the controller and host edits, the `stepReveal` setting (codec, `GameSettings`, panel, i18n), and the beep player's pitch glide and phrase. Then the real Ghost Hop logic with its property tests (the two user properties, one gravestone per accepted press and progress never goes down, come first), the manifest and label art, the scene in three steps, the steering files, the ghost-hop screenshot scenario and a final visual review. All code is TypeScript (strict). Tests never import Phaser.

Existing tests stay green throughout. Tests that use `apps/ghost-hop/logic.ts` as a stand-in placeholder are pointed at the CANDLE KEEPER placeholder before the Ghost Hop logic changes, and the placeholder-logic property test drops `ghost-hop` at the same time. The design-system steering test is updated together with `design-system.md` (task 11), because updating it earlier would make it fail.

Every visual task ends with a screenshot review. Set `SK_CHROMIUM_PATH` (a headless Chromium already on the machine) and `SK_PLAYWRIGHT_CORE` (a `playwright-core` folder already on the machine) in your own shell, run `node scripts/screenshots.mjs` with the task's slice, open every PNG, fix what looks wrong (contrast, alignment, silhouettes, pixel grid, seams, clipped or unreadable text, flashing, anything scary) and re-run until the images look right. Never install anything, and never commit a machine path.

## Tasks

- [x] 1. Shared game-art module `skeleton/src/art/`
  - [x] 1.1 Implement the game palette in `skeleton/src/art/game-palette.ts`
    - `GameToken` = the 16 console `PaletteToken`s plus `mossDeep/Shade/Mid/Light`, `stoneDeep/Shade/Mid/Light`, `nightDeep/Shade/Mid/Light`, `warmDeep/Shade/Mid/Light`, with the hex and high-contrast values from the design table
    - `GAME_PALETTE`, `GAME_HIGH_CONTRAST` (the console tokens map as `HIGH_CONTRAST` does), `GAME_SPRITE_PALETTE` (the 16 console `SPRITE_PALETTE` characters kept, 16 new unique characters), `GAME_RAMPS` (moss, stone, nightSky, warmLight, shadow to light)
    - `gameHexOf(token, highContrast)` and `gameTextureData(sprite, highContrast)` returning the `{ data, palette }` shape of `spriteTextureData`
    - Import only from `skeleton/src/console/art/` (palette, sprites types); no Phaser, no DOM; leave `skeleton/src/console/art/` unchanged
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.12_
  - [x] 1.2 Write property test in `tests/property/art-game-palette.property.test.ts`
    - **Property 14: Game palette is well-formed**
    - **Validates: Requirements 16.2, 16.3, 16.4**
  - [x] 1.3 Write unit tests in `tests/unit/game-palette.test.ts`
    - Every hex and HC value of the design table; 32 distinct colours; each ramp gets lighter from shadow to light; `gameTextureData` of a console sprite equals `spriteTextureData` in both modes; HC mode swaps every colour to its HC value
    - _Requirements: 16.2, 16.3, 16.5_
  - [x] 1.4 Draw the HD ghost in `skeleton/src/art/ghost.ts`
    - `HdGhostAnim` (`idle`, `hopUp`, `hopAir`, `land`, `wave`, `happyLoop`, `carry`), `HD_GHOST` frames of 32x32 art px, `HD_GHOST_ANIMS` with one `AnimSpec` per animation (2-6 frames, frame 0 the calm rest; looping `idle` and `wave` at <= 3 fps)
    - Console ghost look: round dome head, wide body, three scalloped hem bumps, two big `ink` eyes, one `pumpkin` cheek mark under the left eye, ramp `dusk` to `mint` to `cream`, no mouth with teeth; a small round hand nub only in `wave` and `carry`; `carry` holds a candle
    - 1-px `ink` outline, moonlight from the top-left, original art only
    - _Requirements: 16.6, 16.7, 16.8, 16.10, 16.13, 16.14, 17.1, 17.2, 17.7, 20.7_
  - [x] 1.5 Draw the graveyard tiles and particles in `skeleton/src/art/graveyard.ts`
    - `GRAVEYARD`: sky bands with ordered (Bayer) dither and stars, a friendly moon >= 32 art px with a dithered halo, far hills, near hills, fence, ground with grass, grass tufts, the low mossy Start_Stone, >= 3 rounded gravestone variants with friendly carvings only (moon, star, pumpkin; no skull, bones, cross, name or date), smiling pumpkins (no sharp teeth) in unlit, lit and Glow states with dithered light pools, 4-frame star particle, firefly
    - Looping tile animations (star twinkle, firefly) as `AnimSpec`s in the shared list at <= 3 fps; no gradient, alpha edge, blur or anti-aliasing; 1-px `ink` outline on every Prop_Sprite
    - _Requirements: 16.9, 16.10, 16.13, 16.14, 17.1, 17.2, 17.3, 17.5, 17.6, 17.7, 20.7_
  - [x] 1.6 Write property test in `tests/property/art-game-sprites.property.test.ts`
    - Cover every sprite of `ghost.ts` and `graveyard.ts` and every animation in the shared list
    - **Property 15: Game sprites and animations are well-formed**
    - **Validates: Requirements 14.5, 16.6, 16.10, 16.13, 16.14, 17.1, 20.1**
  - [x] 1.7 Write unit tests in `tests/unit/hd-ghost.test.ts`
    - Every frame 32x32; all seven animations present; two `ink` eye blocks and a `pumpkin` cheek pixel in every frame; opaque pixels outside the body span appear only in `wave` and `carry` frames
    - _Requirements: 16.6, 16.7, 16.8_
  - [x] 1.8 Write unit tests in `tests/unit/graveyard-tiles.test.ts`
    - All listed tiles exist; >= 3 gravestone variants; the moon is >= 32 px wide; the three pumpkin states share one size; the star particle has 4 frames; sky bands use only the night-sky ramp and star colours
    - _Requirements: 16.9, 17.3_
  - [x] 1.9 Implement the pure geometry and reveal helpers in `skeleton/src/art/scene-layout.ts`
    - Add `export type StepReveal = 'none' | 'numbers' | 'letters'` to `skeleton/src/cartridge.ts` (type only) and import it type-only
    - `rowLayout(count)`: whole-pixel Start_Stone, gravestone, pumpkin and reveal positions (reveal rects sized from `measureText` at glyph scale 2 plus a solid backing), the resting-ghost rect per position and the World_Bounds, using the sprite sizes from 1.4 and 1.5; a world <= 320 px is centred
    - `cameraOffset(layout, position)`, `GRAVESTONE_VARIANTS` (>= 3) and the variant rule `(index - 1) mod GRAVESTONE_VARIANTS`, the screen-fixed progress HUD rect that no reveal can reach
    - `HOP_MS = 350` and `hopPath(hopClockMs, fromX, toX)` with an eased, non-decreasing x
    - `EN_ALPHABET` (26), `PL_ALPHABET` (32) and `revealAt(kind, language, index)` returning only `kiro8` glyphs
    - _Requirements: 2.4, 3.4, 3.8, 6.1, 6.2, 6.3, 6.4, 7.1, 7.2, 7.3, 7.4, 7.5, 7.10, 7.12, 16.11, 21.3_
  - [x] 1.10 Write property test in `tests/property/ghost-hop-reveal.property.test.ts`
    - **Property 8: Reveal sequence is total, deterministic and glyph-covered**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.12**
  - [x] 1.11 Write property test in `tests/property/ghost-hop-reveal-placement.property.test.ts`
    - **Property 10: Reveals never overlap other row elements**
    - **Validates: Requirements 7.10**
  - [x] 1.12 Write property test in `tests/property/ghost-hop-camera.property.test.ts`
    - **Property 11: Camera offset keeps the view in bounds and frames the next stone**
    - **Validates: Requirements 2.4, 6.1, 6.2, 6.3, 6.4**
  - [x] 1.13 Write property test in `tests/property/ghost-hop-hop-path.property.test.ts`
    - **Property 6: hopPath advances monotonically**
    - **Validates: Requirements 3.4, 3.8**
  - [x] 1.14 Write unit tests in `tests/unit/scene-layout.test.ts`
    - Count 1 and a short row are centred with offset 0; a 40-stone row scrolls; `revealAt('numbers', 'en', 100)` is `'100'`; letter 27 wraps to `A` in EN; PL index 2 is `Ą` and index 32 is `Ż`; `none` gives `''`
    - _Requirements: 6.2, 7.2, 7.3, 7.4, 7.5_
  - [x] 1.15 Export the module through `skeleton/src/art/index.ts` and `skeleton/src/index.ts`
    - Re-export the palette, ghost, graveyard and scene-layout values and types, and the `StepReveal` type from `cartridge.ts`; keep `skeleton/src/index.ts` free of static Phaser imports
    - _Requirements: 16.1_
  - [x] 1.16 Extend the invariant tests `tests/invariants/art-boundary.test.ts` and `tests/invariants/public-api.test.ts`
    - Art boundary: scan `skeleton/src/art/**` and `apps/ghost-hop/logic.ts` for Phaser imports and DOM use; keep the `KIRO-8` only-in-`brand.ts` check
    - Public API: `GAME_PALETTE`, `HD_GHOST`, `HD_GHOST_ANIMS`, `GRAVEYARD`, `rowLayout`, `cameraOffset`, `hopPath`, `revealAt` are exported; still no static Phaser import
    - _Requirements: 16.1, 21.5, 21.6_

- [x] 2. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck` and `npx vitest run`.

- [x] 3. Contract extensions, controller and host
  - [x] 3.1 Extend the contract in `skeleton/src/cartridge.ts`
    - Optional `isReadyForSummary?(state): boolean` on `GameLogic`; `ViewSettings { highContrast; reducedMotion }`; `getViewSettings: () => ViewSettings` added to the `GameSceneCtor` args beside `getState` and `soundVolume`; keep `import type Phaser`
    - Export `ViewSettings` from `skeleton/src/index.ts`
    - _Requirements: 10.1, 12.1, 12.4, 12.5_
  - [x] 3.2 Point placeholder-dependent tests at the CANDLE KEEPER placeholder
    - `tests/property/placeholder-logic.property.test.ts`: drop `ghost-hop`, keep `candle-keeper` and `music-box`
    - `tests/property/console-flow.property.test.ts`, `tests/unit/console-controller.test.ts`, `tests/unit/settings-sync.test.ts`: import the placeholder from `apps/candle-keeper/logic`; keep the loader-path assertions as they are
    - _Requirements: 21.7_
  - [x] 3.3 Implement ready-gated completion in `skeleton/src/console/console-controller.ts`
    - `readyForSummary(logic, state)` falls back to `isComplete`; open the Completion_Scanner only on ready; keep stepping the game while complete and not ready
    - Pass `press` events to the Session_Tracker only when the receiving state was not complete; always pass `release`, `hold` and elapsed time
    - `targetReached` is also true when ejecting while complete but not ready; no signature change; the panel-open early return still withholds elapsed time
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 11.3, 11.4, 11.5_
  - [x] 3.4 Pass live view settings in `skeleton/src/console/phaser-host.ts`
    - Track `reducedMotion` beside `highContrast` in `setViewSettings`; construct the scene with `getViewSettings: () => ({ highContrast, reducedMotion })`; leave `MountOptions`, the camera setup and `createPhaserHost` unchanged
    - No Phaser-free unit test is possible here; `npm run typecheck` and the mode screenshots in task 10 verify it
    - _Requirements: 12.2, 12.4_
  - [x] 3.5 Extend unit tests in `tests/unit/console-controller.test.ts`
    - Fake logic with `isReadyForSummary`: the completion view opens only on ready, stepping continues meanwhile, the panel open pauses elapsed time, eject while complete marks the target reached, a press that makes it ready is not counted and picks no choice
    - Fake logic without `isReadyForSummary` keeps the old completion behaviour
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 11.3, 11.4, 11.5_

- [x] 4. Step reveal setting, panel and i18n
  - [x] 4.1 Add `stepReveal` to `skeleton/src/settings/console-settings.ts`
    - Field with default `none`; `clampConsoleSettings` coerces anything else than `numbers`/`letters` to `none`; encode `reveal=<value>` after `sens`, only when not `none`; decode a missing or invalid `reveal` as `none`; keep `v=1`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.7, 8.11_
  - [x] 4.2 Extend property test in `tests/property/console-settings.property.test.ts`
    - Add `stepReveal` to the settings arbitraries here and in `tests/property/settings-resolver.property.test.ts`
    - **Property 12: Settings round-trip and decode safely with stepReveal**
    - **Validates: Requirements 8.2, 8.3, 8.5, 8.6, 8.7**
  - [x] 4.3 Extend unit tests in `tests/unit/console-settings.test.ts` and `tests/unit/settings-store.test.ts`
    - `reveal` comes right after `sens`; omitted for `none`; `reveal=foo` decodes to `none`; a pre-feature `v=1` link decodes to `none` with every other field unchanged; the store keeps `reveal` only inside the stored query string
    - Fix full-settings fixtures in `tests/unit/panel-link.test.ts` and `tests/unit/settings-resolver.test.ts` only if they now fail
    - _Requirements: 8.2, 8.3, 8.4, 8.11_
  - [x] 4.4 Thread `stepReveal` through `skeleton/src/settings/settings-sync.ts` and `skeleton/src/console/panel-reducer.ts`
    - `diffSettings` gains a `stepReveal` flag included in `any`; the reducer validates `stepReveal` against `none`, `numbers`, `letters`
    - _Requirements: 8.9, 8.10_
  - [x] 4.5 Extend unit tests in `tests/unit/settings-sync.test.ts` and `tests/unit/panel-reducer.test.ts`
    - The diff flags a `stepReveal` change; the reducer accepts the three values and rejects others; add `stepReveal` to `tests/property/panel-reducer.property.test.ts` arbitraries if it builds full settings
    - _Requirements: 8.9, 8.10_
  - [x] 4.6 Add `stepReveal` to `GameSettings` and pass it from the controller
    - `skeleton/src/cartridge.ts`: required `stepReveal: StepReveal` on `GameSettings`; `skeleton/src/console/console-controller.ts#toGameSettings` passes `settings.stepReveal`
    - Add `stepReveal: 'none'` to the bare `GameSettings` literals in `tests/invariants/one-signal.test.ts`, `tests/property/placeholder-logic.property.test.ts` and `tests/property/console-flow.property.test.ts`
    - _Requirements: 8.8, 8.10_
  - [x] 4.7 Extend unit tests in `tests/unit/console-controller.test.ts`
    - `create` receives the current `stepReveal`; a change while a game runs keeps the running state and reaches the next `create` (play again)
    - _Requirements: 8.8, 8.10_
  - [x] 4.8 Add the reveal strings to `skeleton/src/i18n/i18n.ts`
    - `control.stepReveal`, `control.stepReveal.none`, `control.stepReveal.numbers`, `control.stepReveal.letters`, `control.stepReveal.desc` (one sentence) in EN and PL; no medical claim; only `kiro8` glyphs
    - _Requirements: 8.9, 8.12, 20.9_
  - [x] 4.9 Extend unit tests in `tests/unit/i18n.test.ts`
    - The five keys exist, are non-empty and share placeholder names in EN and PL; no medical wording
    - _Requirements: 8.12, 20.9_
  - [x] 4.10 Add the step-reveal choice to `skeleton/src/console/therapist-panel-view.ts`
    - A third `buildChoice` group (none, numbers, letters) with the localized description; always shown; keep the props, focus trap, 44 px targets and the reducer contract
    - Screenshot review: `--screens=panel --viewports=1280x630,390x844`, all three modes, `--lang=en` and `--lang=pl`; check the new group's alignment, wrapping and focus outline
    - _Requirements: 8.9_

- [x] 5. Beep player pitch glide and phrase
  - [x] 5.1 Extend `skeleton/src/console/beep.ts`
    - `BeepOptions.endFrequency`: `setValueAtTime(frequency)` then `exponentialRampToValueAtTime(endFrequency)` over the beep
    - `PhraseNote` and `playPhrase(notes)`: schedule each note on the shared context clock with peak gain <= 0.25 before the one limiter; report one `SoundInterval` from the first note's start to the last note's end; schedule nothing at volume 0; never create a second `AudioContext`
    - Export `PhraseNote` from `skeleton/src/index.ts`; existing members unchanged
    - _Requirements: 15.2, 15.3, 15.6, 15.8_
  - [x] 5.2 Write property test in `tests/property/beep-phrase.property.test.ts`
    - Fake `AudioContext` and clock through `BeepPlayerDeps`
    - **Property 18: Phrase playback reports one covering interval**
    - **Validates: Requirements 15.3**
  - [x] 5.3 Write unit tests in `tests/unit/beep.test.ts`
    - A glide schedules the start then the end frequency; no glide without `endFrequency`; `playPhrase` reports exactly one interval; volume 0 schedules no note and reports nothing; per-note peak gain <= 0.25; plain `beep` behaves as before
    - _Requirements: 15.2, 15.3, 15.8_

- [x] 6. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck`, `npx vitest run` and `npm run build`; CANDLE KEEPER and MUSIC BOX still build and run unchanged.

- [x] 7. Ghost Hop logic
  - [x] 7.1 Replace the placeholder in `apps/ghost-hop/logic.ts`
    - `GhostHopState`, `logic: GameLogic<GhostHopState>` with `create`, `update`, `progress`, `isComplete`, `isReadyForSummary` as in the design; re-export `HOP_MS` and `hopPath` from the public API; `IDLE_WAIT_MS`, `WAVE_MS`, `CELEBRATION_MS`, `SCROLL_MS`, `STAR_PUFF_MS`, `HAPPY_LOOP_MS`
    - Only `press` matters; each press below the count moves one stone and resets the hop and idle clocks; a press while complete and not ready sets ready; the celebration clock reaches `CELEBRATION_MS` to set ready; ready stays true; non-finite or non-positive elapsed counts as 0; never mutate the input; no fail state, penalty or run-ending timer
    - `soundCues(prev, next)`; pure `boingTone(position)` (triangle, 100-160 ms, start `440 + 40 * (position % 8)` Hz, glide end) and `GHOST_HOP_JINGLE` (original music-box phrase, <= 8 notes, <= 2,500 ms, triangle or sine) as `PhraseNote`s
    - Import only from `skeleton/src/index.ts`; no Phaser, no DOM
    - Bridge the current `apps/ghost-hop/scene.ts` to the new state (`position`, `gravestones`) with the smallest edit so typecheck and build stay green until task 10.1 replaces it
    - _Requirements: 1.1, 1.4, 1.6, 2.1, 2.2, 3.1, 3.2, 3.9, 4.1, 5.1, 5.2, 5.3, 5.4, 7.6, 9.1, 9.2, 9.3, 10.7, 10.8, 10.9, 11.1, 11.2, 15.4, 15.5, 15.9, 16.11, 20.3, 20.8, 21.1, 21.2, 21.3_
  - [x] 7.2 Write property test in `tests/property/ghost-hop-press-count.property.test.ts`
    - User property: progress grows by exactly one gravestone per accepted press
    - **Property 1: Hop count equals the clamped press count**
    - **Validates: Requirements 2.1, 2.2, 3.1, 3.2, 21.8**
  - [x] 7.3 Write property test in `tests/property/ghost-hop-progress.property.test.ts`
    - User property: progress never goes down
    - **Property 4: Progress is the position fraction and never decreases**
    - **Validates: Requirements 3.8, 3.9, 20.3, 21.9, 21.10**
  - [x] 7.4 Write property test in `tests/property/ghost-hop-release-hold.property.test.ts`
    - **Property 2: Release and hold events change nothing**
    - **Validates: Requirements 4.1, 4.2**
  - [x] 7.5 Write property test in `tests/property/ghost-hop-purity.property.test.ts`
    - **Property 3: Update is pure (input state unchanged)**
    - **Validates: Requirements 21.1, 21.2**
  - [x] 7.6 Write property test in `tests/property/ghost-hop-idle-wave.property.test.ts`
    - **Property 5: Idle wave follows the idle clock**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.8**
  - [x] 7.7 Write property test in `tests/property/ghost-hop-completion.property.test.ts`
    - **Property 7: Completion and ready behave correctly**
    - **Validates: Requirements 9.1, 9.2, 9.3, 10.7, 10.8, 10.9, 11.1, 11.2**
  - [x] 7.8 Write property test in `tests/property/ghost-hop-reveal-fixed.property.test.ts`
    - **Property 9: The reveal kind and language are fixed for the run**
    - **Validates: Requirements 7.6, 8.10**
  - [x] 7.9 Write property test in `tests/property/ghost-hop-sound-cues.property.test.ts`
    - **Property 13: Sound cues mark hops and one jingle**
    - **Validates: Requirements 15.3, 15.9, 15.10**
  - [x] 7.10 Write invariant property test in `tests/invariants/ghost-hop-one-signal.test.ts`
    - Real `SignalEngine`, targets 1-100, all filter settings in range
    - **Property 16: Every run completes and becomes ready on one signal**
    - **Validates: Requirements 10.8, 20.4**
  - [x] 7.11 Write invariant property test in `tests/invariants/ghost-hop-summary.test.ts`
    - Real `ConsoleController` with a fake clock and the Ghost Hop logic, random raw on/off timelines including presses during the celebration
    - **Property 17: Summary repetitions equal the final position**
    - **Validates: Requirements 11.3, 11.6, 21.11**
  - [x] 7.12 Write unit tests in `tests/unit/ghost-hop-logic.test.ts`
    - Create defaults (`NaN` target gives 1, 250 gives 100); one press hops once; the completing press sets complete, progress 1 and clock 0; a celebration press sets ready without moving; ready after exactly `CELEBRATION_MS`; zero, negative and non-finite elapsed; `boingTone` frequencies, type and duration; `GHOST_HOP_JINGLE` note count, length, waveform and gain
    - _Requirements: 2.1, 2.2, 3.1, 9.1, 9.3, 11.1, 15.4, 15.5_

- [x] 8. Ghost Hop manifest and label art
  - [x] 8.1 Update `apps/ghost-hop/cartridge.json`
    - `labelColors`: background `#261b52`, accent `#ff8f2e`, text `#fff3cf`; keep id, titles, therapy goals, best signals and `labelArt: "ghost"`; leave `main.ts` and `index.html` as they are (standalone page still opens with the cartridge inserted)
    - _Requirements: 1.2, 1.3, 1.5_
  - [x] 8.2 Write unit tests in `tests/unit/ghost-hop-cartridge.test.ts`
    - The manifest validates and keeps every field of Requirement 1.2; every `labelColors` value is a console `PALETTE` hex; `main.ts` opens the console with `standaloneCartridgeId: 'ghost-hop'`
    - _Requirements: 1.2, 1.3, 1.5_
  - [x] 8.3 Redraw the `ghost` spine `CART_GHOST` in `skeleton/src/console/art/sprites.ts`
    - Ghost (both eyes visible) above a gravestone as two separate `ink`-outlined shapes in an icon area >= 8x10 art px; still 12x28 and only the 16 console sprite characters; every other spine and the default spine unchanged
    - Screenshot review: `--screens=home,highlight --viewports=1280x630,390x844`, all three modes; check the spine reads as a ghost over a stone on the shelf and under the highlight
    - _Requirements: 18.1, 18.2, 18.3, 18.4_
  - [x] 8.4 Extend unit tests in `tests/unit/sprites.test.ts`
    - `ghost` spine is 12x28, uses only console characters, has two `ink` eye pixels inside the ghost shape and a separate outlined stone; the other spines and the default spine equal their rows from before the redraw
    - _Requirements: 18.1, 18.2, 18.3, 18.4_

- [x] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck`, `npx vitest run` and `npm run build`.

- [x] 10. Ghost Hop scene `apps/ghost-hop/scene.ts`
  - [x] 10.1 Rewrite the scene with the backdrop, parallax, moon and lighting
    - `Phaser.Scene` built from `{ getState, soundVolume, getViewSettings }`; reads `getState()` and `getViewSettings()` every frame; no keyboard, pointer, microphone or motion input; leaves the host camera viewport, zoom and bounds untouched; camera background from `GAME_PALETTE`
    - Textures generated once with `gameTextureData` under normal and `:hc` keys (`textures.exists` check); whole art-pixel positions
    - Layers: dithered night sky with stars (fraction 0, twinkle <= 1 Hz), moon with steady halo pool (~0.1), far hills (~0.25), fence and trees (~0.5), ground and path (1), foreground grass; each layer offset rounded to whole pixels, covering the World_Bounds for counts 1-100 with no seam
    - High contrast: HC colours, no light pool, dither or CRT-like effect. Reduced motion: no twinkle or drifting element
    - Fix art in `skeleton/src/art/` if a tile looks wrong, keeping the task 1 tests green
    - Screenshot review: `--screens=playing --games=ghost-hop --viewports=1280x630,390x844,1920x1080,844x390`, all three modes; check the sky dither, the moon, the layer silhouettes and the pixel grid
    - _Requirements: 1.7, 2.3, 2.6, 6.7, 6.8, 6.9, 12.3, 13.3, 14.1, 14.2, 17.3, 17.4, 20.1, 20.6, 20.7_
  - [x] 10.2 Draw the row, pumpkins, reveals, camera and HUD
    - Start_Stone and gravestones from `rowLayout` with the variant rule; a pumpkin per gravestone (unlit, lit for reached stones, Glow switched on once at completion and kept steady) with steady dithered pools (none in HC; HC faces `hcBg` unlit, `hcAccent` lit or glowing)
    - Reveals from `revealAt` on reached stones only, `kiro8` at glyph scale >= 2 in a `TEXT_PAIRS` pair on a solid backing (`hcInk`/`hcAccent` on `hcBg` in HC), kept until the run ends, text only
    - View_Offset toward `cameraOffset` in whole pixels within `SCROLL_MS` with no overshoot; one-frame jump under reduced motion
    - HUD: pumpkin icon, "reached / total" at glyph scale >= 2 and the design-system pixel meter; a new state (play again) redraws from the Start_Stone with every pumpkin unlit and no reveal
    - Screenshot review: `--screens=playing,completion --games=ghost-hop --viewports=1280x630,390x844`, all three modes, with `reveal=numbers` and `reveal=letters` links in EN and PL; check stone variants, pumpkin faces, reveal legibility under the CRT and PL letters
    - _Requirements: 2.3, 2.4, 2.7, 2.8, 6.5, 6.6, 6.9, 7.7, 7.8, 7.9, 7.11, 9.4, 14.3, 14.4, 17.4, 20.1, 20.2, 20.5_
  - [x] 10.3 Animate the ghost, particles, idle wave, celebration and sound
    - HD ghost idle float above its stone (none under reduced motion); on a larger position start the hop and the boing in the same render: arc along `hopPath` over `HOP_MS` with take-off stretch, in-air pose and landing squash; a press mid-hop lights the pumpkin the running hop was heading to and re-aims from the drawn position; landing lights the pumpkin and shows a 4-8 particle star puff ending within `STAR_PUFF_MS`
    - Idle wave from `idleWaveActive` at <= 3 frame changes per second, pose changes only (one static pose under reduced motion)
    - Celebration: Glow on all pumpkins, one happy loop <= `HAPPY_LOOP_MS` fully inside 320x240, then rest above the last stone; reduced motion shows one static happy pose with no loop or particles; keep drawing under the Completion_View
    - Sound from `soundCues` through `getSharedBeepPlayer()` only: `boingTone(position)` with `endFrequency`, `GHOST_HOP_JINGLE` via `playPhrase` once; no background music; boing, lighting, Glow, reveals and jingle kept under reduced motion; reduced motion hop is a one-frame move or a <= 200 ms fade
    - Screenshot review: `--screens=insert,playing,completion,summary --games=ghost-hop --viewports=1280x630,390x844`, all three modes; check the ghost silhouette, eyes and cheek, landing pose, glow and the summary
    - _Requirements: 2.5, 3.3, 3.4, 3.5, 3.6, 3.7, 5.5, 5.6, 5.7, 9.4, 9.5, 9.6, 9.7, 9.8, 12.3, 13.1, 13.2, 13.3, 13.4, 15.1, 15.4, 15.6, 15.7, 15.8, 20.1, 20.2_

- [x] 11. Steering documents
  - [x] 11.1 Update `.kiro/steering/design-system.md`
    - Console keeps 16 colours; Game_Scenes and `skeleton/src/art/` may use the 32-colour game palette; list the 16 game tokens with hex and HC values
    - Allow layered parallax, dithered light pools, small particles, the 32x32 HD ghost with 2-6 frames per animation and Pose_Sequences; looping animations <= 3 changes per second, signal-started Pose_Sequences may change faster because their frames keep the same colours and do not flash
    - Allow one end-of-game jingle (<= 8 notes, <= 2,500 ms) and the boing with a pitch glide (100-160 ms) beside the blip and two-note chime rules
    - Name `skeleton/src/art/` as the source of truth for game art; add `skeleton/src/art/**` to `fileMatchPattern`
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5_
  - [x] 11.2 Update unit test `tests/unit/design-system-steering.test.ts`
    - The pattern list is `["apps/**", "skeleton/src/console/**", "skeleton/src/art/**", "index.html", "debug.html"]`; every `GAME_PALETTE` and `GAME_HIGH_CONTRAST` hex appears in the file; existing checks kept
    - _Requirements: 19.7_
  - [x] 11.3 Update `.kiro/steering/structure.md`
    - List `skeleton/src/art/` as the pure shared game-art module exported through `skeleton/src/index.ts`; keep `skeleton/src/console/art/` for console art
    - _Requirements: 19.6_

- [x] 12. Screenshot harness ghost-hop scenario
  - [x] 12.1 Add the ghost-hop scenario to `scripts/screenshots.mjs`
    - New screens for `--games=ghost-hop`: `gh-start`, `gh-hop` (a frame after a press), `gh-wave` (after `page.clock.runFor(10_000)` with no press), `gh-scroll` (`reps=40` at a mid position), `gh-celebration` (during `CELEBRATION_MS`), `gh-reveal` (one shot each for `reveal=numbers` and `reveal=letters`, honouring `--lang`)
    - Drive time with `page.clock.install()` before load and `page.clock.runFor(ms)`; set state only through the settings link and signals; add no debug URL parameter or code path to production
    - Keep reading `SK_CHROMIUM_PATH` and `SK_PLAYWRIGHT_CORE`, `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`, output under `.screenshots/`; no machine path in the file; update the header comment
    - Run the new screens at 1280x630 in normal mode, open the PNGs and fix the harness until every shot shows its intended state
    - _Requirements: 5.5, 6.5, 7.7, 9.5_
  - [x] 12.2 Extend invariant test `tests/invariants/screenshot-harness.test.ts`
    - The script lists the new screens and uses `page.clock`; still reads both env variables, has no absolute home or cache path and no install command; `package.json` still has no Playwright dependency or harness script
    - _Requirements: 20.8_

- [x] 13. Final visual review
  - Run the full ghost-hop matrix: `--games=ghost-hop` with `insert,playing,completion,summary` and every `gh-*` screen, plus `home,highlight,panel`; all three modes; the default viewports plus 1280x630 and 390x844; `--lang=en` and `--lang=pl`
  - Open every PNG; fix contrast, alignment, silhouettes, the pixel grid, parallax seams, CRT readability, reveal legibility (PL diacritics), the scroll framing, the glow and anything that flashes or looks scary; keep all tests green after each fix
  - Re-run the affected slices until they look right; copy selected before/after shots with `--copy-to=docs/kiro-log/ghost-hop`
  - _Requirements: 2.3, 7.9, 13.1, 14.1, 14.2, 17.4, 20.1, 20.5, 20.7_

- [x] 14. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck`, `npx vitest run` and `npm run build`; every existing test still passes.

- [x] 15. Art polish pass: composition and carved reveals
  - [x] 15.1 Fill the night scene in `skeleton/src/art/graveyard.ts` and `apps/ghost-hop/scene.ts`
    - Raise the horizon and give the mid layers real presence: larger rolling hills, a bigger friendly chapel with a lit round window, two or three crooked trees with full silhouettes, the iron fence at a readable height
    - Add slow drifting clouds in ordered dither across the moon's halo (whole-pixel steps, no brightness change faster than 3 per second) and framing elements at the screen edges (a branch from the top corner, bushes or a lantern post in the foreground) that never cover the row, the ghost, the reveals or the HUD
    - Keep the 32-colour game palette, one moonlight from the top-left, parallax in whole pixels, seamless tiling, HC and reduced-motion rules
    - Screenshot review: `--games=ghost-hop --screens=gh-start,gh-scroll,gh-celebration`, 1280x630 and 390x844, normal, high-contrast and reduced-motion
    - _Requirements: 2.1, 2.3, 16.1, 20.1_
  - [x] 15.2 Carve the reveals into the stone in `skeleton/src/art/graveyard.ts` and `apps/ghost-hop/scene.ts`
    - Replace the gold plates with letters and numbers engraved into the stone face: a recessed `ink` stroke with a 1-px stone-light edge on the lower right and a faint warm glow from the lit pumpkin; still legible at glyph scale 2 for 1-3 digits and every PL diacritic
    - Keep the 2-step reveal with no flash; high contrast keeps white on black
    - Extend the existing reveal fit tests if the engraving changes the footprint
    - Screenshot review: `--games=ghost-hop --screens=gh-reveal`, 1280x630 and 390x844, normal and high-contrast, `--lang=en` and `--lang=pl`
    - _Requirements: 7.1, 7.9, 20.1_
  - [x] 15.3 Checkpoint and curated shots
    - Run `npm run typecheck`, `npm test`, `npm run test:invariants`, `npm run build`; replace the curated shots in `docs/kiro-log/ghost-hop/` with the polished versions
    - _Requirements: 20.1_
  - [x] 15.4 Keep the framing branch off the moon in `apps/ghost-hop/scene.ts`
    - The screen-fixed corner branch crosses the moon's face on short rows, because the moon drifts with the parallax offset; for every row length 1-100 and every camera offset, the branch, clouds in front and any framing element never overlap the moon disc (place them from the moon's actual drawn rect, or clamp the moon's drift range)
    - Add a pure helper for the framing rects with a property test over row lengths and offsets (no overlap with the moon disc, the HUD, the row, the hop path)
    - Screenshot review: `--games=ghost-hop --screens=gh-start,gh-reveal,gh-scroll,gh-celebration` at 1280x630 and 390x844; refresh the affected curated shots
    - _Requirements: 2.1, 20.1_

- [x] 16. Friendly pumpkin row and autumn night, no graves
  - [x] 16.1 Redraw the shared world in `skeleton/src/art/night-world.ts` (renamed from `graveyard.ts`)
    - Replace the chapel with a cosy cottage with lit windows, the bare trees with round green and autumn trees, the iron fence with a whitewashed picket fence, and add a pumpkin patch; keep the moon, stars, night clouds, fireflies, hills, ground and path
    - Draw the big Step_Pumpkins (`stepPumpkinSprite`, 3 smiling variants, 44x36) in three looks with one silhouette: dark and moonlit, lit from inside, the finale glow; their steady glow ring `stepHalo` and wider light pools; the Start_Stump (`stumpSprite`); the Reveal_Cloud (`revealCloud`)
    - Keep `pumpkinSprite` unchanged (other games use it); `GRAVEYARD` was first kept as an alias of `NIGHT_WORLD`, then removed once Pumpkin Catch read `NIGHT_WORLD`
    - _Requirements: 16.9, 17.5, 17.6, 22.1, 22.2, 22.4, 22.5, 22.6_
  - [x] 16.2 Re-lay the row in `skeleton/src/art/scene-layout.ts` and rename the count in `apps/ghost-hop/logic.ts`
    - Step pumpkins 44x36 standing on the path, the stump 36x18, `REVEAL_CLOUD` and `revealCloudWidth` (30 px for any letter, 44 px for "100"), each cloud 3 px over the resting ghost; `STEP_VARIANTS`, `stepVariant`; `GhostHopState.steps`, `MIN_STEPS`, `MAX_STEPS`
    - Update the unit, property and invariant tests to the new names; add the clouds-over-their-step property and the Property 20 checks
    - _Requirements: 6.1, 7.7, 7.10, 21.8, 22.3, 22.4_
  - [x] 16.3 Draw the new row in `apps/ghost-hop/scene.ts`
    - Each step pumpkin unlit until its hop lands, then lit with its glow ring and pool; the finale glow; the clouds in two steps; the ghost's shadow on the top of the step; the cottage, trees and pumpkin patches in their parallax bands, left out in high contrast
    - Screenshot review: `--screens=gh-start,gh-hop,gh-scroll,gh-celebration,gh-reveal` at 1280x720 and 390x844, normal, high-contrast and reduced-motion, `--lang=en` and `--lang=pl`
    - _Requirements: 2.3, 3.5, 9.4, 13.4, 14.3, 22.1, 22.2, 22.3, 22.6_
  - [x] 16.4 Steering and harness notes
    - `product.md`, `design-system.md`, `structure.md` and `one-signal-rules.md` describe the autumn night and say no graves; the gh-* scenario notes in `scripts/screenshots.mjs` name the pumpkins and the stump
    - Run `npm run typecheck`, `npm test` and `npm run build`
    - _Requirements: 19.1, 22.1_

- [x] 17. A sunny day look that follows the console's theme
  - [x] 17.1 Add the Day_Palette and the look of a scene in `skeleton/src/art/game-palette.ts`
    - `GAME_DAY_PALETTE` (console tokens unchanged, ramp tokens sunlit), an optional `theme` on `gameHexOf`, `gameToInt`, `gameContrastRatio` and `gameTextureData` with high contrast over it; `GameLook`, `gameLook`, `lookHexOf`, `lookToInt`, `lookTextureData`, `lookKeySuffix`
    - Property 21 in `tests/property/art-day-palette.property.test.ts`; palette completeness, the day hexes, ramp order and contrast in `tests/unit/day-look.test.ts`
    - _Requirements: 23.1, 23.2_
  - [x] 17.2 Draw the day of the shared world in `skeleton/src/art/day-world.ts` and `skeleton/src/art/night-world.ts`
    - `DAY_WORLD`: the sun and its rays in the moon's rects, white clouds, hazy far hills, the day cottage (`cottageSprite`), sunlit trees (`treeSprite`), butterflies and `BUTTERFLY_ANIM`; `stepPumpkinSprite(variant, look, highContrast, theme)` with the pale unlit pumpkin by day
    - Unit tests for every day sprite (sizes, shapes kept, outlines, high contrast unchanged) and the butterfly frames in Property 15
    - _Requirements: 23.3, 23.5_
  - [x] 17.3 Follow the theme in `apps/ghost-hop/scene.ts`
    - Read the look every frame; register every texture per look and generate a look's textures on first use; no stars by day, butterflies on the fireflies' band; the camera background in the look's sky
    - Invariant `tests/invariants/day-look-boundary.test.ts`: no game logic reads the theme, every scene reads the look in `update`
    - Screenshot review: `--modes=normal,day,high-contrast --screens=gh-hop,gh-reveal` at 1280x720 and 390x844
    - _Requirements: 23.2, 23.3, 23.4_

- [x] 18. Owner feedback: big letters, at once, the moon on top
  - [x] 18.1 Big reveal clouds in `skeleton/src/art/scene-layout.ts` and `skeleton/src/art/night-world.ts`
    - `ROW_METRICS.revealScale` 4, `revealScaleOf`, `REVEAL_CLOUD` 50 px tall with `maxWidth` 60, `revealCloudWidth`; `revealCloud(text, withText)` with a billowing outline; `revealInk` with lifted marks and a slanted acute; `REVEAL_STEP_MS` and `RevealStep` removed from both index files
    - Update `tests/unit/scene-layout.test.ts` and `tests/unit/night-world-tiles.test.ts` (Property 20 and Property 22); Property 10 and 19 keep passing
    - _Requirements: 24.1, 24.2, 24.3, 24.4_
  - [x] 18.2 Show the reveal with its cloud in `apps/ghost-hop/scene.ts`
    - The cloud and its text in the render the hop lands; a 3 px settle over 200 ms, none under reduced motion
    - _Requirements: 25.1, 25.2_
  - [x] 18.3 The sun and the moon on top
    - `SKY_DEPTH` clouds 2, halo 2.3, moon 3; `tests/property/ghost-hop-framing.property.test.ts` checks clouds < halo < moon
    - _Requirements: 26.1_
  - [x] 18.4 The alphabet length and the screenshot harness
    - `scripts/screenshots.mjs` writes a scenario's own length into the link, so the default 26 / 32 steps apply elsewhere
    - Screenshot review: `--modes=normal,day,high-contrast --screens=gh-hop,gh-reveal,gh-celebration` at 1280x720, 1024x768 and 390x844, `--lang=en` and `--lang=pl`
    - _Requirements: 27.1, 27.2_

## Notes

- All test sub-tasks are required and sit right after the code they test.
- Each property test uses fast-check with at least 100 runs and the tag `// Feature: ghost-hop, Property N: <title>`.
- Tests never import Phaser. `phaser-host.ts` and `scene.ts` are verified by typecheck, build and the screenshot reviews.
- Sub-tasks in one wave write disjoint files; the three `scene.ts` sub-tasks are in separate waves.
- Screenshot runs need `SK_CHROMIUM_PATH` and `SK_PLAYWRIGHT_CORE` set in your own shell. Nothing is installed and no machine path is committed.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5"] },
    { "id": 2, "tasks": ["1.6", "1.7", "1.8", "1.9"] },
    { "id": 3, "tasks": ["1.10", "1.11", "1.12", "1.13", "1.14", "1.15"] },
    { "id": 4, "tasks": ["1.16"] },
    { "id": 5, "tasks": ["2"] },
    { "id": 6, "tasks": ["3.1", "3.2", "4.1", "4.8"] },
    { "id": 7, "tasks": ["3.3", "3.4", "4.2", "4.3", "4.4", "4.9", "5.1"] },
    { "id": 8, "tasks": ["3.5", "4.5", "4.6", "5.2", "5.3"] },
    { "id": 9, "tasks": ["4.7", "4.10"] },
    { "id": 10, "tasks": ["6"] },
    { "id": 11, "tasks": ["7.1", "8.1", "8.3"] },
    { "id": 12, "tasks": ["7.2", "7.3", "8.2", "8.4"] },
    { "id": 13, "tasks": ["7.4", "7.5", "7.6", "7.7", "7.8", "7.9", "7.10", "7.11", "7.12"] },
    { "id": 14, "tasks": ["9"] },
    { "id": 15, "tasks": ["10.1"] },
    { "id": 16, "tasks": ["10.2"] },
    { "id": 17, "tasks": ["10.3"] },
    { "id": 18, "tasks": ["11.1", "11.3", "12.1"] },
    { "id": 19, "tasks": ["11.2", "12.2"] },
    { "id": 20, "tasks": ["13"] },
    { "id": 21, "tasks": ["14"] },
    { "id": 22, "tasks": ["15.1"] },
    { "id": 23, "tasks": ["15.2"] },
    { "id": 24, "tasks": ["15.3"] },
    { "id": 25, "tasks": ["15.4"] },
    { "id": 26, "tasks": ["16.1"] },
    { "id": 27, "tasks": ["16.2"] },
    { "id": 28, "tasks": ["16.3"] },
    { "id": 29, "tasks": ["16.4"] },
    { "id": 30, "tasks": ["17.1"] },
    { "id": 31, "tasks": ["17.2"] },
    { "id": 32, "tasks": ["17.3"] },
    { "id": 33, "tasks": ["18.1"] },
    { "id": 34, "tasks": ["18.2", "18.3"] },
    { "id": 35, "tasks": ["18.4"] }
  ]
}
```

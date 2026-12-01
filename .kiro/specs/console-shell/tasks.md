# Implementation Plan: Console Shell

## Overview

The implementation language is TypeScript (strict), as used in the design. Pure modules come first (contract, i18n, settings, session, validator, discovery, scanner, shell flow) with their property tests next to them. Then comes the dispatch glue and the placeholder game logic, followed by the Phaser console code, the public API and the app wiring.

Steering rules that apply to every task:
- Pure modules import no Phaser and no DOM. Phaser code lives only in `skeleton/src/console/` and in `apps/*/scene.ts`.
- Tests go in `tests/unit`, `tests/property` and `tests/invariants`. They never import Phaser.
- Property tests use fast-check, run at least 100 iterations, and carry the comment `Feature: console-shell, Property N: <title>`.
- Apps import only from `skeleton/src/index.ts` and their own folder. Apps never import each other.
- The console brand ("OLINEK-16BIT", first "KIRO-8") stays in the single `CONSOLE_BRAND` constant in `skeleton/src/console/brand.ts`.
- Nothing flashes more than 3 times per second. No medical claims in any string.

## Tasks

- [x] 1. Pure foundation modules
  - [x] 1.1 Create the Cartridge_Contract in `skeleton/src/cartridge.ts`
    - Define `LocalizedText`, `SignalSourceKind`, `LabelColors`, `Manifest`, `GameSettings` (no `signalSource`), `GameLogic<GameState>` and `GameSceneCtor<GameState>`.
    - Import `SignalEvent` from `skeleton/src/engine/index.ts`. Use `import type` for Phaser so the file loads no Phaser at runtime.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.12_

  - [x] 1.2 Implement I18n in `skeleton/src/i18n/i18n.ts`
    - Add the `t(key, lang, values?)` function with named `{placeholder}` substitution, and the `STRING_KEYS` list.
    - Add EN and PL strings for every console UI text: buttons, empty shelf, completion message, summary labels, hatch and panel placeholder text, accessible labels, sound error, and the purpose line using "supports exercises set by a therapist" with its Polish equivalent.
    - Unknown key returns the key and calls `console.warn`.
    - _Requirements: 14.1, 14.2, 14.4, 14.5, 14.6, 14.8, 14.9, 18.5, 18.8_

  - [x] 1.3 Write tests for I18n
    - **Property 18: I18n keys are complete and consistent**
    - **Property 19: I18n unknown key returns the key itself**
    - **Validates: Requirements 14.4, 14.5, 14.6**
    - Add unit tests in `tests/unit/i18n.test.ts` for the required purpose wording and the absence of medical claims.
    - _Requirements: 14.9, 18.8_

  - [x] 1.4 Implement Console_Settings and Settings_Codec in `skeleton/src/settings/console-settings.ts`
    - Define `ConsoleSettings` (with `volume` 0-100, default 70, and `sensitivity` 0-100, default 50), `DEFAULT_CONSOLE_SETTINGS`, `encodeConsoleSettings` and `decodeConsoleSettings(query, { browserLanguageStartsWithPl, prefersReducedMotion })`. The default `repetitionTarget` is 10.
    - Clamp `scanIntervalMs` to 500-5000, `repetitionTarget` to 1-100, and `volume` and `sensitivity` to integers 0-100. Reuse the engine clamp for the three filters.
    - Use the parameters `v`, `src`, `scan`, `reps`, `lang`, `contrast`, `reducedMotion`, `delay`, `repeat`, `hold`, `vol`, `sens` in that fixed order. Always write `v=1`, `lang` and `reducedMotion`. Write every other parameter only when it differs from the default. Ignore unknown names. Fall back to defaults for wrong types. Never throw. Use no cookies and no storage.
    - _Requirements: 3.4, 3.5, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.10, 12.11, 12.12_

  - [x] 1.5 Write tests for the Settings_Codec
    - **Property 14: Settings encode/decode round trip**
    - **Property 15: Settings decode is total and always in range**
    - **Property 16: Settings decode falls back to the supplied context**
    - **Validates: Requirements 12.4, 12.6, 12.7, 12.8, 12.9, 12.12**
    - Generate settings across the full ranges, including `repetitionTarget` 1-100, `volume` and `sensitivity`. Check that `v`, `lang` and `reducedMotion` are always present in the encoding.
    - Add unit tests in `tests/unit/console-settings.test.ts` for defaults (`repetitionTarget` 10, `volume` 70, `sensitivity` 50), the parameter order, and that no storage API is touched.
    - _Requirements: 12.2, 12.11_

  - [x] 1.6 Implement the Session_Tracker in `skeleton/src/session/session-tracker.ts`
    - Define `SessionSummary`, `SessionTrackerState`, `createSessionTracker` and `updateSessionTracker(state, events, elapsedMs)`.
    - Count presses, add elapsed time while a press is open, track the longest hold on release, and ignore a release with no open press.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.9_

  - [x] 1.7 Write tests for the Session_Tracker
    - **Property 17: Session tracker counts, accumulates and bounds correctly**
    - **Validates: Requirements 13.4, 13.5, 13.6, 13.7, 13.8**
    - Add unit tests in `tests/unit/session-tracker.test.ts` for the zero start and the unmatched release.
    - _Requirements: 13.2, 13.9_

- [x] 2. Pure console modules
  - [x] 2.1 Implement the Manifest_Validator in `skeleton/src/console/manifest-validator.ts`
    - Add `validateManifest(data)` returning `{ ok: true, manifest }` or `{ ok: false, errors }`, with every field rule of Requirement 2.7 and error messages that name the field.
    - _Requirements: 2.7, 19.1_

  - [x] 2.2 Write tests for the Manifest_Validator
    - **Property 4: Manifest validator agrees with the structural predicate**
    - **Validates: Requirements 2.7**
    - Add a unit test in `tests/unit/manifest-validator.test.ts` that the existing three `apps/*/cartridge.json` files validate.
    - _Requirements: 2.7, 2.8_

  - [x] 2.3 Implement the Discovery list builder in `skeleton/src/console/discovery.ts`
    - Add `buildShelf(sources)` returning `{ shelf, warnings }`. Sort by folder name, skip invalid manifests with a warning that names the folder and lists the errors, and keep the first of duplicate ids with a warning that names the duplicate folder.
    - Apply a default label art key when `labelArt` is missing.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 19.1, 19.2_

  - [x] 2.4 Write tests for Discovery
    - **Property 1: Discovery keeps exactly the valid manifests**
    - **Property 2: Shelf order follows folder name**
    - **Property 3: Duplicate ids keep the folder-name-first manifest**
    - **Validates: Requirements 2.2, 2.3, 2.4, 2.5, 2.6**
    - Place them in `tests/property/discovery.property.test.ts`. Marked required because Property 8 of the steering file (every valid `cartridge.json` appears on the shelf) depends on them.
    - _Requirements: 2.3, 19.4_

  - [x] 2.5 Implement the Scanner in `skeleton/src/console/scanner.ts`
    - Add `createScanner`, `advanceScanner(state, deltaMs, size, scanIntervalMs)`, `moveScanner(state, direction, size)` and `pickedIndex(state, size)`.
    - Compute the index from total accumulated time by division, so that splitting the time gives the same index. Return `null` for an empty shelf.
    - _Requirements: 3.1, 3.2, 3.3, 3.8, 3.9, 3.10, 4.2, 4.3, 19.1_

  - [x] 2.6 Write tests for the Scanner
    - **Property 5: Scanner reaches every entry by one press**
    - **Property 6: Scanner visits every entry within one full cycle**
    - **Property 7: Scanner highlight depends only on total elapsed time**
    - **Property 8: Arrow-key move changes the index by exactly one**
    - **Validates: Requirements 3.6, 3.7, 3.8, 4.2, 4.3**
    - Add unit tests in `tests/unit/scanner.test.ts` for the initial state and the empty shelf.
    - _Requirements: 3.1, 3.9_

  - [x] 2.7 Implement Shell_Flow in `skeleton/src/console/shell-flow.ts`
    - Add `ShellState`, `ShellEvent` (`pick`, `transitionEnd`, `acceptedPress`, `eject`, `summaryDismissed`, `startStandalone`), `createShellFlow` and `reduceShellFlow`, following the transition table in the design.
    - Return the same state for undefined events. Keep `cartridgeId` set exactly in inserting, playing and summary, with the ejected id kept for the Home highlight.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 16.2, 16.3, 19.1_

  - [x] 2.8 Write tests for Shell_Flow
    - **Property 9: Shell_Flow is a total, single-state function**
    - **Property 10: Shell_Flow returns to Home after a full cycle**
    - **Validates: Requirements 5.9, 5.10, 5.11**
    - Add unit tests in `tests/unit/shell-flow.test.ts` for each transition and for `startStandalone` from every screen.
    - _Requirements: 5.3, 5.4, 5.5, 5.7, 5.8, 16.2_

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Dispatch and placeholder game logic
  - [x] 4.1 Implement the dispatch module in `skeleton/src/console/signal-dispatch.ts`
    - Add `dispatchSignalEvents(events, targets, screen)`. Route presses to the active Scanner in Home and in the completion choice, to Shell_Flow while Inserting, and all events to Game_Logic while Playing.
    - Keep it free of Phaser and DOM imports. It has no game rules of its own.
    - _Requirements: 5.5, 7.12, 10.2, 15.6, 15.10_

  - [x] 4.2 Write unit tests for dispatch
    - Add `tests/unit/signal-dispatch.test.ts` with a table of screen × event-type × scanner-active cases.
    - _Requirements: 15.6, 5.5, 10.2_

  - [x] 4.3 Add placeholder `logic.ts` to `apps/ghost-hop`, `apps/candle-keeper` and `apps/music-box`
    - Each app gets its own copy (apps never import each other) that implements `GameLogic<PlaceholderState>` with `step` and `target` (the repetition target is 1-100). Press moves one step up to the target. Release and hold are ignored. `progress` is `step / target`.
    - Import only types from `skeleton/src/index.ts`. Use no Phaser and no DOM.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.12, 16.5, 16.6_

  - [x] 4.4 Write tests for the placeholder logic
    - **Property 11: Game_Logic update is pure and progress is well-formed**
    - **Property 13: Placeholder step equals the clamped press count**
    - **Validates: Requirements 7.8, 7.9, 7.10, 7.11, 17.6, 17.8**
    - Run the properties over all three apps' `logic.ts` in `tests/property/placeholder-logic.property.test.ts`, with repetition targets from 1 to 100. Add a unit test for the initial state.
    - _Requirements: 17.2_

  - [x] 4.5 Write the end-to-end flow property test
    - **Property 12: One signal completes the whole console flow**
    - **Validates: Requirements 10.5, 17.7**
    - In `tests/property/console-flow.property.test.ts`, drive the real `SignalEngine`, Scanner, `reduceShellFlow` and a placeholder logic with a fake clock and no Phaser. Cover pick, finish, completion choice "EJECT", summary dismiss, and return to Home.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 17.7_

  - [x] 4.6 Write the invariant tests
    - Add `tests/invariants/one-signal.test.ts`. It re-asserts: every game completes with one signal for any filters in range, progress never goes down, and the summary repetition count equals the accepted signals.
    - _Requirements: 13.6, 13.7, 17.7, 19.3_

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Phaser console
  - [x] 6.1 Add the synthesized sound helper in `skeleton/src/console/beep.ts`
    - Add a Web Audio helper that plays a short tone through a limiter, scaled by volume, with no audio files.
    - Report each sound interval (start and duration) through a callback so the console can tell the signal engine to ignore the microphone for the sound plus 150 ms.
    - _Requirements: 15.9, 17.10_

  - [x] 6.2 Add the replaceable Transition module in `skeleton/src/console/transition.ts`
    - Slide the cartridge from the shelf to the slot in at most 450 ms. Use a fade of at most 500 ms when `reducedMotion` is on. No brightness change faster than 3 per second.
    - Expose a small interface (`start`, `skip`, `onEnd`) so the later full animation replaces it without touching Shell_Flow.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 18.1_

  - [x] 6.3 Extend `skeleton/src/console/console-scene.ts` to draw the Home screen and controls
    - Draw the console body, the TV with the `CONSOLE_BRAND` text, original pixel art, and the shelf with one cartridge per entry (label art, localized title, therapy goal icon, `labelColors`). Make each cartridge at least 96 × 96 CSS pixels at 1280 × 720.
    - Draw the Highlight as a thick outline plus a raised position. Remove the motion in reduced-motion mode. Show the empty-shelf message through I18n.
    - Add direct pick: click or tap on a cartridge, arrow keys, Enter. A click outside a cartridge goes to the signal pipeline as a press.
    - Add the EJECT button (at least 96 × 96), the "back to shelf" button on the summary, the summary view (repetitions, active seconds, longest hold, no failure wording), shown on the TV when the game completes together with the "play again" / "EJECT" choices and also after EJECT, the hatch (at least 48 × 48) with the placeholder panel and close button, and the "play again" / "EJECT" completion choice with its own Scanner. Pause the Scanner and the game while the panel is open.
    - Give every button keyboard focus, a visible focus outline and a localized accessible name. Redraw text when the language changes.
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 3.9, 3.10, 3.11, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.6, 5.8, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 10.1, 10.2, 10.3, 10.4, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 14.2, 14.3, 14.7, 18.3, 18.4, 18.5, 18.6_

  - [x] 6.4 Rewrite `skeleton/src/console/boot.ts` as `startConsole(parent, options?)`
    - Build `ManifestSource[]` with an eager `import.meta.glob('/apps/*/cartridge.json')` and call `buildShelf`. Write its warnings with `console.warn`. Load `logic.ts` and `scene.ts` lazily on pick, and fall back to Home with a warning if the import fails.
    - Read `ConsoleSettings` from `location.search` with the browser-language and `prefers-reduced-motion` flags. Handle `standaloneCartridgeId` (start Inserting, or Home with a warning if the id is missing).
    - Create the PressAdapter or SoundAdapter by `signalSource`, start the sound adapter from a user gesture, and on adapter error show the localized message and switch to press. Configure one `SignalEngine` with the three filters and play no background music in sound mode.
    - Pass `volume / 100` to the Game_Scene as `soundVolume`. On "play again", create a new Game_Logic state and a new Session_Tracker state.
    - Run the frame loop: step Game_Logic and Session_Tracker with the frame time and events through `dispatchSignalEvents`. Render the 320 × 240 `pixelArt` TV with integer scaling at 4:3. Draw the CRT curve and scanlines only when `highContrast` is off. Give game text at least 16 internal pixels. Remove the Game_Scene when leaving Playing, and discard the summary after dismissal.
    - Load Phaser only through dynamic `import()` (or only in `console-scene.ts`) so `boot.ts` can be re-exported without importing Phaser statically.
    - _Requirements: 2.1, 2.9, 2.10, 5.3, 5.4, 5.5, 5.7, 6.4, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 12.5, 12.11, 13.10, 15.1, 15.2, 15.3, 15.4, 15.5, 15.7, 15.8, 15.10, 16.2, 16.4, 16.7, 18.7_

- [x] 7. Public API
  - [x] 7.1 Update `skeleton/src/index.ts`
    - Export the Cartridge_Contract types, Manifest_Validator, Scanner, Shell_Flow, Settings_Codec, Session_Tracker, I18n, `startConsole`, the beep helper and `CONSOLE_BRAND`, next to the existing exports.
    - Keep the file free of static Phaser imports.
    - _Requirements: 7.1, 19.6, 19.7_

- [x] 8. App wiring
  - [x] 8.1 Add `scene.ts`, `main.ts` and `index.html` to `apps/ghost-hop`
    - `scene.ts` is a Phaser scene that renders the square at its step position and a progress bar on 320 × 240. It plays a synthesized tick through the beep helper when the step grows. It reads no keyboard, pointer, microphone or motion input.
    - `main.ts` calls `startConsole` with `standaloneCartridgeId: 'ghost-hop'`. Import only from `skeleton/src/index.ts` and the app folder.
    - _Requirements: 16.1, 16.2, 16.5, 16.6, 17.1, 17.9, 17.10, 17.11_

  - [x] 8.2 Add `scene.ts`, `main.ts` and `index.html` to `apps/candle-keeper`
    - Same structure as 8.1, with `standaloneCartridgeId: 'candle-keeper'`.
    - _Requirements: 16.1, 16.2, 16.5, 16.6, 17.1, 17.9, 17.10, 17.11_

  - [x] 8.3 Add `scene.ts`, `main.ts` and `index.html` to `apps/music-box`
    - Same structure as 8.1, with `standaloneCartridgeId: 'music-box'`.
    - _Requirements: 16.1, 16.2, 16.5, 16.6, 17.1, 17.9, 17.10, 17.11_

  - [x] 8.4 Update the root `main.ts` and `index.html` to call `startConsole` without a standalone id
    - Check that `vite.config.ts` includes every `apps/*/index.html` in the build, and fix it if not.
    - _Requirements: 1.1, 16.8_

- [x] 9. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Full insert and eject animation (Requirement 20)
  - [x] 10.1 Update requirements.md (Requirement 20, Requirement 6.1), design.md and this task list before the code
  - [x] 10.2 `transition.ts`: the plan as data (`INSERT_PLAN`, `INSERT_TOTAL_MS`, `REDUCED_INSERT_MS`, `EJECT_POP_MS`, `EJECT_RETURN_MS`), `insertFrameAt`, `insertCartPath`, `ejectCartPath`; `createTransition` runs the full plan
    - _Requirements: 20.1, 20.3, 20.4, 20.7_
  - [x] 10.3 Unit tests in `tests/unit/transition.test.ts`: the full version in order and within 2-3 s, the reduced version, skipping at any moment, the cartridge path, the eject path, the flash limit of the static
    - _Requirements: 20.2, 20.5, 20.7_
  - [x] 10.4 `console-scene.ts`: draw `insertFrameAt` (cartridge, LED, warm-up line, static, title), the click with vibration, the hum and the chime through the shared beep player; the eject pop and return
    - _Requirements: 20.1, 20.4, 20.5, 20.6_
  - [x] 10.5 Screenshot harness: skip the rest of the insert with one tap after the insert shot, so timed screens stay fast
    - _Requirements: 20.2_

- [x] 11. Big screen (Requirement 21)
  - [x] 11.1 `layout.ts`: `computeLayout(viewport, { theatre })`, the big-screen builder, the `bigScreen` key region in both whole-console layouts
    - _Requirements: 21.1, 21.2_
  - [x] 11.2 Property tests `tests/property/layout-theatre.property.test.ts` (Property 21) and the big screen key in the overlap and target properties
    - _Requirements: 21.2_
  - [x] 11.3 `room-art.ts` dark room, `phaser-host.ts` `setTheatre`, `console-scene.ts` strip and key, `boot.ts` (playing only, fullscreen from the key), the `bigScreen` setting (`big=1`) and the panel toggle
    - _Requirements: 21.1, 21.3, 21.4, 21.5_
- [x] 12. OLINEK-16BIT look (Requirement 22)
  - [x] 12.1 `art/cartridge-art.ts`: the shell, the label pictures, the shelf decorations; unit tests in `tests/unit/cartridge-art.test.ts`
    - _Requirements: 22.1, 22.4, 22.5_
  - [x] 12.2 `console-scene.ts`: cartridges, console body, vents, stripe, slot with the inserted cartridge, the new logo; `brand.ts` renamed
    - _Requirements: 22.2, 22.3_
- [x] 13. One switch, one phone (Requirement 23)
  - [x] 13.1 `own-control.ts` and the DOM buttons (Space, blur after a click, focus after the panel); unit tests
    - _Requirements: 23.1, 23.2_
  - [x] 13.2 `wake-lock.ts`, `touch-guards.ts`, `motion-rest.ts` with unit tests; wired in `boot.ts`
    - _Requirements: 23.3, 23.4, 23.5_
  - [x] 13.3 `beep.ts` soft voices, the softer insert sounds, the default volume; the session time in `session-tracker.ts` and `summary-format.ts`
    - _Requirements: 23.6, 23.7_

- [x] 14. Polish for every screen (Requirements 24-28)
  - [x] 14.1 Update requirements.md (Requirements 24-28, Requirement 22.4), design.md and this task list
  - [x] 14.2 `layout.ts`: the art grid grows its short side on 16:9 and 4:3 windows, `buildStrip` (top deck, one key height), the `theme` and `language` regions, the one-shelf layout (`cartridges`), the caption heights for a larger title, the slimmer big-screen bezel
    - _Requirements: 24.1, 24.5, 25.1, 25.5, 25.6, 26.3, 27.5_
  - [x] 14.3 Property tests `tests/property/layout-console-keys.property.test.ts` (Property 22); the wall keys in the overlap and target properties; Property 1 for the new grid; the larger title in the wrap-fit property
    - _Requirements: 24.1, 24.5, 25.1, 25.3, 25.5, 25.6, 26.3_
  - [x] 14.4 `palette.ts` `DAY_PALETTE`; `room-art.ts`: both looks, the window assembly, the lamp, the bunting, the letterbox colours; `caption-plan.ts`: the title one scale larger; unit tests in `tests/unit/room-art.test.ts` and `tests/unit/palette.test.ts`
    - _Requirements: 25.2, 25.3, 25.4, 25.6, 26.1, 26.2, 26.4_
  - [x] 14.5 `tv-home-art.ts`: the start screen picture, the logo, the ghost's flight and trail; unit and property tests in `tests/unit/tv-home-art.test.ts`
    - _Requirements: 28.1, 28.2, 28.3, 28.4_
  - [x] 14.6 `console-scene.ts`: the console body, the keys in their wells, the gear, the inserted cartridge in the slot, the caption plaque, the wall keys, the flying HD ghost, the HD ghost on the insert and completion pictures; the shelf decorations removed
    - _Requirements: 24.2, 24.3, 24.4, 25.5, 26.3, 28.1, 28.4, 28.5_
  - [x] 14.7 `tv-zoom.ts` and `phaser-host.ts`: the zoom and the reduced-motion fade; Property 23 in `tests/property/tv-zoom.property.test.ts`
    - _Requirements: 27.1, 27.2, 27.3, 27.4_
  - [x] 14.8 Screenshot harness: the options key's accessible name
    - _Requirements: 24.4_

- [x] 15. Simple and fool-proof (Requirements 29-34)
  - [x] 15.1 Update requirements.md (Requirements 29-34, notes in 24 and 28), design.md (the section and Properties 24-30) and this task list
  - [x] 15.2 `console-settings.ts`: `scanning` (`scanning=1`, off by default) and `motionControl` (`motion=1`); `SignalSource` without `blow`, `src=blow` read as the voice; `settings-sync.ts`, `panel-reducer.ts` (the two switches, `settingsReset`); `settings-store.ts` remembers the games whose tutorial was shown; unit tests and Property 24 in `tests/property/console-settings.property.test.ts`
    - _Requirements: 29.1, 33.2, 34.1, 34.2, 34.3_
  - [x] 15.3 `cartridge.ts` (`HowTo`), `manifest-validator.ts` (`howTo`, at most 80 characters, no `blow`), a `howTo` in all six `apps/*/cartridge.json`; the validator property, unit tests and the "every cartridge tells the child what to do" invariant in `tests/invariants/every-cartridge.test.ts`
    - _Requirements: 33.1, 34.1_
  - [x] 15.4 `shell-flow.ts` (`choosing`, `controlChosen`, `backToGames`, `replay`, End before a game goes home), `signal-dispatch.ts` (menus take signals only with scanning), `control-choice.ts`, `tutorial.ts`, `console-controller.ts` (the menus, `chooseControl`, `focusCartridge`, `backToGames`, `menuShown`, the tutorial banner); Properties 9, 10, 12 updated; Properties 25, 26, 27 and 30 in `tests/property/tutorial.property.test.ts`, `tests/property/control-choice.property.test.ts`, `tests/property/home-pick.property.test.ts`; controller unit tests
    - _Requirements: 29.2, 29.3, 29.4, 31.1, 31.3, 31.6, 31.7, 32.2, 32.3, 32.4, 32.5, 32.6, 33.2, 33.3_
  - [x] 15.5 `boot.ts`: `syncSource` (the microphone and the motion sensor only during a game), no calibration prompt on load, the navigation keys left out of the signal while a menu shows, the big screen from `choosing` on, the choice kept and its source started from the click, the short microphone notice
    - _Requirements: 29.5, 29.6, 29.7, 29.8, 31.4, 31.5_
  - [x] 15.6 `art/tv-menu-layout.ts` and `art/control-icons.ts` (pure), the three hint animations in `art/motion.ts`; `console-scene.ts`: the games menu, How do you want to play?, the tutorial banner, End (`EJECT_LABEL_CELLS` 7, the house, the dimmed key), the completion and summary buttons; `room-art.ts`: the brand plate on the deck on narrow phones; `tv-home-art.ts` without the flying ghost; Properties 28 and 29 in `tests/property/tv-menu-layout.property.test.ts`, `tests/unit/control-icons.test.ts`
    - _Requirements: 30.1-30.7, 31.2, 32.1, 32.4, 32.5, 33.4, 33.5_
  - [x] 15.7 `therapist-panel-view.ts`: the simple top level, Reset with a confirmation, the collapsed Advanced settings; `panel-calibration-view.ts` and `panel-motion-view.ts` without the signal source radio
    - _Requirements: 29.7, 31.5, 34.2_
  - [x] 15.8 `i18n.ts`: the new wording in EN and PL, reviewed for short, plain sentences; `scripts/screenshots.mjs`: the first-time path with clicks only (`choose`, `tutorial`)
    - _Requirements: 30.1, 31.1, 31.2, 32.1, 32.4_
- [x] 16. One type family and one design system (Requirement 35)
  - [x] 16.1 Update requirements.md (Requirement 35, the font in 26, 30, 32 and 33), design.md (the section, Properties 31 and 32), this task list and the design-system steering file (Typography, Components, do and don't)
  - [x] 16.2 `art/font.ts`: Olinek Pixel, regular and bold, full coverage, the soft hyphen; font unit and property tests
    - _Requirements: 35.1, 35.2_
  - [x] 16.3 `skeleton/font/`: the outline tracer, the TrueType encoder, the font files and the Vite plugin; `font-face.ts`; the service worker precaches the files; `tests/unit/font-ttf.test.ts`, `font-outline.test.ts`, `font-face.test.ts`, `font-plugin.test.ts`
    - _Requirements: 35.3_
  - [x] 16.4 `art/typography.ts`; `layout.ts`, `tv-menu-layout.ts`, `caption-plan.ts`, `texture-factory.ts` and `console-scene.ts` set every text through it; `panel-text.ts` and the panel views, `guide.html`, `debug.html`; `tests/invariants/typography.test.ts`
    - _Requirements: 35.1, 35.4, 35.5_
  - [x] 16.5 The games: game text in the bold cut, the big letters bold at 4 on the clouds, tags and cards, the HUD set by the cap height
    - _Requirements: 35.6_
- [x] 17. Polish before the children's tests (Requirements 36-42)
  - [x] 17.1 Update requirements.md (Requirements 36-42, notes in 2.6, 12.7 and 33), design.md (the section, Properties 2, 9, 16, 25 and 29 updated, Properties 33-39) and this task list; the design-system, tech and one-signal steering files
  - [x] 17.2 `shell-flow.ts` (`switchGame`), `console-controller.ts` (`pick` after a session), `console-scene.ts` (the shelf cartridges are buttons on the completion choice and the summary); Property 9 and controller unit tests
    - _Requirements: 36.1, 36.2, 36.3_
  - [x] 17.3 `art/layout.ts` (the `instructions` region, `instructionsAt`, the band and the column of the big screen), `art/instruction-layout.ts` (`planInstruction`, `planNamePlaque`), `tutorial.ts` (`tutorialLively`), `console-controller.ts` (the instructions for the whole game, lively then quiet), `console-scene.ts` (the plaque beside, above or under the TV; nothing over the game), `tutorialAt` withdrawn; Properties 25, 35, 36 and 37 in `tests/property/tutorial.property.test.ts` and `tests/property/instruction-layout.property.test.ts`
    - _Requirements: 33.3, 33.4, 37.1-37.6_
  - [x] 17.4 `panel-stepper.ts` and `panel-undo.ts` (pure), `panel-reducer.ts` (`settingsUndone`), `therapist-panel-view.ts` (steppers with "−" and "+" instead of sliders, Undo in the header), `boot.ts` (settings applied after every panel event that changed them), `i18n.ts`; Properties 38 and 39 in `tests/property/panel-stepper.property.test.ts` and `tests/property/panel-undo.property.test.ts`, unit tests
    - _Requirements: 38.1, 38.2, 38.3_
  - [x] 17.5 `manifest-validator.ts` and `cartridge.ts` (`order`), `discovery.ts` (`compareShelfEntries`), the six manifests; Property 2 and the validator property; `console-settings.ts` and `boot.ts` (English unless the settings say Polish); Property 16
    - _Requirements: 39.1, 39.2, 39.3, 40.1_
  - [x] 17.6 `sound-adapter.ts` (echo cancellation, `duck`), `level-gate.ts` (the ducked gate), `boot.ts` (a raised gate instead of a mute during the app's own sound), the default gate 0.05, `beep.ts` (peak 0.065) and the console's softer insert sounds; Properties 33 and 34 in `tests/property/voice-ducking.property.test.ts`, unit tests
    - _Requirements: 41.1, 41.2, 41.3, 41.4_
  - [x] 17.7 `art/control-icons.ts`: the microphone with waves, its high-contrast frames (`controlIconFrames`); `tests/unit/control-icons.test.ts`
    - _Requirements: 42.1, 42.2_
  - [x] 17.8 README (EN and PL) and `guide.html`: the instructions beside the game, the steppers with Undo, English by default, the games' order, another game after a session; screenshots of every change

- [x] 18. The game first (Requirements 43-45)
  - [x] 18.1 Update requirements.md (Requirements 43-45, notes in 37.1 and 37.3), design.md (the section, Properties 35-37 updated, Property 40) and this task list; the design-system, tech and structure steering files
  - [x] 18.2 `art/layout.ts` (`instructionsAt` `below`, `instructionStrip`, `readKeySide`, the strip under the TV in `buildTheatre`), `art/instruction-layout.ts` (`instructionStyle`, the compact plan, the read-aloud key's place); Properties 35-37 and 40 in `tests/property/instruction-layout.property.test.ts`
    - _Requirements: 43.1, 43.2, 43.3_
  - [x] 18.3 `read-aloud.ts` (the voice, the text, the reader), `art/read-key.ts`, `cartridge.ts` (`sayPrompt`) and the four letter games, `console-controller.ts` (`sayPrompt`), `console-scene.ts` (the key, `setReadAloud`), `boot.ts` (reading, the note, the engine mute while the app speaks), `i18n.ts`; `tests/unit/read-aloud.test.ts`, `tests/unit/say-prompt.test.ts`
    - _Requirements: 44.1, 44.2, 44.3, 44.4, 44.5_
  - [x] 18.4 `qr-code.ts` (the encoder), `panel-link-view.ts` (the QR beside the copy button), `i18n.ts`; `tests/unit/qr-code.test.ts`, `tests/unit/panel-link.test.ts`
    - _Requirements: 45.1, 45.2, 45.3_
  - [x] 18.5 README (EN and PL) and `guide.html`: the strip under the TV, the read-aloud key, the QR code; screenshots on phones, tablets and desktops in every look

## Notes

- All test tasks are required so that the properties in the steering file are proven.
- Each task references specific requirements for traceability.
- Property tests validate the universal properties in the design. Unit tests validate examples and edge cases.
- Click, key and Phaser rendering behavior is checked by hand in the browser. It is not covered by automated tests, because tests never import Phaser.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.4", "1.6"] },
    { "id": 1, "tasks": ["1.3", "1.5", "1.7", "2.1", "2.5", "2.7"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.6", "2.8"] },
    { "id": 3, "tasks": ["2.4"] },
    { "id": 4, "tasks": ["3"] },
    { "id": 5, "tasks": ["4.1", "4.3"] },
    { "id": 6, "tasks": ["4.2", "4.4", "4.5", "4.6"] },
    { "id": 7, "tasks": ["5"] },
    { "id": 8, "tasks": ["6.1", "6.2"] },
    { "id": 9, "tasks": ["6.3"] },
    { "id": 10, "tasks": ["6.4"] },
    { "id": 11, "tasks": ["7.1"] },
    { "id": 12, "tasks": ["8.1", "8.2", "8.3", "8.4"] },
    { "id": 13, "tasks": ["9"] }
  ]
}
```

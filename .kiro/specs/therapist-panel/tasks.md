# Implementation Plan: Therapist Panel

## Overview

Language: TypeScript (strict), as in the design. This plan runs after the `console-shell` spec is fully implemented. It extends `console-settings.ts`, the Session_Tracker, I18n, Shell_Flow, `signal-dispatch.ts` and `boot.ts`, and adds the pure modules first (settings, store, resolver, summary selector, panel reducer, signal gate), then the DOM panel view, then the wiring. Test sub-tasks are required because the properties must be proven. Tests never import Phaser or DOM-only modules. No steering file is edited by this plan (see Notes).

## Tasks

- [x] 1. Extend the settings codec (console-shell Console_Settings)
  - [x] 1.1 Extend `skeleton/src/settings/console-settings.ts`
    - Add `volume` (0-100, default 70) and `sensitivity` (0-100, default 50) to `ConsoleSettings` and `DEFAULT_CONSOLE_SETTINGS`
    - Change `repetitionTarget` to 1-100 with default 10; keep `scanIntervalMs` 500-5000 default 2000
    - Add `SETTINGS_LINK_VERSION = 1` and `isSettingsLink(query)`
    - Encoder: always write `v`, `lang`, `reducedMotion`; write other parameters only when not default; fixed order `v, src, scan, reps, lang, contrast, reducedMotion, delay, repeat, hold, vol, sens`; no calibration levels, gate or audio data
    - Decoder: take context flags as plain input, first occurrence wins, unknown params ignored, non-numeric or out-of-choice values fall back to default, numbers rounded and clamped, never throws
    - _Requirements: 4.1, 4.3, 4.4, 4.5, 4.6, 4.8, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.15_

  - [x] 1.2 Write property tests for the settings codec
    - File: `tests/property/console-settings.property.test.ts`, generators cover full ranges including both bounds
    - **Property 7: Settings encode/decode round trip (extended fields)**
    - **Property 8: Settings decode is total, in range, and never throws**
    - **Property 9: Settings decode is idempotent through the canonical form**
    - **Property 10: Settings parameters are written in a fixed order**
    - **Validates: Requirements 5.12, 5.13, 5.14, 5.15, 4.8, 14.6, 14.7, 14.9, 14.11**

  - [x] 1.3 Write unit tests for the settings codec
    - File: `tests/unit/console-settings.test.ts`
    - New defaults (`volume` 70, `sensitivity` 50, `repetitionTarget` 10), clamping and rounding examples, duplicate and unknown parameters, malformed `src` and `lang`, missing `lang` and `reducedMotion` use the context flags
    - _Requirements: 4.4, 4.5, 4.6, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 14.10_

- [x] 2. Settings store and resolver
  - [x] 2.1 Create `skeleton/src/settings/settings-store.ts`
    - `StorageLike`, `SETTINGS_STORAGE_KEY = 'skeleton-key.settings'`, `readStoredSettingsText`, `writeStoredSettingsText`
    - Swallow every storage exception, treat missing storage as no text and as no-op write; no DOM imports; store only the settings query string
    - _Requirements: 7.1, 7.2, 7.6, 7.8, 14.1, 14.2_

  - [x] 2.2 Create `skeleton/src/settings/settings-resolver.ts`
    - `resolveConsoleSettings(query, storedText, context)`: Settings_Link wins, else stored text decoded with the same codec, else defaults with context flags
    - _Requirements: 7.3, 7.4, 7.5, 7.7, 7.12, 14.1_

  - [x] 2.3 Write property tests for resolver and storage
    - File: `tests/property/settings-resolver.property.test.ts`, uses an in-memory `StorageLike` fake
    - **Property 11: Resolver round trip through storage with an empty query string**
    - **Property 12: A Settings_Link always wins over stored settings**
    - **Property 13: A corrupt stored settings text still resolves to in-range settings**
    - **Validates: Requirements 7.7, 7.11, 7.12, 14.9**

  - [x] 2.4 Write unit tests for store and resolver
    - Files: `tests/unit/settings-store.test.ts`, `tests/unit/settings-resolver.test.ts`
    - Throwing `getItem`, throwing `setItem`, `undefined` storage; key equals `SETTINGS_STORAGE_KEY`; three fallback paths (link, stored, defaults); corrupt stored text
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 14.10_

- [x] 3. Summary message selector
  - [x] 3.1 Create `skeleton/src/session/summary-message-selector.ts`
    - `selectSummaryMessage(summary, targetReached)` returning `summary.tryAgain`, `summary.praise` or `summary.celebrate`; pure
    - _Requirements: 11.5, 11.6, 11.7, 11.8, 14.1_

  - [x] 3.2 Write property and unit tests for the selector
    - Files: `tests/property/summary-message.property.test.ts`, `tests/unit/summary-message-selector.test.ts`
    - **Property 17: Summary message selection is total and deterministic**
    - Unit examples for zero reps, some reps under target, target reached
    - **Validates: Requirements 11.5, 11.6, 11.7, 11.8**

- [x] 4. I18n strings (EN and PL)
  - [x] 4.1 Add all new keys to the console-shell I18n tables
    - Panel title, close, group labels, every control label, one-sentence filter descriptions, units, calibration phases and messages (not calibrated, success, each failure, retry, ask-to-calibrate), Level_Meter and Test_Area labels, copy-link label, confirmation and manual-copy messages, sound error, purpose note ("supports exercises set by a therapist" and its Polish equivalent, with the not-a-medical-device note), summary labels, the three summary messages, back-to-shelf
    - Polish plural forms for repetition counts via named placeholders (1, 2-4, 5+)
    - No medical claims
    - _Requirements: 3.12, 3.23, 4.14, 11.3, 12.1, 12.2, 12.4, 12.5, 12.6_

  - [x] 4.2 Write I18n tests
    - Files: `tests/property/i18n.property.test.ts`, `tests/unit/i18n.test.ts`
    - **Property 19: New I18n keys are complete, non-empty and placeholder-consistent**
    - Unit: required purpose wording present in EN and PL, no medical-claim words, Polish plural examples for 1, 2, 5, 22
    - **Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6, 11.13**

- [x] 5. Panel reducer
  - [x] 5.1 Create `skeleton/src/console/panel-reducer.ts` (pure, no Phaser or DOM)
    - `PanelState`, `PanelEvent`, `createPanelState`, `reducePanel`, `acceptsGameSignals`
    - Handle open, close (cancels calibration), settingChanged (per-field clamp), calibrationStarted/Progress/Finished/Failed, linkCopied, linkCopyFailed, testEntryAdded (max 10, newest first, via `pushLogEntry`), testReset, rawSignalChanged
    - Undefined events for a state return the same screen and calibration
    - _Requirements: 1.3, 1.5, 8.11, 9.1, 9.4, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10_

  - [x] 5.2 Write property tests for the reducer
    - File: `tests/property/panel-reducer.property.test.ts`
    - **Property 2: Panel-closed predicate is exactly the closed screen**
    - **Property 3: Panel_Reducer keeps settings in range after any event sequence**
    - **Property 4: Test_Area log never exceeds 10 entries and keeps newest-first order**
    - **Property 5: Calibration is reported running only while the panel is open**
    - **Property 6: Unhandled events leave the screen and calibration shape unchanged**
    - **Validates: Requirements 10.6, 10.7, 10.8, 10.9, 10.10, 9.4, 8.11, 14.9**

  - [x] 5.3 Write unit tests for the reducer
    - File: `tests/unit/panel-reducer.test.ts`
    - Open from closed, close cancels calibration, each event from Requirement 10.2, `testReset`, reopen resets the Test_Area clock
    - _Requirements: 10.2, 10.3, 10.4, 9.1_

- [x] 6. Calibration wizard logic
  - [x] 6.1 Create pure `skeleton/src/console/calibration-wizard.ts`
    - Compute Gate and hysteresis margin from levels and sensitivity with `applySensitivity(silence, sound, 1 - sensitivity / 100)` and `computeHysteresisMargin`
    - Map `CalibrationUiPhase` and calibration status to I18n message keys (not calibrated, ask first, silence, sound, success, each failure, retry)
    - Reuse the existing `calibration.ts` functions; do not reimplement
    - _Requirements: 8.1, 8.3, 8.5, 8.6, 8.7, 8.8, 8.10, 8.12_

  - [x] 6.2 Write property tests for calibration math and silence
    - File: `tests/property/calibration.property.test.ts`
    - **Property 14: Gate monotonicity under sensitivity**
    - **Property 15: Silence never produces a Test_Area press**
    - **Property 16: Test_Area press count equals the signal engine's press count**
    - **Validates: Requirements 8.13, 8.14, 9.9, 14.9**

  - [x] 6.3 Write unit tests for the wizard message paths
    - File: `tests/unit/calibration-wizard.test.ts`
    - Success, each failure reason with retry offered and previous Gate kept, not-calibrated status, ask-to-calibrate on load in sound mode, cancel on close keeps previous Gate
    - _Requirements: 8.1, 8.5, 8.6, 8.10, 8.11, 14.10_

- [x] 7. Signal gate and widened repetition range
  - [x] 7.1 Widen the Placeholder_Game target range to 1-100
    - Update the placeholder game logic and its clamp in `console-shell` code; default stays consistent with `ConsoleSettings`
    - _Requirements: 4.2, 14.12_

  - [x] 7.2 Create pure `skeleton/src/console/signal-gate.ts`
    - Route Signal_Events by `acceptsGameSignals(panelState)`: while open, nothing reaches Scanner, Shell_Flow, Game_Logic or Session_Tracker (and no elapsed time); events go to the Test_Area feed only
    - On open with a press on, emit exactly one synthetic `release` first; on close with raw signal on, treat raw as off until the next change to on
    - _Requirements: 1.4, 1.5, 2.1, 2.2, 2.3, 2.5, 2.7, 2.8, 10.10_

  - [x] 7.3 Write property tests for the signal gate and session count
    - File: `tests/property/signal-path.property.test.ts`, fake monotonic clock, no Phaser
    - **Property 1: Game_Signal_Path sees exactly the closed-panel events, plus the forced release**
    - **Property 18: Session repetition count equals accepted presses delivered while the panel is closed**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.8, 11.9, 11.12, 14.8**

  - [x] 7.4 Write the one-signal invariant test for the widened range
    - File: `tests/invariants/one-signal.test.ts`
    - **Property 20: Every repetition target in the widened range is reachable with one signal**
    - `repetitionTarget` 1-100, `scanIntervalMs` 500-5000, all filter ranges including bounds; exactly `repetitionTarget` accepted presses complete the game
    - **Validates: Requirements 14.12, 4.2**

- [x] 8. Public API and storage boundary
  - [x] 8.1 Export the new pure modules from `skeleton/src/index.ts`
    - Settings store, resolver, summary selector, panel reducer, calibration wizard logic, signal gate; no Phaser imports; DOM view not exported
    - _Requirements: 14.1, 14.3, 14.4_

  - [x] 8.2 Write the storage boundary test
    - File: `tests/invariants/storage-boundary.test.ts`
    - Scan files under `skeleton/src/engine/`, `skeleton/src/adapters/` and `debug.ts` for `localStorage`, `sessionStorage` and `document.cookie`; also assert the pure modules import no Phaser or DOM
    - _Requirements: 7.8, 7.9, 7.10, 14.1, 14.5, 14.13_

- [x] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. DOM view and Summary view
  - [x] 10.1 Create `skeleton/src/console/therapist-panel-view.ts`: shell and controls
    - Hidden `role="dialog" aria-modal="true"` overlay on the canvas parent
    - Controls for every setting of Requirement 3 with labels, descriptions, values with units (scan interval shown in seconds with one decimal), purpose note
    - Focus moves in on open, Tab trap, Escape and close button close, focus returns to the Hatch; 44x44 px targets, visible focus outline, single column from 320 px, text at least 16 px
    - All text through `t()`; changes dispatch `settingChanged` and re-render only changed nodes
    - Sound source choice starts the Sound_Adapter from the click; error sets source back to `press` with a localized message
    - _Requirements: 1.1, 1.2, 1.3, 1.6, 1.7, 1.8, 1.9, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.12, 3.13, 3.20, 3.21, 3.22, 3.23, 12.1, 13.8_

  - [x] 10.2 Add the Calibration_Wizard, Level_Meter and Test_Area to the panel view
    - Show sensitivity and wizard only when source is `sound`; start button runs `adapter.calibrate` from the click, progress bar, phase instruction, retry button
    - Level_Meter with Sound_Level, Gate line and off-threshold line on one scale, smooth movement, no blinking
    - Sensitivity change recomputes the Gate and applies it to the adapter at once
    - Test_Area pad: count, last 10 entries (type and seconds with one decimal), raw on/off state, reset button, fade indication started at most 3 times per second; Test_Area input only feeds the Press_Adapter and never the game
    - Reduced motion: panel fade at most 0.5 s; high contrast at least 7:1
    - _Requirements: 2.4, 2.5, 2.6, 3.11, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.10, 8.11, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.10, 13.4, 13.5, 13.6, 13.7

  - [x] 10.3 Add Copy link for parent to the panel view
    - Copy_Link_Button builds the link from the current page address with the encoded settings and no hash, writes to the clipboard, shows a localized confirmation
    - Clipboard missing or refused: show the link in a text field with all text selected and a localized copy-manually message
    - Read-only link field updated on every setting change; no network requests
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.8, 6.9, 13.1_

  - [x] 10.4 Add the Summary_View to the console TV screen
    - On Game_Logic `isComplete`, show repetitions (whole number, Polish plural forms), active time and longest hold in seconds with one decimal, and the message from `selectSummaryMessage`, together with "play again" and "EJECT"; Shell_Flow stays in Playing
    - Show the same view on EJECT in the Summary state, with a large "back to shelf" choice usable with one signal
    - "Play again" starts a new Session_Summary with zeros; summary discarded on dismiss; no minus signs, scores or failure wording; text height meets the console-shell minimum
    - _Requirements: 4.11, 4.12, 11.1, 11.2, 11.3, 11.4, 11.9, 11.10, 11.11, 13.9_

- [x] 11. Boot wiring
  - [x] 11.1 Wire settings resolution, persistence and URL sync in `skeleton/src/console/boot.ts`
    - Resolve initial settings with `resolveConsoleSettings(location.search, readStoredSettingsText(window.localStorage), context)`; `window.localStorage` is passed from this one place only
    - After every settings change: `history.replaceState` with the encoded query (no history entry, no reload) and `writeStoredSettingsText`
    - Pass `volume / 100` as `soundVolume` to the Game_Scene; apply filters, scan interval, language, high contrast and reduced motion at once; new `repetitionTarget` applies at the next Game_Logic creation
    - _Requirements: 3.13, 3.14, 3.15, 3.16, 3.17, 3.18, 3.19, 4.7, 4.9, 6.6, 6.7, 7.1, 7.3, 7.4, 7.5, 7.8_

  - [x] 11.2 Wire the panel, signal gate and sound mode in `boot.ts` and `signal-dispatch.ts`
    - Hatch opens the panel (replaces the placeholder, keeping console-shell 11.1, 11.2, 11.5-11.7); Scanner and Game_Logic pause while open and resume unchanged on close
    - Route all signals through `signal-gate.ts`; Panel_Input never reaches the Press_Adapter for the game; Sound_Adapter keeps running while the panel is open in sound mode
    - Keep calibration levels and Gate in a module-scope `let` (memory only, never in the URL or storage); start the Sound_Adapter with the sensitivity Gate when levels exist; on load with `src=sound` and no levels, open the panel on the wizard with the ask-to-calibrate message
    - Stop and release the microphone when switching to `press`; no background music in sound mode
    - _Requirements: 1.4, 1.5, 1.10, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.20, 3.21, 3.24, 4.10, 4.13, 8.1, 8.9, 8.10, 13.1, 13.2, 13.3_

- [x] 12. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- All test sub-tasks are required so that every design property is proven; each of Properties 1-20 has exactly one test task.
- The DOM view, clipboard, focus trap and CSS sizing have no generated input space. They are covered by the pure-logic tests and by manual verification.
- The `one-signal-rules` steering line was updated with the user's approval to allow localStorage in the Settings_Store only.
- This spec assumes the `console-shell` code (console-settings.ts, Session_Tracker, I18n, Shell_Flow, signal-dispatch.ts, boot.ts, `pushLogEntry`) already exists.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "3.1", "4.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.1", "2.2", "3.2", "4.2", "5.1", "6.1", "7.1"] },
    { "id": 2, "tasks": ["2.3", "2.4", "5.2", "5.3", "6.2", "6.3", "7.2"] },
    { "id": 3, "tasks": ["7.3", "7.4", "8.1", "8.2"] },
    { "id": 4, "tasks": ["9"] },
    { "id": 5, "tasks": ["10.1"] },
    { "id": 6, "tasks": ["10.2"] },
    { "id": 7, "tasks": ["10.3", "10.4"] },
    { "id": 8, "tasks": ["11.1"] },
    { "id": 9, "tasks": ["11.2"] },
    { "id": 10, "tasks": ["12"] }
  ]
}
```

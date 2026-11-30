# Implementation Plan: Signal Engine

## Overview

TypeScript (strict, no `any`). Build order: pure engine first, then the pure adapter logic (level gate, calibration), then the thin press and sound adapters, then the event-log reducer, the public API exports and the debug page. Engine, adapters, level gate and calibration import no Phaser. Tests live in `tests/unit` and `tests/property` (fast-check, at least 100 runs) and never import Phaser. Property test files carry the comment `Feature: signal-engine, Property N: <title>`.

## Tasks

- [x] 1. Implement the pure signal engine
  - [x] 1.1 Create engine types, constants and clamping
    - Create `skeleton/src/engine/signal-engine.ts` with `SignalEvent`, `FilterSettings`, `clampFilterSettings` (0-2000, 0-3000, 300-5000) and exported constant `OWN_SOUND_MARGIN_MS = 150`
    - Create `skeleton/src/engine/index.ts` barrel export
    - No DOM, no Phaser, no clock, no adapter imports
    - _Requirements: 1.1, 2.2, 2.3, 3.1, 3.2, 4.1, 4.2, 5.1, 5.2, 6.2, 10.4, 14.8_

  - [x] 1.2 Implement the `SignalEngine` state machine
    - `setRaw`, `advanceTo`, `setMuteWindow`, `setFilterSettings`, `pressCount`, each taking explicit timestamps and returning events
    - States: idle, pendingAcceptance, accepted, suppressed, discardedByMute; press stamped at on-time plus acceptance delay; hold measured from the press; at most one hold; order press, hold, release
    - Ignore older timestamps and repeated raw states; suppressed on-period stays silent until the next off
    - Mute: ignore raw changes, release at mute start if accepted, discard pending on-period, treat raw as off after mute end, extend an active window, ignore end <= start
    - Filter changes apply to on-periods that start later
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2.1, 2.5, 2.6, 3.5, 4.4, 4.5, 4.6, 5.3, 5.4, 6.1, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 11.3_

  - [x]* 1.3 Write property test for filter clamping
    - **Property 9: Filter clamping**
    - **Validates: Requirements 3.1, 3.2, 4.1, 4.2, 5.1, 5.2**

  - [x]* 1.4 Write property test for the acceptance delay gate
    - **Property 1: Acceptance delay gate**
    - **Validates: Requirements 1.2, 1.4, 1.6, 3.3, 3.4**

  - [x]* 1.5 Write property test for minimum press spacing
    - **Property 2: Minimum press spacing**
    - **Validates: Requirements 4.3, 4.4, 4.5, 4.6**

  - [x]* 1.6 Write property test for the hold mechanism
    - **Property 5: Hold mechanism**
    - **Validates: Requirements 1.5, 1.8, 5.3, 5.4, 5.5**

  - [x]* 1.7 Write property test for event ordering
    - **Property 6: Event ordering per on-period**
    - **Validates: Requirements 1.7**

  - [x]* 1.8 Write property test for replay determinism
    - **Property 7: Replay determinism**
    - **Validates: Requirements 2.4**

  - [x]* 1.9 Write property test for invalid input
    - **Property 8: Invalid input is a no-op**
    - **Validates: Requirements 2.5, 2.6**

  - [x]* 1.10 Write property test for mute start reconciliation
    - **Property 10: Mute window start reconciles the open on-period**
    - **Validates: Requirements 6.4, 6.5**

  - [x]* 1.11 Write property test for mute end
    - **Property 11: Mute window end is treated as off**
    - **Validates: Requirements 6.6**

  - [x]* 1.12 Write property test for mute window set semantics
    - **Property 12: Mute window set semantics**
    - **Validates: Requirements 6.7, 6.8**

  - [x]* 1.13 Write property test for no accepted signal during mute
    - **Property 13: No accepted signal during mute**
    - **Validates: Requirements 6.3, 6.9**

  - [x]* 1.14 Write property test for completability
    - **Property 18: Completability with one signal**
    - Generate filter settings across the full ranges, including both bounds
    - **Validates: Requirements 11.1, 11.2, 14.6**

  - [x]* 1.15 Write property test for the press count
    - **Property 19: Press count is monotonic and equals accepted signals**
    - **Validates: Requirements 11.3, 11.4, 14.3**

  - [x]* 1.16 Write unit tests for the engine
    - Clamping bounds (0, 2000, 300, 5000, 3000 and one value outside each)
    - Worked hold example with concrete timestamps, including hold fired by `advanceTo` alone
    - Worked mute example with the 150 ms margin, and a filter change mid-timeline
    - Event type shape carries only type and timestamp
    - _Requirements: 1.1, 1.5, 1.8, 3.2, 3.5, 4.2, 5.2, 6.2, 6.4, 10.4, 14.4_

- [x] 2. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Implement pure adapter logic
  - [x] 3.1 Create the adapter interface and level gate
    - `skeleton/src/adapters/adapter.ts`: `RawSignalCallback` and `Adapter` (start, stop, callback of timestamp and on/off)
    - `skeleton/src/adapters/level-gate.ts`: `GateSettings` and pure `applyHysteresis` (on at the gate, off at gate minus margin, hold between)
    - _Requirements: 8.6, 8.7, 8.8, 8.12, 10.2, 10.3_

  - [x] 3.2 Implement calibration math
    - `skeleton/src/adapters/calibration.ts`: `MIN_SEPARATION = 0.08`, `HYSTERESIS_FRACTION = 0.3`, `MIN_PHASE_SAMPLES = 10`
    - `summarize` (RMS), `computeGate` (midpoint), `computeHysteresisMargin`, `finishCalibration` returning a `CalibrationResult`, `applySensitivity` (clamped, monotonic)
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.9_

  - [x]* 3.3 Write property test for hysteresis conversion
    - **Property 14: Hysteresis conversion mechanism**
    - **Validates: Requirements 8.6, 8.7, 8.8**

  - [x]* 3.4 Write property test for the calibration gate and margin
    - **Property 15: Calibration gate midpoint and margin**
    - **Validates: Requirements 9.3, 9.4, 9.7, 14.2**

  - [x]* 3.5 Write property test for calibration failure
    - **Property 16: Calibration failure preserves the previous gate**
    - **Validates: Requirements 9.5, 9.6**

  - [x]* 3.6 Write property test for sensitivity
    - **Property 17: Sensitivity adjustment stays in range and moves monotonically**
    - **Validates: Requirements 9.9**

  - [x]* 3.7 Write unit tests for the level gate and calibration
    - Worked hysteresis example, exact separation boundary, exactly 10 versus 9 samples
    - _Requirements: 8.6, 8.7, 8.8, 9.3, 9.5, 9.6_

- [x] 4. Implement the press adapter
  - [x] 4.1 Implement `PressAdapter` and `reduceDownSources`
    - `skeleton/src/adapters/press-adapter.ts`: pure reducer over source ids (`key:<code>`, `pointer:<id>`) plus `release-all`
    - Listeners for keydown, keyup, pointerdown, pointerup, pointercancel, blur and visibilitychange; ignore key repeat; ignore key identity and pointer position
    - Listener target injectable for tests; `stop()` removes every listener; no filter or timing logic
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 14.8_

  - [x]* 4.2 Write property test for the down-source reducer
    - **Property 20: Press adapter down-source reducer**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**

  - [x]* 4.3 Write unit tests for the press adapter with a fake event target
    - Key repeat, two keys held, pointercancel, blur and hidden release, listener removal on stop
    - _Requirements: 7.5, 7.6, 7.9, 14.7_

- [x] 5. Implement the sound adapter
  - [x] 5.1 Implement `SoundAdapter`
    - `skeleton/src/adapters/sound-adapter.ts`: `getUserMedia` with `echoCancellation`, `noiseSuppression`, `autoGainControl` all false; injectable media and audio-context factories
    - Per-frame RMS level at 30 Hz or faster; convert with `applyHysteresis`; keep no samples beyond the current frame
    - Typed errors `permission-denied` and `unavailable`, raw reported off on error
    - `calibrate()` with 2000 ms silence then 3000 ms sound, phase and level progress callback, keeps the previous gate on failure; sensitivity via `applySensitivity`
    - `stop()` stops every track and closes the audio context; no network, storage or recording
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.10, 8.11, 8.12, 9.1, 9.5, 9.6, 9.8, 14.8, 15.1, 15.2, 15.3, 15.5_

  - [x]* 5.2 Write unit tests for the sound adapter with fakes
    - Constraints passed to `getUserMedia`, denied and unavailable errors, 30 Hz sampling, calibration phases and progress, stop cleanup
    - _Requirements: 8.1, 8.2, 8.5, 8.10, 9.1, 9.8, 14.7_

  - [x]* 5.3 Write property test for silence below the gate
    - **Property 4: Silence below the gate never produces an event**
    - **Validates: Requirements 8.9, 14.1**

  - [x]* 5.4 Write property test for adapter equivalence
    - **Property 3: Engine output is adapter-independent**
    - Drive one timeline through the press adapter and the sound adapter fakes into two engines
    - **Validates: Requirements 10.1, 14.1**

- [x] 6. Implement the debug event log reducer
  - [x] 6.1 Create `pushLogEntry`
    - `skeleton/src/session/event-log.ts`: pure, newest first, capped length, no DOM
    - _Requirements: 12.6_

  - [x]* 6.2 Write property test for log trimming
    - **Property 21: Debug log trimming reducer**
    - **Validates: Requirements 12.6**

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Export the public API
  - [x] 8.1 Update `skeleton/src/index.ts`
    - Re-export engine, adapter interface, `PressAdapter`, `SoundAdapter`, calibration, level gate and `pushLogEntry`, keeping `CONSOLE_BRAND`
    - _Requirements: 2.7_

- [x] 9. Build the debug page
  - [x] 9.1 Create `debug.html` and `debug.ts`
    - Single-column layout down to 320 px, large touch controls, no Phaser, imports only from `skeleton/src/index.ts`
    - Source select (press or sound); microphone starts only on a user gesture; readable error on denied access
    - Filter controls limited to the allowed ranges; level bar with gate line and gate-minus-margin line; calibration button with phase and resulting gate; mute button for 1000 ms plus 150 ms
    - Raw on/off state shown apart from the event list; event list of at most 100 entries, newest first
    - Smooth level bar, no blinking; settings in memory only; no cookie, storage or network; no medical claims
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 12.13, 12.14, 12.15, 13.4, 15.4_

  - [x] 9.2 Add `debug.html` to the Vite build
    - Update `findPages()` in `vite.config.ts` to add `debug` as an entry, keeping the `apps/*` discovery and base `/kiroween-2026/`
    - _Requirements: 13.1, 13.2, 13.3, 13.5_

  - [x]* 9.3 Write unit tests for structure and privacy
    - Source scan: no `phaser`, no DOM globals in `skeleton/src/engine/`, no `any` in engine and adapters, no `fetch`, `XMLHttpRequest`, `localStorage`, `document.cookie` in engine, adapters and `debug.ts`
    - `findPages()` includes `debug.html` and still finds `apps/*/index.html`
    - _Requirements: 2.3, 13.4, 13.5, 14.5, 14.8, 15.2, 15.3, 15.4, 15.5_

- [x] 10. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests validate universal correctness properties; unit tests cover examples and edge cases
- Tests never import Phaser and replay timelines through plain timestamps

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9", "1.10", "1.11", "1.12", "1.13", "1.14", "1.15", "1.16"] },
    { "id": 3, "tasks": ["2"] },
    { "id": 4, "tasks": ["3.1", "6.1"] },
    { "id": 5, "tasks": ["3.2", "3.3", "4.1", "6.2"] },
    { "id": 6, "tasks": ["3.4", "3.5", "3.6", "3.7", "4.2", "4.3", "5.1"] },
    { "id": 7, "tasks": ["5.2", "5.3", "5.4"] },
    { "id": 8, "tasks": ["7"] },
    { "id": 9, "tasks": ["8.1"] },
    { "id": 10, "tasks": ["9.1", "9.2"] },
    { "id": 11, "tasks": ["9.3"] },
    { "id": 12, "tasks": ["10"] }
  ]
}
```

# Design Document

## Overview

The signal engine turns a timestamped on/off raw signal into exactly three events — press, release, hold — according to three therapist filters and a mute window. It is pure TypeScript: no DOM, no Phaser, no internal clock. Every input, including the passage of time, arrives as an explicit timestamp argument, so any timeline can be replayed deterministically in a test.

Two adapters sit in front of the engine: the press adapter (keyboard, pointer, touch) and the sound adapter (microphone level with hysteresis and a calibration routine). Both reduce their source to the same minimal shape — a callback fed `(timestamp, on | off)` — so the engine never knows which adapter produced a given raw change.

A debug page (`debug.html`) wires one adapter and the engine together behind simple controls, for manual testing on a phone.

This design resolves three values the requirements left open:

- **Calibration summary statistic**: the root-mean-square (RMS) of the samples in each phase. Sound_Level is already an RMS value (per the requirements' design assumptions), so summarizing a phase by the RMS of its per-frame RMS values is consistent with how the level itself is computed, resists being skewed by a single spike the way a max would, and resists being hidden by a quiet stretch the way a plain mean can for signals that are "on" only part of the time (e.g. a child's voice with pauses). It stays a single pure formula shared by both phases, as Requirement 9.2 requires.
- **Minimum separation between silence and sound level**: **0.08** (on the 0–1 normalized scale). This is small enough that a child's voice over typical room noise clears it easily, but large enough to reject a calibration run where the "sound" phase was accidentally silent too. It is a named constant so a therapist-facing tuning pass can revisit it without touching the formula.
- **Hysteresis fraction**: **0.3** of the distance from the silence level to the Gate. The off threshold (`Gate - Hysteresis_Margin`) then sits strictly above the measured silence level (Requirement 9.4's intent) while still giving a comfortable gap below the Gate so normal voice level variation does not chatter the raw signal on/off. Both the separation and the fraction are exported as named constants from the calibration module, not hard-coded inline, so they are easy to find and adjust.

## Architecture

```
signal source -> adapter -> signal engine (therapist filters) -> events: press / release / hold -> game
```

```mermaid
flowchart LR
    subgraph Sources
        KB[Keyboard / Pointer / Touch]
        MIC[Microphone]
    end
    subgraph Adapters["skeleton/src/adapters/"]
        PA[Press_Adapter]
        SA[Sound_Adapter]
        CAL[Calibration]
    end
    subgraph Engine["skeleton/src/engine/ (pure)"]
        SE[Signal_Engine]
    end
    GAME[Game logic]
    DEBUG[debug.html]

    KB --> PA
    MIC --> SA
    CAL -. sets Gate .-> SA
    PA -- "(timestamp, on|off)" --> SE
    SA -- "(timestamp, on|off)" --> SE
    SE -- "press / release / hold" --> GAME
    SE -- "press / release / hold" --> DEBUG
    PA -. raw state .-> DEBUG
    SA -. level, gate .-> DEBUG
```

### Module layout

```
skeleton/src/engine/
  signal-engine.ts      SignalEngine class, event types, FilterSettings, clamping
  index.ts              barrel export for the engine
skeleton/src/adapters/
  adapter.ts             shared Adapter interface
  press-adapter.ts       keyboard/pointer/touch -> raw on/off
  sound-adapter.ts       Web Audio access, delegates conversion to level-gate.ts
  level-gate.ts          pure Sound_Level -> on/off hysteresis conversion
  calibration.ts         pure calibration math (statistic, gate, margin, sensitivity)
skeleton/src/index.ts     re-exports the above as the template's public API
debug.html, debug.ts      manual test page (Vite entry, module script)
```

`debug.ts` and `scene.ts`-style Phaser code never appear in `skeleton/src/engine/` or `skeleton/src/adapters/`; those two directories import nothing from `phaser` and nothing from `document`/`window` except inside the thin Web Audio and DOM-event edges of the adapters, which are themselves isolated behind the pure `level-gate.ts` and the pure reducer inside `press-adapter.ts` (see Components).

### Why this split

- The engine must be replay-tested without a browser (Requirement 2), so all browser access (Web Audio, DOM events) lives only in the adapters, and even there the *decision* logic (down-count reducer, hysteresis conversion, calibration math) is factored into pure functions the adapters call, so those decisions are also unit/property-testable without a browser.
- Keeping `FilterSettings` as plain data passed into the engine (not read from a global) lets the engine be constructed fresh per test and per game session, and lets the settings module (out of scope here) own URL encoding without the engine knowing about URLs.

## Components and Interfaces

### `SignalEngine` (skeleton/src/engine/signal-engine.ts)

```ts
export type SignalEvent =
  | { type: 'press'; timestamp: number }
  | { type: 'release'; timestamp: number }
  | { type: 'hold'; timestamp: number };

export interface FilterSettings {
  acceptanceDelayMs: number;   // clamped to 0..2000
  ignoreRepeatMs: number;      // clamped to 0..3000
  holdThresholdMs: number;     // clamped to 300..5000
}

export function clampFilterSettings(settings: FilterSettings): FilterSettings;

export class SignalEngine {
  constructor(settings: FilterSettings);

  /** Update one or more filters. Applies to on-periods that start after this call. */
  setFilterSettings(settings: Partial<FilterSettings>, now: number): void;

  /** Report a raw on/off change at an explicit timestamp. Emits 0+ events. */
  setRaw(on: boolean, timestamp: number): SignalEvent[];

  /** Advance time with no raw change, so a due hold can fire. Emits 0+ events. */
  advanceTo(timestamp: number): SignalEvent[];

  /** Mute the engine from start to end (end must be > start). Emits 0+ events (a release if needed). */
  setMuteWindow(start: number, end: number): SignalEvent[];

  /** Number of Press_Events emitted so far (== number of Accepted_Signals). */
  readonly pressCount: number;
}
```

`setRaw` and `advanceTo` are the only two ways time moves forward; both take an explicit timestamp and both return the events produced by that step, so a caller (test or adapter glue) can replay a whole timeline as a flat list of calls and concatenate the results to get the full event sequence. This directly supports Requirement 2 (replayable, clock-free) and Requirement 1.8 (a due hold fires "as soon as the caller advances time to or past the due timestamp," which `advanceTo` exists to express explicitly).

Internally the engine tracks one `OnPeriodState` at a time (`idle`, `pendingAcceptance`, `accepted(pressTimestamp, holdFired)`, `suppressed`, `discardedByMute`) plus `lastTimestamp`, `lastPressTimestamp` (for ignore-repeat spacing), and the active `MuteWindow | null`. This state machine is the one place the ordering guarantee (press, then at most one hold, then release — Requirement 1.7) is enforced, because it is the only code path that appends to the returned event array.

### `Adapter` (skeleton/src/adapters/adapter.ts)

```ts
export interface RawSignalCallback {
  (timestamp: number, on: boolean): void;
}

export interface Adapter {
  start(onChange: RawSignalCallback): void;
  stop(): void;
}
```

This is the entire surface the engine or any glue code needs (Requirement 10.2); it carries no information distinguishing press from sound (Requirement 10.3).

### `PressAdapter` (skeleton/src/adapters/press-adapter.ts)

Wraps `keydown`/`keyup`/`pointerdown`/`pointerup`/`pointercancel`/`visibilitychange`/`blur` listeners. All "how many sources are currently down" logic is factored into a tiny pure reducer so it is unit/property-testable without a DOM:

```ts
export type DownSourceId = string; // e.g. "key:Space", "pointer:3"

export function reduceDownSources(
  current: ReadonlySet<DownSourceId>,
  action: { id: DownSourceId; down: boolean } | { type: 'release-all' }
): ReadonlySet<DownSourceId>;
```

Raw signal is "on" whenever the resulting set is non-empty, "off" when it becomes empty. `blur`/`visibilitychange` dispatch `{ type: 'release-all' }`. `stop()` removes every listener added by `start()`.

### `SoundAdapter` and `LevelGate` (skeleton/src/adapters/sound-adapter.ts, level-gate.ts)

`level-gate.ts` is pure:

```ts
export interface GateSettings {
  gate: number;              // 0..1
  hysteresisMargin: number;  // 0..gate
}

/** Pure hysteresis conversion: given the previous on/off state and a new level, returns the new state. */
export function applyHysteresis(previousOn: boolean, level: number, settings: GateSettings): boolean;
```

`SoundAdapter` owns the Web Audio graph (`getUserMedia` with all three processing flags false, an `AnalyserNode` read on an animation/interval tick), computes each frame's RMS `Sound_Level` from the time-domain buffer, and calls `applyHysteresis` to decide whether to invoke the `RawSignalCallback`. It never stores samples beyond the current frame's buffer (Requirement 8.3) and never sends data anywhere (8.4).

### `Calibration` (skeleton/src/adapters/calibration.ts)

Pure math, driven by timestamped samples the `SoundAdapter` collects during the two phases:

```ts
export const MIN_SEPARATION = 0.08;
export const HYSTERESIS_FRACTION = 0.3;
export const MIN_PHASE_SAMPLES = 10;

export type CalibrationResult =
  | { ok: true; gate: number; hysteresisMargin: number; silenceLevel: number; soundLevel: number }
  | { ok: false; reason: 'insufficient-separation' | 'insufficient-samples' };

export function summarize(samples: readonly number[]): number; // RMS of the samples

export function computeGate(silenceLevel: number, soundLevel: number): number; // midpoint

export function computeHysteresisMargin(silenceLevel: number, gate: number): number; // fraction * (gate - silenceLevel)

export function finishCalibration(
  silenceSamples: readonly number[],
  soundSamples: readonly number[]
): CalibrationResult;

/** Moves the gate between silenceLevel and soundLevel in proportion to `sensitivity` (0..1), clamped to that range. */
export function applySensitivity(
  silenceLevel: number,
  soundLevel: number,
  sensitivity: number
): number;
```

`SoundAdapter.calibrate()` drives the 2000 ms silence phase then the 3000 ms sound phase using its own sample stream, reports phase/level progress to its caller as it goes, and calls `finishCalibration` at the end; on `ok: false` it keeps the previous `GateSettings` unchanged.

### `debug.ts` / `debug.html`

A small Vite entry (added to `findPages()` in `vite.config.ts`) that:
- lets the user pick `PressAdapter` or `SoundAdapter`,
- starts the chosen adapter on a user gesture,
- feeds raw changes into one `SignalEngine` instance constructed from the on-page filter controls,
- renders the level bar, gate line, gate-minus-margin line, raw state, and an event log.

The event log uses a pure trimming reducer so its 100-entry cap is independently testable:

```ts
export function pushLogEntry<T>(log: readonly T[], entry: T, max: number): readonly T[];
```

`debug.ts` imports only from `skeleton/src/` (engine, adapters, this reducer) and never imports `phaser` (Requirement 13.4).

## Data Models

```ts
// skeleton/src/engine/signal-engine.ts
type OnPeriodState =
  | { kind: 'idle' }
  | { kind: 'pendingAcceptance'; onSince: number }
  | { kind: 'accepted'; pressTimestamp: number; holdFired: boolean }
  | { kind: 'suppressed' }          // ignore-repeat window ate this on-period
  | { kind: 'discardedByMute' };    // mute window started before a press could fire

interface MuteWindow { start: number; end: number }

interface EngineState {
  settings: FilterSettings;
  raw: boolean;                 // last known raw on/off
  lastTimestamp: number;        // monotonic guard, Requirement 2.5
  lastPressTimestamp: number | null;
  onPeriod: OnPeriodState;
  mute: MuteWindow | null;
  pressCount: number;
}
```

```ts
// skeleton/src/adapters/calibration.ts
interface CalibrationPhaseSample { timestamp: number; level: number } // level: Sound_Level, 0..1
```

No data model here is persisted; everything lives in memory for the lifetime of the engine/adapter instance, matching Requirement 15.4 (debug page keeps settings/gate in memory only) and the broader no-storage rule.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Acceptance delay gate

For all timelines and acceptance-delay values, an on-period produces a press if and only if it lasts at least the acceptance delay and is not otherwise suppressed (by the ignore-repeat window or a mute window); when it does produce a press, the press is stamped at on-time + acceptance delay.

**Validates: Requirements 1.2, 1.4, 1.6, 3.3, 3.4**

### Property 2: Minimum press spacing

For all timelines and filter settings, any two consecutive Press_Events are at least the ignore-repeat window apart; an on-period whose would-be press falls inside that window after the previous press produces no press, hold or release event at all, even if it lasts long enough to otherwise reach the hold threshold.

**Validates: Requirements 4.3, 4.4, 4.5, 4.6**

### Property 3: Engine output is adapter-independent

For all timelines and filter settings, delivering the same sequence of `(timestamp, on|off)` raw changes through the Press_Adapter or through the Sound_Adapter into equivalent engine instances produces identical event sequences.

**Validates: Requirements 10.1**

### Property 4: Silence below the gate never produces an event

For all sequences of Sound_Level samples that never exceed the Gate, the Sound_Adapter together with the Signal_Engine emits no press, hold or release event.

**Validates: Requirements 8.9**

### Property 5: Hold mechanism

For all timelines and filter settings, an accepted on-period emits a Hold_Event if and only if the time from its Press_Event to its Release_Event (or to the end of the replay, if still on) is at least the hold threshold; at most one Hold_Event is ever emitted per on-period; when one is emitted, it is emitted the moment the caller advances time to or past press-time + hold threshold, with no further raw input required.

**Validates: Requirements 1.5, 1.8, 5.3, 5.4, 5.5**

### Property 6: Event ordering per on-period

For all timelines, the events produced for any single on-period, in emission order, are a prefix of the sequence [press, hold, release] — i.e. hold never precedes press and release never precedes press or hold.

**Validates: Requirements 1.7**

### Property 7: Replay determinism

For all timelines and filter settings, replaying the identical sequence of `setRaw`/`advanceTo` calls into two freshly constructed `SignalEngine` instances with the same initial settings produces identical event sequences from both.

**Validates: Requirements 2.4**

### Property 8: Invalid input is a no-op

For all engine states, a `setRaw`/`advanceTo` call carrying a timestamp earlier than the latest timestamp already received, or a `setRaw` call repeating the current raw state, emits no event and leaves the engine's state unchanged.

**Validates: Requirements 2.5, 2.6**

### Property 9: Filter clamping

For all numeric inputs and for each of the three filters, constructing or updating `FilterSettings` with that value yields an effective value equal to the input clamped to that filter's allowed range (0–2000 for acceptance delay, 0–3000 for ignore-repeat, 300–5000 for hold threshold).

**Validates: Requirements 3.1, 3.2, 4.1, 4.2, 5.1, 5.2**

### Property 10: Mute window start reconciles the open on-period

For all engine states and mute-window start timestamps, setting a mute window that starts while an accepted signal is on emits exactly one Release_Event at the start timestamp, and setting one that starts while a raw signal is on but has not yet produced a press discards that on-period with no event.

**Validates: Requirements 6.4, 6.5**

### Property 11: Mute window end is treated as off

For all engine states, if the raw signal is still on when an active mute window ends, the engine behaves as if the raw signal were off until the next explicit change to on after the mute window's end.

**Validates: Requirements 6.6**

### Property 12: Mute window set semantics

For all pairs of mute-window requests, setting a new mute window while one is already active extends the active window to the later of the two end timestamps while keeping the earlier start; a request whose end is not later than its start is ignored and leaves any active mute window unchanged.

**Validates: Requirements 6.7, 6.8**

### Property 13: No accepted signal during mute

For all timelines and mute windows, no Press_Event or Hold_Event timestamp ever falls inside an active mute window.

**Validates: Requirements 6.3, 6.9**

### Property 14: Hysteresis conversion mechanism

For all sequences of Sound_Level samples, Gate and Hysteresis_Margin values, `applyHysteresis` reports on exactly from the first sample that reaches or exceeds the Gate while previously off, reports off exactly from the first sample that falls to or below Gate − Hysteresis_Margin while previously on, and otherwise holds the previous state.

**Validates: Requirements 8.6, 8.7, 8.8**

### Property 15: Calibration gate midpoint and margin

For all silence levels and sound levels that satisfy the minimum separation, `computeGate` returns a value strictly greater than the silence level and strictly less than the sound level, and `computeHysteresisMargin` returns a value strictly greater than zero such that Gate − Hysteresis_Margin is strictly greater than the silence level.

**Validates: Requirements 9.3, 9.4, 9.7**

### Property 16: Calibration failure preserves the previous gate

For all silence-phase and sound-phase sample sets, `finishCalibration` reports failure, without producing a new gate, whenever the summarized sound level does not exceed the summarized silence level by at least the minimum separation, or whenever either phase has fewer than 10 samples.

**Validates: Requirements 9.5, 9.6**

### Property 17: Sensitivity adjustment stays in range and moves monotonically

For all silence levels, sound levels and sensitivity values in their valid range, `applySensitivity` returns a gate within [silence level, sound level], and increasing the sensitivity value never decreases the returned gate.

**Validates: Requirements 9.9**

### Property 18: Completability with one signal

For all filter settings within the allowed ranges, there exists a timeline — and the engine, given it, always emits accordingly — such that an on-period lasting at least the acceptance delay and starting at least the ignore-repeat window after the previous press always yields a Press_Event, and an on-period lasting at least the acceptance delay plus the hold threshold always yields a Hold_Event.

**Validates: Requirements 11.1, 11.2**

### Property 19: Press count is monotonic and equals accepted signals

For all timelines, the engine's `pressCount` never decreases as the timeline is replayed, and at every point equals the number of On_Periods that have produced a Press_Event so far.

**Validates: Requirements 11.4**

### Property 20: Press adapter down-source reducer

For all sequences of down/up actions and release-all actions across any number of distinct source ids, `reduceDownSources` yields a non-empty set if and only if at least one source is currently down, and `release-all` always yields the empty set regardless of prior state.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**

### Property 21: Debug log trimming reducer

For all sequences of pushed entries and any positive cap, `pushLogEntry` never returns a log longer than the cap, and the log's order is always newest-first.

**Validates: Requirements 12.6**

## Error Handling

- **Microphone permission denied or unavailable** (Requirement 8.2): `SoundAdapter.start()` returns a rejected promise / calls an `onError` callback with a typed error (`{ kind: 'permission-denied' | 'unavailable' }`), and reports the raw signal as off. The debug page catches this and shows a readable message (Requirement 12.14); it never throws past the adapter boundary.
- **Calibration failure** (Requirements 9.5, 9.6): modeled as a return value (`CalibrationResult`), not a thrown exception, since it is an expected, recoverable outcome the caller must branch on. The previous `GateSettings` are left untouched.
- **Invalid mute window** (Requirement 6.8, end ≤ start): `setMuteWindow` is a no-op; it does not throw, since therapist-controlled or programmatic callers should not need a try/catch for a value that is simply out of range — the engine instead ignores it, consistent with the clamping behavior used elsewhere for out-of-range filter values.
- **Out-of-range filter settings**: clamped, never thrown (Requirements 3.2, 4.2, 5.2) — consistent with "be forgiving of input, strict about internal invariants."
- **Out-of-order timestamps and no-op raw changes** (Requirements 2.5, 2.6): silently ignored, not errors — a slightly-out-of-order event from an adapter (e.g. two DOM events in the same frame) must never crash a therapy session.
- **Engine internal invariant violations** (e.g. a hold firing twice for one on-period): prevented structurally by the single state machine described in Components, not handled defensively at the call site; if the state machine is implemented correctly these cannot occur, and the property tests for Properties 5 and 6 are the safety net.

## Testing Strategy

**Dual approach.** Property tests (fast-check, already a dependency at `fast-check@4.11.0`) cover the 21 universal properties above, each as a single `fc.assert(fc.property(...))` test configured for a minimum of 100 runs. Unit tests cover concrete examples and edge cases: exact clamping boundaries (0, 2000, 300, 5000, 3000 and one value just outside each bound), a worked hold example with concrete timestamps, a worked mute example, the dynamic "filter change mid-timeline" behavior (Requirement 3.5), and the non-property-testable structural/architectural/wiring requirements called out in the prework (event-type shape, export surface, import boundaries, Web Audio wiring with fakes, DOM event wiring with fake events, calibration phase-timing and progress callbacks, debug-page layout/controls, build/hosting, and the privacy absence-of-network/storage checks).

**Generators.**
- A `Timeline` generator produces a finite sequence of `(timestamp, on|off)` raw changes with non-decreasing timestamps starting from off, including runs with zero-length gaps, very short on-periods, and on-periods spanning multiple filter boundaries.
- A `FilterSettings` generator covers the full allowed ranges for each filter, explicitly including both inclusive bounds, per Requirement 14.6.
- A `SoundLevel` sample-sequence generator produces values in [0, 1], including runs that hover near the gate and margin to exercise hysteresis edges.
- Out-of-range numeric generators (negative, zero, boundary, boundary+1, very large) feed the clamping property (Property 9).

**Placement**, per the repo's test layout convention:
- `tests/property/`: one file per property, each tagged in a comment as `Feature: signal-engine, Property {n}: {property title}`, fast-check, ≥100 runs.
- `tests/unit/`: clamping boundary examples, worked hold/mute examples, filter-change-mid-timeline example, adapter wiring tests against injected fakes (fake DOM `EventTarget`, fake `MediaStream`/`AnalyserNode`), debug-page structural checks, and the privacy/no-network checks.
- `tests/invariants/`: reserved for cross-cutting invariants if later specs add them; this spec's invariants are expressed as the property tests above.

None of these tests import `phaser` or a DOM-only module; adapter tests inject fakes for `addEventListener`/`getUserMedia`/`AudioContext` rather than relying on a real browser, so the whole suite runs under Vitest in Node (Requirement 14.5, 14.7). The engine, press adapter and sound adapter source files compile under TypeScript strict mode with no `any` (Requirement 14.8), which `tsc --noEmit` enforces in CI alongside the test run.

**PBT library**: fast-check, already pinned in `package.json` (`fast-check@4.11.0`). No property-based testing is implemented from scratch.

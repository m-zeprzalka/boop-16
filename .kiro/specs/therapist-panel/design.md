# Design Document

## Overview

This feature replaces the `console-shell` Therapist_Panel_Placeholder with the real Therapist_Panel: a DOM overlay opened from the Hatch that lets a therapist set every Console_Setting, run a sound calibration, watch accepted presses on a Test_Area, copy a settings link, and see a friendly Session_Summary after a game. It extends, but does not re-implement, three existing pieces: the `console-shell` modules (`Console_Settings`/`Settings_Codec`, `Session_Tracker`, `I18n`, the Hatch/Shell_Flow wiring), and the already-implemented pure signal engine and adapters in `skeleton/src/engine/` and `skeleton/src/adapters/` (`SignalEngine`, `PressAdapter`, `SoundAdapter`, `applySensitivity`, `computeHysteresisMargin`, `applyHysteresis`).

Everything new is organized the same way the rest of the template is: pure TypeScript reducers and codecs with no Phaser and no DOM (`Panel_Reducer`, `Settings_Codec` extension, `Settings_Resolver`, `Settings_Store`, `Summary_Message_Selector`), and one DOM view layer in `skeleton/src/console/` that reads that pure state and renders it. The Therapist_Panel is a plain HTML overlay (not a Phaser scene) because it needs real form controls, native focus trapping and `navigator.clipboard`; Phaser only continues to render the TV screen and the Hatch underneath it. This matches `structure.md`'s rule that Phaser lives only in `scene.ts` files and `skeleton/src/console/` — the panel's *view* file lives in `skeleton/src/console/` and is allowed to touch the DOM, but the panel's *logic* (`Panel_Reducer`) does not.

Out of scope (per requirements): the motion signal source, the blow adapter, and the full insert animation.

## Architecture

```
                         ┌───────────────────────────────────────────────────────┐
                         │                     Console (existing)                  │
                         │  boot.ts, console-scene.ts (Phaser, TV + Hatch + Shelf)  │
                         └───────────────▲─────────────────────────┬───────────────┘
                                          │ opens/closes             │ reads Panel_State
                          Hatch activated │                          │ to gate dispatch
                                          │                          ▼
                         ┌────────────────┴──────────────┐  ┌──────────────────────────┐
                         │   therapist-panel-view.ts       │  │  signal-dispatch.ts        │
                         │  (new, DOM, skeleton/src/console)│  │ (existing, extended: reads │
                         │  renders Panel_State, wires      │  │ acceptsGameSignals(panel)  │
                         │  native inputs -> Panel_Reducer  │  │ before routing to Game)    │
                         └───────────────┬──────────────────┘  └──────────────────────────┘
                                          │ events
                                          ▼
                         ┌──────────────────────────────────┐
                         │        panel-reducer.ts (new, pure)│
                         │  Panel_State × Panel_Event -> next  │
                         └───────────────┬────────────────────┘
                                          │ reads/writes
          ┌───────────────────┬──────────┴───────────┬───────────────────────┐
          ▼                   ▼                       ▼                       ▼
┌───────────────────┐ ┌─────────────────┐   ┌──────────────────────┐ ┌──────────────────┐
│ console-settings.ts │ │ settings-store.ts│   │ summary-message-     │ │ calibration.ts    │
│ (existing, extended)│ │ (new, pure,      │   │ selector.ts (new,    │ │ (existing, pure,  │
│ + settings-resolver │ │  Storage_Like)   │   │ pure)                 │ │  unchanged)        │
│ .ts (new, pure)     │ │                  │   │                       │ │                    │
└─────────────────────┘ └─────────────────┘   └──────────────────────┘ └────────────────────┘
```

- **Panel_Reducer** (`skeleton/src/console/panel-reducer.ts`) is the single pure state machine for everything that happens while the panel is open: open/close, every setting change, the Calibration_Wizard's phases, link-copy outcomes, and the Test_Area log. It owns a `ConsoleSettings` value (via `console-settings.ts`), so changing a setting and reading the live settings are the same state. This mirrors the existing pattern of `Shell_Flow`/`Scanner` in `console-shell`: one reducer, one concern, exercised directly by property tests without Phaser or the DOM.
- **therapist-panel-view.ts** is the only file that touches the DOM for the panel. It is intentionally *not* a Phaser scene: Requirement 1.6-1.9 (tab order, focus trap, 44px targets, single-column layout) and Requirement 6 (clipboard) are native-DOM concerns that Phaser's canvas cannot provide accessibly. It renders an absolutely-positioned HTML `<div>` over the Phaser canvas, built once and toggled with `hidden`/ARIA attributes, and translates native DOM events (`input`, `click`, `keydown`) into `PanelEvent` values for the reducer, then re-renders from the returned `PanelState`. This keeps the steering rule "Phaser only draws and animates; it never reads input for games" intact, since the panel is not a game and Phaser is not reading this input — the existing Hatch (Phaser, console-scene.ts) only ever emits `open`/`close`-shaped events into this same reducer.
- **signal-dispatch.ts** (existing in `console-shell`) is extended with one more gate: before routing any `SignalEvent` to Scanner/Shell_Flow/Game_Logic, the Console checks `acceptsGameSignals(panelState)` (Requirement 10.10). When false, events are routed only to the panel's Test_Area feed, never to Scanner, Shell_Flow or Session_Tracker (Requirement 2.1, 2.7). This is the same "thin routing glue" role `signal-dispatch.ts` already has in `console-shell`'s design — no new business rule is added there, only one additional boolean read.
- **console-settings.ts** (existing) is extended in place with the new fields (`volume`, `sensitivity`), the new `repetitionTarget` range, and the new URL parameter names, all per Requirement 4 of this spec. The extension is additive to the same module and function signatures the `console-shell` design already defined (`encodeConsoleSettings`, `decodeConsoleSettings`, `DEFAULT_CONSOLE_SETTINGS`); no new module boundary is introduced here. *(This spec specifies the required behavior of that extension; the orchestrator reconciles the literal file changes against `console-shell`'s design separately, as instructed.)*
- **settings-resolver.ts** (new) sits between the URL and `console-settings.ts`/`settings-store.ts`: it is the one place that decides "URL or storage or defaults," per the Link_Version rule (Requirement 7.3-7.5).
- **settings-store.ts** (new) is the only module anywhere in the codebase allowed to be given a `Storage_Like` object; `boot.ts` passes `window.localStorage` into it from one call site (Requirement 7.8), keeping `localStorage` out of the engine, the adapters and `debug.ts` (Requirement 7.9, 14.13).
- **summary-message-selector.ts** (new, pure) picks the friendly message key from a `SessionSummary` and a reached-target flag; the existing `Session_Tracker` is unchanged and consumed as-is.
- **Calibration** reuses `applySensitivity`, `computeHysteresisMargin`, `finishCalibration` and the `SoundAdapter.calibrate`/`setSensitivity` methods verbatim (`skeleton/src/adapters/calibration.ts`, `skeleton/src/adapters/sound-adapter.ts`); the Calibration_Wizard is UI and `Panel_Reducer` state built on top of those, not a reimplementation.

### Why the panel is DOM, not Phaser

`structure.md` restricts Phaser to `scene.ts` files and `skeleton/src/console/`, which would *allow* a Phaser-rendered panel, but the requirements force real accessibility primitives: native Tab order (1.6), a native focus trap (1.9), native 44px hit targets via CSS (1.7), and `navigator.clipboard` (6.3-6.4). Reimplementing those inside a Phaser canvas would mean rebuilding ARIA, native focus management, and native text selection — all strictly worse for therapists with ordinary assistive tech. The *logic* still lives outside both Phaser and the DOM (`panel-reducer.ts`), so the "games never know the input source" and "pure-logic-drives-render" architecture is unaffected; only the panel's own renderer differs in substrate from a game's `scene.ts`, same as `console-scene.ts` already differs (Phaser) from `panel-reducer.ts` (pure) from `therapist-panel-view.ts` (DOM).

## Components and Interfaces

### `skeleton/src/console/panel-reducer.ts`

```typescript
export type PanelScreen = 'closed' | 'open';

export interface TestAreaEntry {
  readonly kind: 'press' | 'hold';
  readonly atMs: number; // time since the Test_Area was opened/reset
}

export type CalibrationUiPhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running'; readonly phase: 'silence' | 'sound'; readonly progress: number }
  | { readonly kind: 'success' }
  | { readonly kind: 'failure'; readonly reason: 'insufficient-separation' | 'insufficient-samples' };

export interface PanelState {
  readonly screen: PanelScreen;
  readonly settings: ConsoleSettings;
  readonly calibration: CalibrationUiPhase;
  readonly calibratedLevels: { readonly silenceLevel: number; readonly soundLevel: number } | null;
  readonly linkCopyStatus: 'idle' | 'copied' | 'failed';
  readonly testArea: readonly TestAreaEntry[];
  readonly testAreaOpenedAtMs: number;
  readonly rawSignalOn: boolean;
}

export type PanelEvent =
  | { readonly type: 'open'; readonly nowMs: number }
  | { readonly type: 'close' }
  | { readonly type: 'settingChanged'; readonly field: keyof ConsoleSettings; readonly value: ConsoleSettings[keyof ConsoleSettings] }
  | { readonly type: 'calibrationStarted' }
  | { readonly type: 'calibrationProgress'; readonly phase: 'silence' | 'sound'; readonly progress: number }
  | { readonly type: 'calibrationFinished'; readonly silenceLevel: number; readonly soundLevel: number }
  | { readonly type: 'calibrationFailed'; readonly reason: 'insufficient-separation' | 'insufficient-samples' }
  | { readonly type: 'linkCopied' }
  | { readonly type: 'linkCopyFailed' }
  | { readonly type: 'testEntryAdded'; readonly entry: TestAreaEntry }
  | { readonly type: 'testReset'; readonly nowMs: number }
  | { readonly type: 'rawSignalChanged'; readonly on: boolean };

export function createPanelState(settings: ConsoleSettings): PanelState;
export function reducePanel(state: PanelState, event: PanelEvent): PanelState;
export function acceptsGameSignals(state: PanelState): boolean; // true exactly when state.screen === 'closed'
```

Behavior (Requirement 10):
- `open` only changes state when `screen === 'closed'`; it resets `testArea` to `[]` and `testAreaOpenedAtMs` to the event's `nowMs` (so re-opening restarts the Test_Area clock, matching Requirement 9.1 "since the panel opened").
- `close` always returns to `closed`, cancels an in-flight calibration (`calibration` reset to `{ kind: 'idle' }`) and leaves `settings`, `calibratedLevels` and `linkCopyStatus` untouched, so the next `open` resumes with the same settings (Requirement 1.5, 8.11).
- `settingChanged` re-clamps the single field through the same per-field clamp `console-settings.ts` already uses (for the three filters, `clampFilterSettings`; for `scanIntervalMs`/`repetitionTarget`/`volume`/`sensitivity`, a numeric clamp; for enums, a set-membership check that falls back to the current value) and replaces only that field, satisfying Requirement 10.5 and 10.7 without needing a full re-decode.
- `testEntryAdded` prepends through the existing `pushLogEntry` helper (`skeleton/src/session/event-log.ts`) with `max = 10`, reusing Requirement 9.4's cap exactly as `console-shell`'s own list-trimming helper, satisfying Requirement 10.8.
- `testReset` clears `testArea` and sets `testAreaOpenedAtMs` to the event's `nowMs`, without touching `screen`.
- Any event not listed above for the current `screen` leaves the state's `screen`/`calibration` shape unchanged, satisfying Requirement 10.6 (e.g. `calibrationProgress` while `screen === 'closed'` is a no-op since nothing drives calibration while closed — the Console itself stops feeding the adapter on `close`, see Error Handling).
- `acceptsGameSignals` is a pure projection with no hidden state, used both by `signal-dispatch.ts` and directly by property tests (Requirement 10.10).

### `skeleton/src/settings/console-settings.ts` (extension)

Builds on the existing `ConsoleSettings`/`DEFAULT_CONSOLE_SETTINGS`/`encodeConsoleSettings`/`decodeConsoleSettings` from `console-shell`. This spec's required shape:

```typescript
export interface ConsoleSettings {
  readonly signalSource: 'press' | 'sound';
  readonly scanIntervalMs: number;       // 500..5000, default 2000
  readonly repetitionTarget: number;     // 1..100, default 10  (was 1..50 / 5)
  readonly language: 'en' | 'pl';
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
  readonly acceptanceDelayMs: number;    // 0..2000
  readonly ignoreRepeatMs: number;       // 0..3000
  readonly holdThresholdMs: number;      // 300..5000, default 1000
  readonly volume: number;               // 0..100, default 70, NEW
  readonly sensitivity: number;          // 0..100, default 50, NEW
}

export const SETTINGS_LINK_VERSION = 1;

export function encodeConsoleSettings(settings: ConsoleSettings): string; // always writes v, lang, reducedMotion; others only if non-default; fixed key order
export function decodeConsoleSettings(query: string, context: { browserLanguageStartsWithPl: boolean; prefersReducedMotion: boolean }): ConsoleSettings;
export function isSettingsLink(query: string): boolean; // true iff a parseable `v` parameter equals SETTINGS_LINK_VERSION
```

URL parameter names (Requirement 5.1): `v`, `src`, `scan`, `reps`, `lang`, `contrast`, `reducedMotion`, `delay`, `repeat`, `hold`, `vol`, `sens` — written in that fixed order (Requirement 5.15) by `encodeConsoleSettings`, which is also what makes Requirement 5.14 (idempotent canonical form) hold: two settings objects that decode to the same value always re-encode to the same string because the writer never consults insertion order or omits a non-default field.

Clamping/fallback rules used for every field during decode (Requirement 5.4-5.8): unknown parameter names are dropped; a repeated name uses only the first occurrence (both resolved by picking the first match before any parsing, so later duplicates never reach the clamp step); a non-numeric value where a number is expected, or a value outside the enum list, falls back to that field's default; a numeric value within parseable range is clamped and rounded to the nearest integer via the same `clamp` helper `console-shell` already defines plus `clampFilterSettings` for the three filters.

### `skeleton/src/settings/settings-resolver.ts` (new, pure)

```typescript
export interface ResolverContext {
  readonly browserLanguageStartsWithPl: boolean;
  readonly prefersReducedMotion: boolean;
}

export function resolveConsoleSettings(
  queryString: string,
  storedSettingsText: string | null,
  context: ResolverContext,
): ConsoleSettings;
```

Order (Requirement 7.3-7.5): if `isSettingsLink(queryString)` is true, decode and return the query string alone, ignoring `storedSettingsText` entirely (Requirement 7.12). Otherwise, if `storedSettingsText` is non-null, decode *that* string with the same `decodeConsoleSettings` (so a corrupt stored string degrades through the same clamp/default rules, Requirement 7.7). Otherwise return `decodeConsoleSettings('', context)`, i.e. all defaults plus the context-driven `language`/`reducedMotion`.

### `skeleton/src/settings/settings-store.ts` (new, pure w.r.t. DOM — takes an injected port)

```typescript
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SETTINGS_STORAGE_KEY = 'skeleton-key.settings';

export function readStoredSettingsText(storage: StorageLike | undefined): string | null;
export function writeStoredSettingsText(storage: StorageLike | undefined, text: string): void;
```

Both functions catch and swallow any exception the `StorageLike` throws (private browsing, quota, disabled storage) and `readStoredSettingsText` also treats a thrown error or a missing `storage` argument as "no stored text," never throwing itself (Requirement 7.6). This is the only module permitted to accept a `StorageLike`; `boot.ts` is the only call site that supplies `window.localStorage` (Requirement 7.8).

### `skeleton/src/session/summary-message-selector.ts` (new, pure)

```typescript
export type SummaryMessageKey = 'summary.tryAgain' | 'summary.praise' | 'summary.celebrate';

export function selectSummaryMessage(summary: SessionSummary, targetReached: boolean): SummaryMessageKey;
```

Rule (Requirement 11.5-11.7): `summary.tryAgain` when `summary.repetitions === 0`; `summary.celebrate` when `targetReached` is true; otherwise (`repetitions >= 1` and target not reached) `summary.praise`. `targetReached` is computed by the Console from `Game_Logic.isComplete`/`progress`, not derived inside this function, so the selector stays a pure function of two plain values (Requirement 11.8).

### `skeleton/src/console/therapist-panel-view.ts` (new, DOM)

Not part of the pure API surface (not re-exported from `skeleton/src/index.ts`, consistent with `console-scene.ts` itself not being exported — only logic modules are). Responsibilities:
- Builds one hidden `<div role="dialog" aria-modal="true">` overlay appended to the Phaser canvas's parent element, containing the controls of Requirement 3, the Calibration_Wizard, the Test_Area, the Copy_Link_Button and the read-only link field.
- On `open`, moves focus to the panel's first control and installs a `keydown` focus-trap listener (Tab/Shift+Tab cycle, Escape closes) per Requirement 1.9, 1.3; on `close`, removes the listener and returns focus to the Hatch element.
- Every input's native change handler builds a `PanelEvent` and calls `reducePanel`, then re-renders only the DOM nodes whose bound value changed (labels, slider value text, Level_Meter bar width, Test_Area list) — a simple diff against the previous `PanelState` kept in a closure variable, not a virtual-DOM library, to keep the dependency list unchanged (no new runtime dependency beyond what `package.json` already lists).
- Reads every string through the existing `t()` from `skeleton/src/i18n/i18n.ts` (the module `console-shell`'s design defines at `skeleton/src/i18n/i18n.ts`; this spec only adds new keys to its table, Requirement 12 of this spec).
- Drives the `SoundAdapter` calibration flow directly (`adapter.calibrate(onProgress)` and `adapter.setSensitivity(...)`), translating its `CalibrationProgress`/`CalibrationResult` callbacks into `calibrationProgress`/`calibrationFinished`/`calibrationFailed` panel events (Requirement 8.2-8.8). The adapter instance itself is owned by `boot.ts` and passed in, so this view file never constructs `getUserMedia` itself.
- Renders the Level_Meter and Test_Area indications with a single shared CSS transition (`opacity`/`transform`, no interval-based blinking), and throttles new fade-starts so that no more than 3 per second begin, directly satisfying Requirement 9.5 and the steering flash limit.

### Boot wiring (`skeleton/src/console/boot.ts`, extended)

1. Before building `ConsoleSettings` from the URL alone (as `console-shell` does today), `boot.ts` now calls `resolveConsoleSettings(location.search, readStoredSettingsText(window.localStorage), { browserLanguageStartsWithPl, prefersReducedMotion })`.
2. After every `settingChanged`/calibration event that changes `settings`, `boot.ts` (a) calls `history.replaceState` with the new `encodeConsoleSettings` query string (Requirement 6.6), and (b) calls `writeStoredSettingsText(window.localStorage, thatSameString)` (Requirement 7.1).
3. `boot.ts` passes `acceptsGameSignals(panelState)` into the existing `signal-dispatch.ts` call so that, while the panel is open, only the Test_Area receives events (see Error Handling for the forced `release`, Requirement 2.2).
4. Calibration_Levels and the computed `gate`/`hysteresisMargin` are kept in a plain `let` binding inside `boot.ts`'s module scope (not in `PanelState`, not in `ConsoleSettings`, not in storage) so they are discarded automatically on page unload and are never serialized (Requirement 8.9, 8.1 "current page session").

## Data Models

```mermaid
classDiagram
    class PanelState {
      +PanelScreen screen
      +ConsoleSettings settings
      +CalibrationUiPhase calibration
      +calibratedLevels
      +linkCopyStatus
      +TestAreaEntry[] testArea
      +number testAreaOpenedAtMs
      +boolean rawSignalOn
    }
    class ConsoleSettings {
      +signalSource
      +scanIntervalMs
      +repetitionTarget
      +language
      +highContrast
      +reducedMotion
      +acceptanceDelayMs
      +ignoreRepeatMs
      +holdThresholdMs
      +volume
      +sensitivity
    }
    class TestAreaEntry {
      +kind
      +number atMs
    }
    class SessionSummary {
      +number repetitions
      +number activeMs
      +number longestHoldMs
    }
    PanelState --> ConsoleSettings
    PanelState --> TestAreaEntry : testArea 0..10
    SessionSummary ..> SummaryMessageKey : selectSummaryMessage()
```

All new types above are plain readonly data, comparable with `toEqual` and generatable with fast-check, matching the existing `console-shell` style. `SignalEvent`, `FilterSettings`, `GateSettings` and `CalibrationResult` are imported unchanged from `skeleton/src/engine` and `skeleton/src/adapters`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Game_Signal_Path sees exactly the closed-panel events, plus the forced release

For any sequence of raw signal changes and panel open/close events interleaved over time, and any `FilterSettings` within their allowed ranges, the sequence of `SignalEvent` values delivered to the Game_Signal_Path SHALL equal the sequence of `SignalEvent` values the signal engine would emit from the same raw timeline restricted to the intervals where the panel is closed, with exactly one synthetic `release` inserted immediately before each interval in which the panel opens while a press is on.

**Validates: Requirements 2.1, 2.2, 2.3, 2.8**

### Property 2: Panel-closed predicate is exactly the closed screen

For any `PanelState` reachable by folding `reducePanel` over any sequence of `PanelEvent` values starting from `createPanelState`, `acceptsGameSignals(state)` SHALL equal `state.screen === 'closed'`.

**Validates: Requirements 10.10**

### Property 3: Panel_Reducer keeps settings in range after any event sequence

For any sequence of `PanelEvent` values (including arbitrary `settingChanged` events with values both inside and outside each field's allowed range), the `settings` of the `PanelState` reached by folding `reducePanel` from `createPanelState(DEFAULT_CONSOLE_SETTINGS)` SHALL have every numeric field within its documented allowed range and every enum field one of its valid literal values.

**Validates: Requirements 10.7**

### Property 4: Test_Area log never exceeds 10 entries and keeps newest-first order

For any sequence of `PanelEvent` values, the `testArea` of the resulting `PanelState` SHALL contain at most 10 entries, and for any two entries at positions i < j, the entry at i SHALL have been added no earlier than the entry at j (newest-first order is preserved by every `testEntryAdded` event, and is reset to empty by `open`/`testReset`).

**Validates: Requirements 10.8, 9.4**

### Property 5: Calibration is reported running only while the panel is open

For any sequence of `PanelEvent` values, at every point in the fold where `calibration.kind === 'running'`, `screen` SHALL equal `'open'`; equivalently, every `close` event SHALL leave `calibration.kind` equal to `'idle'`.

**Validates: Requirements 10.9, 8.11**

### Property 6: Unhandled events leave the screen and calibration shape unchanged

For any `PanelState` and any `PanelEvent` whose type is not one of the events defined for that state's `screen` (e.g. a calibration event while `screen === 'closed'`), `reducePanel` SHALL return a state with the same `screen` and the same `calibration` as the input.

**Validates: Requirements 10.6**

### Property 7: Settings encode/decode round trip (extended fields)

For any `ConsoleSettings` with every field (including `volume`, `sensitivity` and the widened `repetitionTarget` range 1-100) already within its allowed range, and any `ResolverContext`, decoding the query string produced by `encodeConsoleSettings` SHALL produce a `ConsoleSettings` deeply equal to the original.

**Validates: Requirements 5.12**

### Property 8: Settings decode is total, in range, and never throws

For any string used as a query string, including empty, malformed percent-encoding, repeated parameter names, and unknown parameter names, `decodeConsoleSettings` SHALL return (without throwing) a `ConsoleSettings` whose every numeric field lies within its documented allowed range and whose enum fields are valid literal values.

**Validates: Requirements 5.13**

### Property 9: Settings decode is idempotent through the canonical form

For any `ConsoleSettings` within its allowed ranges and any `ResolverContext`, encoding, decoding, and encoding again SHALL produce the same query string as encoding once.

**Validates: Requirements 5.14**

### Property 10: Settings parameters are written in a fixed order

For any two `ConsoleSettings` values that are deeply equal, `encodeConsoleSettings` SHALL produce identical query strings, and for any single `ConsoleSettings` value, the parameter names in the produced query string SHALL appear in the fixed order `v, src, scan, reps, lang, contrast, reducedMotion, delay, repeat, hold, vol, sens` (omitting any parameter whose value equals its default, except `v`, `lang` and `reducedMotion` which always appear).

**Validates: Requirements 5.15, 4.8**

### Property 11: Resolver round trip through storage with an empty query string

For any `ConsoleSettings` within its allowed ranges and any `ResolverContext`, writing the encoding of the settings into a `StorageLike` fake and then resolving settings from an empty query string, the same stored text, and the same context SHALL produce settings deeply equal to the original.

**Validates: Requirements 7.11**

### Property 12: A Settings_Link always wins over stored settings

For any query string that decodes as a Settings_Link (contains a parseable `v` parameter equal to the current Link_Version), any `StorageLike`-backed stored settings text (including a value that itself decodes to different settings), and any `ResolverContext`, `resolveConsoleSettings` SHALL return exactly the decoding of the query string alone.

**Validates: Requirements 7.12**

### Property 13: A corrupt stored settings text still resolves to in-range settings

For any string used as `storedSettingsText` (including malformed or out-of-range content) and any query string that is not a Settings_Link, `resolveConsoleSettings` SHALL return a `ConsoleSettings` whose every field is within its allowed range, without throwing.

**Validates: Requirements 7.7**

### Property 14: Gate monotonicity under sensitivity

For any silence level and sound level satisfying the minimum separation (`soundLevel - silenceLevel >= MIN_SEPARATION`), and any two sensitivity settings `s1 <= s2` in 0-100, the Gate computed as `applySensitivity(silenceLevel, soundLevel, 1 - s1 / 100)` SHALL be greater than or equal to the Gate computed with `s2`, and both Gates SHALL lie within `[min(silenceLevel, soundLevel), max(silenceLevel, soundLevel)]`.

**Validates: Requirements 8.13**

### Property 15: Silence never produces a Test_Area press

For any sequence of Sound_Level samples that never reach or exceed a fixed Gate, and any `FilterSettings` within their allowed ranges, running those samples through `applyHysteresis` and the signal engine SHALL produce no `press` event, and therefore no `testEntryAdded` event of kind `press` SHALL be dispatched to the Panel_Reducer.

**Validates: Requirements 8.14**

### Property 16: Test_Area press count equals the signal engine's press count

For any raw on/off Timeline and any `FilterSettings` within their allowed ranges, the number of `testEntryAdded` events of kind `press` recorded in the `PanelState.testArea` after feeding the Timeline through the signal engine while the panel stays open for the whole Timeline SHALL equal the number of `press` events the signal engine emits for that Timeline, truncated to the most recent 10 (Property 4 bounds the list; this property bounds the count before truncation).

**Validates: Requirements 9.9**

### Property 17: Summary message selection is total and deterministic

For any `SessionSummary` with non-negative fields and any boolean `targetReached`, `selectSummaryMessage` SHALL return `'summary.tryAgain'` iff `repetitions === 0`, `'summary.celebrate'` iff `targetReached` is true and `repetitions > 0`, and `'summary.praise'` otherwise; calling it twice with the same arguments SHALL return the same key.

**Validates: Requirements 11.5, 11.6, 11.7, 11.8**

### Property 18: Session repetition count equals accepted presses delivered while the panel is closed

For any sequence of raw signal changes and panel open/close events, and any `FilterSettings` within their allowed ranges, the `repetitions` field of the final `SessionSummary` (fed only the events Property 1 delivers to the Game_Signal_Path) SHALL equal the number of `press`-type `SignalEvent` values in that delivered sequence.

**Validates: Requirements 11.12, 11.9**

### Property 19: New I18n keys are complete, non-empty and placeholder-consistent

For every new string key introduced by this spec, `t(key, 'en')` and `t(key, 'pl')` SHALL both be non-empty strings, and the set of `{name}` placeholders in the `en` string SHALL equal the set of `{name}` placeholders in the `pl` string.

**Validates: Requirements 12.3**

### Property 20: Every repetition target in the widened range is reachable with one signal

For all `repetitionTarget` from 1 to 100, all `scanIntervalMs` in 500-5000, and all `FilterSettings` within their allowed ranges, driving the Placeholder_Game to completion using only accepted `press` events through the signal engine (panel closed throughout) SHALL require exactly `repetitionTarget` accepted presses and SHALL reach `isComplete`.

**Validates: Requirements 14.12**

## Property Reflection

- Requirement 2.4-2.6 (Panel_Input never counted as a game signal; Test_Area-only exception; Sound_Adapter kept running) describe *wiring* between the DOM view and the adapters, not a pure data transformation with a meaningful "for all" over generated inputs — they are better covered by the integration-level unit tests below than by a property, so no property is written for them individually; Property 1 already covers the data-level consequence (what reaches the Game_Signal_Path).
- Property 15 (silence never triggers a press) and Property 16 (press count matches the engine) both touch the Test_Area, but they are kept separate: Property 15 is an edge-case absence property (a negative statement, best generated with constrained "always below gate" samples) while Property 16 is a counting property over arbitrary Timelines including on-periods; collapsing them would force one generator to awkwardly cover both "never crosses" and "sometimes crosses" cases and would weaken the targeted edge-case coverage Requirement 8.14 specifically asks for.
- Property 7 (round trip) and Property 9 (idempotence) look similar but are not redundant: round trip requires the *input* to already be in canonical range-clamped form and checks against that exact input, while idempotence makes no such assumption about the starting `ConsoleSettings` and instead checks that the second encoding matches the first — this is the same distinction `console-shell`'s own design draws between its Property 14 and would-be idempotence property, kept consistent here.
- Property 11 (resolver round trip through storage) and Property 12 (link wins over storage) are both about `resolveConsoleSettings`, but exercise disjoint branches (no-link vs. has-link) of the same three-way fallback, so neither subsumes the other.
- Originally considered a separate property for "settingChanged always replaces exactly one field" — folded into Property 3, since the only externally observable consequence of that mechanism is that all fields stay in range after any sequence, which Property 3 already states more generally.
- Originally considered separate properties for each individual Panel_Reducer event type's effect on `screen` (open-when-closed, close-from-open, etc.) — these are enumerable, non-generative facts about a 2-state machine and are covered as concrete examples in the unit tests below instead of as properties, consistent with how `console-shell`'s design treats its own `Shell_Flow` transition table (Property 9/10 there cover the *generative* totality and cycle facts, while the table itself is unit-tested).

## Error Handling

- **Panel open while a press is on** (Requirement 2.2): `boot.ts`'s dispatch wiring checks, at the moment a `panelOpened` transition happens, whether the signal engine currently reports an open press; if so it synthesizes one `release` `SignalEvent` (using the engine's current timestamp) and delivers it to the Game_Signal_Path *before* flipping `acceptsGameSignals` to false, so every delivered `press` keeps a matching `release` (never left permanently "held" from the game's point of view).
- **Raw signal held across a close** (Requirement 2.3): on `close`, `boot.ts` does not replay the adapter's current raw on/off value into the engine; instead it calls the engine's existing reset-level entry point so the next *change* to on starts a fresh on-period, satisfying "treat the raw signal as off until the next change to on" without needing a new engine API.
- **Sound_Adapter error during the panel's own use** (Requirement 3.22): the same `onError` callback `console-shell` already wires is also listened to by `therapist-panel-view.ts` while the Calibration_Wizard is visible; on error it dispatches `settingChanged('signalSource', 'press')` to the reducer and shows the existing localized `soundError` key (extended, not duplicated).
- **Clipboard unavailable or write refused** (Requirement 6.4): `therapist-panel-view.ts` wraps `navigator.clipboard.writeText` in a try/catch (clipboard may be entirely absent, e.g. non-HTTPS or old browser) and on any rejection or missing API dispatches `linkCopyFailed`, which the view renders as the text field + "please copy manually" message instead of the toast.
- **Calibration running when the panel closes** (Requirement 8.11): `close` resets `calibration` to idle in the reducer (Property 5); `boot.ts` additionally has nothing further to cancel on the adapter side because `SoundAdapter.calibrate`'s returned promise is simply never awaited further by the view once it stops listening — the adapter itself keeps running (sound mode needs it regardless, Requirement 2.6) but its calibration-in-progress bookkeeping is internal to the adapter and unaffected by the panel's own state.
- **Storage throws or is missing** (Requirement 7.6): `settings-store.ts` never lets a `StorageLike` exception escape; both read and write paths are wrapped, and a missing/undefined storage argument short-circuits to "no stored text" / "no-op write" before touching the argument.
- **Corrupt stored settings text** (Requirement 7.7): resolved by reusing `decodeConsoleSettings`'s existing total-decode guarantees (Property 8) against the stored text, so no separate corruption-handling code path exists — corruption and an unusual URL query string are handled by exactly the same function.
- **Unknown query parameter / wrong-type value during decode** (Requirement 5.5, 5.6, 5.8): unchanged from `console-shell`'s existing total-decode contract, extended only with the two new fields and the widened `repetitionTarget` range; the fallback/clamp behavior is identical in kind, just applied to more fields.
- **Unmatched `release` with no open press**: unchanged, delegated entirely to the existing `Session_Tracker` behavior from `console-shell` Requirement 13.9 (no new handling needed since this spec does not modify `Session_Tracker`'s internals).

## Testing Strategy

**Unit tests** (`tests/unit/`):
- `panel-reducer.test.ts`: `open` from `closed` (10.3), `close` cancels a running calibration (10.4), each concrete `PanelEvent` example from Requirement 10.2's list, the `testReset` clearing behavior, and the forced-`release`-on-open example from Requirement 2.2 as a concrete timeline.
- `console-settings.test.ts` (extension): the new defaults (`volume` 70, `sensitivity` 50), the widened `repetitionTarget` default 10 and range 1-100, the fixed clamp examples for malformed `src`/`lang` values.
- `settings-resolver.test.ts`: the three concrete fallback paths of Requirement 7.3-7.5 (link present, link absent with storage, link absent with no storage), and the "corrupt stored text still resolves" example (7.7).
- `settings-store.test.ts`: the three storage fallback examples (throwing `getItem`, throwing `setItem`, `undefined` storage), and that the key used is exactly `SETTINGS_STORAGE_KEY`.
- `summary-message-selector.test.ts`: the three concrete category examples (zero reps, some reps under target, target reached) alongside the generic Property 17.
- `calibration-wizard.test.ts` (DOM-free, drives `therapist-panel-view`'s pure event-translation helper functions extracted for testability): each Calibration_Wizard message path of Requirement 8 (success, each failure reason, not-calibrated status).
- `i18n.test.ts` (extension): the required-wording check (12.4) and the no-medical-claim check (12.5) over the new `purpose`/summary string keys, as `toContain`/`not.toContain` assertions.
- `localStorage-boundary.test.ts`: static source-scan test asserting the literal substrings `localStorage` and `sessionStorage` appear in no file under `skeleton/src/engine/`, `skeleton/src/adapters/` or in `debug.ts` (Requirement 14.13), run against the actual repository file list so it fails if a future change violates the boundary.

**Property tests** (`tests/property/`), `fast-check`, minimum 100 runs each, tagged **Feature: therapist-panel, Property {number}: {title}**:
- `signal-path.property.test.ts` — Properties 1, 18, 20 (all three drive the same signal-engine-plus-panel-gating machinery end to end with a fake monotonic clock, no Phaser)
- `panel-reducer.property.test.ts` — Properties 2, 3, 4, 5, 6
- `console-settings.property.test.ts` — Properties 7, 8, 9, 10
- `settings-resolver.property.test.ts` — Properties 11, 12, 13
- `calibration.property.test.ts` — Properties 14, 15, 16
- `i18n.property.test.ts` — Property 19

**Invariant tests** (`tests/invariants/`): Property 20 is additionally re-asserted in `tests/invariants/one-signal.test.ts` (the same canonical file `console-shell` started) so the "every game completable with one signal across the full allowed range" invariant stays in one place as the allowed `repetitionTarget` range widens.

**Why PBT applies here**: the Panel_Reducer, the extended Settings_Codec, the new Settings_Resolver and Settings_Store, the Summary_Message_Selector, and the calibration math are all pure functions over structured data (event sequences, query strings, numeric ranges) with properties that must hold across a large input space (totality, range-clamping, round trips, monotonicity). The parts intentionally left to unit/manual testing — the DOM focus trap, the clipboard call, the Level_Meter's visual update, and native Tab-order/44px CSS sizing — are either browser-API side effects with no meaningful generated input space or genuinely visual/accessibility facts better checked by concrete examples and manual verification, consistent with how `console-shell`'s design draws the same line for its own Phaser-facing pieces.

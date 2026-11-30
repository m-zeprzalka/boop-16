# Design Document

## Overview

The console shell wires together everything the Skeleton Key template needs to run a cartridge end to end: it discovers cartridges from `apps/*/cartridge.json`, lets a child choose one with a single signal, shows a short insert transition, runs the chosen `Game_Logic`/`Game_Scene` pair inside a 320x240 TV screen, and returns to the shelf through EJECT with a session summary. It also defines the `Cartridge_Contract` every game implements, and the minimal settings, session and i18n modules the shell needs (fuller versions are later specs).

Everything in this feature follows the project-wide architecture: pure TypeScript logic (`Shell_Flow`, `Scanner`, `Discovery` list builder, `Manifest_Validator`, `Settings_Codec`, `Session_Tracker`, `I18n`) with Phaser confined to `skeleton/src/console/` and each cartridge's `scene.ts`. Games only ever see `press`/`release`/`hold` events from the already-implemented `SignalEngine` (`skeleton/src/engine/signal-engine.ts`); this feature does not change the engine, only consumes it.

Out of scope for this feature (per requirements Scope notes): the full insert animation, the full therapist panel, the full settings/session/i18n modules, and the real GHOST HOP / CANDLE KEEPER / MUSIC BOX games (placeholders only).

## Architecture

```
                         ┌─────────────────────────────────────────┐
                         │              Console (Phaser)             │
                         │  skeleton/src/console/*.ts, apps/*/scene.ts│
                         └───────────────▲───────────────┬───────────┘
                                          │ renders        │ reads state via
                                          │ state          │ getter fn
┌──────────────┐   raw on/off   ┌────────┴────────┐  Signal_Events ┌───────────────┐
│ PressAdapter /│──────────────▶│   SignalEngine   │───────────────▶│ Dispatch module│
│ SoundAdapter  │               │ (existing, pure) │                │ (new, pure-ish)│
└──────────────┘               └─────────────────┘                └──────┬────────┘
                                                                           │ fan-out
                              ┌───────────────┬────────────────┬──────────┼─────────┐
                              ▼               ▼                ▼          ▼
                         ┌─────────┐    ┌───────────┐   ┌─────────────┐ ┌──────────────┐
                         │ Scanner │    │ Shell_Flow│   │ Game_Logic   │ │Session_Tracker│
                         │ (pure)  │    │  (pure)   │   │ (per-cartridge)│ (pure)       │
                         └─────────┘    └───────────┘   └─────────────┘ └──────────────┘
```

- **Discovery** runs once at console boot (not per-frame): it reads Manifests via `import.meta.glob('/apps/*/cartridge.json')`, validates them with `Manifest_Validator`, and builds an ordered Shelf list. Loading a Cartridge's `logic.ts`/`scene.ts` is deferred until the cartridge is actually picked, using `import.meta.glob(..., { import: undefined })` lazy mode (dynamic `() => import(...)` per entry), satisfying Requirement 2.9.
- **Shell_Flow** is a pure reducer `(state, event) -> state` over `{ screen: 'home' | 'inserting' | 'playing' | 'summary', cartridgeId: string | null }`. The Phaser `ConsoleScene` holds one `Shell_Flow` state value, calls the reducer on every input, and re-renders from the result. This mirrors the existing pattern in `signal-engine.ts` of pure state + explicit timestamps.
- **Scanner** is a pure reducer over `{ index: number, elapsedInSlotMs: number }` driven by `advance(state, deltaMs, size, scanIntervalMs)` and `pick(state)`. The Console owns one Scanner instance for the Shelf and a second for the Requirement 10 two-choice completion menu; both use the same module.
- **Dispatch module** (`skeleton/src/console/signal-dispatch.ts`, allowed to touch neither Phaser nor DOM beyond taking already-built `Adapter`/`SignalEngine` instances) forwards every `SignalEvent` from the `SignalEngine` to whichever of {Scanner, Shell_Flow, Game_Logic} is active for the current screen, per Requirement 15.6. Because "active for the current screen" is a piece of console orchestration, not pure logic, this module is the one piece of wiring allowed to read `Shell_Flow` state and branch; it contains no game or UI logic of its own.
- **Settings_Codec**, **Session_Tracker**, **I18n**, **Manifest_Validator**, and the **Discovery** list builder are pure modules under `skeleton/src/settings/`, `skeleton/src/session/`, `skeleton/src/i18n/`, and `skeleton/src/console/discovery.ts` (list-building half only; the `import.meta.glob` call itself lives in `boot.ts` since glob imports are a Vite/build-time construct, not something to unit test).
- **Cartridge_Contract** types live in `skeleton/src/cartridge.ts`, re-exported from `skeleton/src/index.ts`.

### Why a dispatch module instead of Shell_Flow routing events itself

`Shell_Flow` must stay a pure state machine testable with simple value equality (Requirement 5.1, 19.1). Routing "is the Scanner active right now" is itself state-dependent, but mixing that into `Shell_Flow`'s own event type would force it to know about Scanner and Game_Logic, breaking the one-reducer-one-concern boundary the repo structure rule requires (`Shell_Flow`, `Scanner`, `Session_Tracker` as separate modules in `tests/unit`/`tests/property`). The dispatch module is thin, has no business rules of its own (it is tested indirectly through console-level integration tests, not property tests), and is the single place allowed to say "if screen is Home, send presses to the Scanner."

## Components and Interfaces

### `skeleton/src/cartridge.ts` — Cartridge_Contract

```typescript
export interface LocalizedText { readonly en: string; readonly pl: string }

export type SignalSourceKind = 'press' | 'sound' | 'motion';

export interface LabelColors {
  readonly background: string; // #rrggbb
  readonly accent: string;
  readonly text: string;
}

export interface Manifest {
  readonly id: string;             // non-empty kebab-case
  readonly title: LocalizedText;
  readonly therapyGoal: LocalizedText;
  readonly bestSignals: readonly SignalSourceKind[]; // non-empty
  readonly labelColors: LabelColors;
  readonly labelArt?: string;
}

export interface GameSettings {
  readonly repetitionTarget: number;
  readonly acceptanceDelayMs: number;
  readonly ignoreRepeatMs: number;
  readonly holdThresholdMs: number;
  readonly language: 'en' | 'pl';
}

/** Game_Logic: pure, no Phaser, no DOM. One instance of GameState per playthrough. */
export interface GameLogic<GameState> {
  create(settings: GameSettings): GameState;
  update(state: GameState, events: readonly SignalEvent[], elapsedMs: number): GameState;
  progress(state: GameState): number;   // 0..1
  isComplete(state: GameState): boolean;
}

/** Game_Scene: Phaser scene class, render-only, no input handlers. */
export interface GameSceneCtor<GameState> {
  new (args: { getState: () => GameState; soundVolume: number }): Phaser.Scene; // soundVolume = ConsoleSettings.volume / 100
}
```

`SignalEvent` is imported, not redefined, from `skeleton/src/engine/index.ts` so a Cartridge and the shell always agree on the event shape.

Notes:
- `GameSettings` deliberately excludes `signalSource` (Requirement 7.4): a Game_Logic never learns the source.
- `GameSceneCtor` is typed with `Phaser.Scene` but the file importing `Phaser` as a *type-only* import keeps `cartridge.ts` from forcing Phaser into logic-only bundles; `import type Phaser from 'phaser'` is used so `logic.ts` files that only need `GameLogic` never pull in the Phaser runtime. This satisfies Requirement 7.7 (Cartridge_Contract importable without loading Phaser) because TypeScript type-only imports are erased at build time.

### `skeleton/src/console/manifest-validator.ts`

```typescript
export type ManifestValidationError = string; // human-readable, includes the field name

export function validateManifest(data: unknown): { ok: true; manifest: Manifest } | { ok: false; errors: ManifestValidationError[] };
```

Pure structural validation per Requirement 2.7: kebab-case `id` regex `/^[a-z0-9]+(-[a-z0-9]+)*$/`, non-empty localized strings, `bestSignals` non-empty subset of the three known kinds, `#rrggbb` regex for each color, optional string `labelArt`.

### `skeleton/src/console/discovery.ts`

```typescript
export interface ManifestSource { readonly folder: string; readonly data: unknown }
export interface ShelfEntry { readonly folder: string; readonly manifest: Manifest }

export function buildShelf(sources: readonly ManifestSource[]): {
  readonly shelf: readonly ShelfEntry[];
  readonly warnings: readonly string[];
};
```

Pure list builder (Requirement 19.2): takes already-parsed Manifest data keyed by folder, so tests never call `import.meta.glob`. Sorts by folder name first (Requirement 2.6), then validates each, skipping and warning on failures (2.4) and on duplicate `id`s keeping the first in folder-name order (2.5). `boot.ts` is the only place that calls `import.meta.glob('/apps/*/cartridge.json', { eager: true })` to build `ManifestSource[]`, and separately builds a lazy loader map `Record<string, () => Promise<{ logic, Scene }>>` via `import.meta.glob('/apps/*/{logic,scene}.ts')` (non-eager) for Requirement 2.9/2.10.

### `skeleton/src/console/scanner.ts`

```typescript
export interface ScannerState { readonly index: number; readonly elapsedInSlotMs: number }

export function createScanner(): ScannerState; // index 0, elapsed 0
export function advanceScanner(state: ScannerState, deltaMs: number, size: number, scanIntervalMs: number): ScannerState;
export function moveScanner(state: ScannerState, direction: 1 | -1, size: number): ScannerState; // for arrow keys, resets elapsed
export function pickedIndex(state: ScannerState, size: number): number | null; // null when size === 0
```

`advanceScanner` is defined so that calling it twice with `d1` then `d2` gives the same `index` as calling it once with `d1+d2`, for fixed `size`/`scanIntervalMs` (Requirement 3.8). It accumulates `elapsedInSlotMs` and, each time it crosses a multiple of `scanIntervalMs`, advances `index` by the number of multiples crossed, modulo `size`. Division by `scanIntervalMs` (not repeated subtraction) keeps this exactly additive regardless of step size, satisfying the summed-time property directly rather than approximately.

### `skeleton/src/console/shell-flow.ts`

```typescript
export type ShellScreen = 'home' | 'inserting' | 'playing' | 'summary';
export interface ShellState { readonly screen: ShellScreen; readonly cartridgeId: string | null }

export type ShellEvent =
  | { type: 'pick'; cartridgeId: string }
  | { type: 'transitionEnd' }
  | { type: 'acceptedPress' }       // press while Inserting -> skip to Playing
  | { type: 'eject' }
  | { type: 'summaryDismissed' }
  | { type: 'startStandalone'; cartridgeId: string }; // Inserting with a cartridge, skipping Home

export function createShellFlow(): ShellState; // { screen: 'home', cartridgeId: null }
export function reduceShellFlow(state: ShellState, event: ShellEvent): ShellState;
```

Transition table (Requirement 5):
| state | event | next |
|---|---|---|
| home | pick | inserting(cartridgeId) |
| inserting | transitionEnd | playing |
| inserting | acceptedPress | playing |
| inserting \| playing | eject | summary |
| summary | summaryDismissed | home (cartridgeId kept only to let the console highlight it, cleared once consumed) |
| any | startStandalone | inserting(cartridgeId) |
| (state, event) not listed | — | state unchanged |

`isComplete` from Game_Logic does not produce a Shell_Flow transition (Requirement 5.6 — the Console stays in Playing and shows the Session_Summary on the TV_Screen with a completion message and the "play again" / "EJECT" choices); it is read by the Console directly from the Game_Logic state each frame. "Play again" creates a new Game_Logic state and a new Session_Tracker state (Requirement 10.3).

### `skeleton/src/console/signal-dispatch.ts`

```typescript
export interface DispatchTargets<GameState> {
  readonly scanner: { active: boolean; onPress(): void };
  readonly shellFlow: { onPress(): void };     // only meaningful while Inserting
  readonly gameLogic: { active: boolean; onEvents(events: readonly SignalEvent[]): void };
}

export function dispatchSignalEvents<GameState>(events: readonly SignalEvent[], targets: DispatchTargets<GameState>, screen: ShellScreen): void;
```

Routing rule (Requirement 15.6, 5.5, 10.2): while `screen === 'home'` or the completion-choice Scanner is active, presses go only to the active Scanner; while `screen === 'inserting'`, a press goes to `shellFlow.onPress()` (skip transition) and nowhere else; while `screen === 'playing'` and not in the completion choice, all events go to `gameLogic.onEvents`. This module has no unit-testable "property" of its own — it is pure routing glue exercised by console-level example tests (see Testing Strategy).

### `skeleton/src/settings/console-settings.ts`

```typescript
export interface ConsoleSettings {
  readonly signalSource: 'press' | 'sound';
  readonly scanIntervalMs: number;       // 500..5000
  readonly repetitionTarget: number;     // 1..100, default 10
  readonly language: 'en' | 'pl';
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
  readonly acceptanceDelayMs: number;    // 0..2000
  readonly ignoreRepeatMs: number;       // 0..3000
  readonly holdThresholdMs: number;      // 300..5000
  readonly volume: number;               // 0..100, default 70
  readonly sensitivity: number;          // 0..100, default 50
}

export const DEFAULT_CONSOLE_SETTINGS: ConsoleSettings;

export function encodeConsoleSettings(settings: ConsoleSettings): string; // query string; always writes v=1, lang, reducedMotion; other defaults omitted
export function decodeConsoleSettings(query: string, context: { browserLanguageStartsWithPl: boolean; prefersReducedMotion: boolean }): ConsoleSettings;
```

Query parameters, in this fixed order: `v`, `src`, `scan`, `reps`, `lang`, `contrast`, `reducedMotion`, `delay`, `repeat`, `hold`, `vol`, `sens` (Requirement 12.4). `v=1`, `lang` and `reducedMotion` are always written, so the round trip holds on any browser whose language or motion setting differs from the encoder's. A missing `lang` or `reducedMotion` on decode still falls back to the context flags.

Pure (Requirement 12.10): the only non-pure inputs (`navigator.language`, `matchMedia`) are read by the caller (`boot.ts`) and passed in as plain booleans, not read inside the codec. Clamping reuses `clampFilterSettings` from the existing `signal-engine.ts` for the three filter fields, and a local `clamp` for `scanIntervalMs`/`repetitionTarget`.

### `skeleton/src/session/session-tracker.ts`

```typescript
export interface SessionSummary { readonly repetitions: number; readonly activeMs: number; readonly longestHoldMs: number }
export interface SessionTrackerState { readonly summary: SessionSummary; readonly openPressTimestamp: number | null }

export function createSessionTracker(): SessionTrackerState;
export function updateSessionTracker(state: SessionTrackerState, events: readonly SignalEvent[], elapsedMs: number): SessionTrackerState;
```

`elapsedMs` of a frame is added to `activeMs` only when a `press` is currently open (`openPressTimestamp !== null`) at the *start* of that frame step — mirroring how `SignalEngine` advances strictly by explicit timestamps, `updateSessionTracker` advances by an explicit per-frame `elapsedMs` plus the events that occurred in that frame, keeping it driven only by Signal_Events and elapsed time (steering: "driven only by signal events and elapsed time").

### `skeleton/src/i18n/i18n.ts`

```typescript
export type Lang = 'en' | 'pl';
export function t(key: string, lang: Lang, values?: Record<string, string | number>): string;
export const STRING_KEYS: readonly string[]; // for the placeholder-matching property test
```

Implemented as a single `Record<string, { en: string; pl: string }>` table plus `{name}`-style placeholder substitution. Unknown key: returns the key itself and calls `console.warn` once per lookup (Requirement 14.5).

### Placeholder games (`apps/*/logic.ts`, `apps/*/scene.ts`, `apps/*/main.ts`, `apps/*/index.html`)

`logic.ts` (identical shape in all three apps, parameterized only by manifest id for now):

```typescript
export interface PlaceholderState { readonly step: number; readonly target: number }
export const placeholderLogic: GameLogic<PlaceholderState> = {
  create: (settings) => ({ step: 0, target: Math.max(1, settings.repetitionTarget) }),
  update: (state, events) => ({
    ...state,
    step: Math.min(state.target, state.step + events.filter(e => e.type === 'press').length),
  }),
  progress: (state) => state.step / state.target,
  isComplete: (state) => state.step >= state.target,
};
```

`scene.ts` renders a square at an x position proportional to `step`, a progress bar, and triggers a short synthesized Web Audio "tick" (reusing a small helper, e.g. `skeleton/src/console/beep.ts`, a shared oscillator-through-limiter utility new to this feature) whenever `step` increases between frames. `main.ts` calls the shared `startConsole` boot function with `{ standaloneCartridgeId: '<app-id>' }` so the app's own `index.html` inserts straight into Inserting (Requirement 16.2).

### Boot and standalone wiring (`skeleton/src/console/boot.ts`, each `apps/*/main.ts`)

`startConsole(parent, options?: { standaloneCartridgeId?: string })`:
1. Builds `ManifestSource[]` via eager glob, calls `buildShelf`.
2. If `standaloneCartridgeId` is set and present on the shelf, Shell_Flow starts via `startStandalone`; otherwise (or if the id is missing — Requirement 16.7) starts at Home and logs a warning.
3. Reads `ConsoleSettings` from `location.search` using `decodeConsoleSettings`.
4. Picks `PressAdapter` or `SoundAdapter` per `signalSource`, wires it into one shared `SignalEngine`, and starts a single `requestAnimationFrame`-driven `ConsoleScene` (Phaser) that owns the `ShellState`, the Shelf `Scanner`, the completion-choice `Scanner`, the current `Game_Logic` state, and the `SessionTrackerState`, updating them each frame through `dispatchSignalEvents` and the `elapsedMs` of that frame.

## Data Models

```mermaid
classDiagram
    class Manifest {
      +string id
      +LocalizedText title
      +LocalizedText therapyGoal
      +SignalSourceKind[] bestSignals
      +LabelColors labelColors
      +string? labelArt
    }
    class ShelfEntry {
      +string folder
      +Manifest manifest
    }
    class ShellState {
      +ShellScreen screen
      +string? cartridgeId
    }
    class ScannerState {
      +number index
      +number elapsedInSlotMs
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
    class SessionSummary {
      +number repetitions
      +number activeMs
      +number longestHoldMs
    }
    ShelfEntry --> Manifest
    ShellState --> ShelfEntry : cartridgeId refers to
```

All state types above are plain readonly data (no classes, no methods) except `SignalEngine` itself (unchanged, already a class) and the Phaser `GameSceneCtor` instances. This keeps every reducer trivially comparable with `expect(...).toEqual(...)` in tests and trivially generatable with fast-check.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Reflection on property redundancy

The prework above already folds many criteria into a smaller set of properties (noted inline as "merge into" / "covered by"). Remaining consolidation:

- Discovery's "exactly one entry per valid Manifest" (2.3) and "invalid Manifest skipped" (2.4) are tested together as one property over mixed valid/invalid generated Manifest sets, since both are really one statement: the Shelf equals the validator's valid subset.
- Scanner's "every entry reachable by one press" (3.6) and "every entry visited within size×interval" (3.7) are two sides of the same reachability fact and are kept as two properties because one is about **picking** (requires a press) and the other about **visiting** (requires no press, pure time advance) — they exercise different code paths (`pickedIndex` vs. repeated `advanceScanner`) and a bug could break one without the other.
- `Session_Tracker`'s accumulation correctness (13.4, 13.5) and its monotonicity/bound invariants (13.7, 13.8) are kept as separate properties: accumulation correctness is a model-based property (compare against a reference computation), while monotonicity/bound are invariants that must hold even under generator edge cases (zero-length presses, zero elapsed time) where the model-based property's exact arithmetic might legitimately fit as `0`.
- Game_Logic's generic contract properties (7.8–7.11) are kept distinct from the placeholder-specific properties (17.6, 17.7, 17.8) because the generic ones must hold for *any* future Game_Logic (tested here against `placeholderLogic` as the only concrete instance available), while 17.x pin the exact placeholder formula — a future game could satisfy 7.8–7.11 while using a different formula than `step/target`.
- Requirement 10.5 (end-to-end one-signal completion through Scanner + Shell_Flow + Game_Logic) and Requirement 17.7 (placeholder completes after exactly `target` accepted presses) are combined into one integration-style property (Property 12) that drives the whole dispatch → Shell_Flow → Scanner → Game_Logic chain, since 17.7 is a strict subset of what 10.5 already exercises.
- 12.7 and 12.12 (browser-language and prefers-reduced-motion defaults) are combined into one property (Property 10) since both have the identical shape: "when the URL omits the field, the decoded value matches the supplied context flag."

### Property 1: Discovery keeps exactly the valid manifests

For any list of `ManifestSource` values with distinct folder names, where each source's data is either a well-formed Manifest or a structurally invalid value, `buildShelf` SHALL produce a Shelf containing exactly one `ShelfEntry` for every source whose data is valid per the Manifest_Validator, and no entry for any invalid source.

**Validates: Requirements 2.2, 2.3, 2.4**

### Property 2: Shelf order follows folder name

For any list of valid `ManifestSource` values with distinct ids and distinct folder names, the Shelf entries returned by `buildShelf` SHALL appear in ascending folder-name order.

**Validates: Requirements 2.6**

### Property 3: Duplicate ids keep the folder-name-first manifest

For any two valid Manifests that share the same `id` but have different folder names, `buildShelf` SHALL include only the one whose folder name sorts first, and SHALL report a warning naming the other folder.

**Validates: Requirements 2.5**

### Property 4: Manifest validator agrees with the structural predicate

For any generated value built by starting from a well-formed Manifest and independently mutating zero or more of {`id` case/format, presence/emptiness of each localized string, emptiness or invalid member of `bestSignals`, format of each `labelColors` value, type of `labelArt`}, the Manifest_Validator SHALL accept the value if and only if every field independently satisfies its own structural rule from Requirement 2.7.

**Validates: Requirements 2.7**

### Property 5: Scanner reaches every entry by one press

For all Shelf sizes from 1 to 12, all `scanIntervalMs` in 500-5000, and all target indexes within the size, there exists an amount of elapsed time after which advancing the Scanner that far and then picking returns the target index.

**Validates: Requirements 3.6**

### Property 6: Scanner visits every entry within one full cycle

For all Shelf sizes from 1 to 12 and all `scanIntervalMs` in 500-5000, advancing the Scanner by `size * scanIntervalMs` of elapsed time (in any split into steps) SHALL cause the Highlight to have been on every index from 0 to size-1 at some point during the advance.

**Validates: Requirements 3.7**

### Property 7: Scanner highlight depends only on total elapsed time

For any Scanner state, Shelf size, `scanIntervalMs`, and any way of splitting a total elapsed duration into a sequence of smaller steps, advancing the Scanner through the sequence of steps SHALL produce the same resulting index as advancing once by the total duration.

**Validates: Requirements 3.8**

### Property 8: Arrow-key move changes the index by exactly one

For any Scanner state and Shelf size greater than zero, moving the Scanner in a direction SHALL change the index by exactly one position modulo the size (wrapping at the ends) and SHALL reset `elapsedInSlotMs` to zero.

**Validates: Requirements 4.2, 4.3**

### Property 9: Shell_Flow is a total, single-state function

For any `ShellState` and any `ShellEvent` not defined for that state in the transition table, `reduceShellFlow` SHALL return a state deeply equal to the input state. For any sequence of `ShellEvent` values applied in order starting from `createShellFlow()`, after every step the resulting state SHALL be in exactly one of the four screens, and `cartridgeId` SHALL be non-null if and only if the screen is `inserting`, `playing` or `summary`.

**Validates: Requirements 5.9, 5.10**

### Property 10: Shell_Flow returns to Home after a full cycle

For any cartridge id, starting from `createShellFlow()` and applying `pick`, `transitionEnd`, `eject`, `summaryDismissed` in that order SHALL return to the `home` screen.

**Validates: Requirements 5.11**

### Property 11: Game_Logic update is pure and progress is well-formed

For the placeholder `Game_Logic` and any generated state, list of Signal_Events, and elapsed time, calling `update` SHALL NOT alter the input state object's observable fields (the pre-call snapshot still deep-equals the original after the call), the returned `progress` of any reachable state SHALL be a number between 0 and 1 inclusive, and over any sequence of `update` calls the sequence of `progress` values SHALL never decrease. For any reachable state, `isComplete(state)` being true SHALL imply `progress(state)` equals 1.

**Validates: Requirements 7.8, 7.9, 7.10, 7.11**

### Property 12: One signal completes the whole console flow

For all `repetitionTarget` from 1 to 100, all `scanIntervalMs` in 500-5000, and all filter settings (`acceptanceDelayMs`, `ignoreRepeatMs`, `holdThresholdMs`) within their allowed ranges, driving the dispatch → Scanner → Shell_Flow → Game_Logic → completion-choice-Scanner chain with only `press`-producing raw on/off signals (through the SignalEngine with those filters) SHALL reach the Home screen again, and the number of accepted presses consumed by the placeholder Game_Logic to reach `isComplete` SHALL equal exactly `repetitionTarget`.

**Validates: Requirements 10.5, 17.7**

### Property 13: Placeholder step equals the clamped press count

For the placeholder Game_Logic and any sequence of Signal_Events, after folding `update` over the sequence (with any elapsed times), `state.step` SHALL equal the minimum of `state.target` and the number of `press` events in the sequence, and `progress(state)` SHALL equal `state.step / state.target`.

**Validates: Requirements 17.6, 17.8**

### Property 14: Settings encode/decode round trip

For any `ConsoleSettings` with every field already within its allowed range, decoding the query string produced by encoding it SHALL produce a `ConsoleSettings` deeply equal to the original, and the encoded query string SHALL always contain `v=1`, `lang` and `reducedMotion`, and SHALL contain no other key whose value equals the corresponding `DEFAULT_CONSOLE_SETTINGS` field.

**Validates: Requirements 12.4, 12.8**

### Property 15: Settings decode is total and always in range

For any string used as a query string (including empty, malformed, or containing unknown parameter names or out-of-range numeric values), `decodeConsoleSettings` SHALL return a `ConsoleSettings` whose every numeric field lies within its documented allowed range and whose `signalSource`/`language` fields are one of their valid literal values.

**Validates: Requirements 12.6, 12.9**

### Property 16: Settings decode falls back to the supplied context

For any query string with no `lang` parameter and any boolean `browserLanguageStartsWithPl`, the decoded `language` SHALL be `pl` exactly when that boolean is true and `en` otherwise. For any query string with no `reducedMotion` parameter and any boolean `prefersReducedMotion`, the decoded `reducedMotion` SHALL equal that boolean.

**Validates: Requirements 12.7, 12.12**

### Property 17: Session tracker counts, accumulates and bounds correctly

For any sequence of Signal_Events and per-step elapsed times fed to `updateSessionTracker`, the resulting `repetitions` SHALL equal the number of `press` events in the sequence; `activeMs` SHALL equal the sum of elapsed time attributed to steps where a press was open (computed independently by a reference model that tracks open/closed state); `longestHoldMs` SHALL equal the maximum, over all completed press/release pairs, of the duration between that pair's press and release; and across every prefix of the sequence, `repetitions`, `activeMs` and `longestHoldMs` SHALL never decrease from one prefix to the next, and `longestHoldMs` SHALL never exceed `activeMs`.

**Validates: Requirements 13.4, 13.5, 13.6, 13.7, 13.8**

### Property 18: I18n keys are complete and consistent

For every key in `STRING_KEYS`, `t(key, 'en')` and `t(key, 'pl')` SHALL both be non-empty strings, and the set of `{name}` placeholders found in the `en` string SHALL equal the set found in the `pl` string.

**Validates: Requirements 14.4, 14.6**

### Property 19: I18n unknown key returns the key itself

For any string not present in `STRING_KEYS`, `t(key, lang)` SHALL return `key` unchanged, for either language.

**Validates: Requirements 14.5**


## Full insert and eject animation (Requirement 20)

The insert keeps the replaceable `Transition` contract (`start`, `skip`, `onEnd`, `update`): only its plan changes. `transition.ts` holds the plan as data:

| Step | Start (ms) | Length (ms) | What the console draws |
|---|---|---|---|
| `lift` | 0 | 800 | the cartridge is pulled out of the Shelf and rises to a hover point above the slot (`insertCartPath`) |
| `drop` | 800 | 350 | it drops down into the slot behind the console strip |
| `click` | 1,150 | 100 | a short click and `navigator.vibrate(30)` |
| `led` | 1,250 | 0 | the power LED turns on (once, steady) |
| `warmUp` | 1,300 | 800 | a bright line grows across the dark TV, then opens into the picture; sparse static dots change at most twice a second and fade out; a soft rising hum |
| `title` | 2,100 | 500 | the game title on the TV, a soft two-note chime; then the game starts |

`INSERT_TOTAL_MS` is 2,600. `insertFrameAt(elapsedMs)` is a pure function that gives the cartridge's path progress, whether it is still visible, the LED, the warm-up progress, the static level and its pattern, and which one-off cues (click, hum, chime) are due; the console scene only draws it. `createTransition` runs the full plan, or `REDUCED_INSERT_MS` (400 ms) of fade under reduced motion; `skip()` ends either at once and fires the end callback once.

EJECT: after the summary the cartridge pops up out of the slot to the hover point (`EJECT_POP_MS` 200) and glides back to its spine on the Shelf (`EJECT_RETURN_MS` 550), `ejectCartPath(progress)`; 750 ms in all. Reduced motion: the cartridge is simply back on the Shelf.

## Big screen, OLINEK-16BIT look and switch safety (Requirements 21-23)

- `computeLayout(viewport, { theatre: true })` builds the big-screen layout: the TV cabinet at a fixed art size plus a strip of three keys, scaled with the same near-integer snap rules as the room. The button side follows the scale (aim 50 CSS px, at least 28 art px, at most a third of the TV side), found in at most four rounds, only growing. Hidden regions are empty rects, so every existing property still holds.
- `boot.ts` decides when the layout is on: `bigScreen && screen === 'playing'`. It hears every screen change through a thin wrapper of the controller's view. The host recomputes the layout and the room raster, and the page background turns dark.
- Cartridges are drawn from `art/cartridge-art.ts`: the shell rows use the console sprite chars plus two markers (`L` label background, `A` accent band) that the scene fills from the manifest; the label picture is drawn in the shell's `picture` rect.
- Input: `own-control.ts` decides which DOM events are menu actions (Enter on a button, a click on a button, anything in the panel) and which are signals (Space always). `wake-lock.ts`, `touch-guards.ts` and `motion-rest.ts` are small modules with their environment passed in, so they are unit-tested without a DOM.

### Property 21: The big-screen layout shows the whole TV larger, with usable keys

*For any* viewport, every region of the big-screen layout lies inside the art canvas, the TV is exactly 320 x 240, the shelf, caption, window, slot and LED are empty and the canvas fits the window; *for any* supported viewport the three keys are at least 44 CSS px, apart from each other and from the TV, and the TV's CSS size per art px is at least the whole-console layout's.

**Validates: Requirements 21.1, 21.2, 21.3**

## Polish for every screen: the console, the room, day and night, the zoom, the start screen (Requirements 24-28)

- **One grid that fills tablets.** `computeScaling` keeps one side of the art grid at its minimum and matches the other to the window. A 2:1 or wider landscape window stretches the width (640-800 x 320, as before); a 16:9 or 4:3 window keeps the width at 640 and grows the height up to 480; a tall portrait window stretches the height (360 x 640-800); a tablet held upright keeps the height at 640 and grows the width up to 480. The near-integer snap re-chooses whichever side is flexible. So 1024x768 and 1366x1024 show 640x480 art, 768x1024 shows 480x640 and 1280x720 shows 640x360 at exactly 2 CSS per art px: no letterbox on any tablet.
- **`computeLayout(viewport, { cartridges })`.** Up to 6 cartridges stand on one shelf, which leaves room in the landscape column for a window band up to 156 art px tall. The default (12) keeps two shelves, so every earlier property is still checked on the fuller shelf; Property 22 checks the one-shelf layouts.
- **The console strip** is `buildStrip(body, deck, keyH)`: the top deck (at least 5 art px; 16 at 640x360, 26 at 640x480, about 30 on a phone) holds the slot mouth centred on the body; the key row below holds EJECT (wide enough for its caption), the LED, and the big screen and options keys (three quarters of the key height wide, at least 44 CSS). All three keys are `keyH` tall (48 art px, 49 where 1.97 CSS per art px needs it for 96 CSS). In landscape the antenna band shrinks to 8 art px on a 320-tall grid so the console fits under the TV. `planRoom` places the brand badge and the two controller ports in the front's free middle.
- **The wall keys** (`theme`, `language` regions) are at least 44 CSS and 30x38 art px. Landscape: at the right end of the window band, stacked when the band is tall enough. Portrait: the language key in the top-left corner and the day/night key in the top-right. The big-screen layout leaves them empty.
- **The room raster** stores colour indices: the 16 console tokens, then the 11 day tokens (`DAY_PALETTE`, `ROOM_COLOURS`). `paintRoom(layout, highContrast, theme)` paints the wallpaper, the light round the window (moonlight or sunlight), the window assembly (`windowParts`: rod, curtains, casing, reveal, glass, sash, sill), the lamp (landscape only; lit at night, off by day), the bunting (portrait phones), the floor and the rug. High contrast has one look. The page letterbox repeats `wallTileHex(theme, hc)` and `letterboxFloorCss(..., theme)`.
- **The start screen** (`tv-home-art.ts`): `paintTvHome(w, h, theme, hc)` paints the sky, the moon or the sun with its halo, the hills, the cottage, the trees and the pumpkins once; `paintLogo(rows, scale, hc)` paints the outlined, extruded logo once. The scene moves only the HD ghost (`ghostFlightAt(ms)`, even art px, a 14 s figure-eight with a 1.8 s bob) and redraws the six trail sparkles (`ghostTrailAt(ms)`), each with a fixed size and colour. `ghostFlightAt(0)` is the still picture for reduced motion and high contrast.
- **The zoom** (`tv-zoom.ts`): `tvZoomTransform(canvas, roomTv, bigTv, progress)` is the CSS transform of the room canvas that moves its TV box onto the big-screen TV box along a smootherstep; `tvZoomDim(progress)` dims the room (the scene's ink cover round the cabinet and the holder's background, so the letterbox dims too); `stepZoom` moves the progress towards the target by the wall-clock time (driven from Phaser's `PRE_STEP`, so the layout swap happens before a frame is drawn); `tvFadeAt` is the reduced-motion fade (200 ms out, swap, 200 ms in). The DOM buttons hide while the canvas moves. A resize ends the zoom at once.

### Property 22: The console keys are one height, the wall keys are usable, and a short shelf keeps every layout rule

*For any* viewport and cartridge count, EJECT, big screen and options have the same height and the same row (column on the landscape big-screen strip). *For any* supported viewport the console keys, the LED and the slot lie in the console body with the slot above the keys, and the day/night and language keys lie in the art, are at least 44 CSS, and overlap neither the TV, the console, the bookcase nor the caption; the big screen hides them. *For any* viewport and up to 6 cartridges the bookcase has one shelf, every region is inside the art and no two keys overlap. A phone held upright shows no window; every tablet shows the room with no letterbox.

**Validates: Requirements 24.1, 24.5, 25.1, 25.3, 25.5, 26.3**

### Property 23: The zoom into the TV ends exactly on the big screen and never flashes

*For any* canvas, room TV and big-screen TV boxes, the transform is the identity at progress 0 and puts the room TV exactly on the big-screen TV at 1, its scale moves one way only, the dim only grows with the progress and stays at most `TV_ZOOM_DIM`, and a step moves the progress towards its target by at most the elapsed share of `TV_ZOOM_MS`, never past it. The reduced-motion fade lasts at most 500 ms and turns round once.

**Validates: Requirements 27.1, 27.2, 27.3, 27.4**

## Error Handling

- **Invalid or duplicate Manifests** (Requirement 2.4, 2.5): `buildShelf` never throws. It collects a `warnings: string[]` alongside the Shelf; `boot.ts` is the only place that writes these to `console.warn`, each message naming the offending folder and, for validation failures, listing every failed field.
- **Missing cartridge files for a standalone page** (Requirement 16.7): if `standaloneCartridgeId` does not match any entry on the built Shelf, `boot.ts` logs one warning and falls back to starting `Shell_Flow` at `home` instead of throwing, so a broken standalone link still opens a usable console.
- **Unknown/out-of-range settings** (Requirement 12.6): `decodeConsoleSettings` never throws on any input string. It is written as a total function: unknown query keys are dropped silently (not warned — this is routine, e.g. ad-tracking params), numeric values out of range are clamped with the same `clamp`/`clampFilterSettings` used for valid input, and any value of the wrong type/shape (non-numeric string where a number is expected, string not in the enum) falls back to that field's default. Malformed query strings (e.g. unparseable percent-encoding) are caught internally and treated as if that one parameter were absent.
- **SoundAdapter failure** (Requirement 15.3): the existing `SoundAdapter.onError` callback (already implemented) is wired by `boot.ts` to show a localized message (I18n key `soundError`) and switch the live `signalSource` to `press` for the rest of the session; this does not mutate the URL's `signalSource` value, only the in-memory adapter choice, so reloading the page attempts sound again.
- **Unknown I18n key** (Requirement 14.5): `t()` never throws; it returns the key itself and calls `console.warn` once per call site per call (not deduplicated — acceptable since this only happens on a developer typo, never in normal play).
- **Release with no open press** (Requirement 13.9): `updateSessionTracker` treats an unmatched `release` as a no-op for that event, returning the summary unchanged for that event while still processing any other events in the same batch; it never throws.
- **Discovery/Engine wiring errors**: any exception thrown while importing a cartridge's lazily-loaded `logic.ts`/`scene.ts` (Requirement 2.9) is caught by `boot.ts` around the dynamic `import()`; on failure the Console logs a warning with the folder name and returns `Shell_Flow` to `home` rather than leaving the console stuck on a broken Inserting/Playing screen.

## Testing Strategy

**Unit tests** (`tests/unit/`), one file per pure module, covering concrete examples and edge cases not already covered by a property:
- `shell-flow.test.ts`: each individual transition in the table (5.3-5.8), including `startStandalone` from every starting screen.
- `scanner.test.ts`: initial state (3.1), default/clamped `scanIntervalMs` behavior taken from `console-settings` (3.4, 3.5), empty-shelf edge case returning `null` from `pickedIndex` (3.9).
- `manifest-validator.test.ts`: the `labelArt` default-art fallback (2.8) as a concrete example alongside the generic Property 4.
- `console-settings.test.ts`: documented defaults (12.1, 12.2), no-storage-API-called check (12.11) via a jsdom/global spy asserting `localStorage`/`document.cookie` setters are never invoked by the codec module.
- `session-tracker.test.ts`: initial all-zero summary (13.2), unmatched-release edge case (13.9), discard-after-dismissal wiring is asserted at the `boot.ts` integration level (13.10) since persistence absence is a wiring fact, not a pure-function fact.
- `i18n.test.ts`: required-wording and no-medical-claim checks (14.9, 18.8) as `expect(value).toContain(...)`/`not.toContain(...)` assertions over the specific `purpose`/`summary` string keys.
- `signal-dispatch.test.ts`: the full screen × event-type routing matrix (15.6) as an explicit table-driven test, since the input space is a small finite enum, not a generative one.
- `placeholder-logic.test.ts`: base case step-0/target-from-settings (17.2) alongside the generic Property 13.
- Console-level integration tests (still Phaser-free, driving `boot.ts`'s pure composition without actually constructing a `Phaser.Game`, by extracting the orchestration loop into a function that takes a fake clock and fake renderer) cover: picking a cartridge by click (4.1) is exercised by calling `reduceShellFlow` directly with a `pick` event — the DOM click handling itself is out of scope for unit tests and left to manual/browser verification per the "Phaser only draws, never reads input for games" rule (click handling for the *shelf* lives in `console-scene.ts`, which does read pointer input for navigation, consistent with Requirement 4 being about menu navigation, not game input).

**Property tests** (`tests/property/`), one file per design property group, using `fast-check` (already a dev dependency, pinned 4.11.0):
- `discovery.property.test.ts` — Properties 1, 2, 3
- `manifest-validator.property.test.ts` — Property 4
- `scanner.property.test.ts` — Properties 5, 6, 7, 8
- `shell-flow.property.test.ts` — Properties 9, 10
- `placeholder-logic.property.test.ts` — Properties 11, 13
- `console-flow.property.test.ts` — Property 12 (the end-to-end integration property; uses the real `SignalEngine`, `Scanner`, `reduceShellFlow`, and `placeholderLogic` together, with a fake monotonic clock, no Phaser)
- `console-settings.property.test.ts` — Properties 14, 15, 16
- `session-tracker.property.test.ts` — Property 17
- `i18n.property.test.ts` — Properties 18, 19

Every property test:
- Runs a minimum of 100 iterations (`fc.assert(fc.property(...), { numRuns: 100 })` or higher where the input space is large, e.g. Property 15's arbitrary-string generator uses 200).
- Carries a comment immediately above it in the format **Feature: console-shell, Property {number}: {property title}**.
- Lives under `tests/property/` and imports no Phaser, per the repo structure rule and Requirement 19.3.

**Invariant tests** (`tests/invariants/`): the project-wide properties from the `tech` steering doc that cut across specs (e.g. "every game can be completed with one signal," "progress never goes down") are re-asserted here at the console-shell level using the same generators as Property 12 and Property 17, keeping a single canonical location (`tests/invariants/one-signal.test.ts`) that will also absorb the real games' invariant checks in later specs.

**Why PBT applies here**: most of this feature's logic — Discovery's list building, the Scanner's time arithmetic, the Shell_Flow reducer, the Settings_Codec, the Session_Tracker, and the placeholder Game_Logic — are pure functions over structured data with a large input space (arbitrary manifests, event sequences, query strings, timing splits) where universal properties (round trips, monotonicity, totality) hold regardless of the specific input. The parts excluded from PBT (Phaser rendering, DOM event wiring, CRT visual effects, adapter browser-API calls) are either non-deterministic/visual (better served by manual or snapshot checks) or thin wiring with no numeric input space, and are covered instead by the targeted unit/integration tests listed above.

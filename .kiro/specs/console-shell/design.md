# Design Document

## Overview

The console shell wires together everything the Skeleton Key template needs to run a cartridge end to end: it discovers cartridges from `apps/*/cartridge.json`, lets a child choose one with a single signal, shows a short insert transition, runs the chosen `Game_Logic`/`Game_Scene` pair inside a 320x240 TV screen, and returns to the shelf through EJECT with a session summary. It also defines the `Cartridge_Contract` every game implements, and the minimal settings, session and i18n modules the shell needs (fuller versions are later specs).

Everything in this feature follows the project-wide architecture: pure TypeScript logic (`Shell_Flow`, `Scanner`, `Discovery` list builder, `Manifest_Validator`, `Settings_Codec`, `Session_Tracker`, `I18n`) with Phaser confined to `skeleton/src/console/` and each cartridge's `scene.ts`. Games only ever see `press`/`release`/`hold` events from the already-implemented `SignalEngine` (`skeleton/src/engine/signal-engine.ts`); this feature does not change the engine, only consumes it.

Requirements 29-34 later made the console simple and fool-proof; see "Simple and fool-proof (Requirements 29-34)" near the end. Where that section differs from an earlier one (the Shell_Flow table, the routing rule, the scanning), it applies.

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
export function decodeConsoleSettings(query: string, context: { prefersReducedMotion: boolean }): ConsoleSettings;
```

Query parameters, in this fixed order: `v`, `src`, `scan`, `reps`, `lang`, `contrast`, `reducedMotion`, `delay`, `repeat`, `hold`, `vol`, `sens` (Requirement 12.4). `v=1`, `lang` and `reducedMotion` are always written, so the round trip holds on any browser whose language or motion setting differs from the encoder's. A missing `lang` or `reducedMotion` on decode still falls back to the context flags.

Pure (Requirement 12.10): the only non-pure input (`matchMedia`) is read by the caller (`boot.ts`) and passed in as a plain boolean, not read inside the codec. The browser's language is never read (Requirement 40): a missing `lang` is English. Clamping reuses `clampFilterSettings` from the existing `signal-engine.ts` for the three filter fields, and a local `clamp` for `scanIntervalMs`/`repetitionTarget`.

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

### Property 2: Shelf order follows the manifest order, then the folder name

For any list of valid `ManifestSource` values with distinct ids and distinct folder names, the Shelf entries returned by `buildShelf` SHALL appear in ascending `order` (a game without one after every numbered game), ties in ascending folder-name order, whatever the input order.

**Validates: Requirements 2.6, 39.2**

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

For any `ShellState` and any `ShellEvent` not defined for that state in the transition table, `reduceShellFlow` SHALL return a state deeply equal to the input state. For any sequence of `ShellEvent` values applied in order starting from `createShellFlow()`, after every step the resulting state SHALL be in exactly one of the five screens (`home`, `inserting`, `choosing`, `playing`, `summary`), `cartridgeId` SHALL be non-null if and only if the screen is not `home`, and the state SHALL enter `playing` only through `controlChosen` (or `replay` from a summary). `switchGame` leads from `summary` or `playing` to `inserting` for another cartridge and is a no-op elsewhere.

**Validates: Requirements 5.9, 5.10, 31.1, 36.1**

### Property 10: Shell_Flow returns to Home after a full cycle

For any cartridge id, starting from `createShellFlow()` and applying `pick`, `transitionEnd`, `controlChosen`, `eject`, `summaryDismissed` in that order SHALL return to the `home` screen.

**Validates: Requirements 5.11**

### Property 11: Game_Logic update is pure and progress is well-formed

For the placeholder `Game_Logic` and any generated state, list of Signal_Events, and elapsed time, calling `update` SHALL NOT alter the input state object's observable fields (the pre-call snapshot still deep-equals the original after the call), the returned `progress` of any reachable state SHALL be a number between 0 and 1 inclusive, and over any sequence of `update` calls the sequence of `progress` values SHALL never decrease. For any reachable state, `isComplete(state)` being true SHALL imply `progress(state)` equals 1.

**Validates: Requirements 7.8, 7.9, 7.10, 7.11**

### Property 12: One signal completes the whole console flow

For all `repetitionTarget` from 1 to 100, all `scanIntervalMs` in 500-5000, and all filter settings (`acceptanceDelayMs`, `ignoreRepeatMs`, `holdThresholdMs`) within their allowed ranges, with one-switch scanning on, driving the dispatch → Scanner → Shell_Flow → ways-to-play Scanner → Game_Logic → completion-choice-Scanner chain with only `press`-producing raw on/off signals (through the SignalEngine with those filters) SHALL pick the wanted game and the wanted way to play, play to completion and reach the Home screen again through "Back to the games" (screens `home`, `inserting`, `choosing`, `playing`, `home`), and the number of accepted presses consumed by the placeholder Game_Logic to reach `isComplete` SHALL equal exactly `repetitionTarget`.

**Validates: Requirements 10.5, 17.7, 29.4, 31.3**

### Property 13: Placeholder step equals the clamped press count

For the placeholder Game_Logic and any sequence of Signal_Events, after folding `update` over the sequence (with any elapsed times), `state.step` SHALL equal the minimum of `state.target` and the number of `press` events in the sequence, and `progress(state)` SHALL equal `state.step / state.target`.

**Validates: Requirements 17.6, 17.8**

### Property 14: Settings encode/decode round trip

For any `ConsoleSettings` with every field already within its allowed range, decoding the query string produced by encoding it SHALL produce a `ConsoleSettings` deeply equal to the original, and the encoded query string SHALL always contain `v=1`, `lang` and `reducedMotion`, and SHALL contain no other key whose value equals the corresponding `DEFAULT_CONSOLE_SETTINGS` field.

**Validates: Requirements 12.4, 12.8**

### Property 15: Settings decode is total and always in range

For any string used as a query string (including empty, malformed, or containing unknown parameter names or out-of-range numeric values), `decodeConsoleSettings` SHALL return a `ConsoleSettings` whose every numeric field lies within its documented allowed range and whose `signalSource`/`language` fields are one of their valid literal values.

**Validates: Requirements 12.6, 12.9**

### Property 16: Without a lang value the console is in English; reduced motion falls back to the context

For any query string with no `lang` parameter, the decoded `language` SHALL be `en` (the browser's language is not an input). For any query string with no `reducedMotion` parameter and any boolean `prefersReducedMotion`, the decoded `reducedMotion` SHALL equal that boolean.

**Validates: Requirements 12.7, 12.12, 40.1**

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

## Simple and fool-proof (Requirements 29-34)

A therapist tested the console and we agreed: it had to be radically simpler, with nothing starting on its own and every step driven by a click. The design below is what the code does now.

### The flow

```
home --pick--> inserting --transitionEnd / acceptedPress--> choosing --controlChosen--> playing
playing --eject (End)--> summary --summaryDismissed (Back to the games)--> home
playing --backToGames (the completion's Back to the games)--> home
summary --replay (Play again)--> playing
inserting / choosing --eject (End)--> home
```

- `shell-flow.ts` gains the `choosing` screen and the events `controlChosen`, `backToGames` and `replay`. `eject` means End: during a game it leads to the summary; before the game starts it goes straight home (there is nothing to sum up). `startStandalone` still goes to `inserting` from any screen, so a standalone page also asks how to play.
- `signal-dispatch.ts`: home, choosing and summary send presses to the menu scanner only while it is active (one-switch scanning on); with scanning off a signal there does nothing. While playing, `completionShown` decides: the completion choice takes presses only with scanning on; otherwise every event goes to the game.

### The controller's menus (`console-controller.ts`)

- Home: with scanning on, `homeScanner` moves by time and a press picks (Requirement 3). With scanning off, `homeHighlight` starts empty and only `moveHighlight` (the arrow keys) and `focusCartridge` (keyboard focus on a game's button) move it; `pick` (a click) and `pickHighlighted` (Enter) start a game.
- Choosing: `enterChoosing` reads the offered ways from `deps.controlOptions` and starts `choiceScanner` on the way played last (`preselectedControl`), so with scanning on one signal plays that way again. `chooseControl(source)` calls `deps.onControlChosen` (boot keeps the choice and starts its source inside the user's gesture), then `controlChosen` and `startGame`.
- The completion choice and the summary: their scanners advance only with scanning on; the view gets `choiceIndex: null` otherwise, so no button is marked or focused. The summary's scanner starts on "Back to the games". `playAgain` on the summary replays (`replay`, the cartridge modules are cached) with the same way of playing; `backToGames` on the completion choice goes home.
- `menuShown` is true unless a game is running; boot uses it to keep navigation keys out of the signal path.
- The instructions: `startGame` asks `deps.tutorialSeen(id)` for the mode (`first` or `reminder`) and calls `deps.markTutorialSeen(id)` on a first run; every game step adds the elapsed time and `syncTutorial` sends `view.setTutorial({ cartridgeId, source, mode, lively })` for the whole running game (lively while `tutorialLively`, then quiet) and `null` when no game runs or the completion choice shows. "Play again" is a reminder run.

### Pure helpers

- `control-choice.ts`: `controlOptions(env)` gives `press`, `sound` and, when `motionAvailable(env)` (phone movement on, a touch screen, a motion sensor), `motion`; `preselectedControl(options, last)`; `activeSignalSource(screen, settings)` is the source that listens: the chosen way only while `playing` (and on the `summary` with scanning on), else `press`; `isNavigationKey(code)` for arrows, Tab, Shift, Home and End.
- `tutorial.ts`: `tutorialLively(mode, repetitions, elapsedMs)` (first: fewer than `TUTORIAL_FIRST_REPETITIONS` = 3 repetitions; reminder: no repetition yet and less than `TUTORIAL_REMINDER_MS` = 4000 ms), `tutorialModeFor`, the memory helpers `parseSeenTutorials`, `addSeenTutorial` (game ids only, at most 64) and `formatSeenTutorials`, and `tutorialText(manifest, source, lang)` (the manifest's `howTo`, a general sentence for phone movement or a game without one).
- `settings-store.ts` keeps the seen games under `skeleton-key.tutorials-seen`, with the storage passed in (still the only module that stores anything).
- `console-settings.ts`: `scanning` (`scanning=1`) and `motionControl` (`motion=1`); `SignalSource` is `press | sound | motion`; `src=blow` decodes to `sound`; a motion source without `motionControl` clamps to `press`; an older `src=motion` link without `motion` turns `motionControl` on.
- `manifest-validator.ts` checks the optional `howTo` (`press` and `voice`, each `en` and `pl`, non-empty, at most `HOW_TO_MAX_LENGTH` = 80 characters) and no longer accepts `blow`.

### Boot (`boot.ts`)

- `syncSource()` runs on every screen change and every change of the way of playing or of scanning: it starts and stops the press adapter, the microphone and the motion sensor for `activeSignalSource(screen, settings)`. While the settings panel is open the calibration and the motion test may keep the microphone or the sensor on; they stop when it closes. There is no start-on-first-gesture and no calibration prompt on load.
- The press target leaves out the keydown of navigation keys while `ctl.menuShown`; their keyup still passes, so a key held from a game into a menu is released.
- `syncTheatre()`: the big screen is on from `choosing` to the end of the game, so the zoom into the TV happens before "How do you want to play?".
- A microphone that does not start: the scene shows `sound.error.short`, the panel gets the full reason and its steps (`reportSoundError`), and the way to play becomes tapping. The notice goes when the screen changes.
- Phone movement is offered when `navigator.maxTouchPoints > 0` and `DeviceMotionEvent` exists, and the setting is on.

### On screen (`console-scene.ts` and the pure art)

- `art/tv-menu-layout.ts` (pure): `planTvMenu(tv, count, cssPerArt)` gives the logo band, the title band and one cell per game (`menuGrid`: one row up to 3, then 2x2, 3x2, 4x2, 3x3, 4x3; cells at most 150 x 120, centred; a short last row centred) and the font scales (`titleScale` from `tvTitleScale`, `nameScale` the base scale, at least 16 CSS px); `planControlChoice(tv, count, cssPerArt, title)` gives the title band (one or two lines of the title role) and the buttons side by side; `bannerFontScale(cssPerArt)` (at least 20 CSS px). (`bannerRect`, the banner over the TV, is gone since Requirement 37.)
- The games menu: the painted sky of `tv-home-art.ts`, the logo at glyph scale 1, the title, and per game a dark plate (indigoDeep, a lit bevel; plum inside a gold frame when highlighted) with the cartridge and the name; the tallest name sets one cartridge size for all (twice the shelf size where every cell has room). Each cell is a DOM button `game:<id>` with `onFocus` (the highlight follows the keyboard). The flying ghost of the start screen is gone.
- How do you want to play?: big buttons drawn like the TV's pixel buttons, each with its icon on a dark plate, its name (display, else title, else heading) and a hint (body); the marked one has the gold face. The DOM buttons `ctl:<source>` take Space with scanning off (`spaceActivates`: the keyup after a keydown on the same button), and the preselected one gets focus once the zoom has ended (`wantFocus`, retried in `setControlsHidden(false)`).
- `art/control-icons.ts` (pure): `TAP_ICON` (2 frames), `VOICE_ICON` (3) and `TILT_ICON` (2) with `TAP_HINT_ANIM` (2 frames at 1.5/s), `VOICE_HINT_ANIM` (3 at 2/s) and `TILT_HINT_ANIM` (2 at 1/s), all idle loops in `ANIMATIONS`; frames share their colours.
- The tutorial banner: a cream paper plaque (black with a white border in high contrast), the icon on its plate, the sentence in the heading role (balanced, up to three lines); drawn over the game while the TV is a hole. (Since Requirement 37 it is the instruction plaque beside or above the TV.)
- End: `EJECT_LABEL_FONT_W` is 46 font px (bold "Zakończ"), so the key holds the word at the base scale where the row has room; otherwise (the big-screen strip) a little house. It rests dimmed (lavender) when there is nothing to end. On a narrow phone the wider key leaves no room for the brand plate in the key row, so `planFront` puts it on the deck right of the slot instead of the vent grille. The theatre notice moved to the top of the TV, the banner has the bottom.
- The arrow keys move the focus over the TV's buttons on the other menus too.

### The settings panel

The panel's top level holds language, day or night, volume, high contrast and "Reset to default settings" (a confirmation row; yes sends the panel event `settingsReset` with the device defaults, `decodeConsoleSettings('', context)`). Everything else is inside a `<details>` "Advanced settings (for therapists)" with a one-line explanation, closed again on every open: the voice and its calibration (always shown), signal timing, the test area (every source that is on feeds it), the games, scanning and its speed, phone movement with its angle and test, the screen options, and the link for the parent with the guide. The signal source radio is gone: the way to play is chosen on the TV.

### Property 24: Scanning and the ways to play survive the link; blowing never comes back

*For any* settings in range and both values of `scanning` and `motionControl`, encoding then decoding keeps them; a decoded motion source always has `motionControl` on; `src=blow` decodes to the voice and keeps the other values.

**Validates: Requirements 29.1, 34.1, 34.2** (tests/property/console-settings.property.test.ts)

### Property 25: The instruction plaque policy

*For any* run where repetitions and time only grow, the plaque is lively (`tutorialLively`) on a first run exactly while fewer than 3 repetitions are done, on a later run exactly while no repetition is done and less than 4 s have passed, and once quiet it stays quiet (the sentence itself stays for the whole game, Requirement 37.4); the memory of seen games round-trips, holds no duplicates and stays small.

**Validates: Requirements 33.2, 33.3** (tests/property/tutorial.property.test.ts)

### Property 26: The ways to play

*For any* device and setting, tapping and the voice are always offered first; phone movement is offered exactly when it is on, the screen is a touch screen and there is a motion sensor; the preselected option is the way played last when it is offered, else tapping.

**Validates: Requirements 31.2, 34.4** (tests/property/control-choice.property.test.ts)

### Property 27: The microphone and the motion sensor never listen on the games list

*For any* screen, way of playing and scanning value, the active source is tapping on `home`, `inserting` and `choosing`, the chosen way while `playing`, and on the `summary` the chosen way only with scanning on.

**Validates: Requirements 29.5, 29.6** (tests/property/control-choice.property.test.ts)

### Property 28: The games menu

*For any* supported window (the room or the big screen) and 1-12 games, there is one cell per game, every cell lies inside the TV with whole art px, apart from the others and from the title, at least 44 CSS px on both sides, and the names are at least 16 CSS px tall.

**Validates: Requirements 30.2, 30.3** (tests/property/tv-menu-layout.property.test.ts)

### Property 29: The ways-to-play buttons

*For any* supported window and two or three ways, the buttons lie inside the TV under the title, apart, and at least 80 CSS px on both sides, with hints of at least 16 CSS px. (The banner over the TV is gone: see Properties 35-37.)

**Validates: Requirements 31.2, 33.4** (tests/property/tv-menu-layout.property.test.ts)

### Property 30: Nothing starts on its own at Home

*With* scanning off, *for any* sequence of raw signals, waits and taps outside the buttons, the console stays on Home and the highlight stays empty; Enter with no highlight does nothing; a click on any game then inserts that game.

**Validates: Requirements 29.1, 29.2, 29.3** (tests/property/home-pick.property.test.ts)

## One type family and one design system (Requirement 35)

- `art/font.ts` (pure): Olinek Pixel as pixel data. Every glyph is a 12-row cell (ascent 10, descent 2) as wide as its drawing; `TRACKING` 1; `EM` 10 font px is the nominal size. The bold cut is the regular emboldened by one px, hand-drawn where a counter would close. `measureText`, `wrapText` (spaces, then a soft hyphen, then characters), `layoutLine`, `textPixels`, `rasterizeText` take a cut.
- `art/typography.ts` (pure): `TYPE_SCALE` (display bold F+2, title bold F+1, heading bold F, body regular F, caption regular F; lines 12 or 13), `baseFontScale` (= `layout.glyphScale`), `SPACE`, `GAME_TYPE`, `DOM_TYPE`, and `setText` (wrap, balance, align) with `centreBlockY` (centre the cap height). `layout.ts` mirrors the em and the line (13) for its text bands; the TV dialog holds three title lines.
- The console scene sets every text with `setType` and draws it with `stampText` (one texture per line, keyed by text, colour, scale, cut and mode); `caption-plan.ts` plans the plaque in the same roles. The DOM views use `panel-text.ts` (`createTextLabel`, `typeCssVariables`, `font: var(--sk-type-<role>)`) and `font-face.ts` (`installFontFaces`).
- `skeleton/font/` (build time): `outline.ts` traces each glyph's pixels into contours, `ttf.ts` encodes a TrueType font (head, hhea, maxp, OS/2, hmtx, cmap, loca, glyf, name, post; 100 units per font px, 1000 per em), `font-files.ts` builds both cuts and `vite-plugin.ts` serves them in dev, emits `fonts/olinek-pixel-*.ttf`, preloads them on every page; the PWA plugin's `sw.js` precaches them with every other built file.
- Games: the bold cut through `tightTextSprite`/`revealInk` (`GAME_TEXT_CUT`); `revealStyleOf`, `tagRevealStyle`, `lanternLabelStyle` pick the scale and cut that fit; cards and tags centre a letter on its ink.

### Property 31: One font, at least 16 CSS px, whole scales

*For any* device of the design (desktops, tablets and phones, both ways round), every role's font scale is a whole number, its text is at least 16 CSS px, titles are larger than text and the banner is at least 20 CSS px; in the DOM every role is a whole number of CSS px per font px; no source or page names a system font, draws Phaser text or sets a CSS font that is not a role; the three console keys are one height and the two wall keys one size.

**Validates: Requirements 35.1, 35.4, 35.5** (tests/invariants/typography.test.ts, tests/unit/design-system-steering.test.ts)

### Property 32: The TrueType files are the pixels

*For any* glyph of either cut, the TrueType file maps its character to a glyph whose advance is the pixel advance and whose contours, rasterised at the pixel grid with the nonzero rule, are exactly its pixels; every table checksum and the file checksum are right; every UI string is covered.

**Validates: Requirements 35.2, 35.3** (tests/unit/font-ttf.test.ts, tests/unit/font-outline.test.ts, tests/property/font-coverage.property.test.ts)

## Polish before the children's tests (Requirements 36-42)

### Another game straight after a session (Requirement 36)

- `shell-flow.ts`: `switchGame(cartridgeId)` goes from `summary`, or from `playing`, to `inserting` with the other cartridge; it is a no-op for the same cartridge and on any other screen.
- `console-controller.ts`: `pick(id)` on the games list as before; while the completion choice or the summary shows it unmounts the game, drops the old summary and tracker (as "Back to the games"), sends `switchGame` and loads the clicked cartridge. A click during a game, the insert or the choice does nothing.
- `console-scene.ts`: the shelf cartridges are DOM buttons again on the completion choice and the summary; the scene starts the insert of the clicked cartridge and draws the old one back on the shelf at once.

### The instructions beside the game (Requirement 37)

- `art/layout.ts`: a region `instructions` and `Layout.instructionsAt` (`caption`, `above` or `beside`). The room: the caption plaque (the same rect). The big screen (`buildTheatre`): two candidates, a band above the TV (`BAND_LINES_MIN` 3 to `BAND_LINES_MAX` 8 lines of the instruction scale) and, in landscape, a column on the TV's left (`COLUMN_TEXT_MIN` 72 to `COLUMN_TEXT_MAX` 120 font px of text); each is fitted in a few rounds (the key side, the instruction scale and the region's extent depend on the scale; the region grows into the window's free space and never past its maximum); landscape takes the one with the larger TV, beside on a tie; portrait always the band. The art grid is exactly the content (`fitArt`), so the canvas centring centres it. (Since Requirement 43 the band is a compact strip under the TV: see "The game first".)
- `art/instruction-layout.ts` (pure): `planInstruction(region, sentence, cssPerArt, icon)` sets the plaque (the region less its 2-px shadow), the icon plate (left of the text in a wide region, above it in a tall one), the icon scale (about two lines of text, 1x-3x) and the sentence in the largest role that fits (display, title, heading, then body; never under `bannerFontScale`), balanced, with no word cut (`wordsFit`); the icon gives way first, the text alone is the last resort. `planNamePlaque(region, name, goal, cssPerArt)` sets the game's name and its goal for the big screen before and after a game.
- `console-scene.ts`: nothing is drawn over the TV picture while a game runs. `drawInstructionPlaque` draws the plan: lively (cream paper, a lavender rule, gold pins, the animated icon) or quiet (lavender paper, a lilac rule, the icon on frame 0); high contrast black with a 2-px (lively) or 1-px (quiet) white border. In the room the caption plaque shows it while the TV is a hole; on the big screen `drawTheatreInstructions` draws it, or the name plaque before and after the game. `TEXT_PAIRS` gains ink on lavender (7.2:1).
- `cartridge.ts` and `manifest-validator.ts`: `tutorialAt` is gone (an old manifest that still has it is valid; the field is ignored).

### Settings that never change by accident (Requirement 38)

- `panel-stepper.ts` (pure): the values of each number setting (volume 0-100 by 10; sensitivity by 5; the waits, pauses and hold lengths, repetitions, catch window, game speed, scanning speed and tilt angle on lists that reach every useful value in a few presses, every default on its list), the next value up or down (a value from a link that is not on the list moves to the next listed value) and the disabled ends.
- `panel-undo.ts` (pure, explicit timestamps): after a change the settings from before it and the control that made it; presses in a row on one control are one change; another control replaces it; it shows for `UNDO_SHOW_MS` (8 s). `panel-reducer.ts` has the event `settingsUndone`; boot applies the settings after every panel event that changed them.
- `therapist-panel-view.ts`: no range input and no wheel handler; each number is a "−" and a "+" secondary button (64 x 48 CSS px, pixel icons) round its value in a dark box; the button at an end has `aria-disabled` and keeps focus. "Undo" / "Cofnij" stands in the sticky header beside Close (the title hides on a narrow screen meanwhile, so nothing moves); after a keyboard Undo the focus goes back to the control. Accessible names: "{setting}: less" / "more", one polite status line for the new value, "Undo the change to {setting}".

### The games in one order and English first (Requirements 39, 40)

- `manifest-validator.ts`: an optional `order`, a whole number from `ORDER_MIN` 1 to `ORDER_MAX` 999. `discovery.ts`: duplicates are still settled in folder-name order; the shelf is then sorted by `compareShelfEntries` (`order`, missing last, then the folder). The six manifests carry 1 to 6.
- `console-settings.ts`: `DecodeContext` is `{ prefersReducedMotion }`; a missing or invalid `lang` decodes to `en`. `boot.ts` no longer reads `navigator.language`.

### The voice over the app's own sound (Requirement 41)

- `sound-adapter.ts`: the microphone constraints have `echoCancellation: true` (`noiseSuppression` and `autoGainControl` false). `level-gate.ts` (pure): `DUCK_FACTOR` 2.5, `DUCK_MIN_LIFT` 0.06, `duckedGate(g) = max(g * 2.5, g + 0.06)`, `duckedGateSettings` (the margin grows by the same ratio but the release never falls under the normal gate), `addDuckWindow` (merges overlapping windows, drops ended ones), `isDucked`, `gateSettingsAt`. `SoundAdapter.duck(startMs, endMs)` applies the ducked settings in its hysteresis inside the windows.
- `boot.ts`: `beeps.onSound` calls `sound.duck(start, start + duration + OWN_SOUND_MARGIN_MS)` instead of `ctl.mute`; the latest window is kept, so a microphone that starts during a sound is ducked too. Both clocks are `performance.now()`. The engine's `mute` stays (tested) but boot no longer calls it.
- `DEFAULT_GATE_SETTINGS` is `{ gate: 0.05, hysteresisMargin: 0.018 }`; `beep.ts` `PEAK_GAIN` is 0.065; the insert click, hum and title chime are quieter (0.35, 0.15 and 0.5 of a full beep).

### A clear icon for the voice (Requirement 42)

- `art/control-icons.ts`: `VOICE_ICON` is a 32 x 26 retro microphone with waves on both sides (inner, both, outer); `controlIconFrames(name, highContrast)` gives the Voice icon's high-contrast frames (lilac and plum drawn lavender, ember pumpkin), so the microphone stays one white shape on the black plate.

### Property 33: The ducked gate is clearly above the gate

*For any* gate, the ducked gate is at least 2.5 times the gate and at least 0.06 above it; the ducked release threshold lies between the normal gate and the ducked gate; outside every window the gate settings are the normal ones.

**Validates: Requirements 41.2** (tests/property/voice-ducking.property.test.ts)

### Property 34: The app's own sound does not count, a voice over it does

*For any* level timeline fed to the sound adapter during an own-sound window, a level under the ducked gate never turns the signal on and a level at or over it does; after the window the normal gate applies again.

**Validates: Requirements 41.1, 41.2** (tests/property/voice-ducking.property.test.ts)

### Property 35: The instructions never lie on the TV picture

*For any* supported window, in the room and on the big screen, the instruction region lies inside the art, apart from the TV cabinet, the TV picture, the keys, the console body and every cartridge cell; on the big screen it is a strip under or a column beside the TV, in the room the caption plaque.

**Validates: Requirements 33.4, 37.1, 37.2** (tests/property/instruction-layout.property.test.ts)

### Property 36: Every instruction sentence fits its region

*For any* supported window, layout and shipped sentence (every game's two sentences in both languages, and the general ones), the plan fits: the icon and the read-aloud key (at least 44 CSS px) are shown, the plate, the key and every line lie inside the plaque's padding and apart; compact plans set the body at the base scale (16 CSS px or more) with a 1x icon, full plans at the instruction scale (20 CSS px or more).

**Validates: Requirements 33.4, 37.3, 43.2, 44.1** (tests/property/instruction-layout.property.test.ts)

### Property 37: The big screen places the instructions by its space and keeps the TV large

*For any* supported window, a portrait window gets the strip under the TV; the strip is as wide as the TV, under it and (in portrait) over the console's keys, a column as tall as the TV and left of it; the TV stays 320 x 240 and at least as large as in the room.

**Validates: Requirements 21.1, 37.1, 37.2, 43.1** (tests/property/instruction-layout.property.test.ts)

### Property 38: A stepper press moves the value one ladder step toward its end and never leaves the range

*For any* setting and any sequence of "−" and "+" presses from any value in range, each press moves the value to the next value on the setting's list in that direction (or keeps it at the end, where that button is disabled), and the value never leaves the range.

**Validates: Requirements 38.1** (tests/property/panel-stepper.property.test.ts, tests/unit/panel-stepper.test.ts)

### Property 39: Undo puts back the settings from before the last run of changes on one control, and only while it shows

*For any* sequence of panel changes and times, Undo is offered only within `UNDO_SHOW_MS` of the last change, and applying it gives exactly the settings from before the last run of changes on that one control.

**Validates: Requirements 38.2** (tests/property/panel-undo.property.test.ts, tests/unit/panel-undo.test.ts)

## The game first: compact instructions, reading aloud, the QR code (Requirements 43-45)

### Compact instructions under the TV (Requirement 43)

- `art/layout.ts`: `instructionsAt` is `caption`, `below` or `beside`. `buildTheatre` fits two candidates as before, but the band above is now a strip under the TV: in portrait the TV, the strip, then the console's key row; in landscape the strip under the TV and the key column beside it. Its height is fixed by `instructionStrip(regionW, scale, cssPerArt)` (pure, shared with the plan): room for `STRIP_TEXT_BUDGET` (330) font px of body text at the base scale over 2 to 4 lines, the icon plate (`INSTRUCTION_ICON_MAX_W` x `INSTRUCTION_ICON_MAX_H` at 1x, plus its pad) and the read-aloud key (`readKeySide`: at least 44 CSS px and `READ_KEY_MIN_ART` 20 art px); of the two arrangements (the icon and the key at the two ends, or stacked at the left) the lower one. It never grows into free space. The column keeps its 72-120 font px range.
- `art/instruction-layout.ts`: `instructionStyle(layout)` is `compact` on the big screen's strip and on every big-screen region of a phone, else `full`. `planInstruction(region, sentence, cssPerArt, icon, { style, readKey })`: compact tries only the body at `baseFontScale` with a 1x icon; full keeps the roles of Requirement 37. Rows put the key at the right end or, where the strip says so (or, for a full plaque, where the ends leave too little room), under the icon at the left, the icon centred on a plate as wide as the key; columns put the icon and the key side by side over the text. A compact column is only as tall as what it holds, in the middle of its region. The plan returns `readKey`.

### Reading the instructions aloud (Requirement 44)

- `read-aloud.ts`: pure `voiceSpeaks`, `chooseVoice(voices, lang)` (local voices only; the default, then `en-GB`, `en-US` or `pl-PL`, then the browser's order), `readAloudText(sentence, say, lang)` (`read.say`: "Say: {what}!"), `speechVolume(volume)` (`min(1, volume / 50)`), `readAloudState(hasVoice, speaking, volume)` (`ready`, `speaking`, `noVoice`, `soundOff`; `READ_ALOUD_LABEL` gives each its i18n key). `createReadAloud(deps)` wraps a speech-synthesis-like object (boot passes `window.speechSynthesis` and `SpeechSynthesisUtterance`): `speak` cancels what was read, sets the voice, its language, the volume and `READ_ALOUD_RATE` (0.9), keeps the utterance referenced, reports speaking from the click (`onSpeakingChange(true)`) to its end or error event (`false`), calls `onSpeakingTick` every `SPEECH_MUTE_TICK_MS` (200), and takes a synthesizer idle for `SPEECH_IDLE_END_MS` (1000) after the first word as finished; late events of a replaced utterance change nothing.
- `cartridge.ts`: `GameLogic.sayPrompt?(state)`; Music Box and Pumpkin Catch give `promptLetter`, Magic Pot the wish's word until the last brew, Ghost Glide the coming lantern's letter (all only with `promptLetters`). `console-controller.ts`: `sayPrompt` (the running game's, else '').
- `art/read-key.ts`: `SPEAKER_GLYPH` and `SPEAKER_OFF_GLYPH` (11 x 9, one colour) and `glyphScale`. `console-scene.ts`: `drawReadKey` on the plaque (a lavender key cap, gold while reading, the crossed speaker in plum when unavailable; high contrast white on black, black on yellow), a DOM button `read` named by `READ_ALOUD_LABEL`; `setReadAloud(state)`, `onReadAloud`.
- `boot.ts`: one reader for the page; `syncReadAloud` pushes the state on a voice list change, a language or volume change and a speaking change. The key reads (`tutorialText` plus the controller's `sayPrompt`), stops, or shows the note (`showNotice(key, 5000)`). While speaking with the voice as the signal, `ctl.mute(now, now + SPEECH_MUTE_AHEAD_MS)` is renewed on every tick and `ctl.mute(now, now + OWN_SOUND_MARGIN_MS)` follows the end: the engine mute (not the raised gate) because speech is louder than the soft game sounds and may not pass through the microphone's echo cancellation. Reading stops when the screen leaves `playing`, on a language change and on destroy.

### The parent link as a QR code (Requirement 45)

- `qr-code.ts` (pure, no dependency): `utf8Bytes`, the level-M tables (`ECC_PER_BLOCK_M`, `BLOCKS_M`), `rawDataModules`, `dataCodewords`, `byteCapacity`, `gfMultiply`, `rsGenerator`, `rsRemainder`, `formatBits`, `versionBits`, `alignmentPositions`, `maskFlips`, `interleavedCodewords`, `penaltyScore` (runs, 2 x 2 blocks, finder-like patterns, dark share) and `encodeQr(text, { mask?, minVersion? })` (the smallest version that holds the bytes; null over 2331 bytes); `qrPath(code)` gives one SVG rectangle per run of dark modules, offset by `QR_QUIET_ZONE` (4).
- `panel-link-view.ts`: a row with the QR (an SVG, `shape-rendering: crispEdges`, `fill: var(--sk-ink)` on `var(--sk-cream)`, a 2-px edge, `qrModuleCss(size)` whole CSS px per module, 4 to 8, about `QR_TARGET_CSS` 240) and, beside it, the copy button over a hint (`link.qr.hint`); the field and the message below. It is redrawn only when the link changes.

### Property 40: The strip under the TV is compact

*For any* supported window whose big screen puts the instructions under the TV, the strip is at most half the TV picture tall and holds at most four lines of body text at the base scale.

**Validates: Requirements 43.1, 43.2** (tests/property/instruction-layout.property.test.ts)

Unit tests: `tests/unit/read-aloud.test.ts` (the voice choice, the text, the volume and state, the reader with a fake synthesizer: start, tick, end, stop, late events, the idle safety net, no voice, no synthesizer), `tests/unit/say-prompt.test.ts`, `tests/unit/qr-code.test.ts` (the ISO/IEC 18004 "01234567" and "HELLO WORLD" error correction, the format and version bits, the alignment centres and byte capacities from the standard's tables, two whole symbols from an independent encoder, the version choice, UTF-8), `tests/unit/panel-link.test.ts` (module size).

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

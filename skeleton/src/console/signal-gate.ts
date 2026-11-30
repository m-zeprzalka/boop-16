// Signal gate: keeps the therapist panel's signal events away from the game path.
// Pure routing glue (no Phaser, no DOM). Requirements 1.4, 1.5, 2.1-2.3, 2.5, 2.7, 2.8, 10.10.
//
// Wiring contract for the caller (the console controller):
// - Events from the engine go through `gateSignalEvents` with `acceptsGameSignals`-derived `panelOpen`
//   (`panelOpen = !acceptsGameSignals(panelState)`). Only `gameEvents` reach Scanner, Shell_Flow,
//   Game_Logic and Session_Tracker. `testAreaEvents` feed the panel's Test_Area.
// - While the panel is open the caller must not advance game time (no elapsed time to Game_Logic or
//   Session_Tracker); `gameEvents` is always empty then.
// - On every panel open/close transition the caller calls `gatePanelChange` once.
// - Order at an open instant T: first `engine.advanceTo(T)` routed through `gateSignalEvents` while still
//   closed, then `gatePanelChange(open, T)`, then `engine.setRaw(false, T)`. A press or hold that falls due
//   exactly at T is therefore delivered (and counted by the session) before the forced `release` stamped T.
//   Nothing is delivered after T until the panel closes.
// - Raw on/off changes pass through `gateRaw` before reaching the game-path engine, so a signal that
//   was on when the panel closed counts as off until the next change to on.

import type { SignalEvent } from '../engine/signal-engine';

export interface SignalGateState {
  /** The panel was open at the last `gatePanelChange`. */
  readonly open: boolean;
  /** The game path has seen a press without a following release. */
  readonly pressOn: boolean;
  /** Last raw level seen by `gateRaw`. */
  readonly rawOn: boolean;
  /** Raw was on when the panel closed: treat it as off until it goes off and on again. */
  readonly suppressRaw: boolean;
}

export interface SignalGateResult {
  readonly state: SignalGateState;
  /** Events the game path may see (empty while the panel is open). */
  readonly gameEvents: readonly SignalEvent[];
  /** Events for the Test_Area feed (all events while the panel is open, none otherwise). */
  readonly testAreaEvents: readonly SignalEvent[];
}

export interface RawGateResult {
  readonly state: SignalGateState;
  /** The raw level the game-path engine should see. */
  readonly on: boolean;
}

export function createSignalGate(): SignalGateState {
  return { open: false, pressOn: false, rawOn: false, suppressRaw: false };
}

/**
 * Route engine events. While the panel is open they go only to the Test_Area;
 * while it is closed they go only to the game path, and press/release are tracked.
 */
export function gateSignalEvents(
  state: SignalGateState,
  events: readonly SignalEvent[],
  panelOpen: boolean,
): SignalGateResult {
  if (panelOpen) return { state, gameEvents: [], testAreaEvents: events };
  let pressOn = state.pressOn;
  for (const e of events) {
    if (e.type === 'press') pressOn = true;
    else if (e.type === 'release') pressOn = false;
  }
  const next = pressOn === state.pressOn ? state : { ...state, pressOn };
  return { state: next, gameEvents: events, testAreaEvents: [] };
}

/**
 * Call once per panel open/close transition.
 * Opening while a press is on emits exactly one synthetic `release` to the game path.
 * Closing while the raw signal is on makes the game path treat raw as off until the next change to on.
 */
export function gatePanelChange(state: SignalGateState, panelOpen: boolean, timestamp: number): SignalGateResult {
  if (panelOpen === state.open) return { state, gameEvents: [], testAreaEvents: [] };
  if (panelOpen) {
    const gameEvents: readonly SignalEvent[] = state.pressOn ? [{ type: 'release', timestamp }] : [];
    return {
      state: { ...state, open: true, pressOn: false, suppressRaw: false },
      gameEvents,
      testAreaEvents: [],
    };
  }
  return {
    state: { ...state, open: false, suppressRaw: state.rawOn },
    gameEvents: [],
    testAreaEvents: [],
  };
}

/** Filter a raw on/off change for the game-path engine. */
export function gateRaw(state: SignalGateState, on: boolean, panelOpen: boolean): RawGateResult {
  if (panelOpen) return { state: { ...state, rawOn: on }, on: false };
  if (state.suppressRaw) {
    return on
      ? { state: { ...state, rawOn: true }, on: false }
      : { state: { ...state, rawOn: false, suppressRaw: false }, on: false };
  }
  return { state: { ...state, rawOn: on }, on };
}

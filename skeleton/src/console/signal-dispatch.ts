// Dispatch: routes Signal_Events to the target that is active for the current screen.
// Pure routing glue (no Phaser, no DOM, no game rules).

import type { SignalEvent } from '../engine/signal-engine';
import type { ShellScreen } from './shell-flow';

export interface DispatchTargets<GameState = unknown> {
  /** Shelf scanner in Home, completion-choice scanner while Playing. `active` is true when the latter is shown. */
  readonly scanner: { active: boolean; onPress(): void };
  /** Only meaningful while Inserting: a press skips the Transition. */
  readonly shellFlow: { onPress(): void };
  readonly gameLogic: { active: boolean; onEvents(events: readonly SignalEvent[]): void };
  /** Type anchor so callers can carry their game state type; never read. */
  readonly _gameState?: GameState;
}

/**
 * Routing rule (Requirements 5.5, 7.12, 10.2, 15.6, 15.10):
 * - home: presses go only to the scanner.
 * - inserting: a press goes only to shellFlow.
 * - playing, completion choice active: presses go only to the scanner.
 * - playing otherwise: all events go to gameLogic (when active).
 * - summary: nothing.
 */
export function dispatchSignalEvents<GameState = unknown>(
  events: readonly SignalEvent[],
  targets: DispatchTargets<GameState>,
  screen: ShellScreen,
): void {
  switch (screen) {
    case 'home':
      for (const e of events) if (e.type === 'press') targets.scanner.onPress();
      return;
    case 'inserting':
      for (const e of events) if (e.type === 'press') targets.shellFlow.onPress();
      return;
    case 'playing':
      if (targets.scanner.active) {
        for (const e of events) if (e.type === 'press') targets.scanner.onPress();
      } else if (targets.gameLogic.active && events.length > 0) {
        targets.gameLogic.onEvents(events);
      }
      return;
    case 'summary':
      return;
  }
}

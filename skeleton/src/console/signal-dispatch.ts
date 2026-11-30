// Dispatch: routes Signal_Events to the target that is active for the current screen.
// Pure routing glue (no Phaser, no DOM, no game rules).

import type { SignalEvent } from '../engine/signal-engine';
import type { ShellScreen } from './shell-flow';

export interface DispatchTargets<GameState = unknown> {
  /**
   * The menu on screen: the games (Home), the ways to play (choosing), the completion
   * choice (Playing, once the game is complete) and the summary's buttons.
   * `active` is true while a menu takes signals: with one-switch scanning on, and for
   * the completion choice only once it is shown. With scanning off no menu takes a
   * signal: only a click, a tap or the keyboard chooses there.
   */
  readonly scanner: { active: boolean; onPress(): void };
  /** Only meaningful while Inserting: a press skips the Transition. */
  readonly shellFlow: { onPress(): void };
  readonly gameLogic: { active: boolean; onEvents(events: readonly SignalEvent[]): void };
  /** True while the completion choice is shown (Playing, the game complete). */
  readonly completionShown?: boolean;
  /** Type anchor so callers can carry their game state type; never read. */
  readonly _gameState?: GameState;
}

/**
 * Routing rule (Requirements 5.5, 7.12, 10.2, 15.6, 15.10, 29):
 * - home, choosing, summary: presses go only to the menu scanner, and only while it is active.
 * - inserting: a press goes only to shellFlow (it skips the insert).
 * - playing, completion choice shown: presses go only to the menu scanner (when active).
 * - playing otherwise: all events go to gameLogic (when active).
 */
export function dispatchSignalEvents<GameState = unknown>(
  events: readonly SignalEvent[],
  targets: DispatchTargets<GameState>,
  screen: ShellScreen,
): void {
  const toMenu = (): void => {
    if (!targets.scanner.active) return;
    for (const e of events) if (e.type === 'press') targets.scanner.onPress();
  };
  switch (screen) {
    case 'home':
    case 'choosing':
    case 'summary':
      toMenu();
      return;
    case 'inserting':
      for (const e of events) if (e.type === 'press') targets.shellFlow.onPress();
      return;
    case 'playing':
      if (targets.completionShown ?? targets.scanner.active) {
        toMenu();
      } else if (targets.gameLogic.active && events.length > 0) {
        targets.gameLogic.onEvents(events);
      }
      return;
  }
}

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import {
  advanceScanner,
  createScanner,
  pickedIndex,
  type ScannerState,
} from '../../skeleton/src/console/scanner';
import {
  createShellFlow,
  reduceShellFlow,
  type ShellEvent,
  type ShellState,
} from '../../skeleton/src/console/shell-flow';
import { dispatchSignalEvents } from '../../skeleton/src/console/signal-dispatch';
import {
  createSessionTracker,
  updateSessionTracker,
  type SessionTrackerState,
} from '../../skeleton/src/session/session-tracker';
import { logic as placeholder, type PlaceholderState } from '../helpers/placeholder-logic';

const CARTRIDGES = ['a', 'b', 'c', 'd'];
const PLAY_AGAIN = 0;
const BACK_TO_GAMES = 1;
/** The ways to play on "How do you want to play?" (tapping first, preselected). */
const CONTROLS = ['press', 'sound'];
const TAP_MS = 40;

/** Runs the whole console flow with a fake clock. Only on/off taps drive it. */
function runFlow(cfg: {
  target: number;
  scanIntervalMs: number;
  acceptanceDelayMs: number;
  ignoreRepeatMs: number;
  holdThresholdMs: number;
  shelfSize: number;
  wantedIndex: number;
  wantedControl: number;
  playAgainFirst: boolean;
}) {
  const engine = new SignalEngine({
    acceptanceDelayMs: cfg.acceptanceDelayMs,
    ignoreRepeatMs: cfg.ignoreRepeatMs,
    holdThresholdMs: cfg.holdThresholdMs,
  });
  const settings = {
    repetitionTarget: cfg.target,
    acceptanceDelayMs: cfg.acceptanceDelayMs,
    ignoreRepeatMs: cfg.ignoreRepeatMs,
    holdThresholdMs: cfg.holdThresholdMs,
    language: 'en' as const,
    stepReveal: 'none' as const,
  };

  let flow: ShellState = createShellFlow();
  let scanner: ScannerState = createScanner();
  let scannerTime = 0;
  let scannerSize = cfg.shelfSize;
  let game: PlaceholderState | null = null;
  let tracker: SessionTrackerState = createSessionTracker();
  let now = 0;
  let lastPress: number | null = null;
  let pressesConsumedByGame = 0;
  let completedRuns = 0;
  let choiceScannerOn = false;
  let controlScannerOn = false;
  const screens: string[] = [];
  let pickedId: string | null = null;
  let pickedControl: string | null = null;
  let pendingChoice: number | null = null;
  let finalSummaryReps = -1;

  const apply = (e: ShellEvent) => {
    flow = reduceShellFlow(flow, e);
    if (screens[screens.length - 1] !== flow.screen) screens.push(flow.screen);
  };
  screens.push(flow.screen);

  const dispatch = (events: readonly SignalEvent[], at: number) => {
    if (events.length === 0) return;
    const complete = game !== null && placeholder.isComplete(game);
    dispatchSignalEvents(
      events,
      {
        // One-switch scanning on: every menu takes the signal (the games, the ways to play, the completion choice).
        scanner: {
          active: flow.screen === 'home' || flow.screen === 'choosing' || (flow.screen === 'playing' && complete),
          onPress: () => {
            if (flow.screen === 'home') {
              const i = pickedIndex(scanner, scannerSize);
              if (i !== null) {
                pickedId = CARTRIDGES[i]!;
                apply({ type: 'pick', cartridgeId: pickedId });
              }
            } else if (flow.screen === 'choosing') {
              pickedControl = CONTROLS[pickedIndex(scanner, scannerSize) ?? 0]!;
              apply({ type: 'controlChosen' });
            } else {
              pendingChoice = pickedIndex(scanner, scannerSize);
            }
          },
        },
        completionShown: flow.screen === 'playing' && complete,
        shellFlow: { onPress: () => apply({ type: 'acceptedPress' }) },
        gameLogic: {
          active: game !== null && !complete,
          onEvents: (evs) => {
            const before = game!;
            game = placeholder.update(game!, evs, 0);
            pressesConsumedByGame += game.step - before.step;
            tracker = updateSessionTracker(tracker, evs, 0);
          },
        },
      },
      flow.screen,
    );
    void at;

    // Console-side reactions after dispatch (what the console frame loop does).
    if (flow.screen === 'choosing' && !controlScannerOn) {
      controlScannerOn = true;
      scanner = createScanner(); // starts on the way played last: tapping
      scannerTime = at;
      scannerSize = CONTROLS.length;
    }
    if (flow.screen === 'playing' && game === null) {
      game = placeholder.create(settings);
      tracker = createSessionTracker();
    }
    if (flow.screen === 'playing' && game !== null && pendingChoice !== null) {
      const choice = pendingChoice;
      pendingChoice = null;
      if (choice === PLAY_AGAIN) {
        game = placeholder.create(settings);
        tracker = createSessionTracker();
        scannerSize = 2;
        choiceScannerOn = false;
      } else {
        apply({ type: 'backToGames' });
      }
    }
    if (flow.screen === 'playing' && game !== null && placeholder.isComplete(game) && !choiceScannerOn) {
      choiceScannerOn = true;
      completedRuns += 1;
      scanner = createScanner();
      scannerTime = at;
      scannerSize = 2;
    }
  };

  /**
   * One tap: on, wait for the press to be accepted, off. The tap is delayed by whole scan
   * intervals until the scanner (if one is active) highlights `wantedScan`.
   */
  const tap = (wantedScan: number | null) => {
    const delay = cfg.acceptanceDelayMs;
    let start = Math.max(now, lastPress === null ? 0 : lastPress + cfg.ignoreRepeatMs - delay);
    const scanning =
      flow.screen === 'home' ||
      flow.screen === 'choosing' ||
      (flow.screen === 'playing' && game !== null && placeholder.isComplete(game));
    if (scanning && wantedScan !== null) {
      for (let k = 0; k < scannerSize + 1; k++) {
        const s = advanceScanner(scanner, start + delay - scannerTime, scannerSize, cfg.scanIntervalMs);
        if (s.index === wantedScan) break;
        start += cfg.scanIntervalMs;
      }
    }
    if (scanning) {
      scanner = advanceScanner(scanner, start + delay - scannerTime, scannerSize, cfg.scanIntervalMs);
      scannerTime = start + delay;
    }
    const pressAt = start + delay;
    const downEvents = engine.setRaw(true, start);
    dispatch(downEvents, start);
    dispatch(engine.advanceTo(pressAt), pressAt);
    const upAt = pressAt + TAP_MS;
    dispatch(engine.advanceTo(upAt), upAt);
    dispatch(engine.setRaw(false, upAt), upAt);
    if (engine.pressCount > 0) lastPress = lastPress === null ? pressAt : Math.max(lastPress, pressAt);
    now = upAt + 1;
  };

  // Home: pick the wanted cartridge with one press.
  tap(cfg.wantedIndex);
  // Inserting: any press skips.
  tap(null);
  // How do you want to play?: the wanted way with one press.
  tap(cfg.wantedControl);
  // Playing: one press per repetition until complete.
  let guard = 0;
  while (!(game !== null && placeholder.isComplete(game)) && guard++ < 1000) tap(null);
  // Completion choice, optionally "play again" once.
  if (cfg.playAgainFirst) {
    tap(PLAY_AGAIN);
    guard = 0;
    while (!(game !== null && placeholder.isComplete(game)) && guard++ < 1000) tap(null);
  }
  finalSummaryReps = tracker.summary.repetitions;
  // "Back to the games" on the completion choice: Home again.
  tap(BACK_TO_GAMES);

  return { flow, screens, pickedId, pickedControl, pressesConsumedByGame, completedRuns, finalSummaryReps };
}

describe('Console flow property', () => {
  // Feature: console-shell, Property 12: One signal completes the whole console flow
  // **Validates: Requirements 10.5, 17.7**
  it('one signal picks a game and a way to play, plays to completion and returns to Home for any settings in range', () => {
    fc.assert(
      fc.property(
        fc.record({
          target: fc.integer({ min: 1, max: 100 }),
          scanIntervalMs: fc.integer({ min: 500, max: 5000 }),
          acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
          ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
          holdThresholdMs: fc.integer({ min: 300, max: 5000 }),
          shelfSize: fc.integer({ min: 1, max: CARTRIDGES.length }),
          wantedIndex: fc.integer({ min: 0, max: CARTRIDGES.length - 1 }),
          wantedControl: fc.integer({ min: 0, max: CONTROLS.length - 1 }),
          playAgainFirst: fc.boolean(),
        }),
        (cfg) => {
          const wanted = cfg.wantedIndex % cfg.shelfSize;
          const r = runFlow({ ...cfg, wantedIndex: wanted });
          expect(r.screens).toEqual(['home', 'inserting', 'choosing', 'playing', 'home']);
          expect(r.flow).toEqual({ screen: 'home', cartridgeId: null });
          expect(r.pickedId).toBe(CARTRIDGES[wanted]);
          expect(r.pickedControl).toBe(CONTROLS[cfg.wantedControl]);
          // Accepted presses consumed by the placeholder equal the target per completed run.
          expect(r.completedRuns).toBe(cfg.playAgainFirst ? 2 : 1);
          expect(r.pressesConsumedByGame).toBe(cfg.target * r.completedRuns);
          expect(r.finalSummaryReps).toBe(cfg.target);
        },
      ),
      { numRuns: 100 },
    );
  });
});

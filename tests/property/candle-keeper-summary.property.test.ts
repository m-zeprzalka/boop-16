// CANDLE KEEPER summary counting: a whole run through the real ConsoleController and the real
// SignalEngine with a fake clock, and the monotonic progress of the logic. No Phaser is imported.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CELEBRATION_MS, FLOAT_MS, logic, type CandleKeeperState } from '../../apps/candle-keeper/logic';
import { logic as ghostHopLogic, type GhostHopState } from '../../apps/ghost-hop/logic';
import { logic as placeholderLogic, type PlaceholderState } from '../helpers/placeholder-logic';
import type { GameLogic } from '../../skeleton/src/cartridge';
import {
  createConsoleController,
  type ControllerView,
  type LoadedCartridge,
} from '../../skeleton/src/console/console-controller';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';
import { SignalEngine, type FilterSettings, type SignalEvent } from '../../skeleton/src/engine';
import type { SessionSummary } from '../../skeleton/src/session/session-tracker';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';
import {
  NUM_RUNS,
  elapsedArb,
  filtersArb,
  rawStepArb,
  reachableStateArb,
  runStates,
  settingsArb,
  stepsArb,
  targetArb,
} from '../helpers/candle-keeper-arbs';

const manifest = validateManifest(
  JSON.parse(readFileSync(resolve(__dirname, '../../apps/candle-keeper/cartridge.json'), 'utf8')),
);
if (!manifest.ok) throw new Error('apps/candle-keeper/cartridge.json is not a valid manifest');
const ENTRY = { folder: 'candle-keeper', manifest: manifest.manifest };

/** Longest frame of the fake clock while the test waits. */
const FRAME_MS = 50;

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/**
 * The real logic, counting the `hold` events the console hands it while the receiving state is not
 * complete. Only calls on the console's current state count, so the controller's own replays (for
 * the tracker) are not counted twice.
 */
function countingLogic(): { readonly logic: GameLogic<CandleKeeperState>; readonly holds: () => number } {
  let current: CandleKeeperState | null = null;
  let holds = 0;
  const counting: GameLogic<CandleKeeperState> = {
    ...logic,
    create(settings) {
      current = logic.create(settings);
      holds = 0;
      return current;
    },
    update(state, events, elapsedMs) {
      const next = logic.update(state, events, elapsedMs);
      if (state === current) {
        events.forEach((e, i) => {
          if (e.type === 'hold' && !logic.isComplete(logic.update(state, events.slice(0, i), 0))) holds += 1;
        });
        current = next;
      }
      return next;
    },
  };
  return { logic: counting, holds: () => holds };
}

describe('Candle Keeper summary', () => {
  // Feature: candle-keeper, Property 2: Summary repetitions equal the lit count and progress never goes down
  // **Validates: Requirements 11.5, 11.6, 21.9, 21.10**
  it('the summary repetition count equals the lit count and the holds received, and progress never goes down', async () => {
    // A console run: random raw timeline, then clean holds, then wait for the ending or eject.
    await fc.assert(
      fc.asyncProperty(
        filtersArb,
        targetArb,
        fc.array(rawStepArb, { maxLength: 60 }), // random raw timeline
        fc.integer({ min: 0, max: 8 }), // clean holds after it (may finish the run and press during the celebration)
        fc.boolean(), // wait for the celebration to end, or eject at once
        async (filters, target, timeline, cleanHolds, waitForEnd) => {
          const seen: {
            completion: SessionSummary | null;
            ejected: { summary: SessionSummary; targetReached: boolean | undefined } | null;
          } = { completion: null, ejected: null };
          const view: ControllerView = {
            setShellState: () => undefined,
            setHighlightIndex: () => undefined,
            setSummary: (summary, targetReached) => {
              if (summary !== null) seen.ejected = { summary, targetReached };
            },
            setCompletion: (c) => {
              if (c !== null) seen.completion = c.summary;
            },
            setPanelOpen: () => undefined,
            skipTransition: () => undefined,
          };
          const counted = countingLogic();
          let getState: () => unknown = () => null;
          const ctl = createConsoleController({
            shelf: [ENTRY],
            settings: { ...DEFAULT_CONSOLE_SETTINGS, ...filters, repetitionTarget: target },
            view,
            engine: new SignalEngine(filters),
            loadCartridge: async () => ({ logic: counted.logic as GameLogic<unknown>, scene: class {} }) as LoadedCartridge,
            mountGame: (_loaded, read) => {
              getState = read;
            },
            unmountGame: () => undefined,
            warn: () => undefined,
          });

          ctl.start('candle-keeper');
          await flush();
          ctl.transitionEnded();
          ctl.chooseControl('press');
          expect(ctl.shell.screen).toBe('playing');

          let t = 0;
          let lastFrame = 0;
          let lastLit = 0;
          // Once the completion view shows, the run is over: a further press would pick a choice.
          const over = (): boolean => ctl.completionActive;
          const frame = (): void => {
            ctl.frame(t - lastFrame, t);
            lastFrame = t;
            const lit = (getState() as CandleKeeperState).litCount;
            expect(lit).toBeGreaterThanOrEqual(lastLit);
            lastLit = lit;
          };
          /** Frames of at most FRAME_MS until `until`. */
          const runTo = (until: number): void => {
            while (!over() && t < until) {
              t = Math.min(until, t + FRAME_MS);
              frame();
            }
          };
          const raw = (on: boolean): void => {
            if (!over()) ctl.onRaw(t, on);
          };

          // 1. A random raw timeline; several raw changes may reach the controller in one frame.
          for (const step of timeline) {
            if (over()) break;
            t += step.dt;
            raw(step.on);
            if (step.frame) frame();
          }
          // 2. Clean holds: off first, then on past the ignore-repeat window, held past the acceptance
          //    delay plus the hold threshold, off.
          raw(false);
          runTo(t + 1);
          for (let i = 0; i < cleanHolds && !over(); i++) {
            runTo(t + filters.ignoreRepeatMs + 1);
            raw(true);
            runTo(t + filters.acceptanceDelayMs + filters.holdThresholdMs + 1);
            raw(false);
            runTo(t + 1);
          }
          // 3. Let the celebration end with no signal, or eject now.
          if (waitForEnd) runTo(t + FLOAT_MS + CELEBRATION_MS + 200);

          const final = getState() as CandleKeeperState;
          expect(final.litCount).toBe(counted.holds());
          expect(logic.repetitions!(final)).toBe(final.litCount);
          if (ctl.completionActive) {
            expect(final.litCount).toBe(final.lanternCount);
            expect(seen.completion?.repetitions).toBe(final.litCount);
            expect(ctl.gameSummary.repetitions).toBe(final.litCount);
          } else {
            ctl.eject();
            expect(seen.ejected?.summary.repetitions).toBe(final.litCount);
            expect(seen.ejected?.targetReached).toBe(logic.isComplete(final));
          }
        },
      ),
      NUM_RUNS,
    );

    // The logic alone: for all events and elapsed times, the monotonic values never go down.
    fc.assert(
      fc.property(settingsArb(), stepsArb(60), (settings, steps) => {
        const states = runStates(settings, steps);
        states.forEach((s, i) => {
          const progress = logic.progress(s);
          expect(progress).toBe(s.litCount / s.lanternCount);
          expect(progress).toBeGreaterThanOrEqual(0);
          expect(progress).toBeLessThanOrEqual(1);
          expect(logic.repetitions!(s)).toBe(s.litCount);
          if (i === 0) return;
          const p = states[i - 1]!;
          // The lit set is Lanterns 1..litCount, so it only grows when the count does.
          expect(s.litCount).toBeGreaterThanOrEqual(p.litCount);
          expect(progress).toBeGreaterThanOrEqual(logic.progress(p));
          expect(logic.repetitions!(s)).toBeGreaterThanOrEqual(logic.repetitions!(p));
          if (logic.isComplete(p)) expect(logic.isComplete(s)).toBe(true);
          if (p.finaleStarted) expect(s.finaleStarted).toBe(true);
          if (p.readyForSummary) expect(s.readyForSummary).toBe(true);
        });
      }),
      NUM_RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Properties 20 and 21: the tracker's active time and longest hold, and the direct press.
// ---------------------------------------------------------------------------

function entryOf(folder: string): typeof ENTRY {
  const result = validateManifest(JSON.parse(readFileSync(resolve(__dirname, `../../apps/${folder}/cartridge.json`), 'utf8')));
  if (!result.ok) throw new Error(`apps/${folder}/cartridge.json is not a valid manifest`);
  return { folder, manifest: result.manifest };
}
const GHOST_HOP_ENTRY = entryOf('ghost-hop');
const MUSIC_BOX_ENTRY = entryOf('music-box');

/** What the game received in a console run: the presses received while not complete and the longest such press to its release. */
interface Received {
  readonly accepted: number;
  readonly longestHoldMs: number;
  /** Every event batch the console handed the game (frames with no event give an empty batch). */
  readonly batches: readonly (readonly SignalEvent[])[];
}

/**
 * The given logic, recording what the console hands it. As in `countingLogic`, only calls on the
 * console's current state count, so the controller's own replays (for the tracker) are skipped.
 */
function recordingLogic<S>(base: GameLogic<S>): { readonly logic: GameLogic<S>; readonly received: () => Received } {
  let current: { readonly state: S } | null = null;
  let accepted = 0;
  let longestHoldMs = 0;
  let open: number | null = null;
  let batches: (readonly SignalEvent[])[] = [];
  const recording: GameLogic<S> = {
    ...base,
    create(settings) {
      const state = base.create(settings);
      current = { state };
      accepted = 0;
      longestHoldMs = 0;
      open = null;
      batches = [];
      return state;
    },
    update(state, events, elapsedMs) {
      const next = base.update(state, events, elapsedMs);
      if (current !== null && state === current.state) {
        batches.push(events);
        events.forEach((e, i) => {
          const complete = base.isComplete(base.update(state, events.slice(0, i), 0));
          if (e.type === 'press' && !complete) {
            accepted += 1;
            open = e.timestamp;
          } else if (e.type === 'release' && open !== null) {
            longestHoldMs = Math.max(longestHoldMs, e.timestamp - open);
            open = null;
          }
        });
        current = { state: next };
      }
      return next;
    },
  };
  return { logic: recording, received: () => ({ accepted, longestHoldMs, batches }) };
}

/** The same logic with no `repetitions`: the console then shows the Session_Tracker's summary as it is. */
function withoutRepetitions<S>(base: GameLogic<S>): GameLogic<S> {
  const copy: GameLogic<S> = { ...base };
  delete copy.repetitions;
  return copy;
}

type RawStep = { readonly dt: number; readonly on: boolean; readonly frame: boolean };

interface ConsoleRun {
  /** `gameSummary` at the end of the run, before the eject. */
  readonly summary: SessionSummary;
  /** The summary the eject showed. */
  readonly ejected: SessionSummary | null;
  readonly state: unknown;
}

/**
 * One console run with a fake clock, as in Property 2: a random raw timeline, then clean holds,
 * then the celebration's end (or none), then EJECT.
 */
async function consoleRun(
  gameLogic: GameLogic<unknown>,
  entry: typeof ENTRY,
  filters: FilterSettings,
  target: number,
  timeline: readonly RawStep[],
  cleanHolds: number,
  waitForEnd: boolean,
): Promise<ConsoleRun> {
  const seen: { ejected: SessionSummary | null } = { ejected: null };
  const view: ControllerView = {
    setShellState: () => undefined,
    setHighlightIndex: () => undefined,
    setSummary: (summary) => {
      if (summary !== null) seen.ejected = summary;
    },
    setCompletion: () => undefined,
    setPanelOpen: () => undefined,
    skipTransition: () => undefined,
  };
  let getState: () => unknown = () => null;
  const ctl = createConsoleController({
    shelf: [entry],
    settings: { ...DEFAULT_CONSOLE_SETTINGS, ...filters, repetitionTarget: target },
    view,
    engine: new SignalEngine(filters),
    loadCartridge: async () => ({ logic: gameLogic, scene: class {} }) as LoadedCartridge,
    mountGame: (_loaded, read) => {
      getState = read;
    },
    unmountGame: () => undefined,
    warn: () => undefined,
  });
  ctl.start(entry.manifest.id);
  await flush();
  ctl.transitionEnded();
  ctl.chooseControl('press');
  expect(ctl.shell.screen).toBe('playing');

  let t = 0;
  let lastFrame = 0;
  const over = (): boolean => ctl.completionActive;
  const frame = (): void => {
    ctl.frame(t - lastFrame, t);
    lastFrame = t;
  };
  const runTo = (until: number): void => {
    while (!over() && t < until) {
      t = Math.min(until, t + FRAME_MS);
      frame();
    }
  };
  const raw = (on: boolean): void => {
    if (!over()) ctl.onRaw(t, on);
  };
  for (const step of timeline) {
    if (over()) break;
    t += step.dt;
    raw(step.on);
    if (step.frame) frame();
  }
  raw(false);
  runTo(t + 1);
  for (let i = 0; i < cleanHolds && !over(); i++) {
    runTo(t + filters.ignoreRepeatMs + 1);
    raw(true);
    runTo(t + filters.acceptanceDelayMs + filters.holdThresholdMs + 1);
    raw(false);
    runTo(t + 1);
  }
  if (waitForEnd) runTo(t + FLOAT_MS + CELEBRATION_MS + 200);

  const summary = ctl.gameSummary;
  const state = getState();
  ctl.eject();
  return { summary, ejected: seen.ejected, state };
}

describe('Candle Keeper summary: tracker values and the direct press', () => {
  // Feature: candle-keeper, Property 20: Summary active time and longest hold come from the tracker
  // **Validates: Requirements 11.3, 11.4, 11.7**
  it('active time and longest hold are the tracker values, and a logic without repetitions keeps the accepted-press count', async () => {
    await fc.assert(
      fc.asyncProperty(
        filtersArb,
        targetArb,
        fc.array(rawStepArb, { maxLength: 60 }),
        fc.integer({ min: 0, max: 8 }),
        fc.boolean(),
        async (filters, target, timeline, cleanHolds, waitForEnd) => {
          const run = (gameLogic: GameLogic<unknown>, entry: typeof ENTRY): Promise<ConsoleRun> =>
            consoleRun(gameLogic, entry, filters, target, timeline, cleanHolds, waitForEnd);

          // Candle Keeper, and the same run with a logic that has no repetitions (the tracker's own summary).
          const ck = recordingLogic(logic);
          const withReps = await run(ck.logic as GameLogic<unknown>, ENTRY);
          const tracker = await run(withoutRepetitions(logic) as GameLogic<unknown>, ENTRY);
          const final = withReps.state as CandleKeeperState;
          expect(withReps.summary.repetitions).toBe(final.litCount);
          expect(withReps.summary.activeMs).toBe(tracker.summary.activeMs);
          expect(withReps.summary.longestHoldMs).toBe(tracker.summary.longestHoldMs);
          // The longest hold: the longest press received while not complete, to its release.
          expect(withReps.summary.longestHoldMs).toBe(ck.received().longestHoldMs);
          expect(tracker.summary.repetitions).toBe(ck.received().accepted);
          expect(withReps.ejected).toEqual(withReps.summary);

          // The placeholder fixture has no repetitions: the accepted-press count, as before.
          const placeholder = recordingLogic(placeholderLogic);
          const p = await run(placeholder.logic as GameLogic<unknown>, MUSIC_BOX_ENTRY);
          expect(p.summary.repetitions).toBe(placeholder.received().accepted);
          expect(p.summary.repetitions).toBe((p.state as PlaceholderState).step);
          expect(p.summary.longestHoldMs).toBe(placeholder.received().longestHoldMs);
          expect(p.ejected).toEqual(p.summary);
        },
      ),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 21: A direct press is a single tap
  // **Validates: Requirements 12.1, 12.2, 12.3**
  it('a direct press queues a press and a release at one timestamp, moves and counts as a press, and never leaves a press open', async () => {
    const timestampArb = fc.oneof(fc.integer({ min: 0, max: 10_000_000 }), fc.double({ min: 0, max: 10_000_000, noNaN: true }));
    const makeController = (gameLogic: GameLogic<unknown>, shelf: readonly (typeof ENTRY)[], target: number, highlights: (number | null)[] = []) => {
      let getState: () => unknown = () => null;
      const ctl = createConsoleController({
        shelf,
        // One-switch scanning on: part 2 picks a shelf cartridge with a signal.
        settings: { ...DEFAULT_CONSOLE_SETTINGS, repetitionTarget: target, scanning: true },
        view: {
          setShellState: () => undefined,
          setHighlightIndex: (index) => highlights.push(index),
          setSummary: () => undefined,
          setCompletion: () => undefined,
          setPanelOpen: () => undefined,
          skipTransition: () => undefined,
        },
        engine: new SignalEngine(DEFAULT_CONSOLE_SETTINGS),
        loadCartridge: async () => ({ logic: gameLogic, scene: class {} }) as LoadedCartridge,
        mountGame: (_loaded, read) => {
          getState = read;
        },
        unmountGame: () => undefined,
        warn: () => undefined,
      });
      return { ctl, state: () => getState() };
    };

    // 1. Ghost Hop and the Session_Tracker: the logic gets [press, release] at one timestamp, moves
    //    exactly as for the press alone, and the tracker counts one repetition (none once complete)
    //    with the longest hold and the active time unchanged, between real holds through the engine.
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 8 }),
        fc.array(
          fc.record({
            holdMs: fc.option(fc.integer({ min: 1, max: 3000 }), { nil: null }), // a real raw hold first
            waitMs: fc.integer({ min: 0, max: 1500 }),
            timestamp: timestampArb,
            deltaMs: fc.integer({ min: 0, max: 100 }),
          }),
          { minLength: 1, maxLength: 15 },
        ),
        async (target, taps) => {
          const gh = recordingLogic(ghostHopLogic);
          const { ctl, state } = makeController(gh.logic as GameLogic<unknown>, [GHOST_HOP_ENTRY], target);
          ctl.start(GHOST_HOP_ENTRY.manifest.id);
          await flush();
          ctl.transitionEnded();
          ctl.chooseControl('press');
          let now = 0;
          const frame = (deltaMs: number): void => {
            now += deltaMs;
            ctl.frame(deltaMs, now);
          };
          for (const tap of taps) {
            if (tap.holdMs !== null) {
              ctl.onRaw(now, true);
              for (let held = 0; held < tap.holdMs && !ctl.completionActive; held += FRAME_MS) frame(Math.min(FRAME_MS, tap.holdMs - held));
              ctl.onRaw(now, false);
            }
            frame(tap.waitMs);
            if (ctl.completionActive) break;

            const before = state() as GhostHopState;
            const summaryBefore = ctl.gameSummary;
            const batchCount = gh.received().batches.length;
            ctl.directPress(tap.timestamp);
            frame(tap.deltaMs);
            const press: SignalEvent = { type: 'press', timestamp: tap.timestamp };
            expect(gh.received().batches.slice(batchCount)).toEqual([[press, { type: 'release', timestamp: tap.timestamp }]]);
            expect(state()).toEqual(ghostHopLogic.update(before, [press], tap.deltaMs));
            expect(ctl.gameSummary).toMatchObject({
              repetitions: summaryBefore.repetitions + (ghostHopLogic.isComplete(before) ? 0 : 1),
              activeMs: summaryBefore.activeMs,
              longestHoldMs: summaryBefore.longestHoldMs,
            });
          }
        },
      ),
      NUM_RUNS,
    );

    // 2. The shelf Scanner: a direct press picks the same cartridge as a press from the engine.
    const shelf = [GHOST_HOP_ENTRY, ENTRY, MUSIC_BOX_ENTRY];
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 2500 }), { maxLength: 8 }),
        timestampArb,
        fc.integer({ min: 0, max: 100 }),
        (waits, timestamp, deltaMs) => {
          const highlights: (number | null)[] = [];
          const direct = makeController(placeholderLogic as GameLogic<unknown>, shelf, 3, highlights).ctl;
          const engine = makeController(placeholderLogic as GameLogic<unknown>, shelf, 3).ctl;
          direct.start();
          engine.start();
          let now = 0;
          for (const wait of waits) {
            now += wait;
            direct.frame(wait, now);
            engine.frame(wait, now);
          }
          now += deltaMs;
          direct.directPress(timestamp);
          direct.frame(deltaMs, now);
          engine.onRaw(now, true); // acceptance delay 0: the press alone
          engine.frame(deltaMs, now);
          const picked = highlights[highlights.length - 1];
          expect(direct.shell).toEqual({ screen: 'inserting', cartridgeId: shelf[picked ?? -1]?.manifest.id });
          expect(direct.shell).toEqual(engine.shell);
        },
      ),
      NUM_RUNS,
    );

    // 3. The Candle Keeper logic: a press and its same-timestamp release in one update leave no open
    //    press and the Lit_Count unchanged.
    fc.assert(
      fc.property(reachableStateArb(), timestampArb, elapsedArb, (state, timestamp, elapsedMs) => {
        const next = logic.update(
          state,
          [
            { type: 'press', timestamp },
            { type: 'release', timestamp },
          ],
          elapsedMs,
        );
        expect(next.openPress).toBeNull();
        expect(next.litCount).toBe(state.litCount);
      }),
      NUM_RUNS,
    );
  });
});

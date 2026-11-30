import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import type { GameLogic, GameSettings } from '../../skeleton/src/cartridge';
import { createSessionTracker, updateSessionTracker } from '../../skeleton/src/session/session-tracker';

// Invariants of the one-signal rules. Every game found in apps/*/logic.ts is driven only by
// SignalEngine events. No Phaser is imported.

const appsDir = resolve(__dirname, '../../apps');
const gameIds = readdirSync(appsDir, { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(resolve(appsDir, e.name, 'logic.ts')))
  .map((e) => e.name)
  .sort();

const loadLogic = async (id: string): Promise<GameLogic<unknown>> => {
  const mod = (await import(/* @vite-ignore */ `../../apps/${id}/logic.ts`)) as { logic: GameLogic<unknown> };
  return mod.logic;
};

const filtersArb = fc.record({
  acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
  ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
  holdThresholdMs: fc.integer({ min: 300, max: 5000 }),
});

const RUNS = { numRuns: 100 };

/** The shortest rest between an off and the next on, so a hold game sees a real pause. */
const MIN_OFF_GAP_MS = 500;

/**
 * Play time allowed per repetition: one signal in most games (at most about 10 s here); a timing game
 * may need three misses, one slowest 12-s lap of its target and one more signal (see every-cartridge).
 */
const PLAY_BOUND_MS_PER_REP = 65_000;

/**
 * The next on-period of a one-signal player: it starts at least the ignore-repeat window after the
 * previous press and at least MIN_OFF_GAP_MS + `extraGap` after the previous off, and it lasts longer
 * than the acceptance delay plus the hold threshold, so each on-period gives one press and one hold.
 * A press game reacts to the press; a hold game (Candle Keeper) to the hold.
 */
function nextOnPeriod(
  filters: { acceptanceDelayMs: number; ignoreRepeatMs: number; holdThresholdMs: number },
  lastPress: number,
  lastOff: number,
  extraGap: number,
  extraOn: number,
): { onAt: number; pressAt: number; offAt: number } {
  const onAt = Math.max(lastOff + MIN_OFF_GAP_MS + extraGap, lastPress + filters.ignoreRepeatMs);
  const pressAt = onAt + filters.acceptanceDelayMs;
  const offAt = pressAt + filters.holdThresholdMs + 1 + extraOn;
  return { onAt, pressAt, offAt };
}

describe('One-signal invariants', () => {
  it('finds at least three games in apps/', () => {
    expect(gameIds.length).toBeGreaterThanOrEqual(3);
  });

  for (const id of gameIds) {
    describe(id, () => {
      // Feature: console-shell, Property 5: every game completes with one signal (Req 13.6, 17.7)
      // **Validates: Requirements 17.7, 19.3**
      // Feature: candle-keeper: on-periods outlast the hold threshold so a hold game finishes too, and a
      // logic with `repetitions` counts the holds it received before completion (Req 11.1, 20.5).
      // Feature: pumpkin-catch: a timing game may need more than one press per repetition (a miss is a
      // try, with no penalty); it counts its catches, and its help makes the pumpkin wait on the trapdoor.
      // Every game with `repetitions` reaches exactly the target, and no more.
      it('completes with one signal for any filter settings and tracker count equals accepted presses', async () => {
        const logic = await loadLogic(id);
        fc.assert(
          fc.property(
            filtersArb,
            fc.integer({ min: 1, max: 30 }),
            fc.integer({ min: 0, max: 400 }),
            fc.integer({ min: 0, max: 1500 }),
            (filters, target, extraOn, extraGap) => {
              const settings: GameSettings = { ...filters, repetitionTarget: target, language: 'en', stepReveal: 'none' };
              const engine = new SignalEngine(filters);
              let game = logic.create(settings);
              let tracker = createSessionTracker();
              let lastProgress = logic.progress(game);
              let clock = 0;
              let pressEvents = 0;
              let pressesBeforeComplete = 0;
              let holdsBeforeComplete = 0;

              const feed = (events: SignalEvent[], dt: number) => {
                for (const e of events) if (e.type === 'press') pressEvents += 1;
                const wasComplete = logic.isComplete(game);
                game = logic.update(game, events, dt);
                tracker = updateSessionTracker(tracker, events, dt);
                if (!wasComplete) {
                  pressesBeforeComplete = pressEvents;
                  holdsBeforeComplete += events.filter((e) => e.type === 'hold').length;
                }
                const p = logic.progress(game);
                expect(p).toBeGreaterThanOrEqual(lastProgress);
                expect(p).toBeGreaterThanOrEqual(0);
                expect(p).toBeLessThanOrEqual(1);
                lastProgress = p;
              };

              let lastPress = -Infinity;
              let lastOff = -MIN_OFF_GAP_MS;
              let guard = 0;
              while (!logic.isComplete(game) && guard++ < 500) {
                const { onAt, pressAt, offAt } = nextOnPeriod(filters, lastPress, lastOff, extraGap, extraOn);
                feed(engine.advanceTo(onAt), onAt - clock);
                clock = onAt;
                feed(engine.setRaw(true, onAt), 0);
                feed(engine.advanceTo(pressAt), pressAt - clock);
                clock = pressAt;
                feed(engine.advanceTo(offAt), offAt - clock);
                clock = offAt;
                feed(engine.setRaw(false, offAt), 0);
                lastPress = pressAt;
                lastOff = offAt;
              }

              expect(logic.isComplete(game)).toBe(true);
              expect(logic.progress(game)).toBe(1);
              // Summary repetitions equal the accepted signals.
              expect(tracker.summary.repetitions).toBe(pressEvents);
              expect(tracker.summary.repetitions).toBe(engine.pressCount);
              expect(pressEvents).toBeGreaterThanOrEqual(pressesBeforeComplete);
              // A game's own count (holds in a hold game, catches in a timing game) is exactly the target,
              // and a hold game never counts more than the holds it received.
              if (logic.repetitions !== undefined) {
                expect(logic.repetitions(game)).toBe(target);
                expect(logic.repetitions(game)).toBeLessThanOrEqual(Math.max(holdsBeforeComplete, pressesBeforeComplete));
              }
            },
          ),
          RUNS,
        );
      });

      // Feature: therapist-panel, Property 20: Every repetition target in the widened range is reachable with one signal
      // **Validates: Requirements 14.12, 4.2**
      it('needs exactly repetitionTarget accepted presses for targets 1-100, any scan speed and filters', async () => {
        const logic = await loadLogic(id);
        const filterBoundsArb = fc.record({
          acceptanceDelayMs: fc.oneof(fc.constantFrom(0, 2000), fc.integer({ min: 0, max: 2000 })),
          ignoreRepeatMs: fc.oneof(fc.constantFrom(0, 3000), fc.integer({ min: 0, max: 3000 })),
          holdThresholdMs: fc.oneof(fc.constantFrom(300, 5000), fc.integer({ min: 300, max: 5000 })),
        });
        const targetArb = fc.oneof(fc.constantFrom(1, 100), fc.integer({ min: 1, max: 100 }));
        const scanArb = fc.oneof(fc.constantFrom(500, 5000), fc.integer({ min: 500, max: 5000 }));
        fc.assert(
          fc.property(filterBoundsArb, targetArb, scanArb, (filters, target, _scanIntervalMs) => {
            // scanIntervalMs is a console setting; games never see it, so it cannot change the result.
            const settings: GameSettings = { ...filters, repetitionTarget: target, language: 'en', stepReveal: 'none' };
            const engine = new SignalEngine(filters);
            let game = logic.create(settings);
            let accepted = 0;
            let holds = 0;
            let lastPress = -Infinity;
            let lastOff = -MIN_OFF_GAP_MS;
            let clock = 0;
            // A timing game may need a few tries per repetition and time for its target to come round
            // (after three misses in a row Pumpkin Catch's pumpkin waits on the trapdoor), so each event
            // reaches the game with the time since the one before, and the bound is play time.
            while (!logic.isComplete(game) && clock < target * PLAY_BOUND_MS_PER_REP) {
              const { onAt, pressAt, offAt } = nextOnPeriod(filters, lastPress, lastOff, 0, 0);
              const evs = [...engine.advanceTo(onAt), ...engine.setRaw(true, onAt), ...engine.advanceTo(offAt), ...engine.setRaw(false, offAt)];
              for (const e of evs) {
                if (e.type === 'press' && !logic.isComplete(game)) accepted += 1;
                if (e.type === 'hold' && !logic.isComplete(game)) holds += 1;
                game = logic.update(game, [e], Math.max(0, e.timestamp - clock));
                clock = Math.max(clock, e.timestamp);
              }
              game = logic.update(game, [], offAt - clock);
              clock = offAt;
              lastPress = pressAt;
              lastOff = offAt;
            }
            expect(logic.isComplete(game)).toBe(true);
            if (logic.repetitions === undefined) {
              expect(accepted).toBe(target);
            } else {
              // Holds in a hold game, catches in a timing game: exactly the target, never more than the signals.
              expect(logic.repetitions(game)).toBe(target);
              expect(accepted).toBeGreaterThanOrEqual(target);
              expect(logic.repetitions(game)).toBeLessThanOrEqual(Math.max(holds, accepted));
            }
          }),
          RUNS,
        );
      });

      // Feature: console-shell, Property 6: progress never goes down (Req 13.7)
      // **Validates: Requirements 13.7, 17.7**
      it('never lowers progress for arbitrary raw timelines', async () => {
        const logic = await loadLogic(id);
        fc.assert(
          fc.property(
            filtersArb,
            fc.integer({ min: 1, max: 100 }),
            fc.array(fc.tuple(fc.integer({ min: 0, max: 3000 }), fc.boolean()), { maxLength: 60 }),
            (filters, target, steps) => {
              const settings: GameSettings = { ...filters, repetitionTarget: target, language: 'pl', stepReveal: 'none' };
              const engine = new SignalEngine(filters);
              let game = logic.create(settings);
              let tracker = createSessionTracker();
              let clock = 0;
              let last = logic.progress(game);
              let presses = 0;
              let prev = tracker.summary;
              for (const [dt, on] of steps) {
                clock += dt;
                const events = [...engine.advanceTo(clock), ...engine.setRaw(on, clock)];
                presses += events.filter((e) => e.type === 'press').length;
                game = logic.update(game, events, dt);
                tracker = updateSessionTracker(tracker, events, dt);
                const p = logic.progress(game);
                expect(p).toBeGreaterThanOrEqual(last);
                last = p;
                expect(tracker.summary.repetitions).toBeGreaterThanOrEqual(prev.repetitions);
                expect(tracker.summary.activeMs).toBeGreaterThanOrEqual(prev.activeMs);
                expect(tracker.summary.longestHoldMs).toBeGreaterThanOrEqual(prev.longestHoldMs);
                prev = tracker.summary;
              }
              expect(tracker.summary.repetitions).toBe(presses);
              expect(tracker.summary.repetitions).toBe(engine.pressCount);
            },
          ),
          RUNS,
        );
      });
    });
  }
});

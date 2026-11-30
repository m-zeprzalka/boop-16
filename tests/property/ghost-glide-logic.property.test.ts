import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  CEILING_PX,
  DRIFT_PX_S,
  FALL_PX_S,
  GHOST_RADIUS,
  HIGH_LEVEL,
  LANTERN_LEVELS,
  LOW_LEVEL,
  MAX_GLOW_PX,
  MIN_GLOW_PX,
  createGhostGlide,
  logic,
  touches,
  type GhostGlideState,
} from '../../apps/ghost-glide/logic';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import type { GameSettings } from '../../skeleton/src/cartridge';
import { NUM_RUNS, elapsedArb, eventArb, filtersArb, settingsArb } from '../helpers/candle-keeper-arbs';

/** The Ghost Glide settings on top of the shared ones: the Timing window, the game speed and the voice prompt. */
const glideSettingsArb = (targetArb?: fc.Arbitrary<number>): fc.Arbitrary<GameSettings> =>
  fc
    .tuple(
      settingsArb(targetArb),
      fc.oneof(fc.constantFrom(20, 100), fc.integer({ min: 20, max: 100 })),
      fc.oneof(fc.constantFrom(40, 160), fc.integer({ min: 40, max: 160 })),
      fc.boolean(),
    )
    .map(([settings, timingWindow, speed, promptLetters]) => ({ ...settings, timingWindow, speed, promptLetters }));

const stepArb = fc.record({ events: fc.array(eventArb, { maxLength: 4 }), elapsedMs: elapsedArb });

/** A one-signal player: on for `onMs` (past its acceptance), off for `offMs`, again and again. */
const playerArb = fc.record({
  onMs: fc.integer({ min: 0, max: 6000 }),
  offMs: fc.integer({ min: 16, max: 5000 }),
  frameMs: fc.constantFrom(16, 33, 50),
});

describe('ghost-glide logic properties', () => {
  // Feature: ghost-glide, Property 1: one lantern per press
  it('Property 1: each update catches at most one lantern, catches never outnumber the presses, and the count is the catches', () => {
    fc.assert(
      fc.property(glideSettingsArb(), fc.array(stepArb, { maxLength: 80 }), (settings, steps) => {
        let s = createGhostGlide(settings);
        let presses = 0;
        let catches = 0;
        for (const { events, elapsedMs } of steps) {
          const before = s;
          // Only presses that reach a run still going can lift (and arm) the ghost.
          if (!logic.isComplete(before)) presses += events.filter((e) => e.type === 'press').length;
          s = logic.update(s, events, elapsedMs);
          const caught = s.caught - before.caught;
          expect(caught).toBeGreaterThanOrEqual(0);
          expect(caught).toBeLessThanOrEqual(1);
          catches += caught;
          expect(catches).toBeLessThanOrEqual(presses);
        }
        expect(logic.repetitions!(s)).toBe(catches);
        expect(s.caught).toBeLessThanOrEqual(s.target);
      }),
      NUM_RUNS,
    );
  });

  // Feature: ghost-glide, Property 2: no penalty
  it('Property 2: progress, catches, tries and the flight never go down, the ghost stays between the lawn and the ceiling, and update never changes its input', () => {
    fc.assert(
      fc.property(glideSettingsArb(), fc.array(stepArb, { maxLength: 80 }), (settings, steps) => {
        let s = createGhostGlide(settings);
        for (const { events, elapsedMs } of steps) {
          const snapshot = structuredClone(s);
          const next = logic.update(s, events, elapsedMs);
          expect(s).toEqual(snapshot);
          expect(logic.progress(next)).toBeGreaterThanOrEqual(logic.progress(s));
          expect(next.caught).toBeGreaterThanOrEqual(s.caught);
          expect(next.missTotal).toBeGreaterThanOrEqual(s.missTotal);
          expect(next.flownPx).toBeGreaterThanOrEqual(s.flownPx);
          expect(next.height).toBeGreaterThanOrEqual(0);
          expect(next.height).toBeLessThanOrEqual(CEILING_PX);
          if (next.lantern !== null && next.lantern.phase !== 'approach') {
            expect(next.lantern.height).toBeGreaterThanOrEqual(LOW_LEVEL);
            expect(next.lantern.height).toBeLessThanOrEqual(HIGH_LEVEL);
          }
          s = next;
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: ghost-glide, Property 3: the glow is the window
  it('Property 3: a lantern is caught only where its glow touches the ghost, and a resting ghost touches none', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: MIN_GLOW_PX, max: MAX_GLOW_PX }),
        fc.double({ min: -80, max: 80, noNaN: true }),
        fc.constantFrom(...LANTERN_LEVELS),
        (glow, dx, level) => {
          expect(touches(0, { dx, height: level }, glow)).toBe(false);
          const reach = glow + GHOST_RADIUS;
          const dy = level - 60;
          expect(touches(60, { dx, height: level }, glow)).toBe(dx * dx + dy * dy <= reach * reach);
        },
      ),
      NUM_RUNS,
    );
    // In a run, every catch happens where the glow touched the ghost in that step (frames of one 20-ms step).
    fc.assert(
      fc.property(glideSettingsArb(), fc.array(fc.record({ events: fc.array(eventArb, { maxLength: 2 }), elapsedMs: fc.integer({ min: 0, max: 20 }) }), { maxLength: 400 }), (settings, steps) => {
        let s = createGhostGlide(settings);
        for (const { events, elapsedMs } of steps) {
          const next = logic.update(s, events, elapsedMs);
          if (next.caught > s.caught) {
            const spot = next.lastCatch!;
            expect(touches(next.height, spot, s.glowPx)).toBe(true);
          }
          s = next;
        }
      }),
      { numRuns: 50 },
    );
  });

  // Feature: ghost-glide, Property 4: the help makes a waiting lantern the next catch
  it('Property 4: once a lantern waits, a one-signal player catches it within a bounded time, for any rise speed and glow', () => {
    fc.assert(
      fc.property(glideSettingsArb(fc.integer({ min: 2, max: 100 })), playerArb, (settings, player) => {
        // No signal until the first lantern has passed, turned back and settled over the resting ghost.
        let s = createGhostGlide({ ...settings, acceptanceDelayMs: 0, ignoreRepeatMs: 0 });
        for (let t = 0; t < 40_000 && s.lantern?.phase !== 'wait'; t += 50) s = logic.update(s, [], 50);
        expect(s.lantern?.phase).toBe('wait');
        const cycle = player.onMs + player.offMs;
        const bound = ((HIGH_LEVEL - LOW_LEVEL) / DRIFT_PX_S) * 1000 + 2 * cycle + 3000;
        let t = 0;
        while (s.caught === 0 && t < bound) {
          s = logic.update(s, [{ type: 'press', timestamp: t }], 0);
          for (let on = 0; on < player.onMs && s.caught === 0; on += player.frameMs) {
            s = logic.update(s, [], player.frameMs);
            t += player.frameMs;
          }
          s = logic.update(s, [{ type: 'release', timestamp: t }], 0);
          for (let off = 0; off < player.offMs && s.caught === 0; off += player.frameMs) {
            s = logic.update(s, [], player.frameMs);
            t += player.frameMs;
          }
        }
        expect(s.caught).toBe(1);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: ghost-glide, Property 5: every run completes with one signal
  it('Property 5: a one-signal player through the signal engine completes the run within a bounded time per lantern and reaches the summary, for any filters, window and speed', () => {
    fc.assert(
      fc.property(filtersArb, fc.integer({ min: 1, max: 12 }), glideSettingsArb(), playerArb, (filters, target, extra, player) => {
        const settings: GameSettings = { ...extra, ...filters, repetitionTarget: target };
        const engine = new SignalEngine(filters);
        let s = createGhostGlide(settings);
        let now = 0;
        const runFor = (ms: number): void => {
          for (let t = 0; t < ms; t += player.frameMs) {
            now += player.frameMs;
            s = logic.update(s, engine.advanceTo(now), player.frameMs);
          }
        };
        // At the slowest flight a lantern takes about 17 s to pass and turn back; then the next signal catches it.
        const perLanternMs = 25_000 + 3 * (filters.acceptanceDelayMs + player.onMs + filters.ignoreRepeatMs + player.offMs + 400);
        while (!logic.isComplete(s) && now < target * perLanternMs) {
          s = logic.update(s, engine.setRaw(true, now), 0);
          runFor(filters.acceptanceDelayMs + player.onMs + 1);
          s = logic.update(s, engine.setRaw(false, now), 0);
          runFor(filters.ignoreRepeatMs + player.offMs);
        }
        expect(logic.isComplete(s)).toBe(true);
        for (let t = 0; t < 30_000 && !logic.isReadyForSummary!(s); t += 100) {
          now += 100;
          s = logic.update(s, engine.advanceTo(now), 100);
        }
        expect(logic.isReadyForSummary!(s)).toBe(true);
        expect(logic.repetitions!(s)).toBe(target);
        expect(engine.pressCount).toBeGreaterThanOrEqual(target);
      }),
      { numRuns: 40 },
    );
  }, 60_000);

  // Feature: ghost-glide, Property 6: silence is a rest
  it('Property 6: with no press the ghost lands within a bounded time and stays there, and no lantern is ever caught', () => {
    fc.assert(
      fc.property(
        glideSettingsArb(),
        fc.array(fc.constantFrom<SignalEvent>({ type: 'press', timestamp: 0 }, { type: 'release', timestamp: 0 }), { maxLength: 6 }),
        fc.integer({ min: 0, max: 4000 }),
        fc.array(fc.integer({ min: 0, max: 3000 }), { minLength: 1, maxLength: 30 }),
        (settings, warmUp, warmMs, quiet) => {
          // Any start (some signals), then the signal goes off for good.
          let s: GhostGlideState = logic.update(createGhostGlide(settings), warmUp, warmMs);
          s = logic.update(s, [{ type: 'release', timestamp: 0 }], 0);
          const caughtBefore = s.caught;
          // From the ceiling it falls at FALL_PX_S after easing out of any rise, and the least lift is small.
          s = logic.update(s, [], ((CEILING_PX + 40) / FALL_PX_S) * 1000 + 1000);
          expect(s.height).toBe(0);
          const settledCaught = s.caught;
          expect(settledCaught - caughtBefore).toBeLessThanOrEqual(1);
          for (const ms of quiet) {
            s = logic.update(s, [], ms);
            expect(s.height).toBe(0);
            expect(s.caught).toBe(settledCaught);
          }
        },
      ),
      NUM_RUNS,
    );
  });
});

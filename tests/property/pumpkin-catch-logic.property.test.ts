import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  BASKET_PX,
  HELP_DOOR_PX,
  HELP_STEPS,
  MAX_DOOR_PX,
  MAX_LAP_MS,
  MIN_DOOR_PX,
  SHELF_PX,
  WAIT_AFTER_MISSES,
  createPumpkinCatch,
  doorWidthPx,
  isWaiting,
  logic,
  overDoor,
  type PumpkinCatchState,
} from '../../apps/pumpkin-catch/logic';
import { SignalEngine } from '../../skeleton/src/engine';
import { NUM_RUNS, elapsedArb, eventArb, filtersArb, settingsArb, targetArb } from '../helpers/candle-keeper-arbs';

const windowArb = fc.oneof(fc.constantFrom(20, 100), fc.integer({ min: 20, max: 100 }));
const stepArb = fc.record({ events: fc.array(eventArb, { maxLength: 5 }), elapsedMs: elapsedArb });

/** How far the pumpkin's middle is from the trapdoor's middle, in art px along the shelf (it wraps round). */
function pxFromDoor(pos: number): number {
  const d = Math.abs(pos * SHELF_PX - BASKET_PX) % SHELF_PX;
  return Math.min(d, SHELF_PX - d);
}

/**
 * Play time a one-signal player may need per caught pumpkin: up to WAIT_AFTER_MISSES tries and one
 * more signal, each at most the slowest signal of the player below, and one slowest lap of the shelf
 * for the waiting pumpkin to reach the trapdoor.
 */
const SLOWEST_SIGNAL_MS = 2000 + 3000 + 3000 + 2 * (60 + 50);
const PER_CATCH_BOUND_MS = (WAIT_AFTER_MISSES + 1) * SLOWEST_SIGNAL_MS + MAX_LAP_MS;

describe('pumpkin-catch logic properties', () => {
  // Feature: pumpkin-catch, Property 1: one catch per accepted press inside the window, never more
  it('Property 1: each press catches at most one pumpkin, and the count is exactly the catches', () => {
    fc.assert(
      fc.property(settingsArb(), windowArb, fc.array(stepArb, { maxLength: 60 }), (settings, win, steps) => {
        let s = createPumpkinCatch({ ...settings, timingWindow: win });
        let catches = 0;
        for (const { events, elapsedMs } of steps) {
          const before = s;
          s = logic.update(s, events, elapsedMs);
          const presses = events.filter((e) => e.type === 'press').length;
          expect(s.caught - before.caught).toBeLessThanOrEqual(presses);
          expect(s.caught - before.caught).toBeGreaterThanOrEqual(0);
          if (s.caught > before.caught) expect(s.catchDue).toBe(s.caught);
          catches += s.caught - before.caught;
        }
        expect(logic.repetitions!(s)).toBe(catches);
        expect(s.caught).toBeLessThanOrEqual(s.target);
      }),
      NUM_RUNS,
    );
  });

  // Feature: pumpkin-catch, Property 2: a miss is never a penalty
  it('Property 2: progress never decreases, a miss never lowers the count, and update never changes its input', () => {
    fc.assert(
      fc.property(settingsArb(), windowArb, fc.array(stepArb, { maxLength: 60 }), (settings, win, steps) => {
        let s = createPumpkinCatch({ ...settings, timingWindow: win });
        let last = logic.progress(s);
        for (const { events, elapsedMs } of steps) {
          const snapshot = structuredClone(s);
          const next = logic.update(s, events, elapsedMs);
          expect(s).toEqual(snapshot);
          if (next.missDue) expect(next.caught).toBeGreaterThanOrEqual(s.caught);
          expect(next.missTotal).toBeGreaterThanOrEqual(s.missTotal);
          s = next;
          expect(logic.progress(s)).toBeGreaterThanOrEqual(last);
          last = logic.progress(s);
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: pumpkin-catch, Property 3: the catch window is the trapdoor, never the whole shelf
  it('Property 3: with no acceptance delay a press catches exactly when the pumpkin is over the trapdoor, whose width follows the Timing window and at most HELP_STEPS help steps', () => {
    fc.assert(
      fc.property(settingsArb(fc.integer({ min: 2, max: 100 })), windowArb, fc.array(stepArb, { maxLength: 40 }), (settings, win, steps) => {
        let s: PumpkinCatchState = createPumpkinCatch({ ...settings, acceptanceDelayMs: 0, timingWindow: win });
        for (const { events, elapsedMs } of steps) {
          const width = doorWidthPx(s);
          expect(width % 2).toBe(0);
          expect(width).toBeGreaterThanOrEqual(MIN_DOOR_PX);
          expect(width).toBeLessThanOrEqual(MAX_DOOR_PX + HELP_STEPS * HELP_DOOR_PX);
          expect(width - s.baseDoorPx).toBe(HELP_DOOR_PX * Math.min(HELP_STEPS, s.misses));
          if (logic.isComplete(s)) break;
          const rolled = logic.update(s, [], elapsedMs);
          if (logic.isComplete(rolled) || rolled.celebrating) break;
          const pressed = logic.update(rolled, [{ type: 'press', timestamp: 0 }], 0);
          const edge = pxFromDoor(rolled.pos) - doorWidthPx(rolled) / 2;
          if (Math.abs(edge) > 1e-6) {
            expect(overDoor(rolled)).toBe(edge < 0);
            expect(pressed.caught > rolled.caught).toBe(edge < 0);
          }
          s = logic.update(pressed, events.filter((e) => e.type !== 'press'), 0);
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: pumpkin-catch, Property 4: the help makes the pumpkin wait on the trapdoor
  it('Property 4: after WAIT_AFTER_MISSES misses in a row the pumpkin reaches the trapdoor within one slowest lap and waits there; the next press catches', () => {
    fc.assert(
      fc.property(
        settingsArb(fc.integer({ min: 2, max: 100 })),
        windowArb,
        fc.double({ min: 0, max: 0.999, noNaN: true }),
        fc.array(fc.integer({ min: 0, max: 400 }), { minLength: WAIT_AFTER_MISSES, maxLength: WAIT_AFTER_MISSES + 3 }),
        fc.integer({ min: 0, max: 60_000 }),
        (settings, win, start, gaps, rest) => {
          let s: PumpkinCatchState = { ...createPumpkinCatch({ ...settings, timingWindow: win }), pos: start };
          for (const gap of gaps) {
            const next = logic.update(s, [{ type: 'press', timestamp: 0 }], gap);
            if (next.caught > s.caught) return; // a lucky catch: nothing to help with
            s = next;
          }
          expect(isWaiting(s)).toBe(true);
          s = logic.update(s, [], MAX_LAP_MS);
          expect(overDoor(s)).toBe(true);
          s = logic.update(s, [], rest);
          expect(overDoor(s)).toBe(true);
          const caught = logic.update(s, [{ type: 'press', timestamp: 0 }], 0);
          expect(caught.caught).toBe(s.caught + 1);
        },
      ),
      NUM_RUNS,
    );
  });

  // Feature: pumpkin-catch, Property 5: the game always completes for any filter settings
  it('Property 5: a one-signal player who presses at any rhythm completes the run in bounded time and reaches the summary', () => {
    fc.assert(
      fc.property(filtersArb, targetArb, windowArb, fc.integer({ min: 0, max: 3000 }), (filters, target, win, rest) => {
        const engine = new SignalEngine(filters);
        let s = createPumpkinCatch({ ...filters, repetitionTarget: target, language: 'en', stepReveal: 'none', timingWindow: win });
        let now = 0;
        const frame = 50;
        while (!logic.isComplete(s) && now < target * PER_CATCH_BOUND_MS) {
          s = logic.update(s, engine.setRaw(true, now), 0);
          for (let t = 0; t < filters.acceptanceDelayMs + 60; t += frame) s = logic.update(s, engine.advanceTo((now += frame)), frame);
          s = logic.update(s, engine.setRaw(false, now), 0);
          for (let t = 0; t < filters.ignoreRepeatMs + rest + 60; t += frame) s = logic.update(s, engine.advanceTo((now += frame)), frame);
        }
        expect(logic.isComplete(s)).toBe(true);
        expect(logic.repetitions!(s)).toBe(target);
        for (let t = 0; t < 5000 && !logic.isReadyForSummary!(s); t += 100) s = logic.update(s, engine.advanceTo((now += 100)), 100);
        expect(logic.isReadyForSummary!(s)).toBe(true);
      }),
      { numRuns: 80 },
    );
  });
});

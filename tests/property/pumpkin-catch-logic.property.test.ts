import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { HELP_MISSES, createPumpkinCatch, logic, type PumpkinCatchState } from '../../apps/pumpkin-catch/logic';
import { SignalEngine } from '../../skeleton/src/engine';
import { NUM_RUNS, elapsedArb, eventArb, filtersArb, settingsArb, targetArb } from '../helpers/candle-keeper-arbs';

const windowArb = fc.oneof(fc.constantFrom(20, 100), fc.integer({ min: 20, max: 100 }));
const stepArb = fc.record({ events: fc.array(eventArb, { maxLength: 5 }), elapsedMs: elapsedArb });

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
          s = next;
          expect(logic.progress(s)).toBeGreaterThanOrEqual(last);
          last = logic.progress(s);
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: pumpkin-catch, Property 3: the help makes every (HELP_MISSES + 1)-th press a sure catch
  it('Property 3: after HELP_MISSES misses in a row the next press always catches', () => {
    fc.assert(
      fc.property(settingsArb(fc.integer({ min: 2, max: 100 })), windowArb, fc.array(elapsedArb, { minLength: HELP_MISSES + 1, maxLength: 12 }), (settings, win, gaps) => {
        let s: PumpkinCatchState = createPumpkinCatch({ ...settings, timingWindow: win });
        let streak = 0;
        for (const gap of gaps) {
          if (logic.isComplete(s)) break;
          const before = s;
          s = logic.update(s, [{ type: 'press', timestamp: 0 }], gap);
          if (before.misses >= HELP_MISSES) expect(s.caught).toBe(before.caught + 1);
          streak = s.caught > before.caught ? 0 : streak + 1;
          expect(streak).toBeLessThanOrEqual(HELP_MISSES);
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: pumpkin-catch, Property 4: the game always completes for any filter settings
  it('Property 4: a one-signal player who presses at any rhythm completes the run and reaches the summary', () => {
    fc.assert(
      fc.property(filtersArb, targetArb, windowArb, fc.integer({ min: 0, max: 3000 }), (filters, target, win, rest) => {
        const engine = new SignalEngine(filters);
        let s = createPumpkinCatch({ ...filters, repetitionTarget: target, language: 'en', stepReveal: 'none', timingWindow: win });
        let now = 0;
        const frame = 50;
        let guard = 0;
        while (!logic.isComplete(s) && guard++ < (HELP_MISSES + 1) * target + 2) {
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

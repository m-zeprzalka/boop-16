import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  BREW_MS,
  THINK_MS,
  WAIT_AFTER_MISSES,
  createPotionPot,
  dwellFor,
  ingredientInitial,
  isWaiting,
  logic,
  optionCount,
  roundSetup,
  type PotionPotState,
} from '../../apps/potion-pot/logic';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import type { GameSettings } from '../../skeleton/src/cartridge';
import { NUM_RUNS, elapsedArb, eventArb, filtersArb, settingsArb } from '../helpers/candle-keeper-arbs';

const speedArb = fc.oneof(fc.constantFrom(40, 100, 160, undefined), fc.integer({ min: 40, max: 160 }));
const potionSettingsArb: fc.Arbitrary<GameSettings> = fc
  .tuple(settingsArb(), speedArb, fc.boolean())
  .map(([settings, speed, promptLetters]) => ({ ...settings, speed, promptLetters }));
const stepArb = fc.record({ events: fc.array(eventArb, { maxLength: 4 }), elapsedMs: elapsedArb });
const PRESS: SignalEvent = { type: 'press', timestamp: 0 };

/** A deep copy that can be compared after an update (the state is plain data). */
const snapshot = (s: PotionPotState): string => JSON.stringify(s);

describe('potion-pot logic properties', () => {
  // Feature: potion-pot, Property 1: each press picks at most one ingredient; the count only grows and is the picks
  it('Property 1: each press picks at most one ingredient, and the count only grows, up to the target', () => {
    fc.assert(
      fc.property(potionSettingsArb, fc.array(stepArb, { maxLength: 60 }), (settings, steps) => {
        let s = createPotionPot(settings);
        for (const { events, elapsedMs } of steps) {
          const before = s;
          s = logic.update(s, events, elapsedMs);
          const presses = events.filter((e) => e.type === 'press').length;
          expect(s.brewed - before.brewed).toBeGreaterThanOrEqual(0);
          expect(s.brewed - before.brewed).toBeLessThanOrEqual(Math.min(1, presses));
          expect(s.brewed).toBeLessThanOrEqual(s.target);
          expect(s.missTotal).toBeGreaterThanOrEqual(before.missTotal);
          expect(logic.repetitions!(s)).toBe(s.brewed);
          expect(logic.progress(s)).toBeGreaterThanOrEqual(logic.progress(before));
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: potion-pot, Property 2: a pick is the wanted slot, lit when the signal started
  it('Property 2: with no acceptance delay, a press picks exactly when the wish is lit, and never when nothing is lit', () => {
    fc.assert(
      fc.property(potionSettingsArb, fc.array(elapsedArb, { minLength: 1, maxLength: 40 }), (settings, waits) => {
        let s = createPotionPot({ ...settings, acceptanceDelayMs: 0 });
        for (const dt of waits) {
          s = logic.update(s, [], dt);
          const after = logic.update(s, [PRESS], 0);
          const picked = after.brewed > s.brewed;
          if (s.phase === 'scan') expect(picked).toBe(s.lit === s.wanted);
          else expect(picked).toBe(false);
          if (s.phase !== 'scan') expect(after.missTotal).toBe(s.missTotal);
          s = after;
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: potion-pot, Property 3: the light moves only through open slots and stays dwellFor on each
  it('Property 3: the light is on one open slot during a scan, steps to the next one, and stays its dwell (1.25-5 s)', () => {
    fc.assert(
      fc.property(potionSettingsArb, fc.array(fc.integer({ min: 0, max: 400 }), { maxLength: 80 }), (settings, frames) => {
        let s = createPotionPot(settings);
        expect(s.dwellMs).toBeGreaterThanOrEqual(1250);
        expect(s.dwellMs).toBeLessThanOrEqual(5000);
        for (const dt of frames) {
          const before = s;
          s = logic.update(s, [], dt);
          if (s.phase !== 'scan') {
            expect(s.lit).toBe(-1);
            continue;
          }
          expect(s.lit).toBeGreaterThanOrEqual(0);
          expect(s.lit).toBeLessThan(s.shelf.length);
          expect(s.litMs).toBeLessThan(dwellFor(s, s.lit));
          // A frame (at most 400 ms) is shorter than any dwell: the light moves at most one slot on.
          if (before.phase === 'scan' && s.lit !== before.lit) expect(s.lit).toBe((before.lit + 1) % s.shelf.length);
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: potion-pot, Property 4: after WAIT_AFTER_MISSES misses the wish stays lit and the next press picks it
  it('Property 4: after three misses the light waits on the wish however long nobody presses, and the next press picks it', () => {
    fc.assert(
      fc.property(potionSettingsArb, fc.array(elapsedArb, { maxLength: 30 }), (settings, waits) => {
        let s = createPotionPot({ ...settings, acceptanceDelayMs: 0 });
        // Miss three times: press whenever another slot is lit.
        for (let guard = 0; s.misses < WAIT_AFTER_MISSES && guard < 10_000; guard++) {
          s = logic.update(s, [], 50);
          if (s.phase === 'scan' && s.lit !== s.wanted) s = logic.update(s, [PRESS], 0);
        }
        expect(isWaiting(s)).toBe(true);
        for (const dt of waits) {
          s = logic.update(s, [], dt);
          expect(s.lit).toBe(s.wanted);
        }
        const brewed = s.brewed;
        s = logic.update(s, [PRESS], 0);
        expect(s.brewed).toBe(brewed + 1);
      }),
      NUM_RUNS,
    );
  });

  // Feature: potion-pot, Property 5: shelves have 2-4 different ingredients with different initials, the wish among them
  it('Property 5: every shelf has 2-4 different ingredients with different first letters, the wish at its slot; wishes in a row differ', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10_000 }), fc.constantFrom('en' as const, 'pl' as const), (round, language) => {
        const { shelf, wanted } = roundSetup(round, language);
        expect(shelf.length).toBe(optionCount(round));
        expect(shelf.length).toBeGreaterThanOrEqual(2);
        expect(shelf.length).toBeLessThanOrEqual(4);
        expect(new Set(shelf).size).toBe(shelf.length);
        expect(new Set(shelf.map((k) => ingredientInitial(k, language))).size).toBe(shelf.length);
        expect(wanted).toBeGreaterThanOrEqual(0);
        expect(wanted).toBeLessThan(shelf.length);
        const next = roundSetup(round + 1, language);
        expect(next.shelf[next.wanted]).not.toBe(shelf[wanted]);
        expect(roundSetup(round, language)).toEqual({ shelf, wanted });
      }),
      NUM_RUNS,
    );
  });

  // Feature: potion-pot, Property 6: a one-signal player at any rhythm completes the run within a bounded time
  it('Property 6: a one-signal player completes the run at any rhythm and speed within a bounded time per ingredient; update never changes its input', () => {
    const SLOWEST_SIGNAL_MS = 2000 + 5000 + 600 + 3000 + 1500 + 100;
    const PER_INGREDIENT_MS = (WAIT_AFTER_MISSES + 1) * SLOWEST_SIGNAL_MS + BREW_MS + THINK_MS;
    fc.assert(
      fc.property(
        filtersArb,
        fc.integer({ min: 1, max: 12 }),
        speedArb,
        fc.record({ extraOnMs: fc.integer({ min: 1, max: 600 }), restMs: fc.integer({ min: 0, max: 1500 }), frameMs: fc.constantFrom(16, 50, 100) }),
        (filters, target, speed, player) => {
          const engine = new SignalEngine(filters);
          let s = createPotionPot({ ...filters, repetitionTarget: target, language: 'en', stepReveal: 'none', speed });
          let now = 0;
          const step = (events: readonly SignalEvent[], dt: number): void => {
            const frozen = snapshot(s);
            const before = s;
            s = logic.update(s, events, dt);
            expect(snapshot(before)).toBe(frozen);
            expect(logic.progress(s)).toBeGreaterThanOrEqual(logic.progress(before));
          };
          const runFor = (ms: number): void => {
            for (let t = 0; t < ms; t += player.frameMs) {
              now += player.frameMs;
              step(engine.advanceTo(now), player.frameMs);
            }
          };
          let lastBrewAt = 0;
          let lastBrewed = 0;
          while (!logic.isComplete(s) && now < target * PER_INGREDIENT_MS + 1) {
            step(engine.setRaw(true, now), 0);
            runFor(filters.acceptanceDelayMs + filters.holdThresholdMs + player.extraOnMs);
            step(engine.setRaw(false, now), 0);
            runFor(filters.ignoreRepeatMs + player.restMs + player.frameMs);
            if (s.brewed > lastBrewed) {
              expect(now - lastBrewAt).toBeLessThanOrEqual(PER_INGREDIENT_MS + SLOWEST_SIGNAL_MS);
              lastBrewed = s.brewed;
              lastBrewAt = now;
            }
          }
          expect(logic.isComplete(s)).toBe(true);
          expect(logic.repetitions!(s)).toBe(target);
          for (let t = 0; t < 10_000 && !logic.isReadyForSummary!(s); t += 100) step([], 100);
          expect(logic.isReadyForSummary!(s)).toBe(true);
        },
      ),
      { numRuns: 40 },
    );
  }, 30_000);
});

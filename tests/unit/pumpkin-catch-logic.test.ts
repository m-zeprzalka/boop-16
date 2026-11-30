import { describe, expect, it } from 'vitest';
import {
  BASE_LAP_MS,
  BASKET_POS,
  CELEBRATION_MS,
  HELP_MISSES,
  MAX_HALF_WINDOW,
  MAX_LAP_MS,
  catchChime,
  createPumpkinCatch,
  halfWindow,
  inWindow,
  logic,
  soundCues,
  type PumpkinCatchState,
} from '../../apps/pumpkin-catch/logic';
import type { GameSettings } from '../../skeleton/src/cartridge';

function settings(over: Partial<GameSettings> = {}): GameSettings {
  return { repetitionTarget: 3, acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 1000, language: 'en', stepReveal: 'none', ...over };
}
const press = { type: 'press' as const, timestamp: 0 };

/** Roll the pumpkin to `pos` along the shelf (no press). */
function rollTo(s: PumpkinCatchState, pos: number): PumpkinCatchState {
  return logic.update(s, [], (pos - s.pos) * s.lapMs);
}

describe('pumpkin-catch logic', () => {
  it('starts with nothing caught and the window from the timing window setting', () => {
    const s = createPumpkinCatch(settings({ timingWindow: 50 }));
    expect(s.caught).toBe(0);
    expect(s.baseHalfWindow).toBeCloseTo(0.5 * MAX_HALF_WINDOW, 9);
    expect(createPumpkinCatch(settings()).baseHalfWindow).toBeCloseTo(0.6 * MAX_HALF_WINDOW, 9);
    expect(createPumpkinCatch(settings({ timingWindow: 5 })).baseHalfWindow).toBeCloseTo(0.2 * MAX_HALF_WINDOW, 9);
    expect(logic.progress(s)).toBe(0);
  });

  it('a press while the pumpkin passes the basket catches it, and the next one rolls in from the left', () => {
    let s = rollTo(createPumpkinCatch(settings()), BASKET_POS);
    expect(inWindow(s)).toBe(true);
    s = logic.update(s, [press], 0);
    expect(s.caught).toBe(1);
    expect(s.catchDue).toBe(1);
    expect(s.pos).toBe(0);
    expect(logic.repetitions!(s)).toBe(1);
  });

  it('a press far from the basket is a miss with no penalty, and every miss widens the window', () => {
    let s = rollTo(createPumpkinCatch(settings({ timingWindow: 20 })), 0.1);
    const before = halfWindow(s);
    s = logic.update(s, [press], 0);
    expect(s.caught).toBe(0);
    expect(s.missDue).toBe(true);
    expect(logic.progress(s)).toBe(0);
    expect(halfWindow(s)).toBeGreaterThan(before);
    // The window keeps growing with every miss; at the latest after HELP_MISSES misses any press catches.
    expect(halfWindow({ baseHalfWindow: s.baseHalfWindow, misses: HELP_MISSES })).toBeGreaterThanOrEqual(1);
    let presses = 1;
    while (s.caught === 0 && presses <= HELP_MISSES) {
      const w = halfWindow(s);
      s = logic.update(s, [press], 0);
      presses += 1;
      if (s.caught === 0) expect(halfWindow(s)).toBeGreaterThan(w);
    }
    expect(s.caught).toBe(1);
    expect(s.misses).toBe(0);
  });

  it('judges a press where the pumpkin was when the signal started (the acceptance delay is taken back)', () => {
    const delay = 1000;
    let s = createPumpkinCatch(settings({ acceptanceDelayMs: delay, timingWindow: 20 }));
    // The signal started at the basket; the press arrives `delay` later, past the window.
    s = rollTo(s, BASKET_POS + delay / s.lapMs);
    expect(Math.abs(s.pos - BASKET_POS)).toBeGreaterThan(halfWindow(s));
    s = logic.update(s, [press], 0);
    expect(s.caught).toBe(1);
  });

  it('a lap with no catch slows the pumpkin down, up to the slowest roll; a catch speeds it up again', () => {
    let s = createPumpkinCatch(settings());
    s = logic.update(s, [], BASE_LAP_MS * 1.01);
    expect(s.lapMs).toBeGreaterThan(BASE_LAP_MS);
    for (let i = 0; i < 20; i++) s = logic.update(s, [], s.lapMs);
    expect(s.lapMs).toBe(MAX_LAP_MS);
    s = logic.update(rollTo(s, BASKET_POS), [press], 0);
    expect(s.lapMs).toBeLessThan(MAX_LAP_MS);
  });

  it('release and hold do nothing', () => {
    const s = rollTo(createPumpkinCatch(settings()), BASKET_POS);
    const next = logic.update(s, [{ type: 'release', timestamp: 0 }, { type: 'hold', timestamp: 0 }], 0);
    expect(next.caught).toBe(0);
    expect(next.misses).toBe(0);
  });

  it('the last catch starts the celebration; it ends on its own or with a press, which is not a catch', () => {
    let s = createPumpkinCatch(settings({ repetitionTarget: 1 }));
    s = logic.update(rollTo(s, BASKET_POS), [press], 0);
    expect(logic.isComplete(s)).toBe(true);
    expect(s.celebrating).toBe(true);
    expect(s.jingleDue).toBe(true);
    expect(logic.isReadyForSummary!(s)).toBe(false);
    expect(logic.isReadyForSummary!(logic.update(s, [], CELEBRATION_MS))).toBe(true);
    const early = logic.update(s, [press], 10);
    expect(logic.isReadyForSummary!(early)).toBe(true);
    expect(early.caught).toBe(1);
  });

  it('plays a rising chime on a catch, the jingle at the end, and nothing on a miss', () => {
    const start = rollTo(createPumpkinCatch(settings({ repetitionTarget: 2 })), 0.1);
    const miss = logic.update(start, [press], 0);
    expect(soundCues(start, miss)).toEqual({ catchChime: null, jingle: false });
    const at = rollTo(miss, BASKET_POS);
    const hit = logic.update(at, [press], 0);
    expect(soundCues(at, hit)).toEqual({ catchChime: 1, jingle: false });
    expect(catchChime(1)[1]!.frequency).toBeLessThan(catchChime(2)[1]!.frequency);
  });
});

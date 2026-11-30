import { describe, expect, it } from 'vitest';
import {
  BASE_LAP_MS,
  BASKET_POS,
  BASKET_PX,
  CELEBRATION_MS,
  HELP_DOOR_PX,
  HELP_STEPS,
  MAX_DOOR_PX,
  MAX_LAP_MS,
  MAX_SPEED_PCT,
  MIN_DOOR_PX,
  MIN_SPEED_PCT,
  SHELF_PX,
  WAIT_AFTER_MISSES,
  catchChime,
  createPumpkinCatch,
  doorPxForWindow,
  doorWidthPx,
  halfWindow,
  inWindow,
  isWaiting,
  lapMsForSpeed,
  logic,
  overDoor,
  promptLetter,
  soundCues,
  type PumpkinCatchState,
} from '../../apps/pumpkin-catch/logic';
import type { GameSettings } from '../../skeleton/src/cartridge';

function settings(over: Partial<GameSettings> = {}): GameSettings {
  return { repetitionTarget: 3, acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 1000, language: 'en', stepReveal: 'none', ...over };
}
const press = { type: 'press' as const, timestamp: 0 };

/** Roll the pumpkin to `pos` along the shelf (no press, no wrap). */
function rollTo(s: PumpkinCatchState, pos: number): PumpkinCatchState {
  return logic.update(s, [], (pos - s.pos) * s.lapMs);
}

/** The place `px` art px along the shelf. */
const at = (px: number): number => px / SHELF_PX;

describe('pumpkin-catch logic', () => {
  it('starts with nothing caught and a trapdoor as wide as the Timing window asks', () => {
    const s = createPumpkinCatch(settings());
    expect(s.caught).toBe(0);
    expect(s.baseDoorPx).toBe(64);
    expect(doorPxForWindow(20)).toBe(MIN_DOOR_PX);
    expect(doorPxForWindow(100)).toBe(MAX_DOOR_PX);
    expect(doorPxForWindow(5)).toBe(MIN_DOOR_PX);
    expect(doorPxForWindow(Number.NaN)).toBe(64);
    expect(doorPxForWindow(undefined)).toBe(64);
    // Wider window, wider door, always a whole even px; a little wider than before (40-72 px) for the bigger pumpkin.
    for (let pct = 20; pct < 100; pct++) {
      expect(doorPxForWindow(pct + 1)).toBeGreaterThanOrEqual(doorPxForWindow(pct));
      expect(doorPxForWindow(pct) % 2).toBe(0);
    }
    expect(MIN_DOOR_PX).toBe(48);
    expect(MAX_DOOR_PX).toBe(80);
    expect(logic.progress(s)).toBe(0);
  });

  it('the catch window is exactly the trapdoor: half a door either side of its middle, and no further', () => {
    const s = createPumpkinCatch(settings({ timingWindow: 60 }));
    expect(halfWindow(s) * SHELF_PX).toBe(32);
    expect(BASKET_POS * SHELF_PX).toBeCloseTo(BASKET_PX, 9);
    const near = rollTo(s, at(BASKET_PX - 31.5));
    expect(inWindow(near)).toBe(true);
    expect(overDoor(near)).toBe(true);
    const off = rollTo(s, at(BASKET_PX - 34));
    expect(inWindow(off)).toBe(false);
    expect(overDoor(off)).toBe(false);
    expect(inWindow({ ...s, pos: at(BASKET_PX + 31.5) })).toBe(true);
    expect(inWindow({ ...s, pos: at(BASKET_PX + 34) })).toBe(false);
  });

  it('a press while the pumpkin is over the trapdoor catches it, and the next one rolls in from the left', () => {
    let s = rollTo(createPumpkinCatch(settings()), BASKET_POS);
    expect(inWindow(s)).toBe(true);
    s = logic.update(s, [press], 0);
    expect(s.caught).toBe(1);
    expect(s.catchDue).toBe(1);
    expect(s.pos).toBe(0);
    expect(logic.repetitions!(s)).toBe(1);
  });

  it('a press far from the trapdoor is a try: no catch, no penalty, a hop cue, and the door widens a little', () => {
    let s = rollTo(createPumpkinCatch(settings({ timingWindow: 20 })), 0.1);
    const before = doorWidthPx(s);
    s = logic.update(s, [press], 0);
    expect(s.caught).toBe(0);
    expect(s.missDue).toBe(true);
    expect(s.missTotal).toBe(1);
    expect(logic.progress(s)).toBe(0);
    expect(doorWidthPx(s)).toBe(before + HELP_DOOR_PX);
    // A far press never pulls the pumpkin in: the door grows at most HELP_STEPS steps.
    for (let i = 0; i < 6; i++) s = logic.update(s, [press], 0);
    expect(s.caught).toBe(0);
    expect(s.missTotal).toBe(7);
    expect(doorWidthPx(s)).toBe(before + HELP_STEPS * HELP_DOOR_PX);
    expect(halfWindow(s)).toBeLessThan(0.15);
  });

  it('after three misses in a row the pumpkin rolls on to the trapdoor and waits there; the next press catches it', () => {
    let s = rollTo(createPumpkinCatch(settings()), 0.1);
    for (let i = 0; i < WAIT_AFTER_MISSES; i++) s = logic.update(s, [press], 0);
    expect(s.misses).toBe(WAIT_AFTER_MISSES);
    expect(isWaiting(s)).toBe(true);
    expect(s.caught).toBe(0);
    // It rolls on and stops on the middle of the trapdoor, however long nobody presses.
    s = logic.update(s, [], BASE_LAP_MS);
    expect(s.pos).toBe(BASKET_POS);
    s = logic.update(s, [], 60_000);
    expect(s.pos).toBe(BASKET_POS);
    expect(overDoor(s)).toBe(true);
    s = logic.update(s, [press], 0);
    expect(s.caught).toBe(1);
    expect(isWaiting(s)).toBe(false);
    expect(doorWidthPx(s)).toBe(s.baseDoorPx);
  });

  it('a waiting pumpkin already past the trapdoor rolls round once and waits on its middle', () => {
    let s = rollTo(createPumpkinCatch(settings()), 0.9);
    for (let i = 0; i < WAIT_AFTER_MISSES; i++) s = logic.update(s, [press], 0);
    s = logic.update(s, [], BASE_LAP_MS * 0.15);
    expect(s.pos).toBeLessThan(BASKET_POS);
    s = logic.update(s, [], MAX_LAP_MS);
    expect(s.pos).toBe(BASKET_POS);
  });

  it('judges a press where the pumpkin was when the signal started (the acceptance delay is taken back)', () => {
    const delay = 1000;
    let s = createPumpkinCatch(settings({ acceptanceDelayMs: delay, timingWindow: 20 }));
    // The signal started over the trapdoor; the press arrives `delay` later, past the door.
    s = rollTo(s, BASKET_POS + delay / s.lapMs);
    expect(overDoor(s)).toBe(false);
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

  it("rolls as fast as the therapist's Game speed: much slower at 40 %, faster at 160 % (pumpkin-catch 9.1)", () => {
    expect(lapMsForSpeed(100)).toBe(BASE_LAP_MS);
    expect(lapMsForSpeed(undefined)).toBe(BASE_LAP_MS);
    expect(lapMsForSpeed(Number.NaN)).toBe(BASE_LAP_MS);
    expect(lapMsForSpeed(MIN_SPEED_PCT)).toBe(11_250);
    expect(lapMsForSpeed(10)).toBe(11_250);
    expect(lapMsForSpeed(MAX_SPEED_PCT)).toBe(2_813);
    expect(lapMsForSpeed(500)).toBe(2_813);
    for (let pct = MIN_SPEED_PCT; pct < MAX_SPEED_PCT; pct++) {
      expect(lapMsForSpeed(pct + 1)).toBeLessThanOrEqual(lapMsForSpeed(pct));
      expect(lapMsForSpeed(pct)).toBeLessThanOrEqual(MAX_LAP_MS);
    }
    const slow = createPumpkinCatch(settings({ speed: 40 }));
    const fast = createPumpkinCatch(settings({ speed: 160 }));
    expect(slow.lapMs).toBe(11_250);
    expect(fast.lapMs).toBe(2_813);
    // One second rolls the slow pumpkin 2.5x less far than the default one.
    const dflt = logic.update(createPumpkinCatch(settings()), [], 1000);
    expect(logic.update(slow, [], 1000).pos).toBeCloseTo(dflt.pos / 2.5, 6);
    expect(logic.update(fast, [], 1000).pos).toBeGreaterThan(dflt.pos);
  });

  it('keeps the help at every speed: a lap with no catch slows down to the slowest roll, a catch never rolls faster than the set speed', () => {
    for (const speed of [40, 100, 160]) {
      let s = createPumpkinCatch(settings({ speed }));
      const base = s.lapMs;
      for (let i = 0; i < 20; i++) s = logic.update(s, [], s.lapMs);
      expect(s.lapMs).toBe(MAX_LAP_MS);
      for (let i = 0; i < 3; i++) {
        s = logic.update(rollTo(s, BASKET_POS), [press], 0);
        expect(s.lapMs).toBeGreaterThanOrEqual(base);
      }
      // The door is the same at every speed: speed changes time, never the window.
      expect(doorWidthPx(s)).toBe(64);
    }
  });

  it('shows the letter for the pumpkin rolling now only when asked to, the next one after each catch (pumpkin-catch 10.1)', () => {
    expect(promptLetter(createPumpkinCatch(settings()))).toBe('');
    let s = createPumpkinCatch(settings({ promptLetters: true, repetitionTarget: 3 }));
    expect(promptLetter(s)).toBe('A');
    // A miss keeps the letter: the same pumpkin is still rolling.
    s = logic.update(rollTo(s, 0.1), [press], 0);
    expect(promptLetter(s)).toBe('A');
    s = logic.update(rollTo(s, BASKET_POS), [press], 0);
    expect(s.caught).toBe(1);
    expect(promptLetter(s)).toBe('B');
    const pl = createPumpkinCatch(settings({ promptLetters: true, language: 'pl' }));
    expect(promptLetter({ ...pl, caught: 1 })).toBe('Ą');
    expect(promptLetter({ ...s, caught: 3 })).toBe('');
  });

  it('a very long elapsed time keeps the pumpkin on the shelf at the slowest roll', () => {
    const s = logic.update(createPumpkinCatch(settings()), [], 1e9);
    expect(s.pos).toBeGreaterThanOrEqual(0);
    expect(s.pos).toBeLessThan(1);
    expect(s.lapMs).toBe(MAX_LAP_MS);
  });

  it('release and hold do nothing', () => {
    const s = rollTo(createPumpkinCatch(settings()), BASKET_POS);
    const next = logic.update(s, [{ type: 'release', timestamp: 0 }, { type: 'hold', timestamp: 0 }], 0);
    expect(next.caught).toBe(0);
    expect(next.misses).toBe(0);
    expect(next.missTotal).toBe(0);
  });

  it('the last catch starts the celebration; it ends on its own or with a press, which is not a catch', () => {
    let s = createPumpkinCatch(settings({ repetitionTarget: 1 }));
    s = logic.update(rollTo(s, BASKET_POS), [press], 0);
    expect(logic.isComplete(s)).toBe(true);
    expect(s.celebrating).toBe(true);
    expect(s.jingleDue).toBe(true);
    expect(overDoor(s)).toBe(false);
    expect(logic.isReadyForSummary!(s)).toBe(false);
    expect(logic.isReadyForSummary!(logic.update(s, [], CELEBRATION_MS))).toBe(true);
    const early = logic.update(s, [press], 10);
    expect(logic.isReadyForSummary!(early)).toBe(true);
    expect(early.caught).toBe(1);
    expect(early.missTotal).toBe(0);
  });

  it('plays a rising chime on a catch, the jingle at the end, and nothing on a miss', () => {
    const start = rollTo(createPumpkinCatch(settings({ repetitionTarget: 2 })), 0.1);
    const miss = logic.update(start, [press], 0);
    expect(soundCues(start, miss)).toEqual({ catchChime: null, jingle: false });
    const atDoor = rollTo(miss, BASKET_POS);
    const hit = logic.update(atDoor, [press], 0);
    expect(soundCues(atDoor, hit)).toEqual({ catchChime: 1, jingle: false });
    expect(catchChime(1)[1]!.frequency).toBeLessThan(catchChime(2)[1]!.frequency);
  });
});

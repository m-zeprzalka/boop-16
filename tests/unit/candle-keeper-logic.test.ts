import { describe, expect, it } from 'vitest';
import {
  CELEBRATION_MS,
  FLOAT_MS,
  RING_DRAIN_MS,
  RING_REST_MS,
  candlePose,
  flameSize,
  logic,
  ringFill,
  soundCues,
  type CandleKeeperState,
} from '../../apps/candle-keeper/logic';
import type { GameSettings } from '../../skeleton/src/cartridge';
import type { SignalEvent } from '../../skeleton/src/engine';

/**
 * CANDLE KEEPER logic examples and edges.
 * _Requirements: 2.1, 2.2, 2.3, 3.1, 3.3, 5.1, 5.2, 5.3, 10.1, 12.3, 13.2, 13.3, 13.7_
 */

const settings = (over: Partial<GameSettings> = {}): GameSettings => ({
  repetitionTarget: 3,
  acceptanceDelayMs: 0,
  ignoreRepeatMs: 0,
  holdThresholdMs: 1000,
  language: 'en',
  stepReveal: 'none',
  ...over,
});
const press: SignalEvent = { type: 'press', timestamp: 0 };
const release: SignalEvent = { type: 'release', timestamp: 0 };
const hold: SignalEvent = { type: 'hold', timestamp: 0 };
const step = (s: CandleKeeperState, events: readonly SignalEvent[], elapsedMs = 0): CandleKeeperState =>
  logic.update(s, events, elapsedMs);

/** A run with lantern 1 lit by a full hold, released, and its Float over: calm at Stop 1. */
function afterFirstLantern(over: Partial<GameSettings> = {}): CandleKeeperState {
  let s = logic.create(settings(over));
  s = step(s, [press]);
  s = step(s, [], 1000);
  s = step(s, [hold]);
  s = step(s, [release]);
  return step(s, [], FLOAT_MS);
}

/** From afterFirstLantern: a press held 500 ms of the 1000 ms threshold, then released (ring 0.5). */
function earlyRelease(): CandleKeeperState {
  let s = afterFirstLantern();
  s = step(s, [press]);
  s = step(s, [], 500);
  return step(s, [release]);
}

describe('Candle Keeper create', () => {
  it('starts calm: nothing lit, ring 0, resting, no press, no Spent_Hold, no Float, no cue', () => {
    const s = logic.create(settings());
    expect(s.litCount).toBe(0);
    expect(ringFill(s)).toBe(0);
    expect(flameSize(s)).toBe(1);
    expect(candlePose(s)).toBe('resting');
    expect(s.finaleStarted).toBe(false);
    expect(s.readyForSummary).toBe(false);
    expect(s.openPress).toBeNull();
    expect(s.spentHold).toBe(false);
    expect(s.floatClockMs).toBe(FLOAT_MS);
    expect(s.resting).toBe(false);
    expect(s.chimeDueIndex).toBeNull();
    expect(s.pendingChimeIndex).toBeNull();
    expect(s.jingleDue).toBe(false);
    expect(logic.progress(s)).toBe(0);
    expect(logic.isComplete(s)).toBe(false);
    expect(logic.repetitions?.(s)).toBe(0);
  });

  it('rounds and clamps the lantern count to 1..100 (NaN gives 1, 250 gives 100)', () => {
    expect(logic.create(settings({ repetitionTarget: Number.NaN })).lanternCount).toBe(1);
    expect(logic.create(settings({ repetitionTarget: 250 })).lanternCount).toBe(100);
    expect(logic.create(settings({ repetitionTarget: 0 })).lanternCount).toBe(1);
    expect(logic.create(settings({ repetitionTarget: 4.6 })).lanternCount).toBe(5);
  });

  it('clamps the hold threshold to 300..5000 ms (100 gives 300)', () => {
    expect(logic.create(settings({ holdThresholdMs: 100 })).holdThresholdMs).toBe(300);
    expect(logic.create(settings({ holdThresholdMs: 9000 })).holdThresholdMs).toBe(5000);
    expect(logic.create(settings({ holdThresholdMs: 1234 })).holdThresholdMs).toBe(1234);
  });
});

describe('Candle Keeper holds and rests', () => {
  it('a hold lights exactly one lantern, starts a Float and sets the ring to 1', () => {
    let s = logic.create(settings());
    s = step(s, [press]);
    s = step(s, [], 400);
    expect(ringFill(s)).toBeCloseTo(0.4, 9);
    expect(candlePose(s)).toBe('lifted');
    s = step(s, [hold]);
    expect(s.litCount).toBe(1);
    expect(ringFill(s)).toBe(1);
    expect(flameSize(s)).toBe(4);
    expect(s.spentHold).toBe(true);
    expect(s.floatClockMs).toBe(0);
    expect(candlePose(s)).toBe('floating');
    expect(logic.progress(s)).toBeCloseTo(1 / 3, 9);
    // After the Float the spent ring shows empty until the next press.
    s = step(s, [], FLOAT_MS);
    expect(ringFill(s)).toBe(0);
    expect(s.litCount).toBe(1);
  });

  it('an early release rests and keeps the lit lanterns', () => {
    const s = earlyRelease();
    expect(s.openPress).toBeNull();
    expect(s.resting).toBe(true);
    expect(s.restClockMs).toBe(0);
    expect(s.litCount).toBe(1);
    expect(ringFill(s)).toBeCloseTo(0.5, 9);
    expect(candlePose(s)).toBe('resting');
    expect(flameSize(s)).toBeGreaterThanOrEqual(1);
  });

  it('the ring waits RING_REST_MS after the release, then drains by elapsed / RING_DRAIN_MS down to 0', () => {
    let s = earlyRelease();
    s = step(s, [], RING_REST_MS - 1);
    expect(ringFill(s)).toBeCloseTo(0.5, 9);
    s = step(s, [], 1);
    expect(ringFill(s)).toBeCloseTo(0.5, 9);
    s = step(s, [], 300);
    expect(ringFill(s)).toBeCloseTo(0.5 - 300 / RING_DRAIN_MS, 9);
    s = step(s, [], 10 * RING_DRAIN_MS);
    expect(ringFill(s)).toBe(0);
    expect(s.litCount).toBe(1);

    // One update across the end of the wait drains only by the time past it.
    const across = step(earlyRelease(), [], RING_REST_MS + 150);
    expect(ringFill(across)).toBeCloseTo(0.5 - 150 / RING_DRAIN_MS, 9);
  });

  it('the next press continues the ring from the Rest', () => {
    let s = step(earlyRelease(), [], RING_REST_MS + 300);
    const rest = ringFill(s);
    expect(rest).toBeCloseTo(0.3, 9);
    s = step(s, [press]);
    expect(s.resting).toBe(false);
    expect(s.openPress?.ringStart).toBeCloseTo(rest, 9);
    expect(ringFill(s)).toBeCloseTo(rest, 9);
    s = step(s, [], 500);
    expect(ringFill(s)).toBeCloseTo(rest + (1 - rest) * 0.5, 9);
  });

  it('a press during a Spent_Hold starts the ring from 0', () => {
    let s = logic.create(settings());
    s = step(s, [hold]);
    expect(s.spentHold).toBe(true);
    s = step(s, [press]);
    expect(s.spentHold).toBe(false);
    expect(s.openPress).toEqual({ holdClockMs: 0, ringStart: 0 });
  });

  it('press and release in one update leave no open press and light nothing', () => {
    let s = logic.create(settings());
    s = step(s, [press, release], 16);
    expect(s.openPress).toBeNull();
    expect(s.litCount).toBe(0);

    let t = afterFirstLantern();
    t = step(t, [press, release], 16);
    expect(t.openPress).toBeNull();
    expect(t.litCount).toBe(1);
  });
});

describe('Candle Keeper sound cues', () => {
  it('the chime waits for the release, then is due once', () => {
    let s = logic.create(settings());
    s = step(s, [press]);
    let prev = s;
    s = step(s, [hold]);
    expect(s.chimeDueIndex).toBeNull();
    expect(s.pendingChimeIndex).toBe(1);
    expect(soundCues(prev, s)).toEqual({ chime: null, jingle: false });
    prev = s;
    s = step(s, [], 2000);
    expect(soundCues(prev, s)).toEqual({ chime: null, jingle: false });
    prev = s;
    s = step(s, [release]);
    expect(s.chimeDueIndex).toBe(1);
    expect(soundCues(prev, s)).toEqual({ chime: 1, jingle: false });
    prev = s;
    s = step(s, [], 16);
    expect(s.chimeDueIndex).toBeNull();
    expect(soundCues(prev, s)).toEqual({ chime: null, jingle: false });
  });

  it('a hold with no open press makes its chime due in the same update', () => {
    const s = step(logic.create(settings()), [hold]);
    expect(s.chimeDueIndex).toBe(1);
    expect(s.pendingChimeIndex).toBeNull();
  });

  it('the hold that lights the last lantern drops a pending chime; only the jingle plays', () => {
    let s = logic.create(settings({ repetitionTarget: 2 }));
    s = step(s, [press]);
    s = step(s, [hold]);
    expect(s.pendingChimeIndex).toBe(1);
    s = step(s, [hold]);
    expect(s.litCount).toBe(2);
    expect(logic.isComplete(s)).toBe(true);
    expect(s.pendingChimeIndex).toBeNull();
    let prev = s;
    s = step(s, [release]);
    expect(soundCues(prev, s)).toEqual({ chime: null, jingle: false });
    // The Finale waits for the final Float and the release.
    expect(s.finaleStarted).toBe(false);
    prev = s;
    s = step(s, [], FLOAT_MS);
    expect(s.finaleStarted).toBe(true);
    expect(soundCues(prev, s)).toEqual({ chime: null, jingle: true });
  });
});

describe('Candle Keeper celebration', () => {
  function inCelebration(): CandleKeeperState {
    let s = logic.create(settings({ repetitionTarget: 1 }));
    s = step(s, [hold]);
    s = step(s, [], FLOAT_MS);
    expect(s.finaleStarted).toBe(true);
    expect(candlePose(s)).toBe('celebrating');
    expect(s.readyForSummary).toBe(false);
    return s;
  }

  it('a press during the celebration sets ready without lighting or opening a press', () => {
    const s = step(inCelebration(), [press]);
    expect(s.readyForSummary).toBe(true);
    expect(s.litCount).toBe(1);
    expect(s.openPress).toBeNull();
    expect(logic.repetitions?.(s)).toBe(1);
    // A later hold lights nothing either.
    const t = step(s, [press, hold, release]);
    expect(t.litCount).toBe(1);
    expect(t.readyForSummary).toBe(true);
  });

  it('with no signal the celebration ends after CELEBRATION_MS', () => {
    let s = step(inCelebration(), [], CELEBRATION_MS - 1);
    expect(logic.isReadyForSummary?.(s)).toBe(false);
    s = step(s, [], 1);
    expect(logic.isReadyForSummary?.(s)).toBe(true);
  });
});

describe('Candle Keeper elapsed time edges', () => {
  const BAD = [0, -50, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];

  it('zero, negative and non-finite elapsed times move no clock', () => {
    let holding = logic.create(settings());
    holding = step(holding, [press]);
    holding = step(holding, [], 200);
    let floating = step(logic.create(settings()), [hold], 100);
    floating = step(floating, [], 100);
    const resting = step(earlyRelease(), [], RING_REST_MS + 150);
    let celebrating = step(logic.create(settings({ repetitionTarget: 1 })), [hold]);
    celebrating = step(celebrating, [], FLOAT_MS + 100);

    for (const dt of BAD) {
      const h = step(holding, [], dt);
      expect(h.openPress?.holdClockMs, `${dt}`).toBe(200);
      expect(ringFill(h)).toBeCloseTo(ringFill(holding), 9);
      const f = step(floating, [], dt);
      expect(f.floatClockMs, `${dt}`).toBe(100);
      const r = step(resting, [], dt);
      expect(r.restClockMs, `${dt}`).toBe(resting.restClockMs);
      expect(ringFill(r)).toBeCloseTo(ringFill(resting), 9);
      const c = step(celebrating, [], dt);
      expect(c.celebrationMs, `${dt}`).toBe(celebrating.celebrationMs);
      expect(c.readyForSummary).toBe(false);
    }
  });

  it('events still apply with a bad elapsed time', () => {
    for (const dt of BAD) {
      const s = step(logic.create(settings()), [press, hold], dt);
      expect(s.litCount, `${dt}`).toBe(1);
      expect(s.openPress?.holdClockMs).toBe(0);
      expect(ringFill(s)).toBe(1);
    }
  });
});

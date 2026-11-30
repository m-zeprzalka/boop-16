import { describe, expect, it } from 'vitest';
import {
  OWN_SOUND_MARGIN_MS,
  SignalEngine,
  clampFilterSettings,
  type FilterSettings,
  type SignalEvent,
} from '../../skeleton/src/engine/signal-engine';

const base: FilterSettings = { acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 1000 };

describe('clampFilterSettings', () => {
  const clampOne = (patch: Partial<FilterSettings>): FilterSettings => clampFilterSettings({ ...base, holdThresholdMs: 300, ...patch });

  it('keeps acceptance delay bounds and clamps values outside', () => {
    expect(clampOne({ acceptanceDelayMs: 0 }).acceptanceDelayMs).toBe(0);
    expect(clampOne({ acceptanceDelayMs: 2000 }).acceptanceDelayMs).toBe(2000);
    expect(clampOne({ acceptanceDelayMs: -1 }).acceptanceDelayMs).toBe(0);
    expect(clampOne({ acceptanceDelayMs: 2001 }).acceptanceDelayMs).toBe(2000);
  });

  it('keeps ignore-repeat bounds and clamps values outside', () => {
    expect(clampOne({ ignoreRepeatMs: 0 }).ignoreRepeatMs).toBe(0);
    expect(clampOne({ ignoreRepeatMs: 3000 }).ignoreRepeatMs).toBe(3000);
    expect(clampOne({ ignoreRepeatMs: -1 }).ignoreRepeatMs).toBe(0);
    expect(clampOne({ ignoreRepeatMs: 3001 }).ignoreRepeatMs).toBe(3000);
  });

  it('keeps hold threshold bounds and clamps values outside', () => {
    expect(clampOne({ holdThresholdMs: 300 }).holdThresholdMs).toBe(300);
    expect(clampOne({ holdThresholdMs: 5000 }).holdThresholdMs).toBe(5000);
    expect(clampOne({ holdThresholdMs: 299 }).holdThresholdMs).toBe(300);
    expect(clampOne({ holdThresholdMs: 5001 }).holdThresholdMs).toBe(5000);
  });

  it('applies the clamped values inside the engine', () => {
    const engine = new SignalEngine({ acceptanceDelayMs: 9999, ignoreRepeatMs: 0, holdThresholdMs: 1 });
    expect(engine.setRaw(true, 0)).toEqual([]);
    expect(engine.advanceTo(2000)).toEqual([{ type: 'press', timestamp: 2000 }]);
    expect(engine.advanceTo(2300)).toEqual([{ type: 'hold', timestamp: 2300 }]);
  });

  it('clamps values passed to setFilterSettings', () => {
    const engine = new SignalEngine(base);
    engine.setFilterSettings({ ignoreRepeatMs: 99999, holdThresholdMs: 99999 }, 0);
    expect(engine.setRaw(true, 0)).toEqual([{ type: 'press', timestamp: 0 }]);
    engine.setRaw(false, 10);
    expect(engine.setRaw(true, 2999)).toEqual([]); // inside the clamped 3000 ms window
    engine.setRaw(false, 3000);
    expect(engine.setRaw(true, 3000)).toEqual([{ type: 'press', timestamp: 3000 }]);
    expect(engine.advanceTo(8000)).toEqual([{ type: 'hold', timestamp: 8000 }]);
  });
});

describe('worked hold example', () => {
  it('emits press, hold and release at concrete timestamps', () => {
    const engine = new SignalEngine({ acceptanceDelayMs: 100, ignoreRepeatMs: 0, holdThresholdMs: 1000 });
    expect(engine.setRaw(true, 1000)).toEqual([]);
    expect(engine.advanceTo(1099)).toEqual([]);
    expect(engine.advanceTo(1100)).toEqual([{ type: 'press', timestamp: 1100 }]);
    expect(engine.advanceTo(2099)).toEqual([]);
    expect(engine.setRaw(false, 2500)).toEqual([
      { type: 'hold', timestamp: 2100 },
      { type: 'release', timestamp: 2500 },
    ]);
    expect(engine.pressCount).toBe(1);
  });

  it('fires the hold from advanceTo alone, once', () => {
    const engine = new SignalEngine({ acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 500 });
    expect(engine.setRaw(true, 0)).toEqual([{ type: 'press', timestamp: 0 }]);
    expect(engine.advanceTo(499)).toEqual([]);
    expect(engine.advanceTo(9000)).toEqual([{ type: 'hold', timestamp: 500 }]);
    expect(engine.advanceTo(20000)).toEqual([]);
  });

  it('emits no hold when released before the threshold', () => {
    const engine = new SignalEngine({ acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 500 });
    engine.setRaw(true, 0);
    expect(engine.setRaw(false, 499)).toEqual([{ type: 'release', timestamp: 499 }]);
  });
});

describe('worked mute example', () => {
  it('releases at start, ignores changes inside, and adds the 150 ms margin', () => {
    expect(OWN_SOUND_MARGIN_MS).toBe(150);
    const engine = new SignalEngine(base);
    expect(engine.setRaw(true, 1000)).toEqual([{ type: 'press', timestamp: 1000 }]);
    // App sound plays 1200..1500, so the mute ends at 1500 + 150.
    expect(engine.setMuteWindow(1200, 1500 + OWN_SOUND_MARGIN_MS)).toEqual([{ type: 'release', timestamp: 1200 }]);
    expect(engine.setRaw(false, 1300)).toEqual([]);
    expect(engine.setRaw(true, 1400)).toEqual([]);
    expect(engine.setRaw(true, 1649)).toEqual([]);
    // Still "on" at the end of the mute, but treated as off: no hold, no release.
    expect(engine.advanceTo(5000)).toEqual([]);
    expect(engine.setRaw(false, 5001)).toEqual([]);
    expect(engine.setRaw(true, 6000)).toEqual([{ type: 'press', timestamp: 6000 }]);
  });

  it('accepts a change at exactly the mute end', () => {
    const engine = new SignalEngine(base);
    engine.setMuteWindow(0, 100 + OWN_SOUND_MARGIN_MS);
    expect(engine.setRaw(true, 250)).toEqual([{ type: 'press', timestamp: 250 }]);
  });

  it('discards a pending on-period when the mute starts', () => {
    const engine = new SignalEngine({ acceptanceDelayMs: 500, ignoreRepeatMs: 0, holdThresholdMs: 300 });
    engine.setRaw(true, 0);
    expect(engine.setMuteWindow(200, 400)).toEqual([]);
    expect(engine.advanceTo(5000)).toEqual([]);
  });

  it('ignores an empty or inverted window', () => {
    const engine = new SignalEngine(base);
    engine.setRaw(true, 0);
    expect(engine.setMuteWindow(100, 100)).toEqual([]);
    expect(engine.setMuteWindow(100, 50)).toEqual([]);
    expect(engine.setRaw(false, 200)).toEqual([{ type: 'release', timestamp: 200 }]);
  });
});

describe('filter change mid-timeline', () => {
  it('applies a new acceptance delay only to on-periods that start later', () => {
    const engine = new SignalEngine({ acceptanceDelayMs: 500, ignoreRepeatMs: 0, holdThresholdMs: 300 });
    engine.setRaw(true, 0);
    engine.setFilterSettings({ acceptanceDelayMs: 0 }, 100);
    expect(engine.advanceTo(499)).toEqual([]);
    expect(engine.advanceTo(500)).toEqual([{ type: 'press', timestamp: 500 }]);
    engine.setRaw(false, 600);
    expect(engine.setRaw(true, 700)).toEqual([{ type: 'press', timestamp: 700 }]);
  });

  it('applies a new hold threshold only to later on-periods', () => {
    const engine = new SignalEngine({ acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 1000 });
    engine.setRaw(true, 0);
    engine.setFilterSettings({ holdThresholdMs: 300 }, 10);
    expect(engine.advanceTo(400)).toEqual([]);
    expect(engine.advanceTo(1000)).toEqual([{ type: 'hold', timestamp: 1000 }]);
    engine.setRaw(false, 1100);
    engine.setRaw(true, 1200);
    expect(engine.advanceTo(1500)).toEqual([{ type: 'hold', timestamp: 1500 }]);
  });
});

describe('event shape', () => {
  it('carries only a type and a timestamp', () => {
    const engine = new SignalEngine({ acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 300 });
    const events: SignalEvent[] = [
      ...engine.setRaw(true, 0),
      ...engine.advanceTo(300),
      ...engine.setRaw(false, 400),
    ];
    expect(events.map((e) => e.type)).toEqual(['press', 'hold', 'release']);
    for (const e of events) {
      expect(Object.keys(e).sort()).toEqual(['timestamp', 'type']);
      expect(typeof e.timestamp).toBe('number');
    }
  });
});

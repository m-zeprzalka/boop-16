import { describe, expect, it } from 'vitest';
import {
  addDuckWindow,
  duckedGate,
  duckedGateSettings,
  gateSettingsAt,
} from '../../skeleton/src/adapters/level-gate';
import { DEFAULT_GATE_SETTINGS } from '../../skeleton/src/adapters/sound-adapter';
import { startSoundAdapter } from '../helpers/sound-fakes';

describe('voice ducking', () => {
  it('raises the default gate 0.1 to 0.15 (1.5x), and a low gate to the floor 0.1125', () => {
    expect(duckedGate(DEFAULT_GATE_SETTINGS.gate)).toBeCloseTo(0.15, 12);
    expect(duckedGate(0.045)).toBeCloseTo(0.1125, 12); // the first default gate: the same as before
    expect(duckedGate(0.02)).toBeCloseTo(0.1125, 12);
    expect(duckedGate(0)).toBeCloseTo(0.1125, 12);
    expect(duckedGate(Number.NaN)).toBeCloseTo(0.1125, 12);
    expect(duckedGate(0.3)).toBeCloseTo(0.45, 12);
  });

  it('raises the release threshold with the gate, never below the normal gate', () => {
    const ducked = duckedGateSettings({ gate: 0.05, hysteresisMargin: 0.018 });
    expect(ducked.gate).toBeCloseTo(0.1125, 12);
    expect(ducked.hysteresisMargin).toBeCloseTo(0.0405, 12); // the same share of the gate (36 %)
    // The default gate: the release is cut at the normal gate.
    const dflt = duckedGateSettings(DEFAULT_GATE_SETTINGS);
    expect(dflt.gate).toBeCloseTo(0.15, 12);
    expect(dflt.gate - dflt.hysteresisMargin).toBeCloseTo(DEFAULT_GATE_SETTINGS.gate, 12);
    expect(ducked.gate - ducked.hysteresisMargin).toBeGreaterThanOrEqual(0.05);
    // A wide margin is cut so the release stays over the normal gate.
    const wide = duckedGateSettings({ gate: 0.02, hysteresisMargin: 0.019 });
    expect(wide.gate - wide.hysteresisMargin).toBeCloseTo(0.02, 12);
  });

  it('merges overlapping and touching windows and drops the ones that ended', () => {
    let w = addDuckWindow([], 0, 100, 0);
    w = addDuckWindow(w, 50, 200, 0);
    w = addDuckWindow(w, 200, 250, 0);
    w = addDuckWindow(w, 400, 500, 0);
    expect(w).toEqual([{ start: 0, end: 250 }, { start: 400, end: 500 }]);
    expect(addDuckWindow(w, 600, 600, 300)).toEqual([{ start: 400, end: 500 }]);
    expect(addDuckWindow([], Number.NaN, 10, 0)).toEqual([]);
    const normal = { gate: 0.05, hysteresisMargin: 0.018 };
    expect(gateSettingsAt(normal, w, 250)).toEqual(normal);
    expect(gateSettingsAt(normal, w, 249).gate).toBeCloseTo(0.1125, 12);
  });

  it('the music box plays: its music under the ducked gate does not count, a child saying the letter does', async () => {
    const { adapter, clock, mic, raw } = await startSoundAdapter({ releaseMs: 0 }); // the default gate
    adapter.duck(0, 3000); // a phrase of about 3 s, with the margin
    mic.level = 0.11; // what is left of the music: over the gate 0.1, under the ducked gate 0.15
    for (let i = 0; i < 20; i++) clock.tick();
    expect(raw).toEqual([]);
    mic.level = 0.16; // the child says "A" in a normal voice (about 0.15) over the music
    clock.tick();
    expect(raw).toEqual([{ timestamp: 420, on: true }]);
    mic.level = 0.09; // the voice ends; the music fades (under the release threshold, the normal gate 0.1)
    clock.tick();
    expect(raw.map((r) => r.on)).toEqual([true, false]);
  });

  it('without a window the gate is the normal one', async () => {
    const { clock, mic, raw } = await startSoundAdapter({ initialGate: { gate: 0.05, hysteresisMargin: 0.018 }, releaseMs: 0 });
    mic.level = 0.06;
    clock.tick();
    expect(raw).toEqual([{ timestamp: 20, on: true }]);
  });
});

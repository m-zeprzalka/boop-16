// The voice while the app plays its own sound: a raised gate ("ducking") instead of a mute.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  DUCK_FACTOR,
  DUCK_FLOOR,
  addDuckWindow,
  applyHysteresis,
  duckedGate,
  duckedGateSettings,
  gateSettingsAt,
  isDucked,
  type DuckWindow,
  type GateSettings,
} from '../../skeleton/src/adapters/level-gate';
import { SAMPLE_INTERVAL_MS } from '../../skeleton/src/adapters/sound-adapter';
import { startSoundAdapter } from '../helpers/sound-fakes';

// Gate in (0, 0.35], margin in [0, gate): every gate a calibration or the default can give.
const settingsArb: fc.Arbitrary<GateSettings> = fc
  .tuple(fc.double({ min: 0.005, max: 0.35, noNaN: true }), fc.double({ min: 0, max: 0.95, noNaN: true }))
  .map(([gate, f]) => ({ gate, hysteresisMargin: f * gate }));

/** A few own-sound windows (start, length) on a 0..4000 ms timeline. */
const windowsArb = fc.array(
  fc.record({ start: fc.integer({ min: 0, max: 3000 }), length: fc.integer({ min: 1, max: 1500 }) }),
  { maxLength: 5 },
);

describe('voice ducking: the rule', () => {
  // Feature: console-shell, Property 33: While the app plays its own sound the voice gate is raised (now to at least 1.5 times the gate and at least 0.1125; the spec's first rule was 2.5 times and 0.06 above it)
  it('Property 33: the ducked gate is at least DUCK_FACTOR times the gate and at least DUCK_FLOOR, and above the gate', () => {
    expect(DUCK_FACTOR).toBe(1.5);
    expect(DUCK_FLOOR).toBe(0.1125);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (gate) => {
        const ducked = duckedGate(gate);
        expect(ducked).toBeGreaterThanOrEqual(gate * DUCK_FACTOR);
        expect(ducked).toBeGreaterThanOrEqual(DUCK_FLOOR);
        if (gate > 0) expect(ducked).toBeGreaterThan(gate);
        expect(ducked === gate * DUCK_FACTOR || ducked === DUCK_FLOOR).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: console-shell, Property 33: While the app plays its own sound the voice gate is raised (now to at least 1.5 times the gate and at least 0.1125; the spec's first rule was 2.5 times and 0.06 above it)
  it('Property 33: the raised release threshold stays between the normal gate and the ducked gate (sane hysteresis)', () => {
    fc.assert(
      fc.property(settingsArb, (settings) => {
        const ducked = duckedGateSettings(settings);
        const offAt = ducked.gate - ducked.hysteresisMargin;
        expect(ducked.hysteresisMargin).toBeGreaterThanOrEqual(0);
        expect(ducked.hysteresisMargin).toBeLessThan(ducked.gate);
        expect(offAt).toBeGreaterThanOrEqual(settings.gate - 1e-12);
        expect(offAt).toBeGreaterThanOrEqual(settings.gate - settings.hysteresisMargin - 1e-12);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: console-shell, Property 33: While the app plays its own sound the voice gate is raised (now to at least 1.5 times the gate and at least 0.1125; the spec's first rule was 2.5 times and 0.06 above it)
  it('Property 33: outside every own-sound window the gate is the normal one; inside one it is the ducked one', () => {
    fc.assert(
      fc.property(settingsArb, windowsArb, fc.integer({ min: 0, max: 5000 }), (settings, raw, t) => {
        let windows: readonly DuckWindow[] = [];
        for (const w of raw) windows = addDuckWindow(windows, w.start, w.start + w.length, 0);
        const inside = raw.some((w) => t >= w.start && t < w.start + w.length);
        expect(isDucked(windows, t)).toBe(inside);
        expect(gateSettingsAt(settings, windows, t)).toEqual(inside ? duckedGateSettings(settings) : settings);
      }),
      { numRuns: 300 },
    );
  });
});

describe('voice ducking: the sound adapter', () => {
  // Feature: console-shell, Property 34: During the app's own sound a level below the ducked gate never turns the voice on, and a voice at or over it does
  it('Property 34: levels under the ducked gate inside an own-sound window give no raw change to on', async () => {
    await fc.assert(
      fc.asyncProperty(
        settingsArb,
        fc.array(fc.double({ min: 0, max: 0.999, noNaN: true }), { minLength: 1, maxLength: 80 }),
        async (settings, fractions) => {
          const { adapter, clock, mic, raw } = await startSoundAdapter({ initialGate: settings, releaseMs: 0 });
          // The music plays over the whole run.
          adapter.duck(0, (fractions.length + 2) * SAMPLE_INTERVAL_MS);
          const ducked = duckedGate(settings.gate);
          for (const f of fractions) {
            mic.level = f * ducked; // the music in the microphone: over the normal gate, under the ducked one
            clock.tick();
          }
          expect(raw.filter((r) => r.on)).toEqual([]);
        },
      ),
      { numRuns: 150 },
    );
  });

  // Feature: console-shell, Property 34: During the app's own sound a level below the ducked gate never turns the voice on, and a voice at or over it does
  it('Property 34: a voice at or over the ducked gate turns on during the sound, and the normal gate is back after it', async () => {
    await fc.assert(
      // Just over the ducked gate (the fake microphone keeps 32-bit samples, so "at" would round under it).
      fc.asyncProperty(settingsArb, fc.double({ min: 1.001, max: 1.5, noNaN: true }), async (settings, over) => {
        const ducked = duckedGate(settings.gate);
        fc.pre(ducked * over <= 1);
        const { adapter, clock, mic, raw } = await startSoundAdapter({ initialGate: settings, releaseMs: 0 });
        adapter.duck(0, 100);
        mic.level = ducked * over; // a child's voice over the music
        clock.tick(); // 20 ms
        expect(raw).toEqual([{ timestamp: 20, on: true }]);
        mic.level = 0;
        clock.tick(); // 40 ms: off
        while (clock.time < 100) clock.tick();
        mic.level = settings.gate * 1.001; // after the window: the normal gate counts again
        clock.tick();
        expect(raw.map((r) => r.on)).toEqual([true, false, true]);
      }),
      { numRuns: 150 },
    );
  });
});

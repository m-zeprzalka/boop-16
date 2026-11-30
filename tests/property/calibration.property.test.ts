import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  MIN_SEPARATION,
  applySensitivity,
} from '../../skeleton/src/adapters/calibration';
import { applyHysteresis } from '../../skeleton/src/adapters/level-gate';
import { SignalEngine, type FilterSettings, type SignalEvent } from '../../skeleton/src/engine';
import {
  TEST_AREA_MAX_ENTRIES,
  createPanelState,
  reducePanel,
  type PanelState,
} from '../../skeleton/src/console/panel-reducer';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';

const filterArb: fc.Arbitrary<FilterSettings> = fc.record({
  acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
  ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
  holdThresholdMs: fc.integer({ min: 300, max: 5000 }),
});

/** Silence and sound levels on the 0..1 scale that satisfy the minimum separation. */
const levelsArb = fc
  .tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }))
  .filter(([silence, sound]) => sound - silence >= MIN_SEPARATION);

interface Step {
  readonly dt: number;
  readonly on: boolean;
}

/** Raw on/off timeline as a list of (elapsed time, value) steps. */
const timelineArb: fc.Arbitrary<Step[]> = fc.array(
  fc.record({ dt: fc.integer({ min: 0, max: 2500 }), on: fc.boolean() }),
  { maxLength: 60 },
);

/** Feeds the timeline to the engine, then lets time run on so every due event fires. */
function runTimeline(engine: SignalEngine, timeline: readonly Step[]): SignalEvent[] {
  const events: SignalEvent[] = [];
  let t = 0;
  for (const step of timeline) {
    t += step.dt;
    events.push(...engine.setRaw(step.on, t));
  }
  events.push(...engine.advanceTo(t + 10_000));
  return events;
}

describe('Calibration math and silence properties', () => {
  // Feature: therapist-panel, Property 14: Gate monotonicity under sensitivity
  // **Validates: Requirements 8.13**
  it('keeps the gate between the levels and never raises it when sensitivity rises', () => {
    fc.assert(
      fc.property(
        levelsArb,
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 100 }),
        ([silence, sound], a, b) => {
          const s1 = Math.min(a, b);
          const s2 = Math.max(a, b);
          const g1 = applySensitivity(silence, sound, 1 - s1 / 100);
          const g2 = applySensitivity(silence, sound, 1 - s2 / 100);
          const lo = Math.min(silence, sound);
          const hi = Math.max(silence, sound);
          expect(g1).toBeGreaterThanOrEqual(g2);
          expect(g1).toBeGreaterThanOrEqual(lo);
          expect(g1).toBeLessThanOrEqual(hi);
          expect(g2).toBeGreaterThanOrEqual(lo);
          expect(g2).toBeLessThanOrEqual(hi);
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: therapist-panel, Property 15: Silence never produces a Test_Area press
  // **Validates: Requirements 8.14**
  it('produces no press and no Test_Area press entry for levels below the gate', () => {
    const gateArb = fc.double({ min: 0.05, max: 1, noNaN: true });
    const caseArb = gateArb.chain((gate) =>
      fc.record({
        gate: fc.constant(gate),
        marginFraction: fc.double({ min: 0, max: 1, noNaN: true }),
        // Strictly below the gate.
        samples: fc.array(
          fc.tuple(
            fc.integer({ min: 0, max: 500 }),
            fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }).map((x) => x * gate),
          ),
          { maxLength: 80 },
        ),
      }),
    );
    fc.assert(
      fc.property(caseArb, filterArb, ({ gate, marginFraction, samples }, filters) => {
        const settings = { gate, hysteresisMargin: marginFraction * gate };
        const engine = new SignalEngine(filters);
        let panel: PanelState = reducePanel(createPanelState(DEFAULT_CONSOLE_SETTINGS), {
          type: 'open',
          nowMs: 0,
        });
        let on = false;
        let t = 0;
        const events: SignalEvent[] = [];
        for (const [dt, level] of samples) {
          t += dt;
          expect(level).toBeLessThan(gate);
          on = applyHysteresis(on, level, settings);
          events.push(...engine.setRaw(on, t));
          events.push(...engine.advanceTo(t));
        }
        events.push(...engine.advanceTo(t + 10_000));
        for (const e of events) {
          if (e.type === 'press') {
            panel = reducePanel(panel, {
              type: 'testEntryAdded',
              entry: { kind: 'press', atMs: e.timestamp },
            });
          }
        }
        expect(on).toBe(false);
        expect(events.filter((e) => e.type === 'press')).toHaveLength(0);
        expect(engine.pressCount).toBe(0);
        expect(panel.testArea.filter((e) => e.kind === 'press')).toHaveLength(0);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: therapist-panel, Property 16: Test_Area press count equals the signal engine's press count
  // **Validates: Requirements 9.9**
  it('records one Test_Area press per engine press, bounded by the 10 newest', () => {
    fc.assert(
      fc.property(timelineArb, filterArb, (timeline, filters) => {
        const engine = new SignalEngine(filters);
        const events = runTimeline(engine, timeline);
        let panel: PanelState = reducePanel(createPanelState(DEFAULT_CONSOLE_SETTINGS), {
          type: 'open',
          nowMs: 0,
        });
        for (const e of events) {
          if (e.type === 'press') {
            panel = reducePanel(panel, {
              type: 'testEntryAdded',
              entry: { kind: 'press', atMs: e.timestamp },
            });
          }
        }
        const enginePresses = events.filter((e) => e.type === 'press').length;
        expect(enginePresses).toBe(engine.pressCount);
        const shown = panel.testArea.filter((e) => e.kind === 'press').length;
        expect(shown).toBe(Math.min(enginePresses, TEST_AREA_MAX_ENTRIES));
      }),
      { numRuns: 200 },
    );
  });
});

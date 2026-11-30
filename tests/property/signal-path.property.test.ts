import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { SignalEngine, type FilterSettings, type SignalEvent } from '../../skeleton/src/engine/signal-engine';
import {
  createSignalGate,
  gatePanelChange,
  gateRaw,
  gateSignalEvents,
} from '../../skeleton/src/console/signal-gate';
import { acceptsGameSignals, createPanelState, reducePanel } from '../../skeleton/src/console/panel-reducer';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';
import { createSessionTracker, updateSessionTracker } from '../../skeleton/src/session/session-tracker';

const RUNS = { numRuns: 300 };

const filters: fc.Arbitrary<FilterSettings> = fc.record({
  acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
  ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
  holdThresholdMs: fc.integer({ min: 300, max: 5000 }),
});

type Step = { readonly dt: number; readonly kind: 'raw' | 'panel' | 'idle' };

// Fake monotonic clock: each step moves time forward by dt (0 allowed).
const steps: fc.Arbitrary<Step[]> = fc.array(
  fc.record({
    dt: fc.oneof(fc.integer({ min: 0, max: 300 }), fc.integer({ min: 0, max: 4000 })),
    kind: fc.constantFrom<Step['kind']>('raw', 'raw', 'panel', 'idle'),
  }),
  { maxLength: 60 },
);

interface Run {
  readonly delivered: SignalEvent[];
  readonly repetitions: number;
  readonly enginePresses: number;
  /** Times at which the panel opened or closed, with the new state. */
  readonly transitions: { at: number; open: boolean }[];
}

/** The wiring contract of signal-gate.ts, driven by a fake clock. */
function runPipeline(settings: FilterSettings, timeline: readonly Step[]): Run {
  const engine = new SignalEngine(settings);
  let panel = createPanelState(DEFAULT_CONSOLE_SETTINGS);
  let gate = createSignalGate();
  let tracker = createSessionTracker();
  const delivered: SignalEvent[] = [];
  const transitions: { at: number; open: boolean }[] = [];
  let raw = false;
  let now = 0;

  const route = (events: readonly SignalEvent[], elapsedMs: number): void => {
    const r = gateSignalEvents(gate, events, !acceptsGameSignals(panel));
    gate = r.state;
    delivered.push(...r.gameEvents);
    if (acceptsGameSignals(panel)) tracker = updateSessionTracker(tracker, r.gameEvents, elapsedMs);
  };

  for (const step of timeline) {
    now += step.dt;
    route(engine.advanceTo(now), step.dt);
    if (step.kind === 'raw') {
      raw = !raw;
      const g = gateRaw(gate, raw, !acceptsGameSignals(panel));
      gate = g.state;
      route(engine.setRaw(g.on, now), 0);
    } else if (step.kind === 'panel') {
      panel = reducePanel(panel, acceptsGameSignals(panel) ? { type: 'open', nowMs: now } : { type: 'close' });
      const open = !acceptsGameSignals(panel);
      const c = gatePanelChange(gate, open, now);
      gate = c.state;
      transitions.push({ at: now, open });
      // The synthetic release goes to the game path and the tracker.
      delivered.push(...c.gameEvents);
      tracker = updateSessionTracker(tracker, c.gameEvents, 0);
      // The game-path engine is told the signal is off while the panel is open.
      if (open) route(engine.setRaw(false, now), 0);
    }
  }
  return { delivered, repetitions: tracker.summary.repetitions, enginePresses: engine.pressCount, transitions };
}

/** Reference: a fresh engine fed only the raw level restricted to closed intervals. */
function referenceEvents(settings: FilterSettings, timeline: readonly Step[]): SignalEvent[] {
  const engine = new SignalEngine(settings);
  const out: SignalEvent[] = [];
  let raw = false;
  let open = false;
  let suppressed = false; // raw was on when the panel closed
  let effective = false;
  let now = 0;
  const apply = (): void => {
    const next = raw && !open && !suppressed;
    if (next !== effective) {
      effective = next;
      out.push(...engine.setRaw(next, now));
    }
  };
  for (const step of timeline) {
    now += step.dt;
    out.push(...engine.advanceTo(now));
    if (step.kind === 'raw') {
      raw = !raw;
      if (!raw) suppressed = false;
      apply();
    } else if (step.kind === 'panel') {
      open = !open;
      suppressed = !open && raw;
      apply();
    }
  }
  return out;
}

describe('signal path properties', () => {
  // Feature: therapist-panel, Property 1: Game_Signal_Path sees exactly the closed-panel events, plus the forced release
  it('Property 1: game path sees exactly the closed-panel events, plus the forced release', () => {
    // **Validates: Requirements 2.1, 2.2, 2.3, 2.8, 11.9, 11.12, 14.8**
    fc.assert(
      fc.property(filters, steps, (settings, timeline) => {
        const run = runPipeline(settings, timeline);
        expect(run.delivered).toEqual(referenceEvents(settings, timeline));

        // Nothing is delivered inside an open interval. Boundary rule: events stamped exactly at an
        // open instant were reached before the panel opened (the press that falls due there, then the
        // forced release), so they belong to the closed side.
        for (const e of run.delivered) {
          if (run.transitions.some((tr) => tr.open && tr.at === e.timestamp)) continue;
          let open = false;
          for (const tr of run.transitions) {
            if (tr.at > e.timestamp) break;
            open = tr.open;
          }
          expect(open).toBe(false);
        }
        // Presses and releases alternate (never two presses without a release between).
        let on = false;
        for (const e of run.delivered) {
          if (e.type === 'press') {
            expect(on).toBe(false);
            on = true;
          } else if (e.type === 'release') {
            expect(on).toBe(true);
            on = false;
          }
        }
      }),
      RUNS,
    );
  });

  // Feature: therapist-panel, Property 18: Session repetition count equals accepted presses delivered while the panel is closed
  it('Property 18: session repetition count equals accepted presses delivered while the panel is closed', () => {
    // **Validates: Requirements 11.9, 11.12**
    fc.assert(
      fc.property(filters, steps, (settings, timeline) => {
        const run = runPipeline(settings, timeline);
        const deliveredPresses = run.delivered.filter((e) => e.type === 'press').length;
        expect(run.repetitions).toBe(deliveredPresses);
        expect(run.enginePresses).toBe(deliveredPresses);
      }),
      RUNS,
    );
  });
});

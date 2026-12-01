import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  acceptsGameSignals,
  createPanelState,
  reducePanel,
  TEST_AREA_MAX_ENTRIES,
  type PanelEvent,
  type PanelState,
} from '../../skeleton/src/console/panel-reducer';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';

const RUNS = { numRuns: 200 };

const reason = fc.constantFrom('insufficient-separation', 'insufficient-samples' as const) as fc.Arbitrary<
  'insufficient-separation' | 'insufficient-samples'
>;
const phase = fc.constantFrom('silence', 'sound') as fc.Arbitrary<'silence' | 'sound'>;
const wideNumber = fc.oneof(
  fc.integer({ min: -10_000, max: 10_000 }),
  fc.double({ min: -1e6, max: 1e6, noNaN: true }),
  fc.constantFrom(Infinity, -Infinity, 0, 1, 100, 500, 5000),
);

const settingChanged: fc.Arbitrary<PanelEvent> = fc.oneof(
  fc.record({
    type: fc.constant('settingChanged' as const),
    field: fc.constantFrom(
      'scanIntervalMs',
      'repetitionTarget',
      'acceptanceDelayMs',
      'ignoreRepeatMs',
      'holdThresholdMs',
      'volume',
      'sensitivity',
    ),
    value: wideNumber,
  }),
  fc.record({
    type: fc.constant('settingChanged' as const),
    field: fc.constantFrom('highContrast', 'reducedMotion'),
    value: fc.boolean(),
  }),
  fc.record({
    type: fc.constant('settingChanged' as const),
    field: fc.constant('signalSource'),
    value: fc.constantFrom('press', 'sound', 'bogus'),
  }),
  fc.record({
    type: fc.constant('settingChanged' as const),
    field: fc.constant('language'),
    value: fc.constantFrom('en', 'pl', 'xx'),
  }),
  fc.record({
    type: fc.constant('settingChanged' as const),
    field: fc.constant('stepReveal'),
    value: fc.constantFrom('none', 'numbers', 'letters', 'animals', 'words'),
  }),
) as fc.Arbitrary<PanelEvent>;

const calibrationEvents: fc.Arbitrary<PanelEvent> = fc.oneof(
  fc.constant({ type: 'calibrationStarted' } as PanelEvent),
  fc.record({ type: fc.constant('calibrationProgress' as const), phase, progress: wideNumber }),
  fc.record({
    type: fc.constant('calibrationFinished' as const),
    silenceLevel: fc.double({ min: 0, max: 1, noNaN: true }),
    soundLevel: fc.double({ min: 0, max: 1, noNaN: true }),
  }),
  fc.record({ type: fc.constant('calibrationFailed' as const), reason }),
);

const linkEvents: fc.Arbitrary<PanelEvent> = fc.constantFrom(
  { type: 'linkCopied' } as PanelEvent,
  { type: 'linkCopyFailed' } as PanelEvent,
);

const baseEvent: fc.Arbitrary<PanelEvent> = fc.oneof(
  fc.record({ type: fc.constant('open' as const), nowMs: fc.nat({ max: 1_000_000 }) }),
  fc.constant({ type: 'close' } as PanelEvent),
  settingChanged,
  calibrationEvents,
  linkEvents,
  fc.record({
    type: fc.constant('testEntryAdded' as const),
    entry: fc.record({ kind: fc.constantFrom('press', 'hold' as const), atMs: fc.nat({ max: 1_000_000 }) }),
  }) as fc.Arbitrary<PanelEvent>,
  fc.record({ type: fc.constant('testReset' as const), nowMs: fc.nat({ max: 1_000_000 }) }),
  fc.record({ type: fc.constant('rawSignalChanged' as const), on: fc.boolean() }),
);

const events = fc.array(baseEvent, { maxLength: 60 });

function fold(seq: readonly PanelEvent[]): PanelState[] {
  const states: PanelState[] = [createPanelState(DEFAULT_CONSOLE_SETTINGS)];
  for (const e of seq) states.push(reducePanel(states[states.length - 1]!, e));
  return states;
}

// Feature: therapist-panel, Property 2: Panel-closed predicate is exactly the closed screen
describe('Property 2: panel-closed predicate', () => {
  it('acceptsGameSignals equals screen === closed for every reachable state', () => {
    // **Validates: Requirements 10.10**
    fc.assert(
      fc.property(events, (seq) => {
        for (const s of fold(seq)) expect(acceptsGameSignals(s)).toBe(s.screen === 'closed');
      }),
      RUNS,
    );
  });
});

// Feature: therapist-panel, Property 3: Panel_Reducer keeps settings in range after any event sequence
describe('Property 3: settings stay in range', () => {
  it('every numeric field is an in-range integer and every enum is valid at every step', () => {
    // **Validates: Requirements 10.7**
    fc.assert(
      fc.property(events, (seq) => {
        for (const { settings: s } of fold(seq)) {
          const inRange = (v: number, min: number, max: number) =>
            Number.isInteger(v) && v >= min && v <= max;
          expect(inRange(s.scanIntervalMs, 500, 5000)).toBe(true);
          expect(inRange(s.repetitionTarget, 1, 100)).toBe(true);
          expect(inRange(s.acceptanceDelayMs, 0, 2000)).toBe(true);
          expect(inRange(s.ignoreRepeatMs, 0, 3000)).toBe(true);
          expect(inRange(s.holdThresholdMs, 300, 5000)).toBe(true);
          expect(inRange(s.volume, 0, 100)).toBe(true);
          expect(inRange(s.sensitivity, 0, 100)).toBe(true);
          expect(['press', 'sound']).toContain(s.signalSource);
          expect(['en', 'pl']).toContain(s.language);
          expect(['none', 'numbers', 'letters', 'animals']).toContain(s.stepReveal);
          expect(typeof s.highContrast).toBe('boolean');
          expect(typeof s.reducedMotion).toBe('boolean');
        }
      }),
      RUNS,
    );
  });
});

// Feature: therapist-panel, Property 4: Test_Area log never exceeds 10 entries and keeps newest-first order
describe('Property 4: Test_Area log bound and order', () => {
  it('holds at most 10 entries, newest first, and is emptied by open and testReset', () => {
    // **Validates: Requirements 10.8, 9.4**
    fc.assert(
      fc.property(events, (raw) => {
        // Stamp each added entry with its position in the sequence, so "added earlier" is observable.
        const seq = raw.map((e, i): PanelEvent =>
          e.type === 'testEntryAdded' ? { ...e, entry: { ...e.entry, atMs: i } } : e,
        );
        const states = fold(seq);
        states.forEach((s, i) => {
          expect(s.testArea.length).toBeLessThanOrEqual(TEST_AREA_MAX_ENTRIES);
          for (let a = 0; a < s.testArea.length - 1; a++) {
            expect(s.testArea[a]!.atMs).toBeGreaterThan(s.testArea[a + 1]!.atMs);
          }
          const e = seq[i - 1];
          if (e && states[i - 1]!.screen === 'open' && e.type === 'testReset') expect(s.testArea).toEqual([]);
          if (e && states[i - 1]!.screen === 'closed' && e.type === 'open') expect(s.testArea).toEqual([]);
        });
      }),
      RUNS,
    );
  });
});

// Feature: therapist-panel, Property 5: Calibration is reported running only while the panel is open
describe('Property 5: calibration running only while open', () => {
  it('running implies open, and close always leaves calibration non-running', () => {
    // **Validates: Requirements 10.9, 8.11**
    fc.assert(
      fc.property(events, (seq) => {
        const states = fold(seq);
        states.forEach((s, i) => {
          if (s.calibration.kind === 'running') expect(s.screen).toBe('open');
          if (i > 0 && seq[i - 1]!.type === 'close') {
            expect(s.screen).toBe('closed');
            expect(s.calibration.kind).not.toBe('running');
          }
        });
      }),
      RUNS,
    );
  });

  it('close cancels a running calibration to idle', () => {
    // **Validates: Requirements 10.4, 8.11**
    fc.assert(
      fc.property(events, (seq) => {
        const before = fold([...seq, { type: 'open', nowMs: 0 }, { type: 'calibrationStarted' }]).pop()!;
        expect(before.calibration.kind).toBe('running');
        expect(reducePanel(before, { type: 'close' }).calibration).toEqual({ kind: 'idle' });
      }),
      RUNS,
    );
  });
});

// Feature: therapist-panel, Property 6: Unhandled events leave the screen and calibration shape unchanged
describe('Property 6: unhandled events keep screen and calibration', () => {
  const closedOnlyUnhandled = fc.oneof(
    calibrationEvents,
    linkEvents,
    fc.record({
      type: fc.constant('testEntryAdded' as const),
      entry: fc.record({ kind: fc.constantFrom('press', 'hold' as const), atMs: fc.nat() }),
    }) as fc.Arbitrary<PanelEvent>,
    fc.record({ type: fc.constant('testReset' as const), nowMs: fc.nat() }),
  );

  it('events not defined while closed change neither screen nor calibration', () => {
    // **Validates: Requirements 10.6**
    fc.assert(
      fc.property(events, closedOnlyUnhandled, (seq, event) => {
        const state = fold(seq).pop()!;
        fc.pre(state.screen === 'closed');
        const next = reducePanel(state, event);
        expect(next.screen).toBe('closed');
        expect(next.calibration).toEqual(state.calibration);
      }),
      RUNS,
    );
  });

  it('open while already open changes neither screen nor calibration', () => {
    // **Validates: Requirements 10.6**
    fc.assert(
      fc.property(events, fc.nat(), (seq, nowMs) => {
        const state = fold(seq).pop()!;
        fc.pre(state.screen === 'open');
        const next = reducePanel(state, { type: 'open', nowMs });
        expect(next.screen).toBe('open');
        expect(next.calibration).toEqual(state.calibration);
      }),
      RUNS,
    );
  });
});

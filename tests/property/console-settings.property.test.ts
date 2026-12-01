import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { SONG_IDS, clampConsoleSettings } from '../../skeleton/src/settings/console-settings';
import {
  DEFAULT_CONSOLE_SETTINGS,
  decodeConsoleSettings,
  encodeConsoleSettings,
  type ConsoleSettings,
} from '../../skeleton/src/settings/console-settings';

const settingsArb: fc.Arbitrary<ConsoleSettings> = fc.record({
  signalSource: fc.constantFrom('press' as const, 'sound' as const, 'motion' as const, 'face' as const),
  scanning: fc.boolean(),
  motionControl: fc.boolean(),
  scanIntervalMs: fc.integer({ min: 500, max: 5000 }),
  repetitionTarget: fc.integer({ min: 1, max: 100 }),
  language: fc.constantFrom('en' as const, 'pl' as const),
  highContrast: fc.boolean(),
  reducedMotion: fc.boolean(),
  acceptanceDelayMs: fc.integer({ min: 0, max: 2000 }),
  ignoreRepeatMs: fc.integer({ min: 0, max: 3000 }),
  holdThresholdMs: fc.integer({ min: 300, max: 5000 }),
  volume: fc.integer({ min: 0, max: 100 }),
  sensitivity: fc.integer({ min: 0, max: 100 }),
  stepReveal: fc.constantFrom('none' as const, 'numbers' as const, 'letters' as const, 'animals' as const),
  motionAngle: fc.integer({ min: 10, max: 90 }),
  timingWindow: fc.integer({ min: 20, max: 100 }),
  bigScreen: fc.boolean(),
  theme: fc.constantFrom('night' as const, 'day' as const),
  repetitionsAuto: fc.boolean(),
  gameSpeed: fc.integer({ min: 40, max: 160 }),
  song: fc.constantFrom(...SONG_IDS),
  faceGesture: fc.constantFrom('mouth' as const, 'eyes' as const),
  faceSensitivity: fc.integer({ min: 0, max: 100 }),
}).map((s) => clampConsoleSettings(s));

const ctxArb = fc.record({
  prefersReducedMotion: fc.boolean(),
});

const KEYS = ['v', 'src', 'scanning', 'motion', 'scan', 'reps', 'contrast', 'delay', 'repeat', 'hold', 'vol', 'sens', 'reveal', 'angle', 'win', 'big', 'theme', 'speed', 'song', 'gesture', 'fsens', 'foo', 'lang', 'reducedMotion'];
const valueArb = fc.oneof(
  fc.integer({ min: -100000, max: 100000 }).map(String),
  fc.constantFrom(
    'press', 'sound', 'motion', 'face', 'blow', 'mouth', 'eyes', 'en', 'pl', '1', '0', 'true', 'false', '', 'abc', '1e9', 'NaN', 'Infinity', '%E0%A4%A', '-0.5',
    'none', 'numbers', 'letters', 'NUMBERS', 'letters%20',
  ),
  fc.string(),
);
const pairsArb = (keys: string[]) =>
  fc
    .array(fc.tuple(fc.constantFrom(...keys), valueArb), { maxLength: 12 })
    .map((pairs) => pairs.map(([k, v]) => `${k}=${v}`).join('&'));

function inRange(s: ConsoleSettings): boolean {
  const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
  return (
    (s.signalSource === 'press' || s.signalSource === 'sound' || s.signalSource === 'face' || (s.signalSource === 'motion' && s.motionControl)) &&
    typeof s.scanning === 'boolean' &&
    typeof s.motionControl === 'boolean' &&
    (s.language === 'en' || s.language === 'pl') &&
    typeof s.highContrast === 'boolean' &&
    typeof s.reducedMotion === 'boolean' &&
    int(s.scanIntervalMs, 500, 5000) &&
    int(s.repetitionTarget, 1, 100) &&
    int(s.acceptanceDelayMs, 0, 2000) &&
    int(s.ignoreRepeatMs, 0, 3000) &&
    int(s.holdThresholdMs, 300, 5000) &&
    int(s.volume, 0, 100) &&
    int(s.sensitivity, 0, 100) &&
    (s.stepReveal === 'none' || s.stepReveal === 'numbers' || s.stepReveal === 'letters' || s.stepReveal === 'animals') &&
    (s.faceGesture === 'mouth' || s.faceGesture === 'eyes') &&
    int(s.faceSensitivity, 0, 100)
  );
}

describe('Settings_Codec properties', () => {
  // Feature: console-shell, Property 14: Settings encode/decode round trip
  // **Validates: Requirements 12.4, 12.8**
  it('Property 14: round trip, mandatory keys, defaults omitted', () => {
    fc.assert(
      fc.property(settingsArb, ctxArb, (settings, ctx) => {
        const query = encodeConsoleSettings(settings);
        expect(decodeConsoleSettings(query, ctx)).toEqual(settings);
        const params = new URLSearchParams(query);
        expect(params.get('v')).toBe('1');
        expect(params.has('lang')).toBe(true);
        expect(params.has('reducedMotion')).toBe(true);
        const map: Record<string, keyof ConsoleSettings> = {
          src: 'signalSource',
          scan: 'scanIntervalMs',
          contrast: 'highContrast',
          delay: 'acceptanceDelayMs',
          repeat: 'ignoreRepeatMs',
          hold: 'holdThresholdMs',
          vol: 'volume',
          sens: 'sensitivity',
          reveal: 'stepReveal',
          gesture: 'faceGesture',
          fsens: 'faceSensitivity',
        };
        // The length is in the link exactly when the therapist set one (not automatic).
        expect(params.has('reps')).toBe(!settings.repetitionsAuto);
        for (const [key, field] of Object.entries(map)) {
          if (settings[field] === DEFAULT_CONSOLE_SETTINGS[field]) {
            expect(params.has(key)).toBe(false);
          } else {
            expect(params.has(key)).toBe(true);
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  // Feature: console-shell, Property 15: Settings decode is total and always in range
  // **Validates: Requirements 12.6, 12.9**
  it('Property 15: decode of arbitrary strings is in range', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.string({ unit: 'binary' }), pairsArb(KEYS)), ctxArb, (query, ctx) => {
        expect(inRange(decodeConsoleSettings(query, ctx))).toBe(true);
        expect(inRange(decodeConsoleSettings('?' + query, ctx))).toBe(true);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: console-shell, Property 16: Without a lang value the console is in English; reduced motion falls back to the context
  // **Validates: Requirements 12.7, 12.12**
  it('Property 16: language defaults to English and reducedMotion falls back to the context', () => {
    const keys = KEYS.filter((k) => k !== 'lang' && k !== 'reducedMotion');
    fc.assert(
      fc.property(pairsArb(keys), ctxArb, (query, ctx) => {
        const s = decodeConsoleSettings(query, ctx);
        expect(s.language).toBe('en');
        expect(s.reducedMotion).toBe(ctx.prefersReducedMotion);
      }),
      { numRuns: 100 },
    );
  });
});

// therapist-panel: generators that always include both bounds of every range.
const rangeArb = (min: number, max: number) =>
  fc.oneof(fc.constant(min), fc.constant(max), fc.integer({ min, max }));

const fullRangeSettingsArb: fc.Arbitrary<ConsoleSettings> = fc.record({
  signalSource: fc.constantFrom('press' as const, 'sound' as const, 'motion' as const, 'face' as const),
  scanning: fc.boolean(),
  motionControl: fc.boolean(),
  scanIntervalMs: rangeArb(500, 5000),
  repetitionTarget: rangeArb(1, 100),
  language: fc.constantFrom('en' as const, 'pl' as const),
  highContrast: fc.boolean(),
  reducedMotion: fc.boolean(),
  acceptanceDelayMs: rangeArb(0, 2000),
  ignoreRepeatMs: rangeArb(0, 3000),
  holdThresholdMs: rangeArb(300, 5000),
  volume: rangeArb(0, 100),
  sensitivity: rangeArb(0, 100),
  stepReveal: fc.constantFrom('none' as const, 'numbers' as const, 'letters' as const),
  motionAngle: rangeArb(10, 90),
  timingWindow: rangeArb(20, 100),
  bigScreen: fc.boolean(),
  theme: fc.constantFrom('night' as const, 'day' as const),
  repetitionsAuto: fc.boolean(),
  gameSpeed: fc.integer({ min: 40, max: 160 }),
  song: fc.constantFrom(...SONG_IDS),
  faceGesture: fc.constantFrom('mouth' as const, 'eyes' as const),
  faceSensitivity: rangeArb(0, 100),
}).map((s) => clampConsoleSettings(s));

const WRITE_ORDER = ['v', 'src', 'scanning', 'motion', 'scan', 'reps', 'lang', 'contrast', 'reducedMotion', 'delay', 'repeat', 'hold', 'vol', 'sens', 'reveal', 'angle', 'win', 'big', 'theme', 'speed', 'song', 'gesture', 'fsens'];

describe('Settings_Codec properties (therapist-panel)', () => {
  // Feature: therapist-panel, Property 7: Settings encode/decode round trip (extended fields)
  // **Validates: Requirements 5.12**
  it('Property 7: round trip over full ranges including bounds', () => {
    fc.assert(
      fc.property(fullRangeSettingsArb, ctxArb, (settings, ctx) => {
        expect(decodeConsoleSettings(encodeConsoleSettings(settings), ctx)).toEqual(settings);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: therapist-panel, Property 8: Settings decode is total, in range, and never throws
  // **Validates: Requirements 5.13**
  it('Property 8: decode never throws and is always in range', () => {
    const names = [...KEYS, 'unknown', 'x', ''];
    const repeated = pairsArb(names).chain((q) => fc.constantFrom(q, `${q}&${q}`, `${q}&v=1&v=2&src=sound`, `${q}&%E0%A4%A=1&%=%`));
    fc.assert(
      fc.property(
        fc.oneof(fc.string(), fc.string({ unit: 'binary' }), fc.constantFrom('', '?', '&&&', '%', '%E0%A4%A', 'a=%zz'), repeated),
        ctxArb,
        (query, ctx) => {
          let result: ConsoleSettings | undefined;
          expect(() => {
            result = decodeConsoleSettings(query, ctx);
          }).not.toThrow();
          expect(inRange(result as ConsoleSettings)).toBe(true);
        },
      ),
      { numRuns: 300 },
    );
  });

  // Feature: therapist-panel, Property 9: Settings decode is idempotent through the canonical form
  // **Validates: Requirements 5.14**
  it('Property 9: encode, decode, encode equals encode once', () => {
    fc.assert(
      fc.property(fullRangeSettingsArb, ctxArb, (settings, ctx) => {
        const once = encodeConsoleSettings(settings);
        const twice = encodeConsoleSettings(decodeConsoleSettings(once, ctx));
        expect(twice).toBe(once);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: therapist-panel, Property 10: Settings parameters are written in a fixed order
  // **Validates: Requirements 5.15, 4.8**
  it('Property 10: equal settings give identical queries; parameters follow the fixed order', () => {
    fc.assert(
      fc.property(fullRangeSettingsArb, (settings) => {
        const query = encodeConsoleSettings(settings);
        expect(encodeConsoleSettings({ ...settings })).toBe(query);

        const names = query.split('&').map((p) => p.split('=')[0] ?? '');
        const indexes = names.map((n) => WRITE_ORDER.indexOf(n));
        expect(indexes.every((i) => i >= 0)).toBe(true);
        expect([...indexes].sort((a, b) => a - b)).toEqual(indexes);
        expect(new Set(names).size).toBe(names.length);
        expect(names.slice(0, 1)).toEqual(['v']);
        expect(names).toContain('lang');
        expect(names).toContain('reducedMotion');
      }),
      { numRuns: 200 },
    );
  });
});

const STEP_REVEALS = ['none', 'numbers', 'letters', 'animals'] as const;
const revealSettingsArb: fc.Arbitrary<ConsoleSettings> = fc
  .tuple(fullRangeSettingsArb, fc.constantFrom(...STEP_REVEALS))
  .map(([settings, stepReveal]) => ({ ...settings, stepReveal }));
const revealValueArb = fc.oneof(
  fc.constantFrom(...STEP_REVEALS, '', 'foo', 'NONE', 'Numbers', 'letters ', 'Animals', 'animal', '1', '%E0%A4%A', 'letters%26'),
  fc.string(),
);

describe('Settings_Codec properties (ghost-hop)', () => {
  // Feature: ghost-hop, Property 12: Settings round-trip and decode safely with stepReveal
  // **Validates: Requirements 8.2, 8.3, 8.5, 8.6, 8.7**
  it('Property 12: stepReveal round-trips, is idempotent and always decodes to a valid value', () => {
    fc.assert(
      fc.property(revealSettingsArb, ctxArb, pairsArb(KEYS), revealValueArb, (settings, ctx, rest, reveal) => {
        const once = encodeConsoleSettings(settings);
        expect(decodeConsoleSettings(once, ctx)).toEqual(settings);
        expect(encodeConsoleSettings(decodeConsoleSettings(once, ctx))).toBe(once);
        expect(new URLSearchParams(once).get('reveal')).toBe(settings.stepReveal === 'letters' ? null : settings.stepReveal);

        for (const query of [rest, `reveal=${reveal}&${rest}`, `${rest}&reveal=${reveal}`]) {
          let decoded: ConsoleSettings | undefined;
          expect(() => {
            decoded = decodeConsoleSettings(query, ctx);
          }).not.toThrow();
          expect(STEP_REVEALS).toContain(decoded!.stepReveal);
        }
        const first = decodeConsoleSettings(`v=1&reveal=${encodeURIComponent(reveal)}`, ctx).stepReveal;
        expect(first).toBe((STEP_REVEALS as readonly string[]).includes(reveal) ? reveal : 'letters');
      }),
      { numRuns: 200 },
    );
  });
});

describe('Settings_Codec: scanning and the ways to play', () => {
  // Feature: console-shell, Property 24: Scanning and the ways to play survive the link; blowing never comes back
  // **Validates: Requirements 29.1, 34.1, 34.2**
  it('Property 24: scanning and phone movement round-trip, a motion source needs motion on, and blow decodes to the voice', () => {
    fc.assert(
      fc.property(settingsArb, ctxArb, fc.boolean(), fc.boolean(), (settings, ctx, scanning, motionControl) => {
        const s = clampConsoleSettings({ ...settings, scanning, motionControl });
        const back = decodeConsoleSettings(encodeConsoleSettings(s), ctx);
        expect(back.scanning).toBe(scanning);
        expect(back.motionControl).toBe(motionControl);
        if (back.signalSource === 'motion') expect(back.motionControl).toBe(true);
        const blow = decodeConsoleSettings(`v=1&src=blow&scanning=${scanning ? 1 : 0}`, ctx);
        expect(blow.signalSource).toBe('sound');
        expect(blow.scanning).toBe(scanning);
      }),
      { numRuns: 200 },
    );
  });
});

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { SONG_IDS, clampConsoleSettings } from '../../skeleton/src/settings/console-settings';
import {
  decodeConsoleSettings,
  encodeConsoleSettings,
  isSettingsLink,
  type ConsoleSettings,
} from '../../skeleton/src/settings/console-settings';
import { resolveConsoleSettings } from '../../skeleton/src/settings/settings-resolver';
import {
  SETTINGS_STORAGE_KEY,
  readStoredSettingsText,
  writeStoredSettingsText,
  type StorageLike,
} from '../../skeleton/src/settings/settings-store';

/** In-memory StorageLike fake. */
function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => (data.has(key) ? (data.get(key) as string) : null),
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const RUNS = { numRuns: 200 };

const settingsArb: fc.Arbitrary<ConsoleSettings> = fc.record({
  signalSource: fc.constantFrom('press' as const, 'sound' as const, 'motion' as const),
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
  stepReveal: fc.constantFrom('none' as const, 'numbers' as const, 'letters' as const),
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

const KEYS = ['v', 'src', 'scanning', 'motion', 'scan', 'reps', 'contrast', 'delay', 'repeat', 'hold', 'vol', 'sens', 'reveal', 'foo', 'lang', 'reducedMotion'];
const valueArb = fc.oneof(
  fc.integer({ min: -100000, max: 100000 }).map(String),
  fc.constantFrom(
    'press', 'sound', 'motion', 'blow', 'en', 'pl', '1', '0', 'true', 'false', '', 'abc', '1e9', 'NaN', 'Infinity', '%E0%A4%A', '-0.5',
    'none', 'numbers', 'letters',
  ),
  fc.string(),
);
const messyQueryArb = fc
  .array(fc.tuple(fc.constantFrom(...KEYS), valueArb), { maxLength: 12 })
  .map((pairs) => pairs.map(([k, v]) => `${k}=${v}`).join('&'));

/** Any text: messy key=value pairs or raw strings. */
const anyTextArb = fc.oneof(messyQueryArb, fc.string(), fc.string({ unit: 'binary' }));

/** A query that is a Settings_Link: valid v=1 plus messy extra pairs. */
const linkQueryArb = fc
  .tuple(messyQueryArb, fc.boolean())
  .map(([rest, leadingQuestion]) => (leadingQuestion ? '?' : '') + 'v=1' + (rest === '' ? '' : '&' + rest))
  .filter(isSettingsLink);

/** A query that is not a Settings_Link. */
const nonLinkQueryArb = anyTextArb.filter((q) => !isSettingsLink(q));

function inRange(s: ConsoleSettings): boolean {
  const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
  return (
    (s.signalSource === 'press' || s.signalSource === 'sound' || (s.signalSource === 'motion' && s.motionControl)) &&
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
    (s.stepReveal === 'none' || s.stepReveal === 'numbers' || s.stepReveal === 'letters')
  );
}

describe('Settings_Resolver and Settings_Store properties', () => {
  // Feature: therapist-panel, Property 11: Resolver round trip through storage with an empty query string
  // **Validates: Requirements 7.11**
  it('Property 11: stored encoding resolves back to the same settings', () => {
    fc.assert(
      fc.property(settingsArb, ctxArb, (settings, ctx) => {
        const storage = createMemoryStorage();
        writeStoredSettingsText(storage, encodeConsoleSettings(settings));
        expect([...storage.data.keys()]).toEqual([SETTINGS_STORAGE_KEY]);
        const stored = readStoredSettingsText(storage);
        expect(resolveConsoleSettings('', stored, ctx)).toEqual(settings);
      }),
      RUNS,
    );
  });

  // Feature: therapist-panel, Property 12: A Settings_Link always wins over stored settings
  // **Validates: Requirements 7.12**
  it('Property 12: a Settings_Link wins over any stored text', () => {
    fc.assert(
      fc.property(
        linkQueryArb,
        fc.oneof(anyTextArb, settingsArb.map(encodeConsoleSettings), fc.constant(null)),
        ctxArb,
        (query, stored, ctx) => {
          const storage = createMemoryStorage();
          if (stored !== null) writeStoredSettingsText(storage, stored);
          const result = resolveConsoleSettings(query, readStoredSettingsText(storage), ctx);
          expect(result).toEqual(decodeConsoleSettings(query, ctx));
        },
      ),
      RUNS,
    );
  });

  // Feature: therapist-panel, Property 13: A corrupt stored settings text still resolves to in-range settings
  // **Validates: Requirements 7.7**
  it('Property 13: any stored text with a non-link query resolves in range', () => {
    fc.assert(
      fc.property(nonLinkQueryArb, anyTextArb, ctxArb, (query, stored, ctx) => {
        const storage = createMemoryStorage();
        writeStoredSettingsText(storage, stored);
        const result = resolveConsoleSettings(query, readStoredSettingsText(storage), ctx);
        expect(inRange(result)).toBe(true);
      }),
      RUNS,
    );
  });
});

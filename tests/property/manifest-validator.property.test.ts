import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';

// Each field arbitrary yields { value, valid } where `valid` is known by construction
// from the structural rule of Requirement 2.7. `value` undefined means "field absent".
interface Field {
  readonly value: unknown;
  readonly valid: boolean;
}

const word = fc.stringMatching(/^[a-z0-9]{1,6}$/);
const okId: fc.Arbitrary<Field> = fc
  .array(word, { minLength: 1, maxLength: 4 })
  .map((parts) => ({ value: parts.join('-'), valid: true }));
const badId: fc.Arbitrary<Field> = fc.oneof(
  fc.constant(''),
  word.map((w) => w.toUpperCase() + 'X'),
  word.map((w) => `${w}_${w}`),
  word.map((w) => `-${w}`),
  word.map((w) => `${w}--${w}`),
  word.map((w) => `${w} ${w}`),
  fc.constant(undefined),
  fc.constant(42),
).map((value) => ({ value, valid: false }));
const idField = fc.oneof(okId, badId);

const text = fc.stringMatching(/^[A-Za-z]{1,10}$/);
const localizedField: fc.Arbitrary<Field> = fc
  .record({
    en: fc.oneof({ weight: 3, arbitrary: text }, fc.constant(''), fc.constant(undefined), fc.constant(7)),
    pl: fc.oneof({ weight: 3, arbitrary: text }, fc.constant(''), fc.constant(undefined), fc.constant(null)),
  })
  .map((v) => ({
    value: { en: v.en, pl: v.pl },
    valid: typeof v.en === 'string' && v.en !== '' && typeof v.pl === 'string' && v.pl !== '',
  }));

const kinds = fc.constantFrom('press', 'sound', 'motion', 'blow');
const signalsField: fc.Arbitrary<Field> = fc.oneof(
  fc.array(kinds, { minLength: 1, maxLength: 4 }).map((value) => ({ value, valid: true })),
  fc.constant({ value: [], valid: false }),
  fc
    .tuple(fc.array(kinds, { maxLength: 3 }), fc.constantFrom('breath', 'PRESS', '', 5, null))
    .map(([a, bad]) => ({ value: [...a, bad], valid: false })),
  fc.constant({ value: 'press', valid: false }),
);

const hex = fc.stringMatching(/^[0-9a-fA-F]{6}$/).map((h) => `#${h}`);
const badHex = fc.oneof(
  fc.constant('#fff'),
  fc.constant('ff00ff'),
  fc.constant('#gggggg'),
  fc.constant('#12345678'),
  fc.constant(''),
  fc.constant(undefined),
  fc.constant(255),
);
const colorValue = fc.oneof({ weight: 3, arbitrary: hex }, badHex);
const colorsField: fc.Arbitrary<Field> = fc
  .record({ background: colorValue, accent: colorValue, text: colorValue })
  .map((c) => {
    const isHex = (v: unknown) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
    return { value: c, valid: isHex(c.background) && isHex(c.accent) && isHex(c.text) };
  });

const artField: fc.Arbitrary<Field> = fc.oneof(
  fc.constant({ value: undefined, valid: true }),
  text.map((value) => ({ value, valid: true })),
  fc.constantFrom<unknown>(5, null, true, {}, ['a'], '').map((value) => ({ value, valid: false })),
);

describe('Manifest_Validator property tests', () => {
  // Feature: console-shell, Property 4: Manifest validator agrees with the structural predicate
  // **Validates: Requirements 2.7**
  it('accepts a value if and only if every field satisfies its own structural rule', () => {
    fc.assert(
      fc.property(
        idField,
        localizedField,
        localizedField,
        signalsField,
        colorsField,
        artField,
        (id, title, goal, signals, colors, art) => {
          const data: Record<string, unknown> = {
            id: id.value,
            title: title.value,
            therapyGoal: goal.value,
            bestSignals: signals.value,
            labelColors: colors.value,
          };
          if (art.value !== undefined) data.labelArt = art.value;
          const expected = [id, title, goal, signals, colors, art].every((f) => f.valid);
          expect(validateManifest(data).ok).toBe(expected);
        },
      ),
      { numRuns: 500 },
    );
  });
});

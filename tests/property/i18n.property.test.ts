import { describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { STRING_KEYS, t, type Lang } from '../../skeleton/src/i18n/i18n';

const LANGS: Lang[] = ['en', 'pl'];

function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))].sort();
}

const NEW_KEY_RE =
  /^(control|unit|value|calibration|meter|test|link|sound|a11y)\.|^panel\.(purpose|group\.)|^summary\.(tryAgain|praise|celebrate|repetitionsCount\.)/;
const NEW_KEYS = STRING_KEYS.filter((k) => NEW_KEY_RE.test(k));

describe('i18n properties', () => {
  // Feature: therapist-panel, Property 19: New I18n keys are complete, non-empty and placeholder-consistent
  // **Validates: Requirements 12.2, 12.3**
  it('Property 19: new keys have non-empty en and pl strings with equal placeholder sets', () => {
    expect(NEW_KEYS.length).toBeGreaterThan(50);
    fc.assert(
      fc.property(fc.constantFrom(...NEW_KEYS), (key) => {
        const en = t(key, 'en');
        const pl = t(key, 'pl');
        expect(en.trim().length).toBeGreaterThan(0);
        expect(pl.trim().length).toBeGreaterThan(0);
        expect(en).not.toBe(key);
        expect(pl).not.toBe(key);
        expect(placeholders(en)).toEqual(placeholders(pl));
      }),
      { numRuns: 100 },
    );
  });

  // Feature: console-shell, Property 18: I18n keys are complete and consistent
  // **Validates: Requirements 14.4, 14.6**
  it('Property 18: every key has non-empty en and pl strings with the same placeholders', () => {
    expect(STRING_KEYS.length).toBeGreaterThan(0);
    fc.assert(
      fc.property(fc.constantFrom(...STRING_KEYS), (key) => {
        const en = t(key, 'en');
        const pl = t(key, 'pl');
        expect(en.length).toBeGreaterThan(0);
        expect(pl.length).toBeGreaterThan(0);
        expect(placeholders(en)).toEqual(placeholders(pl));
      }),
      { numRuns: 100 },
    );
  });

  // Feature: console-shell, Property 19: I18n unknown key returns the key itself
  // **Validates: Requirements 14.5**
  it('Property 19: an unknown key returns the key unchanged in either language', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      fc.assert(
        fc.property(
          fc.string().filter((s) => !STRING_KEYS.includes(s)),
          fc.constantFrom(...LANGS),
          (key, lang) => {
            expect(t(key, lang)).toBe(key);
          },
        ),
        { numRuns: 100 },
      );
    } finally {
      warn.mockRestore();
    }
  });
});

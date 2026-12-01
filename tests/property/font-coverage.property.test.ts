// Feature: retro-redesign, Property 7: Every UI character has a glyph
// **Validates: Requirements 3.1, 3.6**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SOFT_HYPHEN, glyphOf, hasGlyphs } from '../../skeleton/src/console/art/font';
import { STRING_KEYS, t, type Lang } from '../../skeleton/src/i18n/i18n';

const LANGS: readonly Lang[] = ['en', 'pl'];
const appsDir = join(__dirname, '..', '..', 'apps');

interface Localized {
  readonly en: string;
  readonly pl: string;
}
interface ManifestText {
  readonly title: Localized;
  readonly therapyGoal: Localized;
}

/** Every `apps/*\/cartridge.json`, read from disk so a new cartridge is covered automatically. */
const MANIFESTS: readonly ManifestText[] = readdirSync(appsDir)
  .filter((folder) => existsSync(join(appsDir, folder, 'cartridge.json')))
  .map((folder) => JSON.parse(readFileSync(join(appsDir, folder, 'cartridge.json'), 'utf8')) as ManifestText);

/** Every manifest title and therapy goal in both languages. */
const MANIFEST_STRINGS: readonly string[] = MANIFESTS.flatMap((m) =>
  LANGS.flatMap((lang) => [m.title[lang], m.therapyGoal[lang]]),
);

function placeholderNames(text: string): string[] {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))];
}

/** All i18n strings with every `{name}` replaced by `value`. */
function allUiStrings(value: string): string[] {
  return STRING_KEYS.flatMap((key) =>
    LANGS.map((lang) => {
      const raw = t(key, lang);
      const values = Object.fromEntries(placeholderNames(raw).map((name) => [name, value]));
      return t(key, lang, values);
    }),
  );
}

/** Characters with no glyph in either cut (the soft hyphen is a break point, not a character to draw). */
function missingChars(text: string): string[] {
  return [...text].filter((ch) => ch !== SOFT_HYPHEN && (glyphOf(ch, 'regular') === undefined || glyphOf(ch, 'bold') === undefined));
}

// Representative placeholder values: a multi-digit number, a one-decimal number, a sample title.
const multiDigitArb = fc.integer({ min: 10, max: 9_999_999 }).map(String);
const oneDecimalArb = fc.integer({ min: 0, max: 99_999 }).map((n) => (n / 10).toFixed(1));
const sampleTitleArb = fc.constantFrom(...MANIFEST_STRINGS);
const placeholderValueArb = fc.oneof(multiDigitArb, oneDecimalArb, sampleTitleArb);

describe('Pixel font coverage', () => {
  it('finds the i18n table and the shipped manifests', () => {
    expect(STRING_KEYS.length).toBeGreaterThan(0);
    expect(MANIFESTS.length).toBeGreaterThanOrEqual(3);
  });

  it('Property 7: every EN and PL i18n string has glyphs after placeholder substitution', () => {
    fc.assert(
      fc.property(placeholderValueArb, (value) => {
        for (const text of allUiStrings(value)) {
          expect(missingChars(text), text).toEqual([]);
          expect(hasGlyphs(text)).toBe(true);
        }
      }),
      { numRuns: 150 },
    );
  });

  it('Property 7: every manifest title and therapy goal in EN and PL has glyphs', () => {
    fc.assert(
      fc.property(fc.constantFrom(...MANIFEST_STRINGS), (text) => {
        expect(missingChars(text), text).toEqual([]);
        expect(hasGlyphs(text)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('Property 7: every song name and every manifest how-to sentence in EN and PL has glyphs', () => {
    const howTo = readdirSync(appsDir)
      .filter((folder) => existsSync(join(appsDir, folder, 'cartridge.json')))
      .flatMap((folder) => {
        const m = JSON.parse(readFileSync(join(appsDir, folder, 'cartridge.json'), 'utf8')) as {
          howTo?: Record<string, Localized>;
        };
        return Object.values(m.howTo ?? {}).flatMap((entry) => [entry.en, entry.pl]);
      });
    const songs = STRING_KEYS.filter((key) => key.startsWith('song.')).flatMap((key) => LANGS.map((lang) => t(key, lang)));
    expect(songs.length).toBeGreaterThan(4);
    for (const text of [...howTo, ...songs]) expect(missingChars(text), text).toEqual([]);
  });

  it('Property 7: the Polish diacritics and their capitals have glyphs', () => {
    expect(hasGlyphs('ąćęłńóśźż')).toBe(true);
    expect(hasGlyphs('ĄĆĘŁŃÓŚŹŻ')).toBe(true);
  });
});

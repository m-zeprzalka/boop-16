import { describe, expect, it } from 'vitest';
import { STRING_KEYS, pluralKeyPl, repetitionsCountKey, t } from '../../skeleton/src/i18n/i18n';
import { hasGlyphs } from '../../skeleton/src/console/art/font';

describe('i18n wording', () => {
  it('purpose line says "supports exercises set by a therapist" in English', () => {
    expect(t('console.purpose', 'en').toLowerCase()).toContain(
      'supports exercises set by a therapist',
    );
  });

  it('purpose line is present in Polish and differs from English', () => {
    const pl = t('console.purpose', 'pl');
    expect(pl.length).toBeGreaterThan(0);
    expect(pl).not.toBe(t('console.purpose', 'en'));
  });

  it('no string makes a medical claim', () => {
    const banned = [
      /medical device/i,
      /\bcures?\b/i,
      /\btreat(s|ment|ing)?\b/i,
      /\bdiagnos/i,
      /\btherapy\b/i,
      /\bclinical/i,
      /\bheal(s|ing)?\b/i,
      /\bleczeni/i,
      /\bleczy/i,
      /\bdiagnoz/i,
      /\bterapi[ia]\b/i,
    ];
    for (const key of STRING_KEYS) {
      for (const lang of ['en', 'pl'] as const) {
        // The disclaimer "not a medical device" is required wording, not a claim.
        const text = t(key, lang).replace(/not a medical device/gi, '');
        for (const re of banned) {
          expect(text, `${key} (${lang})`).not.toMatch(re);
        }
      }
    }
  });

  it('replaces placeholders and leaves missing values as written', () => {
    expect(t('insert.title', 'en', { title: 'GHOST HOP' })).toBe('Loading GHOST HOP');
    expect(t('insert.title', 'en')).toBe('Loading {title}');
  });

  it('panel purpose note has the required wording in EN and PL', () => {
    expect(t('panel.purpose', 'en').toLowerCase()).toContain(
      'supports exercises set by a therapist',
    );
    expect(t('panel.purpose', 'pl').toLowerCase()).toContain(
      'wspiera ćwiczenia ustalone przez terapeutę',
    );
  });

  it('Polish repetition counts use the right plural form for 1, 2, 5, 22', () => {
    const cases: Array<[number, string]> = [
      [1, '1 powtórzenie'],
      [2, '2 powtórzenia'],
      [5, '5 powtórzeń'],
      [22, '22 powtórzenia'],
    ];
    for (const [n, expected] of cases) {
      expect(t(repetitionsCountKey(n, 'pl'), 'pl', { count: n })).toBe(expected);
    }
    expect(pluralKeyPl(1)).toBe('one');
    expect(pluralKeyPl(2)).toBe('few');
    expect(pluralKeyPl(5)).toBe('many');
    expect(pluralKeyPl(22)).toBe('few');
  });

  it('English repetition counts use one and many', () => {
    expect(t(repetitionsCountKey(1, 'en'), 'en', { count: 1 })).toBe('1 repetition');
    expect(t(repetitionsCountKey(5, 'en'), 'en', { count: 5 })).toBe('5 repetitions');
  });

  it('step-reveal keys exist in EN and PL, non-empty, with the same placeholders and glyphs', () => {
    const keys = [
      'control.stepReveal',
      'control.stepReveal.none',
      'control.stepReveal.numbers',
      'control.stepReveal.letters',
      'control.stepReveal.animals',
      'control.stepReveal.desc',
    ];
    const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of keys) {
      expect(STRING_KEYS).toContain(key);
      const en = t(key, 'en');
      const pl = t(key, 'pl');
      expect(en.trim().length, key).toBeGreaterThan(0);
      expect(pl.trim().length, key).toBeGreaterThan(0);
      expect(placeholders(en)).toEqual(placeholders(pl));
      expect(hasGlyphs(en), `${key} (en)`).toBe(true);
      expect(hasGlyphs(pl), `${key} (pl)`).toBe(true);
    }
    // The description is one sentence.
    for (const lang of ['en', 'pl'] as const) {
      expect(t('control.stepReveal.desc', lang).match(/[.!?]/g)).toHaveLength(1);
    }
  });

  it('the first-time path reads plainly in both languages: choose a game, choose how to play, End', () => {
    const pairs: Array<[string, string, string]> = [
      ['home.title', 'Choose a game', 'Wybierz grę'],
      ['choose.title', 'How do you want to play?', 'Jak chcesz grać?'],
      ['choose.press', 'Tap', 'Klikanie'],
      ['choose.sound', 'Voice', 'Głos'],
      ['button.end', 'End', 'Zakończ'],
      ['button.playAgain', 'Play again', 'Zagraj jeszcze raz'],
      ['button.backToGames', 'Back to the games', 'Wróć do gier'],
      ['panel.advanced', 'Advanced settings (for therapists)', 'Ustawienia zaawansowane (dla terapeuty)'],
    ];
    for (const [key, en, pl] of pairs) {
      expect(t(key, 'en'), key).toBe(en);
      expect(t(key, 'pl'), key).toBe(pl);
    }
  });

  it('no string offers blowing or says eject any more', () => {
    for (const key of STRING_KEYS) {
      for (const lang of ['en', 'pl'] as const) {
        expect(t(key, lang), key).not.toMatch(/\bblow|dmuch|\beject|wysuń/i);
      }
    }
  });
});

import { describe, it, expect } from 'vitest';
import { resolveConsoleSettings } from '../../skeleton/src/settings/settings-resolver';
import {
  DEFAULT_CONSOLE_SETTINGS,
  encodeConsoleSettings,
} from '../../skeleton/src/settings/console-settings';

const ctx = { prefersReducedMotion: false };
const stored = encodeConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, repetitionsAuto: false, repetitionTarget: 33, volume: 10 });

describe('resolveConsoleSettings', () => {
  it('uses the Settings_Link when present, ignoring stored text', () => {
    const r = resolveConsoleSettings('?v=1&reps=5&lang=pl', stored, ctx);
    expect(r.repetitionTarget).toBe(5);
    expect(r.language).toBe('pl');
    expect(r.volume).toBe(DEFAULT_CONSOLE_SETTINGS.volume);
  });

  it('uses stored text when the query is not a Settings_Link', () => {
    const r = resolveConsoleSettings('', stored, ctx);
    expect(r.repetitionTarget).toBe(33);
    expect(r.volume).toBe(10);
    expect(resolveConsoleSettings('?foo=bar&reps=7', stored, ctx).repetitionTarget).toBe(33);
  });

  it('uses defaults plus the reduced-motion flag when there is no link and no stored text, in English', () => {
    const c = { prefersReducedMotion: true };
    const r = resolveConsoleSettings('', null, c);
    expect(r).toEqual({ ...DEFAULT_CONSOLE_SETTINGS, language: 'en', reducedMotion: true });
    expect(resolveConsoleSettings('', '', ctx)).toEqual(DEFAULT_CONSOLE_SETTINGS);
  });

  it('opens in Polish only when the link or the stored settings say so', () => {
    expect(resolveConsoleSettings('?v=1&lang=pl', null, ctx).language).toBe('pl');
    expect(resolveConsoleSettings('', encodeConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, language: 'pl' }), ctx).language).toBe('pl');
    expect(resolveConsoleSettings('?v=1', null, ctx).language).toBe('en');
    expect(resolveConsoleSettings('', 'vol=40', ctx).language).toBe('en');
  });

  it('resolves corrupt stored text to in-range settings without throwing', () => {
    for (const text of ['%%%', 'garbage', '&&==&', 'reps=abc&scan=99999&vol=-5', '\u0000\ud800']) {
      const r = resolveConsoleSettings('', text, ctx);
      expect(r.scanIntervalMs).toBeLessThanOrEqual(5000);
      expect(r.volume).toBeGreaterThanOrEqual(0);
      expect(r.repetitionTarget).toBeGreaterThanOrEqual(1);
    }
    expect(resolveConsoleSettings('', 'garbage', ctx)).toEqual(DEFAULT_CONSOLE_SETTINGS);
    expect(resolveConsoleSettings('', 'reps=abc&scan=99999&vol=-5', ctx)).toMatchObject({
      repetitionTarget: 10,
      scanIntervalMs: 5000,
      volume: 0,
    });
  });
});

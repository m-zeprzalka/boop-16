import { describe, expect, it } from 'vitest';
import { buildParentLink } from '../../skeleton/src/console/panel-link-view';
import {
  DEFAULT_CONSOLE_SETTINGS,
  decodeConsoleSettings,
  encodeConsoleSettings,
} from '../../skeleton/src/settings/console-settings';

const loc = { origin: 'https://example.github.io', pathname: '/skeleton-key/' };

describe('buildParentLink', () => {
  it('uses origin + pathname and the encoded settings, with no hash', () => {
    const settings = { ...DEFAULT_CONSOLE_SETTINGS, signalSource: 'sound' as const, holdThresholdMs: 1200 };
    const link = buildParentLink(loc, settings);
    expect(link).toBe(`https://example.github.io/skeleton-key/?${encodeConsoleSettings(settings)}`);
    expect(link).not.toContain('#');
    expect(link.split('?')).toHaveLength(2);
  });

  it('round-trips the settings through decode', () => {
    const settings = { ...DEFAULT_CONSOLE_SETTINGS, language: 'pl' as const, repetitionsAuto: false, repetitionTarget: 7 };
    const query = buildParentLink(loc, settings).split('?')[1] ?? '';
    expect(decodeConsoleSettings(query, { browserLanguageStartsWithPl: false, prefersReducedMotion: false })).toMatchObject({
      language: 'pl',
      repetitionTarget: 7,
    });
  });

  it('never contains calibration levels', () => {
    const settings = { ...DEFAULT_CONSOLE_SETTINGS, signalSource: 'sound' as const };
    expect(buildParentLink(loc, settings)).not.toMatch(/silence|calib|level/i);
  });
});

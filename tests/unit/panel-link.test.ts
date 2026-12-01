import { describe, expect, it } from 'vitest';
import { QR_MODULE_MIN_CSS, buildParentLink, qrModuleCss } from '../../skeleton/src/console/panel-link-view';
import { encodeQr } from '../../skeleton/src/console/qr-code';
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
    expect(decodeConsoleSettings(query, { prefersReducedMotion: false })).toMatchObject({
      language: 'pl',
      repetitionTarget: 7,
    });
  });

  it('never contains calibration levels', () => {
    const settings = { ...DEFAULT_CONSOLE_SETTINGS, signalSource: 'sound' as const };
    expect(buildParentLink(loc, settings)).not.toMatch(/silence|calib|level/i);
  });
});

describe('the QR code of the parent link', () => {
  it('uses whole CSS px per module, about 240 CSS px wide, 4 to 8 px a module', () => {
    expect(qrModuleCss(21)).toBe(8); // version 1: 29 modules with the quiet zone, 232 CSS px
    expect(qrModuleCss(33)).toBe(5); // version 4: 41 modules, 205 CSS px
    expect(qrModuleCss(61)).toBe(4); // version 11: 69 modules, 276 CSS px
    expect(qrModuleCss(177)).toBe(4);
    for (let version = 1; version <= 40; version++) {
      const px = qrModuleCss(17 + 4 * version);
      expect(Number.isInteger(px)).toBe(true);
      expect(px).toBeGreaterThanOrEqual(QR_MODULE_MIN_CSS);
    }
  });

  it('encodes the very link the copy button copies', () => {
    const link = buildParentLink(loc, { ...DEFAULT_CONSOLE_SETTINGS, language: 'pl' as const });
    const code = encodeQr(link);
    expect(code).not.toBeNull();
    expect(code!.version).toBeLessThanOrEqual(5);
  });
});

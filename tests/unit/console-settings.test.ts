import { describe, it, expect, vi } from 'vitest';
import {
  DEFAULT_CONSOLE_SETTINGS,
  clampConsoleSettings,
  decodeConsoleSettings,
  encodeConsoleSettings,
  isSettingsLink,
} from '../../skeleton/src/settings/console-settings';

const ctx = { prefersReducedMotion: false };

describe('Settings_Codec', () => {
  it('has the documented defaults', () => {
    expect(DEFAULT_CONSOLE_SETTINGS).toMatchObject({
      signalSource: 'press',
      scanning: false,
      motionControl: false,
      scanIntervalMs: 2000,
      repetitionTarget: 10,
      language: 'en',
      highContrast: false,
      reducedMotion: false,
      acceptanceDelayMs: 0,
      ignoreRepeatMs: 0,
      holdThresholdMs: 300,
      volume: 50,
      sensitivity: 80,
      stepReveal: 'letters',
      motionAngle: 12,
      timingWindow: 60,
      bigScreen: true,
      theme: 'night',
      repetitionsAuto: true,
      gameSpeed: 100,
      song: 'auto',
    });
  });

  it('encodes defaults with only v, lang and reducedMotion', () => {
    expect(encodeConsoleSettings(DEFAULT_CONSOLE_SETTINGS)).toBe('v=1&lang=en&reducedMotion=0');
  });

  it('writes parameters in the fixed order', () => {
    const q = encodeConsoleSettings({
      signalSource: 'sound',
      scanning: true,
      motionControl: true,
      scanIntervalMs: 1000,
      repetitionTarget: 5,
      language: 'pl',
      highContrast: true,
      reducedMotion: true,
      acceptanceDelayMs: 100,
      ignoreRepeatMs: 200,
      holdThresholdMs: 300,
      volume: 10,
      sensitivity: 20,
      stepReveal: 'letters',
      motionAngle: 45,
      timingWindow: 40,
      bigScreen: false,
      theme: 'day',
      repetitionsAuto: false,
      gameSpeed: 70,
      song: 'frere',
      faceGesture: 'eyes',
      faceSensitivity: 70,
    });
    expect(q).toBe(
      'v=1&src=sound&scanning=1&motion=1&scan=1000&reps=5&lang=pl&contrast=1&reducedMotion=1&delay=100&repeat=200&vol=10&sens=20&angle=45&win=40&big=0&theme=day&speed=70&song=frere&gesture=eyes&fsens=70',
    );
  });

  it('writes reveal right after sens, and only when it is not the default (letters)', () => {
    const base = { ...DEFAULT_CONSOLE_SETTINGS, sensitivity: 20 };
    expect(encodeConsoleSettings({ ...base, stepReveal: 'numbers' })).toBe(
      'v=1&lang=en&reducedMotion=0&sens=20&reveal=numbers',
    );
    expect(encodeConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, stepReveal: 'none' })).toBe(
      'v=1&lang=en&reducedMotion=0&reveal=none',
    );
    expect(encodeConsoleSettings({ ...base, stepReveal: 'letters' })).not.toContain('reveal');
    expect(encodeConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, stepReveal: 'animals' })).toBe(
      'v=1&lang=en&reducedMotion=0&reveal=animals',
    );
  });

  it('decodes a missing or invalid reveal as letters, the default', () => {
    expect(decodeConsoleSettings('v=1&reveal=numbers', ctx).stepReveal).toBe('numbers');
    expect(decodeConsoleSettings('v=1&reveal=none', ctx).stepReveal).toBe('none');
    expect(decodeConsoleSettings('v=1&reveal=animals', ctx).stepReveal).toBe('animals');
    for (const q of ['v=1', 'v=1&reveal=foo', 'reveal=', 'reveal=NUMBERS', 'reveal=letters%20', 'reveal=animal', 'reveal', 'reveal=%zz']) {
      expect(decodeConsoleSettings(q, ctx).stepReveal).toBe('letters');
    }
  });

  it('clamps an invalid stepReveal to the default, letters', () => {
    const bad = { ...DEFAULT_CONSOLE_SETTINGS, stepReveal: 'words' } as unknown as typeof DEFAULT_CONSOLE_SETTINGS;
    expect(clampConsoleSettings(bad).stepReveal).toBe('letters');
    expect(clampConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, stepReveal: 'none' }).stepReveal).toBe('none');
  });

  it('carries the day or night theme (theme=day), night by default', () => {
    expect(decodeConsoleSettings('v=1', ctx).theme).toBe('night');
    expect(decodeConsoleSettings('v=1&theme=day', ctx).theme).toBe('day');
    expect(decodeConsoleSettings('v=1&theme=dusk', ctx).theme).toBe('night');
    expect(encodeConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, theme: 'day' })).toContain('theme=day');
    expect(encodeConsoleSettings(DEFAULT_CONSOLE_SETTINGS)).not.toContain('theme');
  });

  it('decodes a pre-feature v=1 link to the default reveal, angle, big screen and theme, every other field unchanged', () => {
    const oldLink = 'v=1&src=sound&scan=1000&reps=5&lang=pl&contrast=1&reducedMotion=1&delay=100&repeat=200&hold=300&vol=10&sens=20';
    expect(decodeConsoleSettings(oldLink, ctx)).toEqual({
      signalSource: 'sound',
      scanning: false,
      motionControl: false,
      scanIntervalMs: 1000,
      repetitionTarget: 5,
      language: 'pl',
      highContrast: true,
      reducedMotion: true,
      acceptanceDelayMs: 100,
      ignoreRepeatMs: 200,
      holdThresholdMs: 300,
      volume: 10,
      sensitivity: 20,
      stepReveal: 'letters',
      motionAngle: 12,
      timingWindow: 60,
      bigScreen: true,
      theme: 'night',
      repetitionsAuto: false,
      gameSpeed: 100,
      song: 'auto',
      faceGesture: 'mouth',
      faceSensitivity: 50,
    });
    expect(isSettingsLink(encodeConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, stepReveal: 'numbers' }))).toBe(true);
  });

  it('carries the motion source and its target angle, clamped to 5-90 degrees (motion-adapter 3.2)', () => {
    expect(decodeConsoleSettings('v=1&src=motion&angle=45', ctx)).toMatchObject({ signalSource: 'motion', motionAngle: 45 });
    expect(decodeConsoleSettings('v=1&angle=2', ctx).motionAngle).toBe(5);
    expect(decodeConsoleSettings('v=1&angle=200', ctx).motionAngle).toBe(90);
    expect(decodeConsoleSettings('v=1&angle=tilt', ctx).motionAngle).toBe(12);
    expect(decodeConsoleSettings('v=1&win=5', ctx).timingWindow).toBe(20);
    expect(decodeConsoleSettings('v=1&win=70', ctx).timingWindow).toBe(70);
    const motion = { ...DEFAULT_CONSOLE_SETTINGS, signalSource: 'motion' as const, motionControl: true, motionAngle: 60 };
    expect(encodeConsoleSettings(motion)).toContain('src=motion');
    expect(encodeConsoleSettings(motion)).toContain('motion=1');
    expect(encodeConsoleSettings(motion)).toContain('angle=60');
  });

  it('an older link with the motion source turns phone movement on; without it motion is no way to play', () => {
    expect(decodeConsoleSettings('v=1&src=motion', ctx)).toMatchObject({ signalSource: 'motion', motionControl: true });
    expect(decodeConsoleSettings('v=1&src=motion&motion=0', ctx)).toMatchObject({ signalSource: 'press', motionControl: false });
    expect(clampConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, signalSource: 'motion' }).signalSource).toBe('press');
  });

  it('opens an old blowing link with the voice: blowing was withdrawn', () => {
    expect(decodeConsoleSettings('v=1&src=blow', ctx).signalSource).toBe('sound');
    expect(clampConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, signalSource: 'blow' as never }).signalSource).toBe('press');
  });

  it('carries one-switch scanning (scanning=1), off by default', () => {
    expect(decodeConsoleSettings('v=1', ctx).scanning).toBe(false);
    expect(decodeConsoleSettings('v=1&scanning=1', ctx).scanning).toBe(true);
    expect(decodeConsoleSettings('v=1&scanning=yes', ctx).scanning).toBe(false);
    expect(encodeConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, scanning: true })).toBe('v=1&scanning=1&lang=en&reducedMotion=0');
    expect(encodeConsoleSettings(DEFAULT_CONSOLE_SETTINGS)).not.toContain('scanning');
  });

  it('clamps out-of-range numbers, defaults invalid values, ignores unknown names', () => {
    const s = decodeConsoleSettings('?scan=99999&reps=0&vol=-5&sens=abc&src=laser&contrast=maybe&zzz=1&hold=10', ctx);
    expect(s.scanIntervalMs).toBe(5000);
    expect(s.repetitionTarget).toBe(1);
    expect(s.volume).toBe(0);
    expect(s.sensitivity).toBe(80);
    expect(s.signalSource).toBe('press');
    expect(s.highContrast).toBe(false);
    expect(s.holdThresholdMs).toBe(300);
  });

  it('is English when lang is missing, whatever the browser', () => {
    const reduced = { prefersReducedMotion: true };
    expect(decodeConsoleSettings('', reduced)).toMatchObject({ language: 'en', reducedMotion: true });
    expect(decodeConsoleSettings('lang=pl&reducedMotion=0', reduced)).toMatchObject({ language: 'pl', reducedMotion: false });
  });

  it('clamps every range at both ends', () => {
    const lo = decodeConsoleSettings('delay=-1&repeat=-1&hold=0&scan=0&reps=-3&vol=-1&sens=-1', ctx);
    expect(lo).toMatchObject({
      acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 300,
      scanIntervalMs: 500, repetitionTarget: 1, volume: 0, sensitivity: 0,
    });
    const hi = decodeConsoleSettings('delay=9999&repeat=9999&hold=9999&scan=9999&reps=999&vol=101&sens=500', ctx);
    expect(hi).toMatchObject({
      acceptanceDelayMs: 2000, ignoreRepeatMs: 3000, holdThresholdMs: 5000,
      scanIntervalMs: 5000, repetitionTarget: 100, volume: 100, sensitivity: 100,
    });
  });

  it('rounds fractional numbers to integers', () => {
    const s = decodeConsoleSettings('reps=2.5&vol=69.4&sens=49.6&delay=100.4&hold=1000.5', ctx);
    expect(s).toMatchObject({
      repetitionTarget: 3, volume: 69, sensitivity: 50, acceptanceDelayMs: 100, holdThresholdMs: 1001,
    });
  });

  it('uses the first occurrence of a duplicate parameter', () => {
    const s = decodeConsoleSettings('vol=10&vol=90&src=sound&src=press&lang=pl&lang=en', ctx);
    expect(s).toMatchObject({ volume: 10, signalSource: 'sound', language: 'pl' });
  });

  it('keeps defaults when only unknown parameters are present', () => {
    expect(decodeConsoleSettings('foo=1&bar=baz&Vol=3', ctx)).toEqual(DEFAULT_CONSOLE_SETTINGS);
  });

  it('falls back to the default source for a malformed src', () => {
    for (const q of ['src=', 'src=SOUND', 'src=sound%20', 'src=mic', 'src']) {
      expect(decodeConsoleSettings(q, ctx).signalSource).toBe('press');
    }
  });

  it('falls back to English for a malformed lang', () => {
    for (const q of ['lang=', 'lang=de', 'lang=PL']) {
      expect(decodeConsoleSettings(q, ctx).language).toBe('en');
    }
  });

  it('uses English and the reduced-motion flag when lang and reducedMotion are missing or invalid', () => {
    const c = { prefersReducedMotion: true };
    expect(decodeConsoleSettings('v=1', c)).toMatchObject({ language: 'en', reducedMotion: true });
    expect(decodeConsoleSettings('reducedMotion=maybe', c).reducedMotion).toBe(true);
    expect(decodeConsoleSettings('reducedMotion=0&lang=en', c)).toMatchObject({
      language: 'en', reducedMotion: false,
    });
  });

  it('never throws on malformed input', () => {
    expect(() => decodeConsoleSettings('%E0%A4%A&vol=%zz&=&&&', ctx)).not.toThrow();
  });

  it('round-trips a non-default settings object', () => {
    const settings = {
      signalSource: 'sound' as const, scanning: true, motionControl: true, scanIntervalMs: 3000, repetitionTarget: 42, language: 'pl' as const,
      highContrast: true, reducedMotion: true, acceptanceDelayMs: 500, ignoreRepeatMs: 1500,
      holdThresholdMs: 2500, volume: 0, sensitivity: 100, stepReveal: 'numbers' as const, motionAngle: 60, timingWindow: 100,
      bigScreen: false, theme: 'day' as const, repetitionsAuto: false, gameSpeed: 40, song: 'kotek' as const,
      faceGesture: 'eyes' as const, faceSensitivity: 0,
    };
    expect(decodeConsoleSettings(encodeConsoleSettings(settings), ctx)).toEqual(settings);
  });

  it('isSettingsLink is true only for v equal to the link version', () => {
    expect(isSettingsLink('v=1')).toBe(true);
    expect(isSettingsLink('?lang=pl&v=1')).toBe(true);
    expect(isSettingsLink('v=1.0')).toBe(true);
    expect(isSettingsLink(encodeConsoleSettings(DEFAULT_CONSOLE_SETTINGS))).toBe(true);
    expect(isSettingsLink('')).toBe(false);
    expect(isSettingsLink('lang=pl')).toBe(false);
    expect(isSettingsLink('v=2')).toBe(false);
    expect(isSettingsLink('v=abc')).toBe(false);
    expect(isSettingsLink('v=')).toBe(false);
    expect(isSettingsLink('v=2&v=1')).toBe(false);
    expect(isSettingsLink('v=%zz')).toBe(false);
  });

  it('touches no storage API', () => {
    const getItem = vi.fn();
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem, setItem });
    vi.stubGlobal('sessionStorage', { getItem, setItem });
    try {
      decodeConsoleSettings(encodeConsoleSettings(DEFAULT_CONSOLE_SETTINGS), ctx);
      expect(getItem).not.toHaveBeenCalled();
      expect(setItem).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

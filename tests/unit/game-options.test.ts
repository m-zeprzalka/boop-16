import { describe, expect, it } from 'vitest';
import { ANIMAL_IDS } from '../../skeleton/src/art/stickers';
import type { Manifest } from '../../skeleton/src/cartridge';
import { DEFAULT_REPETITIONS, repetitionTargetFor, toGameSettings } from '../../skeleton/src/console/console-controller';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';
import { createPanelState, reducePanel } from '../../skeleton/src/console/panel-reducer';
import { DEFAULT_CONSOLE_SETTINGS, decodeConsoleSettings, encodeConsoleSettings } from '../../skeleton/src/settings/console-settings';

const base: Manifest = {
  id: 'x',
  title: { en: 'X', pl: 'X' },
  therapyGoal: { en: 'Y', pl: 'Y' },
  bestSignals: ['press'],
  labelColors: { background: '#000000', accent: '#ffffff', text: '#ffffff' },
};
const ctx = { prefersReducedMotion: false };

describe('game options: automatic length, speed, song and letter prompts', () => {
  it('an alphabet game runs the whole alphabet of the console language when the length is automatic', () => {
    const manifest: Manifest = { ...base, defaultRepetitions: 'alphabet' };
    expect(repetitionTargetFor({ ...DEFAULT_CONSOLE_SETTINGS, language: 'en' }, manifest)).toBe(26);
    expect(repetitionTargetFor({ ...DEFAULT_CONSOLE_SETTINGS, language: 'pl' }, manifest)).toBe(32);
    // No letters on the steps: the console default.
    expect(repetitionTargetFor({ ...DEFAULT_CONSOLE_SETTINGS, stepReveal: 'numbers' }, manifest)).toBe(DEFAULT_REPETITIONS);
    // Animals on the steps: every animal once, in either language.
    for (const language of ['en', 'pl'] as const) {
      expect(repetitionTargetFor({ ...DEFAULT_CONSOLE_SETTINGS, language, stepReveal: 'animals' }, manifest)).toBe(ANIMAL_IDS.length);
    }
    // The therapist's own length always wins.
    expect(repetitionTargetFor({ ...DEFAULT_CONSOLE_SETTINGS, repetitionsAuto: false, repetitionTarget: 7 }, manifest)).toBe(7);
  });

  it('other games use their own number, or the console default', () => {
    expect(repetitionTargetFor(DEFAULT_CONSOLE_SETTINGS, { ...base, defaultRepetitions: 12 })).toBe(12);
    expect(repetitionTargetFor(DEFAULT_CONSOLE_SETTINGS, base)).toBe(DEFAULT_REPETITIONS);
    expect(repetitionTargetFor(DEFAULT_CONSOLE_SETTINGS, undefined)).toBe(DEFAULT_REPETITIONS);
  });

  it('games get the speed, the song and the letter prompt (with the voice), never the source', () => {
    const voice = toGameSettings({ ...DEFAULT_CONSOLE_SETTINGS, signalSource: 'sound', gameSpeed: 70, song: 'frere' });
    expect(voice).toMatchObject({ speed: 70, song: 'frere', promptLetters: true });
    expect(toGameSettings({ ...DEFAULT_CONSOLE_SETTINGS, signalSource: 'press' }).promptLetters).toBe(false);
    expect(toGameSettings({ ...DEFAULT_CONSOLE_SETTINGS, signalSource: 'motion' }).promptLetters).toBe(false);
    expect(Object.keys(voice)).not.toContain('signalSource');
  });

  it('the length is in the link only when the therapist set it', () => {
    expect(encodeConsoleSettings(DEFAULT_CONSOLE_SETTINGS)).not.toContain('reps=');
    const own = encodeConsoleSettings({ ...DEFAULT_CONSOLE_SETTINGS, repetitionsAuto: false, repetitionTarget: 15 });
    expect(own).toContain('reps=15');
    expect(decodeConsoleSettings(own, ctx)).toMatchObject({ repetitionsAuto: false, repetitionTarget: 15 });
    expect(decodeConsoleSettings('v=1', ctx).repetitionsAuto).toBe(true);
    expect(decodeConsoleSettings('v=1&speed=10&song=nope', ctx)).toMatchObject({ gameSpeed: 40, song: 'auto' });
  });

  it('setting the number of repetitions in the panel turns the automatic length off', () => {
    let state = reducePanel(createPanelState(DEFAULT_CONSOLE_SETTINGS), { type: 'open', nowMs: 0 });
    state = reducePanel(state, { type: 'settingChanged', field: 'repetitionTarget', value: 5 });
    expect(state.settings).toMatchObject({ repetitionsAuto: false, repetitionTarget: 5 });
    state = reducePanel(state, { type: 'settingChanged', field: 'repetitionsAuto', value: true });
    expect(state.settings.repetitionsAuto).toBe(true);
  });

  it('manifests may ask for the alphabet or a number of repetitions, nothing else', () => {
    const json = { ...base, bestSignals: ['press'] };
    expect(validateManifest({ ...json, defaultRepetitions: 'alphabet' }).ok).toBe(true);
    expect(validateManifest({ ...json, defaultRepetitions: 12 }).ok).toBe(true);
    for (const bad of [0, 101, 2.5, 'letters', null]) {
      expect(validateManifest({ ...json, defaultRepetitions: bad }).ok, String(bad)).toBe(false);
    }
  });
});

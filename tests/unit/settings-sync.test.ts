import { describe, expect, it } from 'vitest';
import { logic as placeholderLogic } from '../helpers/placeholder-logic';
import {
  createConsoleController,
  type ControllerView,
  type LoadedCartridge,
} from '../../skeleton/src/console/console-controller';
import type { ShelfEntry } from '../../skeleton/src/console/discovery';
import { SignalEngine } from '../../skeleton/src/engine/signal-engine';
import { DEFAULT_CONSOLE_SETTINGS, type ConsoleSettings } from '../../skeleton/src/settings/console-settings';
import { buildAddressWithQuery, diffSettings } from '../../skeleton/src/settings/settings-sync';

const base = DEFAULT_CONSOLE_SETTINGS;

describe('diffSettings', () => {
  it('reports no change for equal settings', () => {
    expect(diffSettings(base, { ...base }).any).toBe(false);
  });

  it('flags only the group that changed', () => {
    const c = diffSettings(base, { ...base, holdThresholdMs: 2000, language: 'pl' });
    expect(c).toMatchObject({ any: true, filters: true, language: true, scanInterval: false, volume: false });
    expect(diffSettings(base, { ...base, volume: 20 })).toMatchObject({ volume: true, filters: false });
    expect(diffSettings(base, { ...base, signalSource: 'sound' }).signalSource).toBe(true);
    expect(diffSettings(base, { ...base, repetitionTarget: 3 }).repetitionTarget).toBe(true);
    expect(diffSettings(base, { ...base, highContrast: true }).highContrast).toBe(true);
    expect(diffSettings(base, { ...base, reducedMotion: true }).reducedMotion).toBe(true);
    expect(diffSettings(base, { ...base, scanIntervalMs: 900 }).scanInterval).toBe(true);
  });

  it('flags a stepReveal change and counts it in any', () => {
    const c = diffSettings(base, { ...base, stepReveal: 'none' });
    expect(c).toMatchObject({ any: true, stepReveal: true, filters: false, language: false, repetitionTarget: false });
    expect(diffSettings(base, { ...base, volume: 20 }).stepReveal).toBe(false);
    expect(diffSettings({ ...base, stepReveal: 'numbers' }, { ...base, stepReveal: 'numbers' }).any).toBe(false);
  });
});

describe('buildAddressWithQuery', () => {
  it('keeps path and hash, replaces the query', () => {
    expect(buildAddressWithQuery('/skeleton-key/apps/x/', 'v=1&lang=en', '#top')).toBe(
      '/skeleton-key/apps/x/?v=1&lang=en#top',
    );
  });
});

function entry(id: string): ShelfEntry {
  return {
    folder: id,
    manifest: {
      id,
      title: { en: id, pl: id },
      therapyGoal: { en: 'g', pl: 'g' },
      bestSignals: ['press'],
      labelColors: { background: '#000000', accent: '#ffffff', text: '#ffffff' },
      labelArt: 'default',
    },
  };
}

function setup(settings: ConsoleSettings) {
  const view: ControllerView = {
    setShellState: () => undefined,
    setHighlightIndex: () => undefined,
    setSummary: () => undefined,
    setCompletion: () => undefined,
    setPanelOpen: () => undefined,
    skipTransition: () => undefined,
  };
  const engine = new SignalEngine({
    acceptanceDelayMs: settings.acceptanceDelayMs,
    ignoreRepeatMs: settings.ignoreRepeatMs,
    holdThresholdMs: settings.holdThresholdMs,
  });
  const highlights: Array<number | null> = [];
  view.setHighlightIndex = (i) => highlights.push(i);
  const ctl = createConsoleController({
    shelf: [entry('a'), entry('b'), entry('c')],
    settings,
    view,
    engine,
    loadCartridge: async () => ({ logic: placeholderLogic, scene: class {} }) as LoadedCartridge,
    mountGame: () => undefined,
    unmountGame: () => undefined,
    warn: () => undefined,
  });
  let t = 0;
  const tick = (ms: number) => {
    t += ms;
    ctl.frame(ms, t);
  };
  return { ctl, engine, highlights, tick, now: () => t };
}

describe('controller.updateSettings', () => {
  it('uses the new scan interval for the next highlight move', () => {
    const s = setup({ ...base, scanning: true, scanIntervalMs: 1000 });
    s.ctl.start();
    s.ctl.updateSettings({ ...base, scanning: true, scanIntervalMs: 500 });
    s.tick(500);
    expect(s.highlights.at(-1)).toBe(1);
  });

  it('passes new filters to the engine: a press shorter than the new delay is dropped', () => {
    const s = setup({ ...base, acceptanceDelayMs: 0 });
    s.ctl.start();
    s.tick(10);
    s.ctl.updateSettings({ ...base, acceptanceDelayMs: 500 });
    s.ctl.onRaw(s.now(), true);
    s.ctl.onRaw(s.now() + 100, false);
    s.tick(200);
    expect(s.ctl.shell.screen).toBe('home');
  });

  it('applies a new repetition target only when the next game state is created', async () => {
    const s = setup({ ...base, repetitionTarget: 5 });
    s.ctl.start('a');
    await new Promise((r) => setTimeout(r, 0));
    s.ctl.transitionEnded();
    s.ctl.chooseControl('press');
    expect(s.ctl.shell.screen).toBe('playing');
    s.ctl.updateSettings({ ...base, repetitionTarget: 1 });
    const tap = () => {
      s.ctl.onRaw(s.now(), true);
      s.ctl.onRaw(s.now() + 1, false);
      s.tick(16);
    };
    tap(); // running state keeps target 5: not complete after one repetition
    expect(s.ctl.completionActive).toBe(false);
    expect(s.ctl.gameSummary.repetitions).toBe(1);
  });
});

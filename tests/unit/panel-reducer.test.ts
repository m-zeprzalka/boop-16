import { describe, expect, it } from 'vitest';
import {
  createPanelState,
  reducePanel,
  acceptsGameSignals,
  TEST_AREA_MAX_ENTRIES,
  type PanelEvent,
  type PanelState,
} from '../../skeleton/src/console/panel-reducer';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';

const run = (s: PanelState, ...events: PanelEvent[]): PanelState => events.reduce(reducePanel, s);
const fresh = () => createPanelState(DEFAULT_CONSOLE_SETTINGS);
const opened = (nowMs = 100) => run(fresh(), { type: 'open', nowMs });
const calibrating = () => run(opened(), { type: 'calibrationStarted' });

describe('panel reducer', () => {
  it('opens from closed, clears the Test_Area and records the open time', () => {
    const s = opened(1234);
    expect(fresh().screen).toBe('closed');
    expect(acceptsGameSignals(fresh())).toBe(true);
    expect(s.screen).toBe('open');
    expect(acceptsGameSignals(s)).toBe(false);
    expect(s.testArea).toEqual([]);
    expect(s.testAreaOpenedAtMs).toBe(1234);
  });

  it('close cancels a running calibration', () => {
    const s = run(calibrating(), { type: 'close' });
    expect(s.screen).toBe('closed');
    expect(s.calibration).toEqual({ kind: 'idle' });
  });

  it('close keeps a finished calibration result', () => {
    const s = run(calibrating(), { type: 'calibrationFinished', silenceLevel: 0.1, soundLevel: 0.6 }, { type: 'close' });
    expect(s.calibration).toEqual({ kind: 'success' });
    expect(s.calibratedLevels).toEqual({ silenceLevel: 0.1, soundLevel: 0.6 });
  });

  it('settingChanged clamps the value', () => {
    const s = run(opened(), { type: 'settingChanged', field: 'volume', value: 500 });
    expect(s.settings.volume).toBe(100);
    const t = run(s, { type: 'settingChanged', field: 'language', value: 'pl' });
    expect(t.settings.language).toBe('pl');
  });

  it('settingChanged accepts the four stepReveal values and rejects others', () => {
    for (const value of ['numbers', 'letters', 'animals', 'none'] as const) {
      expect(run(opened(), { type: 'settingChanged', field: 'stepReveal', value }).settings.stepReveal).toBe(value);
    }
    const lettered = run(opened(), { type: 'settingChanged', field: 'stepReveal', value: 'letters' });
    for (const value of ['words', '', 'NUMBERS', 'animal', 1, true, null] as unknown[]) {
      const next = run(lettered, { type: 'settingChanged', field: 'stepReveal', value } as PanelEvent);
      expect(next).toBe(lettered);
    }
  });

  it('calibration lifecycle: started, progress, finished', () => {
    const s = calibrating();
    expect(s.calibration).toEqual({ kind: 'running', phase: 'silence', progress: 0 });
    const p = run(s, { type: 'calibrationProgress', phase: 'sound', progress: 2 });
    expect(p.calibration).toEqual({ kind: 'running', phase: 'sound', progress: 1 });
    const f = run(p, { type: 'calibrationFinished', silenceLevel: 0.1, soundLevel: 0.7 });
    expect(f.calibration).toEqual({ kind: 'success' });
  });

  it('calibrationFailed records the reason', () => {
    const s = run(calibrating(), { type: 'calibrationFailed', reason: 'insufficient-samples' });
    expect(s.calibration).toEqual({ kind: 'failure', reason: 'insufficient-samples' });
  });

  it('link copy status changes', () => {
    expect(run(opened(), { type: 'linkCopied' }).linkCopyStatus).toBe('copied');
    expect(run(opened(), { type: 'linkCopyFailed' }).linkCopyStatus).toBe('failed');
  });

  it('testEntryAdded keeps the newest first and at most 10 entries', () => {
    let s = opened();
    for (let i = 0; i < 12; i++) s = run(s, { type: 'testEntryAdded', entry: { kind: 'press', atMs: i } });
    expect(s.testArea).toHaveLength(TEST_AREA_MAX_ENTRIES);
    expect(s.testArea[0]?.atMs).toBe(11);
    expect(s.testArea[9]?.atMs).toBe(2);
  });

  it('testReset clears entries and resets the clock', () => {
    const s = run(opened(100), { type: 'testEntryAdded', entry: { kind: 'hold', atMs: 5 } }, { type: 'testReset', nowMs: 900 });
    expect(s.testArea).toEqual([]);
    expect(s.testAreaOpenedAtMs).toBe(900);
  });

  it('rawSignalChanged toggles the raw indicator', () => {
    const on = run(opened(), { type: 'rawSignalChanged', on: true });
    expect(on.rawSignalOn).toBe(true);
    expect(run(on, { type: 'rawSignalChanged', on: false }).rawSignalOn).toBe(false);
  });

  it('reopen resets the Test_Area clock and entries', () => {
    const s = run(
      opened(100),
      { type: 'testEntryAdded', entry: { kind: 'press', atMs: 10 } },
      { type: 'close' },
      { type: 'open', nowMs: 5000 },
    );
    expect(s.testArea).toEqual([]);
    expect(s.testAreaOpenedAtMs).toBe(5000);
  });

  it('events that need an open panel are ignored while closed', () => {
    const s = fresh();
    expect(run(s, { type: 'calibrationStarted' })).toBe(s);
    expect(run(s, { type: 'linkCopied' })).toBe(s);
    expect(run(s, { type: 'testEntryAdded', entry: { kind: 'press', atMs: 1 } })).toBe(s);
  });

  it('turns scanning and phone movement on and off, and refuses the withdrawn blowing source', () => {
    const s = run(opened(), { type: 'settingChanged', field: 'scanning', value: true });
    expect(s.settings.scanning).toBe(true);
    expect(run(s, { type: 'settingChanged', field: 'motionControl', value: true }).settings.motionControl).toBe(true);
    expect(run(s, { type: 'settingChanged', field: 'signalSource', value: 'blow' as never }).settings).toBe(s.settings);
  });

  it('chooses the face, its gesture and its sensitivity, clamped, and refuses an unknown gesture (face-adapter 3.4)', () => {
    const s = run(opened(), { type: 'settingChanged', field: 'signalSource', value: 'face' });
    expect(s.settings.signalSource).toBe('face');
    const eyes = run(s, { type: 'settingChanged', field: 'faceGesture', value: 'eyes' });
    expect(eyes.settings.faceGesture).toBe('eyes');
    expect(run(eyes, { type: 'settingChanged', field: 'faceGesture', value: 'nose' as never }).settings).toBe(eyes.settings);
    expect(run(eyes, { type: 'settingChanged', field: 'faceSensitivity', value: 140 }).settings.faceSensitivity).toBe(100);
    expect(run(eyes, { type: 'settingChanged', field: 'faceSensitivity', value: 30 }).settings.faceSensitivity).toBe(30);
  });

  it('"Reset to default settings" sets every setting to the given defaults, keeping the panel open', () => {
    const changed = run(
      opened(),
      { type: 'settingChanged', field: 'volume', value: 5 },
      { type: 'settingChanged', field: 'scanning', value: true },
      { type: 'settingChanged', field: 'theme', value: 'day' },
    );
    const reset = run(changed, { type: 'settingsReset', defaults: { ...DEFAULT_CONSOLE_SETTINGS, language: 'pl' } });
    expect(reset.settings).toEqual({ ...DEFAULT_CONSOLE_SETTINGS, language: 'pl' });
    expect(reset.screen).toBe('open');
  });

  it('"Undo" puts the given settings back, clamped, keeping the panel open', () => {
    const changed = run(opened(), { type: 'settingChanged', field: 'volume', value: 90 });
    const undone = run(changed, { type: 'settingsUndone', settings: { ...changed.settings, volume: 50 } });
    expect(undone.settings).toEqual({ ...changed.settings, volume: 50 });
    expect(undone.screen).toBe('open');
    expect(run(changed, { type: 'settingsUndone', settings: { ...changed.settings, volume: 400 } }).settings.volume).toBe(100);
  });
});

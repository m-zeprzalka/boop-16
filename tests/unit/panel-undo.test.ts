import { describe, expect, it } from 'vitest';
import { UNDO_SHOW_MS, changedFields, recordChange, undoVisible, undoneSettings } from '../../skeleton/src/console/panel-undo';
import { createPanelState, reducePanel, type PanelEvent } from '../../skeleton/src/console/panel-reducer';
import { DEFAULT_CONSOLE_SETTINGS, type ConsoleSettings } from '../../skeleton/src/settings/console-settings';

const base: ConsoleSettings = DEFAULT_CONSOLE_SETTINGS;
const apply = (settings: ConsoleSettings, event: PanelEvent): ConsoleSettings =>
  reducePanel({ ...createPanelState(settings), screen: 'open' }, event).settings;

describe('panel undo', () => {
  it('shows for UNDO_SHOW_MS after a change and puts the previous value back', () => {
    const after = { ...base, volume: 60 };
    const undo = recordChange(null, 'control.volume', base, after, 1000);
    expect(undo).not.toBeNull();
    expect(undoVisible(undo, 1000)).toBe(true);
    expect(undoVisible(undo, 1000 + UNDO_SHOW_MS - 1)).toBe(true);
    expect(undoVisible(undo, 1000 + UNDO_SHOW_MS)).toBe(false);
    expect(undoVisible(null, 0)).toBe(false);
    expect(undoneSettings(undo!, after)).toEqual(base);
  });

  it('a press that changes nothing keeps the pending Undo', () => {
    const undo = recordChange(null, 'control.volume', base, { ...base, volume: 60 }, 0);
    expect(recordChange(undo, 'control.volume', base, base, 500)).toBe(undo);
    expect(recordChange(null, 'control.volume', base, base, 500)).toBeNull();
  });

  it('a run of presses on one control is one change; Undo goes back to before the first press', () => {
    let settings = base;
    let undo = null;
    for (const [volume, at] of [[60, 0], [70, 2000], [80, 4000]] as const) {
      const next = { ...settings, volume };
      undo = recordChange(undo, 'control.volume', settings, next, at);
      settings = next;
    }
    expect(undoVisible(undo, 4000 + UNDO_SHOW_MS - 1)).toBe(true);
    expect(undoneSettings(undo!, settings).volume).toBe(base.volume);
  });

  it('a change on another control replaces the pending Undo', () => {
    const louder = { ...base, volume: 60 };
    const first = recordChange(null, 'control.volume', base, louder, 0);
    const day = { ...louder, theme: 'day' as const };
    const second = recordChange(first, 'control.theme', louder, day, 100);
    expect(second?.control).toBe('control.theme');
    expect(undoneSettings(second!, day)).toEqual(louder);
  });

  it('after its time the same control starts a new Undo from the value it has then', () => {
    const louder = { ...base, volume: 60 };
    const first = recordChange(null, 'control.volume', base, louder, 0);
    const loudest = { ...louder, volume: 70 };
    const second = recordChange(first, 'control.volume', louder, loudest, UNDO_SHOW_MS + 1);
    expect(undoneSettings(second!, loudest).volume).toBe(60);
  });

  it('undoing a number of repetitions also gives back the automatic length', () => {
    const after = apply(base, { type: 'settingChanged', field: 'repetitionTarget', value: 11 });
    expect(after.repetitionsAuto).toBe(false);
    const undo = recordChange(null, 'control.repetitionTarget', base, after, 0);
    expect(changedFields(base, after)).toEqual(expect.arrayContaining(['repetitionTarget', 'repetitionsAuto']));
    expect(undoneSettings(undo!, after)).toEqual(base);
  });

  it('undoing "Reset to default settings" gives back every setting it changed', () => {
    const own: ConsoleSettings = { ...base, volume: 20, theme: 'day', scanning: true, language: 'pl' };
    const reset = apply(own, { type: 'settingsReset', defaults: base });
    const undo = recordChange(null, 'panel.reset', own, reset, 0);
    expect(undoneSettings(undo!, reset)).toEqual(own);
  });

  it('only the settings the change touched go back', () => {
    const louder = { ...base, volume: 60 };
    const undo = recordChange(null, 'control.volume', base, louder, 0);
    // Something outside the panel changed meanwhile (a microphone error set the way to play).
    const later = { ...louder, signalSource: 'sound' as const };
    expect(undoneSettings(undo!, later)).toEqual({ ...base, signalSource: 'sound' });
  });
});

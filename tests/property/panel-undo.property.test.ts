import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { STEPPER_LADDERS, stepValue, type StepDirection, type StepperField } from '../../skeleton/src/console/panel-stepper';
import { UNDO_SHOW_MS, changedFields, recordChange, undoVisible, undoneSettings, type PanelUndo } from '../../skeleton/src/console/panel-undo';
import { createPanelState, reducePanel, type PanelEvent } from '../../skeleton/src/console/panel-reducer';
import { DEFAULT_CONSOLE_SETTINGS, type ConsoleSettings } from '../../skeleton/src/settings/console-settings';

const FIELDS = Object.keys(STEPPER_LADDERS) as StepperField[];
const TOGGLES = ['highContrast', 'reducedMotion', 'bigScreen', 'repetitionsAuto', 'scanning', 'motionControl'] as const;
type Control = { kind: 'step'; field: StepperField; direction: StepDirection } | { kind: 'toggle'; field: (typeof TOGGLES)[number] };

const controlArb: fc.Arbitrary<Control> = fc.oneof(
  fc.record({ kind: fc.constant('step' as const), field: fc.constantFrom(...FIELDS), direction: fc.constantFrom<StepDirection>(-1, 1) }),
  fc.record({ kind: fc.constant('toggle' as const), field: fc.constantFrom(...TOGGLES) }),
);

/** One press of a control through the real reducer: the settings after it. */
function press(settings: ConsoleSettings, control: Control): ConsoleSettings {
  const value = control.kind === 'step' ? stepValue(STEPPER_LADDERS[control.field], settings[control.field], control.direction) : !settings[control.field];
  const event: PanelEvent = { type: 'settingChanged', field: control.field, value };
  return reducePanel({ ...createPanelState(settings), screen: 'open' }, event).settings;
}

describe('panel undo', () => {
  // Feature: console-shell, Property 39: Undo puts back the settings from before the last run of changes on one control, and only while it shows
  it('after any changes, then a run of presses on one control, Undo gives back the settings from before that run', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(controlArb, fc.integer({ min: 0, max: 3 * UNDO_SHOW_MS })), { maxLength: 8 }),
        fc.oneof(
          fc.record({ kind: fc.constant('step' as const), field: fc.constantFrom(...FIELDS) }),
          fc.record({ kind: fc.constant('toggle' as const), field: fc.constantFrom(...TOGGLES) }),
        ),
        fc.array(fc.tuple(fc.constantFrom<StepDirection>(-1, 1), fc.integer({ min: 0, max: Math.floor(UNDO_SHOW_MS / 6) })), { minLength: 1, maxLength: 6 }),
        (prefix, runControl, run) => {
          let settings = DEFAULT_CONSOLE_SETTINGS;
          let undo: PanelUndo | null = null;
          let now = 0;
          for (const [control, gap] of prefix) {
            now += gap;
            const next = press(settings, control);
            undo = recordChange(undo, control.field, settings, next, now);
            settings = next;
          }
          // The run starts after the prefix's Undo is gone, so it cannot merge with it.
          now += UNDO_SHOW_MS;
          const beforeRun = settings;
          const pendingBeforeRun = undo;
          // The time of the last press that changed something (a press at a stepper's end changes nothing).
          let lastChange = now;
          for (const [direction, gap] of run) {
            now += gap;
            const control: Control = runControl.kind === 'step' ? { kind: 'step', field: runControl.field, direction } : runControl;
            const next = press(settings, control);
            undo = recordChange(undo, runControl.field, settings, next, now);
            if (changedFields(settings, next).length > 0) lastChange = now;
            settings = next;
          }
          if (undo === pendingBeforeRun) {
            // Nothing in the run changed a setting (a stepper at its end): the old Undo is untouched.
            expect(settings).toEqual(beforeRun);
            return;
          }
          expect(undo).not.toBeNull();
          expect(undoVisible(undo, lastChange + UNDO_SHOW_MS - 1)).toBe(true);
          expect(undoVisible(undo, lastChange + UNDO_SHOW_MS)).toBe(false);
          expect(undoneSettings(undo!, settings)).toEqual(beforeRun);
        },
      ),
      { numRuns: 300 },
    );
  });
});

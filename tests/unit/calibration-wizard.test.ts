import { describe, it, expect } from 'vitest';
import {
  calibrationPhaseMessageKey,
  calibrationStatusKey,
  needsCalibrationOnLoad,
  showsRetry,
  showsStart,
  CALIBRATION_RETRY_KEY,
  CALIBRATION_ASK_FIRST_KEY,
} from '../../skeleton/src/console/calibration-wizard';
import {
  createPanelState,
  reducePanel,
  type PanelEvent,
  type PanelState,
} from '../../skeleton/src/console/panel-reducer';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';

const run = (s: PanelState, ...events: PanelEvent[]): PanelState => events.reduce(reducePanel, s);
const opened = (): PanelState =>
  run(createPanelState(DEFAULT_CONSOLE_SETTINGS), { type: 'open', nowMs: 0 });
const LEVELS = { silenceLevel: 0.1, soundLevel: 0.7 };

describe('calibration wizard message paths', () => {
  it('success: shows the success message and stores the levels (8.5)', () => {
    const s = run(
      opened(),
      { type: 'calibrationStarted' },
      { type: 'calibrationProgress', phase: 'silence', progress: 0.5 },
      { type: 'calibrationProgress', phase: 'sound', progress: 0.2 },
      { type: 'calibrationFinished', ...LEVELS },
    );
    expect(s.calibration).toEqual({ kind: 'success' });
    expect(calibrationPhaseMessageKey(s.calibration)).toBe('calibration.success');
    expect(s.calibratedLevels).toEqual(LEVELS);
    expect(calibrationStatusKey(s.calibratedLevels)).toBe('calibration.status.calibrated');
    expect(showsRetry(s.calibration)).toBe(false);
  });

  it('running phases map to the silence and sound instructions', () => {
    const s = run(opened(), { type: 'calibrationStarted' });
    expect(calibrationPhaseMessageKey(s.calibration)).toBe('calibration.phase.silence');
    const t = run(s, { type: 'calibrationProgress', phase: 'sound', progress: 0.5 });
    expect(calibrationPhaseMessageKey(t.calibration)).toBe('calibration.phase.sound');
    expect(showsStart(t.calibration)).toBe(false);
  });

  const reasons = [
    ['insufficient-separation', 'calibration.failure.separation'],
    ['insufficient-samples', 'calibration.failure.samples'],
  ] as const;

  for (const [reason, key] of reasons) {
    it(`failure "${reason}": own message, retry offered, previous Gate kept (8.6)`, () => {
      const first = run(
        opened(),
        { type: 'calibrationStarted' },
        { type: 'calibrationFinished', ...LEVELS },
      );
      const s = run(first, { type: 'calibrationStarted' }, { type: 'calibrationFailed', reason });
      expect(s.calibration).toEqual({ kind: 'failure', reason });
      expect(calibrationPhaseMessageKey(s.calibration)).toBe(key);
      expect(showsRetry(s.calibration)).toBe(true);
      expect(showsStart(s.calibration)).toBe(true);
      expect(CALIBRATION_RETRY_KEY).toBe('calibration.retry');
      expect(s.calibratedLevels).toEqual(LEVELS);
    });

    it(`failure "${reason}" without earlier levels stays not calibrated`, () => {
      const s = run(opened(), { type: 'calibrationStarted' }, { type: 'calibrationFailed', reason });
      expect(s.calibratedLevels).toBeNull();
      expect(calibrationStatusKey(s.calibratedLevels)).toBe('calibration.status.notCalibrated');
    });

    it(`retry after "${reason}" starts a new run`, () => {
      const s = run(
        opened(),
        { type: 'calibrationStarted' },
        { type: 'calibrationFailed', reason },
        { type: 'calibrationStarted' },
      );
      expect(s.calibration).toEqual({ kind: 'running', phase: 'silence', progress: 0 });
    });
  }

  it('not calibrated: status key and idle start message (8.10)', () => {
    const s = opened();
    expect(calibrationStatusKey(s.calibratedLevels)).toBe('calibration.status.notCalibrated');
    expect(calibrationPhaseMessageKey(s.calibration)).toBe('calibration.start');
    expect(showsStart(s.calibration)).toBe(true);
    expect(showsRetry(s.calibration)).toBe(false);
  });

  it('closing the panel without calibrating is allowed (8.10)', () => {
    const s = run(opened(), { type: 'close' });
    expect(s.screen).toBe('closed');
    expect(s.calibratedLevels).toBeNull();
  });

  it('asks to calibrate on load only in sound mode without levels (8.1)', () => {
    expect(needsCalibrationOnLoad('sound', null)).toBe(true);
    expect(needsCalibrationOnLoad('sound', LEVELS)).toBe(false);
    expect(needsCalibrationOnLoad('press', null)).toBe(false);
    expect(CALIBRATION_ASK_FIRST_KEY).toBe('calibration.askFirst');
  });

  it('cancel on close keeps the previous Gate and resets the wizard (8.11)', () => {
    const first = run(
      opened(),
      { type: 'calibrationStarted' },
      { type: 'calibrationFinished', ...LEVELS },
    );
    const s = run(
      first,
      { type: 'calibrationStarted' },
      { type: 'calibrationProgress', phase: 'sound', progress: 0.4 },
      { type: 'close' },
    );
    expect(s.screen).toBe('closed');
    expect(s.calibration).toEqual({ kind: 'idle' });
    expect(s.calibratedLevels).toEqual(LEVELS);
  });

  it('cancel on close with no earlier levels leaves the status not calibrated (8.11)', () => {
    const s = run(opened(), { type: 'calibrationStarted' }, { type: 'close' });
    expect(s.calibration).toEqual({ kind: 'idle' });
    expect(s.calibratedLevels).toBeNull();
  });

  it('a late result after cancel is ignored', () => {
    const s = run(
      opened(),
      { type: 'calibrationStarted' },
      { type: 'close' },
      { type: 'calibrationFinished', ...LEVELS },
    );
    expect(s.calibratedLevels).toBeNull();
  });
});

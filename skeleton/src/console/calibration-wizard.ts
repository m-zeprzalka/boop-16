/**
 * Calibration wizard logic. Pure module: no DOM, no Phaser.
 * Reuses the math in adapters/calibration.ts; this file only combines it with
 * the sensitivity setting and maps wizard state to I18n message keys.
 */
import { isSignalSource, usesMicrophone } from '../settings/console-settings';
import type { SoundAdapterErrorReason } from '../adapters/sound-adapter';

/** The I18n key of the message for a microphone that could not start, by reason. */
export function soundErrorKey(reason: SoundAdapterErrorReason | undefined): string {
  switch (reason) {
    case 'denied':
      return 'sound.error.denied';
    case 'no-api':
      return 'sound.error.browser';
    case 'busy':
      return 'sound.error.busy';
    case 'no-device':
      return 'sound.error.noDevice';
    default:
      return 'sound.error';
  }
}
import { applySensitivity, computeHysteresisMargin } from '../adapters/calibration';

export type CalibrationFailureReason = 'insufficient-separation' | 'insufficient-samples';

export type CalibrationUiPhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running'; readonly phase: 'silence' | 'sound'; readonly progress: number }
  | { readonly kind: 'success' }
  | { readonly kind: 'failure'; readonly reason: CalibrationFailureReason };

export interface CalibrationLevels {
  readonly silenceLevel: number;
  readonly soundLevel: number;
}

export interface GateComputation {
  readonly gate: number;
  readonly hysteresisMargin: number;
}

/**
 * Gate and hysteresis margin for the given levels and sensitivity percent (0..100).
 * A higher sensitivity never gives a higher Gate; the Gate stays between the levels.
 */
export function computeGateForSensitivity(
  levels: CalibrationLevels,
  sensitivityPercent: number,
): GateComputation {
  const gate = applySensitivity(
    levels.silenceLevel,
    levels.soundLevel,
    1 - sensitivityPercent / 100,
  );
  return { gate, hysteresisMargin: computeHysteresisMargin(levels.silenceLevel, gate) };
}

/** I18n key of the instruction or result message for a wizard phase. */
export function calibrationPhaseMessageKey(phase: CalibrationUiPhase): string {
  switch (phase.kind) {
    case 'idle':
      return 'calibration.start';
    case 'running':
      return phase.phase === 'silence' ? 'calibration.phase.silence' : 'calibration.phase.sound';
    case 'success':
      return 'calibration.success';
    case 'failure':
      return phase.reason === 'insufficient-separation'
        ? 'calibration.failure.separation'
        : 'calibration.failure.samples';
  }
}

/** I18n key of the status line: calibrated this page session or not. */
export function calibrationStatusKey(levels: CalibrationLevels | null): string {
  return levels === null ? 'calibration.status.notCalibrated' : 'calibration.status.calibrated';
}

/** Key of the ask-first message shown when sound mode starts without levels. */
export const CALIBRATION_ASK_FIRST_KEY = 'calibration.askFirst';

/** Key of the retry button, offered after a failure. */
export const CALIBRATION_RETRY_KEY = 'calibration.retry';

/** The retry button is offered only after a failure. */
export function showsRetry(phase: CalibrationUiPhase): boolean {
  return phase.kind === 'failure';
}

/** The start button is offered when nothing is running. */
export function showsStart(phase: CalibrationUiPhase): boolean {
  return phase.kind !== 'running';
}

/**
 * Whether the panel should open on the wizard at page load:
 * a microphone source (voice or blowing) and no levels in this page session.
 */
export function needsCalibrationOnLoad(
  signalSource: string,
  levels: CalibrationLevels | null,
): boolean {
  return isSignalSource(signalSource) && usesMicrophone(signalSource) && levels === null;
}

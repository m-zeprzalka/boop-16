/**
 * The steppers of the settings panel: every number setting is changed with a
 * big "-" and a big "+" button around its value, never with a slider, so a
 * finger that drags or scrolls the panel can never change a value. Pure: no
 * DOM, no Phaser.
 *
 * Each setting has a ladder: the values a press can reach, from the lowest to
 * the highest (its range in `console-settings.ts`). The ladder is finer where
 * small changes matter (a short wait, a small tilt) and coarser where they do
 * not, so every useful value is a few presses away. A press moves to the next
 * ladder value up or down; a value from a settings link that is not on the
 * ladder moves to the nearest ladder value in that direction. At an end of the
 * ladder that button does nothing (the view shows it disabled).
 */
import {
  ACCEPTANCE_DELAY_MAX_MS,
  ACCEPTANCE_DELAY_MIN_MS,
  HOLD_THRESHOLD_MAX_MS,
  HOLD_THRESHOLD_MIN_MS,
  IGNORE_REPEAT_MAX_MS,
  IGNORE_REPEAT_MIN_MS,
} from '../engine';
import { FACE_SENSITIVITY_MAX, FACE_SENSITIVITY_MIN } from '../adapters/face-gate';
import { MOTION_ANGLE_MAX, MOTION_ANGLE_MIN } from '../adapters/motion-adapter';
import {
  GAME_SPEED_MAX,
  GAME_SPEED_MIN,
  PERCENT_MAX,
  PERCENT_MIN,
  REPETITION_TARGET_MAX,
  REPETITION_TARGET_MIN,
  SCAN_INTERVAL_MAX_MS,
  SCAN_INTERVAL_MIN_MS,
  TIMING_WINDOW_MAX,
  TIMING_WINDOW_MIN,
} from '../settings/console-settings';

/** The number settings of the panel, each changed with a stepper. */
export type StepperField =
  | 'volume'
  | 'sensitivity'
  | 'acceptanceDelayMs'
  | 'ignoreRepeatMs'
  | 'holdThresholdMs'
  | 'repetitionTarget'
  | 'timingWindow'
  | 'gameSpeed'
  | 'scanIntervalMs'
  | 'motionAngle'
  | 'faceSensitivity';

/** Which way a stepper button moves the value: -1 the "-" button, +1 the "+" button. */
export type StepDirection = -1 | 1;

/** `from`, `from + step`, ... up to and including `to` (whole numbers). */
function range(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let v = from; v <= to; v += step) out.push(v);
  return out;
}

/**
 * The ladder of every stepper: strictly increasing whole numbers, the first the
 * setting's minimum and the last its maximum.
 */
export const STEPPER_LADDERS: Readonly<Record<StepperField, readonly number[]>> = Object.freeze({
  // 0, 10, ... 100 %: eleven clear steps.
  volume: Object.freeze(range(PERCENT_MIN, PERCENT_MAX, 10)),
  // 0, 5, ... 100 %: fine enough to tune the microphone.
  sensitivity: Object.freeze(range(PERCENT_MIN, PERCENT_MAX, 5)),
  acceptanceDelayMs: Object.freeze([
    ACCEPTANCE_DELAY_MIN_MS, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1250, 1500, 1750, ACCEPTANCE_DELAY_MAX_MS,
  ]),
  ignoreRepeatMs: Object.freeze([
    IGNORE_REPEAT_MIN_MS, 100, 200, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500, IGNORE_REPEAT_MAX_MS,
  ]),
  holdThresholdMs: Object.freeze([
    HOLD_THRESHOLD_MIN_MS, 400, 500, 600, 700, 800, 1000, 1250, 1500, 2000, 2500, 3000, 4000, HOLD_THRESHOLD_MAX_MS,
  ]),
  // One by one up to 30, then 32 (the Polish alphabet; the English one is 26), then by 5 to 50, then by 10.
  repetitionTarget: Object.freeze([
    ...range(REPETITION_TARGET_MIN, 30, 1),
    32,
    35,
    40,
    45,
    50,
    ...range(60, REPETITION_TARGET_MAX, 10),
  ]),
  // 20, 30, ... 100 %.
  timingWindow: Object.freeze(range(TIMING_WINDOW_MIN, TIMING_WINDOW_MAX, 10)),
  // 40, 50, ... 160 %.
  gameSpeed: Object.freeze(range(GAME_SPEED_MIN, GAME_SPEED_MAX, 10)),
  scanIntervalMs: Object.freeze([
    SCAN_INTERVAL_MIN_MS, 750, 1000, 1250, 1500, 1750, 2000, 2500, 3000, 3500, 4000, 4500, SCAN_INTERVAL_MAX_MS,
  ]),
  motionAngle: Object.freeze([MOTION_ANGLE_MIN, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 70, 80, MOTION_ANGLE_MAX]),
  // 0, 10, ... 100 %: eleven clear steps of the face movement that counts.
  faceSensitivity: Object.freeze(range(FACE_SENSITIVITY_MIN, FACE_SENSITIVITY_MAX, 10)),
});

/**
 * The value one press of the button in `direction` gives: the next ladder value
 * above (+1) or below (-1) `value`. At or past an end it is that end, so the
 * result is always on the ladder and never outside the setting's range. A value
 * that is not a finite number moves to the ladder's lowest (-1) or highest (+1) value.
 */
export function stepValue(ladder: readonly number[], value: number, direction: StepDirection): number {
  const first = ladder[0];
  const last = ladder[ladder.length - 1];
  if (first === undefined || last === undefined) return value;
  if (!Number.isFinite(value)) return direction === 1 ? last : first;
  if (direction === 1) {
    for (const v of ladder) if (v > value) return v;
    return last;
  }
  for (let i = ladder.length - 1; i >= 0; i--) {
    const v = ladder[i] as number;
    if (v < value) return v;
  }
  return first;
}

/** True when a press in `direction` changes `value` (false at, or past, that end of the ladder). */
export function canStep(ladder: readonly number[], value: number, direction: StepDirection): boolean {
  const first = ladder[0];
  const last = ladder[ladder.length - 1];
  if (first === undefined || last === undefined) return false;
  if (!Number.isFinite(value)) return true;
  return direction === 1 ? value < last : value > first;
}

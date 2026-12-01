/**
 * Face gate: a face gesture as an on/off signal. Pure: no DOM, no clock, no model.
 *
 * The face model (on the device, `face-adapter.ts`) gives a score from 0 to 1 for
 * each face movement it knows (its "blendshapes"). The child's gesture is one of
 * them: the mouth opening (`jawOpen`) or the eyes opening wide (the mean of
 * `eyeWideLeft` and `eyeWideRight`, so the mirror image changes nothing). This
 * module turns those scores, frame by frame, into the on/off timeline the signal
 * engine hears:
 *
 * - smoothing: the score is low-pass filtered with a time constant, so the model's
 *   small frame-to-frame jitter never toggles the signal;
 * - hysteresis: on at or over the on threshold, off only under the lower off
 *   threshold (a share of the on threshold), unchanged in between;
 * - a short minimum duration: the gesture must stay over the on threshold for
 *   `holdMs` before it counts, so a natural movement (a word, a yawn starting,
 *   a surprised look) does not trigger; and the score must stay under the off
 *   threshold for `releaseMs` before the signal goes off, so a blink inside an
 *   eyes-wide hold does not break it;
 * - no face found: nothing builds up, and a signal that was on goes off once the
 *   face has been missing for the release time (one frame the model misses does
 *   not break a hold); with no face it is never on.
 *
 * Thresholds follow the therapist's face sensitivity (0..100): higher is a
 * smaller movement. The defaults suit small children: a clearly open mouth
 * counts, talking does not.
 *
 * _Requirements: face-adapter 1.1-1.7, 4.1-4.4_
 */

/** The face gestures a child can play with. */
export type FaceGesture = 'mouth' | 'eyes';

/** Every face gesture, in their order in the settings. */
export const FACE_GESTURES: readonly FaceGesture[] = ['mouth', 'eyes'];

/** True iff `value` is a face gesture. */
export function isFaceGesture(value: unknown): value is FaceGesture {
  return value === 'mouth' || value === 'eyes';
}

/** The face sensitivity range (percent) and its default. */
export const FACE_SENSITIVITY_MIN = 0;
export const FACE_SENSITIVITY_MAX = 100;
export const FACE_SENSITIVITY_DEFAULT = 50;

/** The face sensitivity clamped to 0..100 and rounded (NaN gives the default). */
export function clampFaceSensitivity(value: number): number {
  if (Number.isNaN(value)) return FACE_SENSITIVITY_DEFAULT;
  return Math.min(FACE_SENSITIVITY_MAX, Math.max(FACE_SENSITIVITY_MIN, Math.round(value)));
}

/** How one gesture is read and judged. */
export interface FaceGestureTuning {
  /** The blendshapes whose mean score is the gesture's score. */
  readonly blendshapes: readonly string[];
  /** The on threshold at sensitivity 0 (the largest movement). */
  readonly hardOn: number;
  /** The on threshold at sensitivity 100 (the smallest movement). */
  readonly easyOn: number;
  /** The off threshold as a share of the on threshold (the hysteresis). */
  readonly offShare: number;
  /** The gesture must stay over the on threshold this long (ms) before it counts. */
  readonly holdMs: number;
  /** The score must stay under the off threshold this long (ms) before the signal goes off. */
  readonly releaseMs: number;
  /** The smoothing time constant (ms): about how long the smoothed score takes to follow a step. */
  readonly smoothingMs: number;
}

/**
 * Per-gesture defaults, tuned for children. The mouth: talking opens the jaw to
 * about 0.1-0.25, a clearly open mouth to 0.4 and more; at the default sensitivity
 * (50) the signal is on from 0.3 and off again under 0.18. The eyes: the
 * model reads a wide-open look lower than an open mouth, so the thresholds are a
 * little lower, the hold a little longer (a surprised glance is short) and the
 * release longer (a blink takes 100-300 ms).
 */
export const FACE_GESTURE_TUNING: Readonly<Record<FaceGesture, FaceGestureTuning>> = Object.freeze({
  mouth: Object.freeze({
    blendshapes: Object.freeze(['jawOpen']),
    hardOn: 0.5,
    easyOn: 0.1,
    offShare: 0.6,
    holdMs: 150,
    releaseMs: 100,
    smoothingMs: 60,
  }),
  eyes: Object.freeze({
    blendshapes: Object.freeze(['eyeWideLeft', 'eyeWideRight']),
    hardOn: 0.45,
    easyOn: 0.08,
    offShare: 0.6,
    holdMs: 200,
    releaseMs: 250,
    smoothingMs: 60,
  }),
});

/** The numbers the gate judges a frame with. */
export interface FaceGateParams {
  /** At or over this smoothed score the gesture is held. */
  readonly on: number;
  /** Under this smoothed score the gesture is relaxed (always below `on`). */
  readonly off: number;
  readonly holdMs: number;
  readonly releaseMs: number;
  readonly smoothingMs: number;
}

/** The gate's numbers for a gesture at a face sensitivity (0..100, clamped). */
export function faceGateParams(gesture: FaceGesture, sensitivity: number): FaceGateParams {
  const tuning = FACE_GESTURE_TUNING[isFaceGesture(gesture) ? gesture : 'mouth'];
  const share = clampFaceSensitivity(sensitivity) / FACE_SENSITIVITY_MAX;
  const on = tuning.hardOn + (tuning.easyOn - tuning.hardOn) * share;
  return {
    on,
    off: on * tuning.offShare,
    holdMs: tuning.holdMs,
    releaseMs: tuning.releaseMs,
    smoothingMs: tuning.smoothingMs,
  };
}

/** One blendshape score as the face model gives it. */
export interface FaceCategory {
  readonly categoryName: string;
  readonly score: number;
}

/**
 * The gesture's score (0..1) from one face's blendshapes: the mean of the
 * gesture's blendshapes. NaN when any of them is missing or not a number.
 */
export function gestureScore(categories: readonly FaceCategory[], gesture: FaceGesture): number {
  const names = FACE_GESTURE_TUNING[isFaceGesture(gesture) ? gesture : 'mouth'].blendshapes;
  let sum = 0;
  for (const name of names) {
    const found = categories.find((c) => c.categoryName === name);
    if (found === undefined || !Number.isFinite(found.score)) return Number.NaN;
    sum += Math.min(1, Math.max(0, found.score));
  }
  return names.length === 0 ? Number.NaN : sum / names.length;
}

/** One frame for the gate: its time (ms) and the gesture's score, or null when no face was found. */
export interface FaceFrame {
  readonly timestamp: number;
  readonly score: number | null;
}

/** The gate between frames. */
export interface FaceGateState {
  /** The signal. */
  readonly on: boolean;
  /** A face was found in the last frame. */
  readonly face: boolean;
  /** The smoothed score; NaN while no face is found. */
  readonly level: number;
  /** While off: since when the level has been at or over the on threshold, else null. */
  readonly aboveSince: number | null;
  /** While on: since when the level has been under the off threshold, else null. */
  readonly belowSince: number | null;
  /** The last frame's time (never goes backwards). */
  readonly lastTimestamp: number;
}

/** The gate before any frame: off, no face. */
export const FACE_GATE_IDLE: FaceGateState = Object.freeze({
  on: false,
  face: false,
  level: Number.NaN,
  aboveSince: null,
  belowSince: null,
  lastTimestamp: Number.NEGATIVE_INFINITY,
});

/**
 * The gate after one more frame. Pure. A frame with no face (or no usable score) clears
 * the smoothing and never turns the signal on; a signal that was on goes off once the face
 * has been missing for `releaseMs`. A frame time that is not a number or goes backwards
 * counts as the last frame's time.
 */
export function stepFaceGate(state: FaceGateState, frame: FaceFrame, params: FaceGateParams): FaceGateState {
  const last = state.lastTimestamp;
  const at = Number.isFinite(frame.timestamp)
    ? Number.isFinite(last)
      ? Math.max(frame.timestamp, last)
      : frame.timestamp
    : Number.isFinite(last)
      ? last
      : 0;
  const score = frame.score;
  if (score === null || !Number.isFinite(score)) {
    // No face: nothing builds up. A signal that was on goes off once the face has been
    // missing for the release time (a frame the model misses mid-hold does not break it).
    if (state.on) {
      const since = state.belowSince ?? at;
      if (at - since < params.releaseMs) {
        return { on: true, face: false, level: Number.NaN, aboveSince: null, belowSince: since, lastTimestamp: at };
      }
    }
    return { on: false, face: false, level: Number.NaN, aboveSince: null, belowSince: null, lastTimestamp: at };
  }
  const clamped = Math.min(1, Math.max(0, score));
  let level: number;
  if (!state.face || !Number.isFinite(state.level)) {
    level = clamped;
  } else {
    const dt = Number.isFinite(last) ? Math.max(0, at - last) : 0;
    const alpha = params.smoothingMs > 0 ? 1 - Math.exp(-dt / params.smoothingMs) : 1;
    level = state.level + (clamped - state.level) * alpha;
  }
  if (!state.on) {
    if (level >= params.on) {
      const since = state.aboveSince ?? at;
      if (at - since >= params.holdMs) {
        return { on: true, face: true, level, aboveSince: null, belowSince: null, lastTimestamp: at };
      }
      return { on: false, face: true, level, aboveSince: since, belowSince: null, lastTimestamp: at };
    }
    return { on: false, face: true, level, aboveSince: null, belowSince: null, lastTimestamp: at };
  }
  if (level < params.off) {
    const since = state.belowSince ?? at;
    if (at - since >= params.releaseMs) {
      return { on: false, face: true, level, aboveSince: null, belowSince: null, lastTimestamp: at };
    }
    return { on: true, face: true, level, aboveSince: null, belowSince: since, lastTimestamp: at };
  }
  return { on: true, face: true, level, aboveSince: null, belowSince: null, lastTimestamp: at };
}

/**
 * Where a score sits on the preview's meter (0..1): the on threshold at `FACE_METER_ON_SHARE`
 * of the bar, so a child sees how far there is still to go, and anything well over it full.
 */
export const FACE_METER_ON_SHARE = 0.6;

export function faceMeterShare(level: number, params: Pick<FaceGateParams, 'on'>): number {
  if (!Number.isFinite(level) || !(params.on > 0)) return 0;
  return Math.min(1, Math.max(0, (level / params.on) * FACE_METER_ON_SHARE));
}

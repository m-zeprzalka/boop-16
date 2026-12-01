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

/**
 * The face must have been seen steadily this long before a gesture can count: when a game
 * starts, when the face comes back into view, and after frames stopped coming for a while.
 * The camera is still setting its light and the model is still finding the face then, so the
 * first readings jump; on a slow phone they once made the ghost hop by itself.
 */
export const FACE_SETTLE_MS = 600;

/**
 * When a game starts (and when the page comes back), the face must stay in view this long
 * before anything counts: a countdown (3, 2, 1) shown on the camera picture. A phone's front
 * camera is still setting its light and the model is still finding the face then, so the
 * readings jump wildly; on a real phone the ghost hopped by itself in those first seconds.
 * The countdown starts again when the face is away for longer than FACE_MAX_GAP_MS.
 */
export const FACE_COUNTDOWN_MS = 3000;

/** A face missing, or no frames at all, for longer than this starts the face afresh (it settles again). */
export const FACE_MAX_GAP_MS = 500;

/** Frames over the on line before the signal turns on (with the hold time): two far-apart frames are not a hold. */
export const FACE_MIN_FRAMES = 3;

/** The numbers the gate judges a frame with. */
export interface FaceGateParams {
  /** At or over this smoothed score the gesture is held. */
  readonly on: number;
  /** Under this smoothed score the gesture is relaxed (always below `on`). */
  readonly off: number;
  readonly holdMs: number;
  readonly releaseMs: number;
  readonly smoothingMs: number;
  /** FACE_SETTLE_MS: the face seen steadily this long before a gesture counts. */
  readonly settleMs: number;
  /** FACE_MAX_GAP_MS: longer without a face (or without frames) starts the face afresh. */
  readonly maxGapMs: number;
  /** FACE_MIN_FRAMES: frames over the on line needed for the hold. */
  readonly minFrames: number;
  /** FACE_COUNTDOWN_MS: the face in view this long at the start before anything counts. */
  readonly countdownMs: number;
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
    settleMs: FACE_SETTLE_MS,
    maxGapMs: FACE_MAX_GAP_MS,
    minFrames: FACE_MIN_FRAMES,
    countdownMs: FACE_COUNTDOWN_MS,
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
  /** While off: frames at or over the on threshold since `aboveSince`. */
  readonly aboveFrames: number;
  /** Since when the face has been seen steadily (short misses do not count), else null. */
  readonly faceSince: number | null;
  /** The last frame with a face, else null. */
  readonly lastFaceAt: number | null;
  /** The start countdown is over (the face stayed in view for `countdownMs`): gestures count. */
  readonly armed: boolean;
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
  aboveFrames: 0,
  belowSince: null,
  faceSince: null,
  lastFaceAt: null,
  armed: false,
  lastTimestamp: Number.NEGATIVE_INFINITY,
});

/**
 * The gate after one more frame. Pure. A frame with no face (or no usable score) clears
 * the smoothing and never turns the signal on; a signal that was on goes off once the face
 * has been missing for `releaseMs`. Nothing counts until the start countdown is over (the
 * face in view for `countdownMs`, `armed`). The signal turns on only when the face has settled
 * (`settleMs` seen steadily) and the level has stayed over the on line for `holdMs` and at
 * least `minFrames` frames. A frame time that is not a number or goes backwards counts as
 * the last frame's time.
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
  // How long the face has been seen steadily is kept through a short miss.
  const seen = { faceSince: state.faceSince, lastFaceAt: state.lastFaceAt, armed: state.armed };
  if (score === null || !Number.isFinite(score)) {
    // No face: nothing builds up. A signal that was on goes off once the face has been
    // missing for the release time (a frame the model misses mid-hold does not break it).
    if (state.on) {
      const since = state.belowSince ?? at;
      if (at - since < params.releaseMs) {
        return { on: true, face: false, level: Number.NaN, aboveSince: null, aboveFrames: 0, belowSince: since, ...seen, lastTimestamp: at };
      }
    }
    return { on: false, face: false, level: Number.NaN, aboveSince: null, aboveFrames: 0, belowSince: null, ...seen, lastTimestamp: at };
  }
  const clamped = Math.min(1, Math.max(0, score));
  // A face seen for the first time, back after a while, or after frames stopped coming (a
  // phone that froze for a moment) starts afresh: it must settle before a gesture counts,
  // and nothing seen before the gap carries over.
  const fresh = state.lastFaceAt === null || !(at - state.lastFaceAt <= params.maxGapMs);
  const faceSince = fresh ? at : (state.faceSince ?? at);
  // The start countdown: nothing builds up until the face has stayed in view for countdownMs.
  const armed = state.armed || at - faceSince >= params.countdownMs;
  const face = { faceSince, lastFaceAt: at, armed };
  let level: number;
  if (fresh || !state.face || !Number.isFinite(state.level)) {
    level = clamped;
  } else {
    const dt = Number.isFinite(last) ? Math.max(0, at - last) : 0;
    const alpha = params.smoothingMs > 0 ? 1 - Math.exp(-dt / params.smoothingMs) : 1;
    level = state.level + (clamped - state.level) * alpha;
  }
  if (!state.on) {
    if (level >= params.on && armed && state.armed) {
      const continuing = !fresh && state.aboveSince !== null;
      const since = continuing ? (state.aboveSince as number) : at;
      const frames = continuing ? state.aboveFrames + 1 : 1;
      const settled = at - faceSince >= params.settleMs;
      if (settled && at - since >= params.holdMs && frames >= params.minFrames) {
        return { on: true, face: true, level, aboveSince: null, aboveFrames: 0, belowSince: null, ...face, lastTimestamp: at };
      }
      return { on: false, face: true, level, aboveSince: since, aboveFrames: frames, belowSince: null, ...face, lastTimestamp: at };
    }
    return { on: false, face: true, level, aboveSince: null, aboveFrames: 0, belowSince: null, ...face, lastTimestamp: at };
  }
  if (level < params.off) {
    const since = state.belowSince ?? at;
    if (at - since >= params.releaseMs) {
      return { on: false, face: true, level, aboveSince: null, aboveFrames: 0, belowSince: null, ...face, lastTimestamp: at };
    }
    return { on: true, face: true, level, aboveSince: null, aboveFrames: 0, belowSince: since, ...face, lastTimestamp: at };
  }
  return { on: true, face: true, level, aboveSince: null, aboveFrames: 0, belowSince: null, ...face, lastTimestamp: at };
}

/**
 * The start countdown's time left (ms) after this state, for the preview (3, 2, 1); null when
 * it is not running: over, or no face in view yet.
 */
export function faceCountdownLeft(state: FaceGateState, params: Pick<FaceGateParams, 'countdownMs'>): number | null {
  if (state.armed || !state.face || state.faceSince === null) return null;
  return Math.max(0, params.countdownMs - (state.lastTimestamp - state.faceSince));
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

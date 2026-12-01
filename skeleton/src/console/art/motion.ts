/**
 * Motion tables: the few slow animations of the console and the games.
 *
 * Pure: no Phaser, no DOM. Time is passed in explicitly. A renderer asks
 * `frameAt` which frame to draw and maps the index to its own sprite or shade.
 *
 * Brightness safety (Req 14.1): every frame change may change brightness, so
 * no animation changes frame more than 3 times per second. Reduced motion
 * (Req 14.2): idle animations hold frame 0, so frame 0 is always the calm,
 * resting look of an animation.
 */

/** Most frame (brightness) changes allowed per second. */
export const MAX_FLASH_HZ = 3;

export interface AnimSpec {
  readonly name: string;
  /** Number of frames in one cycle: 2-4. The cycle loops. */
  readonly frames: number;
  /** Frame changes per second; never above `MAX_FLASH_HZ`. */
  readonly fps: number;
  /** Ambient loop with no input behind it: held on frame 0 under reduced motion. */
  readonly idle: boolean;
}

/** Friendly ghost floats gently: rest, lifted. One change per second. */
export const GHOST_IDLE_ANIM: AnimSpec = { name: 'ghostIdle', frames: 2, fps: 1, idle: true };

/** Ghost pointer beside the highlighted cartridge bobs: rest, raised. At most 2 Hz. */
export const POINTER_BOB_ANIM: AnimSpec = { name: 'pointerBob', frames: 2, fps: 2, idle: true };

/** Lamp glow, not a flicker: steady light, then a slightly warmer light, one change per 2 s. */
export const LAMP_GLOW_ANIM: AnimSpec = { name: 'lampGlow', frames: 2, fps: 0.5, idle: true };

/** Power LED breathes: on, softer, softest, softer. One change per second. */
export const LED_BREATHE_ANIM: AnimSpec = { name: 'ledBreathe', frames: 4, fps: 1, idle: true };

/**
 * TV warm-up during the insert: dark, glow, bright. Played once (3 frames in 1 s),
 * then the renderer holds the last frame. Not idle: it follows the insert signal.
 * Under reduced motion the insert is a fade, so the warm-up is not shown.
 */
export const TV_WARM_UP_ANIM: AnimSpec = { name: 'tvWarmUp', frames: 3, fps: 3, idle: false };

/** Soft TV static between two dither patterns, two changes per second. */
export const TV_STATIC_ANIM: AnimSpec = { name: 'tvStatic', frames: 2, fps: 2, idle: true };

/** Next empty cell of the progress meter glows softly: rest, glow. One change per second. */
export const PROGRESS_METER_ANIM: AnimSpec = {
  name: 'progressMeter',
  frames: 2,
  fps: 1,
  idle: true,
};

/** The tutorial banner's tapping finger: rest, then down with little tap marks. Calm: 1.5 changes a second. */
export const TAP_HINT_ANIM: AnimSpec = { name: 'tapHint', frames: 2, fps: 1.5, idle: true };

/** The tutorial banner's voice: one, two, three sound waves. Two changes a second. */
export const VOICE_HINT_ANIM: AnimSpec = { name: 'voiceHint', frames: 3, fps: 2, idle: true };

/** The tutorial banner's phone: upright, then tilted. One change a second. */
export const TILT_HINT_ANIM: AnimSpec = { name: 'tiltHint', frames: 2, fps: 1, idle: true };

/** The tutorial banner's face: the gesture at rest, then made (the mouth or the eyes open). One change a second. */
export const FACE_HINT_ANIM: AnimSpec = { name: 'faceHint', frames: 2, fps: 1, idle: true };

export const ANIMATIONS: readonly AnimSpec[] = [
  GHOST_IDLE_ANIM,
  POINTER_BOB_ANIM,
  LAMP_GLOW_ANIM,
  LED_BREATHE_ANIM,
  TV_WARM_UP_ANIM,
  TV_STATIC_ANIM,
  PROGRESS_METER_ANIM,
  TAP_HINT_ANIM,
  VOICE_HINT_ANIM,
  TILT_HINT_ANIM,
  FACE_HINT_ANIM,
];

/** Whole frame count, at least 1; a non-finite count counts as 1. */
function frameCount(spec: AnimSpec): number {
  return Number.isFinite(spec.frames) ? Math.max(1, Math.floor(spec.frames)) : 1;
}

/**
 * Frame index (0 .. frames - 1) to draw `elapsedMs` after the animation started.
 *
 * Always 0 when `reducedMotion` and the spec is idle, for a single-frame spec,
 * for a non-positive or non-finite rate, and for a negative or non-finite time.
 * As a safety net the rate is capped at `MAX_FLASH_HZ`, so even a spec that
 * fails `withinFlashLimit` never changes frame faster than 3 times per second.
 */
export function frameAt(spec: AnimSpec, elapsedMs: number, reducedMotion: boolean): number {
  const count = frameCount(spec);
  if (count <= 1) return 0;
  if (reducedMotion && spec.idle) return 0;
  if (!Number.isFinite(spec.fps) || spec.fps <= 0) return 0;
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  const fps = Math.min(spec.fps, MAX_FLASH_HZ);
  const cycleMs = (count * 1000) / fps;
  const step = Math.floor(((elapsedMs % cycleMs) * fps) / 1000);
  return Math.min(count - 1, step);
}

/**
 * True iff the spec, as declared, never changes brightness more than 3 times
 * per second: a single-frame spec never changes; otherwise `fps` must be a
 * finite number from 0 to `MAX_FLASH_HZ`.
 */
export function withinFlashLimit(spec: AnimSpec): boolean {
  if (frameCount(spec) <= 1) return true;
  return Number.isFinite(spec.fps) && spec.fps >= 0 && spec.fps <= MAX_FLASH_HZ;
}

/**
 * Motion adapter: the phone's tilt from a start position as an on/off signal.
 *
 * It reads `accelerationIncludingGravity` from DeviceMotion events: at rest
 * that vector is gravity, so the angle between the start position's vector and
 * the current one is how far the phone (and the arm holding it) has tilted.
 * The signal turns on when the angle rises above the therapist's target angle
 * and off when it falls back below the target minus MOTION_HYSTERESIS_DEG, so
 * one lift past the target and back is one on-period: one repetition.
 *
 * A thin wrapper like the other adapters: it only turns a source into an
 * on/off timeline for the signal engine and carries no source identity. The
 * math is pure and exported for tests. No DOM is touched at module load; the
 * event target, the clock and the permission request are injected.
 *
 * iOS asks for permission (`DeviceMotionEvent.requestPermission`), which must
 * be called from a user gesture: the panel's "Enable motion" button or the
 * click that chose the motion source.
 *
 * _Requirements: motion-adapter 1.1-1.6, 2.1-2.4_
 */
import type { Adapter, RawSignalCallback } from './adapter';

/** A 3-D vector in m/s^2 (any unit: only its direction is used). */
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * The target angle range (degrees) and its default. The default is a small
 * movement: the phone held upright in front of the child's eyes and tipped a
 * little forward, so the child keeps seeing the screen.
 */
export const MOTION_ANGLE_MIN = 5;
export const MOTION_ANGLE_MAX = 90;
export const MOTION_ANGLE_DEFAULT = 12;
/** The largest hysteresis: the signal goes off again only below the target minus this many degrees. */
export const MOTION_HYSTERESIS_DEG = 5;

/**
 * The hysteresis for a target angle: a third of the target, from 2 to
 * MOTION_HYSTERESIS_DEG degrees, so a small target still has a clear on and off.
 */
export function motionHysteresisDeg(targetDeg: number): number {
  const target = clampMotionAngle(targetDeg);
  return Math.min(MOTION_HYSTERESIS_DEG, Math.max(2, Math.round(target / 3)));
}
/** Low-pass weight of each new reading (0..1): smooths hand tremor without a noticeable lag. */
export const MOTION_SMOOTHING = 0.35;

function finite(v: Vec3 | null | undefined): v is Vec3 {
  return v != null && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

function length(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

/**
 * The angle in degrees (0..180) between two gravity vectors. NaN when either
 * vector is missing, not finite or (almost) zero: no reading, no angle.
 */
export function gravityAngleDeg(rest: Vec3 | null | undefined, now: Vec3 | null | undefined): number {
  if (!finite(rest) || !finite(now)) return Number.NaN;
  const a = length(rest);
  const b = length(now);
  if (a < 1e-6 || b < 1e-6) return Number.NaN;
  const cos = (rest.x * now.x + rest.y * now.y + rest.z * now.z) / (a * b);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

/** The target angle clamped to 5..90 degrees (NaN gives the default). */
export function clampMotionAngle(angle: number): number {
  if (Number.isNaN(angle)) return MOTION_ANGLE_DEFAULT;
  return Math.min(MOTION_ANGLE_MAX, Math.max(MOTION_ANGLE_MIN, Math.round(angle)));
}

/**
 * The next on/off state for an angle: on above the target, off below the
 * target minus its hysteresis (`motionHysteresisDeg`), unchanged in between.
 * An unknown angle (NaN) changes nothing.
 */
export function angleGate(wasOn: boolean, angleDeg: number, targetDeg: number): boolean {
  if (Number.isNaN(angleDeg)) return wasOn;
  const target = clampMotionAngle(targetDeg);
  if (!wasOn) return angleDeg > target;
  return angleDeg >= target - motionHysteresisDeg(target);
}

/** One low-pass step toward `next` (a missing or bad reading keeps `prev`). */
export function smoothGravity(prev: Vec3 | null, next: Vec3 | null | undefined, weight = MOTION_SMOOTHING): Vec3 | null {
  if (!finite(next)) return prev;
  if (prev === null) return { x: next.x, y: next.y, z: next.z };
  const w = Math.min(1, Math.max(0, weight));
  return { x: prev.x + (next.x - prev.x) * w, y: prev.y + (next.y - prev.y) * w, z: prev.z + (next.z - prev.z) * w };
}

/** The part of a DeviceMotionEvent the adapter reads. */
export interface MotionEventLike {
  readonly timeStamp: number;
  readonly accelerationIncludingGravity: { readonly x: number | null; readonly y: number | null; readonly z: number | null } | null;
}

export type MotionEventListener = (event: MotionEventLike) => void;

export interface MotionEventTarget {
  addEventListener(type: 'devicemotion', listener: MotionEventListener): void;
  removeEventListener(type: 'devicemotion', listener: MotionEventListener): void;
}

export interface MotionAdapterOptions {
  /** Where DeviceMotion events come from (window in the browser). */
  readonly target: MotionEventTarget;
  /** The therapist's target angle, read on every reading (a change applies at once). */
  readonly getTargetAngle: () => number;
  /** Every smoothed angle from the start position, for the panel's live meter. */
  readonly onAngle?: (angleDeg: number) => void;
}

function vecOf(event: MotionEventLike): Vec3 | null {
  const g = event.accelerationIncludingGravity;
  if (g === null || g.x === null || g.y === null || g.z === null) return null;
  const v = { x: g.x, y: g.y, z: g.z };
  return finite(v) ? v : null;
}

/**
 * The phone's tilt as an on/off signal. The first reading after `start` (or
 * after `setStartPosition`) becomes the start position.
 */
export class MotionAdapter implements Adapter {
  private readonly options: MotionAdapterOptions;
  private callback: RawSignalCallback | null = null;
  private gravity: Vec3 | null = null;
  private rest: Vec3 | null = null;
  private restPending = true;
  private on = false;
  private lastTimestamp = 0;
  private readings = 0;

  private readonly listener: MotionEventListener = (event) => this.onMotion(event);

  constructor(options: MotionAdapterOptions) {
    this.options = options;
  }

  start(onChange: RawSignalCallback): void {
    if (this.callback !== null) return;
    this.callback = onChange;
    this.options.target.addEventListener('devicemotion', this.listener);
  }

  /** Stops listening; a signal that was on is reported off. */
  stop(): void {
    if (this.callback === null) return;
    this.options.target.removeEventListener('devicemotion', this.listener);
    if (this.on) this.callback(this.lastTimestamp, false);
    this.on = false;
    this.callback = null;
  }

  /** The next reading becomes the start position; a signal that was on goes off. */
  setStartPosition(): void {
    this.restPending = true;
    if (this.on) {
      this.on = false;
      this.callback?.(this.lastTimestamp, false);
    }
  }

  /** True once at least one usable reading arrived (a phone with a motion sensor). */
  get hasReadings(): boolean {
    return this.readings > 0;
  }

  private onMotion(event: MotionEventLike): void {
    const raw = vecOf(event);
    if (raw === null || this.callback === null) return;
    this.readings += 1;
    const timestamp = Number.isFinite(event.timeStamp) ? Math.max(event.timeStamp, this.lastTimestamp) : this.lastTimestamp;
    this.lastTimestamp = timestamp;
    this.gravity = smoothGravity(this.gravity, raw);
    if (this.restPending) {
      this.rest = this.gravity;
      this.restPending = false;
    }
    const angle = gravityAngleDeg(this.rest, this.gravity);
    this.options.onAngle?.(angle);
    const next = angleGate(this.on, angle, this.options.getTargetAngle());
    if (next !== this.on) {
      this.on = next;
      this.callback(timestamp, next);
    }
  }
}

/** What asking for motion access gave. */
export type MotionPermission = 'granted' | 'denied' | 'unsupported';

/** The DeviceMotionEvent constructor as far as the permission request goes (iOS 13+ has `requestPermission`). */
export interface MotionPermissionApi {
  readonly requestPermission?: () => Promise<string>;
}

/**
 * Asks for motion access where the browser needs it. Call from a user
 * gesture. `unsupported` when the browser has no DeviceMotionEvent at all.
 */
export async function requestMotionPermission(api: MotionPermissionApi | undefined): Promise<MotionPermission> {
  if (api === undefined) return 'unsupported';
  if (typeof api.requestPermission !== 'function') return 'granted';
  try {
    return (await api.requestPermission()) === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

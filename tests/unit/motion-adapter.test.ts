import { describe, expect, it } from 'vitest';
import {
  MOTION_ANGLE_DEFAULT,
  MOTION_HYSTERESIS_DEG,
  motionHysteresisDeg,
  MotionAdapter,
  angleGate,
  clampMotionAngle,
  gravityAngleDeg,
  requestMotionPermission,
  smoothGravity,
} from '../../skeleton/src/adapters/motion-adapter';
import { FakeMotionTarget, tilted } from '../helpers/motion-fakes';

describe('motion adapter math (motion-adapter 1)', () => {
  it('measures the angle between two gravity vectors in degrees', () => {
    expect(gravityAngleDeg(tilted(0), tilted(0))).toBeCloseTo(0, 6);
    expect(gravityAngleDeg(tilted(0), tilted(30))).toBeCloseTo(30, 6);
    expect(gravityAngleDeg(tilted(10), tilted(100))).toBeCloseTo(90, 6);
    expect(gravityAngleDeg({ x: 1, y: 0, z: 0 }, { x: -2, y: 0, z: 0 })).toBeCloseTo(180, 6);
  });

  it('gives no angle for a missing, zero or broken vector', () => {
    expect(gravityAngleDeg(null, tilted(0))).toBeNaN();
    expect(gravityAngleDeg(tilted(0), { x: 0, y: 0, z: 0 })).toBeNaN();
    expect(gravityAngleDeg(tilted(0), { x: Number.NaN, y: 1, z: 0 })).toBeNaN();
  });

  it('clamps the target angle to 5-90 degrees, with a smaller hysteresis for a small target', () => {
    expect(clampMotionAngle(2)).toBe(5);
    expect(clampMotionAngle(5)).toBe(5);
    expect(motionHysteresisDeg(30)).toBe(5);
    expect(motionHysteresisDeg(12)).toBe(4);
    expect(motionHysteresisDeg(5)).toBe(2);
    expect(angleGate(false, 12.5, 12)).toBe(true);
    expect(angleGate(true, 8.5, 12)).toBe(true);
    expect(angleGate(true, 7.9, 12)).toBe(false);
    expect(clampMotionAngle(120)).toBe(90);
    expect(clampMotionAngle(44.6)).toBe(45);
    expect(clampMotionAngle(Number.NaN)).toBe(MOTION_ANGLE_DEFAULT);
  });

  it('turns on above the target and off only below the target minus the hysteresis', () => {
    expect(angleGate(false, 30, 30)).toBe(false);
    expect(angleGate(false, 30.5, 30)).toBe(true);
    expect(angleGate(true, 26, 30)).toBe(true);
    expect(angleGate(true, 30 - MOTION_HYSTERESIS_DEG - 0.1, 30)).toBe(false);
    expect(angleGate(true, Number.NaN, 30)).toBe(true);
  });

  it('smooths readings toward the new one and ignores bad ones', () => {
    const first = smoothGravity(null, { x: 0, y: 10, z: 0 });
    expect(first).toEqual({ x: 0, y: 10, z: 0 });
    const next = smoothGravity(first, { x: 0, y: 0, z: 10 }, 0.5);
    expect(next).toEqual({ x: 0, y: 5, z: 5 });
    expect(smoothGravity(next, { x: Number.NaN, y: 0, z: 0 })).toBe(next);
  });
});

describe('MotionAdapter (motion-adapter 1, 2)', () => {
  /** Feeds a steady angle long enough for the low-pass filter to settle. */
  function hold(target: FakeMotionTarget, from: number, deg: number, ms = 400): number {
    let t = from;
    for (let i = 0; i < ms / 20; i++) target.emit((t += 20), tilted(deg));
    return t;
  }

  it('takes the first reading as the start position and reports one on/off pass', () => {
    const target = new FakeMotionTarget();
    const angles: number[] = [];
    const adapter = new MotionAdapter({ target, getTargetAngle: () => 30, onAngle: (a) => angles.push(a) });
    const changes: Array<[number, boolean]> = [];
    adapter.start((t, on) => changes.push([t, on]));
    expect(target.listening).toBe(true);
    let t = hold(target, 0, 20); // the rest position is 20 degrees from upright
    t = hold(target, t, 70); // lift the arm: 50 degrees from the start
    t = hold(target, t, 20); // and back
    expect(changes.map(([, on]) => on)).toEqual([true, false]);
    expect(adapter.hasReadings).toBe(true);
    expect(Math.max(...angles)).toBeGreaterThan(45);
    adapter.stop();
    expect(target.listening).toBe(false);
  });

  it('a new start position re-zeroes the angle and turns a held signal off', () => {
    const target = new FakeMotionTarget();
    const adapter = new MotionAdapter({ target, getTargetAngle: () => 30 });
    const changes: boolean[] = [];
    adapter.start((_t, on) => changes.push(on));
    let t = hold(target, 0, 0);
    t = hold(target, t, 60);
    expect(changes).toEqual([true]);
    adapter.setStartPosition();
    expect(changes).toEqual([true, false]);
    t = hold(target, t, 60); // the new start: no signal while it stays there
    expect(changes).toEqual([true, false]);
    hold(target, t, 0); // 60 degrees away from the new start
    expect(changes).toEqual([true, false, true]);
  });

  it('reports an open signal off when it stops, and ignores readings without gravity', () => {
    const target = new FakeMotionTarget();
    const adapter = new MotionAdapter({ target, getTargetAngle: () => 30 });
    const changes: boolean[] = [];
    adapter.start((_t, on) => changes.push(on));
    target.emit(1, null);
    expect(adapter.hasReadings).toBe(false);
    hold(target, hold(target, 0, 0), 80);
    adapter.stop();
    expect(changes).toEqual([true, false]);
  });

  it('asks for permission only where the browser needs it', async () => {
    expect(await requestMotionPermission(undefined)).toBe('unsupported');
    expect(await requestMotionPermission({})).toBe('granted');
    expect(await requestMotionPermission({ requestPermission: async () => 'granted' })).toBe('granted');
    expect(await requestMotionPermission({ requestPermission: async () => 'denied' })).toBe('denied');
    expect(await requestMotionPermission({ requestPermission: () => Promise.reject(new Error('no gesture')) })).toBe('denied');
  });
});

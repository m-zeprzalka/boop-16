import type { MotionEventListener, MotionEventTarget, Vec3 } from '../../skeleton/src/adapters/motion-adapter';

/** A DeviceMotion event source driven by the test. */
export class FakeMotionTarget implements MotionEventTarget {
  private readonly listeners = new Set<MotionEventListener>();
  addEventListener(_type: 'devicemotion', listener: MotionEventListener): void {
    this.listeners.add(listener);
  }
  removeEventListener(_type: 'devicemotion', listener: MotionEventListener): void {
    this.listeners.delete(listener);
  }
  get listening(): boolean {
    return this.listeners.size > 0;
  }
  emit(timeStamp: number, g: Vec3 | null): void {
    for (const l of [...this.listeners]) l({ timeStamp, accelerationIncludingGravity: g });
  }
}

/** Gravity (9.81 m/s^2) for the phone tilted `deg` degrees from upright about its x axis. */
export function tilted(deg: number): Vec3 {
  const r = (deg * Math.PI) / 180;
  return { x: 0, y: 9.81 * Math.cos(r), z: 9.81 * Math.sin(r) };
}

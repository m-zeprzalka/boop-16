import { describe, it, expect } from 'vitest';
import {
  PressAdapter,
  type PressEventLike,
  type PressEventListener,
  type VisibilityEventTarget,
} from '../../skeleton/src/adapters/press-adapter';

class FakeTarget implements VisibilityEventTarget {
  visibilityState = 'visible';
  readonly listeners = new Map<string, Set<PressEventListener>>();
  addEventListener(type: string, l: PressEventListener): void {
    const set = this.listeners.get(type) ?? new Set<PressEventListener>();
    set.add(l);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, l: PressEventListener): void {
    this.listeners.get(type)?.delete(l);
  }
  emit(type: string, e: Partial<PressEventLike> & { timeStamp: number }): void {
    for (const l of [...(this.listeners.get(type) ?? [])]) l(e);
  }
  count(): number {
    let n = 0;
    for (const s of this.listeners.values()) n += s.size;
    return n;
  }
}

function setup() {
  const target = new FakeTarget();
  const visibility = new FakeTarget();
  const adapter = new PressAdapter({ target, visibilityTarget: visibility });
  const calls: Array<[number, boolean]> = [];
  adapter.start((t, on) => calls.push([t, on]));
  return { target, visibility, adapter, calls };
}

describe('PressAdapter', () => {
  it('ignores key repeat', () => {
    const { target, calls } = setup();
    target.emit('keydown', { timeStamp: 1, code: 'Space' });
    target.emit('keydown', { timeStamp: 2, code: 'Space', repeat: true });
    target.emit('keyup', { timeStamp: 3, code: 'Space' });
    expect(calls).toEqual([[1, true], [3, false]]);
  });

  it('stays on while two keys are held', () => {
    const { target, calls } = setup();
    target.emit('keydown', { timeStamp: 1, code: 'KeyA' });
    target.emit('keydown', { timeStamp: 2, code: 'KeyB' });
    target.emit('keyup', { timeStamp: 3, code: 'KeyA' });
    expect(calls).toEqual([[1, true]]);
    target.emit('keyup', { timeStamp: 4, code: 'KeyB' });
    expect(calls).toEqual([[1, true], [4, false]]);
  });

  it('releases on pointercancel', () => {
    const { target, calls } = setup();
    target.emit('pointerdown', { timeStamp: 1, pointerId: 5 });
    target.emit('pointercancel', { timeStamp: 2, pointerId: 5 });
    expect(calls).toEqual([[1, true], [2, false]]);
  });

  it('releases everything on blur', () => {
    const { target, calls } = setup();
    target.emit('keydown', { timeStamp: 1, code: 'KeyA' });
    target.emit('pointerdown', { timeStamp: 2, pointerId: 1 });
    target.emit('blur', { timeStamp: 3 });
    expect(calls).toEqual([[1, true], [3, false]]);
  });

  it('releases when the page becomes hidden, not when visible', () => {
    const { target, visibility, calls } = setup();
    target.emit('keydown', { timeStamp: 1, code: 'KeyA' });
    visibility.emit('visibilitychange', { timeStamp: 2 });
    expect(calls).toEqual([[1, true]]);
    visibility.visibilityState = 'hidden';
    visibility.emit('visibilitychange', { timeStamp: 3 });
    expect(calls).toEqual([[1, true], [3, false]]);
  });

  it('removes every listener on stop and ignores later events', () => {
    const { target, visibility, adapter, calls } = setup();
    expect(target.count()).toBeGreaterThan(0);
    adapter.stop();
    expect(target.count()).toBe(0);
    expect(visibility.count()).toBe(0);
    target.emit('keydown', { timeStamp: 9, code: 'KeyA' });
    expect(calls).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { keepScreenAwake, type WakeLockEnv, type WakeLockSentinelLike } from '../../skeleton/src/console/wake-lock';

function rig(options: { supported?: boolean; refuse?: boolean } = {}) {
  const docListeners = new Set<() => void>();
  const winListeners = new Map<string, Set<() => void>>();
  const requests: string[] = [];
  const releaseListeners: Array<() => void> = [];
  let released = 0;
  const doc = {
    visibilityState: 'visible',
    addEventListener: (_t: 'visibilitychange', l: () => void) => docListeners.add(l),
    removeEventListener: (_t: 'visibilitychange', l: () => void) => docListeners.delete(l),
  };
  const env: WakeLockEnv = {
    wakeLock:
      options.supported === false
        ? undefined
        : {
            request: (type) => {
              requests.push(type);
              if (options.refuse === true) return Promise.reject(new Error('NotAllowedError'));
              const sentinel: WakeLockSentinelLike = {
                release: () => {
                  released += 1;
                  return Promise.resolve();
                },
                addEventListener: (_t, l) => releaseListeners.push(l),
              };
              return Promise.resolve(sentinel);
            },
          },
    document: doc,
    window: {
      addEventListener: (t, l) => {
        if (!winListeners.has(t)) winListeners.set(t, new Set());
        winListeners.get(t)!.add(l);
      },
      removeEventListener: (t, l) => winListeners.get(t)?.delete(l),
    },
  };
  return {
    env,
    doc,
    requests,
    get released() {
      return released;
    },
    systemRelease: () => releaseListeners.forEach((l) => l()),
    visibility: (state: string) => {
      doc.visibilityState = state;
      docListeners.forEach((l) => l());
    },
    gesture: () => winListeners.get('pointerdown')?.forEach((l) => l()),
    listenerCount: () => docListeners.size + [...winListeners.values()].reduce((n, s) => n + s.size, 0),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('keepScreenAwake', () => {
  it('does nothing where the browser has no wake lock', () => {
    const r = rig({ supported: false });
    const handle = keepScreenAwake(r.env);
    expect(handle.supported).toBe(false);
    expect(handle.held).toBe(false);
    expect(() => handle.stop()).not.toThrow();
  });

  it('asks for a screen lock at once and holds it', async () => {
    const r = rig();
    const handle = keepScreenAwake(r.env);
    await flush();
    expect(r.requests).toEqual(['screen']);
    expect(handle.held).toBe(true);
  });

  it('asks again when the page comes back after the browser dropped the lock', async () => {
    const r = rig();
    const handle = keepScreenAwake(r.env);
    await flush();
    r.visibility('hidden');
    r.systemRelease();
    expect(handle.held).toBe(false);
    r.visibility('visible');
    await flush();
    expect(r.requests).toHaveLength(2);
    expect(handle.held).toBe(true);
  });

  it('asks again on the next touch or key when the first request was refused', async () => {
    const r = rig({ refuse: true });
    const handle = keepScreenAwake(r.env);
    await flush();
    expect(handle.held).toBe(false);
    r.gesture();
    await flush();
    expect(r.requests).toHaveLength(2);
  });

  it('stop releases the lock and removes every listener', async () => {
    const r = rig();
    const handle = keepScreenAwake(r.env);
    await flush();
    expect(r.listenerCount()).toBe(3);
    handle.stop();
    await flush();
    expect(r.released).toBe(1);
    expect(handle.held).toBe(false);
    expect(r.listenerCount()).toBe(0);
  });
});

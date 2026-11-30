/**
 * Keeps the screen awake while the console is open (Screen Wake Lock API).
 *
 * A phone strapped to a child's arm for the motion signal is never touched, so
 * without this it locks after about 30 s and the motion sensor stops. The lock
 * is asked for at once, again on the first touch or key (some browsers only
 * grant it after a user gesture), and again whenever the page becomes visible
 * (the browser drops it when the page is hidden). Where the API is missing it
 * does nothing. Never throws.
 *
 * The browser objects come in through `WakeLockEnv`, so this is testable
 * without a DOM.
 */

export interface WakeLockSentinelLike {
  release(): Promise<void>;
  addEventListener?(type: 'release', listener: () => void): void;
}

export interface WakeLockApi {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export interface WakeLockEnv {
  /** `navigator.wakeLock`, when the browser has it. */
  readonly wakeLock?: WakeLockApi;
  /** `document`: its visibility state and visibilitychange events. */
  readonly document: {
    readonly visibilityState: string;
    addEventListener(type: 'visibilitychange', listener: () => void): void;
    removeEventListener(type: 'visibilitychange', listener: () => void): void;
  };
  /** `window`: the first pointerdown or keydown asks again. */
  readonly window: {
    addEventListener(type: 'pointerdown' | 'keydown', listener: () => void, capture?: boolean): void;
    removeEventListener(type: 'pointerdown' | 'keydown', listener: () => void, capture?: boolean): void;
  };
}

export interface WakeLockHandle {
  /** False where the browser has no Screen Wake Lock API. */
  readonly supported: boolean;
  /** True while the screen is held awake. */
  readonly held: boolean;
  /** Lets the screen sleep again and removes every listener. */
  stop(): void;
}

export function keepScreenAwake(env: WakeLockEnv): WakeLockHandle {
  const api = env.wakeLock;
  if (api === undefined || typeof api.request !== 'function') {
    return { supported: false, held: false, stop: () => undefined };
  }

  let sentinel: WakeLockSentinelLike | null = null;
  let asking = false;
  let stopped = false;

  const ask = (): void => {
    if (stopped || asking || sentinel !== null || env.document.visibilityState !== 'visible') return;
    asking = true;
    let pending: Promise<WakeLockSentinelLike>;
    try {
      pending = api.request('screen');
    } catch {
      asking = false;
      return;
    }
    pending.then(
      (lock) => {
        asking = false;
        if (stopped) {
          void lock.release().catch(() => undefined);
          return;
        }
        sentinel = lock;
        // The browser releases the lock when the page is hidden; ask again when it is back.
        lock.addEventListener?.('release', () => {
          if (sentinel === lock) sentinel = null;
        });
      },
      () => {
        // Refused (no gesture yet, battery saver, ...): the next gesture or visibility change asks again.
        asking = false;
      },
    );
  };

  const onVisibility = (): void => {
    if (env.document.visibilityState === 'visible') ask();
  };
  const onGesture = (): void => ask();

  env.document.addEventListener('visibilitychange', onVisibility);
  env.window.addEventListener('pointerdown', onGesture, true);
  env.window.addEventListener('keydown', onGesture, true);
  ask();

  return {
    supported: true,
    get held(): boolean {
      return sentinel !== null;
    },
    stop(): void {
      if (stopped) return;
      stopped = true;
      env.document.removeEventListener('visibilitychange', onVisibility);
      env.window.removeEventListener('pointerdown', onGesture, true);
      env.window.removeEventListener('keydown', onGesture, true);
      const lock = sentinel;
      sentinel = null;
      if (lock !== null) void lock.release().catch(() => undefined);
    },
  };
}

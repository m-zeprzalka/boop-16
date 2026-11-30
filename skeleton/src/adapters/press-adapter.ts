import type { Adapter, RawSignalCallback } from './adapter';

/** Identifies one held source, e.g. "key:Space" or "pointer:3". */
export type DownSourceId = string;

export type DownSourceAction =
  | { id: DownSourceId; down: boolean }
  | { type: 'release-all' };

const EMPTY: ReadonlySet<DownSourceId> = new Set<DownSourceId>();

/** Pure reducer: which sources are currently held. Never mutates `current`. */
export function reduceDownSources(
  current: ReadonlySet<DownSourceId>,
  action: DownSourceAction,
): ReadonlySet<DownSourceId> {
  if ('type' in action) {
    return EMPTY;
  }
  if (action.down === current.has(action.id)) {
    return current;
  }
  const next = new Set(current);
  if (action.down) {
    next.add(action.id);
  } else {
    next.delete(action.id);
  }
  return next;
}

/** The subset of a DOM event the adapter reads. */
export interface PressEventLike {
  readonly timeStamp: number;
  readonly code?: string;
  readonly key?: string;
  readonly repeat?: boolean;
  readonly pointerId?: number;
}

export type PressEventListener = (event: PressEventLike) => void;

/** Minimal listener target; satisfied by `window`, `document` and test fakes. */
export interface PressEventTarget {
  addEventListener(type: string, listener: PressEventListener): void;
  removeEventListener(type: string, listener: PressEventListener): void;
}

/** Target that also reports page visibility; satisfied by `document`. */
export interface VisibilityEventTarget extends PressEventTarget {
  readonly visibilityState?: string;
}

export interface PressAdapterOptions {
  /** Receives key, pointer and blur events. Defaults to `window`, resolved in `start()`. */
  target?: PressEventTarget;
  /** Receives visibilitychange. Defaults to `document`, resolved in `start()`. */
  visibilityTarget?: VisibilityEventTarget;
}

export class PressAdapter implements Adapter {
  private readonly options: PressAdapterOptions;
  private down: ReadonlySet<DownSourceId> = EMPTY;
  private removeListeners: (() => void) | null = null;

  constructor(options: PressAdapterOptions = {}) {
    this.options = options;
  }

  start(onChange: RawSignalCallback): void {
    this.stop();
    const target = this.options.target ?? (globalThis as { window?: PressEventTarget }).window;
    const visibilityTarget =
      this.options.visibilityTarget ??
      (globalThis as { document?: VisibilityEventTarget }).document;
    if (target === undefined) {
      return;
    }

    this.down = EMPTY;

    const apply = (action: DownSourceAction, timestamp: number): void => {
      const wasOn = this.down.size > 0;
      this.down = reduceDownSources(this.down, action);
      const isOn = this.down.size > 0;
      if (isOn !== wasOn) {
        onChange(timestamp, isOn);
      }
    };

    const keyId = (e: PressEventLike): DownSourceId =>
      `key:${e.code !== undefined && e.code !== '' ? e.code : (e.key ?? '')}`;
    const pointerId = (e: PressEventLike): DownSourceId => `pointer:${e.pointerId ?? 0}`;

    const onKeyDown: PressEventListener = (e) => {
      if (e.repeat === true) return;
      apply({ id: keyId(e), down: true }, e.timeStamp);
    };
    const onKeyUp: PressEventListener = (e) => apply({ id: keyId(e), down: false }, e.timeStamp);
    const onPointerDown: PressEventListener = (e) =>
      apply({ id: pointerId(e), down: true }, e.timeStamp);
    const onPointerUp: PressEventListener = (e) =>
      apply({ id: pointerId(e), down: false }, e.timeStamp);
    const onBlur: PressEventListener = (e) => apply({ type: 'release-all' }, e.timeStamp);
    const onVisibility: PressEventListener = (e) => {
      if (visibilityTarget?.visibilityState === 'hidden') {
        apply({ type: 'release-all' }, e.timeStamp);
      }
    };

    const registrations: Array<[PressEventTarget, string, PressEventListener]> = [
      [target, 'keydown', onKeyDown],
      [target, 'keyup', onKeyUp],
      [target, 'pointerdown', onPointerDown],
      [target, 'pointerup', onPointerUp],
      [target, 'pointercancel', onPointerUp],
      [target, 'blur', onBlur],
    ];
    if (visibilityTarget !== undefined) {
      registrations.push([visibilityTarget, 'visibilitychange', onVisibility]);
    }
    for (const [t, type, listener] of registrations) {
      t.addEventListener(type, listener);
    }
    this.removeListeners = () => {
      for (const [t, type, listener] of registrations) {
        t.removeEventListener(type, listener);
      }
    };
  }

  stop(): void {
    this.removeListeners?.();
    this.removeListeners = null;
    this.down = EMPTY;
  }
}

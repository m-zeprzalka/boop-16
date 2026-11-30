/**
 * Signal engine types, constants and filter clamping.
 * Pure TypeScript: no DOM, no Phaser, no clock, no adapter imports.
 */

/** The only three events a game ever sees. Events carry only a type and a timestamp. */
export type SignalEvent =
  | { readonly type: 'press'; readonly timestamp: number }
  | { readonly type: 'release'; readonly timestamp: number }
  | { readonly type: 'hold'; readonly timestamp: number };

/** Therapist filters, all in milliseconds. */
export interface FilterSettings {
  /** Minimum on-time before a press counts. Clamped to 0..2000. */
  readonly acceptanceDelayMs: number;
  /** Presses are ignored for this long after a press. Clamped to 0..3000. */
  readonly ignoreRepeatMs: number;
  /** How long an accepted on-signal must last to count as a hold. Clamped to 300..5000. */
  readonly holdThresholdMs: number;
}

export const ACCEPTANCE_DELAY_MIN_MS = 0;
export const ACCEPTANCE_DELAY_MAX_MS = 2000;
export const IGNORE_REPEAT_MIN_MS = 0;
export const IGNORE_REPEAT_MAX_MS = 3000;
export const HOLD_THRESHOLD_MIN_MS = 300;
export const HOLD_THRESHOLD_MAX_MS = 5000;

/** Extra time after the app's own sound ends before the microphone is heard again. */
export const OWN_SOUND_MARGIN_MS = 150;

function clamp(value: number, min: number, max: number): number {
  // A non-finite input (NaN) falls back to the lower bound so the result is always in range.
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Filters captured when an on-period starts, so later changes only affect later on-periods. */
interface PeriodFilters {
  readonly acceptanceDelayMs: number;
  readonly ignoreRepeatMs: number;
  readonly holdThresholdMs: number;
}

type OnPeriodState =
  | { kind: 'idle' }
  | { kind: 'pendingAcceptance'; pressDue: number; holdThresholdMs: number }
  | { kind: 'accepted'; pressTimestamp: number; holdThresholdMs: number; holdFired: boolean }
  | { kind: 'suppressed' } // ignore-repeat window ate this on-period
  | { kind: 'discardedByMute' }; // mute window started before the on-period finished

interface MuteWindow {
  start: number;
  end: number;
}

/** Returns a copy of `settings` with every filter clamped to its allowed range. */
export function clampFilterSettings(settings: FilterSettings): FilterSettings {
  return {
    acceptanceDelayMs: clamp(settings.acceptanceDelayMs, ACCEPTANCE_DELAY_MIN_MS, ACCEPTANCE_DELAY_MAX_MS),
    ignoreRepeatMs: clamp(settings.ignoreRepeatMs, IGNORE_REPEAT_MIN_MS, IGNORE_REPEAT_MAX_MS),
    holdThresholdMs: clamp(settings.holdThresholdMs, HOLD_THRESHOLD_MIN_MS, HOLD_THRESHOLD_MAX_MS),
  };
}

/**
 * Turns timestamped raw on/off changes into press, release and hold events.
 * Time moves only through the timestamps passed to `setRaw`, `advanceTo` and `setMuteWindow`.
 */
export class SignalEngine {
  private settings: FilterSettings;
  private raw = false;
  private lastTimestamp = Number.NEGATIVE_INFINITY;
  private lastPressTimestamp: number | null = null;
  private onPeriod: OnPeriodState = { kind: 'idle' };
  private mute: MuteWindow | null = null;
  private presses = 0;

  constructor(settings: FilterSettings) {
    this.settings = clampFilterSettings(settings);
  }

  /** Number of Press_Events emitted so far (equals the number of accepted signals). */
  get pressCount(): number {
    return this.presses;
  }

  /** Update one or more filters. Applies to on-periods that start after this call. */
  setFilterSettings(settings: Partial<FilterSettings>, _now: number): void {
    this.settings = clampFilterSettings({
      acceptanceDelayMs: settings.acceptanceDelayMs ?? this.settings.acceptanceDelayMs,
      ignoreRepeatMs: settings.ignoreRepeatMs ?? this.settings.ignoreRepeatMs,
      holdThresholdMs: settings.holdThresholdMs ?? this.settings.holdThresholdMs,
    });
  }

  /** Report a raw on/off change at an explicit timestamp. */
  setRaw(on: boolean, timestamp: number): SignalEvent[] {
    if (timestamp < this.lastTimestamp) return [];
    if (this.mute !== null) {
      if (timestamp < this.mute.end) return []; // raw changes are ignored during a mute
      this.expireMute();
    }
    if (on === this.raw) return [];

    const events = this.fireDue(timestamp, true);
    this.lastTimestamp = timestamp;
    this.raw = on;
    if (on) {
      this.startOnPeriod(timestamp);
      events.push(...this.fireDue(timestamp, true));
    } else {
      if (this.onPeriod.kind === 'accepted') {
        events.push({ type: 'release', timestamp });
      }
      this.onPeriod = { kind: 'idle' };
    }
    return events;
  }

  /** Advance time with no raw change, so a due press or hold can fire. */
  advanceTo(timestamp: number): SignalEvent[] {
    if (timestamp < this.lastTimestamp) return [];
    return this.advance(timestamp, true);
  }

  /** Mute the engine from start to end. Ignored when end <= start. */
  setMuteWindow(start: number, end: number): SignalEvent[] {
    if (!(end > start)) return [];
    if (start < this.lastTimestamp) return [];

    // Everything due before the window starts still happens; anything due at or after it does not.
    const events = this.advance(start, false);
    if (this.mute !== null) {
      this.mute.end = Math.max(this.mute.end, end);
      return events;
    }
    if (this.onPeriod.kind === 'accepted') {
      events.push({ type: 'release', timestamp: start });
    }
    this.onPeriod = { kind: 'discardedByMute' };
    this.mute = { start, end };
    return events;
  }

  private advance(timestamp: number, inclusive: boolean): SignalEvent[] {
    if (this.mute !== null) {
      if (timestamp >= this.mute.end) this.expireMute();
      this.lastTimestamp = timestamp;
      return [];
    }
    const events = this.fireDue(timestamp, inclusive);
    this.lastTimestamp = timestamp;
    return events;
  }

  /** After a mute ends, the raw signal counts as off until the next change to on. */
  private expireMute(): void {
    this.mute = null;
    this.raw = false;
    this.onPeriod = { kind: 'idle' };
  }

  private startOnPeriod(timestamp: number): void {
    const filters: PeriodFilters = this.settings;
    const pressDue = timestamp + filters.acceptanceDelayMs;
    const last = this.lastPressTimestamp;
    if (last !== null && pressDue - last < filters.ignoreRepeatMs) {
      this.onPeriod = { kind: 'suppressed' };
    } else {
      this.onPeriod = { kind: 'pendingAcceptance', pressDue, holdThresholdMs: filters.holdThresholdMs };
    }
  }

  /** Emits the press and hold that have become due by `timestamp`. */
  private fireDue(timestamp: number, inclusive: boolean): SignalEvent[] {
    const events: SignalEvent[] = [];
    const isDue = (due: number): boolean => (inclusive ? due <= timestamp : due < timestamp);

    if (this.onPeriod.kind === 'pendingAcceptance' && isDue(this.onPeriod.pressDue)) {
      const pressTimestamp = this.onPeriod.pressDue;
      events.push({ type: 'press', timestamp: pressTimestamp });
      this.presses += 1;
      this.lastPressTimestamp = pressTimestamp;
      this.onPeriod = {
        kind: 'accepted',
        pressTimestamp,
        holdThresholdMs: this.onPeriod.holdThresholdMs,
        holdFired: false,
      };
    }
    if (this.onPeriod.kind === 'accepted' && !this.onPeriod.holdFired) {
      const holdDue = this.onPeriod.pressTimestamp + this.onPeriod.holdThresholdMs;
      if (isDue(holdDue)) {
        events.push({ type: 'hold', timestamp: holdDue });
        this.onPeriod.holdFired = true;
      }
    }
    return events;
  }
}

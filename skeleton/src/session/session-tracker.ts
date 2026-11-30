// Pure module: no DOM, no Phaser. Builds a session summary from signal events and elapsed time.
import type { SignalEvent } from '../engine';

export interface SessionSummary {
  readonly repetitions: number;
  /** Time the signal was on. */
  readonly activeMs: number;
  readonly longestHoldMs: number;
  /** The whole session, from the game start to now (every frame step counts). Set by the tracker. */
  readonly sessionMs?: number;
}

export interface SessionTrackerState {
  readonly summary: SessionSummary;
  /** Timestamp of the open `press`, or null when no press is open. */
  readonly openPressTimestamp: number | null;
}

export function createSessionTracker(): SessionTrackerState {
  return {
    summary: { repetitions: 0, activeMs: 0, longestHoldMs: 0, sessionMs: 0 },
    openPressTimestamp: null,
  };
}

/**
 * Advances the tracker by one frame step.
 * `elapsedMs` counts as active time only if a press was open at the start of the step.
 * A `release` without an open press is ignored.
 */
export function updateSessionTracker(
  state: SessionTrackerState,
  events: readonly SignalEvent[],
  elapsedMs: number,
): SessionTrackerState {
  const step = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  let { repetitions, activeMs, longestHoldMs } = state.summary;
  const sessionMs = (state.summary.sessionMs ?? 0) + step;
  let open = state.openPressTimestamp;

  if (open !== null) activeMs += step;

  for (const event of events) {
    if (event.type === 'press') {
      repetitions += 1;
      open = event.timestamp;
    } else if (event.type === 'release') {
      if (open === null) continue;
      const hold = Math.max(0, event.timestamp - open);
      if (hold > longestHoldMs) longestHoldMs = hold;
      open = null;
    }
  }

  // A hold that started and ended inside one step still counts as active time.
  if (activeMs < longestHoldMs) activeMs = longestHoldMs;

  return { summary: { repetitions, activeMs, longestHoldMs, sessionMs }, openPressTimestamp: open };
}

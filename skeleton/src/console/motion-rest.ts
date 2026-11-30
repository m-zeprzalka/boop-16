/**
 * When the motion source sets the child's rest (start) position by itself.
 *
 * Every time a game starts (the cartridge is in), the phone's position should
 * become the new start position, so the therapist never has to open the panel
 * when a strap slipped or the child sits differently. But the child may have
 * picked the cartridge with a lift of the arm and still be lifting it when the
 * game starts: zeroing then would make "arm up" the rest. So:
 *
 * - signal off when the game starts: zero at once;
 * - signal on: wait until it goes off (the child is back at rest) and zero then;
 * - signal still on after REST_STUCK_MS: the old start position is stale (the
 *   phone moved), so this position is the new rest: zero.
 *
 * Pure: no DOM, no clock. The caller calls `setStartPosition()` on the adapter
 * whenever `gameStarted` or `signal` returns true.
 */

/** A signal still on this long after a game starts is taken as the child's new rest position. */
export const REST_STUCK_MS = 3000;

export interface MotionRest {
  /** A game just started. True: set the start position now. */
  gameStarted(nowMs: number, signalOn: boolean): boolean;
  /** The motion signal now (on every change and every frame). True: set the start position now. */
  signal(nowMs: number, signalOn: boolean): boolean;
  /** True while waiting for the child to come back to rest. */
  readonly waiting: boolean;
}

export function createMotionRest(stuckMs: number = REST_STUCK_MS): MotionRest {
  const limit = Number.isFinite(stuckMs) && stuckMs >= 0 ? stuckMs : REST_STUCK_MS;
  let waitingSince: number | null = null;

  return {
    gameStarted(nowMs: number, signalOn: boolean): boolean {
      if (!signalOn) {
        waitingSince = null;
        return true;
      }
      waitingSince = Number.isFinite(nowMs) ? nowMs : 0;
      return false;
    },
    signal(nowMs: number, signalOn: boolean): boolean {
      if (waitingSince === null) return false;
      if (!signalOn || (Number.isFinite(nowMs) && nowMs - waitingSince >= limit)) {
        waitingSince = null;
        return true;
      }
      return false;
    },
    get waiting(): boolean {
      return waitingSince !== null;
    },
  };
}

/**
 * Scanner: pure reducer that moves the highlight over the shelf entries.
 * No DOM, no Phaser. Time is passed in explicitly.
 */

export interface ScannerState {
  readonly index: number;
  readonly elapsedInSlotMs: number;
}

export const MIN_SCAN_INTERVAL_MS = 500;
export const MAX_SCAN_INTERVAL_MS = 5000;

function clampInterval(scanIntervalMs: number): number {
  if (!Number.isFinite(scanIntervalMs)) return MIN_SCAN_INTERVAL_MS;
  return Math.min(MAX_SCAN_INTERVAL_MS, Math.max(MIN_SCAN_INTERVAL_MS, scanIntervalMs));
}

function wrap(index: number, size: number): number {
  return ((index % size) + size) % size;
}

/** Highlight on the first entry, no time elapsed. */
export function createScanner(): ScannerState {
  return { index: 0, elapsedInSlotMs: 0 };
}

/**
 * Advance by `deltaMs`. The index follows the total accumulated time by
 * division, so splitting the time into steps gives the same index as one step.
 * With an empty shelf the state is returned as it is.
 */
export function advanceScanner(
  state: ScannerState,
  deltaMs: number,
  size: number,
  scanIntervalMs: number,
): ScannerState {
  if (!(size > 0)) return state;
  const interval = clampInterval(scanIntervalMs);
  const delta = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
  const total = state.elapsedInSlotMs + delta;
  const steps = Math.floor(total / interval);
  return {
    index: wrap(state.index + steps, size),
    elapsedInSlotMs: total - steps * interval,
  };
}

/** Move one entry (arrow keys), wrap at the ends and restart the interval. */
export function moveScanner(state: ScannerState, direction: 1 | -1, size: number): ScannerState {
  if (!(size > 0)) return state;
  return { index: wrap(state.index + direction, size), elapsedInSlotMs: 0 };
}

/** Index a press would pick, or `null` for an empty shelf. */
export function pickedIndex(state: ScannerState, size: number): number | null {
  if (!(size > 0)) return null;
  return wrap(state.index, size);
}

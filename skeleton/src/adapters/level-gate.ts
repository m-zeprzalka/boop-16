export interface GateSettings {
  /** Level at or above which the signal turns on (0..1). */
  gate: number;
  /** Distance below the gate at which the signal turns off (0..gate). */
  hysteresisMargin: number;
}

/**
 * Pure hysteresis conversion from a sound level to on/off.
 * Off -> on when level >= gate. On -> off when level <= gate - margin.
 * Between the two thresholds the previous state is kept.
 */
export function applyHysteresis(
  previousOn: boolean,
  level: number,
  settings: GateSettings,
): boolean {
  if (previousOn) {
    return !(level <= settings.gate - settings.hysteresisMargin);
  }
  return level >= settings.gate;
}

// ---------------------------------------------------------------------------
// Ducking: a raised gate while the app plays its own sound

/** While the app plays its own sound, the voice must be at least this many times the gate... */
export const DUCK_FACTOR = 1.5;
/**
 * ...and at least this loud: what is left of the app's music in the microphone (with echo
 * cancellation) stays under it. 0.1125 is the ducked gate that kept the Music Box from
 * hearing itself with the first default gate (0.045 times 2.5).
 */
export const DUCK_FLOOR = 0.1125;

/**
 * The gate while the app plays its own sound (a music phrase, a chime): the larger of
 * `gate * DUCK_FACTOR` and `DUCK_FLOOR`. The music in the microphone is about the same
 * whatever the gate, so the floor keeps it out; the factor keeps a clear step over a high
 * gate. With the default gate 0.1 a normal voice (about 0.15 at a laptop) counts over the
 * Music Box; the first rule (2.5 times the gate, at least 0.06 over it) asked 0.25 there,
 * so the child had to wait for each phrase to end. A non-positive gate counts as 0.
 */
export function duckedGate(gate: number): number {
  const g = Number.isFinite(gate) && gate > 0 ? gate : 0;
  return Math.max(g * DUCK_FACTOR, DUCK_FLOOR);
}

/**
 * The gate settings while the app plays its own sound: the ducked gate, and the release
 * threshold raised the same way. The margin grows with the gate (the same share of it) but
 * never reaches below the normal gate, so the app's sound alone can never hold a signal on.
 * Settings with a non-finite gate are returned unchanged.
 */
export function duckedGateSettings(settings: GateSettings): GateSettings {
  if (!Number.isFinite(settings.gate)) return settings;
  const gate = settings.gate > 0 ? settings.gate : 0;
  const margin = Number.isFinite(settings.hysteresisMargin) && settings.hysteresisMargin > 0 ? settings.hysteresisMargin : 0;
  const ducked = duckedGate(gate);
  const scaled = gate > 0 ? margin * (ducked / gate) : margin;
  return { gate: ducked, hysteresisMargin: Math.min(scaled, ducked - gate) };
}

/** A time window in ms (`start` inclusive, `end` exclusive) when the app plays its own sound. */
export interface DuckWindow {
  readonly start: number;
  readonly end: number;
}

/**
 * The windows with [start, end) added: an empty or broken window is ignored, overlapping or
 * touching windows merge into one, and windows that ended by `now` are dropped. Sorted by start.
 */
export function addDuckWindow(
  windows: readonly DuckWindow[],
  start: number,
  end: number,
  now: number,
): readonly DuckWindow[] {
  const live = windows.filter((w) => !(Number.isFinite(now) && w.end <= now));
  if (!Number.isFinite(start) || !Number.isFinite(end) || !(end > start)) return live;
  let merged: DuckWindow = { start, end };
  const rest: DuckWindow[] = [];
  for (const w of live) {
    if (w.start <= merged.end && merged.start <= w.end) {
      merged = { start: Math.min(merged.start, w.start), end: Math.max(merged.end, w.end) };
    } else {
      rest.push(w);
    }
  }
  return [...rest, merged].sort((a, b) => a.start - b.start);
}

/** True when `timestamp` lies inside one of the windows. */
export function isDucked(windows: readonly DuckWindow[], timestamp: number): boolean {
  return windows.some((w) => timestamp >= w.start && timestamp < w.end);
}

/** The gate settings that apply at `timestamp`: ducked inside a window, the normal ones outside. */
export function gateSettingsAt(settings: GateSettings, windows: readonly DuckWindow[], timestamp: number): GateSettings {
  return isDucked(windows, timestamp) ? duckedGateSettings(settings) : settings;
}

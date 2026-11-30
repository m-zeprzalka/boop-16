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

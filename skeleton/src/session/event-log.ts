/**
 * Pure debug event log reducer. Returns a new log with `entry` first (newest first),
 * trimmed to at most `max` entries. The input log is never mutated.
 * A cap that is not a positive finite number (after flooring) yields an empty log.
 */
export function pushLogEntry<T>(log: readonly T[], entry: T, max: number): readonly T[] {
  const cap = Math.floor(max);
  if (!(cap >= 1)) return [];
  const limit = Number.isFinite(cap) ? cap : Number.MAX_SAFE_INTEGER;
  return [entry, ...log].slice(0, limit);
}

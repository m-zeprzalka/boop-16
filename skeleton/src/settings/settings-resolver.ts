import { decodeConsoleSettings, isSettingsLink } from './console-settings';
import type { ConsoleSettings, DecodeContext } from './console-settings';

/** Browser-derived flags used when the query and storage give no value. */
export type ResolverContext = DecodeContext;

/**
 * Decides where the console settings come from: a Settings_Link in the query wins
 * (stored text is ignored), else stored text decoded with the same codec,
 * else defaults plus the context flags. Pure. Never throws; result is always in range.
 */
export function resolveConsoleSettings(
  query: string,
  storedText: string | null,
  context: ResolverContext,
): ConsoleSettings {
  if (isSettingsLink(query)) return decodeConsoleSettings(query, context);
  if (typeof storedText === 'string' && storedText !== '') {
    return decodeConsoleSettings(storedText, context);
  }
  return decodeConsoleSettings('', context);
}

// Pure: no DOM, no Phaser. Picks the friendly summary message key.
import type { SessionSummary } from './session-tracker';

export type SummaryMessageKey = 'summary.tryAgain' | 'summary.praise' | 'summary.celebrate';

export function selectSummaryMessage(
  summary: SessionSummary,
  targetReached: boolean,
): SummaryMessageKey {
  if (summary.repetitions === 0) return 'summary.tryAgain';
  if (targetReached) return 'summary.celebrate';
  return 'summary.praise';
}

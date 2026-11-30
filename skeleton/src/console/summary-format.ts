// Pure module: no DOM, no Phaser. Builds the texts of the Summary_View.
import { repetitionsCountKey, t, type Lang } from '../i18n/i18n';
import { selectSummaryMessage } from '../session/summary-message-selector';
import type { SessionSummary } from '../session/session-tracker';

/** A value that is never negative, never NaN and never infinite. */
function nonNegative(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Milliseconds as seconds with exactly one decimal, e.g. 1234 -> "1.2". Never has a minus sign. */
export function formatSeconds(ms: number): string {
  return (Math.floor(nonNegative(ms) / 100) / 10).toFixed(1);
}

export interface SummaryRow {
  readonly label: string;
  readonly value: string;
}

export interface SummaryLines {
  readonly title: string;
  readonly rows: readonly SummaryRow[];
  readonly message: string;
}

/** All localized lines of the Summary_View. */
export function buildSummaryLines(
  summary: SessionSummary,
  targetReached: boolean,
  lang: Lang,
): SummaryLines {
  const count = Math.floor(nonNegative(summary.repetitions));
  const seconds = (ms: number): string => t('summary.seconds', lang, { value: formatSeconds(ms) });
  return {
    title: t('summary.title', lang),
    rows: [
      { label: t('summary.repetitions', lang), value: t(repetitionsCountKey(count, lang), lang, { count }) },
      { label: t('summary.activeTime', lang), value: seconds(summary.activeMs) },
      { label: t('summary.longestHold', lang), value: seconds(summary.longestHoldMs) },
    ],
    message: t(selectSummaryMessage({ ...summary, repetitions: count }, targetReached), lang),
  };
}

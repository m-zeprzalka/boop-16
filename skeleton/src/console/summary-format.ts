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

/** A session length: "45 s" under a minute, "2 min 5 s" from a minute on. Never negative. */
export function formatDuration(ms: number, lang: Lang): string {
  const total = Math.floor(nonNegative(ms) / 1000);
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return min === 0
    ? t('summary.wholeSeconds', lang, { sec })
    : t('summary.minutesSeconds', lang, { min, sec });
}

/**
 * All localized lines of the Summary_View: repetitions, the session time (the
 * whole session, which a therapist can read at a glance; "active time", the time
 * the signal was on, read as tiny after a few quick taps) and the longest hold.
 */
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
      { label: t('summary.sessionTime', lang), value: formatDuration(summary.sessionMs ?? summary.activeMs, lang) },
      { label: t('summary.longestHold', lang), value: seconds(summary.longestHoldMs) },
    ],
    message: t(selectSummaryMessage({ ...summary, repetitions: count }, targetReached), lang),
  };
}

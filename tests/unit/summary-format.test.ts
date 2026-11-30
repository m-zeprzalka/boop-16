import { describe, expect, it } from 'vitest';
import { formatDuration, buildSummaryLines, formatSeconds } from '../../skeleton/src/console/summary-format';

describe('formatSeconds', () => {
  it('uses one decimal', () => {
    expect(formatSeconds(0)).toBe('0.0');
    expect(formatSeconds(1234)).toBe('1.2');
    expect(formatSeconds(2000)).toBe('2.0');
  });
  it('never gives a minus sign', () => {
    expect(formatSeconds(-500)).toBe('0.0');
    expect(formatSeconds(Number.NaN)).toBe('0.0');
  });
});

describe('formatDuration', () => {
  it('reads whole seconds under a minute and minutes and seconds from a minute on', () => {
    expect(formatDuration(0, 'en')).toBe('0 s');
    expect(formatDuration(45_900, 'en')).toBe('45 s');
    expect(formatDuration(125_000, 'en')).toBe('2 min 5 s');
    expect(formatDuration(125_000, 'pl')).toBe('2 min 5 s');
    expect(formatDuration(-10, 'en')).toBe('0 s');
    expect(formatDuration(Number.NaN, 'pl')).toBe('0 s');
  });
  it('shows the session time when the tracker has it', () => {
    const lines = buildSummaryLines({ repetitions: 2, activeMs: 400, longestHoldMs: 200, sessionMs: 72_000 }, false, 'pl');
    expect(lines.rows[1]).toEqual({ label: 'Czas sesji', value: '1 min 12 s' });
  });
});

describe('buildSummaryLines', () => {
  const s = { repetitions: 3, activeMs: 4560, longestHoldMs: 1250 };
  it('formats English rows and picks the message', () => {
    const l = buildSummaryLines(s, false, 'en');
    expect(l.rows[0]?.value).toBe('3 repetitions');
    expect(l.rows[1]?.label).toBe('Session time');
    expect(l.rows[1]?.value).toBe('4 s');
    expect(l.rows[2]?.value).toBe('1.2 s');
    expect(l.message).toBe('Great effort! Every repetition counts.');
  });
  it('uses Polish plural forms', () => {
    const v = (n: number): string | undefined =>
      buildSummaryLines({ ...s, repetitions: n }, false, 'pl').rows[0]?.value;
    expect(v(1)).toBe('1 powtórzenie');
    expect(v(2)).toBe('2 powtórzenia');
    expect(v(5)).toBe('5 powtórzeń');
  });
  it('celebrates when target reached and invites a retry at zero', () => {
    expect(buildSummaryLines(s, true, 'en').message).toContain('Hooray');
    expect(buildSummaryLines({ repetitions: 0, activeMs: 0, longestHoldMs: 0 }, false, 'en').message).toContain('try again');
  });
  it('has no minus sign in any line', () => {
    const l = buildSummaryLines({ repetitions: -2, activeMs: -5, longestHoldMs: -1 }, false, 'pl');
    expect([l.title, l.message, ...l.rows.flatMap((r) => [r.label, r.value])].join(' ')).not.toContain('-');
  });
});

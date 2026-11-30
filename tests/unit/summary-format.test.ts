import { describe, expect, it } from 'vitest';
import { buildSummaryLines, formatSeconds } from '../../skeleton/src/console/summary-format';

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

describe('buildSummaryLines', () => {
  const s = { repetitions: 3, activeMs: 4560, longestHoldMs: 1250 };
  it('formats English rows and picks the message', () => {
    const l = buildSummaryLines(s, false, 'en');
    expect(l.rows[0]?.value).toBe('3 repetitions');
    expect(l.rows[1]?.value).toBe('4.5 s');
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

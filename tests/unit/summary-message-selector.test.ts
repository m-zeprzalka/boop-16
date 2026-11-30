import { describe, it, expect } from 'vitest';
import { selectSummaryMessage } from '../../skeleton/src/session/summary-message-selector';

const s = (repetitions: number) => ({ repetitions, activeMs: 1000, longestHoldMs: 500 });

describe('selectSummaryMessage', () => {
  it('zero reps gives tryAgain', () => {
    expect(selectSummaryMessage(s(0), false)).toBe('summary.tryAgain');
  });
  it('some reps under target gives praise', () => {
    expect(selectSummaryMessage(s(3), false)).toBe('summary.praise');
  });
  it('target reached gives celebrate', () => {
    expect(selectSummaryMessage(s(5), true)).toBe('summary.celebrate');
  });
  it('zero reps wins over targetReached', () => {
    expect(selectSummaryMessage(s(0), true)).toBe('summary.tryAgain');
  });
});

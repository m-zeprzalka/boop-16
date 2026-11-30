import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { selectSummaryMessage } from '../../skeleton/src/session/summary-message-selector';

// Feature: therapist-panel, Property 17: Summary message selection is total and deterministic
describe('Property 17: summary message selection', () => {
  it('follows the category rules and is deterministic', () => {
    // **Validates: Requirements 11.5, 11.6, 11.7, 11.8**
    fc.assert(
      fc.property(
        fc.record({
          repetitions: fc.nat({ max: 10_000 }),
          activeMs: fc.nat({ max: 10_000_000 }),
          longestHoldMs: fc.nat({ max: 10_000_000 }),
        }),
        fc.boolean(),
        (summary, targetReached) => {
          const key = selectSummaryMessage(summary, targetReached);
          const expected =
            summary.repetitions === 0
              ? 'summary.tryAgain'
              : targetReached
                ? 'summary.celebrate'
                : 'summary.praise';
          expect(key).toBe(expected);
          expect(selectSummaryMessage(summary, targetReached)).toBe(key);
        },
      ),
      { numRuns: 200 },
    );
  });
});

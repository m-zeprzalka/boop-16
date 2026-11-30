import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { pushLogEntry } from '../../skeleton/src/session/event-log';

// Feature: signal-engine, Property 21: Debug log trimming reducer
// Validates: Requirements 12.6
describe('Property 21: debug log trimming reducer', () => {
  it('never exceeds the cap and keeps newest first', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer(), { maxLength: 300 }),
        fc.integer({ min: 1, max: 120 }),
        (entries, cap) => {
          let log: readonly number[] = [];
          for (const entry of entries) {
            const before = log;
            log = pushLogEntry(log, entry, cap);
            expect(log.length).toBeLessThanOrEqual(cap);
            expect(log[0]).toBe(entry);
            expect(log.slice(1)).toEqual(before.slice(0, cap - 1));
          }
          expect(log).toEqual([...entries].reverse().slice(0, cap));
        },
      ),
      { numRuns: 100 },
    );
  });
});

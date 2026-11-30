import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { REST_STUCK_MS, createMotionRest } from '../../skeleton/src/console/motion-rest';

describe('motion rest position on game start', () => {
  it('sets the start position at once when the signal is off', () => {
    const rest = createMotionRest();
    expect(rest.gameStarted(1000, false)).toBe(true);
    expect(rest.waiting).toBe(false);
  });

  it('waits while the arm is still up, and sets it when the signal goes off', () => {
    const rest = createMotionRest();
    expect(rest.gameStarted(1000, true)).toBe(false);
    expect(rest.signal(1500, true)).toBe(false);
    expect(rest.signal(1800, false)).toBe(true);
    expect(rest.waiting).toBe(false);
    // Afterwards ordinary signals never move the start position.
    expect(rest.signal(2000, true)).toBe(false);
    expect(rest.signal(2600, false)).toBe(false);
  });

  it('takes a signal stuck on for REST_STUCK_MS as the new rest position', () => {
    const rest = createMotionRest();
    rest.gameStarted(0, true);
    expect(rest.signal(REST_STUCK_MS - 1, true)).toBe(false);
    expect(rest.signal(REST_STUCK_MS, true)).toBe(true);
  });

  it('sets the start position at most once per game start, for any signal timeline', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.array(fc.tuple(fc.integer({ min: 0, max: 1000 }), fc.boolean()), { maxLength: 30 }), (startOn, steps) => {
        const rest = createMotionRest();
        let zeros = rest.gameStarted(0, startOn) ? 1 : 0;
        let t = 0;
        for (const [dt, on] of steps) {
          t += dt;
          if (rest.signal(t, on)) zeros += 1;
        }
        expect(zeros).toBeLessThanOrEqual(1);
      }),
    );
  });
});

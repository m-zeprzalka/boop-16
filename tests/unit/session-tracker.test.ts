import { describe, it, expect } from 'vitest';
import {
  createSessionTracker,
  updateSessionTracker,
} from '../../skeleton/src/session/session-tracker';

describe('Session_Tracker', () => {
  it('starts from a zero summary', () => {
    expect(createSessionTracker().summary).toEqual({
      repetitions: 0,
      activeMs: 0,
      longestHoldMs: 0,
      sessionMs: 0,
    });
  });

  it('counts every frame step as session time, signal or not', () => {
    let s = createSessionTracker();
    s = updateSessionTracker(s, [], 400);
    s = updateSessionTracker(s, [{ type: 'press', timestamp: 400 }], 300);
    s = updateSessionTracker(s, [], Number.NaN);
    expect(s.summary.sessionMs).toBe(700);
  });

  it('leaves the summary unchanged for a release with no open press', () => {
    const start = createSessionTracker();
    const next = updateSessionTracker(start, [{ type: 'release', timestamp: 100 }], 0);
    expect(next.summary).toEqual(start.summary);
    expect(next.openPressTimestamp).toBeNull();
  });

  it('counts a press, its open time and its hold', () => {
    let s = createSessionTracker();
    s = updateSessionTracker(s, [{ type: 'press', timestamp: 100 }], 100);
    s = updateSessionTracker(s, [{ type: 'release', timestamp: 600 }], 500);
    expect(s.summary).toMatchObject({ repetitions: 1, activeMs: 500, longestHoldMs: 500 });
  });
});

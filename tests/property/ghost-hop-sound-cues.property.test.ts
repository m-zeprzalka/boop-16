import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { HOP_MS, logic, soundCues } from '../../apps/ghost-hop/logic';
import { NUM_RUNS, pressCount, runStates, settingsArb, stepsArb } from '../helpers/ghost-hop-arbs';

describe('Ghost Hop: sound cues', () => {
  // Feature: ghost-hop, Property 13: Sound cues mark hops and one jingle
  // **Validates: Requirements 15.3, 15.9, 15.10**
  it('a boing exactly for the updates that moved the ghost, one jingle when the celebration clock reaches HOP_MS', () => {
    fc.assert(
      fc.property(settingsArb(fc.integer({ min: 1, max: 6 })), stepsArb(60), (settings, steps) => {
        const states = runStates(settings, steps);
        let jingles = 0;
        let reachedHop = false;
        let celebrationPress = false;
        for (let i = 1; i < states.length; i++) {
          const prev = states[i - 1]!;
          const next = states[i]!;
          const cues = soundCues(prev, next);
          // A moving update is one that had a press while the run was not complete.
          const moved = !logic.isComplete(prev) && pressCount(steps[i - 1]!.events) > 0;
          expect(cues.boing).toBe(moved);
          expect(cues.boing).toBe(next.position > prev.position);
          // The jingle: the first update whose celebration clock reaches HOP_MS.
          const reachesNow = !reachedHop && logic.isComplete(next) && next.celebrationMs >= HOP_MS;
          expect(cues.jingle).toBe(reachesNow);
          if (reachesNow) reachedHop = true;
          if (cues.jingle) jingles += 1;
          if (logic.isComplete(prev) && !prev.readyForSummary && pressCount(steps[i - 1]!.events) > 0) {
            celebrationPress = true;
          }
        }
        expect(jingles).toBeLessThanOrEqual(1);
        // A celebration that ran its full time with no press played the jingle once.
        const last = states[states.length - 1]!;
        if (last.readyForSummary && !celebrationPress && last.celebrationMs >= HOP_MS) expect(jingles).toBe(1);
      }),
      NUM_RUNS,
    );
  });
});

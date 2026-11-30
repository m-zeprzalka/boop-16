import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CELEBRATION_MS, logic } from '../../apps/ghost-hop/logic';
import { NUM_RUNS, pressCount, reachableStateArb, settingsArb, stepsArb } from '../helpers/ghost-hop-arbs';

const safe = (dt: number): number => (Number.isFinite(dt) && dt > 0 ? dt : 0);
const ready = (s: Parameters<typeof logic.progress>[0]): boolean => logic.isReadyForSummary!(s);

describe('Ghost Hop: completion and ready', () => {
  // Feature: ghost-hop, Property 7: Completion and ready behave correctly
  // **Validates: Requirements 9.1, 9.2, 9.3, 10.7, 10.8, 10.9, 11.1, 11.2**
  it('completes on the last stone, celebrates on game time, and becomes ready by time or by a press', () => {
    fc.assert(
      fc.property(settingsArb(fc.integer({ min: 1, max: 6 })), stepsArb(60), (settings, steps) => {
        let state = logic.create(settings);
        for (const { events, elapsedMs } of steps) {
          const next = logic.update(state, events, elapsedMs);
          const presses = pressCount(events);
          const dt = safe(elapsedMs);

          if (!logic.isComplete(state)) {
            // The completing press: complete, progress 1, celebration clock 0. Presses after it end the celebration.
            const reachesEnd = state.position + presses >= state.gravestones;
            expect(logic.isComplete(next)).toBe(reachesEnd);
            if (reachesEnd) {
              expect(logic.progress(next)).toBe(1);
              expect(next.celebrationMs).toBe(0);
            }
            expect(ready(next)).toBe(state.position + presses > state.gravestones);
          } else {
            // While complete: the ghost, the reached stones and the reveal stay as they are.
            expect(next.position).toBe(state.position);
            expect(next.reveal).toBe(state.reveal);
            expect(next.language).toBe(state.language);
            if (ready(state)) {
              expect(ready(next)).toBe(true);
              expect(next.celebrationMs).toBe(state.celebrationMs);
            } else {
              expect(next.celebrationMs).toBe(state.celebrationMs + dt);
              expect(ready(next)).toBe(presses > 0 || state.celebrationMs + dt >= CELEBRATION_MS);
            }
          }
          if (ready(next)) expect(logic.isComplete(next)).toBe(true);
          state = next;
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: ghost-hop, Property 7: Completion and ready behave correctly
  // **Validates: Requirements 9.1, 9.2, 9.3, 10.7, 10.8, 10.9, 11.1, 11.2**
  it('every complete state is ready within CELEBRATION_MS of further time with no signal, and stays ready', () => {
    fc.assert(
      fc.property(
        reachableStateArb(fc.integer({ min: 1, max: 4 })),
        fc.array(fc.integer({ min: 0, max: 400 }), { minLength: 1, maxLength: 30 }),
        (state, dts) => {
          // Finish the run first if the random steps did not.
          let s = state;
          while (!logic.isComplete(s)) s = logic.update(s, [{ type: 'press', timestamp: 0 }], 0);
          let total = 0;
          for (let i = 0; total < CELEBRATION_MS; i++) {
            const dt = dts[i % dts.length]! || 1;
            s = logic.update(s, [], dt);
            total += dt;
            if (total >= CELEBRATION_MS) expect(ready(s)).toBe(true);
          }
          expect(ready(s)).toBe(true);
          for (const dt of dts) {
            s = logic.update(s, [{ type: 'press', timestamp: 0 }], dt);
            expect(ready(s)).toBe(true);
            expect(logic.isComplete(s)).toBe(true);
          }
        },
      ),
      NUM_RUNS,
    );
  });
});

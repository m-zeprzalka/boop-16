import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { IDLE_WAIT_MS, WAVE_MS, logic, type GhostHopState } from '../../apps/ghost-hop/logic';
import { NUM_RUNS, settingsArb, stepsArb } from '../helpers/ghost-hop-arbs';

const safe = (dt: number): number => (Number.isFinite(dt) && dt > 0 ? dt : 0);

/** Req 5.3 and 5.4: the wave is a function of the idle time and whether the ghost is on the last stone. */
const expectedWave = (s: GhostHopState): boolean =>
  s.position < s.gravestones && s.idleMs >= IDLE_WAIT_MS && (s.idleMs - IDLE_WAIT_MS) % IDLE_WAIT_MS < WAVE_MS;

describe('Ghost Hop: idle wave', () => {
  // Feature: ghost-hop, Property 5: Idle wave follows the idle clock
  // **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.8**
  it('idle time grows by each elapsed time, resets on a moving press, and drives the wave', () => {
    fc.assert(
      fc.property(settingsArb(fc.integer({ min: 1, max: 20 })), stepsArb(60), (settings, steps) => {
        let state = logic.create(settings);
        expect(state.idleMs).toBe(0);
        expect(state.idleWaveActive).toBe(false);
        for (const { events, elapsedMs } of steps) {
          const next = logic.update(state, events, elapsedMs);
          const moved = next.position > state.position;
          if (moved) {
            expect(next.idleMs).toBe(0);
            expect(next.idleWaveActive).toBe(false);
          } else {
            expect(next.idleMs).toBe(state.idleMs + safe(elapsedMs));
          }
          expect(next.idleWaveActive).toBe(expectedWave(next));
          if (next.position === next.gravestones) expect(next.idleWaveActive).toBe(false);
          state = next;
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: ghost-hop, Property 5: Idle wave follows the idle clock
  // **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.8**
  it('with no press, no update before the idle time reaches IDLE_WAIT_MS waves, and the reaching update does', () => {
    fc.assert(
      fc.property(
        settingsArb(),
        // Frame-like steps: each shorter than one wave, so the reaching update lands inside the first wave.
        fc.array(fc.integer({ min: 1, max: WAVE_MS - 1 }), { minLength: 1, maxLength: 40 }),
        (settings, dts) => {
          let state = logic.create(settings);
          let reached = false;
          // Repeat the frame times until the idle time has reached IDLE_WAIT_MS.
          for (let i = 0; !reached; i++) {
            state = logic.update(state, [], dts[i % dts.length]!);
            if (state.idleMs < IDLE_WAIT_MS) {
              expect(state.idleWaveActive).toBe(false);
            } else {
              reached = true;
              expect(state.idleWaveActive).toBe(true);
            }
          }
        },
      ),
      NUM_RUNS,
    );
  });
});

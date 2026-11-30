// Feature: ghost-hop, Property 18: Phrase playback reports one covering interval
// **Validates: Requirements 15.3**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { PhraseNote } from '../../skeleton/src/console/beep';
import { createFakeBeepRig } from '../helpers/fake-audio-context';

/** Valid notes in any order: durations already inside the player's 10-5000 ms range. */
const noteArb: fc.Arbitrary<PhraseNote> = fc.record({
  frequency: fc.double({ min: 50, max: 4_000, noNaN: true }),
  startMs: fc.integer({ min: 0, max: 5_000 }),
  durationMs: fc.integer({ min: 10, max: 5_000 }),
  type: fc.constantFrom<OscillatorType | undefined>('triangle', 'sine', 'square', undefined),
});

const EPS_S = 1e-9;

describe('Property 18: playPhrase', () => {
  it('reports exactly one interval from the first note start to the last note end', () => {
    fc.assert(
      fc.property(
        fc.array(noteArb, { minLength: 1, maxLength: 12 }),
        fc.double({ min: 0.01, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1_000, noNaN: true }),
        fc.double({ min: 0, max: 1_000_000, noNaN: true }),
        (notes, volume, currentTime, nowMs) => {
          const rig = createFakeBeepRig(volume, { currentTime, nowMs });
          rig.player.playPhrase(notes);

          const firstMs = Math.min(...notes.map((n) => n.startMs));
          const lastMs = Math.max(...notes.map((n) => n.startMs + n.durationMs));
          expect(rig.intervals).toHaveLength(1);
          const [interval] = rig.intervals;
          expect(interval!.startMs).toBeCloseTo(nowMs + firstMs, 6);
          expect(interval!.startMs + interval!.durationMs).toBeCloseTo(nowMs + lastMs, 6);

          // Every scheduled voice sits inside the reported interval on the audio clock
          // (stop adds the player's fixed 10 ms tail after the gain has reached 0).
          expect(rig.audio.oscillators.length).toBeGreaterThanOrEqual(notes.length);
          for (const osc of rig.audio.oscillators) {
            expect(osc.startAt!).toBeGreaterThanOrEqual(currentTime + firstMs / 1000 - EPS_S);
            expect(osc.stopAt!).toBeLessThanOrEqual(currentTime + lastMs / 1000 + 0.01 + EPS_S);
          }
          for (const gain of rig.audio.gains) {
            for (const call of gain.gain.calls) {
              if (call.kind === 'value') continue;
              expect(call.time).toBeLessThanOrEqual(currentTime + lastMs / 1000 + EPS_S);
            }
          }
          expect(rig.contextsCreated()).toBe(1);
        },
      ),
      { numRuns: 200 },
    );
  });
});

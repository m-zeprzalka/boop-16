// CANDLE KEEPER sound cues and chime note data. Pure: no Phaser, no DOM (the beep player runs on a
// fake audio context).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { lanternChime, logic, soundCues } from '../../apps/candle-keeper/logic';
import { createFakeBeepRig } from '../helpers/fake-audio-context';
import { NUM_RUNS, runStates, settingsArb, stepsArb } from '../helpers/candle-keeper-arbs';

/** Peak gain of one note before the limiter (design-system "Sound"). */
const PEAK_GAIN = 0.25;
const EPS = 1e-9;

describe('Candle Keeper sound cues', () => {
  // Feature: candle-keeper, Property 17: Sound cues fire after the release, once per lantern, never during a hold
  // **Validates: Requirements 13.2, 13.3, 13.4, 13.5, 13.11**
  it('a chime exactly when one becomes due after the release, a jingle exactly at the Finale start, never with a press open', () => {
    fc.assert(
      // Small counts so runs reach the last lantern and the Finale often.
      fc.property(settingsArb(fc.integer({ min: 1, max: 6 })), stepsArb(60), (settings, steps) => {
        const states = runStates(settings, steps);
        const count = states[0]!.lanternCount;
        // The test's own model of the chime that waits for the release.
        let pending: number | null = null;
        let lit = 0;
        let jingles = 0;
        const chimed: number[] = [];
        for (let i = 1; i < states.length; i++) {
          const prev = states[i - 1]!;
          const next = states[i]!;
          for (const event of steps[i - 1]!.events) {
            if (event.type !== 'hold' || lit >= count) continue;
            lit += 1;
            // A lantern other than the last waits for its chime; the last one drops any not yet due.
            pending = lit < count ? lit : null;
          }
          expect(next.litCount).toBe(lit);
          let expectedChime: number | null = null;
          if (pending !== null && next.openPress === null) {
            expectedChime = pending;
            pending = null;
          }

          const cues = soundCues(prev, next);
          expect(cues.chime).toBe(expectedChime);
          expect(cues.jingle).toBe(!prev.finaleStarted && next.finaleStarted);
          if (next.openPress !== null) expect(cues).toEqual({ chime: null, jingle: false });
          if (cues.chime !== null) chimed.push(cues.chime);
          if (cues.jingle) jingles += 1;
        }
        // Over the run: at most one jingle, and at most one chime per lantern other than the last.
        expect(jingles).toBeLessThanOrEqual(1);
        expect(chimed.length).toBeLessThanOrEqual(count - 1);
        expect(new Set(chimed).size).toBe(chimed.length);
        for (const index of chimed) {
          expect(index).toBeGreaterThanOrEqual(1);
          expect(index).toBeLessThan(count);
        }
        expect(logic.isComplete(states[states.length - 1]!) || jingles === 0).toBe(true);
      }),
      NUM_RUNS,
    );
  });

  // Feature: candle-keeper, Property 18: Lantern chime note data stays within the sound bounds
  // **Validates: Requirements 13.6**
  it('every lantern chime is at most two soft triangle or sine notes in 250 ms, rising with the index, peak gain 0.25', () => {
    fc.assert(
      fc.property(fc.oneof(fc.integer({ min: 1, max: 100 }), fc.nat({ max: 1_000_000 })), (index) => {
        const notes = lanternChime(index);
        expect(notes.length).toBeGreaterThanOrEqual(1);
        expect(notes.length).toBeLessThanOrEqual(2);
        for (const note of notes) {
          expect(['triangle', 'sine']).toContain(note.type);
          expect(note.startMs).toBeGreaterThanOrEqual(0);
          expect(note.durationMs).toBeGreaterThan(0);
          expect(note.startMs + note.durationMs).toBeLessThanOrEqual(250);
        }
        const first = [...notes].sort((a, b) => a.startMs - b.startMs)[0]!;
        expect(first.frequency).toBe(440 + 40 * (index % 8));

        // Played through the beep player: one sound interval of at most 250 ms, every note at most
        // 0.25 peak gain (its two voices together), all through the one limiter.
        const rig = createFakeBeepRig(1);
        rig.player.playPhrase(notes);
        expect(rig.intervals).toHaveLength(1);
        expect(rig.intervals[0]!.durationMs).toBeLessThanOrEqual(250);
        expect(rig.audio.compressors).toHaveLength(1);
        expect(rig.audio.gains).toHaveLength(notes.length * 2);
        for (let n = 0; n < notes.length; n++) {
          const notePeak = rig.audio.gains[2 * n]!.gain.peak() + rig.audio.gains[2 * n + 1]!.gain.peak();
          expect(notePeak).toBeLessThanOrEqual(PEAK_GAIN + EPS);
        }
        for (const gain of rig.audio.gains) expect(gain.connections).toEqual([rig.audio.compressors[0]]);
      }),
      NUM_RUNS,
    );
  });
});

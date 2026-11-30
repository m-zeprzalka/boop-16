import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createMusicBox, logic, queuedPhrases, type MusicBoxState } from '../../apps/music-box/logic';
import { MELODIES, melodyAt, melodyDurationMs, phraseDurationMs } from '../../apps/music-box/melodies';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import { NUM_RUNS, eventArb, elapsedArb, filtersArb, settingsArb, targetArb } from '../helpers/candle-keeper-arbs';

const melodyArb = fc.integer({ min: 0, max: MELODIES.length - 1 });
/** Frame-like elapsed times: shorter than any phrase, so every phrase start is its own update. */
const frameArb = fc.integer({ min: 0, max: 120 });
const stepArb = fc.record({ events: fc.array(eventArb, { maxLength: 6 }), elapsedMs: elapsedArb });
const frameStepArb = fc.record({ events: fc.array(eventArb, { maxLength: 4 }), elapsedMs: frameArb });

/** The longest phrase of any melody, so "wait out the queue" waits long enough. */
const LONGEST_PHRASE_MS = Math.max(...MELODIES.map((m) => Math.max(...m.phrases.map((_p, k) => phraseDurationMs(m, k)))));

function idle(state: MusicBoxState, ms: number, frame = 50): MusicBoxState {
  let s = state;
  for (let t = 0; t < ms; t += frame) s = logic.update(s, [], frame);
  return s;
}

describe('music-box logic properties', () => {
  // Feature: music-box, Property 1: exactly one phrase per accepted press
  it('Property 1: every accepted press starts exactly one phrase, each in its own update, in run order', () => {
    fc.assert(
      fc.property(settingsArb(), melodyArb, fc.array(frameStepArb, { maxLength: 80 }), (settings, melody, steps) => {
        let s = createMusicBox(settings, melody);
        let accepted = 0;
        let started = 0;
        const ks: number[] = [];
        for (const { events, elapsedMs } of steps) {
          const before = s;
          s = logic.update(s, events, elapsedMs);
          accepted += s.turns - before.turns;
          const newPhrases = s.phrasesStarted - before.phrasesStarted;
          expect(newPhrases).toBeGreaterThanOrEqual(0);
          expect(newPhrases).toBeLessThanOrEqual(1);
          if (newPhrases === 1) {
            expect(s.phraseDue).toEqual({ k: before.phrasesStarted, finale: false });
            ks.push(s.phraseDue!.k);
          }
          started += newPhrases;
        }
        s = idle(s, (queuedPhrases(s) + 1) * LONGEST_PHRASE_MS, 100);
        // A press that ended the celebration stops the box after its phrase; otherwise every turn plays.
        if (s.readyForSummary && !s.finaleStarted) expect(s.phrasesStarted).toBeLessThanOrEqual(s.turns);
        else expect(s.phrasesStarted).toBe(s.turns);
        expect(s.turns).toBe(accepted);
        expect(ks).toEqual(Array.from({ length: started }, (_v, i) => i));
      }),
      NUM_RUNS,
    );
  });

  // Feature: music-box, Property 2: queued presses are never lost
  it('Property 2: the turns equal the accepted presses (up to the target) and the queue only holds what is not yet played', () => {
    fc.assert(
      fc.property(settingsArb(), melodyArb, fc.array(stepArb, { maxLength: 60 }), (settings, melody, steps) => {
        let s = createMusicBox(settings, melody);
        let presses = 0;
        for (const { events, elapsedMs } of steps) {
          presses += events.filter((e) => e.type === 'press').length;
          s = logic.update(s, events, elapsedMs);
          expect(queuedPhrases(s)).toBe(s.turns - s.phrasesStarted);
          expect(s.phrasesStarted).toBeLessThanOrEqual(s.turns);
        }
        expect(s.turns).toBe(Math.min(s.target, presses));
      }),
      NUM_RUNS,
    );
  });

  // Feature: music-box, Property 3: progress never decreases
  it('Property 3: progress never decreases, stays in 0..1, is 1 when complete, and update never changes its input', () => {
    fc.assert(
      fc.property(settingsArb(), melodyArb, fc.array(stepArb, { maxLength: 60 }), (settings, melody, steps) => {
        let s = createMusicBox(settings, melody);
        let last = logic.progress(s);
        for (const { events, elapsedMs } of steps) {
          const snapshot = structuredClone(s);
          const next = logic.update(s, events, elapsedMs);
          expect(s).toEqual(snapshot);
          s = next;
          const p = logic.progress(s);
          expect(p).toBeGreaterThanOrEqual(last);
          expect(p).toBeLessThanOrEqual(1);
          if (logic.isComplete(s)) expect(p).toBe(1);
          if (logic.isReadyForSummary!(s)) expect(logic.isComplete(s)).toBe(true);
          last = p;
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: music-box, Property 4: the game always completes for any filter settings
  it('Property 4: one signal completes the run and reaches the summary, for any filters in the allowed ranges', () => {
    fc.assert(
      fc.property(filtersArb, targetArb, melodyArb, fc.integer({ min: 0, max: 400 }), (filters, target, melody, gap) => {
        const engine = new SignalEngine(filters);
        let s = createMusicBox({ ...filters, repetitionTarget: target, language: 'en', stepReveal: 'none' }, melody);
        let now = 0;
        const frame = 50;
        const feed = (events: readonly SignalEvent[], dt: number): void => {
          s = logic.update(s, events, dt);
        };
        const onMs = filters.acceptanceDelayMs + 60;
        const offMs = filters.ignoreRepeatMs + gap + 60;
        for (let rep = 0; rep < target; rep++) {
          feed(engine.setRaw(true, now), 0);
          for (let t = 0; t < onMs; t += frame) feed(engine.advanceTo((now += frame)), frame);
          feed(engine.setRaw(false, now), 0);
          for (let t = 0; t < offMs; t += frame) feed(engine.advanceTo((now += frame)), frame);
        }
        expect(logic.isComplete(s)).toBe(true);
        expect(s.turns).toBe(target);
        expect(engine.pressCount).toBe(target);
        const waitMs = (queuedPhrases(s) + 1) * LONGEST_PHRASE_MS + melodyDurationMs(melodyAt(melody)) + 2000;
        for (let t = 0; t < waitMs && !logic.isReadyForSummary!(s); t += 100) feed(engine.advanceTo((now += 100)), 100);
        expect(logic.isReadyForSummary!(s)).toBe(true);
      }),
      { numRuns: 60 },
    );
  });

  // Feature: music-box, Property 5: the Finale plays the whole melody once, in order
  it('Property 5: with no press after the last turn, the Finale plays every melody phrase once, in order', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 12 }), melodyArb, (target, melody) => {
        let s = createMusicBox({ repetitionTarget: target, acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 1000, language: 'en', stepReveal: 'none' }, melody);
        for (let i = 0; i < target; i++) s = logic.update(s, [{ type: 'press', timestamp: i }], 30);
        const finale: number[] = [];
        for (let t = 0; t < 200_000 && !logic.isReadyForSummary!(s); t += 40) {
          s = logic.update(s, [], 40);
          if (s.phraseDue?.finale === true) finale.push(s.phraseDue.k);
        }
        // The first Finale phrase may start in the same update as the last queued phrase ends.
        expect(finale).toEqual(Array.from({ length: melodyAt(melody).phrases.length }, (_v, i) => i));
      }),
      { numRuns: 60 },
    );
  });
});

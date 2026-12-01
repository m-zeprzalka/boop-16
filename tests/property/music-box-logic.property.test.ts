import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { MAX_QUEUED_PHRASES, createMusicBox, logic, promptLetter, queuedPhrases, type MusicBoxState } from '../../apps/music-box/logic';
import { revealAt } from '../../skeleton/src/index';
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
  // Feature: music-box, Property 1: phrases follow the repetitions in run order, never more than one behind
  it('Property 1: a press when the box is quiet starts the next phrase at once; phrases start one per update, in run order, never more than the turns', () => {
    fc.assert(
      fc.property(settingsArb(), melodyArb, fc.array(frameStepArb, { maxLength: 80 }), (settings, melody, steps) => {
        let s = createMusicBox(settings, melody);
        const ks: number[] = [];
        for (const { events, elapsedMs } of steps) {
          const before = s;
          s = logic.update(s, events, elapsedMs);
          const newPhrases = s.phrasesStarted - before.phrasesStarted;
          expect(newPhrases).toBeGreaterThanOrEqual(0);
          expect(newPhrases).toBeLessThanOrEqual(1);
          if (newPhrases === 1) {
            expect(s.phraseDue).toEqual({ k: before.phrasesStarted, finale: false });
            ks.push(s.phraseDue!.k);
          }
          expect(s.phrasesStarted + queuedPhrases(s)).toBeLessThanOrEqual(s.turns);
          // A repetition while nothing plays (and the run goes on) is heard in the same update.
          if (s.turns > before.turns && !before.playing && !before.finaleStarted) expect(newPhrases).toBe(1);
        }
        expect(ks).toEqual(Array.from({ length: ks.length }, (_v, i) => i));
      }),
      NUM_RUNS,
    );
  });

  // Feature: music-box, Property 2: every repetition counts at once; at most one phrase waits
  it('Property 2: the turns equal the accepted presses (up to the target), each counted in its own update, and the queue never holds more than one phrase', () => {
    fc.assert(
      fc.property(settingsArb(), melodyArb, fc.array(stepArb, { maxLength: 60 }), (settings, melody, steps) => {
        let s = createMusicBox(settings, melody);
        let presses = 0;
        for (const { events, elapsedMs } of steps) {
          const before = s;
          const n = events.filter((e) => e.type === 'press').length;
          presses += n;
          s = logic.update(s, events, elapsedMs);
          expect(s.turns).toBe(Math.min(s.target, before.turns + n));
          expect(s.clicks).toBe(s.turns - before.turns);
          expect(queuedPhrases(s)).toBeGreaterThanOrEqual(0);
          expect(queuedPhrases(s)).toBeLessThanOrEqual(MAX_QUEUED_PHRASES);
          expect(s.queued).toBe(queuedPhrases(s));
        }
        expect(s.turns).toBe(Math.min(s.target, presses));
      }),
      NUM_RUNS,
    );
  });

  // Feature: music-box, Property 7: with the voice, the card asks for the next letter at once, during the music too
  it('Property 7: with the letters, the card shows letter turns + 1 after every update, also while a phrase plays, and the music stays at most one phrase behind', () => {
    fc.assert(
      fc.property(settingsArb(), melodyArb, fc.array(frameStepArb, { maxLength: 80 }), (settings, melody, steps) => {
        let s = createMusicBox({ ...settings, promptLetters: true }, melody);
        for (const { events, elapsedMs } of steps) {
          const before = s;
          s = logic.update(s, events, elapsedMs);
          const done = s.turns >= s.target;
          // The animal to name instead of the letter when the plates show animals.
          const kind = settings.stepReveal === 'animals' ? 'animals' : 'letters';
          expect(promptLetter(s)).toBe(done ? '' : revealAt(kind, s.language, s.turns + 1));
          // A repetition while a phrase plays moves the card in the same update and leaves that phrase playing.
          if (s.turns > before.turns && before.playing && !before.finaleStarted && !done) {
            expect(promptLetter(s)).not.toBe(promptLetter(before));
            expect(s.playing).toBe(true);
          }
          expect(queuedPhrases(s)).toBeLessThanOrEqual(MAX_QUEUED_PHRASES);
        }
      }),
      NUM_RUNS,
    );
  });

  // Feature: music-box, Property 6: the box goes quiet soon after the child stops
  it('Property 6: after the last press of a run still going, the box plays at most the phrase it plays and one more, then is quiet', () => {
    fc.assert(
      fc.property(settingsArb(fc.integer({ min: 20, max: 100 })), melodyArb, fc.array(frameStepArb, { minLength: 1, maxLength: 80 }), (settings, melody, steps) => {
        let s = createMusicBox(settings, melody);
        for (const { events, elapsedMs } of steps) s = logic.update(s, events, elapsedMs);
        fc.pre(!logic.isComplete(s));
        const startedBefore = s.phrasesStarted;
        s = idle(s, (1 + MAX_QUEUED_PHRASES) * LONGEST_PHRASE_MS + 100, 50);
        expect(s.playing).toBe(false);
        expect(queuedPhrases(s)).toBe(0);
        expect(s.phrasesStarted - startedBefore).toBeLessThanOrEqual(MAX_QUEUED_PHRASES);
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

import { describe, expect, it } from 'vitest';
import {
  FINALE_TAIL_MS,
  KEY_NOTCHES,
  MAX_QUEUED_PHRASES,
  createMusicBox,
  isDancing,
  keyNotch,
  logic,
  promptLetter,
  queuedPhrases,
  soundCues,
  type MusicBoxState,
} from '../../apps/music-box/logic';
import { BRAHMS, KOTKI, MELODIES, TWINKLE, melodyDurationMs, phraseDurationMs, phraseNotes } from '../../apps/music-box/melodies';
import type { GameSettings } from '../../skeleton/src/cartridge';
import type { SignalEvent } from '../../skeleton/src/engine';

function settings(repetitionTarget: number): GameSettings {
  return { repetitionTarget, acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 1000, language: 'en', stepReveal: 'none' };
}

const press = (timestamp = 0): SignalEvent => ({ type: 'press', timestamp });
const release = (timestamp = 0): SignalEvent => ({ type: 'release', timestamp });
const hold = (timestamp = 0): SignalEvent => ({ type: 'hold', timestamp });

/** Run `ms` of time in frames of 20 ms, collecting the phrase cues. */
function run(state: MusicBoxState, ms: number): { state: MusicBoxState; cues: Array<{ k: number; finale: boolean }> } {
  const cues: Array<{ k: number; finale: boolean }> = [];
  let s = state;
  for (let t = 0; t < ms; t += 20) {
    s = logic.update(s, [], 20);
    if (s.phraseDue !== null) cues.push(s.phraseDue);
  }
  return { state: s, cues };
}

describe('music-box logic', () => {
  it('starts with nothing turned, nothing playing and the target clamped', () => {
    const s = createMusicBox(settings(250), 1);
    expect(s.target).toBe(100);
    expect(s.melodyIndex).toBe(1);
    expect(s.turns).toBe(0);
    expect(s.playing).toBe(false);
    expect(logic.progress(s)).toBe(0);
    expect(logic.isComplete(s)).toBe(false);
    expect(createMusicBox(settings(Number.NaN), 7).target).toBe(1);
    expect(createMusicBox(settings(3), MELODIES.length + 1).melodyIndex).toBe(1);
    expect(createMusicBox(settings(3), -1).melodyIndex).toBe(MELODIES.length - 1);
  });

  it('with the automatic song, changes the melody each time the cartridge is inserted (create rotates through all nine)', () => {
    const seen = new Set(MELODIES.map(() => logic.create(settings(3)).melodyIndex));
    expect(seen.size).toBe(MELODIES.length);
    const auto = new Set(MELODIES.map(() => logic.create({ ...settings(3), song: 'auto' }).melodyIndex));
    expect(auto.size).toBe(MELODIES.length);
    // An unknown song plays the next one in turn too.
    expect(logic.create({ ...settings(3), song: 'nope' }).melodyIndex).toBeGreaterThanOrEqual(0);
  });

  it("plays the therapist's song every time when one is set (music-box 11.2)", () => {
    MELODIES.forEach((melody, i) => {
      for (let k = 0; k < 3; k++) expect(logic.create({ ...settings(3), song: melody.id }).melodyIndex).toBe(i);
    });
  });

  it('shows the letter of the next repetition only when asked to, A, B, C... in the run language (music-box 12.1)', () => {
    const quiet = createMusicBox(settings(5), 0);
    expect(quiet.promptLetters).toBe(false);
    expect(promptLetter(quiet)).toBe('');
    let s = createMusicBox({ ...settings(30), promptLetters: true }, 0);
    expect(promptLetter(s)).toBe('A');
    s = logic.update(s, [press()], 16);
    expect(promptLetter(s)).toBe('B');
    // A quick press while the phrase plays counts at once, and moves to the next letter at once.
    s = logic.update(s, [press(), press()], 16);
    expect(s.turns).toBe(3);
    expect(promptLetter(s)).toBe('D');
    // Polish has its own alphabet: A, Ą, B...
    const pl = createMusicBox({ ...settings(5), language: 'pl', promptLetters: true }, 0);
    expect(promptLetter(logic.update(pl, [press()], 16))).toBe('Ą');
    // Past the last letter it starts again; once every repetition is done the card goes.
    expect(promptLetter({ ...s, turns: 26 })).toBe('A');
    expect(promptLetter({ ...s, turns: s.target })).toBe('');
  });

  it('with the voice, a letter said during a phrase counts at once and its music waits, one phrase at most (music-box 12.5)', () => {
    let s = createMusicBox({ ...settings(10), promptLetters: true }, 0);
    s = logic.update(s, [press()], 16);
    expect(s.phraseDue).toEqual({ k: 0, finale: false });
    expect(promptLetter(s)).toBe('B');
    // Half way through phrase 0 the child says "B": the key, the count and the card move at once;
    // the phrase plays on, and the next one waits behind it.
    const half = phraseDurationMs(TWINKLE, 0) / 2;
    s = logic.update(s, [], half);
    s = logic.update(s, [press()], 16);
    expect(s.turns).toBe(2);
    expect(s.clicks).toBe(1);
    expect(keyNotch(s)).toBe(2);
    expect(promptLetter(s)).toBe('C');
    expect(s.playing).toBe(true);
    expect(s.phraseIndex).toBe(0);
    expect(s.phraseClockMs).toBeCloseTo(half + 16, 9);
    expect(s.phraseDue).toBeNull();
    expect(queuedPhrases(s)).toBe(1);
    // "C" in the same phrase counts too, and queues no more music.
    s = logic.update(s, [press()], 16);
    expect(s.turns).toBe(3);
    expect(promptLetter(s)).toBe('D');
    expect(queuedPhrases(s)).toBe(1);
    // Phrase 0 ends, the waiting phrase 1 plays, then the box is quiet; the card still asks for "D".
    const { state, cues } = run(s, phraseDurationMs(TWINKLE, 0) + phraseDurationMs(TWINKLE, 1));
    expect(cues).toEqual([{ k: 1, finale: false }]);
    expect(state.playing).toBe(false);
    expect(state.turns).toBe(3);
    expect(promptLetter(state)).toBe('D');
  });

  it('a press turns the key one notch and starts the next phrase at once', () => {
    const s = logic.update(createMusicBox(settings(5), 0), [press()], 16);
    expect(s.turns).toBe(1);
    expect(s.clicks).toBe(1);
    expect(s.playing).toBe(true);
    expect(s.phraseDue).toEqual({ k: 0, finale: false });
    expect(keyNotch(s)).toBe(1);
    expect(isDancing(s)).toBe(true);
  });

  it('release and hold do nothing', () => {
    const start = createMusicBox(settings(5), 0);
    const s = logic.update(start, [release(), hold(), release()], 16);
    expect(s.turns).toBe(0);
    expect(s.playing).toBe(false);
    expect(s.clicks).toBe(0);
  });

  it('counts every quick press at once, but only one phrase waits behind the playing one', () => {
    expect(MAX_QUEUED_PHRASES).toBe(1);
    let s = logic.update(createMusicBox(settings(10), 0), [press()], 0);
    s = logic.update(s, [press(), press()], 500);
    // Both presses count in this update: two clicks, the key two notches on, three turns.
    expect(s.turns).toBe(3);
    expect(s.clicks).toBe(2);
    expect(keyNotch(s)).toBe(3);
    expect(logic.progress(s)).toBeCloseTo(0.3, 9);
    expect(queuedPhrases(s)).toBe(1);
    expect(s.phraseDue).toBeNull();
    s = logic.update(s, [press()], 100);
    expect(s.turns).toBe(4);
    expect(s.clicks).toBe(1);
    expect(queuedPhrases(s)).toBe(1);
    // The playing phrase ends, the one queued phrase plays right after it, then the box is quiet.
    const { state, cues } = run(s, phraseDurationMs(TWINKLE, 0) * 3);
    expect(cues).toEqual([{ k: 1, finale: false }]);
    expect(queuedPhrases(state)).toBe(0);
    expect(state.playing).toBe(false);
    expect(state.turns).toBe(4);
    // The next repetition plays the next phrase of the tune: no phrase of the melody is skipped.
    const next = logic.update(state, [press()], 0);
    expect(next.phraseDue).toEqual({ k: 2, finale: false });
  });

  it('stops soon after the child stops: the playing phrase and at most one more', () => {
    let s = createMusicBox(settings(50), 1);
    for (let i = 0; i < 12; i++) s = logic.update(s, [press()], 150);
    expect(s.turns).toBe(12);
    const { state, cues } = run(s, phraseDurationMs(BRAHMS, 0) + phraseDurationMs(BRAHMS, 1) + 40);
    expect(cues.length).toBeLessThanOrEqual(MAX_QUEUED_PHRASES);
    expect(state.playing).toBe(false);
    expect(queuedPhrases(state)).toBe(0);
  });

  it('the Finale waits for the queued phrase, then plays the whole melody', () => {
    let s = logic.update(createMusicBox(settings(3), 2), [press()], 0);
    s = logic.update(s, [press(), press()], 200);
    expect(logic.isComplete(s)).toBe(true);
    expect(queuedPhrases(s)).toBe(1);
    expect(s.finaleStarted).toBe(false);
    const { state, cues } = run(s, phraseDurationMs(KOTKI, 0) + phraseDurationMs(KOTKI, 1) + 40);
    expect(cues[0]).toEqual({ k: 1, finale: false });
    expect(cues[1]).toEqual({ k: 0, finale: true });
    expect(state.finaleStarted).toBe(true);
  });

  it('the key cycles through its notches, one per accepted press', () => {
    let s = createMusicBox(settings(10), 0);
    const notches: number[] = [];
    for (let i = 0; i < 6; i++) {
      s = logic.update(s, [press()], 0);
      notches.push(keyNotch(s));
    }
    expect(notches).toEqual([1, 2, 3, 0, 1, 2].map((n) => n % KEY_NOTCHES));
  });

  it('loops the melody when the target is longer than it', () => {
    let s = createMusicBox(settings(6), 2); // Aaa, kotki dwa has 4 phrases
    const ks: number[] = [];
    for (let i = 0; i < 6; i++) {
      s = logic.update(s, [press()], 0);
      if (s.phraseDue !== null) ks.push(s.phraseDue.k);
      const { state, cues } = run(s, phraseDurationMs(KOTKI, i) + 40);
      ks.push(...cues.filter((c) => !c.finale).map((c) => c.k));
      s = state;
    }
    expect(ks).toEqual([0, 1, 2, 3, 4, 5]);
    expect(s.finaleStarted).toBe(true);
  });

  it('after the last phrase, the Finale plays the whole melody once, then the summary may show', () => {
    let s = logic.update(createMusicBox(settings(1), 1), [press()], 0);
    expect(logic.isComplete(s)).toBe(true);
    expect(logic.isReadyForSummary!(s)).toBe(false);
    const phrase = run(s, phraseDurationMs(BRAHMS, 0) + 20);
    s = phrase.state;
    expect(s.finaleStarted).toBe(true);
    const finale = run(s, melodyDurationMs(BRAHMS) + FINALE_TAIL_MS + 100);
    expect([phrase.cues, finale.cues].flat().filter((c) => c.finale).map((c) => c.k)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(logic.isReadyForSummary!(finale.state)).toBe(true);
    expect(finale.state.playing).toBe(false);
  });

  it('a press during the celebration ends it at once and is not a repetition', () => {
    let s = logic.update(createMusicBox(settings(2), 0), [press()], 0);
    s = logic.update(s, [press()], 100);
    expect(logic.isComplete(s)).toBe(true);
    s = logic.update(s, [press()], 100);
    expect(s.turns).toBe(2);
    expect(s.clicks).toBe(0);
    expect(logic.isReadyForSummary!(s)).toBe(true);
    // The box finishes the phrase it plays; the queued one does not start.
    expect(queuedPhrases(s)).toBe(0);
    const after = run(s, phraseDurationMs(TWINKLE, 0) * 3);
    expect(after.cues).toEqual([]);
    expect(after.state.playing).toBe(false);
  });

  it('never runs a clock backwards on bad elapsed times', () => {
    let s = logic.update(createMusicBox(settings(3), 0), [press()], 0);
    for (const bad of [-5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const next = logic.update(s, [], bad);
      expect(next.phraseClockMs).toBe(s.phraseClockMs);
      s = next;
    }
  });

  it('asks for a click and the phrase notes only in the update that has them', () => {
    const before = createMusicBox(settings(3), 0);
    const after = logic.update(before, [press()], 0);
    const notesOf = (k: number) => phraseNotes(TWINKLE, k);
    const cues = soundCues(before, after, notesOf);
    expect(cues.click).toBe(true);
    expect(cues.phrase).toEqual(phraseNotes(TWINKLE, 0));
    const quiet = logic.update(after, [], 16);
    expect(soundCues(after, quiet, notesOf)).toEqual({ click: false, phrase: null });
    expect(soundCues(after, after, notesOf)).toEqual({ click: false, phrase: null });
  });
});

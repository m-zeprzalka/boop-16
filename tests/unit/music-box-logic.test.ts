import { describe, expect, it } from 'vitest';
import {
  FINALE_TAIL_MS,
  KEY_NOTCHES,
  createMusicBox,
  isDancing,
  keyNotch,
  logic,
  queuedPhrases,
  soundCues,
  type MusicBoxState,
} from '../../apps/music-box/logic';
import { BRAHMS, KOTKI, TWINKLE, melodyDurationMs, phraseDurationMs, phraseNotes } from '../../apps/music-box/melodies';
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
    expect(createMusicBox(settings(3), 7).melodyIndex).toBe(1);
  });

  it('changes the melody each time the cartridge is inserted (create rotates through all three)', () => {
    const seen = new Set([0, 1, 2].map(() => logic.create(settings(3)).melodyIndex));
    expect(seen.size).toBe(3);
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

  it('queues a press during a phrase and plays it right after, never losing it', () => {
    let s = logic.update(createMusicBox(settings(5), 0), [press()], 0);
    s = logic.update(s, [press(), press()], 500);
    expect(s.turns).toBe(3);
    expect(s.clicks).toBe(2);
    expect(queuedPhrases(s)).toBe(2);
    expect(s.phraseDue).toBeNull();
    const { state, cues } = run(s, phraseDurationMs(TWINKLE, 0) * 3);
    expect(cues).toEqual([
      { k: 1, finale: false },
      { k: 2, finale: false },
    ]);
    expect(queuedPhrases(state)).toBe(0);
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

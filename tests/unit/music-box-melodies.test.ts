import { describe, expect, it } from 'vitest';
import {
  BRAHMS,
  KOTKI,
  MELODIES,
  TWINKLE,
  melodyAt,
  melodyDurationMs,
  phraseAt,
  phraseDurationMs,
  phraseNotes,
} from '../../apps/music-box/melodies';

/** Pitches in Hz rounded, to compare a phrase with letter names. */
const C5 = 523;
const D5 = 587;
const E5 = 659;
const F5 = 698;
const G5 = 784;
const A5 = 880;
const B5 = 988;
const C6 = 1047;

function pitches(notes: readonly { readonly pitch: number }[]): number[] {
  return notes.map((n) => Math.round(n.pitch));
}

describe('music-box melodies (music-box 6)', () => {
  it('has the three traditional tunes in the order the cartridge rotates them', () => {
    expect(MELODIES.map((m) => m.id)).toEqual(['twinkle', 'brahms', 'kotki']);
    expect(melodyAt(0)).toBe(TWINKLE);
    expect(melodyAt(4)).toBe(BRAHMS);
    expect(melodyAt(-1)).toBe(KOTKI);
    expect(melodyAt(Number.NaN)).toBe(TWINKLE);
  });

  it('Twinkle opens with C C G G A A G and answers with F F E E D D C', () => {
    expect(pitches(TWINKLE.phrases[0]!)).toEqual([C5, C5, G5, G5, A5, A5, G5]);
    expect(pitches(TWINKLE.phrases[1]!)).toEqual([F5, F5, E5, E5, D5, D5, C5]);
  });

  it("Brahms' Lullaby opens with E E G, E E G and then E G C B A A G", () => {
    expect(pitches(BRAHMS.phrases[0]!)).toEqual([E5, E5, G5, E5, E5, G5]);
    expect(pitches(BRAHMS.phrases[1]!)).toEqual([E5, G5, C6, B5, A5, A5, G5]);
  });

  it('Aaa, kotki dwa is in A minor and ends on A', () => {
    const last = KOTKI.phrases[KOTKI.phrases.length - 1]!;
    expect(Math.round(last[last.length - 1]!.pitch)).toBe(A5);
    expect(pitches(KOTKI.phrases[0]!)).toEqual([E5, A5, C6, A5, B5, 831, E5]);
  });

  it('keeps every note in the music-box register with a positive length', () => {
    for (const melody of MELODIES) {
      for (const phrase of melody.phrases) {
        for (const note of phrase) {
          expect(note.pitch).toBeGreaterThanOrEqual(523);
          expect(note.pitch).toBeLessThanOrEqual(1319);
          expect(note.beats).toBeGreaterThan(0);
        }
      }
    }
  });

  it('makes every phrase about two bars: 2 to 3.5 s and at most 8 notes', () => {
    for (const melody of MELODIES) {
      melody.phrases.forEach((phrase, k) => {
        const ms = phraseDurationMs(melody, k);
        expect(ms, `${melody.id} ${k}`).toBeGreaterThanOrEqual(2000);
        expect(ms, `${melody.id} ${k}`).toBeLessThanOrEqual(3500);
        expect(phrase.length).toBeLessThanOrEqual(8);
      });
    }
  });

  it('loops the melody when the run is longer than it', () => {
    expect(phraseAt(KOTKI, 4)).toBe(KOTKI.phrases[0]);
    expect(phraseAt(TWINKLE, 13)).toBe(TWINKLE.phrases[1]);
    expect(phraseDurationMs(BRAHMS, 9)).toBe(phraseDurationMs(BRAHMS, 1));
  });

  it('turns a phrase into back-to-back notes whose sound lasts exactly the phrase', () => {
    for (const melody of MELODIES) {
      for (let k = 0; k < melody.phrases.length; k++) {
        const notes = phraseNotes(melody, k);
        let at = 0;
        for (const note of notes) {
          expect(note.startMs).toBeCloseTo(at, 6);
          at += note.durationMs;
        }
        expect(at).toBeCloseTo(phraseDurationMs(melody, k), 6);
      }
      expect(melodyDurationMs(melody)).toBeCloseTo(
        melody.phrases.reduce((sum, _p, k) => sum + phraseDurationMs(melody, k), 0),
        6,
      );
    }
  });
});

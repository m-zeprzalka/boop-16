import { describe, expect, it } from 'vitest';
import {
  BRAHMS,
  BRIDGE,
  FRERE,
  KOTEK,
  KOTKI,
  LAMB,
  MACDONALD,
  MELODIES,
  ROW,
  TWINKLE,
  melodyAt,
  melodyDurationMs,
  melodyIndexForSong,
  phraseAt,
  phraseDurationMs,
  phraseNotes,
} from '../../apps/music-box/melodies';
import { hasGlyphs } from '../../skeleton/src/console/art/font';
import { t } from '../../skeleton/src/i18n/i18n';
import { SONG_IDS } from '../../skeleton/src/settings/console-settings';

/** Pitches in Hz rounded, to compare a phrase with letter names. */
const C5 = 523;
const D5 = 587;
const E5 = 659;
const F5 = 698;
const G5 = 784;
const A5 = 880;
const B5 = 988;
const C6 = 1047;
const D6 = 1175;
const E6 = 1319;

function pitches(notes: readonly { readonly pitch: number }[]): number[] {
  return notes.map((n) => Math.round(n.pitch));
}

function beats(notes: readonly { readonly beats: number }[]): number[] {
  return notes.map((n) => n.beats);
}

/** Every note of a melody, phrase after phrase. */
function tune(melody: { readonly phrases: readonly (readonly { readonly pitch: number }[])[] }): number[] {
  return melody.phrases.flatMap((p) => pitches(p));
}

describe('music-box melodies (music-box 6, 11)', () => {
  it('has the nine traditional tunes of the console song list, in its order (the automatic rotation)', () => {
    expect(MELODIES.map((m) => m.id)).toEqual(SONG_IDS.filter((id) => id !== 'auto'));
    expect(MELODIES.map((m) => m.id)).toEqual([
      'twinkle',
      'brahms',
      'kotki',
      'frere',
      'lamb',
      'row',
      'kotek',
      'bridge',
      'macdonald',
    ]);
    expect(melodyAt(0)).toBe(TWINKLE);
    expect(melodyAt(MELODIES.length + 1)).toBe(BRAHMS);
    expect(melodyAt(-1)).toBe(MACDONALD);
    expect(melodyAt(Number.NaN)).toBe(TWINKLE);
  });

  it('finds the melody a song setting names; auto, a missing or an unknown song names none', () => {
    MELODIES.forEach((m, i) => expect(melodyIndexForSong(m.id)).toBe(i));
    expect(melodyIndexForSong('auto')).toBeNull();
    expect(melodyIndexForSong(undefined)).toBeNull();
    expect(melodyIndexForSong('nope')).toBeNull();
  });

  it("names every song as the therapist panel does, in the pixel font's characters", () => {
    for (const m of MELODIES) {
      expect(m.title.en).toBe(t(`song.${m.id}`, 'en'));
      expect(m.title.pl).toBe(t(`song.${m.id}`, 'pl'));
      expect(hasGlyphs(m.title.en), m.title.en).toBe(true);
      expect(hasGlyphs(m.title.pl), m.title.pl).toBe(true);
    }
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

  it('Frere Jacques (in G): G A B G twice, B C D twice, D E D C B G twice, G D G twice', () => {
    expect(tune(FRERE)).toEqual([
      ...[G5, A5, B5, G5, G5, A5, B5, G5],
      ...[B5, C6, D6, B5, C6, D6],
      ...[D6, E6, D6, C6, B5, G5],
      ...[D6, E6, D6, C6, B5, G5],
      ...[G5, D5, G5, G5, D5, G5],
    ]);
    // "Sonnez les matines": four quick notes, then two (the last held).
    expect(beats(FRERE.phrases[2]!)).toEqual([0.5, 0.5, 0.5, 0.5, 1, 2]);
  });

  it('Mary Had a Little Lamb (in F): A G F G A A A, G G G A C C, A G F G A A A A, G G A G F', () => {
    expect(tune(LAMB)).toEqual([
      ...[A5, G5, F5, G5, A5, A5, A5],
      ...[G5, G5, G5, A5, C6, C6],
      ...[A5, G5, F5, G5, A5, A5, A5, A5],
      ...[G5, G5, A5, G5, F5],
    ]);
  });

  it('Row, Row, Row Your Boat (in C, 6/8): C C C D E, E D E F G, the merrily bar C\' G E C, G F E D C', () => {
    expect(pitches(ROW.phrases[0]!)).toEqual([C5, C5, C5, D5, E5]);
    expect(beats(ROW.phrases[0]!)).toEqual([3, 3, 2, 1, 3]);
    expect(pitches(ROW.phrases[1]!)).toEqual([E5, D5, E5, F5, G5]);
    expect(pitches(ROW.phrases[2]!)).toEqual([C6, C6, C6, G5, E5, E5, E5, C5]);
    expect(pitches(ROW.phrases[3]!)).toEqual([G5, F5, E5, D5, C5]);
    // Every phrase is two bars of 6/8: twelve eighth notes.
    for (const p of ROW.phrases) expect(beats(p).reduce((a, b) => a + b, 0)).toBe(12);
  });

  it('Wlazl kotek na plotek (in C, 3/4): G E E | F D D | C E G | G E E | F D D | C E C', () => {
    expect(tune(KOTEK)).toEqual([G5, E5, E5, F5, D5, D5, C5, E5, G5, G5, E5, E5, F5, D5, D5, C5, E5, C5]);
  });

  it('London Bridge (in C): G A G F E F G, D E F E F G, G A G F E F G, D G E C', () => {
    expect(tune(BRIDGE)).toEqual([
      ...[G5, A5, G5, F5, E5, F5, G5],
      ...[D5, E5, F5, E5, F5, G5],
      ...[G5, A5, G5, F5, E5, F5, G5],
      ...[D5, G5, E5, C5],
    ]);
    expect(beats(BRIDGE.phrases[0]!)).toEqual([1.5, 0.5, 1, 1, 1, 1, 2]);
  });

  it('Old MacDonald (in G): G G G D E E D, B B A A G (and) D, G G G D E E D, B B A A G', () => {
    expect(tune(MACDONALD)).toEqual([
      ...[G5, G5, G5, D5, E5, E5, D5],
      ...[B5, B5, A5, A5, G5, D5],
      ...[G5, G5, G5, D5, E5, E5, D5],
      ...[B5, B5, A5, A5, G5],
    ]);
  });

  it('keeps every note in the music-box register with a positive length', () => {
    for (const melody of MELODIES) {
      expect(melody.phrases.length, melody.id).toBeGreaterThan(0);
      for (const phrase of melody.phrases) {
        expect(phrase.length, melody.id).toBeGreaterThan(0);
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

  it('plays any whole melody in its Finale within 21 s, so the ending stays bounded', () => {
    for (const melody of MELODIES) expect(melodyDurationMs(melody), melody.id).toBeLessThanOrEqual(21_000);
  });

  it('loops the melody when the run is longer than it', () => {
    expect(phraseAt(KOTKI, 4)).toBe(KOTKI.phrases[0]);
    expect(phraseAt(TWINKLE, 13)).toBe(TWINKLE.phrases[1]);
    expect(phraseAt(FRERE, 5)).toBe(FRERE.phrases[0]);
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

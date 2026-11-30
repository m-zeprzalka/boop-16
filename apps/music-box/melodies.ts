/**
 * MUSIC BOX melodies: three traditional public-domain tunes in our own simple
 * arrangement, stored as note data. Pure data and functions: no Phaser, no DOM,
 * no audio. The scene turns a phrase into `PhraseNote`s for the shared beep
 * player, which synthesizes a music-box pluck in Web Audio.
 *
 * Each melody is a list of phrases of about two bars. Pitches are in Hz, in the
 * high register of a music box (C5 to E6); lengths are in beats of the
 * melody's own tempo. The arrangements (register, rhythm, tempo, the final
 * cadence of "Aaa, kotki dwa") are ours.
 *
 * - Twinkle Twinkle Little Star: the traditional tune (18th-century French
 *   melody), 6 phrases in C major.
 * - Brahms' Lullaby: Johannes Brahms, Wiegenlied Op. 49 No. 4 (1868), 8 phrases
 *   in C major, 3/4.
 * - Aaa, kotki dwa: a traditional Polish lullaby, 4 phrases in A minor.
 *
 * _Requirements: music-box 6.1, 6.2, 6.3, 6.4, 6.5_
 */
import type { PhraseNote } from '../../skeleton/src/index';

/** One note of a melody: a pitch in Hz and a length in beats. */
export interface MelodyNote {
  readonly pitch: number;
  readonly beats: number;
}

export interface Melody {
  readonly id: 'twinkle' | 'brahms' | 'kotki';
  readonly title: { readonly en: string; readonly pl: string };
  /** One beat in ms. */
  readonly beatMs: number;
  /** About two bars each; played one per repetition, looping when the target is longer. */
  readonly phrases: readonly (readonly MelodyNote[])[];
}

/** Equal-tempered pitches (A4 = 440 Hz) of the notes the arrangements use. */
const HZ = {
  C5: 523.25,
  D5: 587.33,
  E5: 659.26,
  F5: 698.46,
  G5: 783.99,
  Gs5: 830.61,
  A5: 880,
  B5: 987.77,
  C6: 1046.5,
  D6: 1174.66,
  E6: 1318.51,
} as const;

type NoteName = keyof typeof HZ;

/** A phrase from [note, beats] pairs. */
function phrase(...notes: ReadonlyArray<readonly [NoteName, number]>): readonly MelodyNote[] {
  return Object.freeze(notes.map(([name, beats]) => Object.freeze({ pitch: HZ[name], beats })));
}

/** Six quarter notes and a half note: the shape of every Twinkle and Kotki phrase. */
function sevenNotes(a: NoteName, b: NoteName, c: NoteName, d: NoteName, e: NoteName, f: NoteName, g: NoteName) {
  return phrase([a, 1], [b, 1], [c, 1], [d, 1], [e, 1], [f, 1], [g, 2]);
}

export const TWINKLE: Melody = Object.freeze({
  id: 'twinkle',
  title: Object.freeze({ en: 'Twinkle Twinkle Little Star', pl: 'Twinkle Twinkle Little Star' }),
  beatMs: 340,
  phrases: Object.freeze([
    sevenNotes('C5', 'C5', 'G5', 'G5', 'A5', 'A5', 'G5'),
    sevenNotes('F5', 'F5', 'E5', 'E5', 'D5', 'D5', 'C5'),
    sevenNotes('G5', 'G5', 'F5', 'F5', 'E5', 'E5', 'D5'),
    sevenNotes('G5', 'G5', 'F5', 'F5', 'E5', 'E5', 'D5'),
    sevenNotes('C5', 'C5', 'G5', 'G5', 'A5', 'A5', 'G5'),
    sevenNotes('F5', 'F5', 'E5', 'E5', 'D5', 'D5', 'C5'),
  ]),
});

export const BRAHMS: Melody = Object.freeze({
  id: 'brahms',
  title: Object.freeze({ en: "Brahms' Lullaby", pl: 'Kołysanka Brahmsa' }),
  beatMs: 420,
  phrases: Object.freeze([
    phrase(['E5', 0.5], ['E5', 0.5], ['G5', 2], ['E5', 0.5], ['E5', 0.5], ['G5', 2]),
    phrase(['E5', 0.5], ['G5', 0.5], ['C6', 1.5], ['B5', 0.5], ['A5', 0.5], ['A5', 0.5], ['G5', 2]),
    phrase(['D5', 0.5], ['E5', 0.5], ['F5', 2], ['D5', 0.5], ['D5', 0.5], ['E5', 0.5], ['F5', 1.5]),
    phrase(['D5', 0.5], ['F5', 0.5], ['B5', 1.5], ['A5', 0.5], ['G5', 0.5], ['B5', 0.5], ['C6', 2]),
    phrase(['C5', 0.5], ['C5', 0.5], ['C6', 2], ['A5', 0.5], ['F5', 0.5], ['G5', 2]),
    phrase(['E5', 0.5], ['C5', 0.5], ['F5', 1.5], ['G5', 0.5], ['A5', 1], ['G5', 2]),
    phrase(['C5', 0.5], ['C5', 0.5], ['C6', 2], ['A5', 0.5], ['F5', 0.5], ['G5', 2]),
    phrase(['E5', 0.5], ['C5', 0.5], ['F5', 1.5], ['E5', 0.5], ['D5', 1], ['C5', 2]),
  ]),
});

export const KOTKI: Melody = Object.freeze({
  id: 'kotki',
  title: Object.freeze({ en: 'Aaa, kotki dwa', pl: 'Aaa, kotki dwa' }),
  beatMs: 360,
  phrases: Object.freeze([
    sevenNotes('E5', 'A5', 'C6', 'A5', 'B5', 'Gs5', 'E5'),
    sevenNotes('G5', 'C6', 'A5', 'A5', 'G5', 'C6', 'A5'),
    sevenNotes('G5', 'C6', 'E6', 'C6', 'D6', 'B5', 'G5'),
    sevenNotes('E5', 'A5', 'C6', 'A5', 'B5', 'Gs5', 'A5'),
  ]),
});

/** The three melodies, in the order the cartridge rotates through them. */
export const MELODIES: readonly Melody[] = Object.freeze([TWINKLE, BRAHMS, KOTKI]);

/** Whole-number index into MELODIES (non-finite gives 0; any integer wraps). */
export function melodyAt(index: number): Melody {
  const i = Number.isFinite(index) ? Math.trunc(index) : 0;
  return MELODIES[((i % MELODIES.length) + MELODIES.length) % MELODIES.length]!;
}

/** The phrase played for run phrase `k` (0-based): the melody loops when the target is longer. */
export function phraseAt(melody: Melody, k: number): readonly MelodyNote[] {
  const n = melody.phrases.length;
  const i = Number.isFinite(k) ? Math.trunc(k) : 0;
  return melody.phrases[((i % n) + n) % n]!;
}

/** The length of a phrase in ms: its beats at the melody's tempo. */
export function phraseDurationMs(melody: Melody, k: number): number {
  return phraseAt(melody, k).reduce((sum, note) => sum + note.beats * melody.beatMs, 0);
}

/** The length of the whole melody in ms (the Finale plays it once). */
export function melodyDurationMs(melody: Melody): number {
  return melody.phrases.reduce((sum, _p, k) => sum + phraseDurationMs(melody, k), 0);
}

/**
 * The notes of run phrase `k` for `BeepPlayer.playPhrase`: each note starts on
 * its beat and rings for its whole length (the pluck decays inside it), as a
 * triangle tone. The reported sound interval is exactly the phrase length.
 */
export function phraseNotes(melody: Melody, k: number): readonly PhraseNote[] {
  let at = 0;
  const notes: PhraseNote[] = [];
  for (const note of phraseAt(melody, k)) {
    const durationMs = note.beats * melody.beatMs;
    notes.push({ frequency: note.pitch, startMs: at, durationMs, type: 'triangle' });
    at += durationMs;
  }
  return Object.freeze(notes);
}

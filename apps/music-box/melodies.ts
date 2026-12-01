/**
 * MUSIC BOX melodies: nine traditional public-domain tunes in our own simple
 * arrangement, stored as note data. Pure data and functions: no Phaser, no DOM,
 * no audio. The scene turns a phrase into `PhraseNote`s for the shared beep
 * player, which synthesizes a music-box pluck in Web Audio.
 *
 * Each melody is a list of phrases of about two bars (2 to 3.5 s, at most 8
 * notes), split where the words breathe. Pitches are in Hz, in the high
 * register of a music box (C5 to E6); lengths are in beats of the melody's own
 * tempo. The arrangements (key, register, tempo, the held last note of a short
 * phrase, the simplified "merrily" bar of Row Your Boat) are ours.
 *
 * - Twinkle Twinkle Little Star: the traditional tune (18th-century French
 *   melody "Ah ! vous dirai-je, maman"), 6 phrases in C major.
 * - Brahms' Lullaby: Johannes Brahms, Wiegenlied Op. 49 No. 4 (1868), 8 phrases
 *   in C major, 3/4.
 * - Aaa, kotki dwa: a traditional Polish lullaby, 4 phrases in A minor.
 * - Frere Jacques (Panie Janie): a traditional French round (18th century),
 *   5 phrases in G major; the "sonnez les matines" phrases hold their last note.
 * - Mary Had a Little Lamb: the traditional American tune (19th century),
 *   4 phrases in F major.
 * - Row, Row, Row Your Boat: the traditional tune (19th century), 4 phrases in
 *   C major, 6/8 (a beat here is an eighth note).
 * - Wlazl kotek na plotek: a traditional Polish children's song (first printed
 *   by Moniuszko, 1849), 4 phrases in C major, 3/4: G E E | F D D | C E G |
 *   G E E | F D D | C E C, each half split where the words breathe.
 * - London Bridge Is Falling Down: the traditional English tune, 4 phrases in
 *   C major.
 * - Old MacDonald Had a Farm: the traditional tune (the verse, E-I-E-I-O), 4
 *   phrases in G major.
 *
 * _Requirements: music-box 6.1, 6.2, 6.3, 6.4, 6.5, 11.1-11.4_
 */
import { t, type PhraseNote } from '../../skeleton/src/index';

/** One note of a melody: a pitch in Hz and a length in beats. */
export interface MelodyNote {
  readonly pitch: number;
  readonly beats: number;
}

/** The song ids of the melodies (the console's `song` setting, without 'auto'). */
export type MelodyId = 'twinkle' | 'brahms' | 'kotki' | 'frere' | 'lamb' | 'row' | 'kotek' | 'bridge' | 'macdonald';

export interface Melody {
  readonly id: MelodyId;
  /** The song's name as the therapist panel shows it (the `song.<id>` string). */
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

/** The song's name in both languages, from the strings the therapist panel shows. */
function songTitle(id: MelodyId): Melody['title'] {
  return Object.freeze({ en: t(`song.${id}`, 'en'), pl: t(`song.${id}`, 'pl') });
}

export const TWINKLE: Melody = Object.freeze({
  id: 'twinkle',
  title: songTitle('twinkle'),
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
  title: songTitle('brahms'),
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
  title: songTitle('kotki'),
  beatMs: 360,
  phrases: Object.freeze([
    sevenNotes('E5', 'A5', 'C6', 'A5', 'B5', 'Gs5', 'E5'),
    sevenNotes('G5', 'C6', 'A5', 'A5', 'G5', 'C6', 'A5'),
    sevenNotes('G5', 'C6', 'E6', 'C6', 'D6', 'B5', 'G5'),
    sevenNotes('E5', 'A5', 'C6', 'A5', 'B5', 'Gs5', 'A5'),
  ]),
});

/** Frere Jacques in G: G A B G twice, B C D twice, D E D C B G twice (held G), G D G twice. */
export const FRERE: Melody = Object.freeze({
  id: 'frere',
  title: songTitle('frere'),
  beatMs: 420,
  phrases: Object.freeze([
    phrase(['G5', 1], ['A5', 1], ['B5', 1], ['G5', 1], ['G5', 1], ['A5', 1], ['B5', 1], ['G5', 1]),
    phrase(['B5', 1], ['C6', 1], ['D6', 2], ['B5', 1], ['C6', 1], ['D6', 2]),
    phrase(['D6', 0.5], ['E6', 0.5], ['D6', 0.5], ['C6', 0.5], ['B5', 1], ['G5', 2]),
    phrase(['D6', 0.5], ['E6', 0.5], ['D6', 0.5], ['C6', 0.5], ['B5', 1], ['G5', 2]),
    phrase(['G5', 1], ['D5', 1], ['G5', 2], ['G5', 1], ['D5', 1], ['G5', 2]),
  ]),
});

/** Mary Had a Little Lamb in F: A G F G A A A, G G G A C C, A G F G A A A A, G G A G F. */
export const LAMB: Melody = Object.freeze({
  id: 'lamb',
  title: songTitle('lamb'),
  beatMs: 380,
  phrases: Object.freeze([
    phrase(['A5', 1], ['G5', 1], ['F5', 1], ['G5', 1], ['A5', 1], ['A5', 1], ['A5', 2]),
    phrase(['G5', 1], ['G5', 1], ['G5', 2], ['A5', 1], ['C6', 1], ['C6', 2]),
    phrase(['A5', 1], ['G5', 1], ['F5', 1], ['G5', 1], ['A5', 1], ['A5', 1], ['A5', 1], ['A5', 1]),
    phrase(['G5', 1], ['G5', 1], ['A5', 1], ['G5', 1], ['F5', 4]),
  ]),
});

/**
 * Row, Row, Row Your Boat in C, 6/8, one beat an eighth note: C. C. | C D E. |
 * E D E F | G. | the "merrily" bar (C' C' C' G, E E E C: two of its four
 * triplets held, so the phrase keeps at most 8 notes) | G F E D | C.
 */
export const ROW: Melody = Object.freeze({
  id: 'row',
  title: songTitle('row'),
  beatMs: 240,
  phrases: Object.freeze([
    phrase(['C5', 3], ['C5', 3], ['C5', 2], ['D5', 1], ['E5', 3]),
    phrase(['E5', 2], ['D5', 1], ['E5', 2], ['F5', 1], ['G5', 6]),
    phrase(['C6', 1], ['C6', 1], ['C6', 1], ['G5', 3], ['E5', 1], ['E5', 1], ['E5', 1], ['C5', 3]),
    phrase(['G5', 2], ['F5', 1], ['E5', 2], ['D5', 1], ['C5', 6]),
  ]),
});

/** Wlazl kotek na plotek in C, 3/4: G E E F D D | C E G, G E E F D D | C E C (each half's end held). */
export const KOTEK: Melody = Object.freeze({
  id: 'kotek',
  title: songTitle('kotek'),
  beatMs: 420,
  phrases: Object.freeze([
    phrase(['G5', 1], ['E5', 1], ['E5', 1], ['F5', 1], ['D5', 1], ['D5', 1]),
    phrase(['C5', 1], ['E5', 1], ['G5', 3]),
    phrase(['G5', 1], ['E5', 1], ['E5', 1], ['F5', 1], ['D5', 1], ['D5', 1]),
    phrase(['C5', 1], ['E5', 1], ['C5', 3]),
  ]),
});

/** London Bridge in C: G A G F E F G, D E F E F G, G A G F E F G, D G E C ("my fair lady"). */
export const BRIDGE: Melody = Object.freeze({
  id: 'bridge',
  title: songTitle('bridge'),
  beatMs: 360,
  phrases: Object.freeze([
    phrase(['G5', 1.5], ['A5', 0.5], ['G5', 1], ['F5', 1], ['E5', 1], ['F5', 1], ['G5', 2]),
    phrase(['D5', 1], ['E5', 1], ['F5', 2], ['E5', 1], ['F5', 1], ['G5', 2]),
    phrase(['G5', 1.5], ['A5', 0.5], ['G5', 1], ['F5', 1], ['E5', 1], ['F5', 1], ['G5', 2]),
    phrase(['D5', 2], ['G5', 2], ['E5', 1], ['C5', 3]),
  ]),
});

/** Old MacDonald in G: G G G D E E D, B B A A G (and on his farm: D), G G G D E E D, B B A A G. */
export const MACDONALD: Melody = Object.freeze({
  id: 'macdonald',
  title: songTitle('macdonald'),
  beatMs: 340,
  phrases: Object.freeze([
    phrase(['G5', 1], ['G5', 1], ['G5', 1], ['D5', 1], ['E5', 1], ['E5', 1], ['D5', 2]),
    phrase(['B5', 1], ['B5', 1], ['A5', 1], ['A5', 1], ['G5', 3], ['D5', 1]),
    phrase(['G5', 1], ['G5', 1], ['G5', 1], ['D5', 1], ['E5', 1], ['E5', 1], ['D5', 2]),
    phrase(['B5', 1], ['B5', 1], ['A5', 1], ['A5', 1], ['G5', 4]),
  ]),
});

/** The nine melodies, in the order of the console's song list and of the automatic rotation. */
export const MELODIES: readonly Melody[] = Object.freeze([
  TWINKLE,
  BRAHMS,
  KOTKI,
  FRERE,
  LAMB,
  ROW,
  KOTEK,
  BRIDGE,
  MACDONALD,
]);

/** Whole-number index into MELODIES (non-finite gives 0; any integer wraps). */
export function melodyAt(index: number): Melody {
  const i = Number.isFinite(index) ? Math.trunc(index) : 0;
  return MELODIES[((i % MELODIES.length) + MELODIES.length) % MELODIES.length]!;
}

/** The index of the melody a song setting names, or null for 'auto', a missing or an unknown song. */
export function melodyIndexForSong(song: string | undefined): number | null {
  const i = MELODIES.findIndex((m) => m.id === song);
  return i < 0 ? null : i;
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
 * sine tone: round, never sharp (the player adds its soft octave partial, so
 * it still sounds like a music box). The reported sound interval is exactly
 * the phrase length.
 */
export function phraseNotes(melody: Melody, k: number): readonly PhraseNote[] {
  let at = 0;
  const notes: PhraseNote[] = [];
  for (const note of phraseAt(melody, k)) {
    const durationMs = note.beats * melody.beatMs;
    notes.push({ frequency: note.pitch, startMs: at, durationMs, type: 'sine' });
    at += durationMs;
  }
  return Object.freeze(notes);
}

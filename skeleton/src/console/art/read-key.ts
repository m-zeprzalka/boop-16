/**
 * The read-aloud key's symbol, drawn on the art grid: a speaker with two sound waves
 * (read the instructions aloud), or the speaker with a small cross (no voice on this
 * device, or the sound is off). Pure: no Phaser, no DOM. `#` is a pixel of the symbol's
 * one colour (ink on the lavender or gold cap; white in high contrast), `.` the cap.
 */

/** A one-colour symbol: rows of `#` (the symbol) and `.` (the key cap). */
export type KeyGlyph = readonly string[];

/** A speaker with two sound waves, 11 x 9. */
export const SPEAKER_GLYPH: KeyGlyph = Object.freeze([
  '....#......',
  '...##....#.',
  '#####..#..#',
  '#####...#.#',
  '#####...#.#',
  '#####...#.#',
  '#####..#..#',
  '...##....#.',
  '....#......',
]);

/** The speaker with a small cross: reading aloud is not available. 11 x 9. */
export const SPEAKER_OFF_GLYPH: KeyGlyph = Object.freeze([
  '....#......',
  '...##......',
  '#####.#...#',
  '#####..#.#.',
  '#####...#..',
  '#####..#.#.',
  '#####.#...#',
  '...##......',
  '....#......',
]);

/** The glyph's width and height at 1x. */
export function glyphSize(glyph: KeyGlyph): { readonly w: number; readonly h: number } {
  return { w: Math.max(0, ...glyph.map((row) => row.length)), h: glyph.length };
}

/**
 * The whole-number scale of `glyph` on a key face `faceW` x `faceH` art px: the largest that
 * leaves at least 3 px of cap at the sides and 2 at the top and bottom, never under 1.
 */
export function glyphScale(glyph: KeyGlyph, faceW: number, faceH: number): number {
  const { w, h } = glyphSize(glyph);
  if (w === 0 || h === 0) return 1;
  return Math.max(1, Math.min(Math.floor((faceW - 6) / w), Math.floor((faceH - 4) / h)));
}

/**
 * Olinek Pixel: our own proportional pixel font, drawn in code. Pure data and
 * functions: no Phaser, no DOM, so it is unit- and property-testable, and the
 * build turns the same pixels into the TrueType files the DOM uses
 * (`skeleton/font/`).
 *
 * ## Metrics (font px)
 * Every glyph is `CELL_H` = 12 rows tall and as wide as its drawing; glyphs sit
 * `TRACKING` = 1 blank px apart (no kerning). Rows from the top:
 *   0-1   the acute or the dot over a capital (Ć Ń Ó Ś Ź Ż)
 *   2     the top of the ascenders (b d f h k l), one px above the capitals
 *   3-9   the capitals and the digits (cap height 7)
 *   2-3   the acute or the dot over a lowercase letter, row 4 left clear
 *   5-9   the lowercase body (x-height 5); the baseline is under row 9
 *   10-11 the descenders (g j p q y), the comma's tail and the ogonek (ą ę Ą Ę)
 * The nominal size (the em, what "16 CSS px" measures) is `EM` = 10 font px:
 * the ascent, from the baseline to the top of a capital's accent. The cap
 * height is 0.7 em, as in a typical text face.
 *
 * ## Two cuts
 * `regular` (1-px strokes) for body text, `bold` (2-px stems, 1 px wider) for
 * headings, buttons, titles and the big letters. The bold cut is the regular
 * drawing emboldened by one px to the right, with hand-drawn glyphs where that
 * would close a counter (`BOLD_DRAWN`).
 *
 * ## Coverage
 * Printable ASCII, the Polish letters `ą ć ę ł ń ó ś ź ż` and `Ą Ć Ę Ł Ń Ó Ś
 * Ź Ż`, and `° – — … „ ” “ ‘ ’ → ← • · ×` and the no-break space. The
 * font-coverage property test checks every EN and PL string, manifest and song
 * name against it.
 *
 * Letterforms: rounded, open counters, one stroke weight per cut; `I` (serifs),
 * `l` (a foot) and `1` (a flag and a base) differ, and so do `O` (round, six
 * wide) and `0` (a narrow oval, five wide: no dot or slash, so "0.5" never
 * reads as "8.5" in the bold cut).
 */

import type { PaletteToken } from './palette';

/** The two cuts of the family. */
export type FontCut = 'regular' | 'bold';

/** The family name, the same in the canvas and in the DOM (`@font-face`). */
export const FONT_FAMILY = 'Olinek Pixel';

/** Rows of every glyph: ascent 10 + descent 2. */
export const CELL_H = 12;
/** Rows above the baseline (the top of a capital's accent to the baseline). */
export const ASCENT = 10;
/** Rows below the baseline (descenders, the ogonek). */
export const DESCENT = 2;
/** The nominal size in font px (the em). A font scale `s` at `c` CSS px per art px is `EM * s * c` CSS px. */
export const EM = 10;
/** Height of capitals and digits. */
export const CAP_HEIGHT = 7;
/** Height of the lowercase body. */
export const X_HEIGHT = 5;
/** First row of the capitals (the cap line), from the top of the cell. */
export const CAP_TOP = ASCENT - CAP_HEIGHT;
/** First row of the lowercase body (the x line), from the top of the cell. */
export const X_TOP = ASCENT - X_HEIGHT;
/** Blank font px between two glyphs. */
export const TRACKING = 1;

/**
 * Kept for older call sites: the cell height of one line of text, in font px.
 * A line of text at font scale `s` is `GLYPH_H * s` art px tall.
 */
export const GLYPH_H = CELL_H;

/** Metrics as one object (the TrueType encoder and the type scale read it). */
export const FONT_METRICS = Object.freeze({
  cellH: CELL_H,
  ascent: ASCENT,
  descent: DESCENT,
  em: EM,
  capHeight: CAP_HEIGHT,
  xHeight: X_HEIGHT,
  capTop: CAP_TOP,
  xTop: X_TOP,
  tracking: TRACKING,
});

/** One glyph: `CELL_H` rows of `#` (ink) and `.` (clear), all `width` long. */
export interface Glyph {
  readonly rows: readonly string[];
  readonly width: number;
  /** Width plus `TRACKING`: where the next glyph starts. */
  readonly advance: number;
}

// ---------------------------------------------------------------------------
// Drawing helpers (module-private)

/** A glyph from its drawn rows, the first at cell row `top`; the rest of the cell is clear. */
function g(top: number, drawn: readonly string[]): readonly string[] {
  const width = drawn.reduce((w, row) => Math.max(w, row.length), 0);
  const blank = '.'.repeat(width);
  const rows: string[] = [];
  for (let y = 0; y < CELL_H; y++) {
    const row = drawn[y - top];
    rows.push(row === undefined ? blank : row.padEnd(width, '.'));
  }
  return rows;
}

/** A blank glyph `width` px wide (the space). */
function blankGlyph(width: number): readonly string[] {
  return Array.from({ length: CELL_H }, () => '.'.repeat(width));
}

/** The rows with extra ink at `[x, y]` (marks: accents, the ogonek, the stroke of Ł). */
function plus(rows: readonly string[], pixels: ReadonlyArray<readonly [number, number]>): readonly string[] {
  const grid = rows.map((row) => [...row]);
  for (const [x, y] of pixels) {
    const line = grid[y];
    if (line !== undefined && x >= 0 && x < line.length) line[x] = '#';
  }
  return grid.map((line) => line.join(''));
}

/** A rising acute over the lowercase body: its foot at column `x`. */
const acute = (rows: readonly string[], x: number): readonly string[] => plus(rows, [[x + 1, 2], [x, 3]]);
/** A rising acute over a capital: its foot at column `x`. */
const acuteCap = (rows: readonly string[], x: number): readonly string[] => plus(rows, [[x + 1, 0], [x, 1]]);
/** A dot over the lowercase body. */
const dot = (rows: readonly string[], x: number): readonly string[] => plus(rows, [[x, 3]]);
/** A dot over a capital. */
const dotCap = (rows: readonly string[], x: number): readonly string[] => plus(rows, [[x, 1]]);
/** The ogonek hung from column `x` of the bottom row: it bows left, its tail turns right. */
const ogonek = (rows: readonly string[], x: number): readonly string[] => plus(rows, [[x - 1, 10], [x, 11]]);

/** The rows mirrored left to right (brackets, arrows). */
function mirror(rows: readonly string[]): readonly string[] {
  return rows.map((row) => [...row].reverse().join(''));
}

// ---------------------------------------------------------------------------
// The regular cut

const A = g(3, ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#']);
const C = g(3, ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.']);
const E = g(3, ['####', '#...', '#...', '###.', '#...', '#...', '####']);
const N = g(3, ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#']);
const O = g(3, ['.####.', '#....#', '#....#', '#....#', '#....#', '#....#', '.####.']);
const S = g(3, ['.###.', '#...#', '#....', '.###.', '....#', '#...#', '.###.']);
const Z = g(3, ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####']);
const a = g(5, ['.###.', '....#', '.####', '#...#', '.####']);
const c = g(5, ['.###', '#...', '#...', '#...', '.###']);
const e = g(5, ['.###.', '#...#', '#####', '#....', '.###.']);
const n = g(5, ['####.', '#...#', '#...#', '#...#', '#...#']);
const o = g(5, ['.###.', '#...#', '#...#', '#...#', '.###.']);
const s = g(5, ['.###', '#...', '.##.', '...#', '###.']);
const z = g(5, ['#####', '...#.', '..#..', '.#...', '#####']);
const paren = g(2, ['..#', '.#.', '#..', '#..', '#..', '#..', '#..', '.#.', '..#']);
const bracket = g(2, ['##', '#.', '#.', '#.', '#.', '#.', '#.', '#.', '##']);
const brace = g(2, ['..#', '.#.', '.#.', '.#.', '#..', '.#.', '.#.', '.#.', '..#']);
const slash = g(2, ['...#', '...#', '..#.', '..#.', '.#..', '.#..', '#...', '#...']);
const less = g(5, ['..#', '.#.', '#..', '.#.', '..#']);
const arrowRight = g(5, ['...#..', '....#.', '######', '....#.', '...#..']);

const REGULAR: Readonly<Record<string, readonly string[]>> = {
  ' ': blankGlyph(2),
  ' ': blankGlyph(2),

  // Digits: cap height, proportional.
  '0': g(3, ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.']),
  '1': g(3, ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###']),
  '2': g(3, ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####']),
  '3': g(3, ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.']),
  '4': g(3, ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.']),
  '5': g(3, ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.']),
  '6': g(3, ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.']),
  '7': g(3, ['#####', '....#', '...#.', '...#.', '..#..', '..#..', '..#..']),
  '8': g(3, ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.']),
  '9': g(3, ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..']),

  // Capitals.
  A,
  B: g(3, ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.']),
  C,
  D: g(3, ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.']),
  E,
  F: g(3, ['####', '#...', '#...', '###.', '#...', '#...', '#...']),
  G: g(3, ['.###.', '#...#', '#....', '#..##', '#...#', '#...#', '.###.']),
  H: g(3, ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#']),
  I: g(3, ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###']),
  J: g(3, ['...#', '...#', '...#', '...#', '...#', '#..#', '.##.']),
  K: g(3, ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#']),
  L: g(3, ['#...', '#...', '#...', '#...', '#...', '#...', '####']),
  M: g(3, ['#....#', '##..##', '#.##.#', '#....#', '#....#', '#....#', '#....#']),
  N,
  O,
  P: g(3, ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....']),
  Q: g(3, ['.####.', '#....#', '#....#', '#....#', '#....#', '#..#.#', '.####.', '....##']),
  R: g(3, ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#']),
  S,
  T: g(3, ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..']),
  U: g(3, ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.']),
  V: g(3, ['#...#', '#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..']),
  W: g(3, ['#....#', '#....#', '#....#', '#....#', '#.##.#', '##..##', '#....#']),
  X: g(3, ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#']),
  Y: g(3, ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..']),
  Z,

  // Lowercase.
  a,
  b: g(2, ['#....', '#....', '#....', '####.', '#...#', '#...#', '#...#', '####.']),
  c,
  d: g(2, ['....#', '....#', '....#', '.####', '#...#', '#...#', '#...#', '.####']),
  e,
  f: g(2, ['..##', '.#..', '.#..', '###.', '.#..', '.#..', '.#..', '.#..']),
  g: g(5, ['.####', '#...#', '#...#', '#...#', '.####', '....#', '.###.']),
  h: g(2, ['#....', '#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#']),
  i: g(3, ['#', '.', '#', '#', '#', '#', '#']),
  j: g(3, ['..#', '...', '..#', '..#', '..#', '..#', '..#', '..#', '##.']),
  k: g(2, ['#...', '#...', '#...', '#..#', '#.#.', '##..', '#.#.', '#..#']),
  l: g(2, ['#.', '#.', '#.', '#.', '#.', '#.', '#.', '.#']),
  m: g(5, ['###.##.', '#..#..#', '#..#..#', '#..#..#', '#..#..#']),
  n,
  o,
  p: g(5, ['####.', '#...#', '#...#', '#...#', '####.', '#....', '#....']),
  q: g(5, ['.####', '#...#', '#...#', '#...#', '.####', '....#', '....#']),
  r: g(5, ['#.##', '##..', '#...', '#...', '#...']),
  s,
  t: g(3, ['.#.', '.#.', '###', '.#.', '.#.', '.#.', '..#']),
  u: g(5, ['#...#', '#...#', '#...#', '#...#', '.####']),
  v: g(5, ['#...#', '#...#', '#...#', '.#.#.', '..#..']),
  w: g(5, ['#.....#', '#.....#', '#..#..#', '#..#..#', '.##.##.']),
  x: g(5, ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']),
  y: g(5, ['#...#', '#...#', '#...#', '#...#', '.####', '....#', '.###.']),
  z,

  // Polish.
  ą: ogonek(a, 4),
  ć: acute(c, 1),
  ę: ogonek(e, 3),
  ł: g(2, ['.#.', '.#.', '.#.', '.##', '##.', '.#.', '.#.', '..#']),
  ń: acute(n, 2),
  ó: acute(o, 2),
  ś: acute(s, 1),
  ź: acute(z, 2),
  ż: dot(z, 2),
  Ą: ogonek(A, 4),
  Ć: acuteCap(C, 2),
  Ę: ogonek(E, 3),
  Ł: g(3, ['.#...', '.#...', '.#.#.', '.##..', '##...', '.#...', '.####']),
  Ń: acuteCap(N, 2),
  Ó: acuteCap(O, 2),
  Ś: acuteCap(S, 2),
  Ź: acuteCap(Z, 2),
  Ż: dotCap(Z, 2),

  // Punctuation and symbols.
  '!': g(3, ['#', '#', '#', '#', '#', '.', '#']),
  '"': g(3, ['#.#', '#.#']),
  '#': g(4, ['.#.#.', '#####', '.#.#.', '#####', '.#.#.']),
  $: g(2, ['..#..', '.####', '#.#..', '#.#..', '.###.', '..#.#', '..#.#', '####.', '..#..']),
  '%': g(3, ['##...', '##..#', '...#.', '..#..', '.#...', '#..##', '...##']),
  '&': g(3, ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#']),
  "'": g(3, ['#', '#']),
  '(': paren,
  ')': mirror(paren),
  '*': g(3, ['..#..', '#.#.#', '.###.', '#.#.#', '..#..']),
  '+': g(5, ['..#..', '..#..', '#####', '..#..', '..#..']),
  ',': g(9, ['.#', '#.']),
  '-': g(7, ['###']),
  '.': g(9, ['#']),
  '/': slash,
  ':': g(6, ['#', '.', '.', '#']),
  ';': g(6, ['.#', '..', '..', '.#', '#.']),
  '<': less,
  '=': g(6, ['####', '....', '####']),
  '>': mirror(less),
  '?': g(3, ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..']),
  '@': g(3, ['.####.', '#....#', '#.##.#', '#.#.##', '#..##.', '#.....', '.####.']),
  '[': bracket,
  '\\': mirror(slash),
  ']': mirror(bracket),
  '^': g(3, ['.#.', '#.#']),
  _: g(11, ['#####']),
  '`': g(2, ['#.', '.#']),
  '{': brace,
  '|': g(2, ['#', '#', '#', '#', '#', '#', '#', '#', '#']),
  '}': mirror(brace),
  '~': g(6, ['.##.#', '#.##.']),
  '°': g(3, ['.#.', '#.#', '.#.']),
  '–': g(7, ['#####']),
  '—': g(7, ['#########']),
  '…': g(9, ['#.#.#']),
  '„': g(9, ['.#.#', '#.#.']),
  '”': g(3, ['.#.#', '#.#.']),
  '“': g(3, ['.#.#', '#.#.'].map((row) => [...row].reverse().join('')).reverse()),
  '‘': g(3, ['#.', '.#'].reverse()),
  '’': g(3, ['.#', '#.']),
  '→': arrowRight,
  '←': mirror(arrowRight),
  '•': g(6, ['.#.', '###', '.#.']),
  '·': g(7, ['#']),
  '×': g(6, ['#.#', '.#.', '#.#']),
};

// ---------------------------------------------------------------------------
// The bold cut

/** The regular drawing emboldened by one px to the right: every stem two px wide. */
function embolden(rows: readonly string[]): readonly string[] {
  return rows.map((row) => {
    let out = '';
    for (let x = 0; x <= row.length; x++) out += row[x] === '#' || row[x - 1] === '#' ? '#' : '.';
    return out;
  });
}

/** Bold glyphs drawn by hand where emboldening would close a counter. */
const BOLD_DRAWN: Readonly<Record<string, readonly string[]>> = {
  M: g(3, ['##...##', '###.###', '##.#.##', '##...##', '##...##', '##...##', '##...##']),
  N: g(3, ['##...##', '###..##', '####.##', '##.####', '##..###', '##...##', '##...##']),
  W: g(3, ['##...##', '##...##', '##...##', '##...##', '##.#.##', '###.###', '##...##']),
  m: g(5, ['#########.', '##..##..##', '##..##..##', '##..##..##', '##..##..##']),
  w: g(5, ['##......##', '##......##', '##..##..##', '##..##..##', '.###..###.']),
  '%': g(3, ['###...', '###..#', '....##', '...##.', '..##..', '.##.##', '##..##']),
  '"': g(3, ['##.##', '##.##']),
  '„': g(9, ['.##.##', '##.##.']),
  '”': g(3, ['.##.##', '##.##.']),
  '“': g(3, ['.##.##', '##.##.'].map((row) => [...row].reverse().join('')).reverse()),
  '×': g(6, ['##.##', '.###.', '##.##']),
  '#': g(4, ['.##.##.', '#######', '.##.##.', '#######', '.##.##.']),
  '…': g(9, ['##.##.##']),
  ' ': blankGlyph(3),
  ' ': blankGlyph(3),
};

function buildBold(): Readonly<Record<string, readonly string[]>> {
  const out: Record<string, readonly string[]> = {};
  for (const ch of Object.keys(REGULAR)) {
    const drawn = BOLD_DRAWN[ch];
    if (drawn !== undefined) {
      out[ch] = drawn;
      continue;
    }
    // Accented capitals and lowercase letters keep the hand-drawn base: re-apply the marks to it.
    out[ch] = embolden(REGULAR[ch]!);
  }
  // Polish letters built on a hand-drawn bold base.
  out['Ń'] = acuteCapBold(BOLD_DRAWN.N!, 3);
  // Square dots: a bold dot is two px tall as well as two wide (copy the dot's row onto the clear row next to it).
  const square = (ch: string, from: number, to: number, clear?: number): void => {
    const rows = [...out[ch]!];
    rows[to] = rows[from]!;
    if (clear !== undefined) rows[clear] = '.'.repeat(rows[clear]!.length);
    out[ch] = rows;
  };
  square('i', 3, 2);
  square('j', 3, 2);
  square('ż', 3, 2);
  square('Ż', 1, 0);
  square('.', 9, 8);
  square(':', 6, 5);
  square(':', 9, 8);
  square(';', 6, 5);
  square(';', 9, 8);
  square('!', 9, 8, 7);
  return out;
}

/** A bold acute over a capital (two px thick), its foot at column `x`. */
function acuteCapBold(rows: readonly string[], x: number): readonly string[] {
  return plus(rows, [[x + 1, 0], [x + 2, 0], [x, 1], [x + 1, 1]]);
}

const BOLD: Readonly<Record<string, readonly string[]>> = buildBold();

// ---------------------------------------------------------------------------
// The glyph tables

function toGlyphs(table: Readonly<Record<string, readonly string[]>>): ReadonlyMap<string, Glyph> {
  const map = new Map<string, Glyph>();
  for (const [ch, rows] of Object.entries(table)) {
    const width = rows[0]?.length ?? 0;
    map.set(ch, Object.freeze({ rows: Object.freeze([...rows]), width, advance: width + TRACKING }));
  }
  return map;
}

const TABLES: Readonly<Record<FontCut, ReadonlyMap<string, Glyph>>> = Object.freeze({
  regular: toGlyphs(REGULAR),
  bold: toGlyphs(BOLD),
});

/** The empty box drawn for a character the font does not have (tests keep every UI string covered). */
export const NOTDEF_GLYPH: Glyph = Object.freeze({
  rows: Object.freeze(g(3, ['####', '#..#', '#..#', '#..#', '#..#', '#..#', '####'])),
  width: 4,
  advance: 4 + TRACKING,
});

/** Every character the font draws, in both cuts. */
export const FONT_CHARS: readonly string[] = Object.freeze([...TABLES.regular.keys()]);

/** The glyph table of a cut (for the TrueType encoder, the specimen and the tests). */
export function glyphTable(cut: FontCut = 'regular'): ReadonlyMap<string, Glyph> {
  return TABLES[cut];
}

/** The glyph of `ch` in `cut`, or undefined when the font has none. */
export function glyphOf(ch: string, cut: FontCut = 'regular'): Glyph | undefined {
  return TABLES[cut].get(ch);
}

/** The glyph drawn for `ch`: its own, or the empty box. */
function drawnGlyph(ch: string, cut: FontCut): Glyph {
  return TABLES[cut].get(ch) ?? NOTDEF_GLYPH;
}

/**
 * The soft hyphen (U+00AD): invisible, a place where `wrapText` may break a long
 * word with a hyphen (a game title such as "Pozy\u00adtywka" in a narrow tile).
 */
export const SOFT_HYPHEN = '\u00ad';

/** True when every character of `text` has a glyph (the soft hyphen needs none). */
export function hasGlyphs(text: string): boolean {
  for (const ch of text) {
    if (ch !== SOFT_HYPHEN && !TABLES.regular.has(ch)) return false;
  }
  return true;
}

/** The characters of `text` the font does not have (none for every UI string). */
export function missingGlyphs(text: string): readonly string[] {
  return [...new Set([...text].filter((ch) => ch !== SOFT_HYPHEN && !TABLES.regular.has(ch)))];
}

/** `text` without its soft hyphens: what is drawn when no break falls on them. */
export function withoutSoftHyphens(text: string): string {
  return text.split(SOFT_HYPHEN).join('');
}

/**
 * Ink width of one line of `text` in font px: the glyph widths plus one
 * `TRACKING` between neighbours (no trailing space after the last glyph).
 * 0 for an empty string. Multiply by the font scale for art px.
 */
export function measureText(text: string, cut: FontCut = 'regular'): number {
  let width = 0;
  let first = true;
  for (const ch of text) {
    if (ch === SOFT_HYPHEN) continue;
    width += drawnGlyph(ch, cut).width + (first ? 0 : TRACKING);
    first = false;
  }
  return width;
}

/**
 * Wraps `text` to lines that each fit within `maxWidthArt` art px at font scale
 * `scale` (`measureText(line, cut) * scale <= maxWidthArt`). Pure and total.
 * Breaks on spaces (runs of spaces count as one break and are consumed; lines
 * never start or end with a space). A word longer than the line breaks at its
 * last soft hyphen that fits, drawn as a hyphen; a word with none that fit is
 * split by characters. Word order is preserved, every other character is kept
 * and no soft hyphen is left in the lines. A width smaller than one glyph still
 * places one character per line; text with no non-space characters gives no lines.
 */
export function wrapText(text: string, maxWidthArt: number, scale: number, cut: FontCut = 'regular'): readonly string[] {
  const s = Number.isFinite(scale) && scale >= 1 ? Math.floor(scale) : 1;
  const max = Number.isFinite(maxWidthArt) ? maxWidthArt / s : Number.MAX_SAFE_INTEGER;
  const fits = (line: string): boolean => measureText(line, cut) <= max;
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (word.length === 0) continue;
    const joined = line.length > 0 ? `${line} ${word}` : word;
    if (fits(joined)) {
      line = joined;
      continue;
    }
    if (line.length > 0) lines.push(withoutSoftHyphens(line));
    line = '';
    let rest = word;
    while (!fits(rest)) {
      // The last soft hyphen whose first part (with its hyphen) still fits the line.
      const parts = rest.split(SOFT_HYPHEN);
      let head = -1;
      for (let i = parts.length - 1; i >= 1; i--) {
        if (fits(`${parts.slice(0, i).join('')}-`)) {
          head = i;
          break;
        }
      }
      if (head > 0) {
        lines.push(`${parts.slice(0, head).join('')}-`);
        rest = parts.slice(head).join(SOFT_HYPHEN);
        continue;
      }
      // No soft hyphen helps: split by characters.
      let piece = '';
      const chars = [...withoutSoftHyphens(rest)];
      let i = 0;
      for (; i < chars.length; i++) {
        const ch = chars[i]!;
        if (piece.length > 0 && !fits(piece + ch)) break;
        piece += ch;
      }
      lines.push(piece);
      rest = chars.slice(i).join('');
    }
    line = rest;
  }
  if (line.length > 0) lines.push(withoutSoftHyphens(line));
  return lines;
}

/**
 * Single-character ink code per palette token, used as the `generate` palette
 * key in a rasterised string. One text texture holds one colour, so any
 * distinct non-clear char works; a mnemonic letter keeps the grid readable.
 */
const INK_CODE: Readonly<Record<PaletteToken, string>> = Object.freeze({
  ink: 'k',
  indigoDeep: 'd',
  indigo: 'i',
  dusk: 'u',
  periwinkle: 'w',
  plum: 'p',
  lilac: 'l',
  lavender: 'v',
  cream: 'c',
  gold: 'g',
  pumpkin: 'o',
  ember: 'e',
  mint: 'm',
  wood: 'n',
  woodDark: 'r',
  woodLight: 't',
});

/** Where each glyph of a line starts, in font px from the line's left edge. */
export interface PlacedGlyph {
  readonly ch: string;
  readonly x: number;
  readonly glyph: Glyph;
}

/** The glyphs of one line with their x, in font px (`TRACKING` apart). */
export function layoutLine(text: string, cut: FontCut = 'regular'): readonly PlacedGlyph[] {
  const placed: PlacedGlyph[] = [];
  let x = 0;
  for (const ch of text) {
    if (ch === SOFT_HYPHEN) continue;
    const glyph = drawnGlyph(ch, cut);
    placed.push({ ch, x, glyph });
    x += glyph.advance;
  }
  return placed;
}

/**
 * The ink pixels of one line at whole font scale `scale`, relative to the
 * line's top-left (cell row 0). For game art that sets text into a sprite.
 */
export function textPixels(
  text: string,
  scale: number,
  cut: FontCut = 'regular',
): { readonly pixels: ReadonlyArray<readonly [number, number]>; readonly width: number; readonly height: number } {
  const s = Number.isFinite(scale) && scale >= 1 ? Math.floor(scale) : 1;
  const pixels: Array<[number, number]> = [];
  for (const { x, glyph } of layoutLine(text, cut)) {
    glyph.rows.forEach((row, gy) => {
      for (let gx = 0; gx < row.length; gx++) {
        if (row[gx] !== '#') continue;
        for (let sy = 0; sy < s; sy++) {
          for (let sx = 0; sx < s; sx++) pixels.push([(x + gx) * s + sx, gy * s + sy]);
        }
      }
    });
  }
  return { pixels, width: measureText(text, cut) * s, height: CELL_H * s };
}

/**
 * Lays one line onto a pixel grid: `CELL_H` rows, `measureText(text, cut)`
 * chars wide (at least 1), where an ink pixel is the `INK_CODE` letter for
 * `color` and every other pixel is `.`. No scaling (the renderer applies it via
 * `pixelWidth` or CSS, so the grid stays integer). A character with no glyph
 * draws the empty box; rendering never throws.
 */
export function rasterizeText(
  text: string,
  color: PaletteToken,
  cut: FontCut = 'regular',
): { readonly rows: readonly string[]; readonly width: number; readonly height: number } {
  const ink = INK_CODE[color];
  const width = Math.max(1, measureText(text, cut));
  const grid = Array.from({ length: CELL_H }, () => new Array<string>(width).fill('.'));
  for (const { x, glyph } of layoutLine(text, cut)) {
    glyph.rows.forEach((row, gy) => {
      for (let gx = 0; gx < row.length; gx++) {
        if (row[gx] === '#' && x + gx < width) grid[gy]![x + gx] = ink;
      }
    });
  }
  return { rows: grid.map((row) => row.join('')), width, height: CELL_H };
}

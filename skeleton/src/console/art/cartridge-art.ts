/**
 * The console's cartridges: the plastic shell and the label pictures.
 *
 * A cartridge stands on the shelf facing the room, like a real 16-bit game: a
 * lilac shell (the console's plastic) with grip ridges at the top, a notch in
 * each side, a printed label with the game's colours and picture, and a
 * narrower connector edge with gold contacts at the bottom (the end that goes
 * into the console).
 *
 * Pure data and functions: no Phaser, no DOM. `cartridgeShell(w, h)` gives the
 * shell as sprite rows in the console sprite chars (`SPRITE_PALETTE`) plus two
 * marker chars the renderer fills from the manifest: `L` the label background
 * (`labelColors.background`) and `A` the accent band (`labelColors.accent`).
 * The label picture (`labelPictureSprite`) is drawn centred in `picture`.
 * All art is original.
 */

import type { Rect } from './layout';
import type { Sprite } from './sprites';

/** Marker char: the label background (manifest `labelColors.background`). */
export const LABEL_BG = 'L';
/** Marker char: the accent band at the top of the label (manifest `labelColors.accent`). */
export const LABEL_ACCENT = 'A';

/** The size of a label picture, art px. */
export const LABEL_PICTURE_W = 22;
export const LABEL_PICTURE_H = 16;

/** Smallest and largest cartridge drawn, art px. */
export const CART_MIN_W = 30;
export const CART_MAX_W = 40;
export const CART_MIN_H = 36;
export const CART_MAX_H = 46;

/** Rows of grip ridges at the top of the shell (two grooves on a short cartridge, three on a tall one). */
function ridgeRows(h: number): number {
  return h >= 42 ? 6 : 4;
}
/** Rows of the narrower connector edge at the bottom. */
const LIP_ROWS = 4;
/** Columns the connector edge is narrower on each side. */
const LIP_INSET = 3;

/** The cartridge size for a shelf cell: a little narrower and shorter than the cell, clamped. */
export function cartridgeSize(cell: Pick<Rect, 'w' | 'h'>): { readonly w: number; readonly h: number } {
  const w = Math.max(CART_MIN_W, Math.min(CART_MAX_W, Math.floor(cell.w) - 8));
  const h = Math.max(CART_MIN_H, Math.min(CART_MAX_H, Math.floor(cell.h) - 6));
  return { w, h };
}

export interface CartridgeShell {
  /** `h` rows of `w` chars: console sprite chars, `.` transparent, `L` label, `A` accent. */
  readonly rows: readonly string[];
  /** The whole label inside its ink frame (accent band and picture area). */
  readonly label: Rect;
  /** The accent band at the top of the label. */
  readonly band: Rect;
  /** Where the label picture is centred (the label below the band). */
  readonly picture: Rect;
}

/**
 * The shell of a `w` x `h` cartridge (clamped to the min/max sizes). Lit from
 * the top-left: lavender highlights on the top and left, plum shadow on the
 * right and bottom, one ink outline. Deterministic.
 */
export function cartridgeShell(width: number, height: number): CartridgeShell {
  const w = Math.max(CART_MIN_W, Math.min(CART_MAX_W, Math.round(Number.isFinite(width) ? width : CART_MIN_W)));
  const h = Math.max(CART_MIN_H, Math.min(CART_MAX_H, Math.round(Number.isFinite(height) ? height : CART_MIN_H)));
  const g: string[][] = Array.from({ length: h }, () => Array.from({ length: w }, () => '.'));
  const set = (x: number, y: number, ch: string): void => {
    const row = g[y];
    if (row !== undefined && x >= 0 && x < w) row[x] = ch;
  };

  const bodyBottom = h - LIP_ROWS - 1; // last row of the full-width body
  const notchY = Math.floor(h * 0.5);

  // Body: rounded top corners (2 px), full width down to bodyBottom.
  for (let y = 0; y <= bodyBottom; y++) {
    const inset = y === 0 ? 2 : y === 1 ? 1 : 0;
    for (let x = inset; x < w - inset; x++) set(x, y, 'l');
  }
  // Connector edge: narrower, down to the last row.
  for (let y = bodyBottom + 1; y < h; y++) {
    for (let x = LIP_INSET; x < w - LIP_INSET; x++) set(x, y, 'q');
  }
  // Side notches: a 1-px bite into each side for 3 rows.
  for (let y = notchY; y < notchY + 3; y++) {
    set(0, y, '.');
    set(w - 1, y, '.');
  }

  // Shading of the body: top and left lit, right and bottom in shadow.
  for (let y = 1; y <= bodyBottom; y++) {
    for (let x = 0; x < w; x++) {
      if (g[y]?.[x] !== 'l') continue;
      if (y === 1 || x === 1) set(x, y, 'v');
      else if (x === w - 2 || y === bodyBottom - 1) set(x, y, 'q');
    }
  }
  // Grip ridges: plum grooves with a lavender lip under each, across the top.
  const ridges = ridgeRows(h);
  for (let r = 0; r < ridges; r += 2) {
    const y = 3 + r;
    for (let x = 3; x < w - 3; x++) {
      set(x, y, 'q');
      set(x, y + 1, 'v');
    }
  }
  // Gold contacts on the connector edge.
  for (let x = LIP_INSET + 2; x < w - LIP_INSET - 2; x += 2) {
    set(x, h - 3, 'g');
    set(x, h - 2, 'g');
  }

  // The label: an ink frame, an accent band, the label background.
  const lx = 3;
  const ly = 3 + ridges + 1;
  const lw = w - 6;
  const lh = bodyBottom - 2 - ly;
  for (let y = ly; y < ly + lh; y++) {
    for (let x = lx; x < lx + lw; x++) {
      const edge = y === ly || y === ly + lh - 1 || x === lx || x === lx + lw - 1;
      set(x, y, edge ? 'k' : LABEL_BG);
    }
  }
  const bandH = lh >= 22 ? 4 : 3;
  for (let y = ly + 1; y < ly + 1 + bandH; y++) {
    for (let x = lx + 1; x < lx + lw - 1; x++) set(x, y, LABEL_ACCENT);
  }
  // A short cream "title" line printed on the band.
  const titleY = ly + 1 + Math.floor(bandH / 2);
  for (let x = lx + 3; x < lx + Math.max(4, Math.floor(lw * 0.6)); x++) set(x, titleY, 'c');

  // One ink outline round every opaque pixel that touches a transparent one or the edge.
  const opaque = (x: number, y: number): boolean => {
    const ch = g[y]?.[x];
    return ch !== undefined && ch !== '.';
  };
  const edges: Array<[number, number]> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!opaque(x, y)) continue;
      if (!opaque(x - 1, y) || !opaque(x + 1, y) || !opaque(x, y - 1) || !opaque(x, y + 1)) edges.push([x, y]);
    }
  }
  for (const [x, y] of edges) set(x, y, 'k');
  // The seam between the body and the connector edge.
  for (let x = LIP_INSET; x < w - LIP_INSET; x++) set(x, bodyBottom + 1, 'k');

  const label: Rect = { x: lx + 1, y: ly + 1, w: lw - 2, h: lh - 2 };
  const band: Rect = { x: lx + 1, y: ly + 1, w: lw - 2, h: bandH };
  const picture: Rect = { x: lx + 1, y: ly + 1 + bandH, w: lw - 2, h: lh - 2 - bandH };
  return {
    rows: Object.freeze(g.map((row) => row.join(''))),
    label,
    band,
    picture,
  };
}

// ---------------------------------------------------------------------------
// Label pictures (22 x 16, transparent background: the label colour shows)

type Part = readonly [rows: readonly string[], x: number, y: number];

function compose(parts: readonly Part[]): Sprite {
  const g: string[][] = Array.from({ length: LABEL_PICTURE_H }, () =>
    Array.from({ length: LABEL_PICTURE_W }, () => '.'),
  );
  for (const [rows, px, py] of parts) {
    rows.forEach((row, dy) => {
      [...row].forEach((ch, dx) => {
        if (ch === '.') return;
        const line = g[py + dy];
        if (line !== undefined && px + dx >= 0 && px + dx < LABEL_PICTURE_W) line[px + dx] = ch;
      });
    });
  }
  return Object.freeze({ rows: Object.freeze(g.map((r) => r.join(''))) });
}

/** The friendly ghost, 9 x 10: cream head lit from the top-left, ink eyes, a pumpkin cheek, a mint hem. */
const GHOST: readonly string[] = [
  '..kkkkk..',
  '.kcccccvk',
  'kccccccvk',
  'kckcckcvk',
  'kcoccccvk',
  'kccccccvk',
  'kmmmmmmuk',
  'kmmmmmmuk',
  'kmmkmmkuk',
  '.kk.kk.k.',
];

/** A big jack-o'-lantern, 10 x 7: wood stem, gold highlight, ember ribs, a smile. */
const PUMPKIN: readonly string[] = [
  '....kwk...',
  '.kkkkwkkk.',
  'kgooeooeok',
  'kokoeookok',
  'kooooooook',
  'koekkkkeok',
  '.kkkkkkkk.',
];

/** A small pumpkin, 7 x 6. */
const PUMPKIN_SMALL: readonly string[] = ['...kw..', '.kkkkk.', 'kgooeok', 'kokooek', 'kooooek', '.kkkkk.'];

/** A crescent moon, 5 x 5. */
const MOON: readonly string[] = ['.ccc.', 'cc...', 'c....', 'cc...', '.ccc.'];

/** A lit candle, 3 x 7. */
const CANDLE: readonly string[] = ['.g.', 'gog', '.k.', 'kck', 'kck', 'kck', 'kkk'];

/** A lit lantern on a post, 7 x 10. */
const LANTERN: readonly string[] = [
  '..kkk..',
  '.kwwwk.',
  'kkkkkkk',
  'kcgggok',
  'kggoggk',
  'kgoooek',
  'kkkkkkk',
  '..kwk..',
  '..kwk..',
  '..kwk..',
];

/** An open music box, 14 x 11: the lavender lid, the wood body with a gold plaque, gold feet. */
const MUSIC_BOX: readonly string[] = [
  '.kkkkkkkkkkkk.',
  '.kvvvvvvvvvvk.',
  '.kvvvvvvvvvvk.',
  'kkkkkkkkkkkkkk',
  'khhhhhhhhhhhhk',
  'khwwkggggkwwbk',
  'khwwkgdcgkwwbk',
  'khwwkggggkwwbk',
  'kbbbbbbbbbbbbk',
  'kkkkkkkkkkkkkk',
  '.kgk......kgk.',
];

/** An eighth note, 5 x 6. */
const NOTE: readonly string[] = ['..c..', '..cc.', '..c.c', '..c..', 'ccc..', 'cc...'];

/** A woven basket with its handle, 12 x 8. */
const BASKET: readonly string[] = [
  '...kkkkkk...',
  '..k......k..',
  '.k........k.',
  'kkkkkkkkkkkk',
  'khchchchchck',
  'kwbwbwbwbwbk',
  '.kbwbwbwbwk.',
  '..kkkkkkkk..',
];

/** A golden skeleton key, 16 x 7: the default label (a cartridge with no `labelArt`). */
const KEY: readonly string[] = [
  '.kkk............',
  'kgggk...........',
  'kgkgkkkkkkkkkkk.',
  'kgggggggggggggck',
  'kgkgkkkkkkkgkgkk',
  'kgggk.....kgkgk.',
  '.kkk......kkkkk.',
];

const STAR = ['p'];

const LABEL_PICTURES: Readonly<Record<string, Sprite>> = Object.freeze({
  // GHOST HOP: the ghost mid-hop above a big lit pumpkin, motion dots, the moon.
  ghost: compose([
    [MOON, 16, 1],
    [STAR, 13, 1],
    [STAR, 20, 8],
    [GHOST, 1, 1],
    [['p'], 11, 4],
    [['p'], 13, 6],
    [['p'], 14, 8],
    [PUMPKIN, 11, 9],
    [['mmmmmmmmmm'], 0, 15],
  ]),
  // CANDLE KEEPER: the ghost holding up a lit candle, a lit lantern on a post.
  candle: compose([
    [STAR, 2, 0],
    [STAR, 20, 2],
    [GHOST, 1, 4],
    [CANDLE, 10, 2],
    [LANTERN, 14, 5],
    [['mmmmmmmmmmmmmmmmmmmmmm'], 0, 15],
  ]),
  // MUSIC BOX: an open music box with notes floating up.
  musicbox: compose([
    [NOTE, 1, 0],
    [NOTE, 17, 0],
    [['p'], 9, 0],
    [MUSIC_BOX, 4, 5],
  ]),
  // PUMPKIN CATCH: a pumpkin dropping into a basket.
  pumpkin: compose([
    [STAR, 1, 1],
    [STAR, 19, 3],
    [PUMPKIN_SMALL, 8, 0],
    [['p.p'], 6, 3],
    [['p.p'], 14, 3],
    [BASKET, 5, 7],
    [['mmmmmmmmmmmmmmmmmmmmmm'], 0, 15],
  ]),
  default: compose([[KEY, 3, 4]]),
});

/** The label picture for a manifest `labelArt` key; an unknown or missing key gives the skeleton key. */
export function labelPictureSprite(key: string | undefined): Sprite {
  if (key !== undefined && Object.prototype.hasOwnProperty.call(LABEL_PICTURES, key)) {
    const found = LABEL_PICTURES[key];
    if (found !== undefined) return found;
  }
  return LABEL_PICTURES['default'] as Sprite;
}

/** Every label picture key (for tests and the shelf). */
export const LABEL_PICTURE_KEYS: readonly string[] = Object.freeze(Object.keys(LABEL_PICTURES));

// ---------------------------------------------------------------------------
// Shelf decorations for the empty cells (books and a one-button switch)

function grid(w: number, h: number): string[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => '.'));
}

function outlined(g: string[][]): Sprite {
  const h = g.length;
  const w = g[0]?.length ?? 0;
  const opaque = (x: number, y: number): boolean => (g[y]?.[x] ?? '.') !== '.';
  const edges: Array<[number, number]> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (opaque(x, y) && (!opaque(x - 1, y) || !opaque(x + 1, y) || !opaque(x, y - 1) || !opaque(x, y + 1))) edges.push([x, y]);
    }
  }
  for (const [x, y] of edges) {
    const row = g[y];
    if (row !== undefined) row[x] = 'k';
  }
  return Object.freeze({ rows: Object.freeze(g.map((r) => r.join(''))) });
}

/** Three standing books (plum, dusk, ember), 16 x 24, lit from the left, a gold band on each spine. */
function buildBooks(): Sprite {
  const g = grid(16, 24);
  const books: Array<[x: number, w: number, h: number, body: string, light: string]> = [
    [1, 5, 22, 'q', 'l'],
    [6, 5, 19, 'u', 'p'],
    [11, 4, 21, 'e', 'o'],
  ];
  for (const [x0, w, h, body, light] of books) {
    for (let y = 24 - h; y < 24; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const row = g[y];
        if (row === undefined) continue;
        const band = y === 24 - h + 4 || y === 24 - h + 5 || y === 24 - 5;
        row[x] = band ? 'g' : x === x0 + 1 ? light : body;
      }
    }
  }
  // A thin ink line between neighbouring books comes from the outline pass on their gaps.
  for (const [x0, , h] of books) {
    for (let y = 24 - h; y < 24; y++) {
      const row = g[y];
      if (row !== undefined) row[x0] = 'k';
    }
  }
  return outlined(g);
}

/**
 * A big one-button switch, 20 x 13: the round pumpkin button (lit gold at the
 * top-left) on a lilac base, with its cable. The kind of switch a child presses
 * to play: every game here is played with one signal like this.
 */
function buildSwitch(): Sprite {
  const g = grid(20, 13);
  const cx = 8.5;
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 18; x++) {
      const dx = (x - cx) / 7.5;
      const dy = (y - 5.5) / 5.5;
      if (dx * dx + dy * dy <= 1) {
        const row = g[y];
        if (row !== undefined) row[x] = dx < -0.25 && dy < -0.3 ? 'g' : dx > 0.45 ? 'e' : 'o';
      }
    }
  }
  for (let y = 6; y < 12; y++) {
    for (let x = 0; x < 18; x++) {
      const row = g[y];
      if (row !== undefined) row[x] = y === 6 ? 'v' : y >= 10 ? 'q' : 'l';
    }
  }
  // The cable: out of the base on the right and down to the shelf.
  const cable: Array<[number, number]> = [[18, 8], [19, 9], [19, 10], [19, 11], [19, 12]];
  for (const [x, y] of cable) {
    const row = g[y];
    if (row !== undefined) row[x] = 'u';
  }
  return outlined(g);
}

/** Decorations for empty shelf cells, by cell index: books, the switch, or nothing. */
const DECOR_BOOKS = buildBooks();
const DECOR_SWITCH = buildSwitch();

/** What stands in empty shelf cell `index` (0-based over the 12 cells), if anything. */
export function shelfDecoration(index: number): Sprite | null {
  switch (((Math.floor(index) % 12) + 12) % 12) {
    case 5:
    case 9:
      return DECOR_BOOKS;
    case 7:
      return DECOR_SWITCH;
    default:
      return null;
  }
}

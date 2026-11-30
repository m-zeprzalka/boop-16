/**
 * Pumpkin Catch tiles: the wicker basket (a back half drawn behind the caught
 * pumpkins and a front half over them), the wooden shelf the pumpkins roll on
 * (a tileable plank and a post), the little trapdoor over the basket (shut and
 * open), and the steady glow that marks the catch window on the shelf.
 *
 * Pure data and functions: no DOM, no Phaser. Every sprite is `{ rows }` of
 * game sprite characters (`GAME_SPRITE_PALETTE`); a renderer turns it into a
 * texture with `gameTextureData`. The pumpkins themselves are the graveyard's
 * (`pumpkinSprite`), shared with GHOST HOP. All art is original.
 *
 * Art direction (the "Game art" rules of the design system): one 1-px `ink`
 * outline on every prop (basket halves, plank, post, door), lamp light from
 * the top-left, glows in ordered dither switched on once and never pulsing.
 *
 * Char legend: k ink  b woodDark  w wood  h woodLight  g gold  c cream
 *              5 warmShade  6 warmMid  7 warmLight  4 warmDeep  o pumpkin
 *
 * _Requirements: pumpkin-catch 4.1-4.5_
 */

import type { Sprite } from '../console/art/sprites';

const T = '.';
type Grid = string[][];

function blank(w: number, h: number): Grid {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => T));
}

function get(g: Grid, x: number, y: number): string {
  return g[y]?.[x] ?? T;
}

function set(g: Grid, x: number, y: number, ch: string): void {
  const row = g[y];
  if (row === undefined || x < 0 || x >= row.length) return;
  row[x] = ch;
}

const opaque = (ch: string): boolean => ch !== T && ch !== ' ';

/** Every opaque pixel that shares an edge with a transparent pixel (or the grid edge) becomes `ink`. */
function inkOutline4(g: Grid): void {
  const edges: Array<[number, number]> = [];
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (!opaque(ch)) return;
      if ([get(g, x - 1, y), get(g, x + 1, y), get(g, x, y - 1), get(g, x, y + 1)].some((n) => !opaque(n))) edges.push([x, y]);
    }),
  );
  for (const [x, y] of edges) set(g, x, y, 'k');
}

function toSprite(g: Grid): Sprite {
  return Object.freeze({ rows: Object.freeze(g.map((row) => row.join(''))) });
}

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function bayer(x: number, y: number): number {
  return (BAYER4[((y % 4) + 4) % 4]?.[((x % 4) + 4) % 4] ?? 0) / 16;
}

// ---------------------------------------------------------------------------
// The basket
// ---------------------------------------------------------------------------

const BASKET_W = 44;
const BASKET_H = 30;
/** Rows of the basket's rim; the caught pumpkins sit just below it. */
const RIM_Y = 9;

/** The basket's body: a bowl a little narrower at the bottom. */
function inBowl(x: number, y: number): boolean {
  if (y < RIM_Y || y >= BASKET_H) return false;
  const t = (y - RIM_Y) / (BASKET_H - RIM_Y);
  const inset = Math.round(1 + 5 * t * t);
  return x >= inset && x < BASKET_W - inset;
}

/** The back half: the handle arching over the top and the dark inside of the far wall. */
function buildBasketBack(): Sprite {
  const g = blank(BASKET_W, BASKET_H);
  // The handle: a wooden arch from rim to rim.
  const cx = (BASKET_W - 1) / 2;
  for (let x = 4; x < BASKET_W - 4; x++) {
    const u = (x - cx) / (cx - 4);
    const top = Math.round(1 + (RIM_Y - 1) * u * u);
    for (let y = top; y < Math.min(RIM_Y + 1, top + 3); y++) set(g, x, y, y === top ? 'h' : y === top + 1 ? 'w' : 'b');
  }
  // The far wall seen over the front rim.
  for (let y = RIM_Y; y < RIM_Y + 5; y++) {
    for (let x = 2; x < BASKET_W - 2; x++) set(g, x, y, bayer(x, y) < 0.5 ? 'b' : '4');
  }
  inkOutline4(g);
  return toSprite(g);
}

/** The front half: a rim of twisted wicker over a woven body, lit from the top-left. */
function buildBasketFront(): Sprite {
  const g = blank(BASKET_W, BASKET_H);
  for (let y = RIM_Y; y < BASKET_H; y++) {
    for (let x = 0; x < BASKET_W; x++) {
      if (!inBowl(x, y)) continue;
      const r = y - RIM_Y;
      let ch: string;
      if (r <= 2) {
        // The rim: a twisted band.
        ch = (x + r) % 3 === 0 ? 'h' : r === 0 ? 'c' : 'g';
        if (r === 2) ch = x % 3 === 1 ? '5' : 'g';
      } else {
        // Weave: over-under blocks, shaded toward the lower right.
        const weave = (Math.floor(x / 3) + Math.floor((r - 3) / 2)) % 2 === 0;
        const shade = (x / BASKET_W) * 0.5 + (r / (BASKET_H - RIM_Y)) * 0.5;
        if (weave) ch = shade > 0.62 ? 'w' : 'h';
        else ch = shade > 0.5 ? 'b' : 'w';
        if ((r - 3) % 2 === 1 && x % 3 === 0) ch = 'b';
      }
      set(g, x, y, ch);
    }
  }
  inkOutline4(g);
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// The shelf: plank, post and the trapdoor
// ---------------------------------------------------------------------------

const PLANK_W = 32;
const PLANK_H = 10;

/** One tileable 32-px stretch of plank: a lit top edge, grain, a nail at each joint, a shaded lip. */
function buildPlank(): Sprite {
  const g = blank(PLANK_W, PLANK_H);
  for (let y = 0; y < PLANK_H; y++) {
    for (let x = 0; x < PLANK_W; x++) {
      let ch: string;
      if (y === 0 || y === PLANK_H - 1) ch = 'k';
      else if (y === 1) ch = 'h';
      else if (y >= PLANK_H - 3) ch = y === PLANK_H - 2 ? 'b' : 'w';
      else if (x === 0) ch = 'k';
      else ch = (y === 4 && x % 11 >= 3 && x % 11 <= 7) || (y === 6 && x % 13 >= 8 && x % 13 <= 10) ? 'b' : 'w';
      set(g, x, y, ch);
    }
  }
  set(g, 3, 3, 'c');
  set(g, 3, 4, 'b');
  set(g, 3, PLANK_H - 4, 'c');
  return toSprite(g);
}

const POST_W = 8;
const POST_H = 60;

/** A post holding the shelf up, standing in the grass. */
function buildPost(): Sprite {
  const g = blank(POST_W, POST_H);
  for (let y = 0; y < POST_H; y++) {
    for (let x = 1; x < POST_W - 1; x++) set(g, x, y, x === 1 ? 'h' : x >= POST_W - 3 ? 'b' : 'w');
  }
  inkOutline4(g);
  return toSprite(g);
}

const DOOR_W = 24;
const DOOR_H = 10;

/** The trapdoor over the basket: shut (a darker plank with gold hinges) or open (hanging down). */
function buildDoor(open: boolean): Sprite {
  const g = blank(DOOR_W, open ? DOOR_H + 12 : DOOR_H);
  if (!open) {
    for (let y = 0; y < DOOR_H; y++) {
      for (let x = 0; x < DOOR_W; x++) {
        let ch = y === 1 ? 'w' : y >= DOOR_H - 3 ? 'b' : (x + y) % 7 === 0 ? 'b' : 'w';
        if ((x === 2 || x === DOOR_W - 3) && y >= 3 && y <= 5) ch = y === 3 ? 'c' : 'g';
        set(g, x, y, ch);
      }
    }
  } else {
    // Hinged on the left: the leaf hangs down from the shelf, the opening is dark.
    for (let x = 0; x < DOOR_W; x++) {
      set(g, x, 0, 'k');
      for (let y = 1; y < DOOR_H - 1; y++) set(g, x, y, x < 4 ? 'b' : T);
    }
    for (let y = 1; y < DOOR_H + 12; y++) {
      for (let x = 0; x < 4; x++) set(g, x, y, x === 0 ? 'h' : x === 3 ? 'b' : 'w');
    }
    set(g, 1, 2, 'g');
    set(g, 2, 2, 'g');
  }
  inkOutline4(g);
  return toSprite(g);
}

/**
 * The steady glow of the catch window on the shelf top: `width` px wide, 7 px
 * tall, a warm ordered dither densest at the middle (the basket) and thinning
 * to the ends, with a small arrow over the middle pointing down at the door.
 * Switched on once per window size; it never pulses.
 */
export function catchZoneSprite(width: number): Sprite {
  const w = Math.max(6, Math.round(Number.isFinite(width) ? width : 6));
  const h = 7;
  const g = blank(w, h);
  const cx = (w - 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - cx) / Math.max(1, cx);
      const density = (1 - d * d) * (y >= h - 3 ? 0.9 : 0.45);
      if (bayer(x, y) < density) set(g, x, y, d < 0.35 ? '7' : '6');
    }
  }
  return toSprite(g);
}

/** A small gold arrow pointing down at the trapdoor: the place to watch. */
const MARKER: Sprite = Object.freeze({
  rows: Object.freeze(['.kkkkk.', 'kggggck', '.kgggk.', '..kgk..', '...k...']),
});

/**
 * The Pumpkin_Catch_Tiles: `basketBack`, `basketFront`, `plank` (tileable),
 * `post`, `doorShut`, `doorOpen`, `marker`. The catch-window glow is built per
 * width with `catchZoneSprite`.
 */
export const PUMPKIN_CATCH_TILES = Object.freeze({
  basketBack: buildBasketBack(),
  basketFront: buildBasketFront(),
  plank: buildPlank(),
  post: buildPost(),
  doorShut: buildDoor(false),
  doorOpen: buildDoor(true),
  marker: MARKER,
});

export type PumpkinCatchTiles = typeof PUMPKIN_CATCH_TILES;

export const PUMPKIN_CATCH_METRICS = Object.freeze({
  basket: Object.freeze({ w: BASKET_W, h: BASKET_H, rimY: RIM_Y }),
  plank: Object.freeze({ w: PLANK_W, h: PLANK_H }),
  post: Object.freeze({ w: POST_W, h: POST_H }),
  door: Object.freeze({ w: DOOR_W, h: DOOR_H }),
});

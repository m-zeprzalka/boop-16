/**
 * Pumpkin Catch tiles: the wicker basket (a back half drawn behind the caught
 * pumpkins and a front half over them), the wooden shelf the pumpkins roll on
 * (a tileable plank and a post), the double trapdoor over the basket (shut,
 * lit and open, built for any width, since the trapdoor is the catch window), the
 * steady glow that marks the trapdoor's span on the shelf, the "now!" halo
 * behind a pumpkin over the trapdoor, and the little hop a pumpkin gives when
 * a signal comes while it is elsewhere.
 *
 * Pure data and functions: no DOM, no Phaser. Every sprite is `{ rows }` of
 * game sprite characters (`GAME_SPRITE_PALETTE`); a renderer turns it into a
 * texture with `gameTextureData`. The pumpkins themselves are the night world's
 * (`pumpkinSprite`), shared with GHOST HOP. All art is original.
 *
 * Art direction (the "Game art" rules of the design system): one 1-px `ink`
 * outline on every prop (basket halves, plank, post, door), lamp light from
 * the top-left, glows in ordered dither switched on once and never pulsing.
 *
 * Char legend: k ink  b woodDark  w wood  h woodLight  g gold  c cream
 *              5 warmShade  6 warmMid  7 warmLight  4 warmDeep  o pumpkin  d indigoDeep
 *
 * _Requirements: pumpkin-catch 4.1-4.5, 6.1, 6.2_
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

const BASKET_W = 64;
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

const DOOR_H = PLANK_H;
/** How far the open trapdoor's leaves hang below the shelf. */
const LEAF_DROP = 12;
/** The leaves of the open trapdoor: each is this wide, hinged at the door's outer edge. */
const LEAF_W = 4;
const MIN_DOOR_W = 16;
/** The glow over the trapdoor's span: its height and the edge ticks' height. */
const ZONE_H = 7;
const TICK_H = 5;
/** The "now!" halo's size (square). */
const HALO = 24;

/** A whole, even trapdoor width of at least MIN_DOOR_W px (the door is symmetric round its middle). */
function doorWidth(width: number): number {
  const w = Number.isFinite(width) ? Math.round(width) : MIN_DOOR_W;
  return Math.max(MIN_DOOR_W, w + (w % 2));
}

/**
 * The double trapdoor in the shelf over the basket, `width` px wide (whole and
 * even; the catch window is exactly this span):
 * - `shut`: two darker leaves with vertical boards, gold edging on the top and
 *   the outer sides, gold hinges at the outer ends and a seam in the middle;
 * - `lit`: the same door while a pumpkin is over it (the "now!" cue): the
 *   edging shines `warmLight` and warm light shows through the seam;
 * - `open`: the leaves hang down from the outer edges over a dark opening
 *   (LEAF_DROP px below the shelf).
 * Steady: the scene switches looks once when a pumpkin rolls on or off it.
 */
export function trapdoorSprite(width: number, look: 'shut' | 'lit' | 'open'): Sprite {
  const w = doorWidth(width);
  const mid = w / 2;
  if (look === 'open') {
    const g = blank(w, DOOR_H + LEAF_DROP);
    for (let x = 0; x < w; x++) {
      set(g, x, 0, 'k');
      // The dark opening: an ink rim round the deep shadow inside the shelf.
      for (let y = 1; y < DOOR_H - 1; y++) set(g, x, y, y === 1 || y === DOOR_H - 2 ? 'k' : 'd');
    }
    // The leaves hang from the outer edges, lit on their left side.
    for (let y = 1; y < DOOR_H + LEAF_DROP; y++) {
      for (let i = 0; i < LEAF_W; i++) {
        const ch = i === 1 ? 'h' : i === LEAF_W - 2 ? 'b' : 'w';
        set(g, i, y, ch);
        set(g, w - LEAF_W + i, y, ch);
      }
    }
    set(g, 1, 3, 'g');
    set(g, 2, 3, 'g');
    set(g, w - 3, 3, 'g');
    set(g, w - 2, 3, 'g');
    inkOutline4(g);
    return toSprite(g);
  }
  const lit = look === 'lit';
  const trim = lit ? '7' : 'g';
  const g = blank(w, DOOR_H);
  for (let y = 0; y < DOOR_H; y++) {
    for (let x = 0; x < w; x++) {
      let ch: string;
      if (y === 0 || y === DOOR_H - 1 || x === 0 || x === w - 1) ch = 'k';
      else if (x === mid - 1) ch = lit && y > 1 && y < DOOR_H - 2 ? '6' : 'k';
      else if (y === 1 || x === 1 || x === w - 2) ch = trim;
      else if (y >= DOOR_H - 3) ch = 'b';
      else if (x === mid) ch = 'h';
      else {
        // Vertical boards: a dark joint every 6 px from each outer edge, lit along their top.
        const from = x < mid ? x - 1 : w - 2 - x;
        ch = from % 6 === 0 && y > 2 ? 'b' : y === 2 ? 'h' : 'w';
      }
      set(g, x, y, ch);
    }
  }
  // Gold hinges at the outer ends of the two leaves.
  for (const [hx, dir] of [[2, 1], [w - 3, -1]] as const) {
    for (let i = 0; i < 3; i++) {
      set(g, hx + dir * i, 3, i === 0 ? 'c' : trim);
      set(g, hx + dir * i, 4, trim);
    }
  }
  return toSprite(g);
}

/**
 * The steady glow over the trapdoor's span on the shelf top: `width` px wide
 * (the door's span, exactly), ZONE_H px tall, a warm ordered dither rising from
 * the shelf and thinning upward, the same all along the span, with a small
 * bright tick standing at each edge so the span reads at a glance. `now` (a
 * pumpkin is over the trapdoor) is denser and brighter. In high contrast: a
 * solid accent bar on the shelf (2 px, 3 when `now`) and the two edge ticks.
 * Switched on once per width and look; it never pulses.
 */
export function catchZoneSprite(width: number, now = false, highContrast = false): Sprite {
  const w = Math.max(6, Math.round(Number.isFinite(width) ? width : 6));
  const h = ZONE_H;
  const g = blank(w, h);
  if (highContrast) {
    const bar = now ? 3 : 2;
    for (let y = h - bar; y < h; y++) for (let x = 0; x < w; x++) set(g, x, y, 'g');
  } else {
    for (let y = 0; y < h; y++) {
      const v = (y + 1) / h;
      const density = now ? 0.15 + 0.85 * v * v : 0.04 + 0.66 * v * v * v;
      const low = y >= h - 2;
      for (let x = 0; x < w; x++) {
        if (bayer(x, y) < density) set(g, x, y, now ? (low ? '7' : '6') : low ? '6' : '5');
      }
    }
  }
  const tick = highContrast ? 'g' : now ? '7' : 'g';
  for (let y = h - TICK_H; y < h; y++) {
    set(g, 0, y, tick);
    set(g, w - 1, y, tick);
  }
  return toSprite(g);
}

/**
 * The "now!" halo behind a pumpkin over the trapdoor (HALO px square, centred
 * on the pumpkin): a warm ordered-dither glow, densest round the pumpkin; in
 * high contrast one solid accent ring, since a lit pumpkin's face is the
 * accent colour already. Drawn behind the shelf, so it rises over the plank
 * like a small sunrise. Steady: on while the pumpkin is over the trapdoor.
 */
export function nowHaloSprite(highContrast: boolean): Sprite {
  const g = blank(HALO, HALO);
  const c = (HALO - 1) / 2;
  for (let y = 0; y < HALO; y++) {
    for (let x = 0; x < HALO; x++) {
      const r = Math.hypot(x - c, y - c);
      if (highContrast) {
        if (r >= 10 && r < 11.2) set(g, x, y, 'g');
        continue;
      }
      if (r > 11.5) continue;
      const light = 1 - r / 11.5;
      if (r < 8 && bayer(x, y) < 0.85) set(g, x, y, '7');
      else if (bayer(x, y) < light * 1.6) set(g, x, y, r < 9.5 ? '6' : '5');
    }
  }
  return toSprite(g);
}

/** The little hop of a pumpkin when a signal comes while it is not over the trapdoor. */
export const PUMPKIN_HOP_MS = 360;
const HOP_PX = 6;
const HOP_REDUCED_PX = 2;

/**
 * How many whole px the pumpkin is lifted `elapsedMs` into its hop: a smooth
 * arc up to HOP_PX and down in PUMPKIN_HOP_MS; under reduced motion one still
 * 2-px lift for the same time (a visible answer with no arc). 0 outside the hop.
 */
export function pumpkinHopLift(elapsedMs: number, reducedMotion: boolean): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs >= PUMPKIN_HOP_MS) return 0;
  if (reducedMotion) return HOP_REDUCED_PX;
  const u = elapsedMs / PUMPKIN_HOP_MS;
  return Math.round(HOP_PX * 4 * u * (1 - u));
}

/** A small gold arrow pointing down at the trapdoor: the place to watch. */
const MARKER: Sprite = Object.freeze({
  rows: Object.freeze(['.kkkkk.', 'kggggck', '.kgggk.', '..kgk..', '...k...']),
});

/**
 * The Pumpkin_Catch_Tiles: `basketBack`, `basketFront`, `plank` (tileable),
 * `post`, `marker`. The trapdoor and the glow over its span are built per width
 * with `trapdoorSprite` and `catchZoneSprite`; the halo with `nowHaloSprite`.
 */
export const PUMPKIN_CATCH_TILES = Object.freeze({
  basketBack: buildBasketBack(),
  basketFront: buildBasketFront(),
  plank: buildPlank(),
  post: buildPost(),
  marker: MARKER,
});

export type PumpkinCatchTiles = typeof PUMPKIN_CATCH_TILES;

export const PUMPKIN_CATCH_METRICS = Object.freeze({
  basket: Object.freeze({ w: BASKET_W, h: BASKET_H, rimY: RIM_Y }),
  plank: Object.freeze({ w: PLANK_W, h: PLANK_H }),
  post: Object.freeze({ w: POST_W, h: POST_H }),
  door: Object.freeze({ h: DOOR_H, openH: DOOR_H + LEAF_DROP, minW: MIN_DOOR_W }),
  zone: Object.freeze({ h: ZONE_H, tickH: TICK_H }),
  halo: Object.freeze({ size: HALO }),
});

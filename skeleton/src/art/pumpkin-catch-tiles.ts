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

const BASKET_W = 96;
const BASKET_H = 42;
/** Rows of the basket's rim; the caught pumpkins sit just below it. */
const RIM_Y = 13;

/** The basket's body: a bowl a little narrower at the bottom. */
function inBowl(x: number, y: number): boolean {
  if (y < RIM_Y || y >= BASKET_H) return false;
  const t = (y - RIM_Y) / (BASKET_H - RIM_Y);
  const inset = Math.round(1 + 8 * t * t);
  return x >= inset && x < BASKET_W - inset;
}

/** The back half: the handle arching over the top and the dark inside of the far wall. */
function buildBasketBack(highContrast = false): Sprite {
  const g = blank(BASKET_W, BASKET_H);
  // The handle: a wooden arch from rim to rim (one light band in high contrast).
  const cx = (BASKET_W - 1) / 2;
  for (let x = 6; x < BASKET_W - 6; x++) {
    const u = (x - cx) / (cx - 6);
    const top = Math.round(1 + (RIM_Y - 1) * u * u);
    for (let y = top; y < Math.min(RIM_Y + 1, top + 4); y++) {
      set(g, x, y, highContrast ? 'c' : y === top ? 'h' : y <= top + 1 ? 'w' : 'b');
    }
  }
  // The far wall seen over the front rim (plain dark in high contrast: no dither).
  for (let y = RIM_Y; y < RIM_Y + 6; y++) {
    for (let x = 2; x < BASKET_W - 2; x++) set(g, x, y, highContrast ? 'b' : bayer(x, y) < 0.5 ? 'b' : '4');
  }
  inkOutline4(g);
  return toSprite(g);
}

/**
 * The front half: a rim of twisted wicker over a woven body, lit from the
 * top-left. High contrast: a calm white basket with thin black weave lines
 * under an accent rim (no checker of light and dark blocks).
 */
function buildBasketFront(highContrast = false): Sprite {
  const g = blank(BASKET_W, BASKET_H);
  for (let y = RIM_Y; y < BASKET_H; y++) {
    for (let x = 0; x < BASKET_W; x++) {
      if (!inBowl(x, y)) continue;
      const r = y - RIM_Y;
      let ch: string;
      if (highContrast) {
        ch = r <= 2 ? 'g' : (r - 3) % 4 === 3 || (x % 8 === 0 && r > 3) ? 'k' : 'c';
      } else if (r <= 2) {
        // The rim: a twisted band.
        ch = (x + r) % 3 === 0 ? 'h' : r === 0 ? 'c' : 'g';
        if (r === 2) ch = x % 3 === 1 ? '5' : 'g';
      } else {
        // Weave: over-under blocks, shaded toward the lower right.
        const weave = (Math.floor(x / 4) + Math.floor((r - 3) / 3)) % 2 === 0;
        const shade = (x / BASKET_W) * 0.5 + (r / (BASKET_H - RIM_Y)) * 0.5;
        if (weave) ch = shade > 0.62 ? 'w' : 'h';
        else ch = shade > 0.5 ? 'b' : 'w';
        if ((r - 3) % 3 === 2 && x % 4 === 0) ch = 'b';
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
/** The "now!" halo's size (square): round the 28-px rolling pumpkin. */
const HALO = 44;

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
  const outer = HALO / 2 - 0.5;
  for (let y = 0; y < HALO; y++) {
    for (let x = 0; x < HALO; x++) {
      const r = Math.hypot(x - c, y - c);
      if (highContrast) {
        if (r >= outer - 3 && r < outer - 1) set(g, x, y, 'g');
        continue;
      }
      if (r > outer) continue;
      const light = 1 - r / outer;
      if (r < outer - 7 && bayer(x, y) < 0.85) set(g, x, y, '7');
      else if (bayer(x, y) < light * 1.8) set(g, x, y, r < outer - 4 ? '6' : '5');
    }
  }
  return toSprite(g);
}

/** The little hop of a pumpkin when a signal comes while it is not over the trapdoor. */
export const PUMPKIN_HOP_MS = 360;
const HOP_PX = 8;
const HOP_REDUCED_PX = 2;

/**
 * How many whole px the pumpkin is lifted `elapsedMs` into its hop: a smooth
 * arc up to HOP_PX (8) and down in PUMPKIN_HOP_MS; under reduced motion one still
 * 2-px lift for the same time (a visible answer with no arc). 0 outside the hop.
 */
export function pumpkinHopLift(elapsedMs: number, reducedMotion: boolean): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs >= PUMPKIN_HOP_MS) return 0;
  if (reducedMotion) return HOP_REDUCED_PX;
  const u = elapsedMs / PUMPKIN_HOP_MS;
  return Math.round(HOP_PX * 4 * u * (1 - u));
}

/** A gold arrow pointing down at the trapdoor: the place to watch (lit on its upper-left). */
const MARKER: Sprite = Object.freeze({
  rows: Object.freeze([
    '..kkkkkkk..',
    '..k7ggg6k..',
    '..k7ggg6k..',
    'kkk7ggg6kkk',
    'k77ggggg66k',
    '.k7gggg66k.',
    '..k7gg66k..',
    '...k766k...',
    '....k6k....',
    '.....k.....',
  ]),
});

// ---------------------------------------------------------------------------
// The rolling pumpkin
// ---------------------------------------------------------------------------

/** The rolling pumpkin's square (even, so a quarter turn round its middle stays on the pixel grid). */
const ROLLING = 28;

/**
 * The big pumpkin that rolls along the shelf, `ROLLING` px square (twice the
 * small pumpkin): a round, ribbed body lit from the top-left, a curly green
 * stalk with a leaf, two round eyes and a wide gentle smile (no sharp teeth),
 * one `ink` outline.
 * - `lit`: lit from inside, the carved face `warmLight` with a `warmMid` rim
 *   (the rolling pumpkin, and the caught ones in the basket);
 * - `glow`: brighter (the "now!" cue and the celebration): a `cream` face, a
 *   `gold` sheen over the body.
 * High contrast: an orange body with black seams and the face `gold`
 * (hcAccent), so it stands bright on black.
 */
export function rollingPumpkinSprite(look: 'lit' | 'glow', highContrast = false): Sprite {
  const g = blank(ROLLING, ROLLING);
  const cx = (ROLLING - 1) / 2;
  const cy = 15.5;
  const rx = 13.4;
  const ry = 11.6;
  const glow = look === 'glow';
  for (let y = 0; y < ROLLING; y++) {
    for (let x = 0; x < ROLLING; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d > 1) continue;
      const light = -nx * 0.7 - ny * 0.7;
      let ch = 'o';
      if (light > 0.55) ch = glow ? '7' : 'g';
      else if (light > 0.3) ch = glow ? 'g' : 'o';
      else if (light < -0.45) ch = glow ? 'o' : 'e';
      if (highContrast) ch = 'o';
      set(g, x, y, ch);
    }
  }
  // Ribs: two curved seams each side of the middle lobe, one tone darker than the skin they cross.
  const darker: Readonly<Record<string, string>> = { '7': 'g', g: 'o', o: 'e', e: 'e' };
  for (let y = 5; y < ROLLING - 1; y++) {
    const ny = (y - cy) / ry;
    if (Math.abs(ny) >= 1) continue;
    const half = Math.sqrt(1 - ny * ny);
    for (const k of [-0.62, -0.24, 0.24, 0.62]) {
      const x = Math.round(cx + k * rx * half);
      const skin = get(g, x, y);
      if (skin === T) continue;
      set(g, x, y, highContrast ? 'k' : (darker[skin] ?? skin));
    }
  }
  // The face: two round eyes and a wide gentle smile, lit from inside.
  const face = highContrast ? 'g' : glow ? 'c' : '7';
  const rim = highContrast ? 'g' : glow ? '7' : '6';
  const eye = ['.ff.', 'ffff', 'ffff', '.rr.'];
  const smile = ['f..........f', 'rf........fr', '.rffffffffr.', '..rrffffrr..'];
  const stampFace = (x0: number, y0: number, rows: readonly string[]): void =>
    rows.forEach((row, dy) =>
      [...row].forEach((ch, dx) => {
        if (ch === 'f') set(g, x0 + dx, y0 + dy, face);
        else if (ch === 'r') set(g, x0 + dx, y0 + dy, rim);
      }),
    );
  stampFace(7, 11, eye);
  stampFace(17, 11, eye);
  stampFace(8, 18, smile);
  // The stalk and a small leaf on top (each keeps a lit core inside its outline).
  for (let y = 0; y <= 5; y++) for (let x = 12; x <= 15; x++) set(g, x, y, x === 13 ? 'j' : 'n');
  for (let y = 1; y <= 5; y++) for (let x = 16; x <= 20; x++) if (Math.abs(x - 18) + Math.abs(y - 3) <= 2) set(g, x, y, y < 3 ? 'j' : 'n');
  inkOutline4(g);
  return toSprite(g);
}

/**
 * The Pumpkin_Catch_Tiles: `basketBack`, `basketFront`, `plank` (tileable),
 * `post`, `marker`. The trapdoor and the glow over its span are built per width
 * with `trapdoorSprite` and `catchZoneSprite`; the halo with `nowHaloSprite`.
 */
const BASKET_HC = Object.freeze({ back: buildBasketBack(true), front: buildBasketFront(true) });

/** The basket's back or front half to draw: the woven tile, or the calm high-contrast basket. */
export function basketSprite(half: 'back' | 'front', highContrast: boolean): Sprite {
  if (highContrast) return BASKET_HC[half];
  return half === 'back' ? PUMPKIN_CATCH_TILES.basketBack : PUMPKIN_CATCH_TILES.basketFront;
}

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
  /** The rolling pumpkin's square (`rollingPumpkinSprite`). */
  pumpkin: Object.freeze({ size: ROLLING }),
  marker: Object.freeze({ w: MARKER.rows[0]!.length, h: MARKER.rows.length }),
  plank: Object.freeze({ w: PLANK_W, h: PLANK_H }),
  post: Object.freeze({ w: POST_W, h: POST_H }),
  door: Object.freeze({ h: DOOR_H, openH: DOOR_H + LEAF_DROP, minW: MIN_DOOR_W }),
  zone: Object.freeze({ h: ZONE_H, tickH: TICK_H }),
  halo: Object.freeze({ size: HALO }),
});

/**
 * Magic Pot tiles: the six ingredients the ghost wishes for, the friendly
 * cauldron with its potion and bubbles, the thought bubble, the ingredient
 * cupboard (its cubbies, the warm light of the lit cubby, the little doors of
 * the shut ones, the dimming of the waiting help and the label cards), the
 * shine of the help, the splash, the witch's hat and the rainbow of the
 * finale, and the wiggle of an ingredient that was not wanted.
 *
 * Pure data and functions: no DOM, no Phaser. Every sprite is `{ rows }` of
 * game sprite characters (`GAME_SPRITE_PALETTE`); a renderer turns it into a
 * texture with `lookTextureData`. All art is original.
 *
 * Art direction (the "Game art" rules of the design system): one 1-px `ink`
 * outline round every object, moonlight from the top-left (light on the
 * upper-left, the body mid, shadow on the lower-right), a 3-tone ramp per
 * material with at most one highlight cluster, glows in ordered dither that
 * never pulse. The ingredients are big, simple shapes with a different
 * colour each, so a child with poor vision can tell them apart; each has a
 * high-contrast version (white, yellow or orange with black detail).
 *
 * Char legend: k ink  d indigoDeep  i indigo  u dusk  p periwinkle  q plum
 *              l lilac  v lavender  c cream  g gold  o pumpkin  e ember  m mint
 *              w wood  b woodDark  h woodLight  r mossShade  n mossMid
 *              j mossLight  4 warmDeep  5 warmShade  6 warmMid  7 warmLight
 *
 * _Requirements: magic-pot 2.4, 4.1, 5.4, 6.1-6.6_
 */

import type { AnimSpec } from '../console/art/motion';
import type { Sprite } from '../console/art/sprites';
import { tightTextSprite } from './night-world';
import { animalOfReveal } from './scene-layout';
import { plateAnimal } from './stickers';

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
function inkOutline4(g: Grid, ink = 'k'): void {
  const edges: Array<[number, number]> = [];
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (!opaque(ch)) return;
      if ([get(g, x - 1, y), get(g, x + 1, y), get(g, x, y - 1), get(g, x, y + 1)].some((n) => !opaque(n))) edges.push([x, y]);
    }),
  );
  for (const [x, y] of edges) set(g, x, y, ink);
}

function toSprite(g: Grid): Sprite {
  return Object.freeze({ rows: Object.freeze(g.map((row) => row.join(''))) });
}

function fromSprite(s: Sprite): Grid {
  return s.rows.map((row) => [...row]);
}

/** The same sprite with some characters swapped (a high-contrast version). */
function swap(s: Sprite, map: Readonly<Record<string, string>>): Sprite {
  return toSprite(fromSprite(s).map((row) => row.map((ch) => map[ch] ?? ch)));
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

/** Inside the ellipse with centre (cx, cy) and radii rx, ry (pixel centres at +0.5). */
function inEllipse(x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean {
  const nx = (x + 0.5 - cx) / rx;
  const ny = (y + 0.5 - cy) / ry;
  return nx * nx + ny * ny <= 1;
}

/** The moonlight, from the upper left and a little in front. */
const LIGHT = (() => {
  const v = [-0.55, -0.62, 0.56];
  const n = Math.hypot(v[0]!, v[1]!, v[2]!);
  return [v[0]! / n, v[1]! / n, v[2]! / n] as const;
})();

/**
 * How lit a point of a round body is (-1..1): the body is an ellipsoid with
 * centre (cx, cy) and radii rx, ry. Outside the ellipse it gives -2.
 */
function roundLight(x: number, y: number, cx: number, cy: number, rx: number, ry: number): number {
  const nx = (x + 0.5 - cx) / rx;
  const ny = (y + 0.5 - cy) / ry;
  const d = nx * nx + ny * ny;
  if (d > 1) return -2;
  const nz = Math.sqrt(1 - d);
  return nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
}

/** A 3-tone ramp plus a highlight: the tone of a lit value (-1..1). */
interface Ramp {
  readonly shadow: string;
  readonly mid: string;
  readonly light: string;
  readonly glint: string;
}

function tone(ramp: Ramp, lit: number, glintAt = 0.93, lightAt = 0.6, midAt = 0.12): string {
  if (lit >= glintAt) return ramp.glint;
  if (lit >= lightAt) return ramp.light;
  if (lit >= midAt) return ramp.mid;
  return ramp.shadow;
}

// ---------------------------------------------------------------------------
// The ingredients
// ---------------------------------------------------------------------------

/** The six ingredients, in the order of the shared art (the game picks its own wish order). */
export const MAGIC_POT_INGREDIENTS = Object.freeze(['pumpkin', 'apple', 'star', 'candy', 'mushroom', 'acorn'] as const);
export type MagicPotIngredient = (typeof MAGIC_POT_INGREDIENTS)[number];

/**
 * Every ingredient is drawn on a square of this size and stands on its bottom
 * row; the scene places it by its ink (`ingredientOffsetIn`), in the middle of
 * its cubby's window.
 */
export const INGREDIENT_SIZE = 32;
const S = INGREDIENT_SIZE;

/** A round, ribbed pumpkin with a curly wood stem and a leaf. */
function buildPumpkin(): Sprite {
  const g = blank(S, S);
  const ramp: Ramp = { shadow: 'e', mid: 'o', light: '6', glint: '7' };
  // Three lobes: the side lobes behind, the middle lobe in front.
  const lobes: ReadonlyArray<readonly [number, number, number, number]> = [
    [9.5, 22.4, 8.8, 9.6],
    [22.5, 22.4, 8.8, 9.6],
    [16, 21.9, 7.6, 10.2],
  ];
  for (let y = 8; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let ch = T;
      for (const [cx, cy, rx, ry] of lobes) {
        const lit = roundLight(x, y, cx, cy, rx, ry);
        if (lit > -2) ch = tone(ramp, lit * 0.75 + 0.18 - (x - 16) * 0.012);
      }
      set(g, x, y, ch);
    }
  }
  // The seams where the middle lobe meets the side lobes.
  for (let y = 12; y < S - 1; y++) {
    for (const [cx, , rx] of [lobes[2]!]) {
      const edgeL = Math.round(cx - rx * Math.sqrt(Math.max(0, 1 - ((y + 0.5 - 21.9) / 10.2) ** 2)));
      const edgeR = Math.round(cx + rx * Math.sqrt(Math.max(0, 1 - ((y + 0.5 - 21.9) / 10.2) ** 2))) - 1;
      if (y > 14 && y < 30) {
        set(g, edgeL, y, 'e');
        set(g, edgeR, y, 'e');
      }
    }
  }
  // The stem: a short curly wood stem, lit on its left.
  const stem: ReadonlyArray<readonly [number, number, string]> = [
    [15, 7, 'h'], [16, 7, 'w'], [17, 7, 'b'],
    [15, 8, 'h'], [16, 8, 'w'], [17, 8, 'b'],
    [15, 9, 'h'], [16, 9, 'w'], [17, 9, 'b'],
    [15, 10, 'h'], [16, 10, 'w'], [17, 10, 'b'],
    [15, 11, 'h'], [16, 11, 'w'], [17, 11, 'b'],
    [16, 6, 'h'], [17, 6, 'w'], [18, 5, 'h'], [19, 5, 'w'],
  ];
  for (const [x, y, ch] of stem) set(g, x, y, ch);
  // A small leaf on the right of the stem.
  for (let y = 5; y < 12; y++) {
    for (let x = 18; x < 27; x++) {
      if (inEllipse(x, y, 22.5, 8.2, 4.4, 2.6)) set(g, x, y, y < 8 ? 'j' : 'n');
    }
  }
  set(g, 20, 8, 'r');
  set(g, 21, 8, 'r');
  set(g, 22, 8, 'r');
  inkOutline4(g);
  return toSprite(g);
}

/** A round green apple with a dimple, a wood stem and a leaf. */
function buildApple(): Sprite {
  const g = blank(S, S);
  const ramp: Ramp = { shadow: 'r', mid: 'n', light: 'j', glint: 'c' };
  for (let y = 8; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const left = inEllipse(x, y, 11.5, 19.5, 10.2, 11.4);
      const right = inEllipse(x, y, 20.5, 19.5, 10.2, 11.4);
      const lower = inEllipse(x, y, 16, 22, 12.5, 9.6);
      if (!left && !right && !lower) continue;
      // The dimple at the top: a small notch between the two shoulders.
      if (y < 11 && Math.abs(x + 0.5 - 16) < 3) continue;
      const lit = roundLight(x, y, 15, 19.5, 15.2, 13.5);
      set(g, x, y, tone(ramp, lit, 0.9, 0.55, 0.05));
    }
  }
  // The stem, leaning a little to the right, and a leaf.
  for (const [x, y] of [[15, 6], [16, 6], [16, 7], [16, 8], [16, 9], [16, 10], [15, 11], [16, 11], [17, 5]] as const) {
    set(g, x, y, x === 15 ? 'h' : 'w');
  }
  set(g, 17, 4, 'w');
  for (let y = 2; y < 9; y++) {
    for (let x = 18; x < 28; x++) {
      const u = x + 0.5 - 18;
      const mid = 6.5 - u * 0.45;
      if (Math.abs(y + 0.5 - mid) <= Math.sin((u / 10) * Math.PI) * 2.6) set(g, x, y, y + 0.5 < mid ? 'j' : 'n');
    }
  }
  inkOutline4(g);
  return toSprite(g);
}

/** A plump five-pointed star, faceted: the faces toward the light are bright. */
function buildStar(): Sprite {
  const g = blank(S, S);
  const cx = 16;
  const cy = 19.9;
  const outer = 15.2;
  const inner = 7.2;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outer : inner;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  const inside = (px: number, py: number): boolean => {
    let hit = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]!;
      const [xj, yj] = pts[j]!;
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      if (!inside(px, py)) continue;
      // The facet: which side of the nearest arm's ridge the pixel is on.
      const a = Math.atan2(py - cy, px - cx);
      const k = Math.round((a + Math.PI / 2) / ((2 * Math.PI) / 5));
      const axis = -Math.PI / 2 + k * ((2 * Math.PI) / 5);
      let rel = a - axis;
      while (rel > Math.PI) rel -= 2 * Math.PI;
      while (rel < -Math.PI) rel += 2 * Math.PI;
      const side = rel < 0 ? -1 : 1;
      // The facet's outward normal, tilted toward the side of the ridge.
      const nx = Math.cos(axis + side * 1.1);
      const ny = Math.sin(axis + side * 1.1);
      const lit = nx * LIGHT[0] + ny * LIGHT[1];
      set(g, x, y, lit > 0.45 ? '7' : lit > -0.15 ? 'g' : '6');
    }
  }
  inkOutline4(g);
  return toSprite(g);
}

/** A wrapped sweet lying down: a striped mint middle and two pleated wrapper ends. */
function buildCandy(): Sprite {
  const g = blank(S, S);
  const cx = 16;
  const cy = 23;
  // The wrapper ends: fans from the twists out to the sides.
  for (let y = 14; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const dx = Math.abs(px - cx);
      if (dx < 8 || dx > 15.5) continue;
      const spread = 2 + (dx - 8) * 0.95;
      if (Math.abs(py - cy) > spread) continue;
      const pleat = Math.floor((py - cy + 12) / 3) % 2 === 0;
      const upper = py < cy;
      set(g, x, y, px < cx ? (upper ? 'v' : pleat ? 'p' : 'u') : upper ? 'p' : pleat ? 'u' : 'p');
    }
  }
  // The twists.
  for (const tx of [8, 23]) {
    for (let y = 21; y < 26; y++) set(g, tx, y, 'u');
  }
  // The sweet: diagonal cream stripes on mint, shaded to the lower right.
  for (let y = 14; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const lit = roundLight(x, y, cx, cy, 8.2, 7.6);
      if (lit === -2) continue;
      const stripe = ((x + y) % 6 + 6) % 6 < 2;
      let ch = stripe ? 'c' : 'm';
      if (lit < 0.1) ch = stripe ? 'v' : 'p';
      if (lit > 0.93) ch = 'c';
      set(g, x, y, ch);
    }
  }
  inkOutline4(g);
  return toSprite(g);
}

/** A fairy-tale mushroom: a lilac dome cap with cream spots on a cream stem. */
function buildMushroom(): Sprite {
  const g = blank(S, S);
  const capRamp: Ramp = { shadow: 'q', mid: 'l', light: 'v', glint: 'c' };
  // The stem, a little wider at the foot.
  for (let y = 16; y < S; y++) {
    const half = 4.6 + Math.max(0, y - 25) * 0.45;
    for (let x = 0; x < S; x++) {
      const d = x + 0.5 - 16;
      if (Math.abs(d) > half) continue;
      set(g, x, y, d < -half + 2.2 ? 'c' : d > half - 2.6 ? 'l' : 'v');
    }
  }
  // The shade under the cap on the stem.
  for (let x = 11; x < 22; x++) set(g, x, 17, 'q');
  // The cap: the upper half of an ellipse with a soft rim.
  for (let y = 2; y < 18; y++) {
    for (let x = 0; x < S; x++) {
      if (!inEllipse(x, y, 16, 15.5, 15, 13) || y > 15) continue;
      const lit = roundLight(x, y, 16, 15.5, 15, 13);
      set(g, x, y, tone(capRamp, lit, 0.95, 0.55, 0.0));
    }
  }
  // The rim of the cap: a darker band.
  for (let x = 2; x < 30; x++) set(g, x, 15, 'q');
  for (let x = 1; x < 31; x++) if (get(g, x, 14) !== T && (x < 3 || x > 28)) set(g, x, 15, 'q');
  // Round cream spots.
  for (const [sx, sy, r] of [[9.5, 8.5, 2.4], [18.5, 6.5, 2.1], [23.5, 11.5, 2.2], [13.5, 12.5, 1.6]] as const) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < S; x++) if (opaque(get(g, x, y)) && inEllipse(x, y, sx, sy, r, r)) set(g, x, y, 'c');
    }
  }
  inkOutline4(g);
  return toSprite(g);
}

/** An acorn: a cross-hatched wood cap with a little stalk on a shiny nut. */
function buildAcorn(): Sprite {
  const g = blank(S, S);
  const nutRamp: Ramp = { shadow: 'w', mid: 'h', light: '5', glint: 'c' };
  // The nut: an egg with a small point at the bottom.
  for (let y = 12; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const py = y + 0.5;
      const rx = 9.6 - Math.max(0, py - 24) * 0.55;
      if (!inEllipse(x, y, 16, 21, rx, 10.5)) continue;
      set(g, x, y, tone(nutRamp, roundLight(x, y, 16, 20, 10, 11), 0.9, 0.5, 0.02));
    }
  }
  set(g, 15, 31, 'w');
  set(g, 16, 31, 'w');
  // The cap: a wide dome with a rim, hatched in a diamond grid.
  for (let y = 4; y < 17; y++) {
    for (let x = 0; x < S; x++) {
      const dome = inEllipse(x, y, 16, 15, 12.4, 10.5) && y <= 14;
      const rim = y >= 13 && y <= 16 && Math.abs(x + 0.5 - 16) <= 12.2 - (y - 13) * 0.6;
      if (!dome && !rim) continue;
      const lit = roundLight(x, y, 16, 15, 12.4, 10.5);
      const hatch = (x + y) % 4 === 0 || (x - y + 64) % 4 === 0;
      let ch = lit > 0.55 ? 'h' : lit > 0.05 ? 'w' : 'b';
      if (hatch) ch = ch === 'h' ? 'w' : 'b';
      if (rim && y >= 15) ch = hatch ? 'b' : 'w';
      set(g, x, y, ch);
    }
  }
  // The stalk.
  for (const [x, y, ch] of [[16, 1, 'w'], [16, 2, 'w'], [17, 2, 'b'], [16, 3, 'h'], [17, 3, 'w'], [16, 4, 'h'], [17, 4, 'w']] as const) {
    set(g, x, y, ch);
  }
  inkOutline4(g);
  return toSprite(g);
}

const INGREDIENT_ART: Readonly<Record<MagicPotIngredient, Sprite>> = Object.freeze({
  pumpkin: buildPumpkin(),
  apple: buildApple(),
  star: buildStar(),
  candy: buildCandy(),
  mushroom: buildMushroom(),
  acorn: buildAcorn(),
});

/**
 * The high-contrast swaps per ingredient: a clear silhouette in white, yellow
 * or orange (`cream`, `gold`, `pumpkin` there) with black detail (`ink`).
 */
const INGREDIENT_HC_SWAPS: Readonly<Record<MagicPotIngredient, Readonly<Record<string, string>>>> = Object.freeze({
  pumpkin: { e: 'k', o: 'o', '6': 'o', '7': 'o', h: 'c', w: 'c', b: 'c', j: 'g', n: 'g', r: 'k' },
  apple: { r: 'c', n: 'c', j: 'c', c: 'c', h: 'g', w: 'g', b: 'g' },
  star: { '6': 'g', g: 'g', '7': 'g' },
  candy: { m: 'c', c: 'k', v: 'g', p: 'g', u: 'o' },
  mushroom: { q: 'k', l: 'g', v: 'g', c: 'c' },
  acorn: { w: 'o', h: 'o', '5': 'o', c: 'o', b: 'k' },
});

const INGREDIENT_HC: Readonly<Record<MagicPotIngredient, Sprite>> = Object.freeze(
  Object.fromEntries(
    MAGIC_POT_INGREDIENTS.map((kind) => {
      let sprite = swap(INGREDIENT_ART[kind], INGREDIENT_HC_SWAPS[kind]);
      if (kind === 'mushroom') {
        // The stem white below the yellow cap; the cap's spots stay white.
        const g = fromSprite(sprite);
        for (let y = 16; y < S; y++) for (let x = 0; x < S; x++) if (get(g, x, y) === 'g') set(g, x, y, 'c');
        sprite = toSprite(g);
      }
      if (kind === 'acorn') {
        // The cap white with black hatching, over the orange nut.
        const g = fromSprite(sprite);
        for (let y = 4; y < 17; y++) for (let x = 0; x < S; x++) if (get(g, x, y) === 'o') set(g, x, y, 'c');
        sprite = toSprite(g);
      }
      return [kind, sprite];
    }),
  ) as Record<MagicPotIngredient, Sprite>,
);

/** An ingredient's picture, 32 x 32, standing on its bottom row; high contrast gives its silhouette version. */
export function ingredientSprite(kind: MagicPotIngredient, highContrast: boolean): Sprite {
  return highContrast ? INGREDIENT_HC[kind] : INGREDIENT_ART[kind];
}

/** An ingredient's picture twice as big (each art px a 2 x 2 block), for the thought bubble. */
export function bigIngredientSprite(kind: MagicPotIngredient, highContrast: boolean): Sprite {
  const src = ingredientSprite(kind, highContrast);
  const rows: string[] = [];
  for (const row of src.rows) {
    const wide = [...row].map((ch) => ch + ch).join('');
    rows.push(wide, wide);
  }
  return Object.freeze({ rows: Object.freeze(rows) });
}

/** A box in a sprite, in art px: its top-left and its size. */
export interface IngredientInkBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const INK_BOXES: Readonly<Record<MagicPotIngredient, IngredientInkBox>> = Object.freeze(
  Object.fromEntries(
    MAGIC_POT_INGREDIENTS.map((kind) => {
      let left = S;
      let right = -1;
      let top = S;
      let bottom = -1;
      INGREDIENT_ART[kind].rows.forEach((row, y) =>
        [...row].forEach((ch, x) => {
          if (!opaque(ch)) return;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }),
      );
      return [kind, Object.freeze({ x: left, y: top, w: right - left + 1, h: bottom - top + 1 })];
    }),
  ) as Record<MagicPotIngredient, IngredientInkBox>,
);

/**
 * The box round an ingredient's ink in its 32 x 32 frame. The high-contrast
 * picture has the same silhouette, so the box is the same in both modes.
 */
export function ingredientInkBox(kind: MagicPotIngredient): IngredientInkBox {
  return INK_BOXES[kind];
}

/**
 * Where an ingredient's frame goes (its top-left, from the top-left of an
 * area `w` x `h`) so that its ink sits in the middle of the area, both ways:
 * `scale` 1 for the picture in a cubby's window, 2 for the big picture in the
 * thought bubble. Whole pixels; an odd spare pixel goes below and right.
 */
export function ingredientOffsetIn(kind: MagicPotIngredient, w: number, h: number, scale: 1 | 2 = 1): { readonly x: number; readonly y: number } {
  const ink = INK_BOXES[kind];
  return {
    x: Math.floor((w - ink.w * scale) / 2) - ink.x * scale,
    y: Math.floor((h - ink.h * scale) / 2) - ink.y * scale,
  };
}

// ---------------------------------------------------------------------------
// The cauldron and the potion
// ---------------------------------------------------------------------------

const POT_W = 68;
const POT_H = 56;
/** The rim of the cauldron (a thick round lip) and its mouth (the potion's surface): centre and radii. */
const RIM = Object.freeze({ cx: 34, cy: 10.5, rx: 33.5, ry: 10 });
const MOUTH = Object.freeze({ cx: 34, cy: 10, rx: 27, ry: 6 });
/** The belly under the rim. */
const BELLY = Object.freeze({ cx: 34, cy: 31, rx: 32.5, ry: 21 });

const inMouthAt = (x: number, y: number): boolean => inEllipse(x, y, MOUTH.cx, MOUTH.cy, MOUTH.rx + 0.5, MOUTH.ry + 0.6);
const inRimAt = (x: number, y: number): boolean => inEllipse(x, y, RIM.cx, RIM.cy, RIM.rx, RIM.ry) && !inMouthAt(x, y);

/** A round iron cauldron with a thick rim, a gold band with rivets, three stubby feet and a happy sleepy face. */
function buildCauldron(): Sprite {
  const g = blank(POT_W, POT_H);
  const iron: Ramp = { shadow: 'd', mid: 'i', light: 'u', glint: 'p' };
  // Feet first, so the body sits on them.
  for (const fx of [12, 30, 48]) {
    for (let y = POT_H - 7; y < POT_H; y++) {
      for (let x = fx; x < fx + 8; x++) set(g, x, y, x === fx + 1 ? 'u' : x >= fx + 6 ? 'd' : 'i');
    }
  }
  // The belly.
  for (let y = 10; y < POT_H - 3; y++) {
    for (let x = 0; x < POT_W; x++) {
      const lit = roundLight(x, y, BELLY.cx, BELLY.cy, BELLY.rx, BELLY.ry);
      if (lit === -2) continue;
      set(g, x, y, tone(iron, lit, 0.93, 0.62, 0.22));
    }
  }
  // The gold band round the belly, following its curve, with cream rivets.
  for (let x = 0; x < POT_W; x++) {
    const u = (x + 0.5 - BELLY.cx) / BELLY.rx;
    if (Math.abs(u) > 1) continue;
    const sag = Math.round(3 * (1 - u * u));
    for (let b = 0; b < 4; b++) {
      const y = 23 + sag + b;
      if (!opaque(get(g, x, y))) continue;
      const lit = roundLight(x, y, BELLY.cx, BELLY.cy, BELLY.rx, BELLY.ry);
      set(g, x, y, b === 0 ? (lit > 0.5 ? '7' : 'g') : b === 3 ? '5' : lit > 0.15 ? 'g' : '6');
    }
    if (x % 10 === 6 && Math.abs(u) < 0.85) set(g, x, 25 + sag, 'c');
  }
  // The rim: a thick round lip, lit on its top.
  for (let y = 0; y < 22; y++) {
    for (let x = 0; x < POT_W; x++) {
      if (!inRimAt(x, y)) continue;
      const top = y + 0.5 < RIM.cy;
      const lit = roundLight(x, y, RIM.cx, RIM.cy, RIM.rx, RIM.ry);
      set(g, x, y, top ? (lit > 0.55 ? 'p' : 'u') : lit > 0.5 ? 'u' : lit > 0.05 ? 'i' : 'd');
    }
  }
  // The dark inside of the mouth (the potion covers most of it).
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < POT_W; x++) if (inMouthAt(x, y)) set(g, x, y, y + 0.5 < MOUTH.cy ? 'k' : 'd');
  }
  // A happy sleepy face under the band: closed eyes, blush, a small smile.
  const face: ReadonlyArray<readonly [number, number, string]> = [
    [23, 36, 'v'], [24, 35, 'v'], [25, 35, 'v'], [26, 35, 'v'], [27, 36, 'v'],
    [41, 36, 'v'], [42, 35, 'v'], [43, 35, 'v'], [44, 35, 'v'], [45, 36, 'v'],
    [20, 39, 'q'], [21, 39, 'q'], [22, 39, 'q'], [46, 39, 'q'], [47, 39, 'q'], [48, 39, 'q'],
    [31, 40, 'v'], [32, 41, 'v'], [33, 41, 'v'], [34, 41, 'v'], [35, 41, 'v'], [36, 41, 'v'], [37, 40, 'v'],
  ];
  for (const [x, y, ch] of face) set(g, x, y, ch);
  inkOutline4(g);
  // An ink line under the rim, where it overhangs the belly, and round the mouth.
  for (let x = 0; x < POT_W; x++) {
    for (let y = 1; y < 24; y++) {
      const rimHere = inEllipse(x, y, RIM.cx, RIM.cy, RIM.rx, RIM.ry);
      if (rimHere && !inEllipse(x, y + 1, RIM.cx, RIM.cy, RIM.rx, RIM.ry) && opaque(get(g, x, y + 1))) set(g, x, y + 1, 'k');
    }
  }
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < POT_W; x++) {
      if (!inMouthAt(x, y)) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inMouthAt(x + dx!, y + dy!))) set(g, x, y, 'k');
    }
  }
  return toSprite(g);
}

const CAULDRON = buildCauldron();
/** High contrast: black with a white outline and a white rim, the band yellow, the face white. */
const CAULDRON_HC = (() => {
  const g = fromSprite(CAULDRON);
  const h = g.length;
  const w = g[0]?.length ?? 0;
  const out = blank(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = get(g, x, y);
      if (!opaque(ch)) continue;
      const outside = [get(g, x - 1, y), get(g, x + 1, y), get(g, x, y - 1), get(g, x, y + 1)].some((n) => !opaque(n));
      let next = 'k';
      if (outside) next = 'c';
      else if (ch === 'k') next = 'k';
      else if (inRimAt(x, y)) next = 'c';
      else if (ch === 'g' || ch === '7' || ch === '6' || ch === '5') next = 'g';
      else if (ch === 'c' || ch === 'v' || ch === 'q') next = 'c';
      set(out, x, y, next);
    }
  }
  return toSprite(out);
})();

/** The cauldron, 68 x 56; the potion (`potionSprite`) is drawn over its mouth at `MAGIC_POT_METRICS.potion`. */
export function cauldronSprite(highContrast: boolean): Sprite {
  return highContrast ? CAULDRON_HC : CAULDRON;
}

/** What colour the potion has: the last ingredient in it, plain water at the start, the rainbow at the end. */
export type PotionColour = MagicPotIngredient | 'water' | 'rainbow';

/** The potion's tones per colour: shadow, mid, light. */
const POTION_TONES: Readonly<Record<Exclude<PotionColour, 'rainbow'>, readonly [string, string, string]>> = Object.freeze({
  water: ['p', 'v', 'c'],
  pumpkin: ['e', 'o', '6'],
  apple: ['r', 'n', 'j'],
  star: ['6', 'g', '7'],
  candy: ['p', 'm', 'c'],
  mushroom: ['q', 'l', 'v'],
  acorn: ['w', 'h', '5'],
});

/** The rainbow's bands, outer to inner. */
const RAINBOW_BANDS = Object.freeze(['e', 'o', 'g', 'j', 'm', 'p', 'l']);

const POTION_W = 56;
const POTION_H = 18;
/** Where the potion's surface lies in its sprite (the bubbles rise above it). */
const SURFACE = Object.freeze({ cx: 28, cy: 12.5, rx: 26.5, ry: 5.6 });

/** The bubbles on the potion per frame: centre x, centre y, radius. */
const BUBBLES: readonly (ReadonlyArray<readonly [number, number, number]>)[] = [
  [[14.5, 10.5, 2.6], [33.5, 12.5, 1.8], [41.5, 9.5, 2.2]],
  [[20.5, 10.0, 2.2], [29.5, 8.5, 2.8], [45.5, 12.5, 1.8]],
];

/**
 * The potion in the cauldron's mouth, 56 x 18: its surface lit on the far
 * side, with two or three round bubbles on it; `frame` 0 or 1 moves the
 * bubbles (`POTION_BUBBLE_ANIM`, 2 changes a second, same colours). `rainbow`
 * paints the surface in the rainbow's bands. High contrast: a yellow surface
 * with black-rimmed white bubbles.
 */
export function potionSprite(colour: PotionColour, frame: number, highContrast: boolean): Sprite {
  const g = blank(POTION_W, POTION_H);
  const f = ((Math.trunc(Number.isFinite(frame) ? frame : 0) % 2) + 2) % 2;
  const tones = colour === 'rainbow' ? null : POTION_TONES[colour];
  for (let y = 0; y < POTION_H; y++) {
    for (let x = 0; x < POTION_W; x++) {
      if (!inEllipse(x, y, SURFACE.cx, SURFACE.cy, SURFACE.rx, SURFACE.ry)) continue;
      if (highContrast) {
        set(g, x, y, 'g');
        continue;
      }
      if (tones === null) {
        const band = Math.floor((x + 0.5 + (y - SURFACE.cy) * 2) / 8);
        set(g, x, y, RAINBOW_BANDS[((band % RAINBOW_BANDS.length) + RAINBOW_BANDS.length) % RAINBOW_BANDS.length]!);
        continue;
      }
      // The far half of the surface catches the light; a glint line runs along it.
      const ny = (y + 0.5 - SURFACE.cy) / SURFACE.ry;
      const nx = (x + 0.5 - SURFACE.cx) / SURFACE.rx;
      let ch = ny < -0.35 ? tones[2] : ny > 0.55 || nx > 0.8 ? tones[0] : tones[1];
      if (ny < -0.35 && nx > -0.55 && nx < -0.1 && bayer(x, y) < 0.5) ch = tones[2];
      set(g, x, y, ch);
    }
  }
  for (const [bx, by, r] of BUBBLES[f]!) {
    for (let y = 0; y < POTION_H; y++) {
      for (let x = 0; x < POTION_W; x++) {
        if (!inEllipse(x, y, bx, by, r, r)) continue;
        const rim = !inEllipse(x, y, bx, by, r - 1, r - 1);
        const glint = x + 0.5 < bx && y + 0.5 < by && !rim;
        if (highContrast) set(g, x, y, rim ? 'k' : 'c');
        else if (tones === null) set(g, x, y, rim ? 'k' : glint ? 'c' : 'v');
        else set(g, x, y, rim ? 'k' : glint ? 'c' : tones[2]);
      }
    }
  }
  return toSprite(g);
}

/** The splash as an ingredient lands, 3 frames of 28 x 14: a ripple, a crown of drops, the drops falling back. */
export function splashSprite(colour: PotionColour, frame: number, highContrast: boolean): Sprite {
  const w = 28;
  const h = 14;
  const g = blank(w, h);
  const f = Math.max(0, Math.min(2, Math.trunc(Number.isFinite(frame) ? frame : 0)));
  const body = highContrast ? 'g' : colour === 'rainbow' ? 'g' : POTION_TONES[colour][2];
  // A ripple of two small drops, then the crown, then the drops falling back.
  const drops: readonly (ReadonlyArray<readonly [number, number, number]>)[] = [
    [[10.5, 11.5, 1.6], [17.5, 11.5, 1.6]],
    [[8.5, 8.5, 2.2], [14, 5.5, 2.6], [19.5, 8.5, 2.2]],
    [[3.5, 9.5, 2], [10.5, 5.5, 2], [17.5, 5.5, 2], [24.5, 9.5, 2]],
  ];
  for (const [cx, cy, r] of drops[f]!) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inEllipse(x, y, cx, cy, r, r)) set(g, x, y, body);
  }
  inkOutline4(g);
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// The thought bubble
// ---------------------------------------------------------------------------

/** The puffs round a bubble `w` x `h`: centre x, centre y, radius (big round puffs, like a little cloud). */
function bubblePuffs(w: number, h: number): Array<readonly [number, number, number]> {
  const puffs: Array<readonly [number, number, number]> = [];
  const r = 11;
  const across = Math.max(2, Math.round((w - 2 * r) / 19));
  for (let i = 0; i <= across; i++) {
    const x = r + ((w - 2 * r) * i) / across;
    puffs.push([x, r, r - (i % 2) * 1.5]);
    puffs.push([x, h - r, r - ((i + 1) % 2) * 1.5]);
  }
  const down = Math.max(1, Math.round((h - 2 * r) / 19));
  for (let i = 1; i < down; i++) {
    const y = r + ((h - 2 * r) * i) / down;
    puffs.push([r, y, r - 1]);
    puffs.push([w - r, y, r - 1]);
  }
  return puffs;
}

/**
 * A thought bubble `w` x `h` (at least 40 x 40): a cream cloud of big round
 * puffs, a soft `lavender` shade along its lower and right edge,
 * one `ink` outline. High contrast: `highContrastBubble` of it.
 */
export function thoughtBubbleSprite(width: number, height: number): Sprite {
  const w = Math.max(40, Math.round(Number.isFinite(width) ? width : 40));
  const h = Math.max(40, Math.round(Number.isFinite(height) ? height : 40));
  const g = blank(w, h);
  const puffs = bubblePuffs(w, h);
  const inside = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const px = x + 0.5;
    const py = y + 0.5;
    if (px > 7 && px < w - 7 && py > 7 && py < h - 7) return true;
    return puffs.some(([cx, cy, r]) => (px - cx) ** 2 + (py - cy) ** 2 <= r * r);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y)) set(g, x, y, 'c');
  // The soft shade along the lower and right edge.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x + 3, y + 3) || !inside(x + 2, y + 4)) set(g, x, y, 'v');
    }
  }
  inkOutline4(g);
  return toSprite(g);
}

/**
 * The high-contrast version of a bubble or a tail puff: black inside a white
 * outline, so the wish shows exactly as it does in its black cubby.
 */
export function highContrastBubble(sprite: Sprite): Sprite {
  return swap(sprite, { c: 'k', v: 'k', k: 'c' });
}

/** The bubble's tail, smallest first: three little round puffs from the ghost's head up to the bubble. */
export const BUBBLE_TAIL: readonly Sprite[] = Object.freeze(
  [5, 7, 9].map((d) => {
    const g = blank(d, d);
    const c = d / 2;
    for (let y = 0; y < d; y++) {
      for (let x = 0; x < d; x++) {
        if (!inEllipse(x, y, c, c, c, c)) continue;
        set(g, x, y, x + y > d ? 'v' : 'c');
      }
    }
    inkOutline4(g);
    return toSprite(g);
  }),
);

// ---------------------------------------------------------------------------
// The ingredient cupboard
// ---------------------------------------------------------------------------

/** Cubbies of the cupboard, their inner size, the posts between them and the boards. */
const CUBBIES = 4;
const CUBBY_W = 52;
const CUBBY_H = 44;
const POST = 8;
const TOP_H = 9;
const FLOOR_H = 5;
const DRAWER_H = 26;
const CUP_W = CUBBIES * CUBBY_W + (CUBBIES + 1) * POST;
const CUP_H = TOP_H + CUBBY_H + FLOOR_H + DRAWER_H;
/** The label card on a drawer. */
const CARD_H = 22;

/** The cubby `i`'s inner rect in the cupboard sprite. */
function cubbyRect(i: number): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  return { x: POST + i * (CUBBY_W + POST), y: TOP_H, w: CUBBY_W, h: CUBBY_H };
}

/**
 * The cupboard, 248 x 84: a wood frame with a lit top board and a cornice,
 * four cubbies with dark backs (so each ingredient stands out), a shelf board
 * under them and a row of drawers, each with a brass label holder and a knob.
 * High contrast: a white frame on black.
 */
function buildCupboard(): Sprite {
  const g = blank(CUP_W, CUP_H);
  for (let y = 0; y < CUP_H; y++) for (let x = 0; x < CUP_W; x++) set(g, x, y, 'w');
  // The top board: a lit cornice.
  for (let x = 0; x < CUP_W; x++) {
    set(g, x, 1, 'c');
    set(g, x, 2, 'h');
    set(g, x, 3, 'h');
    set(g, x, TOP_H - 3, 'b');
    set(g, x, TOP_H - 2, 'b');
  }
  // The posts: lit on the left, shaded on the right.
  for (let i = 0; i <= CUBBIES; i++) {
    const x0 = i * (CUBBY_W + POST);
    for (let y = TOP_H; y < TOP_H + CUBBY_H + FLOOR_H; y++) {
      set(g, x0 + 1, y, 'h');
      set(g, x0 + POST - 2, y, 'b');
    }
  }
  // The cubbies: a dark back, a shadow under the top board, a lit floor edge.
  for (let i = 0; i < CUBBIES; i++) {
    const r = cubbyRect(i);
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const fromTop = y - r.y;
        const fromLeft = x - r.x;
        let ch = 'b';
        if (fromTop < 4 || fromLeft < 3) ch = 'k';
        else if ((x - r.x) % 13 === 12) ch = 'k';
        set(g, x, y, ch);
      }
    }
    for (let x = r.x - 1; x < r.x + r.w + 1; x++) {
      set(g, x, r.y + r.h, 'h');
      set(g, x, r.y + r.h + 1, 'w');
    }
  }
  // The shelf board under the cubbies.
  for (let x = 0; x < CUP_W; x++) {
    set(g, x, TOP_H + CUBBY_H + FLOOR_H - 2, 'b');
    set(g, x, TOP_H + CUBBY_H + FLOOR_H - 1, 'k');
  }
  // The drawers: one under each cubby, with a lit top edge, a brass holder and a knob.
  const dy0 = TOP_H + CUBBY_H + FLOOR_H;
  for (let i = 0; i < CUBBIES; i++) {
    const r = cubbyRect(i);
    const x0 = r.x - 2;
    const x1 = r.x + r.w + 2;
    for (let y = dy0 + 2; y < CUP_H; y++) {
      for (let x = x0; x < x1; x++) {
        const edge = y === dy0 + 2 || x === x0 || x === x1 - 1;
        set(g, x, y, edge ? 'k' : y === dy0 + 3 || x === x0 + 1 ? 'h' : x === x1 - 2 ? 'b' : 'w');
      }
    }
    // The brass label holder: a gold frame round the card's place.
    const cx = r.x + Math.floor(r.w / 2);
    const hy = dy0 + 3;
    for (let y = hy; y < hy + CARD_H; y++) {
      for (let x = cx - 14; x < cx + 14; x++) {
        const edge = y === hy || y === hy + CARD_H - 1 || x === cx - 14 || x === cx + 13;
        if (edge) set(g, x, y, y === hy || x === cx - 14 ? 'g' : '5');
        else set(g, x, y, 'b');
      }
    }
    // The knob under the holder.
    for (const [x, y, ch] of [[cx - 2, CUP_H - 1, 'g'], [cx - 1, CUP_H - 1, 'g'], [cx, CUP_H - 1, 'g'], [cx + 1, CUP_H - 1, '5']] as const) {
      set(g, x, y, ch);
    }
  }
  // The outer outline.
  for (let x = 0; x < CUP_W; x++) {
    set(g, x, 0, 'k');
  }
  for (let y = 0; y < CUP_H; y++) {
    set(g, 0, y, 'k');
    set(g, CUP_W - 1, y, 'k');
  }
  return toSprite(g);
}

const CUPBOARD = buildCupboard();
const CUPBOARD_HC = (() => {
  const g = fromSprite(CUPBOARD);
  const out = g.map((row, y) =>
    row.map((ch, x) => {
      if (!opaque(ch)) return ch;
      if (ch === 'g' || ch === '5') return 'g';
      if (ch === 'c' || ch === 'h') return 'c';
      // The frame's edges white so the cubbies read as boxes; the rest black.
      if (ch === 'k' && (y === 0 || x === 0 || x === row.length - 1)) return 'c';
      return 'k';
    }),
  );
  // Each cubby's outline in white.
  for (let i = 0; i < CUBBIES; i++) {
    const r = cubbyRect(i);
    for (let x = r.x - 1; x <= r.x + r.w; x++) {
      set(out, x, r.y - 1, 'c');
      set(out, x, r.y + r.h, 'c');
    }
    for (let y = r.y - 1; y <= r.y + r.h; y++) {
      set(out, r.x - 1, y, 'c');
      set(out, r.x + r.w, y, 'c');
    }
  }
  return toSprite(out);
})();

/** The ingredient cupboard, 248 x 84 (`MAGIC_POT_METRICS.cupboard`). */
export function cupboardSprite(highContrast: boolean): Sprite {
  return highContrast ? CUPBOARD_HC : CUPBOARD;
}

/**
 * The light of the lit cubby, 52 x 44 over its inside: a warm ordered-dither
 * glow rising from the cubby's floor and a 2-px gold frame inside its edge.
 * Steady: the scene shows it on the lit cubby only, and it moves at most
 * once per dwell. High contrast: a 3-px accent frame and no dither.
 */
export function cubbyLightSprite(highContrast: boolean): Sprite {
  const g = blank(CUBBY_W, CUBBY_H);
  const cx = CUBBY_W / 2;
  const cy = CUBBY_H - 10;
  if (!highContrast) {
    // A lamp-lit back: warm wood, brighter toward the middle, in ordered dither.
    for (let y = 0; y < CUBBY_H; y++) {
      for (let x = 0; x < CUBBY_W; x++) {
        const d = Math.hypot((x + 0.5 - cx) / 30, (y + 0.5 - cy) / 30);
        const light = Math.max(0, 1 - d);
        const b = bayer(x, y);
        let ch = b < 0.5 ? 'h' : 'w';
        if (light > 0.05) ch = b < light * 1.5 ? '5' : 'h';
        if (light > 0.45) ch = b < (light - 0.45) * 2.4 ? '6' : '5';
        if (y < 3) ch = 'w';
        set(g, x, y, ch);
      }
    }
  }
  const frame = highContrast ? 3 : 2;
  for (let y = 0; y < CUBBY_H; y++) {
    for (let x = 0; x < CUBBY_W; x++) {
      const edge = Math.min(x, y, CUBBY_W - 1 - x, CUBBY_H - 1 - y);
      if (edge < frame) set(g, x, y, highContrast ? 'g' : edge === 0 ? 'g' : '7');
    }
  }
  return toSprite(g);
}

/**
 * The little door of a shut cubby, 52 x 44: a wood panel in a lit frame with
 * a carved star and a gold knob. High contrast: black with a white frame, the
 * star and the knob yellow.
 */
export function cubbyDoorSprite(highContrast: boolean): Sprite {
  const g = blank(CUBBY_W, CUBBY_H);
  for (let y = 0; y < CUBBY_H; y++) {
    for (let x = 0; x < CUBBY_W; x++) {
      const edge = Math.min(x, y, CUBBY_W - 1 - x, CUBBY_H - 1 - y);
      let ch = 'w';
      if (edge === 0) ch = 'k';
      else if (edge <= 2) ch = x <= 2 || y <= 2 ? 'h' : 'b';
      else if (edge === 5) ch = x <= 5 || y <= 5 ? 'b' : 'h';
      set(g, x, y, ch);
    }
  }
  // The carved star in the middle of the panel.
  const star = [
    '...k...',
    '..kgk..',
    'kkkgkkk',
    'kgggggk',
    '.kgggk.',
    'kgkkkgk',
    'kk...kk',
  ];
  star.forEach((row, dy) => [...row].forEach((ch, dx) => opaque(ch) && set(g, 22 + dx, 15 + dy, ch)));
  // The knob on the right.
  for (const [x, y, ch] of [[43, 21, 'k'], [44, 21, 'k'], [42, 22, 'k'], [43, 22, 'g'], [44, 22, '5'], [45, 22, 'k'], [43, 23, 'k'], [44, 23, 'k']] as const) {
    set(g, x, y, ch);
  }
  if (!highContrast) return toSprite(g);
  const hc = fromSprite(swap(toSprite(g), { w: 'k', b: 'k', h: 'k', '5': 'g' }));
  for (let y = 1; y < CUBBY_H - 1; y++) {
    for (let x = 1; x < CUBBY_W - 1; x++) {
      if (Math.min(x, y, CUBBY_W - 1 - x, CUBBY_H - 1 - y) === 2) set(hc, x, y, 'c');
    }
  }
  return toSprite(hc);
}

/** The dimming over a cubby that is not wanted while the help waits: an `ink` checker, steady. */
export function cubbyDimSprite(): Sprite {
  const g = blank(CUBBY_W, CUBBY_H);
  for (let y = 0; y < CUBBY_H; y++) for (let x = 0; x < CUBBY_W; x++) if ((x + y) % 2 === 0) set(g, x, y, 'k');
  return toSprite(g);
}

/**
 * A cream label card for a drawer: `text` (a letter or a number) in `ink`,
 * bold at font scale 2, centred on its ink, on a card 22 px tall
 * with a `lavender` shade on its lower and right edge and one `ink` outline.
 * Ink on cream is at least 7:1; in high contrast black on white. An animal
 * reveal (`animal:<id>`) puts the animal on the card at 1x (16 art px), centred
 * on its ink; `highContrast` draws the white high-contrast animal.
 */
export function labelCardSprite(text: string, highContrast = false): Sprite {
  const animal = animalOfReveal(text);
  if (animal !== null) {
    const pic = plateAnimal(animal, 1, highContrast);
    const w = Math.max(20, pic.w + 8);
    const g = blank(w, CARD_H);
    for (let y = 0; y < CARD_H; y++) {
      for (let x = 0; x < w; x++) {
        const edge = x === 0 || y === 0 || x === w - 1 || y === CARD_H - 1;
        set(g, x, y, edge ? 'k' : x === w - 2 || y === CARD_H - 2 ? 'v' : 'c');
      }
    }
    const ox = Math.floor((w - pic.w) / 2);
    const oy = Math.floor((CARD_H - pic.h) / 2);
    for (const [x, y, ch] of pic.pixels) set(g, ox + x, oy + y, ch);
    return toSprite(g);
  }
  const glyphs = tightTextSprite(text, 'k', 2);
  let left = Infinity;
  let right = -1;
  let top = Infinity;
  let bottom = -1;
  glyphs.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (!opaque(ch)) return;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }),
  );
  const inkW = right < 0 ? 0 : right - left + 1;
  const w = Math.max(20, inkW + 10);
  const h = CARD_H;
  const g = blank(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      set(g, x, y, edge ? 'k' : x === w - 2 || y === h - 2 ? 'v' : 'c');
    }
  }
  if (right >= 0) {
    // Centred on its ink both ways, so a mark above a capital and an ogonek stay on the card.
    const ox = Math.floor((w - inkW) / 2) - left;
    const oy = Math.floor((h - (bottom - top + 1)) / 2) - top;
    glyphs.rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (opaque(ch)) set(g, ox + x, oy + y, 'k');
      }),
    );
  }
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// The help, the hat and the rainbow
// ---------------------------------------------------------------------------

const SHINE = 44;

/**
 * The shine of the wanted ingredient after a miss, 44 x 44, its ring centred
 * in the sprite (the scene centres it on the ingredient's ink): a soft
 * ordered-dither ring of light round it and two four-pointed gold sparkles at
 * its upper corners. Steady. High contrast: the sparkles only.
 */
export function shineSprite(highContrast: boolean): Sprite {
  const g = blank(SHINE, SHINE);
  const c = SHINE / 2;
  if (!highContrast) {
    // A soft ring of light round the ingredient (its own outline stays on the dark back).
    for (let y = 0; y < SHINE; y++) {
      for (let x = 0; x < SHINE; x++) {
        const r = Math.hypot(x + 0.5 - c, y + 0.5 - c);
        const light = 1 - Math.abs(r - 17) / 4.5;
        if (light <= 0) continue;
        if (bayer(x, y) < light * 0.9) set(g, x, y, light > 0.6 ? '7' : 'g');
      }
    }
  }
  const sparkle = ['...k...', '..kgk..', '.kg7gk.', 'kg777gk', '.kg7gk.', '..kgk..', '...k...'];
  // At its upper corners, inside the cubby's window when the shine is centred on an ingredient.
  for (const [sx, sy] of [[1, 3], [36, 6]] as const) {
    sparkle.forEach((row, dy) =>
      [...row].forEach((ch, dx) => {
        if (opaque(ch)) set(g, sx + dx, sy + dy, highContrast && ch !== 'k' ? 'g' : ch);
      }),
    );
  }
  return toSprite(g);
}

/** A sparkle of the finale, 2 frames of 7 x 7 (a small and a big one, the same colours). */
export const MAGIC_POT_SPARKLE: readonly Sprite[] = Object.freeze([
  toSprite(['.......', '...k...', '..kgk..', '.kg7gk.', '..kgk..', '...k...', '.......'].map((r) => [...r])),
  toSprite(['...k...', '..kgk..', '.kg7gk.', 'kg7c7gk', '.kg7gk.', '..kgk..', '...k...'].map((r) => [...r])),
]);

const HAT_W = 26;
const HAT_H = 20;

/**
 * The witch's hat the ghost gets in the finale, 26 x 20: a wide lilac brim, a
 * cone with a bent tip, a gold band with a star buckle. The brim's bottom row
 * sits on the ghost's head. High contrast: white with a yellow band.
 */
export function witchHatSprite(highContrast: boolean): Sprite {
  const g = blank(HAT_W, HAT_H);
  // The cone, bending to the right at the tip.
  for (let y = 1; y < HAT_H - 3; y++) {
    const u = (y - 1) / (HAT_H - 5);
    const half = 1 + u * 7.5;
    const lean = Math.round((1 - u) * (1 - u) * 6);
    const cx = 13 + lean;
    for (let x = 0; x < HAT_W; x++) {
      const d = x + 0.5 - cx;
      if (Math.abs(d) > half) continue;
      set(g, x, y, d < -half + 2 ? 'v' : d > half - 2.5 ? 'q' : 'l');
    }
  }
  // The band and its buckle.
  for (let x = 0; x < HAT_W; x++) {
    for (const y of [HAT_H - 6, HAT_H - 5]) if (opaque(get(g, x, y))) set(g, x, y, y === HAT_H - 6 ? '7' : 'g');
  }
  for (const [x, y] of [[12, HAT_H - 7], [13, HAT_H - 7], [12, HAT_H - 4], [13, HAT_H - 4]] as const) set(g, x, y, 'g');
  // The brim.
  for (let y = HAT_H - 4; y < HAT_H; y++) {
    for (let x = 0; x < HAT_W; x++) {
      if (!inEllipse(x, y, 13, HAT_H - 2, 13, 2.6)) continue;
      set(g, x, y, y === HAT_H - 4 ? 'v' : y === HAT_H - 1 ? 'q' : 'l');
    }
  }
  inkOutline4(g);
  const hat = toSprite(g);
  return highContrast ? swap(hat, { v: 'c', l: 'c', q: 'c', '7': 'g' }) : hat;
}

const RAINBOW_RX = 100;
/** The rainbow's right foot stands in the cauldron, its left foot further down behind the cupboard. */
const RAINBOW_RY_RIGHT = 88;
const RAINBOW_RY_LEFT = 132;
const BAND_W = 3;

/**
 * The rainbow of the finale, 200 x 133: an arch of seven bands of 3 px
 * (outer `ember` red to inner `lilac` violet) with one `ink` outline on each
 * side. Its right half falls 88 px to a foot in the cauldron, its left half
 * 132 px to a foot behind the cupboard (two half ellipses that meet level at
 * the top, every band 3 px thick all the way). High contrast: orange, yellow
 * and white bands with black lines between them, outlined in white.
 */
export function rainbowSprite(highContrast: boolean): Sprite {
  const w = 2 * RAINBOW_RX;
  const h = RAINBOW_RY_LEFT + 1;
  const g = blank(w, h);
  const bands = highContrast ? ['o', 'k', 'g', 'k', 'c', 'k', 'g'] : RAINBOW_BANDS;
  const cx = RAINBOW_RX;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ry = x + 0.5 < cx ? RAINBOW_RY_LEFT : RAINBOW_RY_RIGHT;
      const inside = (k: number): boolean => inEllipse(x, y, cx, ry + 0.5, RAINBOW_RX - k * BAND_W, ry - k * BAND_W);
      if (!inside(0) || y + 0.5 > ry + 0.5) continue;
      let k = 0;
      while (k < bands.length && inside(k + 1)) k += 1;
      if (k >= bands.length) continue;
      set(g, x, y, bands[k]!);
    }
  }
  inkOutline4(g, highContrast ? 'c' : 'k');
  // The feet stand on nothing: no outline along their bottom row.
  for (const [x0, x1, y] of [[0, RAINBOW_RX, RAINBOW_RY_LEFT], [RAINBOW_RX, w, RAINBOW_RY_RIGHT]] as const) {
    for (let x = x0; x < x1; x++) {
      const above = get(g, x, y - 1);
      if (opaque(get(g, x, y)) && opaque(above) && above !== 'k' && above !== 'c') set(g, x, y, above);
    }
  }
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// The wiggle, the animations and the metrics
// ---------------------------------------------------------------------------

/** How long a not-wanted ingredient wiggles after a signal. */
export const MAGIC_POT_WIGGLE_MS = 480;

/**
 * The wiggle's sideways offset in whole px `elapsedMs` into it: two quick
 * shakes, 2 px each way, easing out; under reduced motion one still 2-px
 * nudge for the same time. 0 outside the wiggle. A change of place only,
 * never of brightness.
 */
export function wiggleOffset(elapsedMs: number, reducedMotion: boolean): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs >= MAGIC_POT_WIGGLE_MS) return 0;
  if (reducedMotion) return 2;
  const u = elapsedMs / MAGIC_POT_WIGGLE_MS;
  return Math.round(Math.sin(u * Math.PI * 4) * 2.4 * (1 - u * 0.5));
}

/** The bubbles on the potion: 2 frames, 2 changes a second (the colours stay the same). */
export const POTION_BUBBLE_ANIM: AnimSpec = { name: 'potionBubble', frames: 2, fps: 2, idle: true };
/** The finale's sparkles twinkle: 2 frames, 2 changes a second. */
export const MAGIC_POT_SPARKLE_ANIM: AnimSpec = { name: 'magicPotSparkle', frames: 2, fps: 2, idle: true };
/** The splash as an ingredient lands, played once: 3 frames at 8 a second, the same colours. */
export const POTION_SPLASH_ANIM: AnimSpec = { name: 'potionSplash', frames: 3, fps: 8, idle: false };

export const MAGIC_POT_ANIMS: readonly AnimSpec[] = Object.freeze([
  POTION_BUBBLE_ANIM,
  MAGIC_POT_SPARKLE_ANIM,
  POTION_SPLASH_ANIM,
]);

/** Sizes and anchors of the Magic Pot art, in art px. */
export const MAGIC_POT_METRICS = Object.freeze({
  ingredient: INGREDIENT_SIZE,
  cupboard: Object.freeze({
    w: CUP_W,
    h: CUP_H,
    cubbies: CUBBIES,
    cubbyW: CUBBY_W,
    cubbyH: CUBBY_H,
    post: POST,
    top: TOP_H,
    /** The top of the drawers' brass holders: where a label card's top goes. */
    cardY: TOP_H + CUBBY_H + FLOOR_H + 3,
    cardH: CARD_H,
  }),
  cauldron: Object.freeze({ w: POT_W, h: POT_H, mouth: MOUTH }),
  /** Where the potion sprite goes in the cauldron sprite (its top-left), and its size. */
  potion: Object.freeze({ x: Math.round(MOUTH.cx - SURFACE.cx), y: Math.round(MOUTH.cy - SURFACE.cy), w: POTION_W, h: POTION_H }),
  shine: SHINE,
  hat: Object.freeze({ w: HAT_W, h: HAT_H }),
  /** The rainbow's size and the middle of its right foot (in the cauldron), in its sprite. */
  rainbow: Object.freeze({
    w: 2 * RAINBOW_RX,
    h: RAINBOW_RY_LEFT + 1,
    rightFootX: 2 * RAINBOW_RX - Math.floor((RAINBOW_BANDS.length * BAND_W) / 2),
    rightFootY: RAINBOW_RY_RIGHT,
  }),
});

/** The left x of cubby `i` (0..3) inside the cupboard sprite. */
export function cubbyX(i: number): number {
  return cubbyRect(Math.max(0, Math.min(CUBBIES - 1, Math.trunc(i)))).x;
}

/**
 * Which cubbies hold the `count` open slots, left to right: two use the
 * middle cubbies, three the left three, four all of them.
 */
export function openCubbies(count: number): readonly number[] {
  const n = Math.max(1, Math.min(CUBBIES, Math.trunc(Number.isFinite(count) ? count : 2)));
  if (n === 1) return [1];
  if (n === 2) return [1, 2];
  if (n === 3) return [0, 1, 2];
  return [0, 1, 2, 3];
}

/** The progress display's icon, 14 x 14: a little cauldron with a bubble over its mint potion. */
const MAGIC_POT_ICON: Sprite = toSprite(
  [
    '..........kk..',
    '.........kcmk.',
    '....kk....kk..',
    '...kmck.......',
    '.kkkkkkkkkkkk.',
    'kpuuuuuuuuuuik',
    'kkmmmmmmmmmmkk',
    '.kuiiiiiiiidk.',
    'kuiiiiiiiiiddk',
    'kugggggggg6ddk',
    'kuiiiiiiiiiddk',
    '.kuiiiiiiiddk.',
    '..kkdkkkkdkk..',
    '...kk....kk...',
  ].map((r) => [...r]),
);

/** The progress display's icon; in high contrast black with a white outline, the band yellow, the potion white. */
export function magicPotIconSprite(highContrast: boolean): Sprite {
  if (!highContrast) return MAGIC_POT_ICON;
  const g = fromSprite(MAGIC_POT_ICON);
  const out = g.map((row, y) =>
    row.map((ch, x) => {
      if (!opaque(ch)) return ch;
      const edge = [get(g, x - 1, y), get(g, x + 1, y), get(g, x, y - 1), get(g, x, y + 1)].some((n) => !opaque(n));
      if (edge) return 'c';
      if (ch === 'g' || ch === '6') return 'g';
      if (ch === 'm' || ch === 'c' || ch === 'p') return 'c';
      return 'k';
    }),
  );
  return toSprite(out);
}

/** The Magic Pot tiles that are the same for every look and size. */
export const MAGIC_POT_TILES = Object.freeze({
  bubbleTail: BUBBLE_TAIL,
  sparkle: MAGIC_POT_SPARKLE,
  dim: cubbyDimSprite(),
  icon: MAGIC_POT_ICON,
});
export type MagicPotTiles = typeof MAGIC_POT_TILES;

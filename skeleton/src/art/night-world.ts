/**
 * The friendly autumn night of GHOST HOP and CANDLE KEEPER (and later games on
 * the same moonlit row): the sky, the moon, the hills with a cosy cottage,
 * round trees, a picket fence and a pumpkin patch, the ground and the path,
 * the row's Step_Pumpkins and Start_Stump, the Reveal_Clouds and the small
 * particles. Pure data and functions: no DOM, no Phaser, so the module is
 * importable and testable alone. Every sprite is `{ rows }` in the same shape
 * as the console sprite kit; a renderer turns it into a texture with
 * `gameTextureData` from `game-palette.ts`.
 *
 * Art direction ("Moonlit playroom", game scenes): one 1-px `ink` outline on
 * every prop silhouette, one light source (moonlight from the top-left),
 * material colours drawn on their ramp, ordered (Bayer) dithering for the sky,
 * glows and light pools, and never a gradient, alpha edge, blur or
 * anti-aliasing. Every pumpkin smiles with round eyes and no sharp teeth, the
 * trees are round and leafy, the cottage windows are lit: nothing is grim or
 * scary. All art is original.
 *
 * Char legend (game sprite characters, see `game-palette.ts`):
 *   k ink
 *   f mossDeep   r mossShade   n mossMid    j mossLight
 *   s stoneDeep  t stoneShade  x stoneMid   y stoneLight
 *   z nightDeep  1 nightShade  2 nightMid   3 nightLight
 *   4 warmDeep   5 warmShade   6 warmMid    7 warmLight
 *   console tones reused here: c cream  g gold  o pumpkin  e ember  q plum
 *                              l lilac  v lavender  i indigo  m mint
 *                              p periwinkle  w wood  b woodDark  h woodLight
 *
 * Sizes match `scene-layout.ts` ROW_METRICS: a Step_Pumpkin is 44x36, the
 * Start_Stump 36x18, the small pumpkin 14x14; a Reveal_Cloud is
 * `REVEAL_CLOUD.height` tall and `revealCloudWidth(text)` wide.
 *
 * _Requirements: 16.9, 16.10, 16.13, 16.14, 17.1, 17.2, 17.3, 17.5, 17.6, 17.7, 20.7, 22.1-22.6_
 */

import type { AnimSpec } from '../console/art/motion';
import { GLYPHS, GLYPH_H } from '../console/art/font';
import type { Sprite } from '../console/art/sprites';
import type { GameTheme } from './game-palette';
import { HD_GHOST_SHADOWS } from './ghost';
import {
  EDGE_FRAMING,
  MOON_HALO_SIZE,
  MOON_RADIUS,
  MOON_SIZE,
  REVEAL_CLOUD,
  ROW_METRICS,
  revealCloudWidth,
  revealScaleOf,
  tightText,
} from './scene-layout';

const TRANSPARENT = '.';

// ---------------------------------------------------------------------------
// Internal pixel-grid helpers (pure). A grid is rows of single characters.
// ---------------------------------------------------------------------------

type Grid = string[][];

function blank(w: number, h: number): Grid {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => TRANSPARENT));
}

function get(g: Grid, x: number, y: number): string {
  const row = g[y];
  if (row === undefined) return TRANSPARENT;
  return row[x] ?? TRANSPARENT;
}

function set(g: Grid, x: number, y: number, ch: string): void {
  const row = g[y];
  if (row === undefined) return;
  if (x < 0 || x >= row.length) return;
  row[x] = ch;
}

/** Stamp a small pattern at (x0, y0); the pattern's transparent cells pass through. */
function stamp(g: Grid, x0: number, y0: number, pattern: readonly string[]): void {
  for (let y = 0; y < pattern.length; y++) {
    const line = pattern[y];
    if (line === undefined) continue;
    for (let x = 0; x < line.length; x++) {
      const ch = line[x];
      if (ch === undefined || ch === TRANSPARENT || ch === ' ') continue;
      set(g, x0 + x, y0 + y, ch);
    }
  }
}

function isOpaque(ch: string): boolean {
  return ch !== TRANSPARENT && ch !== ' ';
}

/** 4x4 ordered (Bayer) dither thresholds, 0..15, for clean fades. */
const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function bayer4(x: number, y: number): number {
  return (BAYER4[((y % 4) + 4) % 4] ?? [])[((x % 4) + 4) % 4] ?? 0;
}

/**
 * Replace every opaque pixel that touches a transparent pixel (8-neighbour)
 * with `ink`, giving a single 1-px outline around the whole silhouette.
 */
function inkOutline(g: Grid): void {
  const h = g.length;
  const w = g[0]?.length ?? 0;
  const edges: Array<[number, number]> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isOpaque(get(g, x, y))) continue;
      let onEdge = false;
      for (let dy = -1; dy <= 1 && !onEdge; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (!isOpaque(get(g, x + dx, y + dy))) {
            onEdge = true;
            break;
          }
        }
      }
      if (onEdge) edges.push([x, y]);
    }
  }
  for (const [x, y] of edges) set(g, x, y, 'k');
}

function toSprite(g: Grid): Sprite {
  return { rows: g.map((row) => row.join('')) };
}

/**
 * Replace every opaque pixel that shares an edge with a transparent pixel by
 * `ink`: a crisp single-pixel outline whose curves step diagonally.
 */
function inkOutline4(g: Grid): void {
  const edges: Array<[number, number]> = [];
  for (let y = 0; y < g.length; y++) {
    for (let x = 0; x < (g[y]?.length ?? 0); x++) {
      if (!isOpaque(get(g, x, y))) continue;
      if (
        !isOpaque(get(g, x - 1, y)) ||
        !isOpaque(get(g, x + 1, y)) ||
        !isOpaque(get(g, x, y - 1)) ||
        !isOpaque(get(g, x, y + 1))
      ) {
        edges.push([x, y]);
      }
    }
  }
  for (const [x, y] of edges) set(g, x, y, 'k');
}


// ---------------------------------------------------------------------------
// Sky bands and stars
// ---------------------------------------------------------------------------

/**
 * Four 8x8 night-sky tiles, zenith (darkest) to horizon (lightest), each a
 * sparse ordered dither of two neighbouring night-sky tones. Full tiles (no
 * transparency), so they repeat with no seam and use only the night-sky ramp.
 */
const SKY_BAND_0: Sprite = {
  rows: [
    'zzzzzzzz',
    'zzz1zzzz',
    'zzzzzzzz',
    'z1zzzz1z',
    'zzzzzzzz',
    'zzz1zzzz',
    'zzzzzzzz',
    'z1zzzz1z',
  ],
};
const SKY_BAND_1: Sprite = {
  rows: [
    '11z11z11',
    '1z111z11',
    '1111z111',
    'z1111z11',
    '11z11z11',
    '1z111z11',
    '1111z111',
    'z1111z11',
  ],
};
const SKY_BAND_2: Sprite = {
  rows: [
    '22212222',
    '21222212',
    '22212221',
    '12222122',
    '22122222',
    '22212212',
    '21222221',
    '22212122',
  ],
};
const SKY_BAND_3: Sprite = {
  rows: [
    '33323333',
    '33333323',
    '32333333',
    '33332333',
    '33233333',
    '33333332',
    '33323333',
    '32333333',
  ],
};

const SKY_BANDS: readonly Sprite[] = [SKY_BAND_0, SKY_BAND_1, SKY_BAND_2, SKY_BAND_3];

/** A single faint star (1 px, periwinkle). */
const STAR_SMALL: Sprite = { rows: ['p'] };

/** A bright four-point star (3x3, cream with a periwinkle core). */
const STAR_BIG: Sprite = {
  rows: ['.c.', 'cpc', '.c.'],
};

/** Slow twinkle, 2 frames (dim -> bright); star colours only. Frame 0 is calm. */
const STAR_TWINKLE: readonly Sprite[] = [
  { rows: ['...', '.p.', '...'] },
  { rows: ['.c.', 'cpc', '.c.'] },
];

// ---------------------------------------------------------------------------
// The moon: a big friendly face, moonlight from the top-left.
// ---------------------------------------------------------------------------

/** The moon's moonlight direction: from the top-left and a little in front (unit length). */
const MOON_LIGHT = [-0.5, -0.55, 0.67] as const;
/** Soft craters, each a whole-pixel blob one tone darker than the face under it, clear of the features. */
const MOON_CRATERS: ReadonlyArray<readonly [number, number, readonly string[]]> = [
  [9, 10, ['.###.', '#####', '#####', '.###.']],
  [28, 6, ['.##.', '####', '####', '.##.']],
  [7, 31, ['##', '##']],
];
/** One tone darker on the moon ramp (highlight -> body -> shade -> rim). */
const MOON_DARKER: Readonly<Record<string, string>> = { c: '7', '7': 'g', g: '5', '5': '5' };

/**
 * The moon, 48 x 48: a round, glowing face shaded as a sphere for moonlight
 * from the top-left: a `cream` highlight, a `warmLight` body, a `gold` shade
 * and a thin `warmShade` crescent on the lower-right rim, with ordered (Bayer)
 * dithering where two tones meet, so the terminator curves like a ball. Soft
 * craters, closed happy eyes, a small smile and rosy cheeks. High contrast:
 * one white face with the ink features and the cheeks, no shading or craters,
 * so the whole disc stays one clear shape on the black sky.
 */
function buildMoon(highContrast: boolean): Sprite {
  const d = MOON_SIZE;
  const r = MOON_RADIUS;
  const cx = (d - 1) / 2;
  const cy = (d - 1) / 2;
  const [lx, ly, lz] = MOON_LIGHT;
  const g = blank(d, d);
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      const nx = (x - cx) / r;
      const ny = (y - cy) / r;
      const rr = nx * nx + ny * ny;
      if (rr > 1) continue;
      if (highContrast) {
        set(g, x, y, 'c');
        continue;
      }
      const lit = nx * lx + ny * ly + Math.sqrt(1 - rr) * lz + (bayer4(x, y) / 16 - 0.5) * 0.16;
      set(g, x, y, lit > 0.86 ? 'c' : lit > 0.22 ? '7' : lit > -0.3 ? 'g' : '5');
    }
  }
  if (!highContrast) {
    for (const [x0, y0, blob] of MOON_CRATERS) {
      blob.forEach((line, dy) => {
        [...line].forEach((ch, dx) => {
          const under = get(g, x0 + dx, y0 + dy);
          if (ch === '#' && under !== undefined && MOON_DARKER[under] !== undefined) {
            set(g, x0 + dx, y0 + dy, MOON_DARKER[under]!);
          }
        });
      });
    }
  }
  // Closed happy eyes (gentle carets) and a small smile.
  stamp(g, 15, 19, ['k...k', '.k.k.', '..k..']);
  stamp(g, 28, 19, ['k...k', '.k.k.', '..k..']);
  stamp(g, 20, 29, ['k.....k', '.kk.kk.', '..kkk..']);
  // Rosy cheeks: a soft warm blush (orange in high contrast).
  const blush = highContrast ? 'o' : '6';
  stamp(g, 13, 26, [blush + blush, blush + blush]);
  stamp(g, 33, 26, [blush + blush, blush + blush]);
  inkOutline(g);
  return toSprite(g);
}

const MOON = buildMoon(false);
const MOON_HC = buildMoon(true);

/** The moon to draw: the shaded face, or in high contrast one white face with its features. */
export function moonSprite(highContrast: boolean): Sprite {
  return highContrast ? MOON_HC : MOON;
}

/**
 * Steady dithered halo that sits behind the moon (off in high contrast): a
 * warm ring of `warmShade` dots by the rim that cools to a sparse
 * `nightLight` haze, thinning out with an ordered dot grid.
 */
function buildMoonHalo(): Sprite {
  const d = MOON_HALO_SIZE;
  const r = MOON_RADIUS;
  const cx = (d - 1) / 2;
  const cy = (d - 1) / 2;
  const reach = 11;
  const g = blank(d, d);
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      const dd = Math.hypot(x - cx, y - cy);
      if (dd <= r - 1 || dd > r + reach) continue;
      const t = (dd - (r - 1)) / (reach + 1); // 0 at the moon, 1 at the edge
      // Soft falloff: warm and dense by the moon, cool and sparse far out.
      if (bayer4(x, y) / 16 < (1 - t) * 0.6) set(g, x, y, t < 0.3 ? '5' : '3');
    }
  }
  return toSprite(g);
}

const MOON_HALO = buildMoonHalo();

// ---------------------------------------------------------------------------
// Hills, the cottage, round trees, the pumpkin patch and clouds (background)
// ---------------------------------------------------------------------------

/**
 * A seamless rolling-hills band `w` x `h`. The crest is a sum of sine waves,
 * each with a whole number of periods across `w`, so the band tiles sideways
 * with no seam. The top 1-2 px catch a lit `crest` on the moonlit (up-left)
 * shoulders and a `shade` on the down-right shoulders; `body` fills below to
 * the bottom row (hidden behind the nearer layers), so there is never a gap.
 */
function buildRollingHills(
  w: number,
  h: number,
  base: number,
  waves: ReadonlyArray<readonly [number, number, number]>,
  body: string,
  crest: string,
  shade: string,
): Sprite {
  const g = blank(w, h);
  for (let x = 0; x < w; x++) {
    let top = base;
    let slope = 0;
    for (const [periods, amp, phase] of waves) {
      const a = (2 * Math.PI * periods * x) / w + phase;
      top -= amp * Math.sin(a);
      slope -= amp * periods * Math.cos(a);
    }
    const t = Math.round(top);
    for (let y = Math.max(0, t); y < h; y++) {
      set(g, x, y, y <= t + 1 ? (slope < 0 ? crest : shade) : body);
    }
  }
  return toSprite(g);
}

/** Far ridge: a cool, light bluish haze (atmospheric perspective), broad gentle rolls. */
const FAR_HILLS = buildRollingHills(
  160,
  96,
  20,
  [
    [1, 10, 0.6],
    [2, 5, 2.1],
  ],
  '2',
  '3',
  '1',
);

/** Near ridge: a darker, richer green, taller rolls, a shaded foot and a few crest tufts. */
function buildNearHills(): Sprite {
  const w = 192;
  const h = 64;
  const g = buildRollingHills(
    w,
    h,
    24,
    [
      [1, 13, 1.4],
      [3, 6, 0.2],
    ],
    'r',
    'n',
    'f',
  ).rows.map((row) => [...row]);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      if (y > 50 && isOpaque(get(g, x, y))) set(g, x, y, 'f');
    }
  }
  for (const cx of [18, 70, 120, 168]) {
    for (let y = 0; y < h; y++) {
      if (isOpaque(get(g, cx, y))) {
        set(g, cx, y, 'j');
        set(g, cx + 1, y, 'n');
        break;
      }
    }
  }
  return toSprite(g);
}

const NEAR_HILLS = buildNearHills();

/** An ellipse test: is (x, y) inside the ellipse centred (cx, cy) with radii (rx, ry)? */
function inEllipse(x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean {
  const nx = (x - cx) / rx;
  const ny = (y - cy) / ry;
  return nx * nx + ny * ny <= 1;
}

/**
 * A cosy cottage on a far hill: a steep plum roof with a little chimney,
 * moonlit walls, two square windows and a round attic window lit warm and
 * steady from inside, and a wooden door with a gold knob. Quiet, cool tones
 * for distance, so only the windows glow; `ink` outline. It stands on its own
 * little knoll drawn in the far hills' night tones (no outline, a lit crest on
 * the moonlit side), so it never floats when the far ridge under it dips. A
 * renderer leaves it out in high contrast (a distant landmark).
 */
function buildCottage(): Sprite {
  const w = 40;
  const h = 46;
  const house = blank(w, h);
  const dx = 5; // the house's left edge in the sprite
  // The chimney behind the right roof slope.
  for (let y = 3; y < 13; y++) for (let x = dx + 20; x <= dx + 22; x++) set(house, x, y, x === dx + 20 ? 'y' : x === dx + 22 ? 's' : 't');
  stamp(house, dx + 19, 2, ['ttttt']);
  // The walls under the eaves: lit on the left, shaded on the right.
  const wallL = dx + 4;
  const wallR = dx + 25;
  const floor = 36;
  for (let y = 15; y < floor; y++) {
    for (let x = wallL; x <= wallR; x++) set(house, x, y, x <= wallL + 1 ? 'y' : x >= wallR - 1 ? 't' : 'x');
  }
  // The roof: a steep gable from the ridge down to eaves that overhang the walls.
  const ridgeY = 4;
  const eaveY = 16;
  const cx = dx + 14.5;
  for (let y = ridgeY; y <= eaveY; y++) {
    const half = 1.5 + ((y - ridgeY) / (eaveY - ridgeY)) * 13;
    for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half); x++) {
      // Shingle courses every third row; the moonlit left slope is lighter.
      const course = (y - ridgeY) % 3 === 2;
      set(house, x, y, course ? 'i' : x < cx ? 'l' : 'q');
    }
  }
  // A shadow under the eaves.
  for (let x = wallL; x <= wallR; x++) set(house, x, eaveY + 1, 't');
  // Round attic window under the ridge, then two square windows and the door.
  stamp(house, dx + 13, 8, ['.k.', 'k6k', '.k.']);
  const window = ['kkkkk', 'k7k6k', 'kkkkk', 'k6k4k', 'kkkkk'];
  stamp(house, dx + 6, 20, window);
  stamp(house, dx + 19, 20, window);
  stamp(house, dx + 12, 25, ['.kkk.', 'khwbk', 'khwbk', 'khgbk', 'khwbk', 'khwbk', 'khwbk', 'khwbk', 'khwbk', 'khwbk', 'khwbk']);
  inkOutline(house);
  // The knoll: a wide, low mound in the far hills' tones, under and around the house's foot.
  const g = blank(w, h);
  // Its top is a little above the house's floor, so the house stands on it, not over a gap.
  const kx = (w - 1) / 2;
  const kr = 24;
  const ky = floor - 3 + kr;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inEllipse(x, y, kx, ky, kr, kr)) continue;
      const crest = !inEllipse(x, y - 2, kx, ky, kr, kr);
      set(g, x, y, crest ? (x < kx ? '3' : '1') : '2');
    }
  }
  house.forEach((row, y) => row.forEach((ch, x) => isOpaque(ch) && set(g, x, y, ch)));
  return toSprite(g);
}

const COTTAGE = buildCottage();

/**
 * The cottage by day: the same house, its window panes showing the blue sky
 * with a `cream` glint instead of the warm lamplight, on a knoll in the far
 * ridge's sunlit green (solid, as the ridge is below its hazy crest).
 */
function dayCottage(): Sprite {
  const sky: Readonly<Record<string, string>> = { '7': 'c', '6': '3', '4': '2' };
  return toSprite(
    COTTAGE.rows.map((row, y) =>
      [...row].map((ch, x) => {
        if (sky[ch] !== undefined) return sky[ch]!;
        if (ch === '3') return 'j';
        if (ch === '1') return 'n';
        if (ch === '2') return 'n';
        return ch;
      }),
    ),
  );
}

const COTTAGE_DAY = dayCottage();

/** The far cottage at night (lit windows) or by day (sky in its windows). */
export function cottageSprite(theme: GameTheme): Sprite {
  return theme === 'day' ? COTTAGE_DAY : COTTAGE;
}

/** The tones of a round tree's crown, shadow to light: deep, shade, body, lit. */
interface CrownTones {
  readonly deep: string;
  readonly shade: string;
  readonly body: string;
  readonly lit: string;
}

const GREEN_CROWN: CrownTones = { deep: 'f', shade: 'f', body: 'r', lit: 'n' };
const AUTUMN_CROWN: CrownTones = { deep: 'b', shade: 'q', body: 'e', lit: '5' };
/** By day the green crown takes its sunlit greens from the day palette; the autumn crown glows warmer in the sun. */
const GREEN_CROWN_DAY: CrownTones = { deep: 'f', shade: 'r', body: 'r', lit: 'n' };
const AUTUMN_CROWN_DAY: CrownTones = { deep: 'q', shade: 'e', body: '5', lit: '6' };

/**
 * A round, friendly tree: a short wooden trunk under a big soft crown made of
 * a few overlapping puffs, lit by the moon on the upper-left and shaded on the
 * lower-right, with an ordered dither where two tones meet and a few leafy
 * flecks. Variant 0 is green, variant 1 an autumn tree in warm leaves. Both
 * stay darker than the row (the green one has no light moss tone, so it never
 * matches the ghost's mint), so the ghost and the pumpkins stand out in front
 * of them. `ink` outline.
 */
function buildRoundTree(variant: number, theme: GameTheme = 'night'): Sprite {
  const w = 34;
  const h = 58;
  const g = blank(w, h);
  const tones =
    theme === 'day' ? (variant === 0 ? GREEN_CROWN_DAY : AUTUMN_CROWN_DAY) : variant === 0 ? GREEN_CROWN : AUTUMN_CROWN;
  // Trunk, a little wider at the foot, with two short boughs into the crown.
  const tx = 16;
  for (let y = 30; y < h; y++) {
    const left = y >= h - 5 ? tx - 3 : tx - 2;
    const right = y >= h - 5 ? tx + 3 : tx + 2;
    for (let x = left; x <= right; x++) set(g, x, y, x === left ? 'h' : x === right ? 'b' : 'w');
  }
  const puffs: ReadonlyArray<readonly [number, number, number, number]> =
    variant === 0
      ? [
          [16.5, 18, 13, 12.5],
          [8.5, 25, 7.5, 7],
          [25, 24, 8, 7.5],
          [16.5, 9, 9.5, 8],
        ]
      : [
          [16.5, 21, 14.5, 13],
          [16.5, 10, 10.5, 9],
          [10, 30, 6, 4.5],
          [23, 30, 6.5, 4.5],
        ];
  const inside = (x: number, y: number): boolean => puffs.some(([cx, cy, rx, ry]) => inEllipse(x, y, cx, cy, rx, ry));
  const ccx = 16.5;
  const ccy = variant === 0 ? 18 : 20;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      // Moonlight from the top-left: brightest up-left of the crown's centre, a dithered step between tones.
      const light = (-(x - ccx) * 0.55 - (y - ccy) * 0.8) / 14 + (bayer4(x, y) / 16 - 0.5) * 0.35;
      set(g, x, y, light > 0.62 ? tones.lit : light > -0.05 ? tones.body : light > -0.62 ? tones.shade : tones.deep);
    }
  }
  // Leafy flecks: a regular scatter of small lit strokes over the crown's body, shaded notches under them.
  for (let y = 4; y < 40; y += 5) {
    for (let x = 4 + ((y / 5) % 2) * 3; x < w - 3; x += 6) {
      if (get(g, x, y) !== tones.body || get(g, x + 1, y + 1) !== tones.body) continue;
      set(g, x, y, tones.lit);
      set(g, x + 1, y + 1, tones.shade);
    }
  }
  inkOutline(g);
  return toSprite(g);
}

const TREES: readonly Sprite[] = [buildRoundTree(0), buildRoundTree(1)];
const TREES_DAY: readonly Sprite[] = [buildRoundTree(0, 'day'), buildRoundTree(1, 'day')];

/** Round tree `variant` (0 green, 1 autumn) at night or in the sun. */
export function treeSprite(variant: number, theme: GameTheme): Sprite {
  const trees = theme === 'day' ? TREES_DAY : TREES;
  return trees[((Math.trunc(variant) % 2) + 2) % 2]!;
}

/**
 * A small pumpkin patch for the meadow behind the row: three plain round
 * pumpkins (no faces, so they never look like the lit steps) in moonlight,
 * with green stems, curly vines and broad leaves. `ink` outline. A renderer
 * leaves it out in high contrast (decoration).
 */
function buildPumpkinPatch(): Sprite {
  const w = 48;
  const h = 16;
  const g = blank(w, h);
  // Vines along the ground first, so the pumpkins sit on them.
  for (let x = 2; x < w - 2; x++) {
    const y = h - 3 + Math.round(Math.sin(x / 3.2));
    set(g, x, y, 'r');
    set(g, x, y + 1, 'r');
  }
  const pumpkins: ReadonlyArray<readonly [number, number, number, number]> = [
    [12, 10, 7, 4.8],
    [27.5, 9, 8.5, 5.8],
    [40, 11, 5.5, 3.8],
  ];
  for (const [cx, cy, rx, ry] of pumpkins) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!inEllipse(x, y, cx, cy, rx, ry)) continue;
        const lit = -(x - cx) / rx - (y - cy) / ry;
        set(g, x, y, lit > 0.75 ? '5' : lit < -0.7 ? 'q' : 'e');
      }
    }
    // Two rib seams, shaded on the side away from the moon.
    for (let y = Math.ceil(cy - ry + 1); y <= Math.floor(cy + ry - 1); y++) {
      const a = Math.round(cx - rx / 2.4);
      const b = Math.round(cx + rx / 2.4);
      if (get(g, a, y) !== TRANSPARENT) set(g, a, y, '5');
      if (get(g, b, y) !== TRANSPARENT) set(g, b, y, 'q');
    }
    // A short stem leaning to the left.
    const sx = Math.round(cx) - 1;
    const sy = Math.round(cy - ry) - 1;
    stamp(g, sx, sy, ['rn', '.r']);
  }
  // Broad leaves between the pumpkins.
  stamp(g, 18, 6, ['.jj.', 'jnnr', '.rr.']);
  stamp(g, 33, 8, ['.jj', 'jnr', '.r.']);
  stamp(g, 2, 9, ['.j.', 'jnr', '.r.']);
  inkOutline(g);
  return toSprite(g);
}

const PUMPKIN_PATCH = buildPumpkinPatch();

/**
 * Soft night clouds: lumps of ordered (Bayer) dither in the night ramp, a
 * lit `nightLight` rim on the moon-facing (up-right) edge and a sparser body
 * toward the bottom. No outline (a soft silhouette); only night-ramp tones, so
 * a renderer drops them in high contrast.
 */
function buildCloud(lumps: ReadonlyArray<readonly [number, number, number, number]>, w: number, h: number): Sprite {
  const g = blank(w, h);
  const inside = (x: number, y: number): boolean =>
    lumps.some(([cx, cy, rx, ry]) => {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      return nx * nx + ny * ny <= 1;
    });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      const rim = !inside(x, y - 1) || !inside(x + 1, y);
      const edge = rim || !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y + 1);
      const thr = bayer4(x, y);
      if (rim) {
        if (thr < 10) set(g, x, y, '3');
      } else if (edge) {
        if (thr < 6) set(g, x, y, '2');
      } else {
        set(g, x, y, thr < 11 ? '2' : '1');
      }
    }
  }
  return toSprite(g);
}

const CLOUDS: readonly Sprite[] = [
  buildCloud(
    [
      [16, 13, 15, 8],
      [33, 11, 13, 7],
      [47, 14, 12, 6],
    ],
    64,
    24,
  ),
  buildCloud(
    [
      [14, 12, 13, 7],
      [28, 10, 11, 6],
    ],
    46,
    20,
  ),
  buildCloud(
    [
      [20, 15, 18, 9],
      [41, 12, 15, 8],
      [58, 16, 13, 7],
    ],
    78,
    28,
  ),
];

// ---------------------------------------------------------------------------
// Edge framing: a gnarled branch, a foreground bush and a lantern post. Each
// sprite is exactly the size of its screen-fixed rect in `EDGE_FRAMING`
// (scene-layout.ts), which keeps it off the moon, the HUD, the row and the
// ghost's flight.
// ---------------------------------------------------------------------------

type Point = readonly [number, number];

/** Fill a round brush of radius `r` centred at (cx, cy) with `ch`. */
function brush(g: Grid, cx: number, cy: number, r: number, ch: string): void {
  const reach = Math.ceil(r) + 1;
  for (let y = Math.floor(cy) - reach; y <= Math.ceil(cy) + reach; y++) {
    for (let x = Math.floor(cx) - reach; x <= Math.ceil(cx) + reach; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) set(g, x, y, ch);
    }
  }
}

/** A woody limb along the quadratic curve p0 -> p1 -> p2, tapering from `from` to `to` px thick. */
function bough(g: Grid, p0: Point, p1: Point, p2: Point, from: number, to: number): void {
  const steps = 2 * Math.ceil(Math.hypot(p2[0] - p0[0], p2[1] - p0[1]) + Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    brush(g, a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1], (from + (to - from) * t) / 2, 'w');
  }
}

/**
 * Shade the wood for moonlight from the top-left: a pixel just inside the
 * silhouette's upper or left edge turns `woodLight`, one just inside its lower
 * or right edge `woodDark`; the edge itself becomes the `ink` outline later.
 */
function shadeWood(g: Grid): void {
  const onEdge = (x: number, y: number): boolean => {
    if (!isOpaque(get(g, x, y))) return false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx !== 0 || dy !== 0) && !isOpaque(get(g, x + dx, y + dy))) return true;
      }
    }
    return false;
  };
  const tones: Array<[number, number, string]> = [];
  g.forEach((row, y) => {
    row.forEach((ch, x) => {
      if (!isOpaque(ch) || onEdge(x, y)) return;
      if (onEdge(x, y - 1) || onEdge(x - 1, y)) tones.push([x, y, 'h']);
      else if (onEdge(x, y + 1) || onEdge(x + 1, y)) tones.push([x, y, 'b']);
    });
  });
  for (const [x, y, ch] of tones) set(g, x, y, ch);
}

/** A moss leaf clump for the branch tips: sunlit top-left, shaded underside. */
const LEAF_CLUMP: readonly string[] = [
  '...jjj....',
  '.jjjjnn...',
  'jjjnnnnnr.',
  'jjnnnnnrrr',
  '.jnnnrrrr.',
  '..nnrrrf..',
  '....rff...',
];

/**
 * A gnarled branch reaching in from the top-right corner toward the moon: a
 * thick bough leaves the corner along the top and bends down-left to a leafy
 * tip, with a twig forking up and one hanging down. Wood lit on the upper-left,
 * moss leaf clumps, `ink` outline. The bough runs on past the top and right
 * edges of the screen, so it has no outline there.
 */
function buildBranch(): Sprite {
  const { w, h } = EDGE_FRAMING.branch;
  // Drawn with a margin past the top and right edges, then cropped, so the bough leaves the screen cleanly.
  const pad = 3;
  const g = blank(w + pad, h + pad);
  const at = (x: number, y: number): Point => [x, y + pad];
  bough(g, at(w + pad, 2), at(44, 2), at(9, 40), 10, 4);
  bough(g, at(40, 13), at(30, 11), at(21, 5), 5, 3);
  bough(g, at(34, 18), at(39, 30), at(33, 46), 4, 3);
  bough(g, at(15, 34), at(9, 31), at(7, 25), 4, 3);
  shadeWood(g);
  stamp(g, 13, 0 + pad, LEAF_CLUMP);
  stamp(g, 27, 45 + pad, LEAF_CLUMP);
  stamp(g, 0, 18 + pad, LEAF_CLUMP);
  stamp(g, 1, 37 + pad, LEAF_CLUMP);
  inkOutline(g);
  return toSprite(g.slice(pad, pad + h).map((row) => row.slice(0, w)));
}

const BRANCH = buildBranch();

/** A rounded, dark foreground shrub for the bottom-left corner. Moss tones, `ink` outline. */
function buildBush(): Sprite {
  const { w, h } = EDGE_FRAMING.bush;
  const g = blank(w, h);
  const lumps: ReadonlyArray<readonly [number, number, number, number]> = [
    [13, 24, 13, 11],
    [28, 19, 16, 14],
    [42, 25, 12, 10],
    [22, 15, 10, 9],
  ];
  const inside = (x: number, y: number): boolean =>
    lumps.some(([cx, cy, rx, ry]) => {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      return nx * nx + ny * ny <= 1;
    });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      const top = !inside(x, y - 1) || !inside(x - 1, y);
      set(g, x, y, top ? 'n' : y > h - 6 || !inside(x + 1, y) ? 'f' : 'r');
    }
  }
  for (const [tx, ty] of [
    [9, 16],
    [24, 8],
    [40, 17],
  ] as const) {
    set(g, tx, ty, 'j');
    set(g, tx + 1, ty + 1, 'n');
  }
  inkOutline(g);
  return toSprite(g);
}

const FOREGROUND_BUSH = buildBush();

/** The lantern's head: a wooden cap, a warm glass lit steadily from inside, a base on the post. */
const LANTERN_HEAD: readonly string[] = [
  '.......kk.......',
  '......khwk......',
  '.....khwwbk.....',
  '....kkkkkkkk....',
  '....k666666k....',
  '....k667766k....',
  '....k67gg76k....',
  '....k67gg76k....',
  '....k667766k....',
  '....k666666k....',
  '....kkkkkkkk....',
  '.....khwwbk.....',
];
/** One row of the post: lit on the left, shaded on the right. */
const LANTERN_POST_ROW = '......khbk......';

/**
 * A small lantern post for the bottom-right corner, short enough to stand in
 * the foreground band under the row: the steadily lit lantern sits right on
 * its wooden post. `ink` outline.
 */
function buildLanternPost(): Sprite {
  const { w, h } = EDGE_FRAMING.lantern;
  const g = blank(w, h);
  const rows = [...LANTERN_HEAD, ...Array.from({ length: Math.max(0, h - LANTERN_HEAD.length) }, () => LANTERN_POST_ROW)];
  stamp(g, Math.floor((w - LANTERN_POST_ROW.length) / 2), 0, rows);
  inkOutline(g);
  return toSprite(g);
}

const LANTERN_POST = buildLanternPost();

// ---------------------------------------------------------------------------
// Picket fence, ground, path, foreground grass (seamless tiles)
// ---------------------------------------------------------------------------

/**
 * A 16-wide picket fence segment: two pointed pickets of moonlit whitewashed
 * wood (lit on the left, shaded on the right) in front of two rails; it tiles
 * sideways. The upper rail shows where only the top of the fence peeks over
 * the meadow; the lower one where more of it stands in view.
 */
const FENCE: Sprite = {
  rows: [
    '..k.......k.....',
    '.kyk.....kyk....',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtkkkkkyxtkkkk',
    'kyxtkyyykyxtkyyy',
    'kyxtkxxxkyxtkxxx',
    'kyxtktttkyxtkttt',
    'kyxtkkkkkyxtkkkk',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtkkkkkyxtkkkk',
    'kyxtkyyykyxtkyyy',
    'kyxtkxxxkyxtkxxx',
    'kyxtktttkyxtkttt',
    'kyxtkkkkkyxtkkkk',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kkkkk...kkkkk...',
  ],
};

/** Mossy earth, 16x16, grass crown on top; the surface strip of the row. */
function buildGround(): Sprite {
  const g = blank(16, 16);
  for (let x = 0; x < 16; x++) {
    set(g, x, 0, x % 2 === 0 ? 'j' : 'n'); // grass tips
    set(g, x, 1, 'n'); // grass base
    for (let y = 2; y < 16; y++) set(g, x, y, (x + y) % 4 === 0 ? 'f' : 'r'); // soil dither
  }
  // A couple of blades dipping into the soil and a pebble, placed on the grid.
  set(g, 3, 2, 'n');
  set(g, 11, 2, 'n');
  set(g, 6, 8, 'b');
  return toSprite(g);
}

const GROUND = buildGround();

/** Plain dark soil that tiles in both axes, to fill below the surface strip. */
function buildGroundFill(): Sprite {
  const g = blank(16, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(g, x, y, (x + y) % 4 === 0 ? 'f' : 'r');
  set(g, 5, 6, 'b');
  set(g, 12, 11, 'b');
  return toSprite(g);
}

const GROUND_FILL = buildGroundFill();

/** A worn earth path, 16 wide, lighter and stonier than the ground. */
function buildPath(): Sprite {
  const g = blank(16, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) set(g, x, y, (x + y) % 4 === 0 ? 't' : 'x');
  set(g, 4, 2, 't');
  set(g, 10, 5, 't');
  return toSprite(g);
}

const PATH = buildPath();
/** High contrast: the path is one plain band (stoneShade, black), so pumpkins stand on a calm ground. */
const PATH_HC: Sprite = { rows: PATH.rows.map((row) => 't'.repeat(row.length)) };

/** The path tile to draw: the worn, speckled path, or in high contrast one plain band with no pattern. */
export function pathSprite(highContrast: boolean): Sprite {
  return highContrast ? PATH_HC : PATH;
}

/** Dark foreground blades, 32 wide, transparent tops; tiles sideways. */
function buildForegroundGrass(): Sprite {
  const w = 32;
  const h = 7;
  const g = blank(w, h);
  // Blade clumps kept away from the tile edges so repeats show no seam.
  const stems = [3, 7, 12, 17, 21, 26];
  for (const sx of stems) {
    for (let y = 2; y < h; y++) {
      set(g, sx, y, y <= 3 ? 'n' : 'r');
      set(g, sx - 1, y, 'f');
      set(g, sx + 1, y, 'f');
    }
    set(g, sx, 1, 'n'); // tip
  }
  // Fill the bottom row so the blades sit on solid dark turf.
  for (let x = 0; x < w; x++) set(g, x, h - 1, (x % 2 === 0 ? 'f' : 'r'));
  return toSprite(g);
}

const FOREGROUND_GRASS = buildForegroundGrass();

// ---------------------------------------------------------------------------
// Small ground details: grass tufts, mushrooms, fireflies
// ---------------------------------------------------------------------------

const GRASS_TUFTS: readonly Sprite[] = [
  { rows: ['.j...j.', 'jn.n.nj', 'jnnnnnj', '.frrrf.'] },
  { rows: ['..j.j..', '.jn.nj.', '.nnnnr.', '..frf..'] },
];

/** Little toadstools: red cap with cream spots, cream stem, ink outline. */
function buildMushroom(spots: readonly [number, number][]): Sprite {
  const g = blank(7, 7);
  stamp(g, 0, 0, [
    '.ooooo.',
    'ooeooeo',
    'oooeooo',
    '.ooooo.',
  ]);
  for (const [sx, sy] of spots) set(g, sx, sy, 'c');
  stamp(g, 2, 4, ['ccc', 'ccu', 'ccu']);
  inkOutline(g);
  return toSprite(g);
}

const MUSHROOMS: readonly Sprite[] = [
  buildMushroom([
    [2, 1],
    [4, 2],
  ]),
  buildMushroom([
    [1, 2],
    [4, 1],
  ]),
];

/** Firefly, 2 frames (dim glow -> bright glow); slow pulse. Frame 0 is calm. */
const FIREFLY: readonly Sprite[] = [
  { rows: ['...', '.g.', '...'] },
  { rows: ['.c.', 'c7c', '.c.'] },
];

// ---------------------------------------------------------------------------
// The row's start: a friendly tree stump (Start_Stump)
// ---------------------------------------------------------------------------

/** Half width of the stump's trunk per row (rows 4..17); the bottom rows flare into roots. */
const STUMP_PROFILE: readonly number[] = [0, 0, 0, 0, 12, 12, 12, 12, 12, 12, 12.5, 12.5, 12.5, 13, 13.5, 15, 16.5, 17.5];
/** The cut top: an ellipse over the trunk's first rows. */
const STUMP_TOP = Object.freeze({ cx: 17.5, cy: 5, rx: 12.5, ry: 4.2 });
/** Bark grooves: x and the rows they run down (broken, so the bark reads as bark). */
const STUMP_GROOVES: ReadonlyArray<readonly [number, number, number]> = [
  [9, 10, 14],
  [13, 9, 16],
  [18, 10, 13],
  [22, 9, 15],
  [26, 10, 14],
];

/**
 * The Start_Stump, 36x18: a short, wide tree stump the ghost starts from. Its
 * cut top is a pale woodLight disc with one growth ring and a dark heart, its
 * front edge in shade; the bark is wood, lit on the left, shaded on the
 * right, with a few vertical grooves; the foot flares into roots, and a
 * little green sprout grows from the rim. High contrast: a white stump with
 * black grooves, ring and heart, so it stays one clear shape on the black
 * ground. `ink` outline.
 */
function buildStump(highContrast: boolean): Sprite {
  const { startW: w, startH: h } = ROW_METRICS;
  const g = blank(w, h);
  const { cx, cy, rx, ry } = STUMP_TOP;
  const line = highContrast ? 'k' : 'b';
  for (let y = 0; y < h; y++) {
    const hw = STUMP_PROFILE[y] ?? 0;
    if (hw <= 0) continue;
    const left = Math.round(cx - hw);
    const right = Math.round(cx + hw);
    for (let x = left; x <= right; x++) {
      const tone = x <= left + 1 ? 'h' : x >= right - 1 ? 'b' : 'w';
      set(g, x, y, highContrast ? 'h' : tone);
    }
  }
  for (const [x, y0, y1] of STUMP_GROOVES) for (let y = y0; y <= y1; y++) set(g, x, y, line);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const d = Math.sqrt(nx * nx + ny * ny);
      if (d > 1) continue;
      let ch = 'h';
      if (d > 0.8 && ny > 0.25) ch = highContrast ? 'k' : 'w';
      else if (d > 0.42 && d < 0.6) ch = highContrast ? 'k' : 'w';
      else if (d < 0.16) ch = line;
      set(g, x, y, ch);
    }
  }
  // A little sprout on the moonlit rim.
  stamp(g, 8, 0, highContrast ? ['.n.', 'nn.', '.nn', '..n'] : ['.j.', 'jn.', '.nr', '..r']);
  inkOutline4(g);
  return toSprite(g);
}

const STUMP = buildStump(false);
const STUMP_HC = buildStump(true);

/** The Start_Stump to draw: the moonlit stump, or in high contrast the white stump with black rings. */
export function stumpSprite(highContrast: boolean): Sprite {
  return highContrast ? STUMP_HC : STUMP;
}

// ---------------------------------------------------------------------------
// The row's steps: big Step_Pumpkins that light up (unlit, lit and glowing)
// ---------------------------------------------------------------------------

/** How a Step_Pumpkin looks: dark and moonlit, lit from inside, or the brighter finale glow. */
export type StepLook = 'unlit' | 'lit' | 'glow';

/** One Step_Pumpkin variant: its lobes, stem, leaf and carved face, in sprite px of the 44x36 footprint. */
interface StepShape {
  /** Body lobes, back to front: centre x, centre y, x radius, y radius. */
  readonly lobes: ReadonlyArray<readonly [number, number, number, number]>;
  /** The stem (moss tones), drawn over the body before the outline, and its top-left. */
  readonly stem: readonly string[];
  readonly stemAt: readonly [number, number];
  /** A leaf or a curl of vine with its own `ink` edge, drawn after the outline, and its top-left. */
  readonly leaf: readonly string[];
  readonly leafAt: readonly [number, number];
  /** The carved face ('#' = cut through), and its top-left. */
  readonly face: readonly string[];
  readonly faceAt: readonly [number, number];
}

/**
 * The three Step_Pumpkins, one silhouette each on the same footprint, every
 * one smiling: a wide round pumpkin with round eyes and a big smile; a tall
 * one with happy closed eyes and a small open smile; a squat one with oval
 * eyes, a wide grin and a curl of vine. No teeth, no frowns.
 */
const STEP_SHAPES: readonly StepShape[] = [
  {
    lobes: [
      [8.5, 23.5, 7.5, 10.5],
      [34.5, 23.5, 7.5, 10.5],
      [14.5, 22, 9, 12.5],
      [28.5, 22, 9, 12.5],
      [21.5, 23, 8.5, 12.5],
    ],
    stem: ['..nnr', '.jnnr', '.jnr.', 'jnnr.', 'jnnr.', 'jnnnr'],
    stemAt: [18, 4],
    leaf: ['..kkkk..', '.kjjjnk.', 'kjjnnnrk', 'kjnnrrrk', '.knrrrk.', '..kkkk..'],
    leafAt: [24, 6],
    face: [
      '....##........##....',
      '...####......####...',
      '...####......####...',
      '....##........##....',
      '....................',
      '....................',
      '.#................#.',
      '.##..............##.',
      '..################..',
      '...##############...',
      '......########......',
    ],
    faceAt: [12, 17],
  },
  {
    lobes: [
      [10.5, 22.5, 6.5, 11.5],
      [32.5, 22.5, 6.5, 11.5],
      [15.5, 21, 8, 14],
      [27.5, 21, 8, 14],
      [21.5, 21.5, 7.5, 14],
    ],
    stem: ['...jnr', '..jnr.', '.jnr..', '.jnr..', 'jnnr..', 'jnnr..'],
    stemAt: [18, 2],
    leaf: ['.kkkk..', 'kjjjnk.', 'kjnnnrk', '.knnrk.', '..kkk..'],
    leafAt: [13, 5],
    face: [
      '...####......####...',
      '..##..##....##..##..',
      '..#....#....#....#..',
      '....................',
      '....................',
      '......########......',
      '......########......',
      '.......######.......',
      '........####........',
    ],
    faceAt: [12, 16],
  },
  {
    lobes: [
      [7, 26.5, 6, 8.5],
      [36, 26.5, 6, 8.5],
      [13.5, 25, 8.5, 10],
      [29.5, 25, 8.5, 10],
      [21.5, 25, 8.5, 10.5],
    ],
    stem: ['.jnnr', 'jnnnr', 'jnnr.', 'jnnr.'],
    stemAt: [19, 10],
    leaf: ['.kkkk..', 'kjjjnk.', 'knnnrrk', '.krrkk.', '..kk...'],
    leafAt: [23, 8],
    face: [
      '....##........##....',
      '...####......####...',
      '....##........##....',
      '....................',
      '..#..............#..',
      '..##............##..',
      '...##############...',
      '.....##########.....',
    ],
    faceAt: [12, 19],
  },
];

/** The centre column and half width of every Step_Pumpkin body, for the shading across the whole pumpkin. */
const BODY_CX = 21.5;
const BODY_RX = 20;

/** The body tones of a look, shadow to light, its rib seams and where the light splits them. */
interface StepTones {
  readonly shade: string;
  readonly body: string;
  readonly lit: string;
  readonly seam: string;
  /** Light above this is the lit tone. */
  readonly litAt: number;
  /** Light below this is the shade tone. */
  readonly shadeAt: number;
}

const STEP_TONES: Readonly<Record<StepLook, StepTones>> = {
  // Dark inside: an ember body with a soft warm sheen of moonlight and plum shadows.
  unlit: { shade: 'q', body: 'e', lit: '5', seam: 'q', litAt: 0.5, shadeAt: -0.62 },
  // Lit from inside: a bright pumpkin body, gold where the moon catches it, ember in the shade.
  lit: { shade: 'e', body: 'o', lit: 'g', seam: 'e', litAt: 0.62, shadeAt: -0.6 },
  // The finale glow: more gold, less shade.
  glow: { shade: 'e', body: 'o', lit: 'g', seam: 'e', litAt: 0.35, shadeAt: -0.85 },
};

/**
 * By day: before it is lit a Step_Pumpkin is a pale, sun-washed pumpkin (a
 * warm tan body, a warmMid sheen, ember shade) with a dark carved face; lit,
 * it turns the bright pumpkin orange of the night with its face glowing, so
 * lighting up still reads at a glance in full sun.
 */
const STEP_TONES_DAY: Readonly<Record<StepLook, StepTones>> = {
  unlit: { shade: 'e', body: '5', lit: '6', seam: 'e', litAt: 0.45, shadeAt: -0.55 },
  lit: STEP_TONES.lit,
  glow: STEP_TONES.glow,
};

/** High contrast: one orange body (hcWarn) with black seams, so the shape and its ribs stay clear. */
const STEP_TONES_HC: StepTones = { shade: 'o', body: 'o', lit: 'o', seam: 'e', litAt: 0, shadeAt: 0 };

/**
 * A Step_Pumpkin of `shape` in `look`. The body is painted lobe by lobe, back
 * to front, each lobe shaded for moonlight from the top-left with an ordered
 * dither where two tones meet; a 1-px seam marks where a lobe goes behind its
 * neighbour. Then the stem, the `ink` outline, the leaf with its own edge and
 * the carved face: dark (`ink`) when unlit; lit, the light shines through it
 * (a `warmMid` top edge over `warmLight`); in the glow, `warmLight` over
 * `cream`. High contrast: an orange body with black seams, the face black
 * when unlit and `gold` (hcAccent) when lit or glowing.
 */
function buildStepPumpkin(shape: StepShape, look: StepLook, highContrast: boolean, theme: GameTheme = 'night'): Sprite {
  const { stepW: w, stepH: h } = ROW_METRICS;
  const g = blank(w, h);
  const owner: number[][] = Array.from({ length: h }, () => Array.from({ length: w }, () => -1));
  shape.lobes.forEach(([cx, cy, rx, ry], i) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) if (inEllipse(x, y, cx, cy, rx, ry)) owner[y]![x] = i;
    }
  });
  const ownerAt = (x: number, y: number): number => owner[y]?.[x] ?? -1;
  const tones = highContrast ? STEP_TONES_HC : (theme === 'day' ? STEP_TONES_DAY : STEP_TONES)[look];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = ownerAt(x, y);
      if (i < 0) continue;
      const [cx, cy, rx, ry] = shape.lobes[i]!;
      // Each lobe is a rounded rib: lit on its left, shaded on its right; the whole body is a
      // little darker toward the lower right, away from the moon.
      const light =
        -0.75 * ((x - cx) / rx) - 0.45 * ((y - cy) / ry) - 0.2 * ((x - BODY_CX) / BODY_RX) + (bayer4(x, y) / 16 - 0.5) * 0.25;
      let ch = light > tones.litAt ? tones.lit : light > tones.shadeAt ? tones.body : tones.shade;
      // A seam where this lobe goes behind a lobe in front of it.
      if ([ownerAt(x - 1, y), ownerAt(x + 1, y), ownerAt(x, y - 1)].some((j) => j > i)) ch = tones.seam;
      set(g, x, y, ch);
    }
  }
  // High contrast: the stem and the leaf are one white shape.
  const greens = (rows: readonly string[]): readonly string[] =>
    highContrast ? rows.map((row) => row.replace(/[jr]/g, 'n')) : rows;
  stamp(g, shape.stemAt[0], shape.stemAt[1], greens(shape.stem));
  inkOutline4(g);
  stamp(g, shape.leafAt[0], shape.leafAt[1], greens(shape.leaf));
  const hole = (x: number, y: number): boolean => shape.face[y]?.[x] === '#';
  const [fx0, fy0] = shape.faceAt;
  // Lit from inside, each cut has a thin ember rim, so the light in it stands out from the bright shell.
  if (look !== 'unlit' && !highContrast) {
    shape.face.forEach((line, fy) => {
      [...line].forEach((ch, fx) => {
        if (ch !== '#') return;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          if (!hole(fx + dx, fy + dy) && get(g, fx0 + fx + dx, fy0 + fy + dy) !== 'k') set(g, fx0 + fx + dx, fy0 + fy + dy, 'e');
        }
      });
    });
  }
  shape.face.forEach((line, fy) => {
    [...line].forEach((ch, fx) => {
      if (ch !== '#') return;
      let tone: string;
      if (look === 'unlit') tone = 'k';
      else if (highContrast) tone = 'g';
      else if (look === 'lit') tone = hole(fx, fy - 1) ? '7' : '6';
      else tone = hole(fx, fy - 1) ? 'c' : '7';
      set(g, fx0 + fx, fy0 + fy, tone);
    });
  });
  return toSprite(g);
}

const STEP_LOOKS: readonly StepLook[] = ['unlit', 'lit', 'glow'];

function buildSteps(highContrast: boolean, theme: GameTheme = 'night'): Readonly<Record<StepLook, readonly Sprite[]>> {
  const out = {} as Record<StepLook, readonly Sprite[]>;
  for (const look of STEP_LOOKS) {
    out[look] = Object.freeze(STEP_SHAPES.map((shape) => buildStepPumpkin(shape, look, highContrast, theme)));
  }
  return Object.freeze(out);
}

const STEPS = buildSteps(false);
const STEPS_HC = buildSteps(true);
const STEPS_DAY = buildSteps(false, 'day');

/**
 * The Step_Pumpkin to draw for step variant `variant` (see `stepVariant`) in
 * `look`: dark and moonlit until the ghost lands on it, then lit from inside
 * and lit for good, and at the finale the brighter glow. High contrast: the
 * orange pumpkin with black seams, its face black when unlit and hcAccent
 * when lit or glowing (high contrast wins over the theme). By day the unlit
 * pumpkin is a pale, sun-washed one, so the lit one stands out.
 */
export function stepPumpkinSprite(variant: number, look: StepLook, highContrast: boolean, theme: GameTheme = 'night'): Sprite {
  const frames = (highContrast ? STEPS_HC : theme === 'day' ? STEPS_DAY : STEPS)[look];
  const v = ((Math.trunc(Number.isFinite(variant) ? variant : 0) % frames.length) + frames.length) % frames.length;
  return frames[v]!;
}

// ---------------------------------------------------------------------------
// Small pumpkins: unlit, lit and glowing (same 14x14 footprint)
// ---------------------------------------------------------------------------

/** Build the shared pumpkin body (orange, ribbed, moonlit) without a face. */
function pumpkinBody(): Grid {
  const w = 14;
  const h = 14;
  const g = blank(w, h);
  const cx = 6.5;
  const cy = 8.0;
  const rx = 6.6;
  const ry = 5.6;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny > 1) continue;
      const lit = -nx - ny;
      let ch = 'o';
      if (lit > 0.9) ch = 'g';
      else if (lit < -0.8) ch = 'e';
      set(g, x, y, ch);
    }
  }
  // Vertical ribs: a lit seam on the left lobes, a shaded seam on the right.
  for (let y = 3; y <= 12; y++) {
    if (isOpaque(get(g, 3, y))) set(g, 3, y, 'g');
    if (isOpaque(get(g, 10, y))) set(g, 10, y, 'e');
  }
  // Stalk.
  stamp(g, 6, 1, ['n', 'n']);
  set(g, 5, 2, 'n');
  return g;
}

function pumpkinWith(face: string, look: 'moon' | 'inner' | 'glow'): Sprite {
  const g = pumpkinBody();
  // Lit from inside, the carved face is the brightest thing: the moonlit gold
  // sheen steps down to orange and the body away from the moon deepens to
  // ember, so the glowing face stands out. The Glow keeps the moonlit body, so
  // the whole pumpkin reads brighter.
  if (look === 'inner') {
    g.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const lit = -(x - 6.5) / 6.6 - (y - 8) / 5.6;
        if (row[x] === 'g') row[x] = 'o';
        else if (row[x] === 'o' && lit < 0.2) row[x] = 'e';
      }
    });
  }
  // Two round eyes and a wide gentle smile (no sharp teeth), in the middle of the body.
  stamp(g, 4, 6, [`${face}${face}`, `${face}${face}`]);
  stamp(g, 8, 6, [`${face}${face}`, `${face}${face}`]);
  stamp(g, 4, 9, [`${face}....${face}`, `.${face}${face}${face}${face}.`]);
  inkOutline4(g);
  return toSprite(g);
}

/** Unlit: a moonlit pumpkin with a dark carved face. */
const PUMPKIN_UNLIT = pumpkinWith('k', 'moon');
/** Lit: a steady warm light shines through the carved face. */
const PUMPKIN_LIT = pumpkinWith('7', 'inner');
/** Glow: a brighter steady light (switched on once at the celebration). */
const PUMPKIN_GLOW = pumpkinWith('c', 'glow');

/** The pumpkin's face colour in high contrast: lit and glowing faces are hcAccent (gold maps to it). */
const PUMPKIN_FACE_HC = 'g';

/**
 * The pumpkin sprite to draw: in normal mode the tile itself. In high contrast
 * a lit or glowing pumpkin keeps its whole body orange (hcWarn, no ember
 * shade) and its face turns `gold`, which maps to hcAccent; the unlit face
 * stays `ink` (hcBg). So in high contrast too, a lit pumpkin is the brighter one.
 */
export function pumpkinSprite(look: 'unlit' | 'lit' | 'glow', highContrast: boolean): Sprite {
  const base = look === 'unlit' ? PUMPKIN_UNLIT : look === 'lit' ? PUMPKIN_LIT : PUMPKIN_GLOW;
  if (!highContrast || look === 'unlit') return base;
  const face = look === 'lit' ? '7' : 'c';
  return { rows: base.rows.map((row) => row.split(face).join(PUMPKIN_FACE_HC).split('e').join('o')) };
}

/**
 * A warm dithered light pool on the path under a lit Step_Pumpkin: a wide,
 * flat ellipse, densest at its centre (hidden under the pumpkin) and thinning
 * out to a sparse ordered dot grid at the rim. Steady; never animated.
 */
function buildLightPool(): Sprite {
  const w = 62;
  const h = 10;
  const g = blank(w, h);
  const cx = (w - 1) / 2;
  const cy = h - 4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x - cx) / (cx + 0.5);
      const ny = (y - cy) / (y < cy ? cy + 0.5 : h - cy);
      const d = Math.sqrt(nx * nx + ny * ny);
      if (d > 1) continue;
      // Light falls off from the centre: the Bayer threshold thins the dots out.
      const light = 1 - d;
      const threshold = bayer4(x, y) / 16;
      if (light > 0.55 && threshold < 0.75) set(g, x, y, '6');
      else if (threshold < light * 1.1) set(g, x, y, '5');
    }
  }
  return toSprite(g);
}

const LIGHT_POOL = buildLightPool();

/**
 * The brighter pool of a glowing Step_Pumpkin (switched on once, at the
 * finale): the same footprint as `lightPool`, denser and warmer, with a
 * `warmLight` core, so the whole row reads as lit up. Steady; never animated.
 */
function buildGlowPool(): Sprite {
  const w = 62;
  const h = 10;
  const g = blank(w, h);
  const cx = (w - 1) / 2;
  const cy = h - 4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x - cx) / (cx + 0.5);
      const ny = (y - cy) / (y < cy ? cy + 0.5 : h - cy);
      const d = Math.sqrt(nx * nx + ny * ny);
      if (d > 1) continue;
      const light = 1 - d;
      const threshold = bayer4(x, y) / 16;
      if (light > 0.7 && threshold < 0.5) set(g, x, y, '7');
      else if (light > 0.35 && threshold < 0.85) set(g, x, y, '6');
      else if (threshold < light * 1.6) set(g, x, y, '5');
    }
  }
  return toSprite(g);
}

const GLOW_POOL = buildGlowPool();

/**
 * The steady warm glow round a lit Step_Pumpkin: a ring of ordered-dither
 * dots that is dense by the pumpkin and thins out into the night. Drawn
 * behind the pumpkin, centred on its body; switched on once when the ghost
 * lands, never pulsing. None in high contrast.
 */
function buildStepHalo(): Sprite {
  const w = 58;
  const h = 46;
  const g = blank(w, h);
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - cx) / (w / 2), (y - cy) / (h / 2));
      if (d < 0.7 || d > 1) continue;
      const t = (d - 0.7) / 0.3; // 0 by the pumpkin, 1 at the edge
      if (bayer4(x, y) / 16 < (1 - t) * 0.42) set(g, x, y, t < 0.35 ? '6' : '5');
    }
  }
  return toSprite(g);
}

const STEP_HALO = buildStepHalo();

// ---------------------------------------------------------------------------
// Star-puff particle: 4 frames, a sparkle that blooms and fades.
// ---------------------------------------------------------------------------

function starPuffFrame(arm: number, core: string, tip: string): Sprite {
  const size = 11;
  const g = blank(size, size);
  const c = (size - 1) / 2;
  if (arm <= 0) {
    set(g, c, c, core);
    return toSprite(g);
  }
  for (let i = 1; i <= arm; i++) {
    const ch = i === arm ? tip : core;
    set(g, c + i, c, ch);
    set(g, c - i, c, ch);
    set(g, c, c + i, ch);
    set(g, c, c - i, ch);
  }
  // Diagonal sparkles for the bloom frame.
  if (arm >= 3) {
    for (const [dx, dy] of [
      [2, 2],
      [-2, 2],
      [2, -2],
      [-2, -2],
    ] as const) {
      set(g, c + dx, c + dy, tip);
    }
  }
  set(g, c, c, '7');
  return toSprite(g);
}

const STAR_PARTICLE: readonly Sprite[] = [
  starPuffFrame(1, '7', 'c'),
  starPuffFrame(3, 'c', '7'),
  starPuffFrame(4, 'c', 'g'),
  starPuffFrame(2, 'g', 'c'),
];

// ---------------------------------------------------------------------------
// The ghost's shadow on the top of a step (built per sprite, not stored tiles)
// ---------------------------------------------------------------------------

/** A crown row needs at least this many inner pixels around the centre column (so a stem or a sprout is skipped). */
const CROWN_MIN_SPAN = 7;

/** True for an opaque pixel that is not part of the `ink` outline. */
function isInner(ch: string | undefined): boolean {
  return ch !== undefined && ch !== TRANSPARENT && ch !== ' ' && ch !== 'k';
}

/**
 * The first crown row of a step sprite (a Step_Pumpkin or the Start_Stump):
 * the first row whose inner (non-`ink`) pixels run unbroken across at least
 * CROWN_MIN_SPAN columns around the centre column `floor(width / 2)`, where
 * the ghost's anchor sits. A narrow stem or sprout on top is skipped, so the
 * shadow lands on the step's top face.
 */
export function crownRow(stone: Sprite): number {
  const w = stone.rows[0]?.length ?? 0;
  const c = Math.floor(w / 2);
  for (let y = 0; y < stone.rows.length; y++) {
    const row = stone.rows[y] ?? '';
    if (!isInner(row[c])) continue;
    let left = c;
    let right = c;
    while (isInner(row[left - 1])) left--;
    while (isInner(row[right + 1])) right++;
    if (right - left + 1 >= CROWN_MIN_SPAN) return y;
  }
  return 0;
}

/**
 * The HD ghost's shadow `size` (an `HD_GHOST_SHADOWS` index) cast on the crown
 * of a step sprite `stone`, for a ghost centred over it: a sprite of the
 * step's size that holds only the shadow's `ink` pixels that fall on the
 * step's inner pixels, its top row on `crownRow`, its centre column on the
 * step's centre column. Drawn over the step, it follows the crown's curve and
 * never spills into the sky or onto the outline. Steady (no animation).
 */
export function crownShadow(stone: Sprite, size: number): Sprite {
  const shadow = HD_GHOST_SHADOWS[Math.min(HD_GHOST_SHADOWS.length - 1, Math.max(0, Math.trunc(size)))]!;
  const w = stone.rows[0]?.length ?? 0;
  const g = blank(w, stone.rows.length);
  const sw = shadow.rows[0]?.length ?? 0;
  const x0 = Math.floor(w / 2) - (sw - 1) / 2;
  const y0 = crownRow(stone);
  shadow.rows.forEach((row, sy) => {
    [...row].forEach((ch, sx) => {
      const x = x0 + sx;
      const y = y0 + sy;
      if (ch === 'k' && isInner(stone.rows[y]?.[x])) set(g, x, y, 'k');
    });
  });
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// The Reveal_Cloud and tight kiro8 text (built per text, not stored tiles)
// ---------------------------------------------------------------------------

/** Ink pixels of tight `text` at whole glyph scale `scale`, relative to the ink's top-left cell row 0. */
function tightInk(text: string, scale: number): { readonly pixels: ReadonlyArray<readonly [number, number]>; readonly width: number } {
  const layout = tightText(text);
  const pixels: Array<[number, number]> = [];
  for (const { ch, cellX } of layout.glyphs) {
    const glyph = GLYPHS[ch];
    if (glyph === undefined) continue;
    glyph.forEach((row, gy) => {
      [...row].forEach((cell, gx) => {
        if (cell !== '#') return;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) pixels.push([(cellX + gx) * scale + sx, gy * scale + sy]);
        }
      });
    });
  }
  return { pixels, width: layout.width * scale };
}

/** The big glyph scale of the reveals (GHOST HOP's clouds, CANDLE KEEPER's tags). */
const BIG_REVEAL_SCALE = 4;

/**
 * The ink of a reveal (a letter or a number) at glyph scale `scale`, ready to
 * set on a cloud or a tag: tight kiro8, relative to the ink's left edge and
 * the glyph cell's row 0, with the diacritic row (an acute or a dot over a
 * capital) lifted off the cap so the mark reads as its own:
 * `REVEAL_MARK_LIFT` px at the big scale (4), 1 px at a smaller one. At the
 * big scale an acute (two font px side by side) is drawn as a slanted stroke
 * rising to the right, so Ć, Ń, Ó, Ś and Ź read as Polish letters, not as a
 * bar over the capital. The ogonek stays as drawn, under the cap.
 */
export function revealInk(text: string, scale: number): { readonly pixels: ReadonlyArray<readonly [number, number]>; readonly width: number } {
  const big = scale >= BIG_REVEAL_SCALE;
  const lift = big ? REVEAL_MARK_LIFT : 1;
  const layout = tightText(text);
  const pixels: Array<[number, number]> = [];
  for (const { ch, cellX } of layout.glyphs) {
    const glyph = GLYPHS[ch];
    if (glyph === undefined) continue;
    const mark = [...(glyph[0] ?? '')].flatMap((cell, gx) => (cell === '#' ? [gx] : []));
    const acute = big && mark.length === 2 && mark[1] === mark[0]! + 1;
    glyph.forEach((row, gy) => {
      [...row].forEach((cell, gx) => {
        if (cell !== '#' || (acute && gy === 0)) return;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            pixels.push([(cellX + gx) * scale + sx, gy * scale + sy - (gy === 0 ? lift : 0)]);
          }
        }
      });
    });
    if (acute) {
      // A stroke one glyph px thick, as wide as the mark, leaning one px per row: up and to the right.
      const left = (cellX + mark[0]!) * scale;
      const w = 2 * scale - (scale - 1);
      for (let sy = 0; sy < scale; sy++) {
        const x0 = left + (scale - 1 - sy);
        for (let sx = 0; sx < w; sx++) pixels.push([x0 + sx, sy - lift]);
      }
    }
  }
  return { pixels, width: layout.width * scale };
}

/**
 * Tight kiro8 text as a sprite: `GLYPH_H * scale` rows (the whole glyph cell,
 * so lines of text share one baseline), as wide as the ink, every ink pixel
 * `ink`, the rest transparent. For game text such as the step count.
 */
export function tightTextSprite(text: string, ink: string, scale: number): Sprite {
  const { pixels, width } = tightInk(text, scale);
  const g = blank(Math.max(1, width), GLYPH_H * scale);
  for (const [x, y] of pixels) set(g, x, y, ink);
  return toSprite(g);
}

/**
 * Art px a reveal lifts the diacritic row (acute, dot) off the cap's top bar
 * at the big reveal scale, so the mark reads as its own (1 px at a smaller scale).
 */
export const REVEAL_MARK_LIFT = 2;

/** Corner radius of a cloud's body. */
const CLOUD_BODY_R = 10;
/** The body is inset this far at each side; round side lumps bulge out to the edge. */
const CLOUD_BODY_INSET = 2;

/** A circle of a cloud's silhouette: centre x, centre y and radius, in px of the cloud sprite. */
type Lump = readonly [number, number, number];

/**
 * The round lumps of a cloud `w` px wide, round its body: the puffs on top
 * (three on a one-glyph cloud, four on a wide one; the biggest a little left
 * of the middle, toward the moon) and a lump on each side, lower on the
 * right, so the outline billows like a cloud and never runs straight for long.
 */
function cloudLumps(w: number): readonly Lump[] {
  const h = REVEAL_CLOUD.height;
  const top: Lump[] =
    w <= 48
      ? [
          [w * 0.26, 14, 8],
          [w * 0.52, 10.5, 10.5],
          [w * 0.79, 15, 7.5],
        ]
      : [
          [w * 0.19, 15, 7.5],
          [w * 0.41, 10.5, 10.5],
          [w * 0.64, 12, 9.5],
          [w * 0.85, 16, 7],
        ];
  return [...top, [6.5, h * 0.5, 6.5], [w - 6.5, h * 0.6, 6.5]];
}

/** Is pixel (x, y) inside the cloud `w` px wide: its round-cornered body or one of its lumps? */
function inCloud(x: number, y: number, w: number): boolean {
  const h = REVEAL_CLOUD.height;
  const top = REVEAL_CLOUD.bodyTop;
  const px = x + 0.5;
  const py = y + 0.5;
  if (x < 0 || x >= w || y < 0 || y >= h) return false;
  const r = CLOUD_BODY_R;
  const left = CLOUD_BODY_INSET;
  const right = w - CLOUD_BODY_INSET;
  const inBody = (): boolean => {
    if (py < top || px < left || px > right) return false;
    const cx = px < left + r ? left + r : px > right - r ? right - r : px;
    const cy = py < top + r ? top + r : py > h - r ? h - r : py;
    return (px - cx) * (px - cx) + (py - cy) * (py - cy) <= r * r;
  };
  return inBody() || cloudLumps(w).some(([cx, cy, pr]) => (px - cx) * (px - cx) + (py - cy) * (py - cy) <= pr * pr);
}

/**
 * The Reveal_Cloud for `text`: a friendly cloud `revealCloudWidth(text)` x
 * `REVEAL_CLOUD.height` art px, floating over its step. `cream`, lit by the
 * moon from the top-left, with a soft `lavender` shade along its lower and
 * right edge and a 1-px `ink` outline. The text sits on it in `ink` (kiro8 at
 * `revealScaleOf(text)`, tight, centred: a capital 20 x 24 art px), at least
 * 7:1 on cream, shown with the cloud from its first frame. The whole glyph
 * cell sits on the flat body below the puffs, so an acute, a dot or an
 * ogonek stays on the cloud; the mark row is lifted off the cap. In
 * high contrast the same sprite maps to a white cloud with black text. Empty
 * text gives an empty sprite. `withText` false draws the bare cloud (the
 * tests compare the two).
 */
export function revealCloud(text: string, withText = true): Sprite {
  const w = revealCloudWidth(text);
  if (w === 0) return { rows: [] };
  const h = REVEAL_CLOUD.height;
  const g = blank(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inCloud(x, y, w)) continue;
      // The soft shade: a scalloped band along the bottom and a thin band down the right side.
      const nearBottom = !inCloud(x, y + 3, w) || (!inCloud(x, y + 4, w) && x % 9 >= 2 && x % 9 <= 5);
      const nearRight = y > REVEAL_CLOUD.bodyTop + 4 && !inCloud(x + 3, y, w);
      set(g, x, y, nearBottom || nearRight ? 'v' : 'c');
    }
  }
  inkOutline4(g);
  if (withText) {
    const scale = revealScaleOf(text);
    const { pixels, width } = revealInk(text, scale);
    const x0 = Math.floor((w - width) / 2);
    // A smaller scale (a long number) sits on the same cap line as the big letters.
    const y0 = REVEAL_CLOUD.glyphTop + (ROW_METRICS.revealScale - scale) * 4;
    for (const [x, y] of pixels) set(g, x0 + x, y0 + y, 'k');
  }
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// Public tile set and animation list
// ---------------------------------------------------------------------------

/**
 * Every tile and particle of the autumn night, drawn in the game palette.
 * Repeating tiles (`skyBands`, `ground`, `groundFill`, `path`,
 * `foregroundGrass`, `fence`) tile with no seam; props carry a single `ink`
 * outline. `stepUnlit`, `stepLit` and `stepGlow` hold the Step_Pumpkin
 * variants (index = `stepVariant`); `pumpkinUnlit`, `pumpkinLit` and
 * `pumpkinGlow` are the small pumpkin of the progress display and of other
 * games.
 */
export const NIGHT_WORLD = Object.freeze({
  skyBands: SKY_BANDS,
  starSmall: STAR_SMALL,
  starBig: STAR_BIG,
  starTwinkle: STAR_TWINKLE,
  moon: MOON,
  moonHalo: MOON_HALO,
  clouds: CLOUDS,
  farHills: FAR_HILLS,
  nearHills: NEAR_HILLS,
  cottage: COTTAGE,
  trees: TREES,
  pumpkinPatch: PUMPKIN_PATCH,
  branch: BRANCH,
  foregroundBush: FOREGROUND_BUSH,
  lanternPost: LANTERN_POST,
  fence: FENCE,
  ground: GROUND,
  groundFill: GROUND_FILL,
  path: PATH,
  foregroundGrass: FOREGROUND_GRASS,
  grassTufts: GRASS_TUFTS,
  mushrooms: MUSHROOMS,
  firefly: FIREFLY,
  stump: STUMP,
  stepUnlit: STEPS.unlit,
  stepLit: STEPS.lit,
  stepGlow: STEPS.glow,
  pumpkinUnlit: PUMPKIN_UNLIT,
  pumpkinLit: PUMPKIN_LIT,
  pumpkinGlow: PUMPKIN_GLOW,
  lightPool: LIGHT_POOL,
  glowPool: GLOW_POOL,
  stepHalo: STEP_HALO,
  starParticle: STAR_PARTICLE,
});



/** Slow star twinkle: 2 frames, 1 change per second. */
export const STAR_TWINKLE_ANIM: AnimSpec = { name: 'starTwinkle', frames: 2, fps: 1, idle: true };
/** Firefly pulse: 2 frames, 2 changes per second. */
export const FIREFLY_ANIM: AnimSpec = { name: 'firefly', frames: 2, fps: 2, idle: true };
/** Star puff: 4 frames played once on a landing; not an idle loop. */
export const STAR_PUFF_ANIM: AnimSpec = { name: 'starPuff', frames: 4, fps: 3, idle: false };

/** Every animation of the autumn night, in one list (frame 0 is the calm look). */
export const NIGHT_WORLD_ANIMS: readonly AnimSpec[] = Object.freeze([
  STAR_TWINKLE_ANIM,
  FIREFLY_ANIM,
  STAR_PUFF_ANIM,
]);

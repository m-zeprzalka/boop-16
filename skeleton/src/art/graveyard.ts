/**
 * Graveyard tiles and particles for GHOST HOP (and later games on the same
 * moonlit row). Pure data and functions: no DOM, no Phaser, so the module is
 * importable and testable alone. Every sprite is `{ rows }` in the same shape
 * as the console sprite kit; a renderer turns it into a texture with
 * `gameTextureData` from `game-palette.ts`.
 *
 * Art direction ("Moonlit playroom", game scenes): one 1-px `ink` outline on
 * every prop silhouette, one light source (moonlight from the top-left),
 * material colours drawn on their 4-tone ramp, ordered (Bayer) dithering for
 * the sky, glows and light pools, and never a gradient, alpha edge, blur or
 * anti-aliasing. Gravestones are rounded with friendly carvings only (a moon,
 * a star, a pumpkin); every pumpkin smiles with no sharp teeth; nothing is
 * grim. All art is original.
 *
 * Char legend (game sprite characters, see `game-palette.ts`):
 *   k ink
 *   f mossDeep   r mossShade   n mossMid    j mossLight
 *   s stoneDeep  t stoneShade  x stoneMid   y stoneLight
 *   z nightDeep  1 nightShade  2 nightMid   3 nightLight
 *   4 warmDeep   5 warmShade   6 warmMid    7 warmLight
 *   console tones reused here: c cream  g gold  o pumpkin  e ember
 *                              m mint   p periwinkle  w wood  b woodDark  h woodLight
 *
 * Sizes match `scene-layout.ts` ROW_METRICS: a Gravestone is 44x44, the
 * Start_Stone 36x16, every Pumpkin 14x14.
 *
 * _Requirements: 16.9, 16.10, 16.13, 16.14, 17.1, 17.2, 17.3, 17.5, 17.6, 17.7, 20.7_
 */

import type { AnimSpec } from '../console/art/motion';
import { GLYPHS, GLYPH_H } from '../console/art/font';
import type { Sprite } from '../console/art/sprites';
import { HD_GHOST_SHADOWS } from './ghost';
import {
  EDGE_FRAMING,
  MOON_HALO_SIZE,
  MOON_RADIUS,
  MOON_SIZE,
  REVEAL_TABLET,
  ROW_METRICS,
  revealTabletWidth,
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
// Hills, chapel, trees and clouds (background)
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

/** Draw a tapering woody limb from (x0,y0) to (x1,y1): a lit up-left edge, a dark core. */
function drawLimb(g: Grid, x0: number, y0: number, x1: number, y1: number, thick: number): void {
  const steps = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    const th = Math.max(1, Math.round(thick * (1 - 0.45 * t)));
    for (let k = 0; k < th; k++) {
      set(g, x + k, y, k === 0 ? 'h' : th > 1 && k === th - 1 ? 'b' : 'w');
    }
  }
}

/** A small moss leaf clump: sunlit tips, a shaded underside. */
const LEAF_BLOB: readonly string[] = ['.jn.', 'jnnr', '.nr.'];
function leafBlob(g: Grid, x: number, y: number): void {
  stamp(g, x, y, LEAF_BLOB);
}

/**
 * A chapel on a far hill (no cross): a rounded bell tower with a little arched
 * louver, a gabled nave with a warm round window steadily lit from inside, and
 * a dark arched door. Cool stone tones for distance, `ink` outline. A renderer
 * leaves it out in high contrast (a distant, atmospheric landmark).
 */
function buildChapel(): Sprite {
  const w = 32;
  const h = 44;
  const g = blank(w, h);
  // Bell tower (left): a rounded cap over a tall shaft.
  const twL = 3;
  const twR = 11;
  const twTop = 11;
  for (let y = 4; y < twTop; y++) {
    const inset = Math.round(((twTop - y) / (twTop - 4)) * ((twR - twL) / 2));
    for (let x = twL + inset; x <= twR - inset; x++) set(g, x, y, y < twTop - 2 ? 's' : 't');
  }
  for (let y = twTop; y < h; y++) for (let x = twL; x <= twR; x++) set(g, x, y, x <= twL + 1 ? 'y' : x >= twR - 1 ? 's' : 't');
  stamp(g, twL + 2, twTop + 3, ['.66.', '6776', '6776', '.44.']);
  // Nave (right): a gabled roof over the wall.
  const nL = 12;
  const nR = 28;
  const roofTop = 15;
  const eave = 23;
  const cx = (nL + nR) / 2;
  for (let y = roofTop; y < eave; y++) {
    const half = Math.round(((y - roofTop) / (eave - roofTop)) * ((nR - nL) / 2 + 2));
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) set(g, x, y, y < roofTop + 2 ? 't' : 's');
  }
  for (let y = eave; y < h; y++) for (let x = nL; x <= nR; x++) set(g, x, y, x <= nL + 1 ? 'y' : x >= nR - 1 ? 's' : 't');
  // Round rose window, warm and steady.
  stamp(g, 17, eave + 3, ['.666.', '66766', '6g7g6', '66766', '.666.']);
  // Arched door.
  stamp(g, 19, h - 7, ['.kk.', 'k44k', 'k44k', 'k44k', 'k44k']);
  inkOutline(g);
  return toSprite(g);
}

const CHAPEL = buildChapel();

/**
 * Crooked, friendly bare trees: a leaning twin-segment trunk with a handful of
 * crooked branches, a few sparse moss-leaf clumps at the tips and a couple of
 * hanging leaves. Dark, rich tones for the near layer, `ink` outline.
 */
function buildBareTree(variant: number): Sprite {
  const w = 30;
  const h = 60;
  const g = blank(w, h);
  const baseX = 14 - variant;
  drawLimb(g, baseX, h - 1, baseX - 1 + variant, 36, 4);
  drawLimb(g, baseX - 1 + variant, 38, baseX + 2, 20, 3);
  drawLimb(g, baseX, 30, baseX - 10, 16, 2);
  drawLimb(g, baseX + 1, 26, baseX + 10, 12, 2);
  drawLimb(g, baseX + 1, 22, baseX - 5, 7, 2);
  drawLimb(g, baseX + 2, 20, baseX + 6, 5, 2);
  leafBlob(g, baseX - 12, 12);
  leafBlob(g, baseX + 9, 8);
  leafBlob(g, baseX - 7, 4);
  leafBlob(g, baseX + 4, 2);
  set(g, baseX - 11, 20, 'n');
  set(g, baseX - 11, 21, 'r');
  set(g, baseX + 11, 16, 'n');
  set(g, baseX + 11, 17, 'r');
  inkOutline(g);
  return toSprite(g);
}

const TREES: readonly Sprite[] = [buildBareTree(0), buildBareTree(2)];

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
// Iron fence, ground, path, foreground grass (seamless tiles)
// ---------------------------------------------------------------------------

/** A 16-wide iron fence segment: two barred posts with rounded finials, two rails; tiles sideways. */
const FENCE: Sprite = {
  rows: [
    '.kkk.....kkk....',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtkkkkkyxtkkkk',
    'kyxtktxxkyxtktxx',
    'kyxtkkkkkyxtkkkk',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtkkkkkyxtkkkk',
    'kyxtktxxkyxtktxx',
    'kyxtkkkkkyxtkkkk',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'kyxtk...kyxtk...',
    'ktttk...ktttk...',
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
// Stones: the low mossy Start_Stone and the gravestone variants
// ---------------------------------------------------------------------------

/** Shade a stone body cell on the stone ramp for moonlight from the top-left. */
function stoneTone(x: number, y: number, left: number, right: number, top: number, bottom: number): string {
  const fromLeft = x - left;
  const fromRight = right - x;
  const fromTop = y - top;
  const fromBottom = bottom - y;
  if (fromLeft <= 1 || fromTop <= 1) return 'y'; // moonlit upper-left faces
  if (fromRight <= 1 || fromBottom <= 1) return 't'; // shaded lower-right faces
  if (fromLeft <= 3 && fromTop <= 3) return 'x';
  if (fromRight <= 2 && fromBottom <= 3) return 's';
  return 'x';
}

/** Build a stone from a per-row half-width profile; caller adds moss/carving. */
function buildStone(w: number, h: number, halfWidth: readonly number[]): Grid {
  const g = blank(w, h);
  const cx = (w - 1) / 2;
  // Row range the stone occupies, for shading.
  let top = h;
  let bottom = 0;
  for (let y = 0; y < h; y++) {
    if ((halfWidth[y] ?? 0) > 0) {
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  for (let y = 0; y < h; y++) {
    const hw = halfWidth[y] ?? 0;
    if (hw <= 0) continue;
    const left = Math.round(cx - hw + 0.5);
    const right = Math.round(cx + hw - 0.5);
    for (let x = left; x <= right; x++) set(g, x, y, stoneTone(x, y, left, right, top, bottom));
  }
  return g;
}

function buildStartStone(): Sprite {
  const profile = [0, 0, 6, 10, 13, 15, 16, 16, 16, 16, 16, 16, 16, 16, 16, 17];
  const g = buildStone(36, 16, profile);
  // Moss crown over the top and clumps spilling down the sides.
  for (let x = 4; x < 32; x++) {
    if (isOpaque(get(g, x, 2))) set(g, x, 2, (x + 1) % 3 === 0 ? 'j' : 'n');
    if (isOpaque(get(g, x, 3)) && x % 2 === 0) set(g, x, 3, 'n');
  }
  stamp(g, 6, 3, ['.n.', 'nrn', '.r.']);
  stamp(g, 26, 4, ['.n.', 'nnr']);
  inkOutline(g);
  return toSprite(g);
}

const START_STONE = buildStartStone();

/** A small flower with its own ink outline, growing in front of a gravestone's foot. */
const FLOWER: readonly string[] = [
  '.kkk.',
  'kg7gk',
  'k7o7k',
  'kg7gk',
  '.knk.',
  'knnk.',
  '.kk..',
];

/**
 * What a gravestone builder draws on the face. The row shows the full stone;
 * a reveal copies its patch from the bare face (no carving, no grain), so the
 * number or letter has the face to itself.
 */
interface FaceDetail {
  readonly carving: boolean;
  readonly grain: boolean;
}

const FULL_FACE: FaceDetail = { carving: true, grain: true };
const BARE_FACE: FaceDetail = { carving: false, grain: false };

function buildGravestones(detail: FaceDetail): readonly Sprite[] {
  return [buildDomeStone(detail), buildArchStone(detail), buildCapStone(detail)];
}

// --- Gravestones, 44x44 ------------------------------------------------------
//
// Three friendly silhouettes on one 44x44 footprint, bottom-aligned: a broad
// dome with a carved moon and a flower, a tall arch with a carved star, and a
// slab under an overhanging capstone with a carved pumpkin and lots of moss.
// Every face is flat and wide from row 10 down to the plinth, so a reveal
// carved into it (rows 11..34) fits: two digits on every variant, "100" on the
// broad dome (variant 0, which `gravestoneVariant(100)` picks).

const STONE_W = 44;
const STONE_H = 44;
/** First row of the wider plinth every stone stands on. */
const PLINTH_TOP = 38;

/** Half-width per row -> a stone grid filled with a placeholder body colour. */
function stoneFromProfile(halfWidth: readonly number[]): Grid {
  const g = blank(STONE_W, STONE_H);
  for (let y = 0; y < STONE_H; y++) {
    const hw = halfWidth[y] ?? 0;
    if (hw <= 0) continue;
    for (let x = STONE_W / 2 - hw; x < STONE_W / 2 + hw; x++) set(g, x, y, 'x');
  }
  return g;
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

/**
 * Shade an outlined stone for moonlight from the top-left on the stone ramp:
 * lit rims along the top and the left, the body in `stoneMid`, two shaded
 * columns on the right and a shaded bottom row, the deepest tone only in the
 * lower-right corner. Only the placeholder body pixels are touched.
 */
function shadeStone(g: Grid, capEnd: number): void {
  const ink = (x: number, y: number): boolean => get(g, x, y) === 'k';
  const inkRight = (x: number, y: number): number => {
    for (let d = 1; d <= 4; d++) if (ink(x + d, y)) return d;
    return 99;
  };
  const out: Array<[number, number, string]> = [];
  for (let y = 0; y < STONE_H; y++) {
    for (let x = 0; x < STONE_W; x++) {
      if (get(g, x, y) !== 'x') continue;
      const right = inkRight(x, y);
      // The shaded right side of the slab, deepest at its outer edge.
      let ch = right === 1 ? 's' : right <= 3 ? 't' : 'x';
      const topLit = ink(x, y - 1) || (y < capEnd && ink(x, y - 2));
      const leftLit = ink(x - 1, y) || ink(x - 2, y);
      if ((topLit && right > 1) || (leftLit && right > 3)) ch = 'y';
      // The bottom row of every face sits in a little contact shade.
      if (ink(x, y + 1) && !topLit && !leftLit && ch === 'x') ch = 't';
      out.push([x, y, ch]);
    }
  }
  for (const [x, y, ch] of out) set(g, x, y, ch);
}

/** A few grain flecks on a stone face: `t` pits, each with a `y` glint below-right. */
function grain(g: Grid, flecks: ReadonlyArray<readonly [number, number]>): void {
  for (const [x, y] of flecks) {
    if (get(g, x, y) !== 'x') continue;
    set(g, x, y, 't');
    if (get(g, x + 1, y + 1) === 'x') set(g, x + 1, y + 1, 'y');
  }
}

/** Engrave a mask ('#' = groove) on the stone: a deep groove with a lit lower-right lip. */
function engrave(g: Grid, x0: number, y0: number, mask: readonly string[]): void {
  const groove = new Set<string>();
  mask.forEach((line, dy) => {
    [...line].forEach((ch, dx) => {
      if (ch === '#') groove.add(`${x0 + dx},${y0 + dy}`);
    });
  });
  for (const key of groove) {
    const [x, y] = key.split(',').map(Number) as [number, number];
    set(g, x, y, 's');
  }
  for (const key of groove) {
    const [x, y] = key.split(',').map(Number) as [number, number];
    const hx = x + 1;
    const hy = y + 1;
    const ch = get(g, hx, hy);
    if (!groove.has(`${hx},${hy}`) && (ch === 'x' || ch === 't')) set(g, hx, hy, 'y');
  }
}

/**
 * Paint a moss clump on the stone: `n` body, `j` sunlit tips, `r` shade.
 * Only stone pixels change; the outline and transparent pixels stay.
 */
function mossClump(g: Grid, x0: number, y0: number, pattern: readonly string[]): void {
  pattern.forEach((line, dy) => {
    [...line].forEach((ch, dx) => {
      if (ch === '.' || ch === ' ') return;
      const under = get(g, x0 + dx, y0 + dy);
      if (under === 'k' || !isOpaque(under)) return;
      set(g, x0 + dx, y0 + dy, ch);
    });
  });
}

const MOSS_TUFT: readonly string[] = ['.jn.', 'jnnr', 'nnrr'];
const MOSS_PATCH: readonly string[] = ['..jj...', '.jnnnj.', 'jnnrnnr', 'nnrrnrr'];
const MOSS_TRAIL: readonly string[] = ['j.', 'nj', 'n.', 'rn', 'n.', 'nr', '.n'];

/** A dome profile: an elliptic arc of `capRows` rows over a flat-sided body, on a wider plinth. */
function domeProfile(top: number, capRows: number, hw: number, plinthHw: number): number[] {
  const profile: number[] = [];
  for (let y = 0; y < STONE_H; y++) {
    if (y < top) profile.push(0);
    else if (y >= PLINTH_TOP) profile.push(plinthHw);
    else if (y < top + capRows) {
      const t = (top + capRows - y) / (capRows + 0.5);
      profile.push(Math.max(2, Math.round(hw * Math.sqrt(1 - t * t))));
    } else profile.push(hw);
  }
  return profile;
}

/** Grain flecks of each gravestone variant (`grain`): a `t` pit with its `y` glint below-right. */
const STONE_GRAIN: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [
    [8, 15],
    [31, 13],
    [12, 30],
    [33, 27],
    [27, 33],
    [7, 24],
  ],
  [
    [12, 8],
    [28, 12],
    [9, 21],
    [30, 31],
    [14, 33],
  ],
  [
    [10, 15],
    [30, 17],
    [8, 29],
    [26, 32],
  ],
];

/** Variant 0: a broad dome with a carved crescent moon and a flower by its foot. */
function buildDomeStone(detail: FaceDetail): Sprite {
  const g = stoneFromProfile(domeProfile(3, 8, 21, 22));
  inkOutline4(g);
  shadeStone(g, 12);
  if (detail.carving) engrave(g, 18, 18, CARVING_MOON);
  if (detail.grain) grain(g, STONE_GRAIN[0]!);
  // A hairline crack on the moonlit shoulder.
  set(g, 9, 7, 's');
  set(g, 10, 8, 's');
  set(g, 10, 9, 's');
  set(g, 11, 10, 's');
  mossClump(g, 6, 37, MOSS_PATCH);
  mossClump(g, 24, 38, MOSS_TUFT);
  mossClump(g, 33, 39, MOSS_TUFT);
  // A flower in front of the left foot, below the reveal.
  stamp(g, 2, 36, FLOWER);
  return toSprite(g);
}

/** Variant 1: the tallest, a rounded arch (no cross) with a carved star. */
function buildArchStone(detail: FaceDetail): Sprite {
  const arch = [4, 8, 11, 13, 14, 15, 16, 16, 17, 17];
  const profile: number[] = [];
  for (let y = 0; y < STONE_H; y++) {
    if (y < arch.length) profile.push(arch[y] ?? 0);
    else if (y >= PLINTH_TOP) profile.push(20);
    else profile.push(18);
  }
  const g = stoneFromProfile(profile);
  inkOutline4(g);
  shadeStone(g, 10);
  if (detail.carving) engrave(g, 17, 18, CARVING_STAR);
  if (detail.grain) grain(g, STONE_GRAIN[1]!);
  mossClump(g, 3, 38, MOSS_PATCH);
  mossClump(g, 5, 31, MOSS_TRAIL);
  mossClump(g, 28, 39, MOSS_TUFT);
  return toSprite(g);
}

/** Variant 2: the lowest, a round-shouldered slab with a little ball on top, a carved pumpkin, lots of moss. */
function buildCapStone(detail: FaceDetail): Sprite {
  // A round knob (rows 1-5) on a short neck, then the slab's rounded shoulders.
  const top = [0, 2, 3, 3, 3, 2, 1, 14, 17, 18];
  const profile: number[] = [];
  for (let y = 0; y < STONE_H; y++) {
    if (y < top.length) profile.push(top[y] ?? 0);
    else if (y >= PLINTH_TOP) profile.push(21);
    else profile.push(19);
  }
  const g = stoneFromProfile(profile);
  inkOutline4(g);
  shadeStone(g, 11);
  if (detail.carving) engrave(g, 15, 18, CARVING_PUMPKIN);
  if (detail.grain) grain(g, STONE_GRAIN[2]!);
  // Moss on the moonlit shoulder and down the left side, thick at the plinth.
  mossClump(g, 7, 7, ['...jj', '.jjnn', 'jnnrn', 'nnr..']);
  mossClump(g, 29, 8, ['.jj', 'jnn']);
  mossClump(g, 4, 11, MOSS_TRAIL);
  mossClump(g, 4, 19, MOSS_TRAIL);
  mossClump(g, 2, 37, ['..jj....jjj...', '.jnnj..jnnnj.j', 'jnnrnnjnnrnnjn', 'nnrrnnnnrrnnnr', 'nrrnrrnnrrrnrr']);
  mossClump(g, 22, 38, MOSS_PATCH);
  mossClump(g, 33, 39, MOSS_TUFT);
  return toSprite(g);
}

/** Friendly carvings, engraved in the middle of the face (a carved reveal takes their place). */
const CARVING_MOON: readonly string[] = [
  '...###.',
  '.###...',
  '.##....',
  '##.....',
  '##.....',
  '##.....',
  '.##....',
  '.###...',
  '...###.',
];
const CARVING_STAR: readonly string[] = [
  '....#....',
  '...###...',
  '...###...',
  '#########',
  '.#######.',
  '..#####..',
  '..##.##..',
  '.##...##.',
  '.#.....#.',
];
const CARVING_PUMPKIN: readonly string[] = [
  '......##.....',
  '..##..#......',
  '...####......',
  '..####.####..',
  '.###########.',
  '###..###..###',
  '#############',
  '###.#####.###',
  '.###.....###.',
  '..#########..',
];

const GRAVESTONES = buildGravestones(FULL_FACE);
/** The gravestones with a bare face (no carving, no grain): the stone a reveal is carved into. */
const GRAVESTONE_FACES = buildGravestones(BARE_FACE);

// ---------------------------------------------------------------------------
// Pumpkins: unlit, lit and glowing (same 14x14 footprint)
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
 * A warm dithered light pool on the ground under a lit pumpkin: a wide, flat
 * ellipse, densest at its centre (hidden under the pumpkin) and thinning out
 * to a sparse ordered dot grid at the rim. Steady; never animated.
 */
function buildLightPool(): Sprite {
  const w = 34;
  const h = 8;
  const g = blank(w, h);
  const cx = (w - 1) / 2;
  const cy = h - 3;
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
 * The brighter pool of a glowing pumpkin (switched on once, at the finale):
 * the same 34x8 footprint as `lightPool`, denser and warmer, with a
 * `warmLight` core, so the whole row reads as lit up. Steady; never animated.
 */
function buildGlowPool(): Sprite {
  const w = 34;
  const h = 8;
  const g = blank(w, h);
  const cx = (w - 1) / 2;
  const cy = h - 3;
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
// The ghost's shadow on a stone crown (built per stone, not stored tiles)
// ---------------------------------------------------------------------------

/** A crown row needs at least this many inner pixels around the centre column (so a finial is skipped). */
const CROWN_MIN_SPAN = 7;

/** True for an opaque pixel that is not part of the `ink` outline. */
function isInner(ch: string | undefined): boolean {
  return ch !== undefined && ch !== TRANSPARENT && ch !== ' ' && ch !== 'k';
}

/**
 * The first crown row of a stone sprite: the first row whose inner (non-`ink`)
 * pixels run unbroken across at least CROWN_MIN_SPAN columns around the centre
 * column `floor(width / 2)`, where the ghost's anchor sits. A small finial on
 * top (too narrow) is skipped, so the shadow lands on the stone's top face.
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
 * of `stone`, for a ghost centred over it: a sprite of the stone's size that
 * holds only the shadow's `ink` pixels that fall on the stone's inner pixels,
 * its top row on `crownRow`, its centre column on the stone's centre column.
 * Drawn over the stone, it follows the crown's curve and never spills into
 * the sky or onto the outline. Steady (no animation).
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
// Carved reveals and tight kiro8 text (built per text, not stored tiles)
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

/** Step of a reveal: 1 the shallow first cut, 2 the full carving. */
export type RevealStep = 1 | 2;

/** Where the reveal patch of `text` sits on its 44x44 gravestone sprite (top-left, stone px). */
function revealPatchOrigin(width: number): { readonly left: number; readonly top: number } {
  return { left: STONE_W / 2 - Math.floor(width / 2), top: ROW_METRICS.revealInset };
}

/**
 * The bare face of gravestone `variant` under a reveal patch: the stone with
 * no carving and no grain, except the grain flecks that cross the patch edge
 * (they are drawn whole, so the patch meets the stone around it with no seam).
 */
function bareFacePatch(variant: number, left: number, top: number, w: number, h: number): Grid {
  const v = ((Math.trunc(variant) % GRAVESTONE_FACES.length) + GRAVESTONE_FACES.length) % GRAVESTONE_FACES.length;
  const stone: Grid = (GRAVESTONE_FACES[v]?.rows ?? []).map((row) => [...row]);
  const inside = (x: number, y: number): boolean => x >= left && x < left + w && y >= top && y < top + h;
  grain(
    stone,
    (STONE_GRAIN[v] ?? []).filter(([x, y]) => !(inside(x, y) && inside(x + 1, y + 1))),
  );
  const g = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(g, x, y, get(stone, left + x, top + y));
  return g;
}

/** The lit pumpkin's centre, in stone px of the gravestone it stands in front of. */
const PUMPKIN_ON_STONE = Object.freeze({
  x: STONE_W / 2 + ROW_METRICS.pumpkinDx,
  y: STONE_H + ROW_METRICS.pumpkinFront - Math.ceil(ROW_METRICS.pumpkinH / 2),
});

/**
 * Density (Bayer threshold, 0..16) of the lit pumpkin's warm tint at a carved
 * pixel `d` stone px from the pumpkin: a few steady pixels near it, none far up.
 */
function warmTintLevel(d: number): number {
  if (d < 17) return 6;
  if (d < 21) return 4;
  if (d < 24) return 1;
  return 0;
}

/** Art px a carved reveal lifts the diacritic row (acute, dot) off the cap's top bar. */
export const REVEAL_MARK_LIFT = 1;

/**
 * A Reveal carved into the face of gravestone `variant`: a patch of the
 * stone's own bare face, `revealTabletWidth(text)` x `REVEAL_TABLET.height`
 * art px, drawn over the stone at its reveal place so it hides the stone's
 * carving (moon, star or pumpkin) and the grain near the glyphs.
 *
 * Normal mode, step 2: each glyph stroke (kiro8 at glyph scale 2) is cut in
 * `ink`; with moonlight from the top-left, the cut's shaded upper-left lip is
 * `stoneShade` and its lit lower-right edge `stoneLight` (1 px each, never
 * over a stroke). The lit pumpkin below warms a few of those edge pixels in a
 * steady ordered dither (`warmLight` on the lit edge, `warmDeep` in the shade),
 * densest near the pumpkin. Step 1 is the first shallow cut: the glyph in
 * `stoneDeep` only, no edges and no warm pixels.
 *
 * High contrast: `cream` glyphs on a plain `ink` plate (`hcInk` on `hcBg`;
 * step 1 in `gold`, `hcAccent`) with softly rounded corners, no edges, no tint.
 *
 * The ink's cap height sits centred in the patch; diacritics and the ogonek
 * fit inside. Empty text gives an empty sprite.
 */
export function engravedReveal(text: string, step: RevealStep, highContrast: boolean, variant: number): Sprite {
  const w = revealTabletWidth(text);
  if (w === 0) return { rows: [] };
  const h = REVEAL_TABLET.height;
  const { pixels, width } = tightInk(text, ROW_METRICS.revealScale);
  const x0 = Math.floor((w - width) / 2);
  const y0 = REVEAL_TABLET.glyphTop;
  // The diacritic row (cell row 0) sits on the cap's top bar in kiro8; carved, it
  // is lifted one art px so the acute or dot reads as its own mark.
  const glyph = pixels.map(
    ([x, y]) => [x0 + x, y0 + y - (y < ROW_METRICS.revealScale ? REVEAL_MARK_LIFT : 0)] as const,
  );

  if (highContrast) {
    const g = blank(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(g, x, y, 'k');
    for (const [cx, cy] of [
      [0, 0],
      [w - 1, 0],
      [0, h - 1],
      [w - 1, h - 1],
    ] as const) {
      set(g, cx, cy, TRANSPARENT);
    }
    for (const [x, y] of glyph) set(g, x, y, step === 1 ? 'g' : 'c');
    return toSprite(g);
  }

  const { left, top } = revealPatchOrigin(w);
  const g = bareFacePatch(variant, left, top, w, h);
  if (step === 1) {
    for (const [x, y] of glyph) set(g, x, y, 's');
    return toSprite(g);
  }
  const strokes = new Set(glyph.map(([x, y]) => `${x},${y}`));
  const isStroke = (x: number, y: number): boolean => strokes.has(`${x},${y}`);
  const warm = (x: number, y: number): boolean => {
    const d = Math.hypot(left + x - PUMPKIN_ON_STONE.x, top + y - PUMPKIN_ON_STONE.y);
    return bayer4(x, y) < warmTintLevel(d);
  };
  const edges: Array<[number, number, string]> = [];
  for (const [x, y] of glyph) {
    if (!isStroke(x - 1, y - 1)) edges.push([x - 1, y - 1, 'shade']);
  }
  for (const [x, y] of glyph) {
    if (!isStroke(x + 1, y + 1)) edges.push([x + 1, y + 1, 'lit']);
  }
  // The lit edge wins where a shaded lip and a lit edge meet (applied last).
  for (const [x, y, kind] of edges) {
    if (kind === 'shade') set(g, x, y, 't');
    else set(g, x, y, warm(x, y) ? '6' : 'y');
  }
  for (const [x, y] of glyph) set(g, x, y, 'k');
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// Public tile set and animation list
// ---------------------------------------------------------------------------

/**
 * Every graveyard tile and particle, drawn in the game palette. Repeating
 * tiles (`skyBands`, `ground`, `path`, `foregroundGrass`, `fence`) tile with
 * no seam; props carry a single `ink` outline.
 */
export const GRAVEYARD = Object.freeze({
  skyBands: SKY_BANDS,
  starSmall: STAR_SMALL,
  starBig: STAR_BIG,
  starTwinkle: STAR_TWINKLE,
  moon: MOON,
  moonHalo: MOON_HALO,
  clouds: CLOUDS,
  farHills: FAR_HILLS,
  nearHills: NEAR_HILLS,
  chapel: CHAPEL,
  trees: TREES,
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
  startStone: START_STONE,
  gravestones: GRAVESTONES,
  pumpkinUnlit: PUMPKIN_UNLIT,
  pumpkinLit: PUMPKIN_LIT,
  pumpkinGlow: PUMPKIN_GLOW,
  lightPool: LIGHT_POOL,
  glowPool: GLOW_POOL,
  starParticle: STAR_PARTICLE,
});

/** Slow star twinkle: 2 frames, 1 change per second. */
export const STAR_TWINKLE_ANIM: AnimSpec = { name: 'starTwinkle', frames: 2, fps: 1, idle: true };
/** Firefly pulse: 2 frames, 2 changes per second. */
export const FIREFLY_ANIM: AnimSpec = { name: 'firefly', frames: 2, fps: 2, idle: true };
/** Star puff: 4 frames played once on a landing; not an idle loop. */
export const STAR_PUFF_ANIM: AnimSpec = { name: 'starPuff', frames: 4, fps: 3, idle: false };

/** Every graveyard animation, in one list (frame 0 is the calm look). */
export const GRAVEYARD_ANIMS: readonly AnimSpec[] = Object.freeze([
  STAR_TWINKLE_ANIM,
  FIREFLY_ANIM,
  STAR_PUFF_ANIM,
]);

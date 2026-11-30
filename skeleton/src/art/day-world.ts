/**
 * The sunny autumn day of the shared world: the same meadow, row and house as
 * the night (`night-world.ts`), drawn with the day palette
 * (`GAME_DAY_PALETTE`), plus the few pieces the day has instead of the
 * night's: a warm sun with a gentle, wide-awake face and its steady rays in
 * place of the sleepy moon and its halo, white puffy clouds in place of the
 * dithered night clouds, hazy far hills, the cottage with sky in its windows,
 * sunlit autumn trees and little butterflies in place of the fireflies. No
 * stars by day.
 *
 * Pure data and functions: no DOM, no Phaser. Every sprite is `{ rows }` of
 * game sprite characters; a renderer turns it into a texture with
 * `gameTextureData(sprite, false, 'day')` (or `lookTextureData(sprite, 'day')`).
 * High contrast never uses these: it draws the night's high-contrast art.
 *
 * Art direction (the "Game art" rules of the design system): one 1-px `ink`
 * outline on every prop (the sun, its rays, the butterflies); sunlight from
 * the top-left, so the lit side is the upper-left and the shade the
 * lower-right; ordered (Bayer) dithering for the haze and the sky; no
 * gradient, alpha edge, blur or anti-aliasing. The background clouds have no
 * outline, so they never look like the Reveal_Clouds of the row. Everything
 * is friendly and round. All art is original.
 *
 * Sizes: the sun is `MOON_SIZE` square and its rays `MOON_HALO_SIZE` square,
 * so they sit in the moon's rects (`moonRect`, `moonHaloRect`); the clouds
 * and the far hills are the night ones' sizes.
 */

import type { AnimSpec } from '../console/art/motion';
import type { Sprite } from '../console/art/sprites';
import { NIGHT_WORLD, cottageSprite, treeSprite } from './night-world';
import { MOON_HALO_SIZE, MOON_RADIUS, MOON_SIZE } from './scene-layout';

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

function isOpaque(ch: string | undefined): boolean {
  return ch !== undefined && ch !== T && ch !== ' ';
}

function stamp(g: Grid, x0: number, y0: number, pattern: readonly string[]): void {
  pattern.forEach((line, y) => {
    [...line].forEach((ch, x) => {
      if (isOpaque(ch)) set(g, x0 + x, y0 + y, ch);
    });
  });
}

/** Every opaque pixel that touches a transparent one (8-neighbour) becomes `ink`. */
function inkOutline(g: Grid): void {
  const edges: Array<[number, number]> = [];
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (!isOpaque(ch)) return;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx !== 0 || dy !== 0) && !isOpaque(get(g, x + dx, y + dy))) {
            edges.push([x, y]);
            return;
          }
        }
      }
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

/** The 4x4 ordered (Bayer) threshold at (x, y), 0 to 15/16. */
function bayer(x: number, y: number): number {
  return (BAYER4[((y % 4) + 4) % 4]?.[((x % 4) + 4) % 4] ?? 0) / 16;
}

// ---------------------------------------------------------------------------
// The sun and its rays
// ---------------------------------------------------------------------------

/** Sunlight on the sun's own ball: from the top-left and a little in front (unit length). */
const SUN_LIGHT = [-0.5, -0.55, 0.67] as const;

/**
 * The sun, `MOON_SIZE` square: a round, warm face shaded as a ball, a `cream`
 * highlight on the upper-left, a `warmLight` and `gold` body and a thin
 * `warmMid` crescent on the lower-right rim, ordered dither where two tones
 * meet. Wide-awake round eyes with a glint (the moon sleeps, the sun is up), a
 * happy smile and rosy cheeks. `ink` outline.
 */
function buildSun(): Sprite {
  const d = MOON_SIZE;
  const r = MOON_RADIUS;
  const c = (d - 1) / 2;
  const [lx, ly, lz] = SUN_LIGHT;
  const g = blank(d, d);
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      const nx = (x - c) / r;
      const ny = (y - c) / r;
      const rr = nx * nx + ny * ny;
      if (rr > 1) continue;
      const lit = nx * lx + ny * ly + Math.sqrt(1 - rr) * lz + (bayer(x, y) - 0.5) * 0.16;
      set(g, x, y, lit > 0.9 ? 'c' : lit > 0.45 ? '7' : lit > -0.25 ? 'g' : '6');
    }
  }
  // Round open eyes with a cream glint, a wide happy smile, rosy cheeks.
  const eye = ['.kk.', 'kkck', 'kkkk', '.kk.'];
  stamp(g, 15, 17, eye);
  stamp(g, 29, 17, eye);
  stamp(g, 18, 27, ['k.........k', '.k.......k.', '..kk...kk..', '....kkk....']);
  stamp(g, 12, 25, ['oo', 'oo']);
  stamp(g, 34, 25, ['oo', 'oo']);
  inkOutline(g);
  return toSprite(g);
}

/** The rays: how many, and how far the long and the short ones reach from the centre. */
const RAY_COUNT = 12;
const RAY_LONG = 32.4;
const RAY_SHORT = 29.2;
/** The rays start this far out, just under the sun's rim, so no gap shows between them and the face. */
const RAY_FROM = MOON_RADIUS - 1;

/**
 * The sun's steady rays, `MOON_HALO_SIZE` square, drawn behind the sun in the
 * moon halo's rect: twelve rounded wedges, long and short in turn, `gold` on
 * their sunlit upper-left edge and `warmMid` in their body, each with an `ink`
 * outline. They never move or pulse.
 */
function buildSunRays(): Sprite {
  const d = MOON_HALO_SIZE;
  const c = (d - 1) / 2;
  const g = blank(d, d);
  const step = (2 * Math.PI) / RAY_COUNT;
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      const dx = x - c;
      const dy = y - c;
      const dist = Math.hypot(dx, dy);
      if (dist < RAY_FROM) continue;
      const angle = Math.atan2(dy, dx) + Math.PI / RAY_COUNT / 2;
      const k = Math.round(angle / step);
      const off = Math.abs(angle - k * step);
      const reach = ((k % 2) + 2) % 2 === 0 ? RAY_LONG : RAY_SHORT;
      if (dist > reach) continue;
      // A wedge that narrows outward and ends in a round tip.
      const half = 0.17 * (1 - (dist - RAY_FROM) / (reach - RAY_FROM + 2)) + 0.02;
      if (off > half) continue;
      const litSide = Math.sin(k * step - Math.PI / RAY_COUNT / 2) < 0.2 && Math.cos(k * step) < 0.6;
      set(g, x, y, litSide ? 'g' : '6');
    }
  }
  inkOutline(g);
  // The disc covers the inner ends; clear what the disc would hide anyway, so only the rays' sides keep an outline.
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) if (Math.hypot(x - c, y - c) < RAY_FROM - 0.5) set(g, x, y, T);
  }
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// White puffy clouds
// ---------------------------------------------------------------------------

/**
 * A white day cloud of round lumps (centre x, centre y, x radius, y radius):
 * a `cream` sunlit top, a whitewashed `stoneLight` body and a flat, soft
 * `stoneMid` belly with a `nightLight` sky-blue rim, joined with an ordered
 * dither. No outline: a soft silhouette behind the row's outlined clouds.
 */
function buildDayCloud(lumps: ReadonlyArray<readonly [number, number, number, number]>, w: number, h: number): Sprite {
  const g = blank(w, h);
  const flat = h - 4;
  const inside = (x: number, y: number): boolean =>
    y <= flat &&
    lumps.some(([cx, cy, rx, ry]) => {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      return nx * nx + ny * ny <= 1;
    });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      const top = !inside(x, y - 1) || !inside(x, y - 2);
      const belly = flat - y;
      const t = bayer(x, y);
      let ch = 'y';
      if (top && !inside(x - 1, y - 1)) ch = 'c';
      else if (top) ch = t < 0.6 ? 'c' : 'y';
      if (belly <= 0) ch = '3';
      else if (belly <= 1) ch = t < 0.75 ? 'x' : '3';
      else if (belly <= 3) ch = t < 0.5 ? 'x' : 'y';
      set(g, x, y, ch);
    }
  }
  return toSprite(g);
}

const DAY_CLOUDS: readonly Sprite[] = Object.freeze([
  buildDayCloud(
    [
      [14, 15, 11, 7],
      [27, 11, 11, 9],
      [41, 12, 10, 8],
      [52, 16, 9, 6],
    ],
    64,
    24,
  ),
  buildDayCloud(
    [
      [12, 13, 9, 6],
      [23, 9, 10, 8],
      [35, 13, 9, 6],
    ],
    46,
    20,
  ),
  buildDayCloud(
    [
      [16, 18, 13, 8],
      [30, 13, 13, 11],
      [47, 12, 12, 10],
      [63, 18, 12, 7],
    ],
    78,
    28,
  ),
]);

// ---------------------------------------------------------------------------
// Hazy far hills and the cottage by day
// ---------------------------------------------------------------------------

/** How deep (px below its crest) the haze reaches into the far ridge by day. */
const HAZE_DEPTH = 9;

/**
 * The far ridge by day: the night ridge's shape in a sunlit green, its crest
 * the light moss tone and its shaded shoulders moss, with the horizon haze
 * thinning down from the crest in an ordered dither (atmospheric
 * perspective). Below the haze the green is solid, so the cottage's knoll
 * meets it with no seam.
 */
function dayHaze(sprite: Sprite): Sprite {
  const w = sprite.rows[0]?.length ?? 0;
  const tops: number[] = [];
  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < sprite.rows.length && !isOpaque(sprite.rows[y]?.[x])) y++;
    tops.push(y);
  }
  return toSprite(
    sprite.rows.map((row, y) =>
      [...row].map((ch, x) => {
        if (ch === '3') return 'j';
        if (ch === '1') return 'n';
        if (ch !== '2') return ch;
        const depth = y - (tops[x] ?? 0);
        return bayer(x, y) < 0.55 * (1 - depth / HAZE_DEPTH) ? '3' : 'n';
      }),
    ),
  );
}

const DAY_FAR_HILLS = dayHaze(NIGHT_WORLD.farHills);

// ---------------------------------------------------------------------------
// Butterflies (the day's fireflies)
// ---------------------------------------------------------------------------

/** The wing tones of a butterfly kind: lit spot, wing, wing edge. */
const BUTTERFLY_KINDS: ReadonlyArray<readonly [string, string, string]> = [
  ['g', 'o', 'e'], // a little orange one
  ['c', 'l', 'q'], // a lilac one
  ['c', 'g', '6'], // a lemon one
];

/**
 * Wings raised together over its back (frame 0, the calm resting look, as a
 * butterfly rests) and wings open (frame 1): `S` the lit spot, `W` the wing, `w` the lower wing's edge tone, `B` the
 * body. The outline is drawn round the outside, so every wing pixel keeps
 * its colour.
 */
const BUTTERFLY_MASKS: readonly (readonly string[])[] = [
  ['.........', '..WW.WW..', '..WSBSW..', '...wBw...', '....w....'],
  ['.WW...WW.', 'WSWW.WWSW', 'WWWWBWWWW', '.wwWBWww.', '..ww.ww..'],
];

function buildButterfly(kind: number, frame: number): Sprite {
  const [spot, wing, edge] = BUTTERFLY_KINDS[kind]!;
  const mask = BUTTERFLY_MASKS[frame]!;
  const w = (mask[0]?.length ?? 0) + 2;
  const h = mask.length + 3;
  const g = blank(w, h);
  mask.forEach((line, y) =>
    [...line].forEach((ch, x) => {
      const tone = ch === 'S' ? spot : ch === 'W' ? wing : ch === 'w' ? edge : ch === 'B' ? 'k' : T;
      if (isOpaque(tone)) set(g, x + 1, y + 2, tone);
    }),
  );
  // A 1-px ink rim round the outside (4-neighbour), then the antennae.
  const rim: Array<[number, number]> = [];
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (isOpaque(ch)) return;
      if ([get(g, x - 1, y), get(g, x + 1, y), get(g, x, y - 1), get(g, x, y + 1)].some(isOpaque)) rim.push([x, y]);
    }),
  );
  for (const [x, y] of rim) set(g, x, y, 'k');
  const mid = Math.floor(w / 2);
  if (frame === 1) {
    set(g, mid - 1, 1, 'k');
    set(g, mid + 1, 1, 'k');
    set(g, mid - 2, 0, 'k');
    set(g, mid + 2, 0, 'k');
  }
  return toSprite(g);
}

const BUTTERFLIES: readonly (readonly Sprite[])[] = Object.freeze(
  BUTTERFLY_KINDS.map((_, kind) => Object.freeze([buildButterfly(kind, 0), buildButterfly(kind, 1)])),
);

// ---------------------------------------------------------------------------
// Public tile set and animations
// ---------------------------------------------------------------------------

/**
 * The day's own tiles. Draw them with the day palette. The rest of the world
 * (sky bands, near hills, fence, ground, path, grass, the row, the stump,
 * the clouds of the reveals) is the night's art in the day palette.
 */
export const DAY_WORLD = Object.freeze({
  sun: buildSun(),
  sunRays: buildSunRays(),
  clouds: DAY_CLOUDS,
  farHills: DAY_FAR_HILLS,
  cottage: cottageSprite('day'),
  trees: Object.freeze([treeSprite(0, 'day'), treeSprite(1, 'day')]),
  butterflies: BUTTERFLIES,
});

export type DayWorld = typeof DAY_WORLD;

/** A butterfly's wing beat: 2 frames, 2 changes a second (the fireflies' rate). */
export const BUTTERFLY_ANIM: AnimSpec = { name: 'butterfly', frames: 2, fps: 2, idle: true };

/** Every animation of the day world (frame 0 is the calm look). */
export const DAY_WORLD_ANIMS: readonly AnimSpec[] = Object.freeze([BUTTERFLY_ANIM]);

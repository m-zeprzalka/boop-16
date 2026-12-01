/**
 * GHOST GLIDE tiles: the round paper lantern the ghost collects (lit from
 * inside, with its letter, number or a friendly face), the glow round it whose
 * rim is the catch window, the small lantern of the trail and the progress
 * display, and the motion of the celebration.
 *
 * Pure data and functions: no DOM, no Phaser. Every sprite is `{ rows }` of
 * game sprite characters (`GAME_SPRITE_PALETTE`); the scene turns it into a
 * texture per look with `lookTextureData`. The game's own art lives in its
 * cartridge folder: only its scene and its tests read it. All art is original.
 *
 * Art direction (the "Game art" rules of the design system): one 1-px `ink`
 * outline on every prop, glows in ordered dither switched on once and never
 * pulsing, the lantern lit from inside (cream at its heart, gold, warm orange
 * at its rim, a little shade low on the right), wooden caps lit from the
 * top-left, a pumpkin-orange tassel.
 *
 * Char legend: k ink  b woodDark  w wood  h woodLight  c cream  g gold
 *              o pumpkin  e ember  5 warmShade  6 warmMid  7 warmLight
 *
 * _Requirements: ghost-glide 4.3, 7.3, 7.4, 7.5, 7.6_
 */
import {
  CAP_HEIGHT,
  CAP_TOP,
  GLYPH_H,
  animalOfReveal,
  inkRows,
  measureText,
  plateAnimal,
  revealInk,
  tightTextSprite,
  type FontCut,
} from '../../skeleton/src/index';
import type { Sprite } from '../../skeleton/src/index';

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
function inkOutline(g: Grid): void {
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
/** Ordered-dither threshold 0..1 for pixel (x, y). */
function bayer(x: number, y: number): number {
  return (BAYER4[y & 3]![x & 3]! + 0.5) / 16;
}

// ---------------------------------------------------------------------------
// The paper lantern
// ---------------------------------------------------------------------------

/** Size of the paper lantern sprite and where its centre (the logic's lantern centre) lies in it. */
export const LANTERN_W = 29;
export const LANTERN_H = 37;
export const LANTERN_CENTRE: Readonly<{ x: number; y: number }> = Object.freeze({ x: 14, y: 18 });
/** The round paper: half its width and half its height round the centre. */
export const PAPER_RX = 14;
export const PAPER_RY = 12.5;

/**
 * The round paper lantern, lit from inside: a cord, a wooden cap, the ribbed
 * paper (cream at its heart where the label goes, gold, warm orange at the
 * rim, a little shade low on the right), a wooden foot and a pumpkin tassel.
 * With `face` a friendly face is painted on it (two eyes, a smile, a blush),
 * for runs that show no letter or number.
 */
export function paperLanternSprite(face: boolean, highContrast = false): Sprite {
  const g = blank(LANTERN_W, LANTERN_H);
  const cx = LANTERN_CENTRE.x;
  const cy = LANTERN_CENTRE.y;

  // The paper: an ellipse, shaded by how far a pixel lies from the lit heart (a little up and left).
  const top = Math.ceil(cy - PAPER_RY);
  const bottom = Math.floor(cy + PAPER_RY);
  for (let y = top; y <= bottom; y++) {
    for (let x = 0; x < LANTERN_W; x++) {
      const nx = (x - cx) / (PAPER_RX + 0.5);
      const ny = (y - cy) / (PAPER_RY + 0.5);
      if (nx * nx + ny * ny > 1) continue;
      const lx = (x - cx + 1.5) / (PAPER_RX + 0.5);
      const ly = (y - cy + 1.5) / (PAPER_RY + 0.5);
      const r = Math.sqrt(lx * lx + ly * ly);
      let ch = r < 0.56 ? 'c' : r < 0.8 ? 'g' : r < 0.97 ? '6' : 'o';
      // The ribs: every fourth row a shade darker (they run behind the label too, faintly).
      const rib = (y - top) % 4 === 2;
      if (rib) ch = ch === 'c' ? '7' : ch === 'g' ? '6' : ch === '6' ? 'o' : 'e';
      // A little shade low on the right, away from the moonlight.
      if (!rib && ch === 'o' && x > cx && y > cy) ch = 'e';
      set(g, x, y, ch);
    }
  }
  // The caps: wood, lit from the top-left, wider at the paper.
  const capRows: ReadonlyArray<readonly [number, number]> = [
    [top - 3, 4],
    [top - 2, 6],
    [top - 1, 7],
  ];
  for (const [y, half] of capRows) {
    for (let x = cx - half; x <= cx + half; x++) set(g, x, y, x < cx - half + 2 ? 'h' : x > cx + half - 2 ? 'b' : 'w');
  }
  const footRows: ReadonlyArray<readonly [number, number]> = [
    [bottom + 1, 6],
    [bottom + 2, 4],
  ];
  for (const [y, half] of footRows) {
    for (let x = cx - half; x <= cx + half; x++) set(g, x, y, x < cx - half + 2 ? 'h' : x > cx + half - 2 ? 'b' : 'w');
  }
  // The cord above the cap.
  for (let y = 0; y < top - 3; y++) set(g, cx, y, 'w');
  // The tassel under the foot: a knot, then a little brush that widens.
  const tasselTop = bottom + 3;
  set(g, cx, tasselTop, 'o');
  for (let y = tasselTop + 1; y < LANTERN_H; y++) {
    const half = y - tasselTop >= 2 ? 1 : 0;
    for (let x = cx - half; x <= cx + half; x++) set(g, x, y, x > cx ? 'e' : 'o');
  }
  inkOutline(g);

  if (face) {
    // Two big eyes with a glint, a soft smile and a blush on the left, like the moon and the sun.
    for (const ex of [cx - 6, cx + 4]) {
      set(g, ex, cy - 3, 'k');
      set(g, ex + 1, cy - 3, 'k');
      set(g, ex, cy - 2, 'k');
      set(g, ex + 1, cy - 2, 'k');
      set(g, ex, cy - 3, 'c');
    }
    set(g, cx - 3, cy + 2, 'k');
    for (let x = cx - 2; x <= cx + 2; x++) set(g, x, cy + 3, 'k');
    set(g, cx + 3, cy + 2, 'k');
    set(g, cx - 8, cy + 1, 'o');
    set(g, cx - 7, cy + 1, 'o');
  }
  return highContrast ? highContrastLantern(toSprite(g)) : toSprite(g);
}

/**
 * A lantern for high contrast: one whole shape, as the ghost is. The paper
 * becomes plain `cream` (white), its rim and tassel `gold` (the accent), the
 * wood `pumpkin` (orange); the outline, the eyes and the label stay `ink`.
 */
export function highContrastLantern(sprite: Sprite): Sprite {
  const map: Readonly<Record<string, string>> = { '7': 'c', g: 'c', '6': 'c', o: 'g', e: 'g', h: 'o', w: 'o', b: 'o' };
  return Object.freeze({ rows: Object.freeze(sprite.rows.map((row) => [...row].map((ch) => map[ch] ?? ch).join(''))) });
}

/** The widest label the paper's lit heart holds, art px. */
export const LABEL_MAX_W = 22;

/** The row a label's ink is centred on: the middle of the paper's lit heart, one px over the lantern's centre. */
const LABEL_CENTRE_Y = LANTERN_CENTRE.y - 1;

/** The label's ink, centred on the lit heart, lies on the lit paper only (never its outline or caps). */
function fitsPaper(label: string, cut: FontCut, scale: number): boolean {
  if (measureText(label, cut) * scale > LABEL_MAX_W) return false;
  const paper = paperLanternSprite(false);
  const rows = inkRows(label, scale, cut);
  if (rows === null) return true;
  const w = measureText(label, cut) * scale;
  const ox = LANTERN_CENTRE.x - Math.floor(w / 2);
  const oy = LABEL_CENTRE_Y - rows.top - Math.floor((rows.bottom - rows.top) / 2);
  return revealInk(label, scale, cut).pixels.every(([x, y]) => 'c7g6o'.includes(paper.rows[oy + y]?.[ox + x] ?? '.'));
}

/**
 * The cut and font scale of a lantern label: a letter or a digit bold at 2 (the
 * game's label role), a two-digit number in the regular cut at 2 (every one of
 * them, so a run of numbers keeps one look), and "100" bold at 1: each the
 * first that fits the lit paper.
 */
export function lanternLabelStyle(label: string): { readonly cut: FontCut; readonly scale: number } {
  const tries: ReadonlyArray<readonly [FontCut, number]> =
    [...label].length <= 1 ? [['bold', 2], ['regular', 2], ['bold', 1]] : [['regular', 2], ['bold', 1], ['regular', 1]];
  for (const [cut, scale] of tries) {
    if (fitsPaper(label, cut, scale)) return { cut, scale };
  }
  return { cut: 'regular', scale: 1 };
}

/** Font scale of a lantern label (`lanternLabelStyle`). */
export function lanternLabelScale(label: string): number {
  return lanternLabelStyle(label).scale;
}

/**
 * The label painted on the lantern, in `ink`, in its `lanternLabelStyle`. The
 * whole glyph cell is kept, so an acute or a dot above a capital and an ogonek
 * below it stay on the paper. An empty label gives a 1 x 1 transparent sprite
 * (the face is on the lantern itself). An animal reveal gives the animal at 1x
 * (cut to its ink), the white high-contrast animal with `highContrast`.
 */
export function lanternLabelSprite(label: string, highContrast = false): Sprite {
  if (label === '') return Object.freeze({ rows: Object.freeze([T]) });
  const animal = animalOfReveal(label);
  if (animal !== null) {
    // An animal at 1x (16 art px) on the lit paper; the high-contrast lantern's paper is white.
    const pic = plateAnimal(animal, 1, highContrast);
    const g = blank(pic.w, pic.h);
    for (const [x, y, ch] of pic.pixels) set(g, x, y, ch);
    return toSprite(g);
  }
  const { cut, scale } = lanternLabelStyle(label);
  return tightTextSprite(label, 'k', scale, cut);
}

/**
 * Where the label's top-left goes, relative to the lantern's centre: centred
 * across, and its ink centred down (so an acute or a dot over a capital and an
 * ogonek stay on the paper).
 */
export function lanternLabelOffset(label: string): { readonly x: number; readonly y: number } {
  const animal = animalOfReveal(label);
  if (animal !== null) {
    const pic = plateAnimal(animal, 1);
    return { x: -Math.floor(pic.w / 2), y: -(LANTERN_CENTRE.y - LABEL_CENTRE_Y) - Math.floor(pic.h / 2) };
  }
  const { cut, scale } = lanternLabelStyle(label);
  const w = Math.max(1, measureText(label, cut) * scale);
  const rows = inkRows(label, scale, cut);
  const lift = LANTERN_CENTRE.y - LABEL_CENTRE_Y;
  if (rows === null) return { x: -Math.floor(w / 2), y: -lift - (CAP_TOP * scale + Math.floor((CAP_HEIGHT * scale) / 2)) };
  return { x: -Math.floor(w / 2), y: -lift - rows.top - Math.floor((rows.bottom - rows.top) / 2) };
}

// ---------------------------------------------------------------------------
// The glow: the catch window
// ---------------------------------------------------------------------------

/**
 * The glow round a lantern, `2 * radius + 1` px square, centred on the
 * lantern's centre. Its rim lies at exactly `radius` px: a crisp ring (an
 * `ink` edge outside, so it reads on the day sky too, and a warm ring inside),
 * with a soft ordered dither of warm light inside it. `now` (the lantern is
 * over the ghost's column): a brighter, thicker ring and a denser glow. High
 * contrast: one accent ring (two px, three when `now`), no dither.
 */
export function glowSprite(radius: number, now: boolean, highContrast: boolean): Sprite {
  const R = Math.max(4, Math.round(radius));
  const size = 2 * R + 1;
  const g = blank(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - R, y - R);
      if (r > R + 0.5) continue;
      if (highContrast) {
        if (r > R - (now ? 2.5 : 1.5)) set(g, x, y, 'g');
        continue;
      }
      const depth = R + 0.5 - r; // 0 at the rim, growing inwards
      if (depth < 1) set(g, x, y, 'k');
      else if (depth < 2) set(g, x, y, now ? '7' : '6');
      else if (now && depth < 3) set(g, x, y, '6');
      else {
        const density = now ? 0.56 - depth * 0.045 : 0.34 - depth * 0.035;
        if (bayer(x, y) < density) set(g, x, y, now ? (depth < 6 ? '6' : '7') : '5');
      }
    }
  }
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// The small lantern: the trail behind the ghost and the progress icon
// ---------------------------------------------------------------------------

/** The small lantern, 12 x 15: the trail behind the ghost, the sky of the celebration, the progress icon. */
export const SMALL_LANTERN: Sprite = Object.freeze({
  rows: Object.freeze([
    '.....kk.....',
    '.....kk.....',
    '...kkkkkk...',
    '..khwwwwbk..',
    '.kkcccgg6kk.',
    'kcccccggg66k',
    'kcc7cggg666k',
    'kcccggg666ok',
    'kggggg6666ok',
    'k66666666eek',
    '.kk6666oekk.',
    '..khwwwwbk..',
    '...kkkkkk...',
    '....koek....',
    '.....kk.....',
  ]),
});

// ---------------------------------------------------------------------------
// Metrics and motion
// ---------------------------------------------------------------------------

export const GHOST_GLIDE_METRICS = Object.freeze({
  lantern: { w: LANTERN_W, h: LANTERN_H, cx: LANTERN_CENTRE.x, cy: LANTERN_CENTRE.y },
  smallLantern: { w: SMALL_LANTERN.rows[0]!.length, h: SMALL_LANTERN.rows.length },
  labelCellH: GLYPH_H,
});

/** The catch: the caught lantern flies to the first place of the trail in this time. */
export const JOIN_TRAIL_MS = 450;
/** The finale: each gathered lantern floats up to its place in the sky in this time, one after another. */
export const RISE_TO_SKY_MS = 2200;
export const RISE_STAGGER_MS = 140;
/** The most lanterns the finale's sky shows. */
export const SKY_LANTERNS = 12;

/**
 * Where the finale's lanterns rest in the sky: a gentle arc over the hills,
 * clear of the progress display (top-left) and of the moon or the sun
 * (top-right), as the centres of small lanterns in screen px.
 */
export const SKY_SPOTS: ReadonlyArray<readonly [number, number]> = Object.freeze([
  [150, 52],
  [176, 78],
  [128, 82],
  [204, 60],
  [228, 92],
  [104, 104],
  [258, 112],
  [154, 112],
  [286, 84],
  [200, 120],
  [56, 124],
  [300, 132],
]);

/** Smoothstep ease (0..1 in, 0..1 out), for flights that start and end softly. */
export function easeInOut(u: number): number {
  const t = Math.min(1, Math.max(0, Number.isFinite(u) ? u : 0));
  return t * t * (3 - 2 * t);
}

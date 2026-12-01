/**
 * Candle Keeper tiles: the path lanterns and their tags, the old house on the
 * hill, the wind (leaves, grass, chimney smoke), the candle flame, the glow
 * ring, the lantern icon and the small lighting particles. They share the
 * moonlit autumn night of the shared tiles (`night-world.ts`) and the HD ghost.
 *
 * Pure data and functions: no DOM, no Phaser. Every sprite is `{ rows }` of
 * game sprite characters (`GAME_SPRITE_PALETTE`); a renderer turns it into a
 * texture with `gameTextureData`.
 *
 * Art direction (the "Game art" rules of the design system):
 * - One 1-px `ink` outline on every Prop_Sprite (the lanterns, the tag, the
 *   icon, the house, every flame frame and the leaves; the ring segments too):
 *   every opaque pixel that shares an edge with a transparent pixel is `ink`.
 * - Moonlight from the top-left on cold materials (iron, plaster, stone,
 *   thatch, wood): lit upper-left, mid body, shade lower-right, on hue-shifted
 *   ramps. Warm lights (the flame, lit glass, lit windows) are lit from inside.
 * - Glows and light pools in ordered (Bayer) dither; never a gradient, an
 *   alpha edge, blur or anti-aliasing.
 * - At least half of the pixels inside the outline of every Prop_Sprite map
 *   to a high-contrast colour other than `hcBg`.
 * - Cute and friendly: the house has whole windows, a door and a chimney, no
 *   face and nothing broken. All art is original.
 *
 * Char legend (game sprite characters, see `game-palette.ts`):
 *   k ink
 *   s stoneDeep  t stoneShade  x stoneMid   y stoneLight   (iron, plaster, smoke)
 *   f mossDeep   r mossShade   n mossMid    j mossLight    (grass, moss)
 *   4 warmDeep   5 warmShade   6 warmMid    7 warmLight    (glows, lit glass)
 *   console tones: c cream  g gold  o pumpkin  e ember  b woodDark  w wood
 *                  h woodLight  i indigo  d indigoDeep  q plum  u dusk  p periwinkle
 *
 * Anchors:
 * - A Candle_Flame frame is drawn with its bottom-centre pixel
 *   (`floor(w / 2)`, `h - 1`) on the Wick_Anchor of the ghost frame; that
 *   pixel is `ink`, so the flame's base sits on the wick.
 * - The lantern, the tag and the house stand on their bottom row.
 * - `CANDLE_KEEPER_METRICS` gives every size and the inner rects (glass, tag
 *   text area, house windows, chimney top) relative to each sprite's top-left.
 *
 * _Requirements: 3.6, 15.6, 16.1-16.7, 16.11-16.13, 17.3-17.7, 20.8_
 */

import type { AnimSpec } from '../console/art/motion';
import type { Rect } from '../console/art/layout';
import type { Sprite } from '../console/art/sprites';
import type { GameTheme } from './game-palette';
import { inkRows, revealInk } from './night-world';
import { PLATE_ANIMAL_SCALE, animalOfReveal } from './scene-layout';
import { plateAnimal } from './stickers';
import { measureText, type FontCut } from '../console/art/font';

const TRANSPARENT = '.';

// ---------------------------------------------------------------------------
// Pixel-grid helpers (pure). A grid is rows of single characters.
// ---------------------------------------------------------------------------

type Grid = string[][];

function blank(w: number, h: number): Grid {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => TRANSPARENT));
}

function gridOf(rows: readonly string[]): Grid {
  return rows.map((row) => [...row]);
}

function get(g: Grid, x: number, y: number): string {
  return g[y]?.[x] ?? TRANSPARENT;
}

function set(g: Grid, x: number, y: number, ch: string): void {
  const row = g[y];
  if (row === undefined || x < 0 || x >= row.length) return;
  row[x] = ch;
}

function isOpaque(ch: string | undefined): boolean {
  return ch !== undefined && ch !== TRANSPARENT && ch !== ' ';
}

/** Stamp a pattern at (x0, y0); its transparent cells pass through. */
function stamp(g: Grid, x0: number, y0: number, pattern: readonly string[]): void {
  pattern.forEach((line, dy) => {
    [...line].forEach((ch, dx) => {
      if (isOpaque(ch)) set(g, x0 + dx, y0 + dy, ch);
    });
  });
}

/** 4x4 ordered (Bayer) dither thresholds, 0..15. */
const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function bayer4(x: number, y: number): number {
  return BAYER4[((y % 4) + 4) % 4]?.[((x % 4) + 4) % 4] ?? 0;
}

function touchesTransparent(g: Grid, x: number, y: number): boolean {
  return (
    !isOpaque(get(g, x - 1, y)) || !isOpaque(get(g, x + 1, y)) || !isOpaque(get(g, x, y - 1)) || !isOpaque(get(g, x, y + 1))
  );
}

/** Every opaque pixel that shares an edge with a transparent pixel (or the grid edge) becomes `ink`. */
function inkOutline4(g: Grid): void {
  const edges: Array<[number, number]> = [];
  g.forEach((row, y) => {
    row.forEach((ch, x) => {
      if (isOpaque(ch) && touchesTransparent(g, x, y)) edges.push([x, y]);
    });
  });
  for (const [x, y] of edges) set(g, x, y, 'k');
}

/** Wrap a coloured mask in a 1-px `ink` outline drawn just outside it. */
function inkAround(g: Grid): void {
  const out: Array<[number, number]> = [];
  g.forEach((row, y) => {
    row.forEach((ch, x) => {
      if (isOpaque(ch)) return;
      const near =
        isOpaque(get(g, x - 1, y)) || isOpaque(get(g, x + 1, y)) || isOpaque(get(g, x, y - 1)) || isOpaque(get(g, x, y + 1));
      if (near) out.push([x, y]);
    });
  });
  for (const [x, y] of out) set(g, x, y, 'k');
}

function toSprite(g: Grid): Sprite {
  return Object.freeze({ rows: Object.freeze(g.map((row) => row.join(''))) });
}

function spriteOf(rows: readonly string[]): Sprite {
  return Object.freeze({ rows: Object.freeze([...rows]) });
}

/** `body` centred in a row `w` wide (`w - body.length` must be even). */
function centred(body: string, w: number): string {
  const pad = (w - body.length) / 2;
  return TRANSPARENT.repeat(pad) + body + TRANSPARENT.repeat(pad);
}

/** Mirror a grid left to right. */
function mirrorX(g: Grid): Grid {
  return g.map((row) => [...row].reverse());
}

// ---------------------------------------------------------------------------
// Sizes and inner rects
// ---------------------------------------------------------------------------

const LANTERN_W = 17;
/** A tall lamp post: the head, then the post, long enough to carry the big tag under the head. */
const LANTERN_H = 76;
/** The glass of the lantern box (cols 5..11, rows 11..19). */
const LANTERN_GLASS: Rect = Object.freeze({ x: 5, y: 11, w: 7, h: 9 });
/** First row of the wooden post under the lantern head. */
const LANTERN_POST_TOP = 24;
/** Centre column of the post (and of the whole lantern). */
const LANTERN_POST_X = 8;

/** The narrowest tag (no reveal, or one letter or digit) and the widest (a two-digit number, or "100"). */
const TAG_MIN_W = 40;
const TAG_MAX_W = 58;
const TAG_H = 46;
/** The outline, the rim and the bare face kept on each side of a reveal. */
const TAG_SIDE = 6;
/** The face of a tag (inside its outline and rim), for a tag `w` px wide: every reveal stroke stays on it. */
function tagFace(w: number): Rect {
  return { x: 2, y: 2, w: w - 4, h: TAG_H - 4 };
}

const ICON_SIZE = 14;

const HOUSE_W = 72;
const HOUSE_H = 80;

const RING_PIP = 5;

const SMOKE_W = 15;
const SMOKE_H = 30;

// ---------------------------------------------------------------------------
// The path lantern on its wooden post
// ---------------------------------------------------------------------------

const L = (body: string): string => centred(body, LANTERN_W);

/** Unlit glass: dark indigo with a dusk moon glint at the top-left and a cold candle stub inside. */
const GLASS_UNLIT: readonly string[] = [
  'uiiiiii',
  'iuiiiii',
  'iiuiiid',
  'iiiiiid',
  'iiiiidd',
  'iiikidd',
  'iiuuidd',
  'iiuuidd',
  'idddddd',
];

/**
 * Unlit glass by day: clear glass that shows the blue sky (a `nightLight`
 * pane, `nightMid` toward the lower right, a `cream` sun glint at the
 * top-left) round a cold cream candle stub, so it reads as glass, not lit.
 */
const GLASS_UNLIT_DAY: readonly string[] = [
  'c333332',
  '3c33332',
  '33c3322',
  '3333322',
  '3333222',
  '333k222',
  '33cv222',
  '33cv222',
  '3222222',
];

/**
 * Lit glass: a steady warm glow in gold and warmMid only (both hcAccent in high
 * contrast), brightest round the flame; the wax lit cream from above.
 */
const GLASS_LIT: readonly string[] = [
  '66ggg66',
  '6ggggg6',
  'gggoggg',
  'ggogogg',
  'ggocogg',
  'gggpggg',
  '6gcccg6',
  '66cvv66',
  '6666666',
];

/**
 * The lantern head, rows 0..23: a little round knob, a pyramid roof of cold
 * iron lit from the top-left, an overhanging brim, a glass box between two
 * iron uprights, a base plate and a collar that takes the post. Lit, the
 * brim's underside and the rails round the glass catch the warm light.
 */
function lanternHead(lit: boolean, theme: GameTheme = 'night'): string[] {
  const glass = lit ? GLASS_LIT : theme === 'day' ? GLASS_UNLIT_DAY : GLASS_UNLIT;
  return [
    L('kkk'),
    L('kyxtk'),
    L('kkk'),
    L('kxk'),
    L('kyxtk'),
    L('kyxxxtk'),
    L('kyyxxxttk'),
    L('kyyxxxxxttk'),
    L('kkyyxxxxxxxttkk'),
    L(`kk${lit ? '44444444444' : 's'.repeat(11)}kk`),
    L('kyxxxxxxxtk'),
    ...glass.map((row) => L(`ky${row}xk`)),
    L(`ky${lit ? '5555555' : 'xxxxxxx'}tk`),
    L('kyxxxxxxxxxtk'),
    L(`kk${'s'.repeat(7)}kk`),
    L('kyxxxtk'),
  ];
}

/** The wooden post (lit left, shade right) with a few knots and a little flared foot. */
function lanternPost(): string[] {
  const rows: string[] = [];
  for (let y = LANTERN_POST_TOP; y < LANTERN_H - 3; y++) {
    const knot = y === 37 || y === 52 || y === 64;
    rows.push(L(knot ? 'khwwk' : 'khhwk'));
  }
  rows.push(L('khhhwwk'));
  rows.push(L('khhhhwwbk'));
  rows.push(L('kkkkkkkkk'));
  return rows;
}

function buildLantern(lit: boolean, theme: GameTheme = 'night'): Sprite {
  const g = gridOf([...lanternHead(lit, theme), ...lanternPost()]);
  inkOutline4(g);
  return toSprite(g);
}

const LANTERN_UNLIT = buildLantern(false);
const LANTERN_LIT = buildLantern(true);
const LANTERN_UNLIT_DAY = buildLantern(false, 'day');

/**
 * Steady warm halo drawn behind a lit lantern head, centred on the glass:
 * `warmMid` dots by the lantern thinning to a sparse `warmShade` dot grid.
 */
function buildLanternGlow(): Sprite {
  const d = 41;
  const c = (d - 1) / 2;
  const g = blank(d, d);
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      const r = Math.hypot(x - c, y - c);
      if (r < 6 || r > 20) continue;
      const t = (r - 6) / 14;
      if (bayer4(x, y) / 16 < (1 - t) * 0.55) set(g, x, y, t < 0.25 ? '6' : '5');
    }
  }
  return toSprite(g);
}

/** Steady warm pool on the ground round the lantern's foot: dense at the centre, a sparse dither at the rim. */
function buildLanternPool(): Sprite {
  const w = 45;
  const h = 9;
  const g = blank(w, h);
  const cx = (w - 1) / 2;
  const cy = h - 4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x - cx) / (cx + 0.5);
      const ny = (y - cy) / (y < cy ? cy + 0.5 : h - cy);
      const dist = Math.hypot(nx, ny);
      if (dist > 1) continue;
      const light = 1 - dist;
      const thr = bayer4(x, y) / 16;
      if (light > 0.55 && thr < 0.7) set(g, x, y, '6');
      else if (thr < light * 1.2) set(g, x, y, '5');
    }
  }
  return toSprite(g);
}

const LANTERN_GLOW = buildLanternGlow();
const LANTERN_POOL = buildLanternPool();

// ---------------------------------------------------------------------------
// The lantern tag: a small wooden plank nailed to the post for the reveal
// ---------------------------------------------------------------------------

/** The tones of a tag plank: its face, its lit and shaded rims and the grain on the face. */
interface TagTones {
  readonly face: string;
  /** A darker tone dithered into the face (ordered, 6 of every 16 px), or none. */
  readonly faceShade?: string;
  readonly litRim: string;
  readonly shadeRim: string;
  readonly grain: string;
}

/**
 * The bare tag of an unlit lantern, in moonlight: a `woodLight` face dimmed
 * by an ordered `wood` dither, a `woodLight` lit rim, a `woodDark` shade rim
 * and grain, so it stays quiet until its lantern lights and warms it.
 */
const TAG_MOONLIT: TagTones = Object.freeze({ face: 'h', faceShade: 'w', litRim: 'h', shadeRim: 'b', grain: 'b' });
/**
 * The tag of a lit lantern, warmed by the lantern above it: a `warmShade`
 * face, a `warmMid` lit rim and the same `wood` shade rim. `ink` on the
 * `warmShade` face is 7:1, so a reveal branded into it reads at once.
 */
const TAG_LANTERN_LIT: TagTones = Object.freeze({ face: '5', litRim: '6', shadeRim: 'w', grain: 'h' });

/** The grain strokes in the margins of a tag `w` px wide (start x, row, length). */
function tagGrain(w: number): ReadonlyArray<readonly [number, number, number]> {
  const len = Math.max(4, Math.floor(w / 6));
  return [
    [4, 3, len],
    [w - 5 - len, 3, len],
    [6, TAG_H - 4, len],
    [w - 7 - len, TAG_H - 4, len + 1],
    [3, Math.floor(TAG_H / 2) - 6, 2],
    [w - 5, Math.floor(TAG_H / 2) + 5, 2],
  ];
}

/** The two iron nail heads on the post line, above and below the reveal. */
function tagNails(w: number): ReadonlyArray<readonly [number, number]> {
  return [
    [Math.floor(w / 2), 2],
    [Math.floor(w / 2), TAG_H - 3],
  ];
}

/** The rounded plank's shape, `w` x TAG_H: corners cut by 3 px, outlined in `ink`, filled with `fill`. */
function tagPlank(fill: string, w: number): Grid {
  const g = blank(w, TAG_H);
  const cut = (x: number, y: number): boolean => {
    const dx = Math.min(x, w - 1 - x);
    const dy = Math.min(y, TAG_H - 1 - y);
    return dx + dy < 3;
  };
  for (let y = 0; y < TAG_H; y++) for (let x = 0; x < w; x++) if (!cut(x, y)) set(g, x, y, fill);
  inkOutline4(g);
  return g;
}

/**
 * A rounded wooden plank `w` px wide in `tones`: the face, a lit rim on the
 * top and left edges, a shade rim on the bottom and right, grain only in the
 * margins, and two iron nail heads on the post line above and below the text.
 * `keep(x, y)` false leaves the face bare there (no grain, no nail), for a
 * reveal's cut.
 */
function tagGrid(tones: TagTones, w: number, keep: (x: number, y: number) => boolean = () => true): Grid {
  const FACE = '#';
  const g = tagPlank(FACE, w);
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (ch !== FACE) return;
      const shade = get(g, x + 1, y) === 'k' || get(g, x, y + 1) === 'k';
      const lit = get(g, x - 1, y) === 'k' || get(g, x, y - 1) === 'k';
      const face = tones.faceShade !== undefined && bayer4(x, y) < 6 ? tones.faceShade : tones.face;
      set(g, x, y, shade ? tones.shadeRim : lit ? tones.litRim : face);
    }),
  );
  for (const [x0, y, len] of tagGrain(w)) {
    for (let x = x0; x < x0 + len; x++) if (keep(x, y)) set(g, x, y, tones.grain);
  }
  for (const [x, y] of tagNails(w)) if (keep(x, y)) set(g, x, y, 's');
  return g;
}

const LANTERN_TAG = toSprite(tagGrid(TAG_MOONLIT, TAG_MIN_W));

// ---------------------------------------------------------------------------
// The lantern in each mode, and the lit tag with its branded reveal
// ---------------------------------------------------------------------------

/**
 * High-contrast lit lantern: the glass one solid `gold` pane (hcAccent) and
 * the warm plate under it white iron, so the lit glass reads as one bright
 * pane in its white frame. The unlit lantern needs no variant: its glass maps
 * to hcBg inside the white iron frame.
 */
function buildLanternLitHc(): Sprite {
  const g = gridOf(LANTERN_LIT.rows);
  const { x, y, w, h } = LANTERN_GLASS;
  for (let gy = y; gy < y + h; gy++) for (let gx = x; gx < x + w; gx++) set(g, gx, gy, 'g');
  for (let gx = x; gx < x + w; gx++) set(g, gx, y + h, 'x');
  return toSprite(g);
}

const LANTERN_LIT_HC = buildLanternLitHc();

/**
 * The path lantern, unlit or lit, in the current mode (`lanternLit` has a
 * solid hcAccent pane in high contrast, which wins over the theme). By day
 * the unlit glass shows the sky; the lit glass glows warm as at night.
 */
export function lanternSprite(lit: boolean, highContrast: boolean, theme: GameTheme = 'night'): Sprite {
  if (!lit) return theme === 'day' && !highContrast ? LANTERN_UNLIT_DAY : LANTERN_UNLIT;
  return highContrast ? LANTERN_LIT_HC : LANTERN_LIT;
}

/** Font scale of a reveal on a tag (bold): big and clear, a capital 28 art px tall (GHOST HOP's clouds use the same). */
export const TAG_REVEAL_SCALE = 4;

/**
 * How reveal `text` is set on a tag: bold at `TAG_REVEAL_SCALE` (4) where its ink and
 * `TAG_SIDE` on each side fit the widest tag, else bold at 3, else ("100") the
 * regular cut at 3: the same rule as GHOST HOP's clouds.
 */
export function tagRevealStyle(text: string): { readonly scale: number; readonly cut: FontCut } {
  if (animalOfReveal(text) !== null) return { scale: TAG_REVEAL_SCALE, cut: 'bold' };
  for (const [scale, cut] of [[TAG_REVEAL_SCALE, 'bold'], [3, 'bold'], [3, 'regular'], [2, 'bold']] as const) {
    if (measureText(text, cut) * scale + 2 * TAG_SIDE <= TAG_MAX_W) return { scale, cut };
  }
  return { scale: 1, cut: 'bold' };
}

/** Font scale of reveal `text` on a tag (`tagRevealStyle`). */
export function tagRevealScale(text: string): number {
  return tagRevealStyle(text).scale;
}

/**
 * Width of the Lantern_Tag for reveal `text` ('' for none): one width for no
 * reveal and for every letter or digit, the ink plus `TAG_SIDE` on each side
 * for a longer number, never wider than 58. An unlit tag is as wide as the
 * tag it becomes, so lighting changes colours and the text only.
 */
export function lanternTagWidth(text: string): number {
  // An animal (32 px at 2x) has the tag of one letter.
  if (text === '' || animalOfReveal(text) !== null) return TAG_MIN_W;
  const { scale, cut } = tagRevealStyle(text);
  return Math.max(TAG_MIN_W, Math.min(TAG_MAX_W, measureText(text, cut) * scale + 2 * TAG_SIDE));
}

/** Ink pixels of `text` at its tag scale (bold), centred on its ink on a tag `w` px wide (marks and ogonek included). */
function tagRevealInk(text: string, w: number): ReadonlyArray<readonly [number, number]> {
  if (animalOfReveal(text) !== null) return [];
  const { scale, cut } = tagRevealStyle(text);
  const { pixels, width } = revealInk(text, scale, cut);
  const rows = inkRows(text, scale, cut);
  if (rows === null) return [];
  const x0 = Math.floor((w - width) / 2);
  const y0 = Math.floor((TAG_H - (rows.bottom - rows.top)) / 2) - rows.top;
  return pixels.map(([x, y]) => [x0 + x, y0 + y] as const);
}

/**
 * The Lantern_Tag of a lantern in the current mode, `lanternTagWidth(text)`
 * x 46: a big signboard nailed to the lamp post under the lantern head. An
 * unlit lantern's tag is bare: the moonlit plank (`lanternTag` for a one-glyph
 * or empty reveal). A lit lantern's tag shows its Reveal `text`, big and clear
 * (bold at `tagRevealScale(text)`: a capital 28 art px tall); `text`
 * only sets the width while the lantern is unlit.
 *
 * Normal mode, lit: the plank warmed by the lantern above it (`warmShade`
 * face) with the reveal burnt in as plain, solid `ink` strokes (no lips or
 * bevel at this size, so every letter keeps a clean outline for a child with
 * poor sight). Grain and nails keep two bare pixels clear of every stroke.
 * `ink` on `warmShade` is 7:1.
 *
 * High contrast, lit or unlit: a solid `ink` plate (hcBg) framed by a 1-px
 * `cream` edge (hcInk) that keeps black pixels clear round the widest
 * reveal, and the reveal in `cream` glyphs, white on black (21:1).
 *
 * An animal reveal (`animal:<id>`): a lit tag shows the animal at 2x (32 art
 * px), centred on its ink, on the warmed plank (grain and nails kept clear of
 * it); in high contrast the white animal with a white edge on the black plate.
 */
export function lanternTagSprite(text: string, lit: boolean, highContrast: boolean): Sprite {
  const w = lanternTagWidth(text);
  const animal = lit ? animalOfReveal(text) : null;
  if (animal !== null) {
    const pic = plateAnimal(animal, PLATE_ANIMAL_SCALE, highContrast, highContrast);
    const ox = Math.floor((w - pic.w) / 2);
    const oy = Math.floor((TAG_H - pic.h) / 2);
    const g = highContrast
      ? tagPlank('k', w)
      : tagGrid(TAG_LANTERN_LIT, w, (x, y) => x < ox - 2 || x >= ox + pic.w + 2 || y < oy - 2 || y >= oy + pic.h + 2);
    if (highContrast) {
      g.forEach((row, y) =>
        row.forEach((ch, x) => {
          if (ch === 'k' && touchesTransparent(g, x, y)) set(g, x, y, 'c');
        }),
      );
    }
    for (const [x, y, ch] of pic.pixels) set(g, ox + x, oy + y, ch);
    return toSprite(g);
  }
  const glyph = !lit || text === '' ? [] : tagRevealInk(text, w);
  if (highContrast) {
    // A black plate framed by a 1-px `cream` edge, so it reads on the black sky; the reveal in `cream`.
    const g = tagPlank('k', w);
    g.forEach((row, y) =>
      row.forEach((ch, x) => {
        if (ch === 'k' && touchesTransparent(g, x, y)) set(g, x, y, 'c');
      }),
    );
    for (const [x, y] of glyph) set(g, x, y, 'c');
    return toSprite(g);
  }
  if (!lit) return w === TAG_MIN_W ? LANTERN_TAG : toSprite(tagGrid(TAG_MOONLIT, w));
  const strokes = new Set(glyph.map(([x, y]) => `${x},${y}`));
  const isStroke = (x: number, y: number): boolean => strokes.has(`${x},${y}`);
  // Grain and nails keep one bare pixel round the cut and its lips.
  const nearCut = (x: number, y: number): boolean => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (isStroke(x + dx, y + dy)) return true;
    return false;
  };
  const g = tagGrid(TAG_LANTERN_LIT, w, (x, y) => !nearCut(x, y));
  for (const [x, y] of glyph) set(g, x, y, 'k');
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// The lantern icon for the progress display (14 x 14)
// ---------------------------------------------------------------------------

const I13 = (body: string): string => `${centred(body, 13)}.`;

const LANTERN_ICON: Sprite = (() => {
  const g = gridOf([
    I13('kkk'),
    I13('kyxtk'),
    I13('kyxxxtk'),
    I13('kkyyxxxttkk'),
    I13('kk4455544kk'),
    I13('kx6g7g6tk'),
    I13('kxg7o7gtk'),
    I13('kx7oco7tk'),
    I13('kxg7c7gtk'),
    I13('kx66p66tk'),
    I13('kx44444sk'),
    I13('kyxxxxxxxtk'),
    I13('kkkkkkkkk'),
    TRANSPARENT.repeat(ICON_SIZE),
  ]);
  inkOutline4(g);
  return toSprite(g);
})();

// ---------------------------------------------------------------------------
// Candle flames: 4 sizes, each 3 sway frames of the same colours
// ---------------------------------------------------------------------------

/**
 * The coloured inside of each flame size (no ink): a teardrop with a pumpkin
 * skin, a gold body, a warm-white core and a small periwinkle base on the
 * wick. Lit from inside, so no moonlight shading.
 */
const FLAME_MASKS: readonly (readonly string[])[] = [
  ['.o.', 'ogo', 'g7g', '.g.'],
  ['..o..', '.ogo.', 'ogggo', 'og7go', 'g7c7g', '.gpg.'],
  ['...o...', '..ogo..', '..ogo..', '.ogggo.', '.og7go.', 'og777go', 'og7c7go', '.g7c7g.', '..gpg..'],
  [
    '....o....',
    '...ogo...',
    '...ogo...',
    '..ogggo..',
    '..og7go..',
    '.ogg7ggo.',
    '.og777go.',
    'og77c77go',
    'og7ccc7go',
    '.og7c7go.',
    '..ggpgg..',
  ],
];

/** Tip sway of each size, in art px: frame 1 leans with the wind (left), frame 2 springs back right. */
const FLAME_LEAN: readonly (readonly [number, number])[] = [
  [-1, 1],
  [-1, 1],
  [-2, 1],
  [-2, 1],
];

/** First and last opaque column of a mask row. */
function rowSpan(line: string): readonly [number, number] {
  const chars = [...line];
  const first = chars.findIndex(isOpaque);
  let last = -1;
  chars.forEach((ch, i) => {
    if (isOpaque(ch)) last = i;
  });
  return [first, last];
}

/**
 * Per-row shift of a flame leaning `lean` px at the tip, 0 at the base. Each
 * row moves at most as far as the flame's own edge steps there, so the
 * leaning edge stays a clean stair with no zigzag.
 */
function leanShifts(mask: readonly string[], lean: number): number[] {
  const mh = mask.length;
  const spans = mask.map(rowSpan);
  const shifts = Array.from({ length: mh }, () => 0);
  for (let row = mh - 2; row >= 0; row--) {
    const below = shifts[row + 1] ?? 0;
    const target = Math.round((lean * (mh - 1 - row)) / Math.max(1, mh - 1));
    const [l0, r0] = spans[row] ?? [0, 0];
    const [l1, r1] = spans[row + 1] ?? [0, 0];
    if (lean < 0) shifts[row] = Math.min(below, Math.max(target, below + Math.min(0, l1 - l0)));
    else shifts[row] = Math.max(below, Math.min(target, below + Math.max(0, r1 - r0)));
  }
  return shifts;
}

/** The flame mask leaning `lean` px at the tip, wrapped in its ink outline; the base stays put. */
function flameFrame(mask: readonly string[], lean: number, margin: number): Sprite {
  const mh = mask.length;
  const mw = mask[0]?.length ?? 0;
  const g = blank(mw + 2 + 2 * margin, mh + 2);
  const shifts = leanShifts(mask, lean);
  mask.forEach((line, my) => {
    const shift = shifts[my] ?? 0;
    [...line].forEach((ch, mx) => {
      if (isOpaque(ch)) set(g, 1 + margin + mx + shift, 1 + my, ch);
    });
  });
  inkAround(g);
  return toSprite(g);
}

const CANDLE_FLAMES: readonly (readonly Sprite[])[] = Object.freeze(
  FLAME_MASKS.map((mask, i) => {
    const [left, right] = FLAME_LEAN[i] ?? [0, 0];
    const margin = Math.max(-left, right);
    return Object.freeze([flameFrame(mask, 0, margin), flameFrame(mask, left, margin), flameFrame(mask, right, margin)]);
  }),
);

// ---------------------------------------------------------------------------
// Glow-ring segments (5 x 5 beads)
// ---------------------------------------------------------------------------

/** A lit segment: a warm gold bead (gold and warmMid only, so one solid hcAccent shape in high contrast). */
const RING_SEGMENT_LIT = spriteOf(['.kkk.', 'kgg6k', 'kg66k', 'k666k', '.kkk.']);
/** An unlit segment: a dim, unlit warm bead. */
const RING_SEGMENT_UNLIT = spriteOf(['.kkk.', 'kh44k', 'k444k', 'k44bk', '.kkk.']);
/** An unlit segment for high contrast: a cream ring (hcInk) round an ink hole (hcBg). */
const RING_SEGMENT_UNLIT_HC = spriteOf(['.kkk.', 'kccck', 'kckck', 'kccck', '.kkk.']);

/**
 * The little flame in the middle of the Glow_Ring, 7x9, so the ring over the
 * ghost's head reads as the candle's light: lit (gold round a warmLight and
 * cream core) while the ring holds any light, dim (warmDeep, a warmShade
 * heart) when it is empty. High contrast: the lit core is one gold
 * (hcAccent) flame; the empty one a cream outline round an ink hole.
 */
const RING_CORE_LIT = spriteOf([
  '...k...',
  '..kgk..',
  '.kg7gk.',
  '.kg7gk.',
  'kg777gk',
  'kg7c7gk',
  'kg777gk',
  '.kgggk.',
  '..kkk..',
]);
const RING_CORE_UNLIT = spriteOf([
  '...k...',
  '..k4k..',
  '.k444k.',
  '.k454k.',
  'k44544k',
  'k45554k',
  'k44544k',
  '.k444k.',
  '..kkk..',
]);
const RING_CORE_UNLIT_HC = spriteOf([
  '...k...',
  '..kck..',
  '.kckck.',
  '.kckck.',
  'kckkkck',
  'kckkkck',
  'kckkkck',
  '.kccck.',
  '..kkk..',
]);

// ---------------------------------------------------------------------------
// The old house on the hill
// ---------------------------------------------------------------------------

interface WindowSpec {
  /** The window's own box (ink recess included). */
  readonly box: Rect;
  /** The crop rect: the box plus its warm spill. */
  readonly crop: Rect;
  readonly round: boolean;
}

const HOUSE_WINDOW_SPECS: readonly WindowSpec[] = [
  { box: { x: 26, y: 27, w: 11, h: 11 }, crop: { x: 24, y: 25, w: 15, h: 15 }, round: true },
  { box: { x: 32, y: 54, w: 13, h: 11 }, crop: { x: 29, y: 51, w: 19, h: 19 }, round: false },
  { box: { x: 54, y: 64, w: 9, h: 9 }, crop: { x: 51, y: 61, w: 15, h: 15 }, round: false },
];

/** House window crop rects (glass, frame and warm spill): `houseLit` differs from `houseUnlit` only inside them. */
const HOUSE_WINDOWS: readonly Rect[] = Object.freeze(HOUSE_WINDOW_SPECS.map((w) => Object.freeze({ ...w.crop })));
/** Top-centre of the chimney pot, where the smoke wisp starts. */
const HOUSE_CHIMNEY_TOP = Object.freeze({ x: 43, y: 0 });
/** The door (ink recess included). */
const HOUSE_DOOR: Rect = Object.freeze({ x: 14, y: 55, w: 10, h: 22 });

/** Materials: P plaster, L lean-to plaster, T thatch, U lean-to thatch, C chimney, F foundation. */
interface HousePaint {
  readonly g: Grid;
  readonly m: Grid;
}

const APEX_X = 31;
const APEX_Y = 4;
const THATCH = 7;
const outerL = (y: number): number => APEX_X - (y - APEX_Y) * 0.6;
const outerR = (y: number): number => APEX_X + (y - APEX_Y) * 0.56;
const eaveBottom = (x: number): number => {
  if (x < 11) return 50 - Math.round(((11 - x) / 7) ** 2 * 4);
  if (x > 48) return 50 - Math.round(((x - 48) / 8) ** 2 * 4);
  return 50;
};
const leanRoofTop = (x: number): number => 49 + Math.round((x - 44) * 0.34);

function housePaint(): HousePaint {
  const g = blank(HOUSE_W, HOUSE_H);
  const m = blank(HOUSE_W, HOUSE_H);
  const paint = (x: number, y: number, mat: string): void => {
    set(g, x, y, 'x');
    set(m, x, y, mat);
  };
  // Lean-to (right): a plaster wall under a thatched lean-to roof.
  for (let y = 55; y <= 75; y++) for (let x = 48; x <= 66; x++) paint(x, y, 'L');
  for (let x = 44; x <= 70; x++) {
    const top = leanRoofTop(x);
    for (let y = top; y <= top + 6; y++) paint(x, y, 'U');
  }
  // Chimney (stone), leaning a little to the right toward its pot.
  for (let y = 4; y <= 30; y++) {
    const lean = y < 14 ? 1 : 0;
    for (let x = 39 + lean; x <= 45 + lean; x++) paint(x, y, 'C');
  }
  for (let y = 0; y <= 3; y++) for (let x = 39; x <= 47; x++) paint(x, y, 'C');
  // Main wall: the front and the gable are one plaster plane.
  for (let y = 40; y <= 75; y++) for (let x = 11; x <= 48; x++) paint(x, y, 'P');
  for (let y = 16; y < 40; y++) {
    const l = Math.round(outerL(y) + THATCH);
    const r = Math.round(outerR(y) - THATCH);
    for (let x = Math.max(11, l); x <= Math.min(48, r); x++) paint(x, y, 'P');
  }
  // Main thatch: a thick band along both slopes and a rounded eave over the wall top.
  for (let y = APEX_Y; y <= 50; y++) {
    const l = Math.min(Math.round(outerL(y)), APEX_X - 1);
    const r = Math.max(Math.round(outerR(y)), APEX_X + 1);
    for (let x = l; x <= r; x++) {
      if (y > eaveBottom(x)) continue;
      const inGable = y < 46 && x >= Math.round(outerL(y) + THATCH) && x <= Math.round(outerR(y) - THATCH);
      if (!inGable) paint(x, y, 'T');
    }
  }
  // Foundation stones along the bottom.
  for (let y = 74; y <= 79; y++) {
    for (let x = 10; x <= 67; x++) {
      if (y === 79 && (x === 10 || x === 67)) continue;
      paint(x, y, 'F');
    }
  }
  return { g, m };
}

/** Shade every material for moonlight from the top-left, on its own ramp. */
function shadeHouse({ g, m }: HousePaint): void {
  const mat = (x: number, y: number): string => get(m, x, y);
  const out: Array<[number, number, string]> = [];
  g.forEach((row, y) => {
    row.forEach((ch, x) => {
      if (!isOpaque(ch)) return;
      const here = mat(x, y);
      let tone = ch;
      if (here === 'P') {
        // Plaster: moonlit, with the thatch's cast shadow below and right of it and a shaded right edge.
        let shadow = false;
        for (let d = 1; d <= 3; d++) if (mat(x - d + 1, y - d) === 'T' || mat(x, y - d) === 'T') shadow = true;
        tone = shadow || x >= 47 ? 'x' : 'y';
      } else if (here === 'L') {
        let shadow = x <= 50;
        for (let d = 1; d <= 3; d++) if (mat(x, y - d) === 'U') shadow = true;
        tone = shadow ? 't' : 'x';
      } else if (here === 'T' || here === 'U') {
        // Thatch: straw courses; the moonlit slope warm and light, the far slope and the eave in shade.
        const lit = here === 'T' && x < APEX_X && y < 46;
        const bottom = mat(x, y + 1) !== here;
        const top = mat(x, y - 1) !== here || mat(x - 1, y) !== here;
        const course = (y - APEX_Y) % 4 === 3;
        const eave = here === 'U' || y >= 46;
        if (bottom) tone = 'b';
        else if (eave && mat(x, y + 2) !== here) tone = 'w';
        else if (top) tone = lit ? '5' : 'h';
        else if (course) tone = lit ? 'h' : 'w';
        else tone = lit ? '5' : 'h';
      } else if (here === 'C') {
        // Stone blocks in staggered courses, lit on the left, shaded on the right; a pot on top.
        const pot = y <= 3;
        const left = 39 + (pot ? 0 : y < 14 ? 1 : 0);
        const cx = x - left;
        const right = pot ? 8 : 6;
        const joint = !pot && (y % 4 === 2 || (cx === 2 + (Math.floor((y + 2) / 4) % 2) * 2 && y % 4 !== 2));
        if (pot) tone = y === 1 ? 'y' : y === 3 ? 't' : 'x';
        else if (cx <= 1) tone = joint && cx === 1 ? 'x' : 'y';
        else if (cx >= right - 1) tone = 't';
        else tone = joint ? 't' : 'x';
      } else if (here === 'F') {
        // Round stones in two courses: lit top-left, shaded bottom-right, dark joints.
        const upper = y < 77;
        const sx = x + (upper ? 0 : 3);
        const k = ((sx % 6) + 6) % 6;
        const top = upper ? y === 74 : y === 77;
        const low = upper ? y === 76 : y === 79;
        tone = k === 0 ? 's' : top && k <= 3 ? 'y' : low || k === 5 ? 't' : 'x';
      }
      out.push([x, y, tone]);
    });
  });
  for (const [x, y, ch] of out) set(g, x, y, ch);
}

/**
 * Glass: unlit dark violet with a dusk glint top-left (all hcBg); lit warm
 * from inside in gold and warmMid (both hcAccent), brightest at the centre.
 */
function glassTone(x: number, y: number, w: number, h: number, lit: boolean, theme: GameTheme = 'night'): string {
  if (lit) {
    const d = Math.hypot((x - (w - 1) / 2) / w, (y - (h - 1) / 2) / h);
    return d < 0.42 ? 'g' : '6';
  }
  const glint = x + y === 2 || (x + y === 3 && x > 0 && y > 0);
  // By day the dark panes show the sky: nightLight, nightMid toward the lower right, a cream sun glint.
  if (theme === 'day') return glint ? 'c' : x + y > w + h - 7 ? '2' : '3';
  if (glint) return 'u';
  return x + y > w + h - 7 ? 'd' : 'q';
}

/** A rectangular window: an ink recess, a woodLight frame with cross bars, four panes of glass. */
function windowAt(g: Grid, box: Rect, lit: boolean, theme: GameTheme = 'night'): void {
  const { x: x0, y: y0, w, h } = box;
  const midX = x0 + Math.floor((w - 1) / 2);
  const midY = y0 + Math.floor((h - 1) / 2);
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const edge = x === x0 || y === y0 || x === x0 + w - 1 || y === y0 + h - 1;
      const frame = x === x0 + 1 || y === y0 + 1 || x === x0 + w - 2 || y === y0 + h - 2;
      if (edge) set(g, x, y, 'k');
      else if (frame) set(g, x, y, x === x0 + w - 2 || y === y0 + h - 2 ? 'w' : 'h');
      else if (x === midX || y === midY) set(g, x, y, 'h');
      else set(g, x, y, glassTone(x - x0 - 2, y - y0 - 2, w - 4, h - 4, lit, theme));
    }
  }
}

/** The round attic window: an ink ring, a woodLight frame, a cross and four quarter panes. */
function roundWindowAt(g: Grid, box: Rect, lit: boolean, theme: GameTheme = 'night'): void {
  const r = (box.w - 1) / 2;
  const cx = box.x + r;
  const cy = box.y + r;
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r + 0.3) continue;
      if (d > r - 0.8) set(g, x, y, 'k');
      else if (d > r - 1.8) set(g, x, y, x > cx && y > cy ? 'w' : 'h');
      else if (x === cx || y === cy) set(g, x, y, 'h');
      else set(g, x, y, glassTone(x - box.x - 2, y - box.y - 2, box.w - 4, box.h - 4, lit, theme));
    }
  }
}

/** The door: an ink recess with an arched top, wood planks lit from the left and a gold knob. */
function doorAt(g: Grid): void {
  const { x: x0, y: y0, w, h } = HOUSE_DOOR;
  const inset = (y: number): number => (y === y0 ? 3 : y === y0 + 1 ? 1 : 0);
  for (let y = y0; y < y0 + h; y++) {
    const l = x0 + inset(y);
    const r = x0 + w - 1 - inset(y);
    for (let x = l; x <= r; x++) {
      const edge = x === l || x === r || y === y0 || y === y0 + h - 1 || (y === y0 + 1 && (x <= l + 1 || x >= r - 1));
      if (edge) {
        set(g, x, y, 'k');
        continue;
      }
      const plank = (x - x0 - 1) % 4;
      set(g, x, y, plank === 0 ? 'h' : plank === 3 ? 'b' : 'w');
    }
  }
  set(g, x0 + w - 3, y0 + 11, 'g');
  set(g, x0 + w - 3, y0 + 12, 'g');
}

/** The flower box under the front window: little plants with round blooms in a wooden box. */
function flowerBoxAt(g: Grid): void {
  stamp(g, 31, 62, [
    '..oo....gg..oo.',
    '.jnnj.jnnj.jnnj',
    'jnnrnjnnrnjnnrn',
    'nnrrnnnrrnnnrrn',
    'kkkkkkkkkkkkkkk',
    'khhhhhhhhhhhhwk',
    'kwwwwwwwwwwwwbk',
    'kkkkkkkkkkkkkkk',
  ]);
}

/** Moss on the thatch and grass tufts along the foundation, for an old, loved house. */
function houseMoss(g: Grid): void {
  for (const [x, y, pattern] of [
    [22, 13, ['.jn', 'jnn', 'nr.']],
    [9, 44, ['..jj', '.jnnn', 'jnnr']],
    [52, 47, ['jn.', 'nnr']],
  ] as const) {
    stamp(g, x, y, pattern);
  }
  for (const x of [11, 26, 46, 62]) stamp(g, x, 76, ['..j..', '.jnj.', 'jnnnj', 'nnrnn']);
}

/**
 * Warm light spilled round each lit window onto the wall, in a steady ordered
 * dither that is densest under the sill and thins out sideways and upward.
 * Every warm tone keeps the high-contrast colour of the tone it replaces, so
 * the spill vanishes in high contrast.
 */
function spill(g: Grid, spec: WindowSpec): void {
  const { box, crop, round } = spec;
  const warm: Readonly<Record<string, string>> = { y: '7', x: '7', t: '4', s: '4', h: '7', w: '4', b: 'e', j: '7', n: 'j' };
  const cx = box.x + (box.w - 1) / 2;
  const cy = box.y + (box.h - 1) / 2;
  const reach = round ? 2 : 3;
  const rx = box.w / 2 + reach;
  const up = box.h / 2 + 1.5;
  const down = box.h / 2 + reach + 1;
  for (let y = crop.y; y < crop.y + crop.h; y++) {
    for (let x = crop.x; x < crop.x + crop.w; x++) {
      const inside = round
        ? Math.hypot(x - cx, y - cy) <= box.w / 2 - 0.2
        : x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
      if (inside) continue;
      const e = Math.hypot((x - cx) / rx, (y - cy) / (y < cy ? up : down));
      const level = Math.max(0, Math.min(16, Math.round(16 * (1 - e) * 2.2)));
      const to = warm[get(g, x, y)];
      if (to !== undefined && bayer4(x, y) < level && !touchesTransparent(g, x, y)) set(g, x, y, to);
    }
  }
}

function buildHouse(lit: boolean, theme: GameTheme = 'night'): Sprite {
  const paint = housePaint();
  shadeHouse(paint);
  const { g } = paint;
  inkOutline4(g);
  houseMoss(g);
  doorAt(g);
  // A stone doorstep.
  stamp(g, 13, 77, ['kyyyyyyyyyyk', 'kttttttttttk']);
  for (const spec of HOUSE_WINDOW_SPECS) {
    if (spec.round) roundWindowAt(g, spec.box, lit, theme);
    else windowAt(g, spec.box, lit, theme);
  }
  flowerBoxAt(g);
  if (lit) for (const spec of HOUSE_WINDOW_SPECS) spill(g, spec);
  inkOutline4(g);
  return toSprite(g);
}

const HOUSE_UNLIT = buildHouse(false);
const HOUSE_LIT = buildHouse(true);
const HOUSE_UNLIT_DAY = buildHouse(false, 'day');

/**
 * The old house, its windows dark or lit, at night or by day. By day the
 * dark panes show the sky; lit, the windows glow warm as at night, so the
 * Finale still reads in the sun. High contrast draws the night sprites.
 */
export function houseSprite(lit: boolean, theme: GameTheme): Sprite {
  if (lit) return HOUSE_LIT;
  return theme === 'day' ? HOUSE_UNLIT_DAY : HOUSE_UNLIT;
}

// ---------------------------------------------------------------------------
// Chimney smoke: a thin wisp of small puffs, 3 position-only frames
// ---------------------------------------------------------------------------

/** Puffs from the chimney up (pattern, resting top-left): they shrink and cool as they rise and drift left. */
const SMOKE_PUFFS: ReadonlyArray<readonly [readonly string[], number, number]> = [
  [['.yx.', 'yxxt', 'xxtt', '.tt.'], 9, 26],
  [['.yx.', 'yxxt', '.tt.'], 8, 22],
  [['yx.', 'xxt', '.t.'], 7, 18],
  [['xx', 'xt'], 6, 15],
  [['xt', 'tt'], 4, 11],
  [['tt', 't.'], 3, 8],
  [['ts'], 2, 5],
  [['s'], 1, 3],
];

/** Each puff wavers 1 px left or right of its rest, out of step with its neighbours. */
function buildSmoke(frame: number): Sprite {
  const g = blank(SMOKE_W, SMOKE_H);
  SMOKE_PUFFS.forEach(([pattern, x, y], i) => {
    const phase = ((frame + i) % 3) - 1;
    stamp(g, x + 1 + phase, y, pattern);
  });
  return toSprite(g);
}

const CHIMNEY_SMOKE: readonly Sprite[] = Object.freeze([buildSmoke(0), buildSmoke(1), buildSmoke(2)]);

// ---------------------------------------------------------------------------
// Wind leaves: 4 leaves, each 2 flutter frames (tilted one way, then the other)
// ---------------------------------------------------------------------------

/**
 * Leaf masks ('#' body, '-' stem) and their ramp: light (upper-left), body, shade (lower-right), stem.
 * No mask is mirror-symmetric, so each leaf's two flutter frames (the mask and its mirror) differ.
 */
const LEAF_KINDS: ReadonlyArray<readonly [readonly string[], string, string, string, string]> = [
  [['...##', '.####', '####.', '-##..'], 'g', 'o', 'e', 'w'],
  [['..##.', '.####', '####.', '.##..', '-....'], '7', 'g', '6', 'w'],
  [['.##..', '####.', '.####', '..##-'], '5', 'h', 'w', 'b'],
  // A slim green willow leaf, its tip up and to the right, the stem trailing at the lower left.
  [['....##', '..####', '.####.', '###...', '-.....'], 'j', 'n', 'r', 'b'],
];

function buildLeaf(mask: readonly string[], light: string, body: string, shade: string, stem: string, flip: boolean): Sprite {
  const mw = mask[0]?.length ?? 0;
  let m = blank(mw + 2, mask.length + 2);
  mask.forEach((line, y) => [...line].forEach((ch, x) => isOpaque(ch) && set(m, x + 1, y + 1, ch)));
  if (flip) m = mirrorX(m);
  const g = blank(mw + 2, mask.length + 2);
  m.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (ch === '-') set(g, x, y, stem);
      else if (ch === '#') {
        const up = get(m, x, y - 1) !== '#' || get(m, x - 1, y) !== '#';
        const down = get(m, x, y + 1) !== '#' || get(m, x + 1, y) !== '#';
        set(g, x, y, up && !down ? light : down && !up ? shade : body);
      }
    }),
  );
  inkAround(g);
  return toSprite(g);
}

const WIND_LEAVES: readonly (readonly Sprite[])[] = Object.freeze(
  LEAF_KINDS.map(([mask, light, body, shade, stem]) =>
    Object.freeze([buildLeaf(mask, light, body, shade, stem, false), buildLeaf(mask, light, body, shade, stem, true)]),
  ),
);

// ---------------------------------------------------------------------------
// Grass sway: a 32-px strip of tufts that tiles sideways, 3 frames
// ---------------------------------------------------------------------------

const GRASS_W = 32;
const GRASS_H = 9;
/** Tufts: base x and blades (dx at the base, height, outward lean at the tip). */
const GRASS_TUFTS: ReadonlyArray<readonly [number, ReadonlyArray<readonly [number, number, number]>]> = [
  [5, [[-1, 5, -2], [0, 7, 0], [1, 4, 2]]],
  [13, [[-1, 4, -1], [1, 6, 1]]],
  [21, [[-1, 6, -2], [0, 8, 0], [1, 5, 1], [2, 3, 2]]],
  [28, [[0, 5, -1], [1, 4, 1]]],
];
/** The tip sway of each frame: calm, bent by the wind to the left, springing back right. */
const GRASS_SWAY = [0, -1, 1] as const;

function buildGrass(frame: number): Sprite {
  const g = blank(GRASS_W, GRASS_H);
  const sway = GRASS_SWAY[frame] ?? 0;
  for (const [bx, blades] of GRASS_TUFTS) {
    for (const [dx, height, lean] of blades) {
      const x0 = bx + dx;
      const tipShift = lean + (height >= 5 ? sway : 0);
      for (let i = 0; i <= height; i++) {
        const t = height === 0 ? 0 : i / height;
        const x = x0 + Math.round(tipShift * t * t);
        const y = GRASS_H - 1 - i;
        const ch = i === height ? 'j' : i >= height - 2 ? 'n' : i <= 1 ? 'f' : 'r';
        if (!isOpaque(get(g, x, y)) || ch === 'j') set(g, x, y, ch);
      }
    }
  }
  return toSprite(g);
}

const GRASS_SWAY_FRAMES: readonly Sprite[] = Object.freeze([buildGrass(0), buildGrass(1), buildGrass(2)]);

// ---------------------------------------------------------------------------
// The lighting spark and the ember trail
// ---------------------------------------------------------------------------

/** One warm spark of the Spark_Puff: a dot, a bloom, a fading cross. Frame 0 is the smallest. */
const LANTERN_SPARK: readonly Sprite[] = Object.freeze([
  spriteOf(['.......', '.......', '...g...', '..g7g..', '...g...', '.......', '.......']),
  spriteOf(['...g...', '...7...', '.6.c.6.', 'g7ccc7g', '.6.c.6.', '...7...', '...g...']),
  spriteOf(['...o...', '.......', '.g...g.', 'o..6..o', '.g...g.', '.......', '...o...']),
]);

/** Ember trail pixels behind the floating candle, from fresh to cool. */
const EMBERS: readonly Sprite[] = Object.freeze([
  spriteOf(['.o.', 'o7o', '.o.']),
  spriteOf(['go', 'oe']),
  spriteOf(['o']),
  spriteOf(['e']),
]);

// ---------------------------------------------------------------------------
// Public tile set, metrics and animations
// ---------------------------------------------------------------------------

/**
 * The Candle_Keeper_Tiles. Prop_Sprites (`ink` outline, at least half of
 * the inner pixels visible in high contrast): `lanternUnlit`, `lanternLit`,
 * `lanternTag`, `lanternIcon`, `houseUnlit`, `houseLit`, every
 * `candleFlames` frame and every `windLeaves` frame. The ring segments carry
 * the same `ink` outline. Steady dithered glows with no outline:
 * `lanternGlow`, `lanternPool`. Soft or tiny with no outline: `chimneySmoke`,
 * `grassSway`, `lanternSpark`, `embers`.
 *
 * - `candleFlames[size - 1]` holds the 3 sway frames of Flame_Size 1..4.
 * - `windLeaves[kind]` holds the 2 flutter frames of each of the 4 leaves.
 * - `houseLit` differs from `houseUnlit` only inside `CANDLE_KEEPER_METRICS.house.windows`,
 *   so a renderer can light the windows one by one (draw `houseLit` cropped to a window rect).
 * - `ringSegmentUnlitHc` replaces `ringSegmentUnlit` in high contrast, and
 *   `ringCoreUnlitHc` replaces `ringCoreUnlit`.
 */
export const CANDLE_KEEPER_TILES = Object.freeze({
  lanternUnlit: LANTERN_UNLIT,
  lanternLit: LANTERN_LIT,
  lanternGlow: LANTERN_GLOW,
  lanternPool: LANTERN_POOL,
  lanternTag: LANTERN_TAG,
  lanternIcon: LANTERN_ICON,
  houseUnlit: HOUSE_UNLIT,
  houseLit: HOUSE_LIT,
  chimneySmoke: CHIMNEY_SMOKE,
  windLeaves: WIND_LEAVES,
  grassSway: GRASS_SWAY_FRAMES,
  candleFlames: CANDLE_FLAMES,
  ringSegmentLit: RING_SEGMENT_LIT,
  ringSegmentUnlit: RING_SEGMENT_UNLIT,
  ringSegmentUnlitHc: RING_SEGMENT_UNLIT_HC,
  ringCoreLit: RING_CORE_LIT,
  ringCoreUnlit: RING_CORE_UNLIT,
  ringCoreUnlitHc: RING_CORE_UNLIT_HC,
  lanternSpark: LANTERN_SPARK,
  embers: EMBERS,
});

/** The shape of `CANDLE_KEEPER_TILES`. */
export type CandleKeeperTiles = typeof CANDLE_KEEPER_TILES;

/** Sizes and inner rects of the Candle_Keeper_Tiles, relative to each sprite's top-left. */
export const CANDLE_KEEPER_METRICS = Object.freeze({
  lantern: Object.freeze({
    w: LANTERN_W,
    h: LANTERN_H,
    /** The glass of the lantern box. */
    glass: LANTERN_GLASS,
    /** Centre column of the post. */
    postX: LANTERN_POST_X,
    /** First row of the post under the head; a tag is nailed on the post below it. */
    postTop: LANTERN_POST_TOP,
  }),
  /** The halo is drawn centred on the glass centre. */
  lanternGlow: Object.freeze({ w: LANTERN_GLOW.rows[0]?.length ?? 0, h: LANTERN_GLOW.rows.length }),
  /** The pool is drawn centred under the lantern's foot. */
  lanternPool: Object.freeze({ w: LANTERN_POOL.rows[0]?.length ?? 0, h: LANTERN_POOL.rows.length }),
  /**
   * The Lantern_Tag: `w` the narrowest (no reveal, one letter or digit), `maxW` the widest, every
   * tag `h` tall; `face` is the bare plank of the narrowest tag, inside its outline and rim (a wider
   * tag's face is as much wider). Reveal strokes stay on the face.
   */
  tag: Object.freeze({ w: TAG_MIN_W, maxW: TAG_MAX_W, h: TAG_H, face: Object.freeze(tagFace(TAG_MIN_W)) }),
  icon: Object.freeze({ w: ICON_SIZE, h: ICON_SIZE }),
  house: Object.freeze({
    w: HOUSE_W,
    h: HOUSE_H,
    /** Window crop rects: attic, front, lean-to. */
    windows: HOUSE_WINDOWS,
    door: HOUSE_DOOR,
    chimneyTop: HOUSE_CHIMNEY_TOP,
  }),
  /** The smoke sprite is drawn with its bottom-right puff over the chimney top. */
  smoke: Object.freeze({ w: SMOKE_W, h: SMOKE_H, base: Object.freeze({ x: 11, y: SMOKE_H - 1 }) }),
  ringSegment: Object.freeze({ w: RING_PIP, h: RING_PIP }),
  /** The ring's flame core, drawn centred on the ring centre. */
  ringCore: Object.freeze({ w: 7, h: 9 }),
});

/** The shape of `CANDLE_KEEPER_METRICS`. */
export type CandleKeeperMetrics = typeof CANDLE_KEEPER_METRICS;

/** Leaf flutter: 2 frames, 2 changes per second. */
export const WIND_LEAF_ANIM: AnimSpec = { name: 'windLeaf', frames: 2, fps: 2, idle: true };
/** Grass sway: calm, bent, springing back; 1.5 changes per second. */
export const GRASS_SWAY_ANIM: AnimSpec = { name: 'grassSway', frames: 3, fps: 1.5, idle: true };
/** Chimney smoke wavering: 3 frames, 1 change per second. */
export const CHIMNEY_SMOKE_ANIM: AnimSpec = { name: 'chimneySmoke', frames: 3, fps: 1, idle: true };
/** Flame sway of each Flame_Size: 3 shape-only frames, 2 changes per second. */
export const CANDLE_FLAME_ANIMS: readonly AnimSpec[] = Object.freeze(
  CANDLE_FLAMES.map((frames, i) => Object.freeze({ name: `candleFlame${i + 1}`, frames: frames.length, fps: 2, idle: true })),
);
/** One spark of the Spark_Puff: 3 frames played once within 600 ms; not an idle loop. */
export const LANTERN_SPARK_ANIM: AnimSpec = { name: 'lanternSpark', frames: 3, fps: 5, idle: false };

/** Every Candle Keeper tile animation (frame 0 is the calm look; every loop is within the flash limit). */
export const CANDLE_KEEPER_ANIMS: readonly AnimSpec[] = Object.freeze([
  WIND_LEAF_ANIM,
  GRASS_SWAY_ANIM,
  CHIMNEY_SMOKE_ANIM,
  ...CANDLE_FLAME_ANIMS,
  LANTERN_SPARK_ANIM,
]);

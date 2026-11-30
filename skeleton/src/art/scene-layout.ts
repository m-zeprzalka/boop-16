/**
 * Pure geometry and reveal helpers for the pumpkin row of GHOST HOP (and any
 * later game on the same row). No Phaser, no DOM: importable and testable alone.
 *
 * Coordinates are whole art px in the 320x240 TV grid. World x grows to the
 * right; the scene draws world layers at `x - viewOffset`. Every row element
 * sits in its own horizontal band, so the bands never overlap:
 *
 *   y  10..49   progress display (screen-fixed, never scrolls, top-left)
 *   y  79..129  Reveal_Clouds, each floating over its step (above the resting ghost)
 *   y 132..164  resting ghost above a Step_Pumpkin (150..182 above the Start_Stump)
 *   y 168..204  Step_Pumpkin footprint, standing on the path
 *
 * The sky and the screen-fixed edge framing keep clear of the row, the HUD and
 * the ghost's flight (y 84..182: hops, re-aims and the happy loop):
 *
 *   y  18..66   moon (drifting left); the branch at y 0..60, right of the moon
 *   y 206..240  foreground band under the row: the bush and the lantern post
 *
 * The footprints below are maxima: every Step_Pumpkin variant, the Start_Stump
 * and the ghost frames fit inside them, bottom-aligned. A Reveal_Cloud is as
 * wide as its big text needs (glyph scale 4, "100" at 3) and never wider
 * than 60 px, so neighbouring clouds 64 px apart never touch.
 *
 * _Requirements: 2.1, 2.4, 3.4, 3.8, 6.1-6.4, 7.1-7.5, 7.10, 7.12, 16.11, 20.1, 21.3, 22.1-22.6_
 */

import type { StepReveal } from '../cartridge';
import { GLYPHS, GLYPH_H, GLYPH_W } from '../console/art/font';
import type { Rect } from '../console/art/layout';
import { SPRITES } from '../console/art/sprites';

/** The game view: the TV screen grid. */
export const GAME_VIEW_W = 320;
export const GAME_VIEW_H = 240;

/** Fixed row measurements, all whole art px. */
export interface RowMetrics {
  /** The row under the feet of the Step_Pumpkins and the Start_Stump (they stand on the path). */
  readonly groundY: number;
  /** Centre-to-centre distance between neighbouring steps (Start_Stump included). */
  readonly spacing: number;
  /** World_Bounds margin, measured from the Start_Stump and last Step_Pumpkin centres. */
  readonly worldMargin: number;
  /** Screen x the scrolling view keeps the resting ghost's centre at. */
  readonly cameraAnchorX: number;
  readonly ghostW: number;
  readonly ghostH: number;
  /** Gap between a step's top and the floating ghost's bottom. */
  readonly ghostFloat: number;
  /** Footprint of every Step_Pumpkin variant (bottom-aligned, centred on the step). */
  readonly stepW: number;
  readonly stepH: number;
  /** Footprint of the Start_Stump. */
  readonly startW: number;
  readonly startH: number;
  /** The small pumpkin icon of the progress display. */
  readonly iconSize: number;
  /** Glyph scale of reveal text: big and clear for poor sight (Req 7.9: 2 or more; Req 24: 4). */
  readonly revealScale: number;
  /** Sky kept clear between a Reveal_Cloud's bottom and the top of the ghost resting under it. */
  readonly cloudGap: number;
}

export const ROW_METRICS: RowMetrics = Object.freeze({
  groundY: 204,
  spacing: 64,
  worldMargin: 40,
  cameraAnchorX: 96,
  ghostW: 32,
  ghostH: 32,
  ghostFloat: 4,
  stepW: 44,
  stepH: 36,
  startW: 36,
  startH: 18,
  iconSize: 14,
  revealScale: 4,
  cloudGap: 3,
});

/** Largest Step_Count a row is laid out for. */
const MAX_STEPS = 100;

/** Number of Step_Pumpkin variants the row cycles through. */
export const STEP_VARIANTS = 3;

/** Variant of step `index` (1-based): `(index - 1) mod STEP_VARIANTS`. */
export function stepVariant(index: number): number {
  const i = Number.isFinite(index) ? Math.trunc(index) : 1;
  return (((i - 1) % STEP_VARIANTS) + STEP_VARIANTS) % STEP_VARIANTS;
}

// ---------------------------------------------------------------------------
// Reveals
// ---------------------------------------------------------------------------

/** The 26 EN letters. */
export const EN_ALPHABET: readonly string[] = Object.freeze([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']);
/** The 32 letters of the Polish alphabet. */
export const PL_ALPHABET: readonly string[] = Object.freeze([...'AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ']);

/**
 * The Reveal for step `index` (1-based): `''` for `none`, the decimal
 * digits for `numbers`, the alphabet letter at `(index - 1) mod length` for
 * `letters` (wrapping past the end). Any index that is not a whole number >= 1
 * gives `''`. Only characters `kiro8` covers.
 */
export function revealAt(kind: StepReveal, language: 'en' | 'pl', index: number): string {
  if (!Number.isSafeInteger(index) || index < 1) return '';
  if (kind === 'numbers') return String(index);
  if (kind === 'letters') {
    const alphabet = language === 'pl' ? PL_ALPHABET : EN_ALPHABET;
    return alphabet[(index - 1) % alphabet.length] ?? '';
  }
  return '';
}

// ---------------------------------------------------------------------------
// Tight (ink-spaced) kiro8 text for the Reveal_Clouds and the step count
// ---------------------------------------------------------------------------

/** Blank font px between two glyphs of tight text. */
export const TIGHT_GAP = 1;
/** Extra blank font px a space adds in tight text. */
export const TIGHT_SPACE = 3;

/** One glyph of a tight text: `cellX` is where the glyph cell's column 0 goes, in font px. */
export interface TightGlyph {
  readonly ch: string;
  readonly cellX: number;
}

/** A line of kiro8 glyphs set by their ink, not by the 8-px cell. */
export interface TightText {
  readonly glyphs: readonly TightGlyph[];
  /** Ink width in font px (0 for empty or blank text). */
  readonly width: number;
}

/** First and last ink column of a glyph, or null for a blank or unknown glyph. */
function glyphInk(ch: string): { readonly left: number; readonly right: number } | null {
  const glyph = Object.prototype.hasOwnProperty.call(GLYPHS, ch) ? GLYPHS[ch] : undefined;
  if (glyph === undefined) return null;
  let left = GLYPH_W;
  let right = -1;
  for (const row of glyph) {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== '#') continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  return right < 0 ? null : { left, right };
}

/**
 * Lays `text` out by ink: each kiro8 glyph keeps its own drawing, and glyphs
 * sit `TIGHT_GAP` font px apart (a space adds `TIGHT_SPACE`). Numbers on a
 * Reveal_Cloud then read as one number ("10", not "1  0") and stay narrow
 * enough for a small cloud. The result is never wider than the monospaced
 * `measureText`, so every rect sized with `measureText` still holds it.
 */
export function tightText(text: string): TightText {
  const glyphs: TightGlyph[] = [];
  let cursor = 0;
  let width = 0;
  for (const ch of [...text]) {
    const ink = glyphInk(ch);
    if (ink === null) {
      cursor += TIGHT_SPACE;
      continue;
    }
    glyphs.push({ ch, cellX: cursor - ink.left });
    width = cursor + ink.right - ink.left + 1;
    cursor = width + TIGHT_GAP;
  }
  return { glyphs, width };
}

/** Ink width of tight `text` at glyph scale `scale`, in art px. */
export function tightTextWidth(text: string, scale: number): number {
  return tightText(text).width * scale;
}

// ---------------------------------------------------------------------------
// The Reveal_Cloud
// ---------------------------------------------------------------------------

/**
 * The friendly cloud a reveal appears on (`revealCloud` in `night-world.ts`):
 * a cream cloud with round puffs on top, outlined in `ink`, floating over its
 * step above the resting ghost. Its text is big and clear for a child with
 * poor sight: kiro8 at glyph scale 4 (`revealScaleOf`: a capital 20 x 24 art
 * px), tight, on the flat body below the puffs. The whole glyph cell sits on
 * the body from `glyphTop`, so an acute or a dot above a capital and an
 * ogonek below it both stay on the cloud. Every single letter or digit gets
 * the same cloud; longer numbers get a cloud as wide as their ink plus
 * `margin` on each side, never wider than `maxWidth`.
 */
export const REVEAL_CLOUD = Object.freeze({
  /** Height of every cloud: the puffs on top, then the body with the glyph cell. */
  height: 50,
  /** First row of the cloud's flat body (the puffs rise above it). */
  bodyTop: 10,
  /** Row of the glyph cell's row 0; the cap height (cell rows 1-6) follows one glyph px lower. */
  glyphTop: 12,
  /** Space from the ink to the cloud's left and right edge, outline included. */
  margin: 7,
  /** Smallest cloud (one letter or one digit). */
  minWidth: 42,
  /** Widest cloud: neighbouring clouds, one row spacing apart, keep 4 px of sky between them. */
  maxWidth: 60,
});

/**
 * Glyph scale of reveal `text` on its cloud: `ROW_METRICS.revealScale` (4),
 * or one scale smaller for a number too wide for the widest cloud at that
 * scale ("100", the last step of the longest row).
 */
export function revealScaleOf(text: string): number {
  const scale = ROW_METRICS.revealScale;
  return tightTextWidth(text, scale) + 2 * REVEAL_CLOUD.margin <= REVEAL_CLOUD.maxWidth ? scale : scale - 1;
}

/** Width of the Reveal_Cloud for `text`; 0 for an empty text. Never more than `REVEAL_CLOUD.maxWidth`. */
export function revealCloudWidth(text: string): number {
  const ink = tightTextWidth(text, revealScaleOf(text));
  if (ink === 0) return 0;
  return Math.max(REVEAL_CLOUD.minWidth, ink + 2 * REVEAL_CLOUD.margin);
}

/** The widest Reveal_Cloud any kind or language can show on step `index`. */
function widestRevealWidth(index: number): number {
  let widest = 0;
  for (const kind of ['numbers', 'letters'] as const) {
    for (const language of ['en', 'pl'] as const) {
      widest = Math.max(widest, revealCloudWidth(revealAt(kind, language, index)));
    }
  }
  return widest;
}

// ---------------------------------------------------------------------------
// Row layout and camera
// ---------------------------------------------------------------------------

export interface RowLayout {
  /** Step_Count, 1..100. */
  readonly count: number;
  /** Centre x of the Start_Stump (Position 0). */
  readonly startX: number;
  /** Centre x of Step_Pumpkin `i` at `[i - 1]`. */
  readonly stepX: readonly number[];
  /** The Start_Stump's footprint. */
  readonly start: Rect;
  /** Footprint of Step_Pumpkin `i` at `[i - 1]`. */
  readonly steps: readonly Rect[];
  /** Space reserved for the Reveal_Cloud of step `i` at `[i - 1]`, sized for its widest reveal. */
  readonly reveals: readonly Rect[];
  /** Resting ghost at Position `p` at `[p]`, for `p` in `0..count`. */
  readonly ghostRest: readonly Rect[];
  /** World_Bounds: a fixed margin beyond the Start_Stump and the last Step_Pumpkin. */
  readonly worldLeft: number;
  readonly worldRight: number;
  /** True when the World_Bounds are wider than the view, so the view scrolls. */
  readonly scrolls: boolean;
}

function clampCount(count: number): number {
  if (!Number.isFinite(count)) return 1;
  return Math.min(MAX_STEPS, Math.max(1, Math.round(count)));
}

function centredRect(cx: number, y: number, w: number, h: number): Rect {
  return { x: cx - Math.floor(w / 2), y, w, h };
}

/**
 * Whole-pixel positions of the row for a Step_Count (rounded and clamped to
 * 1..100). A world of at most 320 px is centred in the view; a wider world
 * starts at x 0. The same count always gives the same row. Each Reveal_Cloud
 * floats over its step, `cloudGap` above the ghost resting there.
 */
export function rowLayout(stepCount: number): RowLayout {
  const m = ROW_METRICS;
  const count = clampCount(stepCount);
  const width = 2 * m.worldMargin + count * m.spacing;
  const scrolls = width > GAME_VIEW_W;
  const worldLeft = scrolls ? 0 : Math.floor((GAME_VIEW_W - width) / 2);
  const startX = worldLeft + m.worldMargin;

  const stepTop = m.groundY - m.stepH;
  const startTop = m.groundY - m.startH;
  const restTop = stepTop - m.ghostFloat - m.ghostH;
  const cloudTop = restTop - m.cloudGap - REVEAL_CLOUD.height;

  const stepX: number[] = [];
  const steps: Rect[] = [];
  const reveals: Rect[] = [];
  const ghostRest: Rect[] = [centredRect(startX, startTop - m.ghostFloat - m.ghostH, m.ghostW, m.ghostH)];

  for (let i = 1; i <= count; i++) {
    const x = startX + i * m.spacing;
    stepX.push(x);
    steps.push(centredRect(x, stepTop, m.stepW, m.stepH));
    reveals.push(centredRect(x, cloudTop, widestRevealWidth(i), REVEAL_CLOUD.height));
    ghostRest.push(centredRect(x, restTop, m.ghostW, m.ghostH));
  }

  return Object.freeze({
    count,
    startX,
    stepX: Object.freeze(stepX),
    start: centredRect(startX, startTop, m.startW, m.startH),
    steps: Object.freeze(steps),
    reveals: Object.freeze(reveals),
    ghostRest: Object.freeze(ghostRest),
    worldLeft,
    worldRight: worldLeft + width,
    scrolls,
  });
}

/**
 * The Reveal_Cloud for `text` on step `index`, centred in that step's reserved
 * reveal space (so it is always inside `layout.reveals[index - 1]`). `null`
 * for an empty text or an index outside `1..count`.
 */
export function revealRect(layout: RowLayout, index: number, text: string): Rect | null {
  if (text === '' || !Number.isInteger(index) || index < 1 || index > layout.count) return null;
  const slot = layout.reveals[index - 1];
  const cx = layout.stepX[index - 1];
  if (slot === undefined || cx === undefined) return null;
  return centredRect(cx, slot.y, revealCloudWidth(text), slot.h);
}

function clampPosition(layout: RowLayout, position: number): number {
  if (!Number.isFinite(position)) return 0;
  return Math.min(layout.count, Math.max(0, Math.floor(position)));
}

/**
 * The whole-pixel View_Offset for the ghost resting at `position`. 0 when the
 * row fits the view. Otherwise the resting ghost sits at `cameraAnchorX` on
 * screen, clamped so the 320 px view never leaves the World_Bounds; that keeps
 * the ghost and the next Step_Pumpkin (with its Reveal_Cloud) in view.
 */
export function cameraOffset(layout: RowLayout, position: number): number {
  if (!layout.scrolls) return 0;
  const p = clampPosition(layout, position);
  const ghostX = p === 0 ? layout.startX : (layout.stepX[p - 1] ?? layout.startX);
  const target = ghostX - ROW_METRICS.cameraAnchorX;
  return Math.min(layout.worldRight - GAME_VIEW_W, Math.max(layout.worldLeft, target));
}

// ---------------------------------------------------------------------------
// Progress display (screen-fixed)
// ---------------------------------------------------------------------------

export interface ProgressHudLayout {
  /** The whole progress display; no reveal ever reaches it. */
  readonly bounds: Rect;
  /** The pumpkin icon. */
  readonly icon: Rect;
  /** The "reached / total" count cell at glyph scale 2, sized for the widest count ("100 / 100"). */
  readonly count: Rect;
  /** The pixel progress meter (two caps and `METER_CELLS` cells). */
  readonly meter: Rect;
}

/** Cells of the progress meter: one cell per step for the default 10 repetitions. */
export const METER_CELLS = 10;

/** Glyph scale of the step count. */
export const HUD_TEXT_SCALE = 2;
/** The plate frame (ink line plus bevel) on each side of the progress display. */
export const HUD_FRAME = 2;

function spriteW(rows: readonly string[]): number {
  return rows[0]?.length ?? 0;
}

const HUD_PAD = 2;
/** Inset from the TV corner; keeps the icon and the count clear of the CRT glass glint. */
const HUD_X = 10;
const HUD_Y = 10;
const HUD_ICON_GAP = 4;
const HUD_ROW_GAP = 4;

/** The "reached / total" text of the step count. */
export function progressCountText(reached: number, total: number): string {
  return `${reached} / ${total}`;
}

/**
 * Top-left, compact: the pumpkin icon with the step count beside it, the meter
 * underneath. The count's glyph cell is centred on the icon (its cap height
 * lines up with the pumpkin body) and the meter starts right below the cell.
 */
function progressHudLayout(): ProgressHudLayout {
  const left = HUD_X + HUD_FRAME + HUD_PAD;
  const top = HUD_Y + HUD_FRAME + HUD_PAD;
  const iconSize = ROW_METRICS.iconSize;
  const icon: Rect = { x: left, y: top, w: iconSize, h: iconSize };
  const textH = GLYPH_H * HUD_TEXT_SCALE;
  // Cap rows 1-6 of the glyph cell span `HUD_TEXT_SCALE * 6` px from `HUD_TEXT_SCALE` down.
  const capTop = top + Math.floor((iconSize - 6 * HUD_TEXT_SCALE) / 2);
  const countW = tightTextWidth(progressCountText(MAX_STEPS, MAX_STEPS), HUD_TEXT_SCALE);
  const count: Rect = { x: left + iconSize + HUD_ICON_GAP, y: capTop - HUD_TEXT_SCALE, w: countW, h: textH };
  const meterW =
    spriteW(SPRITES.progressCapLeft.rows) +
    spriteW(SPRITES.progressCapRight.rows) +
    METER_CELLS * spriteW(SPRITES.progressCellFull.rows);
  const meterTop = Math.max(icon.y + icon.h, capTop + 6 * HUD_TEXT_SCALE) + HUD_ROW_GAP;
  const meter: Rect = { x: left, y: Math.max(meterTop, count.y + count.h), w: meterW, h: SPRITES.progressCellFull.rows.length };
  const right = Math.max(count.x + count.w, meter.x + meter.w) + HUD_PAD + HUD_FRAME;
  const bottom = meter.y + meter.h + HUD_PAD + HUD_FRAME;
  const bounds: Rect = { x: HUD_X, y: HUD_Y, w: right - HUD_X, h: bottom - HUD_Y };
  return Object.freeze({ bounds, icon, count, meter });
}

/** Where the progress display sits on the 320x240 screen. It never scrolls. */
export const PROGRESS_HUD: ProgressHudLayout = progressHudLayout();

// ---------------------------------------------------------------------------
// Hop path
// ---------------------------------------------------------------------------

/** The Hop duration. */
export const HOP_MS = 350;

/**
 * The ghost's drawn x during a Hop: `fromX` at clock 0 (or a non-positive or
 * NaN clock), `toX` from `HOP_MS` on, and an eased whole-pixel x in between
 * (smoothstep, kept inside the hop span), so x never moves backwards as the
 * clock runs.
 */
export function hopPath(hopClockMs: number, fromX: number, toX: number): number {
  if (!(hopClockMs > 0)) return fromX;
  if (hopClockMs >= HOP_MS) return toX;
  const t = hopClockMs / HOP_MS;
  const eased = t * t * (3 - 2 * t);
  const x = Math.round(fromX + (toX - fromX) * eased);
  return Math.min(Math.max(fromX, toX), Math.max(Math.min(fromX, toX), x));
}

// ---------------------------------------------------------------------------
// The ghost's flight
// ---------------------------------------------------------------------------

/** Arc height of a hop over the line between two rests (art px). */
export const HOP_ARC = 20;
/** Arc height of a hop re-aimed in mid-air; it starts from the ghost's drawn height. */
export const REAIM_ARC = 12;
/** Radius of the happy loop over the last step. */
export const HAPPY_LOOP_RADIUS = 20;

/**
 * The screen band the ghost can fill at any View_Offset: resting, hopping,
 * re-aimed in the air or flying its happy loop. A hop lifts the ghost at most
 * `HOP_ARC` over its rests; a chain of re-aims, each starting from the drawn
 * height, climbs toward `4 * REAIM_ARC` and never past it; the loop lifts it
 * `2 * HAPPY_LOOP_RADIUS`. The band spans the whole view width, since the ghost
 * can be anywhere on screen while the view scrolls.
 */
export function ghostFlightBand(layout: RowLayout): Rect {
  const lift = Math.max(HOP_ARC, 4 * REAIM_ARC, 2 * HAPPY_LOOP_RADIUS);
  const top = Math.min(...layout.ghostRest.map((r) => r.y)) - lift;
  const bottom = Math.max(...layout.ghostRest.map((r) => r.y + r.h));
  return { x: 0, y: top, w: GAME_VIEW_W, h: bottom - top };
}

// ---------------------------------------------------------------------------
// The moon, the clouds and the edge framing
// ---------------------------------------------------------------------------
//
// The moon drifts left by a small parallax fraction of the View_Offset; the
// edge framing (a branch in the top-right corner, a bush and a lantern post in
// the bottom corners) is screen-fixed. The branch sits right of the moon's rect
// at rest, the moon's rightmost place, and the moon only ever drifts left, away
// from it; the branch also stays above the ghost's flight. The bush and the
// lantern stand in the foreground band just under the step pumpkins' feet,
// below every row element. The night clouds drift behind the moon, its halo
// and the sun's rays (`SKY_DEPTH`), so none ever covers them.

/** The moon sprite's square; `night-world.ts` draws the disc centred in it. */
export const MOON_SIZE = 48;
/** Radius of the moon's disc, between pixel centres. */
export const MOON_RADIUS = 23.2;
/** The halo's square, centred on the moon. */
export const MOON_HALO_SIZE = 66;
const HALO_INSET = (MOON_HALO_SIZE - MOON_SIZE) / 2;

/** Top-left of the moon at View_Offset 0, its rightmost place. */
export const MOON_REST: Readonly<{ x: number; y: number }> = Object.freeze({ x: 188, y: 18 });
/** The moon's parallax fraction on a row short enough for the halo to stay clear of the step count. */
export const MOON_PARALLAX = 0.1;
/** Sky kept clear between the step count's plate and the moon's halo at its farthest drift. */
const MOON_HUD_GAP = 8;
/** The halo never drifts left of this x. */
const MOON_HALO_MIN_X = PROGRESS_HUD.bounds.x + PROGRESS_HUD.bounds.w + MOON_HUD_GAP;
/** Sky kept clear between the moon's rect at rest and the branch. */
const BRANCH_GAP = 8;

/**
 * Draw order of the sky: the clouds, then the moon's halo (or the sun's rays)
 * over them, then the moon's (or the sun's) face on top. Nothing in the sky
 * ever covers the moon or the sun, its glow or its rays.
 */
export const SKY_DEPTH = Object.freeze({ clouds: 2, halo: 2.3, moon: 3 });

/**
 * The part of a world layout the moon helpers read: a Ghost Hop `RowLayout`
 * or a Candle Keeper `CandlePathLayout`. A scrolling world starts at x 0.
 */
export type ScrollingWorld = Pick<RowLayout, 'scrolls' | 'worldRight'>;

/** The farthest View_Offset of the row: 0 when the row fits the view. */
export function maxViewOffset(layout: ScrollingWorld): number {
  return layout.scrolls ? layout.worldRight - GAME_VIEW_W : 0;
}

/**
 * The moon's parallax fraction for this row: `MOON_PARALLAX`, or less on a
 * long row, so that at the farthest offset the halo stops `MOON_HUD_GAP` px
 * right of the step count's plate.
 */
export function moonParallax(layout: ScrollingWorld): number {
  const travel = MOON_REST.x - HALO_INSET - MOON_HALO_MIN_X;
  const max = maxViewOffset(layout);
  return max * MOON_PARALLAX > travel ? travel / max : MOON_PARALLAX;
}

/** The moon's drawn rect at View_Offset `offset` (clamped to the row's range): whole px, never right of rest. */
export function moonRect(layout: ScrollingWorld, offset: number): Rect {
  const max = maxViewOffset(layout);
  const o = Number.isFinite(offset) ? Math.min(max, Math.max(0, offset)) : 0;
  const shift = Math.round(o * moonParallax(layout));
  return { x: MOON_REST.x - shift, y: MOON_REST.y, w: MOON_SIZE, h: MOON_SIZE };
}

/** The halo's drawn rect at View_Offset `offset`, centred on the moon. */
export function moonHaloRect(layout: ScrollingWorld, offset: number): Rect {
  const moon = moonRect(layout, offset);
  return { x: moon.x - HALO_INSET, y: moon.y - HALO_INSET, w: MOON_HALO_SIZE, h: MOON_HALO_SIZE };
}

/** A circle in art px (continuous coordinates: pixel `x` covers `[x, x + 1)`). */
export interface Disc {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

/**
 * A disc that holds every drawn pixel of the moon's face at View_Offset
 * `offset`: the circle inscribed in its square (every drawn pixel centre lies
 * within `MOON_RADIUS` of the centre, so the whole pixel lies within it).
 */
export function moonDisc(layout: ScrollingWorld, offset: number): Disc {
  const moon = moonRect(layout, offset);
  return { cx: moon.x + moon.w / 2, cy: moon.y + moon.h / 2, r: MOON_SIZE / 2 };
}

/** The screen-fixed edge framing; each sprite is exactly its rect's size. */
export interface EdgeFraming {
  /** A gnarled branch in the top-right corner, right of the moon and above the ghost's flight. */
  readonly branch: Rect;
  /** A dark bush in the bottom-left corner, under the row. */
  readonly bush: Rect;
  /** A lit lantern post in the bottom-right corner, under the row. */
  readonly lantern: Rect;
}

/** Top of the foreground band: 2 px under the step pumpkins' feet, the lowest row element. */
const FOREGROUND_TOP = ROW_METRICS.groundY + 2;
const BRANCH_X = MOON_REST.x + MOON_SIZE + BRANCH_GAP;
const BRANCH_H = 60;
const BUSH_W = 54;
const LANTERN_W = 16;

export const EDGE_FRAMING: EdgeFraming = Object.freeze({
  branch: Object.freeze({ x: BRANCH_X, y: 0, w: GAME_VIEW_W - BRANCH_X, h: BRANCH_H }),
  bush: Object.freeze({ x: 0, y: FOREGROUND_TOP, w: BUSH_W, h: GAME_VIEW_H - FOREGROUND_TOP }),
  lantern: Object.freeze({
    x: GAME_VIEW_W - LANTERN_W,
    y: FOREGROUND_TOP,
    w: LANTERN_W,
    h: GAME_VIEW_H - FOREGROUND_TOP,
  }),
});

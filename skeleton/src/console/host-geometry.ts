/**
 * Pure geometry for the Phaser host: the canvas backing size, where the canvas
 * sits in its container, which filtering it is shown with, the game camera
 * rectangle and the wall-tile letterbox scale. No Phaser, no DOM, so it is
 * unit-tested; phaser-host.ts applies the numbers.
 *
 * Phaser's `scale.zoom` only stretches the canvas CSS size and leaves the
 * backing store at the game size. So the integer prescale is applied as the
 * backing size instead: the canvas holds `art * prescale` device pixels and
 * every art pixel is exactly `prescale` canvas pixels. With `filtering`
 * 'nearest' that is shown 1:1 in device pixels; with 'linear' the browser
 * down-samples it a little to the fitted size ("sharp bilinear"), so art
 * pixels stay equal in size and are never sampled at a fractional step.
 *
 * `crtOverlayRuns` is the CRT overlay's pixel plan in art px on the TV screen;
 * the host multiplies every run by the prescale.
 *
 * _Requirements: 5.4, 5.5, 5.6, 5.7, 9.1, 9.2, 9.3, 15.2_
 */
import type { Layout } from './art/layout';
import type { PaletteToken } from './art/palette';

/** The game's 320 x 240 internal size (same as the TV screen region). */
export const GAME_WIDTH = 320;
export const GAME_HEIGHT = 240;

/** CSS size of the box the canvas is centred in. */
export interface ContainerSize {
  readonly width: number;
  readonly height: number;
}

export interface CanvasPlacement {
  /** Canvas backing store (Phaser game size) in canvas px: art size times prescale. */
  readonly backingWidth: number;
  readonly backingHeight: number;
  /** Displayed CSS size, from the layout. */
  readonly cssWidth: number;
  readonly cssHeight: number;
  /** Top-left offset inside the container in CSS px, centred and snapped to whole device px. */
  readonly left: number;
  readonly top: number;
  /** CSS `image-rendering`: crisp at an integer fit, the browser's linear filter otherwise. */
  readonly imageRendering: 'pixelated' | 'auto';
}

/** Same shape as console-scene's TvViewport: a rectangle in canvas px and the art-to-canvas factor. */
export interface CanvasRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Canvas px per art px (the integer prescale). */
  readonly scale: number;
}

function positiveOr(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Offset that centres `size` in `room`, floored to whole device pixels and never negative. */
function centred(room: number, size: number, dpr: number): number {
  const free = positiveOr(room, size) - size;
  if (!(free > 0)) return 0;
  return Math.floor((free / 2) * dpr) / dpr;
}

/** Where and how the canvas is shown for `layout` inside `container`. */
export function canvasPlacement(layout: Layout, container: ContainerSize, dpr: number): CanvasPlacement {
  const ratio = positiveOr(dpr, 1);
  const prescale = Math.max(1, Math.round(layout.prescale));
  return {
    backingWidth: layout.artWidth * prescale,
    backingHeight: layout.artHeight * prescale,
    cssWidth: layout.canvasCssWidth,
    cssHeight: layout.canvasCssHeight,
    left: centred(container.width, layout.canvasCssWidth, ratio),
    top: centred(container.height, layout.canvasCssHeight, ratio),
    imageRendering: layout.filtering === 'nearest' ? 'pixelated' : 'auto',
  };
}

/**
 * The game camera viewport: the layout's `tvScreen` (art px) in canvas px.
 * With the camera zoom equal to `scale`, one game pixel is one art pixel.
 */
export function tvCanvasViewport(layout: Layout): CanvasRect {
  const prescale = Math.max(1, Math.round(layout.prescale));
  const tv = layout.regions.tvScreen;
  return {
    x: tv.x * prescale,
    y: tv.y * prescale,
    width: tv.w * prescale,
    height: tv.h * prescale,
    scale: prescale,
  };
}

/** CSS size of one repeat of a `tileArtPx` wall tile, so the letterbox matches the canvas art pixels. */
export function wallTileCssSize(layout: Layout, tileArtPx: number): number {
  return tileArtPx * layout.cssPerArt;
}

// ---------------------------------------------------------------------------
// CRT overlay pixel plan (Req 9.1-9.3)

/** One horizontal run of CRT overlay pixels, in art px from the TV screen's top-left corner. */
export interface CrtRun {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly colour: Extract<PaletteToken, 'ink' | 'cream'>;
  readonly alpha: number;
}

/** Scanline darkness: one constant, low enough that game text stays readable. */
export const CRT_SCANLINE_ALPHA = 0.1;
/** Glass highlight and reflected moon: `#` is the core, `+` the dithered edge. */
const CRT_GLASS_CORE_ALPHA = 0.3;
const CRT_GLASS_EDGE_ALPHA = 0.14;
const CRT_MOON_CORE_ALPHA = 0.28;
const CRT_MOON_EDGE_ALPHA = 0.12;

/** Ink pixels per row from each corner: a pixel staircase, not a smooth curve. */
const CRT_CORNER_STEPS: readonly number[] = [4, 2, 1, 1];

/**
 * Glass highlight near the top-left (the moonlight side): a "/" streak with a
 * dithered right flank and dotted tips, and a short parallel streak.
 */
const CRT_GLINT: readonly string[] = [
  '...........+..',
  '..........#...',
  '.........#+...',
  '........#.....',
  '.......#+..+..',
  '......#...#...',
  '.....#+..#....',
  '....#...+.....',
  '...+..........',
  '..............',
  '.+............',
];
const CRT_GLINT_AT = { x: 5, y: 6 } as const;

/** The moon reflected on the glass: a tiny faint crescent near the top-right, dithered on its inner edge. */
const CRT_MOON: readonly string[] = [
  '..##+..',
  '.##+...',
  '##+....',
  '##+....',
  '##+....',
  '.##+...',
  '..##+..',
];
const CRT_MOON_INSET = { right: 8, top: 7 } as const;

/** Runs of `#` and `+` in a mask, placed at `at`, clipped to the screen. */
function maskRuns(
  mask: readonly string[],
  at: { readonly x: number; readonly y: number },
  coreAlpha: number,
  edgeAlpha: number,
  width: number,
  height: number,
): CrtRun[] {
  const runs: CrtRun[] = [];
  mask.forEach((row, r) => {
    const y = at.y + r;
    if (y < 0 || y >= height) return;
    let c = 0;
    while (c < row.length) {
      const ch = row.charAt(c);
      if (ch !== '#' && ch !== '+') {
        c += 1;
        continue;
      }
      let end = c + 1;
      while (end < row.length && row.charAt(end) === ch) end += 1;
      const x0 = Math.max(0, at.x + c);
      const x1 = Math.min(width, at.x + end);
      if (x1 > x0) {
        runs.push({ x: x0, y, w: x1 - x0, h: 1, colour: 'cream', alpha: ch === '#' ? coreAlpha : edgeAlpha });
      }
      c = end;
    }
  });
  return runs;
}

/**
 * Every pixel run of the CRT overlay for a TV screen of `width x height` art px,
 * in draw order: 1-art-px scanlines on every other row, the glass highlight,
 * the reflected moon, then the opaque ink corner staircases. Pure and static:
 * the same size always gives the same runs, so the overlay never flickers.
 */
export function crtOverlayRuns(width: number, height: number): readonly CrtRun[] {
  const w = Number.isFinite(width) ? Math.floor(width) : 0;
  const h = Number.isFinite(height) ? Math.floor(height) : 0;
  if (w <= 0 || h <= 0) return [];
  const runs: CrtRun[] = [];

  for (let y = 1; y < h; y += 2) {
    runs.push({ x: 0, y, w, h: 1, colour: 'ink', alpha: CRT_SCANLINE_ALPHA });
  }

  runs.push(...maskRuns(CRT_GLINT, CRT_GLINT_AT, CRT_GLASS_CORE_ALPHA, CRT_GLASS_EDGE_ALPHA, w, h));

  const moonW = CRT_MOON[0]?.length ?? 0;
  const moonAt = { x: w - CRT_MOON_INSET.right - moonW, y: CRT_MOON_INSET.top };
  runs.push(...maskRuns(CRT_MOON, moonAt, CRT_MOON_CORE_ALPHA, CRT_MOON_EDGE_ALPHA, w, h));

  CRT_CORNER_STEPS.forEach((step, r) => {
    const len = Math.min(step, w);
    if (r >= h) return;
    const top = r;
    const bottom = h - 1 - r;
    runs.push({ x: 0, y: top, w: len, h: 1, colour: 'ink', alpha: 1 });
    runs.push({ x: w - len, y: top, w: len, h: 1, colour: 'ink', alpha: 1 });
    if (bottom !== top) {
      runs.push({ x: 0, y: bottom, w: len, h: 1, colour: 'ink', alpha: 1 });
      runs.push({ x: w - len, y: bottom, w: len, h: 1, colour: 'ink', alpha: 1 });
    }
  });

  return runs;
}

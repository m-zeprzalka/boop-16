/**
 * The zoom into the TV: the smooth move between the whole room and the big screen.
 * Pure: no Phaser, no DOM, so it is unit-tested; the Phaser host applies the numbers
 * as a CSS transform on the canvas and a dim over the room.
 *
 * Going in, the room layout stays on the canvas while the canvas is scaled and moved
 * so the room's TV grows onto the place where the big screen's TV will be, and the
 * room around it dims; at the end the host swaps to the big-screen layout, whose TV is
 * exactly there, so the swap is not seen. Going out is the same backwards: the host
 * swaps to the room layout at once, drawn so its TV sits on the big screen's TV, and
 * the room zooms back out and lights up. A change of mind half way simply turns the
 * same progress round. Reduced motion: no zoom, a fade of at most 0.5 s (out and in,
 * one dimming and one brightening, so nothing flashes).
 */

/** How long the whole zoom takes, ms. */
export const TV_ZOOM_MS = 750;
/** Reduced motion: the canvas fades out and back in, at most this long in all (<= 500 ms). */
export const TV_FADE_MS = 400;
/** How dark the room gets at the end of the zoom in (the big-screen room is dark). */
export const TV_ZOOM_DIM = 0.9;

/** A box in CSS px inside the canvas holder. */
export interface CssBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * The CSS transform of the room canvas: `translate(x px, y px) scale(scale)` with
 * the transform origin at the canvas's top-left corner.
 */
export interface ZoomTransform {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** A gentle ease in and out (smootherstep), 0..1 to 0..1. */
export function zoomEase(t: number): number {
  const p = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  return Math.min(1, Math.max(0, p * p * p * (p * (6 * p - 15) + 10)));
}

/**
 * The room canvas's transform at `progress` (0 = the room as it is, 1 = the room's TV
 * exactly on the big screen's TV). `canvas` is where the room canvas sits, `roomTv`
 * its TV and `bigTv` the big screen's TV, all in the holder's CSS px. The TV's box
 * moves and grows along the eased progress; the rest of the canvas follows it.
 */
export function tvZoomTransform(canvas: CssBox, roomTv: CssBox, bigTv: CssBox, progress: number): ZoomTransform {
  const e = zoomEase(progress);
  const safe = roomTv.w > 0 && Number.isFinite(roomTv.w) && Number.isFinite(bigTv.w) && bigTv.w > 0;
  if (!safe) return { scale: 1, x: 0, y: 0 };
  const w = roomTv.w + (bigTv.w - roomTv.w) * e;
  const tvX = roomTv.x + (bigTv.x - roomTv.x) * e;
  const tvY = roomTv.y + (bigTv.y - roomTv.y) * e;
  const scale = w / roomTv.w;
  // A canvas-local point u lands at canvas.x + x + scale * u; the TV's corner must land on (tvX, tvY).
  return {
    scale,
    x: tvX - canvas.x - scale * (roomTv.x - canvas.x),
    y: tvY - canvas.y - scale * (roomTv.y - canvas.y),
  };
}

/** How dark the room round the TV is at `progress` (0 .. TV_ZOOM_DIM, never brighter on the way in). */
export function tvZoomDim(progress: number): number {
  return TV_ZOOM_DIM * zoomEase(progress);
}

/**
 * One step of the zoom towards `target` (0 or 1): the progress moves by `deltaMs /
 * TV_ZOOM_MS`, never past the target. A non-finite or negative step does not move it.
 */
export function stepZoom(progress: number, target: 0 | 1, deltaMs: number): number {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : target;
  const d = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs / TV_ZOOM_MS : 0;
  return target === 1 ? Math.min(1, p + d) : Math.max(0, p - d);
}

/**
 * Reduced motion: the canvas opacity `elapsedMs` into the fade (1 -> 0 over the first
 * half, 0 -> 1 over the second); `swap` turns true at the half, when the canvas is
 * hidden and the layout changes.
 */
export function tvFadeAt(elapsedMs: number): { readonly opacity: number; readonly swap: boolean; readonly done: boolean } {
  const t = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const half = TV_FADE_MS / 2;
  if (t >= TV_FADE_MS) return { opacity: 1, swap: true, done: true };
  if (t < half) return { opacity: 1 - t / half, swap: false, done: false };
  return { opacity: (t - half) / half, swap: true, done: false };
}

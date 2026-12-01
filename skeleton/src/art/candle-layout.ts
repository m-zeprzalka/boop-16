/**
 * Pure geometry for CANDLE KEEPER: the timing constants, the rising path with
 * its lanterns, tags and the old house (`candlePathLayout`), the camera
 * (`candleCameraOffset`), the float between two Stops (`floatPath`) and the
 * Glow_Ring that floats over the ghost's head. No Phaser, no DOM: importable
 * and testable alone.
 *
 * Coordinates are whole art px in the 320x240 TV grid. World x grows to the
 * right; the scene draws world layers at `x - viewOffset`. The path runs left
 * to right from the Start_Stop through Stops 1..count to the Old_House and
 * rises toward it: each Stop's height comes from its index alone.
 *
 * Every path element sits in a band clear of the screen-fixed pieces of
 * `scene-layout.ts`, at every View_Offset:
 *
 *   y  10..49   progress display (`PROGRESS_HUD`, top-left)
 *   y  18..66   moon (`moonRect`, drifting left); the branch at y 0..60
 *   y  68..174  the ghost's flight band (`candleFlightBand`): the resting
 *               ghost with its flame and the Glow_Ring over its head, the
 *               float arc and the happy loop (the ring is gone by then)
 *   y  90..195  the Old_House on its hill (its top below the moon's halo)
 *   y  98..204  the lamp posts with their lanterns and big tags, standing on
 *               the ground line
 *   y 206..240  foreground band (`EDGE_FRAMING` bush and lantern post)
 *
 * Inside the band: the ghost rests left of its Stop's lantern, with its candle
 * on the lantern side and its Glow_Ring floating over its head, clear of the
 * ghost and the flame in every candle pose. Each lamp post stands half way
 * between two resting ghosts, and its big Lantern_Tag (a reveal at glyph
 * scale 4, up to 58 px wide) hangs on the post under the head, in the column
 * between the ghost and ring of its own Stop and those of the next Stop, so
 * no tag overlaps a resting ghost, a ring, a lantern's glass, another tag, the
 * house or the progress display.
 *
 * This module may read tile sizes from `candle-keeper-tiles.ts` and the
 * Wick_Anchor from `ghost.ts`; neither imports from here, so there is no
 * import cycle.
 *
 * _Requirements: 2.6, 3.6, 4.6, 4.10, 7.1, 7.2, 7.3, 7.4, 7.5, 8.5, 16.1, 16.6, 16.13, 21.3_
 */

import type { Rect } from '../console/art/layout';
import { CANDLE_KEEPER_METRICS, CANDLE_KEEPER_TILES, lanternTagWidth } from './candle-keeper-tiles';
import { HD_GHOST_SIZE, WICK_ANCHOR } from './ghost';
import { GAME_VIEW_W, revealAt } from './scene-layout';

/** A whole-pixel point in art px. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

// ---------------------------------------------------------------------------
// Timing constants
// ---------------------------------------------------------------------------

/** The Float duration: from a lantern-lighting hold to the ghost at the next Stop. */
export const FLOAT_MS = 800;
/** How long the Ring_Fill stays still at the start of a Rest. */
export const RING_REST_MS = 500;
/** How long a full Glow_Ring takes to empty during a Rest. */
export const RING_DRAIN_MS = 1500;
/** The Finale length before Ready_For_Summary. */
export const CELEBRATION_MS = 3000;
/** The longest scroll of the view to a new target View_Offset. */
export const SCROLL_MS = 600;
/** The Spark_Puff at a lantern that lights ends within this time. */
export const SPARK_PUFF_MS = 600;
/** The ghost's one Happy_Loop in the Finale lasts at most this long. */
export const HAPPY_LOOP_MS = 1200;

// ---------------------------------------------------------------------------
// Glow ring
// ---------------------------------------------------------------------------

/** Number of Glow_Ring segments. */
export const RING_SEGMENTS = 12;

/** Distance in art px from the ring centre to the centre pixel of each segment. */
export const RING_RADIUS = 14;

/**
 * The ring centre relative to the HD ghost frame's top-left: over the middle
 * of the ghost's head, high enough that every bead keeps at least one px of
 * sky between itself and the ghost (its head at the top of the float, the
 * candle and the hand nub) and the Candle_Flame at its largest, in every
 * `carry`, `lift` and `shield` frame. The ring rides with the ghost's frame,
 * so it stays steady while the ghost bobs and follows it on a Float.
 */
export const RING_CENTRE_IN_FRAME: Point = Object.freeze({ x: 16, y: -18 });

const HALF_SEGMENT = Math.floor(CANDLE_KEEPER_METRICS.ringSegment.w / 2);

/**
 * Top-left of each segment sprite relative to the ring centre pixel, segment
 * 0 at the top and the rest clockwise (the order in which the ring fills).
 * The centres sit on a circle of `RING_RADIUS` at every 30 degrees, rounded to
 * whole px, so the ring is mirror-symmetric about both axes.
 */
export const RING_SEGMENT_OFFSETS: readonly Point[] = Object.freeze(
  Array.from({ length: RING_SEGMENTS }, (_, i) => {
    const a = (2 * Math.PI * i) / RING_SEGMENTS;
    const dx = Math.round(RING_RADIUS * Math.sin(a));
    const dy = -Math.round(RING_RADIUS * Math.cos(a));
    return Object.freeze({ x: dx - HALF_SEGMENT, y: dy - HALF_SEGMENT });
  }),
);

/** Whole-pixel top-left of each segment sprite for a ring centred on `centre` (rounded to whole px). */
export function ringSegmentPositions(centre: Point): readonly Point[] {
  const cx = Math.round(centre.x);
  const cy = Math.round(centre.y);
  return RING_SEGMENT_OFFSETS.map((o) => ({ x: cx + o.x, y: cy + o.y }));
}

/** Lit segments for a Ring_Fill: `floor(fill * RING_SEGMENTS)`, clamped to 0..RING_SEGMENTS (NaN gives 0). */
export function ringSegmentsLit(fill: number): number {
  if (Number.isNaN(fill)) return 0;
  return Math.min(RING_SEGMENTS, Math.max(0, Math.floor(fill * RING_SEGMENTS)));
}

/** The smallest rect holding a list of rects. */
function boundsOf(rects: readonly Rect[]): Rect {
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.w));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  return Object.freeze({ x: left, y: top, w: right - left, h: bottom - top });
}

/** The box, relative to the HD ghost frame's top-left, that holds every bead of the Glow_Ring. */
function ringBoundsInFrame(): Rect {
  const seg = CANDLE_KEEPER_METRICS.ringSegment;
  return boundsOf(ringSegmentPositions(RING_CENTRE_IN_FRAME).map((p) => ({ x: p.x, y: p.y, w: seg.w, h: seg.h })));
}

/**
 * The box, relative to the HD ghost frame's top-left, that holds every
 * Candle_Flame frame of every size on every Wick_Anchor of `carry`, `lift`
 * and `shield`: the candle light's footprint in any candle pose.
 */
function flameBoundsInFrame(): Rect {
  const rects: Rect[] = [];
  for (const wicks of Object.values(WICK_ANCHOR)) {
    for (const wick of wicks) {
      for (const frames of CANDLE_KEEPER_TILES.candleFlames) {
        for (const flame of frames) {
          const w = flame.rows[0]?.length ?? 0;
          const h = flame.rows.length;
          // A flame frame is drawn with its bottom-centre pixel on the wick.
          rects.push({ x: wick.x - Math.floor(w / 2), y: wick.y - (h - 1), w, h });
        }
      }
    }
  }
  return boundsOf(rects);
}

/** The Glow_Ring's box in the ghost frame (it floats over the head). */
export const RING_IN_FRAME: Rect = ringBoundsInFrame();
/** The Candle_Flame's box in the ghost frame, in any candle pose and size. */
const FLAME_IN_FRAME: Rect = flameBoundsInFrame();

// ---------------------------------------------------------------------------
// Path layout
// ---------------------------------------------------------------------------

/** Fixed path measurements, all whole art px. */
export const CANDLE_PATH_METRICS = Object.freeze({
  /** Centre-to-centre distance between neighbouring Stops (the Start_Stop included): room for a big tag between two ghosts. */
  spacing: 92,
  /** World_Bounds margin left of the Start_Stop. */
  worldMarginLeft: 40,
  /** World_Bounds margin right of the Old_House. */
  worldMarginRight: 24,
  /** Screen x the scrolling view keeps the resting ghost's centre at. */
  cameraAnchorX: 96,
  /** Ground line under the Start_Stop: the row the lanterns' feet stand on (exclusive end). */
  startGroundY: 204,
  /** The path never rises more than this above the Start_Stop's ground line (the ring over the ghost stays under the moon). */
  maxRise: 30,
  /** The Stop index at which the path has risen half of `maxRise`. */
  riseHalfIndex: 8,
  /** The ghost's rest point (the bottom-centre of its 32x32 frame) above its Stop's ground line. */
  ghostHover: 30,
  /** Lantern post centre right of its Stop's x (the candle side of the ghost), half way to the next Stop. */
  lanternDx: 46,
  /** Lantern_Tag top below the lantern's top row; the tag hangs on the post under the head (rows 26..71). */
  tagDy: 26,
  /** Gap between the last Lantern_Tag and the Old_House. */
  houseGap: 8,
  /** The Old_House's foundation sits this far above the last Stop's ground line: its little hill. */
  houseHill: 6,
  /** Height of the Float arc above the line between two rests. */
  floatArc: 12,
  /** Radius of the Happy_Loop over the last Stop. */
  happyLoopRadius: 12,
});

/** Largest Lantern_Count a path is laid out for. */
const MAX_LANTERNS = 100;

/** The widest Lantern_Tag any reveal kind or language gives lantern `index`, by index (worked out once). */
const WIDEST_TAG_WIDTHS: readonly number[] = Array.from({ length: MAX_LANTERNS }, (_, i) => {
  let widest = lanternTagWidth('');
  for (const kind of ['numbers', 'letters', 'animals'] as const) {
    for (const language of ['en', 'pl'] as const) {
      widest = Math.max(widest, lanternTagWidth(revealAt(kind, language, i + 1)));
    }
  }
  return widest;
});

function widestTagWidth(index: number): number {
  return WIDEST_TAG_WIDTHS[index - 1] ?? lanternTagWidth('');
}

/**
 * The Lantern_Tag drawn for reveal `text` ('' for none) on lantern `index`:
 * `lanternTagWidth(text)` wide, centred on the post in the space the layout
 * reserves (`layout.lanternTags`), so always inside it. `null` for an index
 * outside `1..count`.
 */
export function lanternTagRect(layout: CandlePathLayout, index: number, text: string): Rect | null {
  if (!Number.isInteger(index) || index < 1 || index > layout.count) return null;
  const slot = layout.lanternTags[index - 1];
  const body = layout.lanterns[index - 1];
  if (slot === undefined || body === undefined) return null;
  const w = lanternTagWidth(text);
  const cx = body.x + CANDLE_KEEPER_METRICS.lantern.postX;
  return { x: cx - Math.floor(w / 2), y: slot.y, w, h: slot.h };
}

export interface CandlePathLayout {
  /** Lantern_Count, 1..100. */
  readonly count: number;
  /** The ghost's rest point at Stop 0 (no lantern): the bottom-centre of its 32x32 frame. */
  readonly startStop: Point;
  /** The ghost's rest point at Stop `i` at `[i - 1]`; `y` rises (never grows) with `i`. */
  readonly stops: readonly Point[];
  /** Ground line (where the lanterns stand) under Stop `p` at `[p]`, for `p` in `0..count`. */
  readonly groundY: readonly number[];
  /** Lantern `i` (the 17x76 lamp post sprite rect, standing on its Stop's ground line) at `[i - 1]`. */
  readonly lanterns: readonly Rect[];
  /** The glass of lantern `i` at `[i - 1]`. */
  readonly lanternGlass: readonly Rect[];
  /**
   * The space reserved for the Lantern_Tag of lantern `i` on its post at `[i - 1]`, as wide as the
   * widest tag any reveal kind or language gives it (`lanternTagRect` centres the drawn tag in it).
   */
  readonly lanternTags: readonly Rect[];
  /** The resting ghost's 32x32 frame at Stop `p` at `[p]`, for `p` in `0..count`. */
  readonly ghostRest: readonly Rect[];
  /** The Glow_Ring over the resting ghost's head at Stop `p` at `[p]` (the same in every candle pose). */
  readonly rings: readonly Rect[];
  /** The Old_House, right of the last lantern, standing on its hill. */
  readonly house: Rect;
  /** World_Bounds: a fixed margin left of the Start_Stop and right of the Old_House. */
  readonly worldLeft: number;
  readonly worldRight: number;
  /** True when the World_Bounds are wider than the view, so the view scrolls. */
  readonly scrolls: boolean;
}

function clampCount(count: number): number {
  if (!Number.isFinite(count)) return 1;
  return Math.min(MAX_LANTERNS, Math.max(1, Math.round(count)));
}

/** How far the path has risen at Stop `index`: a gentle, bounded rise from the index alone. */
function riseAt(index: number): number {
  const m = CANDLE_PATH_METRICS;
  return Math.round((m.maxRise * index) / (index + m.riseHalfIndex));
}

/** The 32x32 HD ghost frame drawn at a ghost point (its bottom-centre), as used by Stops and `floatPath`. */
export function candleGhostFrame(point: Point): Rect {
  const half = Math.floor(HD_GHOST_SIZE / 2);
  return { x: Math.round(point.x) - half, y: Math.round(point.y) - HD_GHOST_SIZE, w: HD_GHOST_SIZE, h: HD_GHOST_SIZE };
}

function ringAt(frame: Rect): Rect {
  return {
    x: frame.x + RING_IN_FRAME.x,
    y: frame.y + RING_IN_FRAME.y,
    w: RING_IN_FRAME.w,
    h: RING_IN_FRAME.h,
  };
}

/**
 * Whole-pixel positions of the path for a Lantern_Count (rounded and clamped
 * to 1..100; NaN or Infinity gives 1). A world of at most 320 px is centred in
 * the view; a wider world starts at x 0. Each Stop's height comes from its
 * index alone, so the same count always gives the same path.
 */
export function candlePathLayout(lanternCount: number): CandlePathLayout {
  const m = CANDLE_PATH_METRICS;
  const lantern = CANDLE_KEEPER_METRICS.lantern;
  const tag = CANDLE_KEEPER_METRICS.tag;
  const houseSize = CANDLE_KEEPER_METRICS.house;
  const count = clampCount(lanternCount);

  // x of each piece measured from the Start_Stop's x.
  const lastTagW = widestTagWidth(count);
  const lastTagEnd = count * m.spacing + m.lanternDx - Math.floor(lastTagW / 2) + lastTagW;
  const houseDx = lastTagEnd + m.houseGap;
  const width = m.worldMarginLeft + houseDx + houseSize.w + m.worldMarginRight;
  const scrolls = width > GAME_VIEW_W;
  const worldLeft = scrolls ? 0 : Math.floor((GAME_VIEW_W - width) / 2);
  const startX = worldLeft + m.worldMarginLeft;

  const groundY: number[] = [];
  const points: Point[] = [];
  const ghostRest: Rect[] = [];
  const rings: Rect[] = [];
  for (let p = 0; p <= count; p++) {
    const ground = m.startGroundY - riseAt(p);
    const point = Object.freeze({ x: startX + p * m.spacing, y: ground - m.ghostHover });
    const frame = candleGhostFrame(point);
    groundY.push(ground);
    points.push(point);
    ghostRest.push(Object.freeze(frame));
    rings.push(Object.freeze(ringAt(frame)));
  }

  const lanterns: Rect[] = [];
  const lanternGlass: Rect[] = [];
  const lanternTags: Rect[] = [];
  for (let i = 1; i <= count; i++) {
    const ground = groundY[i] ?? m.startGroundY;
    const cx = startX + i * m.spacing + m.lanternDx;
    const body: Rect = { x: cx - lantern.postX, y: ground - lantern.h, w: lantern.w, h: lantern.h };
    lanterns.push(Object.freeze(body));
    lanternGlass.push(
      Object.freeze({ x: body.x + lantern.glass.x, y: body.y + lantern.glass.y, w: lantern.glass.w, h: lantern.glass.h }),
    );
    const tagW = widestTagWidth(i);
    lanternTags.push(Object.freeze({ x: cx - Math.floor(tagW / 2), y: body.y + m.tagDy, w: tagW, h: tag.h }));
  }

  const lastGround = groundY[count] ?? m.startGroundY;
  const house: Rect = Object.freeze({
    x: startX + houseDx,
    y: lastGround - m.houseHill - houseSize.h,
    w: houseSize.w,
    h: houseSize.h,
  });

  return Object.freeze({
    count,
    startStop: points[0] ?? Object.freeze({ x: startX, y: m.startGroundY - m.ghostHover }),
    stops: Object.freeze(points.slice(1)),
    groundY: Object.freeze(groundY),
    lanterns: Object.freeze(lanterns),
    lanternGlass: Object.freeze(lanternGlass),
    lanternTags: Object.freeze(lanternTags),
    ghostRest: Object.freeze(ghostRest),
    rings: Object.freeze(rings),
    house,
    worldLeft,
    worldRight: worldLeft + width,
    scrolls,
  });
}

/** The ghost's rest point at Stop `stop` (rounded down and clamped to 0..count). */
function stopPoint(layout: CandlePathLayout, stop: number): Point {
  const p = Number.isFinite(stop) ? Math.min(layout.count, Math.max(0, Math.floor(stop))) : 0;
  return p === 0 ? layout.startStop : (layout.stops[p - 1] ?? layout.startStop);
}

/**
 * The whole-pixel View_Offset for the ghost resting at Stop `stop`. 0 when the
 * world fits the view. Otherwise the resting ghost sits at `cameraAnchorX` on
 * screen, clamped so the 320 px view never leaves the World_Bounds (it never
 * shows past the start or the house). That keeps the resting ghost, the ring
 * over its head and the next lantern with its tag in view below the last Stop, and the
 * ghost, the last lantern and the whole house in view at the last Stop.
 */
export function candleCameraOffset(layout: CandlePathLayout, stop: number): number {
  if (!layout.scrolls) return 0;
  const target = stopPoint(layout, stop).x - CANDLE_PATH_METRICS.cameraAnchorX;
  return Math.min(layout.worldRight - GAME_VIEW_W, Math.max(layout.worldLeft, target));
}

// ---------------------------------------------------------------------------
// Float path and flight band
// ---------------------------------------------------------------------------

/**
 * The ghost's drawn point (bottom-centre of its frame) during a Float from
 * `from` (its drawn point when the Float began) to `to` (the next Stop):
 * `from` at clock 0 (or a non-positive or NaN clock), `to` from `FLOAT_MS` on,
 * and in between a shallow whole-pixel arc. x eases along (smoothstep, kept
 * inside the span), so it never moves backwards as the clock runs. y follows
 * the eased line lifted by up to `floatArc` at mid-time, but never higher than
 * `floatArc` over the target, so a chain of Floats re-aimed in mid-air never
 * climbs past `floatArc` over the highest Stop.
 */
export function floatPath(floatClockMs: number, from: Point, to: Point): Point {
  const fx = Math.round(from.x);
  const fy = Math.round(from.y);
  const tx = Math.round(to.x);
  const ty = Math.round(to.y);
  if (!(floatClockMs > 0)) return { x: fx, y: fy };
  if (floatClockMs >= FLOAT_MS) return { x: tx, y: ty };
  const t = floatClockMs / FLOAT_MS;
  const eased = t * t * (3 - 2 * t);
  const x = Math.min(Math.max(fx, tx), Math.max(Math.min(fx, tx), Math.round(fx + (tx - fx) * eased)));
  const lift = CANDLE_PATH_METRICS.floatArc * 4 * t * (1 - t);
  const ceiling = Math.min(fy, ty - CANDLE_PATH_METRICS.floatArc);
  const y = Math.max(ceiling, Math.round(fy + (ty - fy) * eased - lift));
  return { x, y };
}

/**
 * The screen band the ghost, its candle flame and its Glow_Ring can fill at
 * any View_Offset: resting at a Stop or floating (re-aims included, at most
 * `floatArc` over the highest Stop) with the ring over its head, or flying its
 * Happy_Loop over the last Stop (at most `2 * happyLoopRadius` up; the
 * finale hides the ring). It spans the whole view width, since the ghost can
 * be anywhere on screen while the view scrolls. It stays below the moon and
 * the branch and above the foreground framing.
 */
export function candleFlightBand(layout: CandlePathLayout): Rect {
  const m = CANDLE_PATH_METRICS;
  const ys = [layout.startStop.y, ...layout.stops.map((p) => p.y)];
  const frameTop = Math.min(...ys) - HD_GHOST_SIZE;
  const withRing = frameTop + Math.min(0, RING_IN_FRAME.y, FLAME_IN_FRAME.y) - m.floatArc;
  const inLoop = frameTop + Math.min(0, FLAME_IN_FRAME.y) - 2 * m.happyLoopRadius;
  const top = Math.min(withRing, inLoop);
  const below = Math.max(HD_GHOST_SIZE, FLAME_IN_FRAME.y + FLAME_IN_FRAME.h, RING_IN_FRAME.y + RING_IN_FRAME.h);
  const bottom = Math.max(...ys) - HD_GHOST_SIZE + below;
  return { x: 0, y: top, w: GAME_VIEW_W, h: bottom - top };
}

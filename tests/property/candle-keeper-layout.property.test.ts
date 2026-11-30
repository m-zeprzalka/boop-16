// Path-helper properties of CANDLE KEEPER (`skeleton/src/art/candle-layout.ts`): the rising path,
// the camera and the screen framing, the float path and the lantern tags. Never imports Phaser.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  CANDLE_PATH_METRICS,
  FLOAT_MS,
  RING_CENTRE_IN_FRAME,
  RING_IN_FRAME,
  candleCameraOffset,
  candleFlightBand,
  candleGhostFrame,
  candlePathLayout,
  floatPath,
  ringSegmentPositions,
} from '../../skeleton/src/art/candle-layout';
import { CANDLE_KEEPER_METRICS, CANDLE_KEEPER_TILES } from '../../skeleton/src/art/candle-keeper-tiles';
import { HD_GHOST, HD_GHOST_SIZE, WICK_ANCHOR, type HdGhostCandleAnim } from '../../skeleton/src/art/ghost';
import type { Sprite } from '../../skeleton/src/console/art/sprites';
import type { CandlePathLayout, Point } from '../../skeleton/src/art/candle-layout';
import {
  EDGE_FRAMING,
  GAME_VIEW_H,
  GAME_VIEW_W,
  PROGRESS_HUD,
  maxViewOffset,
  moonDisc,
  moonHaloRect,
  moonRect,
} from '../../skeleton/src/art/scene-layout';
import type { Disc } from '../../skeleton/src/art/scene-layout';
import type { Rect } from '../../skeleton/src/console/art/layout';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Half-open rects: touching edges do not overlap. */
function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** True when the rect `[x, x + w) x [y, y + h)` and the open disc share any point. */
function overlapsDisc(r: Rect, d: Disc): boolean {
  const nx = Math.min(Math.max(d.cx, r.x), r.x + r.w);
  const ny = Math.min(Math.max(d.cy, r.y), r.y + r.h);
  return (nx - d.cx) ** 2 + (ny - d.cy) ** 2 < d.r * d.r;
}

function shift(r: Rect, dx: number): Rect {
  return { x: r.x + dx, y: r.y, w: r.w, h: r.h };
}

function isWhole(r: Rect): boolean {
  return [r.x, r.y, r.w, r.h].every(Number.isInteger);
}

function isWholePoint(p: Point): boolean {
  return Number.isInteger(p.x) && Number.isInteger(p.y);
}

/** The world rect lies fully inside the 320x240 view at this View_Offset. */
function inView(r: Rect, offset: number): boolean {
  return r.x - offset >= 0 && r.x + r.w - offset <= GAME_VIEW_W && r.y >= 0 && r.y + r.h <= GAME_VIEW_H;
}

/** Every rect of a layout, named. */
function allRects(layout: CandlePathLayout): Array<[string, Rect]> {
  return [
    ...layout.lanterns.map((r, i): [string, Rect] => [`lantern ${i + 1}`, r]),
    ...layout.lanternGlass.map((r, i): [string, Rect] => [`glass ${i + 1}`, r]),
    ...layout.lanternTags.map((r, i): [string, Rect] => [`tag ${i + 1}`, r]),
    ...layout.ghostRest.map((r, p): [string, Rect] => [`ghost at ${p}`, r]),
    ...layout.rings.map((r, p): [string, Rect] => [`ring at ${p}`, r]),
    ['house', layout.house],
  ];
}

/** The Glow_Ring's box for a ghost frame, at the same offset as at rest (it rides with the frame). */
function glowFor(layout: CandlePathLayout, frame: Rect): Rect {
  const rest = layout.ghostRest[0]!;
  const ring = layout.rings[0]!;
  return { x: frame.x + ring.x - rest.x, y: frame.y + ring.y - rest.y, w: ring.w, h: ring.h };
}

const countArb = fc.integer({ min: 1, max: 100 });

/** Every camera target of the layout: one View_Offset per Stop 0..count. */
function cameraTargets(layout: CandlePathLayout): number[] {
  return Array.from({ length: layout.count + 1 }, (_, p) => candleCameraOffset(layout, p));
}

/** A lantern count and a View_Offset the scene can show for it: a camera target or any in-between scroll step. */
const viewArb = countArb.chain((count) => {
  const layout = candlePathLayout(count);
  return fc.record({
    count: fc.constant(count),
    offset: fc.oneof(fc.integer({ min: 0, max: maxViewOffset(layout) }), fc.constantFrom(...cameraTargets(layout))),
  });
});

/**
 * One run's hold timings: hold `k` lights lantern `k + 1`; `gap` is the Float_Clock of the running
 * Float when hold `k` arrives (0 means two holds in one update; ignored for the first hold), and
 * `samples` are Float_Clock values at which the scene draws Float `k`.
 */
const runArb = countArb.chain((count) =>
  fc.record({
    count: fc.constant(count),
    holds: fc.array(
      fc.record({
        gap: fc.integer({ min: 0, max: 2 * FLOAT_MS }),
        samples: fc.array(fc.integer({ min: 0, max: 2 * FLOAT_MS }), { maxLength: 6 }),
      }),
      { minLength: 1, maxLength: count },
    ),
  }),
);

interface FloatSegment {
  readonly from: Point;
  readonly to: Point;
  /** The drawn points of this Float at its non-decreasing sample clocks, in order. */
  readonly drawn: readonly Point[];
}

/**
 * Plays the Floats of a run as the scene does: each hold starts a Float from the ghost's current
 * drawn point (a re-aim when the previous Float is still running) to the Stop of the lit lantern.
 */
function playRun(layout: CandlePathLayout, holds: ReadonlyArray<{ gap: number; samples: readonly number[] }>): FloatSegment[] {
  const segments: FloatSegment[] = [];
  let from: Point = layout.startStop;
  holds.forEach((hold, k) => {
    const to = layout.stops[k]!;
    const end = k + 1 < holds.length ? holds[k + 1]!.gap : Infinity;
    const clocks = [0, ...hold.samples, FLOAT_MS, 2 * FLOAT_MS].filter((c) => c <= end);
    if (Number.isFinite(end)) clocks.push(end);
    clocks.sort((a, b) => a - b);
    segments.push({ from, to, drawn: clocks.map((c) => floatPath(c, from, to)) });
    from = Number.isFinite(end) ? floatPath(end, from, to) : to;
  });
  return segments;
}

// ---------------------------------------------------------------------------
// Property 13
// ---------------------------------------------------------------------------

// Feature: candle-keeper, Property 13: Path layout is whole-pixel and a pure function of the count
// **Validates: Requirements 2.6, 7.1**
describe('Property 13: Path layout is whole-pixel and a pure function of the count', () => {
  it('gives whole-pixel positions for every element, inside the World_Bounds, the same for the same count', () => {
    fc.assert(
      fc.property(countArb, (count) => {
        const layout = candlePathLayout(count);
        expect(candlePathLayout(count)).toEqual(layout);
        expect(layout.count).toBe(count);
        expect(layout.stops).toHaveLength(count);
        expect(layout.lanterns).toHaveLength(count);
        expect(layout.lanternGlass).toHaveLength(count);
        expect(layout.lanternTags).toHaveLength(count);
        expect(layout.ghostRest).toHaveLength(count + 1);
        expect(layout.rings).toHaveLength(count + 1);
        expect(layout.groundY).toHaveLength(count + 1);

        const points = [layout.startStop, ...layout.stops];
        expect(points.filter((p) => !isWholePoint(p))).toEqual([]);
        expect(layout.groundY.filter((y) => !Number.isInteger(y))).toEqual([]);
        expect(allRects(layout).filter(([, r]) => !isWhole(r)).map(([n]) => n)).toEqual([]);
        expect(Number.isInteger(layout.worldLeft) && Number.isInteger(layout.worldRight)).toBe(true);

        // Every element lies inside the World_Bounds; the house stands right of the last lantern.
        const outside = allRects(layout).filter(([, r]) => r.x < layout.worldLeft || r.x + r.w > layout.worldRight);
        expect(outside.map(([n]) => n)).toEqual([]);
        const last = layout.lanterns[count - 1]!;
        expect(layout.house.x).toBeGreaterThanOrEqual(last.x + last.w);

        // Stops run left to right and the path rises (never falls) toward the house.
        for (let p = 1; p < points.length; p++) {
          expect(points[p]!.x).toBeGreaterThan(points[p - 1]!.x);
          expect(points[p]!.y).toBeLessThanOrEqual(points[p - 1]!.y);
        }
        // The resting ghost's frame sits on its Stop's rest point.
        points.forEach((p, i) => expect(layout.ghostRest[i]).toEqual(candleGhostFrame(p)));
      }),
      { numRuns: 100 },
    );
  });

  it("fixes each Stop's height by its index alone, whatever the lantern count", () => {
    fc.assert(
      fc.property(countArb, countArb, (a, b) => {
        const la = candlePathLayout(a);
        const lb = candlePathLayout(b);
        const shared = Math.min(a, b);
        expect(la.startStop.y).toBe(lb.startStop.y);
        for (let p = 0; p <= shared; p++) expect(la.groundY[p], `ground at ${p}`).toBe(lb.groundY[p]);
        for (let i = 0; i < shared; i++) {
          expect(la.stops[i]!.y, `stop ${i + 1}`).toBe(lb.stops[i]!.y);
          expect(la.stops[i]!.x - la.startStop.x).toBe(lb.stops[i]!.x - lb.startStop.x);
          expect(la.lanternTags[i]!.y - la.lanterns[i]!.y).toBe(lb.lanternTags[i]!.y - lb.lanterns[i]!.y);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('reads the count only after rounding and clamping it to 1..100', () => {
    fc.assert(
      fc.property(fc.double(), (raw) => {
        const layout = candlePathLayout(raw);
        const expected = Number.isFinite(raw) ? Math.min(100, Math.max(1, Math.round(raw))) : 1;
        expect(layout.count).toBe(expected);
        expect(layout).toEqual(candlePathLayout(expected));
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 14
// ---------------------------------------------------------------------------

// Feature: candle-keeper, Property 14: Camera offset keeps the view in bounds and frames the path
// **Validates: Requirements 7.2, 7.3, 7.4, 7.5**
describe('Property 14: Camera offset keeps the view in bounds and frames the path', () => {
  it('keeps the view in the World_Bounds and frames the ghost, the ring, the next lantern and tag at every Stop', () => {
    fc.assert(
      fc.property(countArb, (count) => {
        const layout = candlePathLayout(count);
        const worldW = layout.worldRight - layout.worldLeft;
        const failures: string[] = [];
        if (worldW <= GAME_VIEW_W) {
          // Fits: not scrolling, centred in the view.
          expect(layout.scrolls).toBe(false);
          expect(layout.worldLeft).toBeGreaterThanOrEqual(0);
          expect(layout.worldRight).toBeLessThanOrEqual(GAME_VIEW_W);
          expect(Math.abs(layout.worldLeft - (GAME_VIEW_W - layout.worldRight))).toBeLessThanOrEqual(1);
        } else {
          expect(layout.scrolls).toBe(true);
        }
        for (let stop = 0; stop <= count; stop++) {
          const offset = candleCameraOffset(layout, stop);
          if (!Number.isInteger(offset)) failures.push(`stop ${stop}: offset ${offset} not whole`);
          if (!layout.scrolls && offset !== 0) failures.push(`stop ${stop}: offset ${offset} in a centred world`);
          if (layout.scrolls && (offset < layout.worldLeft || offset + GAME_VIEW_W > layout.worldRight)) {
            failures.push(`stop ${stop}: view ${offset}..${offset + GAME_VIEW_W} leaves the World_Bounds`);
          }
          const shown: Array<[string, Rect]> = [
            ['ghost', layout.ghostRest[stop]!],
            ['ring', layout.rings[stop]!],
          ];
          if (stop < count) {
            // Lantern stop + 1 sits at array index stop.
            shown.push(['next lantern', layout.lanterns[stop]!], ['next tag', layout.lanternTags[stop]!]);
          } else {
            shown.push(['last lantern', layout.lanterns[count - 1]!], ['house', layout.house]);
          }
          for (const [name, r] of shown) {
            if (!inView(r, offset)) failures.push(`stop ${stop}: ${name} outside the view at offset ${offset}`);
          }
        }
        expect(failures, `count ${count}`).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });

  it('keeps the edge framing, the moon and the HUD clear of the lanterns, tags, house and float path at every offset', () => {
    fc.assert(
      fc.property(viewArb, ({ count, offset }) => {
        const layout = candlePathLayout(count);
        const disc = moonDisc(layout, offset);
        const moon = moonRect(layout, offset);
        const band = candleFlightBand(layout);
        const world: Array<[string, Rect]> = [
          ...layout.lanterns.map((r, i): [string, Rect] => [`lantern ${i + 1}`, r]),
          ...layout.lanternTags.map((r, i): [string, Rect] => [`tag ${i + 1}`, r]),
          ['house', layout.house],
        ];
        const path = world.map(([name, r]: [string, Rect]): [string, Rect] => [name, shift(r, -offset)]);
        const failures: string[] = [];

        if (disc.cx - disc.r < moon.x || disc.cx + disc.r > moon.x + moon.w) failures.push('disc outside the moon rect');
        if (overlaps(moon, PROGRESS_HUD.bounds)) failures.push('moon vs HUD');
        if (overlaps(moonHaloRect(layout, offset), PROGRESS_HUD.bounds)) failures.push('halo vs HUD');
        if (overlapsDisc(band, disc)) failures.push('moon vs float path');
        if (overlaps(band, PROGRESS_HUD.bounds)) failures.push('float path vs HUD');
        for (const [element, r] of path) {
          if (overlapsDisc(r, disc)) failures.push(`moon vs ${element}`);
          if (overlaps(r, PROGRESS_HUD.bounds)) failures.push(`HUD vs ${element}`);
        }

        for (const [name, rect] of Object.entries(EDGE_FRAMING)) {
          const fits = rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= GAME_VIEW_W && rect.y + rect.h <= GAME_VIEW_H;
          if (!fits) failures.push(`${name} outside the view`);
          if (overlapsDisc(rect, disc)) failures.push(`${name} vs moon`);
          if (overlaps(rect, PROGRESS_HUD.bounds)) failures.push(`${name} vs HUD`);
          if (overlaps(rect, band)) failures.push(`${name} vs float path`);
          for (const [element, r] of path) {
            if (overlaps(rect, r)) failures.push(`${name} vs ${element}`);
          }
        }
        expect(failures, `count ${count}, offset ${offset}`).toEqual([]);
      }),
      { numRuns: 300 },
    );
  });

  it('keeps every drawn Float, with its candle light, inside the flight band', () => {
    fc.assert(
      fc.property(runArb, ({ count, holds }) => {
        const layout = candlePathLayout(count);
        const band = candleFlightBand(layout);
        const resting = [layout.startStop, ...layout.stops];
        const drawn = [...resting, ...playRun(layout, holds).flatMap((s) => s.drawn)];
        const failures: string[] = [];
        for (const point of drawn) {
          const frame = candleGhostFrame(point);
          const glow = glowFor(layout, frame);
          const top = Math.min(frame.y, glow.y);
          const bottom = Math.max(frame.y + frame.h, glow.y + glow.h);
          if (top < band.y || bottom > band.y + band.h) failures.push(`(${point.x}, ${point.y}) rows ${top}..${bottom}`);
        }
        expect(failures, `count ${count}, band ${band.y}..${band.y + band.h}`).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 15
// ---------------------------------------------------------------------------

// Feature: candle-keeper, Property 15: Float path advances monotonically
// **Validates: Requirements 4.6, 4.10**
describe('Property 15: Float path advances monotonically', () => {
  it('never moves the drawn ghost left over a whole run of holds and re-aims, in whole pixels', () => {
    fc.assert(
      fc.property(runArb, ({ count, holds }) => {
        const layout = candlePathLayout(count);
        const segments = playRun(layout, holds);
        let prevX = layout.startStop.x;
        segments.forEach((segment, k) => {
          // Each Float heads for the Stop of the lantern its hold lit.
          expect(segment.to).toEqual(layout.stops[k]);
          expect(floatPath(0, segment.from, segment.to)).toEqual(segment.from);
          expect(floatPath(FLOAT_MS, segment.from, segment.to)).toEqual(segment.to);
          expect(floatPath(FLOAT_MS + 1, segment.from, segment.to)).toEqual(segment.to);
          for (const p of segment.drawn) {
            expect(isWholePoint(p), `(${p.x}, ${p.y})`).toBe(true);
            expect(p.x, `float ${k + 1}`).toBeGreaterThanOrEqual(prevX);
            prevX = p.x;
          }
        });
        // The last Float ends at the Stop of the last lit lantern.
        const last = segments[segments.length - 1]!;
        expect(floatPath(10 * FLOAT_MS, last.from, last.to)).toEqual(layout.stops[holds.length - 1]);
      }),
      { numRuns: 100 },
    );
  });

  it('for any rightward Float and non-decreasing clocks: whole px, x non-decreasing, from at 0, to from FLOAT_MS on', () => {
    const coord = fc.integer({ min: -400, max: 8000 });
    const floatArb = fc
      .record({
        fromX: coord,
        fromY: fc.integer({ min: 0, max: GAME_VIEW_H }),
        dx: fc.integer({ min: 0, max: 2 * CANDLE_PATH_METRICS.spacing }),
        toY: fc.integer({ min: 0, max: GAME_VIEW_H }),
        clocks: fc.array(fc.integer({ min: -100, max: 2 * FLOAT_MS }), { minLength: 1, maxLength: 20 }),
      })
      .map(({ fromX, fromY, dx, toY, clocks }) => ({
        from: { x: fromX, y: fromY },
        to: { x: fromX + dx, y: toY },
        clocks: [...clocks].sort((a, b) => a - b),
      }));
    fc.assert(
      fc.property(floatArb, ({ from, to, clocks }) => {
        expect(floatPath(0, from, to)).toEqual(from);
        expect(floatPath(Number.NaN, from, to)).toEqual(from);
        expect(floatPath(FLOAT_MS, from, to)).toEqual(to);
        let prevX = from.x;
        for (const c of clocks) {
          const p = floatPath(c, from, to);
          expect(isWholePoint(p)).toBe(true);
          expect(p.x).toBeGreaterThanOrEqual(prevX);
          expect(p.x).toBeLessThanOrEqual(to.x);
          if (c <= 0) expect(p).toEqual(from);
          if (c >= FLOAT_MS) expect(p).toEqual(to);
          prevX = p.x;
        }
      }),
      { numRuns: 200 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 16
// ---------------------------------------------------------------------------

// Feature: candle-keeper, Property 16: Lantern tags never overlap other elements
// **Validates: Requirements 8.5**
describe('Property 16: Lantern tags never overlap other elements', () => {
  it('no tag overlaps another tag, a resting ghost, a ring, a lantern glass, the house or the HUD', () => {
    fc.assert(
      fc.property(viewArb, ({ count, offset }) => {
        const layout = candlePathLayout(count);
        const failures: string[] = [];
        const others: Array<[string, Rect]> = [
          ...layout.ghostRest.map((r, p): [string, Rect] => [`ghost at ${p}`, r]),
          ...layout.rings.map((r, p): [string, Rect] => [`ring at ${p}`, r]),
          ...layout.lanternGlass.map((r, i): [string, Rect] => [`glass ${i + 1}`, r]),
          ['house', layout.house],
        ];
        layout.lanternTags.forEach((tag, i) => {
          for (let j = i + 1; j < layout.lanternTags.length; j++) {
            if (overlaps(tag, layout.lanternTags[j]!)) failures.push(`tag ${i + 1} vs tag ${j + 1}`);
          }
          for (const [name, r] of others) {
            if (overlaps(tag, r)) failures.push(`tag ${i + 1} vs ${name}`);
          }
          // The progress display is screen-fixed: check the tag where the view draws it.
          if (overlaps(shift(tag, -offset), PROGRESS_HUD.bounds)) failures.push(`tag ${i + 1} vs HUD at offset ${offset}`);
        });
        expect(failures, `count ${count}`).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 23
// ---------------------------------------------------------------------------

/** Opaque pixels of a sprite drawn with its top-left at (x0, y0), as "x,y" keys. */
function cellsOf(sprite: Sprite, x0: number, y0: number): string[] {
  const cells: string[] = [];
  sprite.rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && ch !== ' ' && cells.push(`${x0 + x},${y0 + y}`)));
  return cells;
}

// Feature: candle-keeper, Property 23: The Glow_Ring floats over the ghost's head, clear of the ghost and the flame
// **Validates: Requirements 22.1, 22.2, 22.3**
describe("Property 23: The Glow_Ring floats over the ghost's head, clear of the ghost and the flame", () => {
  const candleAnims: readonly HdGhostCandleAnim[] = ['carry', 'lift', 'shield'];
  /** Every ghost pixel and every flame pixel (any size, any sway frame) of every candle frame, in frame px. */
  const occupied = new Set<string>(
    candleAnims.flatMap((anim) =>
      HD_GHOST[anim].flatMap((frame, i) => {
        const wick = WICK_ANCHOR[anim][i]!;
        const flames = CANDLE_KEEPER_TILES.candleFlames.flat().flatMap((flame) =>
          cellsOf(flame, wick.x - Math.floor((flame.rows[0]?.length ?? 0) / 2), wick.y - (flame.rows.length - 1)),
        );
        return [...cellsOf(frame, 0, 0), ...flames];
      }),
    ),
  );
  const beads = ringSegmentPositions(RING_CENTRE_IN_FRAME).flatMap((p) => cellsOf(CANDLE_KEEPER_TILES.ringSegmentLit, p.x, p.y));

  it('keeps a px of sky between every bead and the ghost or its flame, in every candle pose', () => {
    const touching = beads.filter((cell) => {
      const [x, y] = cell.split(',').map(Number) as [number, number];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (occupied.has(`${x + dx},${y + dy}`)) return true;
      return false;
    });
    expect(touching).toEqual([]);
  });

  it('holds its little flame core in the middle, clear of every bead', () => {
    const { w, h } = CANDLE_KEEPER_METRICS.ringCore;
    const x0 = RING_CENTRE_IN_FRAME.x - Math.floor(w / 2);
    const y0 = RING_CENTRE_IN_FRAME.y - Math.floor(h / 2);
    const beadCells = new Set(beads);
    for (const core of [CANDLE_KEEPER_TILES.ringCoreLit, CANDLE_KEEPER_TILES.ringCoreUnlit, CANDLE_KEEPER_TILES.ringCoreUnlitHc]) {
      expect([core.rows[0]!.length, core.rows.length]).toEqual([w, h]);
      for (const cell of cellsOf(core, x0, y0)) {
        expect(beadCells.has(cell), cell).toBe(false);
        expect(occupied.has(cell), cell).toBe(false);
      }
    }
  });

  it('sits wholly above the ghost frame, centred over the ghost, at every Stop and on every drawn Float', () => {
    expect(RING_IN_FRAME.y + RING_IN_FRAME.h).toBeLessThanOrEqual(0);
    expect(Math.abs(RING_IN_FRAME.x + RING_IN_FRAME.w / 2 - HD_GHOST_SIZE / 2)).toBeLessThanOrEqual(1);
    fc.assert(
      fc.property(runArb, ({ count, holds }) => {
        const layout = candlePathLayout(count);
        layout.ghostRest.forEach((ghost, p) => {
          const ring = layout.rings[p]!;
          expect(ring.y + ring.h, `stop ${p}`).toBeLessThanOrEqual(ghost.y);
          expect(ring.x - ghost.x).toBe(RING_IN_FRAME.x);
        });
        // On a Float the ring rides with the ghost's frame, so it stays over the head there too.
        for (const segment of playRun(layout, holds)) {
          for (const point of segment.drawn) {
            const frame = candleGhostFrame(point);
            expect(frame.y + RING_IN_FRAME.y + RING_IN_FRAME.h).toBeLessThanOrEqual(frame.y);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});

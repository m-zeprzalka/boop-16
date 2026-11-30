// Feature: ghost-hop, Property 19: The edge framing and the clouds never cover the moon, the HUD, the row or the hop path
// **Validates: Requirements 2.1, 20.1**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  EDGE_FRAMING,
  GAME_VIEW_H,
  GAME_VIEW_W,
  PROGRESS_HUD,
  SKY_DEPTH,
  cameraOffset,
  ghostFlightBand,
  maxViewOffset,
  moonDisc,
  moonHaloRect,
  moonRect,
  rowLayout,
} from '../../skeleton/src/art/scene-layout';
import type { Disc, RowLayout } from '../../skeleton/src/art/scene-layout';
import type { Rect } from '../../skeleton/src/console/art/layout';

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

/** Every row element on screen at View_Offset `offset`: the stump, the steps, the reveal clouds and resting ghosts. */
function rowOnScreen(layout: RowLayout, offset: number): Array<[string, Rect]> {
  const world: Array<[string, Rect]> = [
    ['start stump', layout.start],
    ...layout.steps.map((r, i): [string, Rect] => [`step ${i + 1}`, r]),
    ...layout.reveals.map((r, i): [string, Rect] => [`reveal cloud ${i + 1}`, r]),
    ...layout.ghostRest.map((r, p): [string, Rect] => [`ghost at ${p}`, r]),
  ];
  return world.map(([name, r]) => [name, shift(r, -offset)]);
}

const FRAMING: ReadonlyArray<[string, Rect]> = Object.entries(EDGE_FRAMING);

/** A row length 1..100 and a View_Offset the camera can show for it: a camera target or any in-between scroll step. */
const caseArb = fc.integer({ min: 1, max: 100 }).chain((count) => {
  const layout = rowLayout(count);
  const targets = layout.ghostRest.map((_, p) => cameraOffset(layout, p));
  return fc.record({
    count: fc.constant(count),
    offset: fc.oneof(fc.integer({ min: 0, max: maxViewOffset(layout) }), fc.constantFrom(...targets)),
  });
});

describe('Property 19: edge framing and clouds keep clear of the moon', () => {
  it('no framing rect meets the moon disc, the HUD, a row element or the hop path, at any row length and offset', () => {
    fc.assert(
      fc.property(caseArb, ({ count, offset }) => {
        const layout = rowLayout(count);
        const disc = moonDisc(layout, offset);
        const moon = moonRect(layout, offset);
        const flight = ghostFlightBand(layout);
        const row = rowOnScreen(layout, offset);
        const failures: string[] = [];

        // The moon's disc stays inside its drawn rect, and the moon and its halo stay off the HUD.
        if (disc.cx - disc.r < moon.x || disc.cx + disc.r > moon.x + moon.w) failures.push('disc outside the moon rect');
        if (overlaps(moon, PROGRESS_HUD.bounds)) failures.push('moon vs HUD');
        if (overlaps(moonHaloRect(layout, offset), PROGRESS_HUD.bounds)) failures.push('halo vs HUD');
        if (overlapsDisc(flight, disc)) failures.push('moon vs hop path');

        for (const [name, rect] of FRAMING) {
          const inView = rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= GAME_VIEW_W && rect.y + rect.h <= GAME_VIEW_H;
          if (!inView) failures.push(`${name} outside the view`);
          if (overlapsDisc(rect, disc)) failures.push(`${name} vs moon disc`);
          if (overlaps(rect, PROGRESS_HUD.bounds)) failures.push(`${name} vs HUD`);
          if (overlaps(rect, flight)) failures.push(`${name} vs hop path`);
          for (const [element, r] of row) {
            if (overlaps(rect, r)) failures.push(`${name} vs ${element}`);
          }
        }
        expect(failures, `count ${count}, offset ${offset}`).toEqual([]);
      }),
      { numRuns: 300 },
    );
  });

  it('no cloud is drawn in front of the moon or its halo (the sun or its rays), and the moon never drifts right of its rest', () => {
    // The sun and the moon, with their rays and glow, are drawn over everything else in the sky.
    expect(SKY_DEPTH.clouds).toBeLessThan(SKY_DEPTH.halo);
    expect(SKY_DEPTH.halo).toBeLessThan(SKY_DEPTH.moon);
    fc.assert(
      fc.property(caseArb, ({ count, offset }) => {
        const layout = rowLayout(count);
        const rest = moonRect(layout, 0);
        const moon = moonRect(layout, offset);
        expect(Number.isInteger(moon.x)).toBe(true);
        expect(moon.x).toBeLessThanOrEqual(rest.x);
        // Drifting further along the row never brings the moon back toward the branch.
        expect(moonRect(layout, offset + 1).x).toBeLessThanOrEqual(moon.x);
      }),
      { numRuns: 200 },
    );
  });
});

// Feature: ghost-hop, Property 11: Camera offset keeps the view in bounds and frames the next stone
// **Validates: Requirements 2.4, 6.1, 6.2, 6.3, 6.4**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  GAME_VIEW_W,
  GRAVESTONE_VARIANTS,
  cameraOffset,
  gravestoneVariant,
  rowLayout,
  type RowLayout,
} from '../../skeleton/src/art/scene-layout';
import type { Rect } from '../../skeleton/src/console/art/layout';

const countArb = fc.integer({ min: 1, max: 100 });
const rowArb = countArb.chain((count) => fc.tuple(fc.constant(count), fc.integer({ min: 0, max: count })));

function allRects(layout: RowLayout): Rect[] {
  return [layout.startStone, ...layout.stones, ...layout.pumpkins, ...layout.reveals, ...layout.ghostRest];
}

function isWhole(r: Rect): boolean {
  return [r.x, r.y, r.w, r.h].every(Number.isInteger);
}

/** The rect lies fully inside the 320 px view at this offset. */
function inView(r: Rect, offset: number): boolean {
  return r.x - offset >= 0 && r.x + r.w - offset <= GAME_VIEW_W;
}

describe('Property 11: row layout and camera offset', () => {
  it('lays out a whole-pixel row as a pure function of the count', () => {
    fc.assert(
      fc.property(countArb, (count) => {
        const layout = rowLayout(count);
        expect(rowLayout(count)).toEqual(layout);
        expect(layout.count).toBe(count);
        expect(layout.stoneX).toHaveLength(count);
        expect(layout.ghostRest).toHaveLength(count + 1);
        const xs = [layout.startStoneX, ...layout.stoneX, ...layout.pumpkinX, ...layout.revealX];
        expect(xs.filter((x) => !Number.isInteger(x))).toEqual([]);
        expect(allRects(layout).filter((r) => !isWhole(r))).toEqual([]);
        expect(Number.isInteger(layout.worldLeft) && Number.isInteger(layout.worldRight)).toBe(true);
        // Every row element lies inside the World_Bounds.
        const outside = allRects(layout).filter((r) => r.x < layout.worldLeft || r.x + r.w > layout.worldRight);
        expect(outside).toEqual([]);
        const variants = Array.from({ length: count }, (_, k) => gravestoneVariant(k + 1));
        expect(variants).toEqual(Array.from({ length: count }, (_, k) => k % GRAVESTONE_VARIANTS));
      }),
      { numRuns: 100 },
    );
  });

  it('keeps the view inside the World_Bounds and frames the ghost and the next stone', () => {
    fc.assert(
      fc.property(rowArb, ([count, position]) => {
        const layout = rowLayout(count);
        const offset = cameraOffset(layout, position);
        expect(Number.isInteger(offset)).toBe(true);
        const worldW = layout.worldRight - layout.worldLeft;
        if (worldW <= GAME_VIEW_W) {
          // Fits: offset 0 and the row is centred in the view.
          expect(offset).toBe(0);
          expect(layout.scrolls).toBe(false);
          expect(layout.worldLeft).toBeGreaterThanOrEqual(0);
          expect(layout.worldRight).toBeLessThanOrEqual(GAME_VIEW_W);
          expect(Math.abs(layout.worldLeft - (GAME_VIEW_W - layout.worldRight))).toBeLessThanOrEqual(1);
        } else {
          expect(layout.scrolls).toBe(true);
          expect(offset).toBeGreaterThanOrEqual(layout.worldLeft);
          expect(offset + GAME_VIEW_W).toBeLessThanOrEqual(layout.worldRight);
        }
        expect(inView(layout.ghostRest[position]!, offset), `ghost at ${position}`).toBe(true);
        if (position < count) {
          const next = position; // gravestone position + 1 sits at array index position
          expect(inView(layout.stones[next]!, offset), 'next stone').toBe(true);
          expect(inView(layout.pumpkins[next]!, offset), 'next pumpkin').toBe(true);
          expect(inView(layout.reveals[next]!, offset), 'next reveal').toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});

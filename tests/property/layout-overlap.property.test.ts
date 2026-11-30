// Feature: retro-redesign, Property 3: No two interactive regions overlap
// **Validates: Requirements 6.3**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeLayout, type Viewport } from '../../skeleton/src/console/art/layout';
import {
  ANCHORS,
  anyViewportArb,
  describeViewport,
  interactiveRects,
  overlaps,
  slotCountArb,
} from '../helpers/layout-viewports';

describe('Property 3: interactive regions never overlap', () => {
  it('holds for every viewport and every cartridge count 1-12', () => {
    fc.assert(
      fc.property(anyViewportArb, slotCountArb, (vp: Viewport, count: number) => {
        const rects = interactiveRects(computeLayout(vp), count);
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const [nameA, a] = rects[i]!;
            const [nameB, b] = rects[j]!;
            const at = `${nameA} ${JSON.stringify(a)} vs ${nameB} ${JSON.stringify(b)} at ${describeViewport(vp)}`;
            expect(overlaps(a, b), at).toBe(false);
          }
        }
      }),
      { numRuns: 300, examples: ANCHORS.map((v): [Viewport, number] => [v, 12]) },
    );
  });
});

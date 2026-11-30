// Feature: retro-redesign, Property 2: Every region lies inside the art canvas and the TV is exactly 320x240
// **Validates: Requirements 5.3, 6.1**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeLayout, type Rect, type Viewport } from '../../skeleton/src/console/art/layout';
import { ANCHORS, anyViewportArb, describeViewport, slotCountArb } from '../helpers/layout-viewports';

describe('Property 2: regions inside the art canvas, TV 320x240', () => {
  it('holds for every viewport and every cartridge count 1-12', () => {
    fc.assert(
      fc.property(anyViewportArb, slotCountArb, (vp: Viewport, count: number) => {
        const layout = computeLayout(vp);
        const slots = layout.cartridgeSlots(count);
        expect(slots).toHaveLength(count);

        const rects: [string, Rect][] = [
          ...(Object.entries(layout.regions) as [string, Rect][]),
          ...slots.map((r, i): [string, Rect] => [`cartridge ${i}`, r]),
          ['dialog', layout.dialog],
          ['choice 0', layout.choiceButtons[0]],
          ['choice 1', layout.choiceButtons[1]],
          ['summary button', layout.summaryButton],
          ['summary row', layout.summaryRow],
        ];
        for (const [name, r] of rects) {
          const at = `${name} ${JSON.stringify(r)} in ${layout.artWidth}x${layout.artHeight} at ${describeViewport(vp)}`;
          expect(r.x >= 0 && r.y >= 0, at).toBe(true);
          expect(r.x + r.w <= layout.artWidth && r.y + r.h <= layout.artHeight, at).toBe(true);
        }

        expect(layout.regions.tvScreen.w).toBe(320);
        expect(layout.regions.tvScreen.h).toBe(240);
      }),
      { numRuns: 300, examples: ANCHORS.map((v): [Viewport, number] => [v, 12]) },
    );
  });
});

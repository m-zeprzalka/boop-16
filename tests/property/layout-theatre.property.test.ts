// Feature: console-shell, Property 21: The big-screen layout shows the whole TV larger, with usable keys
// **Validates: Requirements 21.1, 21.2, 21.3**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeLayout, type Rect, type Viewport } from '../../skeleton/src/console/art/layout';
import { ANCHORS, DPRS, anyViewportArb, describeViewport, minSideCss, overlaps } from '../helpers/layout-viewports';

const inside = (outer: Rect, r: Rect): boolean =>
  r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;

/** Windows of at least 1 CSS px per art px of the room layout: every phone and desktop. */
const supportedArb: fc.Arbitrary<Viewport> = fc.oneof(
  fc.record({ cssWidth: fc.integer({ min: 640, max: 3840 }), cssHeight: fc.integer({ min: 320, max: 640 }), dpr: fc.constantFrom(...DPRS) }),
  fc.record({ cssWidth: fc.integer({ min: 360, max: 1200 }), cssHeight: fc.integer({ min: 1201, max: 3840 }), dpr: fc.constantFrom(...DPRS) }),
);

describe('Property 21: big-screen layout', () => {
  it('keeps every region inside the art, the TV at 320x240 and the hidden regions empty', () => {
    fc.assert(
      fc.property(anyViewportArb, (vp) => {
        const layout = computeLayout(vp, { theatre: true });
        const at = describeViewport(vp);
        expect(layout.theatre, at).toBe(true);
        const art = layout.regions.art;
        for (const [name, r] of Object.entries(layout.regions)) expect(inside(art, r), `${name} at ${at}`).toBe(true);
        expect(layout.regions.tvScreen.w).toBe(320);
        expect(layout.regions.tvScreen.h).toBe(240);
        for (const name of ['bookcase', 'caption', 'window', 'slot', 'led'] as const) {
          expect(layout.regions[name].w * layout.regions[name].h, `${name} at ${at}`).toBe(0);
        }
        for (const r of layout.cartridgeSlots(12)) expect(r.w * r.h).toBe(0);
        const valid = Number.isFinite(vp.cssWidth) && vp.cssWidth > 0 && Number.isFinite(vp.cssHeight) && vp.cssHeight > 0;
        expect(layout.canvasCssWidth).toBeLessThanOrEqual(valid ? vp.cssWidth : 1280);
        expect(layout.canvasCssHeight).toBeLessThanOrEqual(valid ? vp.cssHeight : 720);
      }),
      { numRuns: 300, examples: ANCHORS.map((v): [Viewport] => [v]) },
    );
  });

  it('never overlaps its keys or the TV, and every key is >= 44 CSS on a supported window', () => {
    fc.assert(
      fc.property(supportedArb, (vp) => {
        const layout = computeLayout(vp, { theatre: true });
        const { tvCabinet, eject, hatch, bigScreen, consoleBody } = layout.regions;
        const keys: [string, Rect][] = [['eject', eject], ['hatch', hatch], ['big screen', bigScreen]];
        const at = describeViewport(vp);
        for (const [name, r] of keys) {
          expect(minSideCss(r, layout), `${name} at ${at}`).toBeGreaterThanOrEqual(44);
          expect(overlaps(r, tvCabinet), `${name} on the TV at ${at}`).toBe(false);
          expect(inside(consoleBody, r), `${name} in the strip at ${at}`).toBe(true);
        }
        for (let i = 0; i < keys.length; i++) {
          for (let j = i + 1; j < keys.length; j++) expect(overlaps(keys[i]![1], keys[j]![1]), at).toBe(false);
        }
        for (const r of [layout.choiceButtons[0], layout.choiceButtons[1], layout.summaryButton, layout.dialog]) {
          expect(inside(layout.regions.tvScreen, r), at).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('shows the TV at least as large as the whole-console layout does', () => {
    // Found by CI: the strip under the TV was kept by 0.0009 under the column's threshold and
    // left the TV 0.2 % smaller than the whole console; now the column is used there.
    const edge = { cssWidth: 818, cssHeight: 444, dpr: 2 };
    expect(computeLayout(edge, { theatre: true }).cssPerArt).toBeGreaterThanOrEqual(computeLayout(edge).cssPerArt);
    fc.assert(
      fc.property(supportedArb, (vp) => {
        const room = computeLayout(vp);
        const big = computeLayout(vp, { theatre: true });
        expect(big.cssPerArt, describeViewport(vp)).toBeGreaterThanOrEqual(room.cssPerArt - 1e-9);
      }),
      { numRuns: 300 },
    );
  });

  it('makes the game clearly bigger on a phone held sideways and on a desktop', () => {
    // A desktop keeps a small instruction strip under the TV, so its gain is a little smaller.
    for (const [vp, gain] of [
      [{ cssWidth: 844, cssHeight: 390, dpr: 3 }, 1.2],
      [{ cssWidth: 1280, cssHeight: 720, dpr: 1 }, 1.15],
      [{ cssWidth: 1920, cssHeight: 1080, dpr: 1 }, 1.15],
    ] as const) {
      const room = computeLayout(vp);
      const big = computeLayout(vp, { theatre: true });
      expect(big.cssPerArt / room.cssPerArt, describeViewport(vp)).toBeGreaterThan(gain);
    }
  });
});

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeLayout, type Rect, type Viewport } from '../../skeleton/src/console/art/layout';
import {
  BANNER_TEXT_MIN_CSS,
  MENU_NAME_MIN_CSS,
  MENU_TARGET_MIN_CSS,
  bannerFontScale,
  bannerRect,
  menuGrid,
  planControlChoice,
  planTvMenu,
} from '../../skeleton/src/console/art/tv-menu-layout';
import { EM } from '../../skeleton/src/console/art/font';
import { baseFontScale } from '../../skeleton/src/console/art/typography';
import { DPRS, overlaps } from '../helpers/layout-viewports';

const inside = (outer: Rect, r: Rect): boolean =>
  r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;
const whole = (r: Rect): boolean => [r.x, r.y, r.w, r.h].every(Number.isInteger);

/** Supported windows (at least 1 CSS px per art px), as in the layout target tests. */
const supportedViewportArb: fc.Arbitrary<Viewport> = fc.oneof(
  fc.integer({ min: 320, max: 2400 }).chain((h) =>
    fc.record({ cssWidth: fc.integer({ min: Math.max(640, h), max: 3840 }), cssHeight: fc.constant(h), dpr: fc.constantFrom(...DPRS) }),
  ),
  fc.integer({ min: 360, max: 2400 }).chain((w) =>
    fc.record({ cssWidth: fc.constant(w), cssHeight: fc.integer({ min: Math.max(640, w + 1), max: 3840 }), dpr: fc.constantFrom(...DPRS) }),
  ),
);

describe('the TV games menu', () => {
  // Feature: console-shell, Property 28: The games menu holds 1-12 big labelled cartridges inside the TV, apart, at least 44 CSS px, with names of at least 16 CSS px
  // **Validates: Requirements 30.2, 30.3**
  it('Property 28: one cell per game, inside the TV, apart from each other and the title, >= 44 CSS, names >= 16 CSS', () => {
    fc.assert(
      fc.property(supportedViewportArb, fc.integer({ min: 1, max: 12 }), fc.boolean(), (vp, count, theatre) => {
        const layout = computeLayout(vp, { cartridges: count, theatre });
        const tv = layout.regions.tvScreen;
        const plan = planTvMenu(tv, count, layout.cssPerArt);
        expect(plan.cells).toHaveLength(count);
        expect(plan.cols * plan.rows).toBeGreaterThanOrEqual(count);
        expect(inside(tv, plan.title)).toBe(true);
        expect(inside(tv, plan.logo)).toBe(true);
        expect(EM * plan.nameScale * layout.cssPerArt).toBeGreaterThanOrEqual(MENU_NAME_MIN_CSS);
        expect(plan.nameScale).toBe(baseFontScale(layout.cssPerArt));
        expect(plan.titleScale).toBeGreaterThanOrEqual(plan.nameScale);
        plan.cells.forEach((cell, i) => {
          expect(whole(cell)).toBe(true);
          expect(inside(tv, cell), `cell ${i}`).toBe(true);
          expect(overlaps(cell, plan.title), `cell ${i} and the title`).toBe(false);
          expect(Math.min(cell.w, cell.h) * layout.cssPerArt, `cell ${i}`).toBeGreaterThanOrEqual(MENU_TARGET_MIN_CSS);
          for (let j = i + 1; j < plan.cells.length; j++) expect(overlaps(cell, plan.cells[j]!), `${i}/${j}`).toBe(false);
        });
      }),
      { numRuns: 200 },
    );
  });

  it('uses one row up to three games, then 2x2, 3x2, 4x2, 3x3 and 4x3', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => menuGrid(n))).toEqual([
      { cols: 1, rows: 1 },
      { cols: 2, rows: 1 },
      { cols: 3, rows: 1 },
      { cols: 2, rows: 2 },
      { cols: 3, rows: 2 },
      { cols: 3, rows: 2 },
      { cols: 4, rows: 2 },
      { cols: 4, rows: 2 },
      { cols: 3, rows: 3 },
      { cols: 4, rows: 3 },
      { cols: 4, rows: 3 },
    ]);
    expect(menuGrid(0)).toEqual({ cols: 0, rows: 0 });
    expect(planTvMenu({ x: 0, y: 0, w: 320, h: 240 }, 0, 2).cells).toEqual([]);
  });
});

describe('"How do you want to play?"', () => {
  // Feature: console-shell, Property 29: The ways-to-play buttons are big, inside the TV and apart
  // **Validates: Requirements 31.2**
  it('Property 29: two or three buttons side by side, inside the TV, under the title, apart, >= 44 CSS', () => {
    fc.assert(
      fc.property(supportedViewportArb, fc.constantFrom(2, 3), fc.boolean(), (vp, count, theatre) => {
        const layout = computeLayout(vp, { theatre });
        const tv = layout.regions.tvScreen;
        const plan = planControlChoice(tv, count, layout.cssPerArt, 'How do you want to play?');
        expect(plan.buttons).toHaveLength(count);
        expect(EM * plan.hintScale * layout.cssPerArt).toBeGreaterThanOrEqual(MENU_NAME_MIN_CSS);
        plan.buttons.forEach((b, i) => {
          expect(whole(b)).toBe(true);
          expect(inside(tv, b)).toBe(true);
          expect(b.y).toBeGreaterThanOrEqual(plan.title.y + plan.title.h);
          expect(Math.min(b.w, b.h) * layout.cssPerArt).toBeGreaterThanOrEqual(80);
          for (let j = i + 1; j < plan.buttons.length; j++) expect(overlaps(b, plan.buttons[j]!)).toBe(false);
        });
      }),
      { numRuns: 200 },
    );
  });
});

describe('the tutorial banner', () => {
  // **Validates: Requirements 33.4**
  it('sits over the bottom of the TV (or its top, when the game asks), at most half of it, with text >= 20 CSS px', () => {
    fc.assert(
      fc.property(supportedViewportArb, fc.integer({ min: 0, max: 400 }), fc.constantFrom<'top' | 'bottom' | undefined>('top', 'bottom', undefined), (vp, contentH, at) => {
        const layout = computeLayout(vp, { theatre: true });
        const tv = layout.regions.tvScreen;
        const r = bannerRect(tv, contentH, at);
        expect(inside(tv, r)).toBe(true);
        expect(r.h).toBeLessThanOrEqual(tv.h / 2);
        if (at === 'top') expect(r.y).toBeLessThan(tv.y + 10);
        else expect(r.y + r.h).toBeGreaterThan(tv.y + tv.h - 10);
        expect(EM * bannerFontScale(layout.cssPerArt) * layout.cssPerArt).toBeGreaterThanOrEqual(BANNER_TEXT_MIN_CSS);
      }),
      { numRuns: 200 },
    );
  });
});

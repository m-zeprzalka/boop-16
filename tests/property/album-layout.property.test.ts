// Feature: sticker-album, Property 3: The album fits the TV: its buttons are at least 44 CSS px and apart, every place holds its sticker and its name
// **Validates: Requirements 4.1, 4.2, 4.4, 4.6**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeLayout, type Rect, type Viewport } from '../../skeleton/src/console/art/layout';
import { ALBUM_NAME_GAP, planAlbum } from '../../skeleton/src/console/art/album-layout';
import { measureText } from '../../skeleton/src/console/art/font';
import { TYPE_SCALE } from '../../skeleton/src/console/art/typography';
import { ANIMAL_IDS, STICKER_SIZE, animalNameKey } from '../../skeleton/src/art/stickers';
import { albumPageCount } from '../../skeleton/src/session/sticker-album';
import { t } from '../../skeleton/src/i18n/i18n';
import { DPRS, describeViewport, minSideCss, overlaps } from '../helpers/layout-viewports';

const inside = (outer: Rect, r: Rect): boolean =>
  r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;

/** The windows the console is used on (at least 1 CSS px per art px): every phone, tablet and desktop. */
const supportedArb: fc.Arbitrary<Viewport> = fc.oneof(
  fc.integer({ min: 320, max: 2160 }).chain((h) =>
    fc.record({ cssWidth: fc.integer({ min: Math.max(640, h), max: 3840 }), cssHeight: fc.constant(h), dpr: fc.constantFrom(...DPRS) }),
  ),
  fc.integer({ min: 360, max: 2159 }).chain((w) =>
    fc.record({ cssWidth: fc.constant(w), cssHeight: fc.integer({ min: Math.max(640, w + 1), max: 3840 }), dpr: fc.constantFrom(...DPRS) }),
  ),
);

const DEVICES: readonly Viewport[] = [
  { cssWidth: 1280, cssHeight: 720, dpr: 1 },
  { cssWidth: 1280, cssHeight: 630, dpr: 1 },
  { cssWidth: 1920, cssHeight: 1080, dpr: 1 },
  { cssWidth: 1024, cssHeight: 768, dpr: 2 },
  { cssWidth: 768, cssHeight: 1024, dpr: 2 },
  { cssWidth: 390, cssHeight: 844, dpr: 3 },
  { cssWidth: 844, cssHeight: 390, dpr: 3 },
];

describe('Property 3: the sticker album on the TV', () => {
  it('lies on the TV with big buttons apart and a place for each sticker and its whole name', () => {
    fc.assert(
      fc.property(supportedArb, fc.constantFrom('en' as const, 'pl' as const), (vp, lang) => {
        const layout = computeLayout(vp, { cartridges: 6 });
        const tv = layout.regions.tvScreen;
        const names = ANIMAL_IDS.map((id) => t(animalNameKey(id), lang));
        const plan = planAlbum(tv, layout.cssPerArt, names, t('album.close', lang));
        const at = `${describeViewport(vp)} ${lang}`;
        const buttons = [plan.previous, plan.next, plan.close];
        for (const r of [plan.title, plan.page, plan.pageLabel, ...buttons, ...plan.cells]) {
          expect(inside(tv, r), `${JSON.stringify(r)} at ${at}`).toBe(true);
        }
        for (const b of buttons) {
          expect(minSideCss(b, layout), at).toBeGreaterThanOrEqual(44);
          expect(overlaps(b, plan.page), at).toBe(false);
        }
        for (let i = 0; i < buttons.length; i++) {
          for (let j = i + 1; j < buttons.length; j++) expect(overlaps(buttons[i]!, buttons[j]!), at).toBe(false);
          expect(overlaps(buttons[i]!, plan.pageLabel), at).toBe(false);
        }
        // The Close button holds its word.
        expect(measureText(t('album.close', lang), TYPE_SCALE.heading.cut) * plan.nameScale).toBeLessThanOrEqual(plan.close.w - 8);
        // Four or more big stickers on a page, every place on the page and apart.
        expect(plan.stickerScale, at).toBe(2);
        expect(plan.perPage, at).toBeGreaterThanOrEqual(4);
        expect(plan.cells).toHaveLength(plan.perPage);
        expect(albumPageCount(plan.perPage)).toBe(Math.ceil(ANIMAL_IDS.length / plan.perPage));
        const widestName = Math.max(...names.map((n) => measureText(n, TYPE_SCALE[plan.nameRole].cut) * plan.nameScale));
        for (const [i, cell] of plan.cells.entries()) {
          expect(inside(plan.page, cell), at).toBe(true);
          expect(cell.w, at).toBeGreaterThanOrEqual(Math.max(STICKER_SIZE * plan.stickerScale, widestName));
          expect(cell.h, at).toBeGreaterThanOrEqual(STICKER_SIZE * plan.stickerScale + ALBUM_NAME_GAP + plan.nameH);
          for (const other of plan.cells.slice(i + 1)) expect(overlaps(cell, other), at).toBe(false);
        }
        // The names are at least 16 CSS px.
        expect(10 * plan.nameScale * layout.cssPerArt).toBeGreaterThanOrEqual(16);
      }),
      { numRuns: 300, examples: DEVICES.flatMap((v): Array<[Viewport, 'en' | 'pl']> => [[v, 'en'], [v, 'pl']]) },
    );
  });

  it('shows two rows of six on a desktop and fewer, still big, on a phone', () => {
    const desk = computeLayout({ cssWidth: 1280, cssHeight: 720, dpr: 1 }, { cartridges: 6 });
    const names = ANIMAL_IDS.map((id) => t(animalNameKey(id), 'en'));
    const deskPlan = planAlbum(desk.regions.tvScreen, desk.cssPerArt, names, 'Close');
    expect(deskPlan.perPage).toBeGreaterThanOrEqual(10);
    const phone = computeLayout({ cssWidth: 390, cssHeight: 844, dpr: 3 }, { cartridges: 6 });
    const phonePlan = planAlbum(phone.regions.tvScreen, phone.cssPerArt, names, 'Close');
    expect(phonePlan.perPage).toBeGreaterThanOrEqual(4);
    expect(phonePlan.stickerScale).toBe(2);
  });
});

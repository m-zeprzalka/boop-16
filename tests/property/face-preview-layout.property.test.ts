// The face preview beside the TV, never on the game (face-adapter Requirement 3).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeLayout, type Layout, type Rect, type Viewport } from '../../skeleton/src/console/art/layout';
import {
  FACE_PICTURE_MIN_W,
  FACE_PREVIEW_TEXT_LINES,
  FACE_STATUS_KEYS,
  planFacePreview,
  type FacePreviewPlan,
} from '../../skeleton/src/console/art/face-preview-layout';
import { planInstruction } from '../../skeleton/src/console/art/instruction-layout';
import { controlIconSize } from '../../skeleton/src/console/art/control-icons';
import { setText } from '../../skeleton/src/console/art/typography';
import { EM } from '../../skeleton/src/console/art/font';
import { t } from '../../skeleton/src/i18n/i18n';
import { DPRS, describeViewport, overlaps } from '../helpers/layout-viewports';

const inside = (outer: Rect, r: Rect): boolean =>
  r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;

const DEVICES: readonly Viewport[] = [
  { cssWidth: 1280, cssHeight: 720, dpr: 1 },
  { cssWidth: 1920, cssHeight: 1080, dpr: 1 },
  { cssWidth: 1366, cssHeight: 657, dpr: 1 },
  { cssWidth: 1024, cssHeight: 768, dpr: 2 },
  { cssWidth: 768, cssHeight: 1024, dpr: 2 },
  { cssWidth: 390, cssHeight: 844, dpr: 3 },
  { cssWidth: 844, cssHeight: 390, dpr: 3 },
  { cssWidth: 360, cssHeight: 640, dpr: 3 },
  { cssWidth: 640, cssHeight: 360, dpr: 3 },
];

/** Supported windows (at least 1 CSS px per art px in the room), as in the instruction tests. */
const supportedArb: fc.Arbitrary<Viewport> = fc.oneof(
  fc.integer({ min: 320, max: 2400 }).chain((h) =>
    fc.record({ cssWidth: fc.integer({ min: Math.max(640, h), max: 3840 }), cssHeight: fc.constant(h), dpr: fc.constantFrom(...DPRS) }),
  ),
  fc.integer({ min: 360, max: 2400 }).chain((w) =>
    fc.record({ cssWidth: fc.constant(w), cssHeight: fc.integer({ min: Math.max(640, w + 1), max: 3840 }), dpr: fc.constantFrom(...DPRS) }),
  ),
).filter((vp) => computeLayout(vp).cssPerArt >= 1);

const LANGS = ['en', 'pl'] as const;
const statuses = (lang: 'en' | 'pl'): string[] => FACE_STATUS_KEYS.map((key) => t(key, lang));
const bothLayouts = (vp: Viewport): Layout[] => [computeLayout(vp, { cartridges: 6 }), computeLayout(vp, { theatre: true, cartridges: 6 })];

/** Every rule a preview plan keeps in its layout. */
function check(layout: Layout, plan: FacePreviewPlan, lang: 'en' | 'pl', at: string): void {
  const r = layout.regions;
  expect(inside(r.art, plan.box), at).toBe(true);
  // Never on the TV, its keys, the console or a cartridge.
  for (const key of ['tvCabinet', 'tvScreen', 'eject', 'hatch', 'bigScreen', 'theme', 'language', 'consoleBody', 'bookcase'] as const) {
    expect(overlaps(plan.box, r[key]), `${key}: ${at}`).toBe(false);
  }
  for (const cell of layout.cartridgeSlots(6)) expect(overlaps(plan.box, cell), at).toBe(false);
  // In the instruction region (or the room's window), and apart from what is left for the instructions.
  const home = layout.theatre || !inside(r.window, plan.box) ? r.instructions : r.window;
  expect(inside(home, plan.box), at).toBe(true);
  expect(inside(r.instructions, plan.instructions), at).toBe(true);
  expect(overlaps(plan.instructions, plan.box), at).toBe(false);
  // The parts inside the paper, apart from each other; the picture 4:3 and big enough.
  for (const part of [plan.picture, plan.meter, plan.text]) expect(inside(plan.paper, part), at).toBe(true);
  expect(inside(plan.box, plan.paper), at).toBe(true);
  expect(overlaps(plan.picture, plan.meter), at).toBe(false);
  expect(overlaps(plan.picture, plan.text), at).toBe(false);
  expect(overlaps(plan.meter, plan.text), at).toBe(false);
  expect(Math.abs(plan.picture.w * 3 - plan.picture.h * 4), at).toBeLessThanOrEqual(4);
  expect(plan.picture.w, at).toBeGreaterThanOrEqual(FACE_PICTURE_MIN_W);
  // Every status line fits its rect at the base scale (at least 16 CSS px).
  for (const text of statuses(lang)) {
    const block = setText(text, { role: 'body', scale: plan.textScale, maxW: plan.text.w, balance: true });
    expect(block.lines.length, `${text}: ${at}`).toBeLessThanOrEqual(FACE_PREVIEW_TEXT_LINES);
    expect(Math.max(...block.lines.map((l) => l.w)), `${text}: ${at}`).toBeLessThanOrEqual(plan.text.w);
  }
  expect(EM * plan.textScale * layout.cssPerArt, at).toBeGreaterThanOrEqual(16);
  // The face's instruction sentence still fits what is left, with its icon, at 20 CSS px or more.
  for (const [key, icon] of [['tutorial.face', 'face'], ['tutorial.face.eyes', 'faceEyes']] as const) {
    const sentence = planInstruction(plan.instructions, t(key, lang), layout.cssPerArt, controlIconSize(icon));
    expect(sentence.fits, `${key}: ${at}`).toBe(true);
    expect(EM * sentence.text.scale * layout.cssPerArt, `${key}: ${at}`).toBeGreaterThanOrEqual(20);
  }
}

describe('the face preview layout', () => {
  it('has a place on every design device, in both layouts and both languages', () => {
    for (const vp of DEVICES) {
      for (const layout of bothLayouts(vp)) {
        for (const lang of LANGS) {
          const at = `${layout.theatre ? 'big screen' : 'room'} ${lang} at ${describeViewport(vp)}`;
          const plan = planFacePreview(layout, statuses(lang));
          expect(plan, at).not.toBeNull();
          check(layout, plan!, lang, at);
        }
      }
    }
  });

  // Feature: face-adapter, Property 5: the face preview never lies on the game, and the instructions still fit
  it('Property 5: wherever it shows, it is off the TV and its keys, inside its region, and leaves the instructions room', () => {
    fc.assert(
      fc.property(supportedArb, fc.constantFrom(...LANGS), (vp, lang) => {
        for (const layout of bothLayouts(vp)) {
          const plan = planFacePreview(layout, statuses(lang));
          if (plan !== null) check(layout, plan, lang, `${layout.theatre ? 'big' : 'room'} ${lang} ${describeViewport(vp)}`);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('takes the bottom of a column beside the TV and the right end of a band above it', () => {
    const column = computeLayout({ cssWidth: 1280, cssHeight: 720, dpr: 1 }, { theatre: true });
    const c = planFacePreview(column, statuses('en'))!;
    expect(c.box.y + c.box.h).toBe(column.regions.instructions.y + column.regions.instructions.h);
    expect(c.instructions.y).toBe(column.regions.instructions.y);
    const band = computeLayout({ cssWidth: 390, cssHeight: 844, dpr: 3 }, { theatre: true });
    const b = planFacePreview(band, statuses('en'))!;
    expect(b.box.x + b.box.w).toBe(band.regions.instructions.x + band.regions.instructions.w);
    expect(b.instructions.x).toBe(band.regions.instructions.x);
  });

  it('is null where there is no instruction region', () => {
    const layout = computeLayout({ cssWidth: 1280, cssHeight: 720, dpr: 1 }, { theatre: true });
    const none = { ...layout, regions: { ...layout.regions, instructions: { x: 0, y: 0, w: 0, h: 0 } } };
    expect(planFacePreview(none, statuses('en'))).toBeNull();
  });
});

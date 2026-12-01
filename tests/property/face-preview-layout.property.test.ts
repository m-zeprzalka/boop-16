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
import { instructionStyle, planInstruction } from '../../skeleton/src/console/art/instruction-layout';
import { controlIconFor, controlIconSize } from '../../skeleton/src/console/art/control-icons';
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
const GESTURES = ['mouth', 'eyes'] as const;
const statuses = (lang: 'en' | 'pl'): string[] => FACE_STATUS_KEYS.map((key) => t(key, lang));
const sentence = (lang: 'en' | 'pl', gesture: 'mouth' | 'eyes'): string => t(gesture === 'eyes' ? 'tutorial.face.eyes' : 'tutorial.face', lang);
const bothLayouts = (vp: Viewport): Layout[] => [computeLayout(vp, { cartridges: 6 }), computeLayout(vp, { theatre: true, cartridges: 6 })];

/** The plaque beside the preview holds `text` with its icon and its read-aloud key (as the scene asks). */
const plaqueFits = (layout: Layout, region: Rect, text: string, gesture: 'mouth' | 'eyes'): boolean => {
  const plan = planInstruction(region, text, layout.cssPerArt, controlIconSize(controlIconFor('face', gesture)), { style: instructionStyle(layout) });
  return plan.fits && plan.readKey !== null;
};
const fitsFor = (layout: Layout, lang: 'en' | 'pl', gesture: 'mouth' | 'eyes') => (region: Rect, withStatus: boolean): boolean =>
  [sentence(lang, gesture), ...(withStatus ? statuses(lang) : [])].every((text) => plaqueFits(layout, region, text, gesture));

/** Every rule a preview plan keeps in its layout. */
function check(layout: Layout, plan: FacePreviewPlan, lang: 'en' | 'pl', gesture: 'mouth' | 'eyes', at: string): void {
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
  // The strip under the TV keeps its height: the preview is exactly as tall as the strip.
  if (layout.theatre && layout.instructionsAt === 'below') {
    expect(plan.arrangement, at).toBe('strip');
    expect(plan.box.h, at).toBe(r.instructions.h);
    expect(plan.instructions.h, at).toBe(r.instructions.h);
  }
  // The parts inside the paper, apart from each other; the picture 4:3 and big enough.
  const parts = [plan.picture, plan.meter, ...(plan.text === null ? [] : [plan.text])];
  for (const part of parts) expect(inside(plan.paper, part), at).toBe(true);
  expect(inside(plan.box, plan.paper), at).toBe(true);
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) expect(overlaps(parts[i]!, parts[j]!), at).toBe(false);
  expect(Math.abs(plan.picture.w * 3 - plan.picture.h * 4), at).toBeLessThanOrEqual(4);
  expect(plan.picture.w, at).toBeGreaterThanOrEqual(FACE_PICTURE_MIN_W);
  if (plan.meterUpright) expect(plan.meter.h, at).toBe(plan.picture.h);
  // The status lines: in the preview where it has a line for them (at least 16 CSS px), else as the plaque's sentence.
  if (plan.text !== null) {
    for (const text of statuses(lang)) {
      const block = setText(text, { role: 'body', scale: plan.textScale, maxW: plan.text.w, balance: true });
      expect(block.lines.length, `${text}: ${at}`).toBeLessThanOrEqual(FACE_PREVIEW_TEXT_LINES);
      expect(Math.max(...block.lines.map((l) => l.w)), `${text}: ${at}`).toBeLessThanOrEqual(plan.text.w);
    }
    expect(EM * plan.textScale * layout.cssPerArt, at).toBeGreaterThanOrEqual(16);
  } else {
    for (const text of statuses(lang)) expect(plaqueFits(layout, plan.instructions, text, gesture), `${text}: ${at}`).toBe(true);
  }
  // The face's instruction sentence still fits what is left, with its icon or alone, and its read-aloud key.
  expect(plaqueFits(layout, plan.instructions, sentence(lang, gesture), gesture), at).toBe(true);
}

describe('the face preview layout', () => {
  it('has a place on every design device, in both layouts and both languages', () => {
    for (const vp of DEVICES) {
      for (const layout of bothLayouts(vp)) {
        for (const lang of LANGS) {
          for (const gesture of GESTURES) {
            const at = `${layout.theatre ? 'big screen' : 'room'} ${layout.instructionsAt} ${lang} ${gesture} at ${describeViewport(vp)}`;
            const plan = planFacePreview(layout, statuses(lang), fitsFor(layout, lang, gesture));
            expect(plan, at).not.toBeNull();
            check(layout, plan!, lang, gesture, at);
          }
        }
      }
    }
  });

  // Feature: face-adapter, Property 5: the face preview never lies on the game, and the instructions still fit
  it('Property 5: wherever it shows, it is off the TV and its keys, inside its region, and leaves the instructions room', () => {
    fc.assert(
      fc.property(supportedArb, fc.constantFrom(...LANGS), fc.constantFrom(...GESTURES), (vp, lang, gesture) => {
        for (const layout of bothLayouts(vp)) {
          const plan = planFacePreview(layout, statuses(lang), fitsFor(layout, lang, gesture));
          if (plan !== null) check(layout, plan, lang, gesture, `${layout.theatre ? 'big' : 'room'} ${lang} ${describeViewport(vp)}`);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('takes the bottom of the column beside the TV on a phone held sideways and the right end of the strip under it elsewhere', () => {
    const phoneColumn = computeLayout({ cssWidth: 844, cssHeight: 390, dpr: 3 }, { theatre: true });
    expect(phoneColumn.instructionsAt).toBe('beside');
    const pc = planFacePreview(phoneColumn, statuses('en'), fitsFor(phoneColumn, 'en', 'mouth'))!;
    expect(pc.arrangement).toBe('stack');
    expect(pc.box.y + pc.box.h).toBe(phoneColumn.regions.instructions.y + phoneColumn.regions.instructions.h);
    expect(pc.text).toBeNull();
    // The strip under the TV: a phone held upright and a desktop.
    for (const vp of [
      { cssWidth: 390, cssHeight: 844, dpr: 3 },
      { cssWidth: 1280, cssHeight: 720, dpr: 1 },
      { cssWidth: 1920, cssHeight: 1080, dpr: 1 },
    ]) {
      const strip = computeLayout(vp, { theatre: true });
      expect(strip.instructionsAt).toBe('below');
      const b = planFacePreview(strip, statuses('en'), fitsFor(strip, 'en', 'mouth'))!;
      expect(b.arrangement).toBe('strip');
      expect(b.box.x + b.box.w).toBe(strip.regions.instructions.x + strip.regions.instructions.w);
      expect(b.instructions.x).toBe(strip.regions.instructions.x);
      expect(b.text).toBeNull();
      // The picture is at least 60 CSS px tall, never under 32 art px wide.
      expect(b.picture.h * strip.cssPerArt).toBeGreaterThanOrEqual(60);
    }
  });

  it('is null where there is no instruction region', () => {
    const layout = computeLayout({ cssWidth: 1280, cssHeight: 720, dpr: 1 }, { theatre: true });
    const none = { ...layout, regions: { ...layout.regions, instructions: { x: 0, y: 0, w: 0, h: 0 } } };
    expect(planFacePreview(none, statuses('en'))).toBeNull();
  });
});

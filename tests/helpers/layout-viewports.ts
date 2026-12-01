/**
 * Shared viewport generators and rect helpers for the layout tests.
 * Pure: no Phaser, no DOM.
 */
import fc from 'fast-check';
import type { Layout, Rect, Viewport } from '../../skeleton/src/console/art/layout';

export const DPRS = [1, 1.5, 2, 3] as const;

/** Anchor viewports every layout test must cover. */
export const ANCHORS: readonly Viewport[] = [
  { cssWidth: 1280, cssHeight: 630, dpr: 1 },
  { cssWidth: 1366, cssHeight: 657, dpr: 1 },
  { cssWidth: 390, cssHeight: 844, dpr: 3 },
  { cssWidth: 844, cssHeight: 390, dpr: 3 },
];

/** Non-positive or non-finite sizes, and broken device pixel ratios. */
export const DEGENERATE: readonly Viewport[] = [
  { cssWidth: 0, cssHeight: 0, dpr: 1 },
  { cssWidth: Number.NaN, cssHeight: Number.NaN, dpr: 1 },
  { cssWidth: -1280, cssHeight: 720, dpr: 1 },
  { cssWidth: 1280, cssHeight: 0, dpr: 2 },
  { cssWidth: Number.POSITIVE_INFINITY, cssHeight: 720, dpr: 1 },
  { cssWidth: 390, cssHeight: Number.NEGATIVE_INFINITY, dpr: 3 },
  { cssWidth: 1280, cssHeight: 720, dpr: 0 },
  { cssWidth: 1280, cssHeight: 720, dpr: Number.NaN },
  { cssWidth: 1280, cssHeight: 720, dpr: 1e9 },
];

/** CSS side length 240-3840, oversampling small windows where the layout is tightest. */
const cssSideArb: fc.Arbitrary<number> = fc.oneof(
  fc.integer({ min: 240, max: 900 }),
  fc.integer({ min: 240, max: 3840 }),
);

/** Realistic viewports: 240-3840 CSS px per side, dpr in {1, 1.5, 2, 3}. */
export const viewportArb: fc.Arbitrary<Viewport> = fc.record({
  cssWidth: cssSideArb,
  cssHeight: cssSideArb,
  dpr: fc.constantFrom(...DPRS),
});

/** Realistic viewports plus the degenerate inputs. */
export const anyViewportArb: fc.Arbitrary<Viewport> = fc.oneof(
  { arbitrary: viewportArb, weight: 9 },
  { arbitrary: fc.constantFrom(...DEGENERATE), weight: 1 },
);

/** Number of cartridges on the shelf. */
export const slotCountArb: fc.Arbitrary<number> = fc.integer({ min: 1, max: 12 });

/** Every rect the user can press or click, by name. */
export function interactiveRects(layout: Layout, count: number): [string, Rect][] {
  return [
    ['eject', layout.regions.eject],
    ['hatch', layout.regions.hatch],
    ['big screen', layout.regions.bigScreen],
    ['day/night', layout.regions.theme],
    ['language', layout.regions.language],
    ['sticker album', layout.regions.album],
    ...layout.cartridgeSlots(count).map((r, i): [string, Rect] => [`cartridge ${i}`, r]),
    ['choice 0', layout.choiceButtons[0]],
    ['choice 1', layout.choiceButtons[1]],
    ['summary button', layout.summaryButton],
  ];
}

/** True when two rects share interior area (touching edges do not overlap). */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Shortest side of a rect in CSS px. */
export function minSideCss(r: Rect, layout: Layout): number {
  return Math.min(r.w, r.h) * layout.cssPerArt;
}

export const describeViewport = (v: Viewport): string => `${v.cssWidth}x${v.cssHeight}@${v.dpr}`;

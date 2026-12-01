// Feature: retro-redesign, Property 12: Every wrapped UI string fits its region
// **Validates: Requirements 4.4**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  computeLayout,
  TEXT_LINE_BUDGET,
  type Layout,
  type Rect,
  type Viewport,
} from '../../skeleton/src/console/art/layout';
import { CELL_H, measureText, withoutSoftHyphens, wrapText, type FontCut } from '../../skeleton/src/console/art/font';
import { TYPE_SCALE } from '../../skeleton/src/console/art/typography';
import { t, type Lang } from '../../skeleton/src/i18n/i18n';
import { buildSummaryLines } from '../../skeleton/src/console/summary-format';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';
import { planCaption, planShelfMessage } from '../../skeleton/src/console/caption-plan';
import {
  CAPTION_PAD_X,
  CAPTION_PAD_Y,
  EJECT_LABEL_FONT_W,
  EJECT_LABEL_PAD_X,
  EJECT_LABEL_PAD_Y,
} from '../../skeleton/src/console/art/layout';
import type { SessionSummary } from '../../skeleton/src/session/session-tracker';

type Manifest = Extract<ReturnType<typeof validateManifest>, { ok: true }>['manifest'];

const LANGS: readonly Lang[] = ['en', 'pl'];

/** Every valid apps/*\/cartridge.json, i.e. every cartridge on the shelf. */
function shelfManifests(): Manifest[] {
  const appsDir = join(__dirname, '..', '..', 'apps');
  return readdirSync(appsDir)
    .filter((folder) => existsSync(join(appsDir, folder, 'cartridge.json')))
    .map((folder) => validateManifest(JSON.parse(readFileSync(join(appsDir, folder, 'cartridge.json'), 'utf8'))))
    .flatMap((result) => (result.ok ? [result.manifest] : []));
}

const MANIFESTS = shelfManifests();

/** Device pixel ratios of real phones, tablets and desktops (1-3). */
const DPRS = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.625, 2.75, 3] as const;

/**
 * Realistic viewports: short CSS side 320-2160, long side 520-3840, either
 * orientation. A long side of 512 CSS px or less (a near-square window smaller
 * than any phone) pushes the glyph scale to 3+, where the fixed 320-art-px TV
 * holds only 12 cells per line; no layout can fit the PL completion sentence
 * in 4 lines there, so those sizes are out of range.
 */
const viewportArb: fc.Arbitrary<Viewport> = fc
  .record({
    short: fc.integer({ min: 320, max: 2160 }),
    long: fc.integer({ min: 520, max: 3840 }),
    portrait: fc.boolean(),
    dpr: fc.constantFrom(...DPRS),
  })
  .map(({ short, long, portrait, dpr }) => {
    const a = Math.min(short, long);
    const b = Math.max(short, long);
    return portrait ? { cssWidth: a, cssHeight: b, dpr } : { cssWidth: b, cssHeight: a, dpr };
  });

const ANCHORS: readonly Viewport[] = [
  { cssWidth: 1280, cssHeight: 630, dpr: 1 },
  { cssWidth: 1280, cssHeight: 720, dpr: 1 },
  { cssWidth: 1366, cssHeight: 657, dpr: 1 },
  { cssWidth: 1920, cssHeight: 1080, dpr: 1 },
  { cssWidth: 390, cssHeight: 844, dpr: 3 },
  { cssWidth: 844, cssHeight: 390, dpr: 3 },
  { cssWidth: 320, cssHeight: 568, dpr: 2 },
  { cssWidth: 768, cssHeight: 1024, dpr: 2 },
];

/** Seconds up to 9999.9 (ms up to 9 999 999), counts up to 100. */
const summaryArb: fc.Arbitrary<SessionSummary> = fc.record({
  repetitions: fc.integer({ min: 0, max: 100 }),
  activeMs: fc.integer({ min: 0, max: 9_999_999 }),
  longestHoldMs: fc.integer({ min: 0, max: 9_999_999 }),
});

type RegionName = 'caption' | 'dialog' | 'summaryRow';

interface Placed {
  readonly region: RegionName;
  readonly text: string;
  /** The cut the console sets it in: titles, headings and values bold, sentences and labels regular. */
  readonly cut: FontCut;
}

/** Every string the console wraps, with the region and the cut it is drawn in. */
function placedStrings(lang: Lang, count: number, summary: SessionSummary, targetReached: boolean): Placed[] {
  const placed: Placed[] = [];
  const add = (region: RegionName, text: string, cut: FontCut): void => {
    placed.push({ region, text, cut });
  };

  // Caption plaque: the highlighted cartridge's title (bold), its therapy goal (regular), the goal label.
  for (const m of MANIFESTS) {
    add('caption', m.title[lang], 'bold');
    add('caption', m.therapyGoal[lang], 'regular');
  }
  add('caption', t('shelf.goalLabel', lang), 'regular');

  // TV dialog (titles, bold): insert title, completion line, summary message.
  for (const m of MANIFESTS) add('dialog', t('insert.title', lang, { title: m.title[lang] }), 'bold');
  add('dialog', t('game.complete', lang, { count }), 'bold');
  const lines = buildSummaryLines(summary, targetReached, lang);
  add('dialog', lines.message, 'bold');

  // Summary rows: the heading and each value bold, each label regular.
  add('summaryRow', lines.title, 'bold');
  for (const row of lines.rows) {
    add('summaryRow', row.label, 'regular');
    add('summaryRow', row.value, 'bold');
  }
  return placed;
}

/** Height of `n` lines at font scale `F`: titles (the dialog) advance 12 font px a line, text 13; the last line is its 12-px cell. */
const blockH = (n: number, F: number, region: RegionName): number => {
  const line = region === 'dialog' ? TYPE_SCALE.title.line : TYPE_SCALE.body.line;
  return n <= 0 ? 0 : (n - 1) * line * F + CELL_H * F;
};

function regionOf(layout: Layout, region: RegionName): { rect: Rect; budget: number } {
  switch (region) {
    case 'caption':
      return { rect: layout.regions.caption, budget: layout.textLineBudget.caption };
    case 'dialog':
      return { rect: layout.dialog, budget: layout.textLineBudget.dialog };
    case 'summaryRow':
      return { rect: layout.summaryRow, budget: layout.textLineBudget.summaryRow };
  }
}

describe('Property 12: every wrapped UI string fits its region', () => {
  it('uses the shared line budgets and finds the shelf cartridges', () => {
    expect(MANIFESTS.length).toBeGreaterThan(0);
    expect(TEXT_LINE_BUDGET.caption).toBe(2);
    expect(TEXT_LINE_BUDGET.dialog).toBe(3);
  });

  it('wraps within the line budget, the region width and the region height', () => {
    fc.assert(
      fc.property(
        viewportArb,
        fc.constantFrom(...LANGS),
        fc.integer({ min: 1, max: 100 }),
        summaryArb,
        fc.boolean(),
        (vp, lang, count, summary, targetReached) => {
          const layout = computeLayout(vp);
          const scale = layout.glyphScale;
          for (const { region, text, cut } of placedStrings(lang, count, summary, targetReached)) {
            const { rect, budget } = regionOf(layout, region);
            const lines = wrapText(text, rect.w, scale, cut);
            const at = `"${text}" (${cut}) in ${region} ${JSON.stringify(rect)} at ${vp.cssWidth}x${vp.cssHeight}@${vp.dpr} (F=${scale})`;
            expect(lines.length, at).toBeGreaterThan(0);
            expect(lines.length, at).toBeLessThanOrEqual(budget);
            expect(blockH(lines.length, scale, region), at).toBeLessThanOrEqual(rect.h);
            for (const line of lines) expect(measureText(line, cut) * scale, at).toBeLessThanOrEqual(rect.w);
          }
        },
      ),
      {
        numRuns: 300,
        examples: [
          ...ANCHORS.flatMap((vp) =>
            LANGS.map((lang): [Viewport, Lang, number, SessionSummary, boolean] => [
              vp,
              lang,
              100,
              { repetitions: 100, activeMs: 9_999_999, longestHoldMs: 9_999_999 },
              false,
            ]),
          ),
          // A small window at F = 2: the longest PL message takes three title lines in the dialog.
          [{ cssWidth: 520, cssHeight: 320, dpr: 1 }, 'pl', 1, { repetitions: 0, activeMs: 0, longestHoldMs: 0 }, false],
        ],
      },
    );
  });

  it('draws the title and the goal together inside the caption plate, each within its line budget', () => {
    fc.assert(
      fc.property(viewportArb, fc.constantFrom(...LANGS), (vp, lang) => {
        const layout = computeLayout(vp);
        const plate = layout.regions.caption;
        const budget = layout.textLineBudget.caption;
        const inner: Rect = {
          x: plate.x + CAPTION_PAD_X,
          y: plate.y + CAPTION_PAD_Y,
          w: plate.w - 2 * CAPTION_PAD_X,
          h: plate.h - 2 * CAPTION_PAD_Y,
        };
        const inside = (r: Rect): boolean =>
          r.x >= inner.x && r.y >= inner.y && r.x + r.w <= inner.x + inner.w && r.y + r.h <= inner.y + inner.h;
        for (const m of MANIFESTS) {
          const plan = planCaption(plate, layout.glyphScale, m.title[lang], m.therapyGoal[lang]);
          const at = `${m.id} (${lang}) in caption ${JSON.stringify(plate)} at ${vp.cssWidth}x${vp.cssHeight}@${vp.dpr} (F=${layout.glyphScale})`;
          expect(plan.title.length, at).toBeGreaterThan(0);
          expect(plan.title.length, at).toBeLessThanOrEqual(budget);
          expect(plan.goal.length, at).toBeGreaterThan(0);
          expect(plan.goal.length, at).toBeLessThanOrEqual(budget);
          // Nothing clipped: every drawn word is on the plate, in order.
          expect(plan.title.map((l) => l.text).join(' '), at).toBe(withoutSoftHyphens(m.title[lang]).split(' ').filter(Boolean).join(' '));
          expect(plan.goal.map((l) => l.text).join(' '), at).toBe(m.therapyGoal[lang].split(' ').filter(Boolean).join(' '));
          for (const line of [...plan.title, ...plan.goal]) expect(inside(line), `${at}: "${line.text}"`).toBe(true);
          expect(inside(plan.icon), `${at}: goal icon`).toBe(true);
          const lastTitle = plan.title[plan.title.length - 1];
          const firstGoal = plan.goal[0];
          if (lastTitle !== undefined && firstGoal !== undefined) {
            expect(firstGoal.y, at).toBeGreaterThanOrEqual(lastTitle.y + lastTitle.h);
            expect(plan.icon.x + plan.icon.w, at).toBeLessThanOrEqual(firstGoal.x);
          }
          // The title is never smaller than the goal, and one step larger where it fits.
          expect(plan.goalScale, at).toBe(layout.glyphScale);
          expect([layout.glyphScale, layout.glyphScale + 1], at).toContain(plan.titleScale);
          for (const line of plan.title) expect(line.h, at).toBe(CELL_H * plan.titleScale);
        }
      }),
      { numRuns: 300, examples: ANCHORS.flatMap((vp) => LANGS.map((lang): [Viewport, Lang] => [vp, lang])) },
    );
  });

  it('shows the title larger than the goal on desktops, tablets and phones, in both languages', () => {
    const devices: readonly Viewport[] = [
      { cssWidth: 1280, cssHeight: 720, dpr: 1 },
      { cssWidth: 1024, cssHeight: 768, dpr: 2 },
      { cssWidth: 768, cssHeight: 1024, dpr: 2 },
      { cssWidth: 390, cssHeight: 844, dpr: 3 },
      { cssWidth: 844, cssHeight: 390, dpr: 3 },
    ];
    for (const vp of devices) {
      const layout = computeLayout(vp, { cartridges: MANIFESTS.length });
      for (const lang of LANGS) {
        for (const m of MANIFESTS) {
          const plan = planCaption(layout.regions.caption, layout.glyphScale, m.title[lang], m.therapyGoal[lang]);
          expect(plan.titleScale, `${m.id} (${lang}) at ${vp.cssWidth}x${vp.cssHeight}`).toBeGreaterThan(plan.goalScale);
        }
      }
    }
  });

  it('draws the whole empty-shelf message inside the caption plate', () => {
    fc.assert(
      fc.property(viewportArb, fc.constantFrom(...LANGS), (vp, lang) => {
        const layout = computeLayout(vp);
        const plate = layout.regions.caption;
        const text = t('shelf.empty', lang);
        const plan = planShelfMessage(plate, layout.glyphScale, text);
        const lines = plan.lines;
        expect([layout.glyphScale, layout.glyphScale + 1]).toContain(plan.scale);
        const at = `shelf.empty (${lang}) in caption ${JSON.stringify(plate)} at ${vp.cssWidth}x${vp.cssHeight}@${vp.dpr} (F=${layout.glyphScale})`;
        expect(lines.length, at).toBeGreaterThan(0);
        // It replaces the title and the goal, so it may use both their budgets.
        expect(lines.length, at).toBeLessThanOrEqual(2 * layout.textLineBudget.caption);
        expect(lines.map((l) => l.text).join(' '), at).toBe(text.split(' ').filter(Boolean).join(' '));
        for (const line of lines) {
          expect(line.x, `${at}: "${line.text}"`).toBeGreaterThanOrEqual(plate.x + CAPTION_PAD_X);
          expect(line.y, `${at}: "${line.text}"`).toBeGreaterThanOrEqual(plate.y + CAPTION_PAD_Y);
          expect(line.x + line.w, `${at}: "${line.text}"`).toBeLessThanOrEqual(plate.x + plate.w - CAPTION_PAD_X);
          expect(line.y + line.h, `${at}: "${line.text}"`).toBeLessThanOrEqual(plate.y + plate.h - CAPTION_PAD_Y);
        }
      }),
      { numRuns: 300, examples: ANCHORS.flatMap((vp) => LANGS.map((lang): [Viewport, Lang] => [vp, lang])) },
    );
  });

  it('fits the End key caption on the key at the glyph scale', () => {
    fc.assert(
      fc.property(viewportArb, fc.constantFrom(...LANGS), (vp, lang) => {
        const layout = computeLayout(vp);
        const key = layout.regions.eject;
        const label = t('button.end', lang);
        const F = layout.glyphScale;
        const at = `"${label}" on End ${JSON.stringify(key)} at ${vp.cssWidth}x${vp.cssHeight}@${vp.dpr} (F=${F})`;
        // The bold label at the base scale (the heading role) fits the key with its padding.
        expect(measureText(label, 'bold'), at).toBeLessThanOrEqual(EJECT_LABEL_FONT_W);
        expect(measureText(label, 'bold') * F, at).toBeLessThanOrEqual(key.w - 2 * EJECT_LABEL_PAD_X);
        expect(7 * F, at).toBeLessThanOrEqual(key.h - EJECT_LABEL_PAD_Y);
      }),
      { numRuns: 300, examples: ANCHORS.flatMap((vp) => LANGS.map((lang): [Viewport, Lang] => [vp, lang])) },
    );
  });
});

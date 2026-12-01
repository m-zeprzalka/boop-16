// The game's instructions beside, above or under the TV, never on the game (console-shell Requirement 33).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeLayout, type Layout, type Rect, type Viewport } from '../../skeleton/src/console/art/layout';
import {
  INSTRUCTION_PAD_X,
  INSTRUCTION_PAD_Y,
  planInstruction,
  planNamePlaque,
} from '../../skeleton/src/console/art/instruction-layout';
import { bannerFontScale } from '../../skeleton/src/console/art/tv-menu-layout';
import { CONTROL_ICONS, controlIconSize, type ControlIconName } from '../../skeleton/src/console/art/control-icons';
import { EM } from '../../skeleton/src/console/art/font';
import { t } from '../../skeleton/src/i18n/i18n';
import { DPRS, describeViewport, overlaps } from '../helpers/layout-viewports';

const inside = (outer: Rect, r: Rect): boolean =>
  r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;

/** Supported windows: at least 1 CSS px per art px in the room (every phone, tablet and desktop). */
const supportedArb: fc.Arbitrary<Viewport> = fc.oneof(
  fc.integer({ min: 320, max: 2400 }).chain((h) =>
    fc.record({ cssWidth: fc.integer({ min: Math.max(640, h), max: 3840 }), cssHeight: fc.constant(h), dpr: fc.constantFrom(...DPRS) }),
  ),
  fc.integer({ min: 360, max: 2400 }).chain((w) =>
    fc.record({ cssWidth: fc.constant(w), cssHeight: fc.integer({ min: Math.max(640, w + 1), max: 3840 }), dpr: fc.constantFrom(...DPRS) }),
  ),
).filter((vp) => computeLayout(vp).cssPerArt >= 1);

/** The design's devices, both ways round. */
const DEVICES: readonly Viewport[] = [
  { cssWidth: 1280, cssHeight: 720, dpr: 1 },
  { cssWidth: 1920, cssHeight: 1080, dpr: 1 },
  { cssWidth: 1280, cssHeight: 630, dpr: 1 },
  { cssWidth: 1366, cssHeight: 657, dpr: 1 },
  { cssWidth: 1024, cssHeight: 768, dpr: 2 },
  { cssWidth: 1180, cssHeight: 820, dpr: 2 },
  { cssWidth: 768, cssHeight: 1024, dpr: 2 },
  { cssWidth: 820, cssHeight: 1180, dpr: 2 },
  { cssWidth: 390, cssHeight: 844, dpr: 3 },
  { cssWidth: 844, cssHeight: 390, dpr: 3 },
  { cssWidth: 360, cssHeight: 640, dpr: 3 },
  { cssWidth: 640, cssHeight: 360, dpr: 3 },
];

/** Every instruction sentence the console can show: each game's, both ways, both languages, and the general ones. */
const SENTENCES: readonly { readonly text: string; readonly icon: ControlIconName }[] = (() => {
  const apps = join(__dirname, '..', '..', 'apps');
  const out: { text: string; icon: ControlIconName }[] = [];
  for (const folder of readdirSync(apps)) {
    const path = join(apps, folder, 'cartridge.json');
    if (!existsSync(path)) continue;
    const manifest = JSON.parse(readFileSync(path, 'utf8')) as { howTo?: { press: Record<string, string>; voice: Record<string, string> } };
    for (const lang of ['en', 'pl'] as const) {
      if (manifest.howTo !== undefined) {
        out.push({ text: manifest.howTo.press[lang]!, icon: 'tap' }, { text: manifest.howTo.voice[lang]!, icon: 'voice' });
      }
    }
  }
  for (const lang of ['en', 'pl'] as const) {
    out.push({ text: t('tutorial.press', lang), icon: 'tap' });
    out.push({ text: t('tutorial.voice', lang), icon: 'voice' });
    out.push({ text: t('tutorial.motion', lang), icon: 'tilt' });
    out.push({ text: t('tutorial.face', lang), icon: 'face' });
    out.push({ text: t('tutorial.face.eyes', lang), icon: 'faceEyes' });
  }
  return out;
})();

const bothLayouts = (vp: Viewport): Layout[] => [computeLayout(vp, { cartridges: 6 }), computeLayout(vp, { theatre: true, cartridges: 6 })];

describe('the instruction region', () => {
  // Feature: console-shell, Property 35: The instructions never lie on the TV picture
  // **Validates: Requirements 33.4, 37.1, 37.2**
  it('Property 35: the region lies inside the art, apart from the TV, its keys and every button, on every window', () => {
    fc.assert(
      fc.property(supportedArb, (vp) => {
        for (const layout of bothLayouts(vp)) {
          const at = `${layout.theatre ? 'big screen' : 'room'} ${layout.instructionsAt} at ${describeViewport(vp)}`;
          const r = layout.regions.instructions;
          expect(r.w > 0 && r.h > 0, at).toBe(true);
          expect(inside(layout.regions.art, r), at).toBe(true);
          expect(overlaps(r, layout.regions.tvCabinet), at).toBe(false);
          expect(overlaps(r, layout.regions.tvScreen), at).toBe(false);
          for (const key of ['eject', 'hatch', 'bigScreen', 'theme', 'language', 'consoleBody'] as const) {
            expect(overlaps(r, layout.regions[key]), `${key}: ${at}`).toBe(false);
          }
          for (const cell of layout.cartridgeSlots(6)) expect(overlaps(r, cell), at).toBe(false);
          if (layout.theatre) expect(layout.instructionsAt === 'above' || layout.instructionsAt === 'beside', at).toBe(true);
          else {
            expect(layout.instructionsAt, at).toBe('caption');
            expect(r, at).toEqual(layout.regions.caption);
          }
        }
      }),
      { numRuns: 300, examples: DEVICES.map((v): [Viewport] => [v]) },
    );
  });

  // Feature: console-shell, Property 36: Every instruction sentence fits its region with its icon, at least 20 CSS px
  // **Validates: Requirements 33.4, 37.3**
  it('Property 36: every shipped sentence fits its plaque, inside its padding, at the instruction scale or larger', () => {
    fc.assert(
      fc.property(supportedArb, fc.constantFrom(...SENTENCES), (vp, sentence) => {
        for (const layout of bothLayouts(vp)) {
          const region = layout.regions.instructions;
          const plan = planInstruction(region, sentence.text, layout.cssPerArt, controlIconSize(sentence.icon));
          const at = `"${sentence.text}" ${layout.instructionsAt} ${JSON.stringify(region)} at ${describeViewport(vp)}`;
          expect(plan.fits, at).toBe(true);
          expect(plan.plate, `the icon is shown: ${at}`).not.toBeNull();
          const inner: Rect = {
            x: plan.plaque.x + INSTRUCTION_PAD_X,
            y: plan.plaque.y + INSTRUCTION_PAD_Y,
            w: plan.plaque.w - 2 * INSTRUCTION_PAD_X,
            h: plan.plaque.h - 2 * INSTRUCTION_PAD_Y,
          };
          expect(inside(region, plan.plaque), at).toBe(true);
          if (plan.plate !== null) {
            expect(inside(inner, plan.plate), at).toBe(true);
            expect(overlaps(plan.plate, { x: plan.textX, y: plan.textY, w: plan.text.w, h: plan.text.h }), at).toBe(false);
          }
          for (const line of plan.text.lines) {
            const box: Rect = { x: plan.textX + line.x, y: plan.textY + line.y, w: line.w, h: plan.text.scale * 12 };
            expect(inside(inner, box), `${line.text}: ${at}`).toBe(true);
          }
          expect(plan.text.scale, at).toBeGreaterThanOrEqual(bannerFontScale(layout.cssPerArt));
          expect(EM * plan.text.scale * layout.cssPerArt, at).toBeGreaterThanOrEqual(20);
        }
      }),
      { numRuns: 400, examples: DEVICES.flatMap((v) => SENTENCES.slice(0, 4).map((s): [Viewport, (typeof SENTENCES)[number]] => [v, s])) },
    );
  });

  // Feature: console-shell, Property 37: The big screen places the instructions by the space it has and keeps the TV large
  // **Validates: Requirements 21.1, 37.1, 37.2**
  it('Property 37: above the TV in portrait, the larger TV of above and beside in landscape, never smaller than in the room', () => {
    fc.assert(
      fc.property(supportedArb, (vp) => {
        const big = computeLayout(vp, { theatre: true });
        const room = computeLayout(vp);
        const at = describeViewport(vp);
        if (vp.cssWidth < vp.cssHeight) expect(big.instructionsAt, at).toBe('above');
        const r = big.regions.instructions;
        const cab = big.regions.tvCabinet;
        if (big.instructionsAt === 'above') {
          expect(r.y + r.h, at).toBeLessThanOrEqual(cab.y);
          expect(r.w, at).toBe(cab.w);
        } else {
          expect(r.x + r.w, at).toBeLessThanOrEqual(cab.x);
          expect(r.h, at).toBe(cab.h);
        }
        expect(big.cssPerArt, at).toBeGreaterThanOrEqual(room.cssPerArt - 1e-9);
        expect(big.regions.tvScreen.w).toBe(320);
        expect(big.regions.tvScreen.h).toBe(240);
      }),
      { numRuns: 300 },
    );
  });

  it('16:9 desktops and landscape phones get a column beside the TV; 4:3 tablets and portrait screens a band above it', () => {
    const at = (w: number, h: number, dpr: number) => computeLayout({ cssWidth: w, cssHeight: h, dpr }, { theatre: true }).instructionsAt;
    expect(at(1280, 720, 1)).toBe('beside');
    expect(at(1920, 1080, 1)).toBe('beside');
    expect(at(844, 390, 3)).toBe('beside');
    expect(at(1024, 768, 2)).toBe('above');
    expect(at(768, 1024, 2)).toBe('above');
    expect(at(390, 844, 3)).toBe('above');
    // The 4:3 tablet's TV is a little smaller than with no band, never smaller than in the room.
    const tablet = computeLayout({ cssWidth: 1024, cssHeight: 768, dpr: 2 }, { theatre: true });
    expect(tablet.cssPerArt).toBeGreaterThan(computeLayout({ cssWidth: 1024, cssHeight: 768, dpr: 2 }).cssPerArt);
    expect(tablet.cssPerArt).toBeLessThan(1024 / 374);
  });

  it('a plaque with no icon sets the sentence alone', () => {
    const layout = computeLayout({ cssWidth: 1280, cssHeight: 720, dpr: 1 }, { theatre: true });
    const plan = planInstruction(layout.regions.instructions, 'Candle Keeper', layout.cssPerArt, null);
    expect(plan.plate).toBeNull();
    expect(plan.fits).toBe(true);
    expect(plan.text.lines.map((l) => l.text).join(' ')).toBe('Candle Keeper');
  });

  it('the name plaque (before and after a game on the big screen) keeps every name whole, with its goal where it fits', () => {
    const apps = join(__dirname, '..', '..', 'apps');
    const games = readdirSync(apps)
      .filter((folder) => existsSync(join(apps, folder, 'cartridge.json')))
      .map((folder) => JSON.parse(readFileSync(join(apps, folder, 'cartridge.json'), 'utf8')) as { title: Record<string, string>; therapyGoal: Record<string, string> });
    for (const vp of DEVICES) {
      const layout = computeLayout(vp, { theatre: true });
      for (const game of games) {
        for (const lang of ['en', 'pl'] as const) {
          const plan = planNamePlaque(layout.regions.instructions, game.title[lang]!, game.therapyGoal[lang]!, layout.cssPerArt);
          const at = `${game.title[lang]} at ${describeViewport(vp)}`;
          const words = (text: string) => text.replace(/\u00ad/g, '').split(' ').filter((w) => w !== '');
          // Every word whole (a soft hyphen may break a long name with its hyphen).
          const nameWords = plan.name.lines.flatMap((l) => l.text.split(' ')).join(' ').replace(/- /g, '');
          expect(words(nameWords), at).toEqual(words(game.title[lang]!));
          expect(plan.nameY + plan.name.h, at).toBeLessThanOrEqual(plan.plaque.y + plan.plaque.h);
          if (plan.goal !== null) expect(plan.goalY + plan.goal.h, at).toBeLessThanOrEqual(plan.plaque.y + plan.plaque.h);
        }
      }
    }
  });

  it('every icon is drawn: the three ways to play have their frames', () => {
    for (const name of ['tap', 'voice', 'tilt'] as const) expect(CONTROL_ICONS[name].frames.length).toBeGreaterThan(1);
  });
});

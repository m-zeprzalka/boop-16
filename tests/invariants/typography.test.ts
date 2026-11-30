// The design system's typography, enforced (design-system.md, "Typography" and "Components").
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { computeLayout, type Viewport } from '../../skeleton/src/console/art/layout';
import { EM, FONT_FAMILY, measureText } from '../../skeleton/src/console/art/font';
import {
  DOM_TYPE,
  MIN_TEXT_CSS,
  SPACE,
  TYPE_ROLES,
  TYPE_SCALE,
  baseFontScale,
  fontScale,
  setText,
  textCss,
  type TypeRole,
} from '../../skeleton/src/console/art/typography';
import { bannerFontScale, tvTitleScale } from '../../skeleton/src/console/art/tv-menu-layout';
import { typeCssVariables } from '../../skeleton/src/console/panel-text';

const ROOT = join(__dirname, '..', '..');

/** Every .ts file under the folders, recursively. */
function sources(...folders: string[]): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.ts')) out.push(path);
    }
  };
  for (const folder of folders) if (existsSync(join(ROOT, folder))) walk(join(ROOT, folder));
  return out;
}

const UI_SOURCES = sources('skeleton/src', 'apps');
const PAGES = ['index.html', 'guide.html', 'debug.html', ...readdirSync(join(ROOT, 'apps')).map((app) => `apps/${app}/index.html`)]
  .filter((page) => existsSync(join(ROOT, page)));

/** The design's viewports: desktops, tablets and phones, both ways round. */
const DEVICES: readonly Viewport[] = [
  { cssWidth: 1280, cssHeight: 720, dpr: 1 },
  { cssWidth: 1920, cssHeight: 1080, dpr: 1 },
  { cssWidth: 1024, cssHeight: 768, dpr: 2 },
  { cssWidth: 768, cssHeight: 1024, dpr: 2 },
  { cssWidth: 1180, cssHeight: 820, dpr: 2 },
  { cssWidth: 390, cssHeight: 844, dpr: 3 },
  { cssWidth: 844, cssHeight: 390, dpr: 3 },
];

describe('typography: one font, drawn through the type scale', () => {
  it('no source or page names a system font or draws Phaser text', () => {
    const offenders: string[] = [];
    for (const file of [...UI_SOURCES, ...PAGES.map((page) => join(ROOT, page))]) {
      const text = readFileSync(file, 'utf8');
      const at = relative(ROOT, file);
      if (/Trebuchet|Segoe UI|Helvetica|Arial|Courier|sans-serif|system-ui/.test(text)) offenders.push(`${at}: a system font`);
      if (/\.add\.text\(|\bnew Phaser\.GameObjects\.Text\b|fontFamily\s*:/.test(text)) offenders.push(`${at}: Phaser text`);
      if (/createPixelHeading|heading-blitter/.test(text)) offenders.push(`${at}: a canvas heading`);
    }
    expect(offenders).toEqual([]);
  });

  it('every CSS font in the DOM is a role of the type scale or Olinek Pixel', () => {
    const offenders: string[] = [];
    for (const file of [...UI_SOURCES, ...PAGES.map((page) => join(ROOT, page))]) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/(?<![-\w])font(-size|-family)?\s*:\s*([^;}`\n]+)/g)) {
        const value = match[2]!.trim();
        const ok =
          value === 'inherit' ||
          value.includes('FONT_FAMILY') ||
          value.startsWith('var(--sk-type-') ||
          value.startsWith('var(--type-') ||
          value.includes(FONT_FAMILY);
        if (!ok) offenders.push(`${relative(ROOT, file)}: font${match[1] ?? ''}: ${value}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the scene sets text only through setText and stampText', () => {
    const scene = readFileSync(join(ROOT, 'skeleton/src/console/console-scene.ts'), 'utf8');
    // Every text texture is stamped by stampText, the brand badge or the caption plan, all with a cut.
    const calls = scene.split('\n').filter((line) => line.includes('textTexture(this'));
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) expect(call, 'a text texture without its cut').toMatch(/\.cut\)|[a-zA-Z]Cut\)|BRAND_CUT\)/);
    expect(scene).not.toMatch(/\bwrapText\(/);
  });
});

describe('typography: sizes', () => {
  it('every role is at least 16 CSS px on every device, titles larger than text, all whole scales', () => {
    for (const vp of DEVICES) {
      const layout = computeLayout(vp);
      const F = baseFontScale(layout.cssPerArt);
      expect(F, `${vp.cssWidth}x${vp.cssHeight}`).toBe(layout.glyphScale);
      for (const role of TYPE_ROLES) {
        const scale = fontScale(role, layout.cssPerArt);
        expect(Number.isInteger(scale)).toBe(true);
        expect(textCss(scale, layout.cssPerArt), `${role} at ${vp.cssWidth}x${vp.cssHeight}`).toBeGreaterThanOrEqual(MIN_TEXT_CSS);
      }
      expect(fontScale('title', layout.cssPerArt)).toBeGreaterThan(fontScale('body', layout.cssPerArt));
      expect(fontScale('display', layout.cssPerArt)).toBeGreaterThan(fontScale('title', layout.cssPerArt));
      expect(tvTitleScale(layout.cssPerArt)).toBeGreaterThanOrEqual(F);
      expect(EM * bannerFontScale(layout.cssPerArt) * layout.cssPerArt).toBeGreaterThanOrEqual(20);
    }
  });

  it('the roles: titles and display bold, sentences regular, line advances of 12 or 13', () => {
    expect(TYPE_SCALE.display.cut).toBe('bold');
    expect(TYPE_SCALE.title.cut).toBe('bold');
    expect(TYPE_SCALE.heading.cut).toBe('bold');
    expect(TYPE_SCALE.body.cut).toBe('regular');
    expect(TYPE_SCALE.caption.cut).toBe('regular');
    for (const role of TYPE_ROLES) expect([12, 13]).toContain(TYPE_SCALE[role].line);
  });

  it('in the DOM one font px is a whole number of CSS px, nothing under 16 px, lines in whole px', () => {
    for (const role of TYPE_ROLES) {
      const t = DOM_TYPE[role];
      expect(t.px % EM, role).toBe(0);
      expect(t.px, role).toBeGreaterThanOrEqual(MIN_TEXT_CSS);
      expect(Number.isInteger(t.line), role).toBe(true);
      expect(t.line, role).toBe((t.px / EM) * TYPE_SCALE[role].line);
      expect(t.weight, role).toBe(TYPE_SCALE[role].cut === 'bold' ? 700 : 400);
    }
    const vars = typeCssVariables();
    for (const role of TYPE_ROLES) expect(vars).toContain(`--sk-type-${role}:`);
    expect(vars).toContain(FONT_FAMILY);
  });

  it('the spacing scale is whole art px, growing', () => {
    const steps = Object.values(SPACE);
    expect(steps.every(Number.isInteger)).toBe(true);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });

  it('setText keeps every line inside its width, balances titles and centres lines', () => {
    const text = 'Hooray! You did the whole game!';
    const plain = setText(text, { role: 'title', scale: 2, maxW: 304, align: 'center' });
    const balanced = setText(text, { role: 'title', scale: 2, maxW: 304, align: 'center', balance: true });
    expect(balanced.lines.length).toBe(plain.lines.length);
    const spread = (b: typeof plain): number => Math.max(...b.lines.map((l) => l.w)) - Math.min(...b.lines.map((l) => l.w));
    expect(spread(balanced)).toBeLessThanOrEqual(spread(plain));
    for (const line of balanced.lines) {
      expect(line.w).toBeLessThanOrEqual(304);
      expect(Math.abs(line.x * 2 + line.w - 304)).toBeLessThanOrEqual(1);
    }
  });
});

describe('typography: balanced lines never split a word', () => {
  it('every word that fits the width stays whole, in both cuts, at every width and scale', () => {
    const texts = ['Ghost Hop', 'Potion Pot', 'Pumpkin Catch', 'Candle Keeper', 'Magiczny Kociołek', 'Strażnik Świecy', 'Tap the screen or press a key'];
    fc.assert(
      fc.property(fc.constantFrom(...texts), fc.integer({ min: 20, max: 320 }), fc.integer({ min: 1, max: 3 }), fc.constantFrom<TypeRole>(...TYPE_ROLES), (text, maxW, scale, role) => {
        const block = setText(text, { role, scale, maxW, balance: true });
        const cut = TYPE_SCALE[role].cut;
        const words = text.split(' ');
        if (words.some((word) => measureText(word, cut) * scale > maxW)) return;
        expect(block.lines.map((line) => line.text).join(' '), `${text} at ${maxW} x${scale} ${role}`).toBe(text);
        for (const line of block.lines) expect(line.w).toBeLessThanOrEqual(maxW);
      }),
      { numRuns: 400 },
    );
  });
});

describe('components: keys', () => {
  it('the three console keys are one height in one row; the two wall keys are one size', () => {
    for (const vp of DEVICES) {
      for (const theatre of [false, true]) {
        const layout = computeLayout(vp, { theatre });
        const { eject, bigScreen, hatch, theme, language } = layout.regions;
        const at = `${vp.cssWidth}x${vp.cssHeight}${theatre ? ' theatre' : ''}`;
        if (!theatre) {
          expect(new Set([eject.h, bigScreen.h, hatch.h]).size, at).toBe(1);
          expect(new Set([eject.y, bigScreen.y, hatch.y]).size, at).toBe(1);
          expect([theme.w, theme.h], at).toEqual([language.w, language.h]);
        }
        for (const key of [eject, bigScreen, hatch]) expect(Math.min(key.w, key.h) * layout.cssPerArt, at).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

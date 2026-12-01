import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FONT_FAMILY } from '../../skeleton/src/console/art/font';
import {
  FONT_FACE_STYLE_ID,
  FONT_FILES,
  FONT_WEIGHTS,
  fontFaceCss,
  installFontFaces,
} from '../../skeleton/src/console/font-face';

// Feature: Olinek Pixel in the DOM: the @font-face rules for the settings panel and the guide.

const ROOT_CSS = `@font-face {
  font-family: "Olinek Pixel";
  font-style: normal;
  font-weight: 400;
  font-display: block;
  src: url("/fonts/olinek-pixel-regular.ttf") format("truetype");
}
@font-face {
  font-family: "Olinek Pixel";
  font-style: normal;
  font-weight: 700;
  font-display: block;
  src: url("/fonts/olinek-pixel-bold.ttf") format("truetype");
}`;

/** Just enough of a Document for `installFontFaces`: getElementById, createElement and head.appendChild. */
function fakeDocument() {
  interface FakeElement {
    readonly tagName: string;
    id: string;
    textContent: string | null;
  }
  const appended: FakeElement[] = [];
  const doc = {
    head: {
      appendChild: (el: FakeElement) => {
        appended.push(el);
        return el;
      },
    },
    getElementById: (id: string) => appended.find((el) => el.id === id) ?? null,
    createElement: (tagName: string): FakeElement => ({ tagName, id: '', textContent: null }),
  };
  return { doc: doc as unknown as Document, appended };
}

describe('font files', () => {
  it('lives under fonts/ at the site base, one TrueType file per cut', () => {
    expect(FONT_FILES).toEqual({ regular: 'fonts/olinek-pixel-regular.ttf', bold: 'fonts/olinek-pixel-bold.ttf' });
    expect(FONT_WEIGHTS).toEqual({ regular: 400, bold: 700 });
    expect(Object.isFrozen(FONT_FILES)).toBe(true);
  });
});

describe('fontFaceCss', () => {
  it('writes two @font-face rules, regular 400 and bold 700, display block, for a site at the domain root', () => {
    expect(fontFaceCss('/')).toBe(ROOT_CSS);
    expect(FONT_FAMILY).toBe('Olinek Pixel');
  });

  it('loads the files under the GitHub Pages base', () => {
    const css = fontFaceCss('/kiroween-2026/');
    expect(css).toBe(ROOT_CSS.replaceAll('url("/fonts/', 'url("/kiroween-2026/fonts/'));
    expect(css.match(/@font-face/g)).toHaveLength(2);
    expect(css).toContain('src: url("/kiroween-2026/fonts/olinek-pixel-regular.ttf") format("truetype");');
    expect(css).toContain('src: url("/kiroween-2026/fonts/olinek-pixel-bold.ttf") format("truetype");');
  });

  it('adds a missing trailing slash to the base', () => {
    expect(fontFaceCss('/kiroween-2026')).toBe(fontFaceCss('/kiroween-2026/'));
  });
});

describe('installFontFaces', () => {
  it('adds one <style id="sk-font-face"> with the rules to the head', () => {
    const { doc, appended } = fakeDocument();
    installFontFaces(doc, '/kiroween-2026/');
    expect(appended).toHaveLength(1);
    expect(appended[0]).toEqual({ tagName: 'style', id: FONT_FACE_STYLE_ID, textContent: fontFaceCss('/kiroween-2026/') });
    expect(FONT_FACE_STYLE_ID).toBe('sk-font-face');
  });

  it('is idempotent: a second install adds nothing', () => {
    const { doc, appended } = fakeDocument();
    installFontFaces(doc, '/');
    installFontFaces(doc, '/');
    installFontFaces(doc, '/other/');
    expect(appended).toHaveLength(1);
    expect(appended[0]?.textContent).toBe(ROOT_CSS);
  });
});

describe('font-face.ts', () => {
  it('is browser code: no Node built-in and no build-time module', () => {
    const source = readFileSync(resolve('skeleton/src/console/font-face.ts'), 'utf8');
    const imports = [...source.matchAll(/^import[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
    expect(imports).toEqual(['./art/font']);
  });
});

/**
 * The Olinek Pixel font in the DOM: the paths of the two TrueType files the
 * build writes (`skeleton/font/`), the `@font-face` rules that load them, and
 * a one-time install of those rules into a document. Browser code: no Node API.
 *
 * `font-display: block` keeps the text invisible for the short moment the
 * file loads (it is preloaded by every page and precached by the service
 * worker), so the panel never flashes in a fallback face.
 */
import { FONT_FAMILY, type FontCut } from './art/font';

/** Each cut's file, relative to the site base. */
export const FONT_FILES: Readonly<Record<FontCut, string>> = Object.freeze({
  regular: 'fonts/olinek-pixel-regular.ttf',
  bold: 'fonts/olinek-pixel-bold.ttf',
});

/** The CSS `font-weight` of each cut. */
export const FONT_WEIGHTS: Readonly<Record<FontCut, number>> = Object.freeze({ regular: 400, bold: 700 });

/** The id of the `<style>` element `installFontFaces` adds. */
export const FONT_FACE_STYLE_ID = 'sk-font-face';

/** The cuts in a fixed order: regular, then bold. */
const CUTS: readonly FontCut[] = ['regular', 'bold'];

/** A Vite base (`/`, `/kiroween-2026/`) with exactly one trailing slash. */
function withSlash(base: string): string {
  return base.endsWith('/') ? base : `${base}/`;
}

/**
 * Two `@font-face` rules for `FONT_FAMILY`: weight 400 (regular) and 700
 * (bold), `font-display: block`, each loading its TrueType file under `base`.
 */
export function fontFaceCss(base: string): string {
  const root = withSlash(base);
  return CUTS.map((cut) =>
    [
      '@font-face {',
      `  font-family: "${FONT_FAMILY}";`,
      '  font-style: normal;',
      `  font-weight: ${FONT_WEIGHTS[cut]};`,
      '  font-display: block;',
      `  src: url("${root}${FONT_FILES[cut]}") format("truetype");`,
      '}',
    ].join('\n'),
  ).join('\n');
}

/**
 * Add the `@font-face` rules to `doc.head` as one `<style id="sk-font-face">`.
 * Idempotent: a second call (another view, a hot reload) adds nothing.
 */
export function installFontFaces(doc: Document, base: string): void {
  if (doc.getElementById(FONT_FACE_STYLE_ID) !== null) return;
  const style = doc.createElement('style');
  style.id = FONT_FACE_STYLE_ID;
  style.textContent = fontFaceCss(base);
  doc.head.appendChild(style);
}

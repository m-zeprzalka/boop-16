/**
 * The Olinek Pixel TrueType files, built from the same pixel data the canvas
 * draws (`skeleton/src/console/art/font.ts`), one per cut. Build time only:
 * the Vite plugin serves them in dev and writes them in the build.
 */
import { FONT_FAMILY, FONT_METRICS, NOTDEF_GLYPH, glyphTable, type FontCut } from '../src/console/art/font';
import { FONT_FILES } from '../src/console/font-face';
import { encodeTtf, type TtfFontSpec } from './ttf';

/** The copyright notice (`name` ID 0): the LICENSE holder. */
export const FONT_COPYRIGHT = 'Copyright (c) 2026 m-zeprzalka';

/** The license description (`name` ID 13). */
export const FONT_LICENSE = 'MIT License';

/** `OS/2.achVendID`. */
export const FONT_VENDOR_ID = 'OLNK';

/** The font revision ("Version 1.000"). */
export const FONT_REVISION = 1;

/** One font file the build writes, at `fileName` under the site base. */
export interface FontFile {
  readonly fileName: string;
  readonly source: Uint8Array;
  readonly contentType: 'font/ttf';
}

/** The encoder spec of one cut. */
export function fontSpec(cut: FontCut): TtfFontSpec {
  return {
    family: FONT_FAMILY,
    style: cut === 'bold' ? 'Bold' : 'Regular',
    revision: FONT_REVISION,
    copyright: FONT_COPYRIGHT,
    license: FONT_LICENSE,
    vendorId: FONT_VENDOR_ID,
    metrics: FONT_METRICS,
    notdef: NOTDEF_GLYPH,
    glyphs: glyphTable(cut),
  };
}

let cached: readonly FontFile[] | undefined;

/** Both font files, regular first. Encoded once, then cached. */
export function fontFiles(): readonly FontFile[] {
  cached ??= Object.freeze(
    (['regular', 'bold'] as const).map((cut) =>
      Object.freeze({ fileName: FONT_FILES[cut], source: encodeTtf(fontSpec(cut)), contentType: 'font/ttf' as const }),
    ),
  );
  return cached;
}

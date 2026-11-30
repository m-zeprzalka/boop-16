import { describe, expect, it } from 'vitest';
import {
  ASCENT,
  CAP_HEIGHT,
  DESCENT,
  FONT_CHARS,
  FONT_FAMILY,
  NOTDEF_GLYPH,
  X_HEIGHT,
  glyphTable,
  type FontCut,
  type Glyph,
} from '../../skeleton/src/console/art/font';
import { FONT_FILES } from '../../skeleton/src/console/font-face';
import { FONT_COPYRIGHT, FONT_LICENSE, fontFiles, fontSpec } from '../../skeleton/font/font-files';
import { encodeTtf, type TtfFontSpec, type TtfGlyph } from '../../skeleton/font/ttf';
import {
  checksum,
  hasUnicodeRangeBit,
  readCmapFormat4,
  readCmapRecords,
  readFont,
  readGlyph,
  readHead,
  readHhea,
  readHmtx,
  readLoca,
  readMaxp,
  readNames,
  readOs2,
  readPost,
  windingNumber,
  type TtfFont,
} from '../helpers/ttf-reader';

// Feature: Olinek Pixel in the DOM: the TrueType files built from the pixel data.

const PX = 100;
const CUTS: readonly FontCut[] = ['regular', 'bold'];
const EXPECTED_TAGS = ['OS/2', 'cmap', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post'];

const fileOf = (cut: FontCut): Uint8Array => {
  const file = fontFiles().find((f) => f.fileName === FONT_FILES[cut]);
  if (file === undefined) throw new Error(`no file for ${cut}`);
  return file.source;
};

/** The glyph ID of a character, through the Windows (3, 1) cmap. */
function cmapOf(font: TtfFont): ReadonlyMap<number, number> {
  const record = readCmapRecords(font).find((r) => r.platformId === 3 && r.encodingId === 1);
  if (record === undefined) throw new Error('no (3, 1) cmap');
  return readCmapFormat4(font, record.offset).map;
}

const cp = (ch: string): number => ch.codePointAt(0) as number;

/** The first and last ink columns of a glyph, or undefined when it is blank. */
function inkColumns(glyph: Pick<Glyph, 'rows'>): { first: number; last: number } | undefined {
  let first = Infinity;
  let last = -Infinity;
  for (const row of glyph.rows) {
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== '#') continue;
      first = Math.min(first, c);
      last = Math.max(last, c);
    }
  }
  return first === Infinity ? undefined : { first, last };
}

/**
 * Re-rasterise a glyph outline: the winding number at the centre of every
 * pixel of the cell (and a one-pixel margin around it), sampled in font units.
 * Returns the mismatches against the bitmap: ink must wind -1, clear 0.
 */
function rasterMismatches(font: TtfFont, glyphId: number, glyph: Pick<Glyph, 'rows' | 'width'>): string[] {
  const outline = readGlyph(font, glyphId);
  const bad: string[] = [];
  for (let r = -1; r <= ASCENT + DESCENT; r++) {
    for (let c = -1; c <= glyph.width; c++) {
      const winding = windingNumber(outline.contours, (c + 0.5) * PX, (ASCENT - r - 0.5) * PX);
      const expected = glyph.rows[r]?.[c] === '#' ? -1 : 0;
      if (winding !== expected) bad.push(`(${c}, ${r}): ${winding}, expected ${expected}`);
    }
  }
  return bad;
}

describe.each(CUTS)('the %s TrueType file', (cut) => {
  const bytes = fileOf(cut);
  const font = readFont(bytes);
  const table = glyphTable(cut);
  const cmap = cmapOf(font);
  const head = readHead(font);
  const maxp = readMaxp(font);
  const hhea = readHhea(font);
  const os2 = readOs2(font);
  const hmtx = readHmtx(font);
  const bold = cut === 'bold';

  it('has a valid table directory: TrueType outlines, the ten tables sorted by tag, 4-byte aligned, no overlap', () => {
    const { directory } = font;
    expect(directory.sfntVersion).toBe(0x00010000);
    expect(directory.numTables).toBe(EXPECTED_TAGS.length);
    expect(directory.records.map((r) => r.tag)).toEqual(EXPECTED_TAGS);
    // searchRange = 16 * (largest power of 2 <= numTables), entrySelector its log2.
    expect(directory.searchRange).toBe(16 * 8);
    expect(directory.entrySelector).toBe(3);
    expect(directory.rangeShift).toBe(directory.numTables * 16 - directory.searchRange);

    const byOffset = [...directory.records].sort((a, b) => a.offset - b.offset);
    let end = 12 + directory.numTables * 16;
    for (const record of byOffset) {
      expect(record.offset % 4, record.tag).toBe(0);
      expect(record.offset, record.tag).toBeGreaterThanOrEqual(end);
      // Padding between tables is zero.
      expect([...bytes.subarray(end, record.offset)].every((b) => b === 0), record.tag).toBe(true);
      end = record.offset + record.length;
    }
    expect(bytes.length).toBe(Math.ceil(end / 4) * 4);
  });

  it('has the right checksum on every table, and the whole file sums to 0xB1B0AFBA', () => {
    for (const record of font.directory.records) {
      const data = new Uint8Array(font.table(record.tag));
      // head is summed with checkSumAdjustment zeroed.
      if (record.tag === 'head') data.fill(0, 8, 12);
      expect(checksum(data), record.tag).toBe(record.checksum);
    }
    expect(checksum(bytes)).toBe(0xb1b0afba);
    const zeroed = new Uint8Array(bytes);
    const headAt = font.directory.records.find((r) => r.tag === 'head')?.offset ?? -1;
    zeroed.fill(0, headAt + 8, headAt + 12);
    expect((0xb1b0afba - checksum(zeroed)) >>> 0).toBe(head.checkSumAdjustment);
  });

  it('has a valid head: magic, 1000 units per em, version 1.0, bold bit, loca format, box of all glyphs', () => {
    expect(head.version).toBe(0x00010000);
    expect(head.magicNumber).toBe(0x5f0f3cf5);
    expect(head.unitsPerEm).toBe(1000);
    expect(head.fontRevision).toBe(1);
    expect(head.flags & 0b11).toBe(0b11);
    expect(head.macStyle).toBe(bold ? 1 : 0);
    expect(head.glyphDataFormat).toBe(0);
    expect(head.indexToLocFormat).toBe(font.table('loca').length === (maxp.numGlyphs + 1) * 2 ? 0 : 1);
    expect(head.created).toBe(head.modified);
    expect(head.created).toBeGreaterThan(0n);

    const glyphs = Array.from({ length: maxp.numGlyphs }, (_, id) => readGlyph(font, id)).filter((g) => g.contours.length > 0);
    expect(head.xMin).toBe(Math.min(...glyphs.map((g) => g.xMin)));
    expect(head.yMin).toBe(Math.min(...glyphs.map((g) => g.yMin)));
    expect(head.xMax).toBe(Math.max(...glyphs.map((g) => g.xMax)));
    expect(head.yMax).toBe(Math.max(...glyphs.map((g) => g.yMax)));
    // The cell: up to the accent row (1000) and down to the descender (-200).
    expect(head.yMax).toBe(ASCENT * PX);
    expect(head.yMin).toBe(-DESCENT * PX);
  });

  it('has one glyph per covered character plus .notdef (maxp 1.0, no instructions)', () => {
    expect(maxp.version).toBe(0x00010000);
    expect(maxp.numGlyphs).toBe(FONT_CHARS.length + 1);
    expect(maxp.maxZones).toBe(2);
    expect(maxp.maxSizeOfInstructions).toBe(0);
    const glyphs = Array.from({ length: maxp.numGlyphs }, (_, id) => readGlyph(font, id));
    expect(maxp.maxPoints).toBe(Math.max(...glyphs.map((g) => g.contours.flat().length)));
    expect(maxp.maxContours).toBe(Math.max(...glyphs.map((g) => g.contours.length)));
  });

  it('maps every character of the font, and nothing else, through format 4 for Unicode (0, 3) and Windows (3, 1)', () => {
    const records = readCmapRecords(font);
    expect(records.map((r) => [r.platformId, r.encodingId])).toEqual([
      [0, 3],
      [3, 1],
    ]);
    expect(records[0]?.offset).toBe(records[1]?.offset);
    const sub = readCmapFormat4(font, records[1]?.offset ?? 0);
    expect(sub.language).toBe(0);
    const segCount = sub.segCountX2 / 2;
    const pow = 2 ** Math.floor(Math.log2(segCount));
    expect(sub.searchRange).toBe(2 * pow);
    expect(sub.entrySelector).toBe(Math.log2(pow));
    expect(sub.rangeShift).toBe(sub.segCountX2 - sub.searchRange);
    expect(sub.length).toBe(16 + segCount * 8);
    expect(sub.endCodes[segCount - 1]).toBe(0xffff);
    expect(sub.startCodes[segCount - 1]).toBe(0xffff);
    for (let s = 1; s < segCount; s++) expect(sub.startCodes[s]).toBeGreaterThan(sub.endCodes[s - 1] as number);

    expect(cmap.size).toBe(FONT_CHARS.length);
    const ids = new Set<number>();
    for (const ch of FONT_CHARS) {
      const id = cmap.get(cp(ch));
      expect(id, JSON.stringify(ch)).toBeDefined();
      expect(id).toBeGreaterThan(0);
      expect(id).toBeLessThan(maxp.numGlyphs);
      ids.add(id as number);
    }
    expect(ids.size).toBe(FONT_CHARS.length);
    for (const missing of ['é', 'ß', '中', '\u0000']) expect(cmap.get(cp(missing))).toBeUndefined();
  });

  it('gives every glyph its advance (advance * 100) and its left side bearing (xMin)', () => {
    expect(hhea.numberOfHMetrics).toBe(maxp.numGlyphs);
    expect(hmtx[0]).toEqual({ advance: NOTDEF_GLYPH.advance * PX, lsb: (inkColumns(NOTDEF_GLYPH)?.first ?? 0) * PX });
    for (const ch of FONT_CHARS) {
      const glyph = table.get(ch) as Glyph;
      const id = cmap.get(cp(ch)) as number;
      const metrics = hmtx[id];
      const outline = readGlyph(font, id);
      const ink = inkColumns(glyph);
      expect(metrics?.advance, JSON.stringify(ch)).toBe(glyph.advance * PX);
      if (ink === undefined) {
        expect(outline.contours, JSON.stringify(ch)).toHaveLength(0);
        expect(outline.byteLength).toBe(0);
        expect(metrics?.lsb).toBe(0);
      } else {
        expect(metrics?.lsb, JSON.stringify(ch)).toBe(outline.xMin);
        expect(outline.xMin, JSON.stringify(ch)).toBe(ink.first * PX);
        expect(outline.xMax, JSON.stringify(ch)).toBe((ink.last + 1) * PX);
      }
    }
    // The spaces are empty glyphs as wide as their drawing plus the tracking.
    for (const space of [' ', ' ']) {
      const id = cmap.get(cp(space)) as number;
      expect(readGlyph(font, id).contours).toHaveLength(0);
      expect(hmtx[id]?.advance).toBe((table.get(space) as Glyph).advance * PX);
    }
  });

  it('has the line metrics of the pixel grid in hhea', () => {
    expect(hhea.version).toBe(0x00010000);
    expect(hhea.ascender).toBe(1000);
    expect(hhea.descender).toBe(-200);
    expect(hhea.lineGap).toBe(0);
    expect(hhea.metricDataFormat).toBe(0);
    expect(hhea.caretSlopeRise).toBe(1);
    expect(hhea.caretSlopeRun).toBe(0);
    expect(hhea.advanceWidthMax).toBe(Math.max(...hmtx.map((m) => m.advance)));
    const inked = hmtx
      .map((m, id) => ({ ...m, glyph: readGlyph(font, id) }))
      .filter((g) => g.glyph.contours.length > 0);
    expect(hhea.minLeftSideBearing).toBe(Math.min(...inked.map((g) => g.lsb)));
    expect(hhea.minRightSideBearing).toBe(Math.min(...inked.map((g) => g.advance - g.lsb - (g.glyph.xMax - g.glyph.xMin))));
    expect(hhea.xMaxExtent).toBe(Math.max(...inked.map((g) => g.lsb + (g.glyph.xMax - g.glyph.xMin))));
  });

  it('has OS/2 version 4 with the typo metrics, cap height, x-height, weight and style bits', () => {
    expect(os2.version).toBe(4);
    expect(os2.usWeightClass).toBe(bold ? 700 : 400);
    expect(os2.usWidthClass).toBe(5);
    expect(os2.fsType).toBe(0);
    // USE_TYPO_METRICS (bit 7) and REGULAR (bit 6) or BOLD (bit 5).
    expect(os2.fsSelection).toBe(bold ? 0x80 | 0x20 : 0x80 | 0x40);
    expect(os2.sTypoAscender).toBe(1000);
    expect(os2.sTypoDescender).toBe(-200);
    expect(os2.sTypoLineGap).toBe(0);
    expect(os2.usWinAscent).toBe(1000);
    expect(os2.usWinDescent).toBe(200);
    expect(os2.sCapHeight).toBe(CAP_HEIGHT * PX);
    expect(os2.sxHeight).toBe(X_HEIGHT * PX);
    expect(os2.achVendID).toBe('OLNK');
    expect(os2.usDefaultChar).toBe(0);
    expect(os2.usBreakChar).toBe(0x20);
    const codes = FONT_CHARS.map(cp);
    expect(os2.usFirstCharIndex).toBe(Math.min(...codes));
    expect(os2.usLastCharIndex).toBe(Math.max(...codes));
    const advances = hmtx.map((m) => m.advance).filter((a) => a > 0);
    expect(os2.xAvgCharWidth).toBe(Math.round(advances.reduce((s, a) => s + a, 0) / advances.length));
    // Basic Latin, Latin-1 Supplement (ó, °, ×), Latin Extended-A (ą ł ś...), General Punctuation, Arrows.
    for (const bit of [0, 1, 2, 31, 37]) expect(hasUnicodeRangeBit(os2, bit), `bit ${bit}`).toBe(true);
    for (const bit of [7, 9, 38]) expect(hasUnicodeRangeBit(os2, bit), `bit ${bit}`).toBe(false);
  });

  it('draws the capitals, the x-height and the descenders where the metrics say', () => {
    const box = (ch: string) => readGlyph(font, cmap.get(cp(ch)) as number);
    expect(box('H').yMax).toBe(os2.sCapHeight);
    expect(box('H').yMin).toBe(0);
    expect(box('x').yMax).toBe(os2.sxHeight);
    expect(box('x').yMin).toBe(0);
    expect(box('g').yMin).toBe(hhea.descender);
    expect(box('Ó').yMax).toBe(hhea.ascender);
  });

  it('has the family, style, version, PostScript name, copyright and license in the name table', () => {
    const style = bold ? 'Bold' : 'Regular';
    const ps = `OlinekPixel-${style}`;
    const expected = new Map<number, string>([
      [0, FONT_COPYRIGHT],
      [1, FONT_FAMILY],
      [2, style],
      [4, `${FONT_FAMILY} ${style}`],
      [5, 'Version 1.000'],
      [6, ps],
      [13, FONT_LICENSE],
    ]);
    expect(FONT_COPYRIGHT).toBe('Copyright (c) 2026 m-zeprzalka');
    expect(FONT_LICENSE).toBe('MIT License');
    expect(FONT_FAMILY).toBe('Olinek Pixel');

    const names = readNames(font);
    const windows = names.filter((n) => n.platformId === 3 && n.encodingId === 1 && n.languageId === 0x0409);
    const mac = names.filter((n) => n.platformId === 1 && n.encodingId === 0 && n.languageId === 0);
    for (const records of [windows, mac]) {
      const byId = new Map(records.map((n) => [n.nameId, n.text]));
      for (const [id, text] of expected) expect(byId.get(id), `name ${id}`).toBe(text);
      expect(byId.get(3)).toContain(ps);
    }
    // Records sorted by platform, encoding, language, name ID.
    const keys = names.map((n) => [n.platformId, n.encodingId, n.languageId, n.nameId]);
    const sorted = [...keys].sort((a, b) => a.reduce((d, v, i) => d || v - (b[i] as number), 0));
    expect(keys).toEqual(sorted);
  });

  it('has post format 3 (no glyph names) with an underline one clear px under the baseline', () => {
    const post = readPost(font);
    expect(post.version).toBe(0x00030000);
    expect(post.italicAngle).toBe(0);
    expect(post.isFixedPitch).toBe(0);
    expect(post.underlinePosition).toBe(-100);
    expect(post.underlineThickness).toBe(100);
  });

  it('has loca offsets that ascend, end at the glyf length and are 4-byte aligned', () => {
    const loca = readLoca(font);
    expect(loca).toHaveLength(maxp.numGlyphs + 1);
    expect(loca[0]).toBe(0);
    for (let i = 1; i < loca.length; i++) expect(loca[i]).toBeGreaterThanOrEqual(loca[i - 1] as number);
    expect(loca[loca.length - 1]).toBe(font.table('glyf').length);
    for (const offset of loca) expect(offset % 4).toBe(0);
  });

  it('has simple glyphs of on-curve points only, no instructions, and a header box that fits the points', () => {
    for (let id = 0; id < maxp.numGlyphs; id++) {
      const glyph = readGlyph(font, id);
      expect(glyph.instructionLength).toBe(0);
      const points = glyph.contours.flat();
      for (const p of points) {
        expect(p.onCurve).toBe(true);
        expect(Number.isInteger(p.x / PX)).toBe(true);
        expect(Number.isInteger(p.y / PX)).toBe(true);
      }
      if (points.length === 0) continue;
      expect(glyph.xMin).toBe(Math.min(...points.map((p) => p.x)));
      expect(glyph.yMin).toBe(Math.min(...points.map((p) => p.y)));
      expect(glyph.xMax).toBe(Math.max(...points.map((p) => p.x)));
      expect(glyph.yMax).toBe(Math.max(...points.map((p) => p.y)));
      // The record ends where loca says (up to 3 bytes of padding).
      const loca = readLoca(font);
      expect((loca[id + 1] as number) - (loca[id] as number) - glyph.byteLength).toBeLessThan(4);
    }
  });

  it('re-rasterises every glyph outline (nonzero, pixel centres) to exactly its bitmap', () => {
    expect(rasterMismatches(font, 0, NOTDEF_GLYPH)).toEqual([]);
    for (const ch of FONT_CHARS) {
      const glyph = table.get(ch) as Glyph;
      expect(rasterMismatches(font, cmap.get(cp(ch)) as number, glyph), JSON.stringify(ch)).toEqual([]);
    }
  });

  it('is deterministic and cached', () => {
    expect(encodeTtf(fontSpec(cut))).toEqual(bytes);
    expect(fontFiles()).toBe(fontFiles());
  });
});

describe('fontFiles', () => {
  it('builds both cuts as font/ttf at the paths the @font-face rules load', () => {
    expect(fontFiles().map((f) => [f.fileName, f.contentType])).toEqual([
      ['fonts/olinek-pixel-regular.ttf', 'font/ttf'],
      ['fonts/olinek-pixel-bold.ttf', 'font/ttf'],
    ]);
    expect(fileOf('regular')).not.toEqual(fileOf('bold'));
  });
});

describe('encodeTtf on synthetic fonts', () => {
  /** A checkerboard glyph: every ink pixel is its own square, so the outlines are big. */
  const checker = (width: number, phase: number): TtfGlyph => ({
    rows: Array.from({ length: 12 }, (_, r) => Array.from({ length: width }, (_, c) => ((r + c + phase) % 2 === 0 ? '#' : '.')).join('')),
    advance: width + 1,
  });
  const spec = (glyphs: ReadonlyMap<string, TtfGlyph>): TtfFontSpec => ({
    ...fontSpec('regular'),
    glyphs,
  });

  it('switches to long loca offsets when the glyf table outgrows the short format, and still round-trips', () => {
    const glyphs = new Map<string, TtfGlyph>();
    for (let i = 0; i < 48; i++) glyphs.set(String.fromCharCode(0x41 + i), checker(48, i));
    const font = readFont(encodeTtf(spec(glyphs)));
    expect(font.table('glyf').length).toBeGreaterThan(0x1fffe);
    expect(readHead(font).indexToLocFormat).toBe(1);
    expect(checksum(font.bytes)).toBe(0xb1b0afba);
    const cmap = cmapOf(font);
    for (const [ch, glyph] of [...glyphs].slice(0, 3)) {
      expect(rasterMismatches(font, cmap.get(cp(ch)) as number, { rows: glyph.rows, width: 48 })).toEqual([]);
    }
  });

  it('splits the cmap into segments where the code points jump', () => {
    const glyphs = new Map<string, TtfGlyph>([
      ['b', checker(2, 0)],
      ['a', checker(2, 1)],
      ['z', checker(3, 0)],
      ['→', checker(1, 0)],
    ]);
    const font = readFont(encodeTtf(spec(glyphs)));
    const record = readCmapRecords(font)[1];
    const sub = readCmapFormat4(font, record?.offset ?? 0);
    expect(sub.startCodes).toEqual([cp('a'), cp('z'), cp('→'), 0xffff]);
    expect(sub.endCodes).toEqual([cp('b'), cp('z'), cp('→'), 0xffff]);
    // Glyph IDs follow code point order.
    expect([...sub.map]).toEqual([
      [cp('a'), 1],
      [cp('b'), 2],
      [cp('z'), 3],
      [cp('→'), 4],
    ]);
  });

  it('rejects a glyph of the wrong height and a character outside the BMP', () => {
    const short = new Map<string, TtfGlyph>([['a', { rows: ['#'], advance: 2 }]]);
    expect(() => encodeTtf(spec(short))).toThrow(RangeError);
    const astral = new Map<string, TtfGlyph>([['\u{1F47B}', checker(2, 0)]]);
    expect(() => encodeTtf(spec(astral))).toThrow(RangeError);
  });
});

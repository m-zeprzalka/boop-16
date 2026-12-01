/**
 * A minimal TrueType encoder for pixel fonts: every glyph is a bitmap whose
 * outline (`outline.ts`) becomes a simple `glyf` glyph of straight on-curve
 * edges. Build time only (pure code, no dependency, nothing shipped to the
 * browser but the files it writes).
 *
 * ## Tables
 * `head`, `hhea`, `maxp` (1.0), `OS/2` (version 4), `hmtx`, `cmap` (one
 * format 4 subtable for the BMP, listed as Unicode 0/3 and Windows 3/1),
 * `loca`, `glyf`, `name` (Windows, and Macintosh Roman for ASCII strings) and
 * `post` (format 3, no glyph names). No hinting, no `kern`/`GPOS` (the font
 * has no kerning) and no `gasp`: the outlines sit on whole pixels, so at a
 * whole number of device px per font px they render as crisp squares anyway.
 *
 * ## Units
 * One font px is `UNITS_PER_PIXEL` = 100 units, so the em of `metrics.em`
 * font px is 1000 units. The baseline lies between the last ascent row and
 * the first descent row: the top edge of row `r` is at
 * `y = (metrics.ascent - r) * 100`. A glyph's left edge (column 0) is x = 0;
 * its advance is `advance * 100` and its left side bearing is its `xMin`.
 *
 * Glyph 0 is `.notdef`; the other glyphs follow in code point order, one per
 * character. Empty glyphs (a space) have no contours and no `glyf` data. The
 * output is deterministic: the same spec gives the same bytes.
 */
import { traceOutline, type Contour } from './outline';

/** Font units per font px. */
export const UNITS_PER_PIXEL = 100;

/** The checksum the whole file sums to once `head.checkSumAdjustment` is set. */
export const CHECKSUM_MAGIC = 0xb1b0afba;

/** `head.magicNumber`. */
export const HEAD_MAGIC = 0x5f0f3cf5;

/** `OS/2.fsSelection` bits. */
export const FS_SELECTION = Object.freeze({ BOLD: 1 << 5, REGULAR: 1 << 6, USE_TYPO_METRICS: 1 << 7 });

/** The `name` IDs this encoder writes. */
export const NAME_ID = Object.freeze({
  COPYRIGHT: 0,
  FAMILY: 1,
  SUBFAMILY: 2,
  UNIQUE_ID: 3,
  FULL_NAME: 4,
  VERSION: 5,
  POSTSCRIPT_NAME: 6,
  LICENSE: 13,
});

/** One glyph: `rows` of `#` (ink) and `.` (clear), row 0 at the top, and its advance in font px. */
export interface TtfGlyph {
  readonly rows: readonly string[];
  readonly advance: number;
}

/** The vertical metrics of the pixel grid, in font px (`FONT_METRICS` has this shape). */
export interface TtfMetrics {
  /** The em: unitsPerEm is `em * UNITS_PER_PIXEL`. */
  readonly em: number;
  /** Rows above the baseline. */
  readonly ascent: number;
  /** Rows below the baseline. Every glyph has `ascent + descent` rows. */
  readonly descent: number;
  readonly capHeight: number;
  readonly xHeight: number;
}

/** Everything the encoder needs for one font file. */
export interface TtfFontSpec {
  /** The family name (`name` ID 1), e.g. "Olinek Pixel". */
  readonly family: string;
  /** The style: sets the subfamily name, `usWeightClass`, `fsSelection` and `macStyle`. */
  readonly style: 'Regular' | 'Bold';
  /** The font revision, e.g. 1 for "Version 1.000". */
  readonly revision: number;
  /** `name` ID 0. */
  readonly copyright: string;
  /** `name` ID 13, the license description. */
  readonly license: string;
  /** `OS/2.achVendID`: four printable ASCII characters. */
  readonly vendorId: string;
  readonly metrics: TtfMetrics;
  /** Glyph 0, drawn for a character the font does not have. */
  readonly notdef: TtfGlyph;
  /** Every character the font maps (one BMP code point each) and its glyph. */
  readonly glyphs: ReadonlyMap<string, TtfGlyph>;
  /** `head.created` and `head.modified`; a fixed date by default, so builds are reproducible. */
  readonly date?: Date;
}

/** The default `head` date: 2026-01-01T00:00:00Z. */
export const DEFAULT_FONT_DATE = new Date(Date.UTC(2026, 0, 1));

// ---------------------------------------------------------------------------
// Bytes

/** A growable big-endian byte buffer. */
class Writer {
  private bytes = new Uint8Array(256);
  private view = new DataView(this.bytes.buffer);
  length = 0;

  private reserve(n: number): void {
    if (this.length + n <= this.bytes.length) return;
    let size = this.bytes.length * 2;
    while (size < this.length + n) size *= 2;
    const grown = new Uint8Array(size);
    grown.set(this.bytes.subarray(0, this.length));
    this.bytes = grown;
    this.view = new DataView(grown.buffer);
  }

  u8(value: number): this {
    this.reserve(1);
    this.view.setUint8(this.length, value);
    this.length += 1;
    return this;
  }
  i8(value: number): this {
    this.reserve(1);
    this.view.setInt8(this.length, value);
    this.length += 1;
    return this;
  }
  u16(value: number): this {
    this.reserve(2);
    this.view.setUint16(this.length, value);
    this.length += 2;
    return this;
  }
  i16(value: number): this {
    this.reserve(2);
    this.view.setInt16(this.length, value);
    this.length += 2;
    return this;
  }
  u32(value: number): this {
    this.reserve(4);
    this.view.setUint32(this.length, value >>> 0);
    this.length += 4;
    return this;
  }
  i32(value: number): this {
    this.reserve(4);
    this.view.setInt32(this.length, value);
    this.length += 4;
    return this;
  }
  /** A 64-bit signed integer (LONGDATETIME). */
  i64(value: number): this {
    const big = BigInt(Math.trunc(value));
    this.reserve(8);
    this.view.setBigInt64(this.length, big);
    this.length += 8;
    return this;
  }
  /** Four ASCII characters (a tag). */
  tag(text: string): this {
    if (!/^[\x20-\x7e]{4}$/.test(text)) throw new RangeError(`not a 4-character tag: ${JSON.stringify(text)}`);
    for (let i = 0; i < 4; i++) this.u8(text.charCodeAt(i));
    return this;
  }
  raw(data: Uint8Array): this {
    this.reserve(data.length);
    this.bytes.set(data, this.length);
    this.length += data.length;
    return this;
  }
  /** Zero bytes up to the next multiple of `n`. */
  pad(n: number): this {
    while (this.length % n !== 0) this.u8(0);
    return this;
  }
  /** A 16.16 fixed-point number. */
  fixed(value: number): this {
    return this.i32(Math.round(value * 65536));
  }
  done(): Uint8Array {
    return this.bytes.slice(0, this.length);
  }
}

/** The TrueType checksum: the sum of the big-endian uint32 words, the data zero-padded to 4 bytes. */
export function tableChecksum(data: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const word = ((data[i] ?? 0) << 24) | ((data[i + 1] ?? 0) << 16) | ((data[i + 2] ?? 0) << 8) | (data[i + 3] ?? 0);
    sum = (sum + (word >>> 0)) >>> 0;
  }
  return sum;
}

/** The largest power of two that is at most `n` (n >= 1), and its log2. */
function floorPow2(n: number): { pow: number; log: number } {
  let pow = 1;
  let log = 0;
  while (pow * 2 <= n) {
    pow *= 2;
    log += 1;
  }
  return { pow, log };
}

// ---------------------------------------------------------------------------
// Glyphs

/** One glyph ready for the tables: its outline in font units and its metrics. */
interface EncodedGlyph {
  readonly contours: readonly (readonly { x: number; y: number }[])[];
  readonly advance: number;
  readonly xMin: number;
  readonly yMin: number;
  readonly xMax: number;
  readonly yMax: number;
  readonly pointCount: number;
}

/** The outline of a bitmap glyph, in font units (y up, baseline at 0). */
function encodeGlyph(glyph: TtfGlyph, metrics: TtfMetrics, label: string): EncodedGlyph {
  const cellH = metrics.ascent + metrics.descent;
  if (glyph.rows.length !== cellH) {
    throw new RangeError(`glyph ${label} has ${glyph.rows.length} rows, the cell has ${cellH}`);
  }
  if (!Number.isInteger(glyph.advance) || glyph.advance < 0) {
    throw new RangeError(`glyph ${label} has advance ${glyph.advance}`);
  }
  const outline: readonly Contour[] = traceOutline(glyph.rows);
  // The outline's y = 0 is the bottom edge of the last row: `descent` px below the baseline.
  const contours = outline.map((contour) =>
    contour.map((p) => ({ x: p.x * UNITS_PER_PIXEL, y: (p.y - metrics.descent) * UNITS_PER_PIXEL })),
  );
  const points = contours.flat();
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const empty = points.length === 0;
  return {
    contours,
    advance: glyph.advance * UNITS_PER_PIXEL,
    xMin: empty ? 0 : Math.min(...xs),
    yMin: empty ? 0 : Math.min(...ys),
    xMax: empty ? 0 : Math.max(...xs),
    yMax: empty ? 0 : Math.max(...ys),
    pointCount: points.length,
  };
}

/** `glyf` flag bits. */
const ON_CURVE = 0x01;
const X_SHORT = 0x02;
const Y_SHORT = 0x04;
const REPEAT = 0x08;
const X_SAME_OR_POSITIVE = 0x10;
const Y_SAME_OR_POSITIVE = 0x20;

/** The flag bits and coordinate bytes of one delta: zero (no bytes), short (one byte) or long (int16). */
function delta(d: number, short: number, sameOrPositive: number): { flag: number; bytes: number[] } {
  if (d === 0) return { flag: sameOrPositive, bytes: [] };
  if (Math.abs(d) <= 255) return { flag: short | (d > 0 ? sameOrPositive : 0), bytes: [Math.abs(d)] };
  if (d < -32768 || d > 32767) throw new RangeError(`coordinate delta ${d} out of range`);
  return { flag: 0, bytes: [(d >> 8) & 0xff, d & 0xff] };
}

/** One simple glyph's `glyf` record (no instructions), unpadded; empty for a glyph without contours. */
function glyfRecord(glyph: EncodedGlyph): Uint8Array {
  if (glyph.contours.length === 0) return new Uint8Array(0);
  const w = new Writer();
  w.i16(glyph.contours.length).i16(glyph.xMin).i16(glyph.yMin).i16(glyph.xMax).i16(glyph.yMax);
  let end = -1;
  for (const contour of glyph.contours) {
    end += contour.length;
    w.u16(end);
  }
  w.u16(0); // instructionLength

  const flags: number[] = [];
  const xBytes: number[] = [];
  const yBytes: number[] = [];
  let x = 0;
  let y = 0;
  for (const p of glyph.contours.flat()) {
    const dx = delta(p.x - x, X_SHORT, X_SAME_OR_POSITIVE);
    const dy = delta(p.y - y, Y_SHORT, Y_SAME_OR_POSITIVE);
    flags.push(ON_CURVE | dx.flag | dy.flag);
    xBytes.push(...dx.bytes);
    yBytes.push(...dy.bytes);
    x = p.x;
    y = p.y;
  }
  // Runs of the same flag: the flag with REPEAT, then how many more times it repeats.
  for (let i = 0; i < flags.length; ) {
    const flag = flags[i] as number;
    let run = 1;
    while (i + run < flags.length && flags[i + run] === flag && run < 256) run++;
    if (run > 1) w.u8(flag | REPEAT).u8(run - 1);
    else w.u8(flag);
    i += run;
  }
  for (const b of xBytes) w.u8(b);
  for (const b of yBytes) w.u8(b);
  return w.done();
}

// ---------------------------------------------------------------------------
// Unicode ranges (OS/2.ulUnicodeRange): the blocks a pixel font is likely to touch.

const UNICODE_RANGE_BITS: ReadonlyArray<readonly [start: number, end: number, bit: number]> = [
  [0x0000, 0x007f, 0], // Basic Latin
  [0x0080, 0x00ff, 1], // Latin-1 Supplement
  [0x0100, 0x017f, 2], // Latin Extended-A
  [0x0180, 0x024f, 3], // Latin Extended-B
  [0x0250, 0x02af, 4], // IPA Extensions
  [0x02b0, 0x02ff, 5], // Spacing Modifier Letters
  [0x0300, 0x036f, 6], // Combining Diacritical Marks
  [0x0370, 0x03ff, 7], // Greek and Coptic
  [0x0400, 0x04ff, 9], // Cyrillic
  [0x1e00, 0x1eff, 29], // Latin Extended Additional
  [0x2000, 0x206f, 31], // General Punctuation
  [0x2070, 0x209f, 32], // Superscripts and Subscripts
  [0x20a0, 0x20cf, 33], // Currency Symbols
  [0x2100, 0x214f, 35], // Letterlike Symbols
  [0x2150, 0x218f, 36], // Number Forms
  [0x2190, 0x21ff, 37], // Arrows
  [0x2200, 0x22ff, 38], // Mathematical Operators
  [0x2500, 0x257f, 43], // Box Drawing
  [0x2580, 0x259f, 44], // Block Elements
  [0x25a0, 0x25ff, 45], // Geometric Shapes
  [0x2600, 0x26ff, 46], // Miscellaneous Symbols
];

/** The four `ulUnicodeRange` words for a set of code points. */
export function unicodeRanges(codePoints: Iterable<number>): [number, number, number, number] {
  const words: [number, number, number, number] = [0, 0, 0, 0];
  for (const cp of codePoints) {
    const range = UNICODE_RANGE_BITS.find(([start, end]) => cp >= start && cp <= end);
    if (range === undefined) continue;
    const bit = range[2];
    words[bit >> 5] = ((words[bit >> 5] as number) | (1 << (bit & 31))) >>> 0;
  }
  return words;
}

// ---------------------------------------------------------------------------
// Tables

/** Seconds from 1904-01-01T00:00:00Z (the TrueType epoch) to `date`. */
function longDateTime(date: Date): number {
  return Math.floor(date.getTime() / 1000) + 2_082_844_800;
}

/** A Mac Roman byte string for ASCII text, or undefined when the text is not plain ASCII. */
function macRoman(text: string): Uint8Array | undefined {
  if (!/^[\x20-\x7e]*$/.test(text)) return undefined;
  return Uint8Array.from(text, (ch) => ch.charCodeAt(0));
}

/** UTF-16BE bytes of a string. */
function utf16be(text: string): Uint8Array {
  const out = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    out[i * 2] = unit >> 8;
    out[i * 2 + 1] = unit & 0xff;
  }
  return out;
}

/** The PostScript name: the family without spaces, a hyphen, the style ("OlinekPixel-Regular"). */
export function postScriptName(family: string, style: string): string {
  return `${family.replace(/[^\x21-\x7e]|[[\](){}<>/%]/g, '')}-${style}`;
}

/** The version string of a revision ("Version 1.000"). */
export function versionString(revision: number): string {
  return `Version ${revision.toFixed(3)}`;
}

/** The `name` records the encoder writes, by name ID. */
export function nameStrings(font: TtfFontSpec): ReadonlyMap<number, string> {
  const ps = postScriptName(font.family, font.style);
  const version = versionString(font.revision);
  return new Map([
    [NAME_ID.COPYRIGHT, font.copyright],
    [NAME_ID.FAMILY, font.family],
    [NAME_ID.SUBFAMILY, font.style],
    [NAME_ID.UNIQUE_ID, `${font.revision.toFixed(3)};${font.vendorId};${ps}`],
    [NAME_ID.FULL_NAME, `${font.family} ${font.style}`],
    [NAME_ID.VERSION, version],
    [NAME_ID.POSTSCRIPT_NAME, ps],
    [NAME_ID.LICENSE, font.license],
  ]);
}

function nameTable(font: TtfFontSpec): Uint8Array {
  const strings = nameStrings(font);
  // Sorted by platform, encoding, language, name ID.
  const records: { platform: number; encoding: number; language: number; nameId: number; data: Uint8Array }[] = [];
  for (const [nameId, text] of strings) {
    const roman = macRoman(text);
    if (roman !== undefined) records.push({ platform: 1, encoding: 0, language: 0, nameId, data: roman });
  }
  for (const [nameId, text] of strings) {
    records.push({ platform: 3, encoding: 1, language: 0x0409, nameId, data: utf16be(text) });
  }
  const w = new Writer();
  w.u16(0).u16(records.length).u16(6 + records.length * 12);
  let offset = 0;
  for (const r of records) {
    w.u16(r.platform).u16(r.encoding).u16(r.language).u16(r.nameId).u16(r.data.length).u16(offset);
    offset += r.data.length;
  }
  for (const r of records) w.raw(r.data);
  return w.done();
}

/** A `cmap` with one format 4 subtable, shared by the Unicode (0, 3) and Windows (3, 1) records. */
function cmapTable(codeToGlyph: ReadonlyArray<readonly [code: number, glyph: number]>): Uint8Array {
  // Runs of consecutive code points with consecutive glyph IDs share one segment (idDelta only).
  const segments: { start: number; end: number; delta: number }[] = [];
  for (const [code, glyph] of codeToGlyph) {
    const last = segments[segments.length - 1];
    const d = (glyph - code) & 0xffff;
    if (last !== undefined && last.end + 1 === code && last.delta === d) last.end = code;
    else segments.push({ start: code, end: code, delta: d });
  }
  segments.push({ start: 0xffff, end: 0xffff, delta: 1 });

  const segCount = segments.length;
  const { pow, log } = floorPow2(segCount);
  const searchRange = pow * 2;
  const sub = new Writer();
  sub.u16(4).u16(16 + segCount * 8).u16(0);
  sub.u16(segCount * 2).u16(searchRange).u16(log).u16(segCount * 2 - searchRange);
  for (const s of segments) sub.u16(s.end);
  sub.u16(0); // reservedPad
  for (const s of segments) sub.u16(s.start);
  for (const s of segments) sub.u16(s.delta);
  for (let i = 0; i < segCount; i++) sub.u16(0); // idRangeOffset
  const subtable = sub.done();

  const w = new Writer();
  w.u16(0).u16(2);
  w.u16(0).u16(3).u32(4 + 2 * 8);
  w.u16(3).u16(1).u32(4 + 2 * 8);
  w.raw(subtable);
  return w.done();
}

// ---------------------------------------------------------------------------
// The font

/** The table tags in the recommended file order for a TrueType font. */
const FILE_ORDER = ['head', 'hhea', 'maxp', 'OS/2', 'hmtx', 'cmap', 'loca', 'glyf', 'name', 'post'] as const;
type TableTag = (typeof FILE_ORDER)[number];

/** Encode a pixel font as a TrueType file. */
export function encodeTtf(font: TtfFontSpec): Uint8Array {
  const { metrics } = font;
  if (!/^[\x20-\x7e]{4}$/.test(font.vendorId)) throw new RangeError(`vendor ID must be 4 ASCII characters: ${font.vendorId}`);
  const bold = font.style === 'Bold';
  const unitsPerEm = metrics.em * UNITS_PER_PIXEL;
  const ascender = metrics.ascent * UNITS_PER_PIXEL;
  const descender = -metrics.descent * UNITS_PER_PIXEL;

  // Glyph order: .notdef, then one glyph per character in code point order.
  const chars = [...font.glyphs.keys()].map((ch) => {
    const cp = ch.codePointAt(0);
    if (cp === undefined || [...ch].length !== 1 || cp > 0xfffe) {
      throw new RangeError(`each glyph needs one BMP character, got ${JSON.stringify(ch)}`);
    }
    return { ch, cp };
  });
  chars.sort((a, b) => a.cp - b.cp);
  const glyphs: EncodedGlyph[] = [
    encodeGlyph(font.notdef, metrics, '.notdef'),
    ...chars.map(({ ch }) => encodeGlyph(font.glyphs.get(ch) as TtfGlyph, metrics, JSON.stringify(ch))),
  ];
  const numGlyphs = glyphs.length;
  if (numGlyphs > 0xffff) throw new RangeError(`too many glyphs: ${numGlyphs}`);
  const inked = glyphs.filter((g) => g.contours.length > 0);
  if (inked.length === 0) throw new RangeError('the font has no ink');

  // glyf and loca: every record padded to 4 bytes.
  const glyf = new Writer();
  const offsets: number[] = [];
  for (const glyph of glyphs) {
    offsets.push(glyf.length);
    glyf.raw(glyfRecord(glyph)).pad(4);
  }
  offsets.push(glyf.length);
  const longLoca = glyf.length / 2 > 0xffff;
  const loca = new Writer();
  for (const offset of offsets) {
    if (longLoca) loca.u32(offset);
    else loca.u16(offset / 2);
  }

  const xMin = Math.min(...inked.map((g) => g.xMin));
  const yMin = Math.min(...inked.map((g) => g.yMin));
  const xMax = Math.max(...inked.map((g) => g.xMax));
  const yMax = Math.max(...inked.map((g) => g.yMax));
  const date = longDateTime(font.date ?? DEFAULT_FONT_DATE);

  const head = new Writer()
    .u32(0x00010000)
    .fixed(font.revision)
    .u32(0) // checkSumAdjustment, set last
    .u32(HEAD_MAGIC)
    .u16(0b1011) // baseline at y = 0, lsb at x = 0 (lsb = xMin), integer ppem
    .u16(unitsPerEm)
    .i64(date)
    .i64(date)
    .i16(xMin)
    .i16(yMin)
    .i16(xMax)
    .i16(yMax)
    .u16(bold ? 1 : 0) // macStyle
    .u16(metrics.em) // lowestRecPPEM: one device px per font px
    .i16(2) // fontDirectionHint (deprecated, 2)
    .i16(longLoca ? 1 : 0)
    .i16(0)
    .done();

  const advances = glyphs.map((g) => g.advance);
  const hhea = new Writer()
    .u32(0x00010000)
    .i16(ascender)
    .i16(descender)
    .i16(0) // lineGap
    .u16(Math.max(...advances))
    .i16(Math.min(...inked.map((g) => g.xMin)))
    .i16(Math.min(...inked.map((g) => g.advance - g.xMax)))
    .i16(Math.max(...inked.map((g) => g.xMax)))
    .i16(1) // caretSlopeRise
    .i16(0) // caretSlopeRun
    .i16(0) // caretOffset
    .i16(0)
    .i16(0)
    .i16(0)
    .i16(0)
    .i16(0) // metricDataFormat
    .u16(numGlyphs)
    .done();

  const maxp = new Writer()
    .u32(0x00010000)
    .u16(numGlyphs)
    .u16(Math.max(...glyphs.map((g) => g.pointCount)))
    .u16(Math.max(...glyphs.map((g) => g.contours.length)))
    .u16(0) // maxCompositePoints
    .u16(0) // maxCompositeContours
    .u16(2) // maxZones
    .u16(0) // maxTwilightPoints
    .u16(0) // maxStorage
    .u16(0) // maxFunctionDefs
    .u16(0) // maxInstructionDefs
    .u16(0) // maxStackElements
    .u16(0) // maxSizeOfInstructions
    .u16(0) // maxComponentElements
    .u16(0) // maxComponentDepth
    .done();

  const codePoints = chars.map((c) => c.cp);
  const nonZero = advances.filter((a) => a > 0);
  const [range1, range2, range3, range4] = unicodeRanges(codePoints);
  const px = UNITS_PER_PIXEL;
  const os2 = new Writer()
    .u16(4)
    .i16(Math.round(nonZero.reduce((s, a) => s + a, 0) / Math.max(1, nonZero.length))) // xAvgCharWidth
    .u16(bold ? 700 : 400)
    .u16(5) // usWidthClass: medium
    .u16(0) // fsType: installable
    .i16(6 * px) // ySubscriptXSize
    .i16(6 * px) // ySubscriptYSize
    .i16(0) // ySubscriptXOffset
    .i16(1 * px) // ySubscriptYOffset (down)
    .i16(6 * px) // ySuperscriptXSize
    .i16(6 * px) // ySuperscriptYSize
    .i16(0) // ySuperscriptXOffset
    .i16(4 * px) // ySuperscriptYOffset
    .i16(1 * px) // yStrikeoutSize: one font px
    .i16(Math.ceil(metrics.xHeight / 2) * px) // yStrikeoutPosition: the middle row of the lowercase body
    .i16(0) // sFamilyClass
    .raw(new Uint8Array(10)) // PANOSE: any
    .u32(range1)
    .u32(range2)
    .u32(range3)
    .u32(range4)
    .tag(font.vendorId)
    .u16(FS_SELECTION.USE_TYPO_METRICS | (bold ? FS_SELECTION.BOLD : FS_SELECTION.REGULAR))
    .u16(Math.min(...codePoints))
    .u16(Math.min(0xffff, Math.max(...codePoints)))
    .i16(ascender) // sTypoAscender
    .i16(descender) // sTypoDescender
    .i16(0) // sTypoLineGap
    .u16(Math.max(ascender, yMax)) // usWinAscent
    .u16(Math.max(-descender, -yMin)) // usWinDescent
    .u32(0b11) // ulCodePageRange1: Latin 1 (1252), Latin 2 (1250)
    .u32(0) // ulCodePageRange2
    .i16(metrics.xHeight * px)
    .i16(metrics.capHeight * px)
    .u16(0) // usDefaultChar: .notdef
    .u16(0x20) // usBreakChar
    .u16(0) // usMaxContext: no layout features
    .done();

  const hmtx = new Writer();
  for (const g of glyphs) hmtx.u16(g.advance).i16(g.contours.length > 0 ? g.xMin : 0);

  const post = new Writer()
    .u32(0x00030000)
    .fixed(0) // italicAngle
    .i16(-1 * px) // underlinePosition: the top of the underline, one clear px under the baseline
    .i16(1 * px) // underlineThickness
    .u32(0) // isFixedPitch
    .u32(0)
    .u32(0)
    .u32(0)
    .u32(0)
    .done();

  const tables: Record<TableTag, Uint8Array> = {
    head,
    hhea,
    maxp,
    'OS/2': os2,
    hmtx: hmtx.done(),
    cmap: cmapTable(chars.map(({ cp }, i) => [cp, i + 1] as const)),
    loca: loca.done(),
    glyf: glyf.done(),
    name: nameTable(font),
    post,
  };
  return assemble(tables);
}

/** The table directory and the tables, 4-byte aligned, with every checksum and `head.checkSumAdjustment` set. */
function assemble(tables: Readonly<Record<TableTag, Uint8Array>>): Uint8Array {
  const tags = [...FILE_ORDER];
  const numTables = tags.length;
  const { pow, log } = floorPow2(numTables);
  const directorySize = 12 + numTables * 16;

  // Offsets in file order.
  const offsets = new Map<TableTag, number>();
  let offset = directorySize;
  for (const tag of tags) {
    offsets.set(tag, offset);
    offset += Math.ceil(tables[tag].length / 4) * 4;
  }

  const w = new Writer();
  w.u32(0x00010000).u16(numTables).u16(pow * 16).u16(log).u16(numTables * 16 - pow * 16);
  // The directory is sorted by tag (byte order).
  for (const tag of [...tags].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    const data = tables[tag];
    w.tag(tag).u32(tableChecksum(data)).u32(offsets.get(tag) as number).u32(data.length);
  }
  for (const tag of tags) w.raw(tables[tag]).pad(4);
  const file = w.done();

  const headOffset = offsets.get('head') as number;
  const adjustment = (CHECKSUM_MAGIC - tableChecksum(file)) >>> 0;
  new DataView(file.buffer, file.byteOffset, file.byteLength).setUint32(headOffset + 8, adjustment);
  return file;
}

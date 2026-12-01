/**
 * A minimal TrueType reader for the tests: the table directory and the
 * tables the font encoder writes, read back independently of the encoder
 * (no import from `skeleton/font/`), plus a nonzero-winding sampler to
 * re-rasterise glyph outlines.
 */

/** One table directory entry. */
export interface TableRecord {
  readonly tag: string;
  readonly checksum: number;
  readonly offset: number;
  readonly length: number;
}

/** The offset table and the table directory, in file order of the directory. */
export interface TtfDirectory {
  readonly sfntVersion: number;
  readonly numTables: number;
  readonly searchRange: number;
  readonly entrySelector: number;
  readonly rangeShift: number;
  readonly records: readonly TableRecord[];
}

/** A parsed font: the raw bytes, its directory and a table accessor. */
export interface TtfFont {
  readonly bytes: Uint8Array;
  readonly directory: TtfDirectory;
  /** The table's bytes (without padding); throws when it is missing. */
  table(tag: string): Uint8Array;
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function tagAt(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + 4));
}

/** The sum of big-endian uint32 words, zero-padded to 4 bytes (the TrueType checksum). */
export function checksum(bytes: Uint8Array): number {
  const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
  padded.set(bytes);
  const view = viewOf(padded);
  let sum = 0;
  for (let i = 0; i < padded.length; i += 4) sum = (sum + view.getUint32(i)) >>> 0;
  return sum;
}

export function readFont(bytes: Uint8Array): TtfFont {
  const view = viewOf(bytes);
  const numTables = view.getUint16(4);
  const records: TableRecord[] = [];
  for (let i = 0; i < numTables; i++) {
    const at = 12 + i * 16;
    records.push({
      tag: tagAt(bytes, at),
      checksum: view.getUint32(at + 4),
      offset: view.getUint32(at + 8),
      length: view.getUint32(at + 12),
    });
  }
  const directory: TtfDirectory = {
    sfntVersion: view.getUint32(0),
    numTables,
    searchRange: view.getUint16(6),
    entrySelector: view.getUint16(8),
    rangeShift: view.getUint16(10),
    records,
  };
  return {
    bytes,
    directory,
    table(tag) {
      const record = records.find((r) => r.tag === tag);
      if (record === undefined) throw new Error(`no ${tag} table`);
      return bytes.subarray(record.offset, record.offset + record.length);
    },
  };
}

// ---------------------------------------------------------------------------
// Tables

export interface HeadTable {
  readonly version: number;
  readonly fontRevision: number;
  readonly checkSumAdjustment: number;
  readonly magicNumber: number;
  readonly flags: number;
  readonly unitsPerEm: number;
  readonly created: bigint;
  readonly modified: bigint;
  readonly xMin: number;
  readonly yMin: number;
  readonly xMax: number;
  readonly yMax: number;
  readonly macStyle: number;
  readonly lowestRecPPEM: number;
  readonly fontDirectionHint: number;
  readonly indexToLocFormat: number;
  readonly glyphDataFormat: number;
}

export function readHead(font: TtfFont): HeadTable {
  const v = viewOf(font.table('head'));
  return {
    version: v.getUint32(0),
    fontRevision: v.getInt32(4) / 65536,
    checkSumAdjustment: v.getUint32(8),
    magicNumber: v.getUint32(12),
    flags: v.getUint16(16),
    unitsPerEm: v.getUint16(18),
    created: v.getBigInt64(20),
    modified: v.getBigInt64(28),
    xMin: v.getInt16(36),
    yMin: v.getInt16(38),
    xMax: v.getInt16(40),
    yMax: v.getInt16(42),
    macStyle: v.getUint16(44),
    lowestRecPPEM: v.getUint16(46),
    fontDirectionHint: v.getInt16(48),
    indexToLocFormat: v.getInt16(50),
    glyphDataFormat: v.getInt16(52),
  };
}

export interface HheaTable {
  readonly version: number;
  readonly ascender: number;
  readonly descender: number;
  readonly lineGap: number;
  readonly advanceWidthMax: number;
  readonly minLeftSideBearing: number;
  readonly minRightSideBearing: number;
  readonly xMaxExtent: number;
  readonly caretSlopeRise: number;
  readonly caretSlopeRun: number;
  readonly metricDataFormat: number;
  readonly numberOfHMetrics: number;
}

export function readHhea(font: TtfFont): HheaTable {
  const v = viewOf(font.table('hhea'));
  return {
    version: v.getUint32(0),
    ascender: v.getInt16(4),
    descender: v.getInt16(6),
    lineGap: v.getInt16(8),
    advanceWidthMax: v.getUint16(10),
    minLeftSideBearing: v.getInt16(12),
    minRightSideBearing: v.getInt16(14),
    xMaxExtent: v.getInt16(16),
    caretSlopeRise: v.getInt16(18),
    caretSlopeRun: v.getInt16(20),
    metricDataFormat: v.getInt16(32),
    numberOfHMetrics: v.getUint16(34),
  };
}

export interface MaxpTable {
  readonly version: number;
  readonly numGlyphs: number;
  readonly maxPoints: number;
  readonly maxContours: number;
  readonly maxZones: number;
  readonly maxSizeOfInstructions: number;
}

export function readMaxp(font: TtfFont): MaxpTable {
  const v = viewOf(font.table('maxp'));
  return {
    version: v.getUint32(0),
    numGlyphs: v.getUint16(4),
    maxPoints: v.getUint16(6),
    maxContours: v.getUint16(8),
    maxZones: v.getUint16(14),
    maxSizeOfInstructions: v.getUint16(26),
  };
}

export interface Os2Table {
  readonly version: number;
  readonly xAvgCharWidth: number;
  readonly usWeightClass: number;
  readonly usWidthClass: number;
  readonly fsType: number;
  readonly yStrikeoutSize: number;
  readonly yStrikeoutPosition: number;
  readonly ulUnicodeRange: readonly [number, number, number, number];
  readonly achVendID: string;
  readonly fsSelection: number;
  readonly usFirstCharIndex: number;
  readonly usLastCharIndex: number;
  readonly sTypoAscender: number;
  readonly sTypoDescender: number;
  readonly sTypoLineGap: number;
  readonly usWinAscent: number;
  readonly usWinDescent: number;
  readonly sxHeight: number;
  readonly sCapHeight: number;
  readonly usDefaultChar: number;
  readonly usBreakChar: number;
}

export function readOs2(font: TtfFont): Os2Table {
  const bytes = font.table('OS/2');
  const v = viewOf(bytes);
  return {
    version: v.getUint16(0),
    xAvgCharWidth: v.getInt16(2),
    usWeightClass: v.getUint16(4),
    usWidthClass: v.getUint16(6),
    fsType: v.getUint16(8),
    yStrikeoutSize: v.getInt16(26),
    yStrikeoutPosition: v.getInt16(28),
    ulUnicodeRange: [v.getUint32(42), v.getUint32(46), v.getUint32(50), v.getUint32(54)],
    achVendID: tagAt(bytes, 58),
    fsSelection: v.getUint16(62),
    usFirstCharIndex: v.getUint16(64),
    usLastCharIndex: v.getUint16(66),
    sTypoAscender: v.getInt16(68),
    sTypoDescender: v.getInt16(70),
    sTypoLineGap: v.getInt16(72),
    usWinAscent: v.getUint16(74),
    usWinDescent: v.getUint16(76),
    sxHeight: v.getInt16(86),
    sCapHeight: v.getInt16(88),
    usDefaultChar: v.getUint16(90),
    usBreakChar: v.getUint16(92),
  };
}

/** True when bit `bit` (0..127) of the four `ulUnicodeRange` words is set. */
export function hasUnicodeRangeBit(os2: Os2Table, bit: number): boolean {
  return (((os2.ulUnicodeRange[bit >> 5] ?? 0) >>> (bit & 31)) & 1) === 1;
}

/** Advance width and left side bearing of every glyph. */
export function readHmtx(font: TtfFont): { advance: number; lsb: number }[] {
  const { numberOfHMetrics } = readHhea(font);
  const { numGlyphs } = readMaxp(font);
  const v = viewOf(font.table('hmtx'));
  const out: { advance: number; lsb: number }[] = [];
  for (let i = 0; i < numGlyphs; i++) {
    if (i < numberOfHMetrics) out.push({ advance: v.getUint16(i * 4), lsb: v.getInt16(i * 4 + 2) });
    else {
      const last = out[numberOfHMetrics - 1]?.advance ?? 0;
      out.push({ advance: last, lsb: v.getInt16(numberOfHMetrics * 4 + (i - numberOfHMetrics) * 2) });
    }
  }
  return out;
}

/** One `cmap` encoding record. */
export interface CmapRecord {
  readonly platformId: number;
  readonly encodingId: number;
  readonly offset: number;
}

/** A format 4 subtable: its header fields and every mapped code point (0xFFFF excluded). */
export interface CmapFormat4 {
  readonly format: number;
  readonly length: number;
  readonly language: number;
  readonly segCountX2: number;
  readonly searchRange: number;
  readonly entrySelector: number;
  readonly rangeShift: number;
  readonly endCodes: readonly number[];
  readonly startCodes: readonly number[];
  readonly map: ReadonlyMap<number, number>;
}

export function readCmapRecords(font: TtfFont): CmapRecord[] {
  const v = viewOf(font.table('cmap'));
  const count = v.getUint16(2);
  return Array.from({ length: count }, (_, i) => ({
    platformId: v.getUint16(4 + i * 8),
    encodingId: v.getUint16(6 + i * 8),
    offset: v.getUint32(8 + i * 8),
  }));
}

/** The format 4 subtable at `offset` in the `cmap` table. */
export function readCmapFormat4(font: TtfFont, offset: number): CmapFormat4 {
  const cmap = font.table('cmap');
  const v = viewOf(cmap);
  const format = v.getUint16(offset);
  if (format !== 4) throw new Error(`cmap subtable at ${offset} is format ${format}`);
  const segCountX2 = v.getUint16(offset + 6);
  const segCount = segCountX2 / 2;
  const endAt = offset + 14;
  const startAt = endAt + segCountX2 + 2;
  const deltaAt = startAt + segCountX2;
  const rangeAt = deltaAt + segCountX2;
  const endCodes: number[] = [];
  const startCodes: number[] = [];
  const map = new Map<number, number>();
  for (let s = 0; s < segCount; s++) {
    const end = v.getUint16(endAt + s * 2);
    const start = v.getUint16(startAt + s * 2);
    const delta = v.getUint16(deltaAt + s * 2);
    const rangeOffset = v.getUint16(rangeAt + s * 2);
    endCodes.push(end);
    startCodes.push(start);
    for (let code = start; code <= end && code !== 0xffff; code++) {
      let glyph: number;
      if (rangeOffset === 0) glyph = (code + delta) & 0xffff;
      else {
        const at = rangeAt + s * 2 + rangeOffset + (code - start) * 2;
        const raw = v.getUint16(at);
        glyph = raw === 0 ? 0 : (raw + delta) & 0xffff;
      }
      if (glyph !== 0) map.set(code, glyph);
    }
  }
  return {
    format,
    length: v.getUint16(offset + 2),
    language: v.getUint16(offset + 4),
    segCountX2,
    searchRange: v.getUint16(offset + 8),
    entrySelector: v.getUint16(offset + 10),
    rangeShift: v.getUint16(offset + 12),
    endCodes,
    startCodes,
    map,
  };
}

/** The `glyf` offsets from `loca` (numGlyphs + 1 entries, in bytes). */
export function readLoca(font: TtfFont): number[] {
  const { indexToLocFormat } = readHead(font);
  const { numGlyphs } = readMaxp(font);
  const v = viewOf(font.table('loca'));
  return Array.from({ length: numGlyphs + 1 }, (_, i) =>
    indexToLocFormat === 0 ? v.getUint16(i * 2) * 2 : v.getUint32(i * 4),
  );
}

/** One outline point in font units. */
export interface OutlinePoint {
  readonly x: number;
  readonly y: number;
  readonly onCurve: boolean;
}

/** A simple glyph read back from `glyf`. An empty glyph has no contours and a zero box. */
export interface SimpleGlyph {
  /** The record length in `glyf` (0 for an empty glyph), before padding. */
  readonly byteLength: number;
  readonly xMin: number;
  readonly yMin: number;
  readonly xMax: number;
  readonly yMax: number;
  readonly instructionLength: number;
  readonly contours: readonly (readonly OutlinePoint[])[];
}

export function readGlyph(font: TtfFont, glyphId: number): SimpleGlyph {
  const loca = readLoca(font);
  const start = loca[glyphId];
  const end = loca[glyphId + 1];
  if (start === undefined || end === undefined) throw new Error(`no glyph ${glyphId}`);
  const glyf = font.table('glyf');
  if (start === end) return { byteLength: 0, xMin: 0, yMin: 0, xMax: 0, yMax: 0, instructionLength: 0, contours: [] };
  const v = viewOf(glyf.subarray(start, end));
  const numberOfContours = v.getInt16(0);
  if (numberOfContours < 0) throw new Error(`glyph ${glyphId} is composite`);
  const endPts = Array.from({ length: numberOfContours }, (_, i) => v.getUint16(10 + i * 2));
  const pointCount = (endPts[endPts.length - 1] ?? -1) + 1;
  let at = 10 + numberOfContours * 2;
  const instructionLength = v.getUint16(at);
  at += 2 + instructionLength;

  const flags: number[] = [];
  while (flags.length < pointCount) {
    const flag = v.getUint8(at++);
    flags.push(flag);
    if (flag & 0x08) {
      const repeat = v.getUint8(at++);
      for (let i = 0; i < repeat; i++) flags.push(flag);
    }
  }
  if (flags.length !== pointCount) throw new Error(`glyph ${glyphId}: flag repeat runs past the last point`);
  const coords = (short: number, same: number): number[] => {
    const out: number[] = [];
    let value = 0;
    for (const flag of flags) {
      if (flag & short) {
        const d = v.getUint8(at++);
        value += flag & same ? d : -d;
      } else if (!(flag & same)) {
        value += v.getInt16(at);
        at += 2;
      }
      out.push(value);
    }
    return out;
  };
  const xs = coords(0x02, 0x10);
  const ys = coords(0x04, 0x20);
  const byteLength = at;
  const contours: OutlinePoint[][] = [];
  let first = 0;
  for (const last of endPts) {
    const contour: OutlinePoint[] = [];
    for (let i = first; i <= last; i++) {
      contour.push({ x: xs[i] as number, y: ys[i] as number, onCurve: ((flags[i] as number) & 1) === 1 });
    }
    contours.push(contour);
    first = last + 1;
  }
  return {
    byteLength,
    xMin: v.getInt16(2),
    yMin: v.getInt16(4),
    xMax: v.getInt16(6),
    yMax: v.getInt16(8),
    instructionLength,
    contours,
  };
}

/** One `name` record with its decoded string. */
export interface NameRecord {
  readonly platformId: number;
  readonly encodingId: number;
  readonly languageId: number;
  readonly nameId: number;
  readonly text: string;
}

export function readNames(font: TtfFont): NameRecord[] {
  const bytes = font.table('name');
  const v = viewOf(bytes);
  const count = v.getUint16(2);
  const storage = v.getUint16(4);
  const out: NameRecord[] = [];
  for (let i = 0; i < count; i++) {
    const at = 6 + i * 12;
    const platformId = v.getUint16(at);
    const length = v.getUint16(at + 8);
    const offset = v.getUint16(at + 10);
    const data = bytes.subarray(storage + offset, storage + offset + length);
    let text = '';
    if (platformId === 3 || platformId === 0) {
      for (let j = 0; j < data.length; j += 2) text += String.fromCharCode(((data[j] ?? 0) << 8) | (data[j + 1] ?? 0));
    } else {
      text = String.fromCharCode(...data);
    }
    out.push({ platformId, encodingId: v.getUint16(at + 2), languageId: v.getUint16(at + 4), nameId: v.getUint16(at + 6), text });
  }
  return out;
}

export interface PostTable {
  readonly version: number;
  readonly italicAngle: number;
  readonly underlinePosition: number;
  readonly underlineThickness: number;
  readonly isFixedPitch: number;
}

export function readPost(font: TtfFont): PostTable {
  const v = viewOf(font.table('post'));
  return {
    version: v.getUint32(0),
    italicAngle: v.getInt32(4) / 65536,
    underlinePosition: v.getInt16(8),
    underlineThickness: v.getInt16(10),
    isFixedPitch: v.getUint32(12),
  };
}

// ---------------------------------------------------------------------------
// Rasterising

/** A polygon point (only straight edges: every point on the curve). */
export interface PolyPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * The winding number of closed polygons around the point (`px`, `py`):
 * +1 for each counter-clockwise loop around it, -1 for each clockwise loop
 * (y up). Nonzero means filled.
 */
export function windingNumber(contours: readonly (readonly PolyPoint[])[], px: number, py: number): number {
  let winding = 0;
  for (const contour of contours) {
    for (let i = 0; i < contour.length; i++) {
      const a = contour[i] as PolyPoint;
      const b = contour[(i + 1) % contour.length] as PolyPoint;
      const side = (b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y);
      if (a.y <= py) {
        if (b.y > py && side > 0) winding++;
      } else if (b.y <= py && side < 0) {
        winding--;
      }
    }
  }
  return winding;
}

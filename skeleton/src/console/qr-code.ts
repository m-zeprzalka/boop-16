/**
 * A small QR code encoder (ISO/IEC 18004) for the parent link in the settings panel: byte
 * mode (the text as UTF-8), error correction level M (about 15% of the symbol may be
 * damaged), the smallest version 1-40 that holds the text, and the mask with the lowest
 * penalty score. Pure: no DOM, no dependency. The panel draws the modules as crisp squares
 * (`qrPath`) with a quiet zone of `QR_QUIET_ZONE` modules.
 *
 * The structure follows the standard: finder, timing and alignment patterns, the format
 * information (level M and the mask, BCH coded) and from version 7 the version information,
 * the data in Reed-Solomon blocks interleaved and placed in the two-column zigzag.
 */

/** The light modules round the symbol a scanner needs, in modules. */
export const QR_QUIET_ZONE = 4;
/** The largest version (177 x 177 modules). */
export const QR_MAX_VERSION = 40;

export interface QrCode {
  /** 1-40. */
  readonly version: number;
  /** Modules per side: 17 + 4 * version. */
  readonly size: number;
  /** The data mask, 0-7. */
  readonly mask: number;
  /** `modules[y][x]` is true for a dark module. */
  readonly modules: readonly (readonly boolean[])[];
}

/** Error correction codewords per block at level M, by version (index 0 unused). */
const ECC_PER_BLOCK_M: readonly number[] = [
  -1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28,
  28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
];
/** Reed-Solomon blocks at level M, by version (index 0 unused). */
const BLOCKS_M: readonly number[] = [
  -1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35,
  37, 38, 40, 43, 45, 47, 49,
];
/** The format information's two bits for level M. */
const LEVEL_M_BITS = 0b00;

/** The text as UTF-8 bytes (no TextEncoder needed). */
export function utf8Bytes(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return out;
}

/** The modules left for data and error correction in a symbol of `version` (all but the function patterns). */
export function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

/** The data codewords of `version` at level M. */
export function dataCodewords(version: number): number {
  return Math.floor(rawDataModules(version) / 8) - ECC_PER_BLOCK_M[version]! * BLOCKS_M[version]!;
}

/** Bits of the byte-mode character count in `version`. */
function countBits(version: number): number {
  return version <= 9 ? 8 : 16;
}

/** The most bytes `version` holds in byte mode at level M. */
export function byteCapacity(version: number): number {
  return Math.floor((dataCodewords(version) * 8 - 4 - countBits(version)) / 8);
}

// ----- Reed-Solomon over GF(2^8) with the polynomial 0x11D ------------------------------------

/** The product of two field elements. */
export function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

/** The generator polynomial of `degree` (its coefficients after the leading 1, highest first). */
export function rsGenerator(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j]!, root);
      if (j + 1 < result.length) result[j]! ^= result[j + 1]!;
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

/** The `degree` error correction codewords of `data`. */
export function rsRemainder(data: readonly number[], degree: number): number[] {
  const generator = rsGenerator(degree);
  const result = new Array<number>(degree).fill(0);
  for (const b of data) {
    const factor = b ^ result.shift()!;
    result.push(0);
    for (let i = 0; i < generator.length; i++) result[i]! ^= gfMultiply(generator[i]!, factor);
  }
  return result;
}

// ----- format and version information -----------------------------------------------------------

/** The 15 format bits for level M and `mask` (BCH(15,5), XOR 0x5412). */
export function formatBits(mask: number): number {
  const data = (LEVEL_M_BITS << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** The 18 version bits of `version` >= 7 (BCH(18,6)). */
export function versionBits(version: number): number {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

/** The centres of the alignment patterns on each axis. */
export function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const result = [6];
  for (let pos = 17 + 4 * version - 7; result.length < count; pos -= step) result.splice(1, 0, pos);
  return result;
}

const bit = (x: number, i: number): boolean => ((x >>> i) & 1) !== 0;

/** True when mask `mask` flips the module at (x, y). */
export function maskFlips(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

// ----- the symbol ------------------------------------------------------------------------------

/** The data codewords for `bytes` in `version`: the mode, the count, the bytes, the terminator and padding. */
function dataCodewordsFor(bytes: readonly number[], version: number): number[] {
  const bits: number[] = [];
  const put = (value: number, length: number): void => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, countBits(version));
  for (const b of bytes) put(b, 8);
  const capacity = dataCodewords(version) * 8;
  put(0, Math.min(4, capacity - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((acc, b) => (acc << 1) | b, 0));
  for (let pad = 0xec; out.length < dataCodewords(version); pad ^= 0xec ^ 0x11) out.push(pad);
  return out;
}

/** The final codeword sequence: the data split into blocks, each with its error correction, interleaved. */
export function interleavedCodewords(data: readonly number[], version: number): number[] {
  const blocks = BLOCKS_M[version]!;
  const ecc = ECC_PER_BLOCK_M[version]!;
  const raw = Math.floor(rawDataModules(version) / 8);
  const shortBlocks = blocks - (raw % blocks);
  const shortLen = Math.floor(raw / blocks);
  const all: number[][] = [];
  for (let i = 0, k = 0; i < blocks; i++) {
    const dat = data.slice(k, k + shortLen - ecc + (i < shortBlocks ? 0 : 1));
    k += dat.length;
    const check = rsRemainder(dat, ecc);
    if (i < shortBlocks) dat.push(0);
    all.push([...dat, ...check]);
  }
  const out: number[] = [];
  for (let i = 0; i < all[0]!.length; i++) {
    for (let j = 0; j < all.length; j++) {
      // The short blocks have no codeword in the padding column.
      if (i !== shortLen - ecc || j >= shortBlocks) out.push(all[j]![i]!);
    }
  }
  return out;
}

interface Grid {
  readonly size: number;
  readonly dark: boolean[][];
  readonly fixed: boolean[][];
}

function functionPatterns(version: number): Grid {
  const size = 17 + 4 * version;
  const dark = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, on: boolean): void => {
    dark[y]![x] = on;
    fixed[y]![x] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const align = alignmentPositions(version);
  const last = align.length - 1;
  for (let i = 0; i <= last; i++) {
    for (let j = 0; j <= last; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) set(align[i]! + dx, align[j]! + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }
  const grid = { size, dark, fixed };
  drawFormat(grid, 0); // reserves the format areas; drawn again with the chosen mask
  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, bit(bits, i));
      set(b, a, bit(bits, i));
    }
  }
  return grid;
}

function drawFormat(grid: Grid, mask: number): void {
  const { size, dark, fixed } = grid;
  const set = (x: number, y: number, on: boolean): void => {
    dark[y]![x] = on;
    fixed[y]![x] = true;
  };
  const bits = formatBits(mask);
  for (let i = 0; i <= 5; i++) set(8, i, bit(bits, i));
  set(8, 7, bit(bits, 6));
  set(8, 8, bit(bits, 7));
  set(7, 8, bit(bits, 8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(bits, i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(bits, i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(bits, i));
  set(8, size - 8, true); // the dark module
}

function placeCodewords(grid: Grid, codewords: readonly number[]): void {
  const { size, dark, fixed } = grid;
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // skip the vertical timing column
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!fixed[y]![x] && i < codewords.length * 8) {
          dark[y]![x] = bit(codewords[i >>> 3]!, 7 - (i & 7));
          i++;
        }
      }
    }
  }
}

function applyMask(grid: Grid, mask: number): void {
  for (let y = 0; y < grid.size; y++) {
    for (let x = 0; x < grid.size; x++) if (!grid.fixed[y]![x] && maskFlips(mask, x, y)) grid.dark[y]![x] = !grid.dark[y]![x];
  }
}

/**
 * The penalty score of a finished symbol (ISO/IEC 18004, 7.8.3): runs of five or more modules
 * of one colour, 2 x 2 blocks of one colour, finder-like patterns (1:1:3:1:1 with four light
 * modules on one side; outside the symbol counts as light) and the share of dark modules.
 */
export function penaltyScore(modules: readonly (readonly boolean[])[]): number {
  const size = modules.length;
  const at = (x: number, y: number): boolean => modules[y]![x]!;
  let score = 0;
  const finderLike = [true, false, true, true, true, false, true];
  const lines = (read: (i: number, j: number) => boolean): void => {
    for (let i = 0; i < size; i++) {
      let run = 1;
      for (let j = 1; j <= size; j++) {
        if (j < size && read(i, j) === read(i, j - 1)) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      // Finder-like patterns with four light modules before or after.
      const cell = (j: number): boolean => j >= 0 && j < size && read(i, j);
      for (let j = -4; j < size + 4; j++) {
        if (!finderLike.every((v, k) => cell(j + k) === v)) continue;
        const lightBefore = [1, 2, 3, 4].every((k) => !cell(j - k));
        const lightAfter = [7, 8, 9, 10].every((k) => !cell(j + k));
        if (lightBefore) score += 40;
        if (lightAfter) score += 40;
      }
    }
  };
  lines((i, j) => at(j, i));
  lines((i, j) => at(i, j));
  let dark = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (at(x, y)) dark++;
      if (x + 1 < size && y + 1 < size) {
        const c = at(x, y);
        if (at(x + 1, y) === c && at(x, y + 1) === c && at(x + 1, y + 1) === c) score += 3;
      }
    }
  }
  const total = size * size;
  score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return score;
}

export interface QrOptions {
  /** Use this mask (0-7) instead of the one with the lowest penalty. */
  readonly mask?: number;
  /** Use at least this version. */
  readonly minVersion?: number;
}

/**
 * The QR code of `text` (UTF-8, byte mode, level M) in the smallest version that holds it, or
 * null when it is longer than version 40 holds (2331 bytes).
 */
export function encodeQr(text: string, options: QrOptions = {}): QrCode | null {
  const bytes = utf8Bytes(typeof text === 'string' ? text : '');
  const first = Math.max(1, Math.min(QR_MAX_VERSION, Math.floor(options.minVersion ?? 1)));
  let version = 0;
  for (let v = first; v <= QR_MAX_VERSION; v++) {
    if (bytes.length <= byteCapacity(v)) {
      version = v;
      break;
    }
  }
  if (version === 0) return null;
  const codewords = interleavedCodewords(dataCodewordsFor(bytes, version), version);
  const build = (mask: number): Grid => {
    const grid = functionPatterns(version);
    placeCodewords(grid, codewords);
    applyMask(grid, mask);
    drawFormat(grid, mask);
    return grid;
  };
  let mask = options.mask !== undefined && Number.isInteger(options.mask) && options.mask >= 0 && options.mask <= 7 ? options.mask : -1;
  let best: Grid | null = mask >= 0 ? build(mask) : null;
  if (best === null) {
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const grid = build(m);
      const score = penaltyScore(grid.dark);
      if (score < bestScore) {
        best = grid;
        bestScore = score;
        mask = m;
      }
    }
  }
  const grid = best!;
  return { version, size: grid.size, mask, modules: grid.dark.map((row) => Object.freeze([...row])) };
}

/**
 * An SVG path of the dark modules, one rectangle per run of dark modules in a row, offset by the
 * quiet zone: draw it in a `viewBox` of `size + 2 * QR_QUIET_ZONE` units on a light square.
 */
export function qrPath(code: Pick<QrCode, 'modules'>): string {
  const parts: string[] = [];
  code.modules.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      if (!row[x]) {
        x++;
        continue;
      }
      let end = x;
      while (end < row.length && row[end]) end++;
      parts.push(`M${x + QR_QUIET_ZONE} ${y + QR_QUIET_ZONE}h${end - x}v1h-${end - x}z`);
      x = end;
    }
  });
  return parts.join('');
}

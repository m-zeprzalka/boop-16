// The parent link's QR code (console-shell Requirement 45): a dependency-free encoder checked against
// published test vectors (ISO/IEC 18004 and its usual worked examples) and against whole symbols made
// by an independent encoder (Kazuhiko Arase's MIT "QR Code for JavaScript") for the same text and mask.
import { describe, expect, it } from 'vitest';
import {
  QR_QUIET_ZONE,
  alignmentPositions,
  byteCapacity,
  encodeQr,
  formatBits,
  gfMultiply,
  penaltyScore,
  qrPath,
  rsRemainder,
  utf8Bytes,
  versionBits,
} from '../../skeleton/src/console/qr-code';
import { buildParentLink } from '../../skeleton/src/console/panel-link-view';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';

/** Whole symbols from the independent encoder: `#` dark, `.` light. */
const SYMBOLS: readonly { text: string; mask: number; version: number; rows: readonly string[] }[] = [
  {
    text: "https://skeleton-key.example/?v=1&lang=en&reducedMotion=0",
    mask: 2,
    version: 4,
    rows: [
      '#######....#..#..#######..#######',
      '#.....#...#....##.#..##...#.....#',
      '#.###.#.#..#..#.#..###....#.###.#',
      '#.###.#.#........#.#..#.#.#.###.#',
      '#.###.#.#...#####.######..#.###.#',
      '#.....#.###..##......##...#.....#',
      '#######.#.#.#.#.#.#.#.#.#.#######',
      '........#..##.#.#...##...........',
      '#.#####..##..##..#....#.#.#####..',
      '.#####.##..#.##..#.#.#.#..##.##.#',
      '##.#..##.###.#####..###.###.#.#..',
      '#..##....#.#.#.##....##..#..####.',
      '..#####.###...####.##.####..##...',
      '##.##..#..#....#.####..#..##.####',
      '..##.##..#.#.####.#.#.#.###.#..#.',
      '....##..#.##.#.#..#########..##..',
      '##....#.####...#.#.##.#.##.##...#',
      '##.#...##..##.#.######.#.###.####',
      '##.#..###.##..##.#..#....#.##.#..',
      '#.#.#..##.###..##.#.###..#.#####.',
      '#.....#..###..#..##...#..#.###.##',
      '#.##.....#...#.##..##..#..#..#..#',
      '#.#.#.#.....##....#.#.#.#..##.##.',
      '#.###.....###.#.#...##.#.##.####.',
      '#.#...#.###..##..#.#....#####...#',
      '........#..###..######..#...#.###',
      '#######..##.#..#....#####.#.#.#..',
      '#.....#.###..#.#...#.####...###.#',
      '#.###.#.###....#.###..#.######.#.',
      '#.###.#.###...##.#..#..#.#..#.###',
      '#.###.#.##.##..#.....##...##.##..',
      '#.....#...#.#..#....###..##.###..',
      '#######.##.##.####....#.#.##...#.',
    ],
  },
  {
    text: "Skeleton Key",
    mask: 5,
    version: 1,
    rows: [
      '#######.....#.#######',
      '#.....#.##....#.....#',
      '#.###.#.#.....#.###.#',
      '#.###.#.#.#...#.###.#',
      '#.###.#...###.#.###.#',
      '#.....#..#..#.#.....#',
      '#######.#.#.#.#######',
      '........##.##........',
      '#.....#.#...###..###.',
      '##..#..###..##.......',
      '###...#..###..#..#.#.',
      '#.#.#..#.......######',
      '#.#####......#...#.##',
      '........##..#...####.',
      '#######..#..#....###.',
      '#.....#....####.###.#',
      '#.###.#..#.........##',
      '#.###.#..#.#..####...',
      '#.###.#.....#...#####',
      '#.....#....###.#.##..',
      '#######.#..##.#....#.',
    ],
  },
];

describe('Reed-Solomon', () => {
  it('multiplies in GF(256) with the polynomial 0x11D', () => {
    expect(gfMultiply(0, 7)).toBe(0);
    expect(gfMultiply(1, 0x53)).toBe(0x53);
    expect(gfMultiply(2, 0x80)).toBe(0x1d);
    expect(gfMultiply(0x53, 0xca)).toBe(gfMultiply(0xca, 0x53));
  });

  it('gives the error correction of the ISO/IEC 18004 example "01234567" (1-M)', () => {
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(rsRemainder(data, 10)).toEqual([0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it('gives the error correction of the worked example "HELLO WORLD" (1-M)', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(rsRemainder(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });
});

describe('format, version and capacity', () => {
  it('has the standard format bits for level M and each mask', () => {
    const table = ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000'];
    table.forEach((bits, mask) => expect(formatBits(mask).toString(2).padStart(15, '0'), `mask ${mask}`).toBe(bits));
  });

  it('has the standard version bits', () => {
    expect(versionBits(7)).toBe(0x07c94);
    expect(versionBits(8)).toBe(0x085bc);
    expect(versionBits(40)).toBe(0x28c69);
  });

  it('has the standard alignment pattern centres', () => {
    expect(alignmentPositions(1)).toEqual([]);
    expect(alignmentPositions(2)).toEqual([6, 18]);
    expect(alignmentPositions(7)).toEqual([6, 22, 38]);
    expect(alignmentPositions(14)).toEqual([6, 26, 46, 66]);
    expect(alignmentPositions(32)).toEqual([6, 34, 60, 86, 112, 138]);
    expect(alignmentPositions(40)).toEqual([6, 30, 58, 86, 114, 142, 170]);
  });

  it('holds the standard byte capacities at level M', () => {
    const table: Record<number, number> = { 1: 14, 2: 26, 3: 42, 4: 62, 5: 84, 6: 106, 7: 122, 8: 152, 9: 180, 10: 213, 20: 666, 30: 1370, 40: 2331 };
    for (const [version, bytes] of Object.entries(table)) expect(byteCapacity(Number(version)), `version ${version}`).toBe(bytes);
  });
});

describe('encodeQr', () => {
  it('makes the same symbols as an independent encoder for the same text and mask', () => {
    for (const symbol of SYMBOLS) {
      const code = encodeQr(symbol.text, { mask: symbol.mask })!;
      expect(code.version, symbol.text).toBe(symbol.version);
      expect(code.size).toBe(17 + 4 * symbol.version);
      expect(code.modules.map((row) => row.map((dark) => (dark ? '#' : '.')).join('')), symbol.text).toEqual(symbol.rows);
    }
  });

  it('picks the smallest version that holds the text, and the mask with the lowest penalty', () => {
    expect(encodeQr('x'.repeat(14))!.version).toBe(1);
    expect(encodeQr('x'.repeat(15))!.version).toBe(2);
    expect(encodeQr('x'.repeat(213))!.version).toBe(10);
    expect(encodeQr('x'.repeat(214))!.version).toBe(11);
    expect(encodeQr('x'.repeat(2331))!.version).toBe(40);
    expect(encodeQr('x'.repeat(2332))).toBeNull();
    const text = 'https://skeleton-key.example/?v=1&lang=pl&reducedMotion=0';
    const chosen = encodeQr(text)!;
    for (let mask = 0; mask < 8; mask++) {
      expect(penaltyScore(chosen.modules)).toBeLessThanOrEqual(penaltyScore(encodeQr(text, { mask })!.modules));
    }
  });

  it('encodes text as UTF-8 (a Polish letter is two bytes)', () => {
    expect(utf8Bytes('Az')).toEqual([0x41, 0x7a]);
    expect(utf8Bytes('ż')).toEqual([0xc5, 0xbc]);
    expect(utf8Bytes('€')).toEqual([0xe2, 0x82, 0xac]);
    expect(encodeQr('ż'.repeat(7))!.version).toBe(1);
    expect(encodeQr('ż'.repeat(8))!.version).toBe(2);
  });

  it('fits the longest parent link the panel makes in a version a phone reads at arm\'s length', () => {
    const settings = {
      ...DEFAULT_CONSOLE_SETTINGS,
      signalSource: 'sound' as const,
      scanning: true,
      motionControl: true,
      scanIntervalMs: 3500,
      repetitionsAuto: false,
      repetitionTarget: 100,
      language: 'pl' as const,
      highContrast: true,
      reducedMotion: true,
      acceptanceDelayMs: 1500,
      ignoreRepeatMs: 2500,
      holdThresholdMs: 4500,
      volume: 85,
      sensitivity: 0.65,
      stepReveal: 'letters' as const,
      timingWindow: 90,
      bigScreen: true,
      theme: 'day' as const,
      gameSpeed: 140,
    };
    const link = buildParentLink({ origin: 'https://someone-with-a-long-name.github.io', pathname: '/kiroween-2026/' }, settings);
    const code = encodeQr(link)!;
    expect(code).not.toBeNull();
    // Version 13 is 69 modules: with the quiet zone, 4 CSS px a module is 308 CSS px, inside a phone-wide panel.
    expect(code.version).toBeLessThanOrEqual(13);
  });
});

describe('qrPath', () => {
  it('draws one rectangle per run of dark modules, inside the quiet zone', () => {
    const path = qrPath({ modules: [[true, true, false], [false, false, true]] });
    const q = QR_QUIET_ZONE;
    expect(path).toBe(`M${q} ${q}h2v1h-2zM${q + 2} ${q + 1}h1v1h-1z`);
    const code = encodeQr('Skeleton Key')!;
    const dark = code.modules.flat().filter(Boolean).length;
    const drawn = [...qrPath(code).matchAll(/h(\d+)v1/g)].reduce((sum, m) => sum + Number(m[1]), 0);
    expect(drawn).toBe(dark);
  });
});

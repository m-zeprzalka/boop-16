import { describe, it, expect } from 'vitest';
import { headingPixels } from '../../skeleton/src/console/heading-blitter';
import { GLYPH_H, measureText, rasterizeText } from '../../skeleton/src/console/art/font';
import {
  HIGH_CONTRAST,
  PALETTE,
  PALETTE_TOKENS,
  type PaletteToken,
} from '../../skeleton/src/console/art/palette';

/**
 * Heading blitter, pure side (Requirement 10.2). No DOM and no Phaser: only
 * `headingPixels` is exercised, against the `rasterizeText` grid and the palette.
 */

const TEXTS = ['Settings', 'Kalibracja dźwięku', 'Ąę gjpqy!', 'A', ' '];

function rgba(hex: string): [number, number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff, 255];
}

/** Checks every output pixel against the art grid: ink in the token colour, clear fully transparent. */
function expectMatchesGrid(text: string, token: PaletteToken, hc: boolean, scale: number): void {
  const px = headingPixels(text, token, hc, scale);
  const grid = rasterizeText(text, token);
  const ink = rgba(hc ? HIGH_CONTRAST[token] : PALETTE[token]);
  const expected: number[] = [];
  for (let y = 0; y < px.height; y++) {
    const row = grid.rows[Math.floor(y / scale)] ?? '';
    for (let x = 0; x < px.width; x++) {
      expected.push(...(row[Math.floor(x / scale)] !== '.' ? ink : [0, 0, 0, 0]));
    }
  }
  expect(Array.from(px.data), `${text} / ${token} / hc=${hc}`).toEqual(expected);
}

describe('headingPixels', () => {
  it('is measureText(text) * scale wide and GLYPH_H * scale tall, 4 bytes per pixel', () => {
    for (const text of TEXTS) {
      for (const scale of [1, 2, 3, 4]) {
        const px = headingPixels(text, 'cream', false, scale);
        expect(px.width).toBe(measureText(text) * scale);
        expect(px.height).toBe(GLYPH_H * scale);
        expect(px.data).toHaveLength(px.width * px.height * 4);
      }
    }
  });

  it('gives an empty image for empty text', () => {
    const px = headingPixels('', 'gold', false, 2);
    expect(px).toMatchObject({ width: 0, height: GLYPH_H * 2 });
    expect(px.data).toHaveLength(0);
  });

  it('paints ink pixels in the token colour and leaves clear pixels transparent', () => {
    for (const token of PALETTE_TOKENS) expectMatchesGrid('Ghost Hop', token, false, 1);
    expectMatchesGrid('Strażnik Świecy', 'cream', false, 2);
    expectMatchesGrid('Ąę gjpqy!', 'ink', false, 3);
  });

  it('uses the high-contrast colours in high-contrast mode', () => {
    for (const token of PALETTE_TOKENS) expectMatchesGrid('Music Box', token, true, 2);
    const cream = headingPixels('A', 'cream', true, 1);
    const gold = headingPixels('A', 'gold', true, 1);
    const inkAt = (d: Uint8ClampedArray): number[] => {
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) return Array.from(d.subarray(i, i + 4));
      return [];
    };
    expect(inkAt(cream.data)).toEqual([0xff, 0xff, 0xff, 255]);
    expect(inkAt(gold.data)).toEqual([0xff, 0xff, 0x00, 255]);
  });

  it('draws at least one ink pixel for visible text and none for a space', () => {
    const hasInk = (d: Uint8ClampedArray): boolean => d.some((v, i) => i % 4 === 3 && v === 255);
    expect(hasInk(headingPixels('Settings', 'cream', false, 2).data)).toBe(true);
    expect(hasInk(headingPixels(' ', 'cream', false, 2).data)).toBe(false);
  });
});

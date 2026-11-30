import { describe, expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { PNG_SIGNATURE, crc32, encodePng } from '../../skeleton/pwa/png';
import { decodeRgba, readChunks, readHeader } from '../helpers/png-reader';

// Feature: pwa-offline, Requirement 2 (icons drawn in code, written by a tiny PNG encoder).

/** A 3x2 image with six different pixels, one of them half transparent. */
const SAMPLE = {
  width: 3,
  height: 2,
  rgba: Uint8Array.from([
    255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255,
    38, 27, 82, 255, 255, 213, 79, 128, 0, 0, 0, 0,
  ]),
};

describe('PNG encoder', () => {
  const png = encodePng(SAMPLE);

  it('starts with the PNG signature', () => {
    expect([...png.subarray(0, 8)]).toEqual([...PNG_SIGNATURE]);
    expect([...PNG_SIGNATURE]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });

  it('writes IHDR first, then IDAT, then IEND, each with a valid CRC', () => {
    const chunks = readChunks(png);
    expect(chunks.map((c) => c.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
    for (const chunk of chunks) expect(chunk.crc, chunk.type).toBe(chunk.expectedCrc);
    expect(chunks[0]?.data.length).toBe(13);
    expect(chunks[2]?.data.length).toBe(0);
  });

  it('records the size, 8-bit depth, RGBA colour type and no interlace in IHDR', () => {
    expect(readHeader(png)).toEqual({ width: 3, height: 2, bitDepth: 8, colourType: 6 });
    const ihdr = readChunks(png)[0]?.data;
    expect([ihdr?.[10], ihdr?.[11], ihdr?.[12]]).toEqual([0, 0, 0]);
  });

  it('inflating IDAT gives back one filter byte per row and the exact pixels', () => {
    const idat = readChunks(png).find((c) => c.type === 'IDAT')?.data ?? new Uint8Array(0);
    const raw = new Uint8Array(inflateSync(idat));
    expect(raw.length).toBe((3 * 4 + 1) * 2);
    expect(raw[0]).toBe(0);
    expect(raw[13]).toBe(0);
    expect([...decodeRgba(png)]).toEqual([...SAMPLE.rgba]);
  });

  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new TextEncoder().encode('IEND'))).toBe(0xae426082);
  });

  it('rejects a size that does not match the pixel bytes', () => {
    expect(() => encodePng({ width: 2, height: 2, rgba: new Uint8Array(12) })).toThrow(RangeError);
    expect(() => encodePng({ width: 0, height: 1, rgba: new Uint8Array(0) })).toThrow(RangeError);
    expect(() => encodePng({ width: 1.5, height: 2, rgba: new Uint8Array(12) })).toThrow(RangeError);
  });
});

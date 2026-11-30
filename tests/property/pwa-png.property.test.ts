import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { encodePng } from '../../skeleton/pwa/png';
import { decodeRgba, readChunks, readHeader } from '../helpers/png-reader';

const imageArb = fc
  .record({ width: fc.integer({ min: 1, max: 24 }), height: fc.integer({ min: 1, max: 24 }) })
  .chain(({ width, height }) =>
    fc
      .uint8Array({ minLength: width * height * 4, maxLength: width * height * 4 })
      .map((rgba) => ({ width, height, rgba })),
  );

describe('PNG encoder round trip', () => {
  // Feature: pwa-offline, Property 1: Every image encodes to a valid PNG whose IDAT inflates back to the same pixels
  it('every image encodes to a valid PNG whose IDAT inflates back to the same pixels', () => {
    fc.assert(
      fc.property(imageArb, (image) => {
        const png = encodePng(image);
        expect(readHeader(png)).toEqual({ width: image.width, height: image.height, bitDepth: 8, colourType: 6 });
        for (const chunk of readChunks(png)) expect(chunk.crc).toBe(chunk.expectedCrc);
        expect(Buffer.from(decodeRgba(png)).equals(Buffer.from(image.rgba))).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});

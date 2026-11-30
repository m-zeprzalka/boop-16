import { inflateSync } from 'node:zlib';
import { crc32 } from '../../skeleton/pwa/png';

/** One PNG chunk as read back from a file. */
export interface PngChunk {
  readonly type: string;
  readonly data: Uint8Array;
  readonly crc: number;
  /** The CRC computed over type and data, to compare with `crc`. */
  readonly expectedCrc: number;
}

/** Split a PNG file (after its 8-byte signature) into chunks. */
export function readChunks(png: Uint8Array): PngChunk[] {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const chunks: PngChunk[] = [];
  let offset = 8;
  while (offset < png.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8));
    const data = png.subarray(offset + 8, offset + 8 + length);
    const crc = view.getUint32(offset + 8 + length);
    chunks.push({ type, data, crc, expectedCrc: crc32(png.subarray(offset + 4, offset + 8 + length)) });
    offset += 12 + length;
  }
  return chunks;
}

/** Width, height, bit depth and colour type from an IHDR chunk. */
export function readHeader(png: Uint8Array): { width: number; height: number; bitDepth: number; colourType: number } {
  const ihdr = readChunks(png).find((c) => c.type === 'IHDR');
  if (ihdr === undefined) throw new Error('no IHDR');
  const view = new DataView(ihdr.data.buffer, ihdr.data.byteOffset, ihdr.data.byteLength);
  return { width: view.getUint32(0), height: view.getUint32(4), bitDepth: ihdr.data[8] ?? -1, colourType: ihdr.data[9] ?? -1 };
}

/** The RGBA pixels of a PNG written by `encodePng` (filter 0 on every row). */
export function decodeRgba(png: Uint8Array): Uint8Array {
  const { width, height } = readHeader(png);
  const idat = Buffer.concat(readChunks(png).filter((c) => c.type === 'IDAT').map((c) => c.data));
  const raw = new Uint8Array(inflateSync(idat));
  const stride = width * 4;
  const rgba = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    if (raw[y * (stride + 1)] !== 0) throw new Error(`row ${y} uses filter ${raw[y * (stride + 1)]}`);
    rgba.set(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), y * stride);
  }
  return rgba;
}

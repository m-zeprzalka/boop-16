// Feature: sticker-album, Property 2: The album only grows by one new sticker per finished game, reads back what it wrote, and every page shows each animal once
// **Validates: Requirements 3.1, 3.2, 3.3, 4.3, 5.1, 5.2**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ANIMAL_IDS, type AnimalId } from '../../skeleton/src/art/stickers';
import {
  EMPTY_ALBUM,
  albumPage,
  albumPageCount,
  albumPageOf,
  earnSticker,
  formatStickerAlbum,
  isAlbumFull,
  missingStickers,
  parseStickerAlbum,
  type StickerAlbum,
} from '../../skeleton/src/session/sticker-album';

/** Any album: some animals, each once, in any order. */
const albumArb: fc.Arbitrary<StickerAlbum> = fc.subarray([...ANIMAL_IDS]).chain((ids) => fc.shuffledSubarray(ids, { minLength: ids.length }));
const randomArb = fc.oneof(fc.double({ min: 0, max: 1, noNaN: true }), fc.constantFrom(Number.NaN, -1, 2, Infinity));

describe('Property 2: the sticker album', () => {
  it('reads back exactly what it wrote', () => {
    fc.assert(
      fc.property(albumArb, (album) => {
        expect(parseStickerAlbum(formatStickerAlbum(album))).toEqual(album);
      }),
      { numRuns: 300 },
    );
  });

  it('never holds an unknown animal or one twice, whatever the stored text says', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.array(fc.constantFrom(...ANIMAL_IDS, 'unicorn', '', ' cat', 'CAT')).map((a) => a.join(','))), (text) => {
        const album = parseStickerAlbum(text);
        expect(new Set(album).size).toBe(album.length);
        for (const id of album) expect(ANIMAL_IDS).toContain(id);
      }),
      { numRuns: 300 },
    );
  });

  it('a finished game adds exactly one sticker the album did not have, until it is full', () => {
    fc.assert(
      fc.property(albumArb, randomArb, (album, random) => {
        const { album: next, sticker } = earnSticker(album, random);
        if (isAlbumFull(album)) {
          expect(sticker).toBeNull();
          expect(next).toEqual(album);
          return;
        }
        expect(sticker).not.toBeNull();
        expect(album).not.toContain(sticker);
        expect(next).toEqual([...album, sticker]);
        expect(missingStickers(next)).toHaveLength(missingStickers(album).length - 1);
      }),
      { numRuns: 300 },
    );
  });

  it('24 finished games fill an empty album, each sticker once, whatever the random numbers', () => {
    fc.assert(
      fc.property(fc.array(randomArb, { minLength: 30, maxLength: 30 }), (randoms) => {
        let album: StickerAlbum = EMPTY_ALBUM;
        const earned: AnimalId[] = [];
        for (const r of randoms) {
          const result = earnSticker(album, r);
          album = result.album;
          if (result.sticker !== null) earned.push(result.sticker);
        }
        expect(earned).toHaveLength(ANIMAL_IDS.length);
        expect(new Set(earned).size).toBe(ANIMAL_IDS.length);
        expect(isAlbumFull(album)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('its pages show every animal once, in order, each marked collected exactly when it is in the album', () => {
    fc.assert(
      fc.property(albumArb, fc.integer({ min: 1, max: 30 }), (album, perPage) => {
        const pages = albumPageCount(perPage);
        const slots = Array.from({ length: pages }, (_, p) => albumPage(album, p, perPage)).flat();
        expect(slots.map((slot) => slot.id)).toEqual([...ANIMAL_IDS]);
        for (const slot of slots) expect(slot.collected).toBe(album.includes(slot.id));
        for (let p = 0; p < pages; p++) expect(albumPage(album, p, perPage).length).toBeLessThanOrEqual(perPage);
        // Pages wrap round, both ways.
        expect(albumPage(album, pages, perPage)).toEqual(albumPage(album, 0, perPage));
        expect(albumPage(album, -1, perPage)).toEqual(albumPage(album, pages - 1, perPage));
        for (const id of ANIMAL_IDS) {
          expect(albumPage(album, albumPageOf(id, perPage), perPage).map((slot) => slot.id)).toContain(id);
        }
      }),
      { numRuns: 200 },
    );
  });
});

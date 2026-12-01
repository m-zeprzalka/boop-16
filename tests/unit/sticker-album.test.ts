import { describe, expect, it } from 'vitest';
import {
  EMPTY_ALBUM,
  albumPage,
  albumPageCount,
  animalName,
  earnSticker,
  formatStickerAlbum,
  hasSticker,
  isAlbumFull,
  parseStickerAlbum,
} from '../../skeleton/src/session/sticker-album';
import {
  STICKERS_STORAGE_KEY,
  readStickerAlbumText,
  writeStickerAlbumText,
  type StorageLike,
} from '../../skeleton/src/settings/settings-store';
import { ANIMAL_IDS } from '../../skeleton/src/art/stickers';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

describe('sticker album', () => {
  it('reads the stored text: known animals once, in the earned order', () => {
    expect(parseStickerAlbum(null)).toEqual([]);
    expect(parseStickerAlbum('')).toEqual([]);
    expect(parseStickerAlbum('fox,cat,fox, owl ,unicorn,,CAT')).toEqual(['fox', 'cat', 'owl']);
    expect(formatStickerAlbum(['fox', 'cat'])).toBe('fox,cat');
    expect(formatStickerAlbum(EMPTY_ALBUM)).toBe('');
  });

  it('earns a missing sticker picked by the random number, and nothing when full', () => {
    expect(earnSticker([], 0)).toEqual({ album: ['cat'], sticker: 'cat' });
    expect(earnSticker([], 0.99).sticker).toBe('deer');
    expect(earnSticker(['cat'], 0).sticker).toBe('dog');
    expect(earnSticker([], Number.NaN).sticker).toBe('cat');
    const full = [...ANIMAL_IDS];
    expect(isAlbumFull(full)).toBe(true);
    expect(earnSticker(full, 0.5)).toEqual({ album: full, sticker: null });
    expect(hasSticker(['owl'], 'owl')).toBe(true);
    expect(hasSticker(['owl'], 'cat')).toBe(false);
  });

  it('lays the 24 places out in pages', () => {
    expect(albumPageCount(10)).toBe(3);
    expect(albumPageCount(24)).toBe(1);
    expect(albumPageCount(6)).toBe(4);
    expect(albumPage(['dog'], 0, 3)).toEqual([
      { id: 'cat', collected: false },
      { id: 'dog', collected: true },
      { id: 'owl', collected: false },
    ]);
    expect(albumPage([], 2, 10).map((slot) => slot.id)).toEqual(ANIMAL_IDS.slice(20));
  });

  it('names every animal in both languages', () => {
    expect(animalName('hedgehog', 'en')).toBe('Hedgehog');
    expect(animalName('hedgehog', 'pl')).toBe('Jeż');
    expect(animalName('turtle', 'pl')).toBe('Żółw');
  });

  it('is kept on this device only, under its own key, and a broken storage never throws', () => {
    const storage = memoryStorage();
    expect(readStickerAlbumText(storage)).toBeNull();
    writeStickerAlbumText(storage, 'fox,cat');
    expect(storage.data.get(STICKERS_STORAGE_KEY)).toBe('fox,cat');
    expect(readStickerAlbumText(storage)).toBe('fox,cat');
    writeStickerAlbumText(storage, '');
    expect(parseStickerAlbum(readStickerAlbumText(storage))).toEqual([]);
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(readStickerAlbumText(broken)).toBeNull();
    expect(() => writeStickerAlbumText(broken, 'cat')).not.toThrow();
    expect(readStickerAlbumText(undefined)).toBeNull();
  });
});

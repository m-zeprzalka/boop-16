/**
 * The sticker album: which animal stickers the child has earned on this device.
 * Pure module: no DOM, no storage, no clock, no random source of its own. The
 * console keeps the album's text in the settings store (`settings-store.ts`,
 * this device only) and passes the random number in.
 *
 * Every animal has its own place in the album, in the animals' order
 * (`ANIMAL_IDS`), like a real sticker book: a collected sticker fills its place,
 * a missing one shows the animal's silhouette. A finished game (its target
 * reached) earns one new sticker: a random one of those still missing. A full
 * album earns nothing more; nothing is ever taken away, except by "Clear the
 * sticker album" in the settings.
 */
import { animalOfReveal } from '../art/scene-layout';
import { ANIMAL_IDS, animalNameKey, isAnimalId, type AnimalId } from '../art/stickers';
import { t, type Lang } from '../i18n/i18n';

/** The earned stickers, in the order they were earned; each animal at most once. */
export type StickerAlbum = readonly AnimalId[];

/** The empty album. */
export const EMPTY_ALBUM: StickerAlbum = Object.freeze([]);

/**
 * The album kept as text (animal ids separated by commas). Unknown ids, blanks
 * and repeats are dropped, the earned order is kept. Missing or unreadable text
 * is the empty album. Never throws.
 */
export function parseStickerAlbum(text: string | null | undefined): StickerAlbum {
  if (typeof text !== 'string' || text === '') return EMPTY_ALBUM;
  const out: AnimalId[] = [];
  for (const part of text.split(',')) {
    const id = part.trim();
    if (isAnimalId(id) && !out.includes(id)) out.push(id);
  }
  return Object.freeze(out);
}

/** The album as text for the settings store: the ids separated by commas ('' when empty). */
export function formatStickerAlbum(album: StickerAlbum): string {
  return parseStickerAlbum(album.join(',')).join(',');
}

/** True when the album holds animal `id`'s sticker. */
export function hasSticker(album: StickerAlbum, id: AnimalId): boolean {
  return album.includes(id);
}

/** The animals still missing, in the album's order. */
export function missingStickers(album: StickerAlbum): readonly AnimalId[] {
  return ANIMAL_IDS.filter((id) => !album.includes(id));
}

/** True when every animal's sticker is in the album. */
export function isAlbumFull(album: StickerAlbum): boolean {
  return missingStickers(album).length === 0;
}

/** The result of a finished game: the album after it and the sticker it earned (null when the album was full). */
export interface StickerEarned {
  readonly album: StickerAlbum;
  readonly sticker: AnimalId | null;
}

/**
 * A finished game earns one new sticker: one of the missing animals, picked by
 * `random` (a number in [0, 1); anything else counts as 0), added at the end of
 * the album. A full album stays as it is and earns nothing.
 */
export function earnSticker(album: StickerAlbum, random: number): StickerEarned {
  const clean = parseStickerAlbum(album.join(','));
  const missing = missingStickers(clean);
  if (missing.length === 0) return { album: clean, sticker: null };
  const r = Number.isFinite(random) ? Math.min(Math.max(random, 0), 0.999999) : 0;
  const sticker = missing[Math.floor(r * missing.length)] ?? missing[0]!;
  return { album: Object.freeze([...clean, sticker]), sticker };
}

/** One place on an album page: the animal and whether its sticker is in the album. */
export interface AlbumSlot {
  readonly id: AnimalId;
  readonly collected: boolean;
}

/** How many pages the album has with `perPage` places on a page (at least one page). */
export function albumPageCount(perPage: number): number {
  const n = Number.isFinite(perPage) ? Math.max(1, Math.floor(perPage)) : 1;
  return Math.max(1, Math.ceil(ANIMAL_IDS.length / n));
}

/** Page `page` (0-based, wrapped round) of the album with `perPage` places on a page. */
export function albumPage(album: StickerAlbum, page: number, perPage: number): readonly AlbumSlot[] {
  const n = Number.isFinite(perPage) ? Math.max(1, Math.floor(perPage)) : 1;
  const pages = albumPageCount(n);
  const p = Number.isFinite(page) ? ((Math.trunc(page) % pages) + pages) % pages : 0;
  return ANIMAL_IDS.slice(p * n, p * n + n).map((id) => ({ id, collected: album.includes(id) }));
}

/** The page (0-based) that holds animal `id`'s place, with `perPage` places on a page. */
export function albumPageOf(id: AnimalId, perPage: number): number {
  const n = Number.isFinite(perPage) ? Math.max(1, Math.floor(perPage)) : 1;
  return Math.max(0, Math.floor(ANIMAL_IDS.indexOf(id) / n));
}

/** An animal's name in `lang` ("Fox" / "Lis"). */
export function animalName(id: AnimalId, lang: Lang): string {
  return t(animalNameKey(id), lang);
}

/**
 * What a reveal says, for a read-aloud or a hint: the animal's name for an
 * animal reveal ("Fox" / "Lis"), else the text itself (a letter or a number).
 */
export function revealWords(reveal: string, lang: Lang): string {
  const animal = animalOfReveal(reveal);
  return animal === null ? reveal : animalName(animal, lang);
}

/**
 * Settings store: reads and writes the stored settings text (the settings
 * query string), the list of games whose tutorial was already shown on this
 * device (game ids only) and the sticker album (animal ids only), through an
 * injected storage object. Nothing else is stored.
 *
 * Pure TypeScript. No DOM imports. The storage object is passed in by the
 * caller (the console boot code), so tests can pass an in-memory fake.
 * Every storage failure is swallowed; the app continues without storage.
 */

/** The only two storage operations the store needs. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The single key under which the stored settings text is kept. */
export const SETTINGS_STORAGE_KEY = 'skeleton-key.settings';

/** Returns the stored settings text, or null when missing, unreadable or not a string. */
export function readStoredSettingsText(storage: StorageLike | undefined): string | null {
  if (storage === undefined || storage === null) return null;
  try {
    const value = storage.getItem(SETTINGS_STORAGE_KEY);
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

/** Writes the settings query string. Does nothing when storage is missing or throws. */
export function writeStoredSettingsText(storage: StorageLike | undefined, text: string): void {
  if (storage === undefined || storage === null) return;
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, text);
  } catch {
    // Private browsing, quota or disabled storage: continue without storage.
  }
}

/** The key under which the games whose tutorial was shown are kept (comma-separated game ids). */
export const TUTORIALS_STORAGE_KEY = 'skeleton-key.tutorials-seen';

/** The stored list of games whose tutorial was shown, as text; null when missing or unreadable. */
export function readSeenTutorialsText(storage: StorageLike | undefined): string | null {
  if (storage === undefined || storage === null) return null;
  try {
    const value = storage.getItem(TUTORIALS_STORAGE_KEY);
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

/** Writes the list of games whose tutorial was shown. Does nothing when storage is missing or throws. */
export function writeSeenTutorialsText(storage: StorageLike | undefined, text: string): void {
  if (storage === undefined || storage === null) return;
  try {
    storage.setItem(TUTORIALS_STORAGE_KEY, text);
  } catch {
    // Private browsing, quota or disabled storage: the tutorial simply shows in full again.
  }
}

/**
 * The key under which the sticker album is kept: the ids of the animal stickers the child
 * earned on this device, separated by commas (`sticker-album.ts`). Nothing personal.
 */
export const STICKERS_STORAGE_KEY = 'skeleton-key.stickers';

/** The stored sticker album, as text; null when missing or unreadable. */
export function readStickerAlbumText(storage: StorageLike | undefined): string | null {
  if (storage === undefined || storage === null) return null;
  try {
    const value = storage.getItem(STICKERS_STORAGE_KEY);
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

/** Writes the sticker album ('' clears it). Does nothing when storage is missing or throws. */
export function writeStickerAlbumText(storage: StorageLike | undefined, text: string): void {
  if (storage === undefined || storage === null) return;
  try {
    storage.setItem(STICKERS_STORAGE_KEY, text);
  } catch {
    // Private browsing, quota or disabled storage: the album lasts until the page closes.
  }
}

/**
 * The key of a note that the face reader runs on this device's processor (CPU): set when its
 * graphics chip failed on the camera frames once, so the next face game starts on the CPU at
 * once (no failing frames, no pause in the game). A fact about the device, nothing personal.
 */
export const FACE_CPU_STORAGE_KEY = 'skeleton-key.face-cpu';

/** True when the face reader should start on the CPU on this device. */
export function readFaceCpu(storage: StorageLike | undefined): boolean {
  if (storage === undefined || storage === null) return false;
  try {
    return storage.getItem(FACE_CPU_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Notes that the face reader runs on the CPU on this device. Does nothing when storage is missing or throws. */
export function writeFaceCpu(storage: StorageLike | undefined): void {
  if (storage === undefined || storage === null) return;
  try {
    storage.setItem(FACE_CPU_STORAGE_KEY, '1');
  } catch {
    // Private browsing, quota or disabled storage: the next game tries the GPU again.
  }
}

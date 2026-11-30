// Pure Discovery list builder (Requirements 2.2-2.6, 2.8, 19.2).
// No DOM, no Phaser, no import.meta.glob (that lives in boot.ts).

import type { Manifest } from '../cartridge';
import { validateManifest } from './manifest-validator';

export interface ManifestSource {
  readonly folder: string;
  readonly data: unknown;
}

export interface ShelfEntry {
  readonly folder: string;
  readonly manifest: Manifest;
}

/** Label art key used when a Manifest has no `labelArt` (Requirement 2.8). */
export const DEFAULT_LABEL_ART = 'default';

function compareFolders(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function buildShelf(sources: readonly ManifestSource[]): {
  readonly shelf: readonly ShelfEntry[];
  readonly warnings: readonly string[];
} {
  const sorted = [...sources].sort((a, b) => compareFolders(a.folder, b.folder));
  const shelf: ShelfEntry[] = [];
  const warnings: string[] = [];
  const seenIds = new Map<string, string>();

  for (const source of sorted) {
    const result = validateManifest(source.data);
    if (!result.ok) {
      warnings.push(
        `Skipped cartridge folder "${source.folder}": invalid cartridge.json (${result.errors.join('; ')})`,
      );
      continue;
    }
    const { manifest } = result;
    const firstFolder = seenIds.get(manifest.id);
    if (firstFolder !== undefined) {
      warnings.push(
        `Skipped duplicate cartridge folder "${source.folder}": id "${manifest.id}" is already used by "${firstFolder}"`,
      );
      continue;
    }
    seenIds.set(manifest.id, source.folder);
    shelf.push({
      folder: source.folder,
      manifest: manifest.labelArt === undefined
        ? { ...manifest, labelArt: DEFAULT_LABEL_ART }
        : manifest,
    });
  }

  return { shelf, warnings };
}

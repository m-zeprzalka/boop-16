// Loads the files of one cartridge on demand (Requirements 2.9, 2.10).
// No Phaser, no DOM, no import.meta.glob (boot.ts passes the lazy loader maps in).

import type { GameLogic } from '../cartridge';
import type { ShelfEntry } from './discovery';
import type { LoadedCartridge } from './console-controller';

/** Lazy loaders keyed by absolute path such as "/apps/ghost-hop/logic.ts". */
export type ModuleLoaders = Readonly<Record<string, () => Promise<unknown>>>;

function isLogic(value: unknown): value is GameLogic<unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.create === 'function' &&
    typeof v.update === 'function' &&
    typeof v.progress === 'function' &&
    typeof v.isComplete === 'function'
  );
}

function exportsOf(module: unknown): Record<string, unknown> {
  return typeof module === 'object' && module !== null ? (module as Record<string, unknown>) : {};
}

/**
 * Imports `logic.ts` and `scene.ts` from the cartridge folder. The logic is the
 * `logic` export (or the default export). The scene class is the default
 * export, or an export named `Scene` or `GameScene`.
 * Throws an Error that names the missing or invalid file.
 */
export async function loadCartridgeModules(
  entry: ShelfEntry,
  logicLoaders: ModuleLoaders,
  sceneLoaders: ModuleLoaders,
): Promise<LoadedCartridge> {
  const logicLoader = logicLoaders[`/apps/${entry.folder}/logic.ts`];
  if (logicLoader === undefined) throw new Error('logic.ts not found');
  const sceneLoader = sceneLoaders[`/apps/${entry.folder}/scene.ts`];
  if (sceneLoader === undefined) throw new Error('scene.ts not found');

  const logicExports = exportsOf(await logicLoader());
  const logic = logicExports.logic ?? logicExports.default;
  if (!isLogic(logic)) throw new Error('logic.ts does not export a Game_Logic (`logic` or default)');

  const sceneExports = exportsOf(await sceneLoader());
  const scene = sceneExports.default ?? sceneExports.Scene ?? sceneExports.GameScene;
  if (typeof scene !== 'function') {
    throw new Error('scene.ts does not export a Game_Scene class (default, `Scene` or `GameScene`)');
  }
  return { logic, scene };
}

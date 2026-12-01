/**
 * Texture factory: turns the pure art data (sprite kit, pixel font) into Phaser
 * textures. Phaser side, used only by scene files; not exported from `index.ts`.
 *
 * Phaser's `TextureManager.generate(key, { data, palette, pixelWidth })` reads
 * exactly our row-string + char->colour format (`.`/space = transparent), so no
 * rasteriser runs here. Only `import type` from Phaser: a fake scene with
 * `textures.exists` / `textures.generate` works in tests without loading Phaser.
 *
 * Every texture has a normal-colour key and a separate high-contrast key
 * (suffix `:hc`), so both sets can exist side by side and a mode switch never
 * reuses a texture drawn in the other colours. Every call is idempotent per key:
 * a key that already exists is reused, never regenerated.
 */
import type Phaser from 'phaser';
import { rasterizeText, type FontCut } from './art/font';
import { hexOf, type PaletteToken } from './art/palette';
import {
  GHOST,
  SPRITES,
  labelArtSprite,
  spriteTextureData,
  type GhostAnim,
  type Sprite,
  type SpriteName,
} from './art/sprites';

/** The config subset this module passes to `textures.generate`. */
export interface GenerateConfig {
  data?: string[];
  palette?: Record<string, string>;
  pixelWidth?: number;
}

/** The part of a Phaser scene the factory touches. A real `Phaser.Scene` fits it. */
export interface ArtScene {
  readonly textures: {
    exists(key: string): boolean;
    generate(key: string, config: GenerateConfig): unknown;
  };
}

// Compile-time guard: a real Phaser scene must satisfy ArtScene.
type AssertTrue<T extends true> = T;
type _PhaserSceneFitsArtScene = AssertTrue<Phaser.Scene extends ArtScene ? true : false>;

/** Suffix that marks a high-contrast texture key. */
export const HC_SUFFIX = ':hc';

function withMode(key: string, highContrast: boolean): string {
  return highContrast ? `${key}${HC_SUFFIX}` : key;
}

/** Texture key of a static sprite from `SPRITES`. */
export function spriteKey(name: SpriteName, highContrast = false): string {
  return withMode(`sprite:${name}`, highContrast);
}

/** Texture key of one ghost animation frame from `GHOST`. */
export function ghostFrameKey(anim: GhostAnim, frame: number, highContrast = false): string {
  return withMode(`ghost:${anim}:${frame}`, highContrast);
}

const SPRITE_NAMES = Object.keys(SPRITES) as SpriteName[];

/**
 * Texture key of the cartridge-spine sprite for a Manifest `labelArt` key. An
 * unknown, empty or missing key gives the default spine (Requirement 1.5). Label
 * sprites are entries of `SPRITES`, so `registerArt` already registers them.
 */
export function labelTextureKey(labelArt: string | undefined, highContrast = false): string {
  const target = labelArtSprite(labelArt);
  const name = SPRITE_NAMES.find((n) => SPRITES[n] === target) ?? 'cartDefault';
  return spriteKey(name, highContrast);
}

/** Texture key of a rendered string: `${text}|${color}|${scale}` (+ `|b` for the bold cut, + `:hc`). */
export function textKey(
  text: string,
  color: PaletteToken,
  scale: number,
  highContrast = false,
  cut: FontCut = 'regular',
): string {
  return withMode(`${text}|${color}|${scale}${cut === 'bold' ? '|b' : ''}`, highContrast);
}

function generateSprite(scene: ArtScene, key: string, sprite: Sprite, highContrast: boolean): void {
  if (scene.textures.exists(key)) return;
  const { data, palette } = spriteTextureData(sprite, highContrast);
  scene.textures.generate(key, { data, palette, pixelWidth: 1 });
}

/**
 * Registers every static sprite (including every cartridge-spine label sprite)
 * and every ghost animation frame on the scene, in the colours of the given
 * mode, via `scene.textures.generate(key, { data, palette, pixelWidth: 1 })`.
 * Idempotent per key: existing keys are skipped.
 */
export function registerArt(scene: ArtScene, highContrast = false): void {
  for (const name of SPRITE_NAMES) {
    generateSprite(scene, spriteKey(name, highContrast), SPRITES[name], highContrast);
  }
  for (const anim of Object.keys(GHOST) as GhostAnim[]) {
    GHOST[anim].forEach((frame, index) => {
      generateSprite(scene, ghostFrameKey(anim, index, highContrast), frame, highContrast);
    });
  }
}

/** Glyph scale as a whole number >= 1, so every text pixel stays square and integer. */
function normalizeScale(scale: number): number {
  return Number.isFinite(scale) && scale >= 1 ? Math.floor(scale) : 1;
}

/**
 * One texture for a rendered line of Olinek Pixel, built from `rasterizeText`
 * and generated with `pixelWidth` = font scale. Cached by `textKey`: an
 * existing key is reused. Returns the texture key. An empty string gives one
 * blank column, so the texture is never zero-sized.
 */
export function textTexture(
  scene: ArtScene,
  text: string,
  color: PaletteToken,
  scale: number,
  highContrast = false,
  cut: FontCut = 'regular',
): string {
  const pixelWidth = normalizeScale(scale);
  const key = textKey(text, color, pixelWidth, highContrast, cut);
  if (scene.textures.exists(key)) return key;

  const grid = rasterizeText(text.length > 0 ? text : ' ', color, cut);
  // One string = one colour: every non-clear char in the grid is the ink code.
  const hex = hexOf(color, highContrast);
  const palette: Record<string, string> = {};
  for (const row of grid.rows) {
    for (const ch of row) {
      if (ch !== '.' && ch !== ' ') palette[ch] = hex;
    }
  }
  scene.textures.generate(key, { data: [...grid.rows], palette, pixelWidth });
  return key;
}

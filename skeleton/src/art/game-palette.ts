/**
 * Game palette: the 32 colours game scenes and the shared game art may use.
 * The 16 console tokens (same hex, same high-contrast collapse, same sprite
 * characters) plus four 4-tone material ramps: moss, stone, night sky and
 * warm light. The console itself keeps its 16 colours.
 *
 * Pure data and functions. No DOM, no Phaser. Imports only console art.
 *
 * Char legend of the 16 game tokens (the console legend is in `sprites.ts`):
 *   f mossDeep   r mossShade   n mossMid    j mossLight
 *   s stoneDeep  t stoneShade  x stoneMid   y stoneLight
 *   z nightDeep  1 nightShade  2 nightMid   3 nightLight
 *   4 warmDeep   5 warmShade   6 warmMid    7 warmLight
 */

import {
  HC_COLOURS,
  HIGH_CONTRAST,
  PALETTE,
  PALETTE_TOKENS,
  contrastRatio,
  type PaletteToken,
} from '../console/art/palette';
import { SPRITE_PALETTE, type Sprite, type TextureData } from '../console/art/sprites';

/** The 16 tokens the game palette adds to the console palette. */
export type GameRampToken =
  | 'mossDeep'
  | 'mossShade'
  | 'mossMid'
  | 'mossLight'
  | 'stoneDeep'
  | 'stoneShade'
  | 'stoneMid'
  | 'stoneLight'
  | 'nightDeep'
  | 'nightShade'
  | 'nightMid'
  | 'nightLight'
  | 'warmDeep'
  | 'warmShade'
  | 'warmMid'
  | 'warmLight';

/** Every colour a game sprite may use: the 16 console tokens plus the 16 ramp tokens. */
export type GameToken = PaletteToken | GameRampToken;

/** The four game material ramps. */
export type GameRampName = 'moss' | 'stone' | 'nightSky' | 'warmLight';

/** The 16 added tokens, in the order of the design table. */
export const GAME_RAMP_TOKENS: ReadonlyArray<GameRampToken> = Object.freeze([
  'mossDeep',
  'mossShade',
  'mossMid',
  'mossLight',
  'stoneDeep',
  'stoneShade',
  'stoneMid',
  'stoneLight',
  'nightDeep',
  'nightShade',
  'nightMid',
  'nightLight',
  'warmDeep',
  'warmShade',
  'warmMid',
  'warmLight',
] as const);

/** All 32 tokens: the console tokens first, then the ramp tokens. */
export const GAME_TOKENS: ReadonlyArray<GameToken> = Object.freeze([
  ...PALETTE_TOKENS,
  ...GAME_RAMP_TOKENS,
]);

const RAMP_PALETTE: Readonly<Record<GameRampToken, string>> = {
  mossDeep: '#1c3438', // grass and foliage shadow
  mossShade: '#2b5245', // grass mid-shadow
  mossMid: '#4d7f4f', // grass body
  mossLight: '#8fc27a', // grass highlight, tufts
  stoneDeep: '#2f2f52', // stone shadow (path, lanterns)
  stoneShade: '#4f5482', // stone mid-shadow
  stoneMid: '#7f86b3', // stone body, moonlit picket
  stoneLight: '#b9bedb', // stone lit face
  nightDeep: '#151b40', // sky zenith
  nightShade: '#172d55', // sky upper band
  nightMid: '#22456f', // sky lower band
  nightLight: '#3b6a8f', // horizon haze
  warmDeep: '#6e6235', // warm pool shadow
  warmShade: '#d4905c', // warm pool mid
  warmMid: '#ffb347', // lit-pumpkin glow
  warmLight: '#fff1a6', // glow highlight, moon core
};

/** Hex strings "#rrggbb"; exactly 32 distinct entries. */
export const GAME_PALETTE: Readonly<Record<GameToken, string>> = Object.freeze({
  ...PALETTE,
  ...RAMP_PALETTE,
});

/**
 * The high-contrast colour of each game token. Console tokens collapse as
 * `HIGH_CONTRAST` does. Ramp shadows and the whole night sky are background
 * (`hcBg`); lit grass, stone faces and the brightest warm tone are `hcInk`, so
 * stones keep a clear silhouette; the pumpkin-glow tone is `hcAccent`, so a lit
 * pumpkin face is the accent; the warm mid-pool keeps the `hcWarn` orange.
 */
export const GAME_HIGH_CONTRAST: Readonly<Record<GameToken, string>> = Object.freeze({
  ...HIGH_CONTRAST,
  mossDeep: HC_COLOURS.hcBg,
  mossShade: HC_COLOURS.hcBg,
  mossMid: HC_COLOURS.hcInk,
  mossLight: HC_COLOURS.hcInk,
  stoneDeep: HC_COLOURS.hcBg,
  stoneShade: HC_COLOURS.hcBg,
  stoneMid: HC_COLOURS.hcInk,
  stoneLight: HC_COLOURS.hcInk,
  nightDeep: HC_COLOURS.hcBg,
  nightShade: HC_COLOURS.hcBg,
  nightMid: HC_COLOURS.hcBg,
  nightLight: HC_COLOURS.hcBg,
  warmDeep: HC_COLOURS.hcBg,
  warmShade: HC_COLOURS.hcWarn,
  warmMid: HC_COLOURS.hcAccent,
  warmLight: HC_COLOURS.hcInk,
});

/**
 * Char -> GameToken map: the 16 console sprite characters unchanged, plus one
 * new character per ramp token. `.` and space are transparent and are not keys.
 */
export const GAME_SPRITE_PALETTE: Readonly<Record<string, GameToken>> = Object.freeze({
  ...SPRITE_PALETTE,
  f: 'mossDeep',
  r: 'mossShade',
  n: 'mossMid',
  j: 'mossLight',
  s: 'stoneDeep',
  t: 'stoneShade',
  x: 'stoneMid',
  y: 'stoneLight',
  z: 'nightDeep',
  '1': 'nightShade',
  '2': 'nightMid',
  '3': 'nightLight',
  '4': 'warmDeep',
  '5': 'warmShade',
  '6': 'warmMid',
  '7': 'warmLight',
});

/** Every character that may appear in a game sprite row, transparent ones excluded. */
export const GAME_SPRITE_CHAR_KEYS: readonly string[] = Object.freeze(
  Object.keys(GAME_SPRITE_PALETTE),
);

/** The four material ramps, each 4 tones from shadow to light, outlined in `ink`. */
export const GAME_RAMPS: Readonly<Record<GameRampName, readonly GameRampToken[]>> = Object.freeze({
  moss: Object.freeze(['mossDeep', 'mossShade', 'mossMid', 'mossLight'] as const),
  stone: Object.freeze(['stoneDeep', 'stoneShade', 'stoneMid', 'stoneLight'] as const),
  nightSky: Object.freeze(['nightDeep', 'nightShade', 'nightMid', 'nightLight'] as const),
  warmLight: Object.freeze(['warmDeep', 'warmShade', 'warmMid', 'warmLight'] as const),
});

/** The hex colour of a game token in the current mode. */
export function gameHexOf(token: GameToken, highContrast: boolean): string {
  return highContrast ? GAME_HIGH_CONTRAST[token] : GAME_PALETTE[token];
}

/** Number as 0xRRGGBB for Phaser fills and camera backgrounds. */
export function gameToInt(token: GameToken, highContrast: boolean): number {
  return Number.parseInt(gameHexOf(token, highContrast).slice(1), 16);
}

/** WCAG contrast ratio (1 to 21) of two game tokens in the current mode. */
export function gameContrastRatio(fg: GameToken, bg: GameToken, highContrast: boolean): number {
  return contrastRatio(gameHexOf(fg, highContrast), gameHexOf(bg, highContrast));
}

/**
 * Turn a game sprite into data for `scene.textures.generate(key, { data,
 * palette, pixelWidth: 1 })`, the same shape as `spriteTextureData`. Every
 * game character maps to its token's hex in the current mode; `.` and space
 * stay transparent. The palette carries all 32 characters.
 */
export function gameTextureData(sprite: Sprite, highContrast: boolean): TextureData {
  const palette: Record<string, string> = {};
  for (const [char, token] of Object.entries(GAME_SPRITE_PALETTE)) {
    palette[char] = gameHexOf(token, highContrast);
  }
  return { data: [...sprite.rows], palette };
}

/**
 * Game palette: the 32 colours game scenes and the shared game art may use.
 * The 16 console tokens (same hex, same high-contrast collapse, same sprite
 * characters) plus four 4-tone material ramps: moss, stone, night sky and
 * warm light. The console itself keeps its 16 colours.
 *
 * Three looks of the same tokens: the night (`GAME_PALETTE`), the sunny day
 * (`GAME_DAY_PALETTE`) and high contrast (`GAME_HIGH_CONTRAST`), which wins
 * over both. By day the 16 console tokens keep their colour (the ghost, the
 * pumpkins, the wood, the flames and every text pair look the same), and the
 * 16 ramp tokens take their sunlit colour: the night sky becomes a blue day
 * sky, the moss sunlit greens, the stone a whitewashed daylight grey.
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

/** The console's time of day: the Halloween night or a sunny day (`ViewSettings.theme`). */
export type GameTheme = 'night' | 'day';

/**
 * The look a game scene draws in: the night, the day, or high contrast.
 * High contrast wins over the theme (`gameLook`).
 */
export type GameLook = 'night' | 'day' | 'highContrast';

/** Every look, in the order night, day, high contrast. */
export const GAME_LOOKS: ReadonlyArray<GameLook> = Object.freeze(['night', 'day', 'highContrast'] as const);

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

/**
 * The sunlit colour of each ramp token: a blue sky with a pale horizon haze,
 * sunlit greens, a whitewashed daylight grey for stone and the same warm
 * light (a lit pumpkin, a candle and a lantern still read as lit by day).
 */
const DAY_RAMP_PALETTE: Readonly<Record<GameRampToken, string>> = {
  mossDeep: '#2a5a3c', // sunlit foliage shadow
  mossShade: '#3e8048', // grass body in the sun
  mossMid: '#66a84a', // sunlit grass, tree crowns
  mossLight: '#a6d65c', // grass tips in full sun
  stoneDeep: '#5c5f7e', // stone shadow by day
  stoneShade: '#9198b8', // path dither, picket shade
  stoneMid: '#c7cce2', // daylight path, whitewashed picket
  stoneLight: '#f1f3fa', // sunlit picket edge, white walls
  nightDeep: '#4a94e4', // day sky zenith
  nightShade: '#68aeee', // day sky upper band
  nightMid: '#8ec8f4', // day sky lower band
  nightLight: '#bfe3f9', // horizon haze, cloud shade
  warmDeep: '#6e6235', // warm pool shadow (as at night)
  warmShade: '#d4905c', // warm pool mid (as at night)
  warmMid: '#ffb347', // lit-pumpkin glow (as at night)
  warmLight: '#fff1a6', // glow highlight, sun core (as at night)
};

/** Hex strings "#rrggbb"; exactly 32 distinct entries. */
export const GAME_PALETTE: Readonly<Record<GameToken, string>> = Object.freeze({
  ...PALETTE,
  ...RAMP_PALETTE,
});

/**
 * The day colour of each game token: the 16 console tokens unchanged, the 16
 * ramp tokens sunlit. 32 distinct entries, each ramp lighter from shadow to
 * light, as at night.
 */
export const GAME_DAY_PALETTE: Readonly<Record<GameToken, string>> = Object.freeze({
  ...PALETTE,
  ...DAY_RAMP_PALETTE,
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

/** The look a scene draws in for its view settings: high contrast wins, then the theme (missing is night). */
export function gameLook(view: { readonly highContrast: boolean; readonly theme?: GameTheme }): GameLook {
  if (view.highContrast) return 'highContrast';
  return view.theme === 'day' ? 'day' : 'night';
}

/** The hex colour of a game token in the current mode: high contrast wins over the theme (default night). */
export function gameHexOf(token: GameToken, highContrast: boolean, theme: GameTheme = 'night'): string {
  if (highContrast) return GAME_HIGH_CONTRAST[token];
  return theme === 'day' ? GAME_DAY_PALETTE[token] : GAME_PALETTE[token];
}

/** The hex colour of a game token in `look`. */
export function lookHexOf(token: GameToken, look: GameLook): string {
  return gameHexOf(token, look === 'highContrast', look === 'day' ? 'day' : 'night');
}

/** Number as 0xRRGGBB for Phaser fills and camera backgrounds. */
export function gameToInt(token: GameToken, highContrast: boolean, theme: GameTheme = 'night'): number {
  return Number.parseInt(gameHexOf(token, highContrast, theme).slice(1), 16);
}

/** Number as 0xRRGGBB of a game token in `look`. */
export function lookToInt(token: GameToken, look: GameLook): number {
  return Number.parseInt(lookHexOf(token, look).slice(1), 16);
}

/** WCAG contrast ratio (1 to 21) of two game tokens in the current mode. */
export function gameContrastRatio(
  fg: GameToken,
  bg: GameToken,
  highContrast: boolean,
  theme: GameTheme = 'night',
): number {
  return contrastRatio(gameHexOf(fg, highContrast, theme), gameHexOf(bg, highContrast, theme));
}

// ---------------------------------------------------------------------------
// Sticker tones: the few colours the animal stickers need beyond the game palette
// ---------------------------------------------------------------------------

/**
 * The sticker tones: a pink ramp (a pig, a rabbit's ears, a blush), a cherry
 * red (a ladybug), a leaf-green ramp (a frog, a turtle) and an ash grey (a
 * mouse). Only the animal stickers (`stickers.ts`) use them. They are the same
 * by day and at night, so a sticker looks the same in both; high contrast never
 * shows them (a sticker has its own high-contrast drawing in white, yellow,
 * orange and black) and maps them to white, or orange for the cherry, in case.
 */
export type StickerToneToken =
  | 'roseDeep'
  | 'rose'
  | 'roseLight'
  | 'cherry'
  | 'leafDeep'
  | 'leaf'
  | 'leafLight'
  | 'ashDeep'
  | 'ash';

/** Hex strings "#rrggbb" of the sticker tones, in every look but high contrast. */
export const STICKER_TONES: Readonly<Record<StickerToneToken, string>> = Object.freeze({
  roseDeep: '#d65a7c', // a pig's snout, a nose
  rose: '#f497b2', // a pig, a blush
  roseLight: '#ffd0dd', // inside an ear, a pig's light
  cherry: '#e3343c', // a ladybug
  leafDeep: '#2c7445', // a frog's and a turtle's shade
  leaf: '#5bb55a', // a frog, a turtle's shell
  leafLight: '#a9df78', // a frog's light, a turtle's belly
  ashDeep: '#7a7494', // a mouse's shade
  ash: '#b5b0c9', // a mouse
});

/** The sticker tones in high contrast: white, and the cherry orange (`hcWarn`). */
export const STICKER_TONES_HIGH_CONTRAST: Readonly<Record<StickerToneToken, string>> = Object.freeze({
  roseDeep: HC_COLOURS.hcInk,
  rose: HC_COLOURS.hcInk,
  roseLight: HC_COLOURS.hcInk,
  cherry: HC_COLOURS.hcWarn,
  leafDeep: HC_COLOURS.hcInk,
  leaf: HC_COLOURS.hcInk,
  leafLight: HC_COLOURS.hcInk,
  ashDeep: HC_COLOURS.hcInk,
  ash: HC_COLOURS.hcInk,
});

/** Char -> sticker tone: capital letters, so they never clash with a game character. */
export const STICKER_SPRITE_PALETTE: Readonly<Record<string, StickerToneToken>> = Object.freeze({
  R: 'roseDeep',
  P: 'rose',
  Q: 'roseLight',
  C: 'cherry',
  F: 'leafDeep',
  G: 'leaf',
  H: 'leafLight',
  B: 'ashDeep',
  A: 'ash',
});

/**
 * Turn a game sprite into data for `scene.textures.generate(key, { data,
 * palette, pixelWidth: 1 })`, the same shape as `spriteTextureData`. Every
 * game character maps to its token's hex in the current mode (high contrast
 * wins over the theme, default night); `.` and space stay transparent. The
 * palette carries all 32 characters and the sticker tones' characters, so a
 * plate (a cloud, a tag, a card) can carry its animal.
 */
export function gameTextureData(sprite: Sprite, highContrast: boolean, theme: GameTheme = 'night'): TextureData {
  const palette: Record<string, string> = {};
  for (const [char, token] of Object.entries(GAME_SPRITE_PALETTE)) {
    palette[char] = gameHexOf(token, highContrast, theme);
  }
  for (const [char, tone] of Object.entries(STICKER_SPRITE_PALETTE)) {
    palette[char] = highContrast ? STICKER_TONES_HIGH_CONTRAST[tone] : STICKER_TONES[tone];
  }
  return { data: [...sprite.rows], palette };
}

/** `gameTextureData` for a look. */
export function lookTextureData(sprite: Sprite, look: GameLook): TextureData {
  return gameTextureData(sprite, look === 'highContrast', look === 'day' ? 'day' : 'night');
}

/**
 * The suffix of a scene's texture key for a look: none at night, `:day` by
 * day and `:hc` in high contrast, so each look keeps its own textures.
 */
export function lookKeySuffix(look: GameLook): string {
  return look === 'highContrast' ? ':hc' : look === 'day' ? ':day' : '';
}

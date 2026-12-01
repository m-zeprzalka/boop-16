import { describe, it, expect } from 'vitest';
import {
  GAME_HIGH_CONTRAST,
  GAME_PALETTE,
  GAME_RAMPS,
  GAME_SPRITE_PALETTE,
  GAME_TOKENS,
  STICKER_SPRITE_PALETTE,
  gameContrastRatio,
  gameHexOf,
  gameTextureData,
  gameToInt,
  type GameRampToken,
} from '../../skeleton/src/art/game-palette';
import {
  HIGH_CONTRAST,
  PALETTE,
  PALETTE_TOKENS,
  contrastRatio,
  relativeLuminance,
} from '../../skeleton/src/console/art/palette';
import {
  GHOST,
  SPRITES,
  spriteTextureData,
  type Sprite,
  type TextureData,
} from '../../skeleton/src/console/art/sprites';

/** The game-token table of the design: token -> [hex, high-contrast hex]. */
const DESIGN_TABLE: Record<GameRampToken, readonly [string, string]> = {
  mossDeep: ['#1c3438', '#000000'],
  mossShade: ['#2b5245', '#000000'],
  mossMid: ['#4d7f4f', '#ffffff'],
  mossLight: ['#8fc27a', '#ffffff'],
  stoneDeep: ['#2f2f52', '#000000'],
  stoneShade: ['#4f5482', '#000000'],
  stoneMid: ['#7f86b3', '#ffffff'],
  stoneLight: ['#b9bedb', '#ffffff'],
  nightDeep: ['#151b40', '#000000'],
  nightShade: ['#172d55', '#000000'],
  nightMid: ['#22456f', '#000000'],
  nightLight: ['#3b6a8f', '#000000'],
  warmDeep: ['#6e6235', '#000000'],
  warmShade: ['#d4905c', '#ff8f2e'],
  warmMid: ['#ffb347', '#ffff00'],
  warmLight: ['#fff1a6', '#ffffff'],
};

/** The colour Phaser draws for each pixel, or null for a transparent one. */
function pixelColours(texture: TextureData): (string | null)[][] {
  return texture.data.map((row) =>
    [...row].map((ch) => (ch === '.' || ch === ' ' ? null : (texture.palette[ch] ?? 'missing'))),
  );
}

describe('game palette', () => {
  it('has every hex and high-contrast value of the design table', () => {
    for (const [token, [hex, hc]] of Object.entries(DESIGN_TABLE) as [
      GameRampToken,
      readonly [string, string],
    ][]) {
      expect(GAME_PALETTE[token]).toBe(hex);
      expect(GAME_HIGH_CONTRAST[token]).toBe(hc);
    }
  });

  it('keeps the console hex and high-contrast value of the 16 console tokens', () => {
    for (const token of PALETTE_TOKENS) {
      expect(GAME_PALETTE[token]).toBe(PALETTE[token]);
      expect(GAME_HIGH_CONTRAST[token]).toBe(HIGH_CONTRAST[token]);
    }
  });

  it('holds 32 distinct colours', () => {
    expect(GAME_TOKENS).toHaveLength(32);
    expect(new Set(GAME_TOKENS.map((t) => GAME_PALETTE[t])).size).toBe(32);
  });

  it('makes each ramp lighter from shadow to light, every tone lighter than ink', () => {
    const inkLum = relativeLuminance(PALETTE.ink);
    for (const ramp of Object.values(GAME_RAMPS)) {
      const lums = ramp.map((t) => relativeLuminance(GAME_PALETTE[t]));
      for (let i = 1; i < lums.length; i++) {
        expect(lums[i] as number).toBeGreaterThan(lums[i - 1] as number);
      }
      expect(lums[0] as number).toBeGreaterThan(inkLum);
    }
  });

  it('gives the 16 new tokens the design sprite characters', () => {
    expect(GAME_SPRITE_PALETTE).toMatchObject({
      f: 'mossDeep', r: 'mossShade', n: 'mossMid', j: 'mossLight',
      s: 'stoneDeep', t: 'stoneShade', x: 'stoneMid', y: 'stoneLight',
      z: 'nightDeep', '1': 'nightShade', '2': 'nightMid', '3': 'nightLight',
      '4': 'warmDeep', '5': 'warmShade', '6': 'warmMid', '7': 'warmLight',
    });
  });

  it('reports ints and contrast in both modes', () => {
    expect(gameToInt('stoneLight', false)).toBe(0xb9bedb);
    expect(gameToInt('warmMid', true)).toBe(0xffff00);
    expect(gameToInt('ink', true)).toBe(0x000000);
    expect(gameContrastRatio('cream', 'indigoDeep', false)).toBe(
      contrastRatio(PALETTE.cream, PALETTE.indigoDeep),
    );
    expect(gameContrastRatio('warmMid', 'nightDeep', true)).toBeCloseTo(19.56, 1);
    expect(gameContrastRatio('nightMid', 'nightDeep', true)).toBe(1);
  });

  it('textures a console sprite exactly as spriteTextureData does, in both modes', () => {
    const consoleSprites: Sprite[] = [...Object.values(GHOST).flat(), SPRITES.moon, SPRITES.lamp];
    for (const sprite of consoleSprites) {
      for (const highContrast of [false, true]) {
        const game = gameTextureData(sprite, highContrast);
        const base = spriteTextureData(sprite, highContrast);
        expect(game.data).toEqual(base.data);
        expect(game.palette).toMatchObject(base.palette);
        expect(pixelColours(game)).toEqual(pixelColours(base));
      }
    }
  });

  it('swaps every colour to its high-contrast value in high-contrast mode', () => {
    const chars = Object.keys(GAME_SPRITE_PALETTE).join('');
    const sprite: Sprite = { rows: [chars, `.${chars.slice(1)}`] };
    const normal = gameTextureData(sprite, false);
    const hc = gameTextureData(sprite, true);
    expect(Object.keys(hc.palette).sort()).toEqual([...Object.keys(GAME_SPRITE_PALETTE), ...Object.keys(STICKER_SPRITE_PALETTE)].sort());
    for (const [ch, token] of Object.entries(GAME_SPRITE_PALETTE)) {
      expect(normal.palette[ch]).toBe(GAME_PALETTE[token]);
      expect(hc.palette[ch]).toBe(GAME_HIGH_CONTRAST[token]);
      expect(hc.palette[ch]).toBe(gameHexOf(token, true));
    }
    expect(hc.data).toEqual(sprite.rows);
    expect(hc.data).not.toBe(sprite.rows);
  });
});

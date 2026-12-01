import { describe, it, expect } from 'vitest';
import {
  HC_SUFFIX,
  ghostFrameKey,
  labelTextureKey,
  registerArt,
  spriteKey,
  textKey,
  textTexture,
  type ArtScene,
  type GenerateConfig,
} from '../../skeleton/src/console/texture-factory';
import {
  GHOST,
  SPRITES,
  spriteTextureData,
  type GhostAnim,
  type Sprite,
  type SpriteName,
} from '../../skeleton/src/console/art/sprites';
import { CELL_H, glyphOf, rasterizeText } from '../../skeleton/src/console/art/font';
import { hexOf } from '../../skeleton/src/console/art/palette';

/**
 * Texture factory (Requirements 1.2, 1.3). A fake scene stands in for Phaser:
 * it only records `generate` calls and answers `exists` from them. No Phaser is
 * loaded (texture-factory.ts has only `import type` from Phaser).
 */

interface GenerateCall {
  readonly key: string;
  readonly config: GenerateConfig;
}

function fakeScene(preexisting: readonly string[] = []): {
  scene: ArtScene;
  calls: GenerateCall[];
} {
  const keys = new Set(preexisting);
  const calls: GenerateCall[] = [];
  const scene: ArtScene = {
    textures: {
      exists: (key) => keys.has(key),
      generate: (key, config) => {
        keys.add(key);
        calls.push({ key, config });
        return null;
      },
    },
  };
  return { scene, calls };
}

const SPRITE_NAMES = Object.keys(SPRITES) as SpriteName[];
const GHOST_ANIMS = Object.keys(GHOST) as GhostAnim[];

/** Every texture key `registerArt` must create, with the sprite it draws. */
function expectedArt(highContrast: boolean): Map<string, Sprite> {
  const art = new Map<string, Sprite>();
  for (const name of SPRITE_NAMES) art.set(spriteKey(name, highContrast), SPRITES[name]);
  for (const anim of GHOST_ANIMS) {
    GHOST[anim].forEach((frame, i) => art.set(ghostFrameKey(anim, i, highContrast), frame));
  }
  return art;
}

describe('texture factory: registerArt', () => {
  it('registers every sprite and ghost frame exactly once, with pixelWidth 1', () => {
    const { scene, calls } = fakeScene();
    registerArt(scene, false);

    const expected = expectedArt(false);
    const ghostFrames = GHOST_ANIMS.reduce((n, anim) => n + GHOST[anim].length, 0);
    expect(expected.size).toBe(SPRITE_NAMES.length + ghostFrames);
    expect(calls).toHaveLength(expected.size);
    expect(new Set(calls.map((c) => c.key))).toEqual(new Set(expected.keys()));

    for (const { key, config } of calls) {
      const sprite = expected.get(key) as Sprite;
      expect(config, key).toEqual({ ...spriteTextureData(sprite, false), pixelWidth: 1 });
    }
  });

  it('generates nothing on a second call', () => {
    const { scene, calls } = fakeScene();
    registerArt(scene, false);
    const first = calls.length;
    registerArt(scene, false);
    expect(calls).toHaveLength(first);
  });

  it('skips a key that already exists on the scene', () => {
    const taken = spriteKey('moon');
    const { scene, calls } = fakeScene([taken]);
    registerArt(scene, false);
    expect(calls.map((c) => c.key)).not.toContain(taken);
    expect(calls).toHaveLength(expectedArt(false).size - 1);
  });

  it('gives high-contrast textures their own :hc keys and colours', () => {
    const { scene, calls } = fakeScene();
    registerArt(scene, false);
    const normalKeys = new Set(calls.map((c) => c.key));
    registerArt(scene, true);
    const hcCalls = calls.slice(normalKeys.size);

    const expected = expectedArt(true);
    expect(hcCalls).toHaveLength(expected.size);
    for (const { key, config } of hcCalls) {
      expect(key.endsWith(HC_SUFFIX), key).toBe(true);
      expect(normalKeys.has(key), key).toBe(false);
      const sprite = expected.get(key) as Sprite;
      expect(config, key).toEqual({ ...spriteTextureData(sprite, true), pixelWidth: 1 });
    }

    // Both modes registered: neither call generates anything more.
    registerArt(scene, false);
    registerArt(scene, true);
    expect(calls).toHaveLength(normalKeys.size + expected.size);
  });
});

describe('texture factory: labelTextureKey', () => {
  it('maps each known labelArt key to its spine sprite key', () => {
    expect(labelTextureKey('ghost')).toBe(spriteKey('cartGhost'));
    expect(labelTextureKey('candle')).toBe(spriteKey('cartCandle'));
    expect(labelTextureKey('musicbox')).toBe(spriteKey('cartMusicbox'));
    expect(labelTextureKey('pumpkin')).toBe(spriteKey('cartPumpkin'));
    expect(labelTextureKey('ghost', true)).toBe(spriteKey('cartGhost', true));
  });

  it('falls back to the default spine for unknown, empty or missing keys', () => {
    for (const key of [undefined, '', 'nope', '__proto__', 'toString', 'default']) {
      expect(labelTextureKey(key), String(key)).toBe(spriteKey('cartDefault'));
      expect(labelTextureKey(key, true), String(key)).toBe(spriteKey('cartDefault', true));
    }
  });

  it('only names keys that registerArt creates', () => {
    for (const hc of [false, true]) {
      const { scene, calls } = fakeScene();
      registerArt(scene, hc);
      const keys = new Set(calls.map((c) => c.key));
      for (const art of ['ghost', 'candle', 'musicbox', 'pumpkin', 'unknown', undefined]) {
        expect(keys.has(labelTextureKey(art, hc)), String(art)).toBe(true);
      }
    }
  });
});

describe('texture factory: textTexture', () => {
  it('builds one texture from rasterizeText in one colour and returns its key', () => {
    const { scene, calls } = fakeScene();
    const key = textTexture(scene, 'Hop!', 'cream', 2);

    expect(key).toBe(textKey('Hop!', 'cream', 2));
    expect(key).toBe('Hop!|cream|2');
    expect(calls).toHaveLength(1);
    const { config } = calls[0] as GenerateCall;
    const grid = rasterizeText('Hop!', 'cream');
    expect(config.data).toEqual([...grid.rows]);
    expect(config.pixelWidth).toBe(2);

    const inkChars = new Set(grid.rows.join('').replace(/[. ]/g, ''));
    expect(inkChars.size).toBe(1);
    expect(Object.keys(config.palette ?? {})).toEqual([...inkChars]);
    for (const hex of Object.values(config.palette ?? {})) expect(hex).toBe(hexOf('cream', false));
  });

  it('caches by text, colour and scale', () => {
    const { scene, calls } = fakeScene();
    const a = textTexture(scene, 'OLINEK-16BIT', 'gold', 3);
    const b = textTexture(scene, 'OLINEK-16BIT', 'gold', 3);
    expect(b).toBe(a);
    expect(calls).toHaveLength(1);

    const others = [
      textTexture(scene, 'OLINEK-16BIT', 'cream', 3),
      textTexture(scene, 'OLINEK-16BIT', 'gold', 2),
      textTexture(scene, 'KIRO-9', 'gold', 3),
      textTexture(scene, 'OLINEK-16BIT', 'gold', 3, true),
    ];
    expect(new Set([a, ...others]).size).toBe(5);
    expect(calls).toHaveLength(5);
  });

  it('uses a distinct :hc key and high-contrast colours', () => {
    const { scene, calls } = fakeScene();
    const normal = textTexture(scene, 'A', 'cream', 1);
    const hc = textTexture(scene, 'A', 'cream', 1, true);
    expect(hc).toBe(`${normal}${HC_SUFFIX}`);
    const hcConfig = (calls[1] as GenerateCall).config;
    for (const hex of Object.values(hcConfig.palette ?? {})) expect(hex).toBe(hexOf('cream', true));
  });

  it('floors the scale to a whole number of at least 1', () => {
    const { scene, calls } = fakeScene();
    expect(textTexture(scene, 'A', 'ink', 2.9)).toBe(textKey('A', 'ink', 2));
    expect(calls.at(-1)?.config.pixelWidth).toBe(2);
    // 2 and 2.9 share the cached texture.
    expect(textTexture(scene, 'A', 'ink', 2)).toBe(textKey('A', 'ink', 2));
    expect(calls).toHaveLength(1);

    for (const scale of [0, 0.5, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(textTexture(scene, 'A', 'ink', scale), String(scale)).toBe(textKey('A', 'ink', 1));
    }
    expect(calls).toHaveLength(2);
    expect(calls[1]?.config.pixelWidth).toBe(1);
  });

  it('gives an empty string one blank space cell, never a zero-size texture', () => {
    const { scene, calls } = fakeScene();
    textTexture(scene, '', 'cream', 1);
    const data = calls[0]?.config.data ?? [];
    expect(data).toHaveLength(CELL_H);
    for (const row of data) expect(row).toBe('.'.repeat(glyphOf(' ')!.width));
  });

  it('keys and draws the bold cut apart from the regular one', () => {
    const { scene, calls } = fakeScene();
    const regular = textTexture(scene, 'Hop', 'cream', 2);
    const bold = textTexture(scene, 'Hop', 'cream', 2, false, 'bold');
    expect(bold).not.toBe(regular);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.config.data).toEqual([...rasterizeText('Hop', 'cream', 'bold').rows]);
  });
});

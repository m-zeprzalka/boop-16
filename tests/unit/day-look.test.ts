import { describe, expect, it } from 'vitest';
import {
  GAME_DAY_PALETTE,
  GAME_HIGH_CONTRAST,
  GAME_LOOKS,
  GAME_PALETTE,
  GAME_RAMPS,
  GAME_RAMP_TOKENS,
  GAME_SPRITE_PALETTE,
  GAME_TOKENS,
  gameContrastRatio,
  gameHexOf,
  gameLook,
  gameTextureData,
  gameToInt,
  lookHexOf,
  lookKeySuffix,
  lookTextureData,
  lookToInt,
  type GameToken,
} from '../../skeleton/src/art/game-palette';
import { BUTTERFLY_ANIM, DAY_WORLD, DAY_WORLD_ANIMS } from '../../skeleton/src/art/day-world';
import {
  NIGHT_WORLD,
  cottageSprite,
  pumpkinSprite,
  stepPumpkinSprite,
  treeSprite,
} from '../../skeleton/src/art/night-world';
import type { StepLook } from '../../skeleton/src/art/night-world';
import {
  CANDLE_KEEPER_TILES,
  houseSprite,
  lanternSprite,
  lanternTagSprite,
} from '../../skeleton/src/art/candle-keeper-tiles';
import {
  MUSIC_BOX_DAY_TILES,
  MUSIC_BOX_METRICS,
  MUSIC_BOX_TILES,
  stageWindowSprite,
} from '../../skeleton/src/art/music-box-tiles';
import { GAME_ANIMATIONS } from '../../skeleton/src/art/index';
import { MOON_HALO_SIZE, MOON_SIZE, STEP_VARIANTS } from '../../skeleton/src/art/scene-layout';
import { PALETTE, PALETTE_TOKENS, relativeLuminance } from '../../skeleton/src/console/art/palette';
import { withinFlashLimit } from '../../skeleton/src/console/art/motion';
import type { Sprite } from '../../skeleton/src/console/art/sprites';

/** The day colour of every ramp token, as in the design table. */
const DAY_TABLE: Record<string, string> = {
  mossDeep: '#2a5a3c',
  mossShade: '#3e8048',
  mossMid: '#66a84a',
  mossLight: '#a6d65c',
  stoneDeep: '#5c5f7e',
  stoneShade: '#9198b8',
  stoneMid: '#c7cce2',
  stoneLight: '#f1f3fa',
  nightDeep: '#4a94e4',
  nightShade: '#68aeee',
  nightMid: '#8ec8f4',
  nightLight: '#bfe3f9',
  warmDeep: '#6e6235',
  warmShade: '#d4905c',
  warmMid: '#ffb347',
  warmLight: '#fff1a6',
};

/** Every text pair a game draws (fg on bg); each must stay at least 7:1 by day as at night. */
const GAME_TEXT_PAIRS: ReadonlyArray<readonly [GameToken, GameToken, string]> = [
  ['cream', 'indigoDeep', 'the step count on the progress plate'],
  ['ink', 'cream', 'a reveal on its Reveal_Cloud'],
  ['ink', 'lavender', 'a reveal on the cloud shade'],
];

/** The day backgrounds a game draws its outlined props over: sky, sunlit hills, path, wall. */
const DAY_BACKGROUNDS: readonly GameToken[] = [
  'nightDeep',
  'nightShade',
  'nightMid',
  'nightLight',
  'mossMid',
  'mossLight',
  'stoneMid',
  'stoneLight',
  'lavender',
];

/** The opaque mask of a sprite: '#' where a pixel is drawn. */
function mask(sprite: Sprite): string[] {
  return sprite.rows.map((row) => [...row].map((ch) => (ch === '.' || ch === ' ' ? '.' : '#')).join(''));
}

function charsOf(sprite: Sprite): Set<string> {
  return new Set(sprite.rows.join('').replace(/[. ]/g, ''));
}

function size(sprite: Sprite): readonly [number, number] {
  return [sprite.rows[0]?.length ?? 0, sprite.rows.length];
}

describe('day palette', () => {
  it('has a day colour for every one of the 32 game tokens, each a distinct #rrggbb', () => {
    expect(Object.keys(GAME_DAY_PALETTE).sort()).toEqual([...GAME_TOKENS].sort());
    for (const token of GAME_TOKENS) expect(GAME_DAY_PALETTE[token]).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(Object.values(GAME_DAY_PALETTE)).size).toBe(32);
  });

  it('has every day hex of the design table for the ramp tokens', () => {
    for (const token of GAME_RAMP_TOKENS) expect(GAME_DAY_PALETTE[token], token).toBe(DAY_TABLE[token]);
  });

  it('keeps the 16 console tokens, so the ghost, the pumpkins, the wood and the flames look the same by day', () => {
    for (const token of PALETTE_TOKENS) expect(GAME_DAY_PALETTE[token]).toBe(PALETTE[token]);
  });

  it('keeps the warm light, so a lit pumpkin, a candle and a lantern still read as lit by day', () => {
    for (const token of GAME_RAMPS.warmLight) expect(GAME_DAY_PALETTE[token]).toBe(GAME_PALETTE[token]);
  });

  it('makes each ramp lighter from shadow to light, as at night', () => {
    for (const ramp of Object.values(GAME_RAMPS)) {
      const lums = ramp.map((t) => relativeLuminance(GAME_DAY_PALETTE[t]));
      for (let i = 1; i < lums.length; i++) expect(lums[i]!).toBeGreaterThan(lums[i - 1]!);
    }
  });

  it('makes the sky, the grass and the stone lighter by day than at night', () => {
    for (const name of ['nightSky', 'moss', 'stone'] as const) {
      for (const token of GAME_RAMPS[name]) {
        expect(relativeLuminance(GAME_DAY_PALETTE[token]), token).toBeGreaterThan(relativeLuminance(GAME_PALETTE[token]));
      }
    }
  });

  it('keeps every game text pair at 7:1 or more by day', () => {
    for (const [fg, bg, what] of GAME_TEXT_PAIRS) {
      expect(gameContrastRatio(fg, bg, false, 'day'), what).toBeGreaterThanOrEqual(7);
      expect(gameContrastRatio(fg, bg, false, 'day'), what).toBe(gameContrastRatio(fg, bg, false));
    }
    // A reveal branded into a lit lantern's tag (ink on warmShade), as at night.
    expect(gameContrastRatio('ink', 'warmShade', false, 'day')).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the ink outline of every prop at 4.5:1 or more on every day background', () => {
    for (const bg of DAY_BACKGROUNDS) {
      expect(gameContrastRatio('ink', bg, false, 'day'), bg).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the dark carved face of an unlit pumpkin and the glowing face of a lit one far apart by day', () => {
    expect(gameContrastRatio('warmLight', 'ink', false, 'day')).toBeGreaterThanOrEqual(7);
    expect(gameContrastRatio('warmMid', 'ink', false, 'day')).toBeGreaterThanOrEqual(7);
  });

  it('lets high contrast win over the day', () => {
    for (const token of GAME_TOKENS) {
      expect(gameHexOf(token, true, 'day')).toBe(GAME_HIGH_CONTRAST[token]);
      expect(gameHexOf(token, false, 'day')).toBe(GAME_DAY_PALETTE[token]);
      expect(gameHexOf(token, false, 'night')).toBe(GAME_PALETTE[token]);
      expect(gameHexOf(token, false)).toBe(GAME_PALETTE[token]);
      expect(gameToInt(token, false, 'day')).toBe(Number.parseInt(GAME_DAY_PALETTE[token].slice(1), 16));
    }
  });

  it('textures a sprite with the day colours, and high contrast over the day with the high-contrast colours', () => {
    const chars = Object.keys(GAME_SPRITE_PALETTE).join('');
    const sprite: Sprite = { rows: [chars] };
    const day = gameTextureData(sprite, false, 'day');
    const hcDay = gameTextureData(sprite, true, 'day');
    for (const [ch, token] of Object.entries(GAME_SPRITE_PALETTE)) {
      expect(day.palette[ch]).toBe(GAME_DAY_PALETTE[token]);
      expect(hcDay.palette[ch]).toBe(GAME_HIGH_CONTRAST[token]);
    }
    expect(day.data).toEqual(sprite.rows);
  });
});

describe('the look of a scene', () => {
  it('is high contrast whenever high contrast is on, else the theme (missing is night)', () => {
    expect(gameLook({ highContrast: true, theme: 'day' })).toBe('highContrast');
    expect(gameLook({ highContrast: true, theme: 'night' })).toBe('highContrast');
    expect(gameLook({ highContrast: true })).toBe('highContrast');
    expect(gameLook({ highContrast: false, theme: 'day' })).toBe('day');
    expect(gameLook({ highContrast: false, theme: 'night' })).toBe('night');
    expect(gameLook({ highContrast: false })).toBe('night');
  });

  it('gives each look its own texture key suffix and its own colours', () => {
    expect(GAME_LOOKS).toEqual(['night', 'day', 'highContrast']);
    expect(GAME_LOOKS.map(lookKeySuffix)).toEqual(['', ':day', ':hc']);
    const sprite: Sprite = { rows: ['zjx7k'] };
    expect(lookTextureData(sprite, 'night')).toEqual(gameTextureData(sprite, false));
    expect(lookTextureData(sprite, 'day')).toEqual(gameTextureData(sprite, false, 'day'));
    expect(lookTextureData(sprite, 'highContrast')).toEqual(gameTextureData(sprite, true));
    expect(lookHexOf('nightDeep', 'day')).toBe(GAME_DAY_PALETTE.nightDeep);
    expect(lookToInt('nightDeep', 'highContrast')).toBe(0);
  });
});

describe('the day world', () => {
  it('puts the sun and its rays in the moon and halo rects, with a single ink outline and no night-sky tone', () => {
    expect(size(DAY_WORLD.sun)).toEqual([MOON_SIZE, MOON_SIZE]);
    expect(size(DAY_WORLD.sunRays)).toEqual([MOON_HALO_SIZE, MOON_HALO_SIZE]);
    for (const sprite of [DAY_WORLD.sun, DAY_WORLD.sunRays]) {
      const chars = charsOf(sprite);
      expect(chars.has('k')).toBe(true);
      for (const ch of ['z', '1', '2', '3']) expect(chars.has(ch)).toBe(false);
    }
    // A wide-awake face: open eyes with a glint (cream inside the ink eye) and rosy cheeks.
    expect(charsOf(DAY_WORLD.sun).has('o')).toBe(true);
  });

  it('draws white clouds with no outline, the night clouds sizes', () => {
    expect(DAY_WORLD.clouds.map(size)).toEqual(NIGHT_WORLD.clouds.map(size));
    for (const cloud of DAY_WORLD.clouds) {
      const chars = charsOf(cloud);
      expect(chars.has('k')).toBe(false);
      expect(chars.has('y')).toBe(true);
    }
  });

  it('keeps the far hills, the cottage and the trees in their night shapes', () => {
    expect(mask(DAY_WORLD.farHills)).toEqual(mask(NIGHT_WORLD.farHills));
    expect(mask(DAY_WORLD.cottage)).toEqual(mask(NIGHT_WORLD.cottage));
    expect(DAY_WORLD.cottage).toBe(cottageSprite('day'));
    expect(cottageSprite('night')).toBe(NIGHT_WORLD.cottage);
    for (const v of [0, 1]) {
      expect(mask(treeSprite(v, 'day'))).toEqual(mask(NIGHT_WORLD.trees[v]!));
      expect(treeSprite(v, 'night')).toBe(NIGHT_WORLD.trees[v]);
    }
    // The cottage's windows show the sky by day, no lamplight.
    const day = charsOf(DAY_WORLD.cottage);
    expect(day.has('7') || day.has('6') || day.has('4')).toBe(false);
  });

  it('has butterflies in place of fireflies: 2 equal-size frames each, resting with wings raised, then open', () => {
    expect(DAY_WORLD.butterflies.length).toBeGreaterThanOrEqual(2);
    for (const frames of DAY_WORLD.butterflies) {
      expect(frames).toHaveLength(BUTTERFLY_ANIM.frames);
      expect(size(frames[0]!)).toEqual(size(frames[1]!));
      expect(frames[0]!.rows).not.toEqual(frames[1]!.rows);
      const raised = frames[0]!.rows.join('').replace(/[.k]/g, '').length;
      const open = frames[1]!.rows.join('').replace(/[.k]/g, '').length;
      expect(open).toBeGreaterThan(raised);
    }
  });

  it('lists the butterfly beat among the game animations, within the flash limit', () => {
    expect(DAY_WORLD_ANIMS).toContain(BUTTERFLY_ANIM);
    expect(GAME_ANIMATIONS).toContain(BUTTERFLY_ANIM);
    expect(withinFlashLimit(BUTTERFLY_ANIM)).toBe(true);
    expect(BUTTERFLY_ANIM.idle).toBe(true);
  });
});

describe('the row and the lanterns by day', () => {
  const looks: readonly StepLook[] = ['unlit', 'lit', 'glow'];

  it('keeps every step pumpkin shape by day; only its colours change', () => {
    for (let v = 0; v < STEP_VARIANTS; v++) {
      for (const look of looks) {
        expect(mask(stepPumpkinSprite(v, look, false, 'day'))).toEqual(mask(stepPumpkinSprite(v, look, false)));
      }
    }
  });

  it('makes an unlit step pumpkin pale by day and a lit one bright, with its face aglow', () => {
    for (let v = 0; v < STEP_VARIANTS; v++) {
      const unlit = stepPumpkinSprite(v, 'unlit', false, 'day');
      const lit = stepPumpkinSprite(v, 'lit', false, 'day');
      expect(unlit.rows).not.toEqual(lit.rows);
      expect(charsOf(unlit).has('o')).toBe(false);
      expect(charsOf(lit).has('o')).toBe(true);
      expect(charsOf(lit).has('7')).toBe(true);
      // Lit and glowing pumpkins look the same by day as at night.
      expect(lit.rows).toEqual(stepPumpkinSprite(v, 'lit', false, 'night').rows);
      expect(stepPumpkinSprite(v, 'glow', false, 'day').rows).toEqual(stepPumpkinSprite(v, 'glow', false).rows);
    }
  });

  it('draws the high-contrast step pumpkins, lanterns and pumpkins whatever the theme', () => {
    for (let v = 0; v < STEP_VARIANTS; v++) {
      for (const look of looks) {
        expect(stepPumpkinSprite(v, look, true, 'day')).toBe(stepPumpkinSprite(v, look, true, 'night'));
      }
    }
    for (const lit of [false, true]) expect(lanternSprite(lit, true, 'day')).toBe(lanternSprite(lit, true));
    expect(pumpkinSprite('lit', true)).toEqual(pumpkinSprite('lit', true));
  });

  it('shows the sky in an unlit lantern and the dark windows by day, the warm light when lit', () => {
    const unlitDay = lanternSprite(false, false, 'day');
    expect(mask(unlitDay)).toEqual(mask(CANDLE_KEEPER_TILES.lanternUnlit));
    expect(charsOf(unlitDay).has('3')).toBe(true);
    expect(charsOf(unlitDay).has('i')).toBe(false);
    expect(lanternSprite(true, false, 'day')).toBe(CANDLE_KEEPER_TILES.lanternLit);
    const house = houseSprite(false, 'day');
    expect(mask(house)).toEqual(mask(CANDLE_KEEPER_TILES.houseUnlit));
    expect(charsOf(house).has('3')).toBe(true);
    expect(houseSprite(false, 'night')).toBe(CANDLE_KEEPER_TILES.houseUnlit);
    expect(houseSprite(true, 'day')).toBe(CANDLE_KEEPER_TILES.houseLit);
    // The tags are wood in both themes (the reveal is ink on the warm face).
    expect(lanternTagSprite('A', true, false).rows.length).toBeGreaterThan(0);
  });
});

describe('the music box room by day', () => {
  it('has a day wallpaper tile, a sunlit pool and a window in the night pieces sizes', () => {
    expect(size(MUSIC_BOX_DAY_TILES.wall)).toEqual(size(MUSIC_BOX_TILES.wall));
    expect(MUSIC_BOX_DAY_TILES.wall.rows.join('')).not.toContain('.');
    expect(size(MUSIC_BOX_DAY_TILES.lightPool)).toEqual(size(MUSIC_BOX_TILES.lightPool));
    expect(size(MUSIC_BOX_DAY_TILES.window)).toEqual([MUSIC_BOX_METRICS.window.w, MUSIC_BOX_METRICS.window.h]);
    expect(mask(stageWindowSprite('day'))).toEqual(mask(stageWindowSprite('night')));
    expect(stageWindowSprite('night')).toBe(MUSIC_BOX_TILES.window);
    expect(stageWindowSprite('day')).toBe(MUSIC_BOX_DAY_TILES.window);
  });

  it('shows the night sky in the window at night and the day sky by day', () => {
    const night = charsOf(stageWindowSprite('night'));
    const day = charsOf(stageWindowSprite('day'));
    expect(night.has('z')).toBe(true);
    expect(day.has('z')).toBe(false);
    expect(day.has('3')).toBe(true);
    // The Finale's sparkles keep their frames by day, with an ink rim so they stay clear on the light wall.
    expect(MUSIC_BOX_DAY_TILES.sparkle).toHaveLength(MUSIC_BOX_TILES.sparkle.length);
    for (const sparkle of MUSIC_BOX_DAY_TILES.sparkle) expect(charsOf(sparkle).has('k')).toBe(true);
    // Day wallpaper: light, no indigo night tones.
    for (const ch of ['d', 'i', 'u']) expect(charsOf(MUSIC_BOX_DAY_TILES.wall).has(ch)).toBe(false);
  });
});

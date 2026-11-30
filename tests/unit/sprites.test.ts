import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_LABEL_KEY,
  GHOST,
  SPRITES,
  SPRITE_CHAR_KEYS,
  SPRITE_PALETTE,
  labelArtSprite,
  spriteTextureData,
  usesOnlyPaletteChars,
  type Sprite,
} from '../../skeleton/src/console/art/sprites';
import { contrastRatio, hexOf } from '../../skeleton/src/console/art/palette';
import { GHOST_IDLE_ANIM } from '../../skeleton/src/console/art/motion';
import { DEFAULT_LABEL_ART } from '../../skeleton/src/console/discovery';
import { labelPictureSprite } from '../../skeleton/src/console/art/cartridge-art';

const appsDir = join(__dirname, '..', '..', 'apps');

function usedLabelArtKeys(): string[] {
  return readdirSync(appsDir)
    .filter((folder) => existsSync(join(appsDir, folder, 'cartridge.json')))
    .map((folder) => JSON.parse(readFileSync(join(appsDir, folder, 'cartridge.json'), 'utf8')))
    .map((manifest: { labelArt?: unknown }) => manifest.labelArt)
    .filter((key): key is string => typeof key === 'string');
}

function size(sprite: Sprite): string {
  return `${sprite.rows[0]?.length ?? 0}x${sprite.rows.length}`;
}

describe('Sprite kit: ghost', () => {
  it('has idle, hop and carry, each with 2-4 equal-size frames', () => {
    expect(Object.keys(GHOST).sort()).toEqual(['carry', 'hop', 'idle']);
    for (const frames of Object.values(GHOST)) {
      expect(frames.length).toBeGreaterThanOrEqual(2);
      expect(frames.length).toBeLessThanOrEqual(4);
      const first = size(frames[0] as Sprite);
      for (const frame of frames) expect(size(frame)).toBe(first);
    }
  });

  it('idle frame count matches the ghostIdle animation', () => {
    expect(GHOST.idle).toHaveLength(GHOST_IDLE_ANIM.frames);
  });
});

describe('Sprite kit: label art', () => {
  it('every labelArt key used by apps/*/cartridge.json resolves to its own label picture', () => {
    // The shelf prints the label picture (cartridge-art.ts) on each cartridge; a new game adds its
    // picture there. The older spine sprites below stay for the first four games.
    const keys = usedLabelArtKeys();
    expect(keys).toEqual(expect.arrayContaining(['ghost', 'candle', 'musicbox']));
    const pictures = keys.map((key) => labelPictureSprite(key));
    for (const picture of pictures) expect(picture).not.toBe(labelPictureSprite(DEFAULT_LABEL_ART));
    expect(new Set(pictures).size).toBe(new Set(keys).size);
  });

  it('maps the four game keys to their spines', () => {
    expect(labelArtSprite('ghost')).toBe(SPRITES.cartGhost);
    expect(labelArtSprite('candle')).toBe(SPRITES.cartCandle);
    expect(labelArtSprite('musicbox')).toBe(SPRITES.cartMusicbox);
    expect(labelArtSprite('pumpkin')).toBe(SPRITES.cartPumpkin);
  });

  it('the default key is the one Discovery uses', () => {
    expect(DEFAULT_LABEL_KEY).toBe(DEFAULT_LABEL_ART);
    expect(labelArtSprite(DEFAULT_LABEL_ART)).toBe(SPRITES.cartDefault);
  });

  it('unknown and missing keys give the default spine', () => {
    for (const key of [undefined, '', 'nope', 'Ghost', 'constructor', 'toString', '__proto__']) {
      expect(labelArtSprite(key)).toBe(SPRITES.cartDefault);
    }
  });
});

describe('spriteTextureData', () => {
  const all: Sprite[] = [...Object.values(SPRITES), ...Object.values(GHOST).flat()];

  for (const highContrast of [false, true]) {
    it(`maps every used character to its token colour (highContrast=${highContrast})`, () => {
      for (const sprite of all) {
        const { data, palette } = spriteTextureData(sprite, highContrast);
        expect(data).toEqual([...sprite.rows]);
        expect(data).not.toBe(sprite.rows);
        for (const ch of new Set(data.join(''))) {
          if (ch === '.' || ch === ' ') {
            expect(palette[ch]).toBeUndefined();
            continue;
          }
          const token = SPRITE_PALETTE[ch];
          expect(token, `char '${ch}'`).toBeDefined();
          expect(palette[ch]).toBe(hexOf(token!, highContrast));
        }
      }
    });
  }
});

// ---------------------------------------------------------------------------
// The GHOST HOP spine (Requirement 18).

type Px = readonly [number, number];

/** 4-connected regions of opaque, non-ink pixels: shapes are separated by their `ink` outlines. */
function inkBoundedRegions(rows: readonly string[]): Px[][] {
  const at = (x: number, y: number): string => rows[y]?.charAt(x) ?? '';
  const seen = new Set<string>();
  const regions: Px[][] = [];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < (rows[y]?.length ?? 0); x++) {
      const ch = at(x, y);
      if (ch === 'k' || ch === '.' || ch === ' ' || seen.has(`${x},${y}`)) continue;
      const region: Px[] = [];
      const stack: Px[] = [[x, y]];
      seen.add(`${x},${y}`);
      while (stack.length > 0) {
        const [cx, cy] = stack.pop()!;
        region.push([cx, cy]);
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]] as const) {
          const n = at(nx, ny);
          if (n === '' || n === 'k' || n === '.' || n === ' ' || seen.has(`${nx},${ny}`)) continue;
          seen.add(`${nx},${ny}`);
          stack.push([nx, ny]);
        }
      }
      regions.push(region);
    }
  }
  return regions;
}

const NEIGHBOURS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

/** `ink` pixels whose 4 neighbours all lie in `region` (holes such as eyes). */
function enclosedInk(rows: readonly string[], region: readonly Px[]): Px[] {
  const inside = new Set(region.map(([x, y]) => `${x},${y}`));
  const out: Px[] = [];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < (rows[y]?.length ?? 0); x++) {
      if (rows[y]?.charAt(x) !== 'k') continue;
      if (NEIGHBOURS.every(([dx, dy]) => inside.has(`${x + dx},${y + dy}`))) out.push([x, y]);
    }
  }
  return out;
}

/** The `ink` outline of a region: ink pixels 4-adjacent to it, minus its enclosed holes. */
function outlineOf(rows: readonly string[], region: readonly Px[]): Set<string> {
  const holes = new Set(enclosedInk(rows, region).map(([x, y]) => `${x},${y}`));
  const out = new Set<string>();
  for (const [x, y] of region) {
    for (const [dx, dy] of NEIGHBOURS) {
      const key = `${x + dx},${y + dy}`;
      if (rows[y + dy]?.charAt(x + dx) === 'k' && !holes.has(key)) out.add(key);
    }
  }
  return out;
}

function bbox(keys: Iterable<string>): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const key of keys) {
    const [x, y] = key.split(',').map(Number) as [number, number];
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

/** The old spine frame, kept for the cartridges that still use the small cream icon window. */
function oldSpine(icon: readonly [string, string, string, string, string]): string[] {
  return [
    'kkkkkkkkkkkk', 'kllllllllllk', 'klvvvvvvvvlk', 'klkkkkkkkklk',
    ...icon.map((r) => 'klk' + r + 'klk'),
    'klkkkkkkkklk', 'kllllllllllk', 'kllllllllllk', 'klqqqqqqqqlk', 'klqgggggqqlk', 'klqqqqqqqqlk',
    'kllllllllllk', 'kllllllllllk', 'kllllllllllk', 'klvvvvvvvvlk', 'kllllllllllk', 'kllllllllllk',
    'klvvvvvvvvlk', 'kllllllllllk', 'kllllllllllk', 'kllllllllllk', 'klvvvvvvvvlk', 'kllllllllllk',
    'kkkkkkkkkkkk',
  ];
}

describe('Sprite kit: GHOST HOP spine', () => {
  const rows = SPRITES.cartGhost.rows;
  const regions = inkBoundedRegions(rows);
  const isGhost = (r: Px[]): boolean =>
    enclosedInk(rows, r).length === 2 && r.some(([x, y]) => 'cm'.includes(rows[y]!.charAt(x)));
  const ghosts = regions.filter(isGhost);
  const ghost = ghosts[0] ?? [];
  const ghostBox = bbox(ghost.map(([x, y]) => `${x},${y}`));
  const stones = regions.filter(
    (r) => r !== ghost && r.some(([x, y]) => rows[y]!.charAt(x) === 'o') && bbox(r.map(([x, y]) => `${x},${y}`)).y0 > ghostBox.y1,
  );
  const stone = stones[0] ?? [];

  it('keeps the 12x28 spine size and uses only the 16 console sprite characters', () => {
    expect(size(SPRITES.cartGhost)).toBe('12x28');
    for (const row of rows) expect(row).toHaveLength(12);
    expect(usesOnlyPaletteChars(SPRITES.cartGhost)).toBe(true);
    for (const ch of new Set(rows.join(''))) expect(SPRITE_CHAR_KEYS, `char '${ch}'`).toContain(ch);
  });

  it('draws one ghost shape with two ink eye pixels inside it, side by side', () => {
    expect(ghosts).toHaveLength(1);
    const eyes = enclosedInk(rows, ghost);
    expect(eyes).toHaveLength(2);
    const [[ax, ay], [bx, by]] = eyes as [Px, Px];
    expect(ay).toBe(by);
    expect(Math.abs(ax - bx)).toBeGreaterThanOrEqual(2);
  });

  it('draws a separate outlined pumpkin below the ghost (no gravestone)', () => {
    expect(stones).toHaveLength(1);
    const ghostOutline = outlineOf(rows, ghost);
    const stoneOutline = outlineOf(rows, stone);
    for (const key of stoneOutline) expect(ghostOutline.has(key), key).toBe(false);
    // Both shapes are closed by ink: no pixel of either touches the sprite edge.
    for (const [x, y] of [...ghost, ...stone]) {
      expect(x > 0 && x < 11 && y > 0 && y < 27, `${x},${y}`).toBe(true);
    }
  });

  it('the ghost over the pumpkin fills an icon area of at least 8x10 art px', () => {
    const keys = [...ghost, ...stone].map(([x, y]) => `${x},${y}`);
    const box = bbox([...keys, ...outlineOf(rows, ghost), ...outlineOf(rows, stone)]);
    expect(box.x1 - box.x0 + 1).toBeGreaterThanOrEqual(8);
    expect(box.y1 - box.y0 + 1).toBeGreaterThanOrEqual(10);
  });

  it('leaves the music box, pumpkin and default spines as they were', () => {
    expectOldSmallWindowSpines();
  });
});

/** The music box, pumpkin and default spines keep the small cream icon window. */
function expectOldSmallWindowSpines(): void {
  expect(SPRITES.cartMusicbox.rows).toEqual(oldSpine(['cccckc', 'ccckkc', 'cccckc', 'ckkckc', 'ckkccc']));
  expect(SPRITES.cartPumpkin.rows).toEqual(oldSpine(['cccmcc', 'cooooc', 'oooooo', 'okooko', 'cooooc']));
  expect(SPRITES.cartDefault.rows).toEqual(oldSpine(['cccccc', 'ccggcc', 'cggggc', 'ccggcc', 'cccccc']));
  for (const name of ['cartMusicbox', 'cartPumpkin', 'cartDefault'] as const) {
    expect(size(SPRITES[name])).toBe('12x28');
  }
}

// ---------------------------------------------------------------------------
// The CANDLE KEEPER spine (candle-keeper Requirement 18).

/** The GHOST HOP spine (the ghost above a big pumpkin, no gravestone); the Candle Keeper redraw must not touch it. */
const GHOST_HOP_SPINE = [
  'kkkkkkkkkkkk', 'klvvvvvvvvlk', 'kkkkkkkkkkkk', 'kuuccuuuuuuk', 'kuccuuuucuuk', 'kuugguuuuuuk',
  'kuuuuuuuuuuk', 'kuuukkkkuuuk', 'kuukcccckuuk', 'kukcccccckuk', 'kukckcckckuk', 'kukcommmmkuk',
  'kukmkmmkmkuk', 'kuukukkukuuk', 'kuuuuuuuuuuk', 'kuuuukwkuuuk', 'kuukkkkkkkuk', 'kuukgooeokuk',
  'kuukoooookuk', 'kkkkkkkkkkkk', 'kmmmmmmmmmmk', 'kkkkkkkkkkkk', 'kllllllllllk', 'klqqqqqqqqlk',
  'klqgggggqqlk', 'klqqqqqqqqlk', 'kllllllllllk', 'kkkkkkkkkkkk',
];

describe('Sprite kit: CANDLE KEEPER spine', () => {
  const sprite = SPRITES.cartCandle;
  const rows = sprite.rows;
  const at = (x: number, y: number): string => rows[y]?.charAt(x) ?? '';
  const regions = inkBoundedRegions(rows);
  const ghosts = regions.filter(
    (r) => enclosedInk(rows, r).length === 2 && r.some(([x, y]) => 'cm'.includes(at(x, y))),
  );
  const ghost = ghosts[0] ?? [];
  const ghostBox = bbox(ghost.map(([x, y]) => `${x},${y}`));
  // Lantern glass: a shape of glow colours only (cream, gold, pumpkin, ember), closed by ink, with
  // gold glass around a pumpkin flame.
  const lanterns = regions.filter(
    (r) =>
      r.every(([x, y]) => 'cgoe'.includes(at(x, y))) &&
      r.some(([x, y]) => at(x, y) === 'g') &&
      r.some(([x, y]) => at(x, y) === 'o'),
  );
  const lantern = lanterns[0] ?? [];

  it('keeps the 12x28 spine size and uses only the 16 console sprite characters', () => {
    expect(size(sprite)).toBe('12x28');
    for (const row of rows) expect(row).toHaveLength(12);
    expect(usesOnlyPaletteChars(sprite)).toBe(true);
    for (const ch of new Set(rows.join(''))) expect(SPRITE_CHAR_KEYS, `char '${ch}'`).toContain(ch);
  });

  it('draws the ghost with two ink eyes side by side that stay readable in high contrast', () => {
    expect(ghosts).toHaveLength(1);
    const eyes = enclosedInk(rows, ghost);
    const [[ax, ay], [bx, by]] = eyes as [Px, Px];
    expect(ay).toBe(by);
    expect(Math.abs(ax - bx)).toBeGreaterThanOrEqual(2);
    const { data, palette } = spriteTextureData(sprite, true);
    const hcAt = (x: number, y: number): string => palette[data[y]!.charAt(x)]!;
    for (const [x, y] of eyes) {
      for (const [dx, dy] of NEIGHBOURS) {
        expect(contrastRatio(hcAt(x, y), hcAt(x + dx, y + dy)), `eye ${x},${y}`).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it('the ghost lifts a lit candle: cream wax on its outline with a pumpkin and gold flame above', () => {
    const outline = outlineOf(rows, ghost);
    const wax: Px[] = [];
    for (let y = 1; y < rows.length; y++) {
      for (let x = 0; x < 12; x++) {
        if (at(x, y) !== 'c' || ghost.some(([gx, gy]) => gx === x && gy === y)) continue;
        if (outline.has(`${x},${y + 1}`)) wax.push([x, y]);
      }
    }
    expect(wax.length).toBeGreaterThanOrEqual(1);
    const [wx, wy] = wax[0]!;
    const flame = [at(wx, wy - 1), at(wx, wy - 2)];
    expect(flame).toContain('o');
    expect(flame).toContain('g');
  });

  it('draws one ink-outlined lantern below the ghost with gold glass and a pumpkin or gold flame', () => {
    expect(lanterns).toHaveLength(1);
    const inside = new Set(lantern.map(([x, y]) => `${x},${y}`));
    for (const [x, y] of lantern) {
      expect(x > 0 && x < 11 && y > 0 && y < 27, `${x},${y}`).toBe(true);
      for (const [dx, dy] of NEIGHBOURS) {
        if (!inside.has(`${x + dx},${y + dy}`)) expect(at(x + dx, y + dy), `${x + dx},${y + dy}`).toBe('k');
      }
    }
    const chars = lantern.map(([x, y]) => at(x, y));
    expect(chars.filter((ch) => ch === 'g').length).toBeGreaterThanOrEqual(3);
    expect(chars.filter((ch) => ch === 'o').length).toBeGreaterThanOrEqual(2);
    const box = bbox(lantern.map(([x, y]) => `${x},${y}`));
    expect(box.y0).toBeGreaterThan(ghostBox.y1);
    const ghostOutline = outlineOf(rows, ghost);
    for (const key of outlineOf(rows, lantern)) expect(ghostOutline.has(key), key).toBe(false);
  });

  it('the ghost and the lantern fill an icon area of at least 8x10 art px', () => {
    const keys = [...ghost, ...lantern].map(([x, y]) => `${x},${y}`);
    const box = bbox([...keys, ...outlineOf(rows, ghost), ...outlineOf(rows, lantern)]);
    expect(box.x1 - box.x0 + 1).toBeGreaterThanOrEqual(8);
    expect(box.y1 - box.y0 + 1).toBeGreaterThanOrEqual(10);
  });

  it('keeps the title plate of the other spines', () => {
    expect(rows.slice(21)).toEqual(SPRITES.cartGhost.rows.slice(21));
  });

  it('leaves the ghost, music box, pumpkin and default spines as they were', () => {
    expect(SPRITES.cartGhost.rows).toEqual(GHOST_HOP_SPINE);
    expectOldSmallWindowSpines();
  });
});

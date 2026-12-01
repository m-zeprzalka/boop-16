// Feature: ghost-hop, Property 15: Game sprites and animations are well-formed
// **Validates: Requirements 14.5, 16.6, 16.10, 16.13, 16.14, 17.1, 20.1**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { HD_GHOST, HD_GHOST_ANIM_SPECS, HD_GHOST_SIZE, WICK_ANCHOR, type HdGhostAnim, type HdGhostCandleAnim } from '../../skeleton/src/art/ghost';
import {
  NIGHT_WORLD,
  FIREFLY_ANIM,
  STAR_PUFF_ANIM,
  STAR_TWINKLE_ANIM,
  stepPumpkinSprite,
  stumpSprite,
  type StepLook,
} from '../../skeleton/src/art/night-world';
import {
  CANDLE_FLAME_ANIMS,
  CANDLE_KEEPER_ANIMS,
  CANDLE_KEEPER_METRICS,
  CANDLE_KEEPER_TILES,
  CHIMNEY_SMOKE_ANIM,
  GRASS_SWAY_ANIM,
  LANTERN_SPARK_ANIM,
  TAG_REVEAL_SCALE,
  WIND_LEAF_ANIM,
  lanternTagWidth,
  tagRevealStyle,
} from '../../skeleton/src/art/candle-keeper-tiles';
import { RING_RADIUS, RING_SEGMENTS, RING_SEGMENT_OFFSETS, ringSegmentPositions } from '../../skeleton/src/art/candle-layout';
import { revealAt, tightTextWidth } from '../../skeleton/src/art/scene-layout';
import { GAME_HIGH_CONTRAST, GAME_SPRITE_PALETTE } from '../../skeleton/src/art/game-palette';
import { GAME_ANIMATIONS } from '../../skeleton/src/art/index';
import { BUTTERFLY_ANIM, DAY_WORLD } from '../../skeleton/src/art/day-world';
import { HC_COLOURS } from '../../skeleton/src/console/art/palette';
import { CAP_HEIGHT, measureText } from '../../skeleton/src/console/art/font';
import { withinFlashLimit, type AnimSpec } from '../../skeleton/src/console/art/motion';
import { DANCER_TURN_ANIM, MUSIC_BOX_TILES, SPARKLE_TWINKLE_ANIM } from '../../skeleton/src/art/music-box-tiles';
import type { Sprite } from '../../skeleton/src/console/art/sprites';
import { MAGIC_POT_SPARKLE, MAGIC_POT_SPARKLE_ANIM, POTION_BUBBLE_ANIM, POTION_SPLASH_ANIM, potionSprite, splashSprite } from '../../skeleton/src/art/magic-pot-tiles';

const INK = 'k';
const RUNS = 200;

type Named = readonly [string, Sprite];

function isTransparent(ch: string | undefined): boolean {
  return ch === undefined || ch === '.' || ch === ' ';
}

function isGameChar(ch: string): boolean {
  return Object.prototype.hasOwnProperty.call(GAME_SPRITE_PALETTE, ch);
}

function isSprite(value: unknown): value is Sprite {
  return typeof value === 'object' && value !== null && Array.isArray((value as Sprite).rows);
}

/** Every sprite of the shared art module: each HD ghost frame and every autumn-night tile or frame. */
const GHOST_FRAMES: Named[] = Object.entries(HD_GHOST).flatMap(([anim, frames]) =>
  frames.map((frame, i) => [`HD_GHOST.${anim}[${i}]`, frame] as const),
);
const NIGHT_WORLD_SPRITES: Named[] = Object.entries(NIGHT_WORLD).flatMap(([name, value]): Named[] => {
  if (isSprite(value)) return [[`NIGHT_WORLD.${name}`, value]];
  return (value as readonly Sprite[]).map((s, i) => [`NIGHT_WORLD.${name}[${i}]`, s] as const);
});
const ALL_SPRITES: readonly Named[] = [...GHOST_FRAMES, ...NIGHT_WORLD_SPRITES];

/**
 * A Prop_Sprite (glossary): a ghost frame, the Start_Stump, a Step_Pumpkin, a Pumpkin or a fence
 * piece. `hcSprite` is the sprite a scene draws in high contrast when it differs (the stump and the
 * step pumpkins have their own high-contrast drawing).
 */
interface Prop {
  readonly name: string;
  readonly sprite: Sprite;
  readonly hcSprite?: Sprite;
  /** Sideways-repeating tile: its left and right edges are a seam, not a silhouette edge. */
  readonly wrapsX: boolean;
}
const STEP_LOOKS: readonly StepLook[] = ['unlit', 'lit', 'glow'];
const PROPS: readonly Prop[] = [
  ...GHOST_FRAMES.map(([name, sprite]) => ({ name, sprite, wrapsX: false })),
  { name: 'NIGHT_WORLD.stump', sprite: stumpSprite(false), hcSprite: stumpSprite(true), wrapsX: false },
  ...NIGHT_WORLD.stepUnlit.flatMap((_, v) =>
    STEP_LOOKS.map((look) => ({
      name: `stepPumpkinSprite(${v}, ${look})`,
      sprite: stepPumpkinSprite(v, look, false),
      hcSprite: stepPumpkinSprite(v, look, true),
      wrapsX: false,
    })),
  ),
  { name: 'NIGHT_WORLD.pumpkinUnlit', sprite: NIGHT_WORLD.pumpkinUnlit, wrapsX: false },
  { name: 'NIGHT_WORLD.pumpkinLit', sprite: NIGHT_WORLD.pumpkinLit, wrapsX: false },
  { name: 'NIGHT_WORLD.pumpkinGlow', sprite: NIGHT_WORLD.pumpkinGlow, wrapsX: false },
  { name: 'NIGHT_WORLD.fence', sprite: NIGHT_WORLD.fence, wrapsX: true },
];
/**
 * Background props a scene leaves out in high contrast: one ink outline all the same. The cottage's
 * house is outlined too; its knoll is drawn in the far hills' night tones with no outline, like the hills.
 */
const NIGHT_TONES = new Set(['1', '2', '3']);
const BACKDROP_PROPS: readonly Prop[] = [
  {
    name: 'NIGHT_WORLD.cottage (house)',
    sprite: { rows: NIGHT_WORLD.cottage.rows.map((row) => [...row].map((ch) => (NIGHT_TONES.has(ch) ? '.' : ch)).join('')) },
    wrapsX: false,
  },
  ...NIGHT_WORLD.trees.map((sprite, i) => ({ name: `NIGHT_WORLD.trees[${i}]`, sprite, wrapsX: false })),
  { name: 'NIGHT_WORLD.pumpkinPatch', sprite: NIGHT_WORLD.pumpkinPatch, wrapsX: false },
];

/** The frame sets each AnimSpec of the shared lists plays, by spec name (one spec may drive several sets, e.g. every leaf). */
const GHOST_ANIM_NAMES = Object.keys(HD_GHOST) as HdGhostAnim[];
const CK_FRAME_SETS: ReadonlyArray<readonly [string, readonly (readonly Sprite[])[]]> = [
  [WIND_LEAF_ANIM.name, CANDLE_KEEPER_TILES.windLeaves],
  [GRASS_SWAY_ANIM.name, [CANDLE_KEEPER_TILES.grassSway]],
  [CHIMNEY_SMOKE_ANIM.name, [CANDLE_KEEPER_TILES.chimneySmoke]],
  ...CANDLE_FLAME_ANIMS.map((spec, i) => [spec.name, [CANDLE_KEEPER_TILES.candleFlames[i] ?? []]] as const),
  [LANTERN_SPARK_ANIM.name, [CANDLE_KEEPER_TILES.lanternSpark]],
];
const FRAMES_BY_SPEC: ReadonlyMap<string, readonly (readonly Sprite[])[]> = new Map<string, readonly (readonly Sprite[])[]>([
  ...GHOST_ANIM_NAMES.map((anim) => [HD_GHOST_ANIM_SPECS[anim].name, [HD_GHOST[anim]]] as const),
  [STAR_TWINKLE_ANIM.name, [NIGHT_WORLD.starTwinkle]],
  [FIREFLY_ANIM.name, [NIGHT_WORLD.firefly]],
  [BUTTERFLY_ANIM.name, DAY_WORLD.butterflies],
  [STAR_PUFF_ANIM.name, [NIGHT_WORLD.starParticle]],
  ...CK_FRAME_SETS,
  [DANCER_TURN_ANIM.name, [MUSIC_BOX_TILES.dancer]],
  [SPARKLE_TWINKLE_ANIM.name, [MUSIC_BOX_TILES.sparkle]],
  [POTION_BUBBLE_ANIM.name, [[potionSprite('water', 0, false), potionSprite('water', 1, false)]]],
  [MAGIC_POT_SPARKLE_ANIM.name, [MAGIC_POT_SPARKLE]],
  [POTION_SPLASH_ANIM.name, [[0, 1, 2].map((f) => splashSprite('water', f, false))]],
]);
/** The shared list of every game animation (Requirement 16.10). */
const ALL_ANIMS: readonly AnimSpec[] = GAME_ANIMATIONS;

function width(sprite: Sprite): number {
  return sprite.rows[0]?.length ?? 0;
}

function pixelAt(prop: Prop, x: number, y: number): string | undefined {
  const w = width(prop.sprite);
  const xx = prop.wrapsX ? ((x % w) + w) % w : x;
  return prop.sprite.rows[y]?.[xx];
}

/** Opaque pixel sharing an edge with a transparent pixel (or the sprite edge): an outline pixel. */
function onOutline(prop: Prop, x: number, y: number): boolean {
  return (
    isTransparent(pixelAt(prop, x - 1, y)) ||
    isTransparent(pixelAt(prop, x + 1, y)) ||
    isTransparent(pixelAt(prop, x, y - 1)) ||
    isTransparent(pixelAt(prop, x, y + 1))
  );
}

/** Lowest row holding an opaque pixel: the pose's contact with the ground. */
function bottomRow(sprite: Sprite): number {
  for (let y = sprite.rows.length - 1; y >= 0; y--) {
    if ([...(sprite.rows[y] ?? '')].some((ch) => !isTransparent(ch))) return y;
  }
  return -1;
}

function opaqueCount(sprite: Sprite): number {
  return sprite.rows.reduce((n, row) => n + [...row].filter((ch) => !isTransparent(ch)).length, 0);
}

describe('Property 15: Game sprites and animations are well-formed', () => {
  it('every sprite is rectangular and uses only transparent or game-palette characters', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ALL_SPRITES), ([name, sprite]) => {
        expect(sprite.rows.length, name).toBeGreaterThanOrEqual(1);
        const w = width(sprite);
        expect(w, name).toBeGreaterThanOrEqual(1);
        for (const row of sprite.rows) {
          expect(row.length, name).toBe(w);
          for (const ch of row) {
            expect(isTransparent(ch) || isGameChar(ch), `${name}: '${ch}'`).toBe(true);
          }
        }
      }),
      { numRuns: RUNS, examples: ALL_SPRITES.map((s) => [s] as [Named]) },
    );
  });

  it('every HD ghost frame is 32x32 art px', () => {
    fc.assert(
      fc.property(fc.constantFrom(...GHOST_FRAMES), ([name, sprite]) => {
        expect(sprite.rows.length, name).toBe(HD_GHOST_SIZE);
        for (const row of sprite.rows) expect(row.length, name).toBe(HD_GHOST_SIZE);
      }),
      { numRuns: RUNS, examples: GHOST_FRAMES.map((s) => [s] as [Named]) },
    );
  });

  it('every opaque pixel next to a transparent pixel of a Prop_Sprite is ink (one outline)', () => {
    const all = [...PROPS, ...PROPS.flatMap((p) => (p.hcSprite ? [{ ...p, name: `${p.name} hc`, sprite: p.hcSprite }] : [])), ...BACKDROP_PROPS];
    fc.assert(
      fc.property(fc.constantFrom(...all), (prop) => {
        prop.sprite.rows.forEach((row, y) => {
          [...row].forEach((ch, x) => {
            if (isTransparent(ch) || !onOutline(prop, x, y)) return;
            expect(ch, `${prop.name} at (${x}, ${y})`).toBe(INK);
          });
        });
      }),
      { numRuns: RUNS, examples: all.map((p) => [p] as [Prop]) },
    );
  });

  it('at least half of the pixels inside the outline of a Prop_Sprite stay visible in high contrast', () => {
    fc.assert(
      fc.property(fc.constantFrom(...PROPS), (base) => {
        const prop = { ...base, sprite: base.hcSprite ?? base.sprite };
        let inside = 0;
        let visible = 0;
        prop.sprite.rows.forEach((row, y) => {
          [...row].forEach((ch, x) => {
            if (isTransparent(ch) || onOutline(prop, x, y)) return;
            inside++;
            const token = GAME_SPRITE_PALETTE[ch];
            if (token !== undefined && GAME_HIGH_CONTRAST[token] !== HC_COLOURS.hcBg) visible++;
          });
        });
        expect(inside, prop.name).toBeGreaterThan(0);
        expect(visible * 2, `${prop.name}: ${visible} of ${inside}`).toBeGreaterThanOrEqual(inside);
      }),
      { numRuns: RUNS, examples: PROPS.map((p) => [p] as [Prop]) },
    );
  });

  it('every animation in the shared lists has 2-6 equal-size frames, and every loop is within the flash limit', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ALL_ANIMS), (spec) => {
        const sets = FRAMES_BY_SPEC.get(spec.name);
        expect(sets, `${spec.name} has frames`).toBeDefined();
        if (sets === undefined) return;
        expect(sets.length, spec.name).toBeGreaterThanOrEqual(1);
        for (const frames of sets) {
          expect(spec.frames, spec.name).toBe(frames.length);
          expect(frames.length, spec.name).toBeGreaterThanOrEqual(2);
          expect(frames.length, spec.name).toBeLessThanOrEqual(6);
          const first = frames[0] as Sprite;
          for (const frame of frames) {
            expect(frame.rows.length, spec.name).toBe(first.rows.length);
            expect(width(frame), spec.name).toBe(width(first));
          }
        }
        // Looping animations change at most 3 times per second. One-shot Pose_Sequences
        // (hopUp, hopAir, land, happyLoop, the star puff) are started by a signal and may
        // step faster: their frames change pose, not brightness (Requirement 19.3).
        if (spec.idle) expect(withinFlashLimit(spec), spec.name).toBe(true);
      }),
      { numRuns: RUNS, examples: ALL_ANIMS.map((a) => [a] as [AnimSpec]) },
    );
  });

  it('frame 0 of every animation is the calm resting look', () => {
    const rest = HD_GHOST.idle[0] as Sprite;
    fc.assert(
      fc.property(fc.constantFrom(...ALL_ANIMS), (spec) => {
        for (const frames of FRAMES_BY_SPEC.get(spec.name) ?? [[]]) {
          const first = frames[0];
          expect(first, spec.name).toBeDefined();
          if (first === undefined) return;
          const ghostAnim = GHOST_ANIM_NAMES.find((anim) => HD_GHOST_ANIM_SPECS[anim].name === spec.name);
          if (ghostAnim !== undefined) {
            // Every ghost pose sequence starts from the shared rest frame; the candle animations
            // rest with the candle, and lift starts from the carry rest.
            if (ghostAnim === 'lift') expect(first.rows, spec.name).toEqual(HD_GHOST.carry[0]?.rows);
            else if (ghostAnim !== 'carry' && ghostAnim !== 'shield') expect(first.rows, spec.name).toEqual(rest.rows);
            // The rest frame is grounded: no other frame of the animation sits lower.
            for (const frame of frames) expect(bottomRow(first), spec.name).toBeGreaterThanOrEqual(bottomRow(frame));
          } else {
            // A tile animation rests on its dimmest frame: no frame has fewer lit pixels.
            for (const frame of frames) expect(opaqueCount(first), spec.name).toBeLessThanOrEqual(opaqueCount(frame));
          }
        }
      }),
      { numRuns: RUNS, examples: ALL_ANIMS.map((a) => [a] as [AnimSpec]) },
    );
  });
});

// Feature: candle-keeper, Property 22: The Candle Keeper tiles and new ghost frames are well-formed
// **Validates: Requirements 15.6, 16.2, 16.4, 16.5, 16.6, 16.8, 16.9, 16.10, 16.11, 16.12, 17.3, 20.1**

/** Every sprite under `value`, however deeply its frame arrays nest (candleFlames and windLeaves are arrays of frame arrays). */
function flattenSprites(name: string, value: unknown): Named[] {
  if (isSprite(value)) return [[name, value]];
  if (Array.isArray(value)) return value.flatMap((item, i) => flattenSprites(`${name}[${i}]`, item));
  return [];
}

function asProp([name, sprite]: Named): Prop {
  return { name, sprite, wrapsX: false };
}

const CK_TILE_ENTRIES = Object.entries(CANDLE_KEEPER_TILES);
const CK_SPRITES: readonly Named[] = CK_TILE_ENTRIES.flatMap(([name, value]) => flattenSprites(`CANDLE_KEEPER_TILES.${name}`, value));
const CANDLE_ANIMS: readonly HdGhostCandleAnim[] = ['carry', 'lift', 'shield'];
const CANDLE_FRAMES: readonly Named[] = CANDLE_ANIMS.flatMap((anim) =>
  HD_GHOST[anim].map((frame, i) => [`HD_GHOST.${anim}[${i}]`, frame] as const),
);
const CANDLE_FRAME_REFS: ReadonlyArray<readonly [HdGhostCandleAnim, number]> = CANDLE_ANIMS.flatMap((anim) =>
  HD_GHOST[anim].map((_, i) => [anim, i] as const),
);

/** Prop_Sprites of the Candle_Keeper_Tiles (see the tile module's doc) plus the new and changed ghost frames. */
const CK_PROPS: readonly Prop[] = [
  ...(['lanternUnlit', 'lanternLit', 'lanternTag', 'lanternIcon', 'houseUnlit', 'houseLit'] as const).map((name) =>
    asProp([`CANDLE_KEEPER_TILES.${name}`, CANDLE_KEEPER_TILES[name]]),
  ),
  ...flattenSprites('CANDLE_KEEPER_TILES.candleFlames', CANDLE_KEEPER_TILES.candleFlames).map(asProp),
  ...flattenSprites('CANDLE_KEEPER_TILES.windLeaves', CANDLE_KEEPER_TILES.windLeaves).map(asProp),
  ...CANDLE_FRAMES.map(asProp),
];
/** The ring beads carry the same one-pixel ink outline. */
const RING_PIECES: readonly Prop[] = (['ringSegmentLit', 'ringSegmentUnlit', 'ringSegmentUnlitHc'] as const).map((name) =>
  asProp([`CANDLE_KEEPER_TILES.${name}`, CANDLE_KEEPER_TILES[name]]),
);
/** So does the little flame in the ring's middle, in every look. */
const RING_CORES: readonly Prop[] = (['ringCoreLit', 'ringCoreUnlit', 'ringCoreUnlitHc'] as const).map((name) =>
  asProp([`CANDLE_KEEPER_TILES.${name}`, CANDLE_KEEPER_TILES[name]]),
);

/** Every AnimSpec this feature adds or changes: the tile loops, the spark, and the candle ghost animations. */
const NEW_SPECS: readonly AnimSpec[] = [...CANDLE_KEEPER_ANIMS, ...CANDLE_ANIMS.map((anim) => HD_GHOST_ANIM_SPECS[anim])];

/** Flame colours: gold, the warm game tones and ember. Pumpkin is also the ghost's cheek, so it is checked by place. */
const FLAME_CHARS: ReadonlySet<string> = new Set(['g', '4', '5', '6', '7', 'e']);
const PUMPKIN = 'o';

function charCounts(sprite: Sprite, skip: ReadonlySet<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const ch of sprite.rows.join('')) {
    if (isTransparent(ch) || skip.has(ch)) continue;
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  return counts;
}

/** Rows holding at least one opaque pixel other than ink: the coloured height of a flame. */
function colouredHeight(sprite: Sprite): number {
  return sprite.rows.filter((row) => [...row].some((ch) => !isTransparent(ch) && ch !== INK)).length;
}

function isMirrorSymmetric(sprite: Sprite): boolean {
  return sprite.rows.every((row) => [...row].reverse().join('') === row);
}

/** Opaque pixels of `sprite` drawn with its top-left at (x0, y0), as "x,y" keys. */
function opaqueCells(sprite: Sprite, x0: number, y0: number): string[] {
  const cells: string[] = [];
  sprite.rows.forEach((row, y) => [...row].forEach((ch, x) => !isTransparent(ch) && cells.push(`${x0 + x},${y0 + y}`)));
  return cells;
}

/** Each opaque pixel of a frame is 8-connected, inside the frame, to its bottom row (no floating pixels). */
function rootedInBottomRow(sprite: Sprite): boolean {
  const h = sprite.rows.length;
  const seen = new Set<string>();
  const stack: Array<readonly [number, number]> = [];
  [...(sprite.rows[h - 1] ?? '')].forEach((ch, x) => {
    if (!isTransparent(ch)) {
      seen.add(`${x},${h - 1}`);
      stack.push([x, h - 1]);
    }
  });
  while (stack.length > 0) {
    const [x, y] = stack.pop() as readonly [number, number];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const key = `${x + dx},${y + dy}`;
        if (seen.has(key) || isTransparent(sprite.rows[y + dy]?.[x + dx])) continue;
        seen.add(key);
        stack.push([x + dx, y + dy]);
      }
    }
  }
  return opaqueCount(sprite) === seen.size;
}

describe('Property 22: The Candle Keeper tiles and new ghost frames are well-formed', () => {
  it('every tile sprite and new ghost frame is rectangular and uses only transparent or game-palette characters', () => {
    // The nested frame arrays are flattened: every tile entry yields at least one sprite.
    for (const [name, value] of CK_TILE_ENTRIES) expect(flattenSprites(name, value).length, name).toBeGreaterThan(0);
    const all = [...CK_SPRITES, ...CANDLE_FRAMES];
    fc.assert(
      fc.property(fc.constantFrom(...all), ([name, sprite]) => {
        expect(sprite.rows.length, name).toBeGreaterThanOrEqual(1);
        const w = width(sprite);
        expect(w, name).toBeGreaterThanOrEqual(1);
        for (const row of sprite.rows) {
          expect(row.length, name).toBe(w);
          for (const ch of row) expect(isTransparent(ch) || isGameChar(ch), `${name}: '${ch}'`).toBe(true);
        }
      }),
      { numRuns: RUNS, examples: all.map((s) => [s] as [Named]) },
    );
  });

  it('every opaque pixel next to a transparent pixel of a Prop_Sprite or ring bead is ink (one 1-px outline)', () => {
    const pieces = [...CK_PROPS, ...RING_PIECES, ...RING_CORES];
    fc.assert(
      fc.property(fc.constantFrom(...pieces), (prop) => {
        prop.sprite.rows.forEach((row, y) => {
          [...row].forEach((ch, x) => {
            if (isTransparent(ch) || !onOutline(prop, x, y)) return;
            expect(ch, `${prop.name} at (${x}, ${y})`).toBe(INK);
          });
        });
      }),
      { numRuns: RUNS, examples: pieces.map((p) => [p] as [Prop]) },
    );
  });

  it('at least half of the pixels inside the outline of every Prop_Sprite map to a high-contrast colour other than hcBg', () => {
    fc.assert(
      fc.property(fc.constantFrom(...CK_PROPS), (prop) => {
        let inside = 0;
        let visible = 0;
        prop.sprite.rows.forEach((row, y) => {
          [...row].forEach((ch, x) => {
            if (isTransparent(ch) || onOutline(prop, x, y)) return;
            inside++;
            const token = GAME_SPRITE_PALETTE[ch];
            if (token !== undefined && GAME_HIGH_CONTRAST[token] !== HC_COLOURS.hcBg) visible++;
          });
        });
        expect(inside, prop.name).toBeGreaterThan(0);
        expect(visible * 2, `${prop.name}: ${visible} of ${inside}`).toBeGreaterThanOrEqual(inside);
      }),
      { numRuns: RUNS, examples: CK_PROPS.map((p) => [p] as [Prop]) },
    );
  });

  it('carry, lift and shield draw the candle and wick with no flame, and every frame has a Wick_Anchor on the wick', () => {
    const restPumpkins = charCounts(HD_GHOST.idle[0] as Sprite, new Set()).get(PUMPKIN) ?? 0;
    for (const anim of CANDLE_ANIMS) expect(WICK_ANCHOR[anim].length, anim).toBe(HD_GHOST[anim].length);
    fc.assert(
      fc.property(fc.constantFrom(...CANDLE_FRAME_REFS), ([anim, i]) => {
        const frame = HD_GHOST[anim][i] as Sprite;
        const name = `${anim}[${i}]`;
        // No flame: no flame colour anywhere, and pumpkin only for the cheek on the left of the face.
        const rows = frame.rows.join('');
        for (const ch of rows) expect(FLAME_CHARS.has(ch), `${name}: flame colour '${ch}'`).toBe(false);
        expect(charCounts(frame, new Set()).get(PUMPKIN) ?? 0, `${name}: pumpkin pixels`).toBe(restPumpkins);
        frame.rows.forEach((row, y) =>
          [...row].forEach((ch, x) => ch === PUMPKIN && expect(x, `${name}: pumpkin at (${x}, ${y})`).toBeLessThan(HD_GHOST_SIZE / 2)),
        );
        // The Wick_Anchor: a whole pixel inside the frame, on the ink wick, over the candle's top outline and its wax.
        const anchor = WICK_ANCHOR[anim][i];
        expect(anchor, name).toBeDefined();
        if (anchor === undefined) return;
        expect(Number.isInteger(anchor.x) && Number.isInteger(anchor.y), name).toBe(true);
        expect(anchor.x >= 0 && anchor.x < HD_GHOST_SIZE && anchor.y >= 0 && anchor.y + 2 < HD_GHOST_SIZE, name).toBe(true);
        expect(frame.rows[anchor.y]?.[anchor.x], `${name}: wick`).toBe(INK);
        expect(frame.rows[anchor.y + 1]?.[anchor.x], `${name}: candle top`).toBe(INK);
        expect(frame.rows[anchor.y + 2]?.[anchor.x], `${name}: wax`).toBe('c');
      }),
      { numRuns: RUNS, examples: CANDLE_FRAME_REFS.map((r) => [r] as [readonly [HdGhostCandleAnim, number]]) },
    );
  });

  it('the candle flame comes in 4 growing sizes of 2-4 same-coloured sway frames, size 1 at least 3 px tall', () => {
    const flames = CANDLE_KEEPER_TILES.candleFlames;
    expect(flames).toHaveLength(4);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: flames.length - 1 }), (size) => {
        const frames = flames[size] ?? [];
        const first = frames[0] as Sprite;
        expect(frames.length, `size ${size + 1}`).toBeGreaterThanOrEqual(2);
        expect(frames.length, `size ${size + 1}`).toBeLessThanOrEqual(4);
        const colours = charCounts(first, new Set([INK]));
        for (const frame of frames) {
          expect(width(frame), `size ${size + 1}`).toBe(width(first));
          expect(frame.rows.length, `size ${size + 1}`).toBe(first.rows.length);
          // A sway moves the shape only: the same colours in the same amounts.
          expect(charCounts(frame, new Set([INK])), `size ${size + 1}`).toEqual(colours);
          // The base pixel that goes on the Wick_Anchor is ink in every frame.
          expect(frame.rows[frame.rows.length - 1]?.[Math.floor(width(frame) / 2)], `size ${size + 1} base`).toBe(INK);
        }
        // Frame 0 is the calm, upright flame.
        expect(isMirrorSymmetric(first), `size ${size + 1} frame 0 upright`).toBe(true);
        if (size === 0) expect(colouredHeight(first)).toBeGreaterThanOrEqual(3);
        const smaller = flames[size - 1]?.[0];
        if (smaller !== undefined) expect(colouredHeight(first), `size ${size + 1} grows`).toBeGreaterThan(colouredHeight(smaller));
      }),
      { numRuns: RUNS },
    );
  });

  it('the glow ring has RING_SEGMENTS whole-pixel segments round any centre, with no two beads overlapping', () => {
    const half = Math.floor(CANDLE_KEEPER_METRICS.ringSegment.w / 2);
    const bead = CANDLE_KEEPER_TILES.ringSegmentLit;
    expect(RING_SEGMENT_OFFSETS).toHaveLength(RING_SEGMENTS);
    for (const piece of RING_PIECES) {
      expect(width(piece.sprite), piece.name).toBe(CANDLE_KEEPER_METRICS.ringSegment.w);
      expect(piece.sprite.rows.length, piece.name).toBe(CANDLE_KEEPER_METRICS.ringSegment.h);
    }
    fc.assert(
      fc.property(
        fc.record({
          x: fc.double({ min: -2000, max: 2000, noNaN: true }),
          y: fc.double({ min: -2000, max: 2000, noNaN: true }),
        }),
        (centre) => {
          const positions = ringSegmentPositions(centre);
          expect(positions).toHaveLength(RING_SEGMENTS);
          const cx = Math.round(centre.x);
          const cy = Math.round(centre.y);
          const cells = new Set<string>();
          positions.forEach((p, i) => {
            expect(Number.isInteger(p.x) && Number.isInteger(p.y), `segment ${i}`).toBe(true);
            // Each bead's centre pixel lies on the ring round the centre (rounded to whole px).
            const r = Math.hypot(p.x + half - cx, p.y + half - cy);
            expect(Math.abs(r - RING_RADIUS), `segment ${i} radius ${r}`).toBeLessThanOrEqual(1);
            for (const cell of opaqueCells(bead, p.x, p.y)) {
              expect(cells.has(cell), `segment ${i} overlaps at ${cell}`).toBe(false);
              cells.add(cell);
            }
          });
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('the lantern tag keeps a plain face wide and tall enough for every reveal up to "100", big and clear at glyph scale 4', () => {
    const tag = CANDLE_KEEPER_TILES.lanternTag;
    const { face, w, h, maxW } = CANDLE_KEEPER_METRICS.tag;
    expect(width(tag)).toBe(w);
    expect(tag.rows).toHaveLength(h);
    expect(face.x >= 0 && face.y >= 0 && face.x + face.w <= w && face.y + face.h <= h).toBe(true);
    // Tall enough for the tallest reveal ink at scale 4 (a capital with its acute: rows 0-9 of the cell).
    expect(TAG_REVEAL_SCALE).toBe(4);
    expect(face.h).toBeGreaterThanOrEqual(4 * 10);
    expect(face.h).toBeGreaterThanOrEqual(4 * CAP_HEIGHT);
    for (let y = face.y; y < face.y + face.h; y++) {
      for (let x = face.x; x < face.x + face.w; x++) {
        const ch = tag.rows[y]?.[x];
        expect(!isTransparent(ch) && ch !== INK, `tag face at (${x}, ${y})`).toBe(true);
      }
    }
    fc.assert(
      fc.property(
        fc.constantFrom<'numbers' | 'letters'>('numbers', 'letters'),
        fc.constantFrom<'en' | 'pl'>('en', 'pl'),
        fc.integer({ min: 1, max: 100 }),
        (kind, language, index) => {
          const reveal = revealAt(kind, language, index);
          const tagW = lanternTagWidth(reveal);
          expect(tagW, reveal).toBeLessThanOrEqual(maxW);
          // Every letter and digit bold at scale 4; a longer number bold at 4 or 3; "100" regular at 3.
          const style = tagRevealStyle(reveal);
          if ([...reveal].length === 1) expect(style, reveal).toEqual({ scale: 4, cut: 'bold' });
          else expect(style.scale, reveal).toBeGreaterThanOrEqual(3);
          expect(measureText(reveal, style.cut) * style.scale, reveal).toBeLessThanOrEqual(tagW - 2 * face.x - 4);
        },
      ),
      { numRuns: RUNS, examples: [['numbers', 'en', 100], ['numbers', 'pl', 100], ['numbers', 'en', 88]] },
    );
  });

  it('the grass-sway frames tile sideways with no seam', () => {
    const frames = CANDLE_KEEPER_TILES.grassSway;
    const first = frames[0] as Sprite;
    fc.assert(
      fc.property(fc.integer({ min: 0, max: frames.length - 1 }), fc.integer({ min: 2, max: 12 }), (i, copies) => {
        const frame = frames[i] as Sprite;
        const w = width(frame);
        // A strip of `copies` tiles side by side: no pixel of one tile touches the next across the seam.
        const strip: Sprite = { rows: frame.rows.map((row) => row.repeat(copies)) };
        for (let y = 0; y < frame.rows.length; y++) {
          for (let k = 1; k < copies; k++) {
            const seam = k * w;
            for (const dy of [-1, 0, 1]) {
              const left = strip.rows[y]?.[seam - 1];
              const right = strip.rows[y + dy]?.[seam];
              expect(isTransparent(left) || isTransparent(right), `frame ${i} seam ${k} row ${y}`).toBe(true);
            }
          }
        }
        // Every blade rises whole from the ground, and the roots stay put in every frame.
        expect(rootedInBottomRow(frame), `frame ${i} rooted`).toBe(true);
        expect(frame.rows[frame.rows.length - 1], `frame ${i} roots`).toBe(first.rows[first.rows.length - 1]);
      }),
      { numRuns: RUNS },
    );
  });

  it('every new AnimSpec is in GAME_ANIMATIONS with 2-6 equal frames, frame 0 the calm look, and every new loop within the flash limit', () => {
    fc.assert(
      fc.property(fc.constantFrom(...NEW_SPECS), (spec) => {
        expect(GAME_ANIMATIONS, spec.name).toContain(spec);
        const sets = FRAMES_BY_SPEC.get(spec.name);
        expect(sets, `${spec.name} has frames`).toBeDefined();
        if (sets === undefined) return;
        const ghostAnim = CANDLE_ANIMS.find((anim) => HD_GHOST_ANIM_SPECS[anim] === spec);
        for (const frames of sets) {
          expect(frames.length, spec.name).toBe(spec.frames);
          expect(frames.length, spec.name).toBeGreaterThanOrEqual(2);
          expect(frames.length, spec.name).toBeLessThanOrEqual(6);
          const first = frames[0] as Sprite;
          for (const frame of frames) {
            expect(width(frame), spec.name).toBe(width(first));
            expect(frame.rows.length, spec.name).toBe(first.rows.length);
          }
          if (ghostAnim !== undefined) {
            // The candle rest look: grounded, and lift starts from the carry rest.
            for (const frame of frames) expect(bottomRow(first), spec.name).toBeGreaterThanOrEqual(bottomRow(frame));
            if (ghostAnim === 'lift') expect(first.rows, spec.name).toEqual(HD_GHOST.carry[0]?.rows);
            // A pose sequence keeps its colours, so a fast pose change is never a brightness flash.
            const colours = [...new Set(first.rows.join(''))].sort();
            for (const frame of frames) expect([...new Set(frame.rows.join(''))].sort(), spec.name).toEqual(colours);
          } else {
            // A tile animation rests on its dimmest frame.
            for (const frame of frames) expect(opaqueCount(first), spec.name).toBeLessThanOrEqual(opaqueCount(frame));
          }
        }
        if (spec.idle) expect(withinFlashLimit(spec), spec.name).toBe(true);
      }),
      { numRuns: RUNS, examples: NEW_SPECS.map((s) => [s] as [AnimSpec]) },
    );
  });
});

import { describe, expect, it } from 'vitest';
import {
  FIREFLY_ANIM,
  NIGHT_WORLD,
  NIGHT_WORLD_ANIMS,
  REVEAL_MARK_LIFT,
  STAR_PUFF_ANIM,
  STAR_TWINKLE_ANIM,
  crownRow,
  crownShadow,
  pumpkinSprite,
  revealCloud,
  stepPumpkinSprite,
  stumpSprite,
  tightTextSprite,
} from '../../skeleton/src/art/night-world';
import type { StepLook } from '../../skeleton/src/art/night-world';
import { HD_GHOST_SHADOWS } from '../../skeleton/src/art/ghost';
import {
  GAME_HIGH_CONTRAST,
  GAME_RAMPS,
  GAME_SPRITE_CHAR_KEYS,
  GAME_SPRITE_PALETTE,
  gameContrastRatio,
  type GameToken,
} from '../../skeleton/src/art/game-palette';
import {
  EDGE_FRAMING,
  MOON_HALO_SIZE,
  MOON_SIZE,
  PL_ALPHABET,
  REVEAL_CLOUD,
  ROW_METRICS,
  STEP_VARIANTS,
  revealAt,
  revealCloudWidth,
  revealRect,
  rowLayout,
  tightTextWidth,
} from '../../skeleton/src/art/scene-layout';
import { GLYPH_H } from '../../skeleton/src/console/art/font';
import { HC_COLOURS, TEXT_PAIRS } from '../../skeleton/src/console/art/palette';
import { withinFlashLimit } from '../../skeleton/src/console/art/motion';
import type { Sprite } from '../../skeleton/src/console/art/sprites';
import type { StepReveal } from '../../skeleton/src/cartridge';

// _Requirements: 16.9, 16.10, 16.13, 16.14, 17.3, 22.1-22.6_

/** Every autumn-night sprite with a readable name (arrays flattened). */
const ALL_SPRITES: ReadonlyArray<readonly [string, Sprite]> = Object.entries(NIGHT_WORLD).flatMap(
  ([name, value]): ReadonlyArray<readonly [string, Sprite]> =>
    Array.isArray(value)
      ? (value as Sprite[]).map((frame, i): readonly [string, Sprite] => [`${name}[${i}]`, frame])
      : [[name, value as Sprite]],
);

const spriteWidth = (s: Sprite): number => s.rows[0]?.length ?? 0;
const spriteHeight = (s: Sprite): number => s.rows.length;

const ALLOWED_CHARS = new Set<string>([...GAME_SPRITE_CHAR_KEYS, '.', ' ']);

describe('autumn-night tiles and particles', () => {
  it('every sprite is rectangular and uses only transparent or game-palette characters', () => {
    for (const [name, sprite] of ALL_SPRITES) {
      expect(spriteHeight(sprite), name).toBeGreaterThanOrEqual(1);
      const width = spriteWidth(sprite);
      expect(width, name).toBeGreaterThanOrEqual(1);
      for (const row of sprite.rows) {
        expect(row.length, `${name} row width`).toBe(width);
        for (const ch of row) expect(ALLOWED_CHARS.has(ch), `${name}: '${ch}'`).toBe(true);
      }
    }
  });

  it('provides every listed tile and particle of the autumn night', () => {
    expect(NIGHT_WORLD.skyBands.length).toBeGreaterThanOrEqual(1);
    for (const key of [
      'starSmall',
      'starBig',
      'moon',
      'moonHalo',
      'farHills',
      'nearHills',
      'cottage',
      'pumpkinPatch',
      'fence',
      'ground',
      'path',
      'foregroundGrass',
      'stump',
      'pumpkinUnlit',
      'pumpkinLit',
      'pumpkinGlow',
      'lightPool',
      'glowPool',
      'stepHalo',
    ] as const) {
      expect(NIGHT_WORLD[key].rows.length, key).toBeGreaterThanOrEqual(1);
    }
    for (const key of ['starTwinkle', 'trees', 'grassTufts', 'mushrooms', 'firefly', 'stepUnlit', 'stepLit', 'stepGlow'] as const) {
      expect(NIGHT_WORLD[key].length, key).toBeGreaterThanOrEqual(1);
    }
  });

  it('draws nothing grim: no gravestones, chapel or iron fence among the tiles', () => {
    const keys = Object.keys(NIGHT_WORLD).join(' ').toLowerCase();
    for (const word of ['grave', 'stone', 'tomb', 'chapel', 'church', 'cross']) expect(keys, word).not.toContain(word);
  });

  it('has STEP_VARIANTS Step_Pumpkins in every look, each the 44x36 ROW_METRICS footprint', () => {
    for (const look of ['stepUnlit', 'stepLit', 'stepGlow'] as const) {
      expect(NIGHT_WORLD[look], look).toHaveLength(STEP_VARIANTS);
      for (const [i, step] of NIGHT_WORLD[look].entries()) {
        expect(spriteWidth(step), `${look} ${i} width`).toBe(ROW_METRICS.stepW);
        expect(spriteHeight(step), `${look} ${i} height`).toBe(ROW_METRICS.stepH);
      }
    }
  });

  it('keeps each Step_Pumpkin the same shape in every look and mode: lighting up changes colours only', () => {
    const mask = (s: Sprite): string => s.rows.map((row) => row.replace(/[^.]/g, '#')).join('/');
    for (let v = 0; v < STEP_VARIANTS; v++) {
      const shape = mask(stepPumpkinSprite(v, 'unlit', false));
      for (const look of ['unlit', 'lit', 'glow'] as StepLook[]) {
        for (const hc of [false, true]) expect(mask(stepPumpkinSprite(v, look, hc)), `${v} ${look} ${hc}`).toBe(shape);
      }
      // Each variant also stands on the bottom row of the footprint.
      expect(NIGHT_WORLD.stepUnlit[v]!.rows[ROW_METRICS.stepH - 1]).toMatch(/k/);
    }
    expect(stepPumpkinSprite(1, 'lit', false)).toBe(NIGHT_WORLD.stepLit[1]);
    expect(stepPumpkinSprite(4, 'glow', false)).toBe(NIGHT_WORLD.stepGlow[1]);
  });

  it('draws the Start_Stump at the 36x18 ROW_METRICS footprint, in both modes', () => {
    for (const hc of [false, true]) {
      expect(spriteWidth(stumpSprite(hc))).toBe(ROW_METRICS.startW);
      expect(spriteHeight(stumpSprite(hc))).toBe(ROW_METRICS.startH);
    }
    expect(stumpSprite(false)).toBe(NIGHT_WORLD.stump);
  });

  it('gives the moon a face at least 32 art px across, moonlit from the top-left', () => {
    expect(spriteWidth(NIGHT_WORLD.moon)).toBeGreaterThanOrEqual(32);
    expect(spriteHeight(NIGHT_WORLD.moon)).toBeGreaterThanOrEqual(32);
  });

  it('draws the moon, its halo and the edge framing at the sizes the sky layout places', () => {
    expect([spriteWidth(NIGHT_WORLD.moon), spriteHeight(NIGHT_WORLD.moon)]).toEqual([MOON_SIZE, MOON_SIZE]);
    expect([spriteWidth(NIGHT_WORLD.moonHalo), spriteHeight(NIGHT_WORLD.moonHalo)]).toEqual([MOON_HALO_SIZE, MOON_HALO_SIZE]);
    const framing = [
      [NIGHT_WORLD.branch, EDGE_FRAMING.branch],
      [NIGHT_WORLD.foregroundBush, EDGE_FRAMING.bush],
      [NIGHT_WORLD.lanternPost, EDGE_FRAMING.lantern],
    ] as const;
    for (const [sprite, rect] of framing) {
      expect([spriteWidth(sprite), spriteHeight(sprite)]).toEqual([rect.w, rect.h]);
    }
  });

  it('shares one 14x14 footprint across the three small pumpkin states (the progress icon)', () => {
    const states = [NIGHT_WORLD.pumpkinUnlit, NIGHT_WORLD.pumpkinLit, NIGHT_WORLD.pumpkinGlow];
    for (const p of states) {
      expect(spriteWidth(p)).toBe(ROW_METRICS.iconSize);
      expect(spriteHeight(p)).toBe(ROW_METRICS.iconSize);
    }
  });

  it('gives the star-puff particle 4 frames of equal size', () => {
    expect(NIGHT_WORLD.starParticle).toHaveLength(4);
    const w = spriteWidth(NIGHT_WORLD.starParticle[0]!);
    const h = spriteHeight(NIGHT_WORLD.starParticle[0]!);
    for (const frame of NIGHT_WORLD.starParticle) {
      expect(spriteWidth(frame)).toBe(w);
      expect(spriteHeight(frame)).toBe(h);
    }
  });

  it('draws the sky bands with only the night-sky ramp and star colours', () => {
    const nightChars = new Set(
      Object.entries(GAME_SPRITE_PALETTE)
        .filter(([, token]) => (GAME_RAMPS.nightSky as readonly string[]).includes(token))
        .map(([char]) => char),
    );
    const starChars = new Set(['c', 'p']); // cream and periwinkle stars
    const allowed = new Set<string>([...nightChars, ...starChars, '.', ' ']);
    expect(nightChars.size).toBe(4);
    for (const [i, band] of NIGHT_WORLD.skyBands.entries()) {
      for (const row of band.rows) {
        for (const ch of row) expect(allowed.has(ch), `skyBand ${i}: '${ch}'`).toBe(true);
      }
    }
  });

  it('twinkle and firefly frame arrays match their AnimSpec frame counts', () => {
    expect(NIGHT_WORLD.starTwinkle).toHaveLength(STAR_TWINKLE_ANIM.frames);
    expect(NIGHT_WORLD.firefly).toHaveLength(FIREFLY_ANIM.frames);
    expect(NIGHT_WORLD.starParticle).toHaveLength(STAR_PUFF_ANIM.frames);
  });

  it('keeps every looping autumn-night animation within the flash limit', () => {
    for (const spec of NIGHT_WORLD_ANIMS) {
      if (spec.idle) expect(withinFlashLimit(spec), spec.name).toBe(true);
    }
  });
});

// _Requirements: 7.7, 7.9, 7.10, 14.3, 14.4, 2.7, 22.3, 22.4_

const KINDS: readonly StepReveal[] = ['numbers', 'letters'];
const LANGUAGES = ['en', 'pl'] as const;

/** Every non-empty reveal a row can show, with its step index. */
const ALL_REVEALS: ReadonlyArray<readonly [number, string]> = Array.from({ length: 100 }, (_, i) => i + 1).flatMap(
  (index) => KINDS.flatMap((kind) => LANGUAGES.map((lang) => [index, revealAt(kind, lang, index)] as const)),
);
/** The same reveals, each text once. */
const REVEAL_TEXTS: readonly string[] = [...new Set(ALL_REVEALS.map(([, text]) => text))];

/** Colour token of a sprite character, in the given mode. */
function hcOf(ch: string): string {
  const token = GAME_SPRITE_PALETTE[ch];
  return token === undefined ? 'transparent' : GAME_HIGH_CONTRAST[token];
}

// Feature: ghost-hop, Property 20: Step pumpkins light up in colour only, and every reveal fits its cloud
// **Validates: Requirements 22.2, 22.3, 22.4, 22.6** (exhaustive over every reveal, with the step-pumpkin checks above and below)
describe('reveals on a small cloud over the step', () => {
  it('sizes every cloud by its text and draws it inside the space the layout reserves', () => {
    const layout = rowLayout(100);
    for (const [index, text] of ALL_REVEALS) {
      const sprite = revealCloud(text);
      const box = revealRect(layout, index, text)!;
      expect(spriteWidth(sprite), text).toBe(revealCloudWidth(text));
      expect(spriteHeight(sprite), text).toBe(REVEAL_CLOUD.height);
      expect([box.w, box.h], text).toEqual([spriteWidth(sprite), spriteHeight(sprite)]);
      const slot = layout.reveals[index - 1]!;
      expect(box.x >= slot.x && box.x + box.w <= slot.x + slot.w, `${index} "${text}"`).toBe(true);
    }
    expect(revealCloud('').rows).toEqual([]);
  });

  it('sets every glyph pixel on the cloud, at least one cloud pixel inside the outline', () => {
    const failures: string[] = [];
    for (const text of REVEAL_TEXTS) {
      const bare = revealCloud(text, false).rows;
      const full = revealCloud(text).rows;
      full.forEach((row, y) => {
        [...row].forEach((ch, x) => {
          if (ch === bare[y]![x]) return;
          // A glyph pixel: on the cloud's body, and every neighbour is cloud too (outline, fill or ink).
          if (ch !== 'k' || bare[y]![x] === 'k' || bare[y]![x] === '.') failures.push(`"${text}" ${x},${y}`);
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const n = bare[y + dy]?.[x + dx];
              if (n === undefined || n === '.' || n === 'k') failures.push(`"${text}" ${x},${y} next to the edge`);
            }
          }
        });
      });
    }
    expect(failures).toEqual([]);
  });

  it('draws the cloud in cream with a lavender shade and one ink outline, the text in ink at 7:1 or more', () => {
    for (const text of ['7', '42', '100', 'Ą', 'Ż', 'W']) {
      const chars = new Set(revealCloud(text).rows.join('').replace(/\./g, ''));
      expect(chars, text).toEqual(new Set(['k', 'c', 'v']));
    }
    expect(gameContrastRatio('ink', 'cream', false)).toBeGreaterThanOrEqual(7);
    expect(gameContrastRatio('ink', 'lavender', false)).toBeGreaterThanOrEqual(7);
    expect(TEXT_PAIRS).toContainEqual({ fg: 'cream', bg: 'ink' });
  });

  it('keeps high contrast white and black only, with the text at the full 21:1', () => {
    for (const text of ['42', '100', 'Ą']) {
      const colours = new Set([...revealCloud(text).rows.join('')].filter((ch) => ch !== '.').map(hcOf));
      expect(colours, text).toEqual(new Set([HC_COLOURS.hcInk, HC_COLOURS.hcBg]));
    }
    expect(gameContrastRatio('ink', 'cream', true)).toBe(21);
  });

  it('draws the text with the cloud: the bare cloud is the same cloud, the text only adds ink', () => {
    const bare = revealCloud('Ą', false);
    const full = revealCloud('Ą');
    expect(spriteHeight(bare)).toBe(spriteHeight(full));
    expect(spriteWidth(bare)).toBe(spriteWidth(full));
    const inside = (s: Sprite): number => s.rows.join('').split('').filter((ch) => ch === 'k').length;
    expect(inside(full)).toBeGreaterThan(inside(bare));
    bare.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (full.rows[y]![x] !== 'k') expect(full.rows[y]![x], `${x},${y}`).toBe(ch);
    }));
  });

  // Feature: ghost-hop, Property 22: Reveals are big and clear and keep their clouds apart
  // **Validates: Requirements 24.1, 24.4**
  it('sets the reveal big and clear: a letter at glyph scale 4, its capital 20 x 24 art px', () => {
    for (const letter of ['A', 'M', 'W', 'Ł']) {
      const bare = revealCloud(letter, false).rows;
      const ink: Array<[number, number]> = [];
      revealCloud(letter).rows.forEach((row, y) =>
        [...row].forEach((ch, x) => ch === 'k' && bare[y]![x] !== 'k' && ink.push([x, y])),
      );
      const xs = ink.map(([x]) => x);
      const ys = ink.map(([, y]) => y);
      expect(Math.max(...xs) - Math.min(...xs) + 1, letter).toBe(tightTextWidth(letter, 4));
      expect(Math.max(...ys) - Math.min(...ys) + 1, letter).toBe(24);
    }
  });

  it('keeps the ogonek on the cloud and lifts the acute and the dot clear of the cap', () => {
    for (const letter of ['Ą', 'Ę', 'Ć', 'Ń', 'Ó', 'Ś', 'Ź', 'Ż']) {
      expect(PL_ALPHABET).toContain(letter);
      const bare = revealCloud(letter, false).rows;
      const ink = revealCloud(letter).rows.flatMap((row, y) =>
        [...row].some((ch, x) => ch === 'k' && bare[y]![x] !== 'k') ? [y] : [],
      );
      expect(Math.min(...ink), letter).toBeGreaterThanOrEqual(REVEAL_CLOUD.bodyTop);
      expect(Math.max(...ink), letter).toBeLessThan(REVEAL_CLOUD.height - 2);
      if (letter === 'Ą' || letter === 'Ę') continue;
      // The mark's four rows (one glyph row at scale 4), then REVEAL_MARK_LIFT rows with no ink, then the cap.
      const top = Math.min(...ink);
      expect(REVEAL_MARK_LIFT).toBe(2);
      expect(ink, letter).toContain(top + 3);
      expect(ink, letter).not.toContain(top + 4);
      expect(ink, letter).not.toContain(top + 5);
      expect(ink, letter).toContain(top + 6);
    }
  });
});

describe('pumpkins and tight text', () => {
  it('draws lit and glowing faces in hcAccent and the unlit face in hcBg in high contrast', () => {
    const faceAt = (s: Sprite): string => s.rows[6]![4]!; // a pixel of the left eye
    expect(hcOf(faceAt(pumpkinSprite('unlit', true)))).toBe(HC_COLOURS.hcBg);
    expect(hcOf(faceAt(pumpkinSprite('lit', true)))).toBe(HC_COLOURS.hcAccent);
    expect(hcOf(faceAt(pumpkinSprite('glow', true)))).toBe(HC_COLOURS.hcAccent);
    expect(pumpkinSprite('lit', false)).toBe(NIGHT_WORLD.pumpkinLit);
    expect(pumpkinSprite('glow', false)).toBe(NIGHT_WORLD.pumpkinGlow);
  });

  it('lights a Step_Pumpkin from inside: a dark face when unlit, warm light in it when lit, brighter in the glow', () => {
    const counts = (s: Sprite): Map<string, number> => {
      const m = new Map<string, number>();
      for (const ch of s.rows.join('')) m.set(ch, (m.get(ch) ?? 0) + 1);
      return m;
    };
    for (let v = 0; v < STEP_VARIANTS; v++) {
      const unlit = counts(stepPumpkinSprite(v, 'unlit', false));
      const lit = counts(stepPumpkinSprite(v, 'lit', false));
      const glow = counts(stepPumpkinSprite(v, 'glow', false));
      // Unlit: no light anywhere in it; lit: warmLight in the cut; glow: cream in the cut.
      for (const ch of ['6', '7', 'c', 'o', 'g']) expect(unlit.get(ch) ?? 0, `unlit ${v} ${ch}`).toBe(0);
      expect(lit.get('7') ?? 0, `lit ${v}`).toBeGreaterThan(0);
      expect(glow.get('c') ?? 0, `glow ${v}`).toBeGreaterThan(0);
      // The glow body catches more gold than the lit body.
      expect(glow.get('g') ?? 0, `glow ${v}`).toBeGreaterThan(lit.get('g') ?? 0);
    }
  });

  it('keeps a Step_Pumpkin face black when unlit and hcAccent when lit or glowing in high contrast', () => {
    for (let v = 0; v < STEP_VARIANTS; v++) {
      const unlit = new Set([...stepPumpkinSprite(v, 'unlit', true).rows.join('')].map(hcOf));
      const lit = new Set([...stepPumpkinSprite(v, 'lit', true).rows.join('')].map(hcOf));
      const glow = new Set([...stepPumpkinSprite(v, 'glow', true).rows.join('')].map(hcOf));
      expect(unlit.has(HC_COLOURS.hcAccent), `unlit ${v}`).toBe(false);
      expect(lit.has(HC_COLOURS.hcAccent), `lit ${v}`).toBe(true);
      expect(glow.has(HC_COLOURS.hcAccent), `glow ${v}`).toBe(true);
      expect(unlit.has(HC_COLOURS.hcWarn), `unlit ${v} body`).toBe(true);
    }
  });

  it('builds the step count as one glyph-cell-tall line as wide as its ink', () => {
    const sprite = tightTextSprite('3 / 10', 'c', 2);
    expect(sprite.rows).toHaveLength(GLYPH_H * 2);
    expect(sprite.rows[0]!.length).toBe(tightTextWidth('3 / 10', 2));
    expect(new Set(sprite.rows.join('').replace(/\./g, ''))).toEqual(new Set(['c']));
  });
});

describe("the ghost's shadow on the top of a step", () => {
  const STONES: ReadonlyArray<readonly [string, Sprite]> = [
    ['stump', NIGHT_WORLD.stump],
    ...NIGHT_WORLD.stepUnlit.map((s, i): readonly [string, Sprite] => [`stepUnlit[${i}]`, s]),
  ];

  it('finds the top face of every step, below its outline and under a stem or a sprout', () => {
    for (const [name, stone] of STONES) {
      const row = crownRow(stone);
      const c = Math.floor((stone.rows[0]?.length ?? 0) / 2);
      expect(row, name).toBeGreaterThan(0);
      expect(stone.rows[row]![c], name).not.toBe('k');
      expect(stone.rows[row]![c], name).not.toBe('.');
      // A narrow stem may stand over the top face; the crown row itself is wide.
      const run = stone.rows[row]!.slice(c - 3, c + 4);
      expect(run, name).not.toMatch(/[k.]/);
    }
  });

  it('is ink on the stone face only, in every size, and shrinks with the size', () => {
    for (const [name, stone] of STONES) {
      let previous = Number.POSITIVE_INFINITY;
      HD_GHOST_SHADOWS.forEach((_, size) => {
        const shadow = crownShadow(stone, size);
        expect(shadow.rows.length, name).toBe(stone.rows.length);
        let ink = 0;
        shadow.rows.forEach((row, y) => {
          expect(row.length, name).toBe(stone.rows[0]!.length);
          [...row].forEach((ch, x) => {
            if (ch === '.') return;
            expect(ch, name).toBe('k');
            const under = stone.rows[y]![x];
            expect(under !== '.' && under !== 'k', `${name} size ${size} at ${x},${y}`).toBe(true);
            ink++;
          });
        });
        expect(ink, `${name} size ${size}`).toBeGreaterThan(0);
        expect(ink, `${name} size ${size}`).toBeLessThan(previous);
        previous = ink;
      });
    }
  });
});

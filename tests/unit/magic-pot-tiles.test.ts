import { describe, expect, it } from 'vitest';
import {
  BUBBLE_TAIL,
  INGREDIENT_SIZE,
  MAGIC_POT_ANIMS,
  MAGIC_POT_INGREDIENTS,
  MAGIC_POT_METRICS,
  MAGIC_POT_SPARKLE,
  MAGIC_POT_TILES,
  MAGIC_POT_WIGGLE_MS,
  type PotionColour,
  bigIngredientSprite,
  cauldronSprite,
  cubbyDimSprite,
  cubbyDoorSprite,
  cubbyLightSprite,
  cubbyX,
  cupboardSprite,
  ingredientInkBox,
  ingredientOffsetIn,
  ingredientSprite,
  labelCardSprite,
  openCubbies,
  potionSprite,
  rainbowSprite,
  shineSprite,
  splashSprite,
  thoughtBubbleSprite,
  wiggleOffset,
  witchHatSprite,
} from '../../skeleton/src/art/magic-pot-tiles';
import { GAME_ANIMATIONS } from '../../skeleton/src/art/index';
import { GAME_HIGH_CONTRAST, GAME_SPRITE_PALETTE, gameContrastRatio } from '../../skeleton/src/art/game-palette';
import { HC_COLOURS } from '../../skeleton/src/console/art/palette';
import { withinFlashLimit } from '../../skeleton/src/console/art/motion';
import type { Sprite } from '../../skeleton/src/console/art/sprites';
import { INGREDIENT_WORDS, ingredientInitial } from '../../apps/magic-pot/logic';

const width = (s: Sprite): number => s.rows[0]?.length ?? 0;
const opaque = (ch: string | undefined): boolean => ch !== undefined && ch !== '.' && ch !== ' ';

function expectWellFormed(s: Sprite, name: string): void {
  expect(s.rows.length, name).toBeGreaterThan(0);
  for (const row of s.rows) {
    expect(row.length, name).toBe(width(s));
    for (const ch of row) if (opaque(ch)) expect(GAME_SPRITE_PALETTE[ch], `${name}: ${ch}`).toBeDefined();
  }
}

/** Every opaque pixel next to a transparent one (or the edge) is the outline colour. */
function expectOutlined(s: Sprite, name: string, ink = 'k'): void {
  s.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (!opaque(ch)) return;
      const edge = [s.rows[y]?.[x - 1], s.rows[y]?.[x + 1], s.rows[y - 1]?.[x], s.rows[y + 1]?.[x]].some((n) => !opaque(n));
      if (edge) expect(ch, `${name} (${x}, ${y})`).toBe(ink);
    }),
  );
}

/** The box round a sprite's opaque pixels. */
function inkOf(s: Sprite): { x: number; y: number; w: number; h: number } {
  let left = Infinity;
  let right = -1;
  let top = Infinity;
  let bottom = -1;
  s.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (!opaque(ch)) return;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }),
  );
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

const mask = (s: Sprite): string[] => s.rows.map((row) => [...row].map((ch) => (opaque(ch) ? '#' : '.')).join(''));

describe('magic-pot tiles: the ingredients', () => {
  it.each(MAGIC_POT_INGREDIENTS)('%s is a 32 x 32 picture standing on its bottom row, outlined in ink', (kind) => {
    const s = ingredientSprite(kind, false);
    expectWellFormed(s, kind);
    expect(width(s)).toBe(INGREDIENT_SIZE);
    expect(s.rows.length).toBe(INGREDIENT_SIZE);
    expect(s.rows[INGREDIENT_SIZE - 1]).toMatch(/[^.]/);
    expectOutlined(s, kind);
    // Big: it fills most of its square.
    const filled = s.rows.join('').replace(/\./g, '').length;
    expect(filled, kind).toBeGreaterThan(INGREDIENT_SIZE * INGREDIENT_SIZE * 0.3);
  });

  it.each(MAGIC_POT_INGREDIENTS)('%s in high contrast keeps its silhouette, which is mostly bright on black', (kind) => {
    const normal = ingredientSprite(kind, false);
    const hc = ingredientSprite(kind, true);
    expectWellFormed(hc, `${kind} hc`);
    expect(mask(hc)).toEqual(mask(normal));
    const pixels = hc.rows.join('').replace(/\./g, '');
    const bright = [...pixels].filter((ch) => GAME_HIGH_CONTRAST[GAME_SPRITE_PALETTE[ch]!] !== HC_COLOURS.hcBg).length;
    expect(bright / pixels.length, kind).toBeGreaterThan(0.5);
  });

  it('every ingredient has its own main colour', () => {
    const main = MAGIC_POT_INGREDIENTS.map((kind) => {
      const counts = new Map<string, number>();
      for (const ch of ingredientSprite(kind, false).rows.join('')) if (opaque(ch) && ch !== 'k') counts.set(ch, (counts.get(ch) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    });
    expect(new Set(main).size).toBe(MAGIC_POT_INGREDIENTS.length);
  });

  it('the bubble picture is the same picture at twice the size', () => {
    for (const kind of MAGIC_POT_INGREDIENTS) {
      const small = ingredientSprite(kind, false);
      const big = bigIngredientSprite(kind, false);
      expect(width(big)).toBe(2 * INGREDIENT_SIZE);
      expect(big.rows.length).toBe(2 * INGREDIENT_SIZE);
      for (let y = 0; y < big.rows.length; y++) {
        for (let x = 0; x < width(big); x++) expect(big.rows[y]![x]).toBe(small.rows[y >> 1]![x >> 1]);
      }
    }
  });

  it.each(MAGIC_POT_INGREDIENTS)('%s sits in the middle of its cubby window, clear of the light frame even when it stands taller', (kind) => {
    const ink = ingredientInkBox(kind);
    for (const hc of [false, true]) expect(inkOf(ingredientSprite(kind, hc)), `${kind} ${hc}`).toEqual(ink);
    const { cubbyW, cubbyH } = MAGIC_POT_METRICS.cupboard;
    const at = ingredientOffsetIn(kind, cubbyW, cubbyH);
    const left = at.x + ink.x;
    const top = at.y + ink.y;
    // As much room on each side as on the other, to the pixel: not standing on the cubby's floor.
    expect(Math.abs(left - (cubbyW - left - ink.w)), kind).toBeLessThanOrEqual(1);
    expect(Math.abs(top - (cubbyH - top - ink.h)), kind).toBeLessThanOrEqual(1);
    // Inside the lit cubby's 2-px frame, also 2 px up (the help) and with the miss wiggle (3 px).
    expect(left - 3).toBeGreaterThanOrEqual(2);
    expect(left + ink.w + 3).toBeLessThanOrEqual(cubbyW - 2);
    expect(top - 2).toBeGreaterThanOrEqual(2);
    expect(top + ink.h).toBeLessThanOrEqual(cubbyH - 2);
  });

  it.each(MAGIC_POT_INGREDIENTS)('%s is centred the same way as the big picture in the thought bubble', (kind) => {
    const ink = ingredientInkBox(kind);
    const area = 2 * INGREDIENT_SIZE;
    const at = ingredientOffsetIn(kind, area, area, 2);
    const left = at.x + 2 * ink.x;
    const top = at.y + 2 * ink.y;
    expect(Math.abs(left - (area - left - 2 * ink.w)), kind).toBeLessThanOrEqual(1);
    expect(Math.abs(top - (area - top - 2 * ink.h)), kind).toBeLessThanOrEqual(1);
    expect(inkOf(bigIngredientSprite(kind, false))).toEqual({ x: 2 * ink.x, y: 2 * ink.y, w: 2 * ink.w, h: 2 * ink.h });
  });

  it('every word and first letter has a glyph-ready label card in ink on cream', () => {
    const texts = new Set(['1', '2', '3', '4']);
    for (const kind of MAGIC_POT_INGREDIENTS) for (const language of ['en', 'pl'] as const) texts.add(ingredientInitial(kind, language));
    for (const text of texts) {
      const card = labelCardSprite(text);
      expectWellFormed(card, text);
      expect(card.rows.length).toBe(MAGIC_POT_METRICS.cupboard.cardH);
      expect(width(card)).toBeLessThanOrEqual(26);
      const inner = card.rows.slice(1, -1).map((row) => row.slice(1, -1)).join('');
      expect(inner, text).toContain('k');
      expect(inner, text).toContain('c');
    }
    expect(gameContrastRatio('ink', 'cream', false)).toBeGreaterThanOrEqual(7);
    for (const kind of MAGIC_POT_INGREDIENTS) expect(INGREDIENT_WORDS[kind].en.length).toBeGreaterThan(0);
  });
});

describe('magic-pot tiles: the cauldron, the potion, the bubble', () => {
  it('the cauldron is 68 x 54 in both modes, outlined, and its potion fits its mouth', () => {
    for (const hc of [false, true]) {
      const pot = cauldronSprite(hc);
      expectWellFormed(pot, `cauldron ${hc}`);
      expect(width(pot)).toBe(MAGIC_POT_METRICS.cauldron.w);
      expect(pot.rows.length).toBe(MAGIC_POT_METRICS.cauldron.h);
    }
    expectOutlined(cauldronSprite(false), 'cauldron');
    expectOutlined(cauldronSprite(true), 'cauldron hc', 'c');
    const { potion } = MAGIC_POT_METRICS;
    expect(potion.x).toBeGreaterThanOrEqual(0);
    expect(potion.x + potion.w).toBeLessThanOrEqual(MAGIC_POT_METRICS.cauldron.w);
    expect(potion.y + potion.h).toBeLessThanOrEqual(MAGIC_POT_METRICS.cauldron.h);
  });

  it('the potion has two bubble frames of one size for every colour; the frames keep their colours', () => {
    const colours: PotionColour[] = ['water', 'rainbow', ...MAGIC_POT_INGREDIENTS];
    for (const colour of colours) {
      for (const hc of [false, true]) {
        const a = potionSprite(colour, 0, hc);
        const b = potionSprite(colour, 1, hc);
        expectWellFormed(a, colour);
        expect(width(a)).toBe(MAGIC_POT_METRICS.potion.w);
        expect(a.rows.length).toBe(MAGIC_POT_METRICS.potion.h);
        expect(width(b)).toBe(width(a));
        const colourSet = (s: Sprite) => new Set(s.rows.join('').replace(/\./g, ''));
        expect(colourSet(b)).toEqual(colourSet(a));
      }
    }
  });

  it('the splash has three frames of one size, the first the smallest', () => {
    const frames = [0, 1, 2].map((f) => splashSprite('apple', f, false));
    const count = (s: Sprite) => s.rows.join('').replace(/\./g, '').length;
    for (const f of frames) expect([width(f), f.rows.length]).toEqual([width(frames[0]!), frames[0]!.rows.length]);
    expect(count(frames[0]!)).toBeLessThanOrEqual(Math.min(...frames.map(count)));
  });

  it('the thought bubble is cream with one ink outline at any size; the tail grows toward the bubble', () => {
    for (const [w, h] of [[88, 84], [120, 106], [10, 10]] as const) {
      const b = thoughtBubbleSprite(w, h);
      expectWellFormed(b, `bubble ${w}x${h}`);
      expect(width(b)).toBe(Math.max(40, w));
      expect(b.rows.length).toBe(Math.max(40, h));
      expectOutlined(b, 'bubble');
      expect(b.rows[Math.floor(b.rows.length / 2)]![Math.floor(width(b) / 2)]).toBe('c');
    }
    expect(BUBBLE_TAIL.map(width)).toEqual([5, 7, 9]);
  });
});

describe('magic-pot tiles: the cupboard', () => {
  it('is 248 x 84 with four 52 x 44 cubbies; the light, the door and the dimming cover a cubby exactly', () => {
    const { cupboard } = MAGIC_POT_METRICS;
    for (const hc of [false, true]) {
      const c = cupboardSprite(hc);
      expectWellFormed(c, 'cupboard');
      expect([width(c), c.rows.length]).toEqual([cupboard.w, cupboard.h]);
      for (const s of [cubbyLightSprite(hc), cubbyDoorSprite(hc), cubbyDimSprite()]) {
        expectWellFormed(s, 'cubby');
        expect([width(s), s.rows.length]).toEqual([cupboard.cubbyW, cupboard.cubbyH]);
      }
    }
    expect([0, 1, 2, 3].map(cubbyX)).toEqual([8, 68, 128, 188]);
    expect(cubbyX(cupboard.cubbies - 1) + cupboard.cubbyW + cupboard.post).toBe(cupboard.w);
    expect(MAGIC_POT_TILES.dim).toEqual(cubbyDimSprite());
  });

  it('opens the middle two cubbies for two slots, the left three for three, all four for four', () => {
    expect(openCubbies(2)).toEqual([1, 2]);
    expect(openCubbies(3)).toEqual([0, 1, 2]);
    expect(openCubbies(4)).toEqual([0, 1, 2, 3]);
    expect(openCubbies(9)).toEqual([0, 1, 2, 3]);
  });

  it('the lit cubby has a gold frame (an accent frame in high contrast) and no flat colour change elsewhere', () => {
    const lit = cubbyLightSprite(false);
    expect(lit.rows[0]).toMatch(/^g+$/);
    const hc = cubbyLightSprite(true);
    for (const y of [0, 1, 2]) expect(hc.rows[y]).toMatch(/^g+$/);
    expect(hc.rows[20]!.slice(3, -3)).toMatch(/^\.+$/);
  });
});

describe('magic-pot tiles: the finale, the help and the motion', () => {
  it('the hat, the shine, the sparkle and the rainbow are well formed in both modes', () => {
    for (const hc of [false, true]) {
      const hat = witchHatSprite(hc);
      expectWellFormed(hat, 'hat');
      expect([width(hat), hat.rows.length]).toEqual([MAGIC_POT_METRICS.hat.w, MAGIC_POT_METRICS.hat.h]);
      const shine = shineSprite(hc);
      expect([width(shine), shine.rows.length]).toEqual([MAGIC_POT_METRICS.shine, MAGIC_POT_METRICS.shine]);
      const rainbow = rainbowSprite(hc);
      expectWellFormed(rainbow, 'rainbow');
      expect([width(rainbow), rainbow.rows.length]).toEqual([MAGIC_POT_METRICS.rainbow.w, MAGIC_POT_METRICS.rainbow.h]);
    }
    expectOutlined(witchHatSprite(false), 'hat');
    // The shine's ring is centred in its sprite (the scene centres the sprite on the ingredient's ink).
    const ring = shineSprite(false).rows.map((row, y) =>
      [...row].map((ch, x) => (opaque(ch) && !(x < 9 && y < 11) && !(x >= 35 && y < 14) ? ch : '.')).join(''),
    );
    const box = inkOf({ rows: ring });
    const c = MAGIC_POT_METRICS.shine / 2;
    expect(Math.abs(box.x + box.w / 2 - c)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y + box.h / 2 - c)).toBeLessThanOrEqual(1);
    expect(new Set(rainbowSprite(false).rows.join('')).size).toBeGreaterThanOrEqual(8);
    expect(MAGIC_POT_SPARKLE.map(width)).toEqual([7, 7]);
  });

  it('every animation is in GAME_ANIMATIONS, and every loop stays within the flash limit', () => {
    for (const spec of MAGIC_POT_ANIMS) {
      expect(GAME_ANIMATIONS).toContain(spec);
      if (spec.idle) expect(withinFlashLimit(spec), spec.name).toBe(true);
    }
  });

  it('the wiggle is a small sideways shake that ends; a still 2-px nudge under reduced motion', () => {
    for (let t = 0; t < MAGIC_POT_WIGGLE_MS; t += 7) {
      expect(Math.abs(wiggleOffset(t, false))).toBeLessThanOrEqual(3);
      expect(wiggleOffset(t, true)).toBe(2);
    }
    expect(new Set(Array.from({ length: 48 }, (_, i) => Math.sign(wiggleOffset(i * 10, false)))).size).toBe(3);
    for (const t of [-1, MAGIC_POT_WIGGLE_MS, 10_000, Number.NaN]) {
      expect(wiggleOffset(t, false)).toBe(0);
      expect(wiggleOffset(t, true)).toBe(0);
    }
  });
});

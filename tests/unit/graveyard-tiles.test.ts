import { describe, expect, it } from 'vitest';
import {
  FIREFLY_ANIM,
  GRAVEYARD,
  GRAVEYARD_ANIMS,
  STAR_PUFF_ANIM,
  STAR_TWINKLE_ANIM,
  crownRow,
  crownShadow,
  engravedReveal,
  pumpkinSprite,
  tightTextSprite,
} from '../../skeleton/src/art/graveyard';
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
  REVEAL_TABLET,
  ROW_METRICS,
  gravestoneVariant,
  revealAt,
  revealRect,
  revealTabletWidth,
  rowLayout,
  tightTextWidth,
} from '../../skeleton/src/art/scene-layout';
import { GLYPH_H } from '../../skeleton/src/console/art/font';
import { HC_COLOURS, TEXT_PAIRS } from '../../skeleton/src/console/art/palette';
import { withinFlashLimit } from '../../skeleton/src/console/art/motion';
import type { Sprite } from '../../skeleton/src/console/art/sprites';
import type { StepReveal } from '../../skeleton/src/cartridge';

// _Requirements: 16.9, 16.10, 16.13, 16.14, 17.3_

/** Every graveyard sprite with a readable name (arrays flattened). */
const ALL_SPRITES: ReadonlyArray<readonly [string, Sprite]> = Object.entries(GRAVEYARD).flatMap(
  ([name, value]): ReadonlyArray<readonly [string, Sprite]> =>
    Array.isArray(value)
      ? (value as Sprite[]).map((frame, i): readonly [string, Sprite] => [`${name}[${i}]`, frame])
      : [[name, value as Sprite]],
);

const spriteWidth = (s: Sprite): number => s.rows[0]?.length ?? 0;
const spriteHeight = (s: Sprite): number => s.rows.length;

const ALLOWED_CHARS = new Set<string>([...GAME_SPRITE_CHAR_KEYS, '.', ' ']);

describe('graveyard tiles and particles', () => {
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

  it('provides every listed graveyard tile and particle', () => {
    expect(GRAVEYARD.skyBands.length).toBeGreaterThanOrEqual(1);
    for (const key of [
      'starSmall',
      'starBig',
      'moon',
      'moonHalo',
      'farHills',
      'nearHills',
      'chapel',
      'fence',
      'ground',
      'path',
      'foregroundGrass',
      'startStone',
      'pumpkinUnlit',
      'pumpkinLit',
      'pumpkinGlow',
      'lightPool',
    ] as const) {
      expect(GRAVEYARD[key].rows.length, key).toBeGreaterThanOrEqual(1);
    }
    for (const key of ['starTwinkle', 'trees', 'grassTufts', 'mushrooms', 'firefly', 'gravestones'] as const) {
      expect(GRAVEYARD[key].length, key).toBeGreaterThanOrEqual(1);
    }
  });

  it('has at least 3 gravestone variants, each the 44x44 ROW_METRICS footprint', () => {
    expect(GRAVEYARD.gravestones.length).toBeGreaterThanOrEqual(3);
    for (const [i, stone] of GRAVEYARD.gravestones.entries()) {
      expect(spriteWidth(stone), `gravestone ${i} width`).toBe(ROW_METRICS.stoneW);
      expect(spriteHeight(stone), `gravestone ${i} height`).toBe(ROW_METRICS.stoneH);
    }
  });

  it('draws the Start_Stone at the 36x16 ROW_METRICS footprint', () => {
    expect(spriteWidth(GRAVEYARD.startStone)).toBe(ROW_METRICS.startStoneW);
    expect(spriteHeight(GRAVEYARD.startStone)).toBe(ROW_METRICS.startStoneH);
  });

  it('gives the moon a face at least 32 art px across, moonlit from the top-left', () => {
    expect(spriteWidth(GRAVEYARD.moon)).toBeGreaterThanOrEqual(32);
    expect(spriteHeight(GRAVEYARD.moon)).toBeGreaterThanOrEqual(32);
  });

  it('draws the moon, its halo and the edge framing at the sizes the sky layout places', () => {
    expect([spriteWidth(GRAVEYARD.moon), spriteHeight(GRAVEYARD.moon)]).toEqual([MOON_SIZE, MOON_SIZE]);
    expect([spriteWidth(GRAVEYARD.moonHalo), spriteHeight(GRAVEYARD.moonHalo)]).toEqual([MOON_HALO_SIZE, MOON_HALO_SIZE]);
    const framing = [
      [GRAVEYARD.branch, EDGE_FRAMING.branch],
      [GRAVEYARD.foregroundBush, EDGE_FRAMING.bush],
      [GRAVEYARD.lanternPost, EDGE_FRAMING.lantern],
    ] as const;
    for (const [sprite, rect] of framing) {
      expect([spriteWidth(sprite), spriteHeight(sprite)]).toEqual([rect.w, rect.h]);
    }
  });

  it('shares one 14x14 footprint across the three pumpkin states', () => {
    const states = [GRAVEYARD.pumpkinUnlit, GRAVEYARD.pumpkinLit, GRAVEYARD.pumpkinGlow];
    for (const p of states) {
      expect(spriteWidth(p)).toBe(ROW_METRICS.pumpkinW);
      expect(spriteHeight(p)).toBe(ROW_METRICS.pumpkinH);
    }
  });

  it('gives the star-puff particle 4 frames of equal size', () => {
    expect(GRAVEYARD.starParticle).toHaveLength(4);
    const w = spriteWidth(GRAVEYARD.starParticle[0]!);
    const h = spriteHeight(GRAVEYARD.starParticle[0]!);
    for (const frame of GRAVEYARD.starParticle) {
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
    for (const [i, band] of GRAVEYARD.skyBands.entries()) {
      for (const row of band.rows) {
        for (const ch of row) expect(allowed.has(ch), `skyBand ${i}: '${ch}'`).toBe(true);
      }
    }
  });

  it('twinkle and firefly frame arrays match their AnimSpec frame counts', () => {
    expect(GRAVEYARD.starTwinkle).toHaveLength(STAR_TWINKLE_ANIM.frames);
    expect(GRAVEYARD.firefly).toHaveLength(FIREFLY_ANIM.frames);
    expect(GRAVEYARD.starParticle).toHaveLength(STAR_PUFF_ANIM.frames);
  });

  it('keeps every looping graveyard animation within the flash limit', () => {
    for (const spec of GRAVEYARD_ANIMS) {
      if (spec.idle) expect(withinFlashLimit(spec), spec.name).toBe(true);
    }
  });
});

// _Requirements: 7.7, 7.9, 7.10, 14.3, 14.4, 2.7_

const KINDS: readonly StepReveal[] = ['numbers', 'letters'];
const LANGUAGES = ['en', 'pl'] as const;

/** Every non-empty reveal a row can show, with its gravestone index. */
const ALL_REVEALS: ReadonlyArray<readonly [number, string]> = Array.from({ length: 100 }, (_, i) => i + 1).flatMap(
  (index) => KINDS.flatMap((kind) => LANGUAGES.map((lang) => [index, revealAt(kind, lang, index)] as const)),
);

/** Colour token of a sprite character, in the given mode. */
function hcOf(ch: string): string {
  const token = GAME_SPRITE_PALETTE[ch];
  return token === undefined ? 'transparent' : GAME_HIGH_CONTRAST[token];
}

describe('reveals carved into the gravestone face', () => {
  /** The carved reveal of gravestone `index` (its own stone variant). */
  const carved = (index: number, text: string, step: 1 | 2 = 2, hc = false): Sprite =>
    engravedReveal(text, step, hc, gravestoneVariant(index));
  /** Left column of a reveal patch on its 44-px stone sprite (stone and patch share a centre x). */
  const patchLeft = (w: number): number => ROW_METRICS.stoneW / 2 - Math.floor(w / 2);

  it('fits every reveal, "100" included, on the face of its stone with stone on both sides', () => {
    const failures: string[] = [];
    for (const [index, text] of ALL_REVEALS) {
      const stone = GRAVEYARD.gravestones[gravestoneVariant(index)]!;
      const w = revealTabletWidth(text);
      const left = patchLeft(w);
      const right = left + w - 1;
      for (let y = ROW_METRICS.revealInset; y < ROW_METRICS.revealInset + REVEAL_TABLET.height; y++) {
        const row = stone.rows[y] ?? '';
        const outlineL = row.indexOf('k');
        const outlineR = row.lastIndexOf('k');
        if (outlineL < 0 || left - outlineL < 2 || outlineR - right < 2) {
          failures.push(`${index} "${text}" row ${y}: face ${outlineL}..${outlineR}, patch ${left}..${right}`);
          break;
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('draws every patch inside the reveal backing that the layout reserves, the cut and its edges inside the patch', () => {
    const layout = rowLayout(100);
    const failures: string[] = [];
    for (const [index, text] of ALL_REVEALS) {
      const box = revealRect(layout, index, text)!;
      const sprite = carved(index, text);
      const w = sprite.rows[0]!.length;
      const x = layout.revealX[index - 1]! - Math.floor(w / 2);
      expect(w, text).toBe(revealTabletWidth(text));
      expect(sprite.rows.length, text).toBe(REVEAL_TABLET.height);
      expect(x >= box.x && x + w <= box.x + box.w, `${index} "${text}"`).toBe(true);
      expect(sprite.rows.length).toBeLessThanOrEqual(box.h);
      // The 1-px shaded lip and lit edge around the ink stay inside the patch.
      sprite.rows.forEach((row, y) => {
        [...row].forEach((ch, cx) => {
          if (ch !== 'k') return;
          const inside =
            cx >= REVEAL_TABLET.wall &&
            cx < w - REVEAL_TABLET.wall &&
            y >= REVEAL_TABLET.wall &&
            y < REVEAL_TABLET.height - REVEAL_TABLET.wall;
          if (!inside) failures.push(`${index} "${text}" ink at ${cx},${y}`);
        });
      });
    }
    expect(failures).toEqual([]);
  });

  it("hides the stone's own carving under an opaque patch of its face", () => {
    const failures: string[] = [];
    for (const [index, text] of ALL_REVEALS) {
      const v = gravestoneVariant(index);
      const stone = GRAVEYARD.gravestones[v]!.rows.map((row) => [...row]);
      const sprite = carved(index, text);
      const left = patchLeft(sprite.rows[0]!.length);
      sprite.rows.forEach((row, y) => {
        [...row].forEach((ch, x) => {
          if (ch === '.') failures.push(`${index} "${text}" patch hole at ${x},${y}`);
          stone[ROW_METRICS.revealInset + y]![left + x] = ch;
        });
      });
      // The moon, star and pumpkin carvings are stoneDeep grooves in the middle of the face;
      // over a carved reveal none is left there.
      for (let y = 14; y < 33; y++) {
        for (let x = 10; x < 34; x++) if (stone[y]![x] === 's') failures.push(`${index} "${text}" groove at ${x},${y}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('cuts ink with a stoneShade upper-left lip, a stoneLight lower-right edge and a few warm pixels', () => {
    const sprite = carved(42, '42');
    const rows = sprite.rows;
    const at = (x: number, y: number): string => rows[y]?.[x] ?? '.';
    const all = rows.join('');
    expect(all).toContain('k');
    expect(all).toContain('t');
    expect(all).toContain('y');
    // No plate: only stone, ink and the pumpkin's warm light (no gold, cream or ember).
    expect(new Set([...all])).toEqual(new Set(['k', 'x', 'y', 't', '6']));
    let lit = 0;
    let warm = 0;
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch !== 'k') return;
        if (at(x + 1, y + 1) !== 'k') {
          expect(['y', '6'], `lit edge below-right of ${x},${y}`).toContain(at(x + 1, y + 1));
          lit++;
          if (at(x + 1, y + 1) === '6') warm++;
        }
        if (at(x - 1, y - 1) !== 'k' && at(x - 1, y - 1) !== 'y' && at(x - 1, y - 1) !== '6') {
          expect(at(x - 1, y - 1), `shaded lip above-left of ${x},${y}`).toBe('t');
        }
      });
    });
    // The warm tint is a few steady pixels in the lower half, nearest the pumpkin.
    expect(warm).toBeGreaterThan(0);
    expect(warm * 3).toBeLessThan(lit);
    rows.forEach((row, y) => {
      if (row.includes('6')) expect(y, 'warm row').toBeGreaterThanOrEqual(REVEAL_TABLET.height / 2);
    });
  });

  it('cuts the ink at least 4.5:1 against every stone face colour it touches in normal mode (Requirement 7.9)', () => {
    // The cut is the ink stroke with its own shaded upper-left lip (stoneShade, the groove wall
    // in shadow). Every other pixel next to the ink is the stone face: the bare face, the lit edge
    // and the pumpkin's warm pixels on it.
    const faceTokens = new Set<GameToken>();
    for (const [index, text] of ALL_REVEALS) {
      const rows = carved(index, text).rows;
      const at = (x: number, y: number): string => rows[y]?.[x] ?? '.';
      const isLip = (x: number, y: number): boolean => at(x + 1, y + 1) === 'k' && at(x - 1, y - 1) !== 'k';
      rows.forEach((row, y) => {
        [...row].forEach((ch, x) => {
          if (ch !== 'k') return;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const n = at(x + dx, y + dy);
              if (n === 'k' || n === '.' || isLip(x + dx, y + dy)) continue;
              faceTokens.add(GAME_SPRITE_PALETTE[n]!);
            }
          }
        });
      });
    }
    expect(faceTokens).toContain('stoneMid');
    expect(faceTokens).toContain('stoneLight');
    for (const token of faceTokens) {
      expect(gameContrastRatio('ink', token, false), `ink cut on ${token}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps high contrast white on black with no texture (TEXT_PAIRS cream on ink, at least 7:1)', () => {
    expect(TEXT_PAIRS).toContainEqual({ fg: 'cream', bg: 'ink' });
    expect(gameContrastRatio('cream', 'ink', true)).toBeGreaterThanOrEqual(7);
    for (const [index, text] of [[42, '42'], [100, '100'], [2, 'Ą']] as const) {
      const hc = carved(index, text, 2, true).rows.join('');
      expect(new Set([...hc].filter((ch) => ch !== '.')), text).toEqual(new Set(['k', 'c']));
    }
  });

  it('shows step 1 as a shallow cut (stoneDeep, or hcAccent in high contrast) and step 2 fully, same size', () => {
    const one = carved(2, 'Ą', 1);
    const two = carved(2, 'Ą', 2);
    expect(one.rows.length).toBe(two.rows.length);
    expect(one.rows[0]!.length).toBe(two.rows[0]!.length);
    expect(one.rows.join('')).toContain('s');
    expect(one.rows.join('')).not.toContain('k');
    expect(one.rows.join('')).not.toContain('6');
    const hcOne = new Set([...carved(2, 'Ą', 1, true).rows.join('')].filter((ch) => ch !== '.').map(hcOf));
    expect(hcOne).toEqual(new Set([HC_COLOURS.hcAccent, HC_COLOURS.hcBg]));
    expect(engravedReveal('', 2, false, 0).rows).toEqual([]);
  });

  it('keeps the ogonek and the acute inside the patch, the acute and the dot clear of the cap', () => {
    for (const letter of ['Ą', 'Ę', 'Ć', 'Ń', 'Ó', 'Ś', 'Ź', 'Ż']) {
      const index = PL_ALPHABET.indexOf(letter) + 1;
      const plain = carved(index, letter).rows;
      const ink = plain.flatMap((row, y) => ([...row].some((ch) => ch === 'k') ? [y] : []));
      expect(Math.min(...ink), letter).toBeGreaterThanOrEqual(REVEAL_TABLET.wall);
      expect(Math.max(...ink), letter).toBeLessThan(REVEAL_TABLET.height - REVEAL_TABLET.wall);
      if (letter === 'Ą' || letter === 'Ę') continue;
      // The mark's two rows, then one row with no ink, then the cap.
      const top = Math.min(...ink);
      expect(ink, letter).toContain(top + 1);
      expect(ink, letter).not.toContain(top + 2);
      expect(ink, letter).toContain(top + 3);
    }
  });
});

describe('pumpkins and tight text', () => {
  it('draws lit and glowing faces in hcAccent and the unlit face in hcBg in high contrast', () => {
    const faceAt = (s: Sprite): string => s.rows[6]![4]!; // a pixel of the left eye
    expect(hcOf(faceAt(pumpkinSprite('unlit', true)))).toBe(HC_COLOURS.hcBg);
    expect(hcOf(faceAt(pumpkinSprite('lit', true)))).toBe(HC_COLOURS.hcAccent);
    expect(hcOf(faceAt(pumpkinSprite('glow', true)))).toBe(HC_COLOURS.hcAccent);
    expect(pumpkinSprite('lit', false)).toBe(GRAVEYARD.pumpkinLit);
    expect(pumpkinSprite('glow', false)).toBe(GRAVEYARD.pumpkinGlow);
  });

  it('builds the step count as one glyph-cell-tall line as wide as its ink', () => {
    const sprite = tightTextSprite('3 / 10', 'c', 2);
    expect(sprite.rows).toHaveLength(GLYPH_H * 2);
    expect(sprite.rows[0]!.length).toBe(tightTextWidth('3 / 10', 2));
    expect(new Set(sprite.rows.join('').replace(/\./g, ''))).toEqual(new Set(['c']));
  });
});

describe("the ghost's shadow on a stone crown", () => {
  const STONES: ReadonlyArray<readonly [string, Sprite]> = [
    ['startStone', GRAVEYARD.startStone],
    ...GRAVEYARD.gravestones.map((s, i): readonly [string, Sprite] => [`gravestones[${i}]`, s]),
  ];

  it('finds the top face of every stone, below its outline and under a finial', () => {
    for (const [name, stone] of STONES) {
      const row = crownRow(stone);
      const c = Math.floor((stone.rows[0]?.length ?? 0) / 2);
      expect(row, name).toBeGreaterThan(0);
      expect(stone.rows[row]![c], name).not.toBe('k');
      expect(stone.rows[row]![c], name).not.toBe('.');
      if (stone !== GRAVEYARD.gravestones[2]) expect(stone.rows[row - 1]![c], `${name}: outline above`).toBe('k');
    }
    // The finial stone's shadow lands on its flat top (row 8), not on the knob (rows 1-6).
    expect(crownRow(GRAVEYARD.gravestones[2]!)).toBe(8);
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

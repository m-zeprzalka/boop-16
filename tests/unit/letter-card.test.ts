import { describe, expect, it } from 'vitest';
import { LETTER_CARD, letterCardSprite } from '../../skeleton/src/art/letter-card';
import { GAME_SPRITE_PALETTE, gameContrastRatio } from '../../skeleton/src/art/game-palette';
import { EN_ALPHABET, PL_ALPHABET } from '../../skeleton/src/art/scene-layout';
import type { Sprite } from '../../skeleton/src/console/art/sprites';

const opaque = (ch: string | undefined): boolean => ch !== undefined && ch !== '.' && ch !== ' ';
const at = (s: Sprite, x: number, y: number): string | undefined => s.rows[y]?.[x];

/** The body's paper colour at its middle row's left edge (inside the frame). */
function paperAt(s: Sprite): string | undefined {
  return at(s, LETTER_CARD.margin + 4, LETTER_CARD.margin + Math.floor(LETTER_CARD.bodyH / 2));
}

/** The letter's ink pixels: `ink` pixels inside the body, away from its outline and frame. */
function letterInk(s: Sprite): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let y = LETTER_CARD.margin + 4; y < LETTER_CARD.margin + LETTER_CARD.bodyH - 4; y++) {
    for (let x = LETTER_CARD.margin + 4; x < LETTER_CARD.margin + LETTER_CARD.bodyW - 4; x++) {
      if (at(s, x, y) === 'k') out.push([x, y]);
    }
  }
  return out;
}

const LETTERS = [...new Set([...EN_ALPHABET, ...PL_ALPHABET])];
const LOOKS = [
  ['rest', false],
  ['lit', false],
  ['rest', true],
  ['lit', true],
] as const;

describe('the Letter_Card (music-box 12, pumpkin-catch 10)', () => {
  it('is one fixed size for every letter and look, using only game palette characters', () => {
    for (const letter of [...LETTERS, '']) {
      for (const [look, hc] of LOOKS) {
        const s = letterCardSprite(letter, look, hc);
        expect(s.rows.length, letter).toBe(LETTER_CARD.h);
        for (const row of s.rows) {
          expect(row.length, letter).toBe(LETTER_CARD.w);
          for (const ch of row) if (opaque(ch)) expect(GAME_SPRITE_PALETTE[ch], `${letter} '${ch}'`).toBeDefined();
        }
      }
    }
    expect(LETTER_CARD.w).toBe(LETTER_CARD.margin * 2 + LETTER_CARD.bodyW + LETTER_CARD.shadow);
  });

  it('shows every EN and PL letter big: bold at font scale 4, its ink on the paper, marks and ogonek included', () => {
    expect(LETTER_CARD.scale).toBeGreaterThanOrEqual(4);
    const bodyTop = LETTER_CARD.margin;
    for (const letter of LETTERS) {
      for (const [look, hc] of LOOKS) {
        const s = letterCardSprite(letter, look, hc);
        const ink = letterInk(s);
        expect(ink.length, letter).toBeGreaterThan(40);
        // The cap height alone is 7 font rows at the card's scale: 28 art px.
        const ys = ink.map(([, y]) => y);
        expect(Math.max(...ys) - Math.min(...ys) + 1, letter).toBeGreaterThanOrEqual(7 * LETTER_CARD.scale);
        // Every ink pixel lies on the paper, inside the frame (3 px of outline and frame).
        for (const y of ys) {
          expect(y, letter).toBeGreaterThanOrEqual(bodyTop + 3);
          expect(y, letter).toBeLessThan(bodyTop + LETTER_CARD.bodyH - 3);
        }
        // Centred on its ink across and down the body, within a pixel.
        const xs = ink.map(([x]) => x);
        const middle = LETTER_CARD.margin + LETTER_CARD.bodyW / 2;
        expect(Math.abs((Math.min(...xs) + Math.max(...xs) + 1) / 2 - middle), letter).toBeLessThanOrEqual(1);
        const centre = LETTER_CARD.margin + LETTER_CARD.bodyH / 2;
        expect(Math.abs((Math.min(...ys) + Math.max(...ys) + 1) / 2 - centre), letter).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps the letter at least 7:1 on its paper at night, by day and in high contrast', () => {
    for (const [look, hc] of LOOKS) {
      const paper = paperAt(letterCardSprite('A', look, hc))!;
      const token = GAME_SPRITE_PALETTE[paper]!;
      for (const theme of ['night', 'day'] as const) {
        expect(gameContrastRatio('ink', token as never, hc, theme), `${look} ${hc} ${theme}`).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it('has one ink outline round the body and a hard ink shadow; the lit card adds a frame and a glow, never changing the footprint of the body', () => {
    const rest = letterCardSprite('B', 'rest');
    const lit = letterCardSprite('B', 'lit');
    const m = LETTER_CARD.margin;
    // The outline: the body's top row and left column are ink.
    for (let x = m + 5; x < m + LETTER_CARD.bodyW - 5; x++) {
      expect(at(rest, x, m)).toBe('k');
      expect(at(lit, x, m)).toBe('k');
    }
    // The shadow: two ink rows under the body.
    expect(at(rest, m + 10, m + LETTER_CARD.bodyH)).toBe('k');
    expect(at(rest, m + 10, m + LETTER_CARD.bodyH + 1)).toBe('k');
    // At rest nothing lies outside the body and its shadow; lit, a warm glow does (a solid ring in high contrast).
    const outside = (s: Sprite): string[] => [...s.rows[1]!].filter(opaque);
    expect(outside(rest)).toEqual([]);
    expect(outside(lit).every((ch) => ch === '5' || ch === '6')).toBe(true);
    expect(outside(lit).length).toBeGreaterThan(0);
    expect(new Set(outside(letterCardSprite('B', 'lit', true)))).toEqual(new Set(['g']));
    // Lit: gold frame and cream paper; at rest: lavender paper.
    expect(paperAt(lit)).toBe('c');
    expect(paperAt(rest)).toBe('v');
    expect(lit.rows.join('')).toContain('g');
  });

  it('gives a bare card for an empty letter, and draws only the first character of a longer text', () => {
    expect(letterInk(letterCardSprite('', 'rest'))).toEqual([]);
    expect(letterCardSprite('AB', 'lit')).toEqual(letterCardSprite('A', 'lit'));
  });
});

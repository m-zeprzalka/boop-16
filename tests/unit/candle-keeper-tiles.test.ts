import { describe, expect, it } from 'vitest';
import {
  CANDLE_KEEPER_METRICS,
  CANDLE_KEEPER_TILES,
  TAG_REVEAL_SCALE,
  lanternSprite,
  lanternTagSprite,
} from '../../skeleton/src/art/candle-keeper-tiles';
import { GAME_SPRITE_PALETTE, gameContrastRatio, gameHexOf } from '../../skeleton/src/art/game-palette';
import { EN_ALPHABET, PL_ALPHABET, revealAt, tightTextWidth } from '../../skeleton/src/art/scene-layout';
import type { Sprite } from '../../skeleton/src/console/art/sprites';

describe('Candle Keeper wind tiles', () => {
  it('every wind leaf flutters: its two frames differ (no leaf shape is mirror-symmetric)', () => {
    CANDLE_KEEPER_TILES.windLeaves.forEach((frames, kind) => {
      expect(frames.length, `leaf ${kind}`).toBe(2);
      expect(frames[1]!.rows, `leaf ${kind}`).not.toEqual(frames[0]!.rows);
    });
  });
});

/** Every character of a sprite, with its position. */
function pixels(sprite: Sprite): Array<{ x: number; y: number; ch: string }> {
  return sprite.rows.flatMap((row, y) => [...row].map((ch, x) => ({ x, y, ch })));
}

function hcHex(ch: string): string | null {
  const token = GAME_SPRITE_PALETTE[ch as keyof typeof GAME_SPRITE_PALETTE];
  return token === undefined ? null : gameHexOf(token, true);
}

const { lantern: LANTERN, tag: TAG } = CANDLE_KEEPER_METRICS;
const SAMPLE_REVEALS = ['1', '7', '42', '99', '100', 'A', 'M', 'W', 'Ą', 'Ć', 'Ę', 'Ł', 'Ń', 'Ó', 'Ś', 'Ź', 'Ż'];

describe('Candle Keeper lanterns and tags per mode (candle-keeper 8.2, 8.3, 8.4, 15.4, 15.5)', () => {
  it('the lantern sprite is the shared tile in normal mode, the same size in every mode', () => {
    expect(lanternSprite(false, false)).toBe(CANDLE_KEEPER_TILES.lanternUnlit);
    expect(lanternSprite(true, false)).toBe(CANDLE_KEEPER_TILES.lanternLit);
    for (const lit of [false, true]) {
      for (const hc of [false, true]) {
        const s = lanternSprite(lit, hc);
        expect(s.rows.length).toBe(LANTERN.h);
        for (const row of s.rows) expect(row.length).toBe(LANTERN.w);
      }
    }
  });

  it('high contrast: the lit glass is one hcAccent pane, the unlit glass hcBg in an hcInk frame', () => {
    const { x, y, w, h } = LANTERN.glass;
    const lit = lanternSprite(true, true);
    const unlit = lanternSprite(false, true);
    for (let gy = y; gy < y + h; gy++) {
      for (let gx = x; gx < x + w; gx++) {
        expect(hcHex(lit.rows[gy]![gx]!), `lit ${gx},${gy}`).toBe('#ffff00');
        expect(hcHex(unlit.rows[gy]![gx]!), `unlit ${gx},${gy}`).toBe('#000000');
      }
    }
    // The iron just outside the glass reads white on both sides of the pane.
    for (let gy = y; gy < y + h; gy++) {
      expect(hcHex(unlit.rows[gy]![x - 1]!)).toBe('#ffffff');
      expect(hcHex(lit.rows[gy]![x - 1]!)).toBe('#ffffff');
    }
  });

  it('an unlit tag never shows a reveal, in either mode', () => {
    for (const hc of [false, true]) {
      expect(lanternTagSprite('7', false, hc)).toEqual(lanternTagSprite('', false, hc));
    }
    expect(lanternTagSprite('7', false, false)).toBe(CANDLE_KEEPER_TILES.lanternTag);
  });

  it('a lit tag with a reveal differs from the bare lit tag, and every tag keeps the tag size', () => {
    for (const hc of [false, true]) {
      const bare = lanternTagSprite('', true, hc);
      for (const text of SAMPLE_REVEALS) {
        const s = lanternTagSprite(text, true, hc);
        expect(s.rows, `${text} hc=${hc}`).not.toEqual(bare.rows);
        expect(s.rows.length).toBe(TAG.h);
        for (const row of s.rows) expect(row.length).toBe(TAG.w);
      }
    }
  });

  it('every reveal of every kind and language fits the tag face at glyph scale 2', () => {
    expect(TAG_REVEAL_SCALE).toBeGreaterThanOrEqual(2);
    const texts = new Set<string>(SAMPLE_REVEALS);
    for (let k = 1; k <= 100; k++) texts.add(revealAt('numbers', 'en', k));
    for (const ch of [...EN_ALPHABET, ...PL_ALPHABET]) texts.add(ch);
    for (const text of texts) {
      expect(tightTextWidth(text, TAG_REVEAL_SCALE), text).toBeLessThanOrEqual(TAG.text.w);
    }
  });

  it('normal mode: the branded strokes are ink on the warm plank, at least 4.5:1, inside the text face', () => {
    const bare = lanternTagSprite('', true, false);
    for (const text of SAMPLE_REVEALS) {
      const s = lanternTagSprite(text, true, false);
      const added = pixels(s).filter(({ x, y, ch }) => ch === 'k' && bare.rows[y]![x] !== 'k');
      expect(added.length, text).toBeGreaterThan(0);
      for (const { x, y } of added) {
        expect(x >= TAG.text.x && x < TAG.text.x + TAG.text.w, `${text} x ${x}`).toBe(true);
        expect(y >= TAG.text.y && y < TAG.text.y + TAG.text.h, `${text} y ${y}`).toBe(true);
      }
    }
    // The face the strokes are cut into.
    expect(gameContrastRatio('ink', 'warmShade', false)).toBeGreaterThanOrEqual(4.5);
    const face = bare.rows[Math.floor(TAG.h / 2)]![Math.floor(TAG.w / 2) - 4]!;
    expect(GAME_SPRITE_PALETTE[face as keyof typeof GAME_SPRITE_PALETTE]).toBe('warmShade');
  });

  it('high contrast: every tag is hcBg with an hcInk frame and the reveal in hcInk (21:1)', () => {
    for (const text of ['', ...SAMPLE_REVEALS]) {
      for (const lit of [false, true]) {
        const s = lanternTagSprite(text, lit, true);
        const colours = new Set(pixels(s).map(({ ch }) => hcHex(ch)).filter((c) => c !== null));
        expect([...colours].sort(), `${text} lit=${lit}`).toEqual(['#000000', '#ffffff']);
      }
    }
  });
});

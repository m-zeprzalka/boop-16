import { describe, expect, it } from 'vitest';
import {
  CANDLE_KEEPER_METRICS,
  CANDLE_KEEPER_TILES,
  TAG_REVEAL_SCALE,
  lanternSprite,
  lanternTagSprite,
  lanternTagWidth,
  tagRevealScale,
  tagRevealStyle,
} from '../../skeleton/src/art/candle-keeper-tiles';
import { GAME_SPRITE_PALETTE, gameContrastRatio, gameHexOf } from '../../skeleton/src/art/game-palette';
import { EN_ALPHABET, PL_ALPHABET, revealAt, tightTextWidth } from '../../skeleton/src/art/scene-layout';
import type { Sprite } from '../../skeleton/src/console/art/sprites';
import { measureText } from '../../skeleton/src/console/art/font';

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

  it('an unlit tag never shows a reveal, in either mode: the bare plank as wide as the tag it becomes', () => {
    for (const hc of [false, true]) {
      expect(lanternTagSprite('7', false, hc)).toEqual(lanternTagSprite('', false, hc));
      expect(lanternTagSprite('42', false, hc)).toEqual(lanternTagSprite('99', false, hc));
      expect(lanternTagSprite('42', false, hc).rows[0]!.length).toBe(lanternTagWidth('42'));
    }
    expect(lanternTagSprite('7', false, false)).toBe(CANDLE_KEEPER_TILES.lanternTag);
    // Lighting changes the colours and the text, never the size.
    for (const text of SAMPLE_REVEALS) {
      for (const hc of [false, true]) {
        const unlit = lanternTagSprite(text, false, hc);
        const lit = lanternTagSprite(text, true, hc);
        expect([unlit.rows[0]!.length, unlit.rows.length], text).toEqual([lit.rows[0]!.length, lit.rows.length]);
      }
    }
  });

  it('a lit tag with a reveal differs from the bare lit tag, and every tag is TAG.h tall and as wide as its reveal needs', () => {
    for (const hc of [false, true]) {
      for (const text of SAMPLE_REVEALS) {
        const bare = lanternTagSprite(text, false, hc);
        const s = lanternTagSprite(text, true, hc);
        expect(s.rows, `${text} hc=${hc}`).not.toEqual(bare.rows);
        expect(s.rows.length).toBe(TAG.h);
        for (const row of s.rows) expect(row.length).toBe(lanternTagWidth(text));
      }
    }
    expect(lanternTagWidth('')).toBe(TAG.w);
    for (const text of ['1', '7', 'A', 'W', 'Ą', 'Ż']) expect(lanternTagWidth(text), text).toBe(TAG.w);
  });

  it('every reveal of every kind and language fits the tag face big and clear: bold at 4, a long number at 3', () => {
    expect(TAG_REVEAL_SCALE).toBe(4);
    const texts = new Set<string>(SAMPLE_REVEALS);
    for (let k = 1; k <= 100; k++) texts.add(revealAt('numbers', 'en', k));
    for (const ch of [...EN_ALPHABET, ...PL_ALPHABET]) texts.add(ch);
    for (const text of texts) {
      const w = lanternTagWidth(text);
      expect(w, text).toBeLessThanOrEqual(TAG.maxW);
      const style = tagRevealStyle(text);
      if ([...text].length === 1) expect(style, text).toEqual({ scale: 4, cut: 'bold' });
      else expect(tagRevealScale(text), text).toBeGreaterThanOrEqual(3);
      expect(measureText(text, style.cut) * style.scale, text).toBeLessThanOrEqual(w - 2 * TAG.face.x - 4);
    }
  });

  it('normal mode: the branded strokes are ink on the warm plank, at least 4.5:1, inside the face', () => {
    for (const text of SAMPLE_REVEALS) {
      const bare = lanternTagSprite(text, false, false);
      const s = lanternTagSprite(text, true, false);
      const w = lanternTagWidth(text);
      const added = pixels(s).filter(({ x, y, ch }) => ch === 'k' && bare.rows[y]![x] !== 'k');
      expect(added.length, text).toBeGreaterThan(0);
      for (const { x, y } of added) {
        // One px of face (a lip or bare plank) round every stroke, inside the rim.
        expect(x >= TAG.face.x + 1 && x < w - TAG.face.x - 1, `${text} x ${x}`).toBe(true);
        expect(y >= TAG.face.y + 1 && y < TAG.face.y + TAG.face.h - 1, `${text} y ${y}`).toBe(true);
      }
    }
    // The face the strokes are cut into.
    expect(gameContrastRatio('ink', 'warmShade', false)).toBeGreaterThanOrEqual(4.5);
    const bare = lanternTagSprite('', true, false);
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

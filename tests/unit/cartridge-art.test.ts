import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  CART_MAX_H,
  CART_MAX_W,
  CART_MIN_H,
  CART_MIN_W,
  LABEL_ACCENT,
  LABEL_BG,
  LABEL_PICTURE_H,
  LABEL_PICTURE_KEYS,
  LABEL_PICTURE_W,
  cartridgeShell,
  cartridgeSize,
  labelPictureSprite,
  shelfDecoration,
} from '../../skeleton/src/console/art/cartridge-art';
import { SPRITE_PALETTE } from '../../skeleton/src/console/art/sprites';

const CHARS = new Set([...Object.keys(SPRITE_PALETTE), '.']);

describe('cartridge art', () => {
  it('every cartridge size gives a well-formed shell with a label big enough for its picture', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 80 }), fc.integer({ min: 0, max: 80 }), (cw, ch) => {
        const { w, h } = cartridgeSize({ w: cw, h: ch });
        expect(w).toBeGreaterThanOrEqual(CART_MIN_W);
        expect(w).toBeLessThanOrEqual(CART_MAX_W);
        expect(h).toBeGreaterThanOrEqual(CART_MIN_H);
        expect(h).toBeLessThanOrEqual(CART_MAX_H);
        const shell = cartridgeShell(w, h);
        expect(shell.rows).toHaveLength(h);
        for (const row of shell.rows) {
          expect(row).toHaveLength(w);
          for (const ch of row) expect(CHARS.has(ch) || ch === LABEL_BG || ch === LABEL_ACCENT).toBe(true);
        }
        expect(shell.picture.w).toBeGreaterThanOrEqual(LABEL_PICTURE_W);
        expect(shell.picture.h).toBeGreaterThanOrEqual(LABEL_PICTURE_H);
        expect(shell.picture.y).toBe(shell.band.y + shell.band.h);
        // The label and its band are where the markers are.
        const at = (x: number, y: number) => shell.rows[y]?.[x];
        expect(at(shell.band.x, shell.band.y)).toBe(LABEL_ACCENT);
        expect(at(shell.picture.x, shell.picture.y + shell.picture.h - 1)).toBe(LABEL_BG);
      }),
    );
  });

  it('has notches in both sides and gold contacts on the connector edge', () => {
    const shell = cartridgeShell(40, 46);
    const mid = Math.floor(46 * 0.5);
    expect(shell.rows[mid]![0]).toBe('.');
    expect(shell.rows[mid]![39]).toBe('.');
    expect(shell.rows[46 - 3]).toMatch(/g/);
    // The connector edge is narrower than the body.
    expect(shell.rows[45]![0]).toBe('.');
    expect(shell.rows[30]![0]).toBe('k');
  });

  it('every label picture is 22 x 16 in console sprite chars; an unknown key gives the skeleton key', () => {
    expect(LABEL_PICTURE_KEYS).toEqual(expect.arrayContaining(['ghost', 'candle', 'musicbox', 'pumpkin', 'default']));
    for (const key of LABEL_PICTURE_KEYS) {
      const sprite = labelPictureSprite(key);
      expect(sprite.rows, key).toHaveLength(LABEL_PICTURE_H);
      for (const row of sprite.rows) {
        expect(row, key).toHaveLength(LABEL_PICTURE_W);
        for (const ch of row) expect(CHARS.has(ch), `${key} ${ch}`).toBe(true);
      }
    }
    expect(labelPictureSprite('nope')).toBe(labelPictureSprite('default'));
    expect(labelPictureSprite(undefined)).toBe(labelPictureSprite('default'));
  });

  it('the shelf decorations fit a shelf cell and use only sprite chars', () => {
    for (let i = 0; i < 12; i++) {
      const decor = shelfDecoration(i);
      if (decor === null) continue;
      expect(decor.rows.length).toBeLessThanOrEqual(40);
      for (const row of decor.rows) {
        expect(row.length).toBeLessThanOrEqual(40);
        for (const ch of row) expect(CHARS.has(ch)).toBe(true);
      }
    }
    expect([...Array(12).keys()].some((i) => shelfDecoration(i) !== null)).toBe(true);
  });
});

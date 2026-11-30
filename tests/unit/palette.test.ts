import { describe, it, expect } from 'vitest';
import {
  PALETTE,
  PALETTE_TOKENS,
  HIGH_CONTRAST,
  HC_COLOURS,
  MATERIAL_RAMPS,
  contrastRatio,
  cssVariableName,
  paletteCssVariables,
  toInt,
  DAY_PALETTE,
  DAY_TOKENS,
  DAY_HIGH_CONTRAST,
  roomHexOf,
} from '../../skeleton/src/console/art/palette';

describe('palette', () => {
  it('defines 16 distinct #rrggbb colours', () => {
    expect(PALETTE_TOKENS).toHaveLength(16);
    const hexes = PALETTE_TOKENS.map((t) => PALETTE[t]);
    for (const hex of hexes) expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
    expect(new Set(hexes.map((h) => h.toLowerCase())).size).toBe(16);
  });

  it('matches the measured contrast ratios', () => {
    expect(contrastRatio(PALETTE.cream, PALETTE.indigoDeep)).toBeCloseTo(13.9, 0);
    expect(contrastRatio(HC_COLOURS.hcInk, HC_COLOURS.hcBg)).toBeCloseTo(21, 5);
    expect(contrastRatio(HC_COLOURS.hcAccent, HC_COLOURS.hcBg)).toBeCloseTo(19.6, 1);
    expect(contrastRatio('#000000', '#000000')).toBe(1);
    expect(contrastRatio(PALETTE.ink, PALETTE.cream)).toBe(
      contrastRatio(PALETTE.cream, PALETTE.ink),
    );
  });

  it('maps every token to one of the 4 high-contrast colours', () => {
    const allowed = new Set<string>(Object.values(HC_COLOURS));
    expect(Object.keys(HIGH_CONTRAST).sort()).toEqual([...PALETTE_TOKENS].sort());
    for (const token of PALETTE_TOKENS) expect(allowed.has(HIGH_CONTRAST[token])).toBe(true);
    expect(toInt('cream', true)).toBe(0xffffff);
    expect(toInt('ink', false)).toBe(0x170e2b);
  });

  it('gives every material ramp 3 distinct tokens outlined in ink', () => {
    for (const ramp of Object.values(MATERIAL_RAMPS)) {
      expect(new Set([ramp.shadow, ramp.mid, ramp.light]).size).toBe(3);
      expect(ramp.outline).toBe('ink');
    }
  });

  it('emits one CSS variable per token in both modes', () => {
    expect(cssVariableName('indigoDeep')).toBe('--sk-indigo-deep');
    for (const highContrast of [false, true]) {
      const css = paletteCssVariables(highContrast);
      const lines = css.split('\n');
      expect(lines).toHaveLength(16);
      for (const token of PALETTE_TOKENS) {
        const hex = highContrast ? HIGH_CONTRAST[token] : PALETTE[token];
        expect(lines).toContain(`${cssVariableName(token)}: ${hex};`);
      }
    }
  });

  it('defines the day colours of the room: distinct, none of them a console colour, all collapsing to the high-contrast set', () => {
    const hexes = DAY_TOKENS.map((t) => DAY_PALETTE[t].toLowerCase());
    for (const hex of hexes) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(hexes).size).toBe(DAY_TOKENS.length);
    const console16 = new Set(PALETTE_TOKENS.map((t) => PALETTE[t].toLowerCase()));
    for (const hex of hexes) expect(console16.has(hex), hex).toBe(false);
    const allowed = new Set<string>(Object.values(HC_COLOURS));
    for (const token of DAY_TOKENS) expect(allowed.has(DAY_HIGH_CONTRAST[token])).toBe(true);
    expect(roomHexOf('daySky', false)).toBe(DAY_PALETTE.daySky);
    expect(roomHexOf('daySky', true)).toBe(DAY_HIGH_CONTRAST.daySky);
    expect(roomHexOf('cream', false)).toBe(PALETTE.cream);
  });
});

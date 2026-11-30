// Feature: retro-redesign, Property 8: Glyphs are uniform and text measurement is the sum of the advances
// **Validates: Requirements 3.2, 3.3**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  CAP_TOP,
  CELL_H,
  FONT_CHARS,
  TRACKING,
  glyphOf,
  glyphTable,
  measureText,
  type FontCut,
} from '../../skeleton/src/console/art/font';

const RUNS = { numRuns: 200 };
const CUTS: readonly FontCut[] = ['regular', 'bold'];

const charArb = fc.constantFrom(...FONT_CHARS);
const cutArb = fc.constantFrom(...CUTS);
const textArb = fc.array(charArb, { minLength: 1, maxLength: 60 }).map((chars) => chars.join(''));

describe('Pixel font glyph properties', () => {
  it('Property 8: every glyph of both cuts is CELL_H rows of one width of "#"/"." chars, advance = width + TRACKING', () => {
    expect(FONT_CHARS.length).toBeGreaterThan(100);
    fc.assert(
      fc.property(charArb, cutArb, (ch, cut) => {
        const glyph = glyphOf(ch, cut);
        expect(glyph).toBeDefined();
        expect(glyph!.rows).toHaveLength(CELL_H);
        for (const row of glyph!.rows) {
          expect(row).toHaveLength(glyph!.width);
          expect(row).toMatch(/^[#.]*$/);
        }
        expect(glyph!.advance).toBe(glyph!.width + TRACKING);
      }),
      RUNS,
    );
  });

  it('Property 8: both cuts cover the same characters; bold is never narrower than regular', () => {
    expect([...glyphTable('bold').keys()].sort()).toEqual([...glyphTable('regular').keys()].sort());
    for (const ch of FONT_CHARS) expect(glyphOf(ch, 'bold')!.width, ch).toBeGreaterThanOrEqual(glyphOf(ch, 'regular')!.width);
  });

  it('Property 8: no ink in a glyph column or row that is not drawn, and capitals stand on the baseline', () => {
    for (const ch of 'ABCDEFGHIJKLMNOPRSTUVWXYZ0123456789') {
      for (const cut of CUTS) {
        const rows = glyphOf(ch, cut)!.rows;
        expect(rows[CAP_TOP]!.includes('#'), `${ch} ${cut} cap line`).toBe(true);
        expect(rows[9]!.includes('#'), `${ch} ${cut} baseline`).toBe(true);
        expect(rows.slice(0, CAP_TOP).join('').includes('#'), `${ch} ${cut} above the cap`).toBe(false);
      }
    }
  });

  it('Property 8: measureText is 0 for "", the sum of the widths plus one tracking between glyphs', () => {
    expect(measureText('')).toBe(0);
    fc.assert(
      fc.property(textArb, textArb, cutArb, (a, b, cut) => {
        const sum = (t: string): number => [...t].reduce((w, ch) => w + glyphOf(ch, cut)!.width, 0);
        expect(measureText(a, cut)).toBe(sum(a) + ([...a].length - 1) * TRACKING);
        expect(measureText(a + b, cut)).toBe(measureText(a, cut) + TRACKING + measureText(b, cut));
      }),
      RUNS,
    );
  });
});

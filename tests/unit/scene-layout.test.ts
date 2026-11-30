import { describe, expect, it } from 'vitest';
import {
  EN_ALPHABET,
  GAME_VIEW_W,
  GRAVESTONE_VARIANTS,
  HOP_MS,
  METER_CELLS,
  PL_ALPHABET,
  PROGRESS_HUD,
  REVEAL_STEP_MS,
  REVEAL_TABLET,
  ROW_METRICS,
  cameraOffset,
  gravestoneVariant,
  hopPath,
  progressCountText,
  revealAt,
  revealRect,
  revealTabletWidth,
  rowLayout,
  tightText,
  tightTextWidth,
} from '../../skeleton/src/art/scene-layout';
import { hasGlyphs, measureText } from '../../skeleton/src/console/art/font';
import type { StepReveal } from '../../skeleton/src/cartridge';

// _Requirements: 6.2, 7.2, 7.3, 7.4, 7.5_

describe('rowLayout and cameraOffset', () => {
  it('centres a one-stone row with offset 0 at every position', () => {
    const layout = rowLayout(1);
    expect(layout.scrolls).toBe(false);
    expect(layout.worldLeft + layout.worldRight).toBe(GAME_VIEW_W);
    expect(cameraOffset(layout, 0)).toBe(0);
    expect(cameraOffset(layout, 1)).toBe(0);
  });

  it('centres a short row with offset 0', () => {
    const layout = rowLayout(3);
    expect(layout.scrolls).toBe(false);
    expect(layout.worldRight - layout.worldLeft).toBeLessThanOrEqual(GAME_VIEW_W);
    expect(Math.abs(layout.worldLeft - (GAME_VIEW_W - layout.worldRight))).toBeLessThanOrEqual(1);
    for (let p = 0; p <= 3; p++) expect(cameraOffset(layout, p)).toBe(0);
  });

  it('scrolls a 40-stone row, starting at the left edge and ending at the right edge', () => {
    const layout = rowLayout(40);
    expect(layout.scrolls).toBe(true);
    expect(layout.worldLeft).toBe(0);
    expect(cameraOffset(layout, 0)).toBe(0);
    expect(cameraOffset(layout, 20)).toBe(layout.stoneX[19]! - ROW_METRICS.cameraAnchorX);
    expect(cameraOffset(layout, 40)).toBe(layout.worldRight - GAME_VIEW_W);
    expect(cameraOffset(layout, 20)).toBeGreaterThan(cameraOffset(layout, 10));
  });

  it('clamps the count and the position', () => {
    expect(rowLayout(Number.NaN).count).toBe(1);
    expect(rowLayout(0).count).toBe(1);
    expect(rowLayout(250).count).toBe(100);
    expect(rowLayout(4.6).count).toBe(5);
    const layout = rowLayout(40);
    expect(cameraOffset(layout, -3)).toBe(cameraOffset(layout, 0));
    expect(cameraOffset(layout, 99)).toBe(cameraOffset(layout, 40));
  });

  it('cycles at least 3 gravestone variants by index', () => {
    expect(GRAVESTONE_VARIANTS).toBeGreaterThanOrEqual(3);
    expect([1, 2, 3, 4].map(gravestoneVariant)).toEqual([0, 1, 2, 3 % GRAVESTONE_VARIANTS]);
  });

  it('keeps the progress display inside the view and above the row', () => {
    const { bounds, icon, count, meter } = PROGRESS_HUD;
    for (const r of [icon, count, meter]) {
      expect(r.x >= bounds.x && r.x + r.w <= bounds.x + bounds.w).toBe(true);
      expect(r.y >= bounds.y && r.y + r.h <= bounds.y + bounds.h).toBe(true);
    }
    expect(bounds.x + bounds.w).toBeLessThanOrEqual(GAME_VIEW_W);
    expect(count.h).toBe(20); // glyph scale 2
    expect(bounds.y + bounds.h).toBeLessThan(rowLayout(1).ghostRest[1]!.y);
  });
});

describe('revealAt', () => {
  it('numbers gives the decimal digits', () => {
    expect(revealAt('numbers', 'en', 1)).toBe('1');
    expect(revealAt('numbers', 'pl', 42)).toBe('42');
    expect(revealAt('numbers', 'en', 100)).toBe('100');
  });

  it('EN letters run A..Z and wrap, letter 27 is A', () => {
    expect(EN_ALPHABET).toHaveLength(26);
    expect(revealAt('letters', 'en', 1)).toBe('A');
    expect(revealAt('letters', 'en', 26)).toBe('Z');
    expect(revealAt('letters', 'en', 27)).toBe('A');
  });

  it('PL letters follow the Polish alphabet: index 2 is Ą, index 32 is Ż, then wrap', () => {
    expect(PL_ALPHABET).toHaveLength(32);
    expect(PL_ALPHABET.join('')).toBe('AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ');
    expect(revealAt('letters', 'pl', 2)).toBe('Ą');
    expect(revealAt('letters', 'pl', 32)).toBe('Ż');
    expect(revealAt('letters', 'pl', 33)).toBe('A');
  });

  it('none gives an empty reveal, and so does an invalid index', () => {
    expect(revealAt('none', 'en', 1)).toBe('');
    expect(revealAt('none', 'pl', 100)).toBe('');
    expect(revealAt('numbers', 'en', 0)).toBe('');
    expect(revealAt('letters', 'en', 1.5)).toBe('');
    expect(revealAt('numbers', 'en', Number.NaN)).toBe('');
  });

  it('every reveal character has a kiro8 glyph', () => {
    expect(hasGlyphs(EN_ALPHABET.join(''))).toBe(true);
    expect(hasGlyphs(PL_ALPHABET.join(''))).toBe(true);
    for (const kind of ['none', 'numbers', 'letters'] as StepReveal[]) {
      for (const language of ['en', 'pl'] as const) {
        for (let i = 1; i <= 100; i++) {
          const text = revealAt(kind, language, i);
          expect(hasGlyphs(text), `${kind} ${language} ${i}: ${text}`).toBe(true);
        }
      }
    }
  });

  it('sizes the reveal backing from measureText at glyph scale 2 plus padding', () => {
    const layout = rowLayout(100);
    const pad = ROW_METRICS.revealPad;
    expect(revealRect(layout, 7, 'A')).toMatchObject({ w: 8 * 2 + 2 * pad, h: 10 * 2 + 2 * pad });
    expect(revealRect(layout, 100, '100')).toMatchObject({ w: 3 * 8 * 2 + 2 * pad });
    expect(layout.reveals[99]!.w).toBe(3 * 8 * 2 + 2 * pad);
    expect(revealRect(layout, 7, '')).toBeNull();
    expect(revealRect(layout, 101, '1')).toBeNull();
  });
});

describe('tight text, reveal tablets and the step count', () => {
  it('sets kiro8 glyphs by their ink, one font px apart, a space three px more', () => {
    expect(tightText('').width).toBe(0);
    expect(tightText('7').width).toBe(5);
    expect(tightText('10').width).toBe(3 + 1 + 5);
    expect(tightText('100').width).toBe(3 + 1 + 5 + 1 + 5);
    expect(tightText('3 / 10').width).toBe(5 + 1 + 3 + 5 + 1 + 3 + 3 + 1 + 5);
    // The 1 sits with its ink at x 0, so its cell starts one column to the left.
    expect(tightText('1').glyphs).toEqual([{ ch: '1', cellX: -1 }]);
    expect(tightTextWidth('42', 2)).toBe(2 * (5 + 1 + 5));
  });

  it('is never wider than monospaced text, so measureText rects still hold it', () => {
    for (const kind of ['numbers', 'letters'] as StepReveal[]) {
      for (const language of ['en', 'pl'] as const) {
        for (let i = 1; i <= 100; i++) {
          const text = revealAt(kind, language, i);
          expect(tightText(text).width).toBeLessThanOrEqual(measureText(text));
        }
      }
    }
    expect(tightText(progressCountText(100, 100)).width).toBeLessThanOrEqual(measureText('100 / 100'));
  });

  it('sizes the tablet: one size for every letter, the ink plus margins and walls for numbers', () => {
    expect(revealTabletWidth('')).toBe(0);
    expect(revealTabletWidth('7')).toBe(REVEAL_TABLET.minWidth);
    expect(revealTabletWidth('I')).toBe(REVEAL_TABLET.minWidth);
    expect(revealTabletWidth('Ż')).toBe(REVEAL_TABLET.minWidth);
    expect(revealTabletWidth('42')).toBe(22 + 2 * (REVEAL_TABLET.margin + REVEAL_TABLET.wall));
    expect(revealTabletWidth('100')).toBe(30 + 2 * (REVEAL_TABLET.narrowMargin + REVEAL_TABLET.wall));
    expect(REVEAL_STEP_MS).toBeGreaterThanOrEqual(1000 / 3); // two steps, never more than 3 changes per second
  });

  it('writes the count as "reached / total" and reserves room for "100 / 100" at glyph scale 2', () => {
    expect(progressCountText(3, 10)).toBe('3 / 10');
    expect(PROGRESS_HUD.count.w).toBe(tightTextWidth('100 / 100', 2));
    expect(PROGRESS_HUD.meter.w).toBe(6 + 6 + METER_CELLS * 8);
    expect(PROGRESS_HUD.meter.y).toBeGreaterThanOrEqual(PROGRESS_HUD.count.y + PROGRESS_HUD.count.h);
  });
});

describe('hopPath', () => {
  it('eases from the start to the end over HOP_MS', () => {
    expect(HOP_MS).toBe(350);
    expect(hopPath(0, 100, 164)).toBe(100);
    expect(hopPath(HOP_MS / 2, 100, 164)).toBe(132);
    expect(hopPath(HOP_MS, 100, 164)).toBe(164);
    expect(hopPath(10_000, 100, 164)).toBe(164);
    expect(hopPath(-5, 100, 164)).toBe(100);
    expect(hopPath(Number.NaN, 100, 164)).toBe(100);
  });
});

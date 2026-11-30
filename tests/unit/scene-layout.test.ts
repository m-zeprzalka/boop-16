import { describe, expect, it } from 'vitest';
import {
  EN_ALPHABET,
  GAME_VIEW_W,
  HOP_MS,
  METER_CELLS,
  PL_ALPHABET,
  PROGRESS_HUD,
  REVEAL_CLOUD,
  ROW_METRICS,
  STEP_VARIANTS,
  cameraOffset,
  hopPath,
  progressCountText,
  revealAt,
  revealCloudWidth,
  revealScaleOf,
  revealStyleOf,
  revealRect,
  rowLayout,
  stepVariant,
  tightText,
  tightTextWidth,
} from '../../skeleton/src/art/scene-layout';
import { hasGlyphs, measureText } from '../../skeleton/src/console/art/font';

/** Bold width of `text` in font px (game text is set in the bold cut). */
const bold = (text: string): number => measureText(text, 'bold');
import type { StepReveal } from '../../skeleton/src/cartridge';

// _Requirements: 6.2, 7.2, 7.3, 7.4, 7.5_

describe('rowLayout and cameraOffset', () => {
  it('centres a one-step row with offset 0 at every position', () => {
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

  it('scrolls a 40-step row, starting at the left edge and ending at the right edge', () => {
    const layout = rowLayout(40);
    expect(layout.scrolls).toBe(true);
    expect(layout.worldLeft).toBe(0);
    expect(cameraOffset(layout, 0)).toBe(0);
    expect(cameraOffset(layout, 20)).toBe(layout.stepX[19]! - ROW_METRICS.cameraAnchorX);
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

  it('cycles at least 3 Step_Pumpkin variants by index', () => {
    expect(STEP_VARIANTS).toBeGreaterThanOrEqual(3);
    expect([1, 2, 3, 4].map(stepVariant)).toEqual([0, 1, 2, 3 % STEP_VARIANTS]);
  });

  it('stands the stump and every step pumpkin on the ground line, the ghost floating over each', () => {
    const layout = rowLayout(3);
    const m = ROW_METRICS;
    expect(layout.start.y + layout.start.h).toBe(m.groundY);
    for (const step of layout.steps) expect(step.y + step.h).toBe(m.groundY);
    expect(layout.ghostRest[0]!.y + m.ghostH + m.ghostFloat).toBe(layout.start.y);
    for (let p = 1; p <= 3; p++) expect(layout.ghostRest[p]!.y + m.ghostH + m.ghostFloat).toBe(layout.steps[p - 1]!.y);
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

  it('sizes the Reveal_Cloud from the bold ink at font scale 4 (3 for numbers) plus its margins', () => {
    const layout = rowLayout(100);
    expect(revealRect(layout, 7, 'A')).toMatchObject({ w: REVEAL_CLOUD.minWidth, h: REVEAL_CLOUD.height });
    expect(revealRect(layout, 42, '42')).toMatchObject({ w: 3 * bold('42') + 2 * REVEAL_CLOUD.margin });
    expect(revealRect(layout, 100, '100')).toMatchObject({ w: 3 * measureText('100') + 2 * REVEAL_CLOUD.margin });
    expect(layout.reveals[99]!.w).toBe(3 * measureText('100') + 2 * REVEAL_CLOUD.margin);
    expect(revealRect(layout, 7, '')).toBeNull();
    expect(revealRect(layout, 101, '1')).toBeNull();
  });
});

describe('tight text, Reveal_Clouds and the step count', () => {
  it('sets game text in the bold cut, proportional, one font px apart', () => {
    expect(tightText('').width).toBe(0);
    expect(tightText('7').width).toBe(bold('7'));
    expect(tightText('10').width).toBe(bold('10'));
    expect(tightText('100').width).toBe(bold('1') + 1 + bold('0') + 1 + bold('0'));
    expect(tightText('3 / 10').width).toBe(bold('3 / 10'));
    expect(tightText('1').glyphs).toEqual([{ ch: '1', cellX: 0 }]);
    expect(tightTextWidth('42', 2)).toBe(2 * bold('42'));
    // A narrow digit keeps a number narrow: "11" is narrower than "88".
    expect(tightText('11').width).toBeLessThan(tightText('88').width);
  });

  // Feature: ghost-hop, Property 22: Reveals are big and clear and keep their clouds apart
  // **Validates: Requirements 24.1, 24.2**
  it('sizes the cloud: one size for every letter, the ink plus margins for numbers, never wider than 60', () => {
    expect(revealCloudWidth('')).toBe(0);
    expect(revealCloudWidth('7')).toBe(REVEAL_CLOUD.minWidth);
    expect(revealCloudWidth('I')).toBe(REVEAL_CLOUD.minWidth);
    expect(revealCloudWidth('W')).toBe(REVEAL_CLOUD.minWidth);
    expect(revealCloudWidth('Ż')).toBe(REVEAL_CLOUD.minWidth);
    expect(revealCloudWidth('42')).toBe(3 * bold('42') + 2 * REVEAL_CLOUD.margin);
    expect(revealCloudWidth('100')).toBe(3 * measureText('100') + 2 * REVEAL_CLOUD.margin);
    for (const kind of ['numbers', 'letters'] as StepReveal[]) {
      for (const language of ['en', 'pl'] as const) {
        for (let i = 1; i <= 100; i++) {
          const text = revealAt(kind, language, i);
          expect(revealCloudWidth(text)).toBeLessThanOrEqual(REVEAL_CLOUD.maxWidth);
          // Big and clear: every letter and digit bold at font scale 4, a longer number bold at 4 where it
          // fits, else at 3; "100" in the regular cut at 3.
          if ([...text].length === 1) expect(revealStyleOf(text), text).toEqual({ scale: 4, cut: 'bold' });
          else if (text === '100') expect(revealStyleOf(text)).toEqual({ scale: 3, cut: 'regular' });
          else expect(revealScaleOf(text), text).toBe(tightTextWidth(text, 4) + 2 * REVEAL_CLOUD.margin <= REVEAL_CLOUD.maxWidth ? 4 : 3);
        }
      }
    }
    // Neighbouring clouds keep 4 px of sky between them.
    expect(REVEAL_CLOUD.maxWidth + 4).toBeLessThanOrEqual(ROW_METRICS.spacing);
  });

  it('writes the count as "reached / total" and reserves room for "100 / 100" at font scale 2', () => {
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

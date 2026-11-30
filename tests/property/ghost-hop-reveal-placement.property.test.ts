// Feature: ghost-hop, Property 10: Reveals never overlap other row elements
// **Validates: Requirements 7.10**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  PROGRESS_HUD,
  cameraOffset,
  revealAt,
  revealRect,
  rowLayout,
} from '../../skeleton/src/art/scene-layout';
import type { Rect } from '../../skeleton/src/console/art/layout';
import type { StepReveal } from '../../skeleton/src/cartridge';

const countArb = fc.integer({ min: 1, max: 100 });
const kindArb = fc.constantFrom<StepReveal>('none', 'numbers', 'letters');
const languageArb = fc.constantFrom<'en' | 'pl'>('en', 'pl');

/** Half-open rects: touching edges do not overlap. */
function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function inside(inner: Rect, outer: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

function shift(r: Rect, dx: number): Rect {
  return { x: r.x + dx, y: r.y, w: r.w, h: r.h };
}

describe('Property 10: reveal placement', () => {
  it('no reveal overlaps another reveal, a resting ghost, a pumpkin or the progress display', () => {
    fc.assert(
      fc.property(countArb, kindArb, languageArb, (count, kind, language) => {
        const layout = rowLayout(count);
        const failures: string[] = [];
        const reveals: Rect[] = [];
        for (let i = 1; i <= count; i++) {
          const slot = layout.reveals[i - 1]!;
          const text = revealAt(kind, language, i);
          const box = revealRect(layout, i, text);
          if (text === '' ? box !== null : box === null || !inside(box, slot)) {
            failures.push(`reveal ${i} "${text}" not inside its slot`);
          }
          // The reserved slot covers every reveal of this index, so checking slots covers all kinds.
          reveals.push(slot);
        }

        const offsets = [...new Set(layout.ghostRest.map((_, p) => cameraOffset(layout, p)))];
        for (let i = 0; i < reveals.length; i++) {
          const a = reveals[i]!;
          for (let j = i + 1; j < reveals.length; j++) {
            if (overlaps(a, reveals[j]!)) failures.push(`reveal ${i + 1} vs reveal ${j + 1}`);
          }
          for (const [p, ghost] of layout.ghostRest.entries()) {
            if (overlaps(a, ghost)) failures.push(`reveal ${i + 1} vs ghost at ${p}`);
          }
          for (const [k, pumpkin] of layout.pumpkins.entries()) {
            if (overlaps(a, pumpkin)) failures.push(`reveal ${i + 1} vs pumpkin ${k + 1}`);
          }
          // The progress display is screen-fixed: check it at every view offset the camera uses.
          for (const offset of offsets) {
            if (overlaps(shift(a, -offset), PROGRESS_HUD.bounds)) failures.push(`reveal ${i + 1} vs HUD at ${offset}`);
          }
        }
        expect(failures).toEqual([]);
      }),
      { numRuns: 150 },
    );
  });
});

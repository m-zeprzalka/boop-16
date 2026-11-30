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
  it('no Reveal_Cloud overlaps another cloud, a resting ghost, a step or the progress display', () => {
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
          for (const [k, step] of layout.steps.entries()) {
            if (overlaps(a, step)) failures.push(`reveal ${i + 1} vs step ${k + 1}`);
          }
          if (overlaps(a, layout.start)) failures.push(`reveal ${i + 1} vs the stump`);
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

  it('floats every Reveal_Cloud over its own step, just above the ghost resting there', () => {
    fc.assert(
      fc.property(countArb, kindArb, languageArb, (count, kind, language) => {
        const layout = rowLayout(count);
        for (let i = 1; i <= count; i++) {
          const box = revealRect(layout, i, revealAt(kind, language, i));
          if (box === null) continue;
          const ghost = layout.ghostRest[i]!;
          const step = layout.steps[i - 1]!;
          // Centred over the step (within a px), above the ghost with a small gap of sky.
          expect(Math.abs(box.x + box.w / 2 - (step.x + step.w / 2))).toBeLessThanOrEqual(1);
          expect(box.y + box.h).toBeLessThanOrEqual(ghost.y);
          expect(ghost.y - (box.y + box.h)).toBeLessThanOrEqual(4);
        }
      }),
      { numRuns: 100 },
    );
  });
});

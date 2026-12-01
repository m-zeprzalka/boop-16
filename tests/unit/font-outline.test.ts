import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { signedArea2, traceOutline, type Contour, type GridPoint } from '../../skeleton/font/outline';
import { windingNumber } from '../helpers/ttf-reader';

// Feature: Olinek Pixel in the DOM: glyph bitmaps become TrueType outlines (the tracer).

const pts = (...xy: number[]): GridPoint[] => {
  const out: GridPoint[] = [];
  for (let i = 0; i < xy.length; i += 2) out.push({ x: xy[i] as number, y: xy[i + 1] as number });
  return out;
};

/** The winding number at the centre of every pixel, row 0 at the top, plus a one-pixel margin. */
function windings(rows: readonly string[], contours: readonly Contour[]): number[][] {
  const height = rows.length;
  const width = Math.max(0, ...rows.map((r) => r.length));
  const out: number[][] = [];
  for (let r = -1; r <= height; r++) {
    const line: number[] = [];
    for (let c = -1; c <= width; c++) line.push(windingNumber(contours, c + 0.5, height - r - 0.5));
    out.push(line);
  }
  return out;
}

/** The expected windings: -1 on ink (clockwise outer contours), 0 elsewhere. */
function expectedWindings(rows: readonly string[]): number[][] {
  const height = rows.length;
  const width = Math.max(0, ...rows.map((r) => r.length));
  const out: number[][] = [];
  for (let r = -1; r <= height; r++) {
    const line: number[] = [];
    for (let c = -1; c <= width; c++) line.push(rows[r]?.[c] === '#' ? -1 : 0);
    out.push(line);
  }
  return out;
}

/** Every grid corner a contour passes, walking its edges one unit at a time. */
function unitCorners(contour: Contour): GridPoint[] {
  const out: GridPoint[] = [];
  contour.forEach((p, i) => {
    const q = contour[(i + 1) % contour.length] as GridPoint;
    const steps = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
    for (let s = 0; s < steps; s++) {
      out.push({ x: p.x + (Math.sign(q.x - p.x) * s), y: p.y + (Math.sign(q.y - p.y) * s) });
    }
  });
  return out;
}

/** Structural checks every outline must pass. */
function expectWellFormed(contours: readonly Contour[]): void {
  for (const contour of contours) {
    expect(contour.length).toBeGreaterThanOrEqual(4);
    expect(contour.length % 2).toBe(0);
    // Simple: no grid corner is passed twice (so no self-touching and no crossing).
    const corners = unitCorners(contour).map((p) => `${p.x},${p.y}`);
    expect(new Set(corners).size).toBe(corners.length);
    contour.forEach((p, i) => {
      const prev = contour[(i + contour.length - 1) % contour.length] as GridPoint;
      const next = contour[(i + 1) % contour.length] as GridPoint;
      // Axis-aligned edges, whole numbers, and a real corner at every point (collinear points merged).
      expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
      expect(p.x === next.x || p.y === next.y).toBe(true);
      expect(p).not.toEqual(next);
      const cross = (p.x - prev.x) * (next.y - p.y) - (p.y - prev.y) * (next.x - p.x);
      expect(cross).not.toBe(0);
    });
    // Starts at its top-most, then left-most point.
    const first = contour[0] as GridPoint;
    for (const p of contour) expect(p.y < first.y || (p.y === first.y && p.x >= first.x)).toBe(true);
  }
}

const inkCount = (rows: readonly string[]): number => rows.join('').split('').filter((ch) => ch === '#').length;

describe('traceOutline', () => {
  it('gives no contours for an empty or blank bitmap', () => {
    expect(traceOutline([])).toEqual([]);
    expect(traceOutline(['...', '...'])).toEqual([]);
  });

  it('traces one pixel as a clockwise unit square starting at its top-left corner', () => {
    expect(traceOutline(['#'])).toEqual([pts(0, 1, 1, 1, 1, 0, 0, 0)]);
    // y counts up from the bottom edge of the last row.
    expect(traceOutline(['.#', '..', '..'])).toEqual([pts(1, 3, 2, 3, 2, 2, 1, 2)]);
  });

  it('traces a filled square as one four-point contour (the union, collinear points merged)', () => {
    const contours = traceOutline(['###', '###', '###']);
    expect(contours).toEqual([pts(0, 3, 3, 3, 3, 0, 0, 0)]);
    expect(signedArea2(contours[0] as Contour)).toBe(-18);
  });

  it('merges collinear points: a bar has four points, an L six', () => {
    expect(traceOutline(['#####'])).toEqual([pts(0, 1, 5, 1, 5, 0, 0, 0)]);
    expect(traceOutline(['#..', '#..', '###'])).toEqual([pts(0, 3, 1, 3, 1, 1, 3, 1, 3, 0, 0, 0)]);
  });

  it('traces a ring as a clockwise outer contour and a counter-clockwise hole', () => {
    const contours = traceOutline(['###', '#.#', '###']);
    expect(contours).toEqual([pts(0, 3, 3, 3, 3, 0, 0, 0), pts(1, 2, 1, 1, 2, 1, 2, 2)]);
    const [outer, hole] = contours as [Contour, Contour];
    expect(signedArea2(outer)).toBeLessThan(0);
    expect(signedArea2(hole)).toBeGreaterThan(0);
    expect(windings(['###', '#.#', '###'], contours)).toEqual(expectedWindings(['###', '#.#', '###']));
  });

  it('keeps diagonal neighbours as two shapes that share only a corner', () => {
    for (const rows of [['#.', '.#'], ['.#', '#.']]) {
      const contours = traceOutline(rows);
      expect(contours, rows.join('/')).toHaveLength(2);
      for (const c of contours) {
        expect(c).toHaveLength(4);
        expect(signedArea2(c)).toBe(-2);
      }
      expectWellFormed(contours);
      expect(windings(rows, contours)).toEqual(expectedWindings(rows));
    }
    expect(traceOutline(['#.', '.#'])).toEqual([pts(0, 2, 1, 2, 1, 1, 0, 1), pts(1, 1, 2, 1, 2, 0, 1, 0)]);
  });

  it('splits a notch that opens through one corner into a hole that touches the outline there', () => {
    const rows = ['###', '#.#', '##.'];
    const contours = traceOutline(rows);
    expectWellFormed(contours);
    expect(contours.filter((c) => signedArea2(c) < 0)).toHaveLength(1);
    expect(contours.filter((c) => signedArea2(c) > 0)).toEqual([pts(1, 2, 1, 1, 2, 1, 2, 2)]);
    expect(windings(rows, contours)).toEqual(expectedWindings(rows));
  });

  it('traces a checkerboard as separate squares', () => {
    const rows = ['#.#.', '.#.#', '#.#.'];
    const contours = traceOutline(rows);
    expect(contours).toHaveLength(6);
    expectWellFormed(contours);
    expect(windings(rows, contours)).toEqual(expectedWindings(rows));
  });

  it('orders contours top to bottom, then left to right, and is deterministic', () => {
    const rows = ['..#', '#..', '.##'];
    const contours = traceOutline(rows);
    expect(contours.map((c) => c[0])).toEqual([{ x: 2, y: 3 }, { x: 0, y: 2 }, { x: 1, y: 1 }]);
    expect(traceOutline(rows)).toEqual(contours);
  });

  it('accepts rows of different lengths (missing pixels are clear)', () => {
    const rows = ['#', '##', '###'];
    const contours = traceOutline(rows);
    expectWellFormed(contours);
    expect(windings(rows, contours)).toEqual(expectedWindings(rows));
  });

  it('property: the contours of any small bitmap re-rasterise to exactly its ink (nonzero, -1 on ink, 0 off)', () => {
    const bitmap = fc
      .record({ width: fc.integer({ min: 1, max: 8 }), height: fc.integer({ min: 1, max: 8 }) })
      .chain(({ width, height }) =>
        fc.array(fc.array(fc.boolean(), { minLength: width, maxLength: width }), { minLength: height, maxLength: height }),
      )
      .map((grid) => grid.map((row) => row.map((ink) => (ink ? '#' : '.')).join('')));
    fc.assert(
      fc.property(bitmap, (rows) => {
        const contours = traceOutline(rows);
        expectWellFormed(contours);
        expect(windings(rows, contours)).toEqual(expectedWindings(rows));
        // Outer contours enclose ink, holes clear: the signed areas add up to the ink.
        expect(contours.reduce((sum, c) => sum + signedArea2(c), 0) + 2 * inkCount(rows)).toBe(0);
        expect(traceOutline(rows)).toEqual(contours);
      }),
      { numRuns: 400 },
    );
  });
});

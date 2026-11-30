import { describe, it, expect } from 'vitest';
import {
  HD_GHOST,
  HD_GHOST_ANIMS,
  HD_GHOST_ANIM_SPECS,
  HD_GHOST_BODY_COLUMNS,
  HD_GHOST_SHADOWS,
  HD_GHOST_SIZE,
  WICK_ANCHOR,
  hdGhostSprite,
  type HdGhostAnim,
  type HdGhostCandleAnim,
} from '../../skeleton/src/art/ghost';
import type { Sprite } from '../../skeleton/src/console/art/sprites';
import { HD_GHOST_FRAMES_FIXTURE, type UntouchedHdGhostAnim } from '../helpers/hd-ghost-frames.fixture';

/**
 * HD ghost frames (Requirements 16.6, 16.7, 16.8): 32x32 frames, all nine
 * animations, the console ghost's face in every frame, and a hand nub only
 * in `wave` and the candle animations `carry`, `lift` and `shield`.
 * Candle Keeper (Requirements 16.8, 16.9, 16.14): `lift` and `shield` with
 * the hand nub, candle frames with no flame and a Wick_Anchor on the wick,
 * and the six other animations unchanged from the fixture.
 */

const ANIMS: readonly HdGhostAnim[] = ['idle', 'hopUp', 'hopAir', 'land', 'wave', 'happyLoop', 'carry', 'lift', 'shield'];
const CANDLE: ReadonlySet<HdGhostAnim> = new Set(['carry', 'lift', 'shield']);
const WITH_HAND: ReadonlySet<HdGhostAnim> = new Set(['wave', 'carry', 'lift', 'shield']);

const INK = 'k';
const PUMPKIN = 'o';

function isTransparent(ch: string | undefined): boolean {
  return ch === undefined || ch === '.' || ch === ' ';
}

function at(sprite: Sprite, x: number, y: number): string | undefined {
  return sprite.rows[y]?.[x];
}

interface Box {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/**
 * The eyes: 4-connected `ink` shapes inside the body (no pixel next to a
 * transparent pixel or the frame edge) that contain a solid 2x2 ink block.
 */
function eyeBlocks(sprite: Sprite): Box[] {
  const seen = new Set<string>();
  const eyes: Box[] = [];
  for (let y = 0; y < sprite.rows.length; y++) {
    for (let x = 0; x < (sprite.rows[y]?.length ?? 0); x++) {
      if (at(sprite, x, y) !== INK || seen.has(`${x},${y}`)) continue;
      const cells: Array<readonly [number, number]> = [];
      const stack: Array<readonly [number, number]> = [[x, y]];
      seen.add(`${x},${y}`);
      while (stack.length > 0) {
        const cell = stack.pop() as readonly [number, number];
        cells.push(cell);
        const [cx, cy] = cell;
        for (const [nx, ny] of [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ] as const) {
          if (at(sprite, nx, ny) === INK && !seen.has(`${nx},${ny}`)) {
            seen.add(`${nx},${ny}`);
            stack.push([nx, ny]);
          }
        }
      }
      const enclosed = cells.every(([cx, cy]) =>
        [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ].every(([nx, ny]) => !isTransparent(at(sprite, nx as number, ny as number))),
      );
      const solid2x2 = cells.some(
        ([cx, cy]) => at(sprite, cx + 1, cy) === INK && at(sprite, cx, cy + 1) === INK && at(sprite, cx + 1, cy + 1) === INK,
      );
      if (enclosed && solid2x2) {
        const xs = cells.map(([cx]) => cx);
        const ys = cells.map(([, cy]) => cy);
        eyes.push({ minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) });
      }
    }
  }
  return eyes.sort((a, b) => a.minX - b.minX);
}

function opaqueColumns(sprite: Sprite): number[] {
  const columns = new Set<number>();
  for (const row of sprite.rows) {
    [...row].forEach((ch, x) => {
      if (!isTransparent(ch)) columns.add(x);
    });
  }
  return [...columns];
}

function framesOf(anim: HdGhostAnim): ReadonlyArray<readonly [string, Sprite]> {
  return HD_GHOST[anim].map((frame, i) => [`${anim}[${i}]`, frame] as const);
}

/**
 * The hand nub: lit body colour (`mint` or `cream`) held out beyond the body.
 * The wave hand reaches past the body columns; the candle hand sits beyond
 * the shaded right side, where a `mint` pixel lies right of a `dusk` pixel on
 * the same row (the body itself is lit on the left and shaded on the right).
 */
function hasHandNub(sprite: Sprite): boolean {
  const { left, right } = HD_GHOST_BODY_COLUMNS;
  return sprite.rows.some((row) => {
    const pastBody = [...row].some((ch, x) => (ch === 'm' || ch === 'c') && (x < left || x > right));
    const shade = row.indexOf('u');
    return pastBody || (shade >= 0 && row.indexOf('m', shade + 1) >= 0);
  });
}

const ALL_FRAMES = ANIMS.flatMap(framesOf);

describe('HD ghost', () => {
  it('has all nine animations, each with 2-6 frames and a matching AnimSpec', () => {
    expect(Object.keys(HD_GHOST).sort()).toEqual([...ANIMS].sort());
    expect(HD_GHOST_ANIMS).toHaveLength(ANIMS.length);
    for (const anim of ANIMS) {
      const frames = HD_GHOST[anim];
      expect(frames.length, anim).toBeGreaterThanOrEqual(2);
      expect(frames.length, anim).toBeLessThanOrEqual(6);
      expect(HD_GHOST_ANIM_SPECS[anim].frames, anim).toBe(frames.length);
      expect(HD_GHOST_ANIMS, anim).toContain(HD_GHOST_ANIM_SPECS[anim]);
    }
  });

  it('starts every animation but the candle ones on the calm rest frame', () => {
    const rest = HD_GHOST.idle[0];
    for (const anim of ANIMS.filter((a) => !CANDLE.has(a))) expect(HD_GHOST[anim][0], anim).toBe(rest);
  });

  it('draws every frame at 32x32 art px', () => {
    expect(HD_GHOST_SIZE).toBe(32);
    for (const [name, frame] of ALL_FRAMES) {
      expect(frame.rows, name).toHaveLength(32);
      for (const row of frame.rows) expect(row.length, name).toBe(32);
    }
  });

  it('shows two ink eye blocks and a pumpkin cheek under the left eye in every frame', () => {
    for (const [name, frame] of ALL_FRAMES) {
      const eyes = eyeBlocks(frame);
      expect(eyes, name).toHaveLength(2);
      const left = eyes[0] as Box;
      let cheek = false;
      frame.rows.forEach((row, y) =>
        [...row].forEach((ch, x) => {
          if (ch === PUMPKIN && y > left.maxY && y <= left.maxY + 3 && x >= left.minX - 2 && x <= left.maxX) cheek = true;
        }),
      );
      expect(cheek, `${name}: pumpkin cheek under the left eye`).toBe(true);
    }
  });

  it('reaches outside the body columns only with the hand nub of wave and the candle animations', () => {
    const { left, right } = HD_GHOST_BODY_COLUMNS;
    const outside = (frame: Sprite): boolean => opaqueColumns(frame).some((x) => x < left || x > right);
    for (const anim of ANIMS) {
      framesOf(anim).forEach(([name, frame], i) => {
        const expected = WITH_HAND.has(anim) && !(anim === 'wave' && i === 0);
        expect(outside(frame), name).toBe(expected);
      });
    }
  });

  it('shows the hand nub (lit body colour held out beyond the body) only in wave, carry, lift and shield', () => {
    for (const anim of ANIMS) {
      framesOf(anim).forEach(([name, frame], i) => {
        const expected = WITH_HAND.has(anim) && !(anim === 'wave' && i === 0);
        expect(hasHandNub(frame), name).toBe(expected);
      });
    }
  });
});

describe('HD ghost candle frames (Candle Keeper)', () => {
  const CANDLE_ANIMS: readonly HdGhostCandleAnim[] = ['carry', 'lift', 'shield'];
  /** Flame colours: gold, the warm game tones and ember. */
  const FLAME = /[g4567e]/;

  it('has lift (a 2-3 frame one-shot from the carry rest) and shield (a 2-4 frame loop), both with the hand nub', () => {
    expect(HD_GHOST.lift.length).toBeGreaterThanOrEqual(2);
    expect(HD_GHOST.lift.length).toBeLessThanOrEqual(3);
    expect(HD_GHOST.shield.length).toBeGreaterThanOrEqual(2);
    expect(HD_GHOST.shield.length).toBeLessThanOrEqual(4);
    expect(HD_GHOST_ANIM_SPECS.lift.idle).toBe(false);
    expect(HD_GHOST_ANIM_SPECS.shield.idle).toBe(true);
    expect(HD_GHOST.lift[0]).toBe(HD_GHOST.carry[0]);
    for (const anim of ['lift', 'shield'] as const) {
      for (const [name, frame] of framesOf(anim)) expect(hasHandNub(frame), `${name}: hand nub`).toBe(true);
    }
  });

  it('draws no flame in carry, lift or shield: no flame colour, and pumpkin only on the cheek under the left eye', () => {
    for (const anim of CANDLE_ANIMS) {
      for (const [name, frame] of framesOf(anim)) {
        expect(frame.rows.join(''), name).not.toMatch(FLAME);
        const left = eyeBlocks(frame)[0] as Box;
        frame.rows.forEach((row, y) =>
          [...row].forEach((ch, x) => {
            if (ch !== PUMPKIN) return;
            const onCheek = y > left.maxY && y <= left.maxY + 3 && x >= left.minX - 2 && x <= left.maxX;
            expect(onCheek, `${name}: pumpkin at (${x}, ${y}) is not the cheek`).toBe(true);
          }),
        );
      }
    }
  });

  it('puts every WICK_ANCHOR on the wick inside its frame, right above the middle of the candle top', () => {
    expect(Object.keys(WICK_ANCHOR).sort()).toEqual([...CANDLE_ANIMS].sort());
    for (const anim of CANDLE_ANIMS) {
      expect(WICK_ANCHOR[anim], anim).toHaveLength(HD_GHOST[anim].length);
      framesOf(anim).forEach(([name, frame], i) => {
        const { x, y } = WICK_ANCHOR[anim][i] as { x: number; y: number };
        expect(Number.isInteger(x) && Number.isInteger(y), name).toBe(true);
        expect(x >= 0 && x < HD_GHOST_SIZE && y >= 0 && y < HD_GHOST_SIZE, `${name}: (${x}, ${y}) inside`).toBe(true);
        // The 1 px ink wick.
        expect(at(frame, x, y), `${name}: wick`).toBe(INK);
        // The candle's top outline, centred under the wick, then its cream wax.
        for (let dx = -2; dx <= 2; dx++) expect(at(frame, x + dx, y + 1), `${name}: candle top ${dx}`).toBe(INK);
        expect(at(frame, x - 1, y + 2), `${name}: wax`).toBe('c');
        expect(at(frame, x, y + 2), `${name}: wax`).toBe('c');
      });
    }
  });

  it('keeps idle, hopUp, hopAir, land, wave and happyLoop exactly as in the fixture copied before Candle Keeper', () => {
    const untouched = Object.keys(HD_GHOST_FRAMES_FIXTURE) as UntouchedHdGhostAnim[];
    expect(untouched.sort()).toEqual(['happyLoop', 'hopAir', 'hopUp', 'idle', 'land', 'wave']);
    for (const anim of untouched) {
      expect(HD_GHOST[anim].map((frame) => [...frame.rows]), anim).toEqual(HD_GHOST_FRAMES_FIXTURE[anim].map((rows) => [...rows]));
    }
  });
});

describe('HD ghost shadow', () => {
  const opaque = (s: Sprite): number => s.rows.join('').replace(/\./g, '').length;

  it('is ink only, rectangular, mirror-symmetric and odd-wide so its centre column sits under the anchor', () => {
    expect(HD_GHOST_SHADOWS.length).toBeGreaterThanOrEqual(2);
    for (const [i, shadow] of HD_GHOST_SHADOWS.entries()) {
      const w = shadow.rows[0]?.length ?? 0;
      expect(w % 2, `shadow ${i} width`).toBe(1);
      for (const row of shadow.rows) {
        expect(row.length, `shadow ${i}`).toBe(w);
        expect(/^[.k]+$/.test(row), `shadow ${i}: ${row}`).toBe(true);
        expect([...row].reverse().join(''), `shadow ${i} symmetric`).toBe(row);
        expect(row.includes('k'), `shadow ${i}: no empty row`).toBe(true);
      }
    }
  });

  it('is dithered (never a solid blob) and gets smaller from the rest size to the high size', () => {
    for (const [i, shadow] of HD_GHOST_SHADOWS.entries()) {
      const area = shadow.rows.length * (shadow.rows[0]?.length ?? 0);
      expect(opaque(shadow) / area, `shadow ${i} density`).toBeLessThan(0.6);
      const next = HD_GHOST_SHADOWS[i + 1];
      if (next === undefined) continue;
      expect(next.rows[0]!.length, `shadow ${i + 1} narrower`).toBeLessThan(shadow.rows[0]!.length);
      expect(next.rows.length, `shadow ${i + 1} not taller`).toBeLessThanOrEqual(shadow.rows.length);
    }
  });
});

describe('HD ghost in high contrast', () => {
  it('keeps every frame in normal mode and draws a whole light body in high contrast', () => {
    for (const anim of ANIMS) {
      for (const [name, frame] of framesOf(anim)) {
        expect(hdGhostSprite(frame, false), name).toBe(frame);
        const hc = hdGhostSprite(frame, true);
        expect(hc.rows, name).toHaveLength(frame.rows.length);
        hc.rows.forEach((row, y) => {
          const before = frame.rows[y]!;
          expect(row.length, name).toBe(before.length);
          [...row].forEach((ch, x) => {
            const was = before[x]!;
            // Shade tones become the body tone; outline, eyes, cheek, candle and transparency stay.
            expect(ch, `${name} ${x},${y}`).toBe('uip'.includes(was) ? 'm' : was);
          });
        });
      }
    }
  });
});

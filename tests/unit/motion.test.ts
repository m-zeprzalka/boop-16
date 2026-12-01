import { describe, expect, it } from 'vitest';
import {
  ANIMATIONS,
  GHOST_IDLE_ANIM,
  LAMP_GLOW_ANIM,
  LED_BREATHE_ANIM,
  MAX_FLASH_HZ,
  POINTER_BOB_ANIM,
  PROGRESS_METER_ANIM,
  TAP_HINT_ANIM,
  TILT_HINT_ANIM,
  TV_STATIC_ANIM,
  VOICE_HINT_ANIM,
  TV_WARM_UP_ANIM,
  FACE_HINT_ANIM,
  frameAt,
  withinFlashLimit,
  type AnimSpec,
} from '../../skeleton/src/console/art/motion';

/** Expected cycle of each declared animation: frame order and length of one loop. */
const CYCLES: ReadonlyArray<{ spec: AnimSpec; sequence: number[]; cycleMs: number }> = [
  { spec: GHOST_IDLE_ANIM, sequence: [0, 1], cycleMs: 2000 },
  { spec: POINTER_BOB_ANIM, sequence: [0, 1], cycleMs: 1000 },
  { spec: LAMP_GLOW_ANIM, sequence: [0, 1], cycleMs: 4000 },
  { spec: LED_BREATHE_ANIM, sequence: [0, 1, 2, 3], cycleMs: 4000 },
  { spec: TV_WARM_UP_ANIM, sequence: [0, 1, 2], cycleMs: 1000 },
  { spec: TV_STATIC_ANIM, sequence: [0, 1], cycleMs: 1000 },
  { spec: PROGRESS_METER_ANIM, sequence: [0, 1], cycleMs: 2000 },
  { spec: TAP_HINT_ANIM, sequence: [0, 1], cycleMs: 4000 / 3 },
  { spec: VOICE_HINT_ANIM, sequence: [0, 1, 2], cycleMs: 1500 },
  { spec: TILT_HINT_ANIM, sequence: [0, 1], cycleMs: 2000 },
  { spec: FACE_HINT_ANIM, sequence: [0, 1], cycleMs: 2000 },
];

/** Middle of frame step k, away from float-sensitive step boundaries. */
const midStep = (spec: AnimSpec, k: number): number => ((k + 0.5) * 1000) / spec.fps;

describe('motion tables', () => {
  it('lists every console animation once with 2-4 frames', () => {
    expect(ANIMATIONS).toHaveLength(CYCLES.length);
    expect(new Set(ANIMATIONS.map((s) => s.name)).size).toBe(ANIMATIONS.length);
    for (const { spec } of CYCLES) expect(ANIMATIONS).toContain(spec);
    for (const spec of ANIMATIONS) {
      expect(spec.frames).toBeGreaterThanOrEqual(2);
      expect(spec.frames).toBeLessThanOrEqual(4);
      expect(withinFlashLimit(spec)).toBe(true);
    }
  });

  it('bobs the ghost pointer at no more than 2 Hz', () => {
    expect(POINTER_BOB_ANIM.fps).toBeLessThanOrEqual(2);
  });

  it('marks only the TV warm-up as non-idle', () => {
    expect(ANIMATIONS.filter((s) => !s.idle)).toEqual([TV_WARM_UP_ANIM]);
  });

  it.each(CYCLES)('$spec.name plays its frames in order over one cycle and loops', (c) => {
    expect((c.spec.frames * 1000) / c.spec.fps).toBe(c.cycleMs);
    expect(c.sequence.map((_, k) => frameAt(c.spec, midStep(c.spec, k), false))).toEqual(
      c.sequence,
    );
    expect(frameAt(c.spec, c.cycleMs + midStep(c.spec, 0), false)).toBe(0);
    expect(frameAt(c.spec, 0, false)).toBe(0);
  });

  it.each(CYCLES.filter((c) => c.spec.idle))(
    '$spec.name collapses to frame 0 under reduced motion',
    (c) => {
      const frames = c.sequence.map((_, k) => frameAt(c.spec, midStep(c.spec, k), true));
      expect(frames).toEqual(c.sequence.map(() => 0));
    },
  );

  it('still plays the TV warm-up under reduced motion (it follows the insert, not idle)', () => {
    const frames = [0, 1, 2].map((k) => frameAt(TV_WARM_UP_ANIM, midStep(TV_WARM_UP_ANIM, k), true));
    expect(frames).toEqual([0, 1, 2]);
  });
});

describe('frameAt edge cases', () => {
  const spec: AnimSpec = { name: 'test', frames: 4, fps: 1, idle: false };

  it('returns frame 0 for a negative or non-finite time', () => {
    for (const t of [-1, -5000, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(frameAt(spec, t, false)).toBe(0);
    }
  });

  it('returns frame 0 for a non-positive or non-finite rate and for a single frame', () => {
    for (const fps of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(frameAt({ ...spec, fps }, 1500, false)).toBe(0);
    }
    expect(frameAt({ ...spec, frames: 1 }, 1500, false)).toBe(0);
  });

  it('caps a rate above the limit at 3 Hz', () => {
    const fast: AnimSpec = { ...spec, fps: 10 };
    expect(withinFlashLimit(fast)).toBe(false);
    // At 3 Hz each frame lasts 333 ms: 400 ms is frame 1, 700 ms is frame 2.
    expect(frameAt(fast, 400, false)).toBe(1);
    expect(frameAt(fast, 700, false)).toBe(2);
  });
});

describe('withinFlashLimit', () => {
  it('accepts rates from 0 up to the limit', () => {
    for (const fps of [0, 0.5, 1, MAX_FLASH_HZ]) {
      expect(withinFlashLimit({ name: 'x', frames: 2, fps, idle: true })).toBe(true);
    }
  });

  it('rejects a rate above the limit or a broken rate', () => {
    for (const fps of [MAX_FLASH_HZ + 0.01, 4, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(withinFlashLimit({ name: 'x', frames: 2, fps, idle: true })).toBe(false);
    }
  });

  it('accepts a single-frame spec at any rate, since it never changes', () => {
    expect(withinFlashLimit({ name: 'x', frames: 1, fps: 60, idle: true })).toBe(true);
  });
});

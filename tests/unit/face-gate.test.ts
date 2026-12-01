import { describe, expect, it } from 'vitest';
import {
  FACE_GATE_IDLE,
  FACE_GESTURE_TUNING,
  FACE_METER_ON_SHARE,
  FACE_SENSITIVITY_DEFAULT,
  FACE_SETTLE_MS,
  FACE_REST_MS,
  FACE_MAX_GAP_MS,
  FACE_MIN_FRAMES,
  clampFaceSensitivity,
  faceGateParams,
  faceMeterShare,
  gestureScore,
  isFaceGesture,
  stepFaceGate,
  type FaceGateParams,
  type FaceGateState,
} from '../../skeleton/src/adapters/face-gate';

// Feature: face-adapter, Requirement 1: a face gesture as an on/off signal (the pure gate).

const MOUTH = faceGateParams('mouth', FACE_SENSITIVITY_DEFAULT);

/** A calm face in view before time 0, long enough to settle and to be calm first (FACE_SETTLE_MS, FACE_REST_MS). */
const CALM_MS = Math.max(FACE_SETTLE_MS, FACE_REST_MS) + 100;
const CALM: ReadonlyArray<readonly [number, number | null]> = Array.from(
  { length: Math.ceil(CALM_MS / 50) + 1 },
  (_, i) => [-Math.ceil(CALM_MS / 50) * 50 - 50 + i * 50, 0] as const,
);

/** Runs frames (time, score or null) through the gate; returns every state. */
function run(frames: ReadonlyArray<readonly [number, number | null]>, params: FaceGateParams = MOUTH): FaceGateState[] {
  const states: FaceGateState[] = [];
  let state = FACE_GATE_IDLE;
  for (const [timestamp, score] of frames) {
    state = stepFaceGate(state, { timestamp, score }, params);
    states.push(state);
  }
  return states;
}

describe('face gate: thresholds', () => {
  it('the defaults suit children: a clearly open mouth counts, talking does not', () => {
    expect(MOUTH.on).toBeCloseTo(0.3, 5);
    expect(MOUTH.off).toBeCloseTo(0.18, 5);
    expect(MOUTH.holdMs).toBe(150);
    expect(MOUTH.releaseMs).toBe(100);
    const eyes = faceGateParams('eyes', FACE_SENSITIVITY_DEFAULT);
    expect(eyes.on).toBeLessThan(MOUTH.on);
    expect(eyes.holdMs).toBeGreaterThan(MOUTH.holdMs);
    expect(eyes.releaseMs).toBeGreaterThan(MOUTH.releaseMs);
  });

  it('a higher sensitivity is a smaller movement; the off line is always under the on line', () => {
    for (const gesture of ['mouth', 'eyes'] as const) {
      let last = Number.POSITIVE_INFINITY;
      for (let s = 0; s <= 100; s += 10) {
        const p = faceGateParams(gesture, s);
        expect(p.on).toBeLessThan(last);
        expect(p.off).toBeLessThan(p.on);
        expect(p.off).toBeGreaterThan(0);
        last = p.on;
      }
      expect(faceGateParams(gesture, 0).on).toBe(FACE_GESTURE_TUNING[gesture].hardOn);
      expect(faceGateParams(gesture, 100).on).toBeCloseTo(FACE_GESTURE_TUNING[gesture].easyOn, 10);
    }
  });

  it('clamps the sensitivity and falls back to the default', () => {
    expect(clampFaceSensitivity(-5)).toBe(0);
    expect(clampFaceSensitivity(140)).toBe(100);
    expect(clampFaceSensitivity(42.6)).toBe(43);
    expect(clampFaceSensitivity(Number.NaN)).toBe(FACE_SENSITIVITY_DEFAULT);
    expect(faceGateParams('mouth', Number.NaN)).toEqual(MOUTH);
    expect(isFaceGesture('mouth')).toBe(true);
    expect(isFaceGesture('eyes')).toBe(true);
    expect(isFaceGesture('nose')).toBe(false);
  });
});

describe('face gate: the gesture score', () => {
  const shapes = [
    { categoryName: 'jawOpen', score: 0.62 },
    { categoryName: 'eyeWideLeft', score: 0.2 },
    { categoryName: 'eyeWideRight', score: 0.4 },
    { categoryName: 'mouthSmileLeft', score: 0.9 },
  ];

  it('the mouth is jawOpen; the eyes are the mean of both eyes (a mirrored picture changes nothing)', () => {
    expect(gestureScore(shapes, 'mouth')).toBeCloseTo(0.62, 10);
    expect(gestureScore(shapes, 'eyes')).toBeCloseTo(0.3, 10);
    const mirrored = shapes.map((c) =>
      c.categoryName === 'eyeWideLeft' ? { ...c, categoryName: 'eyeWideRight' } : c.categoryName === 'eyeWideRight' ? { ...c, categoryName: 'eyeWideLeft' } : c,
    );
    expect(gestureScore(mirrored, 'eyes')).toBeCloseTo(0.3, 10);
  });

  it('is NaN when a blendshape is missing or not a number, and clamps to 0..1', () => {
    expect(gestureScore([], 'mouth')).toBeNaN();
    expect(gestureScore([{ categoryName: 'eyeWideLeft', score: 0.5 }], 'eyes')).toBeNaN();
    expect(gestureScore([{ categoryName: 'jawOpen', score: Number.NaN }], 'mouth')).toBeNaN();
    expect(gestureScore([{ categoryName: 'jawOpen', score: 1.7 }], 'mouth')).toBe(1);
    expect(gestureScore([{ categoryName: 'jawOpen', score: -0.2 }], 'mouth')).toBe(0);
  });
});

describe('face gate: frames', () => {
  it('turns on only after the gesture is held for the hold time, and reports that frame', () => {
    const states = run([...CALM, [0, 0], [50, 0.8], [100, 0.8], [150, 0.8], [200, 0.8], [250, 0.8]]);
    const firstOn = states.findIndex((s) => s.on);
    expect(firstOn).toBeGreaterThan(0);
    // The smoothed level crosses the on line at some frame; on comes holdMs after it.
    const crossed = states.findIndex((s) => s.level >= MOUTH.on);
    expect(states[firstOn]!.lastTimestamp - states[crossed]!.lastTimestamp).toBeGreaterThanOrEqual(MOUTH.holdMs);
  });

  it('a short natural movement (shorter than the hold) never turns it on', () => {
    const states = run([[0, 0], [40, 0.9], [80, 0.9], [120, 0], [160, 0], [200, 0], [240, 0]]);
    expect(states.some((s) => s.on)).toBe(false);
  });

  it('holds through a short dip under the off line, and goes off after the release time', () => {
    const held: Array<[number, number | null]> = [];
    for (let t = 0; t <= 1000; t += 40) held.push([t, 0.8]);
    const relaxed: Array<[number, number | null]> = [];
    for (let t = 1160; t <= 1600; t += 40) relaxed.push([t, 0]);
    const states = run([...CALM, ...held, [1040, 0.05], [1080, 0.8], [1120, 0.8], ...relaxed]);
    const k = CALM.length + held.length;
    expect(states[k - 1]!.on).toBe(true);
    // One frame low (40 ms < release 100 ms) changes nothing.
    expect(states[k]!.on).toBe(true);
    expect(states[k + 2]!.on).toBe(true);
    expect(states[states.length - 1]!.on).toBe(false);
  });

  it('keeps its state between the off and the on line (hysteresis)', () => {
    const between = (MOUTH.on + MOUTH.off) / 2;
    const off = run([[0, between], [500, between], [1000, between]]);
    expect(off.every((s) => !s.on)).toBe(true);
    const frames: Array<[number, number]> = [];
    for (let t = 0; t <= 600; t += 30) frames.push([t, 0.9]);
    for (let t = 630; t <= 2000; t += 30) frames.push([t, between]);
    const states = run([...CALM, ...frames]);
    expect(states[states.length - 1]!.on).toBe(true);
  });

  it('with no face it is never on, and nothing builds up', () => {
    const states = run([[0, null], [100, null], [200, null]]);
    expect(states.every((s) => !s.on && !s.face && Number.isNaN(s.level))).toBe(true);
    // A face back after a gap starts afresh: the hold counts again from its first frame.
    const back = run([...CALM, [0, 0.9], [100, 0.9], [120, null], [140, 0.9], [180, 0.9], [260, 0.9], [300, 0.9]]);
    expect(back[CALM.length + 2]!.aboveSince).toBeNull();
    // Back at 140 ms: on at the first frame at least the hold time later (300 ms).
    expect(back.findIndex((s) => s.on)).toBe(CALM.length + 6);
  });

  it('a face lost mid-hold turns the signal off after the release time', () => {
    const frames: Array<[number, number | null]> = [];
    for (let t = 0; t <= 600; t += 30) frames.push([t, 0.9]);
    frames.push([630, null], [660, null], [690, null], [720, null], [750, null]);
    const states = run([...CALM, ...frames]);
    const lost = CALM.length + frames.findIndex(([, s]) => s === null);
    expect(states[lost - 1]!.on).toBe(true);
    expect(states[lost]!.on).toBe(true);
    expect(states[lost]!.face).toBe(false);
    const off = states.findIndex((s, i) => i >= lost && !s.on);
    expect(states[off]!.lastTimestamp - 630).toBeGreaterThanOrEqual(MOUTH.releaseMs);
  });

  it('a time that goes backwards or is not a number counts as the last frame time', () => {
    const states = run([[100, 0], [50, 0.2], [Number.NaN, 0.2]]);
    expect(states.map((s) => s.lastTimestamp)).toEqual([100, 100, 100]);
    expect(stepFaceGate(FACE_GATE_IDLE, { timestamp: Number.NaN, score: 0.1 }, MOUTH).lastTimestamp).toBe(0);
  });

  it('a score that is not a number is no face', () => {
    expect(stepFaceGate(FACE_GATE_IDLE, { timestamp: 0, score: Number.NaN }, MOUTH).face).toBe(false);
  });
});

describe('face gate: the meter', () => {
  it('puts the on line at a fixed share of the bar and fills up to 1', () => {
    expect(faceMeterShare(MOUTH.on, MOUTH)).toBeCloseTo(FACE_METER_ON_SHARE, 10);
    expect(faceMeterShare(0, MOUTH)).toBe(0);
    expect(faceMeterShare(1, MOUTH)).toBe(1);
    expect(faceMeterShare(Number.NaN, MOUTH)).toBe(0);
    expect(faceMeterShare(0.5, { on: 0 })).toBe(0);
  });
});

describe('face gate: settling (the first readings jump)', () => {
  it('a face just found counts a gesture only after it has settled and been calm', () => {
    const frames: Array<[number, number]> = [];
    for (let t = 0; t <= FACE_REST_MS; t += 50) frames.push([t, 0.02]);
    for (let t = FACE_REST_MS + 50; t <= FACE_REST_MS + 1000; t += 50) frames.push([t, 0.9]);
    const states = run(frames);
    const firstOn = states.findIndex((s) => s.on);
    expect(firstOn).toBeGreaterThan(0);
    expect(states[firstOn]!.lastTimestamp).toBeGreaterThanOrEqual(Math.max(FACE_SETTLE_MS, FACE_REST_MS));
  });

  it('a jump in the first readings (a face just found) never counts', () => {
    // A just-found face reads "open" for 400 ms, then calm: no signal at all.
    const frames: Array<[number, number]> = [];
    for (let t = 0; t <= 400; t += 50) frames.push([t, 0.9]);
    for (let t = 450; t <= 2000; t += 50) frames.push([t, 0.02]);
    expect(run(frames).some((s) => s.on)).toBe(false);
  });

  it('a short miss keeps the face settled; a long one makes it settle again', () => {
    const short = run([...CALM, [0, null], [100, null], [150, 0.9], [200, 0.9], [250, 0.9], [300, 0.9], [350, 0.9]]);
    expect(short.some((s) => s.on)).toBe(true);
    const away = FACE_MAX_GAP_MS + 100;
    const long = run([...CALM, [away, 0.9], [away + 50, 0.9], [away + 100, 0.9], [away + 150, 0.9], [away + 200, 0.9]]);
    expect(long.some((s) => s.on)).toBe(false);
  });

  it('frames that stop for a while (a phone that froze) start the hold again: two far-apart frames are not a hold', () => {
    const frozen = run([...CALM, [0, 0.9], [1000, 0.9]]);
    expect(frozen.some((s) => s.on)).toBe(false);
    // Slow but steady frames (200 ms apart, under the gap) still count after the minimum frames.
    const slow = run([...CALM, [0, 0.9], [200, 0.9], [400, 0.9], [600, 0.9]]);
    const firstOn = slow.findIndex((s) => s.on);
    expect(firstOn).toBe(CALM.length + FACE_MIN_FRAMES - 1);
  });
});


describe('face gate: calm first (a phone camera setting its light)', () => {
  it('wild readings from the first frame never count; the first gesture after a calm moment does', () => {
    // The camera adjusting: the mouth reads wide open, shut, open... for 2.5 s, from the first frame.
    const frames: Array<[number, number]> = [];
    for (let t = 0; t < 2500; t += 40) frames.push([t, (t / 40) % 9 < 6 ? 0.95 : 0.05]);
    // Then calm for FACE_REST_MS, then a real gesture.
    for (let t = 2500; t < 2500 + FACE_REST_MS + 100; t += 40) frames.push([t, 0.03]);
    const calmEnd = frames[frames.length - 1]![0];
    for (let t = calmEnd + 40; t <= calmEnd + 800; t += 40) frames.push([t, 0.9]);
    const states = run(frames);
    const firstOn = states.findIndex((s) => s.on);
    expect(firstOn).toBeGreaterThan(0);
    expect(states[firstOn]!.lastTimestamp).toBeGreaterThan(calmEnd);
    expect(states.filter((s, i) => s.on && (i === 0 || !states[i - 1]!.on))).toHaveLength(1);
  });

  it('a camera that reads "open" until it settles never makes a move, however long it takes', () => {
    const frames: Array<[number, number]> = [];
    for (let t = 0; t <= 6000; t += 40) frames.push([t, 0.8]);
    expect(run(frames).some((s) => s.on)).toBe(false);
    expect(run(frames).every((s) => !s.armed)).toBe(true);
  });

  it('a mouth that rests a little open (between the off and the on line) still starts', () => {
    const rest = (MOUTH.on + MOUTH.off) / 2;
    const frames: Array<[number, number]> = [];
    for (let t = 0; t <= FACE_REST_MS + 200; t += 40) frames.push([t, rest]);
    const calmEnd = frames[frames.length - 1]![0];
    for (let t = calmEnd + 40; t <= calmEnd + 600; t += 40) frames.push([t, 0.9]);
    expect(run(frames).some((s) => s.on)).toBe(true);
  });

  it('a face that comes back after a while must be calm again; a short miss keeps it armed', () => {
    const away = FACE_MAX_GAP_MS + 100;
    const back = run([...CALM, [away, 0.9], [away + 50, 0.9], [away + 100, 0.9], [away + 150, 0.9], [away + 200, 0.9], [away + 250, 0.9]]);
    expect(back.some((s) => s.on)).toBe(false);
    expect(back[back.length - 1]!.armed).toBe(false);
    const short = run([...CALM, [0, null], [100, 0.9], [150, 0.9], [200, 0.9], [250, 0.9], [300, 0.9]]);
    expect(short.some((s) => s.on)).toBe(true);
  });
});

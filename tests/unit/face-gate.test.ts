import { describe, expect, it } from 'vitest';
import {
  FACE_GATE_IDLE,
  FACE_GESTURE_TUNING,
  FACE_METER_ON_SHARE,
  FACE_SENSITIVITY_DEFAULT,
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
    const states = run([[0, 0], [50, 0.8], [100, 0.8], [150, 0.8], [200, 0.8], [250, 0.8]]);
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
    const states = run([...held, [1040, 0.05], [1080, 0.8], [1120, 0.8], ...relaxed]);
    expect(states[held.length - 1]!.on).toBe(true);
    // One frame low (40 ms < release 100 ms) changes nothing.
    expect(states[held.length]!.on).toBe(true);
    expect(states[held.length + 2]!.on).toBe(true);
    expect(states[states.length - 1]!.on).toBe(false);
  });

  it('keeps its state between the off and the on line (hysteresis)', () => {
    const between = (MOUTH.on + MOUTH.off) / 2;
    const off = run([[0, between], [500, between], [1000, between]]);
    expect(off.every((s) => !s.on)).toBe(true);
    const frames: Array<[number, number]> = [];
    for (let t = 0; t <= 600; t += 30) frames.push([t, 0.9]);
    for (let t = 630; t <= 2000; t += 30) frames.push([t, between]);
    const states = run(frames);
    expect(states[states.length - 1]!.on).toBe(true);
  });

  it('with no face it is never on, and nothing builds up', () => {
    const states = run([[0, null], [100, null], [200, null]]);
    expect(states.every((s) => !s.on && !s.face && Number.isNaN(s.level))).toBe(true);
    // A face back after a gap starts afresh: the hold counts again from its first frame.
    const back = run([[0, 0.9], [100, 0.9], [120, null], [140, 0.9], [180, 0.9], [260, 0.9], [300, 0.9]]);
    expect(back[2]!.aboveSince).toBeNull();
    // Back at 140 ms: on at the first frame at least the hold time later (300 ms).
    expect(back.findIndex((s) => s.on)).toBe(6);
  });

  it('a face lost mid-hold turns the signal off after the release time', () => {
    const frames: Array<[number, number | null]> = [];
    for (let t = 0; t <= 600; t += 30) frames.push([t, 0.9]);
    frames.push([630, null], [660, null], [690, null], [720, null], [750, null]);
    const states = run(frames);
    const lost = frames.findIndex(([, s]) => s === null);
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

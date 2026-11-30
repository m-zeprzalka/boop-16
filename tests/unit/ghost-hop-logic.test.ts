import { describe, expect, it } from 'vitest';
import {
  BOING_MS,
  CELEBRATION_MS,
  GHOST_HOP_JINGLE,
  HAPPY_LOOP_MS,
  HOP_MS,
  IDLE_WAIT_MS,
  SCROLL_MS,
  STAR_PUFF_MS,
  WAVE_MS,
  boingTone,
  hopPath,
  logic,
  soundCues,
  type GhostHopState,
} from '../../apps/ghost-hop/logic';
import type { GameSettings } from '../../skeleton/src/cartridge';
import type { SignalEvent } from '../../skeleton/src/engine';
import * as api from '../../skeleton/src/index';
import { createFakeBeepRig } from '../helpers/fake-audio-context';

const settings = (over: Partial<GameSettings> = {}): GameSettings => ({
  repetitionTarget: 3,
  acceptanceDelayMs: 0,
  ignoreRepeatMs: 0,
  holdThresholdMs: 1000,
  language: 'en',
  stepReveal: 'none',
  ...over,
});
const press: SignalEvent = { type: 'press', timestamp: 0 };
const presses = (state: GhostHopState, n: number): GhostHopState =>
  logic.update(state, Array.from({ length: n }, () => press), 0);

describe('Ghost Hop logic', () => {
  it('names its timing constants and re-exports HOP_MS and hopPath from the public API', () => {
    expect([HOP_MS, IDLE_WAIT_MS, WAVE_MS, CELEBRATION_MS, SCROLL_MS, STAR_PUFF_MS, HAPPY_LOOP_MS]).toEqual([
      350, 10_000, 2_000, 3_000, 600, 600, 1_200,
    ]);
    expect(HOP_MS).toBe(api.HOP_MS);
    expect(hopPath).toBe(api.hopPath);
  });

  it('create starts on the Start_Stone with the clamped target, zero clocks, and the reveal fixed', () => {
    const state = logic.create(settings({ repetitionTarget: 5, stepReveal: 'letters', language: 'pl' }));
    expect(state).toEqual({
      gravestones: 5,
      position: 0,
      hopClockMs: 0,
      idleMs: 0,
      idleWaveActive: false,
      complete: false,
      celebrationMs: 0,
      readyForSummary: false,
      reveal: 'letters',
      language: 'pl',
    });
    expect(logic.progress(state)).toBe(0);
    expect(logic.isComplete(state)).toBe(false);
    expect(logic.isReadyForSummary!(state)).toBe(false);
  });

  it('a NaN target gives 1 gravestone and 250 gives 100', () => {
    expect(logic.create(settings({ repetitionTarget: Number.NaN })).gravestones).toBe(1);
    expect(logic.create(settings({ repetitionTarget: 250 })).gravestones).toBe(100);
    expect(logic.create(settings({ repetitionTarget: 0 })).gravestones).toBe(1);
    expect(logic.create(settings({ repetitionTarget: 2.6 })).gravestones).toBe(3);
  });

  it('one press hops once and resets the hop and idle clocks', () => {
    let state = logic.create(settings());
    state = logic.update(state, [], 500);
    expect(state.hopClockMs).toBe(500);
    expect(state.idleMs).toBe(500);
    state = logic.update(state, [press], 16);
    expect(state.position).toBe(1);
    expect(state.hopClockMs).toBe(0);
    expect(state.idleMs).toBe(0);
    expect(logic.progress(state)).toBeCloseTo(1 / 3);
  });

  it('release and hold do not move the ghost', () => {
    const state = logic.create(settings());
    const next = logic.update(state, [{ type: 'hold', timestamp: 1 }, { type: 'release', timestamp: 2 }], 0);
    expect(next.position).toBe(0);
  });

  it('the completing press sets complete, progress 1 and a celebration clock of 0', () => {
    let state = presses(logic.create(settings()), 2);
    state = logic.update(state, [], 400);
    state = logic.update(state, [press], 100);
    expect(state.position).toBe(3);
    expect(logic.isComplete(state)).toBe(true);
    expect(logic.progress(state)).toBe(1);
    expect(state.celebrationMs).toBe(0);
    expect(logic.isReadyForSummary!(state)).toBe(false);
    expect(state.idleWaveActive).toBe(false);
  });

  it('a press during the celebration sets ready without moving the ghost', () => {
    let state = presses(logic.create(settings({ stepReveal: 'numbers' })), 3);
    state = logic.update(state, [], 1000);
    state = logic.update(state, [press], 16);
    expect(state.position).toBe(3);
    expect(state.reveal).toBe('numbers');
    expect(logic.isReadyForSummary!(state)).toBe(true);
    expect(logic.isComplete(state)).toBe(true);
  });

  it('presses past the last stone in the completing update end the celebration at once', () => {
    const state = presses(logic.create(settings()), 5);
    expect(state.position).toBe(3);
    expect(logic.isReadyForSummary!(state)).toBe(true);
  });

  it('becomes ready after exactly CELEBRATION_MS of game time, and stays ready', () => {
    let state = presses(logic.create(settings()), 3);
    state = logic.update(state, [], CELEBRATION_MS - 1);
    expect(logic.isReadyForSummary!(state)).toBe(false);
    state = logic.update(state, [], 1);
    expect(logic.isReadyForSummary!(state)).toBe(true);
    state = logic.update(state, [], 5000);
    expect(logic.isReadyForSummary!(state)).toBe(true);
    expect(state.celebrationMs).toBe(CELEBRATION_MS);
  });

  it('counts zero, negative and non-finite elapsed times as 0', () => {
    const start = logic.update(logic.create(settings()), [], 250);
    for (const dt of [0, -1, -5000, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const next = logic.update(start, [], dt);
      expect(next.hopClockMs, String(dt)).toBe(250);
      expect(next.idleMs, String(dt)).toBe(250);
    }
    const complete = presses(logic.create(settings()), 3);
    expect(logic.update(complete, [], Number.POSITIVE_INFINITY).celebrationMs).toBe(0);
    expect(logic.isReadyForSummary!(logic.update(complete, [], Number.POSITIVE_INFINITY))).toBe(false);
  });

  it('waves after 10 s without a press, for 2 s, then again after the next 10 s', () => {
    let state = logic.create(settings());
    state = logic.update(state, [], IDLE_WAIT_MS - 1);
    expect(state.idleWaveActive).toBe(false);
    state = logic.update(state, [], 1);
    expect(state.idleWaveActive).toBe(true);
    state = logic.update(state, [], WAVE_MS);
    expect(state.idleWaveActive).toBe(false);
    state = logic.update(state, [], IDLE_WAIT_MS - WAVE_MS);
    expect(state.idleWaveActive).toBe(true);
    state = logic.update(state, [press], 16);
    expect(state.idleWaveActive).toBe(false);
  });

  it('soundCues gives a boing for a hop and one jingle when the celebration clock reaches HOP_MS', () => {
    const start = logic.create(settings({ repetitionTarget: 1 }));
    const done = logic.update(start, [press], 16);
    expect(soundCues(start, done)).toEqual({ boing: true, jingle: false });
    const early = logic.update(done, [], HOP_MS - 1);
    expect(soundCues(done, early)).toEqual({ boing: false, jingle: false });
    const landed = logic.update(early, [], 1);
    expect(soundCues(early, landed)).toEqual({ boing: false, jingle: true });
    expect(soundCues(landed, logic.update(landed, [], 100))).toEqual({ boing: false, jingle: false });
  });

  it('boingTone is a 100-160 ms triangle starting at 440 + 40 * (position mod 8) Hz with a pitch glide', () => {
    for (const [position, hz] of [[1, 480], [7, 720], [8, 440], [9, 480], [100, 600]] as const) {
      const tone = boingTone(position);
      expect(tone.frequency, String(position)).toBe(hz);
      expect(tone.type).toBe('triangle');
      expect(tone.durationMs).toBe(BOING_MS);
      expect(tone.durationMs).toBeGreaterThanOrEqual(100);
      expect(tone.durationMs).toBeLessThanOrEqual(160);
      expect(tone.endFrequency).toBeGreaterThan(0);
      expect(tone.endFrequency).not.toBe(tone.frequency);
    }
  });

  it('GHOST_HOP_JINGLE is at most 8 sine or triangle notes and 2,500 ms', () => {
    expect(GHOST_HOP_JINGLE.length).toBeGreaterThan(0);
    expect(GHOST_HOP_JINGLE.length).toBeLessThanOrEqual(8);
    const end = Math.max(...GHOST_HOP_JINGLE.map((n) => n.startMs + n.durationMs));
    expect(end).toBeLessThanOrEqual(2500);
    for (const note of GHOST_HOP_JINGLE) {
      expect(['sine', 'triangle']).toContain(note.type);
      expect(note.frequency).toBeGreaterThan(0);
      expect(note.startMs).toBeGreaterThanOrEqual(0);
    }
  });

  it('the jingle and the boing stay at a peak gain of 0.25 or less through the shared beep player', () => {
    const rig = createFakeBeepRig(1);
    rig.player.playPhrase(GHOST_HOP_JINGLE);
    rig.player.beep(boingTone(3));
    // Every note has a fundamental and a soft octave partial; their peaks together stay within 0.25.
    const peaks = rig.audio.gains.map((g) => g.gain.peak());
    expect(peaks.length).toBe(2 * GHOST_HOP_JINGLE.length + 1);
    for (let i = 0; i < GHOST_HOP_JINGLE.length; i++) {
      expect(peaks[2 * i]! + peaks[2 * i + 1]!).toBeLessThanOrEqual(0.25 + 1e-9);
    }
    expect(peaks[peaks.length - 1]).toBeLessThanOrEqual(0.25);
    // One interval for the whole jingle, one for the boing.
    expect(rig.intervals.length).toBe(2);
  });
});

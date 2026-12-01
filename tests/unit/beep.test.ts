import { describe, expect, it } from 'vitest';
import { CANDLE_KEEPER_JINGLE } from '../../apps/candle-keeper/logic';
import { GHOST_HOP_JINGLE } from '../../apps/ghost-hop/logic';
import { FINALE_JINGLE, PEAK_GAIN, type PhraseNote } from '../../skeleton/src/console/beep';
import { createFakeBeepRig, type FakeAudioContext } from '../helpers/fake-audio-context';

const PEAK = PEAK_GAIN;
const EPS = 1e-9;

function onlyOscillator(audio: FakeAudioContext) {
  expect(audio.oscillators).toHaveLength(1);
  return audio.oscillators[0]!;
}

describe('beep pitch glide', () => {
  it('schedules the start frequency, then ramps to the end frequency over the beep', () => {
    const rig = createFakeBeepRig(1, { currentTime: 2 });
    rig.player.beep({ frequency: 480, endFrequency: 720, durationMs: 120, type: 'triangle' });
    const osc = onlyOscillator(rig.audio);
    expect(osc.type).toBe('triangle');
    expect(osc.frequency.calls).toEqual([
      { kind: 'setValueAtTime', value: 480, time: 2 },
      { kind: 'exponentialRampToValueAtTime', value: 720, time: expect.closeTo(2.12, 9) },
    ]);
    expect(rig.intervals).toEqual([{ startMs: 0, durationMs: 120 }]);
  });

  it('does not glide without endFrequency', () => {
    const rig = createFakeBeepRig(1);
    rig.player.beep({ frequency: 480, durationMs: 120 });
    const osc = onlyOscillator(rig.audio);
    expect(osc.frequency.calls).toEqual([{ kind: 'value', value: 480 }]);
  });

  it('does not glide to a non-positive or non-finite end frequency', () => {
    for (const endFrequency of [0, -100, Number.NaN, Number.POSITIVE_INFINITY]) {
      const rig = createFakeBeepRig(1);
      rig.player.beep({ frequency: 480, endFrequency });
      const osc = onlyOscillator(rig.audio);
      expect(osc.frequency.calls.some((c) => c.kind === 'exponentialRampToValueAtTime')).toBe(false);
    }
  });
});

describe('plain beep', () => {
  it('a soft triangle 660 Hz, 80 ms, at the low peak gain, into the one limiter', () => {
    const rig = createFakeBeepRig(1, { currentTime: 1, nowMs: 500 });
    rig.player.beep();
    const osc = onlyOscillator(rig.audio);
    expect(osc.type).toBe('triangle');
    expect(osc.frequency.calls).toEqual([{ kind: 'value', value: 660 }]);
    expect(osc.startAt).toBe(1);
    expect(osc.stopAt).toBeCloseTo(1.09, 9);

    const [gain] = rig.audio.gains;
    const calls = gain!.gain.calls;
    expect(calls.map((c) => c.kind)).toEqual([
      'setValueAtTime',
      'linearRampToValueAtTime',
      'setValueAtTime',
      'linearRampToValueAtTime',
    ]);
    expect(calls.map((c) => c.value)).toEqual([0, PEAK, PEAK, 0]);
    expect(calls.at(-1)).toMatchObject({ time: expect.closeTo(1.08, 9) });

    const [limiter] = rig.audio.compressors;
    expect(rig.audio.compressors).toHaveLength(1);
    expect(limiter!.threshold.value).toBe(-12);
    expect(limiter!.ratio.value).toBe(20);
    expect(limiter!.connections).toEqual([rig.audio.destination]);
    expect(osc.connections).toEqual([gain]);
    expect(gain!.connections).toEqual([limiter]);
    expect(rig.intervals).toEqual([{ startMs: 500, durationMs: 80 }]);
  });

  it('is quiet by design: one voice peaks at 0.065 or less, leaving room for a child\'s voice', () => {
    expect(PEAK_GAIN).toBeLessThanOrEqual(0.065);
    expect(PEAK_GAIN).toBeGreaterThan(0);
  });

  it('scales the peak with the relative gain and plays nothing at gain 0', () => {
    const rig = createFakeBeepRig(1);
    rig.player.beep({ gain: 0.5 });
    expect(rig.audio.gains[0]!.gain.peak()).toBeCloseTo(PEAK * 0.5, 9);
    const silent = createFakeBeepRig(1);
    silent.player.beep({ gain: 0 });
    expect(silent.audio.oscillators).toHaveLength(0);
    expect(silent.intervals).toEqual([]);
  });

  it('scales the peak with the volume', () => {
    const rig = createFakeBeepRig(0.5);
    rig.player.beep({ type: 'triangle', durationMs: 90 });
    expect(rig.audio.gains[0]!.gain.peak()).toBeCloseTo(PEAK * 0.5, 9);
  });
});

describe('playPhrase', () => {
  const notes: PhraseNote[] = [
    { frequency: 523.25, startMs: 0, durationMs: 200 },
    { frequency: 659.26, startMs: 200, durationMs: 200, type: 'sine' },
    { frequency: 783.99, startMs: 400, durationMs: 500 },
  ];

  it('reports exactly one interval covering the whole phrase', () => {
    const rig = createFakeBeepRig(1, { nowMs: 1_000 });
    rig.player.playPhrase(notes);
    expect(rig.intervals).toEqual([{ startMs: 1_000, durationMs: 900 }]);
  });

  it('schedules every note on the audio clock, triangle by default', () => {
    const rig = createFakeBeepRig(1, { currentTime: 3 });
    rig.player.playPhrase(notes);
    const fundamentals = rig.audio.oscillators.filter((o) =>
      notes.some((n) => o.frequency.value === n.frequency),
    );
    expect(fundamentals.map((o) => o.startAt)).toEqual([3, 3.2, 3.4]);
    expect(fundamentals.map((o) => o.type)).toEqual(['triangle', 'sine', 'triangle']);
  });

  it('keeps each note peak gain at or below the peak gain, all through the one limiter', () => {
    const single = createFakeBeepRig(1);
    single.player.playPhrase([{ frequency: 880, startMs: 0, durationMs: 300 }]);
    const notePeak = single.audio.gains.reduce((sum, g) => sum + g.gain.peak(), 0);
    expect(notePeak).toBeLessThanOrEqual(PEAK + EPS);

    const rig = createFakeBeepRig(1);
    rig.player.playPhrase(FINALE_JINGLE);
    expect(rig.audio.compressors).toHaveLength(1);
    for (const gain of rig.audio.gains) {
      expect(gain.gain.peak()).toBeLessThanOrEqual(PEAK + EPS);
      expect(gain.connections).toEqual([rig.audio.compressors[0]]);
    }
  });

  it('schedules nothing and reports nothing at volume 0', () => {
    const rig = createFakeBeepRig(0);
    rig.player.playPhrase(FINALE_JINGLE);
    rig.player.beep({ frequency: 440, endFrequency: 520, durationMs: 120 });
    expect(rig.audio.oscillators).toHaveLength(0);
    expect(rig.intervals).toHaveLength(0);
    expect(rig.contextsCreated()).toBe(0);

    const later = createFakeBeepRig(1);
    later.player.setVolume(0);
    later.player.playPhrase(notes);
    expect(later.audio.oscillators).toHaveLength(0);
    expect(later.intervals).toHaveLength(0);
  });

  it('reports nothing for an empty or unplayable phrase', () => {
    const rig = createFakeBeepRig(1);
    rig.player.playPhrase([]);
    rig.player.playPhrase([{ frequency: Number.NaN, startMs: 0, durationMs: 100 }]);
    expect(rig.audio.oscillators).toHaveLength(0);
    expect(rig.intervals).toHaveLength(0);
  });

  it('never creates a second AudioContext', () => {
    const rig = createFakeBeepRig(1);
    rig.player.beep();
    rig.player.playPhrase(notes);
    rig.player.beep({ frequency: 440, endFrequency: 600 });
    rig.player.playPhrase(FINALE_JINGLE);
    expect(rig.contextsCreated()).toBe(1);
    expect(rig.audio.compressors).toHaveLength(1);
  });
});

describe('FINALE_JINGLE', () => {
  it('is a short gentle music-box phrase: <= 8 notes, 1.5-2.5 s, triangle or sine, in order', () => {
    expect(FINALE_JINGLE.length).toBeGreaterThan(0);
    expect(FINALE_JINGLE.length).toBeLessThanOrEqual(8);
    const end = Math.max(...FINALE_JINGLE.map((n) => n.startMs + n.durationMs));
    expect(end).toBeGreaterThanOrEqual(1_500);
    expect(end).toBeLessThanOrEqual(2_500);
    expect(FINALE_JINGLE[0]!.startMs).toBe(0);
    for (const [i, note] of FINALE_JINGLE.entries()) {
      expect(['triangle', 'sine']).toContain(note.type ?? 'triangle');
      expect(note.frequency).toBeGreaterThan(0);
      if (i > 0) {
        const prev = FINALE_JINGLE[i - 1]!;
        expect(note.startMs).toBeGreaterThanOrEqual(prev.startMs + prev.durationMs);
      }
    }
  });
});

describe('CANDLE_KEEPER_JINGLE', () => {
  // _Requirements: 13.7_
  it('is <= 8 triangle or sine notes and <= 2,500 ms, in order', () => {
    expect(CANDLE_KEEPER_JINGLE.length).toBeGreaterThan(0);
    expect(CANDLE_KEEPER_JINGLE.length).toBeLessThanOrEqual(8);
    const end = Math.max(...CANDLE_KEEPER_JINGLE.map((n) => n.startMs + n.durationMs));
    expect(end).toBeLessThanOrEqual(2_500);
    expect(CANDLE_KEEPER_JINGLE[0]!.startMs).toBe(0);
    for (const [i, note] of CANDLE_KEEPER_JINGLE.entries()) {
      expect(['triangle', 'sine']).toContain(note.type ?? 'triangle');
      expect(note.frequency).toBeGreaterThan(0);
      expect(note.durationMs).toBeGreaterThan(0);
      if (i > 0) {
        const prev = CANDLE_KEEPER_JINGLE[i - 1]!;
        expect(note.startMs).toBeGreaterThanOrEqual(prev.startMs + prev.durationMs);
      }
    }
  });

  it('keeps every note at the peak gain or less, through the one limiter, as one interval', () => {
    const rig = createFakeBeepRig(1, { nowMs: 0 });
    rig.player.playPhrase(CANDLE_KEEPER_JINGLE);
    // Each note is a fundamental plus a soft octave partial; together they stay within the peak.
    const peaks = rig.audio.gains.map((g) => g.gain.peak());
    expect(peaks).toHaveLength(2 * CANDLE_KEEPER_JINGLE.length);
    for (let i = 0; i < CANDLE_KEEPER_JINGLE.length; i++) {
      expect(peaks[2 * i]! + peaks[2 * i + 1]!).toBeLessThanOrEqual(PEAK + EPS);
    }
    expect(rig.audio.compressors).toHaveLength(1);
    for (const gain of rig.audio.gains) expect(gain.connections).toEqual([rig.audio.compressors[0]]);
    expect(rig.intervals).toHaveLength(1);
  });

  it('differs from GHOST_HOP_JINGLE', () => {
    const tune = (notes: readonly PhraseNote[]) =>
      notes.map((n) => [n.frequency, n.startMs, n.durationMs, n.type ?? 'triangle']);
    expect(tune(CANDLE_KEEPER_JINGLE)).not.toEqual(tune(GHOST_HOP_JINGLE));
    expect(CANDLE_KEEPER_JINGLE.map((n) => n.frequency)).not.toEqual(GHOST_HOP_JINGLE.map((n) => n.frequency));
  });
});

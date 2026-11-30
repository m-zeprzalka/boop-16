import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  BLOW_OFF_MS,
  BLOW_ON_MS,
  BlowDebounce,
  createBlowFilter,
  isBlowFrame,
  lowBandShare,
  periodicity,
} from '../../skeleton/src/adapters/blow-detector';
import { startSoundAdapter } from '../helpers/sound-fakes';

const RATE = 48000;
const N = 1024;

/** A tiny deterministic noise source (xorshift), so the tests never flake. */
function noise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 0xffffffff) * 2 - 1;
  };
}

/** Wind noise: white noise through a low-pass at about 250 Hz, as blowing on a microphone sounds. */
function blowFrame(seed = 7, amp = 0.4): Float32Array {
  const rnd = noise(seed);
  const a = Math.exp((-2 * Math.PI * 250) / RATE);
  const out = new Float32Array(N);
  let y = 0;
  for (let i = 0; i < 4 * N; i++) {
    y = (1 - a) * rnd() + a * y;
    if (i >= 3 * N) out[i - 3 * N] = y * amp * 8;
  }
  return out;
}

/** "sss": white noise with the low part taken out (a first difference). */
function hissFrame(seed = 3): Float32Array {
  const rnd = noise(seed);
  const out = new Float32Array(N);
  let prev = 0;
  for (let i = 0; i < N; i++) {
    const x = rnd();
    out[i] = (x - prev) * 0.3;
    prev = x;
  }
  return out;
}

/** A voice-like vowel: a 140 Hz fundamental with falling harmonics. */
function voiceFrame(f0 = 140): Float32Array {
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let v = 0;
    for (let h = 1; h <= 8; h++) v += Math.sin((2 * Math.PI * f0 * h * i) / RATE) / h;
    out[i] = 0.3 * v;
  }
  return out;
}

/** Humming "mmm": a low, pure tone. */
function humFrame(f = 120): Float32Array {
  return Float32Array.from({ length: N }, (_, i) => 0.4 * Math.sin((2 * Math.PI * f * i) / RATE));
}

describe('blow detector features', () => {
  it('blowing has most of its energy at low frequencies; hissing does not', () => {
    for (const seed of [1, 7, 42, 99, 1234]) expect(lowBandShare(blowFrame(seed), RATE)).toBeGreaterThan(0.5);
    expect(lowBandShare(hissFrame(), RATE)).toBeLessThan(0.2);
    expect(lowBandShare(new Float32Array(N), RATE)).toBe(0);
    expect(lowBandShare([], RATE)).toBe(0);
  });

  it('voice and humming are periodic; blowing is not', () => {
    expect(periodicity(voiceFrame(), RATE)).toBeGreaterThan(0.8);
    expect(periodicity(humFrame(), RATE)).toBeGreaterThan(0.8);
    expect(periodicity(blowFrame(), RATE)).toBeLessThan(0.5);
  });

  it('only blowing is a blow frame: not voice, humming, hissing or silence', () => {
    for (const seed of [1, 7, 42, 99, 1234]) expect(isBlowFrame(blowFrame(seed), RATE), `seed ${seed}`).toBe(true);
    expect(isBlowFrame(voiceFrame(), RATE)).toBe(false);
    expect(isBlowFrame(voiceFrame(220), RATE)).toBe(false);
    expect(isBlowFrame(humFrame(), RATE)).toBe(false);
    expect(isBlowFrame(hissFrame(), RATE)).toBe(false);
    expect(isBlowFrame(new Float32Array(N), RATE)).toBe(false);
  });

  it('never throws on odd input', () => {
    expect(() => isBlowFrame([Number.NaN, Infinity, -Infinity], Number.NaN)).not.toThrow();
  });
});

describe('BlowDebounce', () => {
  it(`turns on after ${BLOW_ON_MS} ms of blowing and off after ${BLOW_OFF_MS} ms without`, () => {
    const d = new BlowDebounce();
    expect(d.update(true, 0)).toBe(false);
    expect(d.update(true, BLOW_ON_MS - 20)).toBe(false);
    expect(d.update(true, BLOW_ON_MS)).toBe(true);
    expect(d.update(false, BLOW_ON_MS + 20)).toBe(true);
    expect(d.update(false, BLOW_ON_MS + BLOW_OFF_MS)).toBe(false);
  });

  it('a short puff never turns it on', () => {
    const d = new BlowDebounce();
    for (let t = 0; t < BLOW_ON_MS - 20; t += 20) d.update(true, t);
    expect(d.update(false, BLOW_ON_MS)).toBe(false);
    expect(d.update(true, BLOW_ON_MS + 20)).toBe(false);
  });

  it('property: frames that are never blow-like never turn it on', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 500 }), { maxLength: 60 }), (steps) => {
        const d = new BlowDebounce();
        let t = 0;
        for (const dt of steps) {
          t += dt;
          expect(d.update(false, t)).toBe(false);
        }
      }),
    );
  });
});

describe('the blow source in the sound adapter', () => {
  it('silence never gives a signal, a long blow gives one on and one off, the voice gives nothing', async () => {
    const { clock, mic, raw } = await startSoundAdapter({
      initialGate: { gate: 0.05, hysteresisMargin: 0.02 },
      frameFilter: createBlowFilter(),
    });
    const play = (frame: Float32Array, frames: number): void => {
      for (let i = 0; i < frames; i++) {
        mic.frame = frame;
        clock.tick();
      }
    };
    play(new Float32Array(N), 30);
    play(voiceFrame(), 30);
    play(humFrame(), 30);
    expect(raw.filter((r) => r.on)).toEqual([]);
    play(blowFrame(5), 30);
    play(new Float32Array(N), 30);
    expect(raw.map((r) => r.on)).toEqual([true, false]);
  });
});

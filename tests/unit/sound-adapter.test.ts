import { describe, expect, it } from 'vitest';
import {
  CALIBRATION_SILENCE_MS,
  CALIBRATION_SOUND_MS,
  SAMPLE_INTERVAL_MS,
  SoundAdapter,
  DEFAULT_GATE_SETTINGS,
  SOUND_RELEASE_MS,
  classifyMicrophoneError,
  type CalibrationProgress,
} from '../../skeleton/src/adapters/sound-adapter';
import { FakeClock, FakeMic, startSoundAdapter } from '../helpers/sound-fakes';

describe('SoundAdapter', () => {
  it('requests the microphone with echo cancellation on, noise suppression and auto gain off', async () => {
    const { mic } = await startSoundAdapter();
    expect(mic.constraints).toEqual({
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
    });
  });

  it('reports permission-denied and raw off when access is denied', async () => {
    const clock = new FakeClock();
    const mic = new FakeMic();
    const errors: string[] = [];
    const raw: boolean[] = [];
    const adapter = new SoundAdapter(
      mic.options(clock, { onError: (e) => errors.push(e.kind) }, { name: 'NotAllowedError' }),
    );
    await adapter.start((_t, on) => raw.push(on));
    expect(errors).toEqual(['permission-denied']);
    expect(raw).toEqual([false]);
    expect(clock.active).toBe(false);
  });

  it('reports unavailable when there is no media API or getUserMedia fails otherwise', async () => {
    for (const failure of ['no-media', { name: 'NotFoundError' }] as const) {
      const clock = new FakeClock();
      const mic = new FakeMic();
      const errors: string[] = [];
      const raw: boolean[] = [];
      const adapter = new SoundAdapter(
        mic.options(clock, { onError: (e) => errors.push(e.kind) }, failure),
      );
      await adapter.start((_t, on) => raw.push(on));
      expect(errors).toEqual(['unavailable']);
      expect(raw).toEqual([false]);
    }
  });

  it('samples at 30 Hz or faster', async () => {
    const { clock } = await startSoundAdapter();
    expect(clock.intervalMs).toBe(SAMPLE_INTERVAL_MS);
    expect(1000 / clock.intervalMs).toBeGreaterThanOrEqual(30);
  });

  it('turns raw on at the gate and off at gate minus margin', async () => {
    const { clock, mic, raw } = await startSoundAdapter({
      initialGate: { gate: 0.5, hysteresisMargin: 0.2 },
      releaseMs: 0,
    });
    mic.level = 0.6;
    clock.tick();
    mic.level = 0.4; // between 0.3 and 0.5: stays on
    clock.tick();
    mic.level = 0.25;
    clock.tick();
    expect(raw).toEqual([
      { timestamp: 20, on: true },
      { timestamp: 60, on: false },
    ]);
  });

  it('calibrates a silence phase then a sound phase and reports progress', async () => {
    const { adapter, clock, mic } = await startSoundAdapter();
    const progress: CalibrationProgress[] = [];
    mic.level = 0.01;
    const done = adapter.calibrate((p) => progress.push(p));

    while (clock.time < CALIBRATION_SILENCE_MS) clock.tick();
    mic.level = 0.8;
    while (clock.time < CALIBRATION_SILENCE_MS + CALIBRATION_SOUND_MS) clock.tick();

    const result = await done;
    expect(result.ok).toBe(true);
    const phases = progress.map((p) => p.phase);
    expect(phases[0]).toBe('silence');
    expect(phases[phases.length - 1]).toBe('sound');
    expect(phases.indexOf('sound')).toBeGreaterThan(0);
    expect(progress[0]?.level).toBeCloseTo(0.01, 5);
    expect(progress[progress.length - 1]?.level).toBeCloseTo(0.8, 5);
    if (result.ok) {
      expect(result.gate).toBeCloseTo(0.405, 2);
      expect(adapter.getGateSettings().gate).toBeCloseTo(result.gate, 5);
    }
  });

  it('keeps the previous gate when calibration fails', async () => {
    const initialGate = { gate: 0.3, hysteresisMargin: 0.1 };
    const { adapter, clock, mic } = await startSoundAdapter({ initialGate });
    mic.level = 0.05;
    const done = adapter.calibrate();
    while (clock.time < CALIBRATION_SILENCE_MS + CALIBRATION_SOUND_MS + SAMPLE_INTERVAL_MS) {
      clock.tick();
    }
    const result = await done;
    expect(result.ok).toBe(false);
    expect(adapter.getGateSettings()).toEqual(initialGate);
  });

  it('stop releases every track, closes the context, clears the timer and reports off', async () => {
    const { adapter, clock, mic, raw } = await startSoundAdapter({
      initialGate: { gate: 0.5, hysteresisMargin: 0.1 },
    });
    mic.level = 0.9;
    clock.tick();
    expect(raw).toEqual([{ timestamp: 20, on: true }]);
    adapter.stop();
    expect(mic.tracksStopped).toBe(1);
    expect(mic.contextClosed).toBe(1);
    expect(clock.active).toBe(false);
    clock.tick();
    expect(raw).toHaveLength(1);
  });

  it('stop before getUserMedia resolves still releases the stream', async () => {
    const clock = new FakeClock();
    const mic = new FakeMic();
    const adapter = new SoundAdapter(mic.options(clock));
    const started = adapter.start(() => undefined);
    adapter.stop();
    await started;
    expect(mic.tracksStopped).toBe(1);
    expect(clock.active).toBe(false);
  });
});

describe('SoundAdapter release hangover', () => {
  it(`keeps a held sound on through dips shorter than ${SOUND_RELEASE_MS} ms, and turns off after a longer one`, async () => {
    const { clock, mic, raw } = await startSoundAdapter({ initialGate: { gate: 0.5, hysteresisMargin: 0.2 } });
    mic.level = 0.6;
    clock.tick(); // on at 20
    mic.level = 0.1; // a dip between syllables: 100 ms below the gate
    for (let i = 0; i < 5; i++) clock.tick();
    mic.level = 0.6;
    clock.tick();
    expect(raw).toEqual([{ timestamp: 20, on: true }]);
    mic.level = 0.1; // the real end of the sound
    for (let i = 0; i < 7; i++) clock.tick();
    expect(raw.map((r) => r.on)).toEqual([true, false]);
    // Off once the level has stayed low for the hangover: 120 ms after it first dropped.
    expect(raw[1]!.timestamp - 160).toBe(SOUND_RELEASE_MS);
  });

  it('the default gate lets a quiet voice through, a little over the hum of a quiet room', () => {
    expect(DEFAULT_GATE_SETTINGS).toEqual({ gate: 0.045, hysteresisMargin: 0.016 });
    expect(DEFAULT_GATE_SETTINGS.hysteresisMargin).toBeLessThan(DEFAULT_GATE_SETTINGS.gate);
  });
});

describe('SoundAdapter microphone errors', () => {
  it('sorts browser errors by what the therapist can do', () => {
    expect(classifyMicrophoneError({ name: 'NotAllowedError' })).toEqual({ kind: 'permission-denied', reason: 'denied', name: 'NotAllowedError' });
    expect(classifyMicrophoneError({ name: 'NotReadableError' }).reason).toBe('busy');
    expect(classifyMicrophoneError({ name: 'NotFoundError' }).reason).toBe('no-device');
    expect(classifyMicrophoneError({ name: 'OverconstrainedError' }).reason).toBe('no-device');
    expect(classifyMicrophoneError(new TypeError('x')).reason).toBe('other');
    expect(classifyMicrophoneError(null)).toEqual({ kind: 'unavailable', reason: 'other' });
  });

  it('reports no-api when the browser has no microphone API (an in-app browser, or no HTTPS)', async () => {
    const clock = new FakeClock();
    const mic = new FakeMic();
    const errors: Array<{ kind: string; reason?: string }> = [];
    const adapter = new SoundAdapter(mic.options(clock, { onError: (e) => errors.push(e) }, 'no-media'));
    await adapter.start(() => undefined);
    expect(errors).toEqual([{ kind: 'unavailable', reason: 'no-api' }]);
  });

  it('asks once more for the plain microphone when the processing constraints are refused', async () => {
    const clock = new FakeClock();
    const mic = new FakeMic();
    mic.failFirst = [{ name: 'OverconstrainedError' }];
    const errors: unknown[] = [];
    const adapter = new SoundAdapter(mic.options(clock, { onError: (e) => errors.push(e) }));
    await adapter.start(() => undefined);
    expect(mic.requests).toEqual([
      { audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } },
      { audio: true },
    ]);
    expect(errors).toEqual([]);
    expect(clock.active).toBe(true);
  });

  it('never asks twice after access was denied', async () => {
    const clock = new FakeClock();
    const mic = new FakeMic();
    const errors: Array<{ reason?: string; name?: string }> = [];
    const adapter = new SoundAdapter(mic.options(clock, { onError: (e) => errors.push(e) }, { name: 'NotAllowedError' }));
    await adapter.start(() => undefined);
    expect(mic.requests).toHaveLength(1);
    expect(errors).toEqual([{ kind: 'permission-denied', reason: 'denied', name: 'NotAllowedError' }]);
  });

  it('builds the audio graph again at the track sample rate when the first try fails', async () => {
    const clock = new FakeClock();
    const mic = new FakeMic();
    const asked: Array<number | undefined> = [];
    (mic.stream as { getTracks: () => unknown[] }).getTracks = () => [{ stop: () => undefined, getSettings: () => ({ sampleRate: 44100 }) }];
    const errors: unknown[] = [];
    const adapter = new SoundAdapter(
      mic.options(clock, {
        onError: (e) => errors.push(e),
        audioContextFactory: (options) => {
          asked.push(options?.sampleRate);
          if (options?.sampleRate === undefined) {
            return { ...mic.context, createMediaStreamSource: () => { throw new Error('NotSupportedError'); } };
          }
          return mic.context;
        },
      }),
    );
    await adapter.start(() => undefined);
    expect(asked).toEqual([undefined, 44100]);
    expect(errors).toEqual([]);
  });
});

describe('microphone error messages', () => {
  it('gives every reason its own message key, with a plain fallback', async () => {
    const { soundErrorKey } = await import('../../skeleton/src/console/calibration-wizard');
    const { t } = await import('../../skeleton/src/i18n/i18n');
    const keys = (['denied', 'no-api', 'busy', 'no-device', 'audio', 'other', undefined] as const).map(soundErrorKey);
    expect(keys).toEqual([
      'sound.error.denied',
      'sound.error.browser',
      'sound.error.busy',
      'sound.error.noDevice',
      'sound.error',
      'sound.error',
      'sound.error',
    ]);
    for (const key of keys) {
      expect(t(key, 'en')).not.toBe(key);
      expect(t(key, 'pl')).not.toBe(key);
    }
  });
});

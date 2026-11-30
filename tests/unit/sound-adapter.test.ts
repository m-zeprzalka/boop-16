import { describe, expect, it } from 'vitest';
import {
  CALIBRATION_SILENCE_MS,
  CALIBRATION_SOUND_MS,
  SAMPLE_INTERVAL_MS,
  SoundAdapter,
  type CalibrationProgress,
} from '../../skeleton/src/adapters/sound-adapter';
import { FakeClock, FakeMic, startSoundAdapter } from '../helpers/sound-fakes';

describe('SoundAdapter', () => {
  it('requests the microphone with echo cancellation, noise suppression and auto gain all false', async () => {
    const { mic } = await startSoundAdapter();
    expect(mic.constraints).toEqual({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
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

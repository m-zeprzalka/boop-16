import { describe, expect, it } from 'vitest';
import { FaceAdapter, FACE_MAX_DETECT_FAILURES, modelError, FACE_ERROR_MESSAGE_MAX } from '../../skeleton/src/adapters/face-adapter';
import { GPU_FAILURES_BEFORE_CPU, withCpuFallback, type ClosableDetector } from '../../skeleton/src/adapters/face-fallback';
import { FACE_CPU_STORAGE_KEY, readFaceCpu, writeFaceCpu } from '../../skeleton/src/settings/settings-store';
import type { FaceCategory } from '../../skeleton/src/adapters/face-gate';

const OPEN: readonly FaceCategory[] = [{ categoryName: 'jawOpen', score: 0.9 }];
const CLOSED: readonly FaceCategory[] = [{ categoryName: 'jawOpen', score: 0.02 }];

class Scripted implements ClosableDetector {
  throws = false;
  calls = 0;
  closed = 0;
  /** `calmCalls`: the first calls read a closed mouth (a calm face first), then an open one. */
  constructor(
    readonly label: string,
    private readonly calmCalls = 0,
  ) {}
  detect(): readonly FaceCategory[] | null | undefined {
    this.calls += 1;
    if (this.throws) throw Object.assign(new Error(`${this.label} lost`), { name: 'GpuError' });
    return this.calls <= this.calmCalls ? CLOSED : OPEN;
  }
  close(): void {
    this.closed += 1;
  }
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('withCpuFallback', () => {
  it('passes readings through while the GPU works', () => {
    const gpu = new Scripted('gpu');
    let made = 0;
    const detector = withCpuFallback(gpu, { delegate: 'GPU', makeCpu: async () => (made++, new Scripted('cpu')) });
    for (let i = 0; i < 5; i++) expect(detector.detect(null, i)).toBe(OPEN);
    expect(made).toBe(0);
  });

  it('a few GPU failures in a row move the model to the CPU once, skipping frames meanwhile', async () => {
    const gpu = new Scripted('gpu');
    const cpu = new Scripted('cpu');
    let made = 0;
    const moves: unknown[] = [];
    let ready = 0;
    const detector = withCpuFallback(gpu, {
      delegate: 'GPU',
      makeCpu: async () => (made++, cpu),
      onMove: (error) => moves.push(error),
      onReady: () => void (ready += 1),
    });
    gpu.throws = true;
    for (let i = 1; i < GPU_FAILURES_BEFORE_CPU; i++) expect(() => detector.detect(null, i)).toThrow('gpu lost');
    expect(detector.detect(null, 10)).toBeUndefined();
    expect(made).toBe(1);
    expect(moves).toHaveLength(1);
    // While the CPU model is being made, no frame is read and nothing fails.
    expect(detector.detect(null, 11)).toBeUndefined();
    expect(ready).toBe(0);
    await flush();
    expect(ready).toBe(1);
    expect(detector.detect(null, 12)).toBe(OPEN);
    expect(cpu.calls).toBe(1);
    expect(gpu.closed).toBe(1);
    expect(made).toBe(1);
  });

  it('a GPU failure between good frames never moves the model', () => {
    const gpu = new Scripted('gpu');
    let made = 0;
    const detector = withCpuFallback(gpu, { delegate: 'GPU', makeCpu: async () => (made++, new Scripted('cpu')) });
    for (let round = 0; round < 10; round++) {
      gpu.throws = true;
      for (let i = 1; i < GPU_FAILURES_BEFORE_CPU; i++) expect(() => detector.detect(null, i)).toThrow();
      gpu.throws = false;
      expect(detector.detect(null, 0)).toBe(OPEN);
    }
    expect(made).toBe(0);
  });

  it('a CPU that cannot be made, or that fails, is a failure the face adapter sees', async () => {
    const gpu = new Scripted('gpu');
    gpu.throws = true;
    const detector = withCpuFallback(gpu, {
      delegate: 'GPU',
      makeCpu: () => Promise.reject(Object.assign(new Error('no memory'), { name: 'RuntimeError' })),
    });
    for (let i = 1; i < GPU_FAILURES_BEFORE_CPU; i++) expect(() => detector.detect(null, i)).toThrow();
    expect(detector.detect(null, 5)).toBeUndefined();
    await flush();
    expect(() => detector.detect(null, 6)).toThrow('no memory');

    const cpu = new Scripted('cpu');
    cpu.throws = true;
    const onCpu = withCpuFallback(cpu, { delegate: 'CPU', makeCpu: async () => new Scripted('other') });
    for (let i = 0; i < 10; i++) expect(() => onCpu.detect(null, i)).toThrow('cpu lost');
  });

  it('with the face adapter: a GPU that fails on the frames keeps the camera on and the face playing', async () => {
    const gpu = new Scripted('gpu');
    // A calm face first (FACE_REST_MS), then the mouth opens.
    const cpu = new Scripted('cpu', 25);
    const errors: unknown[] = [];
    const changes: Array<[number, boolean]> = [];
    let stopped = 0;
    let now = 0;
    let tick: (() => void) | null = null;
    const adapter = new FaceAdapter({
      openCamera: async () => ({ frame: {}, stop: () => void (stopped += 1) }),
      loadDetector: async () => withCpuFallback(gpu, { delegate: 'GPU', makeCpu: async () => cpu }),
      getGesture: () => 'mouth',
      getSensitivity: () => 50,
      onError: (error) => errors.push(error),
      now: () => now,
      scheduler: { request: (cb) => ((tick = cb), 1), cancel: () => undefined },
    });
    await adapter.start((timestamp, on) => changes.push([timestamp, on]));
    gpu.throws = true;
    // Far more GPU failures than the adapter's limit would allow without the fallback.
    for (let i = 0; i < FACE_MAX_DETECT_FAILURES * 2; i++) {
      now += 50;
      tick!();
      if (i === 5) await flush();
    }
    expect(errors).toEqual([]);
    expect(stopped).toBe(0);
    expect(cpu.calls).toBeGreaterThan(FACE_MAX_DETECT_FAILURES);
    expect(changes.some(([, on]) => on)).toBe(true);
    adapter.stop();
  });
});

describe('modelError', () => {
  it('keeps the name and the start of a message that says more than the name', () => {
    expect(modelError(Object.assign(new Error('WebGL context lost'), { name: 'GpuError' }))).toEqual({
      reason: 'model',
      name: 'GpuError',
      message: 'WebGL context lost',
    });
    expect(modelError(Object.assign(new Error('TypeError'), { name: 'TypeError' }))).toEqual({ reason: 'model', name: 'TypeError' });
    expect(modelError('Aborted(OOM)')).toEqual({ reason: 'model', message: 'Aborted(OOM)' });
    expect(modelError(null)).toEqual({ reason: 'model' });
    const long = modelError(new Error(`a\n  b ${'x'.repeat(500)}`));
    expect(long.message!.startsWith('a b x')).toBe(true);
    expect(long.message!.length).toBe(FACE_ERROR_MESSAGE_MAX);
  });
});

describe('the note that the face reader runs on the CPU on this device', () => {
  it('is kept in the given storage, and missing or broken storage reads as no note', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    expect(readFaceCpu(storage)).toBe(false);
    writeFaceCpu(storage);
    expect(map.get(FACE_CPU_STORAGE_KEY)).toBe('1');
    expect(readFaceCpu(storage)).toBe(true);
    const broken = {
      getItem: (): string | null => {
        throw new Error('denied');
      },
      setItem: (): void => {
        throw new Error('quota');
      },
    };
    expect(readFaceCpu(broken)).toBe(false);
    expect(() => writeFaceCpu(broken)).not.toThrow();
    expect(readFaceCpu(undefined)).toBe(false);
  });
});

/**
 * The face model on the graphics chip (GPU), with the processor (CPU) as the way out.
 *
 * On some phones the model starts on the GPU but then fails on the frames (a graphics driver
 * that cannot read the camera picture, a GPU that is reset to save memory). Without a way
 * out, the face adapter would count those failures and switch the child to tapping. Instead,
 * after a few failures in a row on the GPU this detector makes the same model on the CPU once
 * and goes on with it; frames are skipped while it is being made. Only a failure on the CPU,
 * or a CPU model that cannot be made, reaches the face adapter as a failure.
 *
 * Pure: the caller passes the GPU detector and a function that makes the CPU one.
 *
 * _Requirements: face-adapter 2.8_
 */
import type { FaceDetector } from './face-adapter';
import type { FaceCategory } from './face-gate';

/** Failures in a row on the GPU before the model moves to the CPU. */
export const GPU_FAILURES_BEFORE_CPU = 3;

/** A detector that can be closed (frees the model's memory). */
export interface ClosableDetector extends FaceDetector {
  close?(): void;
}

export interface CpuFallbackOptions {
  /** Where `first` runs. A detector already on the CPU has nowhere to go. */
  readonly delegate: 'GPU' | 'CPU';
  /** Makes the same model on the CPU (called at most once). */
  readonly makeCpu: () => Promise<ClosableDetector>;
  /** Told once when the model moves to the CPU, with the GPU's last error. */
  readonly onMove?: (error: unknown) => void;
  /** Told once when the CPU model is ready and frames are read again. */
  readonly onReady?: () => void;
}

/** Wraps `first` so that repeated GPU failures move the model to the CPU instead of stopping the face. */
export function withCpuFallback(first: ClosableDetector, options: CpuFallbackOptions): FaceDetector {
  let current: ClosableDetector = first;
  let onGpu = options.delegate === 'GPU';
  let failures = 0;
  let moving = false;
  let cpuFailure: { error: unknown } | null = null;
  return {
    detect(frame: unknown, timestamp: number): readonly FaceCategory[] | null | undefined {
      if (cpuFailure !== null) throw cpuFailure.error;
      // The CPU model is being made: no reading yet (like a frame that has not come).
      if (moving) return undefined;
      try {
        const result = current.detect(frame, timestamp);
        failures = 0;
        return result;
      } catch (error) {
        if (!onGpu) throw error;
        failures += 1;
        if (failures < GPU_FAILURES_BEFORE_CPU) throw error;
        onGpu = false;
        moving = true;
        options.onMove?.(error);
        const gpu = current;
        let made: Promise<ClosableDetector>;
        try {
          made = options.makeCpu();
        } catch (makeError) {
          made = Promise.reject(makeError);
        }
        made.then(
          (cpu) => {
            current = cpu;
            moving = false;
            options.onReady?.();
            try {
              gpu.close?.();
            } catch {
              // The GPU model is already gone with its context: nothing to free.
            }
          },
          (makeError: unknown) => {
            cpuFailure = { error: makeError ?? error };
            moving = false;
          },
        );
        return undefined;
      }
    },
  };
}

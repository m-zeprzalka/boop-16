/**
 * The face model (browser only, loaded lazily): MediaPipe Tasks Vision Face Landmarker
 * in VIDEO mode with blendshapes, run on the device.
 *
 * boot.ts imports this module with a dynamic `import()` only when a child plays with the
 * face, so the library, its WebAssembly runtime and the model are fetched only then, and
 * never by anyone who does not choose Face. They are served by this site itself, from
 * `<base>/face/` (`skeleton/face/vite-plugin.ts` copies them into the build): no CDN.
 * The service worker does not precache them; it keeps them after the first use, so the
 * face also works offline from then on.
 *
 * Frames go from the video element into the model in the page's memory and nowhere else.
 * This version of the library has no usage logging (a test checks it), so nothing is sent.
 *
 * A model that starts on the GPU but fails on the frames moves to the CPU (`face-fallback.ts`).
 *
 * _Requirements: face-adapter 2.3, 2.4, 2.5, 2.8, 5.1-5.3_
 */
import { FaceLandmarker, FilesetResolver, type FaceLandmarkerOptions } from '@mediapipe/tasks-vision';
import type { FaceDetector } from '../adapters/face-adapter';
import { withCpuFallback, type ClosableDetector } from '../adapters/face-fallback';
import type { FaceCategory } from '../adapters/face-gate';

/** The model file in the face folder (float16, from MediaPipe's model card; Apache-2.0). */
export const FACE_MODEL_FILE = 'face_landmarker.task';

let loading: Promise<FaceDetector> | null = null;

function options(dir: string, delegate: 'GPU' | 'CPU'): FaceLandmarkerOptions {
  return {
    baseOptions: { modelAssetPath: `${dir}/${FACE_MODEL_FILE}`, delegate },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: false,
  };
}

/** Reads the model on new camera frames only; the time given to the model grows across models and games. */
let lastTimestamp = 0;

function frameReader(landmarker: FaceLandmarker): ClosableDetector {
  let lastVideo: HTMLVideoElement | null = null;
  let lastVideoTime = -1;
  return {
    detect(frame: unknown, timestamp: number): readonly FaceCategory[] | null | undefined {
      const video = frame as HTMLVideoElement;
      if (video === null || typeof video !== 'object' || !(video.readyState >= 2) || !(video.videoWidth > 0)) return undefined;
      // Only a new camera frame is read.
      if (video === lastVideo && video.currentTime === lastVideoTime) return undefined;
      lastVideo = video;
      lastVideoTime = video.currentTime;
      // The model needs a strictly growing time, across games too (it is loaded once).
      const at = Math.max(lastTimestamp + 1, Math.round(Number.isFinite(timestamp) ? timestamp : 0));
      lastTimestamp = at;
      const result = landmarker.detectForVideo(video, at);
      const face = result.faceBlendshapes?.[0];
      if (result.faceLandmarks.length === 0 || face === undefined) return null;
      return face.categories;
    },
    close(): void {
      landmarker.close();
    },
  };
}

/** What the console wants to know while the model loads and runs. */
export interface FaceLoadHooks {
  /** The GPU failed on this device before (a note kept by the console): start on the CPU. */
  readonly preferCpu?: boolean;
  /** The GPU failed on the frames: the model is being made on the CPU (frames wait meanwhile). */
  readonly onMoveToCpu?: () => void;
  /** The CPU model is ready. */
  readonly onCpuReady?: () => void;
}

async function create(dir: string, hooks: FaceLoadHooks): Promise<FaceDetector> {
  const fileset = await FilesetResolver.forVisionTasks(dir);
  const onCpu = async (): Promise<ClosableDetector> =>
    frameReader(await FaceLandmarker.createFromOptions(fileset, options(dir, 'CPU')));
  if (hooks.preferCpu === true) return onCpu();
  let gpu: FaceLandmarker;
  try {
    gpu = await FaceLandmarker.createFromOptions(fileset, options(dir, 'GPU'));
  } catch (error) {
    // No usable WebGL here: the CPU runs the same model a little slower.
    console.warn('Face reader: the GPU did not start, using the CPU.', error);
    return onCpu();
  }
  // A GPU that starts but then fails on the frames (some phones) moves the model to the CPU.
  return withCpuFallback(frameReader(gpu), {
    delegate: 'GPU',
    makeCpu: onCpu,
    onMove: (error) => {
      console.warn('Face reader: the GPU failed on the frames, moving to the CPU.', error);
      hooks.onMoveToCpu?.();
    },
    ...(hooks.onCpuReady === undefined ? {} : { onReady: hooks.onCpuReady }),
  });
}

/**
 * The face model, loaded once and kept for the next game. `dir` is the folder with the
 * WebAssembly files and the model, without a trailing slash (`<base>face`). A failed load
 * is forgotten, so "Try the camera again" loads it again. The hooks of the call that loads it
 * are the ones used.
 */
export function loadFaceLandmarker(dir: string, hooks: FaceLoadHooks = {}): Promise<FaceDetector> {
  const clean = dir.replace(/\/+$/, '');
  if (loading === null) {
    loading = create(clean, hooks).catch((error: unknown) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

/**
 * The front camera for the face source (browser only; loaded with the console, small).
 *
 * `openFaceCamera` is called inside the click that chose Face, so the browser's
 * camera prompt comes from that gesture. It asks for a small picture of the
 * front camera, no sound, and plays it into a video element that is never shown
 * (the console draws its own small mirrored preview). Frames stay in the page:
 * nothing is stored or sent. `stop()` turns the camera off (its light goes out).
 *
 * `cameraMayExist` decides whether "How do you want to play?" offers Face: a
 * browser with the camera API, WebAssembly (the face model) and at least one
 * video input (before any permission the browser lists devices without names).
 *
 * _Requirements: face-adapter 2.1, 2.2, 3.1_
 */
import type { FaceCamera } from '../adapters/face-adapter';

/** The camera the face source asks for: the front camera, a small picture, no microphone. */
export const FACE_CAMERA_CONSTRAINTS: MediaStreamConstraints = Object.freeze({
  audio: false,
  video: Object.freeze({
    facingMode: 'user',
    width: { ideal: 640 },
    height: { ideal: 480 },
    frameRate: { ideal: 30, max: 30 },
  }),
}) as MediaStreamConstraints;

/** An open camera: the playing video element (its frames feed the face model and the preview). */
export interface FaceVideoCamera extends FaceCamera {
  readonly frame: HTMLVideoElement;
}

/** The camera API, or undefined (an in-app browser, or a page not served over HTTPS). */
function mediaDevices(): MediaDevices | undefined {
  const nav = (globalThis as { navigator?: Navigator }).navigator;
  const media = nav?.mediaDevices;
  return media !== undefined && typeof media.getUserMedia === 'function' ? media : undefined;
}

function noApiError(): Error {
  const error = new Error('This browser has no camera API here.');
  error.name = 'NotSupportedError';
  return error;
}

/**
 * Opens the front camera. Call from the click that chose Face. Rejects with the browser's
 * error (NotAllowedError, NotFoundError, ...) or a NotSupportedError when there is no camera API.
 */
export function openFaceCamera(): Promise<FaceVideoCamera> {
  const media = mediaDevices();
  if (media === undefined || typeof document === 'undefined') return Promise.reject(noApiError());
  // Asked at once: inside the user's click.
  const request = media.getUserMedia(FACE_CAMERA_CONSTRAINTS);
  return request.then(async (stream) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('aria-hidden', 'true');
    video.dataset['skFaceCamera'] = '';
    // In the page (some browsers decode a detached video slowly), but never seen or hit.
    video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1;';
    video.srcObject = stream;
    document.body.appendChild(video);
    const stop = (): void => {
      for (const track of stream.getTracks()) track.stop();
      video.srcObject = null;
      video.remove();
    };
    try {
      await video.play();
    } catch {
      // Autoplay of a muted inline video is allowed; if it still waits, frames come once it plays.
    }
    return { frame: video, stop };
  });
}

/**
 * True when the face can be offered: the camera API, WebAssembly, and a video input (or a
 * browser that does not list its devices). Never rejects.
 */
/**
 * From the browser's list of devices: true when it lists a camera, and also when it lists no
 * camera and no microphone at all: some browsers (Safari) list no devices before the person
 * allows one, so the camera is unknown and Face is offered (a missing camera then falls back to
 * tapping with its help). A list with a microphone but no camera means there is none.
 */
export function cameraListed(devices: ReadonlyArray<{ readonly kind: string }>): boolean {
  if (devices.some((device) => device.kind === 'videoinput')) return true;
  return !devices.some((device) => device.kind === 'audioinput');
}

export async function cameraMayExist(): Promise<boolean> {
  const media = mediaDevices();
  if (media === undefined || typeof WebAssembly !== 'object') return false;
  if (typeof media.enumerateDevices !== 'function') return true;
  try {
    return cameraListed(await media.enumerateDevices());
  } catch {
    return true;
  }
}

/** Calls `onChange` when a camera is plugged in or out. Returns an unsubscribe. */
export function watchCameras(onChange: () => void): () => void {
  const media = mediaDevices();
  if (media === undefined || typeof media.addEventListener !== 'function') return () => undefined;
  media.addEventListener('devicechange', onChange);
  return () => media.removeEventListener('devicechange', onChange);
}

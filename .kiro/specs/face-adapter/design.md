# Design Document: face adapter

## Overview

The face is one more adapter on the same engine. `FaceAdapter` implements the skeleton's `Adapter` interface (`start(onChange)`, `stop()`). Everything that decides on/off is the pure Face_Gate; the adapter only moves frames from the camera to the model to the gate, and the browser parts are injected.

```
front camera -> video element -> Face Landmarker (on the device) -> blendshapes -> Face_Gate -> on/off -> SignalEngine
```

## Face_Gate (`skeleton/src/adapters/face-gate.ts`, pure)

- `gestureScore(categories, gesture)`: `jawOpen`, or the mean of `eyeWideLeft` and `eyeWideRight` (the mean makes a mirrored picture change nothing); NaN when a score is missing.
- `faceGateParams(gesture, sensitivity)`: the on threshold moves linearly from `hardOn` (sensitivity 0) to `easyOn` (100): mouth 0.5 to 0.1, eyes 0.45 to 0.08; the off threshold is 0.6 of it; hold 150/200 ms, release 100/250 ms, smoothing time constant 60 ms.
- `stepFaceGate(state, { timestamp, score | null }, params)`: an exponential smoothing with `alpha = 1 - exp(-dt / smoothingMs)` (frames come at an uneven rate); `aboveSince` while off and at or over the on line, on once it has lasted `holdMs`; `belowSince` while on and under the off line (or with no face), off once it has lasted `releaseMs`. No face clears the smoothing and `aboveSince`, so nothing builds up. Time never goes backwards.
- `faceMeterShare(level, params)`: the preview's meter, with the on line at 60% of the bar.

Settling (Requirement 1.8, 1.9): the state also keeps `faceSince` (seen steadily since), `lastFaceAt` and `aboveFrames`. A face frame more than `FACE_MAX_GAP_MS` (500) after the last face frame is fresh: the smoothing, the hold and the settling start over. Before that, the start countdown (Requirement 1.10): `armed` is false until the face has stayed in view for `FACE_COUNTDOWN_MS` (3000); nothing builds up meanwhile, and `faceCountdownLeft` gives the preview the time left (the readings carry it as `countdownMs`; `face-preview.ts` draws the digit and the status `face.status.count1..3`). The signal turns on only when the face has settled (`FACE_SETTLE_MS`, 600) and the level has stayed over the on line for the hold time and `FACE_MIN_FRAMES` (3) frames.

## Face_Adapter (`skeleton/src/adapters/face-adapter.ts`)

- Options: `openCamera()`, `loadDetector()`, `getGesture()`, `getSensitivity()` (read every frame, so a panel change applies at once), a frame scheduler (requestAnimationFrame by default), a clock (`performance.now()`), `onStatus` (`starting`, `loading`, `searching`, `found`), `onReading` (for the preview), `onError`.
- `start` calls `openCamera()` and `loadDetector()` at once (the camera inside the user's click; the model downloads meanwhile), then reads at most one frame per 50 ms. A detector returns blendshapes, `null` (no face) or `undefined` (no new camera frame). 30 failures in a row are a `model` error.
- `stop` cancels the loop, stops the camera and reports a held signal off; `release` (the page hidden) reports off and starts the gate over.
- `classifyCameraError`: `denied`, `busy`, `no-device`, `no-api`, `other`; a model failure is `model`.

## Browser parts

- `skeleton/src/console/face-camera.ts`: `openFaceCamera()` (`facingMode: user`, ideal 640x480, no audio; a muted inline video kept in the page but never shown), `cameraMayExist()` (camera API, WebAssembly, a `videoinput`), `watchCameras()`.
- `skeleton/src/console/face-landmarker.ts`: the only importer of `@mediapipe/tasks-vision`, imported by boot with `import()`. `FilesetResolver.forVisionTasks('<base>face')` picks the SIMD or no-SIMD runtime; `FaceLandmarker.createFromOptions` in VIDEO mode, one face, blendshapes, GPU with a CPU fallback (when the GPU does not start, and, through `skeleton/src/adapters/face-fallback.ts`, when it starts but fails on three frames in a row: the same model is made once on the CPU and the game goes on; boot shows "Getting ready…" meanwhile and keeps the note `skeleton-key.face-cpu` through the settings store, so the next load starts on the CPU); loaded once and kept for the next game. It passes strictly growing timestamps and skips a frame the camera has not changed.
- Version: 0.10.35. The 1.x releases add a usage logger that posts to a Google endpoint; that would break "nothing leaves the device", so the version is pinned and a test checks the bundle has no logger.

## Serving and caching (`skeleton/face/`, `skeleton/pwa/`)

- `skeleton/face/vite-plugin.ts`: dev middleware for `<base>face/<name>` (the package's WebAssembly files and `skeleton/face/face_landmarker.task`); in the build the same files as unhashed assets, and the lazy chunk of the library under `face/` (`outputOptions.chunkFileNames`); the library is pre-bundled in dev, so the first Face game never reloads the page. The build stops if the model's SHA-256 is not the pinned one.
- `skeleton/pwa/service-worker.ts`: `RUNTIME_CACHED_DIRS = ['face/']`; those files are not in `PRECACHE` but in `RUNTIME`, answered from a runtime cache (`skeleton-key-runtime-<hash of those files>`) and stored there on their first good response (keyed without the query). `activate` deletes older runtime caches and never mistakes the runtime cache for an old build.

## Wiring

- Settings: `signalSource` gains `'face'`; `faceGesture` (`'mouth' | 'eyes'`, link `gesture=eyes`) and `faceSensitivity` (0-100, link `fsens=N`), written only when they differ from the default; the panel reducer accepts them; the stepper ladder is 0, 10, ... 100.
- `control-choice.ts`: `ControlEnvironment.camera`; `controlOptions` adds `'face'` last where there is a camera; `planControlChoice` puts four buttons in two rows of two.
- `boot.ts`: the press adapter stays on (the engine hears press OR face); `syncSource` starts the face in a game played with it and stops it everywhere else; a failure goes to `faceFailed` (notice `face.error.short`, the panel's camera help, the source back to tapping); the page hidden releases the signal; the scene gets the face feed only on real status changes and the readings once per detection.
- `console-scene.ts`: `setFaceView`, `pushFaceReading`; while a face game runs it asks `planFacePreview` for the preview's place and gives the instruction plaque what remains; the Face button's hint, accessible name and icon follow the gesture (`faceGesture` in the view settings).
- `art/face-preview-layout.ts` (pure), in the instruction region the layout already has, so the TV keeps its size: the compact strip under the TV (portrait screens, 4:3 tablets): the right end, as tall as the strip, the picture with an upright meter beside it and no status line; a compact column beside the TV (landscape phones): the picture over its meter at the bottom, no status line; the full column (desktops): the picture, the meter and the status line at the bottom; the room: its window, else the right end of the caption region. The caller's `fits(region, withStatus)` says whether the plaque still holds its sentence with its read-aloud key (and, with no status line in the preview, every status line as its sentence); the picture is the largest that leaves that. Where the preview has no status line, the plaque says "Move into the camera view" (or "Starting the camera…", "Getting ready…") instead of its sentence until a face is found, and the scene redraws on the preview's `onStatusChange`. `face-preview.ts` (Phaser) draws it: a canvas texture of the mirrored picture at one texel per art px, the meter (upright in the strip), the status.
- Panel: an Advanced "Face and camera" section (the gesture chips, the sensitivity stepper, a note on privacy), and a slot at the top of the settings for the camera error and its steps (`panel-face-view.ts`, `camera-help.ts`).

## Correctness Properties

1. One gesture made and relaxed is one on-period, and so one press (`tests/property/face-adapter.property.test.ts`, Property 1).
2. Face and press adapters give the same engine events for the same timeline (Property 2).
3. No face, never on; on only within the release time of a face (Property 3).
4. Every change is earned: the hold before on, the release before off (Property 4).
5. The preview never lies on the game, stays in its region and leaves the instruction sentence room (`tests/property/face-preview-layout.property.test.ts`, Property 5).

Unit tests: `tests/unit/face-gate.test.ts`, `tests/unit/face-adapter.test.ts`, `tests/unit/camera-help.test.ts`; the service worker's runtime cache in `tests/unit/pwa-service-worker.test.ts`; the model's hash, the pinned library without a sender and the lazy import in `tests/invariants/face-files.test.ts`; the settings codec, the reducer, the ways to play and the icons in their existing tests.

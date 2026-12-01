# Requirements Document: face adapter

## Introduction

A fourth signal source for the signal engine, for a child who can neither tap nor speak: a face gesture seen by the front camera. The child opens the mouth (or, as a therapist's choice, opens the eyes wide); the gesture held is the signal on, the face relaxed is off. A small face model runs on the device (MediaPipe Face Landmarker) and gives only a few numbers per frame; no picture is stored or sent. It works in every game, like every other source.

## Glossary

- **Face_Adapter**: `skeleton/src/adapters/face-adapter.ts`, a thin wrapper that turns camera frames into an on/off timeline through the Face_Gate.
- **Face_Gate**: `skeleton/src/adapters/face-gate.ts`, the pure rules from a gesture score to on/off.
- **Face_Model**: MediaPipe Tasks Vision Face Landmarker (float16), in VIDEO mode with blendshapes.
- **Gesture**: `mouth` (the `jawOpen` blendshape, the default) or `eyes` (the mean of `eyeWideLeft` and `eyeWideRight`).
- **Face_Sensitivity**: the therapist setting, 0 to 100, default 50; higher means a smaller movement counts.
- **Face_Preview**: the small mirrored camera picture, the gesture meter and the status line shown while a game runs with the face.

## Requirements

### Requirement 1: A face gesture as a signal

#### Acceptance Criteria

1. THE Face_Gate SHALL score a frame from the first face's blendshapes: `jawOpen` for the mouth, the mean of both `eyeWide` scores for the eyes; a missing score SHALL count as no face.
2. THE Face_Gate SHALL smooth the score over time, so the model's frame-to-frame jitter never toggles the signal.
3. WHEN the smoothed score has stayed at or over the on threshold for the Gesture's hold time (150 ms mouth, 200 ms eyes), THE signal SHALL turn on; a shorter natural movement SHALL never count.
4. WHEN the smoothed score has stayed under the off threshold (below the on threshold) for the release time (100 ms mouth, 250 ms eyes), THE signal SHALL turn off; between the two thresholds nothing SHALL change (hysteresis).
5. WITH no face found THE signal SHALL never turn on; a signal that was on SHALL go off once the face has been missing for the release time.
6. THE thresholds SHALL follow the Face_Sensitivity, with defaults that suit children (the mouth: on from 0.3, off under 0.18 at 50).
7. THE Face_Adapter SHALL carry no source identity: games see only press, release and hold.
8. THE signal SHALL turn on only once the face has been seen steadily for the settle time (600 ms): when a game starts, when the face comes back after more than 500 ms away, and after frames stopped coming for more than 500 ms (a phone that froze for a moment). The first readings of a face just found jump while the camera sets its light and the model finds the face; on a slow phone they made the ghost hop by itself.
9. THE hold SHALL need at least three frames over the on line besides the hold time, so two frames far apart are never a hold.
10. WHEN a game starts with the face (and when the page comes back), nothing SHALL count until the face has stayed in view for a countdown of 3 seconds: the Face_Preview SHALL show a big 3, 2, 1 on the dimmed camera picture and the status "Get ready… 3"; the countdown SHALL start again when the face is away for more than 500 ms before it is over. A real phone's readings jump wildly in the camera's first seconds, and the settle time alone (1.8) did not stop the first false hop.

### Requirement 2: Camera, model and fallback

#### Acceptance Criteria

1. THE camera SHALL be asked for only from the click that chose Face, and SHALL be on only during a game played with the face; it SHALL stop when the game ends.
2. THE front camera SHALL be asked for at a small size, with no microphone; frames SHALL stay in the page's memory and SHALL never be stored, recorded or sent.
3. THE Face_Model and its WebAssembly runtime SHALL be served by the site itself (no CDN) and SHALL load lazily, only when a child chooses Face.
4. THE service worker SHALL never precache the Face_Model's files; it SHALL keep them on first use, so the face works offline afterwards and no one else downloads them.
5. THE library SHALL contain no usage logging or other sender.
6. WHEN the camera or the Face_Model cannot start (no camera API, access denied, camera busy, no camera, the model), THE console SHALL show a short notice, play on with tapping, and show the reason and the steps to turn the camera on in the settings, with "Try the camera again", like the microphone's.
7. WHILE the source is the face, a tap or a key SHALL still count.
8. WHEN the Face_Model, started on the GPU, fails on three frames in a row, THE console SHALL make the same model on the CPU once and go on with it (frames are skipped while it is made); only a failure on the CPU SHALL stop the face. Some phones start the model on the GPU and then cannot read the camera picture with it. While the CPU model is made the instructions SHALL say "Getting ready…", and the console SHALL keep a note on the device (local storage, `skeleton-key.face-cpu`) so the next face game starts on the CPU at once.
9. THE short notice SHALL name what failed: the camera, or the face reading when the camera worked but the Face_Model did not; the settings SHALL show the error's name and the start of its message, so a parent can report it.

### Requirement 3: How do you want to play?, the preview and the settings

#### Acceptance Criteria

1. "How do you want to play?" SHALL offer a big **Face** button (a clear pixel face in a camera viewfinder) wherever the browser has the camera API, WebAssembly and a camera; four ways to play SHALL stand in two rows of two so every name stays whole.
2. WHILE a game runs with the face, THE Face_Preview SHALL show the mirrored camera picture and a meter of the gesture with its on line in the instruction region (the compact strip under the TV, a column beside it) or the room's window, next to the read-aloud key, never on the TV picture and without making the TV smaller; the instruction sentence and its read-aloud key SHALL still fit beside it. Where it has room it SHALL say "Face found" or "Move into the camera view"; in the compact hints the instruction plaque SHALL say "Move into the camera view" instead of its sentence until a face is found.
3. THE Face_Preview SHALL never flash: the status SHALL follow the face with a short delay and the lit look SHALL change at most three times a second.
4. THE Advanced settings SHALL offer the Face gesture (mouth open, eyes wide) and the Face_Sensitivity (a stepper), and both SHALL travel in the settings link (`gesture=eyes`, `fsens=N`), clamped and defaulted like every other setting.
5. ALL new strings SHALL exist in EN and PL and SHALL have pixel-font glyphs; high contrast and reduced motion SHALL apply.
6. THE game's instructions SHALL say what to do with the face ("Open your mouth to play!", or the eyes).

### Requirement 4: Correctness properties

1. FOR ALL gestures, sensitivities and sequences of gestures, one gesture made and relaxed SHALL give exactly one on-period, and so one press.
2. FOR ALL on/off timelines and filters, the face adapter and the press adapter SHALL give the same engine events.
3. FOR ALL frame sequences, with no face the signal SHALL never be on, and while on a face SHALL have been seen within the release time.
4. FOR ALL frame sequences, every off-to-on change SHALL follow the hold time over the on line, and every on-to-off change the release time.

### Requirement 5: Privacy and claims

1. README, the guide and the steering SHALL say that the face model runs on the device and nothing leaves it, and that there is no LLM and no cloud AI at runtime.
2. THE library and the model SHALL be listed in README with their licences (Apache-2.0).

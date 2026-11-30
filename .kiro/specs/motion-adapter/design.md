# Design Document: motion adapter

## Overview

`MotionAdapter` implements the skeleton's `Adapter` interface (`start(onChange)`, `stop()`). It listens to `devicemotion` on an injected target, smooths `accelerationIncludingGravity` with a low-pass step (`MOTION_SMOOTHING` 0.35), takes the first reading (or the next one after `setStartPosition()`) as the Start_Position, and computes the Tilt with `gravityAngleDeg(rest, now)` (the angle between the vectors, 0 to 180 degrees). `angleGate(wasOn, tilt, target)` gives the next state: on above the target, off below `target - MOTION_HYSTERESIS_DEG` (5), unchanged in between. Every change calls `onChange(timestamp, on)` with the event's `timeStamp`, the same clock as the press adapter.

The pure functions (`gravityAngleDeg`, `angleGate`, `clampMotionAngle`, `smoothGravity`, `requestMotionPermission`) are exported and tested alone. Nothing touches the DOM at module load.

## Wiring

- `ConsoleSettings.signalSource` is `'press' | 'sound' | 'motion'`; `motionAngle` (10..90, default 30) is a new setting, encoded as `angle=N`, written only when it differs from the default.
- `boot.ts`: in motion mode the press adapter keeps running and the engine gets `pressOn || motionOn`. `ensureMotionStarted()` calls `requestMotionPermission(DeviceMotionEvent)` (a no-op grant where no permission exists), then starts the adapter with `getTargetAngle: () => settings.motionAngle`, so a slider change applies at once. With no reading after 1.5 s the panel says the device has no motion sensor. On load in motion mode the adapter starts at once where no permission is needed, else on the first click or key.
- `panel-motion-view.ts` fills the new `motion` slot of the therapist panel: status line, "Enable motion", "Set start position", and a meter (the calibration view's `sk-meter` look) of the Tilt from 0 to 100 degrees with the target line and the dashed off line.
- The Test_Area's press pad keeps working in motion mode, and the motion signal feeds the Test_Area too.

## Correctness Properties

1. One pass over the target angle and back is one on-period (`tests/property/motion-adapter.property.test.ts`, Property 1).
2. Motion and press adapters give the same engine events for the same timeline (Property 2).

Unit tests: `tests/unit/motion-adapter.test.ts`. The settings codec round trip and the panel reducer cover the new source and angle (`tests/property/console-settings.property.test.ts`, `tests/unit/console-settings.test.ts`).

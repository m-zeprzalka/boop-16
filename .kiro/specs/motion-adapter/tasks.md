# Implementation Plan: motion adapter

- [x] 1. `skeleton/src/adapters/motion-adapter.ts`: angle math, hysteresis gate, smoothing, `MotionAdapter`, `requestMotionPermission`; exported through `skeleton/src/index.ts`
  - _Requirements: 1.1-1.6, 2.4_
- [x] 2. Settings: `motion` source and `motionAngle` in `console-settings.ts` (clamp, encode `angle=N`, decode), `settings-sync.ts` and `panel-reducer.ts`
  - _Requirements: 3.2_
- [x] 3. Panel: the third source radio, the target-angle slider, the `motion` slot and `panel-motion-view.ts`; EN and PL strings and a `°` glyph in the pixel font
  - _Requirements: 3.1, 3.3, 3.4_
- [x] 4. `boot.ts`: start, stop and switch the motion source; permission from a gesture; press OR motion into the engine; no-sensor detection; the Test_Area feed
  - _Requirements: 2.1, 2.2, 2.3, 3.5_
- [x] 5. Tests: `tests/unit/motion-adapter.test.ts`, `tests/property/motion-adapter.property.test.ts` (Properties 1 and 2), settings codec tests extended
  - _Requirements: 4.1, 4.2_
- [x] 6. Checkpoint: `npm run typecheck`, `npm test`, `npm run test:invariants`, `npm run build`

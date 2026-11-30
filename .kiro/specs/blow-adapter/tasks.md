# Implementation Plan: blow adapter

- [x] 1. `skeleton/src/adapters/blow-detector.ts`: `lowBandShare`, `periodicity`, `isBlowFrame`, `BlowDebounce`, `createBlowFilter`
  - _Requirements: 1.1, 1.2_
- [x] 2. `sound-adapter.ts`: the optional `frameFilter` and the context sample rate
  - _Requirements: 1.3_
- [x] 3. Settings and panel: `blow` source, `usesMicrophone`, the radio, the calibration wording, EN and PL strings
  - _Requirements: 2.1, 2.3_
- [x] 4. `boot.ts`: the filter for `blow`, the restart and level reset on a source change
  - _Requirements: 2.2_
- [x] 5. Tests: `tests/unit/blow-detector.test.ts` (features, debounce, the property, through the Sound_Adapter); settings arbitraries with `blow`
  - _Requirements: 3.1, 3.2, 3.3_
- [x] 6. Checkpoint: `npm run typecheck`, `npm test`, `npm run build`

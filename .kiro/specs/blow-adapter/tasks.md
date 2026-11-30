# Implementation Plan: blow adapter

> **Withdrawn (2026-11-30):** the source was removed from the settings, the panel, `boot.ts` and the manifests, because blowing hard can make a child dizzy; the detector and its tests stay as an unused module (see requirements.md).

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
- [x] 7. Withdrawn: `blow` removed from `SignalSource`, the panel, `boot.ts`, the manifest validator and the manifests; `src=blow` read as the voice; the detector kept unused
  - _Requirements: console-shell 34.1_

# Implementation Plan: PUMPKIN CATCH (game 4)

- [x] 1. Template: the generic Timing window setting (`timingWindow`, 20-100 %, `win=N`), the optional `GameSettings.timingWindow`, the panel slider, EN and PL strings; settings tests extended
  - _Requirements: 2.1, 2.5_
- [x] 2. `apps/pumpkin-catch/cartridge.json`, `index.html`, `main.ts`
  - _Requirements: 5.1, 5.3_
- [x] 3. `apps/pumpkin-catch/logic.ts`: roll, window, help, slow-down, catches, celebration, sound cues
  - _Requirements: 1.1-1.6, 2.1-2.4, 3.1_
- [x] 4. `skeleton/src/art/pumpkin-catch-tiles.ts` and its export through the public API
  - _Requirements: 4.1, 4.2_
- [x] 5. `apps/pumpkin-catch/scene.ts`
  - _Requirements: 3.2-3.4, 4.1-4.5_
- [x] 6. Tests: logic unit and property tests (Properties 1-4), tiles; the generic invariant tests learn that a timing game counts its catches (a miss is a try)
  - _Requirements: 1.4, 2.4, 5.2_
- [x] 7. Checkpoint: `npm run typecheck`, `npm test`, `npm run test:invariants`, `npm run build`; screenshots in all three modes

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

## Feedback round: the trapdoor is the window

- [x] 8. Logic: the shelf in art px (`SHELF_PX`, `BASKET_PX`), the trapdoor width from the Timing window (`doorPxForWindow`, 40-72 px), `doorWidthPx`, the help (two 8-px steps, then the pumpkin waits on the trapdoor), `overDoor`, `isWaiting`, `missTotal`; the whole-shelf window removed
  - _Requirements: 1.1, 1.2, 2.1-2.6, 6.4_
- [x] 9. Tiles: `trapdoorSprite(width, look)` (shut, lit, open), `catchZoneSprite(width, now, highContrast)` over exactly the trapdoor's span with edge ticks, `nowHaloSprite`, `pumpkinHopLift` and `PUMPKIN_HOP_MS`, a 64-px basket; exported through the public API
  - _Requirements: 4.2, 6.1, 6.2_
- [x] 10. Scene: the trapdoor and its glow exactly as wide as the window, the "now!" cue, the miss hop, the drop through the trapdoor it was caught over; reduced motion and high contrast
  - _Requirements: 4.2, 4.3, 4.5, 6.1-6.3_
- [x] 11. Tests: unit and property tests (Properties 3-5 new), tiles, public API; the generic invariant drivers bound a run by play time per repetition and feed events with their elapsed time
  - _Requirements: 2.6, 7.2_
- [x] 12. Screenshot harness `pc-*` scenario in `scripts/screenshots.mjs` and its static check
  - _Requirements: 7.1_
- [x] 13. Checkpoint: `npm run typecheck`, `npm test`, `npm run build`; `pc-*` screenshots at 1280x720 and 390x844 in all three modes

## Feedback round: day and night

- [x] 14. Scene: the look (night, day or high contrast) read every frame, textures per look generated on first use; the day sky, the sun, white clouds, hazy hills and butterflies from `DAY_WORLD`; no stars by day
  - _Requirements: 8.1, 8.3, 8.4_
- [x] 15. Scene polish: the basket stands on the lawn and the drop runs to it; slow clouds, a tree at each edge, little pumpkins, tufts, mushrooms, fireflies and foreground grass on the lawn, left out in high contrast
  - _Requirements: 8.2, 8.3_
- [x] 16. Screenshot review: `--modes=normal,day,high-contrast --screens=pc-in-window,pc-catch` at 1280x720 and 390x844; `npm run typecheck`, `npm test`, `npm run build`
  - _Requirements: 7.1, 8.1-8.3_

## Feedback round 2: bigger pumpkins, the Game speed, letters to say, the moon on top

- [x] 17. Logic: the Game speed (`lapMsForSpeed`, `baseLapMs` in the state; the help's slowest lap and the catch speed-up kept), the trapdoor 48-80 px (64 by default), `promptLetters` and `promptLetter(state)`
  - _Requirements: 2.2, 2.5, 9.1, 10.1, 10.4_
- [x] 18. Tiles: `rollingPumpkinSprite(look, highContrast)` (28 px), a 96-px basket and its calm high-contrast look (`basketSprite(half, highContrast)`), a 44-px "now!" halo, a bigger arrow, an 8-px hop; the shared Letter_Card (`letterCardSprite`); exported through the public API
  - _Requirements: 6.2, 9.2, 9.3, 9.4, 10.2, 10.3_
- [x] 19. Scene: the big pumpkin rolling, upright over the trapdoor, dropping and peeking over the rim; the clouds behind the moon's halo; the moon at x 244; the Letter_Card over the arrow, lit with the "now!" cue
  - _Requirements: 9.2, 9.3, 10.1, 10.3, 11.1, 11.2_
- [x] 20. Tests: speed (unit and Properties 3-6 at any speed), door sizes, `promptLetter`, the rolling pumpkin and the basket, the public API; the screenshot harness writes the run length into the link (`reps=N`) now that the length is automatic by default
  - _Requirements: 7.1, 7.2, 9.1-9.3, 10.1-10.4_
- [x] 21. Screenshot review (`pc-start`, `pc-in-window`, `pc-catch` at 1280x720, 390x844 and 1024x768 in normal, day and high contrast; the voice-mode card in a scene preview); `npm run typecheck`, `npm test`, `npm run build`
  - _Requirements: 7.1, 9.2, 10.2, 11.1_


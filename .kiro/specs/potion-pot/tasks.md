# Implementation Plan: POTION POT (game 5)

- [ ] 1. `apps/potion-pot/cartridge.json`, `index.html`, `main.ts`; the `potion` label picture in `LABEL_PICTURES`
  - _Requirements: 9.1-9.3_
- [ ] 2. `apps/potion-pot/logic.ts`: rounds and shelves, the scan clock and the lit trail, judging the signal's start, the help, the brew, the finale, tags and words, sound cues
  - _Requirements: 1.1-1.8, 2.1-2.3, 3.1-3.4, 4.2-4.6, 5.1-5.3, 8.1_
- [ ] 3. `skeleton/src/art/potion-pot-tiles.ts`: ingredients, cauldron, potion and bubbles, thought bubble, cupboard, cubby light, door and dim, label cards, shine, hat, rainbow, splash, wiggle; exported through the public API, `POTION_POT_ANIMS` in `GAME_ANIMATIONS`
  - _Requirements: 2.4, 4.1, 5.4, 6.1-6.6_
- [ ] 4. `apps/potion-pot/scene.ts`: the garden by night and by day, the cupboard and the light, the bubble, the hop, the wiggle, the help, the finale; reduced motion and high contrast; sound through the shared beep player
  - _Requirements: 4.1, 4.3, 5.1-5.4, 6.1-6.7, 7.1, 7.2, 8.1, 8.2_
- [ ] 5. Tests: logic unit and property tests (Properties 1-6), tiles; the public API test learns the new exports
  - _Requirements: 10.1_
- [ ] 6. Screenshot harness `pp-*` scenario in `scripts/screenshots.mjs`
  - _Requirements: 10.2_
- [ ] 7. Checkpoint: `npm run typecheck`, `npm test`, `npm run build`; screenshots at 1280x720, 390x844 and 1024x768 in night, day and high contrast
  - _Requirements: 6.6, 7.1, 7.2_

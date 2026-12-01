# Implementation Plan: MAGIC POT (game 5)

- [x] 1. `apps/magic-pot/cartridge.json`, `index.html`, `main.ts`; the `magicpot` label picture in `LABEL_PICTURES`
  - _Requirements: 9.1-9.3_
- [x] 2. `apps/magic-pot/logic.ts`: rounds and shelves, the scan clock and the lit trail, judging the signal's start, the help, the brew, the finale, tags and words, sound cues
  - _Requirements: 1.1-1.8, 2.1-2.3, 3.1-3.4, 4.2-4.6, 5.1-5.3, 8.1_
- [x] 3. `skeleton/src/art/magic-pot-tiles.ts`: ingredients, cauldron, potion and bubbles, thought bubble, cupboard, cubby light, door and dim, label cards, shine, hat, rainbow, splash, wiggle; exported through the public API, `MAGIC_POT_ANIMS` in `GAME_ANIMATIONS`
  - _Requirements: 2.4, 4.1, 5.4, 6.1-6.6_
- [x] 4. `apps/magic-pot/scene.ts`: the garden by night and by day, the cupboard and the light, the bubble, the hop, the wiggle, the help, the finale; reduced motion and high contrast; sound through the shared beep player
  - _Requirements: 4.1, 4.3, 5.1-5.4, 6.1-6.7, 7.1, 7.2, 8.1, 8.2_
- [x] 5. Tests: logic unit and property tests (Properties 1-6), tiles; the public API test learns the new exports
  - _Requirements: 10.1_
- [x] 6. Screenshot harness `mp-*` scenario in `scripts/screenshots.mjs`
  - _Requirements: 10.2_
- [x] 7. Checkpoint: `npm run typecheck`, `npm test`, `npm run build`; screenshots at 1280x720, 390x844 and 1024x768 in night, day and high contrast
  - _Requirements: 6.6, 7.1, 7.2_

## Feedback round: the name

- [x] 8. Rename the game Magic Pot (PL "Magiczny Kociołek"): the cartridge id and folder `apps/magic-pot`, the title and the page title, the label picture key `magicpot`, the spec folder `.kiro/specs/magic-pot`, the art module `skeleton/src/art/magic-pot-tiles.ts` and the exports that name the game (`MAGIC_POT_TILES`, `MAGIC_POT_METRICS`, `MAGIC_POT_ANIMS`, `MAGIC_POT_INGREDIENTS`, `MAGIC_POT_SPARKLE`, `MAGIC_POT_WIGGLE_MS`, `MAGIC_POT_JINGLE`, `magicPotIconSprite`, `MagicPotState`), the tests, the screenshot scenario `mp-*`, the steering, the READMEs, the guide and the Kiro usage table; the names of the brew itself keep "potion"
  - _Requirements: 9.1-9.4, 10.2_

## Feedback round: the cubbies

- [x] 9. Ingredients in the middle of their cubby windows: `ingredientInkBox` and `ingredientOffsetIn` in `skeleton/src/art/magic-pot-tiles.ts` (through the public API); the scene places every ingredient, its hop's start and the shine by them, and the Wish's big picture in the bubble the same way; the shine's ring centred in its sprite and its sparkles inside the window; unit tests; screenshots (`mp-think`, `mp-lit`, `mp-miss`, `mp-wait`) at 1280x720 and 390x844 at night, by day and in high contrast
  - _Requirements: 6.8_

## Feedback round: softer sounds

- [x] 10. The boing, the splash chime and the jingle through the shared `playGameBeep` and `playGamePhrase`, each at its kind's share of the volume (`GAME_SOUND_GAIN`)
  - _Requirements: 8.4_

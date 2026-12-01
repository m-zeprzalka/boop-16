# Implementation Plan: MUSIC BOX (game 3)

## Overview

Replace the console-shell placeholder in `apps/music-box/` with the real game: melodies as note data, a pure logic with a Phrase_Queue and a Finale, shared art in `skeleton/src/art/`, and a render-only scene. The placeholder logic moves to a test fixture, because controller and flow tests still use it as the simplest Game_Logic.

## Tasks

- [x] 1. Melodies in `apps/music-box/melodies.ts`
  - [x] 1.1 Twinkle Twinkle Little Star (6 phrases), Brahms' Lullaby (8 phrases), "Aaa, kotki dwa" (4 phrases) as `[pitch, beats]` data; `melodyAt`, `phraseAt` (looping), `phraseDurationMs`, `melodyDurationMs`, `phraseNotes`
    - _Requirements: 6.1, 6.2, 6.3, 2.6_
  - [x] 1.2 Unit tests `tests/unit/music-box-melodies.test.ts`: opening phrases, register, 2 to 3.5 s per phrase, at most 8 notes, looping, back-to-back notes
    - _Requirements: 6.1, 6.3_

- [x] 2. Logic in `apps/music-box/logic.ts`
  - [x] 2.1 `MusicBoxState`, `createMusicBox(settings, melodyIndex)`, `logic` with the melody rotation in `create`; clocks first, then events, then the Finale; `queuedPhrases`, `isDancing`, `keyNotch`, `soundCues`, `KEY_CLICK`
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 2.1, 2.2, 2.3, 2.4, 2.6, 3.1, 3.2, 3.3, 3.4, 5.2, 5.3, 6.5, 6.6_
  - [x] 2.2 Move the placeholder logic to `tests/helpers/placeholder-logic.ts` and point the controller, flow, settings-sync and candle-keeper summary tests at it
    - _Requirements: 9.2_
  - [x] 2.3 Unit tests `tests/unit/music-box-logic.test.ts`
    - _Requirements: 1.1-1.3, 2.1, 2.2, 2.6, 3.2-3.4, 6.5_
  - [x] 2.4 Property tests `tests/property/music-box-logic.property.test.ts` (Properties 1-5 of design.md)
    - _Requirements: 2.3, 2.4, 3.2, 5.1, 5.2, 5.3, 9.1_

- [x] 3. Checkpoint: typecheck and every test green

- [x] 4. Shared art in `skeleton/src/art/music-box-tiles.ts`
  - [x] 4.1 The box, the butterfly key in 4 notch frames, note slots, floating notes, the note icon, the stage room; `MUSIC_BOX_METRICS`, per-mode sprites, `DANCER_TURN_ANIM`, `SPARKLE_TWINKLE_ANIM`; export through `skeleton/src/art/index.ts` and `skeleton/src/index.ts`; add the loops to `GAME_ANIMATIONS`
    - _Requirements: 7.1-7.8_
  - [x] 4.2 Tests `tests/unit/music-box-tiles.test.ts` and the public API test
    - _Requirements: 7.2-7.7_

- [x] 5. Scene `apps/music-box/scene.ts`
  - [x] 5.1 The stage, box, key, dancer, candle, pumpkin, note row and progress display; textures generated once per mode
    - _Requirements: 4.1-4.4, 4.6_
  - [x] 5.2 Floating notes, the dancer's turn, the Finale's sparkles; reduced motion and high contrast
    - _Requirements: 1.4, 3.5, 4.5, 8.1, 8.2_
  - [x] 5.3 Sound through the shared beep player from `soundCues`
    - _Requirements: 1.4, 2.5, 6.4_

- [x] 6. Screenshot harness `mb-*` scenario in `scripts/screenshots.mjs` and its static check
  - _Requirements: 9.3_

- [x] 7. Steering: `design-system.md` names MUSIC BOX as an HD ghost user
  - _Requirements: 7.1_

- [x] 8. Final visual review at 1280x630 and 390x844 in all three modes, then the final checkpoint (`npm run typecheck`, `npx vitest run`, `npm run build`)

## Notes

- Tests never import Phaser. `scene.ts` is checked by typecheck, build and the screenshot review.
- Property tests carry the tag `// Feature: music-box, Property N: <title>`.

## Feedback round: the music follows the movement

- [x] 9. Logic: cap the Phrase_Queue at one phrase (`MAX_QUEUED_PHRASES`, the `queued` field); every press still counts at once; the Finale waits for the playing and the waiting phrase; a press that ends the celebration drops the waiting phrase
  - _Requirements: 2.1-2.4, 2.7, 2.8, 3.2, 3.4_
- [x] 10. Tests: unit tests (the one-phrase queue, falling quiet, the Finale after the queued phrase), Properties 1, 2 and 6, the generic ending bound as one constant; the `mb-queue` screenshot note
  - _Requirements: 2.7, 2.8, 9.1, 9.2, 9.3_

## Feedback round: day and night

- [x] 11. Tiles: the stage window (`stageWindowSprite(theme)`, `MUSIC_BOX_METRICS.window`) and the day tiles (`MUSIC_BOX_DAY_TILES`: wallpaper, sunlit pool, window, sparkles with an ink rim), exported through the public API; unit tests in `tests/unit/day-look.test.ts`
  - _Requirements: 10.1, 10.2_
- [x] 12. Scene: the window behind the box; the look (night, day or high contrast) read every frame, textures per look generated on first use; no wallpaper, window or pool in high contrast
  - _Requirements: 10.1-10.4_
- [x] 13. Screenshot review: `--modes=normal,day,high-contrast --screens=mb-phrase,mb-finale` at 1280x720 and 390x844; `npm run typecheck`, `npm test`, `npm run build`
  - _Requirements: 9.3, 10.1-10.3_

## Feedback round: more songs, letters to say, the moon on top

- [x] 14. Melodies: Frere Jacques, Mary Had a Little Lamb, Row Row Row Your Boat, Wlazł kotek na płotek, London Bridge and Old MacDonald in our own arrangement next to the first three, in the song list's order; the titles from the panel's `song.<id>` strings; `melodyIndexForSong`; the EN name of "Wlazł kotek na płotek" with its Polish letters
  - _Requirements: 6.1, 11.1, 11.4_
- [x] 15. Logic: the therapist's song (`settings.song`) or the next melody in turn; `promptLetters` and `promptLetter(state)`; counting and music unchanged
  - _Requirements: 6.5, 11.2, 12.1, 12.4_
- [x] 16. Shared art: the Letter_Card (`skeleton/src/art/letter-card.ts`, `LETTER_CARD`, `letterCardSprite`), the Sky_Body (`stageSkyBodySprite`, `MUSIC_BOX_METRICS.window.skyBody`), the window without its own moon or sun, the Song_Plaque (`songPlaqueSprite`, `MUSIC_BOX_METRICS.plaque`); exported through the public API
  - _Requirements: 11.3, 12.2, 12.3, 13.1, 13.2_
- [x] 17. Scene: the Sky_Body over the notes and sparkles, the note lanes left of it; the Song_Plaque under the shelf (the note row 4 px higher); the Letter_Card beside the window, resting while the box plays
  - _Requirements: 11.3, 12.1, 12.3, 13.1, 13.3_
- [x] 18. Tests: the nine tunes note by note, phrase bounds, titles; the song setting and the rotation; `promptLetter`; the card, the plaque and the Sky_Body tiles; the public API
  - _Requirements: 9.1, 11.1-11.4, 12.1-12.4, 13.1, 13.2_
- [x] 19. Screenshot review (`mb-start`, `mb-phrase`, `mb-finale` at 1280x720, 390x844 and 1024x768 in normal, day and high contrast; the voice-mode card in a scene preview); `npm run typecheck`, `npm test`, `npm run build`
  - _Requirements: 9.3, 11.3, 12.2, 13.1_

## Feedback round: speaking during the music

- [x] 20. Scene: the Letter_Card stays lit for the whole run, during the music too (it no longer rests while a phrase plays); its letter moves on in the render of each repetition; the logic and scene comments no longer rely on a microphone mute
  - _Requirements: 2.5, 12.3, 12.5_
- [x] 21. Tests: a letter said during a phrase counts at once, moves the card, leaves the phrase playing and queues at most one phrase (unit test); Property 7 (the card's letter after every update, during the music too)
  - _Requirements: 2.7, 12.1, 12.5, 9.1_
- [x] 22. Softer sound: the phrases and the Finale as sine notes at `GAME_SOUND_GAIN.music`, the Key_Click a low 60 ms sine tick at `GAME_SOUND_GAIN.click`, through the shared `playGamePhrase` and `playGameBeep`; unit tests (`tests/unit/game-sound.test.ts`) and the invariant that every scene plays its sounds softly
  - _Requirements: 6.4, 6.7_

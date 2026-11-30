# Design Document: MUSIC BOX (game 3)

## Overview

MUSIC BOX is game 3 of Skeleton Key, in `apps/music-box/`. It replaces the console-shell placeholder with the real game.

Therapy goal: **counting repetitions of an exercise** (for example 10 arm lifts). Best signals: motion, press. The game is an **instrument, not a skill game**: every repetition winds a haunted music box one notch and plays the next phrase of a lullaby. There is nothing to aim at and nothing to miss, which makes it clearly different from GHOST HOP (cause and effect) and CANDLE KEEPER (holding a signal).

The screen is a little stage at night: plum curtains, a scalloped valance, indigo wallpaper and a shelf. On the shelf stands the music box with its lid open; our friendly ghost (the shared HD ghost) is the dancer on its gold turntable, and a big wind-up key sits on the box's right side. A row of small notes under the shelf shows the repetitions (one note per repetition, rows of up to 10), and the shared progress display shows "played / total".

Like every cartridge, the game follows the cartridge contract: a pure `logic.ts` driven only by `press` / `release` / `hold` and elapsed time, a render-only `scene.ts`, and `cartridge.json`. The melodies are note data in `melodies.ts`. The box, the key, the notes and the stage room are shared pure art in `skeleton/src/art/music-box-tiles.ts`, reached through the public API.

## Architecture

```
signal source -> adapter -> SignalEngine -> press / release / hold
                                              |
                                              v
                         apps/music-box/logic.ts (pure)
                         turns, Phrase_Queue, phrase clock, Finale
                                              |
                       getState() each frame  v
                         apps/music-box/scene.ts (Phaser, render only)
                         key notch, dancer, notes, row, sparkles
                                              |
                       soundCues(prev, next)  v
                         getSharedBeepPlayer(): beep(KEY_CLICK), playPhrase(phraseNotes(melody, k))
                                              |
                       onSound -> console mutes the engine in sound mode (+150 ms)
```

### Decisions

1. **One mechanic, the same for every source.** A `press` is one repetition. `release` and `hold` do nothing. The logic never knows the source.
2. **The Phrase_Queue keeps every press.** A press while a phrase plays is counted at once (key notch, click, lit note) and its phrase waits in the queue. Phrases play back to back in run order. In press and motion mode quick repetitions are never lost.
3. **Sound mode needs nothing special in the game.** The scene plays every phrase through the shared beep player, which reports the sound interval; the console mutes the signal engine for it plus 150 ms. So in sound mode the next press can only come after the phrase ends plus 150 ms, and the box's own melody never triggers a phrase.
4. **The melody rotates per insert.** `logic.create` takes the next of the three melodies in turn (module state, the only impurity, documented). `createMusicBox(settings, melodyIndex)` is the pure form for tests. When the target is longer than the melody, the phrases loop.
5. **The Finale is the whole melody, phrase by phrase.** After the last repetition and the queue, the box plays every phrase of the melody once while the dancer turns and sparkles fall, then waits `FINALE_TAIL_MS` (600 ms) and is ready for the summary. Playing it phrase by phrase means a press during the celebration (which ends it at once, as in the other games) stops the music after the current phrase. The same press also stops a long queue: once the run is ready for the summary, no queued phrase starts.
6. **Instant feedback.** The key turns, the click plays and the next note of the row lights in the same render as the press. The phrase starts in that render too when nothing is playing.
7. **Counting.** The summary's repetition count is the Session_Tracker's accepted-press count; the logic counts the same presses as `turns`, so no `repetitions()` override is needed. A press while complete is not a repetition.

## Components and Interfaces

### `apps/music-box/melodies.ts`

```ts
interface MelodyNote { pitch: number /* Hz */; beats: number }
interface Melody { id: 'twinkle' | 'brahms' | 'kotki'; title: { en; pl }; beatMs: number; phrases: MelodyNote[][] }
const MELODIES: readonly Melody[]            // [TWINKLE, BRAHMS, KOTKI]
melodyAt(index): Melody                       // wraps any integer
phraseAt(melody, k): MelodyNote[]             // loops: phrases[k mod n]
phraseDurationMs(melody, k): number           // sum of beats x beatMs
melodyDurationMs(melody): number
phraseNotes(melody, k): PhraseNote[]          // back-to-back triangle notes for playPhrase
```

| Melody | Source | Phrases | Tempo | Key |
|---|---|---|---|---|
| Twinkle Twinkle Little Star | traditional (18th-century French tune) | 6 x 8 beats | 340 ms | C major |
| Brahms' Lullaby | J. Brahms, Wiegenlied Op. 49 No. 4 (1868) | 8 x 6 beats | 420 ms | C major, 3/4 |
| Aaa, kotki dwa | traditional Polish lullaby | 4 x 8 beats | 360 ms | A minor |

All three are in the public domain. The arrangement (music-box register C5 to E6, rhythm, tempo, the cadence on A) is ours. Every phrase lasts 2 to 3.5 s and has at most 8 notes.

### `apps/music-box/logic.ts`

```ts
interface MusicBoxState {
  target: number;             // 1..100, fixed at create
  melodyIndex: number;        // fixed at create
  turns: number;              // accepted presses, 0..target (the repetition count)
  phrasesStarted: number;     // phrases begun in normal play, 0..turns
  playing: boolean;           // a phrase (normal or Finale) is playing
  phraseClockMs: number;
  phraseIndex: number;        // run phrase index, or melody phrase index in the Finale
  finaleStarted: boolean;
  finaleClockMs: number;
  readyForSummary: boolean;
  clicks: number;             // presses accepted in this update (single update)
  phraseDue: { k: number; finale: boolean } | null;  // phrase starting in this update
  language: 'en' | 'pl';
}
```

`update(state, events, elapsedMs)`:

1. Add the elapsed time (non-finite or negative counts as 0). While a phrase plays, finish it when its clock passes its length; then start the next queued phrase (normal play) or the next melody phrase (Finale), carrying the extra time over. After the Finale's last phrase plus `FINALE_TAIL_MS`, set `readyForSummary`.
2. Apply the events in order. A `press` below the target: `turns + 1`, one click, and, when nothing plays, start phrase `phrasesStarted` at once. A `press` at the target before ready: ready at once (not a repetition). `release` and `hold`: nothing.
3. When the target is reached, nothing plays and the queue is empty, start the Finale: phrase 0 of the melody.

`progress = turns / target`, `isComplete = turns >= target`, `isReadyForSummary = readyForSummary`.

Helpers: `queuedPhrases(s) = turns - phrasesStarted`, `isDancing(s) = playing`, `keyNotch(s) = turns mod 4`, `soundCues(prev, next, notesOf)` returns `{ click, phrase }` for one update, `KEY_CLICK` is a 70 ms triangle tick gliding 1400 to 1050 Hz.

### `skeleton/src/art/music-box-tiles.ts` (shared, pure)

`MUSIC_BOX_TILES`: `box` (116 x 104: lid with a gold-framed mirror holding a crescent moon, gold hinges, a plum velvet top with the gold turntable, a wooden front with gold trims, a moon-and-stars plaque, corner brackets and ball feet), `key` (4 notch frames, 27 x 27: a butterfly key seen face-on, half turned, edge-on, half turned showing its back), `noteSlotLit`, `noteSlotUnlit`, `floatNotes` (an eighth note in 4 soft colours), `noteIcon`, and the room: `wall` (16 x 16 tile), `curtain` (left; the right one is mirrored), `valance`, `shelf`, `corbel`, `candle` (its wick takes a Candle Keeper flame), `lightPool` (ordered dither), `skirting`.

`MUSIC_BOX_METRICS`: sizes plus the anchors `box.turntable` (the dancer's feet), `box.keyMount`, `box.notesFrom` and `candle.wick`. `musicBoxSprite(hc)`, `musicKeySprite(notch, hc)` and `noteSlotSprite(lit, hc)` give the high-contrast versions (wood and velvet in light tones). Animations: `DANCER_TURN_ANIM` (4 poses, 3 per second) and `SPARKLE_TWINKLE_ANIM` (2 frames, 2 per second), both in `GAME_ANIMATIONS`.

### `apps/music-box/scene.ts` (Phaser, render only)

Reads `getState()` and `getViewSettings()` every frame, reads no input. Layout on the 320 x 240 grid: shelf at y 178, the box centred on it, the key on the box's right side, the candle left and a lit pumpkin right on the shelf, the note row under the shelf, curtains and valance in front, the progress display top-left as in the other games.

- Key: frame `keyNotch(state)`, changed in the render of the press.
- Dancer (HD ghost on the turntable): while a phrase plays, it turns through 4 happy poses facing one way and then the other (`DANCER_TURN_ANIM`); otherwise the `idle` float.
- Floating notes: one per note of the playing phrase, leaving the box as the note starts, rising 30 px over 1.3 s in whole pixels with a 1-px sway and fading in three steps.
- Note row: up to 10 slots for the current ten repetitions, lit up to `turns`.
- Finale: sparkles fall slowly over the stage while the Finale plays.
- Sound from `soundCues`: `beep(KEY_CLICK)` and `playPhrase(phraseNotes(melody, k))`, only through `getSharedBeepPlayer()`.
- Reduced motion: no floating notes (one still note beside the lid while the box plays), no sparkles, one still happy pose while playing, the calm rest frame otherwise, no flame sway. Key, row, sounds kept.
- High contrast: the HC palette and sprites, no wallpaper or light pool.

## Correctness Properties

1. **Exactly one phrase per accepted press.** For any settings, melody and stream of events with frame-sized elapsed times, every accepted press starts at most one phrase, each in its own update and in run order; once the queue has played, `phrasesStarted = turns` (unless a press ended the celebration early, which stops the box).
2. **Queued presses are never lost.** For any stream, `turns = min(target, presses)` and the queue holds exactly `turns - phrasesStarted >= 0` phrases.
3. **Progress never decreases.** Progress stays in 0..1, never goes down, is 1 when complete; `update` never changes its input; ready implies complete.
4. **Always completable with one signal.** For any filter settings in the allowed ranges, any target and melody, an on/off timeline through the SignalEngine completes the run with `turns = target = pressCount` and reaches the summary.
5. **The Finale plays the whole melody once, in order** when nothing interrupts it.

The generic invariant suite (`tests/invariants/`) also covers this cartridge with every other one.

## Error Handling

- Bad elapsed times count as 0; a bad target clamps to 1..100; any melody index wraps.
- A press after completion never counts and never plays a phrase.
- At volume 0 the shared player plays nothing; the game still runs and counts.

## Testing Strategy

- `tests/unit/music-box-melodies.test.ts`: the tunes, register, phrase lengths, looping, `phraseNotes`.
- `tests/unit/music-box-logic.test.ts`: key notch, queue, Finale, celebration press, cues.
- `tests/property/music-box-logic.property.test.ts`: properties 1 to 5 with fast-check (100 runs, 60 for the engine-driven ones).
- `tests/unit/music-box-tiles.test.ts`: palette, outlines, high-contrast visibility, metrics, flash limit.
- Screenshot harness scenario `mb-*` (start, phrase, queue, Finale, completion) at desktop and phone sizes in all three modes.

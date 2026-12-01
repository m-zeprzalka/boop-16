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
                         getSharedBeepPlayer(), softly: playGameBeep('click', KEY_CLICK), playGamePhrase('music', phraseNotes(melody, k))
                                              |
                       onSound -> the console knows the box plays (with the voice it keeps listening)
```

### Decisions

1. **One mechanic, the same for every source.** A `press` is one repetition. `release` and `hold` do nothing. The logic never knows the source.
2. **Every press counts at once; at most one phrase waits.** A press while a phrase plays is counted at once (key notch, click, lit note, counter, summary) and, if no phrase waits yet, the next phrase waits behind the playing one (`MAX_QUEUED_PHRASES` = 1). Further presses during the same phrase only count: they queue no more music. So in press and motion mode quick repetitions are never lost, and the box falls quiet at most one phrase after the child stops: the music follows the movement ("I move, so it plays") instead of playing on long after it. Each phrase the box starts is the melody's next one, so the tune is never skipped; a run of quick repetitions simply hears fewer phrases than it has turns. (The first version queued one phrase per press, so fast repetitions piled up music for long after the child stopped.)
3. **Sound mode needs nothing special in the game, and the game never blocks speaking.** The scene plays every phrase through the shared beep player, which reports the sound interval through `onSound`. The console keeps listening during the music (echo cancellation and a gate raised while the app plays its own sound, so the box's own melody never adds a repetition: the console's concern). So the child may say the next letter while a phrase plays: like any press it counts at once (the key, the click, the note slot, the next letter on the card) and its phrase waits behind the playing one, at most one (Decision 2). (The first version relied on a mute of the microphone for each phrase plus 150 ms, and the card rested during the music; both are gone.)
4. **The therapist's song, or a new one each game.** When `settings.song` names a melody, `logic.create` plays it; with `auto` it takes the next of the nine melodies in turn (module state, the only impurity, documented). `createMusicBox(settings, melodyIndex)` is the pure form for tests. When the target is longer than the melody, the phrases loop.
5. **The Finale is the whole melody, phrase by phrase.** After the last repetition, the phrase playing and the one waiting (if any), the box plays every phrase of the melody once while the dancer turns and sparkles fall, then waits `FINALE_TAIL_MS` (600 ms) and is ready for the summary. Playing it phrase by phrase means a press during the celebration (which ends it at once, as in the other games) stops the music after the current phrase. The same press also drops the waiting phrase: once the run is ready for the summary, no queued phrase starts.
6. **Instant feedback.** The key turns, the click plays and the next note of the row lights in the same render as the press. The phrase starts in that render too when nothing is playing.
7. **Counting.** The summary's repetition count is the Session_Tracker's accepted-press count; the logic counts the same presses as `turns`, so no `repetitions()` override is needed. A press while complete is not a repetition.

## Components and Interfaces

### `apps/music-box/melodies.ts`

```ts
interface MelodyNote { pitch: number /* Hz */; beats: number }
interface Melody { id: MelodyId; title: { en; pl } /* the panel's song.<id> strings */; beatMs: number; phrases: MelodyNote[][] }
const MELODIES: readonly Melody[]            // [TWINKLE, BRAHMS, KOTKI, FRERE, LAMB, ROW, KOTEK, BRIDGE, MACDONALD]
melodyAt(index): Melody                       // wraps any integer
melodyIndexForSong(song): number | null      // the song setting's melody, or null for auto
phraseAt(melody, k): MelodyNote[]             // loops: phrases[k mod n]
phraseDurationMs(melody, k): number           // sum of beats x beatMs
melodyDurationMs(melody): number
phraseNotes(melody, k): PhraseNote[]          // back-to-back sine notes for playPhrase (round, never sharp)
```

| Melody | Source | Phrases | Tempo | Key |
|---|---|---|---|---|
| Twinkle Twinkle Little Star | traditional (18th-century French tune) | 6 x 8 beats | 340 ms | C major |
| Brahms' Lullaby | J. Brahms, Wiegenlied Op. 49 No. 4 (1868) | 8 x 6 beats | 420 ms | C major, 3/4 |
| Aaa, kotki dwa | traditional Polish lullaby | 4 x 8 beats | 360 ms | A minor |
| Frere Jacques (Panie Janie) | traditional French round (18th century) | 3 x 8 and 2 x 5 beats | 420 ms | G major |
| Mary Had a Little Lamb | traditional American tune (19th century) | 4 x 8 beats | 380 ms | F major |
| Row, Row, Row Your Boat | traditional tune (19th century) | 4 x 12 eighths | 240 ms an eighth | C major, 6/8 |
| Wlazł kotek na płotek | traditional Polish children's song (first printed by Moniuszko, 1849) | 2 x 6 and 2 x 5 beats | 420 ms | C major, 3/4 |
| London Bridge Is Falling Down | traditional English tune | 4 x 8 beats | 360 ms | C major |
| Old MacDonald Had a Farm | traditional tune (the verse) | 4 x 8 beats | 340 ms | G major |

All nine are in the public domain. The arrangement (music-box register C5 to E6, key, rhythm, tempo, the cadence on A, the held last note of a short phrase, the simplified "merrily" bar) is ours. Every phrase lasts 2 to 3.5 s and has at most 8 notes; every Finale lasts at most 21 s.

### `apps/music-box/logic.ts`

```ts
interface MusicBoxState {
  target: number;             // 1..100, fixed at create
  melodyIndex: number;        // fixed at create
  turns: number;              // accepted presses, 0..target (the repetition count)
  phrasesStarted: number;     // phrases begun in normal play, 0..turns (the next one is phrase phrasesStarted)
  queued: number;             // phrases waiting behind the playing one, 0..MAX_QUEUED_PHRASES (1)
  playing: boolean;           // a phrase (normal or Finale) is playing
  phraseClockMs: number;
  phraseIndex: number;        // run phrase index, or melody phrase index in the Finale
  finaleStarted: boolean;
  finaleClockMs: number;
  readyForSummary: boolean;
  clicks: number;             // presses accepted in this update (single update)
  phraseDue: { k: number; finale: boolean } | null;  // phrase starting in this update
  language: 'en' | 'pl';
  promptLetters: boolean;     // show the letter to say (the voice is the signal), fixed at create
}
```

`promptLetter(state)` is letter `turns + 1` of the run language's alphabet (`revealAt('letters', ...)`), or `''` without `promptLetters` or once every repetition is done.

`update(state, events, elapsedMs)`:

1. Add the elapsed time (non-finite or negative counts as 0). While a phrase plays, finish it when its clock passes its length; then start the waiting phrase (normal play, `queued - 1`) or the next melody phrase (Finale), carrying the extra time over. After the Finale's last phrase plus `FINALE_TAIL_MS`, set `readyForSummary`.
2. Apply the events in order. A `press` below the target: `turns + 1`, one click, and, when nothing plays, start phrase `phrasesStarted` at once; when a phrase plays and none waits, `queued = 1`; otherwise nothing more. A `press` at the target before ready: ready at once (not a repetition), `queued = 0`. `release` and `hold`: nothing.
3. When the target is reached, nothing plays and nothing waits, start the Finale: phrase 0 of the melody.

`progress = turns / target`, `isComplete = turns >= target`, `isReadyForSummary = readyForSummary`.

Helpers: `queuedPhrases(s) = queued` (0 or 1), `MAX_QUEUED_PHRASES = 1`, `isDancing(s) = playing`, `keyNotch(s) = turns mod 4`, `soundCues(prev, next, notesOf)` returns `{ click, phrase }` for one update, `KEY_CLICK` is a 60 ms sine tick gliding 900 to 700 Hz (it was a 70 ms triangle from 1400 Hz, too sharp for a sound on every repetition).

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
- Sound from `soundCues`, only through `getSharedBeepPlayer()` and softly (`skeleton/src/sound/game-sound.ts`): `playGameBeep(player, 'click', KEY_CLICK)` at 0.4 of the volume and `playGamePhrase(player, 'music', phraseNotes(melody, k))` at 0.55, so the music never drowns the child's voice.
- Reduced motion: no floating notes (one still note beside the lid while the box plays), no sparkles, one still happy pose while playing, the calm rest frame otherwise, no flame sway. Key, row, sounds kept.
- High contrast: the HC palette and sprites, no wallpaper or light pool.

## Song plaque, letter card and the moon on top

- The Song_Plaque (`songPlaqueSprite(title)`, 28 px tall plus a 2-px shadow) sits centred under the note row at the foot of the screen and names the run's melody in its language for the whole run. The note row moved up 4 px to make room.
- The Letter_Card (`letterCardSprite(letter, look, hc)`, shared with PUMPKIN CATCH, 54 x 62 with its glow margin) stands beside the window on the right, its body at (206, 24). It shows `promptLetter(state)` and is `lit` for the whole run, during the music too (the console keeps listening while the box plays); its letter moves on in the render of each repetition, and it goes when every repetition is done. No card without `promptLetters`.
- The Sky_Body (`stageSkyBodySprite(theme)`: a 17-px sleepy moon or a 19-px smiling sun with eight rays, outlined) is drawn over the window, the notes and the Finale's sparkles, centred on `MUSIC_BOX_METRICS.window.skyBody` in the upper-right pane; the window keeps no stars or cloud near it, and the note lanes moved left so the notes rise beside it.

## Day and night

The scene turns `getViewSettings()` into a look every frame (`gameLook`: high contrast, else the `theme`, missing is night) and keeps a texture per look (`lookKeySuffix`), each generated the first time its look is drawn. The stage window (`stageWindowSprite(theme)`, 84 x 62) stands centred behind the box at y 20, its foot hidden by the lid: the night sky with stars, or by day a blue sky and a cloud; the sleepy moon or the little sun is the Sky_Body drawn over it. By day the wallpaper and the pool come from `MUSIC_BOX_DAY_TILES`; every other tile is the night one in the day palette, which keeps the console tokens, so the box, the curtains and the dancer look the same. In high contrast the wallpaper, the window and the pool are hidden. A switch changes textures only.

## Correctness Properties

1. **Phrases follow the repetitions in run order.** For any settings, melody and stream of events with frame-sized elapsed times, phrases start at most one per update, numbered 0, 1, 2, ... in run order; `phrasesStarted + queued <= turns`; a repetition while nothing plays (and the run goes on) starts its phrase in the same update.
2. **Every repetition counts at once; at most one phrase waits.** For any stream, each update adds `min(target, turns + presses) - turns` turns and as many clicks, `turns = min(target, presses)`, and the queue never holds more than `MAX_QUEUED_PHRASES` (1) phrase.
3. **Progress never decreases.** Progress stays in 0..1, never goes down, is 1 when complete; `update` never changes its input; ready implies complete.
4. **Always completable with one signal.** For any filter settings in the allowed ranges, any target and melody, an on/off timeline through the SignalEngine completes the run with `turns = target = pressCount` and reaches the summary.
5. **The Finale plays the whole melody once, in order** when nothing interrupts it.
6. **The box falls quiet soon after the child stops.** For any stream that leaves the run going, after the last press the box starts at most `MAX_QUEUED_PHRASES` more phrases and is quiet (nothing playing, nothing waiting) within `(1 + MAX_QUEUED_PHRASES)` longest phrases.
7. **The card asks for the next letter at once, during the music too.** With `promptLetters`, after every update the card's letter is letter `turns + 1` (none once every repetition is done); a repetition while a phrase plays moves it in that same update, the phrase plays on, and at most one phrase waits.

The generic invariant suite (`tests/invariants/`) also covers this cartridge with every other one.

## Error Handling

- Bad elapsed times count as 0; a bad target clamps to 1..100; any melody index wraps.
- A press after completion never counts and never plays a phrase.
- At volume 0 the shared player plays nothing; the game still runs and counts.

## Testing Strategy

- `tests/unit/music-box-melodies.test.ts`: the tunes, register, phrase lengths, looping, `phraseNotes`.
- `tests/unit/music-box-logic.test.ts`: key notch, the one-phrase queue, falling quiet, Finale after the queued phrase, celebration press, cues.
- `tests/property/music-box-logic.property.test.ts`: properties 1 to 7 with fast-check (100 runs, 60 for the engine-driven ones).
- The generic invariant suite bounds every cartridge's ending by one constant (30 s): MUSIC BOX finishes its phrase and at most one waiting phrase, then its melody, whatever the target.
- `tests/unit/music-box-tiles.test.ts`: palette, outlines, high-contrast visibility, metrics, flash limit, the Sky_Body's clear pane, the Song_Plaque's width for every song.
- `tests/unit/letter-card.test.ts`: one card size, every EN and PL letter at glyph scale 4 inside the paper, 7:1, the two looks.
- Screenshot harness scenario `mb-*` (start, phrase, queue, Finale, completion) at desktop and phone sizes in all three modes.

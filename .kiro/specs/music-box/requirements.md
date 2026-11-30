# Requirements Document: MUSIC BOX (game 3)

## Introduction

MUSIC BOX is game 3 of Skeleton Key in `apps/music-box/`. Therapy goal: counting repetitions of an exercise. Best signals: motion, press. It is an instrument, not a skill game: every repetition turns the wind-up key of a haunted music box one notch and plays the next phrase (about two bars) of a lullaby, while a tiny ghost dancer turns on top. A row of notes shows the repetitions. There is no losing and no timer. The melodies are three traditional public-domain tunes in our own arrangement, synthesized in Web Audio.

## Glossary

- **Music_Box_Logic**: `apps/music-box/logic.ts`, pure, driven by Signal_Events and elapsed time.
- **Music_Box_Scene**: `apps/music-box/scene.ts`, the Phaser scene that only renders the state and plays sounds.
- **Turn**: one accepted `press` below the repetition target; the repetition count.
- **Phrase**: about two bars of the run's Melody, 2 to 3.5 s.
- **Phrase_Queue**: the Phrase waiting behind the playing one: at most one (MAX_QUEUED_PHRASES).
- **Key_Click**: the short tick of the wind-up key on every Turn.
- **Finale**: the whole Melody played once after the last Turn and the queue.
- **Melody**: one of Twinkle Twinkle Little Star, Brahms' Lullaby, "Aaa, kotki dwa".
- **Shared_Beep_Player**: `getSharedBeepPlayer()`, one limiter, reports every sound interval through `onSound`.
- **Music_Box_Tiles**: the shared art in `skeleton/src/art/music-box-tiles.ts`.

## Requirements

### Requirement 1: A repetition winds the box

**User Story:** As a child, I want every repetition to wind the music box and play music, so that I can hear and see my count grow.

#### Acceptance Criteria

1. WHEN the Music_Box_Logic receives a `press` while the Turns are below the repetition target, THE Music_Box_Logic SHALL add exactly one Turn and one Key_Click.
2. WHEN a Turn is added while no Phrase plays, THE Music_Box_Logic SHALL start the next Phrase in the same update.
3. THE Music_Box_Logic SHALL ignore `release` and `hold` events.
4. WHEN the Music_Box_Scene renders a state with more Turns than before, THE Music_Box_Scene SHALL turn the key one notch, light the next note of the row and play the Key_Click in that render.
5. THE Music_Box_Logic SHALL contain no fail state, no penalty and no timer that ends a run.

### Requirement 2: The Phrase_Queue

**User Story:** As a therapist, I want quick repetitions to be counted at once and the music to stop soon after the child stops, so that no repetition is lost and the child hears "I move, so it plays".

#### Acceptance Criteria

1. WHEN a `press` adds a Turn while a Phrase plays and no Phrase waits, THE Music_Box_Logic SHALL put the next Phrase in the Phrase_Queue.
2. WHEN a Phrase ends and a Phrase waits, THE Music_Box_Logic SHALL start it at once, carrying over the extra elapsed time.
3. THE Music_Box_Logic SHALL play the Phrases of a run in run order: each Phrase it starts is the Melody's next one, so no Phrase of the tune is skipped.
4. FOR ALL event streams, THE Music_Box_Logic SHALL keep the Turns equal to min(repetition target, accepted presses), each counted in the update of its press.
5. WHILE the signal source is sound, THE console SHALL ignore the microphone while a Phrase plays, plus 150 ms (the Shared_Beep_Player reports each Phrase), so the box's own music never adds a Turn.
6. WHEN the repetition target is longer than the Melody, THE Music_Box_Logic SHALL loop the Melody's Phrases.
7. THE Phrase_Queue SHALL hold at most one Phrase: a `press` while a Phrase plays and another waits SHALL count as a Turn at once (key notch, Key_Click, note slot, counter, summary, `repetitions`) and SHALL add no Phrase.
8. WHEN the presses stop before the target, THE box SHALL fall quiet after at most the Phrase it plays and one more.

### Requirement 3: Completion and Finale

**User Story:** As a child, I want a little concert when I finish, so that finishing feels like a reward.

#### Acceptance Criteria

1. WHEN the Turns reach the repetition target, THE Music_Box_Logic SHALL report `isComplete` as true and `progress` as 1.
2. WHEN the run is complete, no Phrase plays and none waits, THE Music_Box_Logic SHALL start the Finale: every Phrase of the Melody once, in order.
3. WHEN the Finale's last Phrase has ended and FINALE_TAIL_MS (600 ms) has passed, THE Music_Box_Logic SHALL report Ready_For_Summary.
4. WHEN a `press` comes while the run is complete and not ready, THE Music_Box_Logic SHALL report Ready_For_Summary at once, SHALL NOT count it as a Turn, and SHALL let the box finish the Phrase it plays and start no other (the waiting Phrase is dropped).
5. WHILE the Finale plays, THE Music_Box_Scene SHALL let the dancer turn and sparkles fall gently over the stage, and SHALL keep drawing under the Completion_View.

### Requirement 4: The stage

**User Story:** As a child, I want a cosy, friendly music box to look at, so that the exercise feels like play.

#### Acceptance Criteria

1. THE Music_Box_Scene SHALL show the music box with its lid open on a shelf on a little stage with curtains, a valance, a candle and a pumpkin, on the 320 x 240 grid in whole pixels.
2. THE Music_Box_Scene SHALL show our friendly ghost (the shared HD ghost) as the dancer on the turntable, turning while a Phrase plays and floating gently at rest.
3. THE Music_Box_Scene SHALL show a big wind-up key on the side of the box with four notch frames.
4. THE Music_Box_Scene SHALL show a row of small notes, one per repetition in rows of up to 10, lit up to the Turns, and the shared progress display with "played / total".
5. WHILE a Phrase plays, THE Music_Box_Scene SHALL send one note up from the box for every note of the tune.
6. THE Music_Box_Scene SHALL read `getState()` and `getViewSettings()` every frame and SHALL read no input.

### Requirement 5: Session summary

#### Acceptance Criteria

1. THE session summary's repetition count SHALL equal the number of accepted presses that added a Turn.
2. THE Music_Box_Logic SHALL keep the Turns from decreasing during a run.
3. THE Music_Box_Logic SHALL leave its input state unchanged on every update.

### Requirement 6: Melodies

**User Story:** As a parent, I want gentle, familiar lullabies, so that the exercise is calm and fun at home.

#### Acceptance Criteria

1. THE Melodies SHALL be Twinkle Twinkle Little Star, Brahms' Lullaby and the Polish lullaby "Aaa, kotki dwa", traditional public-domain tunes in our own simple arrangement.
2. THE Melodies SHALL be stored as note data in `apps/music-box/melodies.ts`.
3. EACH Phrase SHALL last 2 to 3.5 s and have at most 8 notes in the music-box register (C5 to E6).
4. THE Music_Box_Scene SHALL play each Phrase with `playPhrase` of the Shared_Beep_Player (a synthesized music-box pluck in Web Audio, through the limiter).
5. WHEN the cartridge is inserted, THE Music_Box_Logic SHALL take the next Melody in turn, so the melody changes each time.
6. THE Music_Box_Logic SHALL take any melody index (wrapped) and any target (clamped to 1..100) without failing.

### Requirement 7: Shared art

#### Acceptance Criteria

1. THE Music_Box_Tiles SHALL live in `skeleton/src/art/music-box-tiles.ts`, pure, and reach apps only through `skeleton/src/index.ts`.
2. EVERY Music_Box_Tiles sprite SHALL use only game palette characters.
3. EVERY prop sprite (box, key frames, note slots, floating notes, candle, corbel) SHALL have a single 1-px `ink` outline.
4. IN high contrast, at least half of the pixels inside the outline of the box, each key frame and each note slot SHALL map to a colour other than `hcBg`.
5. THE key SHALL have 4 frames of the same size that show one turn about its shaft.
6. THE metrics SHALL give the dancer's feet on the turntable, the key mount and the candle's wick.
7. EVERY Music Box loop animation SHALL change at most 3 times per second.
8. ALL art SHALL be original, cute and friendly, never scary.

### Requirement 8: Reduced motion and high contrast

#### Acceptance Criteria

1. WHILE Reduced_Motion_Mode is on, THE Music_Box_Scene SHALL show no floating notes (one still note beside the lid while the box plays), no sparkles and no flame sway, one still happy dancer pose while the box plays and the calm rest frame otherwise, and SHALL keep the key, the note row and every sound.
2. WHILE High_Contrast_Mode is on, THE Music_Box_Scene SHALL draw with the high-contrast palette and sprites, with no wallpaper dither and no light pool.

### Requirement 9: Tests and review

#### Acceptance Criteria

1. THE correctness properties of design.md SHALL be property tests with fast-check that never import Phaser.
2. THE generic invariant tests SHALL cover MUSIC BOX like every cartridge.
3. THE screenshot harness SHALL have an `mb-*` scenario (start, phrase, queue, Finale, completion) driven by the settings link and signals only.

### Requirement 10: Day and night on the stage

1. THE stage SHALL have a window behind the box, its foot hidden by the lid: at night it SHALL show the night sky, a few stars and a sleepy moon; WHILE the console's `theme` is `day` it SHALL show a blue sky with a little sun and a white cloud.
2. WHILE the console's `theme` is `day`, THE scene SHALL draw the room in daylight: soft lavender wallpaper with cream diamonds, a sunlit pool behind the box and the Finale's sparkles with an ink rim, so they stay clear on the light wall (`MUSIC_BOX_DAY_TILES`); the box, the key, the dancer, the curtains, the candle, the notes and the progress display SHALL look as at night.
3. WHILE High_Contrast_Mode is on, THE scene SHALL draw its high-contrast art whatever the time of day, with no wallpaper, window or light pool.
4. THE scene SHALL read the `theme` every frame; WHEN it changes while the box plays, THE scene SHALL change its look only, never the logic state, a phrase, a floating note or the key.

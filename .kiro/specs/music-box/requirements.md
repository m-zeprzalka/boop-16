# Requirements Document: MUSIC BOX (game 3)

## Introduction

MUSIC BOX is game 3 of Skeleton Key in `apps/music-box/`. Therapy goal: counting repetitions of an exercise. Best signals: motion, press. It is an instrument, not a skill game: every repetition turns the wind-up key of a haunted music box one notch and plays the next phrase (about two bars) of a lullaby, while a tiny ghost dancer turns on top. A row of notes shows the repetitions. There is no losing and no timer. The melodies are nine traditional public-domain tunes in our own arrangement, synthesized in Web Audio.

Feedback round (more songs, letters to say, the moon on top): the owner asked for six more traditional songs, the therapist's song choice, the song's name on the stage, a big letter card to say in voice mode, and the window's moon or sun drawn over everything else in the sky. Requirements 11 to 13 add them; Requirement 6.1 and 6.5 now name the nine melodies and the song setting.

Feedback round (speaking during the music): the card used to rest while the box played and light only when the music stopped, so a child could speak only between phrases. The console now keeps listening while the app plays its own sound (echo cancellation and a raised gate instead of a mute, in the console's own spec), so the card stays lit during the music, and a letter said during a phrase counts at once with at most one phrase waiting. Requirements 2.5 and 12.3 change; Requirement 12.5 is new. Loud game sounds disturb voice play, so the box's music and its click are also softer and rounder (Requirement 6.7).

## Glossary

- **Music_Box_Logic**: `apps/music-box/logic.ts`, pure, driven by Signal_Events and elapsed time.
- **Music_Box_Scene**: `apps/music-box/scene.ts`, the Phaser scene that only renders the state and plays sounds.
- **Turn**: one accepted `press` below the repetition target; the repetition count.
- **Phrase**: about two bars of the run's Melody, 2 to 3.5 s.
- **Phrase_Queue**: the Phrase waiting behind the playing one: at most one (MAX_QUEUED_PHRASES).
- **Key_Click**: the short tick of the wind-up key on every Turn.
- **Finale**: the whole Melody played once after the last Turn and the queue.
- **Melody**: one of Twinkle Twinkle Little Star, Brahms' Lullaby, "Aaa, kotki dwa", Frere Jacques (Panie Janie), Mary Had a Little Lamb, Row Row Row Your Boat, "Wlazł kotek na płotek", London Bridge, Old MacDonald.
- **Song_Setting**: `GameSettings.song`, the therapist's "Music box song": one melody id, or `auto`.
- **Song_Plaque**: the plaque under the shelf with the song's name.
- **Letter_Card**: the big card with the letter to say (`letterCardSprite` in `skeleton/src/art/letter-card.ts`), shown when `GameSettings.promptLetters` is true (the console sets it when the signal is the voice).
- **Sky_Body**: the moon (night) or the sun (day) of the stage window (`stageSkyBodySprite`).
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
5. THE Music_Box_Scene SHALL play every Phrase and Key_Click through the Shared_Beep_Player, which reports each one through `onSound`, so the console knows when the box plays; WHILE the signal source is sound, THE console keeps listening during the music and keeps the box's own music from adding a Turn (echo cancellation and a gate raised while the app plays its own sound: the console's concern, not the game's). THE game SHALL NOT stop the child from speaking during the music.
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

1. THE Melodies SHALL be Twinkle Twinkle Little Star, Brahms' Lullaby, the Polish lullaby "Aaa, kotki dwa", Frere Jacques, Mary Had a Little Lamb, Row Row Row Your Boat, the Polish children's song "Wlazł kotek na płotek", London Bridge and Old MacDonald, traditional public-domain tunes in our own simple arrangement, in the order of the console's song list.
2. THE Melodies SHALL be stored as note data in `apps/music-box/melodies.ts`.
3. EACH Phrase SHALL last 2 to 3.5 s and have at most 8 notes in the music-box register (C5 to E6).
4. THE Music_Box_Scene SHALL play each Phrase with `playPhrase` of the Shared_Beep_Player (a synthesized music-box pluck in Web Audio, through the limiter).
5. WHEN the cartridge is inserted and the Song_Setting is `auto` (or missing or unknown), THE Music_Box_Logic SHALL take the next Melody in turn, so the melody changes each time (Requirement 11).
6. THE Music_Box_Logic SHALL take any melody index (wrapped) and any target (clamped to 1..100) without failing.
7. THE music SHALL be soft and round, never sharp or loud: every Phrase and the Finale SHALL play as sine notes at `GAME_SOUND_GAIN.music` (0.55) of the volume (`playGamePhrase`), and the Key_Click SHALL be a short low sine tick (60 ms, 900 to 700 Hz) at `GAME_SOUND_GAIN.click` (0.4) (`playGameBeep`); the tunes, their notes and their rhythm SHALL stay as they are, so every song stays recognisable.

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

### Requirement 11: More songs and the therapist's choice

**User Story:** As a therapist, I want to choose the song or let the box change it every game, and to see which song plays, so that the child hears a song they know.

#### Acceptance Criteria

1. THE Melodies SHALL hold the nine tunes of Requirement 6.1 as note data, each split into phrases where the words breathe (2 to 3.5 s, at most 8 notes, C5 to E6), each checked against the well-known tune; a phrase too short for 2 s SHALL hold its last note (Frere Jacques' "sonnez les matines", the halves of "Wlazł kotek"), and Row Row Row Your Boat's "merrily" bar SHALL keep its first and third triplet and hold the other two, so it fits 8 notes.
2. WHEN the Song_Setting names a melody, THE Music_Box_Logic SHALL play that melody in every run; WHEN it is `auto`, missing or unknown, it SHALL take the next of the nine in turn.
3. THE Music_Box_Scene SHALL show the song's name on the Song_Plaque under the shelf for the whole run, in the run's language (the `song.<id>` strings of the therapist panel), in `kiro8` at glyph scale 2, `ink` on `cream` (at least 7:1 at night, by day and in high contrast), on one line inside the 320-px screen for every song in both languages.
4. EVERY Melody's Finale SHALL last at most 21 s, so the ending stays inside the generic bound.

### Requirement 12: The letter to say (voice mode)

**User Story:** As a speech therapist, I want the box to show the child the letter to say for each repetition, so that the voice exercise practises the alphabet.

#### Acceptance Criteria

1. WHILE `promptLetters` is true, THE Music_Box_Scene SHALL show a Letter_Card beside the window with the letter of the next repetition: letter `turns + 1` of the run language's alphabet (EN A-Z, PL A, Ą, B ... Ż), wrapping after the last letter; each repetition SHALL move to the next letter in the render of its press. WHEN every repetition is done, the card SHALL go.
2. THE Letter_Card SHALL show the letter in `kiro8` at glyph scale 4 (24 art px of cap height), `ink` on paper at least 7:1 at night, by day and in high contrast, with every Polish mark and ogonek on the paper, on one fixed card for every letter.
3. THE Letter_Card SHALL be lit (cream paper in a gold frame with a steady warm glow; an accent frame and ring in high contrast) for the whole run, while a phrase plays too, because the console keeps listening during the music; only its letter SHALL change, once per repetition, never flashing. (The card used to rest while a phrase played; it no longer does.)
4. THE Music_Box_Logic SHALL count and play exactly as without the card: `promptLetters` changes only what the scene shows.
5. WHEN a repetition comes while a phrase plays (a letter said during the music, or any other signal), THE Music_Box_Logic SHALL count it at once (key notch, Key_Click, note slot, counter) and THE Letter_Card SHALL show the next letter in that render; THE playing phrase SHALL play on, and at most one phrase SHALL wait behind it (Requirement 2.7).

### Requirement 13: The moon and the sun on top

**User Story:** As a child, I want to see the whole moon or sun in the window, so that the picture is clear and friendly.

#### Acceptance Criteria

1. THE Sky_Body SHALL be its own outlined sprite drawn over the stage window, the floating notes, the Finale's sparkles and everything else in the sky, in the window's upper-right pane, where no star or cloud is; the notes SHALL rise left of it.
2. THE stage window sprite SHALL carry no moon or sun of its own; by day its cloud SHALL float in the upper-left pane.
3. WHILE High_Contrast_Mode is on, THE Sky_Body SHALL be hidden with the window.


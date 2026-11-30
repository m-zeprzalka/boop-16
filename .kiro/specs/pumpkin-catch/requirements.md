# Requirements Document: PUMPKIN CATCH (game 4)

## Introduction

A timing game. Pumpkins roll along a shelf over a trapdoor above a basket; the child signals when a pumpkin is over the trapdoor and it drops in. The trapdoor is the window: what the child sees is exactly what the game judges. Its width is adjustable; no penalty for a miss, and every signal gets a visible answer. Best signal: press.

Feedback round 2 (bigger, slower, letters): the owner asked for much bigger pumpkins, a slightly bigger trapdoor, a roll that follows the therapist's Game speed, a big letter card to say in voice mode and the moon or sun drawn over everything else in the sky. Requirements 9 to 11 add them; 2.2 and 6.2 have the new sizes.

Feedback round: in play testing the game was too easy. The window was a glow far wider than the 24-px trapdoor and grew to the whole shelf after three misses, so a press far from the basket still pulled the pumpkin in. Requirements 2, 4 and 6 now make the trapdoor 2-3x wider and the only window, add a "now!" cue and a friendly hop on a miss, and keep every run completable with a help that never reaches past the trapdoor.

## Requirements

### Requirement 1: Catching

1. WHEN a `press` arrives while the pumpkin, taken back by the acceptance delay, is within the Catch_Window (the trapdoor), THE logic SHALL count one catch and SHALL start the next pumpkin at the left end of the shelf.
2. WHEN a `press` arrives outside the Catch_Window, THE logic SHALL count no catch, SHALL take nothing away, and SHALL let the pumpkin roll on (a try: Requirement 6.2).
3. THE logic SHALL ignore `release` and `hold`.
4. THE summary's repetition count SHALL be the caught pumpkins.
5. WHEN the catches reach the repetition target, THE logic SHALL start a celebration of 2,500 ms, after which the summary may show; a press during it SHALL end it at once and SHALL NOT count.
6. THE logic SHALL contain no fail state, no penalty and no timer that ends a run.

### Requirement 2: The trapdoor is the window, and every run can be completed

1. THE Catch_Window SHALL be exactly the trapdoor's span on the shelf: a press catches when the pumpkin's middle was within half the trapdoor's width of the trapdoor's middle when the signal started. The shelf is measured in the art px the scene draws it with (352 px), so the drawn trapdoor and the judged window match to the pixel.
2. THE trapdoor's width SHALL follow the therapist's Timing window (20-100 %, default 60 %): 48 px at 20 %, 80 px at 100 % and 64 px by default (40, 72 and 56 px before the bigger pumpkin; the first trapdoor was 24 px), a whole even number of px.
3. WHEN a press misses, THE trapdoor SHALL widen by 8 px (4 px on each side) for each of the first 2 misses in a row, at most 16 px. THE Catch_Window SHALL never reach past the trapdoor.
4. WHEN 3 misses in a row have happened, THE pumpkin SHALL roll on to the trapdoor and wait there (on its middle, or where it is when already over its right half) until the next press, which SHALL catch it.
5. WHEN a lap ends with no catch, THE pumpkin SHALL roll 1.25x slower, up to 12 s per lap; WHEN a pumpkin is caught it SHALL roll one step faster again, never faster than the lap of the therapist's Game speed (4.5 s at 100 %, Requirement 9.1), and the help (the wider trapdoor, the waiting) SHALL reset.
6. FOR ALL filter settings in the allowed ranges and all Timing windows, a one-signal player SHALL complete the run: each pumpkin needs at most 3 tries, one slowest lap and one more signal.
7. THE Timing window SHALL travel in the settings link (`win=N`).

### Requirement 3: Sound

1. A catch SHALL play a soft chime that rises with the count; the end SHALL play a short jingle; a miss SHALL play no sound.
2. EVERY sound SHALL go through the Shared_Beep_Player.
3. NO background music SHALL play.
4. The scene SHALL play no sound while the game is not running.

### Requirement 4: The scene

1. THE scene SHALL show a moonlit pumpkin patch (the shared sky, moon, hills, fence and lawn), a wooden shelf on posts, a trapdoor over a wicker basket, and the friendly ghost beside the basket.
2. THE scene SHALL draw the trapdoor exactly as wide as the Catch_Window that catches now, centred on the basket, a steady warm glow on the shelf over exactly its span with a small tick at each edge, and a small arrow at the trapdoor.
3. WHEN a pumpkin is caught, THE scene SHALL open the trapdoor (at the width it was caught through) and drop the pumpkin into the basket in 700 ms, and the ghost SHALL wave.
4. THE scene SHALL show the progress display "caught / total" with the pixel meter, and the caught pumpkins in the basket.
5. Reduced motion: no turning pumpkin, no drop, a still ghost, a still 2-px lift instead of the hop. High contrast: the HC palette, a solid accent bar with edge ticks for the window, an accent ring for the "now!" cue.

### Requirement 5: Cartridge

1. `apps/pumpkin-catch/` SHALL hold `cartridge.json`, `logic.ts`, `scene.ts`, `index.html` and `main.ts`, and SHALL import only from `skeleton/src/index.ts`.
2. THE cartridge SHALL appear on the shelf with no change to the console's discovery, shelf or flow code.
3. ALL text SHALL exist in EN and PL ("Pumpkin Catch" / "Łap Dynię", "Timing" / "Wyczucie czasu").

### Requirement 6: An answer to every signal

1. WHILE the pumpkin is over the trapdoor (a signal that starts now will catch it), THE scene SHALL light it up: the glowing pumpkin, a warm halo rising behind it over the shelf, the trapdoor's edging lit and the glow over it brighter; in high contrast an accent ring and a thicker accent bar. THE cue SHALL be steady: on as the pumpkin rolls on to the trapdoor, off as it rolls off, never flashing.
2. WHEN a press misses, THE scene SHALL make the pumpkin give a small friendly hop (an arc up to 8 px and down in 360 ms) while it rolls on; under reduced motion a still 2-px lift for the same time.
3. A miss SHALL play no sound, show no failure sign and change nothing but the help (Requirement 2.3, 2.4).
4. THE logic SHALL report the misses of the run (`missTotal`, which only grows), so the scene answers each one even when several updates come between two frames.

### Requirement 7: Tests and review

1. THE screenshot harness SHALL have a `pc-*` scenario (start, in the window, miss hop, catch, waiting) driven by the settings link and signals only, timed from a "play again" picked with a signal.
2. THE correctness properties of design.md SHALL be property tests with fast-check that never import Phaser, and the generic invariant tests SHALL cover PUMPKIN CATCH like every cartridge.

### Requirement 8: Day and night, and a fuller patch

1. WHILE the console's `theme` is `day`, THE scene SHALL draw the patch in the sun with the shared day art: a blue sky with no stars, the sun and its rays where the moon is, white clouds, hazy hills and sunlit trees, and butterflies over the lawn where the fireflies are at night; the rolling pumpkin, the trapdoor, the glow and the "now!" cue SHALL look as at night.
2. THE basket SHALL stand on the lawn under the trapdoor, with the ghost beside it; the patch SHALL have slow clouds, a tree at each edge behind the fence, little pumpkins, tufts and mushrooms on the lawn and a band of foreground grass, all clear of the shelf, the trapdoor, the basket and the ghost.
3. WHILE High_Contrast_Mode is on, THE scene SHALL draw its high-contrast art whatever the time of day, with no clouds, trees, tufts, mushrooms, fireflies or butterflies.
4. THE scene SHALL read the `theme` every frame; WHEN it changes while a pumpkin rolls, THE scene SHALL change its look only, never the logic state, the trapdoor's width, the pumpkin's place or a sound. The basket's place is drawing only: the catch window stays the trapdoor (Requirement 2.1).

### Requirement 9: Game speed and bigger pumpkins

1. THE pumpkin's roll SHALL follow the therapist's Game speed (`GameSettings.speed`, 40-160 %, default 100 %): one lap of the shelf takes 4,500 ms x 100 / speed (11,250 ms at 40 %, 2,813 ms at 160 %), never longer than the help's slowest lap (12 s). A missing speed SHALL be 100 %. THE speed SHALL change time only: the trapdoor, the help steps, the waiting and the count SHALL be the same at every speed, and every run SHALL complete at every speed (Requirement 2.6).
2. THE rolling pumpkin SHALL be 28 px square (twice the small pumpkin), round, ribbed and smiling, one `ink` outline, lit (`warmLight` face) or glowing (`cream` face) with an orange body in high contrast; it SHALL roll a quarter turn at a time and stand upright, smiling, while it is over the trapdoor. The falling and the caught pumpkins SHALL be the same big pumpkin.
3. THE basket SHALL hold three big pumpkins side by side (96 px wide), the "now!" halo SHALL stand round the big pumpkin (44 px), and the arrow over the trapdoor SHALL stay clear of the pumpkin at the top of its hop.
4. WHILE High_Contrast_Mode is on, THE basket SHALL be calm: a white body with thin black weave lines under an accent rim, the same shape (no checker of light and dark blocks).

### Requirement 10: The letter to say (voice mode)

1. WHILE `promptLetters` is true (the console sets it when the signal is the voice), THE scene SHALL show the shared Letter_Card over the trapdoor's arrow with the letter for the pumpkin rolling now: letter `caught + 1` of the run language's alphabet (EN A-Z, PL A, Ą, B ... Ż), wrapping after the last letter; a miss SHALL keep the letter; each catch SHALL move to the next letter. WHEN every pumpkin is caught, the card SHALL go.
2. THE Letter_Card SHALL show the letter in `kiro8` at glyph scale 4, `ink` on paper at least 7:1 at night, by day and in high contrast.
3. THE Letter_Card SHALL light up with the "now!" cue (cream paper in a gold frame with a steady warm glow) and rest (soft lavender paper) while the pumpkin is elsewhere; it SHALL change look at most once each time the pumpkin rolls on or off the trapdoor, never flashing.
4. THE logic SHALL judge and count exactly as without the card.

### Requirement 11: The moon and the sun on top

1. THE moon and its halo (by day the sun and its rays) SHALL be drawn over everything else in the sky: the clouds SHALL drift behind the halo or the rays and the face, never in front of them.
2. THE Letter_Card SHALL stay clear of the moon's halo (the moon stands a little further right, at x 244).


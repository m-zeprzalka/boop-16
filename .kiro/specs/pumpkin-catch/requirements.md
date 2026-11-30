# Requirements Document: PUMPKIN CATCH (game 4)

## Introduction

A timing game. Pumpkins roll along a shelf past a basket; the child signals when a pumpkin passes the basket and it drops in. Wide, adjustable window; no penalty for a miss. Best signal: press.

## Requirements

### Requirement 1: Catching

1. WHEN a `press` arrives while the pumpkin, taken back by the acceptance delay, is within the Catch_Window round the basket, THE logic SHALL count one catch and SHALL start the next pumpkin at the left end of the shelf.
2. WHEN a `press` arrives outside the Catch_Window, THE logic SHALL count no catch, SHALL take nothing away, and SHALL let the pumpkin roll on.
3. THE logic SHALL ignore `release` and `hold`.
4. THE summary's repetition count SHALL be the caught pumpkins.
5. WHEN the catches reach the repetition target, THE logic SHALL start a celebration of 2,500 ms, after which the summary may show; a press during it SHALL end it at once and SHALL NOT count.
6. THE logic SHALL contain no fail state, no penalty and no timer that ends a run.

### Requirement 2: Always completable

1. THE Catch_Window SHALL be the therapist's Timing window (20-100 %, default 60 %): at 100 % it spans 0.4 of the shelf.
2. WHEN a press misses, THE Catch_Window SHALL grow, and after 3 misses in a row it SHALL cover the whole shelf.
3. WHEN a lap ends with no catch, THE pumpkin SHALL roll 1.25x slower, up to 12 s per lap; WHEN a pumpkin is caught it SHALL roll one step faster again, never faster than 4.5 s per lap.
4. FOR ALL filter settings in the allowed ranges and all Timing windows, a one-signal player SHALL be able to complete the run.
5. THE Timing window SHALL travel in the settings link (`win=N`).

### Requirement 3: Sound

1. A catch SHALL play a soft chime that rises with the count; the end SHALL play a short jingle; a miss SHALL play no sound.
2. EVERY sound SHALL go through the Shared_Beep_Player.
3. NO background music SHALL play.
4. The scene SHALL play no sound while the game is not running.

### Requirement 4: The scene

1. THE scene SHALL show a moonlit pumpkin patch (the shared sky, moon, hills, fence and lawn), a wooden shelf on posts, a trapdoor over a wicker basket, and the friendly ghost beside the basket.
2. THE scene SHALL show the Catch_Window as a steady warm glow on the shelf, as wide as the window that catches now, and a small arrow at the trapdoor.
3. WHEN a pumpkin is caught, THE scene SHALL open the trapdoor and drop the pumpkin into the basket in 700 ms, and the ghost SHALL wave.
4. THE scene SHALL show the progress display "caught / total" with the pixel meter, and the caught pumpkins in the basket.
5. Reduced motion: no turning pumpkin, no drop, a still ghost. High contrast: the HC palette and a solid accent bar for the window.

### Requirement 5: Cartridge

1. `apps/pumpkin-catch/` SHALL hold `cartridge.json`, `logic.ts`, `scene.ts`, `index.html` and `main.ts`, and SHALL import only from `skeleton/src/index.ts`.
2. THE cartridge SHALL appear on the shelf with no change to the console's discovery, shelf or flow code.
3. ALL text SHALL exist in EN and PL ("Pumpkin Catch" / "Łap Dynię", "Timing" / "Wyczucie czasu").

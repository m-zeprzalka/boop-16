# Requirements Document: MAGIC POT (game 5)

## Introduction

A choosing game for one-switch scanning. The friendly ghost wishes for an ingredient (a big picture in a thought bubble); a warm light moves from cubby to cubby of the ingredient cupboard; the child gives the signal when the wanted ingredient is lit and it hops into the cauldron. It trains the skill behind single-switch communication (AAC) and the console's own scanning menu. No penalty for a wrong choice, help after misses, and every run can be completed with one signal. Best signals: press, sound, motion.

Feedback round (the name, the cubbies): the game was first called Potion Pot. The owner renamed it Magic Pot (PL "Magiczny Kociołek"), because the word "potion" has a bad association, and asked for the ingredients to sit in the middle of their cubby windows instead of standing on the bottom edge. Requirement 9 now names the new id, folder, label picture and screenshot scenario; Requirement 6.8 places the ingredients. Like every game, its sounds are now softer (Requirement 8.4).

## Glossary

- **Cubby**: one of the four places of the ingredient cupboard; an open cubby holds one ingredient, a shut one has a little door.
- **Slot**: an open cubby in scan order, left to right (0 to 3).
- **Wish**: the ingredient the ghost wants now, shown in the thought bubble.
- **Light**: the scanning highlight; exactly one slot is lit during a scan.
- **Dwell**: how long the light stays on one slot.

## Requirements

### Requirement 1: Choosing

1. WHEN a `press` arrives during a scan, THE logic SHALL judge the slot that was lit `acceptanceDelayMs` before it (when the signal started).
2. WHEN the judged slot holds the Wish, THE logic SHALL count one ingredient in the pot and start the brew: the ingredient hops into the cauldron in 700 ms, the potion takes its colour as it lands, and the next Wish follows 1,600 ms after the pick.
3. WHEN the judged slot holds another ingredient, THE logic SHALL count a miss (a try), SHALL take nothing away, and SHALL leave the ingredient where it is.
4. WHEN a `press` arrives before the scan of a Wish began (nothing was lit), during a brew or during the finale, THE logic SHALL ignore it.
5. THE logic SHALL ignore `release` and `hold`.
6. THE summary's repetition count SHALL be the ingredients in the pot.
7. WHEN the ingredients in the pot reach the repetition target, THE logic SHALL play the finale for 3,200 ms after the last brew, after which the summary may show.
8. THE logic SHALL contain no fail state, no penalty and no timer that ends a run.

### Requirement 2: The scan

1. EACH Wish SHALL start with 1,000 ms in which the Wish and the new ingredients appear and nothing is lit; THEN the Light SHALL start on the leftmost slot.
2. THE Light SHALL move left to right over the open slots only, one at a time, and wrap round to the first.
3. THE Dwell SHALL follow the therapist's game speed (40-160 %, default 100 %): `2000 * 100 / speed` ms, so 5,000 ms at 40 %, 2,000 ms at 100 % and 1,250 ms at 160 %.
4. WHILE no signal comes, THE Light SHALL change at most once per 1.25 s; nothing on screen SHALL flash more than 3 times per second.

### Requirement 3: The shelf

1. Wish `r` (from 0) SHALL open `min(4, 2 + floor(r / 2))` cubbies; the others SHALL be shut.
2. EVERY shelf SHALL hold different ingredients with different first letters in the run's language, the Wish among them.
3. THE Wishes SHALL follow the order pumpkin, apple, star, candy, mushroom, acorn and round again, so two Wishes in a row differ; THE Wish's slot SHALL vary from Wish to Wish.
4. THE shelf SHALL depend only on the Wish number and the language, so a run is the same each time.

### Requirement 4: Help, and every run can be completed

1. WHEN a Wish has had 1 miss, THE scene SHALL make the Wish's ingredient shine: a steady soft glow behind it, two gold sparkles beside it, and it SHALL stand 2 px taller.
2. WHEN a Wish has had 2 misses, THE Light SHALL stay twice the Dwell on the Wish's slot.
3. WHEN a Wish has had 3 misses, THE Light SHALL go to the Wish's slot and stay there until the next press, which SHALL pick it; THE other open cubbies SHALL dim.
4. THE help SHALL never pick a slot that was not lit when the signal started.
5. THE help SHALL start again with each new Wish.
6. FOR ALL filter settings in the allowed ranges and all game speeds, a one-signal player pressing at any rhythm SHALL complete the run: each Wish needs at most 3 tries and one more signal.

### Requirement 5: Letters, numbers and words

1. WHILE `stepReveal` is `letters`, EVERY open cubby SHALL have a label card with the first letter of its ingredient in the run's language, and THE bubble SHALL show the Wish's letter beside its picture.
2. WHILE `stepReveal` is `numbers`, THE label cards SHALL show the cubby numbers from 1 and THE bubble the Wish's number.
3. WHILE `promptLetters` is on, THE bubble SHALL show the Wish's word in the run's language under its picture (EN pumpkin, apple, star, candy, mushroom, acorn; PL dynia, jabłko, gwiazdka, cukierek, grzybek, żołądź).
4. EVERY letter, number and word SHALL be drawn in `kiro8` at glyph scale 2, ink on cream (at least 7:1).

### Requirement 6: The scene

1. THE scene SHALL show the moonlit garden (the shared sky with the moon above the clouds, hills, trees and the cottage), the cauldron with its potion, the friendly ghost beside it, a thought bubble over the ghost with the Wish drawn twice as big as on the shelf, the progress display "ingredients / total" with the pixel meter, and the ingredient cupboard across the bottom.
2. THE lit cubby SHALL glow warm inside with a gold frame; a shut cubby SHALL show its door.
3. WHEN an ingredient is picked, THE thought bubble SHALL go, the ingredient SHALL hop out of its cubby in an arc into the cauldron in 700 ms, the potion SHALL splash and take its colour as it lands, and the ghost SHALL wave; THE next Wish SHALL come with a new bubble.
4. WHEN a press misses, THE judged ingredient SHALL wiggle side to side for 480 ms and stay; under reduced motion a still 2-px nudge for the same time.
5. THE finale SHALL turn the potion into a rainbow, grow a rainbow out of the cauldron that arches over the garden down behind the cupboard, light every open cubby, let a few sparkles drift down, put a witch's hat on the ghost with a little puff of sparkles and let it do a happy loop.
6. Reduced motion: no arc for the hop, no bubble loop, no drifting clouds, a still ghost; the rainbow and the hat appear at once. High contrast: the four HC colours, no hills, trees, cottage, clouds or dither, clear high-contrast versions of the cupboard, the cauldron, the ingredients and the hat.
7. THE scene SHALL read the view settings every frame; WHEN the look changes, IT SHALL change textures only, never the game state, the light or a sound.
8. EVERY ingredient SHALL sit in the middle of its cubby's window, its picture's ink centred both ways to the pixel (not on the cubby's floor), clear of the lit cubby's frame even when it stands 2 px taller or wiggles; THE shine SHALL be centred on it; THE Wish's big picture SHALL be centred the same way in its place in the thought bubble, at night, by day and in high contrast.

### Requirement 7: Day and night

1. WHILE the console's `theme` is `day`, THE scene SHALL draw the garden in the sun with the shared day art: a blue sky with no stars, the sun and its rays above white clouds, hazy hills, sunlit trees and the cottage by day; the cupboard, the cauldron, the ghost, the ingredients and the bubble SHALL look as at night.
2. High contrast SHALL win over the day.

### Requirement 8: Sound

1. A pick SHALL play a soft boing; the landing SHALL play a soft two-note chime that rises with the count; the finale SHALL play one short jingle of at most 8 notes and 2,500 ms; a miss SHALL play no sound.
3. THE sounds SHALL come from comparing two states, so a frame that spans several updates still plays each sound once.
2. EVERY sound SHALL go through the Shared_Beep_Player. No sound SHALL mark the moving Light, so the game's own sound never mutes the microphone while the child waits for the Light.
4. EVERY sound SHALL be soft, never loud: the boing at `GAME_SOUND_GAIN.boing`, the chime at `GAME_SOUND_GAIN.chime` and the jingle at `GAME_SOUND_GAIN.jingle` of the volume, through the shared `playGameBeep` and `playGamePhrase`.

### Requirement 9: Cartridge

1. `apps/magic-pot/` SHALL hold `cartridge.json`, `logic.ts`, `scene.ts`, `index.html` and `main.ts`, and SHALL import only from `skeleton/src/index.ts`.
2. THE cartridge SHALL appear on the shelf with no change to the console's discovery, shelf or flow code, with its own 22 x 16 label picture (`labelArt` `magicpot`: the cauldron with a bubbling brew).
3. THE title and the goal SHALL exist in EN and PL ("Magic Pot" / "Magiczny Kociołek", "Choosing (scanning)" / "Wybieranie (skanowanie)").
4. EVERY place that names the game SHALL say Magic Pot: the title, the page title, the guide, the READMEs, the steering, the cartridge id and folder (`magic-pot`), this spec's folder, the label picture key (`magicpot`) and the screenshot scenario (`mp-*`). Names inside the code and the art that describe the brew in the cauldron (`potionSprite`, `PotionColour`, `POTION_BUBBLE_ANIM`, `POTION_SPLASH_ANIM`, the state's `potion` colour) MAY keep the word.

### Requirement 10: Tests and review

1. THE correctness properties of design.md SHALL be property tests with fast-check that never import Phaser; THE generic invariant tests SHALL cover MAGIC POT like every cartridge.
2. THE screenshot harness SHALL have an `mp-*` scenario driven by the settings link and signals only.

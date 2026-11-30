# Requirements Document: GHOST GLIDE (game 5)

## Introduction

A holding and timing game, much simpler than a flappy-bird game. The friendly ghost glides to the right over the autumn landscape; while the signal is on it rises gently, when the signal is off it drifts down and lands softly. The child lifts it to touch paper lanterns that float in at different heights, one per repetition. Nothing to crash into, no losing; a missed lantern comes back and waits. Best signals: press, sound (blowing was withdrawn on 2026-11-30: blowing hard can make a child dizzy; see console-shell Requirement 34). With the voice each lantern shows a letter to say.

## Glossary

- **Ghost_Height**: the ghost's centre in art px above its rest on the lawn, 0 to 120.
- **Lift**: the ghost rises while a press is open, and after any press at least until it is 24 px above where the press found it.
- **Glow**: the lit disc round a lantern; its radius is the catch window.
- **Catch**: the Glow touches the ghost's body (a disc of radius 14 round its centre) while the ghost is Armed.
- **Armed**: a press has come since the last Catch.

## Requirements

### Requirement 1: Flying

1. WHILE a press is open, THE ghost SHALL rise; WHEN a press arrives, THE ghost SHALL rise at least 24 px above its height at that press, even when the press ends sooner.
2. WHILE nothing lifts the ghost, THE ghost SHALL sink at 28 px/s and land on the lawn; landing SHALL be a rest, with no penalty and no sound.
3. THE ghost's speed SHALL ease towards its target speed (time constant 180 ms), and THE Ghost_Height SHALL stay between the lawn (0) and the ceiling (120 px), below the progress display.
4. THE rise speed SHALL be the highest lantern's height divided by the hold threshold, between 20 and 40 px/s, so a longer hold threshold asks for longer holds.
5. THE ghost SHALL fly forward at 44 px/s times the therapist's game speed (40-160 %, default 100 %); the speed SHALL NOT change the rise or the fall.
6. THE logic SHALL advance time in steps of at most 20 ms, so a long frame never carries the ghost through a lantern.

### Requirement 2: Lanterns

1. ONE lantern at a time SHALL float in from just past the right edge, at a height from the wave low (50 px), middle (78 px), high (106 px), middle, then again.
2. THE lowest level SHALL be out of reach of a resting ghost with the widest Glow, and within reach of one tap with the narrowest Glow; THE highest level SHALL be within reach of the ghost at its ceiling.
3. THE Glow radius SHALL follow the therapist's Timing window: 20 px at 20 %, 30 px at 100 %, 25 px at the default 60 %, a whole px.
4. WHEN the Glow touches the ghost's body while the ghost is Armed, THE logic SHALL count one Catch, SHALL disarm the ghost and SHALL remove the lantern.
5. WHEN a lantern has been caught, THE next lantern SHALL float in only once a new press arrives or the ghost has landed.
6. THE summary's repetition count SHALL be the Catches.

### Requirement 3: No penalty, and every run can be completed

1. WHEN a lantern's Glow passes left of the ghost's body without a Catch, THE logic SHALL count a try (`missTotal`), take nothing away, and SHALL turn the lantern back to wait 12 px in front of the ghost.
2. WHILE a lantern returns or waits, IT SHALL drift towards the ghost's height at 16 px/s, never below the lowest level or above the highest level.
3. FOR ALL filter settings in the allowed ranges, all Timing windows and all game speeds, a one-signal player SHALL complete the run within a bounded play time per lantern.
4. THE logic SHALL contain no fail state, no penalty, no obstacle and no timer that ends a run.
5. WITH no press, THE ghost SHALL land and no lantern SHALL ever be caught.

### Requirement 4: Letters and reveals

1. WHILE `promptLetters` is on, EVERY lantern SHALL show the letter of its number in the console language's alphabet (EN A-Z, PL with its 32 letters), wrapping past the end.
2. WHILE `promptLetters` is off, A lantern SHALL show the therapist's step reveal (a letter or its number), or a friendly face when the reveal is `none`.
3. THE label SHALL be kiro8 in ink on the lit paper at glyph scale 2 (scale 1 for a three-digit number), at least 7:1 against the paper.

### Requirement 5: Sound

1. A Catch SHALL play a soft two-note chime that rises with the count; the end SHALL play one short jingle; a try and a landing SHALL play no sound.
2. NO sound SHALL start while a press is open: a chime waits for the release, and the finale starts after the last Catch once no press is open.
3. EVERY sound SHALL go through the Shared_Beep_Player; NO background music SHALL play.

### Requirement 6: The celebration

1. WHEN the last lantern is caught and no press is open, THE logic SHALL start the finale: the flight slows to a stop in 1,500 ms, the jingle plays once, and after 3,000 ms the summary may show.
2. WHEN a press arrives during the finale, THE logic SHALL make the summary ready at once and SHALL NOT count it.
3. THE scene SHALL land the ghost and make it wave, and SHALL float the gathered lanterns (up to 12) up into the sky, where they stay, glowing and steady.

### Requirement 7: The scene

1. THE scene SHALL draw the shared autumn world in parallax layers (sky, stars, clouds, the moon or the sun, far hills with the cottage, near hills, trees, pumpkin patches, the fence, the lawn, foreground grass); THE moon or the sun SHALL always be drawn over the clouds.
2. THE scene SHALL draw the HD ghost at the logic's column and height (take-off, rising, gliding down with a bell-shaped hem, landing squash, resting float), with a soft shadow on the lawn that shrinks as it rises.
3. THE scene SHALL draw the lantern at exactly the logic's place, its Glow rim at exactly the Glow radius, brighter from the moment the lantern is over the ghost's column until it is caught (steady, switched on once, never flickering as it turns back).
4. WHEN a lantern is caught, a small puff of stars SHALL mark the spot and the lantern SHALL join a trail of the last three lanterns floating behind the ghost.
5. THE scene SHALL show the progress display "caught / total" with a small lantern icon and the pixel meter.
6. Reduced motion: no particles, no cloud drift or star twinkle, still far layers, still poses (no take-off or landing squash), the trail without lag, the celebration's lanterns placed at once. High contrast: the HC palette, no dither, hills, clouds, trees or decoration, the Glow one accent ring.
7. WHILE the console's `theme` is `day`, THE scene SHALL draw the day world (blue sky, no stars, the sun and its rays, white clouds, sunlit hills and trees, butterflies); the lantern and the Glow SHALL read on the day sky. THE scene SHALL read the look every frame and change only textures when it changes.
8. NOTHING SHALL change brightness more than 3 times per second.

### Requirement 8: Cartridge

1. `apps/ghost-glide/` SHALL hold `cartridge.json`, `logic.ts`, `scene.ts`, `tiles.ts`, `index.html` and `main.ts`, and SHALL import only from `skeleton/src/index.ts` and its own files.
2. THE cartridge SHALL appear on the shelf with no change to the console's discovery, shelf or flow code, with its own label picture (`glide`).
3. ALL text SHALL exist in EN and PL ("Ghost Glide" / "Lot Duszka", "Holding and timing" / "Utrzymanie i wyczucie czasu").

### Requirement 9: Tests and review

1. THE correctness properties of design.md SHALL be property tests with fast-check that never import Phaser, and the generic invariant tests SHALL cover GHOST GLIDE like every cartridge.
2. THE screenshot harness SHALL have a `gg-*` scenario (start, rising, catch, waiting, celebration) driven by the settings link and signals only.

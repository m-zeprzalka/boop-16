# Requirements Document: the sticker album and animals on the plates

## Introduction

A motivating feature for the children. Every finished game earns a cute animal sticker, and a sticker album on the TV shows the ones collected so far, with the silhouettes of those still to come. The same 24 animals can also appear on the game plates as a third kind of reveal, next to letters and numbers: an animal on Ghost Hop's clouds, Candle Keeper's lantern tags, Ghost Glide's lanterns and Magic Pot's cubby cards, and, with the voice, the animal to name on the Music Box and Pumpkin Catch cards. Letters stay the default.

The owner asked for it in these words: "the sticker album I would definitely add; plus a hidden feature: the plates can show letters, numbers and a third option, animals/stickers. Letters stay the default." Nothing about the one-signal rules changes: a sticker is a reward, never a condition, and the album is opened and turned with clicks on the games list only.

## Glossary

- **Animal**: one of the 24 animals (`ANIMAL_IDS`: cat, dog, owl, bat, fox, hedgehog, frog, rabbit, bear, squirrel, mouse, duck, fish, turtle, snail, ladybug, butterfly, bee, pig, cow, sheep, chick, horse, deer), each with an EN and a PL name.
- **Sticker**: an animal on its die-cut paper: the picture, a 2-px paper border that follows its outline, one outline round it.
- **Plate**: what a game shows a reveal on: a Reveal_Cloud, a Lantern_Tag, a paper lantern, a cubby's label card, a Letter_Card.
- **Animal reveal**: the reveal of `stepReveal: 'animals'`, written `animal:<id>`; a plate draws the animal, never the words.
- **Album**: the stickers earned on this device, each animal at most once, kept by the settings store.
- **Finished game**: a run whose target was reached (`isComplete`).

## Requirements

### Requirement 1: The animal stickers

1. THE art module SHALL draw 24 different animals in code on a 16 x 16 grid, cute and round, never scary, each with one 1-px `ink` outline, its shade on the lower-right edges (light from the top-left) and `ink` details (eyes).
2. THE animals SHALL use the console tokens, the warm tones and four sticker tone groups (pink, cherry, leaf green, ash grey; `STICKER_TONES`) only, and SHALL look the same by day and at night.
3. EVERY animal SHALL have a high-contrast drawing in black, white, yellow and orange only, with the same silhouette: one white shape with `ink` details; with an `ink` outline on a light plate and a white edge on a dark one.
4. EVERY animal SHALL have a die-cut sticker 22 x 22 (a `cream` paper border at least 2 px round it with a `lavender` shade on its lower-right rim, and one `ink` outline; in high contrast black paper with a white edge) and a silhouette for its empty place (flat `lavender` with a dotted `lilac` rim; in high contrast a white dotted rim).
5. EVERY animal SHALL have an EN and a PL name in I18n (`animal.<id>`), and every glyph of every name SHALL be in Olinek Pixel.
6. Pictures SHALL be scaled only by whole numbers: 2x (32 art px) on a big plate and in the album, 1x on a lantern or a cubby card, 3x for a new sticker on the completion where the box has room.

### Requirement 2: Animals on the plates

1. THE step reveal SHALL have a fourth value, `animals` (`reveal=animals` in the link, the chip "Animals" / "Zwierzęta" in Advanced); `letters` SHALL stay the default, and an unknown value SHALL decode as `letters`.
2. `revealAt('animals', language, i)` SHALL be the animal reveal of animal `(i - 1) mod 24` in `ANIMAL_IDS` (step 1 the cat), the same in both languages.
3. WHILE the reveal is `animals`, Ghost Hop's clouds, Candle Keeper's lit tags, Ghost Glide's lanterns and Magic Pot's cubby cards (the cat on the first cubby, the dog on the second, ...) SHALL show the animal instead of a letter: at 2x on a cloud and a tag, at 1x on a lantern and a card, centred on its ink, wholly on the plate.
4. An animal SHALL never change a plate's size: the cloud and the tag of one letter, the Letter_Card, a cubby card no wider than a letter's, the row's and the path's reserved slots unchanged.
5. WHILE the voice is the signal (`promptLetters`) and the reveal is `animals`, the Music Box and Pumpkin Catch cards and Ghost Glide's lanterns SHALL show the animal to name instead of the letter to say; with any other reveal, the letter as before.
6. An alphabet game (`defaultRepetitions: 'alphabet'`) with the automatic length SHALL show every animal once (24 steps).
7. WHAT a reveal says (`revealWords`) SHALL be the animal's name for an animal reveal and the text itself otherwise; the Music Box, Pumpkin Catch and Ghost Glide `sayPrompt` SHALL give it, so the read-aloud key says "Say Fox!" / "Powiedz Lis!", never the reveal's code.
8. THE games' rules SHALL not change: every game SHALL still be completable with one signal for any filters, with animals too.

### Requirement 3: Earning a sticker

1. WHEN a run reaches its target (the logic's `isComplete` turns true), THE console SHALL earn one sticker for the album, once per run, even while the game's ending still plays.
2. THE sticker SHALL be a random one of the animals still missing; the album SHALL never hold an animal twice or an unknown one.
3. A full album SHALL earn nothing more and the completion SHALL show its usual message.
4. A run ended early with End SHALL earn nothing; Play again SHALL start a new run that can earn the next sticker.
5. THE completion SHALL show the new sticker with a calm happy moment: the ghost beside the sticker, "New sticker!" / "Nowa naklejka!" and the animal's name, two steady sparkles; the sticker settles 4 art px up into place once (not under reduced motion). Nothing SHALL flash.

### Requirement 4: The album on the TV

1. A wall key with a sticker book (the size and style of the language key, DOM-mirrored, at least 44 CSS px, clear of every other key) SHALL open the album on the TV over the games list, and close it again; it SHALL be pressed in (gold) while the album is open.
2. THE album SHALL show its title, a paper page with a place for every animal of the page in the album's fixed order (the sticker and its name; the silhouette and "?" while it is missing) and a row of buttons: the previous page, the page number, the next page (round and round) and Close.
3. Nothing in the album SHALL move or turn by itself; clicks, taps and the keyboard (the arrow keys between its buttons, Escape closes it) only. A click on a game on the shelf SHALL close it and start the game.
4. Every button SHALL be at least 44 CSS px and apart; every name SHALL fit its place; the names SHALL be at least 16 CSS px; at least four stickers at 2x SHALL fit a page on every supported window.
5. The album key SHALL work only on the games list (a game owns the TV); it SHALL be hidden on the big screen like the other wall keys.
6. High contrast: a black page with a white frame, white names; day and night: the TV's own look.

### Requirement 5: Kept on this device only

1. THE album SHALL be kept by the settings store alone, under its own key (`skeleton-key.stickers`), as the animal ids separated by commas; nothing personal, nothing else.
2. Unknown ids, blanks and repeats in the stored text SHALL be dropped; a storage that is missing or throws SHALL never stop the console.
3. THE settings' Advanced section SHALL show how many stickers this device holds ("Stickers collected on this device: 5 of 24.") and "Clear the sticker album" with a confirmation ("Yes, clear" / "Cancel"); a confirmed clear SHALL empty the album at once, on the TV too.

### Requirement 6: Verification

1. Unit and property tests SHALL cover the art (sizes, palette, outline, high contrast, day/night), the reveals (the order, the plates' sizes, the animal on the plate), the album (read back, earn, pages), the layout (Property 3) and the controller (one sticker per finished run).
2. THE screenshot harness SHALL shoot the animals on Ghost Hop's clouds and Candle Keeper's tags (`gh-reveal-animals`, `ck-reveal-animals`).

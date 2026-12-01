# Design Document: the sticker album and animals on the plates

## Overview

Two features share one set of art. **The animal stickers**: 24 cute animals drawn in code. **Animals on the plates**: a fourth step reveal, `animals`, that puts an animal where a game shows a letter or a number. **The sticker album**: every finished game earns a new sticker, and a wall key opens the album on the TV.

```
skeleton/src/art/stickers.ts          the animals: drawings, high contrast, sticker, silhouette, plate pixels (pure)
skeleton/src/art/game-palette.ts      STICKER_TONES: the few colours the animals need beyond the game palette
skeleton/src/art/scene-layout.ts      revealAt('animals'), animalReveal, animalOfReveal, animalAt
skeleton/src/art/*-tiles.ts, letter-card.ts, night-world.ts, apps/ghost-glide/tiles.ts
                                      every plate draws an animal reveal (same plate size)
skeleton/src/session/sticker-album.ts the album: read, write, earn, pages, revealWords (pure)
skeleton/src/settings/settings-store.ts   the album's text under `skeleton-key.stickers` (this device only)
skeleton/src/console/art/album-layout.ts  planAlbum: the album on the 320 x 240 TV (pure)
skeleton/src/console/art/layout.ts    the third wall key, `regions.album`
skeleton/src/console/console-controller.ts  earnSticker once per finished run; the completion carries it
skeleton/src/console/console-scene.ts the album key, the album on the TV, the new sticker on the completion
skeleton/src/console/boot.ts          loads, earns, saves and clears the album
skeleton/src/console/therapist-panel-view.ts  "Sticker album" in Advanced: the count, "Clear the sticker album"
```

## The animals

Each animal is a 16 x 16 grid of material characters, drawn once (`ART` in `stickers.ts`). `animalSprite(id, highContrast, onDark)` finishes every drawing the same way, so 24 animals share one style:

1. **Outline**: every opaque pixel with a transparent neighbour (or the grid's edge) becomes `ink`. The drawing is the silhouette; the outline is never drawn by hand, so it is always one pixel and always closed.
2. **Shade**: a body pixel whose right or lower neighbour is the outline takes its material's shade tone (`SHADE`: pumpkin to ember, cream to lavender, leaf to leaf deep, ...). Light comes from the top-left, as everywhere in the design system.
3. **Details**: a small legend of detail characters that are never shaded: `*` ink (eyes, noses, spots, stripes), `+` a cream glint in an eye, `!` a rose blush, `%` a deep-rose nose, `$` gold, `&` pumpkin, `^` dark wood (spines, a mane, a shell's spiral), `~` lavender, `=` cream, `:` ember.

High contrast is its own drawing of the same grid: the body one white shape, details `ink`, an `ink` line where two body materials meet (a muzzle, an ear, a belly), and accents in yellow (gold things: a beak, a bee, a chick) or orange (a fox, a cat, a ladybug, a squirrel). Its outline is `ink` on a light plate (a white cloud, card or lantern) and white on a dark one (`onDark`: the black high-contrast tag, the black sticker paper), so the whole silhouette always shows.

### Decisions

1. **16 x 16, shown at 2x.** A 16-px grid is the classic size for a readable creature; at 2x (32 art px) an animal on a cloud, a tag or a letter card is a little larger than the 28-px letter it replaces, and its pixels are as chunky as the letter's font pixels (4 art px). At 1x it fits the lit paper of Ghost Glide's lantern and a 22-px cubby card, where letters are bold at 2 (14 px). Never scaled by a fraction.
2. **Sticker tones.** The 32-colour game palette has no pink, no true red, no day-proof green and no grey. Four small groups (`STICKER_TONES`: rose deep, rose, rose light; cherry; leaf deep, leaf, leaf light; ash deep, ash) use capital-letter characters that no game sprite uses, and `gameTextureData` carries them in every texture's palette, so any plate can hold its animal. They are the same by day and at night; the animals use no moss, stone or night-sky token (those change by day), so a sticker never changes with the look.
3. **The die-cut sticker.** `stickerSprite` grows the silhouette by a rounded 2-px paper border, shades the paper's lower-right rim `lavender`, and outlines it in `ink`: 22 x 22. High contrast: black paper with a white edge.
4. **Silhouettes, not empty boxes.** A missing sticker's place shows the animal's shape (flat `lavender` with a dotted `lilac` rim) and "?": the child sees who is still to come.

## Animals on the plates

A reveal stays a string. `revealAt('animals', language, i)` returns `animal:<id>` for animal `(i - 1) mod 24` (step 1 the cat). Every function that draws or measures a plate asks `animalOfReveal(text)` first:

| Plate | Function | Animal |
|---|---|---|
| Ghost Hop's Reveal_Cloud | `revealCloud(text, withText, highContrast)`, `revealCloudWidth` | 2x, centred across and on the big letters' cap height; the cloud of one letter (50 px) |
| Candle Keeper's Lantern_Tag | `lanternTagSprite`, `lanternTagWidth`, `tagRevealStyle` | 2x on the warmed plank (grain and nails kept 2 px clear); high contrast the white animal with a white edge on the black plate; the tag of one letter (40 px) |
| Ghost Glide's lantern | `lanternLabelSprite(label, highContrast)`, `lanternLabelOffset` | 1x on the lit paper (no face) |
| Magic Pot's cubby card | `labelCardSprite(text, highContrast)` | 1x on a cream card 22 px tall (about 24 px wide) |
| The Letter_Card (Music Box, Pumpkin Catch) | `letterCardSprite(letter, look, highContrast)` | 2x in the card's body |

`plateAnimal(id, scale, highContrast, onDark)` gives the pixels from the top-left of the animal's ink box, so every plate centres an animal by its ink. The rows' and paths' reserved slots (`rowLayout`, `candlePathLayout`) include the animals in their widest-reveal search; an animal is never wider than a letter's plate, so nothing moves.

Game logic: Ghost Hop, Candle Keeper, Ghost Glide and Magic Pot keep `animals` as their run's reveal. Magic Pot labels each open cubby with the animal of its place (`tagFor`: the cat on the first, the dog on the second), as numbers label them 1 to 4. With the voice (`promptLetters`) Music Box and Pumpkin Catch fix `promptAnimals` at create (`settings.stepReveal === 'animals'`) and `promptLetter` gives the animal to name; Ghost Glide's `lanternLabel` gives the animal too. The rules, the counting and the one-signal invariants are unchanged (the shared arbitraries now include `animals`). An alphabet game shows every animal once (`repetitionTargetFor`: 24).

`revealWords(reveal, lang)` (`sticker-album.ts`, with the names from I18n) is what a reveal says: "Fox" / "Lis" for an animal, the text itself for a letter or a number. The games' `sayPrompt` (Music Box, Pumpkin Catch, Ghost Glide) returns it, so the read-aloud key on the instructions says "Say Fox!" after the sentence; the voice sentences of the Music Box and Pumpkin Catch ask for "what is on the card", true for a letter and for an animal.

## The album

`sticker-album.ts` (pure): the album is the list of earned animal ids, in the order earned, each at most once. `parseStickerAlbum` drops unknown ids, blanks and repeats; `formatStickerAlbum` writes the ids with commas. `earnSticker(album, random)` adds one of the missing animals (`missing[floor(random * n)]`, any bad number counts as 0) and earns nothing when the album is full. `albumPage(album, page, perPage)` lays the 24 places out in the album's fixed order, so every sticker has its own place, like a real sticker book; pages wrap round.

### Earning

The controller gets `earnSticker?: () => AnimalId | null` from boot. In `stepGame`, the first time a run's logic reports `isComplete`, it calls it once (`runFinished`, reset by every new run) and keeps the result for the completion view (`setCompletion({ ..., sticker })`). So the sticker is earned when the target is reached, even if End is pressed while the game's ending still plays, and a run ended early earns nothing. Boot's `earnSticker` picks with `Math.random()`, writes the album through the settings store, hands it to the scene and refreshes the panel.

### The completion

`drawNewSticker` replaces the completion's message when the run earned a sticker: the ghost (2x where the box has room) beside the sticker (3x where the box has room, else 2x), "New sticker!" (title, cream) and the animal's name (heading, gold) under them. On a phone, where the dialog is short, the words stand beside the sticker. Two steady gold sparkles at the sticker's corners; the sticker settles 4 art px up into place over 400 ms on the idle clock (`STICKER_SETTLE_MS`), once, not under reduced motion. No new animation spec: the move is a one-time settle of an unchanged picture, never a brightness change.

### The album key and the album on the TV

The third wall key (`regions.album`, `placeToggles` in `layout.ts`) has the size and style of the day/night and language keys. Landscape: left of the day/night key over the stacked day/night and language keys (or the three side by side in a short band), so the lamp keeps its place under the language key. Portrait: left of the day/night key in the top-right corner; the bunting hangs between the language key and the album key. Big screen: hidden, like every wall key. Its picture is a sticker book drawn on the art grid: a pumpkin cover with an ember spine and a gold edge, cream pages under it, a cream sticker with a gold star on the cover; pressed in on a gold face while the album is open. Accessible name: "Sticker album: 5 of 24 stickers" / "Close the sticker album".

`planAlbum(tv, cssPerArt, names, closeLabel)` (pure) sets the album on the 320 x 240 TV: the title in the title role, a paper page (the plaque look), a grid of places and a row of buttons: the previous page, the page number, the next page, Close (each at least 44 CSS px). It puts as many 2x stickers on a page as fit with every name whole: the names in the heading role where the widest name of the language fits a place, else the caption role. 1280 x 720: two rows of six (2 pages); a phone: two rows of three (4 pages).

The scene keeps `albumOpen` and the page: the key opens it only on the games list; going into a game closes it. The arrow keys move between its buttons and Escape closes it; the arrows of the previous and next buttons are drawn as chunky pixel triangles. Collected places show the sticker and the name in `ink`; missing ones the silhouette and "?" in `plum`. High contrast: the black page with a white frame, white names, the stickers on black paper with white edges.

## Storage and the settings

The settings store keeps the album under `skeleton-key.stickers` (`readStickerAlbumText`, `writeStickerAlbumText`); the storage object comes from boot as for the settings and the tutorials, and every failure is swallowed. The one-signal rules' privacy line names it: animal ids only, nothing personal. Advanced has a "Sticker album" section: the count on this device, a one-line description, and "Clear the sticker album" with the same confirmation pattern as "Reset to default settings" ("Yes, clear" in the danger look, "Cancel"); the button is disabled while the album is empty. The album is not a setting: it never travels in the link and Reset does not clear it.

## Correctness properties

1. **Animal reveals** (`tests/property/animal-reveals.property.test.ts`): step `i` shows animal `(i - 1) mod 24` in both languages; no letter or number reads as an animal; every plate keeps its size; the whole animal lands on the plate; the row's and the path's slots hold it; `revealWords` names it.
2. **The album** (`tests/property/sticker-album.property.test.ts`): it reads back what it wrote; it never holds an unknown or repeated id; a finished game adds exactly one missing sticker until the album is full; 24 finished games fill an empty album with each animal once; its pages show every animal once, in order, marked collected exactly when it is in the album.
3. **The album on the TV** (`tests/property/album-layout.property.test.ts`): on every supported window and in both languages it lies on the TV, its buttons are at least 44 CSS px and apart, at least four 2x stickers fit a page, every place holds its sticker and its whole name, the names are at least 16 CSS px.

Unit tests cover the art (24 distinct 16 x 16 pictures, one outline, inner details, day/night-neutral colours, the high-contrast drawing, the sticker's paper and outline, the silhouette), the games' animal labels and prompts, the store, and the controller (one sticker per finished run, none for a run ended early, none on a full album). The wall-key layout property (console-shell Property 22) now checks all three wall keys.

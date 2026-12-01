# Design Document: MAGIC POT (game 5)

## Overview

MAGIC POT ("Magiczny Kociołek"; first called Potion Pot, renamed because the word "potion" has a bad association) is game 5 of Skeleton Key, in `apps/magic-pot/`, made with the `new-cartridge` skill: a new folder in `apps/` with a valid `cartridge.json` appears on the shelf with no change to the console code.

Therapy goal: **choosing by scanning** ("Choosing (scanning)" / "Wybieranie (skanowanie)"). Best signals: press, sound, motion. The other games train cause and effect, holding, counting and timing. This one trains the skill a child needs to use one switch for communication (AAC): wait while the options light up one by one, and give the signal when the wanted one is lit. It is the same skill as choosing a cartridge on the console's shelf, so the game is also practice for the console itself.

The scene is a corner of the moonlit garden. Our friendly ghost (the shared HD ghost) brews a potion in a friendly iron cauldron with a gold band. A big thought bubble over the ghost shows the ingredient it wants now: a big clear picture (pumpkin, apple, star, candy, mushroom, acorn). At the bottom of the screen stands the ingredient cupboard: four cubbies in a wooden frame with drawers under them. Two to four cubbies are open, each with one ingredient on a dark back so it stands out; the others are shut with little doors. A warm light moves from open cubby to open cubby at a calm pace (the therapist's game speed). The child gives the signal when the wanted ingredient's cubby is lit: it hops out in an arc into the pot, the potion bubbles and takes its colour, the ghost waves, a soft chime plays (one repetition). A signal on another cubby makes that ingredient wiggle ("not this one") and stay. Nothing is taken away and no sad sound plays. After the target number of ingredients the potion turns into a rainbow that arcs over the garden, sparkles fall, the ghost gets a witch's hat and does a happy loop, and a short jingle plays.

## Architecture

```
signal source -> adapter -> SignalEngine -> press / release / hold
                                              |
                                              v
                         apps/magic-pot/logic.ts (pure)
                         rounds (shelf, wish), scan clock, lit trail, help, brew, finale
                                              |
                       getState() each frame  v
                         apps/magic-pot/scene.ts (Phaser, render only)
                         garden, cauldron, potion, ghost, bubble, cupboard, hop, wiggle, rainbow
                                              |
                       soundCues(prev, next)  v
                         getSharedBeepPlayer(): pick boing, splash chime, jingle (no sound on a miss)
```

The art is pure data in `skeleton/src/art/magic-pot-tiles.ts`, reached through the public API like every game's tiles. No template code changes: the game reads `GameSettings.speed`, `stepReveal`, `promptLetters` and `language`, which the console already passes.

### Decisions

1. **Scanning, the AAC way.** One highlight at a time moves left to right over the open cubbies and wraps round. Each cubby stays lit `dwellMs`: 2,000 ms at the default game speed (100 %), `2000 * 100 / speed`, so 5,000 ms at 40 % and 1,250 ms at 160 %. It is the console's own default scanning pace. A highlight changes at most once per 1.25 s: never a flash.
2. **Judge the start of the signal.** The engine accepts a press `acceptanceDelayMs` after the signal starts. The logic keeps a short trail of what was lit when (`LitSpan`: slot and the round time it lit) and judges the cubby that was lit `acceptanceDelayMs` before the press, so a slow, filtered signal picks what the child saw when they started it. The trail is cut to what the delay can reach, so it stays a few entries long.
3. **A round.** Each round starts with `THINK_MS` (1,000 ms): the new wish pops into the bubble and the new ingredients appear, nothing is lit. Then the scan starts at the leftmost open cubby. A press judged before the scan started (nothing was lit) is ignored, and so is any press while an ingredient brews or during the finale. A correct pick starts the brew (`BREW_MS`, 1,600 ms): the ingredient hops into the pot (`INTO_POT_MS`, 700 ms), the potion takes its colour when it lands, then the next round starts.
4. **The shelf grows gently.** Round `r` opens `min(4, 2 + floor(r / 2))` cubbies: two for the first two wishes, three for the next two, then four. The wishes follow a fixed friendly order (pumpkin, apple, star, candy, mushroom, acorn, and round again), so two wishes in a row always differ and the potion changes colour every time. The wanted ingredient's place follows a fixed varied sequence, so it is not always first or last. The other ingredients rotate with the round. No two ingredients on one shelf share a first letter in the run's language (apple and acorn in English, gwiazdka and grzybek in Polish), so the letter labels never repeat.
5. **No penalty, and a helping hand that stays honest.** A miss changes nothing for the child but the help for this wish:
   - after 1 miss the wanted ingredient shines: two steady gold sparkles beside it and a soft glow behind it, and it stands 2 px taller;
   - after 2 misses the light stays twice as long on the wanted cubby;
   - after 3 misses only the wanted cubby lights: the light goes to it and stays there, the other open cubbies dim, and the next signal picks it.
   The help never picks from outside the light: the wanted cubby is visibly lit when it is picked. A new wish starts with no help.
6. **Every run can be completed with one signal, for any filters and any rhythm.** A wish needs at most 3 misses and one more signal; between a pick and the next judged signal the game waits at most `BREW_MS + THINK_MS` (2.6 s). With the slowest one-signal player (12.4 s per signal) a wish takes under 50 s.
7. **The count is the picks.** `repetitions(state)` returns the ingredients in the pot: a miss is a try, not a repetition (as in a timing game).
8. **Letters, numbers and words.** `stepReveal` `letters`: every open cubby has a cream label card on its drawer with the first letter of its ingredient in the run's language, and the bubble shows the wanted one's letter beside its picture (picture and letter matching). `numbers`: the label cards show the cubby numbers 1 to 4 and the bubble the wanted one's number. `promptLetters` (the console sets it when the signal is the voice): the bubble shows the wanted ingredient's word under its picture, the word to say when its cubby lights. The game still never learns where the signal comes from.
9. **An answer to every signal.** A pick: the wish's bubble goes (the hop then has the sky to itself), the ingredient hops into the pot, a soft boing, a splash chime as it lands, the ghost waves; the next wish's bubble comes with the next wish. A miss: the judged ingredient wiggles side to side for `MAGIC_POT_WIGGLE_MS` (480 ms, a still 2-px nudge under reduced motion) and stays; no sound. The logic reports `missTotal` and `brewed` (they only grow) and the sounds come from comparing two states (`soundCues(prev, next)`), so the scene answers each signal even when several updates fall between two frames.

## Components and Interfaces

`apps/magic-pot/logic.ts`:

```ts
type MagicPotPhase = 'think' | 'scan' | 'brew' | 'finale';
interface LitSpan { slot: number; fromMs: number }      // round time the slot lit
interface MagicPotState {
  target; brewed /* ingredients in the pot: the count */; round;
  shelf: readonly MagicPotIngredient[] /* 2..4, left to right */; wanted /* slot */;
  phase; phaseMs; roundMs /* since the round's think began */;
  lit /* slot lit now, -1 none */; litMs; trail: readonly LitSpan[];
  misses /* for this wish: the help */; missTotal /* the run's misses */; missSlot /* last missed slot */;
  picked /* slot picked this round, -1 */; potion /* the colour in the pot: an ingredient, or 'water' */;
  dwellMs; acceptanceDelayMs; readyForSummary;
  language; reveal; promptLetters;
}
dwellForSpeed(speed)          // 2000 * 100 / speed, speed clamped 40..160 (default 100)
optionCount(round)            // min(4, 2 + floor(round / 2))
roundSetup(round, language)   // { shelf, wanted }
dwellFor(state, slot)         // dwellMs, twice that on the wanted slot after 2 misses
helpLevel(state)              // 0..3: none, shine, slow, wait
isWaiting(state)              // misses >= 3: only the wanted cubby lights
litAt(state, roundMs)         // the slot the trail shows lit at that round time, or -1
ingredientWord(kind, language), ingredientInitial(kind, language), tagFor(state, slot), wishWord(state), wishOf(state)
landedCount(state)            // ingredients that have landed (a picked one flies for INTO_POT_MS)
soundCues(prev, next) -> { boing: number | null; splash: number | null; jingle: boolean }   // from two states
pickBoing(n), splashChime(n), MAGIC_POT_JINGLE
```

Constants: `BASE_DWELL_MS` 2,000, `MIN_SPEED` 40, `MAX_SPEED` 160, `THINK_MS` 1,000, `INTO_POT_MS` 700, `BREW_MS` 1,600, `FINALE_MS` 3,200, `SHINE_AFTER_MISSES` 1, `SLOW_AFTER_MISSES` 2, `SLOW_FACTOR` 2, `WAIT_AFTER_MISSES` 3, `MIN_OPTIONS` 2, `MAX_OPTIONS` 4, `MIN_TARGET` 1, `MAX_TARGET` 100.

### The update

Each update first adds the elapsed time, phase by phase (an elapsed time may cross several phases), then applies the events in order, then cuts the trail.

- `think`: the round clock runs; at `THINK_MS` the scan starts with the leftmost slot lit (or the wanted one when the help already waits).
- `scan`: the lit slot's clock runs; at `dwellFor(lit)` the next slot lights and a `LitSpan` is added. A waiting scan never moves. Whole scan cycles inside a long elapsed time are skipped at once, so any elapsed time is cheap.
- `brew`: at `INTO_POT_MS` the potion takes the picked ingredient's colour; at `BREW_MS` the next round starts (`think`, the next shelf and wish, no help), or after the last ingredient the finale.
- `finale`: after `FINALE_MS` the run is ready for the summary.
- A `press` in `scan` is judged at `roundMs - acceptanceDelayMs`: the wanted slot picks it (`brewed + 1`, `brew`); another lit slot is a miss (`misses + 1`, `missTotal + 1`, `missSlot`; at the third the light goes to the wanted slot and stays); before the scan began it is ignored. `release` and `hold` do nothing.

`skeleton/src/art/magic-pot-tiles.ts` (pure, through the public API): `MAGIC_POT_INGREDIENTS` and `MagicPotIngredient`; `ingredientSprite(kind, highContrast)` (32 x 32, standing on the bottom row) and `bigIngredientSprite` (the same picture at 2x for the bubble); `ingredientInkBox(kind)` (the box round its ink, the same in both modes) and `ingredientOffsetIn(kind, w, h, scale)` (where its frame goes so its ink sits in the middle of a `w` x `h` place: a cubby's window at 1x, the bubble's picture at 2x); `cauldronSprite(highContrast)` (68 x 56); `potionSprite(colour, frame, highContrast)` (56 x 18, the surface with its bubbles, 2 frames, `rainbow` in the finale); `thoughtBubbleSprite(w, h)` (a cream cloud of big puffs) and `BUBBLE_TAIL`; `cupboardSprite(highContrast)` (248 x 84), `cubbyLightSprite(highContrast)`, `cubbyDoorSprite(highContrast)`, `cubbyDimSprite()`, `labelCardSprite(text)`, `openCubbies(count)`, `cubbyX(i)`; `shineSprite(highContrast)` (a ring of light and two sparkles); `witchHatSprite(highContrast)`; `rainbowSprite(highContrast)` (200 x 133: the right half falls to a foot in the cauldron, the left half further down behind the cupboard); `splashSprite(colour, frame, highContrast)`; `MAGIC_POT_SPARKLE`; `magicPotIconSprite(highContrast)` (the progress display's icon); `MAGIC_POT_WIGGLE_MS` and `wiggleOffset(ms, reducedMotion)`; `POTION_BUBBLE_ANIM` (2 frames at 2/s), `MAGIC_POT_SPARKLE_ANIM` (2 at 2/s) and `POTION_SPLASH_ANIM` (3 at 8/s, played once, same colours) in `MAGIC_POT_ANIMS` and `GAME_ANIMATIONS`; `MAGIC_POT_METRICS`.

`apps/magic-pot/scene.ts`: the garden (the shared sky, moon or sun above the clouds, hills, trees, the cottage), the cauldron at the right with the potion and its bubbles, the ghost in the middle floating beside it, the thought bubble above the ghost with the wish at 2x (and the letter, number or word), the progress display at the top left, and the cupboard across the bottom with its open and shut cubbies. Open cubbies are mapped to cubbies by count: two use the middle cubbies, three the left three, four all. Every ingredient sits in the middle of its cubby's window, placed by its ink (`ingredientOffsetIn`), not on the cubby's floor; the shine is centred on it (2 px up as it stands taller), and the Wish's big picture is centred by its ink in the bubble the same way.

### Day, night, high contrast, reduced motion

The scene turns `getViewSettings()` into a look every frame (`gameLook`) and keeps a texture per look (`lookKeySuffix`), each generated the first time its look is drawn; a switch changes textures only. Night: the moonlit sky with stars and the moon above the clouds. Day: the shared day world (blue sky, the sun with its rays above white clouds, hazy hills, sunlit trees, the cottage by day). The cupboard, the cauldron, the ghost, the ingredients and the bubble keep their colours in both. High contrast: the four HC colours, no hills, trees, cottage, clouds or dither; the cupboard is a white frame on black, the lit cubby a thick accent frame, the ingredients drawn as clear white, yellow or orange silhouettes with black detail. Reduced motion: no hop arc (the ingredient goes straight into the pot), a still 2-px nudge for the wiggle, no bubble loop, no cloud drift, a still ghost, the rainbow and the hat appear at once.

## Correctness Properties

1. Each press picks at most one ingredient; the count `brewed` only grows, is at most the target, and equals the picks.
2. A pick is the wanted slot, lit when the signal started: with no acceptance delay a press in the scan picks exactly when the wanted slot is lit at that moment, and a press never picks while nothing was lit.
3. The light moves only through open slots, one at a time, and stays `dwellFor(slot)` on each (`dwellMs` from the speed, 1,250-5,000 ms), so it changes at most once per 1.25 s.
4. Help: the misses for a wish only grow until the pick; after `WAIT_AFTER_MISSES` misses the wanted slot is lit and stays lit however long nobody presses, and the next press picks it.
5. Every shelf has 2-4 different ingredients with different first letters in the run's language, the wanted one among them; two wishes in a row differ.
6. A one-signal player pressing at any rhythm completes the run within a bounded play time per ingredient and reaches the summary, for any filters in the allowed ranges and any speed; progress never decreases; `update` never changes its input.

The generic invariant suite covers the game with every other cartridge.

## Testing Strategy

`tests/unit/magic-pot-logic.test.ts` (rounds and shelves, the dwell for each speed, the scan and wrap, the acceptance delay taken back, the help levels, ignored presses, the brew, the finale, tags and words, sound cues), `tests/property/magic-pot-logic.property.test.ts` (Properties 1-6, fast-check), `tests/unit/magic-pot-tiles.test.ts` (sizes, palette characters, one ink outline, high-contrast variants in the four HC colours, label cards for every letter and number, the bubble loop within the flash limit). Screens: the screenshot harness `mp-*` scenario (start, lit, miss wiggle, help wait, pick hop, finale) at desktop and phone sizes in night, day and high contrast, plus the generic playing and completion screens.

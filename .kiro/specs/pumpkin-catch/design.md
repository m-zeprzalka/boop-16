# Design Document: PUMPKIN CATCH (game 4)

## Overview

PUMPKIN CATCH is game 4 of Skeleton Key in `apps/pumpkin-catch/`, made with the `new-cartridge` skill: a new folder in `apps/` with a valid `cartridge.json` appears on the shelf with no change to the console code.

Therapy goal: **timing**. Best signal: press. Pumpkins roll along a wooden shelf in a moonlit pumpkin patch over a double trapdoor above a basket. The child gives the signal when a pumpkin is over the trapdoor: the trapdoor opens and the pumpkin drops in. The trapdoor is the catch window, to the pixel, and the therapist sets its width. While a pumpkin is over the trapdoor it lights up ("now!"); a signal anywhere else makes it give a little friendly hop and roll on and round again; there is no penalty. The game ends after "repetition target" caught pumpkins.

## Architecture

```
press / release / hold -> apps/pumpkin-catch/logic.ts (pure): roll, trapdoor window, help, catches, celebration
                       -> apps/pumpkin-catch/scene.ts (render only): shelf, trapdoor, glow, rolling pumpkin, "now!" cue, hop, basket, ghost
                       -> getSharedBeepPlayer(): catch chime, jingle (no sound on a miss)
```

The only template change is one generic setting, **Timing window** (`timingWindow`, 20-100 %, default 60, URL `win=N`), in the therapist panel's "Game and menu" group. It reaches games as the optional `GameSettings.timingWindow`, so any later timing game can use it. Nothing in the console's shelf, discovery or flow changes.

### Decisions

1. **Judge the start of the signal.** The engine accepts a press `acceptanceDelayMs` after the signal starts, so the logic judges where the pumpkin was that long before the press. A slow, reliable signal is not punished by its own filter. The "now!" cue shows where the pumpkin is now, so it tells the child when to *start* the signal.
2. **The trapdoor is the window.** The logic measures the shelf in the art px the scene draws it with (`SHELF_PX` 352: from 16 px off the left edge to 16 px off the right edge) and puts the trapdoor's middle at `BASKET_PX` 218. A press catches when the pumpkin's middle was within half the trapdoor's width of that middle. The scene draws the trapdoor exactly `doorWidthPx(state)` wide, centred there, and the glow over exactly that span, so what the child sees is what the game judges. Nothing outside the trapdoor ever catches (the feedback round removed the old glow that reached the whole shelf).
3. **The Timing window sets the trapdoor.** 48 px at 20 %, 80 px at 100 %, 64 px by default (a little wider for the 28-px pumpkin; the first trapdoor was 24 px), linear and rounded to a whole even px so the door is symmetric. At the default speed's first lap (4.5 s) the default door is under the pumpkin for about 0.8 s; at 40 % for about 2 s.
8. **The Game speed sets the roll, nothing else.** `lapMsForSpeed(speed)` = 4,500 x 100 / speed ms, kept in the state as `baseLapMs` (the first and the fastest lap). The help's slowdown still ends at `MAX_LAP_MS` (12 s), longer than any base lap, so the bound of Property 5 holds at every speed; the window, the help steps and the count do not depend on the speed (Property 6).
9. **Letters to say.** With `promptLetters` the scene shows the shared Letter_Card over the trapdoor's arrow: `promptLetter(state)` is letter `caught + 1` of the run language's alphabet; it lights up with the "now!" cue. The logic judges and counts as without it.
4. **No penalty, and a helping hand that stays honest.** A miss changes nothing for the child but the help: each of the first `HELP_STEPS` (2) misses in a row widens the trapdoor by `HELP_DOOR_PX` (8 px, 4 on each side); every lap with no catch rolls `SLOW_DOWN` (1.25x) slower, up to `MAX_LAP_MS` (12 s); and after `WAIT_AFTER_MISSES` (3) misses in a row the pumpkin rolls on to the trapdoor and **waits there**, glowing, until the next press, which catches it. The help never pulls a pumpkin in from afar: the waiting pumpkin is visibly over the trapdoor when it is caught. A catch resets the help and makes the roll one step faster again, never faster than `BASE_LAP_MS` (4.5 s).
5. **An answer to every signal.** Over the trapdoor the pumpkin stands upright and glows (the "now!" cue, steady). Anywhere else a signal makes it hop (`PUMPKIN_HOP_MS`, 360 ms, up to 8 px, a still 2-px lift under reduced motion) while it rolls on. A miss plays no sound: no failure sound. The logic reports `missTotal` (only grows) so the scene answers every miss even when several updates fall between two frames.
6. **A catch is at once.** The logic counts the catch in the update of the press and the next pumpkin starts at the left end; the drop into the basket (`DROP_MS`, 700 ms) is drawn by the scene only, through the trapdoor at the width it was caught through, so the game never waits on an animation.
7. **The count is the catches.** `repetitions(state)` returns the caught pumpkins: a miss is a try, not a repetition.

## Components and Interfaces

`apps/pumpkin-catch/logic.ts`:

```ts
interface PumpkinCatchState {
  target; caught; baseDoorPx /* from the Timing window */; acceptanceDelayMs;
  pos /* 0..1 along the shelf */; lapMs; misses /* in a row: the help */; missTotal /* the run's misses */;
  celebrationMs; celebrating; readyForSummary;
  catchDue /* the catch number, single update */; missDue; jingleDue; language;
  baseLapMs /* from the Game speed */; promptLetters;
}
lapMsForSpeed(pct)     // 4,500 ms at 100 %, 11,250 at 40 %, 2,813 at 160 %
promptLetter(state)    // the letter for the pumpkin rolling now, or ''
doorPxForWindow(pct)   // 48 px at 20 %, 80 px at 100 %, whole and even
doorWidthPx(state)     // baseDoorPx + HELP_DOOR_PX * min(HELP_STEPS, misses)
halfWindow(state)      // doorWidthPx / 2 / SHELF_PX, in shelf lengths
isWaiting(state)       // misses >= WAIT_AFTER_MISSES: the pumpkin rolls on to the trapdoor and waits
overDoor(state)        // the pumpkin's middle is over the trapdoor now (the "now!" cue)
inWindow(state)        // the pumpkin, taken back by the acceptance delay, was over the trapdoor; or it waits on it
soundCues(prev, next) -> { catchChime, jingle }
catchChime(n), PUMPKIN_CATCH_JINGLE
```

Constants: `SHELF_PX` 352, `BASKET_PX` 218 (`BASKET_POS` 218 / 352, about 0.62), `MIN_DOOR_PX` 48, `MAX_DOOR_PX` 80, `MIN_SPEED_PCT` 40, `MAX_SPEED_PCT` 160, `HELP_DOOR_PX` 8, `HELP_STEPS` 2, `WAIT_AFTER_MISSES` 3, `BASE_LAP_MS` 4,500, `MAX_LAP_MS` 12,000, `SLOW_DOWN` 1.25, `DROP_MS` 700, `CELEBRATION_MS` 2,500.

The roll: the elapsed time moves the pumpkin along the shelf; off the right end it comes round from the left one step slower. A waiting pumpkin stops on the trapdoor's middle (or where it is, when it is already over the trapdoor's right half). At the slowest roll whole laps are skipped at once, so any elapsed time is cheap.

`skeleton/src/art/pumpkin-catch-tiles.ts` (shared, pure): `PUMPKIN_CATCH_TILES` = `basketBack`, `basketFront` (96 px wide: three big pumpkins), `plank`, `post`, `marker`; `rollingPumpkinSprite(look, highContrast)` the 28-px rolling pumpkin; `basketSprite(half, highContrast)` the basket halves, calm in high contrast (a white body, thin black weave lines, an accent rim); `trapdoorSprite(width, 'shut' | 'lit' | 'open')` builds the double trapdoor for any whole even width (vertical boards, gold edging on the top and outer sides, gold hinges, a seam; `lit` turns the edging `warmLight` and lets warm light through the seam; `open` hangs the leaves from the outer edges over a dark opening); `catchZoneSprite(width, now, highContrast)` builds the steady glow over exactly the trapdoor's span (an ordered dither rising from the shelf, even along the span, a tick at each edge; `now` denser and brighter; in high contrast a solid accent bar, 2 px or 3 px when `now`, and the ticks); `nowHaloSprite(highContrast)` the "now!" halo (a warm dither disc; in high contrast one accent ring); `pumpkinHopLift(ms, reducedMotion)` and `PUMPKIN_HOP_MS` the hop; `PUMPKIN_CATCH_METRICS`. The pumpkins, the sky, the moon, the hills, the fence and the lawn are the shared graveyard art.

`apps/pumpkin-catch/scene.ts`: the shelf at y 120 across the screen on posts; the track is the logic's shelf (`SHELF_PX`, from x -16); the trapdoor and its glow are centred on `BASKET_PX` and exactly `doorWidthPx(state)` wide (textures generated once per width and look); the rolling big pumpkin turns a quarter turn every 22 px; while `overDoor(state)` it stands upright as the glowing pumpkin with the halo behind it (behind the shelf, so it rises over the plank), the trapdoor `lit` and the glow `now`; when `missTotal` grows the pumpkin hops; on a catch the trapdoor opens at the width it was caught through, the glow rests while it is open, the pumpkin drops into the basket and the ghost waves; the caught pumpkins peek over the basket rim and glow in the celebration. Reduced motion: no rolling turn, no drop, a still ghost, a still 2-px lift for the hop. High contrast: the accent bar with ticks, the accent ring.

The sky's draw order: the stars, the clouds, the moon's halo (the sun's rays), the moon (the sun): nothing in the sky covers the moon or the sun. The moon stands at x 244, so the Letter_Card (voice mode, over the trapdoor's arrow, its body centred on the trapdoor) stays clear of its halo.

Day and night: the scene turns `getViewSettings()` into a look every frame (`gameLook`) and keeps a texture per look (`lookKeySuffix`), each generated the first time its look is drawn. By day the moon, its halo, the clouds, the far hills, the trees and the fireflies come from `DAY_WORLD` (the sun, its rays, white clouds, hazy hills, sunlit trees, butterflies), the stars are hidden, and every other tile is drawn in the day palette; high contrast wins over the day. The basket stands on the lawn (`GROUND_Y + 14` is its foot) with the ghost beside it; the drop runs from the shelf to the basket's rim in `DROP_MS`. Clouds drift at 4 px/s and wrap; trees, tufts, mushrooms, the fireflies or butterflies and the foreground grass are decoration and are hidden in high contrast. A switch changes textures only.

## Correctness Properties

1. Each press catches at most one pumpkin; the count is exactly the catches.
2. A miss is never a penalty: progress never decreases; `missTotal` never decreases; `update` never changes its input.
3. The catch window is the trapdoor: with no acceptance delay, a press catches exactly when the pumpkin's middle is within half the trapdoor's width of `BASKET_PX`; the trapdoor is a whole even width from `MIN_DOOR_PX` to `MAX_DOOR_PX + HELP_STEPS * HELP_DOOR_PX`, and widens only with the misses in a row.
4. After `WAIT_AFTER_MISSES` misses in a row, the pumpkin is over the trapdoor within one slowest lap and stays there however long nobody presses; the next press catches it.
5. A one-signal player pressing at any rhythm completes the run within a bounded play time per pumpkin (three tries, one slowest lap and one more signal) and reaches the summary, for any filters in the allowed ranges, any timing window and any Game speed.
6. The Game speed changes time only: the same presses at the same places catch the same pumpkins, with the same help and the same trapdoor, at any speed.

The generic invariant suite covers it with every other cartridge. Because a timing game may need several signals and a lap of the shelf per repetition, the generic drivers bound a run by play time (65 s per repetition) instead of a count of signals, and feed every event with the time since the one before.

## Testing Strategy

`tests/unit/pumpkin-catch-logic.test.ts` (door widths, the window edge, the help, the waiting pumpkin, the acceptance delay, the slow-down), `tests/property/pumpkin-catch-logic.property.test.ts` (Properties 1-6, at any Game speed), `tests/unit/letter-card.test.ts` (the shared Letter_Card), `tests/unit/pumpkin-catch-tiles.test.ts` (palette, outlines, exact and symmetric trapdoor widths, the lit look, the glow's span and ticks, the halo, the hop); the screenshot harness scenario `pc-*` (start, in the window, miss hop, catch, waiting) at desktop and phone sizes in all three modes, plus the playing, completion and summary screens.

# Design Document: PUMPKIN CATCH (game 4)

## Overview

PUMPKIN CATCH is game 4 of Skeleton Key in `apps/pumpkin-catch/`, made with the `new-cartridge` skill: a new folder in `apps/` with a valid `cartridge.json` appears on the shelf with no change to the console code.

Therapy goal: **timing**. Best signal: press. Pumpkins roll along a wooden shelf in a moonlit pumpkin patch past a basket. The child gives the signal when a pumpkin passes the basket: a little trapdoor opens and the pumpkin drops in. The catch window is wide and adjustable by the therapist. A missed pumpkin simply rolls on and round again; there is no penalty. The game ends after "repetition target" caught pumpkins.

## Architecture

```
press / release / hold -> apps/pumpkin-catch/logic.ts (pure): roll, window, help, catches, celebration
                       -> apps/pumpkin-catch/scene.ts (render only): shelf, rolling pumpkin, glow, trapdoor, basket, ghost
                       -> getSharedBeepPlayer(): catch chime, jingle (no sound on a miss)
```

The only template change is one generic setting, **Timing window** (`timingWindow`, 20-100 %, default 60, URL `win=N`), in the therapist panel's "Game and menu" group. It reaches games as the optional `GameSettings.timingWindow`, so any later timing game can use it. Nothing in the console's shelf, discovery or flow changes.

### Decisions

1. **Judge the start of the signal.** The engine accepts a press `acceptanceDelayMs` after the signal starts, so the logic judges where the pumpkin was that long before the press. A slow, reliable signal is not punished by its own filter.
2. **No penalty, and a helping hand.** A miss changes nothing for the child except that the window (the glow on the shelf) grows: after `HELP_MISSES` (3) misses in a row it covers the whole shelf, so the next press is a sure catch. A catch resets the help.
3. **Slow down when it helps.** Every lap with no catch makes the roll `SLOW_DOWN` (1.25x) slower, up to `MAX_LAP_MS` (12 s); a catch makes it one step faster again, never faster than `BASE_LAP_MS` (4.5 s).
4. **A catch is at once.** The logic counts the catch in the update of the press and the next pumpkin starts at the left end; the drop into the basket (`DROP_MS`, 700 ms) is drawn by the scene only, so the game never waits on an animation.
5. **The count is the catches.** `repetitions(state)` returns the caught pumpkins: a miss is a try, not a repetition.

## Components and Interfaces

`apps/pumpkin-catch/logic.ts`:

```ts
interface PumpkinCatchState {
  target; caught; baseHalfWindow; acceptanceDelayMs;
  pos /* 0..1 along the shelf */; lapMs; misses;
  celebrationMs; celebrating; readyForSummary;
  catchDue /* the catch number, single update */; missDue; jingleDue; language;
}
halfWindow(state)  // base + (1 - base) * min(1, misses / HELP_MISSES), in shelf lengths
inWindow(state)    // the pumpkin, taken back by the acceptance delay, is within halfWindow of BASKET_POS
soundCues(prev, next) -> { catchChime, jingle }
catchChime(n), PUMPKIN_CATCH_JINGLE
```

Constants: `BASKET_POS` 0.62, `MAX_HALF_WINDOW` 0.2 (half the window at 100 %), `CELEBRATION_MS` 2,500.

`skeleton/src/art/pumpkin-catch-tiles.ts` (shared, pure): `PUMPKIN_CATCH_TILES` = `basketBack`, `basketFront`, `plank`, `post`, `doorShut`, `doorOpen`, `marker`; `catchZoneSprite(width)` builds the steady glow of the window; `PUMPKIN_CATCH_METRICS`. The pumpkins, the sky, the moon, the hills, the fence and the lawn are the shared graveyard art.

`apps/pumpkin-catch/scene.ts`: the shelf at y 120 across the screen on posts; the track runs from just off the left edge to just off the right edge; the rolling lit pumpkin turns a quarter turn every 11 px; the glow is centred on the trapdoor and as wide as `2 x halfWindow` of the track; the caught pumpkins peek over the basket rim and glow in the celebration; the ghost floats beside the basket and waves after a catch. Reduced motion: no rolling turn, no drop, a still ghost. High contrast: a solid accent bar instead of the glow.

## Correctness Properties

1. Each press catches at most one pumpkin; the count is exactly the catches.
2. A miss is never a penalty: progress never decreases; `update` never changes its input.
3. After `HELP_MISSES` misses in a row the next press always catches.
4. A one-signal player pressing at any rhythm completes the run and reaches the summary, for any filters in the allowed ranges and any timing window.

The generic invariant suite covers it with every other cartridge.

## Testing Strategy

`tests/unit/pumpkin-catch-logic.test.ts`, `tests/property/pumpkin-catch-logic.property.test.ts` (Properties 1-4), `tests/unit/pumpkin-catch-tiles.test.ts`; screenshots of the playing, completion and summary screens in all three modes.

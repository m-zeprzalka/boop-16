# Design Document: GHOST GLIDE (game 5)

## Overview

GHOST GLIDE is game 5 of Skeleton Key in `apps/ghost-glide/`, made with the `new-cartridge` skill: a new folder in `apps/` with a valid `cartridge.json` appears on the shelf with no change to the console code.

The owner's brief: "Something like a flappy-bird game, but much simpler. At the right moments, for a while, the child clicks or holds the click (or, with the voice, says a letter) so the ghost rises and does not fall to the ground."

Therapy goal: **holding and timing**. Best signals: press, sound, blow (with blowing it is a breath-control exercise: a long, even breath out keeps the ghost up). The friendly HD ghost glides to the right over the autumn landscape. While the signal is on it rises gently; when the signal is off it drifts down gently, like a feather, and lands softly on the lawn: a rest, never a crash. Paper lanterns float in from the right at three heights, one per repetition. The ghost collects a lantern by touching its glow. Nothing to crash into, no losing, no fail state. A missed lantern turns round, floats back in front of the ghost and waits there, drifting towards it, so every run can be completed with one signal. In voice mode each lantern shows a big letter to say (A, B, C, ...). The game ends after "repetition target" lanterns with a calm celebration: the ghost lands and waves, and the lanterns it gathered float up into the sky.

This game supports exercises set by a therapist. It is not a medical device.

## Architecture

```
press / release / hold -> apps/ghost-glide/logic.ts (pure): ghost height and lift, flight, the lantern (approach, return, wait), catches, finale
                       -> apps/ghost-glide/scene.ts (render only): parallax world, ghost, lantern and glow, trail, celebration, HUD
apps/ghost-glide/tiles.ts (pure): the paper lantern, its letter plate, the glow window, the small lantern, the label icon
getSharedBeepPlayer(): catch chime and jingle, never while a press is open
```

No template change. The game reads settings the console already sends: `repetitionTarget`, `holdThresholdMs`, `timingWindow`, `speed`, `promptLetters`, `stepReveal`, `language`. The only shared-file edit is the cartridge's label picture (`LABEL_PICTURES.glide` in `skeleton/src/console/art/cartridge-art.ts`). The game's own art lives in its folder (`tiles.ts`), pure and reached only by its scene and its tests, so the cartridge stays one self-contained folder.

### Decisions

1. **One mechanic, two skills.** Holding lifts the ghost (how long decides how high), and timing decides whether it is at the lantern's height when the lantern passes. Nothing else: no obstacles, no score, no speed-up.
2. **The world is measured in TV pixels.** The logic works in the art px of the 320 x 240 TV the scene draws: the ghost's centre column is `GHOST_SCREEN_X` (88), its height is px above its rest on the lawn (0 to `CEILING_PX` 120, so it never flies under the progress display), a lantern's place is `dx` px ahead of the ghost and `height` px above the ghost's rest. The scene draws everything at exactly these numbers, so the glow the child sees is the window the game judges.
3. **A gentle lift.** While a press is open the ghost rises; otherwise it sinks at `FALL_PX_S` (28 px/s) and lands. Its speed eases towards the target speed with a 180-ms time constant, so starts and stops are soft. Every press lifts the ghost at least `MIN_LIFT_PX` (24 px), so a quick tap is a little hop and a long hold is a long climb. Time runs in steps of at most 20 ms, so a long frame never makes the ghost jump through a lantern.
4. **The hold threshold sets the climb.** The rise speed is `HIGH_LEVEL / holdThreshold`, between 20 and 40 px/s: with a short threshold the highest lantern needs a hold of about 3 s; at the longest threshold (5 s) about 5 s. A therapist who wants longer holds raises the threshold, as in CANDLE KEEPER.
5. **The glow is the window.** A lantern is caught when its glow disc (radius `glowPx`) touches the ghost's body (a disc of radius `GHOST_RADIUS` 14 round its centre). The therapist's Timing window sets the glow: 20 px at 20 %, 30 px at 100 %, 25 px by default. The scene draws the glow's rim at exactly that radius. Once the lantern is over the ghost's column (a lantern at the ghost's height would be caught now) its glow is brighter, and it stays so while the lantern turns back and waits: a steady "now!" cue that switches on once per lantern and never flickers.
6. **Three heights.** Lanterns float at `LANTERN_LEVELS` 50, 78 and 106 px in a calm, predictable wave: low, middle, high, middle, low, ... The lowest is out of reach of the resting ghost even with the widest glow (50 > 30 + 14), so a lantern is never caught without a signal; one tap reaches it even with the narrowest glow. The highest is in reach of the ghost at its ceiling.
7. **No penalty, and help that keeps every run finishable.** A lantern that passes the ghost (its glow left of the ghost's body) is a try: it turns round, floats back (`RETURN_PX_S` 40) and waits `WAIT_DX` (12 px) in front of the ghost, drifting (`DRIFT_PX_S` 16) towards the ghost's height but never lower than the lowest level or higher than the highest. A resting ghost under it needs one small lift; a ghost flying high has the lantern come up to meet it. Because the lantern only ever moves towards the ghost and the ghost moves continuously, the next lift catches it (proof sketch in Property 4).
8. **One lantern per signal.** A catch uses up the press that lifted the ghost (`armed`). The next lantern floats in once a new press comes or the ghost has landed. So a long breath out collects one lantern, never two, and the count is always at most the accepted presses. While a lantern is out, a flying ghost has always been lifted by a press that has not caught yet, so nothing ever passes through the ghost without being caught.
9. **The game's own sound never cuts a hold.** In sound and blow mode the console ignores the microphone while the game plays a sound. So a catch chime waits until no press is open (usually the moment the child stops), and the finale (jingle and celebration) starts when the last lantern is caught and the press is over.
10. **Speed.** The therapist's game speed (40-160 %) sets how fast the ghost flies forward (44 px/s at 100 %): slower gives more time to get ready for each lantern. The rise and fall stay the same, so the holds a lantern needs stay the same.
11. **Letters to say.** With `promptLetters` (the console sets it when the signal is the voice) every lantern shows the next letter of the console language's alphabet (A, B, C, ...; Polish letters in PL), big and in ink on the lit paper, while it floats in: the child says it to lift the ghost. Otherwise a lantern shows the step reveal the therapist chose (`letters` or `numbers`), or a friendly face for `none`.
12. **A calm celebration.** After the last catch and the release, the flight slows to a stop in 1.5 s, the ghost glides down and lands, waves, and every lantern it gathered (up to 12) floats up into the sky and stays there, glowing; a short jingle plays once. After `CELEBRATION_MS` (3,000 ms) the summary may show; a press during it ends it at once.

## Components and Interfaces

`apps/ghost-glide/logic.ts`:

```ts
type LanternPhase = 'approach' | 'return' | 'wait';
interface Lantern { index /* 1-based */; dx; height; phase }
interface GhostGlideState {
  target; caught; glowPx /* Timing window */; risePxS /* hold threshold */; flightPxS /* speed */;
  height; velocity; pressOpen; liftTo /* the least lift of the last press, or null */; armed;
  lantern /* or null between lanterns */; flownPx /* only grows */; missTotal /* only grows */;
  lastCatch /* where the last lantern was caught */; finaleStarted; celebrationMs; readyForSummary;
  chimeDue; pendingChime; jingleDue; reveal; promptLetters; language;
}
glowPxForWindow(pct)       // 20 px at 20 %, 30 px at 100 %, whole px
risePxSForThreshold(ms)    // HIGH_LEVEL / threshold, clamped to 20..40 px/s
flightPxSForSpeed(pct)     // 44 px/s * pct / 100, pct clamped to 40..160
lanternLevel(index)        // the wave of heights: low, middle, high, middle, ...
touches(height, lantern, glowPx)  // glow disc touches the ghost's body disc
inReach(state)             // the lantern is over the ghost's column or waits for it (the "now!" cue)
isGrounded(state)          // resting on the lawn, nothing lifting it
lanternLabel(state, index) // the letter, number or '' (a face) on lantern `index`
soundCues(prev, next) -> { chime, jingle }; catchChime(n); GHOST_GLIDE_JINGLE
```

The update: first the elapsed time, in steps of at most `SUBSTEP_MS` (20 ms): the ghost's speed eases towards the rise speed (while lifting) or the fall speed, its height moves and is clamped to the lawn and the ceiling; the flight moves on (slowing to a stop in the finale); a lantern floats in if there is none (only when armed or grounded); the lantern moves by its phase (approach, return, wait) and drifts; a touch while armed catches it. Then the events in order: a `press` opens a press, arms the ghost and sets the least lift (`liftTo`); while complete it ends the celebration at once; a `release` closes the press; a `hold` changes nothing. Then a waiting chime becomes due if no press is open, and the finale starts when complete with no press open.

`apps/ghost-glide/tiles.ts` (pure): `paperLanternSprite(face)` (28 x 34: hanger, wooden caps, round lit paper with ribs, the letter area, a pumpkin tassel), `lanternTextSprite(label)` (the label in ink, kiro8 at glyph scale 2, or scale 1 for three digits), `glowSprite(radius, now, highContrast)` (an ordered-dither glow with a crisp rim at exactly `radius`; in high contrast one accent ring), `smallLanternSprite()` (12 x 14, the trail and the progress icon), `GHOST_GLIDE_METRICS`.

`apps/ghost-glide/scene.ts`: the shared autumn world in parallax layers (sky and stars 0, clouds 0.06, far hills and cottage 0.15, near hills 0.3, trees and pumpkin patches 0.5, fence 0.7, lawn 1, foreground grass 1.2), the moon or the sun over the clouds at the top right, the ghost at `GHOST_SCREEN_X` with its shadow on the lawn, the lantern with its glow and label, the trail of the last three lanterns behind the ghost, the celebration, the HUD.

## Correctness Properties

1. One lantern per press: each update catches at most one lantern, the count never goes above the accepted presses, and `repetitions` is exactly the catches.
2. No penalty: progress, `caught`, `missTotal` and `flownPx` never decrease; `update` never changes its input; the ghost's height stays in 0..`CEILING_PX`.
3. The glow is the window: a lantern is caught only while its glow disc touches the ghost's body, and a resting ghost never touches a lantern at any level or window.
4. The help: once a lantern is waiting, the next press catches it within a bounded time, for any rise speed and glow.
5. A one-signal player at any rhythm completes the run within a bounded play time per lantern and reaches the summary, for any filters, timing window and speed in the allowed ranges.
6. Silence is a rest: with no press the ghost lands and stays on the lawn, and no lantern is ever caught.

The generic invariant suites (`tests/invariants/every-cartridge.test.ts`, `tests/invariants/one-signal.test.ts`) cover it with every other cartridge.

## Testing Strategy

`tests/unit/ghost-glide-logic.test.ts` (settings mapping, the lift, the landing, the window edge, the return and wait, one lantern per press, the chime waiting for the release, the finale, labels), `tests/property/ghost-glide-logic.property.test.ts` (Properties 1-6), `tests/unit/ghost-glide-tiles.test.ts` (palette, outlines, the glow's rim radius, the label fits the paper, high contrast); the screenshot harness scenario `gg-*` (start, rising, catch, waiting, celebration) at desktop and phone sizes in night, day and high contrast, plus the playing and completion screens.

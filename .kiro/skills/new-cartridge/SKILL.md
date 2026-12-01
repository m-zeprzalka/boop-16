---
name: new-cartridge
description: Adds a new game cartridge to Skeleton Key - a design-first spec, then a new folder in apps/ with cartridge.json, pure logic, a Phaser scene and label art, following the cartridge contract.
---

# New cartridge

Use this skill when I ask for a new game. The game idea is in $ARGUMENTS.

## Steps

1. **Spec first.** Create a design-first spec in `.kiro/specs/<id>/` from the game idea: `design.md` first (overview, architecture, the logic state and update order, the scene, correctness properties), then `requirements.md` in EARS notation, then `tasks.md`. Show it to me and **wait for my approval** before any code.
2. **The folder.** Create `apps/<id>/` with:
   - `cartridge.json`: `id` (kebab-case, equal to the folder name), `title` and `therapyGoal` in `en` and `pl`, `bestSignals` (from `press`, `sound`, `motion`), `labelColors` (`background`, `accent`, `text` as `#rrggbb`), `labelArt`, and `howTo`: one short, friendly sentence for tapping (`press`) and one for the voice (`voice`), each in `en` and `pl`, at most 80 characters, ending with "!" (the tutorial banner shows it, for example "Tap to make the ghost hop!"; for a hold game "Hold your finger down..." and "Make a long sound..."). The console shows the sentence under or beside the TV picture, never over it, so the game needs no layout field for it. If the game shows the child a letter or a word to say (with `promptLetters`), give `logic` an optional `sayPrompt(state)` returning it (or ''), so the read-aloud key adds "Say: A!". Add `order` (a whole number) to place the cartridge on the shelf and the TV menu.
   - `logic.ts`: a pure `GameLogic<State>` (no Phaser, no DOM, no clock): `create(settings)`, `update(state, events, elapsedMs)` driven only by `press` / `release` / `hold` and elapsed time, `progress` 0..1 that never goes down, `isComplete`, and `isReadyForSummary` when the game has an ending to play out. Add `repetitions` only when the game counts something other than accepted presses.
   - `scene.ts`: a render-only Phaser scene (`GameSceneCtor`): reads `getState()` and `getViewSettings()` every frame, reads no input, plays sound only through `getSharedBeepPlayer()`.
   - `index.html` and `main.ts`: `startConsole('game', { standaloneCartridgeId: '<id>' })` and `registerServiceWorker()`, copied from another app. The build adds the install tags to the page and precaches it by itself.
   - Import only from `skeleton/src/index.ts`. Never import another app. Shared art goes to `skeleton/src/art/` and is exported through the public API.
3. **Rules.** Follow `one-signal-rules.md` (one on/off signal completes everything, no losing, no penalty, wide adjustable windows for timing, nothing flashes more than 3 times per second, reduced motion and high contrast) and `design-system.md` (game palette, HD ghost, whole pixels, outlines, sound rules).
4. **Tests.** Unit and fast-check property tests for the logic in `tests/unit` and `tests/property` (never import Phaser). The invariant suite in `tests/invariants/` picks the new cartridge up by itself.
5. **Finish** with `npm run typecheck`, `npm test` and `npm run test:invariants`, and show me the results. The console code in `skeleton/src/console/` must not change: the new cartridge appears on the shelf by itself.

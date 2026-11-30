---
inclusion: auto
name: testing
description: Rules for unit, property-based and invariant tests. Use when writing or changing tests.
---

# Testing

- Every engine rule gets a property-based test with fast-check (at least 100 runs unless a run drives a long timeline).
- Tests live in `tests/unit` (examples), `tests/property` (fast-check properties) and `tests/invariants` (rules that hold for every cartridge and for the repo).
- Tests never import Phaser or touch the DOM. Scenes are checked by `npm run typecheck`, `npm run build` and the screenshot harness.
- One property per test, with a readable name. Tag a spec property with `// Feature: <spec>, Property N: <title>`.
- Pure modules take time as input: drive them with explicit timestamps and elapsed times, never a real clock.
- A failing seed found by fast-check becomes a regression case: keep the counterexample as a plain example test next to the property.
- Invariant tests discover cartridges from `apps/*/cartridge.json`, so a new game is covered with no test change.
- Shared fixtures and arbitraries go in `tests/helpers/` (for example the placeholder Game_Logic in `placeholder-logic.ts`).
- Scripts: `npm test` (all), `npm run test:skeleton` (unit and property), `npm run test:invariants`.

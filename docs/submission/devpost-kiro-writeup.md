# How we used Kiro (for the Devpost form)

A short version of `KIRO_USAGE.md`. Every path is in the public repo: https://github.com/m-zeprzalka/boop-16

## Kiro IDE, CLI, Web or Kiro Crew: which did you use and how did they differ?

Only the Kiro CLI (`kiro-cli`), in the terminal. I did not use the IDE, the web or Kiro Crew, so I cannot compare them from my own use. As a developer I prefer working directly in the CLI: it gives me full control over the project and room for manual fixes between Kiro's steps. Everything the CLI reads is in `.kiro/`.

## Custom agents

Two read-only agents in `.kiro/agents/`: `access-reviewer` reviews the games against the one-signal rules and basic accessibility, and `submission-auditor` checks the repo against the submission checklist. Their shell access is limited to the tests, the typecheck and `git diff`/`git log`. A `new-cartridge` skill (`.kiro/skills/new-cartridge/SKILL.md`) turns a game idea into a design-first spec and a new cartridge folder.

## Agent hooks

`.kiro/hooks/quality.json` and `.kiro/hooks/workflow.json`: the engine tests run when an engine file is saved; before a task, the typecheck and the tests must be green or the task is blocked (exit 2); after a task, the invariant tests run; a new signal adapter gets a prompt to add an equivalence property test against the press adapter; and every prompt gets a one-signal reminder.

## Spec-driven development (compared with vibe coding)

For each part of the app I built with Kiro, it first wrote a plan: requirements, a design and an ordered task list. The plans were very precise, so every stage was done carefully and kept to the rules in the steering, above all the one-signal rule. The task lists put the work in the right order, showed the progress and made clear how much was left. Small adjustments in between I made by hand, outside a spec.

Example: `.kiro/specs/ghost-hop/` (a requirements-first feature spec, `.config.kiro`). Kiro wrote `requirements.md`, then `design.md`, then `tasks.md`, and worked through the tasks in order; its record of each task run and of the property tests' results is `tasks.meta.json`.

Six specs were made in Kiro: `signal-engine`, `console-shell`, `therapist-panel`, `retro-redesign`, `ghost-hop` and `candle-keeper`. The later specs were written in the same format after my Kiro credits ran out (see the Disclosure in the README).

## Steering docs

`.kiro/steering/`: `product.md`, `tech.md`, `structure.md` and `one-signal-rules.md` are always included; `design-system.md` is included for the console, art and game files; `testing.md` is included automatically for tests; `daily-log.md`, `writeup-b1.md` and `preflight.md` are manual commands. A test (`tests/unit/design-system-steering.test.ts`) checks that the design-system steering matches the real palettes, font metrics and type scale.

## MCP

`.kiro/settings/mcp.json`: the Playwright MCP server opens the console and the games in a browser at phone and desktop sizes for the design and accessibility review.

## Property-based testing

The specs' correctness properties are fast-check tests tagged `// Feature: <spec>, Property N: <title>` (`tests/property/`). The invariant tests (`tests/invariants/`) find every cartridge on disk and prove that it can be finished with one signal for any filter settings, that progress never goes down and that the summary counts every accepted signal. More than 1,600 tests in total.

## Kiro powers

Not used.

## Where Kiro surprised me

How precise the prompts and instructions are that Kiro writes for the AI: the requirements, the designs and the task lists. It made the work much easier and much faster, and the idea became a working app far sooner. The AI models followed the rules in `.kiro/` for the whole project. This kept the work in order and stopped the model from making things up or drifting away from the plan set at the start. With normal prompting I often have to repeat myself, and the model loses the thread. The rules were also tested: Kiro turned the correctness properties in the designs into property-based tests. Even after my Kiro credits ran out, the specs, the steering and those tests kept the project on the same path. I will consider Kiro again for larger projects, especially where the work is split into tasks for AI agents.

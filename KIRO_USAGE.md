# How BOOP-16 uses Kiro

A map from each Kiro feature to the real files in this repo, under the questions of the Devpost form. Every path below exists. BOOP-16 was developed as "Skeleton Key"; that working name stays in `.kiro/`, which records the work as it happened.

## Kiro IDE, CLI, Web or Kiro Crew: which did you use and how did they differ?

**The Kiro CLI only.** I used Kiro only in the terminal (`kiro-cli`), not the IDE, the web or Kiro Crew, so I cannot compare them from my own use. As a developer I prefer working directly in the CLI: it gives me full control over the project and room for manual fixes between Kiro's steps.

Everything the CLI reads lives in `.kiro/`: the steering (`.kiro/steering/`), the specs (`.kiro/specs/`), the hooks (`.kiro/hooks/`), the custom agents (`.kiro/agents/`), the `new-cartridge` skill (`.kiro/skills/`) and the MCP setup (`.kiro/settings/mcp.json`).

## Custom agents

Files: `.kiro/agents/`.

| Agent | File | Tools | Purpose |
| --- | --- | --- | --- |
| `access-reviewer` | `.kiro/agents/access-reviewer.json` | read; shell only for `npm run test*`, `npm run typecheck`, `git diff*`, `git log*` | Reviews apps against the one-signal rules and basic accessibility. Read-only. |
| `submission-auditor` | `.kiro/agents/submission-auditor.json` | the same | Checks the repo against the submission checklist. Read-only. |

Both files pass `kiro-cli agent validate --path <file>`.

The `new-cartridge` skill (`.kiro/skills/new-cartridge/SKILL.md`) turns a game idea into a design-first spec, then a new folder in `apps/` following the cartridge contract, then runs typecheck, tests and invariants. `pumpkin-catch`, `ghost-glide` and `magic-pot` followed its flow.

## Agent hooks

Files: `.kiro/hooks/quality.json` and `.kiro/hooks/workflow.json`.

| Hook | File | Trigger | Action |
| --- | --- | --- | --- |
| `engine-tests-on-save` | `quality.json` | PostFileSave, `skeleton/src/.*\.ts$` | `npm run -s test:skeleton` |
| `green-before-task` | `quality.json` | PreTaskExec | `npm run -s typecheck && npm run -s test:skeleton \|\| exit 2` (exit 2 blocks the task) |
| `invariants-after-task` | `quality.json` | PostTaskExec | `npm run -s test:invariants` |
| `property-test-for-new-adapter` | `quality.json` | PostFileCreate, `skeleton/src/adapters/.*\.ts$` | agent prompt: add an equivalence property test against the press adapter |
| `one-signal-reminder` | `workflow.json` | UserPromptSubmit | agent prompt: the one-signal reminder |

The hooks keep every spec task honest: a task cannot start on a red build, and after every task the invariant suite proves again that each cartridge can be finished with one signal.

## Spec-driven development (compared with vibe coding)

**Spec-driven, not vibe coding.** For each part of the app I built with Kiro, it first wrote a plan: requirements, a design and an ordered list of tasks. The plans were very precise, so every stage was done carefully and kept to the project's rules in the steering (above all the one-signal rule). The task lists broke the work into stages in the right order, showed the progress, and made it clear how much work was left. Small adjustments in between I made by hand, outside a spec.

**One concrete example: `ghost-hop`**, one of the specs made in Kiro (`.kiro/specs/ghost-hop/.config.kiro`: a requirements-first feature spec). Kiro wrote `requirements.md`, then `design.md`, then `tasks.md`, and worked through the tasks in order; its own record of each task run and of the property tests' results is `.kiro/specs/ghost-hop/tasks.meta.json`.

**What helped most.** Planning first and writing down the rules mattered most. It let me meet every goal of the MVP and have a working demo in a short time. For me Kiro's main advantage is the order it brings: precise, thought-out plans and processes for every step of the implementation, which make the work orderly and make it easy to find your way around the project.

### The specs (`.kiro/specs/`)

| Spec | Type | Status | Files |
| --- | --- | --- | --- |
| `signal-engine` | Feature, requirements-first | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `console-shell` | Feature, requirements-first; later requirements added to the spec with their tasks: 20 (the full insert and eject animation), 21 (big screen), 22 (the 16-bit console look), 23 (switch safety, wake lock, touch guards, soft sound, session time), 24-28 (the room, day and night, the zoom), 29-34 (simple and fool-proof: nothing starts on its own, the games menu on the TV, "How do you want to play?", End, the tutorial banner, blowing withdrawn) | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `therapist-panel` | Feature, requirements-first | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `retro-redesign` | Feature, design-first | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `ghost-hop` | Feature, requirements-first; Requirement 22 (pumpkin steps and reveal clouds, no graves) | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `candle-keeper` | Feature, requirements-first; Requirements 22-23 (the glow ring over the ghost's head, the autumn night) | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `music-box` | Feature, design-first | all tasks done | `design.md`, `requirements.md`, `tasks.md` |
| `motion-adapter` | Quick spec | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `pumpkin-catch` | Feature, design-first (the `new-cartridge` skill's flow); later: the trapdoor is the window, the "now!" glow, the miss hop | all tasks done | `design.md`, `requirements.md`, `tasks.md` |
| `ghost-glide` | Feature, design-first (the `new-cartridge` skill's flow) | all tasks done | `design.md`, `requirements.md`, `tasks.md` |
| `magic-pot` | Feature, design-first (the `new-cartridge` skill's flow) | all tasks done | `design.md`, `requirements.md`, `tasks.md` |
| `blow-adapter` | Quick spec; withdrawn on 2026-11-30 (blowing hard can make a child dizzy), the detector kept as an unused module | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `pwa-offline` | Quick spec | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `face-adapter` | Feature (play with the face); criterion 1.10 and task 17 (a calm face first) were added in Kiro | all tasks done | `requirements.md`, `design.md`, `tasks.md` |
| `sticker-album` | Feature (the sticker album and animals on the plates) | all tasks done | `requirements.md`, `design.md`, `tasks.md` |

Made in Kiro (each with Kiro's own `.config.kiro` and `tasks.meta.json`): `signal-engine`, `console-shell`, `therapist-panel`, `retro-redesign`, `ghost-hop`, `candle-keeper`. The other specs (also `face-adapter` and `sticker-album`) were written later in the same format by Claude Opus 5.5, after our Kiro credits ran out (see the README Disclosure).

## Steering docs

Files: `.kiro/steering/`.

| File | Inclusion | What it holds |
| --- | --- | --- |
| `product.md` | always | Pitch, users, console, the four games, settings, hard rules, wording |
| `tech.md` | always | Stack, architecture, signal sources, filters, audio, the properties proven with tests |
| `structure.md` | always | Repo layout and module boundaries |
| `one-signal-rules.md` | always | The one-signal rules for every feature, game and screen |
| `design-system.md` | fileMatch: `apps/**`, `skeleton/src/console/**`, `skeleton/src/art/**`, `index.html`, `debug.html` | Palettes, pixel grid, font, the HD ghost, game art, motion and flash limits, sound |
| `testing.md` | auto (`testing`) | Rules for unit, property-based and invariant tests |
| `daily-log.md` | manual (`/daily-log`) | Writes the daily entry in `docs/kiro-log/` |
| `writeup-b1.md` | manual (`/writeup-b1`) | Polish notes to simple English (B1) |
| `preflight.md` | manual (`/preflight`) | The submission checklist, PASS or FAIL per item |

The one-signal rule lives in `one-signal-rules.md`, which is always included, so every spec and every task saw it. Tests read the steering too: `tests/unit/design-system-steering.test.ts` checks that `design-system.md` documents the real palettes, font metrics and type scale.

## MCP

File: `.kiro/settings/mcp.json`.

| Server | Command | Use |
| --- | --- | --- |
| `playwright` | `npx @playwright/mcp@latest` | Opens the console and the games in a browser at phone and desktop sizes for the design and accessibility review |

## Property-based testing

- Each spec's correctness properties are property-based tests (fast-check) tagged `// Feature: <spec>, Property N: <title>`; the properties are written in the specs' `design.md` files under `.kiro/specs/` (for example `.kiro/specs/signal-engine/design.md`), and `.kiro/steering/testing.md` holds the rules.
- `tests/property/`: fast-check properties of the engine, adapters (press, sound and motion give the same events for the same on/off timeline), settings codec, scanner, shell flow, panel, layout (including the big-screen layout), the games menu and the ways-to-play layout (`tv-menu-layout.property.test.ts`), the tutorial policy (`tutorial.property.test.ts`), the ways to play and which source listens (`control-choice.property.test.ts`), nothing starting on its own at Home (`home-pick.property.test.ts`), art, the PNG encoder and every game's logic. The unused blow detector keeps its unit tests (`tests/unit/blow-detector.test.ts`).
- `tests/invariants/`: every cartridge found in `apps/*/cartridge.json` completes with one signal for any filter settings, its progress never goes down and its summary counts every accepted signal; plus the public API, art, storage and screenshot-harness boundaries.
- Run: `npm test`, `npm run test:skeleton`, `npm run test:invariants`.

## Kiro powers

Not used: no Kiro Powers (add-ons installed with `kiro-cli powers install`) were installed for this project.

## Where Kiro surprised me

What surprised me most was how precise the prompts and instructions are that Kiro writes for the AI: the requirements, the designs and the task lists. This made the work much easier and much faster, and it let me turn the idea into a working app far sooner.

The project kept to clear rules from the first day to the last, and the work stayed in order. The AI models followed what was set in the `.kiro` folder. This gave the work a system, and it stopped the model from making things up or drifting away from the plan we set at the very start. With normal prompting I often have to repeat what I wrote before, and the model loses the thread or moves away from what we agreed at the start of the project. Working with Kiro kept a good standard of work, improved the quality of the final product and made the build faster.

Two more things showed me how strong this is. The rules were not only written down: Kiro turned the correctness properties in the designs into property-based tests, so the code checks them on every test run. And when our Kiro credits ran out, the specs and the steering in `.kiro/`, with the tests Kiro had set up, kept guiding the rest of the work, so the project kept its direction.

In the future I will consider Kiro again, especially for larger projects. I will certainly keep testing it on projects where splitting the work into tasks for AI agents is an important part of the job.

## Evidence log

- `docs/kiro-log/`: screenshots from the visual reviews, one folder per review (for example `redesign/`, `ghost-hop/`, `candle-keeper/`, `music-box/`, `pumpkin-catch/`, `console/`); daily entries go here with `/daily-log` (`.kiro/steering/daily-log.md`).
- `scripts/screenshots.mjs`: the screenshot harness used for the reviews (development only, not part of the build).

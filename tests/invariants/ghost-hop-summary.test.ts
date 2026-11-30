import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { logic, type GhostHopState } from '../../apps/ghost-hop/logic';
import type { GameLogic } from '../../skeleton/src/cartridge';
import {
  createConsoleController,
  type ControllerView,
  type LoadedCartridge,
} from '../../skeleton/src/console/console-controller';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';
import { SignalEngine } from '../../skeleton/src/engine';
import type { SessionSummary } from '../../skeleton/src/session/session-tracker';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';
import { NUM_RUNS, filtersArb } from '../helpers/ghost-hop-arbs';

// A whole Ghost Hop run through the real ConsoleController and the real SignalEngine, with a fake
// clock: the summary counts exactly the presses that moved the ghost. No Phaser is imported.

const manifest = validateManifest(JSON.parse(readFileSync(resolve(__dirname, '../../apps/ghost-hop/cartridge.json'), 'utf8')));
if (!manifest.ok) throw new Error('apps/ghost-hop/cartridge.json is not a valid manifest');
const ENTRY = { folder: 'ghost-hop', manifest: manifest.manifest };

/** Longest frame of the fake clock while the test waits. */
const FRAME_MS = 50;

const rawStepArb = fc.record({
  dt: fc.oneof(fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 800 }), fc.integer({ min: 0, max: 2500 })),
  on: fc.boolean(),
  frame: fc.boolean(),
});

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('Ghost Hop summary invariant', () => {
  // Feature: ghost-hop, Property 17: Summary repetitions equal the final position
  // **Validates: Requirements 11.3, 11.6, 21.11**
  it('the summary repetition count equals the presses that moved the ghost, the final position', async () => {
    await fc.assert(
      fc.asyncProperty(
        filtersArb,
        fc.integer({ min: 1, max: 10 }),
        fc.array(rawStepArb, { maxLength: 60 }), // random raw timeline
        fc.integer({ min: 0, max: 12 }), // clean taps after it (may finish the run and press during the celebration)
        fc.boolean(), // wait for the celebration to end, or eject at once
        async (filters, target, timeline, taps, waitForEnd) => {
          const seen: {
            completion: SessionSummary | null;
            ejected: { summary: SessionSummary; targetReached: boolean | undefined } | null;
          } = { completion: null, ejected: null };
          const view: ControllerView = {
            setShellState: () => undefined,
            setHighlightIndex: () => undefined,
            setSummary: (summary, targetReached) => {
              if (summary !== null) seen.ejected = { summary, targetReached };
            },
            setCompletion: (c) => {
              if (c !== null) seen.completion = c.summary;
            },
            setPanelOpen: () => undefined,
            skipTransition: () => undefined,
          };
          let getState: () => unknown = () => null;
          const ctl = createConsoleController({
            shelf: [ENTRY],
            settings: { ...DEFAULT_CONSOLE_SETTINGS, ...filters, repetitionTarget: target },
            view,
            engine: new SignalEngine(filters),
            loadCartridge: async () => ({ logic: logic as GameLogic<unknown>, scene: class {} }) as LoadedCartridge,
            mountGame: (_loaded, read) => {
              getState = read;
            },
            unmountGame: () => undefined,
            warn: () => undefined,
          });

          ctl.start('ghost-hop');
          await flush();
          ctl.transitionEnded();
          ctl.chooseControl('press');
          expect(ctl.shell.screen).toBe('playing');

          let t = 0;
          let lastFrame = 0;
          let moves = 0;
          let lastPosition = 0;
          // Once the completion view shows, the run is over: a further press would pick a choice.
          const over = (): boolean => ctl.completionActive;
          const frame = (): void => {
            ctl.frame(t - lastFrame, t);
            lastFrame = t;
            const position = (getState() as GhostHopState).position;
            moves += position - lastPosition;
            lastPosition = position;
          };
          /** Frames of at most FRAME_MS until `until`. */
          const runTo = (until: number): void => {
            while (!over() && t < until) {
              t = Math.min(until, t + FRAME_MS);
              frame();
            }
          };
          const raw = (on: boolean): void => {
            if (!over()) ctl.onRaw(t, on);
          };

          // 1. A random raw timeline; several raw changes may reach the controller in one frame.
          for (const step of timeline) {
            if (over()) break;
            t += step.dt;
            raw(step.on);
            if (step.frame) frame();
          }
          // 2. Clean taps: off first (no press can still be due), then on past the ignore-repeat window,
          //    held past the acceptance delay, off.
          raw(false);
          runTo(t + 1);
          for (let i = 0; i < taps && !over(); i++) {
            runTo(t + filters.ignoreRepeatMs + 1);
            raw(true);
            runTo(t + filters.acceptanceDelayMs + 1);
            raw(false);
            runTo(t + 1);
          }
          // 3. Let the celebration end with no signal, or eject now.
          if (waitForEnd) runTo(t + 4000);

          const final = getState() as GhostHopState;
          expect(moves).toBe(final.position);
          if (ctl.completionActive) {
            expect(final.position).toBe(final.steps);
            expect(seen.completion?.repetitions).toBe(final.position);
            expect(ctl.gameSummary.repetitions).toBe(final.position);
          } else {
            ctl.eject();
            expect(seen.ejected?.summary.repetitions).toBe(final.position);
            expect(seen.ejected?.targetReached).toBe(logic.isComplete(final));
          }
        },
      ),
      NUM_RUNS,
    );
  });
});

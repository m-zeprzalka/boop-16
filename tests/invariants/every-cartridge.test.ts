import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import type { GameLogic, GameSettings } from '../../skeleton/src/cartridge';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';

/**
 * Every cartridge on the shelf is playable with one signal.
 *
 * The suite finds the cartridges the way the console does: every folder in
 * apps/ with a valid cartridge.json. A new folder is covered with no change
 * here. For each one, fast-check draws filter settings over the whole allowed
 * ranges, a repetition target and a one-signal player (how long each signal
 * stays on, how long it rests), feeds the on/off timeline through the
 * SignalEngine into the game logic and proves:
 *
 * - the game always completes, within a bounded play time per repetition, and then reaches its
 *   summary on its own within a bounded time;
 * - progress never decreases;
 * - the repetition count the summary shows (the logic's `repetitions`, or the
 *   accepted presses received before completion, as the console counts them)
 *   equals the target: one per accepted signal (a press, a hold, or a catch
 *   in a timing game, where a press outside the window is a try).
 *
 * No Phaser and no DOM are imported: only logic.ts of each app.
 */

const appsDir = resolve(__dirname, '../../apps');

interface Cartridge {
  readonly folder: string;
  readonly id: string;
}

const cartridges: Cartridge[] = readdirSync(appsDir, { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(resolve(appsDir, e.name, 'cartridge.json')))
  .flatMap((e) => {
    const data: unknown = JSON.parse(readFileSync(resolve(appsDir, e.name, 'cartridge.json'), 'utf8'));
    const result = validateManifest(data);
    return result.ok ? [{ folder: e.name, id: result.manifest.id }] : [];
  })
  .sort((a, b) => a.folder.localeCompare(b.folder));

async function loadLogic(folder: string): Promise<GameLogic<unknown>> {
  const mod = (await import(/* @vite-ignore */ `../../apps/${folder}/logic.ts`)) as { logic: GameLogic<unknown> };
  return mod.logic;
}

const filtersArb = fc.record({
  acceptanceDelayMs: fc.oneof(fc.constantFrom(0, 2000), fc.integer({ min: 0, max: 2000 })),
  ignoreRepeatMs: fc.oneof(fc.constantFrom(0, 3000), fc.integer({ min: 0, max: 3000 })),
  holdThresholdMs: fc.oneof(fc.constantFrom(300, 5000), fc.integer({ min: 300, max: 5000 })),
});

/**
 * A one-signal player: each repetition the signal goes on, stays on past the
 * acceptance delay and the hold threshold (plus `extraOnMs`), then rests at
 * least the ignore-repeat window (plus `restMs`). Frames are `frameMs` long.
 */
const playerArb = fc.record({
  extraOnMs: fc.integer({ min: 1, max: 600 }),
  restMs: fc.integer({ min: 0, max: 1500 }),
  frameMs: fc.constantFrom(16, 33, 50, 100),
});

/**
 * Play time allowed per repetition. In most games one signal is one repetition (at most about 12.4 s
 * for the slowest player below). A timing game may need a few tries per repetition, and its target
 * must come round to where it can be caught: PUMPKIN CATCH needs at most three misses, one slowest
 * 12-s lap for the pumpkin to reach the trapdoor and wait there, and one more signal.
 */
const PLAY_BOUND_MS_PER_REP = 65_000;

/**
 * After the last repetition a game may play its ending on its own; it must be ready for the summary
 * within this time, whatever the target. MUSIC BOX finishes the phrase it plays and at most one
 * queued phrase (3.5 s each), then plays its whole melody (at most about 21 s).
 */
const ENDING_BOUND_MS = 30_000;

/** A timing game plays several signals per repetition at frame steps, so its run takes longer than the default 5 s. */
const PROPERTY_TIMEOUT_MS = 30_000;

describe('every cartridge on the shelf is playable with one signal', () => {
  it('finds every valid cartridge in apps/ (at least three games)', () => {
    expect(cartridges.length).toBeGreaterThanOrEqual(3);
    for (const { folder, id } of cartridges) expect(id, folder).toBe(folder);
  });

  for (const { folder } of cartridges) {
    describe(folder, () => {
      it('has every file of the cartridge layout', () => {
        for (const file of ['cartridge.json', 'logic.ts', 'scene.ts', 'index.html', 'main.ts']) {
          expect(existsSync(resolve(appsDir, folder, file)), `${folder}/${file}`).toBe(true);
        }
      });

      it('completes, reaches its summary, never lowers progress and counts every accepted signal', async () => {
        const logic = await loadLogic(folder);
        fc.assert(
          fc.property(filtersArb, fc.integer({ min: 1, max: 25 }), playerArb, (filters, target, player) => {
            const settings: GameSettings = { ...filters, repetitionTarget: target, language: 'en', stepReveal: 'none' };
            const engine = new SignalEngine(filters);
            let game = logic.create(settings);
            let now = 0;
            let last = logic.progress(game);
            let pressesBeforeComplete = 0;

            const step = (events: readonly SignalEvent[], dt: number): void => {
              const wasComplete = logic.isComplete(game);
              game = logic.update(game, events, dt);
              if (!wasComplete) pressesBeforeComplete += events.filter((e) => e.type === 'press').length;
              const p = logic.progress(game);
              expect(p).toBeGreaterThanOrEqual(last);
              expect(p).toBeLessThanOrEqual(1);
              last = p;
            };
            const runFor = (ms: number): void => {
              for (let t = 0; t < ms; t += player.frameMs) {
                now += player.frameMs;
                step(engine.advanceTo(now), player.frameMs);
              }
            };

            // A timing game may need a few tries per repetition (a miss has no penalty).
            while (!logic.isComplete(game) && now < target * PLAY_BOUND_MS_PER_REP) {
              step(engine.setRaw(true, now), 0);
              runFor(filters.acceptanceDelayMs + filters.holdThresholdMs + player.extraOnMs);
              step(engine.setRaw(false, now), 0);
              runFor(filters.ignoreRepeatMs + player.restMs + player.frameMs);
            }
            expect(logic.isComplete(game)).toBe(true);
            expect(logic.progress(game)).toBe(1);

            // The ending plays out on its own (no press needed) and the summary may show.
            const ready = (): boolean => (logic.isReadyForSummary ? logic.isReadyForSummary(game) : logic.isComplete(game));
            for (let t = 0; t < ENDING_BOUND_MS && !ready(); t += 100) {
              now += 100;
              step(engine.advanceTo(now), 100);
            }
            expect(ready()).toBe(true);

            // The summary's count, as the console takes it, is one per repetition: the target. A game
            // without its own count counts every accepted press; a timing game may also have had misses.
            const shown = logic.repetitions !== undefined ? logic.repetitions(game) : pressesBeforeComplete;
            expect(shown).toBe(target);
            if (logic.repetitions === undefined) expect(engine.pressCount).toBe(target);
            else expect(engine.pressCount).toBeGreaterThanOrEqual(target);
          }),
          { numRuns: 60 },
        );
      }, PROPERTY_TIMEOUT_MS);
    });
  }
});

describe('every cartridge tells the child what to do', () => {
  const manifests = readdirSync(appsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(resolve(appsDir, e.name, 'cartridge.json')))
    .map((e) => ({ folder: e.name, data: JSON.parse(readFileSync(resolve(appsDir, e.name, 'cartridge.json'), 'utf8')) as unknown }));

  it.each(manifests.map((m) => [m.folder, m.data] as const))(
    '%s has a short, friendly how-to sentence for tapping and for the voice, in EN and PL',
    (_folder, data) => {
      const result = validateManifest(data);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const howTo = result.manifest.howTo;
      expect(howTo).toBeDefined();
      for (const way of ['press', 'voice'] as const) {
        for (const lang of ['en', 'pl'] as const) {
          const text = howTo?.[way][lang] ?? '';
          expect(text.length, `${way} ${lang}`).toBeGreaterThan(5);
          expect(text, `${way} ${lang}`).toMatch(/!$/);
          expect(text, `${way} ${lang}`).not.toMatch(/\b(therapy|treat|cure|diagnos|terapi|leczy)/i);
        }
      }
      // Blowing was withdrawn: no cartridge names it.
      expect(result.manifest.bestSignals as readonly string[]).not.toContain('blow');
    },
  );
});

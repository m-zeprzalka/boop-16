import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { logic as placeholderLogic } from '../helpers/placeholder-logic';
import { createConsoleController, type ControllerView, type LoadedCartridge } from '../../skeleton/src/console/console-controller';
import type { ShelfEntry } from '../../skeleton/src/console/discovery';
import { SignalEngine } from '../../skeleton/src/engine/signal-engine';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';
import type { ShellScreen } from '../../skeleton/src/console/shell-flow';

const entry = (id: string): ShelfEntry => ({
  folder: id,
  manifest: {
    id,
    title: { en: id, pl: id },
    therapyGoal: { en: 'g', pl: 'g' },
    bestSignals: ['press'],
    labelColors: { background: '#000000', accent: '#ffffff', text: '#ffffff' },
  },
});

const SHELF = ['a', 'b', 'c', 'd', 'e', 'f'].map(entry);

/** What the child (or the room) does: a raw signal change, time passing, a tap outside the buttons. */
type Act =
  | { readonly kind: 'raw'; readonly on: boolean; readonly gapMs: number }
  | { readonly kind: 'wait'; readonly ms: number }
  | { readonly kind: 'directPress' };

const actArb: fc.Arbitrary<Act> = fc.oneof(
  fc.record({ kind: fc.constant('raw' as const), on: fc.boolean(), gapMs: fc.integer({ min: 0, max: 3000 }) }),
  fc.record({ kind: fc.constant('wait' as const), ms: fc.integer({ min: 0, max: 6000 }) }),
  fc.constant<Act>({ kind: 'directPress' }),
);

function setup(screenLog: ShellScreen[], highlights: Array<number | null>) {
  const view: ControllerView = {
    setShellState: (s) => screenLog.push(s.screen),
    setHighlightIndex: (i) => highlights.push(i),
    setSummary: () => undefined,
    setCompletion: () => undefined,
    setPanelOpen: () => undefined,
    skipTransition: () => undefined,
  };
  const settings = { ...DEFAULT_CONSOLE_SETTINGS, scanning: false };
  const ctl = createConsoleController({
    shelf: SHELF,
    settings,
    view,
    engine: new SignalEngine({ acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 300 }),
    loadCartridge: async () => ({ logic: placeholderLogic, scene: class {} }) as LoadedCartridge,
    mountGame: () => undefined,
    unmountGame: () => undefined,
    warn: () => undefined,
  });
  return ctl;
}

describe('the games list: nothing starts on its own', () => {
  // Feature: console-shell, Property 30: With scanning off no signal and no amount of time picks a game or moves the highlight; a click always picks
  // **Validates: Requirements 29.1, 29.2, 29.3**
  it('Property 30: signals and time never leave Home or move the highlight; a click on any game inserts it', () => {
    fc.assert(
      fc.property(fc.array(actArb, { maxLength: 60 }), fc.integer({ min: 0, max: SHELF.length - 1 }), (acts, clicked) => {
        const screens: ShellScreen[] = [];
        const highlights: Array<number | null> = [];
        const ctl = setup(screens, highlights);
        ctl.start();
        let t = 0;
        for (const act of acts) {
          if (act.kind === 'raw') {
            t += act.gapMs;
            ctl.onRaw(t, act.on);
            ctl.frame(16, t);
          } else if (act.kind === 'wait') {
            t += act.ms;
            ctl.frame(act.ms, t);
          } else {
            ctl.directPress(t);
            ctl.frame(16, t);
          }
          expect(ctl.shell.screen).toBe('home');
        }
        ctl.pickHighlighted(); // Enter with no keyboard highlight: nothing
        expect(ctl.shell.screen).toBe('home');
        expect(screens.every((s) => s === 'home')).toBe(true);
        expect(highlights.every((h) => h === null)).toBe(true);
        ctl.pick(SHELF[clicked]!.manifest.id);
        expect(ctl.shell).toEqual({ screen: 'inserting', cartridgeId: SHELF[clicked]!.manifest.id });
      }),
      { numRuns: 200 },
    );
  });
});

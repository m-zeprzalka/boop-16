import { describe, it, expect } from 'vitest';
import { dispatchSignalEvents } from '../../skeleton/src/console/signal-dispatch';
import type { SignalEvent } from '../../skeleton/src/engine/signal-engine';
import type { ShellScreen } from '../../skeleton/src/console/shell-flow';

type Counts = { scanner: number; shell: number; game: number; gameEvents: SignalEvent[] };

function run(
  screen: ShellScreen,
  events: readonly SignalEvent[],
  scannerActive: boolean,
  gameActive = true,
  completionShown?: boolean,
): Counts {
  const c: Counts = { scanner: 0, shell: 0, game: 0, gameEvents: [] };
  dispatchSignalEvents(
    events,
    {
      scanner: { active: scannerActive, onPress: () => void c.scanner++ },
      ...(completionShown === undefined ? {} : { completionShown }),
      shellFlow: { onPress: () => void c.shell++ },
      gameLogic: {
        active: gameActive,
        onEvents: (e) => {
          c.game++;
          c.gameEvents.push(...e);
        },
      },
    },
    screen,
  );
  return c;
}

const press: SignalEvent = { type: 'press', timestamp: 1 };
const release: SignalEvent = { type: 'release', timestamp: 2 };
const hold: SignalEvent = { type: 'hold', timestamp: 3 };

// [screen, event, scannerActive, expected scanner, shell, game calls]
// A menu (home, choosing, summary) takes a signal only while its scanner is active (one-switch
// scanning on); with scanning off a signal there does nothing at all.
const table: Array<[ShellScreen, SignalEvent, boolean, number, number, number]> = [
  ['home', press, false, 0, 0, 0],
  ['home', press, true, 1, 0, 0],
  ['home', release, false, 0, 0, 0],
  ['home', hold, true, 0, 0, 0],
  ['choosing', press, false, 0, 0, 0],
  ['choosing', press, true, 1, 0, 0],
  ['choosing', release, true, 0, 0, 0],
  ['choosing', hold, true, 0, 0, 0],
  ['inserting', press, false, 0, 1, 0],
  ['inserting', press, true, 0, 1, 0],
  ['inserting', release, false, 0, 0, 0],
  ['inserting', hold, false, 0, 0, 0],
  ['playing', press, false, 0, 0, 1],
  ['playing', release, false, 0, 0, 1],
  ['playing', hold, false, 0, 0, 1],
  ['playing', press, true, 1, 0, 0],
  ['playing', release, true, 0, 0, 0],
  ['playing', hold, true, 0, 0, 0],
  ['summary', press, false, 0, 0, 0],
  ['summary', press, true, 1, 0, 0],
  ['summary', release, false, 0, 0, 0],
  ['summary', hold, true, 0, 0, 0],
];

describe('dispatchSignalEvents routing table', () => {
  it.each(table)('%s / %o / scannerActive=%s', (screen, ev, active, s, f, g) => {
    const c = run(screen, [ev], active);
    expect([c.scanner, c.shell, c.game]).toEqual([s, f, g]);
  });

  it('forwards the whole batch, unchanged, to the game while playing', () => {
    const batch = [press, hold, release];
    const c = run('playing', batch, false);
    expect(c.game).toBe(1);
    expect(c.gameEvents).toEqual(batch);
  });

  it('does not call the game with an empty batch', () => {
    expect(run('playing', [], false).game).toBe(0);
  });

  it('ignores events for an inactive game', () => {
    const c = run('playing', [press], false, false);
    expect([c.scanner, c.shell, c.game]).toEqual([0, 0, 0]);
  });

  it('calls the scanner once per press in a batch', () => {
    expect(run('home', [press, release, press], true).scanner).toBe(2);
  });

  it('with the completion choice shown and scanning off, a signal reaches neither the menu nor the game', () => {
    const c = run('playing', [press, release, hold], false, true, true);
    expect([c.scanner, c.shell, c.game]).toEqual([0, 0, 0]);
  });

  it('with the completion choice shown and scanning on, a press picks', () => {
    const c = run('playing', [press, release], true, true, true);
    expect([c.scanner, c.shell, c.game]).toEqual([1, 0, 0]);
  });
});

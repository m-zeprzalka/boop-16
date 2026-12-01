import { describe, expect, it } from 'vitest';
import { logic as placeholderLogic } from '../helpers/placeholder-logic';
import { logic as ghostHopLogic, type GhostHopState } from '../../apps/ghost-hop/logic';
import type { GameLogic, GameSettings, StepReveal } from '../../skeleton/src/cartridge';
import { loadCartridgeModules } from '../../skeleton/src/console/cartridge-loader';
import {
  createConsoleController,
  type ControllerView,
  type LoadedCartridge,
} from '../../skeleton/src/console/console-controller';
import type { ShelfEntry } from '../../skeleton/src/console/discovery';
import { SignalEngine, type SignalEvent } from '../../skeleton/src/engine/signal-engine';
import type { SessionSummary } from '../../skeleton/src/session/session-tracker';
import { DEFAULT_CONSOLE_SETTINGS, type ConsoleSettings } from '../../skeleton/src/settings/console-settings';
import type { ShellState } from '../../skeleton/src/console/shell-flow';
import type { ControlChoiceView, TutorialView } from '../../skeleton/src/console/console-controller';
import type { SignalSource } from '../../skeleton/src/settings/console-settings';
import { TUTORIAL_REMINDER_MS } from '../../skeleton/src/console/tutorial';
import type { AnimalId } from '../../skeleton/src/art/stickers';

function entry(id: string): ShelfEntry {
  return {
    folder: id,
    manifest: {
      id,
      title: { en: id, pl: id },
      therapyGoal: { en: 'g', pl: 'g' },
      bestSignals: ['press'],
      labelColors: { background: '#000000', accent: '#ffffff', text: '#ffffff' },
      labelArt: 'default',
    },
  };
}

/** A fake game with an ending: complete at the target, ready after CELEBRATION_MS or a press while complete. */
interface CelebrationState {
  readonly position: number;
  readonly target: number;
  readonly celebrationMs: number;
  readonly ready: boolean;
  /** All elapsed time the logic was given, to see that it keeps stepping. */
  readonly elapsedMs: number;
}

const CELEBRATION_MS = 1000;

const celebrationLogic: GameLogic<CelebrationState> = {
  create: (s) => ({ position: 0, target: s.repetitionTarget, celebrationMs: 0, ready: false, elapsedMs: 0 }),
  update(state, events, elapsedMs) {
    let { position, celebrationMs, ready } = state;
    for (const e of events) {
      if (e.type !== 'press') continue;
      if (position < state.target) position += 1;
      else ready = true;
    }
    if (position === state.target && !ready) {
      celebrationMs += elapsedMs;
      if (celebrationMs >= CELEBRATION_MS) ready = true;
    }
    return { position, target: state.target, celebrationMs, ready, elapsedMs: state.elapsedMs + elapsedMs };
  },
  progress: (s) => s.position / s.target,
  isComplete: (s) => s.position === s.target,
  isReadyForSummary: (s) => s.ready,
};

function setup(
  opts: {
    load?: 'ok' | 'null' | 'reject';
    target?: number;
    logic?: GameLogic<never>;
    stepReveal?: StepReveal;
    language?: 'en' | 'pl';
    /** One-switch scanning (default on here: most of these tests drive the menus with signals). */
    scanning?: boolean;
    controls?: readonly SignalSource[];
    seen?: readonly string[];
    /** The sticker album: what a finished run earns (boot adds it to the album on this device). */
    earnSticker?: () => AnimalId | null;
  } = {},
) {
  const log: string[] = [];
  const shells: ShellState[] = [];
  const highlights: Array<number | null> = [];
  const warnings: string[] = [];
  const summaries: Array<{ repetitions: number; targetReached: boolean | undefined }> = [];
  /** Every summary the view was given, whole (the eject summary and the completion view). */
  const ejectSummaries: SessionSummary[] = [];
  const completionSummaries: SessionSummary[] = [];
  const completionStickers: Array<AnimalId | null | undefined> = [];
  const choices: Array<ControlChoiceView | null> = [];
  const tutorials: Array<TutorialView | null> = [];
  const chosen: SignalSource[] = [];
  const marked: string[] = [];
  let getState: () => unknown = () => null;
  const view: ControllerView = {
    setShellState: (s) => shells.push(s),
    setHighlightIndex: (i) => highlights.push(i),
    setSummary: (summary, targetReached) => {
      if (summary !== null) {
        summaries.push({ repetitions: summary.repetitions, targetReached });
        ejectSummaries.push(summary);
      }
    },
    setCompletion: (c) => {
      if (c !== null) completionSummaries.push(c.summary);
      if (c !== null) completionStickers.push(c.sticker);
      log.push(c === null ? 'completion:none' : `completion:${c.choiceIndex}`);
    },
    setPanelOpen: () => undefined,
    skipTransition: () => log.push('skip'),
    setControlChoice: (c) => choices.push(c),
    setTutorial: (v) => tutorials.push(v),
  };
  const settings: ConsoleSettings = {
    ...DEFAULT_CONSOLE_SETTINGS,
    repetitionsAuto: false,
    repetitionTarget: opts.target ?? 2,
    scanIntervalMs: 1000,
    stepReveal: opts.stepReveal ?? DEFAULT_CONSOLE_SETTINGS.stepReveal,
    language: opts.language ?? DEFAULT_CONSOLE_SETTINGS.language,
    scanning: opts.scanning ?? true,
  };
  const engine = new SignalEngine({ acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 1000 });
  const logic = (opts.logic ?? placeholderLogic) as GameLogic<unknown>;
  const ctl = createConsoleController({
    shelf: [entry('a'), entry('b')],
    settings,
    view,
    engine,
    loadCartridge: async () => {
      if (opts.load === 'reject') throw new Error('boom');
      return opts.load === 'null' ? null : ({ logic, scene: class {} } as LoadedCartridge);
    },
    mountGame: (_loaded, read) => {
      getState = read;
      log.push('mount');
    },
    unmountGame: () => log.push('unmount'),
    warn: (m) => warnings.push(m),
    controlOptions: () => opts.controls ?? ['press', 'sound'],
    onControlChosen: (source) => chosen.push(source),
    tutorialSeen: (id) => (opts.seen ?? []).includes(id) || marked.includes(id),
    markTutorialSeen: (id) => marked.push(id),
    earnSticker: opts.earnSticker,
  });
  let t = 0;
  const tick = (ms: number) => {
    t += ms;
    ctl.frame(ms, t);
  };
  const tap = () => {
    ctl.onRaw(t, true);
    ctl.onRaw(t + 1, false);
    tick(16);
  };
  /** Two whole presses that reach the controller in the same frame. */
  const doubleTap = () => {
    ctl.onRaw(t, true);
    ctl.onRaw(t + 1, false);
    ctl.onRaw(t + 2, true);
    ctl.onRaw(t + 3, false);
    tick(16);
  };
  /** One on-period of `ms` (the engine's hold threshold is 1000 ms), then the release in the next frame. */
  const holdFor = (ms: number) => {
    ctl.onRaw(t, true);
    tick(ms);
    ctl.onRaw(t, false);
    tick(16);
  };
  const state = () => getState() as CelebrationState;
  return {
    ctl, log, shells, highlights, warnings, summaries, ejectSummaries, completionSummaries, completionStickers, settings,
    choices, tutorials, chosen, marked,
    tick, tap, doubleTap, holdFor, state, now: () => t,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

/** Home -> pick the first cartridge -> skip the transition -> choose tapping (scanning: one press) -> playing. */
async function play(s: ReturnType<typeof setup>): Promise<void> {
  s.ctl.start();
  s.tap();
  await flush();
  s.tap();
  expect(s.ctl.shell.screen).toBe('choosing');
  s.tap(); // the scanning highlight starts on the way played last: tapping
  expect(s.ctl.shell.screen).toBe('playing');
}

describe('console controller', () => {
  it('scans the shelf and picks the highlighted entry with one press', () => {
    const s = setup();
    s.ctl.start();
    s.tick(1000); // highlight moves to entry b
    expect(s.highlights.at(-1)).toBe(1);
    s.tap();
    expect(s.ctl.shell).toEqual({ screen: 'inserting', cartridgeId: 'b' });
  });

  it('plays a whole game with presses only, then ejects back to Home', async () => {
    const s = setup({ target: 2 });
    s.ctl.start();
    s.tap(); // pick a
    await flush();
    s.tap(); // skip the transition
    expect(s.ctl.shell.screen).toBe('choosing');
    s.tap(); // choose tapping
    expect(s.ctl.shell.screen).toBe('playing');
    expect(s.log).toContain('mount');
    s.tap();
    s.tap(); // second press completes the game
    expect(s.ctl.completionActive).toBe(true);
    expect(s.ctl.gameSummary.repetitions).toBe(2);
    s.tick(1000); // choice moves to "Back to the games"
    s.tap();
    expect(s.ctl.shell).toEqual({ screen: 'home', cartridgeId: null });
    expect(s.log).toContain('unmount');
  });

  it('End during a game shows the summary; a scanned press there goes back to the games', async () => {
    const s = setup({ target: 3 });
    await play(s);
    s.tap();
    s.ctl.eject();
    expect(s.ctl.shell.screen).toBe('summary');
    s.tap(); // the summary's highlight starts on "Back to the games"
    expect(s.ctl.shell).toEqual({ screen: 'home', cartridgeId: null });
  });

  it('"play again" starts a new state and a new tracker', async () => {
    const s = setup({ target: 1 });
    s.ctl.start();
    s.tap();
    await flush();
    s.tap();
    s.tap(); // choose tapping
    s.tap();
    expect(s.ctl.completionActive).toBe(true);
    s.tap(); // choice 0 = play again
    expect(s.ctl.completionActive).toBe(false);
    expect(s.ctl.shell.screen).toBe('playing');
    expect(s.ctl.gameSummary.repetitions).toBe(0);
  });

  it('pauses scanner and signals while the panel is open', () => {
    const s = setup();
    s.ctl.start();
    s.ctl.toggleHatch();
    s.tick(5000);
    s.tap();
    expect(s.ctl.shell.screen).toBe('home');
    expect(s.highlights.at(-1)).toBe(0);
    s.ctl.toggleHatch();
    s.tick(1000);
    expect(s.highlights.at(-1)).toBe(1);
  });

  it.each(['null', 'reject'] as const)('falls back to Home with a warning when loading gives %s', async (load) => {
    const s = setup({ load });
    s.ctl.start();
    s.ctl.pick('a');
    await flush();
    expect(s.ctl.shell.screen).toBe('home');
    expect(s.warnings).toHaveLength(1);
  });

  it('starts Inserting for a known standalone id and Home with a warning for an unknown one', () => {
    const known = setup();
    known.ctl.start('b');
    expect(known.ctl.shell).toEqual({ screen: 'inserting', cartridgeId: 'b' });
    const unknown = setup();
    unknown.ctl.start('zzz');
    expect(unknown.ctl.shell.screen).toBe('home');
    expect(unknown.warnings).toHaveLength(1);
  });

  it('End before the game starts goes straight back to the games', () => {
    const s = setup();
    s.ctl.start('a');
    s.ctl.eject();
    expect(s.ctl.shell).toEqual({ screen: 'home', cartridgeId: null });
    s.ctl.start('a');
    s.ctl.transitionEnded();
    expect(s.ctl.shell.screen).toBe('choosing');
    s.ctl.eject();
    expect(s.ctl.shell).toEqual({ screen: 'home', cartridgeId: null });
    expect(s.choices.at(-1)).toBeNull();
  });
});

describe('console controller: ready-gated completion', () => {
  const logic = celebrationLogic as GameLogic<never>;

  it('opens the completion view only when the game is ready, stepping the game meanwhile', async () => {
    const s = setup({ target: 1, logic });
    await play(s);
    s.tap(); // the completing press
    expect(s.state().position).toBe(1);
    expect(s.ctl.completionActive).toBe(false);
    const before = s.state().elapsedMs;
    s.tick(500);
    expect(s.state().elapsedMs).toBe(before + 500);
    expect(s.ctl.completionActive).toBe(false);
    s.tick(600); // the celebration ends
    expect(s.ctl.completionActive).toBe(true);
    expect(s.log.at(-1)).toBe('completion:0');
    expect(s.ctl.gameSummary.repetitions).toBe(1);
  });

  it('gives the celebration no elapsed time while the panel is open', async () => {
    const s = setup({ target: 1, logic });
    await play(s);
    s.tap();
    const before = s.state().celebrationMs;
    s.ctl.toggleHatch();
    s.tick(5000);
    expect(s.state().celebrationMs).toBe(before);
    expect(s.ctl.completionActive).toBe(false);
    s.ctl.toggleHatch();
    s.tick(CELEBRATION_MS);
    expect(s.ctl.completionActive).toBe(true);
  });

  it('marks the target reached when EJECT comes while complete but not ready', async () => {
    const s = setup({ target: 1, logic });
    await play(s);
    s.tap();
    expect(s.ctl.completionActive).toBe(false);
    s.ctl.eject();
    expect(s.ctl.shell.screen).toBe('summary');
    expect(s.summaries.at(-1)).toEqual({ repetitions: 1, targetReached: true });
  });

  it('does not mark the target reached when EJECT comes before completion', async () => {
    const s = setup({ target: 2, logic });
    await play(s);
    s.tap();
    s.ctl.eject();
    expect(s.summaries.at(-1)).toEqual({ repetitions: 1, targetReached: false });
  });

  it('a press that ends the celebration is not counted and picks no choice', async () => {
    const s = setup({ target: 1, logic });
    await play(s);
    s.tap(); // completes
    s.tick(100);
    s.tap(); // ends the celebration
    expect(s.ctl.completionActive).toBe(true);
    expect(s.ctl.shell.screen).toBe('playing');
    expect(s.state()).toMatchObject({ position: 1, ready: true });
    expect(s.ctl.gameSummary.repetitions).toBe(1);
    // The completion view shows choice 0 and nothing was chosen: no play again, no eject.
    expect(s.log.filter((l) => l.startsWith('completion:'))).toEqual(['completion:0']);
  });

  it('counts only the press that completes the game when a second one comes in the same frame', async () => {
    const s = setup({ target: 1, logic });
    await play(s);
    s.doubleTap(); // completes, then ends the celebration
    expect(s.state()).toMatchObject({ position: 1, ready: true });
    expect(s.ctl.completionActive).toBe(true);
    expect(s.ctl.gameSummary.repetitions).toBe(1);
  });

  it('a logic without isReadyForSummary opens the completion view on isComplete, as before', async () => {
    const s = setup({ target: 2 });
    await play(s);
    s.doubleTap(); // both presses move the placeholder and complete it
    expect(s.ctl.completionActive).toBe(true);
    expect(s.ctl.gameSummary.repetitions).toBe(2);
    s.ctl.eject();
    expect(s.summaries.at(-1)).toEqual({ repetitions: 2, targetReached: true });
  });
});

/** A fake game that keeps the step reveal it was created with and records every `create` call. */
interface RevealState {
  readonly position: number;
  readonly target: number;
  readonly reveal: StepReveal;
  readonly language: 'en' | 'pl';
}

function revealLogic(creates: GameSettings[]): GameLogic<RevealState> {
  return {
    create(s) {
      creates.push(s);
      return { position: 0, target: s.repetitionTarget, reveal: s.stepReveal, language: s.language };
    },
    update(state, events) {
      let position = state.position;
      for (const e of events) if (e.type === 'press' && position < state.target) position += 1;
      return position === state.position ? state : { ...state, position };
    },
    progress: (s) => s.position / s.target,
    isComplete: (s) => s.position === s.target,
  };
}

describe('console controller: step reveal (ghost-hop 8.8, 8.10)', () => {
  it('passes the current stepReveal and language to Game_Logic.create', async () => {
    const creates: GameSettings[] = [];
    const s = setup({ target: 1, logic: revealLogic(creates) as GameLogic<never>, stepReveal: 'numbers', language: 'pl' });
    await play(s);
    expect(creates).toHaveLength(1);
    expect(creates[0]).toMatchObject({ stepReveal: 'numbers', language: 'pl', repetitionTarget: 1 });
    expect(s.state() as unknown as RevealState).toMatchObject({ reveal: 'numbers', language: 'pl' });
  });

  it('a change while a game runs keeps the running state and reaches the next create (play again)', async () => {
    const creates: GameSettings[] = [];
    const s = setup({ target: 1, logic: revealLogic(creates) as GameLogic<never>, stepReveal: 'numbers' });
    await play(s);
    const read = () => s.state() as unknown as RevealState;
    const running = read();

    s.ctl.updateSettings({ ...s.settings, stepReveal: 'letters' });
    s.tick(16);
    expect(creates).toHaveLength(1);
    expect(read()).toBe(running);
    s.tap(); // completes the running game with its own reveal kind
    expect(read()).toMatchObject({ position: 1, reveal: 'numbers' });
    expect(s.ctl.completionActive).toBe(true);

    s.tap(); // choice 0 = play again
    expect(creates).toHaveLength(2);
    expect(creates[1]?.stepReveal).toBe('letters');
    expect(read()).toMatchObject({ position: 0, reveal: 'letters' });
  });
});

/** A fake hold game: a hold lights one lantern, `repetitions` is the lit count; ready after a short ending. */
interface HoldGameState {
  readonly lit: number;
  readonly target: number;
  readonly open: boolean;
  readonly celebrationMs: number;
  readonly ready: boolean;
}

const HOLD_CELEBRATION_MS = 500;

/** The fake hold game, with or without `repetitions` (without it the summary keeps the tracker count). */
function makeHoldLogic(withRepetitions: boolean): GameLogic<HoldGameState> {
  const base: GameLogic<HoldGameState> = {
    create: (s) => ({ lit: 0, target: s.repetitionTarget, open: false, celebrationMs: 0, ready: false }),
    update(state, events, elapsedMs) {
      let { lit, open, celebrationMs, ready } = state;
      for (const e of events) {
        if (e.type === 'press') {
          if (lit >= state.target) ready = true; // a press during the ending ends it
          else open = true;
        } else if (e.type === 'release') {
          open = false;
        } else if (open && lit < state.target) {
          lit += 1; // the hold
        }
      }
      if (lit >= state.target && !open && !ready) {
        celebrationMs += elapsedMs;
        if (celebrationMs >= HOLD_CELEBRATION_MS) ready = true;
      }
      return { lit, target: state.target, open, celebrationMs, ready };
    },
    progress: (s) => s.lit / s.target,
    isComplete: (s) => s.lit >= s.target,
    isReadyForSummary: (s) => s.ready,
  };
  return withRepetitions ? { ...base, repetitions: (s) => s.lit } : base;
}

describe('console controller: repetitions from the logic (candle-keeper 11.2, 11.3, 11.4)', () => {
  /** Two lanterns with a rest between: a hold, a short tap (a rest, no lantern), a longer hold, the ending. */
  async function twoLanterns(logic: GameLogic<HoldGameState>) {
    const s = setup({ target: 2, logic: logic as GameLogic<never> });
    await play(s);
    s.holdFor(1200);
    s.tap();
    s.holdFor(1500);
    s.tick(HOLD_CELEBRATION_MS);
    return s;
  }

  it('the completion view, the eject summary and gameSummary show repetitions(state)', async () => {
    const s = await twoLanterns(makeHoldLogic(true));
    // The same run without `repetitions` shows the Session_Tracker's own summary.
    const tracked = (await twoLanterns(makeHoldLogic(false))).ctl.gameSummary;
    expect(tracked.repetitions).toBe(3); // three accepted presses
    expect(tracked.longestHoldMs).toBe(1500);
    const expected: SessionSummary = { ...tracked, repetitions: 2 }; // two holds, two lanterns

    expect(s.ctl.completionActive).toBe(true);
    expect(s.ctl.gameSummary).toEqual(expected);
    expect(s.completionSummaries.at(-1)).toEqual(expected);
    s.ctl.eject(); // End on the completion choice: the summary
    expect(s.ctl.shell.screen).toBe('summary');
    expect(s.ejectSummaries.at(-1)).toEqual(expected);
    expect(s.summaries.at(-1)).toEqual({ repetitions: 2, targetReached: true });
  });

  it('EJECT while complete but still in the ending marks the target reached with repetitions(state)', async () => {
    const s = setup({ target: 1, logic: makeHoldLogic(true) as GameLogic<never> });
    await play(s);
    s.tap(); // a rest: a press, no lantern
    s.holdFor(1200); // completes; the ending has not finished
    expect(s.ctl.completionActive).toBe(false);
    s.ctl.eject();
    expect(s.ctl.shell.screen).toBe('summary');
    expect(s.summaries.at(-1)).toEqual({ repetitions: 1, targetReached: true });
    expect(s.ejectSummaries.at(-1)).toMatchObject({ longestHoldMs: 1200, activeMs: 1200 });
  });

  it('a logic without repetitions (the placeholder fixture) keeps the accepted-press count', async () => {
    const s = setup({ target: 3 });
    await play(s);
    s.holdFor(1200);
    s.tap();
    expect(s.ctl.gameSummary).toMatchObject({ repetitions: 2, activeMs: 1200, longestHoldMs: 1200 });
    s.ctl.eject();
    expect(s.summaries.at(-1)).toEqual({ repetitions: 2, targetReached: false });
  });
});

/** A fake game that records every non-empty batch of events it receives. */
function recordingLogic(batches: SignalEvent[][]): GameLogic<{ readonly n: number }> {
  return {
    create: () => ({ n: 0 }),
    update(state, events) {
      if (events.length > 0) batches.push([...events]);
      return state;
    },
    progress: () => 0,
    isComplete: () => false,
  };
}

describe('console controller: a direct press is a tap (candle-keeper 12.1, 12.2)', () => {
  it('the logic receives a press then a release at one timestamp', async () => {
    const batches: SignalEvent[][] = [];
    const s = setup({ logic: recordingLogic(batches) as GameLogic<never> });
    await play(s);
    batches.length = 0;
    const at = s.now();
    s.ctl.directPress(at);
    s.tick(16);
    expect(batches).toEqual([[{ type: 'press', timestamp: at }, { type: 'release', timestamp: at }]]);
  });

  it('the real Ghost Hop logic still hops once', async () => {
    const s = setup({ target: 3, logic: ghostHopLogic as GameLogic<never> });
    await play(s);
    s.ctl.directPress(s.now());
    s.tick(16);
    expect((s.state() as unknown as GhostHopState).position).toBe(1);
    expect(s.ctl.gameSummary.repetitions).toBe(1);
  });

  it('still picks the highlighted Scanner choice: a shelf cartridge, then play again', async () => {
    const s = setup({ target: 1 });
    s.ctl.start();
    s.ctl.directPress(s.now());
    s.tick(16);
    expect(s.ctl.shell).toEqual({ screen: 'inserting', cartridgeId: 'a' });
    await flush();
    s.tap(); // skip the transition
    s.ctl.directPress(s.now()); // chooses the highlighted way to play: tapping
    s.tick(16);
    expect(s.ctl.shell.screen).toBe('playing');
    s.tap(); // completes the placeholder
    expect(s.ctl.completionActive).toBe(true);
    s.ctl.directPress(s.now());
    s.tick(16);
    expect(s.ctl.completionActive).toBe(false); // choice 0 = play again
    expect(s.ctl.gameSummary.repetitions).toBe(0);
  });

  it('the tracker counts one repetition and keeps the longest hold and the active time', async () => {
    const s = setup({ target: 5 });
    await play(s);
    s.holdFor(1200);
    expect(s.ctl.gameSummary).toMatchObject({ repetitions: 1, activeMs: 1200, longestHoldMs: 1200 });
    s.ctl.directPress(s.now());
    s.tick(16);
    s.tick(500); // no press is left open, so no active time builds up
    expect(s.ctl.gameSummary).toMatchObject({ repetitions: 2, activeMs: 1200, longestHoldMs: 1200 });
  });
});

describe('loadCartridgeModules', () => {
  const e = entry('ghost-hop');
  const logicLoaders = { '/apps/ghost-hop/logic.ts': async () => ({ logic: placeholderLogic }) };

  it('rejects when scene.ts is missing', async () => {
    await expect(loadCartridgeModules(e, logicLoaders, {})).rejects.toThrow('scene.ts not found');
  });

  it('accepts a default-exported scene class', async () => {
    class S {}
    const loaded = await loadCartridgeModules(e, logicLoaders, {
      '/apps/ghost-hop/scene.ts': async () => ({ default: S }),
    });
    expect(loaded.scene).toBe(S);
    expect(loaded.logic).toBe(placeholderLogic);
  });

  it('treats a signal held across a panel close as off until the next change to on', () => {
    const s = setup();
    s.ctl.start();
    s.ctl.setPanelOpen(true, 10);
    s.ctl.onRaw(20, true); // the signal turns on inside the panel and stays on across the close
    s.ctl.setPanelOpen(false, 30);
    s.tick(100);
    expect(s.ctl.shell.screen).toBe('home');
    s.ctl.onRaw(200, false);
    s.ctl.onRaw(210, true);
    s.tick(100);
    expect(s.ctl.shell.screen).toBe('inserting');
  });

  it('gives the game path nothing from a press made while the panel is open', () => {
    const s = setup();
    s.ctl.start();
    s.ctl.setPanelOpen(true, 10);
    s.ctl.onRaw(20, true);
    s.ctl.onRaw(30, false);
    s.tick(500);
    s.ctl.setPanelOpen(false, 600);
    s.tick(16);
    expect(s.ctl.shell.screen).toBe('home');
  });
});

describe('console controller: nothing starts on its own (scanning off, the default)', () => {
  it('the highlight never moves by itself and no signal picks a game', () => {
    const s = setup({ scanning: false });
    s.ctl.start();
    expect(s.highlights.at(-1)).toBeNull();
    for (let i = 0; i < 20; i++) {
      s.tick(1000);
      s.tap();
      s.holdFor(1200);
      s.ctl.directPress(s.now());
    }
    expect(s.ctl.shell.screen).toBe('home');
    expect(s.highlights.every((h) => h === null)).toBe(true);
  });

  it('a click picks; the arrow keys and the focus move the highlight; Enter picks the highlighted one', () => {
    const s = setup({ scanning: false });
    s.ctl.start();
    s.ctl.moveHighlight(1);
    expect(s.highlights.at(-1)).toBe(0);
    s.ctl.moveHighlight(1);
    expect(s.highlights.at(-1)).toBe(1);
    s.ctl.focusCartridge(0);
    expect(s.highlights.at(-1)).toBe(0);
    s.tick(5000);
    expect(s.highlights.at(-1)).toBe(0);
    s.ctl.pickHighlighted();
    expect(s.ctl.shell).toEqual({ screen: 'inserting', cartridgeId: 'a' });
  });

  it('after the insert the game waits on "How do you want to play?" until a way is chosen', async () => {
    const s = setup({ scanning: false });
    s.ctl.start();
    s.ctl.pick('b');
    await flush();
    s.ctl.transitionEnded();
    expect(s.ctl.shell.screen).toBe('choosing');
    expect(s.choices.at(-1)).toEqual({ options: ['press', 'sound'], selected: null, preselected: 0, scanning: false });
    for (let i = 0; i < 10; i++) {
      s.tick(3000);
      s.tap();
    }
    expect(s.ctl.shell.screen).toBe('choosing');
    expect(s.log).not.toContain('mount');
    s.ctl.chooseControl('sound');
    expect(s.chosen).toEqual(['sound']);
    expect(s.ctl.shell).toEqual({ screen: 'playing', cartridgeId: 'b' });
    expect(s.log).toContain('mount');
    expect(s.choices.at(-1)).toBeNull();
  });

  it('the choice screen starts on the way played last and offers only the given ways', async () => {
    const s = setup({ scanning: false, controls: ['press', 'sound', 'motion'] });
    s.ctl.updateSettings({ ...s.settings, scanning: false, signalSource: 'sound' });
    s.ctl.start('a');
    await flush();
    s.ctl.transitionEnded();
    expect(s.choices.at(-1)).toMatchObject({ options: ['press', 'sound', 'motion'], preselected: 1 });
    s.ctl.chooseControl('motion');
    expect(s.ctl.shell.screen).toBe('playing');
  });

  it('the completion choice and the summary take no signal: only a click', async () => {
    const s = setup({ scanning: false, target: 1 });
    s.ctl.start('a');
    await flush();
    s.ctl.transitionEnded();
    s.ctl.chooseControl('press');
    s.tap();
    expect(s.ctl.completionActive).toBe(true);
    expect(s.log.at(-1)).toBe('completion:null');
    for (let i = 0; i < 5; i++) {
      s.tick(3000);
      s.tap();
    }
    expect(s.ctl.completionActive).toBe(true);
    s.ctl.eject();
    expect(s.ctl.shell.screen).toBe('summary');
    for (let i = 0; i < 5; i++) {
      s.tick(3000);
      s.tap();
    }
    expect(s.ctl.shell.screen).toBe('summary');
    s.ctl.playAgain();
    expect(s.ctl.shell.screen).toBe('playing');
    await flush();
    expect(s.log.filter((l) => l === 'mount')).toHaveLength(2);
    s.ctl.backToGames();
    expect(s.ctl.shell).toEqual({ screen: 'home', cartridgeId: null });
  });

  it('menuShown is true everywhere but a running game', async () => {
    const s = setup({ scanning: false, target: 1 });
    s.ctl.start('a');
    expect(s.ctl.menuShown).toBe(true);
    await flush();
    s.ctl.transitionEnded();
    expect(s.ctl.menuShown).toBe(true);
    s.ctl.chooseControl('press');
    expect(s.ctl.menuShown).toBe(false);
    s.tap();
    expect(s.ctl.menuShown).toBe(true); // the completion choice
  });
});

describe('console controller: another game after a session (Requirement 36)', () => {
  it('a click on another cartridge on the summary starts that game: the old one goes back, the new one goes in', async () => {
    const s = setup({ scanning: false, target: 5 });
    s.ctl.start('a');
    await flush();
    s.ctl.transitionEnded();
    s.ctl.chooseControl('press');
    s.tap();
    s.ctl.eject();
    expect(s.ctl.shell).toEqual({ screen: 'summary', cartridgeId: 'a' });
    s.ctl.pick('b');
    expect(s.ctl.shell).toEqual({ screen: 'inserting', cartridgeId: 'b' });
    expect(s.log.filter((l) => l === 'unmount')).toHaveLength(1);
    await flush();
    s.ctl.transitionEnded();
    expect(s.ctl.shell).toEqual({ screen: 'choosing', cartridgeId: 'b' });
    s.ctl.chooseControl('press');
    expect(s.ctl.shell).toEqual({ screen: 'playing', cartridgeId: 'b' });
    expect(s.log.filter((l) => l === 'mount')).toHaveLength(2);
  });

  it('a click on another cartridge on the completion choice starts that game too', async () => {
    const s = setup({ scanning: false, target: 1 });
    s.ctl.start('a');
    await flush();
    s.ctl.transitionEnded();
    s.ctl.chooseControl('press');
    s.tap();
    expect(s.ctl.completionActive).toBe(true);
    s.ctl.pick('b');
    expect(s.ctl.shell).toEqual({ screen: 'inserting', cartridgeId: 'b' });
    expect(s.ctl.completionActive).toBe(false);
    expect(s.log).toContain('completion:none');
    expect(s.log.filter((l) => l === 'unmount')).toHaveLength(1);
  });

  it('a click on a cartridge during a running game, the insert or the choice does nothing', async () => {
    const s = setup({ scanning: false, target: 5 });
    s.ctl.start('a');
    s.ctl.pick('b');
    expect(s.ctl.shell).toEqual({ screen: 'inserting', cartridgeId: 'a' });
    await flush();
    s.ctl.transitionEnded();
    s.ctl.pick('b');
    expect(s.ctl.shell).toEqual({ screen: 'choosing', cartridgeId: 'a' });
    s.ctl.chooseControl('press');
    s.tap();
    s.ctl.pick('b');
    expect(s.ctl.shell).toEqual({ screen: 'playing', cartridgeId: 'a' });
  });
});

describe('console controller: the instructions', () => {
  async function playWith(s: ReturnType<typeof setup>, id = 'a'): Promise<void> {
    s.ctl.start(id);
    await flush();
    s.ctl.transitionEnded();
    s.ctl.chooseControl('press');
  }

  it('on a first run they are lively for three repetitions, then quiet for the rest of the game; the game is remembered', async () => {
    const s = setup({ scanning: false, target: 10 });
    await playWith(s);
    expect(s.tutorials.at(-1)).toEqual({ cartridgeId: 'a', source: 'press', mode: 'first', lively: true });
    expect(s.marked).toEqual(['a']);
    s.tap();
    s.tap();
    s.tick(10_000);
    expect(s.tutorials.at(-1)).toMatchObject({ lively: true });
    s.tap();
    expect(s.tutorials.at(-1)).toEqual({ cartridgeId: 'a', source: 'press', mode: 'first', lively: false });
    s.tap();
    s.tick(10_000);
    expect(s.tutorials.at(-1)).toMatchObject({ lively: false });
    // Shown once per change: lively, then quiet, never back.
    expect(s.tutorials.filter((v) => v !== null).map((v) => v!.lively)).toEqual([true, false]);
  });

  it('on a later run they are lively until the first repetition or about 4 s, then quiet', async () => {
    const first = setup({ scanning: false, target: 10, seen: ['a'] });
    await playWith(first);
    expect(first.tutorials.at(-1)).toMatchObject({ mode: 'reminder', lively: true });
    first.tap();
    expect(first.tutorials.at(-1)).toMatchObject({ mode: 'reminder', lively: false });

    const idle = setup({ scanning: false, target: 10, seen: ['a'] });
    await playWith(idle);
    idle.tick(TUTORIAL_REMINDER_MS - 100);
    expect(idle.tutorials.at(-1)).toMatchObject({ lively: true });
    idle.tick(200);
    expect(idle.tutorials.at(-1)).toMatchObject({ lively: false });
  });

  it('go away when the game ends or completes, and name the way of playing', async () => {
    const s = setup({ scanning: false, target: 10 });
    s.ctl.start('b');
    await flush();
    s.ctl.transitionEnded();
    s.ctl.chooseControl('sound');
    expect(s.tutorials.at(-1)).toEqual({ cartridgeId: 'b', source: 'sound', mode: 'first', lively: true });
    s.ctl.eject();
    expect(s.tutorials.at(-1)).toBeNull();

    const done = setup({ scanning: false, target: 1 });
    await playWith(done);
    done.tap();
    expect(done.ctl.completionActive).toBe(true);
    expect(done.tutorials.at(-1)).toBeNull();
    done.ctl.playAgain();
    expect(done.tutorials.at(-1)).toMatchObject({ mode: 'reminder', lively: true });
  });
});

describe('console controller: the instructions follow a change of the way to play', () => {
  it('switch to tapping when the microphone fails and tapping takes over', async () => {
    const s = setup({ scanning: false, target: 10 });
    s.ctl.start('a');
    await flush();
    s.ctl.transitionEnded();
    s.ctl.chooseControl('sound');
    expect(s.tutorials.at(-1)).toMatchObject({ source: 'sound' });
    s.ctl.updateSettings({ ...s.settings, scanning: false, signalSource: 'press' });
    expect(s.tutorials.at(-1)).toMatchObject({ source: 'press' });
  });
});

describe('console controller: the sticker album (sticker-album 3.1, 3.2, 3.4)', () => {
  it('a finished run earns one sticker, once, and the completion shows it', async () => {
    const earned: AnimalId[] = [];
    const s = setup({ target: 2, earnSticker: () => (earned.push('fox'), 'fox') });
    await play(s);
    s.tap();
    expect(earned).toHaveLength(0);
    s.tap(); // the target is reached
    expect(s.ctl.completionActive).toBe(true);
    expect(earned).toEqual(['fox']);
    expect(s.completionStickers.at(-1)).toBe('fox');
    s.tick(1000); // the scanning highlight moves; the completion is drawn again with the same sticker
    expect(earned).toHaveLength(1);
    expect(s.completionStickers.every((sticker) => sticker === 'fox')).toBe(true);
  });

  it('the ending still playing: the sticker is earned when the target is reached, not again when the ending is done', async () => {
    let n = 0;
    const s = setup({ target: 1, logic: celebrationLogic as GameLogic<never>, earnSticker: () => ((n += 1), 'owl') });
    await play(s);
    s.tap();
    expect(n).toBe(1);
    expect(s.ctl.completionActive).toBe(false);
    s.tick(CELEBRATION_MS + 50);
    expect(s.ctl.completionActive).toBe(true);
    expect(n).toBe(1);
    expect(s.completionStickers.at(-1)).toBe('owl');
  });

  it('a run ended early earns nothing; Play again can earn the next one', async () => {
    let n = 0;
    const s = setup({ target: 1, earnSticker: () => ((n += 1), n === 1 ? 'cat' : 'dog') });
    await play(s);
    s.tap();
    expect(n).toBe(1);
    s.tap(); // choice 0 = play again
    expect(s.ctl.completionActive).toBe(false);
    s.tap();
    expect(n).toBe(2);
    expect(s.completionStickers.at(-1)).toBe('dog');
    const early = setup({ target: 3, earnSticker: () => ((n += 1), 'bee') });
    await play(early);
    early.tap();
    early.ctl.eject();
    expect(n).toBe(2);
  });

  it('a full album: the completion has no new sticker', async () => {
    const s = setup({ target: 1, earnSticker: () => null });
    await play(s);
    s.tap();
    expect(s.ctl.completionActive).toBe(true);
    expect(s.completionStickers.at(-1)).toBeNull();
  });
});

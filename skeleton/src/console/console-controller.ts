/**
 * Console controller: the orchestration of the console, without Phaser and
 * without the DOM. It owns the Shell_Flow state, the menus (the games, the ways
 * to play, the completion choice and the summary's buttons) with their scanners,
 * the Game_Logic state, the Session_Tracker and the tutorial banner, and it steps
 * them from the frame time and the Signal_Events.
 *
 * Nothing starts on its own: with one-switch scanning off (the default) no
 * highlight moves by itself and no signal chooses in a menu; only a click, a tap
 * or the keyboard does (`pick`, `chooseControl`, `playAgain`, `backToGames`).
 * With scanning on, each menu's highlight moves at the scanning speed and a
 * signal picks the highlighted entry.
 *
 * boot.ts supplies the real pieces (Phaser scene as `view`, lazy cartridge
 * loader, game scene mounting). Tests supply fakes and a fake clock.
 *
 * Requirements: 2.9, 5.x, 6.4, 8.4, 8.5, 8.9, 9.x, 10.x, 11.5, 13.10, 15.6, 16.2, 16.7, 29-33.
 */
import type { GameLogic, GameSettings, Manifest } from '../cartridge';
import { EN_ALPHABET, PL_ALPHABET } from '../art/scene-layout';
import { ANIMAL_IDS, type AnimalId } from '../art/stickers';
import type { SignalEngine, SignalEvent } from '../engine/signal-engine';
import { createSessionTracker, updateSessionTracker, type SessionSummary, type SessionTrackerState } from '../session/session-tracker';
import type { ConsoleSettings, SignalSource } from '../settings/console-settings';
import { diffSettings } from '../settings/settings-sync';
import type { ShelfEntry } from './discovery';
import { dispatchSignalEvents } from './signal-dispatch';
import { createSignalGate, gatePanelChange, gateRaw, gateSignalEvents, type SignalGateState } from './signal-gate';
import { advanceScanner, createScanner, moveScanner, pickedIndex, type ScannerState } from './scanner';
import { createShellFlow, reduceShellFlow, type ShellEvent, type ShellState } from './shell-flow';
import { preselectedControl } from './control-choice';
import { tutorialLively, type TutorialMode } from './tutorial';

/** The "How do you want to play?" picture: its buttons and which one is marked. */
export interface ControlChoiceView {
  /** The ways to play, in their order on the TV. */
  readonly options: readonly SignalSource[];
  /** The option the scanning highlight is on (scanning on), else null. */
  readonly selected: number | null;
  /** The option that starts focused: the way the child played last. */
  readonly preselected: number;
  /** One-switch scanning is on: the highlight moves and a signal picks. */
  readonly scanning: boolean;
}

/**
 * The game's instructions under or beside the TV (never on the game): which game and
 * which way of playing (they pick the sentence), and whether the plaque is still lively.
 */
export interface TutorialView {
  readonly cartridgeId: string;
  readonly source: SignalSource;
  /** `first` on the game's first run on this device, else `reminder`. */
  readonly mode: TutorialMode;
  /** True at the start (the calm animated icon); then false: the same sentence, quieter. */
  readonly lively: boolean;
}

/** What the controller needs from the console scene. ConsoleScene satisfies it. */
export interface ControllerView {
  setShellState(state: ShellState): void;
  /** The highlighted game on the games menu and the shelf, or null for none. */
  setHighlightIndex(index: number | null): void;
  /** The summary after End; `choiceIndex` is the scanning highlight (0 play again, 1 back), null without scanning. */
  setSummary(summary: SessionSummary | null, targetReached?: boolean, choiceIndex?: 0 | 1 | null): void;
  setCompletion(
    view: {
      readonly summary: SessionSummary;
      readonly choiceIndex: 0 | 1 | null;
      readonly targetReached: boolean;
      /** The sticker this run earned (shown as "New sticker!"), or null (a full album). */
      readonly sticker?: AnimalId | null;
    } | null,
  ): void;
  setPanelOpen(open: boolean): void;
  skipTransition(): void;
  setControlChoice?(view: ControlChoiceView | null): void;
  setTutorial?(view: TutorialView | null): void;
}

/** A cartridge whose files have been loaded (types erased at the load boundary). */
export interface LoadedCartridge {
  readonly logic: GameLogic<unknown>;
  /** Opaque to the controller; boot hands it to the Phaser host. */
  readonly scene: unknown;
}

export interface ControllerDeps {
  readonly shelf: readonly ShelfEntry[];
  readonly settings: ConsoleSettings;
  readonly view: ControllerView;
  readonly engine: SignalEngine;
  /** Resolves to `null` when logic.ts or scene.ts is missing or broken. May also reject. */
  readonly loadCartridge: (entry: ShelfEntry) => Promise<LoadedCartridge | null>;
  readonly mountGame: (loaded: LoadedCartridge, getState: () => unknown) => void;
  readonly unmountGame: () => void;
  readonly warn: (message: string) => void;
  /** The ways to play offered on "How do you want to play?" (default: a tap or a key, and the voice). */
  readonly controlOptions?: () => readonly SignalSource[];
  /**
   * A way to play was chosen (a click, a tap, Enter or Space on its button, or a scanning
   * signal). boot persists it and starts its source here, inside the user's gesture.
   */
  readonly onControlChosen?: (source: SignalSource) => void;
  /** True when this game's tutorial was already shown on this device. */
  readonly tutorialSeen?: (cartridgeId: string) => boolean;
  /** Remembers that this game's tutorial was shown. */
  readonly markTutorialSeen?: (cartridgeId: string) => void;
  /**
   * The game was finished (its target reached): boot adds a new sticker to the album on this
   * device and returns it (null when the album is full). Called once per finished run.
   */
  readonly earnSticker?: () => AnimalId | null;
}

/** The ways to play when boot gives none. */
const DEFAULT_CONTROLS: readonly SignalSource[] = ['press', 'sound'];

const EMPTY_SUMMARY: SessionSummary = { repetitions: 0, activeMs: 0, longestHoldMs: 0 };

export interface ConsoleController {
  /** Start at Home, or Inserting for a known standalone id. */
  start(standaloneCartridgeId?: string): void;
  /** Raw on/off change from an adapter. Events are held until the next frame. */
  onRaw(timestamp: number, on: boolean): void;
  /** The console played its own sound: mute the engine from `startMs` to `endMs`. */
  mute(startMs: number, endMs: number): void;
  /** One frame: `deltaMs` elapsed, `nowMs` on the adapters' clock. */
  frame(deltaMs: number, nowMs: number): void;
  /** A press that did not come from the engine (click outside every button in sound mode). */
  directPress(timestamp: number): void;

  pick(cartridgeId: string): void;
  pickHighlighted(): void;
  moveHighlight(direction: 1 | -1): void;
  /** Keyboard focus reached a game's button: with scanning off the highlight follows it. */
  focusCartridge(index: number): void;
  /** A way to play was chosen on "How do you want to play?": the game starts. */
  chooseControl(source: SignalSource): void;
  /** End: during a game, the game ends and the summary shows; before it starts, back to the games. */
  eject(): void;
  /** The summary's "Back to the games". */
  dismissSummary(): void;
  /** "Play again" on the completion choice or the summary: the same game, the same way of playing. */
  playAgain(): void;
  /** "Back to the games" on the completion choice or the summary. */
  backToGames(): void;
  toggleHatch(): void;
  /**
   * Opens or closes the therapist panel on the signal gate (signal-gate.ts).
   * Opening hands the game path what is already queued, then one synthetic release if a press is on.
   * `nowMs` is on the adapters' clock.
   */
  setPanelOpen(open: boolean, nowMs: number): void;
  /**
   * New settings from the panel or the source. Filters go to the engine for
   * On_Periods that start later; the scan interval is used from the next
   * highlight move; repetitionTarget applies at the next Game_Logic creation.
   */
  updateSettings(next: ConsoleSettings): void;
  transitionEnded(): void;

  readonly shell: ShellState;
  readonly panelOpen: boolean;
  readonly completionActive: boolean;
  readonly gameSummary: SessionSummary;
  /** True unless a game is running (a menu, the insert, a summary or the completion choice is shown). */
  readonly menuShown: boolean;
  /** The letter or word the running game shows the child to say now (its `sayPrompt`), else ''. */
  readonly sayPrompt: string;
}

/** The console's repetition target when neither the therapist nor the cartridge sets one. */
export const DEFAULT_REPETITIONS = 10;

/**
 * The repetition target a game starts with. The therapist's own length when they set one;
 * else the cartridge's default: a number, or 'alphabet' (the length of the alphabet in the
 * console language when the game shows letters on its steps, every animal once when it shows
 * animals); else DEFAULT_REPETITIONS.
 */
export function repetitionTargetFor(settings: ConsoleSettings, manifest: Manifest | undefined): number {
  if (!settings.repetitionsAuto) return settings.repetitionTarget;
  const wanted = manifest?.defaultRepetitions;
  if (wanted === 'alphabet') {
    if (settings.stepReveal === 'animals') return ANIMAL_IDS.length;
    if (settings.stepReveal !== 'letters') return DEFAULT_REPETITIONS;
    return (settings.language === 'pl' ? PL_ALPHABET : EN_ALPHABET).length;
  }
  return typeof wanted === 'number' ? wanted : DEFAULT_REPETITIONS;
}

/** The settings a game sees (never the signal source itself). */
export function toGameSettings(settings: ConsoleSettings, manifest?: Manifest): GameSettings {
  return {
    repetitionTarget: repetitionTargetFor(settings, manifest),
    acceptanceDelayMs: settings.acceptanceDelayMs,
    ignoreRepeatMs: settings.ignoreRepeatMs,
    holdThresholdMs: settings.holdThresholdMs,
    language: settings.language,
    stepReveal: settings.stepReveal,
    timingWindow: settings.timingWindow,
    speed: settings.gameSpeed,
    // Speech practice: with the voice as the signal, games show the letter to say.
    promptLetters: settings.signalSource === 'sound',
    song: settings.song,
  };
}

/** The game's own "ending done" signal; a logic without one is ready as soon as it is complete. */
function readyForSummary(logic: GameLogic<unknown>, state: unknown): boolean {
  return logic.isReadyForSummary !== undefined ? logic.isReadyForSummary(state) : logic.isComplete(state);
}

/**
 * The summary a run shows: the tracker's active time and longest hold, with the repetition count
 * from the logic's `repetitions(state)` when it has one (a hold game counts its holds). A logic
 * without it keeps the tracker's accepted-press count (candle-keeper Req 11.2, 11.3, 11.4).
 */
function gameSummaryOf(logic: GameLogic<unknown>, state: unknown, tracker: SessionTrackerState): SessionSummary {
  const base = tracker.summary;
  return logic.repetitions !== undefined ? { ...base, repetitions: logic.repetitions(state) } : base;
}

/**
 * The events the Session_Tracker sees for one game step from `before` to `after`: all of them,
 * minus every press whose receiving state was already complete (Req 11.3, 11.4). When the batch
 * itself completes the game, each press's receiving state is found by a pure replay of the events
 * before it (no elapsed time), so a press after the completing one in the same frame is not counted.
 */
function trackedEvents(
  logic: GameLogic<unknown>,
  before: unknown,
  events: readonly SignalEvent[],
  after: unknown,
): readonly SignalEvent[] {
  if (logic.isComplete(before)) return events.filter((e) => e.type !== 'press');
  if (!logic.isComplete(after)) return events;
  return events.filter((e, i) => e.type !== 'press' || !logic.isComplete(logic.update(before, events.slice(0, i), 0)));
}

export function createConsoleController(deps: ControllerDeps): ConsoleController {
  const { shelf, view, engine } = deps;
  let settings = deps.settings;
  // Read by every Game_Logic creation (start and play again), so a new
  // repetitionTarget or stepReveal applies there and never to a running state
  // (3.16; ghost-hop 8.8, 8.10).
  let gameSettings: GameSettings = toGameSettings(settings);
  /** The settings for the cartridge in the console now (its own default length). */
  const gameSettingsForPlay = (): GameSettings => {
    const manifest = shelf.find((entry) => entry.manifest.id === shell.cartridgeId)?.manifest;
    return manifest === undefined ? gameSettings : toGameSettings(settings, manifest);
  };

  let shell: ShellState = createShellFlow();
  let panelOpen = false;
  let lastTs = 0;
  let pending: SignalEvent[] = [];
  let gate: SignalGateState = createSignalGate();

  // ----- menus ----------------------------------------------------------------
  // Home: with scanning on the highlight follows `homeScanner`; with scanning off it is
  // `homeHighlight`, moved only by the arrow keys or the keyboard focus (null at first).
  let homeScanner: ScannerState = createScanner();
  let homeHighlight: number | null = null;
  let shownHighlight: number | null | undefined;
  // How do you want to play?
  let choiceOptions: readonly SignalSource[] = DEFAULT_CONTROLS;
  let choicePreselected = 0;
  let choiceScanner: ScannerState = createScanner();
  let shownChoiceKey: string | undefined;
  // The completion choice (non-null = shown) and the summary's buttons.
  let completionScanner: ScannerState | null = null;
  let shownCompletion: 0 | 1 | null | undefined;
  let summaryScanner: ScannerState = createScanner();
  let summaryShown: { readonly summary: SessionSummary; readonly targetReached: boolean } | null = null;
  let shownSummaryChoice: 0 | 1 | null | undefined;

  let loadToken = 0;
  let loaded: LoadedCartridge | null = null;
  let gameMounted = false;
  let gameState: unknown = null;
  let tracker: SessionTrackerState = createSessionTracker();
  // The sticker album: a finished run earns one sticker, once (`earnSticker`).
  let runFinished = false;
  let runSticker: AnimalId | null = null;

  // ----- the instructions (the tutorial) ------------------------------------------
  let tutorialMode: TutorialMode = 'first';
  let tutorialElapsedMs = 0;
  /** The instructions last shown: off, lively or quiet (undefined: show again). */
  let shownTutorial: 'off' | 'lively' | 'quiet' | undefined;

  const scanning = (): boolean => settings.scanning === true;

  function setShell(next: ShellState): void {
    shell = next;
    view.setShellState(next);
  }

  function apply(event: ShellEvent): void {
    setShell(reduceShellFlow(shell, event));
  }

  /** The summary of the mounted game (see gameSummaryOf); the tracker's alone when none is mounted. */
  function currentSummary(): SessionSummary {
    return loaded !== null && gameMounted ? gameSummaryOf(loaded.logic, gameState, tracker) : tracker.summary;
  }

  // ----- home highlight -----------------------------------------------------

  function homeIndex(): number | null {
    if (shelf.length === 0) return null;
    return scanning() ? pickedIndex(homeScanner, shelf.length) : homeHighlight;
  }

  function syncHighlight(): void {
    const index = homeIndex();
    if (index === shownHighlight) return;
    shownHighlight = index;
    view.setHighlightIndex(index);
  }

  function enterHome(): void {
    homeScanner = createScanner();
    homeHighlight = null;
    shownHighlight = undefined;
    syncHighlight();
  }

  // ----- the ways to play ---------------------------------------------------

  function syncControlChoice(): void {
    if (shell.screen !== 'choosing') return;
    const selected = scanning() ? pickedIndex(choiceScanner, choiceOptions.length) : null;
    const key = `${choiceOptions.join(',')}|${selected ?? '-'}|${choicePreselected}|${scanning()}`;
    if (key === shownChoiceKey) return;
    shownChoiceKey = key;
    view.setControlChoice?.({ options: choiceOptions, selected, preselected: choicePreselected, scanning: scanning() });
  }

  function enterChoosing(): void {
    const offered = deps.controlOptions?.() ?? DEFAULT_CONTROLS;
    choiceOptions = offered.length > 0 ? offered : DEFAULT_CONTROLS;
    choicePreselected = preselectedControl(choiceOptions, settings.signalSource);
    // The scanning highlight starts on the way the child played last: one signal plays that way again.
    choiceScanner = { index: choicePreselected, elapsedInSlotMs: 0 };
    shownChoiceKey = undefined;
    syncControlChoice();
  }

  function leaveChoosing(): void {
    shownChoiceKey = undefined;
    view.setControlChoice?.(null);
  }

  // ----- completion and summary choices ---------------------------------------

  function syncCompletion(): void {
    if (completionScanner === null) return;
    const index = scanning() ? ((pickedIndex(completionScanner, 2) ?? 0) as 0 | 1) : null;
    if (index === shownCompletion) return;
    shownCompletion = index;
    view.setCompletion({ summary: currentSummary(), choiceIndex: index, targetReached: true, sticker: runSticker });
  }

  function syncSummary(): void {
    if (summaryShown === null) return;
    const index = scanning() ? ((pickedIndex(summaryScanner, 2) ?? 1) as 0 | 1) : null;
    if (index === shownSummaryChoice) return;
    shownSummaryChoice = index;
    view.setSummary(summaryShown.summary, summaryShown.targetReached, index);
  }

  function clearSummary(): void {
    summaryShown = null;
    shownSummaryChoice = undefined;
    view.setSummary(null);
  }

  // ----- tutorial -------------------------------------------------------------

  /** The instructions stay for the whole running game: lively at the start, then quiet. */
  function syncTutorial(): void {
    const id = shell.cartridgeId;
    const shown = shell.screen === 'playing' && gameMounted && completionScanner === null && id !== null;
    const next = !shown
      ? 'off'
      : tutorialLively(tutorialMode, currentSummary().repetitions, tutorialElapsedMs)
        ? 'lively'
        : 'quiet';
    if (next === shownTutorial) return;
    shownTutorial = next;
    view.setTutorial?.(
      next !== 'off' && id !== null
        ? { cartridgeId: id, source: settings.signalSource, mode: tutorialMode, lively: next === 'lively' }
        : null,
    );
  }

  function hideTutorial(): void {
    if (shownTutorial === 'off') return;
    shownTutorial = 'off';
    view.setTutorial?.(null);
  }

  // ----- cartridge loading and game lifetime --------------------------------

  function resetToHome(): void {
    unmount();
    loadToken += 1;
    loaded = null;
    completionScanner = null;
    shownCompletion = undefined;
    tracker = createSessionTracker();
    hideTutorial();
    leaveChoosing();
    view.setCompletion(null);
    clearSummary();
    setShell(createShellFlow());
    enterHome();
  }

  function beginLoad(entry: ShelfEntry): void {
    const token = ++loadToken;
    loaded = null;
    const fail = (reason: unknown): void => {
      if (token !== loadToken) return;
      deps.warn(
        `Could not load cartridge "${entry.folder}": ${reason instanceof Error ? reason.message : String(reason)}. Back to the shelf.`,
      );
      resetToHome();
    };
    let promise: Promise<LoadedCartridge | null>;
    try {
      promise = deps.loadCartridge(entry);
    } catch (error) {
      fail(error);
      return;
    }
    promise.then(
      (result) => {
        if (token !== loadToken) return;
        if (result === null) {
          fail(new Error('logic.ts or scene.ts is missing or invalid'));
          return;
        }
        loaded = result;
        if (shell.screen === 'playing') startGame();
      },
      fail,
    );
  }

  /** A new run of the game in the console: its state, the tracker and the tutorial banner. */
  function newRun(mode: TutorialMode): void {
    if (loaded === null) return;
    gameState = loaded.logic.create(gameSettingsForPlay());
    tracker = createSessionTracker();
    runFinished = false;
    runSticker = null;
    completionScanner = null;
    shownCompletion = undefined;
    tutorialMode = mode;
    tutorialElapsedMs = 0;
    shownTutorial = undefined;
  }

  function startGame(): void {
    if (loaded === null || gameMounted || shell.screen !== 'playing') return;
    const id = shell.cartridgeId;
    const seen = id !== null && deps.tutorialSeen?.(id) === true;
    newRun(seen ? 'reminder' : 'first');
    if (id !== null && !seen) deps.markTutorialSeen?.(id);
    gameMounted = true;
    deps.mountGame(loaded, () => gameState);
    syncTutorial();
  }

  function unmount(): void {
    if (!gameMounted) return;
    gameMounted = false;
    deps.unmountGame();
  }

  function stepGame(events: readonly SignalEvent[], deltaMs: number): void {
    if (loaded === null || !gameMounted) return;
    // A press reaching a state that is already complete moves nothing, so it is not a repetition
    // (it may end a celebration). Release, hold and elapsed time always reach the tracker.
    const before = gameState;
    gameState = loaded.logic.update(before, events, deltaMs);
    tracker = updateSessionTracker(tracker, trackedEvents(loaded.logic, before, events, gameState), deltaMs);
    tutorialElapsedMs += deltaMs;
    // The target is reached: the run earns its sticker now, once (the ending may still play).
    if (!runFinished && loaded.logic.isComplete(gameState)) {
      runFinished = true;
      runSticker = deps.earnSticker?.() ?? null;
    }
    // The completion view waits for the game's ending; until then the game keeps stepping.
    if (completionScanner === null && readyForSummary(loaded.logic, gameState)) {
      completionScanner = createScanner();
      shownCompletion = undefined;
      syncCompletion();
    }
    syncTutorial();
  }

  // ----- actions ------------------------------------------------------------

  /**
   * A click on a game. On the games list it goes in. After a session has ended (the completion
   * choice or the summary) a click on another game starts that one directly: the game in the
   * console goes back and the clicked one goes in, with no stop on the games list. During a
   * running game, the insert or "How do you want to play?" a click on a game does nothing.
   */
  function pick(cartridgeId: string): void {
    if (panelOpen) return;
    const entry = shelf.find((e) => e.manifest.id === cartridgeId);
    if (entry === undefined) return;
    if (shell.screen === 'home') {
      apply({ type: 'pick', cartridgeId });
      beginLoad(entry);
      return;
    }
    const ended = shell.screen === 'summary' || (shell.screen === 'playing' && completionScanner !== null);
    if (!ended) return;
    if (cartridgeId === shell.cartridgeId) {
      playAgain();
      return;
    }
    loadToken += 1; // cancels a load still in flight
    loaded = null;
    unmount();
    completionScanner = null;
    shownCompletion = undefined;
    tracker = createSessionTracker(); // the old summary is discarded, as on "Back to the games"
    hideTutorial();
    view.setCompletion(null);
    clearSummary();
    apply({ type: 'switchGame', cartridgeId });
    homeHighlight = null;
    beginLoad(entry);
  }

  function pickHighlighted(): void {
    if (shell.screen !== 'home' || panelOpen) return;
    const index = homeIndex();
    const entry = index === null ? undefined : shelf[index];
    if (entry !== undefined) pick(entry.manifest.id);
  }

  function chooseControl(source: SignalSource): void {
    if (shell.screen !== 'choosing' || panelOpen || !choiceOptions.includes(source)) return;
    // boot persists the choice and starts its source here, inside the click.
    deps.onControlChosen?.(source);
    if (settings.signalSource !== source) {
      settings = { ...settings, signalSource: source };
      gameSettings = toGameSettings(settings);
    }
    leaveChoosing();
    apply({ type: 'controlChosen' });
    startGame();
  }

  function eject(): void {
    if (shell.screen === 'inserting' || shell.screen === 'choosing') {
      // Before the game starts there is nothing to sum up: straight back to the games.
      loadToken += 1; // cancels a load still in flight
      loaded = null;
      leaveChoosing();
      apply({ type: 'eject' });
      enterHome();
      return;
    }
    if (shell.screen !== 'playing') return;
    const summary = gameMounted ? currentSummary() : EMPTY_SUMMARY;
    // Reached when the completion view is shown, or when the game is complete but its ending still plays.
    const targetReached =
      completionScanner !== null || (gameMounted && loaded !== null && loaded.logic.isComplete(gameState));
    loadToken += 1; // cancels a load still in flight
    loaded = null;
    unmount();
    completionScanner = null;
    shownCompletion = undefined;
    hideTutorial();
    view.setCompletion(null);
    // The scanning highlight starts on "Back to the games": the child chose to end.
    summaryScanner = { index: 1, elapsedInSlotMs: 0 };
    summaryShown = { summary, targetReached };
    shownSummaryChoice = undefined;
    syncSummary();
    apply({ type: 'eject' });
  }

  function dismissSummary(): void {
    if (shell.screen !== 'summary') return;
    tracker = createSessionTracker(); // the summary is discarded (13.10)
    clearSummary();
    apply({ type: 'summaryDismissed' });
    enterHome();
  }

  function playAgain(): void {
    if (panelOpen) return;
    if (shell.screen === 'summary') {
      const entry = shelf.find((e) => e.manifest.id === shell.cartridgeId);
      if (entry === undefined) return;
      tracker = createSessionTracker();
      clearSummary();
      apply({ type: 'replay' });
      beginLoad(entry); // the modules are cached: the game starts as soon as they resolve
      return;
    }
    if (shell.screen !== 'playing' || completionScanner === null || loaded === null) return;
    newRun('reminder');
    view.setCompletion(null);
    syncTutorial();
  }

  function backToGames(): void {
    if (panelOpen) return;
    if (shell.screen === 'summary') {
      dismissSummary();
      return;
    }
    if (shell.screen === 'inserting' || shell.screen === 'choosing') {
      eject();
      return;
    }
    if (shell.screen !== 'playing') return;
    loadToken += 1;
    loaded = null;
    unmount();
    completionScanner = null;
    shownCompletion = undefined;
    tracker = createSessionTracker();
    hideTutorial();
    view.setCompletion(null);
    apply({ type: 'backToGames' });
    enterHome();
  }

  /** A signal while a menu takes signals (one-switch scanning on): it picks the highlighted entry. */
  function onScannerPress(): void {
    switch (shell.screen) {
      case 'home':
        pickHighlighted();
        return;
      case 'choosing': {
        const source = choiceOptions[pickedIndex(choiceScanner, choiceOptions.length) ?? 0];
        if (source !== undefined) chooseControl(source);
        return;
      }
      case 'playing':
        if (completionScanner === null) return;
        if ((pickedIndex(completionScanner, 2) ?? 0) === 0) playAgain();
        else backToGames();
        return;
      case 'summary':
        if ((pickedIndex(summaryScanner, 2) ?? 1) === 0) playAgain();
        else dismissSummary();
        return;
      default:
        return;
    }
  }

  function onShellPress(): void {
    view.skipTransition();
    // The scene may not be ready yet to run a transition; make sure we leave Inserting.
    if (shell.screen === 'inserting') {
      apply({ type: 'acceptedPress' });
      enterChoosing();
    }
  }

  function transitionEnded(): void {
    if (shell.screen !== 'inserting') return;
    apply({ type: 'transitionEnd' });
    enterChoosing();
  }

  // ----- signal gate --------------------------------------------------------

  /**
   * Engine events through the signal gate: while the panel is open the game path gets none
   * (the Test_Area has its own engine and is fed by the panel views).
   */
  function route(events: readonly SignalEvent[]): readonly SignalEvent[] {
    if (events.length === 0) return events;
    const result = gateSignalEvents(gate, events, panelOpen);
    gate = result.state;
    return result.gameEvents;
  }

  function setPanelOpen(open: boolean, nowMs: number): void {
    if (open === panelOpen) return;
    const now = Number.isFinite(nowMs) ? Math.max(nowMs, lastTs) : lastTs;
    lastTs = now;
    if (open) {
      // Whatever the game path was owed before the panel opened, then one release for a press that is on.
      const owed = pending.concat(route(engine.advanceTo(now)));
      pending = [];
      const change = gatePanelChange(gate, true, now);
      gate = change.state;
      const gameEvents = owed.concat(change.gameEvents);
      if (gameEvents.length > 0) processGamePath(gameEvents, 0);
      panelOpen = true;
      // The game-path engine sees the signal off while the panel is open; its events are dropped.
      route(engine.setRaw(false, now));
    } else {
      panelOpen = false;
      gate = gatePanelChange(gate, false, now).state;
    }
    view.setPanelOpen(panelOpen);
  }

  // ----- frame --------------------------------------------------------------

  function frame(deltaMs: number, nowMs: number): void {
    const delta = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
    const now = Number.isFinite(nowMs) ? Math.max(nowMs, lastTs) : lastTs;
    lastTs = now;
    const events = pending.concat(route(engine.advanceTo(now)));
    pending = [];

    // While the therapist panel is open nothing advances and game signals are dropped (1.4, 2.1).
    if (panelOpen) return;
    processGamePath(events, delta);
  }

  /** Steps the menus, Shell_Flow, Game_Logic and Session_Tracker by `delta` ms and the given game-path events. */
  function processGamePath(events: readonly SignalEvent[], delta: number): void {
    const screen = shell.screen;
    const scan = scanning();
    // The highlights move by themselves only with one-switch scanning on.
    if (screen === 'home') {
      if (scan) homeScanner = advanceScanner(homeScanner, delta, shelf.length, settings.scanIntervalMs);
      syncHighlight();
    } else if (screen === 'choosing') {
      if (scan) choiceScanner = advanceScanner(choiceScanner, delta, choiceOptions.length, settings.scanIntervalMs);
      syncControlChoice();
    } else if (screen === 'playing' && completionScanner !== null) {
      if (scan) completionScanner = advanceScanner(completionScanner, delta, 2, settings.scanIntervalMs);
      syncCompletion();
    } else if (screen === 'summary') {
      if (scan) summaryScanner = advanceScanner(summaryScanner, delta, 2, settings.scanIntervalMs);
      syncSummary();
    }

    let stepped = false;
    dispatchSignalEvents(
      events,
      {
        scanner: {
          // A menu takes signals only with scanning on; the completion choice only once it shows.
          get active(): boolean {
            return scan && (screen !== 'playing' || completionScanner !== null);
          },
          onPress: onScannerPress,
        },
        completionShown: completionScanner !== null,
        shellFlow: { onPress: onShellPress },
        gameLogic: {
          get active(): boolean {
            return gameMounted && completionScanner === null;
          },
          onEvents(evs): void {
            stepped = true;
            stepGame(evs, delta);
          },
        },
      },
      screen,
    );

    if (!stepped && shell.screen === 'playing' && gameMounted && completionScanner === null) {
      stepGame([], delta);
    }
  }

  return {
    start(standaloneCartridgeId?: string): void {
      if (standaloneCartridgeId !== undefined) {
        const entry = shelf.find((e) => e.manifest.id === standaloneCartridgeId);
        if (entry !== undefined) {
          apply({ type: 'startStandalone', cartridgeId: entry.manifest.id });
          beginLoad(entry);
          return;
        }
        deps.warn(
          `Standalone cartridge "${standaloneCartridgeId}" has no valid cartridge.json. Starting at Home.`,
        );
      }
      setShell(createShellFlow());
      enterHome();
    },
    onRaw(timestamp: number, on: boolean): void {
      const ts = Math.max(timestamp, lastTs);
      lastTs = ts;
      const filtered = gateRaw(gate, on, panelOpen);
      gate = filtered.state;
      pending.push(...route(engine.setRaw(filtered.on, ts)));
    },
    mute(startMs: number, endMs: number): void {
      pending.push(...route(engine.setMuteWindow(Math.max(startMs, lastTs), endMs)));
    },
    frame,
    directPress(timestamp: number): void {
      if (panelOpen) return;
      // A tap, never a stuck press: a hold game would otherwise keep the press open for the
      // rest of the run (candle-keeper Decision 10, Req 12.1). Press games ignore the release.
      pending.push({ type: 'press', timestamp });
      pending.push({ type: 'release', timestamp });
    },
    pick,
    pickHighlighted,
    moveHighlight(direction: 1 | -1): void {
      if (shell.screen !== 'home' || panelOpen || shelf.length === 0) return;
      if (scanning()) {
        homeScanner = moveScanner(homeScanner, direction, shelf.length);
      } else {
        const n = shelf.length;
        homeHighlight =
          homeHighlight === null ? (direction === 1 ? 0 : n - 1) : (((homeHighlight + direction) % n) + n) % n;
      }
      syncHighlight();
    },
    focusCartridge(index: number): void {
      if (shell.screen !== 'home' || panelOpen || scanning()) return;
      if (!Number.isInteger(index) || index < 0 || index >= shelf.length) return;
      homeHighlight = index;
      syncHighlight();
    },
    chooseControl,
    eject,
    dismissSummary,
    playAgain,
    backToGames,
    updateSettings(next: ConsoleSettings): void {
      const change = diffSettings(settings, next);
      settings = next;
      gameSettings = toGameSettings(next);
      if (change.filters) {
        engine.setFilterSettings(
          {
            acceptanceDelayMs: next.acceptanceDelayMs,
            ignoreRepeatMs: next.ignoreRepeatMs,
            holdThresholdMs: next.holdThresholdMs,
          },
          lastTs,
        );
      }
      if (change.signalSource) {
        // The way to play changed during a game (the microphone failed and tapping took over):
        // the banner says what to do now.
        shownTutorial = undefined;
        syncTutorial();
      }
      if (change.scanning) {
        // Scanning on or off: every menu starts again from its first (or preselected) entry.
        homeScanner = createScanner();
        homeHighlight = null;
        if (shell.screen === 'choosing') choiceScanner = { index: choicePreselected, elapsedInSlotMs: 0 };
        if (completionScanner !== null) completionScanner = createScanner();
        summaryScanner = { index: 1, elapsedInSlotMs: 0 };
        if (shell.screen === 'home') syncHighlight();
        syncControlChoice();
        syncCompletion();
        syncSummary();
      }
      // scanIntervalMs is read from `settings` on every frame: the next Highlight move uses it (3.15).
    },
    toggleHatch(): void {
      setPanelOpen(!panelOpen, lastTs);
    },
    setPanelOpen,
    transitionEnded,
    get shell(): ShellState {
      return shell;
    },
    get panelOpen(): boolean {
      return panelOpen;
    },
    get completionActive(): boolean {
      return completionScanner !== null;
    },
    get gameSummary(): SessionSummary {
      return currentSummary();
    },
    get menuShown(): boolean {
      return !(shell.screen === 'playing' && gameMounted && completionScanner === null);
    },
    get sayPrompt(): string {
      if (loaded === null || !gameMounted || shell.screen !== 'playing' || completionScanner !== null) return '';
      try {
        const say = loaded.logic.sayPrompt?.(gameState);
        return typeof say === 'string' ? say : '';
      } catch {
        return '';
      }
    },
  };
}

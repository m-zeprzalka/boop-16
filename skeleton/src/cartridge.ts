import type Phaser from 'phaser';
import type { SignalEvent } from './engine/index';

export interface LocalizedText {
  readonly en: string;
  readonly pl: string;
}

export type SignalSourceKind = 'press' | 'sound' | 'motion';

/**
 * What to do, in one short friendly sentence per way of playing, for the instruction
 * plaque under or beside the TV: `press` for a tap or a key ("Tap to make the ghost
 * hop!"), `voice` for the voice ("Make a sound to make the ghost hop!").
 */
export interface HowTo {
  readonly press: LocalizedText;
  readonly voice: LocalizedText;
}

export interface LabelColors {
  readonly background: string; // #rrggbb
  readonly accent: string;
  readonly text: string;
}

export interface Manifest {
  readonly id: string; // non-empty kebab-case
  readonly title: LocalizedText;
  readonly therapyGoal: LocalizedText;
  readonly bestSignals: readonly SignalSourceKind[]; // non-empty
  readonly labelColors: LabelColors;
  readonly labelArt?: string;
  /**
   * The repetition target when the therapist has not set one: a number, or 'alphabet' (the
   * length of the alphabet in the console language when the game shows letters on its steps,
   * the number of animals when it shows animals).
   * Missing: the console default (10).
   */
  readonly defaultRepetitions?: number | 'alphabet';
  /** The instruction sentence for each way of playing (see `HowTo`). Missing: a general sentence. */
  readonly howTo?: HowTo;
  /**
   * The game's place on the games list (the TV menu and the shelf): a whole number from 1
   * to 999, lower first. Games without one follow, in folder-name order.
   */
  readonly order?: number;
}

/**
 * What a game may reveal on each reached step: nothing, the step number, a letter, or an
 * animal picture (`revealAt` gives an animal reveal, `animal:<id>`, which a plate draws).
 */
export type StepReveal = 'none' | 'numbers' | 'letters' | 'animals';

/** Settings a game may see. Deliberately has no signal source. */
export interface GameSettings {
  readonly repetitionTarget: number;
  readonly acceptanceDelayMs: number;
  readonly ignoreRepeatMs: number;
  readonly holdThresholdMs: number;
  readonly language: 'en' | 'pl';
  /** What to show on each reached step; a game fixes it at `create` (games that do not reveal ignore it). */
  readonly stepReveal: StepReveal;
  /**
   * How wide the window is in a timing game, in percent (20-100, default 60). Games that do not
   * time a signal ignore it; a logic given no value uses the default.
   */
  readonly timingWindow?: number;
  /**
   * How fast a moving game runs, in percent (40-160, default 100): a pumpkin's roll, a flight.
   * Games with nothing moving ignore it; a logic given no value uses 100.
   */
  readonly speed?: number;
  /**
   * Show the child a letter to say for each repetition (the console sets it when the signal is
   * the voice, for speech practice); an animal to name instead when `stepReveal` is `animals`.
   * The game still never learns where the signal comes from.
   */
  readonly promptLetters?: boolean;
  /** The melody a music game plays: a song id from `SONG_IDS`, or 'auto' (a new one each game). */
  readonly song?: string;
}

/** Game_Logic: pure, no Phaser, no DOM. */
export interface GameLogic<GameState> {
  create(settings: GameSettings): GameState;
  update(state: GameState, events: readonly SignalEvent[], elapsedMs: number): GameState;
  /** 0..1 */
  progress(state: GameState): number;
  isComplete(state: GameState): boolean;
  /**
   * Optional: true when the ending (a celebration, say) is finished and the summary may show.
   * A logic without it is read through `isComplete`. When true, `isComplete` must be true too.
   */
  isReadyForSummary?(state: GameState): boolean;
  /**
   * Optional: the repetition count the summary shows, when it is not the accepted-press count
   * (a hold game counts its accepted holds). A whole number >= 0 that never decreases during a run.
   * A logic without it gets the Session_Tracker's count. Active time and longest hold always come
   * from the Session_Tracker.
   */
  repetitions?(state: GameState): number;
  /**
   * Optional: the letter or word the game shows the child to say now (with `promptLetters`, the
   * voice as the signal), or '' when it shows none. The read-aloud key on the instructions adds
   * "Say A!" after the sentence. A logic without it never adds one.
   */
  sayPrompt?(state: GameState): string;
}

/** The console view modes a Game_Scene reads every frame (live, no restart). */
export interface ViewSettings {
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
  /**
   * The console's look: the Halloween night or a sunny day. A Game_Scene draws
   * its world to match (missing means night). High contrast wins over both.
   */
  readonly theme?: 'night' | 'day';
}

/** Game_Scene: render-only Phaser scene class, no input handlers. */
export interface GameSceneCtor<GameState> {
  new (args: {
    getState: () => GameState;
    /** ConsoleSettings.volume / 100 */
    soundVolume: number;
    /** Current high contrast and reduced motion; read it every frame. */
    getViewSettings: () => ViewSettings;
  }): Phaser.Scene;
}

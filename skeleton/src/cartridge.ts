import type Phaser from 'phaser';
import type { SignalEvent } from './engine/index';

export interface LocalizedText {
  readonly en: string;
  readonly pl: string;
}

export type SignalSourceKind = 'press' | 'sound' | 'motion' | 'blow';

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
}

/** What a game may reveal on each reached step: nothing, the step number, or a letter. */
export type StepReveal = 'none' | 'numbers' | 'letters';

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

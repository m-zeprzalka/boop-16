/**
 * PUMPKIN CATCH game logic. Pure: no Phaser, no DOM, no clock.
 *
 * Therapy goal: timing. A pumpkin rolls along the shelf from left to right
 * past a basket. A `press` while the pumpkin is inside the Catch_Window round
 * the basket catches it at once (one repetition): the scene drops it into the
 * basket while the next pumpkin rolls in from the left end of the shelf. A press outside the window is a gentle miss with no
 * penalty: the pumpkin rolls on, off the end and round again. `release` and
 * `hold` do nothing. The game ends after "repetition target" caught pumpkins.
 *
 * Always completable with one signal, for any filters: the press is judged
 * where the pumpkin was when the signal started (the acceptance delay is taken
 * back), every lap without a catch slows the pumpkin down (up to MAX_LAP_MS),
 * and every miss widens the basket's helping window, so after HELP_MISSES
 * misses in a row the window covers the whole shelf and the next press is a
 * sure catch. A catch resets the help and speeds the pumpkin up one step.
 *
 * Each update first adds the elapsed time (the roll, the celebration), then
 * applies the events in order, then starts the celebration. Sound cues are
 * set for that single update.
 *
 * _Requirements: pumpkin-catch 1.1-1.6, 2.1-2.5, 3.1-3.4, 4.1, 5.1-5.3_
 */
import type { GameLogic, GameSettings, PhraseNote, SignalEvent } from '../../skeleton/src/index';

export const MIN_TARGET = 1;
export const MAX_TARGET = 100;
/** Where the basket stands along the shelf (0 = the left end, 1 = the right end). */
export const BASKET_POS = 0.62;
/** Half the Catch_Window at a timing window of 100 %, in shelf lengths. */
export const MAX_HALF_WINDOW = 0.2;
/** The timing window range (percent) and its default. */
export const MIN_WINDOW_PCT = 20;
export const MAX_WINDOW_PCT = 100;
export const DEFAULT_WINDOW_PCT = 60;
/** One roll along the shelf at the start, and the slowest it gets. */
export const BASE_LAP_MS = 4500;
export const MAX_LAP_MS = 12000;
/** A lap without a catch makes the roll this much slower; a catch makes it this much faster again. */
export const SLOW_DOWN = 1.25;
/** Misses in a row after which the window covers the whole shelf. */
export const HELP_MISSES = 3;
/** The scene drops a caught pumpkin into the basket in this time (the logic does not wait for it). */
export const DROP_MS = 700;
/** The celebration after the last catch, before the summary. */
export const CELEBRATION_MS = 2500;

export interface PumpkinCatchState {
  readonly target: number;
  /** Caught pumpkins, 0..target. The repetition count. */
  readonly caught: number;
  /** Half the therapist's Catch_Window in shelf lengths, fixed at create. */
  readonly baseHalfWindow: number;
  /** The acceptance delay taken back when a press is judged, fixed at create. */
  readonly acceptanceDelayMs: number;
  /** The rolling pumpkin's place along the shelf, 0..1 (it wraps round). */
  readonly pos: number;
  /** One roll along the shelf now, BASE_LAP_MS..MAX_LAP_MS. */
  readonly lapMs: number;
  /** Misses since the last catch. */
  readonly misses: number;
  readonly celebrationMs: number;
  readonly celebrating: boolean;
  readonly readyForSummary: boolean;
  /** Single-update cues: a catch (its number, 1-based), a miss, the jingle. */
  readonly catchDue: number | null;
  readonly missDue: boolean;
  readonly jingleDue: boolean;
  readonly language: 'en' | 'pl';
}

function clampTarget(value: number): number {
  if (!Number.isFinite(value)) return MIN_TARGET;
  return Math.min(MAX_TARGET, Math.max(MIN_TARGET, Math.round(value)));
}

function clampWindowPct(value: number | undefined): number {
  if (value === undefined || Number.isNaN(value)) return DEFAULT_WINDOW_PCT;
  return Math.min(MAX_WINDOW_PCT, Math.max(MIN_WINDOW_PCT, value));
}

function safeElapsed(elapsedMs: number): number {
  return Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
}

/** Half the window that catches now: the therapist's window, widened by the misses in a row. */
export function halfWindow(state: Pick<PumpkinCatchState, 'baseHalfWindow' | 'misses'>): number {
  const help = Math.min(1, Math.max(0, state.misses) / HELP_MISSES);
  return state.baseHalfWindow + (1 - state.baseHalfWindow) * help;
}

/** Shortest distance along the shelf between two places (the shelf wraps round). */
function distance(a: number, b: number): number {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
}

/** True when a press now catches: the pumpkin was inside the window when the signal started. */
export function inWindow(state: PumpkinCatchState): boolean {
  const back = state.acceptanceDelayMs / state.lapMs;
  const judged = (((state.pos - back) % 1) + 1) % 1;
  return distance(judged, BASKET_POS) <= halfWindow(state);
}

export function createPumpkinCatch(settings: GameSettings): PumpkinCatchState {
  return {
    target: clampTarget(settings.repetitionTarget),
    caught: 0,
    baseHalfWindow: (clampWindowPct(settings.timingWindow) / 100) * MAX_HALF_WINDOW,
    acceptanceDelayMs: Number.isFinite(settings.acceptanceDelayMs) ? Math.max(0, settings.acceptanceDelayMs) : 0,
    pos: 0,
    lapMs: BASE_LAP_MS,
    misses: 0,
    celebrationMs: 0,
    celebrating: false,
    readyForSummary: false,
    catchDue: null,
    missDue: false,
    jingleDue: false,
    language: settings.language === 'pl' ? 'pl' : 'en',
  };
}

export const logic: GameLogic<PumpkinCatchState> = {
  create: createPumpkinCatch,

  update(state: PumpkinCatchState, events: readonly SignalEvent[], elapsedMs: number): PumpkinCatchState {
    const dt = safeElapsed(elapsedMs);
    let { caught, pos, lapMs, misses, celebrationMs, celebrating, readyForSummary } = state;
    let catchDue: number | null = null;
    let missDue = false;
    let jingleDue = false;
    const complete = (): boolean => caught >= state.target;

    // 1. Time: the celebration, or the roll (a lap without a catch slows the pumpkin).
    if (celebrating) {
      if (!readyForSummary) {
        celebrationMs += dt;
        if (celebrationMs >= CELEBRATION_MS) readyForSummary = true;
      }
    } else if (!complete()) {
      let travel = dt / lapMs;
      while (pos + travel >= 1) {
        travel -= 1 - pos;
        pos = 0;
        travel *= lapMs;
        lapMs = Math.min(MAX_LAP_MS, lapMs * SLOW_DOWN);
        travel /= lapMs;
      }
      pos += travel;
    }

    // 2. Events in order.
    for (const event of events) {
      if (event.type !== 'press') continue;
      if (complete()) {
        if (!readyForSummary) readyForSummary = true;
        continue;
      }
      const probe: PumpkinCatchState = { ...state, pos, lapMs, misses };
      if (inWindow(probe)) {
        caught += 1;
        catchDue = caught;
        misses = 0;
        pos = 0; // the next pumpkin rolls in from the left end
        lapMs = Math.max(BASE_LAP_MS, lapMs / SLOW_DOWN);
      } else {
        misses += 1;
        missDue = true;
      }
    }

    // 3. The last catch starts the celebration.
    if (!celebrating && !readyForSummary && complete()) {
      celebrating = true;
      celebrationMs = 0;
      jingleDue = true;
    }

    return {
      ...state,
      caught,
      pos,
      lapMs,
      misses,
      celebrationMs,
      celebrating,
      readyForSummary,
      catchDue,
      missDue,
      jingleDue,
    };
  },

  progress(state: PumpkinCatchState): number {
    if (!(state.target > 0)) return 0;
    return Math.min(1, Math.max(0, state.caught / state.target));
  },

  isComplete(state: PumpkinCatchState): boolean {
    return state.caught >= state.target;
  },

  isReadyForSummary(state: PumpkinCatchState): boolean {
    return state.readyForSummary;
  },

  /** The summary counts the caught pumpkins: a miss is a try, not a repetition. */
  repetitions(state: PumpkinCatchState): number {
    return state.caught;
  },
};

// ---------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------

export interface SoundCues {
  /** The catch chime for this caught pumpkin (1-based), or null. */
  readonly catchChime: number | null;
  readonly jingle: boolean;
}

const NO_CUES: SoundCues = Object.freeze({ catchChime: null, jingle: false });

/** The sounds of one update. A miss plays nothing: no failure sound. */
export function soundCues(prev: PumpkinCatchState, next: PumpkinCatchState): SoundCues {
  if (prev === next) return NO_CUES;
  if (next.catchDue === null && !next.jingleDue) return NO_CUES;
  return { catchChime: next.catchDue, jingle: next.jingleDue };
}

/** The catch chime: a soft "plop" and a note that rises with the count, 220 ms. */
export function catchChime(count: number): readonly PhraseNote[] {
  const i = Number.isFinite(count) ? Math.trunc(count) : 0;
  const f = 440 + 40 * (((i % 8) + 8) % 8);
  return Object.freeze([
    { frequency: f / 2, startMs: 0, durationMs: 70, type: 'triangle' },
    { frequency: f, startMs: 70, durationMs: 150, type: 'triangle' },
  ] satisfies PhraseNote[]);
}

/** The celebration jingle: an original bouncy phrase of 7 notes, 2,000 ms. */
export const PUMPKIN_CATCH_JINGLE: readonly PhraseNote[] = Object.freeze([
  { frequency: 587.33, startMs: 0, durationMs: 160, type: 'triangle' }, // D5
  { frequency: 739.99, startMs: 160, durationMs: 160, type: 'triangle' }, // F#5
  { frequency: 880, startMs: 320, durationMs: 240, type: 'triangle' }, // A5
  { frequency: 739.99, startMs: 560, durationMs: 160, type: 'triangle' }, // F#5
  { frequency: 880, startMs: 720, durationMs: 240, type: 'triangle' }, // A5
  { frequency: 1174.66, startMs: 960, durationMs: 340, type: 'triangle' }, // D6
  { frequency: 1174.66, startMs: 1300, durationMs: 700, type: 'sine' }, // D6
] satisfies PhraseNote[]);

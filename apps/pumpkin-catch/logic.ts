/**
 * PUMPKIN CATCH game logic. Pure: no Phaser, no DOM, no clock.
 *
 * Therapy goal: timing. A pumpkin rolls along the shelf from left to right
 * over a trapdoor above the basket. The Catch_Window is exactly the trapdoor:
 * a `press` while the pumpkin is over the trapdoor catches it at once (one
 * repetition): the scene drops it into the basket while the next pumpkin
 * rolls in from the left end of the shelf. A press anywhere else is a try with
 * no penalty: the pumpkin gives a little hop and rolls on, off the end and
 * round again. `release` and `hold` do nothing. The game ends after
 * "repetition target" caught pumpkins.
 *
 * The shelf is measured in the art pixels the scene draws it with (SHELF_PX),
 * so the trapdoor the child sees is the window the logic judges, to the pixel.
 * The therapist's Timing window sets the trapdoor's width (MIN_DOOR_PX at
 * 20 %, MAX_DOOR_PX at 100 %). The therapist's Game speed (`settings.speed`,
 * 40-160 %) sets how fast the pumpkin rolls: one lap takes BASE_LAP_MS at
 * 100 %, 2.5 times as long at 40 % and a little over half as long at 160 %
 * (`lapMsForSpeed`); the help's slowest lap stays MAX_LAP_MS at every speed.
 *
 * Letters to say: with `settings.promptLetters` (the voice is the signal) the
 * scene shows a big letter card for each pumpkin, the next letter of the
 * run's alphabet after each catch (`promptLetter`); an animal to name instead
 * when the plates show animals (`stepReveal: 'animals'`). The counting never
 * depends on it.
 *
 * Always completable with one signal, for any filters: the press is judged
 * where the pumpkin was when the signal started (the acceptance delay is taken
 * back); each of the first HELP_STEPS misses in a row widens the trapdoor by
 * HELP_DOOR_PX; every lap without a catch slows the pumpkin down (up to
 * MAX_LAP_MS); and after WAIT_AFTER_MISSES misses in a row the pumpkin rolls
 * on to the trapdoor and waits there, so the next press is a sure catch. A
 * catch resets the help and speeds the pumpkin up one step, never faster than
 * the therapist's speed.
 *
 * Each update first adds the elapsed time (the roll, the celebration), then
 * applies the events in order, then starts the celebration. Sound cues are
 * set for that single update.
 *
 * _Requirements: pumpkin-catch 1.1-1.6, 2.1-2.7, 3.1-3.4, 4.1, 5.1-5.3, 6.3, 6.4_
 */
import { revealAt, revealWords } from '../../skeleton/src/index';
import type { GameLogic, GameSettings, PhraseNote, SignalEvent } from '../../skeleton/src/index';

export const MIN_TARGET = 1;
export const MAX_TARGET = 100;
/**
 * The shelf's length in art px of the 320-px TV grid: it runs from 16 px off
 * the left edge to 16 px off the right edge. A place along it is 0..1.
 */
export const SHELF_PX = 352;
/** Where the basket and the middle of the trapdoor stand along the shelf: 218 px, about 0.62. */
export const BASKET_PX = 218;
export const BASKET_POS = BASKET_PX / SHELF_PX;
/** The trapdoor's width at the narrowest and the widest Timing window (whole, even px). */
export const MIN_DOOR_PX = 48;
export const MAX_DOOR_PX = 80;
/** The timing window range (percent) and its default (a 64-px door). */
export const MIN_WINDOW_PCT = 20;
export const MAX_WINDOW_PCT = 100;
export const DEFAULT_WINDOW_PCT = 60;
/** Each of the first HELP_STEPS misses in a row widens the trapdoor this much (half on each side). */
export const HELP_DOOR_PX = 8;
export const HELP_STEPS = 2;
/** After this many misses in a row the pumpkin rolls on to the trapdoor and waits there for the signal. */
export const WAIT_AFTER_MISSES = 3;
/** One roll along the shelf at the start at the default Game speed (100 %), and the slowest the help makes it. */
export const BASE_LAP_MS = 4500;
export const MAX_LAP_MS = 12000;
/** The Game speed range (percent) and its default. */
export const MIN_SPEED_PCT = 40;
export const MAX_SPEED_PCT = 160;
export const DEFAULT_SPEED_PCT = 100;
/** A lap without a catch makes the roll this much slower; a catch makes it this much faster again. */
export const SLOW_DOWN = 1.25;
/** The scene drops a caught pumpkin into the basket in this time (the logic does not wait for it). */
export const DROP_MS = 700;
/** The celebration after the last catch, before the summary. */
export const CELEBRATION_MS = 2500;

export interface PumpkinCatchState {
  readonly target: number;
  /** Caught pumpkins, 0..target. The repetition count. */
  readonly caught: number;
  /** The trapdoor's width from the therapist's Timing window, MIN_DOOR_PX..MAX_DOOR_PX, fixed at create. */
  readonly baseDoorPx: number;
  /** The acceptance delay taken back when a press is judged, fixed at create. */
  readonly acceptanceDelayMs: number;
  /** One roll along the shelf at the therapist's Game speed (`lapMsForSpeed`), fixed at create: the fastest lap. */
  readonly baseLapMs: number;
  /** The rolling pumpkin's place along the shelf, 0..1 (it wraps round). */
  readonly pos: number;
  /** One roll along the shelf now, baseLapMs..MAX_LAP_MS. */
  readonly lapMs: number;
  /** Misses since the last catch: the help. */
  readonly misses: number;
  /** Misses in the whole run (only grows): the scene hops the pumpkin when it grows. */
  readonly missTotal: number;
  readonly celebrationMs: number;
  readonly celebrating: boolean;
  readonly readyForSummary: boolean;
  /** Single-update cues: a catch (its number, 1-based), a miss, the jingle. */
  readonly catchDue: number | null;
  readonly missDue: boolean;
  readonly jingleDue: boolean;
  readonly language: 'en' | 'pl';
  /** Show the letter to say for each pumpkin (the voice is the signal), fixed at create. */
  readonly promptLetters: boolean;
  /** With the voice prompt: an animal to name instead of a letter (the plates show animals), fixed at create. */
  readonly promptAnimals: boolean;
}

function clampTarget(value: number): number {
  if (!Number.isFinite(value)) return MIN_TARGET;
  return Math.min(MAX_TARGET, Math.max(MIN_TARGET, Math.round(value)));
}

function clampWindowPct(value: number | undefined): number {
  if (value === undefined || Number.isNaN(value)) return DEFAULT_WINDOW_PCT;
  return Math.min(MAX_WINDOW_PCT, Math.max(MIN_WINDOW_PCT, value));
}

function clampSpeedPct(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_SPEED_PCT;
  return Math.min(MAX_SPEED_PCT, Math.max(MIN_SPEED_PCT, value));
}

/**
 * One roll along the shelf at a Game speed (percent): BASE_LAP_MS at 100 %,
 * longer when slower (11,250 ms at 40 %), shorter when faster (2,813 ms at
 * 160 %), a whole ms. A missing or unreadable speed is 100 %. Never slower
 * than the help's slowest lap, MAX_LAP_MS.
 */
export function lapMsForSpeed(speedPct: number | undefined): number {
  return Math.min(MAX_LAP_MS, Math.round((BASE_LAP_MS * DEFAULT_SPEED_PCT) / clampSpeedPct(speedPct)));
}

function safeElapsed(elapsedMs: number): number {
  return Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
}

/** The trapdoor's width for a Timing window (percent): MIN_DOOR_PX at 20 %, MAX_DOOR_PX at 100 %, a whole even px. */
export function doorPxForWindow(timingWindowPct: number | undefined): number {
  const u = (clampWindowPct(timingWindowPct) - MIN_WINDOW_PCT) / (MAX_WINDOW_PCT - MIN_WINDOW_PCT);
  return 2 * Math.round((MIN_DOOR_PX + (MAX_DOOR_PX - MIN_DOOR_PX) * u) / 2);
}

/** The trapdoor's width now: the therapist's door, widened by up to HELP_STEPS misses in a row. */
export function doorWidthPx(state: Pick<PumpkinCatchState, 'baseDoorPx' | 'misses'>): number {
  return state.baseDoorPx + HELP_DOOR_PX * Math.min(HELP_STEPS, Math.max(0, state.misses));
}

/** Half the Catch_Window in shelf lengths: half the trapdoor. */
export function halfWindow(state: Pick<PumpkinCatchState, 'baseDoorPx' | 'misses'>): number {
  return doorWidthPx(state) / 2 / SHELF_PX;
}

/** True once the help makes the pumpkin roll on to the trapdoor and wait there. */
export function isWaiting(state: Pick<PumpkinCatchState, 'misses'>): boolean {
  return state.misses >= WAIT_AFTER_MISSES;
}

/** Shortest distance along the shelf between two places (the shelf wraps round). */
function distance(a: number, b: number): number {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
}

/**
 * True while the pumpkin is over the trapdoor now (its middle within the
 * door's span): a signal that starts now will catch it. The scene lights the
 * pumpkin up then (the "now!" cue). False once every pumpkin is caught.
 */
export function overDoor(state: PumpkinCatchState): boolean {
  if (state.caught >= state.target) return false;
  return distance(state.pos, BASKET_POS) <= halfWindow(state);
}

/**
 * True when a press now catches: the pumpkin was over the trapdoor when the
 * signal started (the acceptance delay taken back), or it is waiting on the
 * trapdoor (the help).
 */
export function inWindow(state: PumpkinCatchState): boolean {
  if (isWaiting(state) && overDoor(state)) return true;
  const back = state.acceptanceDelayMs / state.lapMs;
  const judged = (((state.pos - back) % 1) + 1) % 1;
  return distance(judged, BASKET_POS) <= halfWindow(state);
}

/**
 * The roll: `dt` ms along the shelf from `pos` at `lapMs` a lap. Off the right
 * end the pumpkin comes round from the left, one step slower (a lap without a
 * catch). A waiting pumpkin stops on the middle of the trapdoor, or where it
 * is when it is already over the trapdoor's right half.
 */
function roll(pos: number, lapMs: number, dt: number, waiting: boolean, half: number): { pos: number; lapMs: number } {
  let p = pos;
  let lap = lapMs;
  let left = dt;
  while (left > 0) {
    if (waiting && p >= BASKET_POS && p - BASKET_POS <= half) break;
    if (waiting && p < BASKET_POS && (BASKET_POS - p) * lap <= left) return { pos: BASKET_POS, lapMs: lap };
    const toEnd = (1 - p) * lap;
    if (left < toEnd) return { pos: p + left / lap, lapMs: lap };
    left -= toEnd;
    p = 0;
    lap = Math.min(MAX_LAP_MS, lap * SLOW_DOWN);
    // At the slowest roll every lap is the same: skip whole laps at once.
    if (lap >= MAX_LAP_MS && !waiting) left %= MAX_LAP_MS;
  }
  return { pos: p, lapMs: lap };
}

/**
 * The letter the child says for the pumpkin rolling now: the alphabet of the
 * run's language from A, the next letter after each catch (wrapping after the
 * last letter); an animal reveal instead with `promptAnimals`; or '' when the
 * run shows no letters or every pumpkin is caught.
 */
export function promptLetter(
  state: Pick<PumpkinCatchState, 'promptLetters' | 'language' | 'caught' | 'target'> & Partial<Pick<PumpkinCatchState, 'promptAnimals'>>,
): string {
  if (!state.promptLetters || state.caught >= state.target) return '';
  return revealAt(state.promptAnimals === true ? 'animals' : 'letters', state.language, state.caught + 1);
}

export function createPumpkinCatch(settings: GameSettings): PumpkinCatchState {
  const baseLapMs = lapMsForSpeed(settings.speed);
  return {
    target: clampTarget(settings.repetitionTarget),
    caught: 0,
    baseDoorPx: doorPxForWindow(settings.timingWindow),
    acceptanceDelayMs: Number.isFinite(settings.acceptanceDelayMs) ? Math.max(0, settings.acceptanceDelayMs) : 0,
    baseLapMs,
    pos: 0,
    lapMs: baseLapMs,
    misses: 0,
    missTotal: 0,
    celebrationMs: 0,
    celebrating: false,
    readyForSummary: false,
    catchDue: null,
    missDue: false,
    jingleDue: false,
    language: settings.language === 'pl' ? 'pl' : 'en',
    promptLetters: settings.promptLetters === true,
    promptAnimals: settings.stepReveal === 'animals',
  };
}

export const logic: GameLogic<PumpkinCatchState> = {
  create: createPumpkinCatch,

  update(state: PumpkinCatchState, events: readonly SignalEvent[], elapsedMs: number): PumpkinCatchState {
    const dt = safeElapsed(elapsedMs);
    let { caught, pos, lapMs, misses, missTotal, celebrationMs, celebrating, readyForSummary } = state;
    let catchDue: number | null = null;
    let missDue = false;
    let jingleDue = false;
    const complete = (): boolean => caught >= state.target;

    // 1. Time: the celebration, or the roll (a lap without a catch slows the pumpkin; a waiting one stops on the door).
    if (celebrating) {
      if (!readyForSummary) {
        celebrationMs += dt;
        if (celebrationMs >= CELEBRATION_MS) readyForSummary = true;
      }
    } else if (!complete() && dt > 0) {
      ({ pos, lapMs } = roll(pos, lapMs, dt, isWaiting({ misses }), halfWindow({ baseDoorPx: state.baseDoorPx, misses })));
    }

    // 2. Events in order.
    for (const event of events) {
      if (event.type !== 'press') continue;
      if (complete()) {
        if (!readyForSummary) readyForSummary = true;
        continue;
      }
      const probe: PumpkinCatchState = { ...state, caught, pos, lapMs, misses };
      if (inWindow(probe)) {
        caught += 1;
        catchDue = caught;
        misses = 0;
        pos = 0; // the next pumpkin rolls in from the left end
        lapMs = Math.max(Number.isFinite(state.baseLapMs) ? state.baseLapMs : BASE_LAP_MS, lapMs / SLOW_DOWN);
      } else {
        misses += 1;
        missTotal += 1;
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
      missTotal,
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

  /** The letter to say for the pumpkin rolling now (with the voice), or the animal's name to say, for the read-aloud key. */
  sayPrompt(state: PumpkinCatchState): string {
    return revealWords(promptLetter(state), state.language);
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

/** The celebration jingle: an original bouncy phrase of 7 notes, 2,000 ms; its high D6s are round sines. */
export const PUMPKIN_CATCH_JINGLE: readonly PhraseNote[] = Object.freeze([
  { frequency: 587.33, startMs: 0, durationMs: 160, type: 'triangle' }, // D5
  { frequency: 739.99, startMs: 160, durationMs: 160, type: 'triangle' }, // F#5
  { frequency: 880, startMs: 320, durationMs: 240, type: 'triangle' }, // A5
  { frequency: 739.99, startMs: 560, durationMs: 160, type: 'triangle' }, // F#5
  { frequency: 880, startMs: 720, durationMs: 240, type: 'triangle' }, // A5
  { frequency: 1174.66, startMs: 960, durationMs: 340, type: 'sine' }, // D6
  { frequency: 1174.66, startMs: 1300, durationMs: 700, type: 'sine' }, // D6
] satisfies PhraseNote[]);

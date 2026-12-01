/**
 * GHOST GLIDE game logic. Pure: no Phaser, no DOM, no clock.
 *
 * Therapy goal: holding and timing. The friendly ghost glides to the right
 * over the autumn landscape. While a press is open it rises gently; otherwise
 * it sinks like a feather and lands softly on the lawn (a rest, never a crash).
 * Every press lifts it at least MIN_LIFT_PX, so a tap is a little hop and a
 * long hold a long climb. Paper lanterns float in from the right at three
 * heights, one per repetition; the ghost catches one when the lantern's glow
 * touches its body. The glow is the catch window: its radius follows the
 * therapist's Timing window and the scene draws its rim at exactly that radius.
 *
 * Everything is measured in the art px of the 320 x 240 TV the scene draws:
 * the ghost's centre column is GHOST_SCREEN_X, its height is px above its rest
 * on the lawn (0..CEILING_PX), and a lantern is `dx` px ahead of the ghost and
 * `height` px above the ghost's rest.
 *
 * No penalty, and every run can be completed with one signal: a lantern that
 * passes the ghost is a try; it turns round, floats back and waits WAIT_DX in
 * front of the ghost, drifting towards the ghost's height (never below the
 * lowest level nor above the highest). The lowest level is out of reach of the
 * resting ghost, so nothing is caught without a signal; one press reaches it.
 *
 * One lantern per signal: a catch uses up the press that lifted the ghost
 * (`armed`), and the next lantern floats in only once a new press comes or the
 * ghost has landed. While a lantern is out, a flying ghost is always armed.
 *
 * Each update first adds the elapsed time in steps of at most SUBSTEP_MS (the
 * ghost, the flight, the lantern, the catch, the finale), then applies the
 * events in order, then makes a waiting chime due and starts the finale. Sound
 * cues are set only in a state with no open press, so the game's own sound
 * never cuts a hold.
 *
 * _Requirements: ghost-glide 1.1-1.6, 2.1-2.6, 3.1-3.5, 4.1, 4.2, 5.1, 5.2, 6.1, 6.2_
 */
import { revealAt, revealWords } from '../../skeleton/src/index';
import type { GameLogic, GameSettings, PhraseNote, SignalEvent, StepReveal } from '../../skeleton/src/index';

export const MIN_TARGET = 1;
export const MAX_TARGET = 100;

// ---------------------------------------------------------------------------
// Geometry, in art px of the 320 x 240 TV
// ---------------------------------------------------------------------------

/** The ghost's centre column on the screen: it stays there while the world flies by. */
export const GHOST_SCREEN_X = 88;
/** The ghost's body as a disc round its centre (the 32-px HD ghost's body). */
export const GHOST_RADIUS = 14;
/** The highest the ghost's centre flies above its rest on the lawn: it stays under the progress display. */
export const CEILING_PX = 120;
/** The lantern heights (centre, px above the ghost's rest): low, middle, high. */
export const LANTERN_LEVELS: readonly number[] = Object.freeze([50, 78, 106]);
export const LOW_LEVEL = 50;
export const HIGH_LEVEL = 106;
/** The calm wave of heights, lantern by lantern: low, middle, high, middle, then again. */
export const LEVEL_PATTERN: readonly number[] = Object.freeze([0, 1, 2, 1]);
/** The glow radius (the catch window) at the narrowest and the widest Timing window. */
export const MIN_GLOW_PX = 20;
export const MAX_GLOW_PX = 30;
export const MIN_WINDOW_PCT = 20;
export const MAX_WINDOW_PCT = 100;
export const DEFAULT_WINDOW_PCT = 60;
/** A new lantern starts with its centre this far ahead of the ghost: just past the right edge, glow and all. */
export const SPAWN_DX = 264;
/** A lantern that turned back waits with its centre this far in front of the ghost. */
export const WAIT_DX = 12;

// ---------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------

/** The flight at 100 % game speed, px/s; the therapist's speed (40-160 %) scales it. */
export const BASE_FLIGHT_PX_S = 44;
export const MIN_SPEED_PCT = 40;
export const MAX_SPEED_PCT = 160;
export const DEFAULT_SPEED_PCT = 100;
/** The rise speed range, px/s: the highest lantern's height over the hold threshold, clamped. */
export const MIN_RISE_PX_S = 20;
export const MAX_RISE_PX_S = 40;
/** How fast the ghost sinks when nothing lifts it, px/s. */
export const FALL_PX_S = 28;
/** The time constant of the ghost's speed easing towards its target speed. */
export const EASE_MS = 180;
/** Every press lifts the ghost at least this far above where the press found it. */
export const MIN_LIFT_PX = 24;
/** A lantern that passed the ghost floats back this fast (relative to the ghost), px/s. */
export const RETURN_PX_S = 40;
/** A returning or waiting lantern drifts towards the ghost's height this fast, px/s. */
export const DRIFT_PX_S = 16;
/** Time advances in steps of at most this long, so nothing moves more than a px or two per step. */
export const SUBSTEP_MS = 20;
/** The finale: the flight slows to a stop in FINALE_GLIDE_MS; the summary may show after CELEBRATION_MS. */
export const FINALE_GLIDE_MS = 1500;
export const CELEBRATION_MS = 3000;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

/** A lantern floats in (`approach`), turns back after passing the ghost (`return`), then waits in front of it. */
export type LanternPhase = 'approach' | 'return' | 'wait';

export interface Lantern {
  /** Which lantern of the run, 1-based: its letter or number. */
  readonly index: number;
  /** Its centre's distance ahead of the ghost's centre, px (negative: behind). */
  readonly dx: number;
  /** Its centre's height above the ghost's rest, px. */
  readonly height: number;
  readonly phase: LanternPhase;
}

/** Where a lantern was caught (for the scene's star puff and the trail). */
export interface CatchSpot {
  readonly index: number;
  readonly dx: number;
  readonly height: number;
}

export interface GhostGlideState {
  readonly target: number;
  /** Caught lanterns, 0..target. The repetition count. */
  readonly caught: number;
  /** The glow radius (the catch window) from the Timing window, fixed at create. */
  readonly glowPx: number;
  /** The rise speed from the hold threshold, fixed at create. */
  readonly risePxS: number;
  /** The flight speed from the game speed, fixed at create. */
  readonly flightPxS: number;
  /** The ghost's centre above its rest on the lawn, 0..CEILING_PX. */
  readonly height: number;
  /** The ghost's vertical speed, px/s, up positive. */
  readonly velocity: number;
  /** A press is open: from a received `press` to the next `release`. */
  readonly pressOpen: boolean;
  /** The least lift of the last press: the ghost rises at least to here; null once reached. */
  readonly liftTo: number | null;
  /** A press has come since the last catch: only an armed ghost catches. */
  readonly armed: boolean;
  /** The lantern now, or null between lanterns and after the last. */
  readonly lantern: Lantern | null;
  /** How far the ghost has flown, px (only grows): the scene scrolls the world by it. */
  readonly flownPx: number;
  /** Lanterns that passed the ghost in the whole run (only grows): the tries. */
  readonly missTotal: number;
  readonly lastCatch: CatchSpot | null;
  readonly finaleStarted: boolean;
  /** Game time since the finale started (stops once ready). */
  readonly celebrationMs: number;
  readonly readyForSummary: boolean;
  /** The lantern whose chime is due in this update (set for that single update). */
  readonly chimeDue: number | null;
  /** A caught lantern whose chime waits for the press to end. */
  readonly pendingChime: number | null;
  /** The finale started in this update (set for that single update). */
  readonly jingleDue: boolean;
  /** Fixed at create for the whole run. */
  readonly reveal: StepReveal;
  readonly promptLetters: boolean;
  readonly language: 'en' | 'pl';
}

// ---------------------------------------------------------------------------
// Settings mapping
// ---------------------------------------------------------------------------

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampTarget(value: number): number {
  if (!Number.isFinite(value)) return MIN_TARGET;
  return clamp(Math.round(value), MIN_TARGET, MAX_TARGET);
}

function safeElapsed(elapsedMs: number): number {
  return Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
}

/** The glow radius for a Timing window (percent): MIN_GLOW_PX at 20 %, MAX_GLOW_PX at 100 %, a whole px. */
export function glowPxForWindow(timingWindowPct: number | undefined): number {
  const pct = timingWindowPct === undefined || Number.isNaN(timingWindowPct) ? DEFAULT_WINDOW_PCT : timingWindowPct;
  const u = (clamp(pct, MIN_WINDOW_PCT, MAX_WINDOW_PCT) - MIN_WINDOW_PCT) / (MAX_WINDOW_PCT - MIN_WINDOW_PCT);
  return Math.round(MIN_GLOW_PX + (MAX_GLOW_PX - MIN_GLOW_PX) * u);
}

/** The rise speed for a hold threshold: the highest lantern's height over the threshold, MIN..MAX_RISE_PX_S. */
export function risePxSForThreshold(holdThresholdMs: number): number {
  const ms = Number.isFinite(holdThresholdMs) && holdThresholdMs > 0 ? holdThresholdMs : 300;
  return clamp((HIGH_LEVEL * 1000) / ms, MIN_RISE_PX_S, MAX_RISE_PX_S);
}

/** The flight speed for a game speed (percent, 40-160; missing means 100). */
export function flightPxSForSpeed(speedPct: number | undefined): number {
  const pct = speedPct === undefined || !Number.isFinite(speedPct) ? DEFAULT_SPEED_PCT : speedPct;
  return (BASE_FLIGHT_PX_S * clamp(pct, MIN_SPEED_PCT, MAX_SPEED_PCT)) / 100;
}

/** The height of lantern `index` (1-based): low, middle, high, middle, then again. */
export function lanternLevel(index: number): number {
  const i = Number.isSafeInteger(index) && index >= 1 ? index - 1 : 0;
  return LANTERN_LEVELS[LEVEL_PATTERN[i % LEVEL_PATTERN.length]!]!;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** True when the glow of a lantern at (dx, height) touches the body of a ghost at `ghostHeight`. */
export function touches(ghostHeight: number, lantern: Pick<Lantern, 'dx' | 'height'>, glowPx: number): boolean {
  const reach = glowPx + GHOST_RADIUS;
  const dy = lantern.height - ghostHeight;
  return lantern.dx * lantern.dx + dy * dy <= reach * reach;
}

/**
 * True while the lantern is over the ghost's column (a ghost at the lantern's
 * height would catch it now) or has turned back to wait for it. The scene
 * brightens the glow then (the "now!" cue): it switches on once as the lantern
 * reaches the ghost's column and stays on until the lantern is caught, so it
 * never flickers as a lantern passes and turns back.
 */
export function inReach(state: Pick<GhostGlideState, 'lantern' | 'glowPx'>): boolean {
  const lantern = state.lantern;
  if (lantern === null) return false;
  return lantern.phase !== 'approach' || Math.abs(lantern.dx) <= state.glowPx + GHOST_RADIUS;
}

/** True while the ghost rests on the lawn with nothing lifting it. */
export function isGrounded(state: Pick<GhostGlideState, 'height' | 'pressOpen' | 'liftTo'>): boolean {
  return state.height <= 0 && !state.pressOpen && state.liftTo === null;
}

/** True while something lifts the ghost: an open press, or the least lift of the last press. */
export function isLifting(state: Pick<GhostGlideState, 'pressOpen' | 'liftTo'>): boolean {
  return state.pressOpen || state.liftTo !== null;
}

/**
 * The label on lantern `index`: with the voice prompt its letter to say (its animal to name when the
 * reveal is animals), else the step reveal ('' shows a face).
 */
export function lanternLabel(state: Pick<GhostGlideState, 'reveal' | 'promptLetters' | 'language'>, index: number): string {
  const kind = state.promptLetters ? (state.reveal === 'animals' ? 'animals' : 'letters') : state.reveal;
  return revealAt(kind, state.language, index);
}

function spawn(index: number): Lantern {
  return { index, dx: SPAWN_DX, height: lanternLevel(index), phase: 'approach' };
}

// ---------------------------------------------------------------------------
// The step
// ---------------------------------------------------------------------------

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** One step of at most SUBSTEP_MS: the ghost, the flight, the lantern and a catch, the finale clock. */
function tick(s: Mutable<GhostGlideState>, stepMs: number): void {
  const sec = stepMs / 1000;
  const complete = s.caught >= s.target;

  // The ghost: ease towards the rise or the fall speed, move, stay between the lawn and the ceiling.
  if (s.liftTo !== null && s.height >= s.liftTo) s.liftTo = null;
  const lifting = s.pressOpen || s.liftTo !== null;
  if (!lifting && s.height <= 0) {
    s.height = 0;
    s.velocity = 0;
  } else {
    const goal = lifting ? s.risePxS : -FALL_PX_S;
    s.velocity += (goal - s.velocity) * (1 - Math.exp(-stepMs / EASE_MS));
    s.height += s.velocity * sec;
    if (s.height >= CEILING_PX) {
      s.height = CEILING_PX;
      s.velocity = Math.min(0, s.velocity);
      s.liftTo = null;
    }
    if (s.height <= 0) {
      s.height = 0;
      s.velocity = Math.max(0, s.velocity);
    }
    if (s.liftTo !== null && s.height >= s.liftTo) s.liftTo = null;
  }

  // The flight: on and on; in the finale it slows to a stop.
  const slow = s.finaleStarted ? Math.max(0, 1 - s.celebrationMs / FINALE_GLIDE_MS) : 1;
  const flight = s.flightPxS * slow;
  s.flownPx += flight * sec;

  // The lantern.
  if (!complete) {
    if (s.lantern === null && (s.armed || isGrounded(s))) s.lantern = spawn(s.caught + 1);
    const lantern = s.lantern;
    if (lantern !== null) {
      let { dx, height, phase } = lantern;
      if (phase === 'approach') {
        dx -= flight * sec;
        if (dx < -(s.glowPx + GHOST_RADIUS)) {
          // Passed the ghost: a try, never a penalty. It turns round and comes back to wait.
          phase = 'return';
          s.missTotal += 1;
        }
      } else if (phase === 'return') {
        dx = Math.min(WAIT_DX, dx + RETURN_PX_S * sec);
        if (dx >= WAIT_DX) phase = 'wait';
      }
      if (phase !== 'approach') {
        // Drift towards the ghost, between the lowest and the highest level.
        const goal = clamp(s.height, LOW_LEVEL, HIGH_LEVEL);
        const most = DRIFT_PX_S * sec;
        height += clamp(goal - height, -most, most);
      }
      if (s.armed && touches(s.height, { dx, height }, s.glowPx)) {
        s.caught += 1;
        s.armed = false;
        s.lantern = null;
        s.lastCatch = { index: lantern.index, dx, height };
        // The last lantern gets the jingle, not a chime.
        s.pendingChime = s.caught < s.target ? s.caught : null;
      } else {
        s.lantern = { index: lantern.index, dx, height, phase };
      }
    }
  }

  // The finale clock.
  if (s.finaleStarted && !s.readyForSummary) {
    s.celebrationMs += stepMs;
    if (s.celebrationMs >= CELEBRATION_MS) s.readyForSummary = true;
  }
}

export function createGhostGlide(settings: GameSettings): GhostGlideState {
  const reveal: StepReveal =
    settings.stepReveal === 'numbers' || settings.stepReveal === 'letters' || settings.stepReveal === 'animals'
      ? settings.stepReveal
      : 'none';
  return {
    target: clampTarget(settings.repetitionTarget),
    caught: 0,
    glowPx: glowPxForWindow(settings.timingWindow),
    risePxS: risePxSForThreshold(settings.holdThresholdMs),
    flightPxS: flightPxSForSpeed(settings.speed),
    height: 0,
    velocity: 0,
    pressOpen: false,
    liftTo: null,
    armed: false,
    lantern: spawn(1),
    flownPx: 0,
    missTotal: 0,
    lastCatch: null,
    finaleStarted: false,
    celebrationMs: 0,
    readyForSummary: false,
    chimeDue: null,
    pendingChime: null,
    jingleDue: false,
    reveal,
    promptLetters: settings.promptLetters === true,
    language: settings.language === 'pl' ? 'pl' : 'en',
  };
}

export const logic: GameLogic<GhostGlideState> = {
  create: createGhostGlide,

  update(state: GhostGlideState, events: readonly SignalEvent[], elapsedMs: number): GhostGlideState {
    const s: Mutable<GhostGlideState> = { ...state, chimeDue: null, jingleDue: false };

    // 1. Time, in small steps.
    let left = safeElapsed(elapsedMs);
    while (left > 0) {
      const step = Math.min(SUBSTEP_MS, left);
      left -= step;
      tick(s, step);
    }

    // 2. Events in order.
    for (const event of events) {
      if (event.type === 'press') {
        s.pressOpen = true;
        if (s.caught >= s.target) {
          // A press during the finale ends it at once; it lifts and counts nothing.
          if (!s.readyForSummary) s.readyForSummary = true;
          continue;
        }
        s.armed = true;
        s.liftTo = Math.min(CEILING_PX, s.height + MIN_LIFT_PX);
      } else if (event.type === 'release') {
        s.pressOpen = false;
      }
      // A hold changes nothing: the ghost already rises while the press is open.
    }

    // 3. A waiting chime becomes due in the first state with no open press.
    if (s.pendingChime !== null && !s.pressOpen) {
      s.chimeDue = s.pendingChime;
      s.pendingChime = null;
    }

    // 4. The finale waits for the last catch and the release.
    if (!s.finaleStarted && !s.readyForSummary && s.caught >= s.target && !s.pressOpen) {
      s.finaleStarted = true;
      s.celebrationMs = 0;
      s.jingleDue = true;
    }

    return s;
  },

  progress(state: GhostGlideState): number {
    if (!(state.target > 0)) return 0;
    return clamp(state.caught / state.target, 0, 1);
  },

  isComplete(state: GhostGlideState): boolean {
    return state.caught >= state.target;
  },

  isReadyForSummary(state: GhostGlideState): boolean {
    return state.readyForSummary;
  },

  /** The summary counts the caught lanterns: a lantern that passed is a try, not a repetition. */
  repetitions(state: GhostGlideState): number {
    return state.caught;
  },

  /** The letter on the lantern coming now (with the voice), or its animal's name, for the read-aloud key. */
  sayPrompt(state: GhostGlideState): string {
    return state.promptLetters && state.lantern !== null ? revealWords(lanternLabel(state, state.lantern.index), state.language) : '';
  },
};

// ---------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------

export interface SoundCues {
  /** The caught lantern whose chime to play (1-based), or null. */
  readonly chime: number | null;
  readonly jingle: boolean;
}

const NO_CUES: SoundCues = Object.freeze({ chime: null, jingle: false });

/**
 * The sounds of one update, from the state before it and the state it
 * returned. Never a cue while a press is open (a sound would open the
 * microphone's mute window and cut the hold), and nothing when no update
 * happened between them. A try and a landing play nothing.
 */
export function soundCues(prev: GhostGlideState, next: GhostGlideState): SoundCues {
  if (prev === next || next.pressOpen) return NO_CUES;
  if (next.chimeDue === null && !next.jingleDue) return NO_CUES;
  return { chime: next.chimeDue, jingle: next.jingleDue };
}

/** Total length of a catch chime. */
export const CATCH_CHIME_MS = 260;

/** The catch chime: a soft sine and a triangle a fourth above, rising with the count, 260 ms. */
export function catchChime(count: number): readonly PhraseNote[] {
  const i = Number.isFinite(count) ? Math.trunc(count) : 0;
  const f = 440 + 40 * (((i % 8) + 8) % 8);
  return Object.freeze([
    { frequency: f, startMs: 0, durationMs: 110, type: 'sine' },
    { frequency: f * (4 / 3), startMs: 110, durationMs: CATCH_CHIME_MS - 110, type: 'triangle' },
  ] satisfies PhraseNote[]);
}

/**
 * The finale jingle: an original floating phrase of 8 notes, 2,300 ms (a slow
 * climb up the G major chord, a turn at the top, and a soft landing on G).
 */
export const GHOST_GLIDE_JINGLE: readonly PhraseNote[] = Object.freeze([
  { frequency: 392, startMs: 0, durationMs: 200, type: 'triangle' }, // G4
  { frequency: 493.88, startMs: 200, durationMs: 200, type: 'triangle' }, // B4
  { frequency: 587.33, startMs: 400, durationMs: 200, type: 'triangle' }, // D5
  { frequency: 783.99, startMs: 600, durationMs: 360, type: 'triangle' }, // G5
  { frequency: 739.99, startMs: 960, durationMs: 200, type: 'triangle' }, // F#5
  { frequency: 659.25, startMs: 1160, durationMs: 200, type: 'triangle' }, // E5
  { frequency: 587.33, startMs: 1360, durationMs: 240, type: 'triangle' }, // D5
  { frequency: 783.99, startMs: 1600, durationMs: 700, type: 'sine' }, // G5
] satisfies PhraseNote[]);

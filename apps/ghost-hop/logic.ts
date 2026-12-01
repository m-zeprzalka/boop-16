/**
 * GHOST HOP game logic. Pure: no Phaser, no DOM, no clock.
 *
 * The ghost starts on the Start_Stump (position 0). Every accepted press hops
 * it to the next Step_Pumpkin, up to the Step_Count. The press that reaches
 * the last Step_Pumpkin completes the run and starts the celebration; the
 * celebration ends (ready for the summary) after CELEBRATION_MS of game time
 * or at the next press. Release and hold change nothing. There is no fail
 * state, no penalty and no timer that ends a run early.
 *
 * Each update first adds the elapsed time to the clocks, then applies the
 * events, so a press leaves its clocks at 0 in the returned state.
 *
 * _Requirements: 1.6, 2.1, 2.2, 3.1, 3.2, 3.9, 4.1, 5.1-5.4, 7.6, 9.1-9.3,
 * 10.7-10.9, 11.1, 11.2, 15.4, 15.5, 15.9, 16.11, 20.3, 21.1-21.3, 22.1_
 */
import { HOP_MS, hopPath } from '../../skeleton/src/index';
import type { GameLogic, GameSettings, PhraseNote, SignalEvent, StepReveal } from '../../skeleton/src/index';

/** The Hop duration and the eased hop path live with the row geometry; re-exported here. */
export { HOP_MS, hopPath };

/** Idle time without a moving press before the ghost waves, and the wave period. */
export const IDLE_WAIT_MS = 10_000;
/** Length of one idle wave. */
export const WAVE_MS = 2_000;
/** Celebration length, from the final press to ready for the summary. */
export const CELEBRATION_MS = 3_000;
/** Longest scroll of the view to a new target offset. */
export const SCROLL_MS = 600;
/** Longest star puff after a landing. */
export const STAR_PUFF_MS = 600;
/** Longest happy loop of the celebration. */
export const HAPPY_LOOP_MS = 1_200;

/** Step_Count range. */
export const MIN_STEPS = 1;
export const MAX_STEPS = 100;

export interface GhostHopState {
  /** Step_Count, 1..100. */
  readonly steps: number;
  /** 0 is the Start_Stump, 1..steps are the Step_Pumpkins. */
  readonly position: number;
  /** Game time since the last press that moved the ghost. */
  readonly hopClockMs: number;
  /** Game time since the last press that moved the ghost, or since create. */
  readonly idleMs: number;
  /** True while the idle wave plays (Req 5.3, 5.4). */
  readonly idleWaveActive: boolean;
  /** position === steps. */
  readonly complete: boolean;
  /** Game time since the completing press (0 before; stops once ready). */
  readonly celebrationMs: number;
  readonly readyForSummary: boolean;
  /** Fixed at create for the whole run (Req 7.6). */
  readonly reveal: StepReveal;
  /** Fixed at create for the whole run (Req 7.6). */
  readonly language: 'en' | 'pl';
}

function clampSteps(value: number): number {
  if (!Number.isFinite(value)) return MIN_STEPS;
  return Math.min(MAX_STEPS, Math.max(MIN_STEPS, Math.round(value)));
}

/** Non-finite or non-positive elapsed time counts as 0, so clocks never run backwards. */
function safeElapsed(elapsedMs: number): number {
  return Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
}

/** The idle wave: after each full IDLE_WAIT_MS without a moving press, for WAVE_MS; never once complete. */
export function idleWaveAt(idleMs: number, position: number, steps: number): boolean {
  if (position >= steps || idleMs < IDLE_WAIT_MS) return false;
  return (idleMs - IDLE_WAIT_MS) % IDLE_WAIT_MS < WAVE_MS;
}

export const logic: GameLogic<GhostHopState> = {
  create(settings: GameSettings): GhostHopState {
    const reveal: StepReveal =
      settings.stepReveal === 'numbers' || settings.stepReveal === 'letters' || settings.stepReveal === 'animals'
      ? settings.stepReveal
      : 'none';
    return {
      steps: clampSteps(settings.repetitionTarget),
      position: 0,
      hopClockMs: 0,
      idleMs: 0,
      idleWaveActive: false,
      complete: false,
      celebrationMs: 0,
      readyForSummary: false,
      reveal,
      language: settings.language === 'pl' ? 'pl' : 'en',
    };
  },

  update(state: GhostHopState, events: readonly SignalEvent[], elapsedMs: number): GhostHopState {
    const dt = safeElapsed(elapsedMs);
    let position = state.position;
    let hopClockMs = state.hopClockMs + dt;
    let idleMs = state.idleMs + dt;
    let complete = state.complete;
    let celebrationMs = state.celebrationMs;
    let readyForSummary = state.readyForSummary;

    // The celebration runs on game time until ready.
    if (complete && !readyForSummary) {
      celebrationMs += dt;
      if (celebrationMs >= CELEBRATION_MS) readyForSummary = true;
    }

    // Only presses matter; release and hold are left out.
    for (const event of events) {
      if (event.type !== 'press') continue;
      if (position < state.steps) {
        position += 1;
        hopClockMs = 0;
        idleMs = 0;
        if (position === state.steps) {
          complete = true;
          celebrationMs = 0;
        }
      } else if (!readyForSummary) {
        // A press during the celebration ends it; the ghost does not move.
        readyForSummary = true;
      }
    }

    return {
      steps: state.steps,
      position,
      hopClockMs,
      idleMs,
      idleWaveActive: idleWaveAt(idleMs, position, state.steps),
      complete,
      celebrationMs,
      readyForSummary,
      reveal: state.reveal,
      language: state.language,
    };
  },

  progress(state: GhostHopState): number {
    if (!(state.steps > 0)) return 0;
    return Math.min(1, Math.max(0, state.position / state.steps));
  },

  isComplete(state: GhostHopState): boolean {
    return state.complete;
  },

  isReadyForSummary(state: GhostHopState): boolean {
    return state.readyForSummary;
  },
};

// ---------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------

export interface SoundCues {
  /** One boing: the update moved the ghost. */
  readonly boing: boolean;
  /** The jingle: the celebration clock first reached HOP_MS (the final hop has landed). */
  readonly jingle: boolean;
}

/** The sounds to play for one update, from the state before it and the state it returned. */
export function soundCues(prev: GhostHopState, next: GhostHopState): SoundCues {
  return {
    boing: next.position > prev.position,
    jingle: next.complete && prev.celebrationMs < HOP_MS && next.celebrationMs >= HOP_MS,
  };
}

/** One boing for the shared beep player (a BeepOptions with a pitch glide). */
export interface BoingTone {
  readonly frequency: number;
  readonly endFrequency: number;
  readonly durationMs: number;
  readonly type: 'triangle';
}

/** Boing length. */
export const BOING_MS = 130;

/**
 * The boing for a hop to `position`: a soft triangle tone of BOING_MS that
 * starts at 440 + 40 * (position mod 8) Hz and glides up a fifth.
 */
export function boingTone(position: number): BoingTone {
  const p = Number.isFinite(position) ? Math.trunc(position) : 0;
  const frequency = 440 + 40 * (((p % 8) + 8) % 8);
  return { frequency, endFrequency: Math.round(frequency * 1.5), durationMs: BOING_MS, type: 'triangle' };
}

/**
 * The end-of-run jingle: an original music-box phrase of 8 sine notes,
 * 2,020 ms in total (a rising C-major arpeggio that turns and settles home),
 * in the middle register (C5 to G5; it was an octave higher, too bright).
 */
export const GHOST_HOP_JINGLE: readonly PhraseNote[] = Object.freeze([
  { frequency: 523.25, startMs: 0, durationMs: 180, type: 'sine' }, // C5
  { frequency: 659.26, startMs: 180, durationMs: 180, type: 'sine' }, // E5
  { frequency: 783.99, startMs: 360, durationMs: 180, type: 'sine' }, // G5
  { frequency: 659.26, startMs: 540, durationMs: 180, type: 'sine' }, // E5
  { frequency: 698.46, startMs: 720, durationMs: 180, type: 'sine' }, // F5
  { frequency: 587.33, startMs: 900, durationMs: 180, type: 'sine' }, // D5
  { frequency: 493.88, startMs: 1080, durationMs: 240, type: 'sine' }, // B4
  { frequency: 523.25, startMs: 1320, durationMs: 700, type: 'sine' }, // C5
] satisfies PhraseNote[]);

/**
 * CANDLE KEEPER game logic. Pure: no Phaser, no DOM, no clock.
 *
 * The ghost starts at the Start_Stop (Stop 0); Lanterns 1..Lantern_Count stand
 * at Stops 1..N. A `press` opens a press: the Hold_Clock runs and the
 * Glow_Ring fills toward the Hold_Threshold. A `hold` event (and only a hold)
 * lights the next Lantern, starts the Float to it and a Spent_Hold: the ring
 * shows full for FLOAT_MS, then empty until the next press. A `release`
 * before the hold starts a Rest: the ring waits RING_REST_MS, then drains a
 * full ring in RING_DRAIN_MS; the lit Lanterns stay lit. When the last Lantern
 * is lit, the Finale (house windows, jingle) waits for the final Float and the
 * release, then runs CELEBRATION_MS until ready for the summary; a press
 * during the celebration makes it ready at once. There is no fail state, no
 * penalty, no run-ending timer and no Wind value.
 *
 * Each update, as in GHOST HOP, first adds the elapsed time to the clocks,
 * then applies the events in order (they happen at the end of the elapsed
 * time, so a press leaves its Hold_Clock at 0), then emits a pending chime and
 * starts the Finale. Sound cues are set only in a state with no open press,
 * so the game's own sound never cuts a hold.
 *
 * _Requirements: 1.1, 1.4, 1.6, 2.1, 2.2, 2.3, 3.1-3.4, 3.8, 4.1-4.4, 4.11,
 * 5.1-5.7, 6.2, 6.3, 8.1, 8.7, 9.1-9.5, 9.9, 10.1, 10.2, 11.5, 12.3,
 * 13.2-13.7, 20.4, 21.1-21.3_
 */
import { CELEBRATION_MS, FLOAT_MS, RING_DRAIN_MS, RING_REST_MS } from '../../skeleton/src/index';
import type { GameLogic, GameSettings, PhraseNote, SignalEvent, StepReveal } from '../../skeleton/src/index';

/** The timing constants live with the path geometry in the shared art module; re-exported here. */
export { CELEBRATION_MS, FLOAT_MS, RING_DRAIN_MS, RING_REST_MS };

/** Lantern_Count range. */
export const MIN_LANTERNS = 1;
export const MAX_LANTERNS = 100;
/** Hold_Threshold range in ms (the therapist filter range). */
export const MIN_HOLD_THRESHOLD_MS = 300;
export const MAX_HOLD_THRESHOLD_MS = 5000;

/** The Open_Press: from a received `press` to the next received `release`. */
export interface OpenPress {
  /** Game time since the press that opened it. */
  readonly holdClockMs: number;
  /** Ring_Fill at that press, or 0 when it came during a Spent_Hold. */
  readonly ringStart: number;
}

export interface CandleKeeperState {
  /** Lantern_Count, 1..100, fixed at create. */
  readonly lanternCount: number;
  /** Hold_Threshold, 300..5000 ms, fixed at create. */
  readonly holdThresholdMs: number;
  /** Lit_Count, 0..lanternCount: Lanterns lit by holds. The ghost's Stop. */
  readonly litCount: number;
  /** The Open_Press, or null when no press is open. */
  readonly openPress: OpenPress | null;
  /** From a lantern-lighting hold until the next press while not complete (or the run end). */
  readonly spentHold: boolean;
  /** Game time since the last lantern-lighting hold, capped at FLOAT_MS (FLOAT_MS when idle). */
  readonly floatClockMs: number;
  /** Game time since the release that began the current Rest (0 when not resting). */
  readonly restClockMs: number;
  /** A Rest runs: an early release with no hold, until the next press. */
  readonly resting: boolean;
  /** The Ring_Fill of the Rest: its value at the release, drained after RING_REST_MS. */
  readonly restRing: number;
  readonly finaleStarted: boolean;
  /** Game time since the Finale started (stops once ready). */
  readonly celebrationMs: number;
  readonly readyForSummary: boolean;
  /** The Lantern whose chime is due in this update (set for that single update). */
  readonly chimeDueIndex: number | null;
  /** The Finale started in this update (set for that single update). */
  readonly jingleDue: boolean;
  /** A lit Lantern other than the last whose chime waits for the release. */
  readonly pendingChimeIndex: number | null;
  /** Fixed at create for the whole run. */
  readonly reveal: StepReveal;
  /** Fixed at create for the whole run. */
  readonly language: 'en' | 'pl';
}

export type CandlePose = 'resting' | 'lifted' | 'floating' | 'celebrating';

function clampLanterns(value: number): number {
  if (!Number.isFinite(value)) return MIN_LANTERNS;
  return Math.min(MAX_LANTERNS, Math.max(MIN_LANTERNS, Math.round(value)));
}

function clampHoldThreshold(value: number): number {
  if (Number.isNaN(value)) return MIN_HOLD_THRESHOLD_MS;
  return Math.min(MAX_HOLD_THRESHOLD_MS, Math.max(MIN_HOLD_THRESHOLD_MS, value));
}

/** Non-finite or non-positive elapsed time counts as 0, so clocks never run backwards. */
function safeElapsed(elapsedMs: number): number {
  return Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
}

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** The state fields the Ring_Fill is read from. */
type RingFields = Pick<
  CandleKeeperState,
  'holdThresholdMs' | 'openPress' | 'spentHold' | 'floatClockMs' | 'resting' | 'restRing'
>;

function ringOf(s: RingFields): number {
  if (s.spentHold) return s.floatClockMs < FLOAT_MS ? 1 : 0;
  if (s.openPress !== null) {
    const start = clamp01(s.openPress.ringStart);
    return clamp01(start + (1 - start) * Math.min(1, s.openPress.holdClockMs / s.holdThresholdMs));
  }
  if (s.resting) return clamp01(s.restRing);
  return 0;
}

/**
 * Ring_Fill, 0..1: during an open press outside a Spent_Hold
 * `ringStart + (1 - ringStart) * min(1, holdClock / threshold)`; during a
 * Spent_Hold 1 while the Float runs and 0 after it; during a Rest the rest
 * value (held RING_REST_MS, then drained); otherwise 0.
 */
export function ringFill(state: CandleKeeperState): number {
  return ringOf(state);
}

/** Flame_Size: 1 + floor(3 * Ring_Fill), clamped to 1..4. Never 0: the flame never goes out. */
export function flameSize(state: CandleKeeperState): number {
  return Math.min(4, Math.max(1, 1 + Math.floor(3 * ringFill(state))));
}

/** Candle_Pose: celebrating in the Finale, else floating during a Float, else lifted while holding, else resting. */
export function candlePose(state: CandleKeeperState): CandlePose {
  if (state.finaleStarted) return 'celebrating';
  if (state.floatClockMs < FLOAT_MS) return 'floating';
  if (state.openPress !== null && !state.spentHold) return 'lifted';
  return 'resting';
}

export const logic: GameLogic<CandleKeeperState> = {
  create(settings: GameSettings): CandleKeeperState {
    const reveal: StepReveal =
      settings.stepReveal === 'numbers' || settings.stepReveal === 'letters' || settings.stepReveal === 'animals'
      ? settings.stepReveal
      : 'none';
    return {
      lanternCount: clampLanterns(settings.repetitionTarget),
      holdThresholdMs: clampHoldThreshold(settings.holdThresholdMs),
      litCount: 0,
      openPress: null,
      spentHold: false,
      floatClockMs: FLOAT_MS,
      restClockMs: 0,
      resting: false,
      restRing: 0,
      finaleStarted: false,
      celebrationMs: 0,
      readyForSummary: false,
      chimeDueIndex: null,
      jingleDue: false,
      pendingChimeIndex: null,
      reveal,
      language: settings.language === 'pl' ? 'pl' : 'en',
    };
  },

  update(state: CandleKeeperState, events: readonly SignalEvent[], elapsedMs: number): CandleKeeperState {
    const dt = safeElapsed(elapsedMs);
    const count = state.lanternCount;

    // 1. Advance the clocks.
    let openPress: OpenPress | null =
      state.openPress === null
        ? null
        : { holdClockMs: state.openPress.holdClockMs + dt, ringStart: state.openPress.ringStart };
    const floatBefore = state.floatClockMs;
    let floatClockMs = Math.min(FLOAT_MS, floatBefore + dt);
    let resting = state.resting;
    let restClockMs = state.restClockMs;
    let restRing = state.restRing;
    if (resting) {
      // The ring waits RING_REST_MS, then drains only by the time past it.
      const before = restClockMs;
      restClockMs = before + dt;
      const drainMs = Math.max(0, restClockMs - RING_REST_MS) - Math.max(0, before - RING_REST_MS);
      restRing = Math.max(0, restRing - drainMs / RING_DRAIN_MS);
    }
    let litCount = state.litCount;
    let spentHold = state.spentHold;
    let finaleStarted = state.finaleStarted;
    let celebrationMs = state.celebrationMs;
    let readyForSummary = state.readyForSummary;
    let pendingChimeIndex = state.pendingChimeIndex;

    // 2. The per-update cue fields start clear.
    let chimeDueIndex: number | null = null;
    let jingleDue = false;
    // Set when the final Float ends inside this update with no press open: the time after it.
    let finaleOverflowMs: number | null = null;

    if (finaleStarted) {
      if (!readyForSummary) {
        celebrationMs += dt;
        if (celebrationMs >= CELEBRATION_MS) readyForSummary = true;
      }
    } else if (
      !readyForSummary &&
      litCount >= count &&
      state.openPress === null &&
      floatBefore < FLOAT_MS &&
      floatBefore + dt >= FLOAT_MS
    ) {
      // The final Float ends inside this update with no press open. Unless a press in this update
      // ends the run first, the Finale (step 5) starts at that moment, so the Celebration_Clock
      // already holds the time after it (ready within FLOAT_MS + CELEBRATION_MS of the last release
      // however the time is split into updates).
      finaleOverflowMs = floatBefore + dt - FLOAT_MS;
    }

    // 3. Apply the events in order.
    for (const event of events) {
      if (event.type === 'press') {
        if (litCount < count) {
          const ringStart = spentHold
            ? 0
            : ringOf({ holdThresholdMs: state.holdThresholdMs, openPress, spentHold, floatClockMs, resting, restRing });
          openPress = { holdClockMs: 0, ringStart };
          spentHold = false;
          resting = false;
          restClockMs = 0;
          restRing = 0;
        } else if (!readyForSummary) {
          // A press during the celebration ends it; it lights nothing.
          readyForSummary = true;
        }
      } else if (event.type === 'hold') {
        if (litCount < count) {
          litCount += 1;
          floatClockMs = 0;
          spentHold = true;
          resting = false;
          restClockMs = 0;
          restRing = 0;
          // The last Lantern gets the jingle, not a chime: drop any chime not yet due.
          pendingChimeIndex = litCount < count ? litCount : null;
        }
      } else if (openPress !== null) {
        // A release: outside a Spent_Hold it starts a Rest at the current ring; inside, it only ends the press.
        if (!spentHold) {
          restRing = ringOf({ holdThresholdMs: state.holdThresholdMs, openPress, spentHold, floatClockMs, resting, restRing });
          resting = true;
          restClockMs = 0;
        }
        openPress = null;
      }
      // A release with no open press changes nothing.
    }

    // 4. A pending chime becomes due in the first state with no open press.
    if (pendingChimeIndex !== null && openPress === null) {
      chimeDueIndex = pendingChimeIndex;
      pendingChimeIndex = null;
    }

    // 5. The Finale waits for the final Float and the release. A press while complete in this
    //    update has already made the run ready, so it starts no Finale and plays no jingle (whose
    //    mute window would end the press the engine has just accepted).
    if (!finaleStarted && !readyForSummary && litCount >= count && floatClockMs >= FLOAT_MS && openPress === null) {
      finaleStarted = true;
      celebrationMs = finaleOverflowMs ?? 0;
      if (celebrationMs >= CELEBRATION_MS) readyForSummary = true;
      jingleDue = true;
    }

    // 6. A fresh object; the input is left unchanged.
    return {
      lanternCount: count,
      holdThresholdMs: state.holdThresholdMs,
      litCount,
      openPress,
      spentHold,
      floatClockMs,
      restClockMs,
      resting,
      restRing,
      finaleStarted,
      celebrationMs,
      readyForSummary,
      chimeDueIndex,
      jingleDue,
      pendingChimeIndex,
      reveal: state.reveal,
      language: state.language,
    };
  },

  progress(state: CandleKeeperState): number {
    if (!(state.lanternCount > 0)) return 0;
    return clamp01(state.litCount / state.lanternCount);
  },

  isComplete(state: CandleKeeperState): boolean {
    return state.litCount >= state.lanternCount;
  },

  isReadyForSummary(state: CandleKeeperState): boolean {
    return state.readyForSummary;
  },

  /** The summary counts the accepted holds: the Lanterns lit. */
  repetitions(state: CandleKeeperState): number {
    return state.litCount;
  },
};

// ---------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------

export interface SoundCues {
  /** The Lantern index whose chime to play, or null. */
  readonly chime: number | null;
  /** Play the jingle: the Finale started in this update. */
  readonly jingle: boolean;
}

const NO_CUES: SoundCues = Object.freeze({ chime: null, jingle: false });

/**
 * The sounds to play for one update, from the state before it and the state it
 * returned. Never a cue while a press is open (a sound would open a mute
 * window and cut the hold), and nothing when no update happened between them.
 */
export function soundCues(prev: CandleKeeperState, next: CandleKeeperState): SoundCues {
  if (prev === next || next.openPress !== null) return NO_CUES;
  return { chime: next.chimeDueIndex, jingle: next.jingleDue };
}

/**
 * Total length of a Lantern_Chime: short, so in sound mode the microphone is
 * ignored for only 310 ms after the release (the chime plus 150 ms), and the
 * child's next sound right after a lantern is heard.
 */
export const LANTERN_CHIME_MS = 160;

/**
 * The chime for Lantern `index`: two quick soft notes in 160 ms, a triangle
 * at 440 + 40 * (index mod 8) Hz and a sine a fifth above.
 */
export function lanternChime(index: number): readonly PhraseNote[] {
  const i = Number.isFinite(index) ? Math.trunc(index) : 0;
  const frequency = 440 + 40 * (((i % 8) + 8) % 8);
  return Object.freeze([
    { frequency, startMs: 0, durationMs: 70, type: 'triangle' },
    { frequency: frequency * 1.5, startMs: 70, durationMs: LANTERN_CHIME_MS - 70, type: 'sine' },
  ] satisfies PhraseNote[]);
}

/**
 * The Finale jingle: an original warm phrase of 8 notes, 2,400 ms in total
 * (a slow rise through F major to the high C, then a gentle walk home to F);
 * the high C is a round sine.
 */
export const CANDLE_KEEPER_JINGLE: readonly PhraseNote[] = Object.freeze([
  { frequency: 523.25, startMs: 0, durationMs: 180, type: 'triangle' }, // C5
  { frequency: 698.46, startMs: 180, durationMs: 180, type: 'triangle' }, // F5
  { frequency: 783.99, startMs: 360, durationMs: 180, type: 'triangle' }, // G5
  { frequency: 880, startMs: 540, durationMs: 320, type: 'triangle' }, // A5
  { frequency: 1046.5, startMs: 860, durationMs: 300, type: 'sine' }, // C6
  { frequency: 880, startMs: 1160, durationMs: 200, type: 'triangle' }, // A5
  { frequency: 783.99, startMs: 1360, durationMs: 240, type: 'triangle' }, // G5
  { frequency: 698.46, startMs: 1600, durationMs: 800, type: 'sine' }, // F5
] satisfies PhraseNote[]);

/**
 * MUSIC BOX game logic. Pure: no Phaser, no DOM, no clock, no audio.
 *
 * An instrument, not a skill game. Every accepted `press` is one repetition:
 * it turns the wind-up key one notch (a Key_Click) at once and plays the next
 * phrase of the run's melody (about two bars; the melody loops when the target
 * is longer). A press while a phrase plays still counts at once, and puts the
 * next phrase in the Phrase_Queue, which holds at most MAX_QUEUED_PHRASES (one)
 * phrase: further presses during the same phrase count but queue no more
 * music, so the box stops soon after the child stops ("I move, so it plays").
 * `release` and `hold` do nothing. There is no losing, no timer and no fail
 * state.
 *
 * When the last repetition has been turned and the playing phrase (and the
 * one queued behind it, if any) has ended, the Finale plays the whole melody
 * once, phrase by phrase, while the dancer turns and sparkles fall; then the
 * run is ready for the summary. A press during the celebration (from
 * completion to ready) makes it ready at once and is not a repetition; the box
 * then finishes the phrase it is playing and starts no other.
 *
 * With the voice the console keeps listening while the box plays (each phrase
 * is reported to the shared beep player's `onSound`, and the console keeps
 * the box's own music from counting), so the child may say the next letter
 * during a phrase: it counts at once, like any press, and its phrase waits
 * behind the playing one (at most one waits). The logic itself never knows
 * the signal source: it treats every accepted press the same way.
 *
 * Each update first adds the elapsed time to the clocks (finishing phrases and
 * starting queued ones), then applies the events in order, then starts the
 * Finale. Sound cues (`clicks`, `phraseDue`) are set for that single update.
 *
 * The melody: the therapist's song (`settings.song`, one of the nine melody
 * ids) when one is set; with 'auto' (or no song) it changes each time the
 * cartridge is inserted: `logic.create` takes the next of the nine melodies
 * in turn (the one piece of module state here).
 * `createMusicBox(settings, melodyIndex)` is the pure form tests use.
 *
 * Letters to say: with `settings.promptLetters` (the console sets it when the
 * signal is the child's voice) the scene shows a big letter card, the letter
 * of repetition `turns + 1` in the alphabet of the run's language
 * (`promptLetter`), lit during the music too; when the plates show animals
 * (`stepReveal: 'animals'`) the card shows an animal to name instead (the cat,
 * then the dog, ...). The counting never depends on it.
 *
 * _Requirements: music-box 1.1-1.5, 2.1-2.8, 3.1-3.5, 4.1-4.6, 5.1-5.3, 6.6, 8.1, 8.2, 12.1, 12.4, 12.5_
 */
import { revealAt, revealWords } from '../../skeleton/src/index';
import type { GameLogic, GameSettings, PhraseNote, SignalEvent } from '../../skeleton/src/index';
import { MELODIES, melodyAt, melodyDurationMs, melodyIndexForSong, phraseDurationMs } from './melodies';

/** Repetition target range. */
export const MIN_TARGET = 1;
export const MAX_TARGET = 100;
/** After the Finale's last phrase the box rings out this long before the summary. */
export const FINALE_TAIL_MS = 600;
/** One notch of the wind-up key: the key frames cycle through this many notches. */
export const KEY_NOTCHES = 4;
/** At most this many phrases wait behind the playing one: quick repetitions count but do not pile up music. */
export const MAX_QUEUED_PHRASES = 1;

export interface MusicBoxState {
  /** Repetition target, 1..100, fixed at create. */
  readonly target: number;
  /** Index into MELODIES, fixed at create. */
  readonly melodyIndex: number;
  /** Accepted presses (Key_Turns), 0..target. The repetition count. */
  readonly turns: number;
  /** Phrases begun in this run (normal play, not the Finale), 0..turns: the next one is phrase `phrasesStarted`. */
  readonly phrasesStarted: number;
  /** Phrases waiting behind the playing one (the Phrase_Queue), 0..MAX_QUEUED_PHRASES. */
  readonly queued: number;
  /** A phrase (normal or Finale) is playing. */
  readonly playing: boolean;
  /** Time since the playing phrase began (0 when none plays). */
  readonly phraseClockMs: number;
  /** The run phrase index of the playing phrase (normal play), or the melody phrase index in the Finale. */
  readonly phraseIndex: number;
  readonly finaleStarted: boolean;
  /** Time since the Finale began (stops once ready). */
  readonly finaleClockMs: number;
  readonly readyForSummary: boolean;
  /** Presses accepted in this update (set for that single update): one Key_Click each. */
  readonly clicks: number;
  /** The phrase that starts in this update (set for that single update), or null. */
  readonly phraseDue: { readonly k: number; readonly finale: boolean } | null;
  readonly language: 'en' | 'pl';
  /** Show the letter to say for each repetition (the voice is the signal), fixed at create. */
  readonly promptLetters: boolean;
  /** With the voice prompt: an animal to name instead of a letter (the plates show animals), fixed at create. */
  readonly promptAnimals: boolean;
}

let melodyTurn = 0;

function clampTarget(value: number): number {
  if (!Number.isFinite(value)) return MIN_TARGET;
  return Math.min(MAX_TARGET, Math.max(MIN_TARGET, Math.round(value)));
}

/** Non-finite or non-positive elapsed time counts as 0, so clocks never run backwards. */
function safeElapsed(elapsedMs: number): number {
  return Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
}

function wrapMelody(index: number): number {
  const n = MELODIES.length;
  const i = Number.isFinite(index) ? Math.trunc(index) : 0;
  return ((i % n) + n) % n;
}

/** A fresh run with the given melody (pure). */
export function createMusicBox(settings: GameSettings, melodyIndex: number): MusicBoxState {
  return {
    target: clampTarget(settings.repetitionTarget),
    melodyIndex: wrapMelody(melodyIndex),
    turns: 0,
    phrasesStarted: 0,
    queued: 0,
    playing: false,
    phraseClockMs: 0,
    phraseIndex: 0,
    finaleStarted: false,
    finaleClockMs: 0,
    readyForSummary: false,
    clicks: 0,
    phraseDue: null,
    language: settings.language === 'pl' ? 'pl' : 'en',
    promptLetters: settings.promptLetters === true,
    promptAnimals: settings.stepReveal === 'animals',
  };
}

/**
 * The letter the child says for the next repetition: the alphabet of the run's
 * language from A, one letter per repetition (wrapping after the last letter);
 * an animal reveal instead with `promptAnimals` (the animals in their order);
 * or '' when the run shows no letters or every repetition is done.
 */
export function promptLetter(
  state: Pick<MusicBoxState, 'promptLetters' | 'language' | 'turns' | 'target'> & Partial<Pick<MusicBoxState, 'promptAnimals'>>,
): string {
  if (!state.promptLetters || state.turns >= state.target) return '';
  return revealAt(state.promptAnimals === true ? 'animals' : 'letters', state.language, state.turns + 1);
}

/** The phrases waiting behind the playing one, 0..MAX_QUEUED_PHRASES. */
export function queuedPhrases(state: MusicBoxState): number {
  return Math.min(MAX_QUEUED_PHRASES, Math.max(0, state.queued));
}

/** True while the dancer turns: a phrase (normal or Finale) is playing. */
export function isDancing(state: MusicBoxState): boolean {
  return state.playing;
}

/** The wind-up key's notch, 0..KEY_NOTCHES - 1: one notch per accepted press. */
export function keyNotch(state: MusicBoxState): number {
  return state.turns % KEY_NOTCHES;
}

export const logic: GameLogic<MusicBoxState> = {
  create(settings: GameSettings): MusicBoxState {
    // The therapist's song when one is set; else the next melody in turn.
    const chosen = melodyIndexForSong(settings.song);
    if (chosen !== null) return createMusicBox(settings, chosen);
    const index = melodyTurn;
    melodyTurn = (melodyTurn + 1) % MELODIES.length;
    return createMusicBox(settings, index);
  },

  update(state: MusicBoxState, events: readonly SignalEvent[], elapsedMs: number): MusicBoxState {
    const melody = melodyAt(state.melodyIndex);
    let dt = safeElapsed(elapsedMs);
    let turns = state.turns;
    let phrasesStarted = state.phrasesStarted;
    let queued = queuedPhrases(state);
    let playing = state.playing;
    let phraseClockMs = state.phraseClockMs;
    let phraseIndex = state.phraseIndex;
    let finaleStarted = state.finaleStarted;
    let finaleClockMs = state.finaleClockMs;
    let readyForSummary = state.readyForSummary;
    let clicks = 0;
    let phraseDue: MusicBoxState['phraseDue'] = null;

    // 1. Advance the clocks: finish phrases, start the queued one (or the Finale's next).
    if (finaleStarted && !readyForSummary) finaleClockMs += dt;
    while (playing && dt > 0) {
      const length = phraseDurationMs(melody, phraseIndex);
      const left = length - phraseClockMs;
      if (dt < left) {
        phraseClockMs += dt;
        dt = 0;
        break;
      }
      dt -= left;
      playing = false;
      phraseClockMs = 0;
      if (finaleStarted) {
        if (phraseIndex + 1 < melody.phrases.length && !readyForSummary) {
          phraseIndex += 1;
          playing = true;
          phraseDue = { k: phraseIndex, finale: true };
        }
      } else if (queued > 0 && !readyForSummary) {
        // Once the run is ready for the summary (a press ended the celebration), the box stops.
        queued -= 1;
        phraseIndex = phrasesStarted;
        phrasesStarted += 1;
        playing = true;
        phraseDue = { k: phraseIndex, finale: false };
      }
    }
    if (finaleStarted && !readyForSummary && finaleClockMs >= melodyDurationMs(melody) + FINALE_TAIL_MS) {
      readyForSummary = true;
    }

    // 2. Apply the events in order (they happen at the end of the elapsed time).
    for (const event of events) {
      if (event.type !== 'press') continue;
      if (turns < state.target) {
        // Every repetition counts at once (key notch, click, note slot); the music follows, at most one phrase behind.
        turns += 1;
        clicks += 1;
        if (!playing) {
          phraseIndex = phrasesStarted;
          phrasesStarted += 1;
          playing = true;
          phraseClockMs = 0;
          phraseDue = { k: phraseIndex, finale: false };
        } else if (queued < MAX_QUEUED_PHRASES) {
          queued += 1;
        }
      } else if (!readyForSummary) {
        // A press during the celebration ends it; it is not a repetition. The box finishes its phrase only.
        readyForSummary = true;
        queued = 0;
      }
    }

    // 3. The Finale waits for the playing phrase and the queued one, then plays the whole melody once.
    if (!finaleStarted && !readyForSummary && turns >= state.target && !playing && queued === 0) {
      finaleStarted = true;
      finaleClockMs = 0;
      phraseIndex = 0;
      playing = true;
      phraseClockMs = 0;
      phraseDue = { k: 0, finale: true };
    }

    return {
      target: state.target,
      melodyIndex: state.melodyIndex,
      turns,
      phrasesStarted,
      queued,
      playing,
      phraseClockMs,
      phraseIndex,
      finaleStarted,
      finaleClockMs,
      readyForSummary,
      clicks,
      phraseDue,
      language: state.language,
      promptLetters: state.promptLetters,
      promptAnimals: state.promptAnimals,
    };
  },

  progress(state: MusicBoxState): number {
    if (!(state.target > 0)) return 0;
    return Math.min(1, Math.max(0, state.turns / state.target));
  },

  isComplete(state: MusicBoxState): boolean {
    return state.turns >= state.target;
  },

  isReadyForSummary(state: MusicBoxState): boolean {
    return state.readyForSummary;
  },

  /** The letter to say for the next repetition (with the voice), or the animal's name to say, for the read-aloud key. */
  sayPrompt(state: MusicBoxState): string {
    return revealWords(promptLetter(state), state.language);
  },
};

// ---------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------

export interface SoundCues {
  /** Play one Key_Click (several presses in one update share one click). */
  readonly click: boolean;
  /** The phrase to start: its notes for `playPhrase`, or null. */
  readonly phrase: readonly PhraseNote[] | null;
}

const NO_CUES: SoundCues = Object.freeze({ click: false, phrase: null });

/**
 * The sounds to play for one update, from the state before it and the state it
 * returned: a Key_Click for accepted presses, and the notes of a phrase that
 * starts. Nothing when no update happened between them.
 */
export function soundCues(prev: MusicBoxState, next: MusicBoxState, notesOf: (k: number) => readonly PhraseNote[]): SoundCues {
  if (prev === next) return NO_CUES;
  if (next.clicks === 0 && next.phraseDue === null) return NO_CUES;
  return { click: next.clicks > 0, phrase: next.phraseDue === null ? null : notesOf(next.phraseDue.k) };
}

/**
 * The Key_Click: one short, round tick, a sine gliding down from 900 to 700 Hz
 * in 60 ms (low and soft, so a tick on every repetition never sounds sharp;
 * the scene plays it at `GAME_SOUND_GAIN.click`).
 */
export const KEY_CLICK = Object.freeze({ frequency: 900, endFrequency: 700, durationMs: 60, type: 'sine' as const });

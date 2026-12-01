/**
 * Reading the game's instructions aloud with the browser's own speech synthesis
 * (`speechSynthesis`), only when someone clicks the read-aloud key on the instruction
 * plaque; never by itself.
 *
 * The pure parts (no DOM, tested): which voice reads (`chooseVoice`: one whose language is
 * the console's, English or Polish, and that runs on the device, so no text leaves it and
 * it works offline), what it says (`readAloudText`: the instruction sentence and, when the
 * game shows a letter or a word to say, "Say A!"), how loud (`speechVolume`) and what the
 * key shows (`readAloudState`).
 *
 * The reader (`createReadAloud`) wraps a speech-synthesis-like object that boot.ts passes in
 * (`window.speechSynthesis`), so this module never touches the DOM itself. It reports when
 * the app starts and stops speaking (the utterance's start, end and error events, with a
 * poll as a safety net), so the console can keep the voice signal from hearing it.
 */
import { t, type Lang } from '../i18n/i18n';

/** The part of a `SpeechSynthesisVoice` the choice reads. */
export interface VoiceLike {
  readonly name: string;
  readonly lang: string;
  /** True for a voice that runs on the device (no network). */
  readonly localService: boolean;
  /** True for the browser's default voice. */
  readonly default: boolean;
}

/** The part of a `SpeechSynthesisUtterance` the reader sets. */
export interface UtteranceLike {
  text: string;
  lang: string;
  voice: VoiceLike | null;
  volume: number;
  rate: number;
  onstart: ((event: unknown) => void) | null;
  onend: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

/** The part of `window.speechSynthesis` the reader uses. */
export interface SpeechSynthesisLike {
  readonly speaking: boolean;
  readonly pending?: boolean;
  speak(utterance: UtteranceLike): void;
  cancel(): void;
  getVoices(): readonly VoiceLike[];
  addEventListener?(type: 'voiceschanged', listener: () => void): void;
  removeEventListener?(type: 'voiceschanged', listener: () => void): void;
}

/** What the read-aloud key shows: ready, reading now (a click stops it), or unavailable with a note. */
export type ReadAloudState = 'ready' | 'speaking' | 'noVoice' | 'soundOff';

/** The i18n key of the key's accessible name (and the note shown when an unavailable key is clicked). */
export const READ_ALOUD_LABEL: Readonly<Record<ReadAloudState, string>> = Object.freeze({
  ready: 'read.aloud',
  speaking: 'read.stop',
  noVoice: 'read.noVoice',
  soundOff: 'read.soundOff',
});

/** The speech is a little slower than the voice's own pace, for children. */
export const READ_ALOUD_RATE = 0.9;
/** While the app speaks, the voice signal is kept off for this long ahead, renewed every... */
export const SPEECH_MUTE_AHEAD_MS = 400;
/** ...this many ms until the speech ends (then once more for the own-sound margin). */
export const SPEECH_MUTE_TICK_MS = 200;
/** A speech that reports no end is taken as finished once the synthesizer is idle this long after it began. */
export const SPEECH_IDLE_END_MS = 1000;

/** A voice language tag in one form: lower case, `-` between its parts (`en_US` -> `en-us`). */
function normalisedLang(tag: string): string {
  return (typeof tag === 'string' ? tag : '').trim().toLowerCase().replace(/_/g, '-');
}

/** True when the voice's language tag is `lang` (`pl`, `pl-PL`, `en-GB`; not `eng` or `plx`). */
export function voiceSpeaks(voice: Pick<VoiceLike, 'lang'>, lang: Lang): boolean {
  const tag = normalisedLang(voice.lang);
  return tag === lang || tag.startsWith(`${lang}-`);
}

/** The regions preferred for each language, best first (any other region of the language follows). */
const PREFERRED_REGIONS: Readonly<Record<Lang, readonly string[]>> = {
  en: ['en-gb', 'en-us'],
  pl: ['pl-pl'],
};

/**
 * The voice that reads in `lang`: one whose language is `lang` and that runs on the device
 * (`localService`; a network voice would send the sentence away and fails offline); among
 * them the browser's default, then the preferred region (`en-GB`, `en-US`, `pl-PL`), then the
 * first in the browser's order. Null when there is none.
 */
export function chooseVoice(voices: readonly VoiceLike[] | null | undefined, lang: Lang): VoiceLike | null {
  if (!Array.isArray(voices)) return null;
  const regions = PREFERRED_REGIONS[lang];
  const rank = (voice: VoiceLike): number => {
    const region = regions.indexOf(normalisedLang(voice.lang));
    return (voice.default ? 0 : 100) + (region < 0 ? regions.length : region);
  };
  let best: VoiceLike | null = null;
  let bestRank = Infinity;
  for (const voice of voices as readonly VoiceLike[]) {
    if (voice === null || typeof voice !== 'object' || voice.localService !== true || !voiceSpeaks(voice, lang)) continue;
    const r = rank(voice);
    if (r < bestRank) {
      best = voice;
      bestRank = r;
    }
  }
  return best;
}

/**
 * What the app reads: the instruction sentence and, when the game shows the child a letter
 * or a word to say (`say`, from the game's `sayPrompt`), "Say A!" / "Powiedz A!" after it.
 */
export function readAloudText(sentence: string, say: string, lang: Lang): string {
  const first = (typeof sentence === 'string' ? sentence : '').trim();
  const what = (typeof say === 'string' ? say : '').trim();
  if (what === '') return first;
  const line = t('read.say', lang, { what });
  return first === '' ? line : `${first} ${line}`;
}

/** The speech's volume for the console volume (0-100): full at the default (50) and above, softer below, none at 0. */
export function speechVolume(volume: number): number {
  if (!Number.isFinite(volume) || volume <= 0) return 0;
  return Math.min(1, volume / 50);
}

/** What the key shows: unavailable without a voice for the language or with the sound off; else ready, or speaking. */
export function readAloudState(hasVoice: boolean, speaking: boolean, volume: number): ReadAloudState {
  if (!hasVoice) return 'noVoice';
  if (speechVolume(volume) <= 0) return 'soundOff';
  return speaking ? 'speaking' : 'ready';
}

export interface ReadAloudDeps {
  /** `window.speechSynthesis`, or undefined where the browser has none. */
  readonly synth: SpeechSynthesisLike | undefined;
  /** `new SpeechSynthesisUtterance(text)`. */
  readonly createUtterance: (text: string) => UtteranceLike;
  /** Called when the app starts speaking (true: from the click on) and when it stops (false: its end or error event). */
  readonly onSpeakingChange?: (speaking: boolean) => void;
  /** Called every SPEECH_MUTE_TICK_MS while the app speaks (the console keeps the voice signal off). */
  readonly onSpeakingTick?: () => void;
  /** Called when the browser's list of voices changes (they load late in some browsers). */
  readonly onVoicesChange?: () => void;
  /** The clock (ms), for the idle safety net. */
  readonly now?: () => number;
  /** Timers (injected in tests). */
  readonly setInterval?: (fn: () => void, ms: number) => unknown;
  readonly clearInterval?: (handle: unknown) => void;
}

export interface ReadAloud {
  /** True when a voice for `lang` is on the device. */
  hasVoice(lang: Lang): boolean;
  /** Reads `text` in `lang` at the console `volume` (0-100); false when it cannot (no voice, sound off). */
  speak(text: string, lang: Lang, volume: number): boolean;
  /** Stops reading at once. */
  stop(): void;
  readonly speaking: boolean;
  destroy(): void;
}

/** The reader over the browser's speech synthesis (see the module comment). Never throws. */
export function createReadAloud(deps: ReadAloudDeps): ReadAloud {
  const synth = deps.synth;
  const now = deps.now ?? (() => Date.now());
  const every = deps.setInterval ?? ((fn: () => void, ms: number): unknown => setInterval(fn, ms));
  const stopEvery = deps.clearInterval ?? ((handle: unknown): void => clearInterval(handle as ReturnType<typeof setInterval>));
  let speaking = false;
  let current: UtteranceLike | null = null;
  let startedAt = 0;
  let poll: unknown = null;
  let destroyed = false;

  const voices = (): readonly VoiceLike[] => {
    try {
      return synth?.getVoices() ?? [];
    } catch {
      return [];
    }
  };

  const finish = (utterance: UtteranceLike | null): void => {
    // A late event from an utterance that was replaced or cancelled changes nothing.
    if (utterance !== current || !speaking) return;
    speaking = false;
    current = null;
    if (poll !== null) stopEvery(poll);
    poll = null;
    deps.onSpeakingChange?.(false);
  };

  const onVoices = (): void => {
    if (!destroyed) deps.onVoicesChange?.();
  };
  synth?.addEventListener?.('voiceschanged', onVoices);

  return {
    hasVoice: (lang) => chooseVoice(voices(), lang) !== null,
    speak(text, lang, volume) {
      if (destroyed || synth === undefined) return false;
      const voice = chooseVoice(voices(), lang);
      const level = speechVolume(volume);
      if (voice === null || level <= 0 || text.trim() === '') return false;
      this.stop();
      let utterance: UtteranceLike;
      try {
        utterance = deps.createUtterance(text);
        utterance.voice = voice;
        utterance.lang = voice.lang;
        utterance.volume = level;
        utterance.rate = READ_ALOUD_RATE;
      } catch {
        return false;
      }
      // Kept referenced until it ends (some browsers drop the events of a collected utterance).
      current = utterance;
      speaking = true;
      startedAt = now();
      // The idle safety net counts from the first word (a voice may take a moment to load).
      utterance.onstart = () => {
        if (current === utterance) startedAt = now();
      };
      utterance.onend = () => finish(utterance);
      utterance.onerror = () => finish(utterance);
      // From the click on: the voice signal is kept off before the first word, too.
      deps.onSpeakingChange?.(true);
      poll = every(() => {
        // The safety net: a synthesizer that went idle without an end event.
        const busy = synth.speaking || synth.pending === true;
        if (!busy && now() - startedAt >= SPEECH_IDLE_END_MS) finish(utterance);
        else deps.onSpeakingTick?.();
      }, SPEECH_MUTE_TICK_MS);
      try {
        synth.speak(utterance);
      } catch {
        finish(utterance);
        return false;
      }
      return true;
    },
    stop() {
      const utterance = current;
      if (utterance === null) return;
      try {
        synth?.cancel();
      } catch {
        // Nothing more to stop.
      }
      finish(utterance);
    },
    get speaking() {
      return speaking;
    },
    destroy() {
      if (destroyed) return;
      this.stop();
      destroyed = true;
      synth?.removeEventListener?.('voiceschanged', onVoices);
    },
  };
}

import { FACE_SENSITIVITY_DEFAULT, clampFaceSensitivity, isFaceGesture, type FaceGesture } from '../adapters/face-gate';
import { MOTION_ANGLE_DEFAULT, clampMotionAngle } from '../adapters/motion-adapter';
import type { StepReveal } from '../cartridge';
import { clampFilterSettings } from '../engine';

/**
 * The ways to play: a tap or a key ("press"), the voice ("sound"), on a phone
 * or a tablet when the therapist turns it on, a tilt of the phone ("motion"),
 * and, where there is a camera, a face gesture seen by the front camera ("face":
 * the mouth opening, or the eyes opening wide). Blowing was withdrawn (a child
 * blowing hard can get dizzy); an old `src=blow` link opens with the voice.
 */
export type SignalSource = 'press' | 'sound' | 'motion' | 'face';

/** Every signal source. */
export const SIGNAL_SOURCES: readonly SignalSource[] = ['press', 'sound', 'motion', 'face'];

/** True iff `value` is one of the signal sources. */
export function isSignalSource(value: unknown): value is SignalSource {
  return value === 'press' || value === 'sound' || value === 'motion' || value === 'face';
}

export type { FaceGesture };

/** True for the source that listens to the microphone: the voice. */
export function usesMicrophone(source: SignalSource): boolean {
  return source === 'sound';
}

/** The Step_Reveal values a settings link may carry; `letters` is the default. */
export const STEP_REVEAL_VALUES: readonly StepReveal[] = ['none', 'numbers', 'letters', 'animals'];

/** True iff `value` is one of the Step_Reveal values. */
export function isStepReveal(value: unknown): value is StepReveal {
  return value === 'none' || value === 'numbers' || value === 'letters' || value === 'animals';
}

/** Console settings that travel in the URL. Pure module: no DOM, no storage, no cookies. */
export interface ConsoleSettings {
  /** The way the child played last; the "How do you want to play?" screen starts on it. */
  readonly signalSource: SignalSource;
  /**
   * One-switch scanning (off by default): a highlight moves over the games and the
   * buttons by itself and a signal picks. Off: nothing moves or starts on its own;
   * only a click, a tap or the keyboard chooses.
   */
  readonly scanning: boolean;
  /** Phone movement is offered as a way to play (on phones and tablets with a motion sensor). */
  readonly motionControl: boolean;
  readonly scanIntervalMs: number; // 500..5000
  readonly repetitionTarget: number; // 1..100
  readonly language: 'en' | 'pl';
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
  readonly acceptanceDelayMs: number; // 0..2000
  readonly ignoreRepeatMs: number; // 0..3000
  readonly holdThresholdMs: number; // 300..5000
  readonly volume: number; // 0..100
  readonly sensitivity: number; // 0..100
  readonly stepReveal: StepReveal; // none | numbers | letters | animals (an animal picture on each plate)
  readonly motionAngle: number; // 10..90 degrees from the start position (motion source)
  readonly timingWindow: number; // 20..100 percent: the window of a timing game (PUMPKIN CATCH)
  readonly bigScreen: boolean; // while a game is on, the TV fills the window and the shelf hides
  readonly theme: Theme; // night (the Halloween night) or day: the console room and every game
  readonly repetitionsAuto: boolean; // true: each game's own default length (the alphabet in letter games)
  readonly gameSpeed: number; // 40..160 percent: how fast a moving game runs
  readonly song: SongId; // the music box melody, or 'auto'
  readonly faceGesture: FaceGesture; // the face source: the mouth opening (default) or the eyes opening wide
  readonly faceSensitivity: number; // 0..100: higher, a smaller face movement counts
}

/** The music box melodies (traditional, public domain), and 'auto': a new one each game. */
export const SONG_IDS = [
  'auto',
  'twinkle',
  'brahms',
  'kotki',
  'frere',
  'lamb',
  'row',
  'kotek',
  'bridge',
  'macdonald',
] as const;
export type SongId = (typeof SONG_IDS)[number];

export function isSongId(value: unknown): value is SongId {
  return typeof value === 'string' && (SONG_IDS as readonly string[]).includes(value);
}

export const GAME_SPEED_MIN = 40;
export const GAME_SPEED_MAX = 160;
export const GAME_SPEED_DEFAULT = 100;

/** The look of the console and the games: the Halloween night or a sunny day. */
export type Theme = 'night' | 'day';

export function isTheme(value: unknown): value is Theme {
  return value === 'night' || value === 'day';
}

/**
 * What the browser says when the settings do not. Only reduced motion: the language
 * never follows the browser (English is the default; Polish comes only from the link,
 * the stored settings, the EN/PL key or the panel).
 */
export interface DecodeContext {
  readonly prefersReducedMotion: boolean;
}

export const SCAN_INTERVAL_MIN_MS = 500;
export const SCAN_INTERVAL_MAX_MS = 5000;
export const REPETITION_TARGET_MIN = 1;
export const REPETITION_TARGET_MAX = 100;
export const PERCENT_MIN = 0;
export const PERCENT_MAX = 100;
export const TIMING_WINDOW_MIN = 20;
export const TIMING_WINDOW_MAX = 100;
export const TIMING_WINDOW_DEFAULT = 60;

/** The repetition target shown while the length is automatic. */
const DEFAULT_REPETITION_TARGET = 10;

export const DEFAULT_CONSOLE_SETTINGS: ConsoleSettings = {
  signalSource: 'press',
  scanning: false,
  motionControl: false,
  scanIntervalMs: 2000,
  repetitionTarget: 10,
  language: 'en',
  highContrast: false,
  reducedMotion: false,
  acceptanceDelayMs: 0,
  ignoreRepeatMs: 0,
  holdThresholdMs: 300,
  volume: 50,
  sensitivity: 80,
  stepReveal: 'letters',
  motionAngle: MOTION_ANGLE_DEFAULT,
  timingWindow: 60,
  bigScreen: true,
  theme: 'night',
  repetitionsAuto: true,
  gameSpeed: GAME_SPEED_DEFAULT,
  song: 'auto',
  faceGesture: 'mouth',
  faceSensitivity: FACE_SENSITIVITY_DEFAULT,
};

export const SETTINGS_LINK_VERSION = 1;
const SETTINGS_VERSION = String(SETTINGS_LINK_VERSION);

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Returns a copy of `settings` with every field in range and every number an integer. */
export function clampConsoleSettings(settings: ConsoleSettings): ConsoleSettings {
  const filters = clampFilterSettings({
    acceptanceDelayMs: Math.round(settings.acceptanceDelayMs),
    ignoreRepeatMs: Math.round(settings.ignoreRepeatMs),
    holdThresholdMs: Math.round(settings.holdThresholdMs),
  });
  const motionControl = settings.motionControl === true;
  const source = isSignalSource(settings.signalSource) ? settings.signalSource : 'press';
  return {
    // Phone movement is a way to play only while it is turned on.
    signalSource: source === 'motion' && !motionControl ? 'press' : source,
    scanning: settings.scanning === true,
    motionControl,
    scanIntervalMs: clampInt(settings.scanIntervalMs, SCAN_INTERVAL_MIN_MS, SCAN_INTERVAL_MAX_MS),
    // With the automatic length the number is not used (each game picks its own): keep the default.
    repetitionTarget:
      settings.repetitionsAuto === false
        ? clampInt(settings.repetitionTarget, REPETITION_TARGET_MIN, REPETITION_TARGET_MAX)
        : DEFAULT_REPETITION_TARGET,
    language: settings.language === 'pl' ? 'pl' : 'en',
    highContrast: settings.highContrast === true,
    reducedMotion: settings.reducedMotion === true,
    acceptanceDelayMs: filters.acceptanceDelayMs,
    ignoreRepeatMs: filters.ignoreRepeatMs,
    holdThresholdMs: filters.holdThresholdMs,
    volume: clampInt(settings.volume, PERCENT_MIN, PERCENT_MAX),
    sensitivity: clampInt(settings.sensitivity, PERCENT_MIN, PERCENT_MAX),
    stepReveal: isStepReveal(settings.stepReveal) ? settings.stepReveal : 'letters',
    motionAngle: clampMotionAngle(Number(settings.motionAngle)),
    timingWindow: Number.isNaN(Number(settings.timingWindow))
      ? TIMING_WINDOW_DEFAULT
      : clampInt(Number(settings.timingWindow), TIMING_WINDOW_MIN, TIMING_WINDOW_MAX),
    bigScreen: settings.bigScreen === true,
    theme: isTheme(settings.theme) ? settings.theme : 'night',
    repetitionsAuto: settings.repetitionsAuto !== false,
    gameSpeed: Number.isNaN(Number(settings.gameSpeed))
      ? GAME_SPEED_DEFAULT
      : clampInt(Number(settings.gameSpeed), GAME_SPEED_MIN, GAME_SPEED_MAX),
    song: isSongId(settings.song) ? settings.song : 'auto',
    faceGesture: isFaceGesture(settings.faceGesture) ? settings.faceGesture : 'mouth',
    faceSensitivity: clampFaceSensitivity(Number(settings.faceSensitivity)),
  };
}

/** Encodes settings as a query string (no leading "?"). */
export function encodeConsoleSettings(settings: ConsoleSettings): string {
  const s = clampConsoleSettings(settings);
  const d = DEFAULT_CONSOLE_SETTINGS;
  const parts: string[] = [`v=${SETTINGS_VERSION}`];
  if (s.signalSource !== d.signalSource) parts.push(`src=${s.signalSource}`);
  if (s.scanning !== d.scanning) parts.push(`scanning=${s.scanning ? 1 : 0}`);
  if (s.motionControl !== d.motionControl) parts.push(`motion=${s.motionControl ? 1 : 0}`);
  if (s.scanIntervalMs !== d.scanIntervalMs) parts.push(`scan=${s.scanIntervalMs}`);
  // The length is in the link only when the therapist set it; else each game picks its own.
  if (!s.repetitionsAuto) parts.push(`reps=${s.repetitionTarget}`);
  parts.push(`lang=${s.language}`);
  if (s.highContrast !== d.highContrast) parts.push(`contrast=${s.highContrast ? 1 : 0}`);
  parts.push(`reducedMotion=${s.reducedMotion ? 1 : 0}`);
  if (s.acceptanceDelayMs !== d.acceptanceDelayMs) parts.push(`delay=${s.acceptanceDelayMs}`);
  if (s.ignoreRepeatMs !== d.ignoreRepeatMs) parts.push(`repeat=${s.ignoreRepeatMs}`);
  if (s.holdThresholdMs !== d.holdThresholdMs) parts.push(`hold=${s.holdThresholdMs}`);
  if (s.volume !== d.volume) parts.push(`vol=${s.volume}`);
  if (s.sensitivity !== d.sensitivity) parts.push(`sens=${s.sensitivity}`);
  if (s.stepReveal !== d.stepReveal) parts.push(`reveal=${s.stepReveal}`);
  if (s.motionAngle !== d.motionAngle) parts.push(`angle=${s.motionAngle}`);
  if (s.timingWindow !== d.timingWindow) parts.push(`win=${s.timingWindow}`);
  if (s.bigScreen !== d.bigScreen) parts.push(`big=${s.bigScreen ? 1 : 0}`);
  if (s.theme !== d.theme) parts.push(`theme=${s.theme}`);
  if (s.gameSpeed !== d.gameSpeed) parts.push(`speed=${s.gameSpeed}`);
  if (s.song !== d.song) parts.push(`song=${s.song}`);
  if (s.faceGesture !== d.faceGesture) parts.push(`gesture=${s.faceGesture}`);
  if (s.faceSensitivity !== d.faceSensitivity) parts.push(`fsens=${s.faceSensitivity}`);
  return parts.join('&');
}

function parseQuery(query: string): Map<string, string> {
  const out = new Map<string, string>();
  const text = typeof query === 'string' ? query.replace(/^\?/, '') : '';
  for (const pair of text.split('&')) {
    if (pair === '') continue;
    const eq = pair.indexOf('=');
    const rawKey = eq < 0 ? pair : pair.slice(0, eq);
    const rawValue = eq < 0 ? '' : pair.slice(eq + 1);
    let key: string;
    let value: string;
    try {
      key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
      value = decodeURIComponent(rawValue.replace(/\+/g, ' '));
    } catch {
      continue; // malformed escape: ignore this pair
    }
    if (!out.has(key)) out.set(key, value); // first occurrence wins
  }
  return out;
}

const NUMBER_RE = /^[+-]?\d+(\.\d+)?$/;

/** Parses a number, or returns undefined for a wrong type. Out-of-range values are clamped by the caller. */
function parseNumber(raw: string | undefined): number | undefined {
  if (raw === undefined || !NUMBER_RE.test(raw)) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function parseBool(raw: string | undefined): boolean | undefined {
  if (raw === '1' || raw === 'true') return true;
  if (raw === '0' || raw === 'false') return false;
  return undefined;
}

/** True iff the query has a parseable `v` parameter equal to SETTINGS_LINK_VERSION. Never throws. */
export function isSettingsLink(query: string): boolean {
  return parseNumber(parseQuery(query).get('v')) === SETTINGS_LINK_VERSION;
}

/** Decodes a query string (with or without leading "?"). Never throws; always returns in-range settings. */
export function decodeConsoleSettings(query: string, context: DecodeContext): ConsoleSettings {
  const d = DEFAULT_CONSOLE_SETTINGS;
  const q = parseQuery(query);

  const src = q.get('src');
  const lang = q.get('lang');
  const reveal = q.get('reveal');
  const contextReduced = context?.prefersReducedMotion === true;

  // An older link may name blowing (withdrawn): it opens with the voice. An older link with the
  // motion source and no motion switch turns phone movement on, as that link meant.
  const source: SignalSource = src === 'blow' ? 'sound' : isSignalSource(src) ? src : d.signalSource;
  const motionControl = parseBool(q.get('motion')) ?? (source === 'motion' ? true : d.motionControl);

  return clampConsoleSettings({
    signalSource: source,
    scanning: parseBool(q.get('scanning')) ?? d.scanning,
    motionControl,
    scanIntervalMs: parseNumber(q.get('scan')) ?? d.scanIntervalMs,
    repetitionTarget: parseNumber(q.get('reps')) ?? d.repetitionTarget,
    // English unless the settings say Polish: the browser's language is never read.
    language: lang === 'en' || lang === 'pl' ? lang : d.language,
    highContrast: parseBool(q.get('contrast')) ?? d.highContrast,
    reducedMotion: parseBool(q.get('reducedMotion')) ?? contextReduced,
    acceptanceDelayMs: parseNumber(q.get('delay')) ?? d.acceptanceDelayMs,
    ignoreRepeatMs: parseNumber(q.get('repeat')) ?? d.ignoreRepeatMs,
    holdThresholdMs: parseNumber(q.get('hold')) ?? d.holdThresholdMs,
    volume: parseNumber(q.get('vol')) ?? d.volume,
    sensitivity: parseNumber(q.get('sens')) ?? d.sensitivity,
    stepReveal: isStepReveal(reveal) ? reveal : d.stepReveal,
    motionAngle: parseNumber(q.get('angle')) ?? d.motionAngle,
    timingWindow: parseNumber(q.get('win')) ?? d.timingWindow,
    bigScreen: parseBool(q.get('big')) ?? d.bigScreen,
    theme: isTheme(q.get('theme')) ? (q.get('theme') as Theme) : d.theme,
    repetitionsAuto: parseNumber(q.get('reps')) === undefined,
    gameSpeed: parseNumber(q.get('speed')) ?? d.gameSpeed,
    song: isSongId(q.get('song')) ? (q.get('song') as SongId) : d.song,
    faceGesture: isFaceGesture(q.get('gesture')) ? (q.get('gesture') as FaceGesture) : d.faceGesture,
    faceSensitivity: parseNumber(q.get('fsens')) ?? d.faceSensitivity,
  });
}

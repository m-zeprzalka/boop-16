/**
 * The game's instructions: what they say and how lively they are. Pure: no DOM, no Phaser.
 *
 * The instruction plaque (under or beside the TV, or on the caption plaque; never on the
 * game) shows the sentence for the whole game. It is lively (its icon animates calmly, on
 * cream paper) at the start: the first time a game is played on this device (remembered
 * per game id) for the first `TUTORIAL_FIRST_REPETITIONS` repetitions; every later time
 * as a short reminder, until the first repetition or for `TUTORIAL_REMINDER_MS`,
 * whichever comes first. Then it is the same sentence, quieter (a still icon on lavender
 * paper), and stays quiet for that run (repetitions and time only grow).
 */
import type { Manifest } from '../cartridge';
import { t, type Lang } from '../i18n/i18n';
import type { FaceGesture, SignalSource } from '../settings/console-settings';

export type TutorialMode = 'first' | 'reminder';

/** Repetitions the plaque stays lively for on a game's first run on this device. */
export const TUTORIAL_FIRST_REPETITIONS = 3;
/** The longest the plaque is lively on later runs (it also quietens at the first repetition). */
export const TUTORIAL_REMINDER_MS = 4000;
/** The most game ids remembered (more than any shelf holds). */
export const TUTORIAL_MEMORY_MAX = 64;

const GAME_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** `first` unless `gameId` is among the ids already seen on this device. */
export function tutorialModeFor(seen: readonly string[], gameId: string): TutorialMode {
  return seen.includes(gameId) ? 'reminder' : 'first';
}

/** True while the plaque is lively (not yet quiet), after `repetitions` repetitions and `elapsedMs` of play. */
export function tutorialLively(mode: TutorialMode, repetitions: number, elapsedMs: number): boolean {
  const reps = Number.isFinite(repetitions) ? repetitions : 0;
  if (mode === 'first') return reps < TUTORIAL_FIRST_REPETITIONS;
  const elapsed = Number.isFinite(elapsedMs) ? elapsedMs : 0;
  return reps < 1 && elapsed < TUTORIAL_REMINDER_MS;
}

/** The remembered game ids from their stored text (comma separated). Never throws; drops anything odd. */
export function parseSeenTutorials(text: string | null | undefined): readonly string[] {
  if (typeof text !== 'string' || text === '') return [];
  const out: string[] = [];
  for (const part of text.split(',')) {
    const id = part.trim();
    if (GAME_ID.test(id) && !out.includes(id)) out.push(id);
    if (out.length >= TUTORIAL_MEMORY_MAX) break;
  }
  return out;
}

/** The ids with `gameId` added (once, newest last, at most TUTORIAL_MEMORY_MAX). */
export function addSeenTutorial(seen: readonly string[], gameId: string): readonly string[] {
  if (!GAME_ID.test(gameId)) return seen;
  const rest = seen.filter((id) => id !== gameId);
  return [...rest, gameId].slice(-TUTORIAL_MEMORY_MAX);
}

/** The stored text for a list of ids. */
export function formatSeenTutorials(seen: readonly string[]): string {
  return seen.join(',');
}

/**
 * The instruction sentence for a game played with `source` in `lang`: the manifest's
 * `howTo` (the press sentence for a tap or a key, the voice sentence for the voice),
 * or a general sentence when the manifest has none. Phone movement has one sentence
 * for every game, and so has the face, one per gesture (the mouth by default).
 */
export function tutorialText(
  manifest: Pick<Manifest, 'howTo'> | undefined,
  source: SignalSource,
  lang: Lang,
  gesture: FaceGesture = 'mouth',
): string {
  if (source === 'motion') return t('tutorial.motion', lang);
  if (source === 'face') return t(gesture === 'eyes' ? 'tutorial.face.eyes' : 'tutorial.face', lang);
  const howTo = manifest?.howTo;
  if (source === 'sound') return howTo?.voice[lang] ?? t('tutorial.voice', lang);
  return howTo?.press[lang] ?? t('tutorial.press', lang);
}

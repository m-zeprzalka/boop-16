/**
 * How loud the games' own sounds are. Pure: no DOM, no Phaser and no audio of
 * its own; every sound plays through the beep player it is given (in a game,
 * the shared one: one limiter, `onSound`, the volume setting).
 *
 * Children play these games with their voice, and a loud jingle or a bright
 * run of music-box notes can startle a child and gets in the way of speaking.
 * So a game never plays a sound at the full volume: each kind of sound plays
 * at its own share of the therapist's volume (`GAME_SOUND_GAIN`), well under
 * the console's own title chime (0.7). A game plays its sounds only through
 * `playGameBeep` and `playGamePhrase` (an invariant test checks every scene).
 */
import type { BeepOptions, BeepPlayer, PhraseNote } from '../console/beep';

/** The kinds of game sound, each with its own level. */
export type GameSoundKind = 'boing' | 'click' | 'chime' | 'jingle' | 'music';

/**
 * The level of each kind of game sound, as a share of the volume (0..1):
 * - `boing`: the short gliding tone of a hop or a pick (a beep that holds its level);
 * - `click`: the Music Box's Key_Click on every repetition;
 * - `chime`: the two soft notes of a catch, a lit lantern or a splash;
 * - `jingle`: the one short tune at the end of a game;
 * - `music`: the Music Box's phrases and its Finale, the one game with music.
 */
export const GAME_SOUND_GAIN: Readonly<Record<GameSoundKind, number>> = Object.freeze({
  boing: 0.6,
  click: 0.4,
  chime: 0.6,
  jingle: 0.5,
  music: 0.55,
});

function unit(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

/** Plays one tone at its kind's level (times the tone's own `gain`, if it has one). */
export function playGameBeep(player: BeepPlayer, kind: GameSoundKind, tone: BeepOptions): void {
  player.beep({ ...tone, gain: unit(tone.gain, 1) * GAME_SOUND_GAIN[kind] });
}

/**
 * Plays a phrase at its kind's level. A phrase has no level of its own in the
 * beep player, so the player's volume is lowered for this one call and set
 * back at once: `playPhrase` schedules every note of the phrase in the call,
 * so only this phrase is softer and the volume setting is left as it was. It
 * still reports one sound interval, and plays nothing at volume 0.
 */
export function playGamePhrase(player: BeepPlayer, kind: GameSoundKind, notes: readonly PhraseNote[]): void {
  const volume = player.getVolume();
  player.setVolume(volume * GAME_SOUND_GAIN[kind]);
  try {
    player.playPhrase(notes);
  } finally {
    player.setVolume(volume);
  }
}

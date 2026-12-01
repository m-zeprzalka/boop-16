import { describe, expect, it } from 'vitest';
import { CANDLE_KEEPER_JINGLE, lanternChime } from '../../apps/candle-keeper/logic';
import { GHOST_GLIDE_JINGLE, catchChime as glideChime } from '../../apps/ghost-glide/logic';
import { GHOST_HOP_JINGLE, boingTone } from '../../apps/ghost-hop/logic';
import { MAGIC_POT_JINGLE, pickBoing, splashChime } from '../../apps/magic-pot/logic';
import { KEY_CLICK } from '../../apps/music-box/logic';
import { MELODIES, phraseNotes } from '../../apps/music-box/melodies';
import { PUMPKIN_CATCH_JINGLE, catchChime as pumpkinChime } from '../../apps/pumpkin-catch/logic';
import { PEAK_GAIN, type PhraseNote } from '../../skeleton/src/console/beep';
import { GAME_SOUND_GAIN, playGameBeep, playGamePhrase, type GameSoundKind } from '../../skeleton/src/sound/game-sound';
import { createFakeBeepRig } from '../helpers/fake-audio-context';

const EPS = 1e-9;
const KINDS = Object.keys(GAME_SOUND_GAIN) as GameSoundKind[];

/** The peak of every gain the rig scheduled, in order. */
const peaks = (rig: ReturnType<typeof createFakeBeepRig>): number[] => rig.audio.gains.map((g) => g.gain.peak());

/** Every jingle, chime and phrase the games play, with the kind each plays at. */
const PHRASES: ReadonlyArray<readonly [string, GameSoundKind, readonly PhraseNote[]]> = [
  ['candle-keeper jingle', 'jingle', CANDLE_KEEPER_JINGLE],
  ['ghost-glide jingle', 'jingle', GHOST_GLIDE_JINGLE],
  ['ghost-hop jingle', 'jingle', GHOST_HOP_JINGLE],
  ['magic-pot jingle', 'jingle', MAGIC_POT_JINGLE],
  ['pumpkin-catch jingle', 'jingle', PUMPKIN_CATCH_JINGLE],
  ...[0, 3, 7].flatMap((n) => [
    [`lantern chime ${n}`, 'chime', lanternChime(n)] as const,
    [`glide chime ${n}`, 'chime', glideChime(n)] as const,
    [`splash chime ${n}`, 'chime', splashChime(n)] as const,
    [`pumpkin chime ${n}`, 'chime', pumpkinChime(n)] as const,
  ]),
  ...MELODIES.flatMap((melody) => melody.phrases.map((_p, k) => [`${melody.id} ${k}`, 'music', phraseNotes(melody, k)] as const)),
];

describe('game sound levels', () => {
  it('play every kind of game sound softer than the full volume and the console title chime (0.7)', () => {
    for (const kind of KINDS) {
      expect(GAME_SOUND_GAIN[kind], kind).toBeGreaterThan(0);
      expect(GAME_SOUND_GAIN[kind], kind).toBeLessThanOrEqual(0.7);
    }
    // The loudest kinds before (the jingles and the music box) are now among the softest.
    expect(GAME_SOUND_GAIN.jingle).toBeLessThanOrEqual(0.6);
    expect(GAME_SOUND_GAIN.music).toBeLessThanOrEqual(0.6);
    expect(GAME_SOUND_GAIN.click).toBeLessThan(GAME_SOUND_GAIN.music);
  });

  it.each(KINDS)('a %s phrase is the same phrase at its share of the volume, and the volume setting is left as it was', (kind) => {
    const notes = GHOST_HOP_JINGLE;
    const plain = createFakeBeepRig(0.8, { nowMs: 500 });
    plain.player.playPhrase(notes);
    const soft = createFakeBeepRig(0.8, { nowMs: 500 });
    playGamePhrase(soft.player, kind, notes);
    expect(soft.player.getVolume()).toBe(0.8);
    const a = peaks(plain);
    const b = peaks(soft);
    expect(b).toHaveLength(a.length);
    b.forEach((peak, i) => expect(peak).toBeCloseTo(a[i]! * GAME_SOUND_GAIN[kind], 12));
    expect(soft.audio.oscillators.map((o) => [o.type, o.frequency.value, o.startAt])).toEqual(
      plain.audio.oscillators.map((o) => [o.type, o.frequency.value, o.startAt]),
    );
    // Still one sound interval for the whole phrase, through the one limiter.
    expect(soft.intervals).toEqual(plain.intervals);
    for (const gain of soft.audio.gains) expect(gain.connections).toEqual([soft.audio.compressors[0]]);
  });

  it('a game beep plays at its kind share of the peak (times its own gain)', () => {
    const rig = createFakeBeepRig(1);
    playGameBeep(rig.player, 'boing', boingTone(3));
    playGameBeep(rig.player, 'click', { ...KEY_CLICK, gain: 0.5 });
    expect(peaks(rig)[0]).toBeCloseTo(PEAK_GAIN * GAME_SOUND_GAIN.boing, 12);
    expect(peaks(rig)[1]).toBeCloseTo(PEAK_GAIN * GAME_SOUND_GAIN.click * 0.5, 12);
    expect(rig.intervals).toHaveLength(2);
  });

  it('plays and reports nothing at volume 0', () => {
    const rig = createFakeBeepRig(0);
    playGamePhrase(rig.player, 'jingle', MAGIC_POT_JINGLE);
    playGameBeep(rig.player, 'boing', pickBoing(2));
    expect(rig.audio.oscillators).toHaveLength(0);
    expect(rig.intervals).toHaveLength(0);
    expect(rig.player.getVolume()).toBe(0);
  });

  it.each(PHRASES)('%s peaks at its kind share of the peak gain at full volume', (_name, kind, notes) => {
    const rig = createFakeBeepRig(1);
    playGamePhrase(rig.player, kind, notes);
    const p = peaks(rig);
    // Each note: a fundamental and its soft octave partial.
    for (let i = 0; i < p.length; i += 2) expect(p[i]! + p[i + 1]!).toBeLessThanOrEqual(PEAK_GAIN * GAME_SOUND_GAIN[kind] + EPS);
  });

  it('nothing is sharp: every note at C6 or above is a round sine, the music box plays sines, the Key_Click is a low short sine tick', () => {
    for (const [name, , notes] of PHRASES) {
      for (const note of notes) if (note.frequency >= 1046) expect(note.type ?? 'triangle', `${name} ${note.frequency}`).toBe('sine');
    }
    for (const melody of MELODIES) for (let k = 0; k < melody.phrases.length; k++) for (const note of phraseNotes(melody, k)) expect(note.type).toBe('sine');
    expect(KEY_CLICK.type).toBe('sine');
    expect(KEY_CLICK.frequency).toBeLessThan(1000);
    expect(KEY_CLICK.durationMs).toBeLessThanOrEqual(70);
    // The Ghost Hop jingle sits in the middle register, like the others.
    expect(Math.max(...GHOST_HOP_JINGLE.map((n) => n.frequency))).toBeLessThan(800);
  });
});

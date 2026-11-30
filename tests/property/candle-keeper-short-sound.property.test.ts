// A short sound is enough: with the console's default filters a 300-400 ms signal lights a lantern,
// also right after the previous lantern while its Float still runs, and in sound mode right after
// the lantern chime's mute window. The real SignalEngine and the shared beep player; no Phaser.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  CANDLE_KEEPER_JINGLE,
  FLOAT_MS,
  LANTERN_CHIME_MS,
  lanternChime,
  logic,
  ringFill,
  soundCues,
  type CandleKeeperState,
} from '../../apps/candle-keeper/logic';
import { createBeepPlayer } from '../../skeleton/src/console/beep';
import { DEFAULT_CONSOLE_SETTINGS } from '../../skeleton/src/settings/console-settings';
import { OWN_SOUND_MARGIN_MS, SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import { FakeAudioContext } from '../helpers/fake-audio-context';
import { NUM_RUNS } from '../helpers/candle-keeper-arbs';

/** The console's default filters: no acceptance delay, no ignore-repeat window, a 300 ms hold. */
const DEFAULT_FILTERS = {
  acceptanceDelayMs: DEFAULT_CONSOLE_SETTINGS.acceptanceDelayMs,
  ignoreRepeatMs: DEFAULT_CONSOLE_SETTINGS.ignoreRepeatMs,
  holdThresholdMs: DEFAULT_CONSOLE_SETTINGS.holdThresholdMs,
};

/** How long the microphone is ignored after a lantern chime starts: the chime plus the margin. */
const CHIME_MUTE_MS = LANTERN_CHIME_MS + OWN_SOUND_MARGIN_MS;

describe('Candle Keeper: a short sound is enough by default', () => {
  it('uses the shortest hold by default, and a chime short enough to hear the next sound soon', () => {
    expect(DEFAULT_FILTERS).toEqual({ acceptanceDelayMs: 0, ignoreRepeatMs: 0, holdThresholdMs: 300 });
    expect(LANTERN_CHIME_MS).toBeLessThanOrEqual(160);
    expect(CHIME_MUTE_MS).toBeLessThan(FLOAT_MS);
  });

  // Feature: candle-keeper, Property 24: A short sound lights a lantern at the default settings
  // **Validates: Requirements 25.1, 25.2, 25.3**
  it('lights one lantern for every 300-400 ms signal, whatever the gap after the chime and the frame times', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            on: fc.integer({ min: 300, max: 400 }),
            // From the end of the previous chime's mute window: at once (during the Float) or later.
            gap: fc.oneof(fc.constantFrom(1, FLOAT_MS - CHIME_MUTE_MS), fc.integer({ min: 1, max: 1500 })),
          }),
          { minLength: 1, maxLength: 12 },
        ),
        fc.array(fc.integer({ min: 8, max: 50 }), { minLength: 1, maxLength: 8 }),
        fc.boolean(), // in sound mode the game's own sound mutes the engine
        (sounds, frames, soundMode) => {
          const engine = new SignalEngine(DEFAULT_FILTERS);
          let state: CandleKeeperState = logic.create({
            ...DEFAULT_FILTERS,
            repetitionTarget: 100,
            language: 'en',
            stepReveal: 'letters',
          });
          let clock = 0;
          let frameIndex = 0;
          let muteEnd = Number.NEGATIVE_INFINITY;
          let pending: SignalEvent[] = [];

          const audio = new FakeAudioContext();
          const player = createBeepPlayer(1, { createContext: () => audio as unknown as AudioContext, now: () => clock });
          player.onSound(({ startMs, durationMs }) => {
            if (!soundMode) return;
            const end = startMs + durationMs + OWN_SOUND_MARGIN_MS;
            muteEnd = Math.max(muteEnd, end);
            pending.push(...engine.setMuteWindow(startMs, end));
          });

          const frame = (to: number): void => {
            const events = pending.concat(engine.advanceTo(to));
            pending = [];
            const prev = state;
            state = logic.update(prev, events, to - clock);
            clock = to;
            // The ring is full the moment the hold lights the lantern.
            if (state.litCount > prev.litCount) expect(ringFill(state)).toBe(1);
            const cues = soundCues(prev, state);
            if (cues.chime !== null) player.playPhrase(lanternChime(cues.chime));
            if (cues.jingle) player.playPhrase(CANDLE_KEEPER_JINGLE);
          };
          const waitTo = (until: number): void => {
            while (clock < until) frame(Math.min(until, clock + frames[frameIndex++ % frames.length]!));
          };

          sounds.forEach(({ on, gap }, k) => {
            // The next sound starts after the chime's mute window, `gap` ms later.
            waitTo(Math.max(clock + 1, muteEnd + gap));
            pending.push(...engine.setRaw(true, clock));
            waitTo(clock + on);
            pending.push(...engine.setRaw(false, clock));
            frame(clock + 1);
            expect(state.litCount, `sound ${k + 1}: ${on} ms, ${gap} ms after the mute`).toBe(k + 1);
            expect(state.openPress).toBeNull();
          });
        },
      ),
      NUM_RUNS,
    );
  });
});

// CANDLE KEEPER is completable with one on/off signal for every target and every filter setting.
// The real SignalEngine turns the on-periods into events; no Phaser is imported.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  CANDLE_KEEPER_JINGLE,
  CELEBRATION_MS,
  FLOAT_MS,
  lanternChime,
  logic,
  soundCues,
  type CandleKeeperState,
} from '../../apps/candle-keeper/logic';
import { createBeepPlayer } from '../../skeleton/src/console/beep';
import { OWN_SOUND_MARGIN_MS, SignalEngine, type SignalEvent } from '../../skeleton/src/engine';
import { FakeAudioContext } from '../helpers/fake-audio-context';
import {
  MIN_OFF_GAP_MS,
  NUM_RUNS,
  filtersArb,
  frameTimesArb,
  holdCount,
  nextHoldPeriod,
  rawStepArb,
  targetArb,
} from '../helpers/candle-keeper-arbs';

/** Throws with a message; cheaper than `expect` in the per-frame loop. */
function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

describe('Candle Keeper one-signal completion', () => {
  // Feature: candle-keeper, Property 1: Every run completes and becomes ready on one signal
  // **Validates: Requirements 4.11, 20.4, 20.5, 10.7**
  it('completes after exactly repetitionTarget holds and is ready within FLOAT_MS + CELEBRATION_MS after the last release', () => {
    fc.assert(
      fc.property(
        filtersArb,
        fc.oneof(fc.constantFrom(1, 100), fc.integer({ min: 1, max: 100 })),
        fc.constantFrom('none' as const, 'numbers' as const, 'letters' as const),
        fc.constantFrom('en' as const, 'pl' as const),
        fc.integer({ min: 0, max: 1500 }), // extra on-time past the hold
        fc.integer({ min: 0, max: 1500 }), // extra rest between on-periods
        frameTimesArb, // frame times of the fake clock
        fc.boolean(), // raw-change events wait for the next frame, as in the console
        (filters, target, stepReveal, language, extraOn, extraGap, frames, batchRaw) => {
          const engine = new SignalEngine(filters);
          let state: CandleKeeperState = logic.create({ ...filters, repetitionTarget: target, language, stepReveal });
          let clock = 0;
          let frameIndex = 0;
          let pending: SignalEvent[] = [];
          let holds = 0; // hold events received while not complete
          let holdsEmitted = 0;
          let lastProgress = logic.progress(state);

          const feed = (events: readonly SignalEvent[], dt: number): void => {
            const h = holdCount(events);
            holdsEmitted += h;
            if (!logic.isComplete(state)) holds += h;
            const before = state;
            state = logic.update(state, events, dt);
            // Exactly one lantern per hold: no penalty takes one away, no timer ends the run early.
            check(state.litCount >= before.litCount, 'litCount went down');
            check(state.litCount === Math.min(target, holds), `litCount ${state.litCount} != holds ${holds}`);
            check(logic.isComplete(state) === holds >= target, 'complete before or after the target-th hold');
            check(!logic.isReadyForSummary!(state) || logic.isComplete(state), 'ready before complete');
            const p = logic.progress(state);
            check(p >= lastProgress && p >= 0 && p <= 1, 'progress went down or out of range');
            lastProgress = p;
          };
          const frame = (to: number): void => {
            const events = pending.concat(engine.advanceTo(to));
            pending = [];
            feed(events, to - clock);
            clock = to;
          };
          const nextFrameTime = (): number => clock + frames[frameIndex++ % frames.length]!;
          const waitTo = (until: number): void => {
            while (clock < until) frame(Math.min(until, nextFrameTime()));
          };
          const raw = (on: boolean): void => {
            const events = engine.setRaw(on, clock);
            if (batchRaw) pending.push(...events);
            else feed(events, 0);
          };

          // Exactly repetitionTarget on-periods, each held past the acceptance delay plus the hold threshold.
          let lastPress = Number.NEGATIVE_INFINITY;
          let lastOff = -MIN_OFF_GAP_MS;
          for (let i = 0; i < target; i++) {
            check(!logic.isComplete(state), 'complete before the last on-period');
            const period = nextHoldPeriod(filters, lastPress, lastOff, extraGap, extraOn);
            waitTo(period.onAt);
            raw(true);
            waitTo(period.offAt);
            raw(false);
            lastPress = period.pressAt;
            lastOff = period.offAt;
          }
          // A queued last release reaches the game in the next frame.
          if (pending.length > 0) frame(nextFrameTime());

          expect(holdsEmitted).toBe(target);
          expect(engine.pressCount).toBe(target);
          expect(logic.isComplete(state)).toBe(true);
          expect(logic.progress(state)).toBe(1);
          expect(state.openPress).toBeNull();

          // No further signal: frames of game time only. Ready once FLOAT_MS + CELEBRATION_MS have passed.
          let sinceRelease = 0;
          while (sinceRelease < FLOAT_MS + CELEBRATION_MS) {
            const before = clock;
            frame(nextFrameTime());
            sinceRelease += clock - before;
          }
          expect(logic.isReadyForSummary!(state)).toBe(true);
          expect(state.litCount).toBe(target);
        },
      ),
      NUM_RUNS,
    );
  });
});

describe('Candle Keeper sound and the signal engine', () => {
  // Feature: candle-keeper, Property 19: The game's own sound never ends a hold
  // **Validates: Requirements 13.12**
  it('with a mute window from each cue start to 150 ms after its end, every release still comes at a raw change to off', () => {
    fc.assert(
      fc.property(
        filtersArb,
        targetArb,
        fc.array(rawStepArb, { maxLength: 40 }), // a random raw timeline first
        fc.integer({ min: 0, max: 8 }), // then clean holds: chimes, the last lantern, the Finale, presses after it
        fc.integer({ min: 1, max: 900 }), // the rest between the clean holds
        frameTimesArb, // frame times of the fake clock
        fc.boolean(), // raw-change events wait for the next frame, as in the console
        (filters, target, timeline, cleanHolds, gap, frames, batchRaw) => {
          const engine = new SignalEngine(filters);
          let state: CandleKeeperState = logic.create({ ...filters, repetitionTarget: target, language: 'en', stepReveal: 'none' });
          let clock = 0;
          let frameIndex = 0;
          let pending: SignalEvent[] = [];
          let presses = 0;
          let releases = 0;
          let lastPress = Number.NEGATIVE_INFINITY;
          let muteEnd = Number.NEGATIVE_INFINITY;

          /** Counts the engine's events; a release must come from a raw change to off at `offAt`. */
          const tally = (events: readonly SignalEvent[], offAt: number | null, source: string): void => {
            for (const e of events) {
              if (e.type === 'press') {
                presses += 1;
                lastPress = e.timestamp;
              } else if (e.type === 'release') {
                releases += 1;
                check(offAt !== null && e.timestamp === offAt, `a release at ${e.timestamp} came from ${source}`);
              }
            }
          };

          // The console's wiring: the shared beep player reports one interval per cue, and the
          // engine is muted from its start to OWN_SOUND_MARGIN_MS (150 ms) after its end.
          const audio = new FakeAudioContext();
          const player = createBeepPlayer(1, { createContext: () => audio as unknown as AudioContext, now: () => clock });
          player.onSound(({ startMs, durationMs }) => {
            const end = startMs + durationMs + OWN_SOUND_MARGIN_MS;
            muteEnd = Math.max(muteEnd, end);
            const events = engine.setMuteWindow(startMs, end);
            tally(events, null, `the game's sound at ${startMs}`);
            pending.push(...events);
          });

          const feed = (events: readonly SignalEvent[], dt: number): void => {
            const prev = state;
            state = logic.update(prev, events, dt);
            const cues = soundCues(prev, state);
            if (cues.chime !== null) player.playPhrase(lanternChime(cues.chime));
            if (cues.jingle) player.playPhrase(CANDLE_KEEPER_JINGLE);
          };
          const frame = (to: number): void => {
            const dt = to - clock;
            clock = to;
            const advanced = engine.advanceTo(to);
            tally(advanced, null, 'advanceTo');
            const events = pending.concat(advanced);
            pending = [];
            feed(events, dt);
          };
          const nextFrameTime = (): number => clock + frames[frameIndex++ % frames.length]!;
          const waitTo = (until: number): void => {
            while (clock < until) frame(Math.min(until, nextFrameTime()));
          };
          const raw = (on: boolean): void => {
            const events = engine.setRaw(on, clock);
            tally(events, on ? null : clock, on ? 'a raw change to on' : 'a raw change to off');
            if (batchRaw) pending.push(...events);
            else feed(events, 0);
          };

          // 1. A random raw timeline.
          for (const step of timeline) {
            waitTo(clock + step.dt);
            raw(step.on);
          }
          // 2. Clean holds: on `gap` ms after the off (and past the ignore-repeat window), held past the
          //    acceptance delay plus the hold threshold. A short gap presses again during a Float.
          raw(false);
          let lastOff = clock;
          for (let i = 0; i < cleanHolds; i++) {
            const onAt = Math.max(lastOff + gap, lastPress + filters.ignoreRepeatMs);
            waitTo(onAt);
            raw(true);
            waitTo(onAt + filters.acceptanceDelayMs + filters.holdThresholdMs + 1);
            raw(false);
            lastOff = clock;
          }
          // 3. Let the Finale, the celebration and every mute window end, then turn the signal off.
          waitTo(Math.max(clock + FLOAT_MS + CELEBRATION_MS, muteEnd) + 1);
          raw(false);
          if (pending.length > 0) frame(nextFrameTime());

          // Every accepted press got its release at a raw change to off: no sound ended one.
          expect(releases).toBe(presses);
          expect(state.openPress).toBeNull();
        },
      ),
      NUM_RUNS,
    );
  });
});

import { describe, expect, it } from 'vitest';
import {
  CATCH_CHIME_MS,
  CEILING_PX,
  CELEBRATION_MS,
  FINALE_GLIDE_MS,
  GHOST_GLIDE_JINGLE,
  GHOST_RADIUS,
  HIGH_LEVEL,
  LANTERN_LEVELS,
  LOW_LEVEL,
  MAX_GLOW_PX,
  MIN_GLOW_PX,
  MIN_LIFT_PX,
  SPAWN_DX,
  SUBSTEP_MS,
  WAIT_DX,
  catchChime,
  createGhostGlide,
  flightPxSForSpeed,
  glowPxForWindow,
  inReach,
  isGrounded,
  lanternLabel,
  lanternLevel,
  logic,
  risePxSForThreshold,
  soundCues,
  touches,
  type GhostGlideState,
} from '../../apps/ghost-glide/logic';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GameSettings } from '../../skeleton/src/cartridge';
import type { SignalEvent } from '../../skeleton/src/engine';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';
import { EN_ALPHABET, PL_ALPHABET } from '../../skeleton/src/index';

const BASE: GameSettings = {
  repetitionTarget: 4,
  acceptanceDelayMs: 0,
  ignoreRepeatMs: 0,
  holdThresholdMs: 300,
  language: 'en',
  stepReveal: 'letters',
};

const press: SignalEvent = { type: 'press', timestamp: 0 };
const release: SignalEvent = { type: 'release', timestamp: 0 };

/** Runs `ms` of game time in 16-ms frames with no events. */
function run(state: GhostGlideState, ms: number): GhostGlideState {
  let s = state;
  for (let t = 0; t < ms; t += 16) s = logic.update(s, [], Math.min(16, ms - t));
  return s;
}

/** Runs until `done` holds (or `limit` ms pass), in 16-ms frames; returns the state and the time taken. */
function runUntil(state: GhostGlideState, done: (s: GhostGlideState) => boolean, limit = 60_000): { s: GhostGlideState; ms: number } {
  let s = state;
  let ms = 0;
  while (!done(s) && ms < limit) {
    s = logic.update(s, [], 16);
    ms += 16;
  }
  return { s, ms };
}

/** A fresh run whose first lantern has passed the resting ghost, turned back and waits over it. */
function waitingRun(settings: GameSettings = BASE): GhostGlideState {
  return runUntil(createGhostGlide(settings), (s) => s.lantern?.phase === 'wait' && s.lantern.height === LOW_LEVEL).s;
}

describe('ghost-glide cartridge', () => {
  it('has a valid manifest with EN and PL text, the three best signals and its label picture', () => {
    const data: unknown = JSON.parse(readFileSync(resolve(__dirname, '../../apps/ghost-glide/cartridge.json'), 'utf8'));
    const result = validateManifest(data);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.manifest.id).toBe('ghost-glide');
    expect(result.manifest.title).toEqual({ en: 'Ghost Glide', pl: 'Lot Duszka' });
    expect(result.manifest.therapyGoal).toEqual({ en: 'Holding and timing', pl: 'Utrzymanie i wyczucie czasu' });
    expect(result.manifest.bestSignals).toEqual(['press', 'sound', 'blow']);
    expect(result.manifest.labelArt).toBe('glide');
  });
});

describe('ghost-glide settings', () => {
  it('the Timing window sets the glow radius: 20 px at 20 %, 30 px at 100 %, 25 px by default', () => {
    expect(glowPxForWindow(20)).toBe(MIN_GLOW_PX);
    expect(glowPxForWindow(100)).toBe(MAX_GLOW_PX);
    expect(glowPxForWindow(60)).toBe(25);
    expect(glowPxForWindow(undefined)).toBe(25);
    expect(glowPxForWindow(5)).toBe(MIN_GLOW_PX);
    expect(glowPxForWindow(500)).toBe(MAX_GLOW_PX);
    expect(glowPxForWindow(Number.NaN)).toBe(25);
  });

  it('the hold threshold sets the rise: 40 px/s for short thresholds, about 21 px/s at 5 s', () => {
    expect(risePxSForThreshold(300)).toBe(40);
    expect(risePxSForThreshold(2000)).toBe(40);
    expect(risePxSForThreshold(5000)).toBeCloseTo(HIGH_LEVEL / 5, 6);
    expect(risePxSForThreshold(Number.NaN)).toBe(40);
  });

  it('the game speed sets the flight: 44 px/s at 100 %, clamped to 40-160 %', () => {
    expect(flightPxSForSpeed(undefined)).toBe(44);
    expect(flightPxSForSpeed(100)).toBe(44);
    expect(flightPxSForSpeed(40)).toBeCloseTo(17.6, 6);
    expect(flightPxSForSpeed(160)).toBeCloseTo(70.4, 6);
    expect(flightPxSForSpeed(10)).toBeCloseTo(17.6, 6);
    expect(flightPxSForSpeed(999)).toBeCloseTo(70.4, 6);
  });

  it('the lanterns float in a calm wave: low, middle, high, middle, then again', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(lanternLevel)).toEqual([50, 78, 106, 78, 50, 78, 106, 78]);
    expect(LANTERN_LEVELS[0]).toBe(LOW_LEVEL);
    expect(LANTERN_LEVELS[2]).toBe(HIGH_LEVEL);
  });

  it('a run starts with the ghost resting and lantern 1 just past the right edge, low', () => {
    const s = createGhostGlide(BASE);
    expect(s.height).toBe(0);
    expect(isGrounded(s)).toBe(true);
    expect(s.lantern).toEqual({ index: 1, dx: SPAWN_DX, height: LOW_LEVEL, phase: 'approach' });
    expect(logic.progress(s)).toBe(0);
    expect(createGhostGlide({ ...BASE, repetitionTarget: 0 }).target).toBe(1);
    expect(createGhostGlide({ ...BASE, repetitionTarget: 400 }).target).toBe(100);
  });
});

describe('ghost-glide flying', () => {
  it('a tap lifts the ghost at least MIN_LIFT_PX, then it glides down and lands softly', () => {
    let s = logic.update(createGhostGlide(BASE), [press, release], 16);
    let top = 0;
    for (let t = 0; t < 4000; t += 16) {
      s = logic.update(s, [], 16);
      top = Math.max(top, s.height);
    }
    expect(top).toBeGreaterThanOrEqual(MIN_LIFT_PX);
    expect(top).toBeLessThan(MIN_LIFT_PX + 10);
    expect(s.height).toBe(0);
    expect(isGrounded(s)).toBe(true);
  });

  it('holding climbs to the ceiling and stays under it; letting go brings the ghost down', () => {
    let s = logic.update(createGhostGlide(BASE), [press], 0);
    s = run(s, 6000);
    expect(s.height).toBe(CEILING_PX);
    s = logic.update(s, [release], 0);
    s = run(s, 1000);
    expect(s.height).toBeLessThan(CEILING_PX);
    s = run(s, 8000);
    expect(s.height).toBe(0);
  });

  it('a longer hold threshold makes the climb slower', () => {
    const climb = (holdThresholdMs: number): number => run(logic.update(createGhostGlide({ ...BASE, holdThresholdMs }), [press], 0), 2000).height;
    expect(climb(5000)).toBeLessThan(climb(300));
  });

  it('time in one long update moves the world exactly as the same time in 20-ms frames', () => {
    const start = logic.update(createGhostGlide(BASE), [press], 0);
    let small = start;
    for (let i = 0; i < 150; i++) small = logic.update(small, [], SUBSTEP_MS);
    const big = logic.update(start, [], 150 * SUBSTEP_MS);
    expect(big).toEqual(small);
  });

  it('a non-finite or negative elapsed time moves nothing', () => {
    const s = createGhostGlide(BASE);
    for (const dt of [Number.NaN, -50, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]) {
      const next = logic.update(s, [], dt);
      expect(next.flownPx).toBe(0);
      expect(next.lantern).toEqual(s.lantern);
    }
  });

  it('the flight follows the game speed', () => {
    expect(run(createGhostGlide({ ...BASE, speed: 160 }), 1000).flownPx).toBeGreaterThan(run(createGhostGlide({ ...BASE, speed: 40 }), 1000).flownPx);
  });
});

describe('ghost-glide lanterns', () => {
  it('the glow is the window: a resting ghost never touches a lantern at any level, whatever the glow', () => {
    for (let glow = MIN_GLOW_PX; glow <= MAX_GLOW_PX; glow++) {
      for (const level of LANTERN_LEVELS) {
        for (let dx = -50; dx <= 50; dx++) expect(touches(0, { dx, height: level }, glow)).toBe(false);
      }
      // The ghost at its ceiling reaches the highest lantern, and a tap's lift reaches a waiting low one.
      expect(touches(CEILING_PX, { dx: 0, height: HIGH_LEVEL }, glow)).toBe(true);
      expect(touches(MIN_LIFT_PX, { dx: WAIT_DX, height: LOW_LEVEL }, glow)).toBe(true);
      // The edge of the window: the glow disc touching the ghost's body disc.
      const reach = glow + GHOST_RADIUS;
      expect(touches(40, { dx: reach, height: 40 }, glow)).toBe(true);
      expect(touches(40, { dx: reach + 0.01, height: 40 }, glow)).toBe(false);
    }
  });

  it('with no signal the lantern passes (a try), turns back and waits over the resting ghost: nothing is caught', () => {
    const s = run(createGhostGlide(BASE), 60_000);
    expect(s.caught).toBe(0);
    expect(s.missTotal).toBe(1);
    expect(s.lantern).toMatchObject({ index: 1, dx: WAIT_DX, height: LOW_LEVEL, phase: 'wait' });
    expect(s.height).toBe(0);
    expect(inReach(s)).toBe(true);
  });

  it('a waiting lantern is caught by one tap, and the count, the progress and the chime follow', () => {
    let s = waitingRun();
    s = logic.update(s, [press, release], 0);
    const { s: caught } = runUntil(s, (x) => x.caught === 1, 3000);
    expect(caught.caught).toBe(1);
    expect(caught.lantern).toBeNull();
    expect(caught.armed).toBe(false);
    expect(caught.chimeDue).toBe(1);
    expect(caught.lastCatch).toMatchObject({ index: 1 });
    expect(logic.progress(caught)).toBe(0.25);
    expect(logic.repetitions!(caught)).toBe(1);
  });

  it('one lantern per press: a long hold at the ceiling catches one lantern, never two', () => {
    let s = logic.update(createGhostGlide({ ...BASE, repetitionTarget: 10 }), [press], 0);
    s = run(s, 120_000);
    expect(s.caught).toBe(1);
    // The next lantern waits for a new press (or the landing): none floats in while the press stays open.
    expect(s.lantern).toBeNull();
    s = logic.update(s, [release], 0);
    s = runUntil(s, (x) => x.lantern !== null, 20_000).s;
    expect(s.height).toBe(0);
    expect(s.lantern).toMatchObject({ index: 2, height: 78, phase: 'approach' });
    expect(s.lantern!.dx).toBeGreaterThan(SPAWN_DX - 2);
  });

  it('the next lantern floats in at once when a new press comes before the ghost lands', () => {
    let s = waitingRun();
    s = logic.update(s, [press], 0);
    s = runUntil(s, (x) => x.caught === 1, 3000).s;
    s = run(logic.update(s, [release], 0), 200);
    expect(s.lantern).toBeNull();
    expect(s.height).toBeGreaterThan(0);
    s = logic.update(s, [press], 16);
    s = logic.update(s, [], 16);
    expect(s.lantern?.index).toBe(2);
  });

  it('the chime waits for the release: no sound starts while a press is open', () => {
    let s = waitingRun();
    s = logic.update(s, [press], 0);
    let prev = s;
    while (s.caught === 0) {
      prev = s;
      s = logic.update(s, [], 16);
      expect(soundCues(prev, s)).toEqual({ chime: null, jingle: false });
    }
    expect(s.pendingChime).toBe(1);
    expect(s.chimeDue).toBeNull();
    s = run(s, 500);
    expect(s.pendingChime).toBe(1);
    const released = logic.update(s, [release], 0);
    expect(released.chimeDue).toBe(1);
    expect(soundCues(s, released)).toEqual({ chime: 1, jingle: false });
    expect(logic.update(released, [], 16).chimeDue).toBeNull();
  });

  it('the inReach cue: off far away, on over the ghost column, and steady once the lantern turned back', () => {
    const far = createGhostGlide(BASE);
    expect(inReach(far)).toBe(false);
    const glow = far.glowPx;
    let s = far;
    let switches = 0;
    let last = inReach(s);
    for (let t = 0; t < 20_000; t += 16) {
      s = logic.update(s, [], 16);
      if (inReach(s) !== last) switches += 1;
      last = inReach(s);
      if (s.lantern !== null && s.lantern.phase === 'approach') expect(inReach(s)).toBe(Math.abs(s.lantern.dx) <= glow + GHOST_RADIUS);
    }
    expect(switches).toBe(1);
    expect(inReach(s)).toBe(true);
  });
});

describe('ghost-glide finale', () => {
  /** Catches every lantern of a run with one press each, and releases after the last. */
  function playToTheEnd(settings: GameSettings): GhostGlideState {
    let s = createGhostGlide(settings);
    while (!logic.isComplete(s)) {
      s = runUntil(s, (x) => x.lantern?.phase === 'wait', 60_000).s;
      s = logic.update(s, [press, release], 0);
      s = runUntil(s, (x) => x.lantern === null || logic.isComplete(x), 5000).s;
      if (!logic.isComplete(s)) s = runUntil(s, (x) => x.lantern !== null, 20_000).s;
    }
    return s;
  }

  it('the last lantern starts the finale: the jingle once, the flight slows to a stop, the summary after 3 s', () => {
    const s = playToTheEnd({ ...BASE, repetitionTarget: 2 });
    expect(s.caught).toBe(2);
    expect(s.finaleStarted).toBe(true);
    expect(s.readyForSummary).toBe(false);
    let x = run(s, FINALE_GLIDE_MS + 100);
    const stopped = x.flownPx;
    x = run(x, 500);
    expect(x.flownPx).toBe(stopped);
    expect(x.jingleDue).toBe(false);
    x = run(x, CELEBRATION_MS);
    expect(logic.isReadyForSummary!(x)).toBe(true);
    expect(logic.progress(x)).toBe(1);
    expect(logic.repetitions!(x)).toBe(2);
  });

  it('the finale waits for the release when the last lantern is caught during a hold, and plays no chime for it', () => {
    let s = waitingRun({ ...BASE, repetitionTarget: 1 });
    s = logic.update(s, [press], 0);
    s = runUntil(s, (x) => x.caught === 1, 3000).s;
    s = run(s, 2000);
    expect(s.finaleStarted).toBe(false);
    expect(s.pendingChime).toBeNull();
    const released = logic.update(s, [release], 0);
    expect(released.finaleStarted).toBe(true);
    expect(released.jingleDue).toBe(true);
    expect(soundCues(s, released)).toEqual({ chime: null, jingle: true });
  });

  it('a press during the finale makes the summary ready at once and counts nothing', () => {
    const s = playToTheEnd({ ...BASE, repetitionTarget: 1 });
    const pressed = logic.update(run(s, 500), [press], 0);
    expect(pressed.readyForSummary).toBe(true);
    expect(pressed.caught).toBe(1);
  });
});

describe('ghost-glide labels and sound', () => {
  it('with the voice every lantern shows the next letter of the console language', () => {
    const en = createGhostGlide({ ...BASE, stepReveal: 'none', promptLetters: true });
    expect([1, 2, 3, 26, 27].map((i) => lanternLabel(en, i))).toEqual(['A', 'B', 'C', 'Z', 'A']);
    const pl = createGhostGlide({ ...BASE, language: 'pl', stepReveal: 'numbers', promptLetters: true });
    expect(PL_ALPHABET.map((_, i) => lanternLabel(pl, i + 1))).toEqual([...PL_ALPHABET]);
    expect(EN_ALPHABET).toHaveLength(26);
  });

  it('without the voice a lantern shows the step reveal, or a face for none', () => {
    expect(lanternLabel(createGhostGlide({ ...BASE, stepReveal: 'numbers' }), 12)).toBe('12');
    expect(lanternLabel(createGhostGlide({ ...BASE, stepReveal: 'letters' }), 3)).toBe('C');
    expect(lanternLabel(createGhostGlide({ ...BASE, stepReveal: 'none' }), 3)).toBe('');
  });

  it('the chime rises with the count, soft and short; the jingle is at most 8 notes and 2.5 s', () => {
    const notes = catchChime(1);
    expect(notes).toHaveLength(2);
    expect(Math.max(...notes.map((n) => n.startMs + n.durationMs))).toBe(CATCH_CHIME_MS);
    expect(catchChime(2)[0]!.frequency).toBeGreaterThan(catchChime(1)[0]!.frequency);
    expect(catchChime(9)[0]!.frequency).toBe(catchChime(1)[0]!.frequency);
    for (const n of [...notes, ...GHOST_GLIDE_JINGLE]) expect(['sine', 'triangle']).toContain(n.type);
    expect(GHOST_GLIDE_JINGLE.length).toBeLessThanOrEqual(8);
    expect(Math.max(...GHOST_GLIDE_JINGLE.map((n) => n.startMs + n.durationMs))).toBeLessThanOrEqual(2500);
  });

  it('no cue when nothing happened between two states', () => {
    const s = createGhostGlide(BASE);
    expect(soundCues(s, s)).toEqual({ chime: null, jingle: false });
  });
});

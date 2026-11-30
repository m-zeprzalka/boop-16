import { describe, expect, it } from 'vitest';
import {
  BREW_MS,
  FINALE_MS,
  INTO_POT_MS,
  THINK_MS,
  WAIT_AFTER_MISSES,
  WISH_ORDER,
  createPotionPot,
  dwellFor,
  dwellForSpeed,
  helpLevel,
  ingredientInitial,
  isWaiting,
  landedCount,
  logic,
  optionCount,
  roundSetup,
  soundCues,
  splashChime,
  tagFor,
  wishOf,
  wishWord,
  POTION_JINGLE,
  type PotionPotState,
} from '../../apps/potion-pot/logic';
import type { GameSettings } from '../../skeleton/src/cartridge';
import type { SignalEvent } from '../../skeleton/src/engine';

const BASE: GameSettings = {
  repetitionTarget: 3,
  acceptanceDelayMs: 0,
  ignoreRepeatMs: 0,
  holdThresholdMs: 300,
  language: 'en',
  stepReveal: 'none',
};

const PRESS: SignalEvent = { type: 'press', timestamp: 0 };

function make(overrides: Partial<GameSettings> = {}): PotionPotState {
  return createPotionPot({ ...BASE, ...overrides });
}

/** Lets `ms` pass in frames of 16 ms with no signal. */
function wait(state: PotionPotState, ms: number): PotionPotState {
  let s = state;
  for (let t = 0; t < ms; t += 16) s = logic.update(s, [], Math.min(16, ms - t));
  return s;
}

const press = (state: PotionPotState): PotionPotState => logic.update(state, [PRESS], 0);

/** Waits until the wanted slot is lit (at most a few scan cycles), with no signal. */
function waitForWanted(state: PotionPotState): PotionPotState {
  let s = state;
  for (let i = 0; i < 2000 && !(s.phase === 'scan' && s.lit === s.wanted); i++) s = logic.update(s, [], 16);
  return s;
}

/** Waits until a slot other than the wanted one is lit. */
function waitForOther(state: PotionPotState): PotionPotState {
  let s = state;
  for (let i = 0; i < 2000 && !(s.phase === 'scan' && s.lit !== s.wanted && s.lit >= 0); i++) s = logic.update(s, [], 16);
  return s;
}

describe('potion-pot logic: create and rounds', () => {
  it('starts thinking of the first wish, nothing lit, two open slots, plain water in the pot', () => {
    const s = make();
    expect(s.phase).toBe('think');
    expect(s.lit).toBe(-1);
    expect(s.shelf).toHaveLength(2);
    expect(wishOf(s)).toBe('pumpkin');
    expect(s.wanted).toBe(1);
    expect(s.potion).toBe('water');
    expect(logic.progress(s)).toBe(0);
    expect(logic.isComplete(s)).toBe(false);
  });

  it('clamps the target to 1..100', () => {
    expect(make({ repetitionTarget: 0 }).target).toBe(1);
    expect(make({ repetitionTarget: 500 }).target).toBe(100);
    expect(make({ repetitionTarget: Number.NaN }).target).toBe(1);
  });

  it('opens two slots for the first two wishes, three for the next two, then four', () => {
    expect([0, 1, 2, 3, 4, 5, 10, 99].map(optionCount)).toEqual([2, 2, 3, 3, 4, 4, 4, 4]);
  });

  it('follows the wish order, so two wishes in a row always differ', () => {
    const wishes = Array.from({ length: 12 }, (_, r) => {
      const { shelf, wanted } = roundSetup(r, 'en');
      return shelf[wanted];
    });
    expect(wishes.slice(0, 6)).toEqual([...WISH_ORDER]);
    for (let r = 1; r < wishes.length; r++) expect(wishes[r]).not.toBe(wishes[r - 1]);
  });

  it('never puts two ingredients with the same first letter on one shelf', () => {
    for (const language of ['en', 'pl'] as const) {
      for (let r = 0; r < 60; r++) {
        const { shelf } = roundSetup(r, language);
        const initials = shelf.map((k) => ingredientInitial(k, language));
        expect(new Set(initials).size, `${language} ${r}`).toBe(shelf.length);
      }
    }
    expect(ingredientInitial('acorn', 'pl')).toBe('Ż');
    expect(ingredientInitial('star', 'pl')).toBe('G');
  });
});

describe('potion-pot logic: the scan', () => {
  it('follows the game speed: 2,000 ms at 100 %, 5,000 at 40 %, 1,250 at 160 %, clamped', () => {
    expect(dwellForSpeed(100)).toBe(2000);
    expect(dwellForSpeed(undefined)).toBe(2000);
    expect(dwellForSpeed(Number.NaN)).toBe(2000);
    expect(dwellForSpeed(40)).toBe(5000);
    expect(dwellForSpeed(10)).toBe(5000);
    expect(dwellForSpeed(160)).toBe(1250);
    expect(dwellForSpeed(1000)).toBe(1250);
    expect(make({ speed: 50 }).dwellMs).toBe(4000);
  });

  it('lights the leftmost slot after the think, moves right every dwell and wraps', () => {
    let s = logic.update(make(), [], THINK_MS - 1);
    expect(s.lit).toBe(-1);
    s = logic.update(s, [], 1);
    expect(s.phase).toBe('scan');
    expect(s.lit).toBe(0);
    s = logic.update(s, [], 1999);
    expect(s.lit).toBe(0);
    s = logic.update(s, [], 1);
    expect(s.lit).toBe(1);
    s = logic.update(s, [], 2000);
    expect(s.lit).toBe(0);
  });

  it('crosses many slots in one long elapsed time, and stays cheap for a huge one', () => {
    const s = logic.update(make(), [], THINK_MS + 3 * 2000 + 10);
    expect(s.lit).toBe(1);
    const huge = logic.update(make({ speed: 160 }), [], 1e12);
    expect(huge.phase).toBe('scan');
    expect(huge.lit).toBeGreaterThanOrEqual(0);
    expect(huge.lit).toBeLessThan(huge.shelf.length);
  });
});

describe('potion-pot logic: choosing', () => {
  it('a press while the wish is lit puts it in the pot; the potion takes its colour as it lands', () => {
    let s = waitForWanted(make());
    s = press(s);
    expect(s.brewed).toBe(1);
    expect(logic.repetitions!(s)).toBe(1);
    expect(s.phase).toBe('brew');
    expect(s.picked).toBe(1);
    expect(s.lit).toBe(-1);
    expect(landedCount(s)).toBe(0);
    s = logic.update(s, [], INTO_POT_MS - 1);
    expect(s.potion).toBe('water');
    s = logic.update(s, [], 1);
    expect(s.potion).toBe('pumpkin');
    expect(landedCount(s)).toBe(1);
    s = logic.update(s, [], BREW_MS - INTO_POT_MS);
    expect(s.phase).toBe('think');
    expect(s.round).toBe(1);
    expect(wishOf(s)).toBe('apple');
    expect(s.picked).toBe(-1);
    expect(s.misses).toBe(0);
  });

  it('a press on another slot is a try: it wiggles and stays, nothing is taken away', () => {
    let s = waitForOther(make());
    const lit = s.lit;
    s = press(s);
    expect(s.brewed).toBe(0);
    expect(s.phase).toBe('scan');
    expect(s.misses).toBe(1);
    expect(s.missTotal).toBe(1);
    expect(s.missSlot).toBe(lit);
    expect(helpLevel(s)).toBe(1);
    expect(logic.progress(s)).toBe(0);
  });

  it('judges the slot that was lit when the signal started (the acceptance delay taken back)', () => {
    // Slot 0 is lit 1,000..3,000 ms, the wish (slot 1) 3,000..5,000 ms, slot 0 again from 5,000 ms.
    const start = make({ acceptanceDelayMs: 1000 });
    const late = press(logic.update(start, [], 5500));
    expect(late.brewed).toBe(1); // lit now: slot 0; lit at 4,500 ms: the wish
    const early = press(logic.update(start, [], 3500));
    expect(early.brewed).toBe(0); // lit now: the wish; lit at 2,500 ms: slot 0
    expect(early.missSlot).toBe(0);
  });

  it('ignores a press while thinking, one that started before the scan, and presses while brewing', () => {
    expect(press(make()).misses).toBe(0);
    const before = press(logic.update(make({ acceptanceDelayMs: 2000 }), [], 2500));
    expect(before.misses).toBe(0);
    expect(before.brewed).toBe(0);
    let s = press(waitForWanted(make()));
    s = press(logic.update(s, [], 100));
    expect(s.brewed).toBe(1);
    expect(s.missTotal).toBe(0);
  });

  it('ignores release and hold', () => {
    const s = waitForWanted(make());
    const after = logic.update(s, [{ type: 'release', timestamp: 0 }, { type: 'hold', timestamp: 0 }], 0);
    expect(after.brewed).toBe(0);
    expect(after.misses).toBe(0);
  });
});

describe('potion-pot logic: the help', () => {
  it('after two misses the light stays twice as long on the wish', () => {
    let s = make();
    s = press(waitForOther(s));
    s = logic.update(s, [], 2000);
    s = press(waitForOther(s));
    expect(s.misses).toBe(2);
    expect(dwellFor(s, s.wanted)).toBe(4000);
    expect(dwellFor(s, (s.wanted + 1) % s.shelf.length)).toBe(2000);
    s = waitForWanted(s);
    s = logic.update(s, [], 3900);
    expect(s.lit).toBe(s.wanted);
  });

  it('after three misses the light goes to the wish and waits there; the next press picks it', () => {
    let s = make();
    for (let i = 0; i < WAIT_AFTER_MISSES; i++) {
      s = press(waitForOther(s));
      if (i < WAIT_AFTER_MISSES - 1) s = logic.update(s, [], 2000);
    }
    expect(isWaiting(s)).toBe(true);
    expect(helpLevel(s)).toBe(3);
    expect(s.lit).toBe(s.wanted);
    s = logic.update(s, [], 600_000);
    expect(s.lit).toBe(s.wanted);
    s = press(s);
    expect(s.brewed).toBe(1);
  });
});

describe('potion-pot logic: the finale', () => {
  it('the last pick completes the run; the finale plays after the brew, then the summary may show', () => {
    let s = make({ repetitionTarget: 1 });
    s = press(waitForWanted(s));
    expect(logic.isComplete(s)).toBe(true);
    expect(logic.progress(s)).toBe(1);
    expect(logic.isReadyForSummary!(s)).toBe(false);
    s = logic.update(s, [], BREW_MS);
    expect(s.phase).toBe('finale');
    s = press(logic.update(s, [], FINALE_MS - 1));
    expect(logic.isReadyForSummary!(s)).toBe(false);
    expect(s.brewed).toBe(1);
    s = logic.update(s, [], 1);
    expect(logic.isReadyForSummary!(s)).toBe(true);
  });
});

describe('potion-pot logic: labels and words', () => {
  it('labels the cubbies with first letters or numbers, and shows the word to say', () => {
    const letters = make({ stepReveal: 'letters' });
    expect(letters.shelf.map((_, i) => tagFor(letters, i))).toEqual(letters.shelf.map((k) => ingredientInitial(k, 'en')));
    expect(tagFor(letters, letters.wanted)).toBe('P');
    expect(tagFor(make({ stepReveal: 'letters', language: 'pl' }), 1)).toBe('D');
    const numbers = make({ stepReveal: 'numbers' });
    expect(numbers.shelf.map((_, i) => tagFor(numbers, i))).toEqual(['1', '2']);
    expect(tagFor(make(), 0)).toBe('');
    expect(wishWord(make())).toBe('');
    expect(wishWord(make({ promptLetters: true }))).toBe('pumpkin');
    expect(wishWord(make({ promptLetters: true, language: 'pl' }))).toBe('dynia');
  });
});

describe('potion-pot logic: sound', () => {
  it('a boing at the pick, a splash as it lands, the jingle as the finale starts; nothing for a miss', () => {
    let s = make({ repetitionTarget: 1 });
    const miss = press(waitForOther(s));
    expect(soundCues(waitForOther(s), miss)).toEqual({ boing: null, splash: null, jingle: false });
    s = waitForWanted(s);
    const picked = press(s);
    expect(soundCues(s, picked)).toEqual({ boing: 1, splash: null, jingle: false });
    const landed = logic.update(picked, [], INTO_POT_MS);
    expect(soundCues(picked, landed).splash).toBe(1);
    const finale = logic.update(landed, [], BREW_MS);
    expect(soundCues(landed, finale).jingle).toBe(true);
    // Several updates between two frames still give every cue once.
    expect(soundCues(s, finale)).toEqual({ boing: 1, splash: 1, jingle: true });
  });

  it('keeps the sounds soft and short', () => {
    for (const note of [...splashChime(3), ...POTION_JINGLE]) {
      expect(['sine', 'triangle']).toContain(note.type);
    }
    expect(POTION_JINGLE.length).toBeLessThanOrEqual(8);
    const end = Math.max(...POTION_JINGLE.map((n) => n.startMs + n.durationMs));
    expect(end).toBeLessThanOrEqual(2500);
  });
});

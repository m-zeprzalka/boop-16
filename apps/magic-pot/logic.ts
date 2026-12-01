/**
 * MAGIC POT game logic. Pure: no Phaser, no DOM, no clock.
 *
 * Therapy goal: choosing by scanning, the skill behind single-switch
 * communication. The ghost wishes for an ingredient (the Wish); two to four
 * ingredients stand in the open cubbies of a cupboard (the slots, left to
 * right); a light moves from slot to slot, `dwellMs` on each (from the
 * therapist's game speed). A `press` picks the slot that was lit when the
 * signal started (the acceptance delay is taken back): the Wish goes into the
 * pot (one repetition) and the next Wish follows; another ingredient is a
 * try with no penalty. `release` and `hold` do nothing.
 *
 * Always completable with one signal, for any filters and any rhythm: after
 * one miss the Wish shines (drawn by the scene), after two the light stays
 * twice as long on it, and after three the light goes to it and stays there,
 * so the next press picks it. The help never picks a slot that was not lit.
 *
 * Each update first adds the elapsed time, phase by phase (think, scan, brew,
 * finale), then applies the events in order, then cuts the lit trail to what
 * the acceptance delay can reach. Sound cues are set for that single update.
 *
 * _Requirements: magic-pot 1.1-1.8, 2.1-2.3, 3.1-3.4, 4.2-4.6, 5.1-5.3, 8.1_
 */
import { MAGIC_POT_INGREDIENTS, revealAt } from '../../skeleton/src/index';
import type { GameLogic, GameSettings, MagicPotIngredient, PhraseNote, SignalEvent, StepReveal } from '../../skeleton/src/index';

export const MIN_TARGET = 1;
export const MAX_TARGET = 100;
/** The light's stay on one slot at the default game speed (100 %): the console's own default scanning pace. */
export const BASE_DWELL_MS = 2000;
export const MIN_SPEED = 40;
export const MAX_SPEED = 160;
export const DEFAULT_SPEED = 100;
/** A new Wish: the bubble and the new ingredients appear, nothing is lit. */
export const THINK_MS = 1000;
/** The picked ingredient hops into the pot; the potion takes its colour as it lands. */
export const INTO_POT_MS = 700;
/** From a pick to the next Wish (the hop included). */
export const BREW_MS = 1600;
/** The finale after the last ingredient has landed, before the summary. */
export const FINALE_MS = 3200;
/** The help: the Wish shines after 1 miss, the light stays longer on it after 2, and waits on it after 3. */
export const SHINE_AFTER_MISSES = 1;
export const SLOW_AFTER_MISSES = 2;
export const SLOW_FACTOR = 2;
export const WAIT_AFTER_MISSES = 3;
/** Open cubbies per Wish. */
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 4;

/** The Wishes in order, round and round: every Wish has another colour than the one before. */
export const WISH_ORDER: readonly MagicPotIngredient[] = Object.freeze(['pumpkin', 'apple', 'star', 'candy', 'mushroom', 'acorn']);
/** Where the Wish stands, Wish by Wish (taken modulo the open slots): varied, not always first or last. */
const WISH_SLOTS: readonly number[] = Object.freeze([1, 0, 2, 1, 3, 0, 2, 3, 1, 2, 0, 3]);

/** The ingredients' words, the words to say in voice practice. */
export const INGREDIENT_WORDS: Readonly<Record<MagicPotIngredient, { readonly en: string; readonly pl: string }>> = Object.freeze({
  pumpkin: { en: 'pumpkin', pl: 'dynia' },
  apple: { en: 'apple', pl: 'jabłko' },
  star: { en: 'star', pl: 'gwiazdka' },
  candy: { en: 'candy', pl: 'cukierek' },
  mushroom: { en: 'mushroom', pl: 'grzybek' },
  acorn: { en: 'acorn', pl: 'żołądź' },
});

export type MagicPotPhase = 'think' | 'scan' | 'brew' | 'finale';
/** What the pot holds: plain water at the start, then the colour of the last ingredient in it. */
export type PotColour = MagicPotIngredient | 'water';

/** A slot lit from `fromMs` of the round's clock until the next span. */
export interface LitSpan {
  readonly slot: number;
  readonly fromMs: number;
}

export interface MagicPotState {
  readonly target: number;
  /** Ingredients in the pot, 0..target: the repetition count. */
  readonly brewed: number;
  /** The Wish number (0-based); it equals `brewed` until the last one. */
  readonly round: number;
  /** The open slots' ingredients, left to right (2..4). */
  readonly shelf: readonly MagicPotIngredient[];
  /** The Wish's slot. */
  readonly wanted: number;
  readonly phase: MagicPotPhase;
  /** Time in the phase. */
  readonly phaseMs: number;
  /** Time since this Wish's think began. */
  readonly roundMs: number;
  /** The slot lit now, or -1. */
  readonly lit: number;
  /** How long the lit slot has been lit. */
  readonly litMs: number;
  /** What was lit when, as far back as the acceptance delay reaches. */
  readonly trail: readonly LitSpan[];
  /** Misses for this Wish: the help. */
  readonly misses: number;
  /** Misses in the whole run (only grows): the scene wiggles on each. */
  readonly missTotal: number;
  /** The slot of the last miss, or -1. */
  readonly missSlot: number;
  /** The slot picked for this Wish (during the brew), or -1. */
  readonly picked: number;
  /** The potion's colour. */
  readonly potion: PotColour;
  /** The light's stay on one slot, from the game speed, fixed at create. */
  readonly dwellMs: number;
  /** The acceptance delay taken back when a press is judged, fixed at create. */
  readonly acceptanceDelayMs: number;
  readonly readyForSummary: boolean;
  readonly language: 'en' | 'pl';
  readonly reveal: StepReveal;
  readonly promptLetters: boolean;
}

function clampTarget(value: number): number {
  if (!Number.isFinite(value)) return MIN_TARGET;
  return Math.min(MAX_TARGET, Math.max(MIN_TARGET, Math.round(value)));
}

function safeElapsed(elapsedMs: number): number {
  return Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
}

/** The light's stay on one slot for a game speed (percent, clamped 40..160; missing or not a number is 100). */
export function dwellForSpeed(speed: number | undefined): number {
  const pct = speed === undefined || !Number.isFinite(speed) ? DEFAULT_SPEED : Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  return Math.round((BASE_DWELL_MS * 100) / pct);
}

/** Open slots for Wish `round` (0-based): two for the first two Wishes, three for the next two, then four. */
export function optionCount(round: number): number {
  const r = Number.isFinite(round) ? Math.max(0, Math.trunc(round)) : 0;
  return Math.min(MAX_OPTIONS, MIN_OPTIONS + Math.floor(r / 2));
}

/** An ingredient's word in a language. */
export function ingredientWord(kind: MagicPotIngredient, language: 'en' | 'pl'): string {
  return INGREDIENT_WORDS[kind][language];
}

/** The first letter of an ingredient's word, as a capital. */
export function ingredientInitial(kind: MagicPotIngredient, language: 'en' | 'pl'): string {
  return [...ingredientWord(kind, language)][0]!.toUpperCase();
}

/**
 * The shelf and the Wish's slot for Wish `round`: the Wish from `WISH_ORDER`,
 * the others rotating with the round, no two with the same first letter in
 * `language`, the Wish at a slot from a varied sequence.
 */
export function roundSetup(round: number, language: 'en' | 'pl'): { readonly shelf: readonly MagicPotIngredient[]; readonly wanted: number } {
  const r = Number.isFinite(round) ? Math.max(0, Math.trunc(round)) : 0;
  const n = optionCount(r);
  const wish = WISH_ORDER[r % WISH_ORDER.length]!;
  const initials = new Set([ingredientInitial(wish, language)]);
  const candidates = MAGIC_POT_INGREDIENTS.filter((k) => k !== wish);
  const others: MagicPotIngredient[] = [];
  for (let i = 0; i < candidates.length && others.length < n - 1; i++) {
    const kind = candidates[(r + i) % candidates.length]!;
    const initial = ingredientInitial(kind, language);
    if (initials.has(initial)) continue;
    initials.add(initial);
    others.push(kind);
  }
  const wanted = WISH_SLOTS[r % WISH_SLOTS.length]! % (others.length + 1);
  const shelf = [...others];
  shelf.splice(wanted, 0, wish);
  return { shelf: Object.freeze(shelf), wanted };
}

/** True once the help makes the light go to the Wish and wait there. */
export function isWaiting(state: Pick<MagicPotState, 'misses'>): boolean {
  return state.misses >= WAIT_AFTER_MISSES;
}

/** The help for this Wish: 0 none, 1 the Wish shines, 2 the light stays longer on it, 3 the light waits on it. */
export function helpLevel(state: Pick<MagicPotState, 'misses'>): 0 | 1 | 2 | 3 {
  const m = Math.max(0, Math.min(WAIT_AFTER_MISSES, Math.trunc(state.misses)));
  return m as 0 | 1 | 2 | 3;
}

/** The light's stay on `slot` now: twice the dwell on the Wish's slot after SLOW_AFTER_MISSES misses. */
export function dwellFor(state: Pick<MagicPotState, 'dwellMs' | 'misses' | 'wanted'>, slot: number): number {
  return slot === state.wanted && state.misses >= SLOW_AFTER_MISSES ? state.dwellMs * SLOW_FACTOR : state.dwellMs;
}

/** The slot the trail shows lit at round time `atMs`, or -1 when nothing was lit then. */
export function litAt(state: Pick<MagicPotState, 'trail'>, atMs: number): number {
  let slot = -1;
  for (const span of state.trail) {
    if (span.fromMs <= atMs) slot = span.slot;
    else break;
  }
  return slot;
}

/**
 * The label of `slot`'s card: its ingredient's first letter, its number from 1, the animal of
 * its place (an animal reveal: the first cubby the cat, the second the dog, ...), or '' (no labels).
 */
export function tagFor(state: Pick<MagicPotState, 'reveal' | 'language' | 'shelf'>, slot: number): string {
  const kind = state.shelf[slot];
  if (kind === undefined) return '';
  if (state.reveal === 'letters') return ingredientInitial(kind, state.language);
  if (state.reveal === 'numbers') return String(slot + 1);
  if (state.reveal === 'animals') return revealAt('animals', state.language, slot + 1);
  return '';
}

/** The word to say for the Wish (voice practice), or '' when the game shows no word. */
export function wishWord(state: Pick<MagicPotState, 'promptLetters' | 'language' | 'shelf' | 'wanted'>): string {
  const kind = state.shelf[state.wanted];
  return state.promptLetters && kind !== undefined ? ingredientWord(kind, state.language) : '';
}

/** The Wish's ingredient. */
export function wishOf(state: Pick<MagicPotState, 'shelf' | 'wanted'>): MagicPotIngredient {
  return state.shelf[state.wanted] ?? WISH_ORDER[0]!;
}

export function createMagicPot(settings: GameSettings): MagicPotState {
  const language = settings.language === 'pl' ? 'pl' : 'en';
  const { shelf, wanted } = roundSetup(0, language);
  const reveal: StepReveal =
    settings.stepReveal === 'numbers' || settings.stepReveal === 'letters' || settings.stepReveal === 'animals'
      ? settings.stepReveal
      : 'none';
  return {
    target: clampTarget(settings.repetitionTarget),
    brewed: 0,
    round: 0,
    shelf,
    wanted,
    phase: 'think',
    phaseMs: 0,
    roundMs: 0,
    lit: -1,
    litMs: 0,
    trail: Object.freeze([]),
    misses: 0,
    missTotal: 0,
    missSlot: -1,
    picked: -1,
    potion: 'water',
    dwellMs: dwellForSpeed(settings.speed),
    acceptanceDelayMs: Number.isFinite(settings.acceptanceDelayMs) ? Math.min(2000, Math.max(0, settings.acceptanceDelayMs)) : 0,
    readyForSummary: false,
    language,
    reveal,
    promptLetters: settings.promptLetters === true,
  };
}

/** The mutable working copy of a state inside one update. */
type Draft = { -readonly [K in keyof Omit<MagicPotState, 'trail'>]: MagicPotState[K] } & { trail: LitSpan[] };

/** Lights `slot` now (at the round's clock) and notes it in the trail. */
function light(d: Draft, slot: number): void {
  d.lit = slot;
  d.litMs = 0;
  d.trail.push({ slot, fromMs: d.roundMs });
}

/** Adds `dt` ms of time, phase by phase. */
function advance(d: Draft, dt: number): void {
  let left = dt;
  let guard = 0;
  while (left > 0 && guard++ < 256) {
    if (d.phase === 'think') {
      const need = THINK_MS - d.phaseMs;
      if (left < need) {
        d.phaseMs += left;
        d.roundMs += left;
        return;
      }
      left -= need;
      d.roundMs += need;
      d.phase = 'scan';
      d.phaseMs = 0;
      light(d, isWaiting(d) ? d.wanted : 0);
    } else if (d.phase === 'scan') {
      if (isWaiting(d)) {
        d.phaseMs += left;
        d.roundMs += left;
        d.litMs += left;
        return;
      }
      const n = d.shelf.length;
      // Whole cycles of the scan change nothing: skip them at once (keeping at least one to play out).
      let cycle = 0;
      for (let s = 0; s < n; s++) cycle += dwellFor(d, s);
      const need = dwellFor(d, d.lit) - d.litMs;
      if (left - need > 2 * cycle) {
        const skip = (Math.floor((left - need) / cycle) - 1) * cycle;
        d.roundMs += skip;
        d.phaseMs += skip;
        left -= skip;
      }
      if (left < need) {
        d.phaseMs += left;
        d.roundMs += left;
        d.litMs += left;
        return;
      }
      left -= need;
      d.phaseMs += need;
      d.roundMs += need;
      light(d, (d.lit + 1) % n);
    } else if (d.phase === 'brew') {
      const before = d.phaseMs;
      const need = BREW_MS - d.phaseMs;
      const step = Math.min(left, need);
      d.phaseMs += step;
      left -= step;
      if (before < INTO_POT_MS && d.phaseMs >= INTO_POT_MS) {
        d.potion = d.shelf[d.picked] ?? d.potion;
      }
      if (d.phaseMs < BREW_MS) return;
      if (d.brewed >= d.target) {
        d.phase = 'finale';
        d.phaseMs = 0;
      } else {
        const next = roundSetup(d.brewed, d.language);
        d.round = d.brewed;
        d.shelf = next.shelf;
        d.wanted = next.wanted;
        d.phase = 'think';
        d.phaseMs = 0;
        d.roundMs = 0;
        d.lit = -1;
        d.litMs = 0;
        d.trail = [];
        d.misses = 0;
        d.missSlot = -1;
        d.picked = -1;
      }
    } else {
      d.phaseMs += left;
      if (d.phaseMs >= FINALE_MS) d.readyForSummary = true;
      return;
    }
  }
}

/** A press: in a scan, judge the slot lit when the signal started. */
function press(d: Draft): void {
  if (d.phase !== 'scan') return;
  const judged = litAt(d, d.roundMs - d.acceptanceDelayMs);
  if (judged < 0) return; // nothing was lit yet when the signal started
  if (judged === d.wanted) {
    d.brewed += 1;
    d.picked = judged;
    d.phase = 'brew';
    d.phaseMs = 0;
    d.lit = -1;
    d.litMs = 0;
    return;
  }
  d.misses += 1;
  d.missTotal += 1;
  d.missSlot = judged;
  // The third miss: the light goes to the Wish and waits there.
  if (d.misses === WAIT_AFTER_MISSES && d.lit !== d.wanted) light(d, d.wanted);
  else if (d.misses === WAIT_AFTER_MISSES) d.litMs = 0;
}

export const logic: GameLogic<MagicPotState> = {
  create: createMagicPot,

  update(state: MagicPotState, events: readonly SignalEvent[], elapsedMs: number): MagicPotState {
    const d: Draft = { ...state, trail: [...state.trail] };

    // 1. Time.
    if (!d.readyForSummary) advance(d, safeElapsed(elapsedMs));

    // 2. Events in order: only presses matter.
    for (const event of events) if (event.type === 'press') press(d);

    // 3. Keep the trail only as far back as a press can be judged.
    const back = d.roundMs - d.acceptanceDelayMs;
    let cut = 0;
    while (cut + 1 < d.trail.length && d.trail[cut + 1]!.fromMs <= back) cut += 1;
    const trail = cut > 0 ? d.trail.slice(cut) : d.trail;

    return { ...d, trail: Object.freeze(trail) };
  },

  progress(state: MagicPotState): number {
    if (!(state.target > 0)) return 0;
    return Math.min(1, Math.max(0, state.brewed / state.target));
  },

  isComplete(state: MagicPotState): boolean {
    return state.brewed >= state.target;
  },

  isReadyForSummary(state: MagicPotState): boolean {
    return state.readyForSummary;
  },

  /** The summary counts the ingredients in the pot: a miss is a try, not a repetition. */
  repetitions(state: MagicPotState): number {
    return state.brewed;
  },

  /** The name of what the ghost wants (with the voice), for the read-aloud key. */
  sayPrompt(state: MagicPotState): string {
    return state.brewed >= state.target ? '' : wishWord(state);
  },
};

// ---------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------

export interface SoundCues {
  /** The hop's boing for this ingredient (1-based count), or null. */
  readonly boing: number | null;
  /** The splash chime as this ingredient lands (1-based count), or null. */
  readonly splash: number | null;
  readonly jingle: boolean;
}

const NO_CUES: SoundCues = Object.freeze({ boing: null, splash: null, jingle: false });

/** Ingredients that have landed in the pot (a picked one is still in the air for INTO_POT_MS). */
export function landedCount(state: Pick<MagicPotState, 'brewed' | 'phase' | 'phaseMs'>): number {
  return state.brewed - (state.phase === 'brew' && state.phaseMs < INTO_POT_MS ? 1 : 0);
}

/**
 * The sounds between two states (one update or several frames apart): the
 * boing of a pick, the splash of a landing, the jingle as the finale starts.
 * A miss plays nothing: no failure sound. Nothing marks the moving light.
 */
export function soundCues(prev: MagicPotState, next: MagicPotState): SoundCues {
  if (prev === next) return NO_CUES;
  const boing = next.brewed > prev.brewed ? next.brewed : null;
  const splash = landedCount(next) > landedCount(prev) ? landedCount(next) : null;
  const jingle = prev.phase !== 'finale' && next.phase === 'finale';
  if (boing === null && splash === null && !jingle) return NO_CUES;
  return { boing, splash, jingle };
}

/** One soft boing for the shared beep player (a triangle tone with a pitch glide). */
export interface BoingTone {
  readonly frequency: number;
  readonly endFrequency: number;
  readonly durationMs: number;
  readonly type: 'triangle';
}

/** The hop's boing for ingredient `count`: 130 ms from 440 + 40 * (count mod 8) Hz, gliding up a fifth. */
export function pickBoing(count: number): BoingTone {
  const i = Number.isFinite(count) ? Math.trunc(count) : 0;
  const frequency = 440 + 40 * (((i % 8) + 8) % 8);
  return { frequency, endFrequency: Math.round(frequency * 1.5), durationMs: 130, type: 'triangle' };
}

/** The splash chime as ingredient `count` lands: a soft low "bloop" and a note that rises with the count, 240 ms. */
export function splashChime(count: number): readonly PhraseNote[] {
  const i = Number.isFinite(count) ? Math.trunc(count) : 0;
  const f = 440 + 40 * (((i % 8) + 8) % 8);
  return Object.freeze([
    { frequency: f / 2, startMs: 0, durationMs: 80, type: 'sine' },
    { frequency: f, startMs: 80, durationMs: 160, type: 'triangle' },
  ] satisfies PhraseNote[]);
}

/** The finale's jingle: an original bubbling phrase of 8 notes, 2,240 ms, rising and settling home. */
export const MAGIC_POT_JINGLE: readonly PhraseNote[] = Object.freeze([
  { frequency: 523.25, startMs: 0, durationMs: 160, type: 'triangle' }, // C5
  { frequency: 659.25, startMs: 160, durationMs: 160, type: 'triangle' }, // E5
  { frequency: 783.99, startMs: 320, durationMs: 160, type: 'triangle' }, // G5
  { frequency: 1046.5, startMs: 480, durationMs: 260, type: 'sine' }, // C6
  { frequency: 880, startMs: 740, durationMs: 160, type: 'triangle' }, // A5
  { frequency: 987.77, startMs: 900, durationMs: 160, type: 'triangle' }, // B5
  { frequency: 1174.66, startMs: 1060, durationMs: 280, type: 'sine' }, // D6
  { frequency: 1046.5, startMs: 1340, durationMs: 900, type: 'sine' }, // C6
] satisfies PhraseNote[]);

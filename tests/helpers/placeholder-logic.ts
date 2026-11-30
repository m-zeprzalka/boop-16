import type { GameLogic, GameSettings } from '../../skeleton/src/index';

/**
 * The console-shell placeholder game, kept as a test fixture now that every
 * app has its real game: one step per accepted press, up to the repetition
 * target, with no `repetitions` and no `isReadyForSummary`. Controller and
 * flow tests use it as the simplest Game_Logic the cartridge contract allows.
 */
export interface PlaceholderState {
  readonly step: number;
  readonly target: number;
}

const MIN_TARGET = 1;
const MAX_TARGET = 100;

function clampTarget(value: number): number {
  if (!Number.isFinite(value)) return MIN_TARGET;
  return Math.min(MAX_TARGET, Math.max(MIN_TARGET, Math.round(value)));
}

export const logic: GameLogic<PlaceholderState> = {
  create(settings: GameSettings): PlaceholderState {
    return { step: 0, target: clampTarget(settings.repetitionTarget) };
  },

  update(state, events) {
    let step = state.step;
    for (const event of events) {
      if (event.type === 'press' && step < state.target) step += 1;
    }
    return step === state.step ? state : { step, target: state.target };
  },

  progress(state) {
    return state.step / state.target;
  },

  isComplete(state) {
    return state.step >= state.target;
  },
};

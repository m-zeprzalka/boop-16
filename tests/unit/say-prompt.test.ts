// The letter or word a game shows the child to say (Cartridge_Contract `sayPrompt`), read aloud after
// the instructions by the read-aloud key (console-shell Requirement 44.2).
import { describe, expect, it } from 'vitest';
import type { GameLogic, GameSettings } from '../../skeleton/src/cartridge';
import { logic as musicBox, promptLetter as musicLetter } from '../../apps/music-box/logic';
import { logic as pumpkinCatch, promptLetter as pumpkinLetter } from '../../apps/pumpkin-catch/logic';
import { logic as magicPot, wishWord } from '../../apps/magic-pot/logic';
import { logic as ghostGlide, lanternLabel } from '../../apps/ghost-glide/logic';
import { logic as ghostHop } from '../../apps/ghost-hop/logic';
import { logic as candleKeeper } from '../../apps/candle-keeper/logic';

function settings(promptLetters: boolean, language: 'en' | 'pl' = 'en'): GameSettings {
  return {
    repetitionTarget: 5,
    acceptanceDelayMs: 0,
    ignoreRepeatMs: 0,
    holdThresholdMs: 500,
    language,
    stepReveal: 'none',
    promptLetters,
  };
}

const sayOf = <S>(logic: GameLogic<S>, state: S): string => logic.sayPrompt?.(state) ?? '';

describe('sayPrompt', () => {
  it('is empty when the console does not ask for letters (a tap or a key)', () => {
    for (const logic of [musicBox, pumpkinCatch, magicPot, ghostGlide] as GameLogic<unknown>[]) {
      expect(sayOf(logic, logic.create(settings(false)))).toBe('');
    }
  });

  it('is the letter on the card, the pumpkin or the lantern, or the word of the wish, with the voice', () => {
    const box = musicBox.create(settings(true, 'pl'));
    expect(sayOf(musicBox, box)).toBe(musicLetter(box));
    expect(sayOf(musicBox, box)).toBe('A');
    const catchState = pumpkinCatch.create(settings(true));
    expect(sayOf(pumpkinCatch, catchState)).toBe(pumpkinLetter(catchState));
    const pot = magicPot.create(settings(true, 'pl'));
    expect(sayOf(magicPot, pot)).toBe(wishWord(pot));
    expect(sayOf(magicPot, pot)).not.toBe('');
    const glide = ghostGlide.create(settings(true));
    expect(sayOf(ghostGlide, glide)).toBe(glide.lantern === null ? '' : lanternLabel(glide, glide.lantern.index));
  });

  it('is left out by the games that show nothing to say', () => {
    expect(ghostHop.sayPrompt).toBeUndefined();
    expect(candleKeeper.sayPrompt).toBeUndefined();
  });
});

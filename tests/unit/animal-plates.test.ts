import { describe, expect, it } from 'vitest';
import type { GameSettings } from '../../skeleton/src/cartridge';
import { animalReveal, revealAt } from '../../skeleton/src/art/scene-layout';
import { logic as ghostHop } from '../../apps/ghost-hop/logic';
import { logic as candleKeeper } from '../../apps/candle-keeper/logic';
import { createGhostGlide, lanternLabel } from '../../apps/ghost-glide/logic';
import { createMagicPot, tagFor } from '../../apps/magic-pot/logic';
import { createMusicBox, promptLetter as musicBoxPrompt } from '../../apps/music-box/logic';
import { createPumpkinCatch, promptLetter as pumpkinPrompt } from '../../apps/pumpkin-catch/logic';

const BASE: GameSettings = {
  repetitionTarget: 6,
  acceptanceDelayMs: 0,
  ignoreRepeatMs: 0,
  holdThresholdMs: 300,
  language: 'en',
  stepReveal: 'animals',
};

describe('animals on the plates (stepReveal: animals)', () => {
  it('Ghost Hop and Candle Keeper keep the animals for the run; their scenes show revealAt of it', () => {
    expect(ghostHop.create(BASE)).toMatchObject({ reveal: 'animals' });
    expect(candleKeeper.create(BASE)).toMatchObject({ reveal: 'animals' });
    expect(revealAt('animals', 'en', 1)).toBe(animalReveal('cat'));
    expect(revealAt('animals', 'pl', 2)).toBe(animalReveal('dog'));
  });

  it('Ghost Glide shows an animal on each lantern, and with the voice the animal to name', () => {
    const plain = createGhostGlide(BASE);
    expect(lanternLabel(plain, 1)).toBe(animalReveal('cat'));
    const voice = createGhostGlide({ ...BASE, promptLetters: true });
    expect(lanternLabel(voice, 3)).toBe(animalReveal('owl'));
    // With the voice and letters (or no reveal), still the letter to say.
    expect(lanternLabel(createGhostGlide({ ...BASE, stepReveal: 'none', promptLetters: true }), 3)).toBe('C');
  });

  it('Magic Pot labels each open cubby with the animal of its place', () => {
    const state = createMagicPot(BASE);
    expect(tagFor(state, 0)).toBe(animalReveal('cat'));
    expect(tagFor(state, 1)).toBe(animalReveal('dog'));
    expect(tagFor(state, 9)).toBe('');
  });

  it('Music Box and Pumpkin Catch show the animal to name on their card when the voice plays', () => {
    const box = createMusicBox({ ...BASE, promptLetters: true }, 0);
    expect(musicBoxPrompt(box)).toBe(animalReveal('cat'));
    expect(musicBoxPrompt({ ...box, turns: 4 })).toBe(animalReveal('fox'));
    expect(musicBoxPrompt({ ...box, turns: box.target })).toBe('');
    expect(musicBoxPrompt(createMusicBox(BASE, 0))).toBe('');
    expect(musicBoxPrompt(createMusicBox({ ...BASE, stepReveal: 'letters', promptLetters: true }, 0))).toBe('A');
    const pumpkins = createPumpkinCatch({ ...BASE, promptLetters: true });
    expect(pumpkinPrompt(pumpkins)).toBe(animalReveal('cat'));
    expect(pumpkinPrompt({ ...pumpkins, caught: 1 })).toBe(animalReveal('dog'));
    expect(pumpkinPrompt(createPumpkinCatch({ ...BASE, stepReveal: 'numbers', promptLetters: true }))).toBe('A');
  });
});

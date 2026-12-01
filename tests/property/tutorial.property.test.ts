import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  TUTORIAL_FIRST_REPETITIONS,
  TUTORIAL_MEMORY_MAX,
  TUTORIAL_REMINDER_MS,
  addSeenTutorial,
  formatSeenTutorials,
  parseSeenTutorials,
  tutorialModeFor,
  tutorialText,
  tutorialLively,
  type TutorialMode,
} from '../../skeleton/src/console/tutorial';
import { t } from '../../skeleton/src/i18n/i18n';

const modeArb = fc.constantFrom<TutorialMode>('first', 'reminder');
const idArb = fc.stringMatching(/^[a-z0-9]{1,6}(-[a-z0-9]{1,6}){0,2}$/);
/** A run: repetitions and elapsed time that only grow. */
const runArb = fc.array(fc.record({ reps: fc.integer({ min: 0, max: 3 }), ms: fc.integer({ min: 0, max: 2000 }) }), {
  maxLength: 30,
});

describe('instruction plaque policy', () => {
  // Feature: console-shell, Property 25: The instructions are lively for the first three repetitions of a first run, then for a short reminder, and once quiet stay quiet
  // **Validates: Requirements 33.2, 33.3**
  it('Property 25: first runs are lively for three repetitions; later runs until the first repetition or 4 s; never lively again once quiet', () => {
    fc.assert(
      fc.property(modeArb, runArb, (mode, steps) => {
        let reps = 0;
        let ms = 0;
        let hidden = false;
        for (const step of steps) {
          reps += step.reps;
          ms += step.ms;
          const visible = tutorialLively(mode, reps, ms);
          if (hidden) expect(visible).toBe(false);
          if (!visible) hidden = true;
          if (mode === 'first') expect(visible).toBe(reps < TUTORIAL_FIRST_REPETITIONS);
          else expect(visible).toBe(reps < 1 && ms < TUTORIAL_REMINDER_MS);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('a game is "first" until it is remembered, then "reminder"; the memory round-trips and stays small', () => {
    fc.assert(
      fc.property(fc.array(idArb, { maxLength: 80 }), idArb, (ids, id) => {
        let seen: readonly string[] = [];
        for (const x of ids) seen = addSeenTutorial(seen, x);
        expect(seen.length).toBeLessThanOrEqual(TUTORIAL_MEMORY_MAX);
        expect(new Set(seen).size).toBe(seen.length);
        expect(parseSeenTutorials(formatSeenTutorials(seen))).toEqual(seen);
        const withId = addSeenTutorial(seen, id);
        expect(tutorialModeFor(withId, id)).toBe('reminder');
        expect(tutorialModeFor(seen.filter((x) => x !== id), id)).toBe('first');
      }),
      { numRuns: 200 },
    );
  });

  it('parsing stored text never throws and keeps only game ids', () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const ids = parseSeenTutorials(text);
        for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      }),
      { numRuns: 300 },
    );
    expect(parseSeenTutorials(null)).toEqual([]);
    expect(parseSeenTutorials('ghost-hop, BAD id,ghost-hop,music-box')).toEqual(['ghost-hop', 'music-box']);
  });
});

describe('tutorial sentence', () => {
  const howTo = {
    press: { en: 'Tap to make the ghost hop!', pl: 'Stuknij, a duszek skoczy!' },
    voice: { en: 'Make a sound to make the ghost hop!', pl: 'Wydaj dźwięk, a duszek skoczy!' },
  };

  it('takes the manifest sentence for a tap or the voice, a general one for phone movement or a manifest without one', () => {
    expect(tutorialText({ howTo }, 'press', 'en')).toBe(howTo.press.en);
    expect(tutorialText({ howTo }, 'sound', 'pl')).toBe(howTo.voice.pl);
    expect(tutorialText({ howTo }, 'motion', 'en')).toBe(t('tutorial.motion', 'en'));
    expect(tutorialText({}, 'press', 'pl')).toBe(t('tutorial.press', 'pl'));
    expect(tutorialText(undefined, 'sound', 'en')).toBe(t('tutorial.voice', 'en'));
  });

  it('the face has one sentence for every game, per gesture (the mouth by default)', () => {
    expect(tutorialText({ howTo }, 'face', 'en')).toBe(t('tutorial.face', 'en'));
    expect(tutorialText({ howTo }, 'face', 'pl', 'mouth')).toBe(t('tutorial.face', 'pl'));
    expect(tutorialText({ howTo }, 'face', 'en', 'eyes')).toBe(t('tutorial.face.eyes', 'en'));
    expect(tutorialText(undefined, 'face', 'pl', 'eyes')).toBe(t('tutorial.face.eyes', 'pl'));
    // The gesture changes nothing for the other ways to play.
    expect(tutorialText({ howTo }, 'press', 'en', 'eyes')).toBe(howTo.press.en);
  });
});

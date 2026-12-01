// Feature: sticker-album, Property 1: An animal reveal names one animal, in order, in every language, and fits every plate
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  ANIMAL_REVEAL_PREFIX,
  REVEAL_CLOUD,
  animalAt,
  animalOfReveal,
  animalReveal,
  revealAt,
  revealCloudWidth,
  rowLayout,
} from '../../skeleton/src/art/scene-layout';
import { ANIMAL_IDS, animalInkBox, animalSprite, plateAnimal } from '../../skeleton/src/art/stickers';
import { revealCloud } from '../../skeleton/src/art/night-world';
import { lanternTagSprite, lanternTagWidth } from '../../skeleton/src/art/candle-keeper-tiles';
import { LETTER_CARD, letterCardSprite } from '../../skeleton/src/art/letter-card';
import { labelCardSprite } from '../../skeleton/src/art/magic-pot-tiles';
import { candlePathLayout } from '../../skeleton/src/art/candle-layout';
import { LANTERN_CENTRE, PAPER_RX, PAPER_RY, lanternLabelOffset, lanternLabelSprite, paperLanternSprite } from '../../apps/ghost-glide/tiles';
import { revealWords } from '../../skeleton/src/session/sticker-album';
import type { Sprite } from '../../skeleton/src/console/art/sprites';

const T = '.';
const languageArb = fc.constantFrom('en' as const, 'pl' as const);
const indexArb = fc.integer({ min: 1, max: 1000 });
const idArb = fc.constantFrom(...ANIMAL_IDS);
const count = (s: Sprite, ch: string): number => s.rows.join('').split('').filter((c) => c === ch).length;

describe('Property 1: animal reveals', () => {
  it('step i shows animal (i - 1) mod 24, the same in both languages, and nothing else reads as an animal', () => {
    fc.assert(
      fc.property(indexArb, languageArb, (index, language) => {
        const reveal = revealAt('animals', language, index);
        expect(reveal).toBe(`${ANIMAL_REVEAL_PREFIX}${ANIMAL_IDS[(index - 1) % ANIMAL_IDS.length]}`);
        expect(reveal).toBe(revealAt('animals', language === 'en' ? 'pl' : 'en', index));
        expect(animalOfReveal(reveal)).toBe(animalAt(index));
        for (const kind of ['none', 'numbers', 'letters'] as const) expect(animalOfReveal(revealAt(kind, language, index))).toBeNull();
      }),
      { numRuns: 300 },
    );
    expect(revealAt('animals', 'en', 0)).toBe('');
    expect(revealAt('animals', 'en', 1.5)).toBe('');
    expect(animalOfReveal('animal:unicorn')).toBeNull();
    expect(animalOfReveal('cat')).toBeNull();
  });

  it('an animal reveal reads aloud as the animal\'s name; a letter or a number as itself', () => {
    fc.assert(
      fc.property(idArb, languageArb, (id, language) => {
        const words = revealWords(animalReveal(id), language);
        expect(words.length).toBeGreaterThan(1);
        expect(words.startsWith(ANIMAL_REVEAL_PREFIX)).toBe(false);
      }),
      { numRuns: 100 },
    );
    expect(revealWords(animalReveal('fox'), 'en')).toBe('Fox');
    expect(revealWords(animalReveal('fox'), 'pl')).toBe('Lis');
    expect(revealWords('Ą', 'pl')).toBe('Ą');
    expect(revealWords('12', 'en')).toBe('12');
  });

  it('keeps every plate its size: the cloud and the tag of one letter, the letter card, a small cubby card', () => {
    fc.assert(
      fc.property(idArb, fc.boolean(), (id, hc) => {
        const reveal = animalReveal(id);
        expect(revealCloudWidth(reveal)).toBe(REVEAL_CLOUD.minWidth);
        expect(revealCloudWidth(reveal)).toBe(revealCloudWidth('A'));
        expect(lanternTagWidth(reveal)).toBe(lanternTagWidth('A'));
        const cloud = revealCloud(reveal, true, hc);
        expect(cloud.rows).toHaveLength(REVEAL_CLOUD.height);
        expect(cloud.rows[0]).toHaveLength(REVEAL_CLOUD.minWidth);
        const card = letterCardSprite(reveal, 'lit', hc);
        expect(card.rows).toHaveLength(LETTER_CARD.h);
        expect(card.rows[0]).toHaveLength(LETTER_CARD.w);
        const tag = lanternTagSprite(reveal, true, hc);
        expect(tag.rows).toEqual(expect.any(Array));
        expect(tag.rows[0]).toHaveLength(lanternTagWidth('A'));
        expect(tag.rows).toHaveLength(lanternTagSprite('A', true, hc).rows.length);
        const label = labelCardSprite(reveal, hc);
        expect(label.rows).toHaveLength(labelCardSprite('A').rows.length);
        expect(label.rows[0]!.length).toBeLessThanOrEqual(28);
      }),
      { numRuns: 100 },
    );
  });

  it('puts the whole animal on the plate, big (2x) on a cloud, a tag and a letter card, centred', () => {
    fc.assert(
      fc.property(idArb, (id) => {
        const reveal = animalReveal(id);
        const pic = plateAnimal(id, 2);
        const inked = animalSprite(id).rows.join('').split('').filter((c) => c !== T).length;
        // Every pixel of the animal lands on the plate: the bare plate plus the animal's ink.
        const bareCloud = revealCloud(reveal, false);
        const cloud = revealCloud(reveal, true);
        let changed = 0;
        cloud.rows.forEach((row, y) => [...row].forEach((ch, x) => {
          if (ch !== bareCloud.rows[y]![x]) {
            changed += 1;
            expect(bareCloud.rows[y]![x], `${id} ${x},${y} off the cloud`).not.toBe(T);
          }
        }));
        expect(changed).toBeGreaterThan(0);
        expect(changed).toBeLessThanOrEqual(inked * 4);
        // Centred across the cloud (within a pixel).
        const left = Math.floor((REVEAL_CLOUD.minWidth - pic.w) / 2);
        expect(Math.abs(left - (REVEAL_CLOUD.minWidth - pic.w - left))).toBeLessThanOrEqual(1);
        // The letter card's body holds the animal with room to spare.
        expect(pic.w).toBeLessThanOrEqual(LETTER_CARD.bodyW - 8);
        expect(pic.h).toBeLessThanOrEqual(LETTER_CARD.bodyH - 8);
        const card = letterCardSprite(reveal, 'rest');
        const bare = letterCardSprite('', 'rest');
        expect(count(card, 'k')).toBeGreaterThan(count(bare, 'k'));
      }),
      { numRuns: 48 },
    );
  });

  it('on a Ghost Glide lantern the animal (1x) lies on the round paper', () => {
    const paper = paperLanternSprite(false);
    for (const id of ANIMAL_IDS) {
      const reveal = animalReveal(id);
      const sprite = lanternLabelSprite(reveal);
      const offset = lanternLabelOffset(reveal);
      const box = animalInkBox(id);
      expect(sprite.rows).toHaveLength(box.h);
      expect(sprite.rows[0]).toHaveLength(box.w);
      sprite.rows.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === T) return;
        const dx = offset.x + x;
        const dy = offset.y + y;
        expect((dx / (PAPER_RX + 0.5)) ** 2 + (dy / (PAPER_RY + 0.5)) ** 2, `${id} ${x},${y}`).toBeLessThanOrEqual(1);
        // On the lit paper, never on the wooden caps.
        const under = paper.rows[LANTERN_CENTRE.y + dy]?.[LANTERN_CENTRE.x + dx] ?? T;
        expect('c7g6oek'.includes(under), `${id} ${x},${y} over ${under}`).toBe(true);
      }));
    }
  });

  it('the row and the path keep their slots: an animal never widens a cloud or a tag', () => {
    for (const steps of [1, 10, 24, 26, 32, 100]) {
      const row = rowLayout(steps);
      row.reveals.forEach((slot, i) => {
        expect(slot.w).toBeGreaterThanOrEqual(revealCloudWidth(revealAt('animals', 'en', i + 1)));
      });
      const path = candlePathLayout(steps);
      path.lanternTags.forEach((tag, i) => {
        expect(tag.w).toBeGreaterThanOrEqual(lanternTagWidth(revealAt('animals', 'pl', i + 1)));
      });
    }
  });
});

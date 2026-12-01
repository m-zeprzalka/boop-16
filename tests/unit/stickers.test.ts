import { describe, expect, it } from 'vitest';
import {
  ANIMAL_IDS,
  ANIMAL_SIZE,
  STICKER_SIZE,
  animalInkBox,
  animalNameKey,
  animalSilhouetteSprite,
  animalSprite,
  isAnimalId,
  plateAnimal,
  scaleSprite,
  stickerSprite,
  type AnimalId,
} from '../../skeleton/src/art/stickers';
import { GAME_SPRITE_PALETTE, STICKER_SPRITE_PALETTE, lookTextureData } from '../../skeleton/src/art/game-palette';
import { SPRITE_PALETTE, type Sprite } from '../../skeleton/src/console/art/sprites';
import { STRING_KEYS, t } from '../../skeleton/src/i18n/i18n';

const T = '.';
const opaque = (ch: string | undefined): boolean => ch !== undefined && ch !== T && ch !== ' ';
const at = (s: Sprite, x: number, y: number): string => s.rows[y]?.[x] ?? T;
const chars = (s: Sprite): Set<string> => new Set(s.rows.join('').split('').filter(opaque));
/** An opaque pixel that touches a transparent pixel or the sprite's edge. */
const onEdge = (s: Sprite, x: number, y: number): boolean =>
  opaque(at(s, x, y)) && [at(s, x - 1, y), at(s, x + 1, y), at(s, x, y - 1), at(s, x, y + 1)].some((n) => !opaque(n));

/** The characters that look the same by day and at night: the 16 console tokens, the warm tones and the sticker tones. */
const DAY_NIGHT_SAME = new Set([...Object.keys(SPRITE_PALETTE), '4', '5', '6', '7', ...Object.keys(STICKER_SPRITE_PALETTE)]);

describe('the animal stickers', () => {
  it('are 24 different animals, each with an EN and a PL name', () => {
    expect(ANIMAL_IDS).toHaveLength(24);
    expect(new Set(ANIMAL_IDS).size).toBe(24);
    for (const id of ANIMAL_IDS) {
      expect(isAnimalId(id)).toBe(true);
      expect(STRING_KEYS).toContain(animalNameKey(id));
      expect(t(animalNameKey(id), 'en').length, id).toBeGreaterThan(1);
      expect(t(animalNameKey(id), 'pl').length, id).toBeGreaterThan(1);
    }
    expect(isAnimalId('unicorn')).toBe(false);
    expect(isAnimalId('')).toBe(false);
  });

  it('every picture is 16 x 16, only palette characters, and no two animals look the same', () => {
    const seen = new Set<string>();
    const legal = new Set([...Object.keys(GAME_SPRITE_PALETTE), ...Object.keys(STICKER_SPRITE_PALETTE)]);
    for (const id of ANIMAL_IDS) {
      const sprite = animalSprite(id);
      expect(sprite.rows, id).toHaveLength(ANIMAL_SIZE);
      for (const row of sprite.rows) expect(row, id).toHaveLength(ANIMAL_SIZE);
      for (const ch of chars(sprite)) expect(legal.has(ch), `${id}: ${ch}`).toBe(true);
      const key = sprite.rows.join('/');
      expect(seen.has(key), id).toBe(false);
      seen.add(key);
    }
  });

  it('has one ink outline: every edge pixel of the picture is ink, and it has ink details inside (eyes)', () => {
    for (const id of ANIMAL_IDS) {
      const sprite = animalSprite(id);
      let inner = 0;
      sprite.rows.forEach((row, y) =>
        [...row].forEach((ch, x) => {
          if (onEdge(sprite, x, y)) expect(ch, `${id} ${x},${y}`).toBe('k');
          else if (ch === 'k') inner += 1;
        }),
      );
      expect(inner, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('is day/night-neutral: the same colours by day and at night', () => {
    for (const id of ANIMAL_IDS) {
      for (const sprite of [animalSprite(id), stickerSprite(id), animalSilhouetteSprite(id)]) {
        for (const ch of chars(sprite)) expect(DAY_NIGHT_SAME.has(ch), `${id}: ${ch}`).toBe(true);
        const night = lookTextureData(sprite, 'night');
        const day = lookTextureData(sprite, 'day');
        for (const ch of chars(sprite)) expect(day.palette[ch], `${id}: ${ch}`).toBe(night.palette[ch]);
      }
    }
  });

  it('has a high-contrast drawing in black, white, yellow and orange only, the same silhouette', () => {
    for (const id of ANIMAL_IDS) {
      const normal = animalSprite(id);
      for (const onDark of [false, true]) {
        const hc = animalSprite(id, true, onDark);
        for (const ch of chars(hc)) expect('kcgo'.includes(ch), `${id}: ${ch}`).toBe(true);
        normal.rows.forEach((row, y) =>
          [...row].forEach((ch, x) => expect(opaque(at(hc, x, y)), `${id} ${x},${y}`).toBe(opaque(ch))),
        );
        // On a light plate the outline stays ink; on a dark plate it turns white, so the shape shows.
        hc.rows.forEach((row, y) =>
          [...row].forEach((ch, x) => {
            if (onEdge(hc, x, y)) expect(ch, `${id} ${x},${y}`).toBe(onDark ? 'c' : 'k');
          }),
        );
      }
      expect(chars(animalSprite(id, true)).has('k'), id).toBe(true);
    }
  });

  it('sits on a die-cut sticker: 22 x 22, a paper border at least 2 px round the animal, one outline', () => {
    for (const id of ANIMAL_IDS) {
      for (const hc of [false, true]) {
        const sticker = stickerSprite(id, hc);
        expect(sticker.rows, id).toHaveLength(STICKER_SIZE);
        for (const row of sticker.rows) expect(row, id).toHaveLength(STICKER_SIZE);
        // The picture is at (3, 3), unchanged.
        const animal = animalSprite(id, hc, true);
        animal.rows.forEach((row, y) =>
          [...row].forEach((ch, x) => {
            if (opaque(ch)) expect(at(sticker, x + 3, y + 3), `${id} ${x},${y}`).toBe(ch);
          }),
        );
        // The sticker's own edge is one line: ink (white in high contrast).
        sticker.rows.forEach((row, y) =>
          [...row].forEach((ch, x) => {
            if (onEdge(sticker, x, y)) expect(ch, `${id} ${x},${y}`).toBe(hc ? 'c' : 'k');
          }),
        );
        // Paper (cream or its lavender shade; black in high contrast) right round the animal, 2 px deep.
        const paper = hc ? 'k' : 'cv';
        animal.rows.forEach((row, y) =>
          [...row].forEach((ch, x) => {
            if (!opaque(ch)) return;
            for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [0, -2], [0, 2]] as const) {
              if (opaque(at(animal, x + dx, y + dy))) continue;
              expect(paper.includes(at(sticker, x + 3 + dx, y + 3 + dy)), `${id} ${x + dx},${y + dy}`).toBe(true);
            }
          }),
        );
      }
    }
  });

  it('the silhouette has the animal\'s shape and no details', () => {
    for (const id of ANIMAL_IDS) {
      const normal = animalSprite(id);
      const shadow = animalSilhouetteSprite(id);
      normal.rows.forEach((row, y) =>
        [...row].forEach((ch, x) => expect(opaque(at(shadow, x, y)), `${id} ${x},${y}`).toBe(opaque(ch))),
      );
      for (const ch of chars(shadow)) expect('lv'.includes(ch), `${id}: ${ch}`).toBe(true);
      for (const ch of chars(animalSilhouetteSprite(id, true))) expect(ch).toBe('c');
    }
  });

  it('scales by whole numbers and gives plates the picture by its ink', () => {
    const cat = animalSprite('cat');
    const big = scaleSprite(cat, 3);
    expect(big.rows).toHaveLength(48);
    expect(big.rows[0]).toHaveLength(48);
    expect(at(big, 5, 7)).toBe(at(cat, 1, 2));
    expect(scaleSprite(cat, 1)).toBe(cat);
    expect(scaleSprite(cat, 0.4).rows).toHaveLength(16);
    for (const id of ANIMAL_IDS) {
      const box = animalInkBox(id);
      for (const scale of [1, 2]) {
        const pic = plateAnimal(id, scale);
        expect(pic.w, id).toBe(box.w * scale);
        expect(pic.h, id).toBe(box.h * scale);
        expect(pic.w).toBeLessThanOrEqual(ANIMAL_SIZE * scale);
        for (const [x, y] of pic.pixels) {
          expect(x >= 0 && x < pic.w && y >= 0 && y < pic.h, `${id} ${x},${y}`).toBe(true);
        }
        const inked = animalSprite(id).rows.join('').split('').filter(opaque).length;
        expect(pic.pixels, id).toHaveLength(inked * scale * scale);
      }
    }
  });

  it('a bad id draws the cat rather than nothing', () => {
    expect(animalSprite('nope' as AnimalId).rows).toEqual(animalSprite('cat').rows);
  });
});

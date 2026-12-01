/**
 * The Letter_Card: the big letter a child says for a repetition when the
 * signal is the voice (`GameSettings.promptLetters`, speech practice), or the
 * animal a child names when the plates show animals (`stepReveal: 'animals'`). One
 * letter of the console language's alphabet in the bold cut of Olinek Pixel at
 * font scale 4 (28 art px of cap height, 8-px stems, the biggest text in any
 * game), `ink` on a paper card,
 * so it reads at a glance for children with poor vision, by day, at night and
 * in high contrast.
 *
 * Pure data and functions: no DOM, no Phaser. A renderer turns the sprite into
 * a texture per look (`lookTextureData`), like every game sprite.
 *
 * The card has two steady looks, both with the letter in `ink` (at least 7:1):
 * - `rest`: soft `lavender` paper with a `lilac` rule: the letter waits (the
 *   box is still playing, the pumpkin is not over the trapdoor yet);
 * - `lit`: `cream` paper in a `gold` frame with a warm ordered-dither glow round
 *   it: say it now. High contrast: white paper, a black letter and a solid
 *   accent frame and ring (no dither).
 * Both looks share one footprint and anchor, so a scene swaps them in place;
 * every letter gets the same card. A scene switches looks at most once per
 * repetition or per pass: never a flash.
 *
 * _Requirements: music-box 12.1-12.4, pumpkin-catch 10.1-10.4_
 */

import type { Sprite } from '../console/art/sprites';
import { inkRows, revealInk } from './night-world';
import { PLATE_ANIMAL_SCALE, animalOfReveal } from './scene-layout';
import { plateAnimal } from './stickers';

const T = '.';
type Grid = string[][];

function blank(w: number, h: number): Grid {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => T));
}

function set(g: Grid, x: number, y: number, ch: string): void {
  const row = g[y];
  if (row === undefined || x < 0 || x >= row.length) return;
  row[x] = ch;
}

function toSprite(g: Grid): Sprite {
  return Object.freeze({ rows: Object.freeze(g.map((row) => row.join(''))) });
}

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function bayer(x: number, y: number): number {
  return (BAYER4[((y % 4) + 4) % 4]?.[((x % 4) + 4) % 4] ?? 0) / 16;
}

/** Font scale of the letter (bold): 28 art px of cap height, 8-px stems. */
const SCALE = 4;
/** The card's body (outline included). */
const BODY_W = 44;
const BODY_H = 52;
/** The hard `ink` drop shadow, right and down. */
const SHADOW = 2;
/** The lit card's glow round the body (the same empty margin on the rest card). */
const GLOW = 4;
/** The rounded corners' radius. */
const CORNER = 4;

/** Sizes of the Letter_Card, in art px. */
export const LETTER_CARD = Object.freeze({
  /** Glyph scale of the letter. */
  scale: SCALE,
  /** The card's body, outline included. */
  bodyW: BODY_W,
  bodyH: BODY_H,
  /** The empty (rest) or glowing (lit) margin round the body: the body's top-left in the sprite. */
  margin: GLOW,
  shadow: SHADOW,
  /** The whole sprite: the margin on every side, the body and its drop shadow. */
  w: GLOW + BODY_W + SHADOW + GLOW,
  h: GLOW + BODY_H + SHADOW + GLOW,
});

/** Is body pixel (x, y) inside the card's rounded rectangle? */
function inBody(x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= BODY_W || y >= BODY_H) return false;
  const cx = x < CORNER ? CORNER : x >= BODY_W - CORNER ? BODY_W - CORNER - 1 : x;
  const cy = y < CORNER ? CORNER : y >= BODY_H - CORNER ? BODY_H - CORNER - 1 : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= CORNER * CORNER + 1;
}

/** Distance in body px from (x, y) to the body's edge, 0 on the outline (inside only). */
function depthInBody(x: number, y: number): number {
  for (let d = 0; d < 8; d++) {
    if (!inBody(x - d - 1, y) || !inBody(x + d + 1, y) || !inBody(x, y - d - 1) || !inBody(x, y + d + 1)) return d;
  }
  return 8;
}

/**
 * The Letter_Card for `letter` (one character of the EN or PL alphabet, or a
 * digit), `LETTER_CARD.w` x `LETTER_CARD.h`, in the `rest` or `lit` look. The
 * letter is centred on its ink across and down the body, so a capital's acute
 * or dot and its ogonek all stay on the paper. An empty letter gives the bare card.
 * An animal reveal (`animal:<id>`, an animal to name) puts the animal on the
 * card at 2x (32 art px), centred on its ink; the white animal in high contrast.
 */
export function letterCardSprite(letter: string, look: 'rest' | 'lit', highContrast = false): Sprite {
  const g = blank(LETTER_CARD.w, LETTER_CARD.h);
  const lit = look === 'lit';
  const ox = GLOW;
  const oy = GLOW;

  // The lit card's glow: a warm ordered dither, densest by the frame (a solid accent ring in high contrast).
  if (lit) {
    for (let y = -GLOW; y < BODY_H + SHADOW + GLOW; y++) {
      for (let x = -GLOW; x < BODY_W + SHADOW + GLOW; x++) {
        if (inBody(x, y)) continue;
        let d = GLOW + 1;
        for (let r = 1; r <= GLOW && d > GLOW; r++) {
          if (inBody(x - r, y) || inBody(x + r, y) || inBody(x, y - r) || inBody(x, y + r)) d = r;
        }
        if (d > GLOW) continue;
        if (highContrast) {
          if (d === 2 || d === 3) set(g, ox + x, oy + y, 'g');
        } else if (bayer(x, y) < 1 - d / (GLOW + 1)) {
          set(g, ox + x, oy + y, d <= 2 ? '6' : '5');
        }
      }
    }
  }
  // The hard drop shadow, right and down.
  for (let y = 0; y < BODY_H; y++) {
    for (let x = 0; x < BODY_W; x++) {
      if (inBody(x, y) && !inBody(x + SHADOW, y + SHADOW)) set(g, ox + x + SHADOW, oy + y + SHADOW, 'k');
    }
  }
  // The body: one ink outline, a frame (gold when lit, a lilac rule at rest), the paper.
  const paper = lit || highContrast ? 'c' : 'v';
  for (let y = 0; y < BODY_H; y++) {
    for (let x = 0; x < BODY_W; x++) {
      if (!inBody(x, y)) continue;
      const d = depthInBody(x, y);
      // Lit from the top-left: the frame's top and left sides catch the light, the others are in shade.
      const lightSide = Math.min(x, y) <= Math.min(BODY_W - 1 - x, BODY_H - 1 - y);
      let ch = paper;
      if (d === 0) ch = 'k';
      else if (lit && d <= 2) {
        if (highContrast) ch = 'g';
        else if (d === 1) ch = lightSide ? '7' : 'g';
        else ch = lightSide ? 'g' : 'o';
      } else if (!lit && d === 2 && !highContrast) ch = 'l';
      set(g, ox + x, oy + y, ch);
    }
  }
  // Gold corner pins on the lit card.
  if (lit) {
    for (const [px, py] of [
      [4, 4],
      [BODY_W - 6, 4],
      [4, BODY_H - 6],
      [BODY_W - 6, BODY_H - 6],
    ] as const) {
      set(g, ox + px, oy + py, highContrast ? 'g' : '7');
      set(g, ox + px + 1, oy + py, 'g');
      set(g, ox + px, oy + py + 1, 'g');
      set(g, ox + px + 1, oy + py + 1, highContrast ? 'g' : 'o');
    }
  }
  // An animal to name: at 2x (32 art px), centred on its ink.
  const animal = animalOfReveal(letter);
  if (animal !== null) {
    const pic = plateAnimal(animal, PLATE_ANIMAL_SCALE, highContrast);
    const x0 = ox + Math.floor((BODY_W - pic.w) / 2);
    const y0 = oy + Math.floor((BODY_H - pic.h) / 2);
    for (const [x, y, ch] of pic.pixels) set(g, x0 + x, y0 + y, ch);
    return toSprite(g);
  }
  // The letter, in ink, centred on its ink both ways (its acute, dot or ogonek included).
  const text = [...letter].slice(0, 1).join('');
  const rows = text === '' ? null : inkRows(text, SCALE);
  if (rows !== null) {
    const { pixels, width } = revealInk(text, SCALE);
    const x0 = ox + Math.floor((BODY_W - width) / 2);
    const y0 = oy + Math.floor((BODY_H - (rows.bottom - rows.top)) / 2) - rows.top;
    for (const [x, y] of pixels) set(g, x0 + x, y0 + y, 'k');
  }
  return toSprite(g);
}

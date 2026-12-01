/**
 * Music Box tiles: the haunted music box with its open lid and turntable, the
 * wind-up key in four notch frames, the note slots of the repetition row, the
 * floating notes, and the cosy stage room around it (curtains, valance, wall,
 * shelf, corbels, a candle on its holder, a light pool, the skirting).
 *
 * Pure data and functions: no DOM, no Phaser. Every sprite is `{ rows }` of
 * game sprite characters (`GAME_SPRITE_PALETTE`); a renderer turns it into a
 * texture with `gameTextureData`. All art is original and drawn in code at
 * one art pixel per TV pixel (the 320 x 240 grid), like the other game art.
 *
 * Art direction (the "Game art" rules of the design system):
 * - One 1-px `ink` outline on every Prop_Sprite (the box, the key frames, the
 *   note slots and notes, the candle, the corbel): every opaque pixel that
 *   shares an edge with a transparent pixel is `ink`.
 * - Lamp light from the top-left: lit upper-left, mid body, shade lower-right.
 * - Glows in ordered (Bayer) dither; never a gradient, blur or anti-aliasing.
 * - High contrast: `musicBoxSprite(true)` and `musicKeySprite(n, true)` paint
 *   the wood and the velvet in light tones, so at least half of the pixels
 *   inside each outline stay clear of `hcBg`; the room collapses to black.
 * - Cute and friendly: a crescent moon and stars on the plaque and in the lid
 *   mirror; nothing scary.
 *
 * Char legend (game sprite characters, see `game-palette.ts`):
 *   k ink   b woodDark  w wood  h woodLight   g gold  c cream  o pumpkin  e ember
 *   q plum  l lilac  v lavender  d indigoDeep  i indigo  u dusk  p periwinkle  m mint
 *   4 warmDeep  5 warmShade  6 warmMid  7 warmLight
 *
 * Anchors (relative to each sprite's top-left, see `MUSIC_BOX_METRICS`):
 * - the box stands on its bottom row; the dancer's feet (the HD ghost's
 *   bottom-centre) stand on `turntable`; the key's shaft meets the box at `keyMount`;
 * - the candle's wick tip is `candle.wick` (the scene draws a Candle_Flame there).
 *
 * _Requirements: music-box 7.1-7.8_
 */

import type { AnimSpec } from '../console/art/motion';
import type { Sprite } from '../console/art/sprites';
import { CANDLE_KEEPER_TILES } from './candle-keeper-tiles';
import type { GameTheme } from './game-palette';
import { HD_GHOST } from './ghost';
import { tightTextSprite } from './night-world';

const T = '.';

type Grid = string[][];

function blank(w: number, h: number): Grid {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => T));
}

function get(g: Grid, x: number, y: number): string {
  return g[y]?.[x] ?? T;
}

function set(g: Grid, x: number, y: number, ch: string): void {
  const row = g[y];
  if (row === undefined || x < 0 || x >= row.length) return;
  row[x] = ch;
}

function isOpaque(ch: string | undefined): boolean {
  return ch !== undefined && ch !== T && ch !== ' ';
}

/** Every opaque pixel that shares an edge with a transparent pixel (or the grid edge) becomes `ink`. */
function inkOutline4(g: Grid): void {
  const edges: Array<[number, number]> = [];
  g.forEach((row, y) => {
    row.forEach((ch, x) => {
      if (!isOpaque(ch)) return;
      const open =
        !isOpaque(get(g, x - 1, y)) || !isOpaque(get(g, x + 1, y)) || !isOpaque(get(g, x, y - 1)) || !isOpaque(get(g, x, y + 1));
      if (open) edges.push([x, y]);
    });
  });
  for (const [x, y] of edges) set(g, x, y, 'k');
}

function toSprite(g: Grid): Sprite {
  return Object.freeze({ rows: Object.freeze(g.map((row) => row.join(''))) });
}

/** 4x4 ordered (Bayer) dither thresholds, 0..15. */
const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function bayer(x: number, y: number): number {
  return (BAYER4[((y % 4) + 4) % 4]?.[((x % 4) + 4) % 4] ?? 0) / 16;
}

function inEllipse(x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean {
  const dx = (x + 0.5 - cx) / rx;
  const dy = (y + 0.5 - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

/** Replace every char of `from` by the char at the same index of `to`. */
function recolour(sprite: Sprite, from: string, to: string): Sprite {
  return Object.freeze({
    rows: Object.freeze(
      sprite.rows.map((row) =>
        [...row]
          .map((ch) => {
            const i = from.indexOf(ch);
            return i < 0 ? ch : to.charAt(i);
          })
          .join(''),
      ),
    ),
  });
}

// ---------------------------------------------------------------------------
// The music box
// ---------------------------------------------------------------------------

const BOX_W = 116;
const BOX_H = 104;
const LID = { x0: 10, x1: 105, y0: 0, y1: 39, r: 9 } as const;
const HINGE_Y = 40;
const TOP = { y0: 42, y1: 51 } as const;
const FRONT = { x0: 5, x1: 110, y0: 52, y1: 96 } as const;
const TURNTABLE = { cx: 58, cy: 47, rx: 20, ry: 4.5 } as const;
const MIRROR = { cx: 58, cy: 19, rx: 18, ry: 13 } as const;
const PLAQUE = { x0: 38, x1: 77, y0: 61, y1: 86 } as const;
/** The two gold hinges on the hinge row. */
const HINGES: ReadonlyArray<readonly [number, number]> = [
  [22, 30],
  [85, 93],
];
/** The ball feet: centre x and radius. */
const FEET: readonly number[] = [17, 98];
const FOOT_R = 7;

function inLid(x: number, y: number): boolean {
  if (x < LID.x0 || x > LID.x1 || y < LID.y0 || y > LID.y1) return false;
  const r = LID.r;
  if (y < LID.y0 + r) {
    if (x < LID.x0 + r) return inEllipse(x, y, LID.x0 + r, LID.y0 + r, r, r);
    if (x > LID.x1 - r) return inEllipse(x, y, LID.x1 + 1 - r, LID.y0 + r, r, r);
  }
  return true;
}

/** Distance in px from (x, y) to the lid's outside (0 on the rim). */
function lidDepth(x: number, y: number): number {
  let d = 0;
  while (d < 6 && inLid(x - d - 1, y) && inLid(x + d + 1, y) && inLid(x, y - d - 1) && inLid(x, y + d + 1)) d++;
  return d;
}

/** A crescent moon: a disc of radius r at (cx, cy) minus a disc shifted right and up. */
function inCrescent(x: number, y: number, cx: number, cy: number, r: number): boolean {
  return inEllipse(x, y, cx, cy, r, r) && !inEllipse(x, y, cx + r * 0.55, cy - r * 0.35, r * 0.85, r * 0.85);
}

function paintLid(g: Grid): void {
  for (let y = LID.y0; y <= LID.y1; y++) {
    for (let x = LID.x0; x <= LID.x1; x++) {
      if (!inLid(x, y)) continue;
      const depth = lidDepth(x, y);
      let ch: string;
      if (depth < 4) {
        // The wooden frame of the lid: lit top and left, shaded right and bottom.
        const fromRight = LID.x1 - x;
        if (depth === 3) ch = 'b';
        else if (fromRight <= 3 || y >= LID.y1 - 1) ch = 'b';
        else if (y <= LID.y0 + 3 || x <= LID.x0 + 3) ch = depth === 1 ? 'h' : 'w';
        else ch = 'w';
      } else {
        // Lilac velvet, darkening into plum toward the hinge and the right.
        const shade = (y - LID.y0) / (LID.y1 - LID.y0) * 0.7 + ((x - LID.x0) / (LID.x1 - LID.x0)) * 0.3;
        ch = shade > 0.55 + bayer(x, y) * 0.4 ? 'q' : 'l';
      }
      set(g, x, y, ch);
    }
  }
  // The oval mirror: a gold rim round a night-sky glass with a crescent moon and two stars.
  for (let y = 0; y < BOX_H; y++) {
    for (let x = 0; x < BOX_W; x++) {
      if (!inEllipse(x, y, MIRROR.cx, MIRROR.cy, MIRROR.rx, MIRROR.ry)) continue;
      const inner = inEllipse(x, y, MIRROR.cx, MIRROR.cy, MIRROR.rx - 2, MIRROR.ry - 2);
      if (!inner) {
        const lit = x + y < MIRROR.cx + MIRROR.cy - 4;
        const shade = x + y > MIRROR.cx + MIRROR.cy + 6;
        set(g, x, y, lit ? 'c' : shade ? '5' : 'g');
        continue;
      }
      if (!inEllipse(x, y, MIRROR.cx, MIRROR.cy, MIRROR.rx - 3, MIRROR.ry - 3)) {
        set(g, x, y, 'k');
        continue;
      }
      const sky = (y - (MIRROR.cy - MIRROR.ry)) / (2 * MIRROR.ry);
      set(g, x, y, sky > 0.55 + bayer(x, y) * 0.35 ? 'u' : 'i');
      if (inCrescent(x, y, MIRROR.cx - 5, MIRROR.cy - 1, 7)) set(g, x, y, x + y < MIRROR.cx + MIRROR.cy - 10 ? '7' : 'c');
    }
  }
  for (const [sx, sy] of [
    [MIRROR.cx + 8, MIRROR.cy - 5],
    [MIRROR.cx + 5, MIRROR.cy + 5],
    [MIRROR.cx + 11, MIRROR.cy + 2],
  ] as const) {
    set(g, sx, sy, 'g');
    set(g, sx - 1, sy, '5');
    set(g, sx + 1, sy, '5');
    set(g, sx, sy - 1, '5');
    set(g, sx, sy + 1, '5');
  }
  // The lid's bottom edge meets the hinge with a dark line.
  for (let x = LID.x0; x <= LID.x1; x++) set(g, x, LID.y1, 'k');
}

function paintBody(g: Grid): void {
  // Hinge row: dark wood with two gold hinges.
  for (let y = HINGE_Y; y < TOP.y0; y++) {
    for (let x = LID.x0; x <= LID.x1; x++) {
      const hinge = HINGES.some(([a, b]) => x >= a && x <= b);
      set(g, x, y, hinge ? (y === HINGE_Y ? 'c' : 'g') : y === HINGE_Y ? 'b' : 'k');
    }
  }
  // The open top: plum velvet with a dark back edge, wooden sides and the gold turntable.
  for (let y = TOP.y0; y <= TOP.y1; y++) {
    for (let x = FRONT.x0; x <= FRONT.x1; x++) {
      let ch: string;
      if (x <= FRONT.x0 + 2) ch = 'h';
      else if (x >= FRONT.x1 - 2) ch = 'b';
      else if (y === TOP.y0) ch = 'w';
      else if (y === TOP.y0 + 1) ch = 'd';
      else ch = (y - TOP.y0) / (TOP.y1 - TOP.y0) > 0.6 + bayer(x, y) * 0.3 ? 'l' : 'q';
      set(g, x, y, ch);
    }
  }
  for (let y = TOP.y0; y <= TOP.y1; y++) {
    for (let x = FRONT.x0; x <= FRONT.x1; x++) {
      const { cx, cy, rx, ry } = TURNTABLE;
      if (!inEllipse(x, y, cx, cy, rx, ry)) continue;
      const rim = !inEllipse(x, y, cx, cy - 0.5, rx - 2, ry - 1);
      if (rim) set(g, x, y, y >= cy ? '5' : 'g');
      else set(g, x, y, x < cx - 4 && y < cy ? '7' : 'c');
    }
  }
  // The front: gold trims, warm wood with a little grain, a plaque, corner brackets.
  for (let y = FRONT.y0; y <= FRONT.y1; y++) {
    for (let x = FRONT.x0; x <= FRONT.x1; x++) {
      let ch: string;
      const dy = y - FRONT.y0;
      if (dy === 0) ch = 'k';
      else if (dy === 1) ch = x % 6 === 2 ? 'c' : 'g';
      else if (dy === 2) ch = 'g';
      else if (dy === 3) ch = '5';
      else if (y >= FRONT.y1 - 3) ch = y === FRONT.y1 - 3 ? 'g' : y === FRONT.y1 - 2 ? '5' : 'b';
      else if (x <= FRONT.x0 + 2) ch = 'h';
      else if (x >= FRONT.x1 - 2) ch = 'b';
      else if (y >= FRONT.y1 - 7) ch = (y + x) % 2 === 0 ? 'b' : 'w';
      else ch = y % 6 === 1 && (x * 7 + y * 3) % 17 < 7 ? 'b' : 'w';
      set(g, x, y, ch);
    }
  }
  // The plaque: a gold frame round plum velvet with a sleepy crescent moon and stars.
  for (let y = PLAQUE.y0; y <= PLAQUE.y1; y++) {
    for (let x = PLAQUE.x0; x <= PLAQUE.x1; x++) {
      const edge = x === PLAQUE.x0 || x === PLAQUE.x1 || y === PLAQUE.y0 || y === PLAQUE.y1;
      const frame = x === PLAQUE.x0 + 1 || x === PLAQUE.x1 - 1 || y === PLAQUE.y0 + 1 || y === PLAQUE.y1 - 1;
      let ch: string;
      if (edge) ch = 'k';
      else if (frame) ch = x === PLAQUE.x1 - 1 || y === PLAQUE.y1 - 1 ? '5' : x === PLAQUE.x0 + 1 && y < PLAQUE.y0 + 6 ? 'c' : 'g';
      else ch = (y - PLAQUE.y0) / (PLAQUE.y1 - PLAQUE.y0) > 0.55 + bayer(x, y) * 0.4 ? 'd' : 'q';
      set(g, x, y, ch);
    }
  }
  const moonX = PLAQUE.x0 + 15;
  const moonY = PLAQUE.y0 + 13;
  for (let y = PLAQUE.y0 + 2; y < PLAQUE.y1 - 1; y++) {
    for (let x = PLAQUE.x0 + 2; x < PLAQUE.x1 - 1; x++) {
      if (inCrescent(x, y, moonX, moonY, 8)) set(g, x, y, x + y < moonX + moonY - 5 ? '7' : 'c');
    }
  }
  // A closed sleepy eye and a cheek on the moon: friendly, not a face to fear.
  set(g, moonX - 6, moonY - 1, 'k');
  set(g, moonX - 5, moonY, 'k');
  set(g, moonX - 4, moonY, 'k');
  set(g, moonX - 3, moonY - 1, 'k');
  set(g, moonX - 5, moonY + 3, 'o');
  set(g, moonX - 6, moonY + 3, 'o');
  for (const [sx, sy, big] of [
    [PLAQUE.x0 + 28, PLAQUE.y0 + 7, true],
    [PLAQUE.x0 + 32, PLAQUE.y0 + 17, false],
    [PLAQUE.x0 + 24, PLAQUE.y0 + 20, false],
  ] as const) {
    set(g, sx, sy, big ? 'c' : 'g');
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      set(g, sx + dx, sy + dy, 'g');
      if (big) set(g, sx + 2 * dx, sy + 2 * dy, '5');
    }
  }
  // Gold corner brackets.
  for (const [cx, cy, sx, sy] of [
    [FRONT.x0 + 3, FRONT.y0 + 4, 1, 1],
    [FRONT.x1 - 3, FRONT.y0 + 4, -1, 1],
    [FRONT.x0 + 3, FRONT.y1 - 4, 1, -1],
    [FRONT.x1 - 3, FRONT.y1 - 4, -1, -1],
  ] as const) {
    for (let i = 0; i < 7; i++) {
      set(g, cx + sx * i, cy, i === 0 ? 'c' : 'g');
      set(g, cx, cy + sy * i, i === 0 ? 'c' : 'g');
    }
  }
  // Two gold ball feet.
  for (const fx of FEET) {
    for (let y = FRONT.y1 + 1; y < BOX_H; y++) {
      for (let x = fx - FOOT_R; x <= fx + FOOT_R; x++) {
        if (!inEllipse(x, y, fx + 0.5, FRONT.y1 + 1.5, FOOT_R + 0.5, FOOT_R + 0.5)) continue;
        set(g, x, y, x < fx - 2 && y < FRONT.y1 + 4 ? 'c' : x > fx + 3 || y > FRONT.y1 + 5 ? '5' : 'g');
      }
    }
  }
}

function buildMusicBox(): Sprite {
  const g = blank(BOX_W, BOX_H);
  paintLid(g);
  paintBody(g);
  inkOutline4(g);
  return toSprite(g);
}

const MUSIC_BOX = buildMusicBox();
/** High contrast: wood and velvet in light tones (white and yellow on black), the dark lines kept. */
const MUSIC_BOX_HC = recolour(MUSIC_BOX, 'wlqhud5', 'hvvvcpg');

/** The music box in the current mode. */
export function musicBoxSprite(highContrast: boolean): Sprite {
  return highContrast ? MUSIC_BOX_HC : MUSIC_BOX;
}

// ---------------------------------------------------------------------------
// The wind-up key: four notch frames of one turn about its shaft
// ---------------------------------------------------------------------------

const KEY_W = 27;
const KEY_H = 27;
const KEY_SHAFT_Y = 13;
/** How much of its height the bow shows in each notch frame: face-on, turning, edge-on, turning (its back). */
const KEY_BOW_SQUASH: readonly number[] = [1, 0.55, 0.14, 0.55];

/**
 * One notch frame of the wind-up key, seen from the front while it turns
 * about its shaft: a gold shaft with a collar and a butterfly bow of two
 * round wings, each with a small hole. Frame 0 shows the bow face-on, 1 and 3
 * half turned (3 shows its darker back), 2 edge-on.
 */
function buildKey(notch: number): Sprite {
  const g = blank(KEY_W, KEY_H);
  const back = notch === 3;
  // A round gold boss on the box's side, then the shaft.
  for (let y = KEY_SHAFT_Y - 4; y <= KEY_SHAFT_Y + 4; y++) {
    for (let x = 0; x <= 3; x++) {
      if (!inEllipse(x, y, 0.5, KEY_SHAFT_Y + 0.5, 3.6, 4.6)) continue;
      set(g, x, y, y < KEY_SHAFT_Y - 1 ? 'c' : y > KEY_SHAFT_Y + 1 ? '5' : 'g');
    }
  }
  for (let x = 3; x <= 10; x++) {
    set(g, x, KEY_SHAFT_Y - 2, 'k');
    set(g, x, KEY_SHAFT_Y - 1, 'c');
    set(g, x, KEY_SHAFT_Y, 'g');
    set(g, x, KEY_SHAFT_Y + 1, '5');
    set(g, x, KEY_SHAFT_Y + 2, 'k');
  }
  const squash = KEY_BOW_SQUASH[notch] ?? 1;
  const cx = 17.5;
  const cy = KEY_SHAFT_Y + 0.5;
  const wingR = 6;
  const wingDy = 5.5 * squash;
  for (let y = 0; y < KEY_H; y++) {
    for (let x = 9; x < KEY_W; x++) {
      const dy = (y + 0.5 - cy) / Math.max(squash, 0.12);
      const py = cy + dy;
      const upper = inEllipse(x, py - 0.5, cx, cy - 5.5, wingR, wingR);
      const lower = inEllipse(x, py - 0.5, cx, cy + 5.5, wingR, wingR);
      const hub = Math.abs(y + 0.5 - cy) <= Math.max(1.5, 2.5 * squash) && Math.abs(x + 0.5 - cx) <= 3;
      if (!upper && !lower && !hub) continue;
      const hole =
        squash > 0.4 &&
        (inEllipse(x, py - 0.5, cx, cy - 6.5, 2, 2) || inEllipse(x, py - 0.5, cx, cy + 6.5, 2, 2));
      if (hole) continue;
      const lit = y + 0.5 < cy - wingDy * 0.6 && x < cx + 1;
      const shade = y + 0.5 > cy + wingDy * 0.6 || x > cx + 3;
      set(g, x, y, back ? (lit ? 'g' : shade ? 'b' : '5') : lit ? 'c' : shade ? '5' : 'g');
    }
  }
  inkOutline4(g);
  return toSprite(g);
}

const MUSIC_KEY: readonly Sprite[] = Object.freeze([0, 1, 2, 3].map(buildKey));
const MUSIC_KEY_HC: readonly Sprite[] = Object.freeze(MUSIC_KEY.map((s) => recolour(s, '5b', 'gg')));

/** Wind-up key frame `notch` (0..3) in the current mode. */
export function musicKeySprite(notch: number, highContrast: boolean): Sprite {
  const n = ((Math.trunc(Number.isFinite(notch) ? notch : 0) % 4) + 4) % 4;
  return (highContrast ? MUSIC_KEY_HC : MUSIC_KEY)[n]!;
}

// ---------------------------------------------------------------------------
// Notes: the repetition row's slots and the notes that float up while the box plays
// ---------------------------------------------------------------------------

const NOTE_W = 10;
const NOTE_H = 13;

/** An eighth note: an oval head bottom-left, a stem, a flag; body `fill`, light `lit`, shade `shade`. */
function buildNote(fill: string, lit: string, shade: string): Sprite {
  const g = blank(NOTE_W, NOTE_H);
  const stemX = 6;
  for (let y = 1; y <= 9; y++) {
    set(g, stemX, y, fill);
    set(g, stemX + 1, y, y < 3 ? lit : fill);
  }
  // The flag curls down to the right.
  for (const [x, y] of [
    [8, 2],
    [8, 3],
    [9, 4],
    [9, 5],
    [8, 6],
  ] as const) {
    set(g, x, y, y === 2 ? lit : fill);
  }
  for (let y = 7; y < NOTE_H; y++) {
    for (let x = 0; x < 8; x++) {
      if (!inEllipse(x, y, 4, 10, 4, 2.6)) continue;
      set(g, x, y, x <= 3 && y <= 9 ? lit : x >= 5 || y >= 11 ? shade : fill);
    }
  }
  // Rim so the outline pass draws a clean single line.
  const out = blank(NOTE_W + 2, NOTE_H + 2);
  g.forEach((row, y) => row.forEach((ch, x) => set(out, x + 1, y + 1, ch)));
  // Collect first, then paint, so the new outline pixels do not spread the outline further.
  const rim: Array<[number, number]> = [];
  out.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (isOpaque(ch)) return;
      const near = [get(out, x - 1, y), get(out, x + 1, y), get(out, x, y - 1), get(out, x, y + 1)].some(isOpaque);
      if (near) rim.push([x, y]);
    }),
  );
  for (const [x, y] of rim) set(out, x, y, 'k');
  return toSprite(out);
}

const NOTE_SLOT_LIT = buildNote('g', 'c', '5');
const NOTE_SLOT_UNLIT = buildNote('i', 'u', 'd');
const NOTE_SLOT_UNLIT_HC = recolour(NOTE_SLOT_UNLIT, 'iud', 'ccc');

/** The floating notes: the eighth note in four soft colours. */
const FLOAT_NOTES: readonly Sprite[] = Object.freeze([
  buildNote('c', '7', 'v'),
  buildNote('m', 'c', 'u'),
  buildNote('l', 'v', 'q'),
  buildNote('7', 'c', '6'),
]);

/** A note slot of the repetition row: lit once its repetition is played. */
export function noteSlotSprite(lit: boolean, highContrast: boolean): Sprite {
  if (lit) return NOTE_SLOT_LIT;
  return highContrast ? NOTE_SLOT_UNLIT_HC : NOTE_SLOT_UNLIT;
}

// ---------------------------------------------------------------------------
// The stage room: wall, curtains, valance, shelf, corbels, candle, light pool, skirting
// ---------------------------------------------------------------------------

const VIEW_W = 320;
const VIEW_H = 240;

/** The wallpaper: indigo with a small dusk diamond every 16 px, lightly dithered. */
function buildWall(): Sprite {
  const g = blank(16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      let ch = bayer(x, y) < 0.18 ? 'i' : 'd';
      if (d <= 2) ch = d <= 1 ? 'u' : 'i';
      set(g, x, y, ch);
    }
  }
  return toSprite(g);
}

const CURTAIN_W = 62;
const TIE_Y = 134;
const FOLDS = 5;

function curtainWidth(y: number): number {
  if (y < TIE_Y) return Math.round(56 - 28 * (y / TIE_Y) ** 1.8);
  if (y < TIE_Y + 7) return 28;
  const t = (y - TIE_Y - 7) / (VIEW_H - 1 - TIE_Y - 7);
  return Math.round(28 + 18 * t ** 0.8);
}

/** The left stage curtain: plum folds lit on the left, gathered by a gold rope with a tassel. */
function buildCurtain(): Sprite {
  const g = blank(CURTAIN_W, VIEW_H);
  for (let y = 0; y < VIEW_H; y++) {
    const w = curtainWidth(y);
    const band = y - TIE_Y;
    for (let x = 0; x < CURTAIN_W; x++) {
      if (band >= 0 && band < 7) {
        if (x > w + 1) continue;
        if (band === 0 || band === 6 || x === w + 1) set(g, x, y, 'k');
        else if (band === 1 || band === 2) set(g, x, y, (x + band) % 4 === 0 ? 'c' : 'g');
        else set(g, x, y, (x + band) % 4 === 0 ? 'g' : '5');
        continue;
      }
      if (x > w) continue;
      if (x === w) {
        set(g, x, y, 'k');
        continue;
      }
      const u = ((x + 0.5) / w) * FOLDS;
      const f = u - Math.floor(u);
      let ch: string;
      if (f < 0.14) ch = 'l';
      else if (f < 0.2) ch = bayer(x, y) < 0.5 ? 'l' : 'q';
      else if (f < 0.62) ch = 'q';
      else if (f < 0.8) ch = bayer(x, y) < 0.5 ? 'd' : 'q';
      else ch = 'd';
      set(g, x, y, ch);
    }
  }
  // The tassel hangs from the rope's knot.
  const tassel = [
    '..kkkk..',
    '.kcggok.',
    '.kgggok.',
    '..kggk..',
    '.kggg5k.',
    'kgg5g55k',
    'kg5g5g5k',
    'kg5g5g5k',
    'k5k5k5kk',
    '.k.k.k..',
  ];
  tassel.forEach((line, dy) =>
    [...line].forEach((ch, dx) => {
      if (isOpaque(ch)) set(g, 26 + dx, TIE_Y + 7 + dy, ch);
    }),
  );
  return toSprite(g);
}

const VALANCE_H = 20;
const SCALLOP = 40;

function valanceEdge(x: number): number {
  const t = ((x % SCALLOP) - (SCALLOP - 1) / 2) / ((SCALLOP - 1) / 2);
  return 10 + Math.round(5 * (1 - t * t));
}

/** The valance: a wooden rod and a scalloped plum pelmet with gold trim and little bobbles. */
function buildValance(): Sprite {
  const g = blank(VIEW_W, VALANCE_H);
  for (let x = 0; x < VIEW_W; x++) {
    const edge = valanceEdge(x);
    for (let y = 0; y < VALANCE_H; y++) {
      let ch = T;
      if (y === 0 || y === 4) ch = 'k';
      else if (y === 1) ch = 'h';
      else if (y <= 3) ch = 'w';
      else if (y < edge - 1) ch = y === 5 ? 'l' : x % 6 === 0 ? 'd' : 'q';
      else if (y === edge - 1) ch = x % 4 === 2 ? 'c' : 'g';
      else if (y === edge) ch = 'k';
      set(g, x, y, ch);
    }
    const s = x % SCALLOP;
    const bobble = ['.kk.', 'kgck', 'kg5k', '.kk.'];
    if (s >= 18 && s <= 21) {
      bobble.forEach((line, dy) => {
        const ch = line.charAt(s - 18);
        if (isOpaque(ch)) set(g, x, 16 + dy, ch);
      });
    }
  }
  return toSprite(g);
}

const SHELF_W = 240;
const SHELF_H = 8;

/** The shelf plank: a lit top edge, warm wood with grain, a shaded lip. */
function buildShelf(): Sprite {
  const g = blank(SHELF_W, SHELF_H);
  for (let y = 0; y < SHELF_H; y++) {
    for (let x = 0; x < SHELF_W; x++) {
      let ch: string;
      if (y === 0 || y === SHELF_H - 1 || x === 0 || x === SHELF_W - 1) ch = 'k';
      else if (y === 1) ch = 'h';
      else if (y === SHELF_H - 2) ch = 'b';
      else ch = y === 3 && x % 29 >= 6 && x % 29 <= 11 ? 'b' : y === 5 && x % 23 >= 14 && x % 23 <= 17 ? 'b' : 'w';
      set(g, x, y, ch);
    }
  }
  return toSprite(g);
}

/** A small wooden corbel under the shelf. */
const CORBEL: Sprite = Object.freeze({
  rows: Object.freeze([
    'kkkkkkkkkkkk',
    'khwwwwwwwwbk',
    '.khwwwwwwbk.',
    '..khwwwwbk..',
    '...khwwbk...',
    '....khbk....',
    '.....kk.....',
  ]),
});

const CANDLE_W = 12;
const CANDLE_H = 26;
/** The candle's wick tip, where the scene stands a Candle_Flame. */
const CANDLE_WICK = Object.freeze({ x: 5, y: 1 });

/** A cream candle with a little melted drip on a gold holder with a ring handle. */
function buildCandle(): Sprite {
  const rows = [
    '.....k......',
    '.....k......',
    '...kkkkk....',
    '...k7cck....',
    '...k7cvk....',
    '...kccvk....',
    '..kkccvk....',
    '..k7kcvk....',
    '..kckcvk....',
    '...k7cvk....',
    '...kccvk....',
    '...kccvk....',
    '...k7cvk....',
    '...kccvk....',
    '...kccvk....',
    '...kccvk....',
    '...kccvk....',
    '...kccvk....',
    '...kccvk....',
    '..kkkkkkkk..',
    '.kcgggggg5k.',
    'kcggggggg55k',
    'k5gggggg55kk',
    '.kk555555kgk',
    '...kkkkkkkk.',
    '............',
  ];
  return Object.freeze({ rows: Object.freeze(rows) });
}

/** A soft pool of lamp light on the wall behind the box: dusk in an ordered dither, densest in the middle. */
function buildLightPool(): Sprite {
  const w = 168;
  const h = 96;
  const g = blank(w, h);
  const cx = w / 2;
  const cy = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = ((x + 0.5 - cx) / cx) ** 2 + ((y + 0.5 - cy) / cy) ** 2;
      if (d >= 1) continue;
      const density = (1 - d) * 0.9;
      if (bayer(x, y) < density) set(g, x, y, density > 0.6 ? 'u' : 'i');
    }
  }
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// By day: light wallpaper, a sunlit pool, and the stage window (night and day)
// ---------------------------------------------------------------------------

/**
 * The wallpaper by day: soft `lavender` with a small `cream` diamond in a
 * `lilac` ring every 16 px and a light `lilac` ordered dither, so the room is bright and calm
 * and the plum curtains and the wood stand out against it.
 */
function buildWallDay(): Sprite {
  const g = blank(16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      let ch = bayer(x, y) < 0.12 ? 'l' : 'v';
      if (d <= 2) ch = d <= 1 ? 'c' : 'l';
      set(g, x, y, ch);
    }
  }
  return toSprite(g);
}

/**
 * The sunlit pool on the wall behind the box by day: the lamp pool's shape in
 * `cream` dots, densest in the middle. Steady.
 */
function buildLightPoolDay(): Sprite {
  const w = 168;
  const h = 96;
  const g = blank(w, h);
  const cx = w / 2;
  const cy = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = ((x + 0.5 - cx) / cx) ** 2 + ((y + 0.5 - cy) / cy) ** 2;
      if (d >= 1) continue;
      const density = (1 - d) * 0.6;
      if (bayer(x, y) < density) set(g, x, y, 'c');
    }
  }
  return toSprite(g);
}

const WINDOW_W = 84;
const WINDOW_H = 62;
/** The window's frame width (ink line included) and its top corners' radius. */
const WINDOW_FRAME = 4;
const WINDOW_R = 12;
/** The muntins: a 2-px cross through the middle of the panes. */
const WINDOW_BAR_X = Math.floor(WINDOW_W / 2) - 1;
const WINDOW_BAR_Y = 30;

function inWindow(x: number, y: number, inset: number): boolean {
  if (x < inset || x >= WINDOW_W - inset || y < inset || y >= WINDOW_H) return false;
  const r = WINDOW_R - inset;
  if (y < inset + r) {
    if (x < inset + r) return inEllipse(x, y, inset + r, inset + r, r, r);
    if (x >= WINDOW_W - inset - r) return inEllipse(x, y, WINDOW_W - inset - r, inset + r, r, r);
  }
  return true;
}

/**
 * The middle of the moon or the sun in the window, in window px: the upper-right
 * pane, right of the floating notes' lanes. The scene draws it as its own
 * sprite over the window, the notes and everything else in the sky.
 */
const SKY_BODY = { cx: 63, cy: 16 } as const;
/** Sky kept clear round the moon or the sun (no star, no cloud), in window px from its middle. */
const SKY_BODY_CLEAR = 11;

function inSkyBody(x: number, y: number): boolean {
  return Math.abs(x + 0.5 - SKY_BODY.cx) <= SKY_BODY_CLEAR && Math.abs(y + 0.5 - SKY_BODY.cy) <= SKY_BODY_CLEAR;
}

/** Every transparent pixel that shares an edge with an opaque one becomes `ink`: an outline outside the shape. */
function rimOutline(g: Grid): void {
  const rim: Array<[number, number]> = [];
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (isOpaque(ch)) return;
      if ([get(g, x - 1, y), get(g, x + 1, y), get(g, x, y - 1), get(g, x, y + 1)].some(isOpaque)) rim.push([x, y]);
    }),
  );
  for (const [x, y] of rim) set(g, x, y, 'k');
}

/**
 * The window's moon, 17 x 17: a round, sleepy, smiling moon (closed happy
 * eyes, rosy cheeks), lit on its upper-left, one `ink` outline.
 */
function buildWindowMoon(): Sprite {
  const size = 17;
  const c = 8;
  const g = blank(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - c;
      const dy = y - c;
      if (dx * dx + dy * dy > 7.3 * 7.3) continue;
      const light = -dx - dy;
      set(g, x, y, light > 5 ? 'c' : light < -6 ? 'g' : '7');
    }
  }
  rimOutline(g);
  // Closed happy eyes, a small smile and two rosy cheeks.
  for (const [x, y, ch] of [
    [4, 7, 'k'], [5, 8, 'k'], [6, 7, 'k'],
    [10, 7, 'k'], [11, 8, 'k'], [12, 7, 'k'],
    [7, 11, 'k'], [8, 12, 'k'], [9, 11, 'k'],
    [4, 10, 'o'], [12, 10, 'o'],
  ] as const) {
    set(g, x, y, ch);
  }
  return toSprite(g);
}

/**
 * The window's sun, 19 x 19: a round, smiling sun (open eyes, rosy cheeks)
 * with eight short steady rays, every part outlined in `ink` so it stays clear
 * on the light day sky. Its rays never move.
 */
function buildWindowSun(): Sprite {
  const size = 19;
  const c = 9;
  const g = blank(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - c;
      const dy = y - c;
      const d = Math.hypot(dx, dy);
      if (d <= 5.2) {
        const light = -dx - dy;
        set(g, x, y, light > 3.5 ? '7' : light < -4 ? '6' : 'g');
        continue;
      }
      // Eight rays: on the axes and the diagonals, from just outside the disc.
      const onAxis = (dx === 0 || dy === 0) && d >= 7 && d <= 8;
      const onDiagonal = Math.abs(dx) === Math.abs(dy) && Math.abs(dx) >= 5 && Math.abs(dx) <= 6;
      if (onAxis || onDiagonal) set(g, x, y, 'g');
    }
  }
  rimOutline(g);
  for (const [x, y, ch] of [
    [7, 8, 'k'], [11, 8, 'k'],
    [7, 11, 'k'], [8, 12, 'k'], [9, 12, 'k'], [10, 12, 'k'], [11, 11, 'k'],
    [6, 10, 'o'], [12, 10, 'o'],
  ] as const) {
    set(g, x, y, ch);
  }
  return toSprite(g);
}

const WINDOW_MOON = buildWindowMoon();
const WINDOW_SUN = buildWindowSun();

/** The moon (night) or the sun (day) of the stage window, drawn over the window centred on its sky spot. */
export function stageSkyBodySprite(theme: GameTheme): Sprite {
  return theme === 'day' ? WINDOW_SUN : WINDOW_MOON;
}

/**
 * The stage window behind the box, `WINDOW_W` x `WINDOW_H`: a wooden frame
 * with rounded top corners, lit on the upper-left, and a cross of muntins over
 * four panes. Its foot runs on behind the box's lid. At night the panes show
 * the night sky (a dithered fade) and a few stars; by day a blue sky and a
 * white cloud. The moon or the sun is its own sprite (`stageSkyBodySprite`),
 * drawn over the window in the upper-right pane, where no star or cloud is.
 */
function buildStageWindow(theme: GameTheme): Sprite {
  const g = blank(WINDOW_W, WINDOW_H);
  const day = theme === 'day';
  const sky = day ? (['1', '2', '3'] as const) : (['z', '1', '2'] as const);
  for (let y = 0; y < WINDOW_H; y++) {
    for (let x = 0; x < WINDOW_W; x++) {
      if (!inWindow(x, y, 0)) continue;
      if (!inWindow(x, y, WINDOW_FRAME)) {
        // The frame: ink edge, a lit rim up and left, wood, a shaded rim down and right.
        const outer = !inWindow(x, y, 1);
        const inner = inWindow(x, y, WINDOW_FRAME - 1);
        const left = x < WINDOW_W / 2;
        set(g, x, y, outer || inner ? 'k' : !inWindow(x, y, 2) ? (left || y < 8 ? 'h' : 'b') : 'w');
        continue;
      }
      const bar = (x >= WINDOW_BAR_X && x <= WINDOW_BAR_X + 1) || (y >= WINDOW_BAR_Y && y <= WINDOW_BAR_Y + 1);
      if (bar) {
        set(g, x, y, x === WINDOW_BAR_X || y === WINDOW_BAR_Y ? 'h' : 'b');
        continue;
      }
      const t = (y - WINDOW_FRAME) / (WINDOW_H - WINDOW_FRAME);
      const pos = t * (sky.length - 1);
      const lo = Math.min(sky.length - 1, Math.floor(pos));
      set(g, x, y, bayer(x, y) < pos - lo ? sky[Math.min(sky.length - 1, lo + 1)]! : sky[lo]!);
    }
  }
  const pane = (x: number, y: number): boolean => {
    const ch = get(g, x, y);
    return sky.includes(ch as never);
  };
  const paint = (x0: number, y0: number, rows: readonly string[]): void => {
    rows.forEach((line, dy) =>
      [...line].forEach((ch, dx) => {
        if (isOpaque(ch) && pane(x0 + dx, y0 + dy)) set(g, x0 + dx, y0 + dy, ch);
      }),
    );
  };
  if (day) {
    // A white cloud in the upper-left pane; the sun (`stageSkyBodySprite`) shines in the upper-right one.
    paint(6, 11, [
      '.....cccc.......',
      '..cccyyyyc..cc..',
      '.cyyyyyyyyccyyc.',
      'cyyyyyyyyyyyyyyc',
      '3xxyyyyyyyyyyxx3',
      '.33xxxxxxxxxx33.',
    ]);
  } else {
    // A few stars; the moon (`stageSkyBodySprite`) rests in the upper-right pane, clear of them.
    for (const [x, y] of [[12, 10], [27, 16], [16, 24], [33, 8], [48, 26], [76, 36], [62, 40], [72, 30], [10, 44], [28, 50]] as const) {
      if (pane(x, y) && !inSkyBody(x, y)) set(g, x, y, (x + y) % 3 === 0 ? 'c' : 'p');
    }
  }
  return toSprite(g);
}

/**
 * A Finale sparkle by day: the night sparkle one px larger on each side with
 * a 1-px `ink` rim round it and its warm tones a step warmer, so it stays
 * clear on the light wallpaper. Same frames, same twinkle.
 */
function rimmed(sprite: Sprite): Sprite {
  const w = (sprite.rows[0]?.length ?? 0) + 2;
  const g = blank(w, sprite.rows.length + 2);
  sprite.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (isOpaque(ch)) set(g, x + 1, y + 1, ch === '6' ? 'o' : ch === '7' ? 'c' : ch);
    }),
  );
  const rim: Array<[number, number]> = [];
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (isOpaque(ch)) return;
      if ([get(g, x - 1, y), get(g, x + 1, y), get(g, x, y - 1), get(g, x, y + 1)].some(isOpaque)) rim.push([x, y]);
    }),
  );
  for (const [x, y] of rim) set(g, x, y, 'k');
  return toSprite(g);
}

/** The stage window at night or by day. */
export function stageWindowSprite(theme: GameTheme): Sprite {
  return theme === 'day' ? STAGE_WINDOW_DAY : STAGE_WINDOW;
}

const STAGE_WINDOW = buildStageWindow('night');
const STAGE_WINDOW_DAY = buildStageWindow('day');

/** The skirting board along the floor. */
function buildSkirting(): Sprite {
  const g = blank(VIEW_W, 14);
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < VIEW_W; x++) {
      set(g, x, y, y === 0 ? 'k' : y === 1 ? 'h' : y === 2 ? 'w' : y === 3 ? 'b' : y === 4 ? 'k' : (x + y) % 9 === 0 ? 'w' : 'b');
    }
  }
  return toSprite(g);
}

/** The note icon of the progress display, gold with a cream shine (14 x 15 with its outline). */
const NOTE_ICON = NOTE_SLOT_LIT;

function mirrored(sprite: Sprite): Sprite {
  return Object.freeze({ rows: Object.freeze(sprite.rows.map((row) => [...row].reverse().join(''))) });
}

/**
 * The dancer's turn on the turntable, the shared HD ghost in four poses: at
 * rest facing us, waving with its hand up, then the same two from its other
 * side (mirrored), so it seems to turn round while it waves. Frame 0 is the
 * ghost's own rest frame.
 */
const DANCER: readonly Sprite[] = Object.freeze([
  HD_GHOST.idle[0]!,
  HD_GHOST.wave[2]!,
  mirrored(HD_GHOST.idle[0]!),
  mirrored(HD_GHOST.wave[2]!),
]);

/** A Finale sparkle twinkling: the small and the bright spark of the lantern Spark_Puff. */
const SPARKLE: readonly Sprite[] = Object.freeze(CANDLE_KEEPER_TILES.lanternSpark.slice(0, 2));

// ---------------------------------------------------------------------------
// The song plaque
// ---------------------------------------------------------------------------

/** The plaque's body height (outline included), its drop shadow and the font scale of its text (regular). */
const PLAQUE_H = 32;
const PLAQUE_SHADOW = 2;
const PLAQUE_TEXT_SCALE = 2;
/** Space from the plaque's edge to the text, outline and rule included. */
const PLAQUE_SIDE = 9;
/** Row of the plaque where the glyph cell's row 0 goes: the cap (cell rows 3-9) centred, the descenders above the rule. */
const PLAQUE_GLYPH_TOP = 4;

/**
 * The song plaque under the shelf: the song's name (the regular cut at font
 * scale 2, so the longest name fits the screen on one line),
 * `ink` on `cream` paper (at least 7:1), one `ink` outline, a
 * `lavender` inner rule with `gold` corner pins and a hard 2-px `ink` drop
 * shadow, like the console's caption plaque. As wide as the name needs
 * (`PLAQUE_SIDE` px each side of the ink). High contrast: white paper, black
 * text, a yellow pin.
 */
export function songPlaqueSprite(title: string): Sprite {
  const text = tightTextSprite(title, 'k', PLAQUE_TEXT_SCALE, 'regular');
  const textW = title.trim() === '' ? 0 : (text.rows[0]?.length ?? 0);
  const w = textW + 2 * PLAQUE_SIDE;
  const h = PLAQUE_H;
  const g = blank(w + PLAQUE_SHADOW, h + PLAQUE_SHADOW);
  const corner = (x: number, y: number): boolean =>
    (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (corner(x, y)) continue;
      // The hard shadow first, then the body over it.
      set(g, x + PLAQUE_SHADOW, y + PLAQUE_SHADOW, 'k');
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (corner(x, y)) {
        set(g, x, y, T);
        continue;
      }
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || (x === 1 && (y === 1 || y === h - 2)) || (x === w - 2 && (y === 1 || y === h - 2));
      const rule = (x === 2 || x === w - 3) && y >= 2 && y <= h - 3 ? true : (y === 2 || y === h - 3) && x >= 2 && x <= w - 3;
      set(g, x, y, edge ? 'k' : rule ? 'v' : 'c');
    }
  }
  // Gold corner pins on the rule.
  for (const [x, y] of [
    [2, 2],
    [w - 3, 2],
    [2, h - 3],
    [w - 3, h - 3],
  ] as const) {
    set(g, x, y, 'g');
  }
  text.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== 'k') return;
      set(g, PLAQUE_SIDE + x, PLAQUE_GLYPH_TOP + y, 'k');
    }),
  );
  return toSprite(g);
}

// ---------------------------------------------------------------------------
// Public tile set, metrics and animations
// ---------------------------------------------------------------------------

/**
 * The Music_Box_Tiles. Prop_Sprites with an `ink` outline: `box`, every `key`
 * frame, `noteSlotLit`, `noteSlotUnlit`, every `floatNotes` sprite, `candle`,
 * `corbel`. `dancer` (the HD ghost's 4 turn poses) and `sparkle` (2 twinkle
 * frames) are the frames of `DANCER_TURN_ANIM` and `SPARKLE_TWINKLE_ANIM`.
 * Room pieces (no outline round the whole piece): `wall` (tileable
 * 16 x 16), `curtain` (the left one; the right one is it mirrored), `valance`,
 * `shelf`, `lightPool` (steady ordered dither), `skirting`.
 */
export const MUSIC_BOX_TILES = Object.freeze({
  box: MUSIC_BOX,
  key: MUSIC_KEY,
  noteSlotLit: NOTE_SLOT_LIT,
  noteSlotUnlit: NOTE_SLOT_UNLIT,
  floatNotes: FLOAT_NOTES,
  noteIcon: NOTE_ICON,
  dancer: DANCER,
  sparkle: SPARKLE,
  wall: buildWall(),
  curtain: buildCurtain(),
  valance: buildValance(),
  shelf: buildShelf(),
  corbel: CORBEL,
  candle: buildCandle(),
  lightPool: buildLightPool(),
  skirting: buildSkirting(),
  window: STAGE_WINDOW,
});

/**
 * The stage room's day pieces, drawn with the day palette: `wall` (tileable
 * 16 x 16, lavender with cream diamonds), `lightPool` (a sunlit pool in the
 * lamp pool's rect) and `window` (the stage window with a blue sky, a little
 * sun and a cloud) and `sparkle` (the Finale's sparkles with an `ink` rim, so
 * they stay clear on the light wall). Every other tile is the night one in
 * the day palette.
 */
export const MUSIC_BOX_DAY_TILES = Object.freeze({
  wall: buildWallDay(),
  lightPool: buildLightPoolDay(),
  window: STAGE_WINDOW_DAY,
  sparkle: Object.freeze(SPARKLE.map(rimmed)),
});

export type MusicBoxTiles = typeof MUSIC_BOX_TILES;

/** Sizes and anchors of the Music_Box_Tiles, relative to each sprite's top-left. */
export const MUSIC_BOX_METRICS = Object.freeze({
  box: Object.freeze({
    w: BOX_W,
    h: BOX_H,
    /** The dancer's feet: the HD ghost's bottom-centre stands here, on the turntable. */
    turntable: Object.freeze({ x: TURNTABLE.cx, y: TURNTABLE.cy + 1 }),
    /** The key's shaft meets the box's right side here (the key sprite's left-middle). */
    keyMount: Object.freeze({ x: FRONT.x1 + 1, y: FRONT.y0 + 20 }),
    /** Where floating notes leave the box: just above the lid's top edge. */
    notesFrom: Object.freeze({ x: TURNTABLE.cx, y: LID.y0 + 4 }),
  }),
  key: Object.freeze({ w: KEY_W, h: KEY_H, shaftY: KEY_SHAFT_Y }),
  note: Object.freeze({ w: NOTE_W + 2, h: NOTE_H + 2 }),
  curtain: Object.freeze({ w: CURTAIN_W, h: VIEW_H }),
  valance: Object.freeze({ w: VIEW_W, h: VALANCE_H }),
  shelf: Object.freeze({ w: SHELF_W, h: SHELF_H }),
  candle: Object.freeze({ w: CANDLE_W, h: CANDLE_H, wick: CANDLE_WICK }),
  window: Object.freeze({
    w: WINDOW_W,
    h: WINDOW_H,
    /** The middle of the moon or the sun (`stageSkyBodySprite`), in window px. */
    skyBody: Object.freeze({ cx: SKY_BODY.cx, cy: SKY_BODY.cy }),
  }),
  /** The song plaque (`songPlaqueSprite`): its body's height and the hard shadow under it. */
  plaque: Object.freeze({ h: PLAQUE_H, shadow: PLAQUE_SHADOW, textScale: PLAQUE_TEXT_SCALE }),
});

/** The dancer's turn while the box plays: 4 poses, 3 changes per second (position and pose only). */
export const DANCER_TURN_ANIM: AnimSpec = { name: 'musicBoxDancer', frames: 4, fps: 3, idle: true };
/** A falling sparkle of the Finale twinkles between two frames, 2 changes per second. */
export const SPARKLE_TWINKLE_ANIM: AnimSpec = { name: 'musicBoxSparkle', frames: 2, fps: 2, idle: true };

/** Every Music Box tile animation (each loop within the flash limit). */
export const MUSIC_BOX_ANIMS: readonly AnimSpec[] = Object.freeze([DANCER_TURN_ANIM, SPARKLE_TWINKLE_ANIM]);

/**
 * The app icons, drawn in code like the rest of the art: the friendly HD ghost
 * (`HD_GHOST.idle[0]`, the calm rest look) floats over a small gold skeleton
 * key, in front of an indigo moon disc on the night-blue console wall colour,
 * with a few stars. One 48x48 art-pixel picture, scaled up with whole-number
 * nearest-neighbour steps, so every art pixel stays a crisp square.
 *
 * Pure data and functions (no DOM, no Node API); `png.ts` turns the pixels
 * into files at build time. No image file is committed.
 */
import { HD_GHOST } from '../src/art/ghost';
import { GAME_PALETTE, GAME_SPRITE_PALETTE } from '../src/art/game-palette';
import type { Sprite } from '../src/console/art/sprites';
import type { RgbaImage } from './png';

/** `any` icons fill the square; a `maskable` icon keeps its subject in the safe zone. */
export type IconPurpose = 'any' | 'maskable';

/** One icon file the build writes. */
export interface IconSpec {
  readonly fileName: string;
  readonly size: number;
  readonly purpose: IconPurpose;
}

/** The manifest icons: 192 and 512 for `any`, one 512 `maskable`. */
export const MANIFEST_ICONS: readonly IconSpec[] = Object.freeze([
  Object.freeze({ fileName: 'icons/icon-192.png', size: 192, purpose: 'any' as const }),
  Object.freeze({ fileName: 'icons/icon-512.png', size: 512, purpose: 'any' as const }),
  Object.freeze({ fileName: 'icons/icon-maskable-512.png', size: 512, purpose: 'maskable' as const }),
]);

/** The iOS home-screen icon (iOS rounds the corners itself; it must be opaque). */
export const APPLE_TOUCH_ICON: IconSpec = Object.freeze({
  fileName: 'icons/apple-touch-icon.png',
  size: 180,
  purpose: 'any' as const,
});

/** Every icon file, manifest icons first. */
export const ALL_ICONS: readonly IconSpec[] = Object.freeze([...MANIFEST_ICONS, APPLE_TOUCH_ICON]);

/**
 * The radius of the maskable safe zone as a fraction of the icon size: the
 * circle of 80 % diameter in the middle that every mask shape keeps.
 */
export const MASKABLE_SAFE_RADIUS = 0.4;

/** Width and height of the icon picture, in art px. */
export const ICON_GRID = 48;

/** The background character: `indigoDeep`, the page and console wall colour. */
export const ICON_BACKGROUND_CHAR = 'd';

/**
 * A small gold skeleton key (22x9 art px): a round bow with a hole, a shaft lit
 * from the top-left like every sprite, and a two-tooth bit. `k` ink outline,
 * `c` cream glint, `g` gold, `5` warm shade (`GAME_SPRITE_PALETTE`).
 */
export const ICON_KEY: Sprite = Object.freeze({
  rows: Object.freeze([
    '..kkkk................',
    '.kccggk...............',
    'kcgkkggkkkkkkkkkkkkkk.',
    'kgk..kgcccgggggggggggk',
    'kgk..k5g5555555555555k',
    'kggkk55kkkkkkkg555g55k',
    '.k5555k......kg5kkg5k.',
    '..kkkk.......kg5kkg5k.',
    '.............kkkkkkkk.',
  ]),
});

/** A rectangle in art px or output px. */
export interface IconRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The composed icon picture: rows of sprite characters, and where the ghost and key are. */
export interface IconArt {
  readonly rows: readonly string[];
  /** The bounding box of every pixel that is not background (moon, stars, ghost, key). */
  readonly artwork: IconRect;
  /** The bounding box of the ghost and the key (the part a mask must never cut). */
  readonly subject: IconRect;
}

const MOON = { cx: 24, cy: 23, r: 20.5, char: 'i' } as const;
const STARS: ReadonlyArray<readonly [number, number, string]> = [
  [6, 7, 'c'],
  [41, 5, 'p'],
  [43, 13, 'c'],
  [4, 18, 'p'],
  [44, 34, 'p'],
  [5, 40, 'c'],
  [40, 44, 'c'],
];
const GHOST_AT = { x: 8, y: 1 } as const;
const KEY_AT = { x: 13, y: 34 } as const;

/** Grows a bounding box over the points it is given. */
function boundsTracker(): { add: (x: number, y: number) => void; rect: () => IconRect } {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  return {
    add(x, y) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    },
    rect: () => Object.freeze({ x: left, y: top, width: right - left + 1, height: bottom - top + 1 }),
  };
}

function composeIconArt(): IconArt {
  const grid: string[][] = Array.from({ length: ICON_GRID }, () =>
    Array<string>(ICON_GRID).fill(ICON_BACKGROUND_CHAR),
  );
  const put = (x: number, y: number, char: string): void => {
    (grid[y] as string[])[x] = char;
  };
  for (let y = 0; y < ICON_GRID; y++) {
    for (let x = 0; x < ICON_GRID; x++) {
      const dx = x + 0.5 - MOON.cx;
      const dy = y + 0.5 - MOON.cy;
      if (dx * dx + dy * dy <= MOON.r * MOON.r) put(x, y, MOON.char);
    }
  }
  for (const [x, y, char] of STARS) put(x, y, char);

  const subject = boundsTracker();
  const stamp = (sprite: Sprite, at: { readonly x: number; readonly y: number }): void => {
    sprite.rows.forEach((row, sy) => {
      [...row].forEach((char, sx) => {
        if (char === '.' || char === ' ') return;
        put(at.x + sx, at.y + sy, char);
        subject.add(at.x + sx, at.y + sy);
      });
    });
  };
  stamp(HD_GHOST.idle[0] as Sprite, GHOST_AT);
  stamp(ICON_KEY, KEY_AT);

  const artwork = boundsTracker();
  grid.forEach((row, y) => row.forEach((char, x) => char !== ICON_BACKGROUND_CHAR && artwork.add(x, y)));

  return Object.freeze({
    rows: Object.freeze(grid.map((row) => row.join(''))),
    artwork: artwork.rect(),
    subject: subject.rect(),
  });
}

/** The icon picture, composed once. */
export const ICON_ART: IconArt = composeIconArt();

/** The [r, g, b] of a sprite character from the game palette. */
function rgbOf(char: string): readonly [number, number, number] {
  const token = GAME_SPRITE_PALETTE[char];
  if (token === undefined) throw new Error(`Unknown sprite character "${char}" in the icon art`);
  const n = Number.parseInt(GAME_PALETTE[token].slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/** Where the picture's top-left lands (px) when it is centred at `scale`; negative crops background. */
function pictureOffset(size: number, scale: number): number {
  return Math.floor((size - ICON_GRID * scale) / 2);
}

/** An art-px rectangle in output px at `scale`, with the picture centred. */
function placeRect(rect: IconRect, size: number, scale: number): IconRect {
  const offset = pictureOffset(size, scale);
  return {
    x: offset + rect.x * scale,
    y: offset + rect.y * scale,
    width: rect.width * scale,
    height: rect.height * scale,
  };
}

/** True when `rect` lies inside an icon of `size` with at least `margin` px to spare on every side. */
function fitsIcon(rect: IconRect, size: number, margin: number): boolean {
  return (
    rect.x >= margin && rect.y >= margin && rect.x + rect.width <= size - margin && rect.y + rect.height <= size - margin
  );
}

/** True when every corner of `rect` lies inside the maskable safe circle of an icon of `size`. */
export function insideSafeZone(rect: IconRect, size: number): boolean {
  const radius = size * MASKABLE_SAFE_RADIUS;
  const centre = size / 2;
  return [rect.x, rect.x + rect.width].every((x) =>
    [rect.y, rect.y + rect.height].every((y) => Math.hypot(x - centre, y - centre) <= radius),
  );
}

/**
 * Output px per art px: the largest whole number that keeps all the artwork
 * inside the icon with one art px of background to spare (only empty
 * background may be cropped), and for a maskable icon also keeps the ghost and
 * key inside the safe zone.
 */
export function iconScale(size: number, purpose: IconPurpose): number {
  let scale = Math.max(1, Math.ceil(size / ICON_GRID) + 1);
  while (scale > 1) {
    const fits = fitsIcon(placeRect(ICON_ART.artwork, size, scale), size, scale);
    const safe = purpose === 'any' || insideSafeZone(placeRect(ICON_ART.subject, size, scale), size);
    if (fits && safe) break;
    scale--;
  }
  return scale;
}

/** A rendered icon and where its subject landed, in output px. */
export interface RenderedIcon extends RgbaImage {
  readonly scale: number;
  readonly subject: IconRect;
}

/**
 * Render the icon at `size` x `size` px: the picture scaled by `iconScale`
 * and centred; the margin around it is the background colour. Opaque.
 */
export function renderIcon(size: number, purpose: IconPurpose): RenderedIcon {
  const scale = iconScale(size, purpose);
  const offset = pictureOffset(size, scale);
  const rgba = new Uint8Array(size * size * 4);
  const background = rgbOf(ICON_BACKGROUND_CHAR);
  for (let py = 0; py < size; py++) {
    const ay = Math.floor((py - offset) / scale);
    for (let px = 0; px < size; px++) {
      const ax = Math.floor((px - offset) / scale);
      const inside = ax >= 0 && ay >= 0 && ax < ICON_GRID && ay < ICON_GRID;
      const [r, g, b] = inside ? rgbOf((ICON_ART.rows[ay] as string)[ax] as string) : background;
      const i = (py * size + px) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
  return { width: size, height: size, rgba, scale, subject: placeRect(ICON_ART.subject, size, scale) };
}

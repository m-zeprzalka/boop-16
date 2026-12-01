/**
 * Room art: the static pixels of the playroom behind the console, painted on the art
 * grid from the layout. Pure: no Phaser, no DOM, so it is unit-tested; the console
 * scene uploads the result as one canvas texture.
 *
 * Two looks (`RoomTheme`): the cosy Halloween night (indigo wallpaper, moonlight round
 * the window, the lamp lit) and a sunny day (butter wallpaper, sunlight round the
 * window, a blue sky with the sun and clouds, the lamp off). What it paints: the wall
 * from the `wallTile` pattern (the same tile the page letterbox repeats, aligned at art
 * (0, 0)), the light round the window as an ordered (Bayer 4x4) dither, the window
 * (a curtain rod, two gathered curtains with tie-backs, a deep wooden casing with its
 * reveal, a sash with a meeting rail, the sky outside with the moon or the sun, the
 * neighbours' roofs and trees, a soft dithered reflection on the glass, a sill with its
 * shadow), the lamp (landscape only, on the bookcase), the skirting board, the floor
 * boards, the rug that peeks out from under the console, and the wood-veneer TV cabinet
 * with its control panel (two knobs, a speaker grille) and the rabbit-ear antennas.
 * Light comes from the top-left: lit edges are on the top and left, shade on the bottom
 * and right; every object has a 1-px `ink` outline.
 *
 * The TV screen rect is left transparent ({@link CLEAR}) so the game scene below shows
 * through; every other pixel of the art canvas is opaque.
 *
 * High contrast: one look, flat shapes only. Black fills, white outlines (where an `ink`
 * outline would vanish on black) and yellow light sources (the moon or the sun, the
 * lamp shade); no dithering, no reflection.
 *
 * Every position is an integer art px. Nothing here changes over time.
 */
import type { Layout, Rect } from './art/layout';
import { rasterizeText, type FontCut } from './art/font';

/** The console's brand badge is set in the bold cut, like the logo on the TV. */
export const BRAND_CUT: FontCut = 'bold';
import {
  DAY_TOKENS,
  PALETTE_TOKENS,
  roomHexOf,
  type DayToken,
  type PaletteToken,
  type RoomColour,
  type RoomTheme,
} from './art/palette';
import { SPRITES, SPRITE_PALETTE, type Sprite } from './art/sprites';
import { CONSOLE_BRAND } from './brand';

/** Pixel value for "nothing painted here" (alpha 0). */
export const CLEAR = 255;

/** Every colour a room raster may hold: the 16 console tokens, then the day tokens. */
export const ROOM_COLOURS: readonly RoomColour[] = Object.freeze([...PALETTE_TOKENS, ...DAY_TOKENS]);

/** Palette token -> pixel value (its index in `PALETTE_TOKENS`). */
export const TOKEN_INDEX: Readonly<Record<PaletteToken, number>> = Object.freeze(
  Object.fromEntries(PALETTE_TOKENS.map((token, i) => [token, i])) as Record<PaletteToken, number>,
);

/** Day token -> pixel value (after the 16 console tokens). */
export const DAY_INDEX: Readonly<Record<DayToken, number>> = Object.freeze(
  Object.fromEntries(DAY_TOKENS.map((token, i) => [token, PALETTE_TOKENS.length + i])) as Record<DayToken, number>,
);

/** A painted grid: one colour index (or {@link CLEAR}) per art px, row by row. */
export interface RoomRaster {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where the decorations go, derived from the layout. All in art px. */
export interface RoomPlan {
  /** First floor row; the skirting board sits just above it. */
  readonly floorY: number;
  /** The window assembly (rod, curtains, casing, sill), or null when the layout shows no window. */
  readonly window: Rect | null;
  /** Top-left of the 16x16 moon (night) or sun (day) disc in the window's upper-right pane. */
  readonly moon: Point | null;
  /** Top-left of the lamp sprite (landscape only, standing on the bookcase). */
  readonly lamp: Point | null;
  /** Centre of the lamp light, where its warm glow is strongest. */
  readonly lampLight: Point | null;
  /** Bounding box of the oval rug, partly behind the console. */
  readonly rug: Rect | null;
  /** Antenna base centre x and the cabinet top y it stands on. */
  readonly antenna: { readonly cx: number; readonly baseY: number };
  /** The cabinet's right side next to the screen (knobs and speaker grille). */
  readonly panel: Rect;
  /** Brand plate on the console front: plate rect, glyph scale and the text texture's top-left. */
  readonly brandPlate: { readonly rect: Rect; readonly scale: number; readonly text: Point } | null;
  /** The two controller ports on the console front, under the brand plate (none where they do not fit). */
  readonly ports: readonly Rect[];
  /**
   * A string of little paper pennants where the wall above the TV has room: between the
   * language key and the day/night key on a phone held upright (no window there), or
   * across the wall above the TV on a tall landscape grid. From x0 to x1 at height y,
   * sagging `sag` px in the middle.
   */
  readonly bunting: { readonly x0: number; readonly x1: number; readonly y: number; readonly sag: number } | null;
}

// ---------------------------------------------------------------------------
// Small helpers

const I = TOKEN_INDEX;
const D = DAY_INDEX;

/** Bayer 4x4 ordered-dither thresholds. */
const BAYER4: readonly number[] = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Ordered-dither threshold of an art pixel, in (0, 1). */
export function bayer(x: number, y: number): number {
  return ((BAYER4[(y & 3) * 4 + (x & 3)] ?? 0) + 0.5) / 16;
}

/**
 * Ordered dither along a ramp of pixel values: `level` 0 gives `ramp[0]`, 1 gives
 * `ramp[1]`, and in between the Bayer threshold picks one of the two neighbours.
 */
export function dither(ramp: readonly number[], level: number, x: number, y: number): number {
  const top = ramp.length - 1;
  const l = Math.min(top, Math.max(0, level));
  const i = Math.min(top - 1, Math.floor(l));
  const from = ramp[i] ?? ramp[0] ?? CLEAR;
  const to = ramp[i + 1] ?? from;
  return bayer(x, y) < l - i ? to : from;
}

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A writable grid of colour indices; shared with the TV picture painter. */
export class Grid {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8Array(width * height).fill(CLEAR);
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x: number, y: number): number {
    return this.inside(x, y) ? (this.pixels[y * this.width + x] ?? CLEAR) : CLEAR;
  }

  set(x: number, y: number, value: number): void {
    if (this.inside(x, y)) this.pixels[y * this.width + x] = value;
  }

  fill(r: Rect, value: number): void {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) this.set(x, y, value);
  }

  /** 1-px rectangle outline. */
  frame(r: Rect, value: number): void {
    for (let x = r.x; x < r.x + r.w; x++) {
      this.set(x, r.y, value);
      this.set(x, r.y + r.h - 1, value);
    }
    for (let y = r.y; y < r.y + r.h; y++) {
      this.set(r.x, y, value);
      this.set(r.x + r.w - 1, y, value);
    }
  }

  raster(): RoomRaster {
    return { width: this.width, height: this.height, pixels: this.pixels };
  }
}

function rectOf(x: number, y: number, w: number, h: number): Rect {
  return { x: Math.round(x), y: Math.round(y), w: Math.max(0, Math.round(w)), h: Math.max(0, Math.round(h)) };
}

function within(r: Rect, x: number, y: number): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
}

function spriteToken(ch: string): PaletteToken | undefined {
  return ch === '.' || ch === ' ' ? undefined : SPRITE_PALETTE[ch];
}

/** Light-giving tokens that stay bright (yellow) in high contrast. */
const GLOWING: ReadonlySet<PaletteToken> = new Set<PaletteToken>(['gold', 'cream', 'pumpkin']);

/**
 * Copies a sprite onto the grid. In high contrast it becomes a flat silhouette: outline
 * `ink` pixels (next to a clear pixel) turn white, inner `ink` stays black, glowing
 * tokens turn yellow and everything else black.
 */
export function blit(g: Grid, sprite: Sprite, at: Point, hc: boolean): void {
  const rows = sprite.rows;
  const clearAt = (c: number, r: number): boolean => {
    const ch = rows[r]?.charAt(c) ?? '';
    return ch === '' || spriteToken(ch) === undefined;
  };
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const token = spriteToken(row.charAt(c));
      if (token === undefined) continue;
      let out = token;
      if (hc) {
        const edge = clearAt(c - 1, r) || clearAt(c + 1, r) || clearAt(c, r - 1) || clearAt(c, r + 1);
        if (token === 'ink') out = edge ? 'cream' : 'ink';
        else out = GLOWING.has(token) ? 'gold' : 'ink';
      }
      g.set(at.x + c, at.y + r, I[out]);
    }
  });
}

/** Ink bounding box of a rasterised string (x, y, w, h in glyph px). */
export function inkBounds(rows: readonly string[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -1;
  let y1 = -1;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row.charAt(x) === '.') continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  });
  return x1 < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * A round disc (moon or sun) of `r` px radius centred at (cx, cy): ink outline, `body`
 * inside, a lit crescent `light` at the top-left and `shade` at the lower right.
 */
export function paintDisc(
  g: Grid,
  cx: number,
  cy: number,
  r: number,
  tones: { outline: number; light: number; body: number; shade: number },
): void {
  const inside = (x: number, y: number): boolean => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      if (edge) {
        g.set(x, y, tones.outline);
        continue;
      }
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / r;
      const lit = dx + dy < -0.55;
      const dark = dx + dy > 0.75;
      g.set(x, y, lit ? tones.light : dark ? tones.shade : tones.body);
    }
  }
}

// ---------------------------------------------------------------------------
// Plan

const MOON_SIZE = 16;
const LAMP_W = SPRITES.lamp.rows[0]?.length ?? 14;
const LAMP_H = SPRITES.lamp.rows.length;

/** The parts of a window assembly, all derived from its region. */
export interface WindowParts {
  /** The curtain rod (with its finials), across the top. */
  readonly rod: Rect;
  /** The width of each curtain at its top. */
  readonly curtainW: number;
  /** The wooden casing round the glass. */
  readonly casing: Rect;
  /** The glass, inside the casing and its reveal. */
  readonly glass: Rect;
  readonly mullionX: number;
  readonly railY: number;
  readonly sill: Rect;
  /** Where the curtains are gathered by their tie-backs. */
  readonly tieY: number;
}

/** Casing: outline, 3 rows of wood, then the 3-px reveal (the depth of the wall). */
const CASING = 4;
const REVEAL = 3;
const MULLION = 4;
const RAIL = 5;
const SILL_H = 7;
const ROD_Y = 2;

export function windowParts(win: Rect): WindowParts {
  const curtainW = Math.max(12, Math.min(30, Math.round(win.w * 0.16)));
  const rod = rectOf(win.x + 1, win.y + ROD_Y, win.w - 2, 3);
  const sillTop = win.y + win.h - 8 - SILL_H;
  const casing = rectOf(win.x + curtainW - 5, win.y + 7, win.w - 2 * (curtainW - 5), sillTop - (win.y + 7));
  const inset = CASING + REVEAL;
  const glass = rectOf(casing.x + inset, casing.y + inset, casing.w - 2 * inset, casing.h - inset - REVEAL);
  return {
    rod,
    curtainW,
    casing,
    glass,
    mullionX: glass.x + Math.floor((glass.w - MULLION) / 2),
    railY: glass.y + Math.round(glass.h * 0.46) - Math.floor(RAIL / 2),
    sill: rectOf(casing.x - 4, sillTop, casing.w + 8, SILL_H),
    tieY: casing.y + Math.round(casing.h * 0.62),
  };
}

/**
 * The brand plate and the two ports: on the console front in the free width between the
 * LED and the big screen key; where the key row is too full for it (a narrow phone, whose
 * End key holds "Zakończ"), on the top deck to the right of the slot, where the vent grille
 * would be.
 */
function planFront(layout: Layout): Pick<RoomPlan, 'brandPlate' | 'ports'> {
  if (layout.theatre) return { brandPlate: null, ports: [] };
  const { bigScreen, led, eject, slot, consoleBody: body } = layout.regions;
  const raster = rasterizeText(CONSOLE_BRAND, 'gold', BRAND_CUT);
  const ink = inkBounds(raster.rows);
  if (ink.w === 0) return { brandPlate: null, ports: [] };
  const left = Math.max(led.x + led.w, eject.x + eject.w) + 6;
  const right = bigScreen.x - 6;
  const rowY = eject.y;
  const rowH = eject.h;
  const portW = 16;
  const portH = 9;
  const plateAt = (x: number, top: number, scale: number, pad: number): RoomPlan['brandPlate'] => ({
    rect: rectOf(x, top, ink.w * scale + 2 * pad, ink.h * scale + 2 * pad),
    scale,
    text: { x: x + pad - ink.x * scale, y: top + pad - ink.y * scale },
  });
  for (let scale = Math.max(1, layout.glyphScale); scale >= 1; scale--) {
    const pad = 2 + scale;
    const w = ink.w * scale + 2 * pad;
    const h = ink.h * scale + 2 * pad;
    if (w > right - left || h > rowH) continue;
    // The plate and, under it, two ports where the key row is tall enough for both.
    const withPorts = h + 6 + portH <= rowH - 4 && 2 * portW + 10 <= right - left;
    const blockH = withPorts ? h + 6 + portH : h;
    const top = rowY + Math.floor((rowH - blockH) / 2);
    const x = left + Math.floor((right - left - w) / 2);
    const portsY = top + h + 6;
    const mid = left + Math.floor((right - left) / 2);
    const ports = withPorts
      ? [rectOf(mid - 5 - portW, portsY, portW, portH), rectOf(mid + 5, portsY, portW, portH)]
      : [];
    return { brandPlate: plateAt(x, top, scale, pad), ports };
  }
  // On the deck, right of the slot.
  const deckTop = body.y + 2;
  const deckBottom = eject.y - 3;
  const deckLeft = slot.x + slot.w + 8;
  const deckRight = body.x + body.w - 8;
  const pad = 3;
  const w = ink.w + 2 * pad;
  const h = ink.h + 2 * pad;
  if (w <= deckRight - deckLeft && h <= deckBottom - deckTop) {
    const x = deckLeft + Math.floor((deckRight - deckLeft - w) / 2);
    const top = deckTop + Math.floor((deckBottom - deckTop - h) / 2);
    return { brandPlate: plateAt(x, top, 1, pad), ports: [] };
  }
  return { brandPlate: null, ports: [] };
}

/** Where every decoration goes for this layout. */
export function planRoom(layout: Layout): RoomPlan {
  const { tvCabinet: cab, tvScreen: scr, consoleBody: strip, bookcase } = layout.regions;
  const panel = rectOf(scr.x + scr.w, cab.y, cab.x + cab.w - (scr.x + scr.w), cab.h);
  const antenna = { cx: cab.x + Math.floor(cab.w / 2), baseY: cab.y };
  if (layout.theatre) {
    // Big screen: the room lights are off. Only the TV cabinet (and its knobs) is painted.
    return {
      floorY: layout.artHeight,
      window: null,
      moon: null,
      lamp: null,
      lampLight: null,
      rug: null,
      antenna,
      panel,
      brandPlate: null,
      ports: [],
      bunting: null,
    };
  }
  const W = layout.artWidth;
  const H = layout.artHeight;
  const landscape = layout.orientation === 'landscape';
  const stripBottom = strip.y + strip.h;

  // The console stands on the floor: the skirting meets the wall behind it.
  const floorY = Math.min(H - 4, stripBottom - (landscape ? 30 : 34));

  const winRegion = layout.regions.window;
  const win = winRegion.w >= 64 && winRegion.h >= 56 ? winRegion : null;

  let moon: Point | null = null;
  if (win !== null) {
    const parts = windowParts(win);
    const paneX = parts.mullionX + MULLION;
    const paneW = parts.glass.x + parts.glass.w - paneX;
    const paneH = parts.railY - parts.glass.y;
    if (paneW >= MOON_SIZE + 4 && paneH >= MOON_SIZE + 4) {
      moon = {
        x: paneX + Math.floor((paneW - MOON_SIZE) / 2) + Math.min(6, Math.floor((paneW - MOON_SIZE) / 4)),
        y: parts.glass.y + Math.min(8, Math.floor((paneH - MOON_SIZE) / 2)),
      };
    }
  }

  // The lamp stands on the right end of the bookcase (landscape only), where the two wall
  // keys leave room above it, on a desktop or a tablet; never on a phone (its band is full). The ghost
  // pointer over the first cartridges never meets it there.
  let lamp: Point | null = null;
  if (landscape && !layout.phone && bookcase.y - 3 - LAMP_H >= 2) {
    const y = bookcase.y - 3 - LAMP_H;
    const clear = (x: number): boolean => {
      const r: Rect = { x: x - 2, y, w: LAMP_W + 4, h: LAMP_H };
      return [layout.regions.theme, layout.regions.language, layout.regions.album, win ?? { x: 0, y: 0, w: 0, h: 0 }].every(
        (o) => o.w === 0 || r.x + r.w <= o.x || o.x + o.w <= r.x || r.y + r.h <= o.y || o.y + o.h <= r.y,
      );
    };
    const right = bookcase.x + bookcase.w - LAMP_W - 8;
    if (clear(right)) lamp = { x: right, y };
  }
  const lampLight = lamp === null ? null : { x: lamp.x + Math.floor(LAMP_W / 2), y: lamp.y + 7 };

  let rug: Rect | null = null;
  if (landscape) {
    const x = strip.x + strip.w - 56;
    const y = Math.max(floorY + 6, stripBottom - 22);
    const w = Math.min(160, W - 4 - x);
    const h = Math.min(H - 1 - y, 30);
    if (w >= 80 && h >= 12) rug = rectOf(x, y, w, h);
  } else {
    const w = Math.min(Math.round(strip.w * 0.82), 300);
    const y = stripBottom - 14;
    const h = Math.min(36, H - 2 - y);
    if (h >= 18) rug = rectOf(strip.x + Math.floor((strip.w - w) / 2), y, w, h);
  }

  // Bunting where the wall above the TV is free: on a phone held upright between the
  // wall keys (the language key on the left, the album and day/night keys on the right); on a
  // tall landscape grid (a 4:3 tablet) across the wall above the TV, on two nails.
  let bunting: RoomPlan['bunting'] = null;
  const { language, theme, album } = layout.regions;
  if (!landscape && win === null && language.w > 0 && theme.w > 0) {
    const x0 = language.x + language.w + 3;
    const x1 = (album.w > 0 ? Math.min(album.x, theme.x) : theme.x) - 4;
    const y = language.y + 6;
    const room = cab.y - 16 - (y + BUNTING_FLAG_H);
    const sag = Math.min(20, room);
    if (x1 - x0 >= 80 && sag >= 6) bunting = { x0, x1, y, sag };
  } else if (landscape) {
    const y = 6;
    const room = cab.y - 16 - (y + BUNTING_FLAG_H);
    const sag = Math.min(16, room);
    if (sag >= 8) bunting = { x0: cab.x + 6, x1: cab.x + cab.w - 6, y, sag };
  }

  return { floorY, window: win, moon, lamp, lampLight, rug, antenna, panel, ...planFront(layout), bunting };
}

/** A pennant of the bunting: 9 px wide, this tall. */
const BUNTING_FLAG_H = 11;
const BUNTING_STEP = 16;
const BUNTING_COLOURS: readonly PaletteToken[] = ['pumpkin', 'gold', 'mint', 'lilac'];

/** The string sags like a chain between its ends (a parabola, close enough at this size). */
function buntingY(b: NonNullable<RoomPlan['bunting']>, x: number): number {
  const mid = (b.x0 + b.x1) / 2;
  const half = Math.max(1, (b.x1 - b.x0) / 2);
  const t = (x - mid) / half;
  return Math.round(b.y + b.sag * (1 - t * t));
}

function paintBunting(g: Grid, b: NonNullable<RoomPlan['bunting']>, hc: boolean): void {
  // Pennants first, then the string over their tops.
  let i = 0;
  for (let cx = b.x0 + 9; cx <= b.x1 - 9; cx += BUNTING_STEP, i++) {
    const top = buntingY(b, cx);
    const fill = hc ? I.ink : I[BUNTING_COLOURS[i % BUNTING_COLOURS.length] ?? 'gold'];
    for (let r = 0; r < BUNTING_FLAG_H; r++) {
      const half = Math.max(0, 4 - Math.floor((r * 5) / BUNTING_FLAG_H));
      for (let dx = -half; dx <= half; dx++) {
        const edge = dx === -half || dx === half || r === BUNTING_FLAG_H - 1;
        let v = edge ? (hc ? I.cream : I.ink) : fill;
        // A lit left edge and a little dot on each pennant.
        if (!hc && !edge && dx === -half + 1) v = I.cream;
        if (!hc && !edge && dx === 0 && r === 3) v = I.cream;
        g.set(cx + dx, top + 1 + r, v);
      }
    }
  }
  let prev = buntingY(b, b.x0);
  for (let x = b.x0; x <= b.x1; x++) {
    const y = buntingY(b, x);
    for (let k = Math.min(prev, y); k <= Math.max(prev, y); k++) g.set(x, k, hc ? I.cream : I.ink);
    prev = y;
  }
  // A brass nail at each end.
  for (const x of [b.x0, b.x1]) {
    g.set(x, b.y - 1, hc ? I.cream : I.ink);
    g.set(x - 1, b.y, hc ? I.cream : I.ink);
    g.set(x + 1, b.y, hc ? I.cream : I.ink);
    g.set(x, b.y, I.gold);
  }
}

// ---------------------------------------------------------------------------
// Wall, glows, floor, rug

const WALL_TILE = SPRITES.wallTile.rows;

/** The wallpaper colour of tile char `ch` in a look (night: the sprite's tokens; day: butter stripes). */
function wallColour(ch: string, theme: RoomTheme): number {
  if (theme === 'day') return ch === 'd' ? D.dayWallShade : D.dayWall;
  return I[spriteToken(ch) ?? 'indigo'];
}

function wallTile(x: number, y: number, theme: RoomTheme): number {
  const row = WALL_TILE[y % WALL_TILE.length] ?? '';
  return wallColour(row.charAt(x % row.length), theme);
}

/**
 * The wall tile's colours, row by row, as hex strings: the page letterbox repeats it
 * round the canvas so the wall continues past the art grid.
 */
export function wallTileHex(theme: RoomTheme, highContrast: boolean): readonly (readonly string[])[] {
  return WALL_TILE.map((row) =>
    [...row].map((ch) => {
      if (highContrast) return roomHexOf('ink', true);
      const value = wallColour(ch, theme);
      return roomHexOf(ROOM_COLOURS[value] ?? 'indigo', false);
    }),
  );
}

/** Light round the window: ramp level 0 (wall tile) .. 3. */
const WINDOW_HALO_PAD = 22;
const WINDOW_HALO_MAX = 1.5;
const MOON_SIDE_R = 48;
const MOON_SIDE_BOOST = 0.6;
/** Rows over which every wall glow fades out at the canvas top, so the letterbox tile meets it cleanly. */
const EDGE_FADE = 8;

/** Warm lamp glow: ramp level 0 (wall tile) .. 3 (gold). */
const LAMP_GLOW_RX = 32;
const LAMP_GLOW_RY = 26;
const LAMP_GLOW_MAX = 1.5;

function paintWall(g: Grid, plan: RoomPlan, hc: boolean, theme: RoomTheme): void {
  const wallBottom = plan.floorY - 4;
  const win = plan.window;
  const parts = win === null ? null : windowParts(win);
  const moonC = plan.moon === null ? null : { x: plan.moon.x + 8, y: plan.moon.y + 8 };
  const lamp = theme === 'night' ? plan.lampLight : null;
  const cool = theme === 'day' ? [D.dayWall, D.dayWallLight, I.cream] : [I.indigo, I.dusk, I.periwinkle];
  const warm = [I.plum, I.gold];
  for (let y = 0; y < wallBottom; y++) {
    for (let x = 0; x < g.width; x++) {
      if (hc) {
        g.set(x, y, I.ink);
        continue;
      }
      const base = wallTile(x, y, theme);
      let winLevel = 0;
      if (parts !== null) {
        // An oval round the casing: brightest at the middle of each side, gone by the corners.
        const c = parts.casing;
        const e = Math.hypot(
          (x + 0.5 - (c.x + c.w / 2)) / (c.w / 2 + WINDOW_HALO_PAD),
          (y + 0.5 - (c.y + c.h / 2)) / (c.h / 2 + WINDOW_HALO_PAD),
        );
        if (e < 1) winLevel = WINDOW_HALO_MAX * ((1 - e) / 0.5) ** 1.5;
        winLevel = Math.min(WINDOW_HALO_MAX, winLevel);
        if (theme === 'night' && moonC !== null && winLevel > 0) {
          const dm = Math.hypot(x - moonC.x, y - moonC.y);
          if (dm < MOON_SIDE_R) winLevel += MOON_SIDE_BOOST * (1 - dm / MOON_SIDE_R);
        }
        // Daylight falls in a little further down and to the right of the window.
        if (theme === 'day' && winLevel > 0 && (x < c.x || y < c.y)) winLevel *= 0.7;
      }
      let lampLevel = 0;
      if (lamp !== null) {
        const e = Math.hypot((x - lamp.x) / LAMP_GLOW_RX, (y - lamp.y) / LAMP_GLOW_RY);
        if (e < 1) lampLevel = LAMP_GLOW_MAX * (1 - e) ** 1.2;
      }
      const level = Math.max(winLevel, lampLevel) * Math.min(1, y / EDGE_FADE);
      let value = base;
      if (level > 0) {
        const ramp = lampLevel >= winLevel ? warm : cool;
        // Warm light stays sparse: at most a quarter of the pixels turn gold.
        const top = ramp === warm ? 0.5 * (level - 1) : level - 1;
        value = level < 1 ? (bayer(x, y) < level ? (ramp[0] ?? base) : base) : dither(ramp, top, x, y);
        if (theme === 'day' && ramp === cool && value === D.dayWall && base === D.dayWallShade && level >= 1) value = D.dayWallShade;
      }
      g.set(x, y, value);
    }
  }
}

/** The skirting board rows, top to bottom, and the floor tones, per look. */
const SKIRTING: Readonly<Record<RoomTheme | 'hc', readonly RoomColour[]>> = Object.freeze({
  night: ['ink', 'dusk', 'indigo', 'indigoDeep'],
  day: ['ink', 'cream', 'dayWallShade', 'dayWallDeep'],
  hc: ['ink', 'ink', 'ink', 'ink'],
});
const FLOOR: Readonly<Record<RoomTheme | 'hc', { board: RoomColour; seam: RoomColour }>> = Object.freeze({
  night: { board: 'woodDark', seam: 'ink' },
  day: { board: 'dayFloor', seam: 'wood' },
  hc: { board: 'ink', seam: 'ink' },
});

function roomIndex(colour: RoomColour): number {
  return (DAY_TOKENS as readonly string[]).includes(colour) ? D[colour as DayToken] : I[colour as PaletteToken];
}

function paintFloor(g: Grid, plan: RoomPlan, hc: boolean, theme: RoomTheme): void {
  const fy = plan.floorY;
  const look = hc ? 'hc' : theme;
  SKIRTING[look].forEach((colour, i) => {
    for (let x = 0; x < g.width; x++) g.set(x, fy - 4 + i, roomIndex(colour));
  });
  const board = roomIndex(FLOOR[look].board);
  const seamColour = roomIndex(FLOOR[look].seam);
  // Floor boards: seams get further apart towards the viewer; staggered joints.
  const seams: number[] = [];
  for (let y = fy, step = 3; y < g.height; y += step, step += 1) seams.push(y);
  for (let y = fy; y < g.height; y++) {
    const row = seams.filter((s) => s <= y).length - 1;
    for (let x = 0; x < g.width; x++) {
      if (hc) {
        g.set(x, y, y === fy ? I.cream : I.ink);
        continue;
      }
      const seam = seams.includes(y);
      const joint = (x + row * 29) % 53 === 0;
      // Sunlit boards carry a lighter edge just under each seam.
      const lit = theme === 'day' && seams.includes(y - 1) && !joint;
      g.set(x, y, seam || joint ? seamColour : lit ? I.woodLight : board);
    }
  }
}

function paintRug(g: Grid, rug: Rect, hc: boolean): void {
  const cx = rug.x + rug.w / 2;
  const cy = rug.y + rug.h / 2;
  const rx = rug.w / 2;
  const ry = rug.h / 2;
  const r = (x: number, y: number): number => Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
  for (let y = rug.y; y < rug.y + rug.h; y++) {
    for (let x = rug.x; x < rug.x + rug.w; x++) {
      const d = r(x, y);
      if (d > 1) continue;
      const edge = r(x - 1, y) > 1 || r(x + 1, y) > 1 || r(x, y - 1) > 1 || r(x, y + 1) > 1;
      let value: number;
      if (edge) value = hc ? I.cream : I.ink;
      else if (hc) value = I.ink;
      else if (d > 0.8 && d <= 0.88) value = I.lilac;
      else if (d > 0.55 && d <= 0.6) value = I.pumpkin;
      else if (d < 0.32) value = bayer(x, y) < 0.5 ? I.lilac : I.plum;
      else value = I.plum;
      g.set(x, y, value);
    }
  }
}

// ---------------------------------------------------------------------------
// Window

/** Star positions as fractions of the glass, kept off the bars and the moon. */
const STARS: readonly (readonly [number, number, 'big' | 'small'])[] = [
  [0.1, 0.12, 'small'],
  [0.3, 0.08, 'big'],
  [0.2, 0.36, 'small'],
  [0.42, 0.22, 'small'],
  [0.62, 0.58, 'small'],
  [0.9, 0.62, 'big'],
  [0.58, 0.1, 'small'],
  [0.12, 0.6, 'big'],
  [0.36, 0.66, 'small'],
  [0.8, 0.42, 'small'],
];

/** The smiling sun of the day window: a 16x16 disc with short rays, ink outline, a happy face. */
function paintSun(g: Grid, at: Point, hc: boolean): void {
  const cx = at.x + 8;
  const cy = at.y + 8;
  const rayColour = I.gold;
  // Eight short rays, steady (no twinkle), two px out from the disc.
  for (const [dx, dy] of [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const) {
    const len = dx !== 0 && dy !== 0 ? 2 : 3;
    for (let k = 0; k < len; k++) {
      const d = 10 + k;
      const x = Math.round(cx - 0.5 + dx * (dx !== 0 && dy !== 0 ? d * 0.72 : d));
      const y = Math.round(cy - 0.5 + dy * (dx !== 0 && dy !== 0 ? d * 0.72 : d));
      g.set(x, y, rayColour);
    }
  }
  if (hc) {
    paintDisc(g, cx, cy, 7.5, { outline: I.cream, light: I.gold, body: I.gold, shade: I.gold });
  } else {
    paintDisc(g, cx, cy, 7.5, { outline: I.ember, light: I.cream, body: I.gold, shade: I.pumpkin });
  }
  // Eyes and a smile.
  const face = I.ink;
  g.set(cx - 3, cy - 2, face);
  g.set(cx + 2, cy - 2, face);
  g.set(cx - 3, cy + 1, face);
  g.set(cx - 2, cy + 2, face);
  g.set(cx - 1, cy + 2, face);
  g.set(cx, cy + 2, face);
  g.set(cx + 1, cy + 2, face);
  g.set(cx + 2, cy + 1, face);
  if (!hc) {
    g.set(cx - 4, cy, I.pumpkin);
    g.set(cx + 3, cy, I.pumpkin);
  }
}

/** A soft cloud of `w` px centred at (cx, cy): cream puffs, a pale underside. */
export function paintCloud(g: Grid, cx: number, cy: number, w: number, clip: Rect): void {
  const puffs: Array<[number, number, number]> = [
    [-0.32, 0.1, 0.24],
    [-0.08, -0.12, 0.3],
    [0.2, -0.02, 0.26],
    [0.38, 0.14, 0.18],
  ];
  const inCloud = (x: number, y: number): boolean => {
    if (y > cy + w * 0.16) return false;
    return puffs.some(([px, py, pr]) => Math.hypot(x + 0.5 - (cx + px * w), y + 0.5 - (cy + py * w)) <= pr * w);
  };
  for (let y = Math.floor(cy - w * 0.5); y <= Math.ceil(cy + w * 0.2); y++) {
    for (let x = Math.floor(cx - w * 0.6); x <= Math.ceil(cx + w * 0.6); x++) {
      if (!within(clip, x, y) || !inCloud(x, y)) continue;
      const under = !inCloud(x, y + 2) || y > cy + w * 0.06;
      g.set(x, y, under ? D.daySkyLight : I.cream);
    }
  }
}

/**
 * The view out of the window: the sky (night: indigo with stars and the moon; day:
 * blue with clouds and the sun), and along the bottom the neighbours' roofs and round
 * trees (night: dark shapes with one lit window; day: green trees and a red roof).
 */
function paintOutside(g: Grid, glass: Rect, plan: RoomPlan, hc: boolean, theme: RoomTheme, parts: WindowParts): void {
  const moonC = plan.moon === null ? null : { x: plan.moon.x + 8, y: plan.moon.y + 8 };
  const night = [I.indigoDeep, I.indigo, I.dusk, I.periwinkle];
  const day = [D.daySkyDeep, D.daySky, D.daySkyLight];
  for (let y = glass.y; y < glass.y + glass.h; y++) {
    for (let x = glass.x; x < glass.x + glass.w; x++) {
      if (hc) {
        g.set(x, y, I.ink);
        continue;
      }
      const t = glass.h > 1 ? (y - glass.y) / (glass.h - 1) : 0;
      if (theme === 'day') {
        g.set(x, y, dither(day, 0.15 + 1.75 * t, x, y));
        continue;
      }
      let level = 0.1 + 1.25 * t * t;
      if (moonC !== null) {
        const d = Math.hypot(x - moonC.x, y - moonC.y);
        if (d < 15) level += 1.5 * (1 - Math.max(0, d - 8) / 7);
      }
      g.set(x, y, dither(night, level, x, y));
    }
  }
  if (!hc && theme === 'night') {
    for (const [fx, fy, size] of STARS) {
      const sx = glass.x + Math.round(fx * (glass.w - 1));
      const sy = glass.y + Math.round(fy * (glass.h - 1));
      if (Math.abs(sx - parts.mullionX - 1) < 4 || Math.abs(sy - parts.railY - 2) < 5) continue;
      if (moonC !== null && Math.hypot(sx - moonC.x, sy - moonC.y) < 16) continue;
      g.set(sx, sy, I.cream);
      if (size === 'big') {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(sx + dx, sy + dy, I.periwinkle);
      }
    }
  }
  if (!hc && theme === 'day') {
    paintCloud(g, glass.x + Math.round(glass.w * 0.26), glass.y + Math.round(glass.h * 0.22), Math.max(18, Math.round(glass.w * 0.26)), glass);
    paintCloud(g, glass.x + Math.round(glass.w * 0.7), glass.y + Math.round(glass.h * 0.6), Math.max(14, Math.round(glass.w * 0.2)), glass);
  }
  if (plan.moon !== null) {
    if (theme === 'day') paintSun(g, plan.moon, hc);
    else blit(g, SPRITES.moon, plan.moon, hc);
  }
  if (hc) return;

  // The neighbours along the bottom of the glass: a roof with a chimney and round trees.
  const groundY = glass.y + glass.h;
  const roofH = Math.max(8, Math.round(glass.h * 0.16));
  const roofX0 = glass.x + Math.round(glass.w * 0.52);
  const roofW = Math.round(glass.w * 0.34);
  const dark = theme === 'night';
  for (let y = groundY - roofH - 6; y < groundY; y++) {
    for (let x = glass.x; x < glass.x + glass.w; x++) {
      // Roof: a gable whose eaves are 2 px out from the wall below.
      const ry = y - (groundY - roofH);
      const inWall = ry >= Math.round(roofH * 0.45) && x >= roofX0 + 2 && x < roofX0 + roofW - 2;
      const peak = roofX0 + roofW / 2;
      const inRoof = ry >= 0 && ry < Math.round(roofH * 0.45) + 1 && Math.abs(x + 0.5 - peak) <= (roofW / 2) * ((ry + 1) / (roofH * 0.45 + 1));
      const chimney = x >= roofX0 + Math.round(roofW * 0.68) && x < roofX0 + Math.round(roofW * 0.68) + 4 && ry >= -4 && ry < 2;
      // Trees: round crowns on the left and the right.
      const trees: Array<[number, number]> = [
        [glass.x + Math.round(glass.w * 0.14), Math.round(glass.h * 0.14)],
        [glass.x + Math.round(glass.w * 0.33), Math.round(glass.h * 0.1)],
        [glass.x + Math.round(glass.w * 0.95), Math.round(glass.h * 0.12)],
      ];
      const tree = trees.find(([tx, tr]) => Math.hypot(x + 0.5 - tx, y + 0.5 - (groundY - tr * 0.7)) <= tr);
      if (!inWall && !inRoof && !chimney && tree === undefined) continue;
      if (dark) {
        // Night: dark shapes with a moonlit rim on the top-left; one lit window.
        let v = I.ink;
        if (tree !== undefined) {
          const [tx, tr] = tree;
          const dx = x + 0.5 - tx;
          const dy = y + 0.5 - (groundY - tr * 0.7);
          v = dx + dy < -tr * 0.9 ? I.indigo : I.indigoDeep;
        } else if (inRoof) v = I.plum;
        else if (chimney) v = I.indigoDeep;
        else v = I.indigoDeep;
        g.set(x, y, v);
      } else {
        let v = D.dayLeaf;
        if (tree !== undefined) {
          const [tx, tr] = tree;
          const dx = x + 0.5 - tx;
          const dy = y + 0.5 - (groundY - tr * 0.7);
          v = dx + dy < -tr * 0.5 ? D.dayLeafLight : dx + dy > tr * 0.6 ? D.dayLeafDeep : D.dayLeaf;
        } else if (inRoof) v = ry <= 1 ? I.pumpkin : I.ember;
        else if (chimney) v = I.ember;
        else v = I.cream;
        g.set(x, y, v);
      }
    }
  }
  // The house's window: lit gold at night, a blue pane by day.
  const hwY = groundY - Math.round(roofH * 0.45) + 1;
  const hwX = roofX0 + Math.round(roofW * 0.3);
  if (hwY + 3 <= groundY) {
    for (let y = hwY; y < Math.min(groundY, hwY + 3); y++) {
      for (let x = hwX; x < hwX + 3; x++) g.set(x, y, dark ? I.gold : D.daySky);
    }
  }
}

/** A soft reflection on the glass: two diagonal dithered streaks in the upper-left and lower-right panes. */
function paintReflection(g: Grid, parts: WindowParts, theme: RoomTheme): void {
  const { glass, mullionX, railY } = parts;
  const tone = theme === 'day' ? I.cream : I.periwinkle;
  // Short streaks across the pane's corner, not lines from edge to edge.
  const streak = (pane: Rect, at: number): void => {
    const half = Math.round(Math.min(pane.w, pane.h) * 0.28);
    for (let y = pane.y; y < pane.y + pane.h; y++) {
      for (let x = pane.x; x < pane.x + pane.w; x++) {
        const u = x - pane.x + (y - pane.y);
        const v = x - pane.x - (y - pane.y) - (pane.w - pane.h) / 2;
        if (Math.abs(v) > half) continue;
        const main = u >= at && u < at + 4;
        const thin = u >= at + 7 && u < at + 9 && Math.abs(v) <= half * 0.6;
        if (!main && !thin) continue;
        if (bayer(x, y) < (main ? 0.3 : 0.2)) g.set(x, y, tone);
      }
    }
  };
  const upperLeft = rectOf(glass.x, glass.y, mullionX - glass.x, railY - glass.y);
  const lowerRight = rectOf(mullionX + MULLION, railY + RAIL, glass.x + glass.w - mullionX - MULLION, glass.y + glass.h - railY - RAIL);
  streak(upperLeft, Math.round((upperLeft.w + upperLeft.h) * 0.3));
  streak(lowerRight, Math.round((lowerRight.w + lowerRight.h) * 0.45));
}

/** Width of a curtain at row y: full at the rod, gathered to about half at the tie-back, flaring to the hem. */
function curtainWidth(parts: WindowParts, top: number, bottom: number, y: number): number {
  const cw = parts.curtainW;
  const tie = parts.tieY;
  if (y <= tie) {
    const t = tie > top ? (y - top) / (tie - top) : 1;
    return Math.round(cw - cw * 0.42 * t * t);
  }
  const t = bottom > tie ? (y - tie) / (bottom - tie) : 1;
  return Math.round(cw * 0.58 + cw * 0.42 * (1 - (1 - t) * (1 - t)));
}

/** One curtain, hanging from the rod: lilac fabric in soft folds, a gold tie-back, one ink outline. */
function paintCurtain(g: Grid, win: Rect, parts: WindowParts, side: 'left' | 'right', hc: boolean): void {
  const top = parts.rod.y + 2;
  const bottom = win.y + win.h - 1;
  const folds = hc ? [I.ink] : [I.lavender, I.lilac, I.lilac, I.plum, I.lilac];
  const widthAt = (y: number): number => (y < top || y > bottom ? 0 : curtainWidth(parts, top, bottom, y));
  const xOf = (y: number, k: number): number => (side === 'left' ? win.x + k : win.x + win.w - 1 - k);
  const covered = (x: number, y: number): boolean => {
    const w = widthAt(y);
    const k = side === 'left' ? x - win.x : win.x + win.w - 1 - x;
    return k >= 0 && k < w;
  };
  for (let y = top; y <= bottom; y++) {
    const w = widthAt(y);
    for (let k = 0; k < w; k++) {
      const x = xOf(y, k);
      const edge = !covered(x - 1, y) || !covered(x + 1, y) || !covered(x, y - 1) || !covered(x, y + 1);
      if (edge) {
        g.set(x, y, hc ? I.cream : I.ink);
        continue;
      }
      // Folds follow the gathered width, so they bunch at the tie-back.
      const f = Math.floor((k / Math.max(1, w)) * 2 * folds.length) % folds.length;
      let v = folds[f] ?? I.lilac;
      // The tie-back: a gold band with an ember lower edge.
      if (!hc && (y === parts.tieY || y === parts.tieY + 1)) v = I.gold;
      if (!hc && y === parts.tieY + 2) v = I.ember;
      if (hc && (y === parts.tieY || y === parts.tieY + 1)) v = I.cream;
      g.set(x, y, v);
    }
  }
}

function paintWindow(g: Grid, plan: RoomPlan, hc: boolean, theme: RoomTheme): void {
  const win = plan.window;
  if (win === null) return;
  const parts = windowParts(win);
  const { casing, glass, mullionX, railY, sill, rod } = parts;
  const outline = hc ? I.cream : I.ink;

  // The casing's shadow on the wall (down and to the right), a hard 1-px dither.
  if (!hc) {
    for (let y = casing.y + 2; y < sill.y; y++) if (bayer(casing.x + casing.w, y) < 0.5) g.set(casing.x + casing.w, y, I.ink);
    for (let x = sill.x + 2; x < sill.x + sill.w + 1; x++) {
      g.set(x, sill.y + sill.h, I.ink);
      if (bayer(x, sill.y + sill.h + 1) < 0.5) g.set(x, sill.y + sill.h + 1, I.ink);
    }
  }

  // Casing: an ink outline, lit wood on the top and left, shaded on the bottom and right.
  for (let y = casing.y; y < casing.y + casing.h; y++) {
    for (let x = casing.x; x < casing.x + casing.w; x++) {
      const dl = x - casing.x;
      const dr = casing.x + casing.w - 1 - x;
      const dt = y - casing.y;
      const db = casing.y + casing.h - 1 - y;
      const d = Math.min(dl, dr, dt, db);
      if (d >= CASING) continue;
      let v: number;
      if (d === 0) v = outline;
      else if (hc) v = d === CASING - 1 ? I.cream : I.ink;
      else if (d === 1) v = dt === d || dl === d ? I.woodLight : I.woodDark;
      else if (d === CASING - 1) v = I.ink;
      else v = I.wood;
      g.set(x, y, v);
    }
  }
  // The reveal: the depth of the wall inside the casing. The top is in shadow, the left
  // side catches a little light, the right side is shaded, the bottom is the lit stool.
  const inner = rectOf(casing.x + CASING, casing.y + CASING, casing.w - 2 * CASING, casing.h - 2 * CASING);
  for (let y = inner.y; y < inner.y + inner.h; y++) {
    for (let x = inner.x; x < inner.x + inner.w; x++) {
      if (within(glass, x, y)) continue;
      const dt = y - inner.y;
      const dl = x - inner.x;
      const dr = inner.x + inner.w - 1 - x;
      let v: number;
      if (hc) v = I.ink;
      else if (y >= glass.y + glass.h) v = y === inner.y + inner.h - 1 ? I.wood : I.woodLight;
      else if (dt < REVEAL && dt <= dl && dt <= dr) v = dt === 0 ? I.ink : I.woodDark;
      else if (dl < dr) v = dl === 0 ? I.wood : I.woodLight;
      else v = I.woodDark;
      g.set(x, y, v);
    }
  }

  paintOutside(g, glass, plan, hc, theme, parts);
  if (!hc) paintReflection(g, parts, theme);

  // The sash: a mullion down the middle and a thicker meeting rail across.
  const bar = hc ? [I.cream, I.ink, I.ink, I.cream] : [I.ink, I.woodLight, I.woodDark, I.ink];
  const rail = hc ? [I.cream, I.ink, I.ink, I.ink, I.cream] : [I.ink, I.woodLight, I.wood, I.woodDark, I.ink];
  for (let y = glass.y; y < glass.y + glass.h; y++) {
    if (y >= railY && y < railY + RAIL) continue;
    bar.forEach((v, i) => g.set(mullionX + i, y, v));
  }
  for (let x = glass.x; x < glass.x + glass.w; x++) rail.forEach((v, i) => g.set(x, railY + i, v));
  // A small brass sash lock on the rail.
  if (!hc) {
    g.set(mullionX + 1, railY + 1, I.gold);
    g.set(mullionX + 2, railY + 1, I.gold);
  }

  // Sill: a ledge wider than the casing, its lit top, its wood front and its shaded lip.
  const sillRows = hc
    ? [I.cream, I.ink, I.ink, I.ink, I.ink, I.ink, I.cream]
    : [I.ink, I.woodLight, I.woodLight, I.wood, I.wood, I.woodDark, I.ink];
  for (let y = sill.y; y < sill.y + sill.h; y++) {
    for (let x = sill.x; x < sill.x + sill.w; x++) {
      const edge = x === sill.x || x === sill.x + sill.w - 1;
      g.set(x, y, edge ? outline : (sillRows[y - sill.y] ?? I.wood));
    }
  }

  // The curtains hang in front of the casing; the rod across the top in front of them.
  paintCurtain(g, win, parts, 'left', hc);
  paintCurtain(g, win, parts, 'right', hc);
  for (let x = rod.x; x < rod.x + rod.w; x++) {
    g.set(x, rod.y, outline);
    g.set(x, rod.y + 1, hc ? I.cream : I.woodLight);
    g.set(x, rod.y + 2, hc ? I.cream : I.woodDark);
    g.set(x, rod.y + 3, outline);
    // Curtain rings every 6 px over the curtains.
    const k = Math.min(x - win.x, win.x + win.w - 1 - x);
    if (!hc && k < parts.curtainW && k % 6 === 2) g.set(x, rod.y + 4, I.gold);
  }
  // Round finials at both ends of the rod.
  for (const fx of [rod.x + 1, rod.x + rod.w - 2]) {
    paintDisc(g, fx + 0.5, rod.y + 1.5, 2.6, hc
      ? { outline: I.cream, light: I.ink, body: I.ink, shade: I.ink }
      : { outline: I.ink, light: I.cream, body: I.gold, shade: I.pumpkin });
  }
}

// ---------------------------------------------------------------------------
// TV cabinet and antennas

/** Rows cut from each side at the cabinet's rounded corners. */
const CABINET_CORNER: readonly number[] = [3, 1, 1];

function insideRounded(r: Rect, x: number, y: number): boolean {
  if (!within(r, x, y)) return false;
  const fromTop = y - r.y;
  const fromBottom = r.y + r.h - 1 - y;
  const row = Math.min(fromTop, fromBottom);
  const cut = CABINET_CORNER[row] ?? 0;
  return x >= r.x + cut && x <= r.x + r.w - 1 - cut;
}

/** Control knobs, lit from the top-left (lavender, lilac, plum) with an ink pointer. */
const KNOB_10: Sprite = {
  rows: [
    '...kkkk...',
    '.kkvvvvkk.',
    '.kvvvkvlk.',
    'kvvvvklllk',
    'kvvvlkllqk',
    'kvvlllllqk',
    'kvlllllqqk',
    '.klllllqk.',
    '.kkqqqqkk.',
    '...kkkk...',
  ],
};
const KNOB_8: Sprite = {
  rows: ['..kkkk..', '.kvvkvk.', 'kvvvkllk', 'kvvlklqk', 'kvllllqk', 'kllllqqk', '.kqqqqk.', '..kkkk..'],
};

function paintCabinet(g: Grid, layout: Layout, plan: RoomPlan, hc: boolean): void {
  const cab = layout.regions.tvCabinet;
  const scr = layout.regions.tvScreen;
  const ring: Rect = { x: scr.x - 1, y: scr.y - 1, w: scr.w + 2, h: scr.h + 2 };
  const recess: Rect = { x: scr.x - 2, y: scr.y - 2, w: scr.w + 4, h: scr.h + 4 };
  const outline = (x: number, y: number): boolean =>
    insideRounded(cab, x, y) &&
    (!insideRounded(cab, x - 1, y) || !insideRounded(cab, x + 1, y) || !insideRounded(cab, x, y - 1) || !insideRounded(cab, x, y + 1));

  for (let y = cab.y; y < cab.y + cab.h; y++) {
    for (let x = cab.x; x < cab.x + cab.w; x++) {
      if (!insideRounded(cab, x, y) || within(scr, x, y)) continue;
      if (outline(x, y)) {
        g.set(x, y, hc ? I.cream : I.ink);
        continue;
      }
      if (within(ring, x, y)) {
        g.set(x, y, hc ? I.cream : I.ink); // the screen edge
        continue;
      }
      if (hc) {
        g.set(x, y, I.ink);
        continue;
      }
      if (within(recess, x, y)) {
        // The lip round the screen: shaded on top and left, lit on the bottom and right.
        const topOrLeft = y === recess.y || (x === recess.x && y < recess.y + recess.h - 1);
        g.set(x, y, topOrLeft ? I.woodDark : I.woodLight);
        continue;
      }
      const nextToOutline = outline(x - 1, y) || outline(x + 1, y) || outline(x, y - 1) || outline(x, y + 1);
      if (nextToOutline) {
        const dt = y - cab.y;
        const db = cab.y + cab.h - 1 - y;
        const dl = x - cab.x;
        const dr = cab.x + cab.w - 1 - x;
        const nearest = Math.min(dt, db, dl, dr);
        g.set(x, y, nearest === dt || nearest === dl ? I.woodLight : I.woodDark);
        continue;
      }
      // Veneer grain: long, irregular streaks of the shadow tone, a few per row.
      const seg = Math.floor((x + ((y * 13) % 17)) / 24);
      const h = hash(seg, y);
      const start = h % 9;
      const pos = (x + ((y * 13) % 17)) % 24;
      const grain = h % 4 === 0 && pos >= start && pos < start + 7 + (h % 7);
      g.set(x, y, grain ? I.woodDark : I.wood);
    }
  }

  // Control panel: two knobs and a speaker grille on the right side.
  const panel = plan.panel;
  const innerX = panel.x + 2;
  const innerW = panel.w - 4;
  if (innerW >= 6) {
    const sprite = innerW >= 12 ? KNOB_10 : KNOB_8;
    const knob = sprite.rows.length;
    const kx = innerX + Math.floor((innerW - knob) / 2);
    const k1 = scr.y + 8;
    const k2 = k1 + knob + 5;
    blit(g, sprite, { x: kx, y: k1 }, hc);
    blit(g, sprite, { x: kx, y: k2 }, hc);

    const grille: Rect = {
      x: innerX,
      y: k2 + knob + 10,
      w: innerW,
      h: scr.y + scr.h - 10 - (k2 + knob + 10),
    };
    if (grille.h >= 12) {
      for (let y = grille.y; y < grille.y + grille.h; y++) {
        for (let x = grille.x; x < grille.x + grille.w; x++) {
          const edge = x === grille.x || y === grille.y || x === grille.x + grille.w - 1 || y === grille.y + grille.h - 1;
          const slot = (y - grille.y) % 3;
          let v: number;
          if (edge) v = hc ? I.cream : I.ink;
          else if (hc) v = (y - grille.y) % 4 === 0 ? I.cream : I.ink;
          else v = slot === 0 ? I.ink : slot === 1 ? I.woodDark : I.wood;
          g.set(x, y, v);
        }
      }
      if (!hc) {
        // The lit lip under the grille.
        for (let x = grille.x; x < grille.x + grille.w; x++) g.set(x, grille.y + grille.h, I.woodLight);
      }
    }
  }
}

const ANTENNA_TIP: readonly string[] = ['.kk.', 'kcck', 'kcvk', '.kk.'];

function paintAntenna(g: Grid, plan: RoomPlan, hc: boolean): void {
  const { cx, baseY } = plan.antenna;
  // Dome: three rows sitting on the cabinet top.
  const dome = ['....kkkkkk....', '..kklllqqqkk..', '.klllqqqqqqqk.'];
  dome.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const token = spriteToken(row.charAt(c));
      if (token === undefined) continue;
      const v = hc ? (token === 'ink' ? I.cream : I.ink) : I[token];
      g.set(cx - 7 + c, baseY - dome.length + r, v);
    }
  });

  // Two rods in a 2:1 V, lavender with an ink underside, ball tips. On a short art grid
  // the band above the cabinet is low, so the rods are short.
  const rodTop = Math.max(4, baseY - 10);
  const startY = baseY - dome.length - 1;
  if (startY - rodTop < 1) return;
  for (const dir of [-1, 1] as const) {
    const x0 = dir < 0 ? cx - 2 : cx + 1;
    let tipX = x0;
    let tipY = startY;
    for (let i = 0; startY - i >= rodTop; i++) {
      const y = startY - i;
      for (let k = 0; k < 2; k++) {
        const x = x0 + dir * (2 * i + k);
        g.set(x, y, hc ? I.cream : I.lavender);
        if (!hc && g.get(x, y + 1) !== I.lavender) g.set(x, y + 1, I.ink);
        tipX = x;
      }
      tipY = y;
    }
    const tip = { x: tipX + (dir < 0 ? -3 : 0), y: tipY - 3 };
    ANTENNA_TIP.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const token = spriteToken(row.charAt(c));
        if (token === undefined) continue;
        const v = hc ? (token === 'ink' ? I.cream : I.ink) : I[token];
        g.set(tip.x + c, tip.y + r, v);
      }
    });
  }
}

// ---------------------------------------------------------------------------
// Public painters

/** Art px of faint TV light spilling round the cabinet into the dark big-screen room. */
const THEATRE_SPILL = 10;

/** The big-screen room: dark, with a faint ordered-dither spill of TV light round the cabinet. */
function paintTheatre(g: Grid, layout: Layout, hc: boolean): void {
  const cab = layout.regions.tvCabinet;
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      if (hc) {
        g.set(x, y, I.ink);
        continue;
      }
      const dx = Math.max(cab.x - x, 0, x - (cab.x + cab.w - 1));
      const dy = Math.max(cab.y - y, 0, y - (cab.y + cab.h - 1));
      const d = Math.hypot(dx, dy);
      const level = d < THEATRE_SPILL ? 0.45 * (1 - d / THEATRE_SPILL) : 0;
      g.set(x, y, bayer(x, y) < level ? I.indigoDeep : I.ink);
    }
  }
}

/** The lamp: lit (gold shade) at night, switched off (a cream shade with lavender pleats) by day. */
function lampSprite(theme: RoomTheme): Sprite {
  if (theme === 'night') return SPRITES.lamp;
  const swap: Readonly<Record<string, string>> = { g: 'c', c: 'v', e: 'l' };
  return { rows: SPRITES.lamp.rows.map((row) => [...row].map((ch) => swap[ch] ?? ch).join('')) };
}

/**
 * Paints the whole room for this layout: every art px is opaque except the TV screen,
 * which is {@link CLEAR}. Deterministic: the same layout, mode and look give the same pixels.
 */
export function paintRoom(layout: Layout, highContrast: boolean, theme: RoomTheme = 'night'): RoomRaster {
  const g = new Grid(layout.artWidth, layout.artHeight);
  const plan = planRoom(layout);
  if (layout.theatre) {
    paintTheatre(g, layout, highContrast);
    paintCabinet(g, layout, plan, highContrast);
    g.fill(layout.regions.tvScreen, CLEAR);
    return g.raster();
  }
  // High contrast has one look; the window still shows the moon or the sun.
  paintWall(g, plan, highContrast, theme);
  paintFloor(g, plan, highContrast, theme);
  if (plan.rug !== null) paintRug(g, plan.rug, highContrast);
  paintWindow(g, plan, highContrast, theme);
  if (plan.bunting !== null) paintBunting(g, plan.bunting, highContrast);
  if (plan.lamp !== null) blit(g, lampSprite(theme), plan.lamp, highContrast);
  paintCabinet(g, layout, plan, highContrast);
  paintAntenna(g, plan, highContrast);
  g.fill(layout.regions.tvScreen, CLEAR);
  return g.raster();
}

/**
 * The TV picture behind the insert title, the completion and the summary: night is
 * indigoDeep with a soft ordered-dither glow of indigo round the upper middle; day is
 * the day sky with a pale glow. Flat black in high contrast.
 */
export function paintScreenGlow(width: number, height: number, highContrast: boolean, theme: RoomTheme = 'night'): RoomRaster {
  const g = new Grid(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)));
  const cx = g.width / 2;
  const cy = g.height * 0.45;
  const [base, glow] = theme === 'day' ? [D.daySky, D.daySkyLight] : [I.indigoDeep, I.indigo];
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      if (highContrast) {
        g.set(x, y, I.ink);
        continue;
      }
      const r = Math.hypot((x + 0.5 - cx) / (g.width * 0.36), (y + 0.5 - cy) / (g.height * 0.36));
      const level = r < 1 ? 0.32 * (1 - r) : 0;
      g.set(x, y, bayer(x, y) < level ? glow : base);
    }
  }
  return g.raster();
}

/** RGBA bytes of a raster in the mode's colours ({@link CLEAR} gives alpha 0). */
export function rasterToRgba(raster: RoomRaster, highContrast: boolean): Uint8ClampedArray {
  const lut = ROOM_COLOURS.map((colour) => {
    const n = Number.parseInt(roomHexOf(colour, highContrast).slice(1), 16);
    return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff] as const;
  });
  const out = new Uint8ClampedArray(raster.width * raster.height * 4);
  raster.pixels.forEach((value, i) => {
    const rgb = lut[value];
    if (rgb === undefined) return;
    out[i * 4] = rgb[0];
    out[i * 4 + 1] = rgb[1];
    out[i * 4 + 2] = rgb[2];
    out[i * 4 + 3] = 255;
  });
  return out;
}

/**
 * A CSS background layer that continues the skirting board and the floor of the room
 * into the page letterbox: transparent above the skirting (the wall tile layer shows),
 * then one hard-edged band per skirting row, the floor line and the floor colour to the
 * bottom. `canvasTopCss` is the canvas top inside the page box; band edges snap to whole
 * device px. Hard stops only, so it is flat colour, never a soft gradient.
 */
export function letterboxFloorCss(
  layout: Layout,
  canvasTopCss: number,
  dpr: number,
  highContrast: boolean,
  theme: RoomTheme = 'night',
): string {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const top = Number.isFinite(canvasTopCss) ? canvasTopCss : 0;
  const snap = (v: number): number => Math.round(v * ratio) / ratio;
  const floorY = planRoom(layout).floorY;
  const look = highContrast ? 'hc' : theme;
  const floorLine: RoomColour = highContrast ? 'cream' : FLOOR[look].seam;
  const tokens: RoomColour[] = [...SKIRTING[look], floorLine, FLOOR[look].board];
  const firstRow = floorY - 4;
  const stops: string[] = ['transparent 0px', `transparent ${snap(top + firstRow * layout.cssPerArt)}px`];
  tokens.forEach((token, i) => {
    const colour = roomHexOf(token, highContrast);
    const from = snap(top + (firstRow + i) * layout.cssPerArt);
    const last = i === tokens.length - 1;
    const to = last ? '100%' : `${snap(top + (firstRow + i + 1) * layout.cssPerArt)}px`;
    stops.push(`${colour} ${from}px`, `${colour} ${to}`);
  });
  return `linear-gradient(to bottom, ${stops.join(', ')})`;
}

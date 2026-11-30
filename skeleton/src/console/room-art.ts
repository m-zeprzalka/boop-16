/**
 * Room art: the static pixels of the Moonlit Playroom behind the console, painted on
 * the art grid from the layout. Pure: no Phaser, no DOM, so it is unit-tested; the
 * console scene uploads the result as one canvas texture.
 *
 * What it paints (normal colours): the indigo wall from the `wallTile` pattern (the
 * same tile the page letterbox repeats, aligned at art (0, 0)), moonlight around the
 * window as an ordered (Bayer 4x4) dither from the wall tile through indigo and dusk
 * to a few periwinkle pixels, the window with crossbars, a dithered night sky and the
 * friendly moon (sprite kit), the lamp (sprite kit) with a static dithered warm glow,
 * the skirting board, the floor boards, the rug that peeks out from under the console,
 * and the wood-veneer TV cabinet with its control panel (two knobs, a speaker grille)
 * and the rabbit-ear antennas. Light comes from the top-left: lit edges are on the top
 * and left, shade on the bottom and right; every object has a 1-px `ink` outline.
 *
 * The TV screen rect is left transparent ({@link CLEAR}) so the game scene below shows
 * through; every other pixel of the art canvas is opaque.
 *
 * High contrast: flat shapes only. Black fills, white outlines (where an `ink` outline
 * would vanish on black) and yellow light sources (moon, lamp shade); no dithering.
 *
 * Every position is an integer art px. Nothing here changes over time.
 */
import type { Layout, Rect } from './art/layout';
import { rasterizeText } from './art/font';
import { PALETTE_TOKENS, hexOf, type PaletteToken } from './art/palette';
import { SPRITES, SPRITE_PALETTE, type Sprite } from './art/sprites';
import { CONSOLE_BRAND } from './brand';

/** Pixel value for "nothing painted here" (alpha 0). */
export const CLEAR = 255;

/** Palette token -> pixel value (its index in `PALETTE_TOKENS`). */
export const TOKEN_INDEX: Readonly<Record<PaletteToken, number>> = Object.freeze(
  Object.fromEntries(PALETTE_TOKENS.map((token, i) => [token, i])) as Record<PaletteToken, number>,
);

/** A painted grid: one palette index (or {@link CLEAR}) per art px, row by row. */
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
  /** The window region (frame and sill), or null when the layout gives too little room. */
  readonly window: Rect | null;
  /** Top-left of the 16x16 moon sprite, in the window's upper-right pane. */
  readonly moon: Point | null;
  /** Top-left of the lamp sprite. */
  readonly lamp: Point | null;
  /** Centre of the lamp light, where its warm glow is strongest. */
  readonly lampLight: Point | null;
  /** Bounding box of the oval rug, partly behind the console. */
  readonly rug: Rect | null;
  /** Antenna base centre x and the cabinet top y it stands on. */
  readonly antenna: { readonly cx: number; readonly baseY: number };
  /** The cabinet's right side next to the screen (knobs and speaker grille). */
  readonly panel: Rect;
  /** Brand plate on the console strip: plate rect, glyph scale and the text texture's top-left. */
  readonly brandPlate: { readonly rect: Rect; readonly scale: number; readonly text: Point } | null;
}

// ---------------------------------------------------------------------------
// Small helpers

const I = TOKEN_INDEX;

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
function dither(ramp: readonly number[], level: number, x: number, y: number): number {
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

class Grid {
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
function blit(g: Grid, sprite: Sprite, at: Point, hc: boolean): void {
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

// ---------------------------------------------------------------------------
// Plan

const MOON_SIZE = 16;
const LAMP_W = SPRITES.lamp.rows[0]?.length ?? 14;
const LAMP_H = SPRITES.lamp.rows.length;
/** Frame thickness of the window (outline, three rows of wood, the glass edge). */
const WINDOW_FRAME = 5;
const WINDOW_SILL = 5;
const MULLION = 4;

interface WindowParts {
  readonly frame: Rect;
  readonly sill: Rect;
  readonly glass: Rect;
  readonly mullionX: number;
  readonly transomY: number;
}

function windowParts(win: Rect): WindowParts {
  const frame = rectOf(win.x + 3, win.y, win.w - 6, win.h - WINDOW_SILL + 1);
  const sill = rectOf(win.x, win.y + win.h - WINDOW_SILL, win.w, WINDOW_SILL);
  const glass = rectOf(
    frame.x + WINDOW_FRAME,
    frame.y + WINDOW_FRAME,
    frame.w - 2 * WINDOW_FRAME,
    frame.h - 2 * WINDOW_FRAME,
  );
  return {
    frame,
    sill,
    glass,
    mullionX: glass.x + Math.floor((glass.w - MULLION) / 2),
    transomY: glass.y + Math.floor((glass.h - MULLION) / 2),
  };
}

/** Free x-range on the console strip between the slot and the hatch, for the brand plate. */
function planBrandPlate(layout: Layout): RoomPlan['brandPlate'] {
  if (layout.theatre) return null;
  const { slot, bigScreen, consoleBody, led, eject } = layout.regions;
  const raster = rasterizeText(CONSOLE_BRAND, 'gold');
  const ink = inkBounds(raster.rows);
  if (ink.w === 0) return null;
  const plate = (x: number, y: number, scale: number, pad: number, w: number, h: number): RoomPlan['brandPlate'] => ({
    rect: rectOf(x, y, w, h),
    scale,
    text: { x: x + pad - ink.x * scale, y: y + pad - ink.y * scale },
  });
  // Beside the slot, between the slot and the big screen button (largest scale that fits)...
  const left = slot.x + slot.w + 6;
  const right = bigScreen.x - 6;
  for (let scale = Math.max(1, layout.glyphScale); scale >= 1; scale--) {
    const pad = 2 + scale;
    const w = ink.w * scale + 2 * pad;
    const h = ink.h * scale + 2 * pad;
    if (w > right - left || h > consoleBody.h - 8) continue;
    return plate(left + Math.floor((right - left - w) / 2), slot.y + Math.floor((slot.h - h) / 2), scale, pad, w, h);
  }
  // ...else printed small under the slot, centred between the LED and the big screen button.
  const pad = 2;
  const w = ink.w + 2 * pad;
  const h = ink.h + 2 * pad;
  const from = Math.max(led.x, eject.x + eject.w + 2);
  const to = bigScreen.x - 2;
  const y = slot.y + slot.h + 2;
  if (w <= to - from && y + h <= consoleBody.y + consoleBody.h - 3) {
    return plate(from + Math.floor((to - from - w) / 2), y, 1, pad, w, h);
  }
  return null;
}

/** Where every decoration goes for this layout. */
export function planRoom(layout: Layout): RoomPlan {
  const { tvCabinet: cab, tvScreen: scr, consoleBody: strip, bookcase } = layout.regions;
  if (layout.theatre) {
    // Big screen: the room lights are off. Only the TV cabinet (and its knobs) is painted.
    return {
      floorY: layout.artHeight,
      window: null,
      moon: null,
      lamp: null,
      lampLight: null,
      rug: null,
      antenna: { cx: cab.x + Math.floor(cab.w / 2), baseY: cab.y },
      panel: rectOf(scr.x + scr.w, cab.y, cab.x + cab.w - (scr.x + scr.w), cab.h),
      brandPlate: null,
    };
  }
  const W = layout.artWidth;
  const H = layout.artHeight;
  const landscape = layout.orientation === 'landscape';
  const stripBottom = strip.y + strip.h;

  const floorY = Math.min(H - 4, stripBottom - (landscape ? 28 : 26));

  const winRegion = layout.regions.window;
  const win = winRegion.w >= 48 && winRegion.h >= 36 ? winRegion : null;

  let moon: Point | null = null;
  if (win !== null) {
    const parts = windowParts(win);
    const paneX = parts.mullionX + MULLION;
    const paneW = parts.glass.x + parts.glass.w - paneX;
    const paneH = parts.transomY - parts.glass.y;
    if (paneW >= MOON_SIZE + 4 && paneH >= MOON_SIZE + 2) {
      moon = {
        x: paneX + Math.floor((paneW - MOON_SIZE) / 2) + Math.min(6, Math.floor((paneW - MOON_SIZE) / 4)),
        y: parts.glass.y + Math.floor((paneH - MOON_SIZE) / 2),
      };
    }
  }

  // The lamp: on top of the bookcase left of the window (landscape), on the TV's
  // top-left (portrait). Both keep it on the left, the moon on the right.
  let lamp: Point | null = null;
  if (landscape) {
    const spaceEnd = win !== null ? win.x : bookcase.x + 60;
    const space = spaceEnd - bookcase.x;
    if (space >= LAMP_W + 8 && bookcase.y - LAMP_H >= 2) {
      lamp = { x: bookcase.x + Math.floor((space - LAMP_W) / 2), y: bookcase.y - LAMP_H };
    }
  } else if (cab.y - LAMP_H >= 2) {
    lamp = { x: cab.x + 18, y: cab.y - LAMP_H };
  }
  const lampLight = lamp === null ? null : { x: lamp.x + Math.floor(LAMP_W / 2), y: lamp.y + 7 };

  let rug: Rect | null = null;
  if (landscape) {
    const x = strip.x + strip.w - 56;
    const y = floorY + 6;
    const w = Math.min(150, W - 4 - x);
    const h = H - 1 - y;
    if (w >= 80 && h >= 12) rug = rectOf(x, y, w, h);
  } else {
    const w = Math.min(Math.round(strip.w * 0.72), 260);
    const y = stripBottom - 12;
    const h = Math.min(32, H - 2 - y);
    if (h >= 18) rug = rectOf(strip.x + Math.floor((strip.w - w) / 2), y, w, h);
  }

  return {
    floorY,
    window: win,
    moon,
    lamp,
    lampLight,
    rug,
    antenna: { cx: cab.x + Math.floor(cab.w / 2), baseY: cab.y },
    panel: rectOf(scr.x + scr.w, cab.y, cab.x + cab.w - (scr.x + scr.w), cab.h),
    brandPlate: planBrandPlate(layout),
  };
}

// ---------------------------------------------------------------------------
// Wall, glows, floor, rug

const WALL_TILE = SPRITES.wallTile.rows;

function wallTile(x: number, y: number): number {
  const row = WALL_TILE[y % WALL_TILE.length] ?? '';
  const token = spriteToken(row.charAt(x % row.length)) ?? 'indigo';
  return I[token];
}

/** Moonlight around the window: ramp level 0 (wall tile) .. 3 (periwinkle). */
const MOON_HALO_PAD = 24;
const MOON_HALO_MAX = 1.6;
const MOON_SIDE_R = 48;
const MOON_SIDE_BOOST = 0.6;
/** Rows over which every wall glow fades out at the canvas top, so the letterbox tile meets it cleanly. */
const EDGE_FADE = 8;

/** Warm lamp glow: ramp level 0 (wall tile) .. 3 (gold). */
const LAMP_GLOW_RX = 32;
const LAMP_GLOW_RY = 26;
const LAMP_GLOW_MAX = 1.5;

function paintWall(g: Grid, plan: RoomPlan, hc: boolean): void {
  const wallBottom = plan.floorY - 4;
  const win = plan.window;
  const moonC = plan.moon === null ? null : { x: plan.moon.x + 8, y: plan.moon.y + 8 };
  const lamp = plan.lampLight;
  const cool = [I.indigo, I.dusk, I.periwinkle];
  const warm = [I.plum, I.gold];
  for (let y = 0; y < wallBottom; y++) {
    for (let x = 0; x < g.width; x++) {
      if (hc) {
        g.set(x, y, I.ink);
        continue;
      }
      const base = wallTile(x, y);
      let moonLevel = 0;
      if (win !== null) {
        // An oval round the window: brightest at the middle of each side, gone by the corners.
        const e = Math.hypot(
          (x + 0.5 - (win.x + win.w / 2)) / (win.w / 2 + MOON_HALO_PAD),
          (y + 0.5 - (win.y + win.h / 2)) / (win.h / 2 + MOON_HALO_PAD),
        );
        if (e < 1) moonLevel = MOON_HALO_MAX * ((1 - e) / 0.5) ** 1.5;
        moonLevel = Math.min(MOON_HALO_MAX, moonLevel);
        if (moonC !== null && moonLevel > 0) {
          const dm = Math.hypot(x - moonC.x, y - moonC.y);
          if (dm < MOON_SIDE_R) moonLevel += MOON_SIDE_BOOST * (1 - dm / MOON_SIDE_R);
        }
      }
      let lampLevel = 0;
      if (lamp !== null) {
        const e = Math.hypot((x - lamp.x) / LAMP_GLOW_RX, (y - lamp.y) / LAMP_GLOW_RY);
        if (e < 1) lampLevel = LAMP_GLOW_MAX * (1 - e) ** 1.2;
      }
      const level = Math.max(moonLevel, lampLevel) * Math.min(1, y / EDGE_FADE);
      let value = base;
      if (level > 0) {
        const ramp = lampLevel >= moonLevel ? warm : cool;
        // Warm light stays sparse: at most a quarter of the pixels turn gold.
        const top = ramp === warm ? 0.5 * (level - 1) : level - 1;
        value = level < 1 ? (bayer(x, y) < level ? (ramp[0] ?? base) : base) : dither(ramp, top, x, y);
      }
      g.set(x, y, value);
    }
  }
}

function paintFloor(g: Grid, plan: RoomPlan, hc: boolean): void {
  const fy = plan.floorY;
  const skirting = hc
    ? [I.ink, I.ink, I.ink, I.ink]
    : [I.ink, I.dusk, I.indigo, I.indigoDeep];
  skirting.forEach((value, i) => {
    for (let x = 0; x < g.width; x++) g.set(x, fy - 4 + i, value);
  });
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
      g.set(x, y, seam || joint ? I.ink : I.woodDark);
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
      else if (d < 0.32) value = bayer(x, y) < 0.5 ? I.lilac : I.plum;
      else value = I.plum;
      g.set(x, y, value);
    }
  }
}

// ---------------------------------------------------------------------------
// Window

/** Bevelled 1-px rings: outline, lit top/left (or shade bottom/right), wood, then an inner edge. */
function paintBevel(
  g: Grid,
  r: Rect,
  rings: number,
  colours: { outline: number; light: number; mid: number; dark: number; inner: number },
): void {
  for (let ring = 0; ring < rings; ring++) {
    const x0 = r.x + ring;
    const y0 = r.y + ring;
    const x1 = r.x + r.w - 1 - ring;
    const y1 = r.y + r.h - 1 - ring;
    for (let x = x0; x <= x1; x++) {
      for (const y of [y0, y1]) {
        let v = colours.mid;
        if (ring === 0) v = colours.outline;
        else if (ring === rings - 1) v = colours.inner;
        else if (ring === 1) v = y === y0 ? colours.light : colours.dark;
        g.set(x, y, v);
      }
    }
    for (let y = y0 + 1; y < y1; y++) {
      for (const x of [x0, x1]) {
        let v = colours.mid;
        if (ring === 0) v = colours.outline;
        else if (ring === rings - 1) v = colours.inner;
        else if (ring === 1) v = x === x0 ? colours.light : colours.dark;
        g.set(x, y, v);
      }
    }
  }
}

/** Star positions as fractions of the glass, kept off the crossbars and the moon. */
const STARS: readonly (readonly [number, number, 'big' | 'small'])[] = [
  [0.1, 0.22, 'small'],
  [0.3, 0.12, 'big'],
  [0.2, 0.7, 'small'],
  [0.4, 0.86, 'small'],
  [0.62, 0.66, 'small'],
  [0.86, 0.84, 'big'],
  [0.58, 0.18, 'small'],
];

function paintWindow(g: Grid, plan: RoomPlan, hc: boolean): void {
  const win = plan.window;
  if (win === null) return;
  const { frame, sill, glass, mullionX, transomY } = windowParts(win);
  const moonC = plan.moon === null ? null : { x: plan.moon.x + 8, y: plan.moon.y + 8 };

  // Night sky: darker at the top, a little lighter near the bottom, brighter round the moon.
  const sky = [I.indigoDeep, I.indigo, I.dusk, I.periwinkle];
  for (let y = glass.y; y < glass.y + glass.h; y++) {
    for (let x = glass.x; x < glass.x + glass.w; x++) {
      if (hc) {
        g.set(x, y, I.ink);
        continue;
      }
      const t = glass.h > 1 ? (y - glass.y) / (glass.h - 1) : 0;
      let level = 0.1 + 1.25 * t * t;
      if (moonC !== null) {
        const d = Math.hypot(x - moonC.x, y - moonC.y);
        if (d < 15) level += 1.5 * (1 - Math.max(0, d - 8) / 7);
      }
      g.set(x, y, dither(sky, level, x, y));
    }
  }
  if (!hc) {
    for (const [fx, fy, size] of STARS) {
      const sx = glass.x + Math.round(fx * (glass.w - 1));
      const sy = glass.y + Math.round(fy * (glass.h - 1));
      if (Math.abs(sx - mullionX - 1) < 4 || Math.abs(sy - transomY - 1) < 4) continue;
      if (moonC !== null && Math.hypot(sx - moonC.x, sy - moonC.y) < 16) continue;
      g.set(sx, sy, I.cream);
      if (size === 'big') {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(sx + dx, sy + dy, I.periwinkle);
      }
    }
  }
  if (plan.moon !== null) blit(g, SPRITES.moon, plan.moon, hc);

  const wood = hc
    ? { outline: I.cream, light: I.ink, mid: I.ink, dark: I.ink, inner: I.cream }
    : { outline: I.ink, light: I.woodLight, mid: I.wood, dark: I.woodDark, inner: I.ink };

  // Crossbars: ink edges, a lit and a shaded half. The transom runs through; the
  // mullion meets it from above and below.
  const bar = hc ? [I.cream, I.ink, I.ink, I.cream] : [I.ink, I.woodLight, I.woodDark, I.ink];
  for (let x = glass.x; x < glass.x + glass.w; x++) {
    bar.forEach((v, i) => g.set(x, transomY + i, v));
  }
  for (let y = glass.y; y < glass.y + glass.h; y++) {
    if (y >= transomY && y < transomY + MULLION) continue;
    bar.forEach((v, i) => g.set(mullionX + i, y, v));
  }

  paintBevel(g, frame, WINDOW_FRAME, wood);
  // Sill: a ledge a little wider than the frame.
  paintBevel(g, sill, 2, { ...wood, inner: wood.light });
  for (let x = sill.x + 1; x < sill.x + sill.w - 1; x++) {
    for (let y = sill.y + 2; y < sill.y + sill.h - 1; y++) g.set(x, y, y === sill.y + sill.h - 2 ? wood.dark : wood.mid);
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

  // Two rods in a 2:1 V, lavender with an ink underside, ball tips.
  const rodTop = Math.max(4, baseY - 10);
  const startY = baseY - dome.length - 1;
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

/**
 * Paints the whole room for this layout: every art px is opaque except the TV screen,
 * which is {@link CLEAR}. Deterministic: the same layout and mode give the same pixels.
 */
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

export function paintRoom(layout: Layout, highContrast: boolean): RoomRaster {
  const g = new Grid(layout.artWidth, layout.artHeight);
  const plan = planRoom(layout);
  if (layout.theatre) {
    paintTheatre(g, layout, highContrast);
    paintCabinet(g, layout, plan, highContrast);
    g.fill(layout.regions.tvScreen, CLEAR);
    return { width: g.width, height: g.height, pixels: g.pixels };
  }
  paintWall(g, plan, highContrast);
  paintFloor(g, plan, highContrast);
  if (plan.rug !== null) paintRug(g, plan.rug, highContrast);
  paintWindow(g, plan, highContrast);
  if (plan.lamp !== null) blit(g, SPRITES.lamp, plan.lamp, highContrast);
  paintCabinet(g, layout, plan, highContrast);
  paintAntenna(g, plan, highContrast);
  g.fill(layout.regions.tvScreen, CLEAR);
  return { width: g.width, height: g.height, pixels: g.pixels };
}

/**
 * The TV picture behind the Home content: indigoDeep with a soft ordered-dither glow of
 * indigo round the upper middle, flat at the edges and behind the bottom text. Flat
 * black in high contrast.
 */
export function paintScreenGlow(width: number, height: number, highContrast: boolean): RoomRaster {
  const g = new Grid(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)));
  const cx = g.width / 2;
  const cy = g.height * 0.45;
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      if (highContrast) {
        g.set(x, y, I.ink);
        continue;
      }
      const r = Math.hypot((x + 0.5 - cx) / (g.width * 0.36), (y + 0.5 - cy) / (g.height * 0.36));
      const level = r < 1 ? 0.32 * (1 - r) : 0;
      g.set(x, y, bayer(x, y) < level ? I.indigo : I.indigoDeep);
    }
  }
  return { width: g.width, height: g.height, pixels: g.pixels };
}

/** RGBA bytes of a raster in the mode's colours ({@link CLEAR} gives alpha 0). */
export function rasterToRgba(raster: RoomRaster, highContrast: boolean): Uint8ClampedArray {
  const lut = PALETTE_TOKENS.map((token) => {
    const n = Number.parseInt(hexOf(token, highContrast).slice(1), 16);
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

/** Skirting rows above the floor line and the floor tones, as painted by `paintFloor`. */
const LETTERBOX_FLOOR: Readonly<Record<'normal' | 'hc', readonly PaletteToken[]>> = Object.freeze({
  normal: ['ink', 'dusk', 'indigo', 'indigoDeep', 'ink', 'woodDark'],
  hc: ['ink', 'ink', 'ink', 'ink', 'cream', 'ink'],
});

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
): string {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const top = Number.isFinite(canvasTopCss) ? canvasTopCss : 0;
  const snap = (v: number): number => Math.round(v * ratio) / ratio;
  const floorY = planRoom(layout).floorY;
  const tokens = LETTERBOX_FLOOR[highContrast ? 'hc' : 'normal'];
  const firstRow = floorY - 4;
  const stops: string[] = ['transparent 0px', `transparent ${snap(top + firstRow * layout.cssPerArt)}px`];
  tokens.forEach((token, i) => {
    const colour = hexOf(token, highContrast);
    const from = snap(top + (firstRow + i) * layout.cssPerArt);
    const last = i === tokens.length - 1;
    const to = last ? '100%' : `${snap(top + (firstRow + i + 1) * layout.cssPerArt)}px`;
    stops.push(`${colour} ${from}px`, `${colour} ${to}`);
  });
  return `linear-gradient(to bottom, ${stops.join(', ')})`;
}

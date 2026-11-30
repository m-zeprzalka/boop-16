/**
 * The TV's start screen (the Home picture): the console's calm, animated title
 * screen. Pure: no Phaser, no DOM, so it is unit-tested; the console scene
 * uploads the painted background once and moves only the ghost and its trail.
 *
 * Night: a deep indigo sky with stars and a big smiling moon, rolling hills with a
 * cottage, round trees and two little lit pumpkins. Day: a blue sky with soft clouds
 * and a smiling sun over green hills. The logo with its four-colour stripe sits at the
 * top, the purpose line on the dark front hill at the bottom (cream on indigoDeep or
 * on dayLeafDeep, both above 7:1).
 *
 * The friendly HD ghost (`HD_GHOST`, drawn at 2x) glides across the sky on a lazy
 * figure-eight with a gentle bob (`ghostFlightAt`) and leaves a short trail of soft
 * sparkles behind it (`ghostTrailAt`). Motion only moves pixels: every sparkle keeps
 * its colour, nothing appears or fades, so nothing flashes. Reduced motion and high
 * contrast show the ghost resting in the middle with no trail.
 */
import type { Rect } from './art/layout';
import type { RoomTheme } from './art/palette';
import { CLEAR, DAY_INDEX, Grid, TOKEN_INDEX, bayer, dither, paintCloud, paintDisc, type Point, type RoomRaster } from './room-art';

const I = TOKEN_INDEX;
const D = DAY_INDEX;

/** The size of the TV picture (the TV screen), art px. */
export const TV_HOME_W = 320;
export const TV_HOME_H = 240;

/** Where the parts of the start screen go on the 320x240 picture, art px from its top-left. */
export const TV_HOME = Object.freeze({
  /** Top of the logo's letters. */
  logoTop: 16,
  /** The highest point of the front hill, where the purpose line's band starts. */
  groundTop: 186,
  /** Top of the purpose line. */
  textTop: 197,
});

/** The ghost on the start screen: `HD_GHOST` frames (32x32) drawn at this scale. */
export const HOME_GHOST_SCALE = 2;
/** The drawn ghost's side, art px. */
export const HOME_GHOST_SIZE = 32 * HOME_GHOST_SCALE;

/**
 * The flight: one lazy figure-eight every `periodMs` round (`cx`, `cy`), `ax` px to
 * each side and `ay` px up and down, with a `bob` px bob every `bobMs`. The ghost's
 * fastest is about 2 * pi * ax / period = 45 px a second: a slow glide.
 */
export const GHOST_FLIGHT = Object.freeze({
  periodMs: 14_000,
  cx: 128,
  cy: 96,
  ax: 100,
  ay: 16,
  bob: 4,
  bobMs: 1_800,
});

/** The trail: this many sparkles, one every `TRAIL_STEP_MS` of the path behind the ghost. */
export const TRAIL_LENGTH = 6;
export const TRAIL_STEP_MS = 120;

/** One sparkle of the trail: its centre (TV px), its size (3 = a small plus, 2 = a dot pair, 1 = a dot) and its tone. */
export interface TrailDot {
  readonly x: number;
  readonly y: number;
  readonly size: 1 | 2 | 3;
  readonly tone: 'bright' | 'mid' | 'faint';
}

function finiteMs(ms: number): number {
  return Number.isFinite(ms) ? ms : 0;
}

/** Even TV px, so the 2x ghost's pixels sit on the art grid in step with its own pixels. */
function even(v: number): number {
  return 2 * Math.round(v / 2);
}

/**
 * The top-left of the 64x64 ghost (TV px, even numbers) at `ms` into the flight.
 * Pure and periodic; `ghostFlightAt(0)` is the resting place in the middle, used
 * under reduced motion and in high contrast.
 */
export function ghostFlightAt(ms: number): Point {
  const t = finiteMs(ms);
  const f = GHOST_FLIGHT;
  const phase = (2 * Math.PI * t) / f.periodMs;
  const x = f.cx + f.ax * Math.sin(phase);
  const y = f.cy + f.ay * Math.sin(2 * phase) + f.bob * Math.sin((2 * Math.PI * t) / f.bobMs);
  return { x: even(x), y: even(y) };
}

/** The sparkles behind the ghost at `ms`: the path's earlier places, under the ghost's hem. */
export function ghostTrailAt(ms: number): readonly TrailDot[] {
  const t = finiteMs(ms);
  const dots: TrailDot[] = [];
  for (let k = 1; k <= TRAIL_LENGTH; k++) {
    const p = ghostFlightAt(t - k * TRAIL_STEP_MS);
    const size: TrailDot['size'] = k <= 2 ? 3 : k <= 4 ? 2 : 1;
    const tone: TrailDot['tone'] = k <= 2 ? 'bright' : k <= 4 ? 'mid' : 'faint';
    // Under the hem, a little lower each step: the trail drifts down as it thins.
    dots.push({ x: p.x + HOME_GHOST_SIZE / 2, y: p.y + HOME_GHOST_SIZE - 14 + Math.floor(k / 2), size, tone });
  }
  return dots;
}

// ---------------------------------------------------------------------------
// The painted background

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Height of the back hills at column x (the top edge, TV px). */
function backHillY(x: number): number {
  return Math.round(164 + 7 * Math.sin(x / 41 + 0.6) + 5 * Math.sin(x / 17 + 2.1));
}

/** Height of the front hill at column x. */
function frontHillY(x: number): number {
  return Math.round(TV_HOME.groundTop + 3 * Math.sin(x / 31 + 1.3) + 2 * Math.sin(x / 13));
}

interface Look {
  readonly sky: readonly number[];
  readonly back: number;
  readonly backRim: number;
  readonly backShade: number;
  readonly front: number;
  readonly frontRim: number;
  readonly crown: number;
  readonly crownLit: number;
  readonly trunk: number;
  readonly wall: number;
  readonly roof: number;
  readonly roofLit: number;
  readonly lit: number;
}

const NIGHT: Look = {
  sky: [I.indigoDeep, I.indigo, I.dusk],
  back: I.indigo,
  backRim: I.dusk,
  backShade: I.indigoDeep,
  front: I.indigoDeep,
  frontRim: I.indigo,
  crown: I.indigoDeep,
  crownLit: I.indigo,
  trunk: I.ink,
  wall: I.dusk,
  roof: I.plum,
  roofLit: I.lilac,
  lit: I.gold,
};

const DAY: Look = {
  sky: [D.daySkyDeep, D.daySky, D.daySkyLight],
  back: D.dayLeaf,
  backRim: D.dayLeafLight,
  backShade: D.dayLeafDeep,
  front: D.dayLeafDeep,
  frontRim: D.dayLeaf,
  crown: D.dayLeaf,
  crownLit: D.dayLeafLight,
  trunk: I.woodDark,
  wall: I.cream,
  roof: I.ember,
  roofLit: I.pumpkin,
  lit: D.daySky,
};

/** A round tree: crown radius r at (cx, crownY), a trunk down to groundY. */
function paintTree(g: Grid, look: Look, cx: number, crownY: number, r: number, groundY: number): void {
  for (let y = crownY; y < groundY; y++) {
    g.set(cx - 1, y, I.ink);
    g.set(cx, y, look.trunk);
    g.set(cx + 1, y, I.ink);
  }
  const inside = (x: number, y: number): boolean => Math.hypot(x + 0.5 - cx, y + 0.5 - crownY) <= r;
  for (let y = crownY - r - 1; y <= crownY + r + 1; y++) {
    for (let x = cx - r - 1; x <= cx + r + 1; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      const lit = x + 0.5 - cx + (y + 0.5 - crownY) < -r * 0.6;
      g.set(x, y, edge ? I.ink : lit ? look.crownLit : look.crown);
    }
  }
}

/** The cottage on the back hill: a wall with one lit window, a gable roof and a chimney. */
function paintCottage(g: Grid, look: Look, x0: number, groundY: number): void {
  const w = 22;
  const wallH = 12;
  const roofH = 9;
  const wallTop = groundY - wallH;
  for (let y = wallTop; y < groundY; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const edge = x === x0 || x === x0 + w - 1;
      g.set(x, y, edge ? I.ink : look.wall);
    }
  }
  // The window and the door.
  for (let y = wallTop + 3; y < wallTop + 7; y++) for (let x = x0 + 4; x < x0 + 9; x++) g.set(x, y, look.lit);
  for (let y = wallTop + 5; y < groundY; y++) for (let x = x0 + 14; x < x0 + 18; x++) g.set(x, y, I.woodDark);
  // The chimney, then the roof over it.
  for (let y = wallTop - roofH - 2; y < wallTop - 3; y++) for (let x = x0 + 15; x < x0 + 19; x++) g.set(x, y, x === x0 + 15 || x === x0 + 18 ? I.ink : look.roof);
  for (let r = 0; r <= roofH; r++) {
    const y = wallTop - roofH + r;
    const half = Math.round(((w + 4) / 2) * (r / roofH));
    const cx = x0 + Math.floor(w / 2);
    for (let x = cx - half; x <= cx + half; x++) {
      const edge = x === cx - half || x === cx + half || r === 0 || r === roofH;
      g.set(x, y, edge ? I.ink : x < cx - half + 3 ? look.roofLit : look.roof);
    }
  }
}

/** A little pumpkin (9x7) on the front hill, lit from inside at night. */
const MINI_PUMPKIN: readonly string[] = [
  '....k....',
  '..kkekk..',
  '.kooooek.',
  'koogogoek',
  'koooooeek',
  '.kogggek.',
  '..kkkkk..',
];

function paintMiniPumpkin(g: Grid, x0: number, y0: number, theme: RoomTheme): void {
  MINI_PUMPKIN.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const ch = row.charAt(c);
      if (ch === '.') continue;
      const v = ch === 'k' ? I.ink : ch === 'e' ? I.ember : ch === 'g' ? (theme === 'night' ? I.gold : I.ember) : I.pumpkin;
      g.set(x0 + c, y0 + r, v);
    }
  });
}

/** The big friendly moon (night) or sun (day) of the start screen, with a soft dithered halo. */
function paintSky(g: Grid, look: Look, theme: RoomTheme, body: Point, r: number): void {
  // Halo: a ring of ordered dither just outside the disc.
  const halo = theme === 'night' ? I.dusk : D.daySkyLight;
  for (let y = body.y - r - 10; y <= body.y + r + 10; y++) {
    for (let x = body.x - r - 10; x <= body.x + r + 10; x++) {
      const d = Math.hypot(x + 0.5 - body.x, y + 0.5 - body.y);
      if (d <= r + 1 || d > r + 10) continue;
      const level = 0.55 * (1 - (d - r - 1) / 9);
      if (bayer(x, y) < level) g.set(x, y, halo);
    }
  }
  if (theme === 'night') {
    paintDisc(g, body.x, body.y, r, { outline: I.ink, light: I.cream, body: I.cream, shade: I.gold });
    // A few soft craters.
    for (const [dx, dy, cr] of [[-6, 4, 2.2], [5, -6, 1.6], [7, 6, 1.4]] as const) {
      for (let y = Math.floor(body.y + dy - cr); y <= body.y + dy + cr; y++) {
        for (let x = Math.floor(body.x + dx - cr); x <= body.x + dx + cr; x++) {
          if (Math.hypot(x + 0.5 - body.x - dx, y + 0.5 - body.y - dy) <= cr) g.set(x, y, I.gold);
        }
      }
    }
  } else {
    // Short steady rays round the sun.
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * 2 * Math.PI;
      for (let d = r + 4; d <= r + 7; d++) g.set(Math.round(body.x - 0.5 + Math.cos(a) * d), Math.round(body.y - 0.5 + Math.sin(a) * d), I.gold);
    }
    paintDisc(g, body.x, body.y, r, { outline: I.ember, light: I.cream, body: I.gold, shade: I.pumpkin });
  }
  // A sleepy happy face: two closed eyes and a smile.
  const ex = [body.x - 6, body.x + 3] as const;
  for (const e of ex) {
    g.set(e, body.y - 3, I.ink);
    g.set(e + 1, body.y - 4, I.ink);
    g.set(e + 2, body.y - 3, I.ink);
  }
  for (let x = body.x - 4; x <= body.x + 3; x++) g.set(x, body.y + 4 + (x === body.x - 4 || x === body.x + 3 ? -1 : 0), I.ink);
  g.set(body.x - 8, body.y + 1, I.pumpkin);
  g.set(body.x + 7, body.y + 1, I.pumpkin);
  void look;
}

/**
 * The start screen's background for a TV picture of `width x height` (320x240) in a
 * look: sky, the moon or the sun, the hills, the cottage, the trees and the pumpkins.
 * High contrast: black with one white line along the front hill.
 */
export function paintTvHome(width: number, height: number, theme: RoomTheme, highContrast: boolean): RoomRaster {
  const g = new Grid(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)));
  const W = g.width;
  const H = g.height;
  if (highContrast) {
    g.fill({ x: 0, y: 0, w: W, h: H }, I.ink);
    for (let x = 0; x < W; x++) g.set(x, frontHillY(x), I.cream);
    return g.raster();
  }
  const look = theme === 'day' ? DAY : NIGHT;
  const horizon = 176;
  // Sky: darker at the top, lighter towards the hills.
  for (let y = 0; y < H; y++) {
    const t = Math.min(1, y / horizon);
    for (let x = 0; x < W; x++) g.set(x, y, dither(look.sky, theme === 'day' ? 0.2 + 1.7 * t : 0.04 + 1.25 * t * t, x, y));
  }
  if (theme === 'night') {
    // Stars: a fixed scatter, a few with a soft plus.
    for (let i = 0; i < 34; i++) {
      const h = hash(i, 7);
      const x = 4 + (h % (W - 8));
      const y = 4 + ((h >>> 9) % 140);
      g.set(x, y, I.cream);
      if (i % 5 === 0) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(x + dx, y + dy, I.periwinkle);
    }
  } else {
    const clip: Rect = { x: 0, y: 0, w: W, h: horizon };
    paintCloud(g, 46, 86, 48, clip);
    paintCloud(g, 168, 128, 38, clip);
    paintCloud(g, 300, 150, 34, clip);
  }
  paintSky(g, look, theme, { x: W - 46, y: 96 }, 15);

  // Back hills with a lit rim and a darker lower part.
  for (let x = 0; x < W; x++) {
    const top = backHillY(x);
    for (let y = top; y < H; y++) {
      const v = y === top ? look.backRim : y - top > 10 && bayer(x, y) < Math.min(1, (y - top - 10) / 14) ? look.backShade : look.back;
      g.set(x, y, v);
    }
  }
  // The cottage and the trees stand clear of the middle, where the ghost rests.
  paintTree(g, look, 18, backHillY(18) - 14, 8, backHillY(18) + 1);
  paintCottage(g, look, 40, backHillY(51) + 2);
  paintTree(g, look, 80, backHillY(80) - 10, 6, backHillY(80) + 1);
  paintTree(g, look, 214, backHillY(214) - 12, 7, backHillY(214) + 1);
  paintTree(g, look, 234, backHillY(234) - 9, 5, backHillY(234) + 1);

  // The front hill: the purpose line's band. A lit rim that fades into the hill in an
  // ordered dither, tufts of grass along the top; plain under the text.
  for (let x = 0; x < W; x++) {
    const top = frontHillY(x);
    for (let y = top; y < H; y++) {
      const d = y - top;
      let v = look.front;
      if (d === 0) v = I.ink;
      else if (d === 1) v = look.frontRim;
      else if (d < 6 && bayer(x, y) < (6 - d) / 6) v = look.frontRim;
      g.set(x, y, v);
    }
    const h = hash(x, 3);
    if (h % 7 === 0) {
      g.set(x, top - 1, look.frontRim);
      if (h % 21 === 0) {
        g.set(x, top - 2, look.frontRim);
        g.set(x - 1, top - 1, look.frontRim);
      }
    }
  }
  paintMiniPumpkin(g, 8, frontHillY(12) - 5, theme);
  paintMiniPumpkin(g, W - 18, frontHillY(W - 14) - 5, theme);
  paintMiniPumpkin(g, W - 30, frontHillY(W - 26) - 3, theme);

  // Never leave a hole: every pixel of the picture is opaque.
  for (let i = 0; i < g.pixels.length; i++) if (g.pixels[i] === CLEAR) g.pixels[i] = look.front;
  return g.raster();
}

// ---------------------------------------------------------------------------
// The logo

/** Art px the ember extrude of the logo reaches down and to the right. */
export const LOGO_EXTRUDE = 2;

/** The logo as a raster, and where its letters' ink box starts inside it. */
export interface LogoArt {
  readonly raster: RoomRaster;
  /** Art px from the raster's top-left to the top-left of the letters' ink. */
  readonly inkX: number;
  readonly inkY: number;
  /** The letters' ink box, art px. */
  readonly inkW: number;
  readonly inkH: number;
}

/**
 * The 16-bit logo from a rasterised string (`rows`: `.` clear, any other char ink) at a
 * whole `scale`: gold letters lit cream along their top edges and shaded pumpkin in
 * their lower third, a 2-px ember extrude down and to the right, and one ink outline
 * round it all, so it reads on any sky. High contrast: flat yellow letters, nothing else.
 */
export function paintLogo(rows: readonly string[], scale: number, highContrast: boolean): LogoArt {
  const s = Math.max(1, Math.floor(Number.isFinite(scale) ? scale : 1));
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -1;
  let y1 = -1;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row.charAt(x) === '.' || row.charAt(x) === ' ') continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  });
  if (x1 < 0) return { raster: new Grid(1, 1).raster(), inkX: 0, inkY: 0, inkW: 0, inkH: 0 };
  const inkW = (x1 - x0 + 1) * s;
  const inkH = (y1 - y0 + 1) * s;
  const pad = 1;
  const g = new Grid(inkW + 2 * pad + LOGO_EXTRUDE, inkH + 2 * pad + LOGO_EXTRUDE);
  const face = (x: number, y: number): boolean => {
    const gx = Math.floor((x - pad) / s) + x0;
    const gy = Math.floor((y - pad) / s) + y0;
    if (x < pad || y < pad || x >= pad + inkW || y >= pad + inkH) return false;
    const ch = rows[gy]?.charAt(gx) ?? '.';
    return ch !== '.' && ch !== ' ';
  };
  const extrude = (x: number, y: number): boolean => {
    for (let d = 1; d <= LOGO_EXTRUDE; d++) if (face(x - d, y - d)) return true;
    return false;
  };
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      if (face(x, y)) {
        if (highContrast) {
          g.set(x, y, I.gold);
          continue;
        }
        const t = (y - pad) / Math.max(1, inkH);
        g.set(x, y, !face(x, y - 1) ? I.cream : t > 0.66 ? I.pumpkin : I.gold);
      } else if (!highContrast && extrude(x, y)) {
        g.set(x, y, I.ember);
      }
    }
  }
  if (!highContrast) {
    const filled = (x: number, y: number): boolean => g.get(x, y) !== CLEAR && g.get(x, y) !== I.ink;
    for (let y = 0; y < g.height; y++) {
      for (let x = 0; x < g.width; x++) {
        if (g.get(x, y) !== CLEAR) continue;
        if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) g.set(x, y, I.ink);
      }
    }
  }
  return { raster: g.raster(), inkX: pad, inkY: pad, inkW, inkH };
}

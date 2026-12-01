/**
 * Where the TV's menus go on the 320 x 240 TV picture: the games menu on the
 * Home screen ("Choose a game", a grid of big labelled cartridges), the ways to
 * play ("How do you want to play?", two or three big buttons) and the tutorial
 * banner over the bottom of a game. Pure: no Phaser, no DOM. Every rect is in
 * whole art px and lies inside the TV.
 *
 * Text sizes are font scales of Olinek Pixel (`typography.ts`) for the layout's
 * CSS px per art px, so a game's name and a hint are at least 16 CSS px and the
 * banner's sentence at least 20 CSS px on every screen.
 */
import { CELL_H, EM, wrapText } from './font';
import type { Rect } from './layout';
import { TYPE_SCALE, baseFontScale } from './typography';

/** Art px between the TV edge and the menu (clear of the CRT's corner staircase). */
export const TV_MENU_MARGIN = 4;
/** Art px between two cells of the games menu. */
export const TV_MENU_GAP = 4;
/** The small console logo above the title (the bold cut at scale 1 with its outline and extrude). */
export const TV_MENU_LOGO_H = 12;
/** A title on the 320x240 TV is at most this font scale, unless the base scale is larger (a phone keeps room for its games). */
export const TV_TITLE_MAX_SCALE = 2;
/** The largest cell of the games menu (with one to three games the cells do not grow huge). */
export const TV_MENU_CELL_MAX_W = 150;
export const TV_MENU_CELL_MAX_H = 120;
/** A game's name on the menu: at least this many CSS px (the em). */
export const MENU_NAME_MIN_CSS = 16;
/** The tutorial banner's sentence: at least this many CSS px tall. */
export const BANNER_TEXT_MIN_CSS = 20;
/** The smallest interactive rect, in CSS px. */
export const MENU_TARGET_MIN_CSS = 44;

/** Art px between the ways-to-play buttons, and from the TV edge. */
export const CHOICE_GAP = 8;

const finite = (n: number, fallback: number): number => (Number.isFinite(n) ? n : fallback);

/** Columns and rows of the games menu for `count` games: one row up to 3, then 2x2, 3x2, 4x2, 3x3, 4x3. */
export function menuGrid(count: number): { readonly cols: number; readonly rows: number } {
  const n = Math.max(0, Math.floor(finite(count, 0)));
  if (n === 0) return { cols: 0, rows: 0 };
  if (n <= 3) return { cols: n, rows: 1 };
  if (n === 4) return { cols: 2, rows: 2 };
  if (n <= 6) return { cols: 3, rows: 2 };
  if (n <= 8) return { cols: 4, rows: 2 };
  if (n === 9) return { cols: 3, rows: 3 };
  return { cols: 4, rows: Math.ceil(n / 4) };
}

/** The smallest whole art px size whose CSS size is at least `css`. */
export function artPxFor(css: number, cssPerArt: number): number {
  const c = finite(cssPerArt, 1) > 0 ? cssPerArt : 1;
  return Math.max(1, Math.ceil(css / c));
}

/** The font scale of a title on the TV: the title role (F + 1), at most `TV_TITLE_MAX_SCALE` unless F is larger. */
export function tvTitleScale(cssPerArt: number): number {
  const F = baseFontScale(cssPerArt);
  return Math.max(F, Math.min(F + TYPE_SCALE.title.step, TV_TITLE_MAX_SCALE));
}

export interface TvMenuPlan {
  /** The small console logo's band at the top. */
  readonly logo: Rect;
  /** The title band ("Choose a game"). */
  readonly title: Rect;
  /** One cell per game, row by row; each is a button. */
  readonly cells: readonly Rect[];
  readonly cols: number;
  readonly rows: number;
  /** Font scale of the title. */
  readonly titleScale: number;
  /** Font scale of the games' names (the base scale: at least MENU_NAME_MIN_CSS CSS px). */
  readonly nameScale: number;
}

/** The games menu on the TV picture `tv` for `count` games at `cssPerArt` CSS px per art px. */
export function planTvMenu(tv: Rect, count: number, cssPerArt: number): TvMenuPlan {
  const m = TV_MENU_MARGIN;
  const logo: Rect = { x: tv.x + m, y: tv.y + 3, w: Math.max(0, tv.w - 2 * m), h: TV_MENU_LOGO_H };
  const titleScale = tvTitleScale(cssPerArt);
  const nameScale = baseFontScale(cssPerArt);
  const title: Rect = { x: tv.x + m, y: logo.y + logo.h + 1, w: Math.max(0, tv.w - 2 * m), h: CELL_H * titleScale };
  const { cols, rows } = menuGrid(count);
  if (cols === 0) return { logo, title, cells: [], cols, rows, titleScale, nameScale };
  const area: Rect = {
    x: tv.x + m,
    y: title.y + title.h + m,
    w: Math.max(0, tv.w - 2 * m),
    h: Math.max(0, tv.y + tv.h - m - (title.y + title.h + m)),
  };
  const gap = TV_MENU_GAP;
  const cellW = Math.max(1, Math.min(TV_MENU_CELL_MAX_W, Math.floor((area.w - (cols - 1) * gap) / cols)));
  const cellH = Math.max(1, Math.min(TV_MENU_CELL_MAX_H, Math.floor((area.h - (rows - 1) * gap) / rows)));
  const gridW = cols * cellW + (cols - 1) * gap;
  const gridH = rows * cellH + (rows - 1) * gap;
  const x0 = area.x + Math.floor((area.w - gridW) / 2);
  const y0 = area.y + Math.floor((area.h - gridH) / 2);
  const n = Math.max(0, Math.floor(finite(count, 0)));
  const cells: Rect[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    // A last row that is not full is centred.
    const inRow = row === rows - 1 ? n - row * cols : cols;
    const rowW = inRow * cellW + (inRow - 1) * gap;
    const rowX = x0 + Math.floor((gridW - rowW) / 2);
    cells.push({ x: rowX + col * (cellW + gap), y: y0 + row * (cellH + gap), w: cellW, h: cellH });
  }
  return { logo, title, cells, cols, rows, titleScale, nameScale };
}

export interface ControlChoicePlan {
  /** The title band ("How do you want to play?"). */
  readonly title: Rect;
  /** One big button per way to play, side by side. */
  readonly buttons: readonly Rect[];
  /** Font scale of the title (`tvTitleScale`). */
  readonly titleScale: number;
  /** Font scale of the short hint under each button's name (the base scale: at least MENU_NAME_MIN_CSS CSS px). */
  readonly hintScale: number;
}

/**
 * "How do you want to play?" on the TV picture `tv` with `count` (2 or 3) buttons.
 * The title band holds `titleText` (one line, or two where it wraps) at the title scale.
 */
export function planControlChoice(tv: Rect, count: number, cssPerArt: number, titleText = ''): ControlChoicePlan {
  const g = CHOICE_GAP;
  const titleScale = tvTitleScale(cssPerArt);
  const titleW = Math.max(0, tv.w - 2 * TV_MENU_MARGIN);
  const titleLines = Math.max(1, Math.min(2, wrapText(titleText, titleW, titleScale, TYPE_SCALE.title.cut).length));
  const titleH = (titleLines - 1) * TYPE_SCALE.title.line * titleScale + CELL_H * titleScale;
  const title: Rect = { x: tv.x + TV_MENU_MARGIN, y: tv.y + 6, w: titleW, h: titleH };
  const n = Math.max(0, Math.min(4, Math.floor(finite(count, 0))));
  const top = title.y + title.h + 4;
  const bottom = tv.y + tv.h - g;
  const h = Math.max(1, bottom - top);
  const w = n === 0 ? 0 : Math.max(1, Math.floor((tv.w - (n + 1) * g) / n));
  const used = n * w + (n - 1) * g;
  const x0 = tv.x + Math.floor((tv.w - used) / 2);
  const buttons: Rect[] = [];
  for (let i = 0; i < n; i++) buttons.push({ x: x0 + i * (w + g), y: top, w, h });
  return { title, buttons, titleScale, hintScale: baseFontScale(cssPerArt) };
}

/** Font scale of the tutorial banner's sentence: the base scale, more where it needs it for BANNER_TEXT_MIN_CSS CSS px. */
export function bannerFontScale(cssPerArt: number): number {
  const c = finite(cssPerArt, 1) > 0 ? cssPerArt : 1;
  return Math.max(baseFontScale(c), Math.ceil(BANNER_TEXT_MIN_CSS / (EM * c)));
}

/** Art px between the banner's edge and its icon and text (small: the banner covers as little of the game as it can). */
export const BANNER_PAD = 4;
/** Art px between the banner and the TV edge. */
export const BANNER_MARGIN = 4;

/**
 * The tutorial banner for content `contentH` art px tall (the taller of the icon and the
 * text): full width less a margin, at most half the TV tall, over the bottom of the TV (its
 * bottom `BANNER_MARGIN` above the TV's bottom edge) or, for a game whose action is near the
 * bottom (`at` top), over the top.
 */
export function bannerRect(tv: Rect, contentH: number, at: 'top' | 'bottom' = 'bottom'): Rect {
  const h = Math.max(1, Math.min(Math.floor(tv.h / 2), Math.ceil(finite(contentH, 0)) + 2 * BANNER_PAD));
  const y = at === 'top' ? tv.y + BANNER_MARGIN : tv.y + tv.h - BANNER_MARGIN - h;
  return { x: tv.x + BANNER_MARGIN, y, w: Math.max(1, tv.w - 2 * BANNER_MARGIN), h };
}

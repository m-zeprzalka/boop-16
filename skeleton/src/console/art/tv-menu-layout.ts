/**
 * Where the TV's menus go on the 320 x 240 TV picture: the games menu on the
 * Home screen ("Choose a game", a grid of big labelled cartridges), the ways to
 * play ("How do you want to play?", two or three big buttons) and the tutorial
 * banner over the bottom of a game. Pure: no Phaser, no DOM. Every rect is in
 * whole art px and lies inside the TV.
 *
 * Text sizes are given in art px for the layout's CSS px per art px, so a game's
 * name is at least 16 CSS px and the banner's sentence at least 20 CSS px on
 * every screen.
 */
import type { Rect } from './layout';

/** Art px between the TV edge and the menu (clear of the CRT's corner staircase). */
export const TV_MENU_MARGIN = 4;
/** Art px between two cells of the games menu. */
export const TV_MENU_GAP = 4;
/** The small console logo above the title (kiro8 at glyph scale 1 with its outline and extrude). */
export const TV_MENU_LOGO_H = 12;
/** The title band of the games menu: kiro8 at glyph scale 2 (20 art px) plus 2. */
export const TV_MENU_TITLE_H = 22;
/** The largest cell of the games menu (with one to three games the cells do not grow huge). */
export const TV_MENU_CELL_MAX_W = 150;
export const TV_MENU_CELL_MAX_H = 120;
/** A game's name on the menu: at least this many CSS px tall (aim 18). */
export const MENU_NAME_MIN_CSS = 16;
const MENU_NAME_AIM_CSS = 18;
/** The tutorial banner's sentence: at least this many CSS px tall. */
export const BANNER_TEXT_MIN_CSS = 20;
/** The smallest interactive rect, in CSS px. */
export const MENU_TARGET_MIN_CSS = 44;

/** The title band of "How do you want to play?": two lines of kiro8 at glyph scale 2. */
export const CHOICE_TITLE_H = 44;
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

export interface TvMenuPlan {
  /** The small console logo's band at the top. */
  readonly logo: Rect;
  /** The title band ("Choose a game"). */
  readonly title: Rect;
  /** One cell per game, row by row; each is a button. */
  readonly cells: readonly Rect[];
  readonly cols: number;
  readonly rows: number;
  /** The games' names in the body font, art px (at least MENU_NAME_MIN_CSS CSS px). */
  readonly nameFontArt: number;
}

/** The games menu on the TV picture `tv` for `count` games at `cssPerArt` CSS px per art px. */
export function planTvMenu(tv: Rect, count: number, cssPerArt: number): TvMenuPlan {
  const m = TV_MENU_MARGIN;
  const logo: Rect = { x: tv.x + m, y: tv.y + 3, w: Math.max(0, tv.w - 2 * m), h: TV_MENU_LOGO_H };
  const title: Rect = { x: tv.x + m, y: logo.y + logo.h + 1, w: Math.max(0, tv.w - 2 * m), h: TV_MENU_TITLE_H };
  const { cols, rows } = menuGrid(count);
  const nameFontArt = artPxFor(MENU_NAME_AIM_CSS, cssPerArt);
  if (cols === 0) return { logo, title, cells: [], cols, rows, nameFontArt };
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
  return { logo, title, cells, cols, rows, nameFontArt };
}

export interface ControlChoicePlan {
  /** The title band ("How do you want to play?"). */
  readonly title: Rect;
  /** One big button per way to play, side by side. */
  readonly buttons: readonly Rect[];
  /** The short hint under each button's name, body font, art px (at least MENU_NAME_MIN_CSS CSS px). */
  readonly hintFontArt: number;
}

/** "How do you want to play?" on the TV picture `tv` with `count` (2 or 3) buttons. */
export function planControlChoice(tv: Rect, count: number, cssPerArt: number): ControlChoicePlan {
  const g = CHOICE_GAP;
  const title: Rect = { x: tv.x + TV_MENU_MARGIN, y: tv.y + 6, w: Math.max(0, tv.w - 2 * TV_MENU_MARGIN), h: CHOICE_TITLE_H };
  const n = Math.max(0, Math.min(4, Math.floor(finite(count, 0))));
  const top = title.y + title.h + 4;
  const bottom = tv.y + tv.h - g;
  const h = Math.max(1, bottom - top);
  const w = n === 0 ? 0 : Math.max(1, Math.floor((tv.w - (n + 1) * g) / n));
  const used = n * w + (n - 1) * g;
  const x0 = tv.x + Math.floor((tv.w - used) / 2);
  const buttons: Rect[] = [];
  for (let i = 0; i < n; i++) buttons.push({ x: x0 + i * (w + g), y: top, w, h });
  return { title, buttons, hintFontArt: artPxFor(MENU_NAME_AIM_CSS, cssPerArt) };
}

/** Art px of the tutorial banner's sentence: at least BANNER_TEXT_MIN_CSS CSS px. */
export function bannerFontArt(cssPerArt: number): number {
  return artPxFor(BANNER_TEXT_MIN_CSS, cssPerArt);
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

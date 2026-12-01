/**
 * Where the sticker album goes on the 320 x 240 TV picture: its title at the
 * top, a paper page with a grid of places (a sticker and its name in each),
 * and a row of buttons at the bottom (the previous page, the page number, the
 * next page, Close). Pure: no Phaser, no DOM. Every rect is in whole art px and
 * lies inside the TV.
 *
 * The stickers are shown at 2x (44 art px) where the page has room for at
 * least four places, else at 1x. The names are set in the heading role at the
 * base scale F where the widest name of the language fits its place, else in
 * the caption role; a place is never narrower than its widest name. As many
 * places fit on a page as the TV allows (two rows of six at 1280 x 720, two
 * rows of three on a phone); the album then has as many pages as it needs.
 * Every button is at least 44 CSS px on both sides.
 */
import { CELL_H, measureText } from './font';
import { EJECT_LABEL_PAD_X, type Rect } from './layout';
import { STICKER_SIZE } from '../../art/stickers';
import { TYPE_SCALE, baseFontScale, type TypeRole } from './typography';
import { MENU_TARGET_MIN_CSS, TV_MENU_MARGIN, artPxFor, tvTitleScale } from './tv-menu-layout';

/** Art px between two places, and between the page's paper and its places. */
export const ALBUM_GAP = 4;
/** The paper's frame (outline, paper and inner rule) round the places, art px. */
export const ALBUM_PAGE_PAD = 5;
/** Art px between a sticker and its name. */
export const ALBUM_NAME_GAP = 2;
/** The bottom row's buttons are at least this tall (art px), and 44 CSS px. */
export const ALBUM_BUTTON_MIN_H = 26;

export interface AlbumPlan {
  /** The title band ("Sticker album"). */
  readonly title: Rect;
  readonly titleScale: number;
  /** The paper page. */
  readonly page: Rect;
  /** One place per sticker on a page, row by row. */
  readonly cells: readonly Rect[];
  readonly cols: number;
  readonly rows: number;
  /** Places on one page. */
  readonly perPage: number;
  /** The scale the stickers are drawn at (2, or 1 on a very small TV). */
  readonly stickerScale: number;
  /** The names' role and font scale; `nameH` is the band each name gets under its sticker. */
  readonly nameRole: TypeRole;
  readonly nameScale: number;
  readonly nameH: number;
  /** The bottom row: the previous and next page buttons, the page number between them, Close. */
  readonly previous: Rect;
  readonly next: Rect;
  readonly pageLabel: Rect;
  readonly close: Rect;
}

/** The widest of `names` in a role at a font scale, art px. */
function widest(names: readonly string[], role: TypeRole, scale: number): number {
  return Math.max(0, ...names.map((name) => measureText(name, TYPE_SCALE[role].cut) * scale));
}

/**
 * The album on the TV picture `tv` at `cssPerArt` CSS px per art px, for the animals'
 * `names` in the console language and the Close button's `closeLabel`.
 */
export function planAlbum(tv: Rect, cssPerArt: number, names: readonly string[], closeLabel: string): AlbumPlan {
  const m = TV_MENU_MARGIN;
  const F = baseFontScale(cssPerArt);
  const titleScale = tvTitleScale(cssPerArt);
  const title: Rect = { x: tv.x + m, y: tv.y + m, w: tv.w - 2 * m, h: CELL_H * titleScale };

  // The bottom row: buttons at least 44 CSS px, and tall enough for a heading with room round it.
  const target = artPxFor(MENU_TARGET_MIN_CSS, cssPerArt);
  const buttonH = Math.max(ALBUM_BUTTON_MIN_H, target, CELL_H * F + 8);
  const rowY = tv.y + tv.h - m - buttonH;
  const arrowW = Math.max(target, buttonH);
  // Its caption in the heading role with a key's padding on each side (`EJECT_LABEL_PAD_X`).
  const closeW = Math.max(target, measureText(closeLabel, TYPE_SCALE.heading.cut) * F + 2 * EJECT_LABEL_PAD_X);
  const previous: Rect = { x: tv.x + m, y: rowY, w: arrowW, h: buttonH };
  const pageLabelW = Math.max(measureText('00 / 00', TYPE_SCALE.heading.cut) * F, 24);
  const pageLabel: Rect = { x: previous.x + previous.w + ALBUM_GAP, y: rowY, w: pageLabelW, h: buttonH };
  const next: Rect = { x: pageLabel.x + pageLabel.w + ALBUM_GAP, y: rowY, w: arrowW, h: buttonH };
  const close: Rect = { x: tv.x + tv.w - m - closeW, y: rowY, w: closeW, h: buttonH };

  const pageTop = title.y + title.h + ALBUM_GAP;
  const page: Rect = { x: tv.x + m, y: pageTop, w: tv.w - 2 * m, h: Math.max(0, rowY - ALBUM_GAP - pageTop) };
  const inner: Rect = {
    x: page.x + ALBUM_PAGE_PAD,
    y: page.y + ALBUM_PAGE_PAD,
    w: Math.max(0, page.w - 2 * ALBUM_PAGE_PAD),
    h: Math.max(0, page.h - 2 * ALBUM_PAGE_PAD),
  };

  // The names: bold where the widest fits a place as wide as a sticker or more; else regular.
  const fit = (stickerScale: number, role: TypeRole) => {
    const nameH = CELL_H * F;
    const cellH = STICKER_SIZE * stickerScale + ALBUM_NAME_GAP + nameH;
    const cellW = Math.max(STICKER_SIZE * stickerScale, widest(names, role, F));
    const cols = Math.max(0, Math.floor((inner.w + ALBUM_GAP) / (cellW + ALBUM_GAP)));
    const rows = Math.max(0, Math.floor((inner.h + ALBUM_GAP) / (cellH + ALBUM_GAP)));
    return { stickerScale, role, nameH, cellH, cellW, cols, rows, perPage: Math.min(names.length, cols * rows) };
  };
  // Big stickers where four or more fit a page; bold names unless that costs a place.
  const pick = (scale: number): ReturnType<typeof fit> => {
    const bold = fit(scale, 'heading');
    const regular = fit(scale, 'caption');
    return bold.perPage >= regular.perPage ? bold : regular;
  };
  const big = pick(2);
  const chosen = big.perPage >= 4 ? big : pick(1);
  const cols = Math.max(1, chosen.cols);
  const rows = Math.max(1, Math.ceil(Math.max(1, chosen.perPage) / cols));
  // Spread the places over the page: as wide as the page allows, centred both ways.
  const cellW = Math.max(chosen.cellW, Math.floor((inner.w - (cols - 1) * ALBUM_GAP) / cols));
  const cellH = chosen.cellH;
  const gridW = cols * cellW + (cols - 1) * ALBUM_GAP;
  const gridH = rows * cellH + (rows - 1) * ALBUM_GAP;
  const x0 = inner.x + Math.floor((inner.w - gridW) / 2);
  const y0 = inner.y + Math.max(0, Math.floor((inner.h - gridH) / 2));
  const cells: Rect[] = [];
  for (let i = 0; i < Math.max(1, chosen.perPage); i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    cells.push({ x: x0 + col * (cellW + ALBUM_GAP), y: y0 + row * (cellH + ALBUM_GAP), w: cellW, h: cellH });
  }
  return {
    title,
    titleScale,
    page,
    cells,
    cols,
    rows,
    perPage: cells.length,
    stickerScale: chosen.stickerScale,
    nameRole: chosen.role,
    nameScale: F,
    nameH: chosen.nameH,
    previous,
    next,
    pageLabel,
    close,
  };
}

/**
 * Layout engine for the "Moonlit playroom" console.
 *
 * `computeLayout(viewport)` is the single source of every rectangle, the art
 * grid size, the integer prescale, the display scale and filtering mode, the
 * glyph scale and the canvas CSS size. It is pure: no Phaser, no DOM, so it is
 * unit- and property-testable like the other art-token modules. It never
 * throws and never divides by zero; a degenerate (non-positive or non-finite)
 * viewport returns a usable landscape layout with prescale >= 1.
 *
 * ## One grid
 * The TV screen is always exactly 320 x 240 art px (a game pixel and a console
 * pixel are the same size). The art grid flexes per orientation so the console
 * fills the window: the short side sits at its minimum and the long side
 * stretches to the viewport aspect. The canvas is rendered at an integer Phaser
 * prescale and displayed at the fitted size, nearest-neighbour when the fit is
 * at most 3% above an integer (snapped down, so the canvas never exceeds the
 * window; the long side is then re-chosen for that integer), otherwise a
 * sharp-bilinear down-sample, so every art pixel is equal in size on screen.
 *
 * ## Targets and text
 * Interactive rects meet the CSS-px minimums (44 CSS everywhere; at a
 * 1280x720-class window the cartridge slots and EJECT are >= 96 CSS and the
 * hatch >= 48 CSS). Because a drawn cartridge spine is only 12x28 art px, the
 * interactive cartridge rect returned by `cartridgeSlots` is the whole shelf
 * cell around the spine (not the spine art), so it satisfies the 96-CSS target
 * rule while the scene draws the compact spine centred inside it.
 *
 * _Requirements: 3.5, 5.1-5.8, 6.1-6.3, 14.3, 14.4, 15.5_
 */

/** Orientation of the art grid. */
export type Orientation = 'landscape' | 'portrait';

/** A rectangle in art pixels (integers). */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Display-size filtering: crisp nearest-neighbour or sharp-bilinear down-sample. */
export type Filtering = 'nearest' | 'linear';

/** Input viewport: CSS size and device pixel ratio. */
export interface Viewport {
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly dpr: number;
}

/** The named regions of the console, all in art px. */
export type RegionId =
  | 'art'
  | 'wall'
  | 'window'
  | 'tvCabinet'
  | 'tvScreen'
  | 'consoleBody'
  | 'slot'
  | 'led'
  | 'eject'
  | 'hatch'
  | 'bigScreen'
  | 'bookcase'
  | 'caption'
  | 'notice';

/** How many wrapped lines each text region may hold. */
export interface TextLineBudget {
  /** Highlighted-title caption plate. */
  readonly caption: number;
  /** TV completion / insert dialog box. */
  readonly dialog: number;
  /** One summary row: its label and its value each wrap within this many lines. */
  readonly summaryRow: number;
}

/**
 * Line budgets for the wrapped text regions (Property 12). On the caption
 * plate the title and the therapy goal each wrap within two lines (the plate
 * is tall enough for both at once), the TV dialog holds four, and each summary
 * row two: at glyph scale 2 (every phone) a 304-art-px row holds 19 cells, so
 * the Polish label "Najdłuższe przytrzymanie" (24 cells) needs a second line.
 */
export const TEXT_LINE_BUDGET: TextLineBudget = Object.freeze({
  caption: 2,
  dialog: 4,
  summaryRow: 2,
});

/** Caption plate: art px from the plate edge to the text at the left and right. */
export const CAPTION_PAD_X = 4;
/** Caption plate: art px from the plate edge to the text at the top and bottom. */
export const CAPTION_PAD_Y = 3;
/** Caption plate: art px between the title and the therapy goal. */
export const CAPTION_GAP = 2;

/** Cells in the longest EJECT key caption (EN "Eject", PL "Wysuń"); the key is wide enough for it at the glyph scale. */
export const EJECT_LABEL_CELLS = 5;
/** EJECT key: art px of key beside the caption on the left and on the right. */
export const EJECT_LABEL_PAD_X = 4;
/** EJECT key: art px of key above and below the caption together (outline, gold lip and the 3-px shadow lip). */
export const EJECT_LABEL_PAD_Y = 8;

/** The computed layout. Every rect is in art px. */
export interface Layout {
  readonly orientation: Orientation;
  /**
   * The big-screen ("theatre") layout: only the TV, as large as the window
   * allows, and a slim column (landscape) or row (portrait) with the big
   * screen, EJECT and hatch buttons. The shelf, caption, window and slot are
   * empty rects (w = h = 0) and are not drawn.
   */
  readonly theatre: boolean;
  /** Flexible: landscape 640..800, portrait 360..400. */
  readonly artWidth: number;
  /** Flexible: landscape 320..400, portrait 640..800. */
  readonly artHeight: number;
  /** Integer Phaser zoom (device px per art px), always >= 1. */
  readonly prescale: number;
  /** Real device-px-per-art-px actually shown (= prescale when 'nearest'). */
  readonly displayScale: number;
  /** 'nearest' only when the real fit scale is at most 3% above an integer >= 1 (snaps down). */
  readonly filtering: Filtering;
  /** Displayed CSS size / art size; converts art px to CSS px for the DOM overlay. */
  readonly cssPerArt: number;
  /** Smallest integer F with GLYPH_H(10) * F * cssPerArt >= 16. */
  readonly glyphScale: number;
  readonly canvasCssWidth: number;
  readonly canvasCssHeight: number;
  /** Every drawing region, in art px. */
  readonly regions: Readonly<Record<RegionId, Rect>>;
  /** Text area of the TV completion / insert dialog box, inside `tvScreen`; its frame is drawn 4 art px outside it. */
  readonly dialog: Rect;
  /** The two completion choice buttons (0 = play again, 1 = EJECT), stacked full width below the dialog. */
  readonly choiceButtons: readonly [Rect, Rect];
  /** The single "back to shelf" button on the Summary, the full-width bottom band of the TV. */
  readonly summaryButton: Rect;
  /** A representative summary row rect; the scene stacks three of these. */
  readonly summaryRow: Rect;
  /** Line budgets for the wrapped text regions. */
  readonly textLineBudget: TextLineBudget;
  /** Up to 12 cartridge spine cells on the bookcase (6 per shelf). Prefix-stable. */
  cartridgeSlots(count: number): readonly Rect[];
}

// ---------------------------------------------------------------------------
// Constants

/** The TV screen (and game) is always this size, at every art size (Req 5.3). */
const TV_SCREEN_W = 320;
const TV_SCREEN_H = 240;

/** Pixel-font cell height in art px (mirrors font.ts GLYPH_H; not imported to stay dependency-free). */
const GLYPH_H = 10;
const GLYPH_W = 8;

/** Orientation art-size ranges (Req 5.2). */
const LANDSCAPE_W_MIN = 640;
const LANDSCAPE_W_MAX = 800;
const LANDSCAPE_H = 320; // short side, always at its minimum
const PORTRAIT_W = 360; // short side, always at its minimum
const PORTRAIT_H_MIN = 640;
const PORTRAIT_H_MAX = 800;

/** Near-integer snap window for nearest-neighbour, above floor(fit) only (Req 5.5). */
const SNAP_TOLERANCE = 0.03;

/** CSS-px target minimums (Req 14.3, 14.4). */
const MIN_TARGET_CSS = 44;
const HATCH_CSS = 48;
const BIG_TARGET_CSS = 96;
/** Largest landscape cell the 96-CSS rule may ask for (see buildLandscape). */
const BIG_CELL_MAX = 50;

/** Columns per bookcase shelf (Req 6.2). */
const SHELF_COLUMNS = 6;
const MAX_SLOTS = 12;

/** Wood border of the TV cabinet around the screen on the top, left and bottom. */
const TV_BORDER = 6;
/**
 * Extra width of the cabinet's right side, the control panel with the knobs and
 * the speaker grille. It takes only space the layout has left over, so the
 * bookcase cells keep their target size; the right side is TV_BORDER plus this.
 */
const TV_PANEL_EXTRA_MAX = 14;
/** Wall band above the cabinet that holds the rabbit-ear antennas. */
const ANTENNA_H = 14;

// ---------------------------------------------------------------------------
// Helpers

function isFinitePositive(n: number): boolean {
  return Number.isFinite(n) && n > 0;
}

function clamp(value: number, lo: number, hi: number): number {
  if (value < lo) return lo;
  if (value > hi) return hi;
  return value;
}

/** Integer rect with -0 normalised to 0. */
function rect(x: number, y: number, w: number, h: number): Rect {
  return {
    x: Math.round(x) + 0,
    y: Math.round(y) + 0,
    w: Math.max(0, Math.round(w)) + 0,
    h: Math.max(0, Math.round(h)) + 0,
  };
}

// ---------------------------------------------------------------------------
// Scaling

interface Scaling {
  readonly artWidth: number;
  readonly artHeight: number;
  readonly orientation: Orientation;
  readonly prescale: number;
  readonly displayScale: number;
  readonly filtering: Filtering;
  readonly cssPerArt: number;
  readonly glyphScale: number;
  readonly canvasCssWidth: number;
  readonly canvasCssHeight: number;
}

function computeScaling(viewport: Viewport): Scaling {
  const degenerate =
    !isFinitePositive(viewport.cssWidth) || !isFinitePositive(viewport.cssHeight);

  // Req 5.8: a non-positive or non-finite viewport falls back to a usable
  // landscape window. Also sanitise the dpr.
  const cssWidth = degenerate ? 1280 : viewport.cssWidth;
  const cssHeight = degenerate ? 720 : viewport.cssHeight;
  const dpr = isFinitePositive(viewport.dpr) ? clamp(viewport.dpr, 1, 16) : 1;

  const orientation: Orientation =
    degenerate || cssWidth >= cssHeight ? 'landscape' : 'portrait';

  // Flexible art grid: short side at its minimum, long side matched to the
  // viewport aspect and clamped to range (Req 5.2).
  let artWidth: number;
  let artHeight: number;
  if (orientation === 'landscape') {
    artHeight = LANDSCAPE_H;
    const aspect = cssHeight > 0 ? cssWidth / cssHeight : 2;
    artWidth = clamp(Math.round(artHeight * aspect), LANDSCAPE_W_MIN, LANDSCAPE_W_MAX);
  } else {
    artWidth = PORTRAIT_W;
    const aspect = cssWidth > 0 ? cssHeight / cssWidth : 2;
    artHeight = clamp(Math.round(artWidth * aspect), PORTRAIT_H_MIN, PORTRAIT_H_MAX);
  }

  // Floor, not round: the device size must never exceed the real viewport, or
  // the displayed canvas could overflow the window by a fraction of a pixel.
  const deviceW = Math.max(1, Math.floor(cssWidth * dpr));
  const deviceH = Math.max(1, Math.floor(cssHeight * dpr));
  const fitRaw = Math.min(deviceW / artWidth, deviceH / artHeight);
  const fitScale = isFinitePositive(fitRaw) ? fitRaw : 1;

  // Near-integer snap, DOWN only: nearest-neighbour at floor(fit) when the fit
  // is at most 3% above it (at most 3% letterbox). Snapping up would make the
  // canvas larger than the window. Otherwise render at the ceil prescale and
  // display at exactly the fit with linear filtering.
  const floorScale = Math.floor(fitScale);
  const snapped = floorScale >= 1 && fitScale / floorScale <= 1 + SNAP_TOLERANCE;

  let prescale: number;
  let displayScale: number;
  let filtering: Filtering;
  if (snapped) {
    prescale = floorScale;
    displayScale = floorScale;
    filtering = 'nearest';
    // Re-choose the long side for the integer scale so the letterbox stays in
    // the short side only (<= 3%). floor() keeps art * scale <= device px, and
    // the result is >= the aspect-matched size, so the fit stays in the window.
    if (orientation === 'landscape') {
      artWidth = clamp(Math.floor(deviceW / floorScale), LANDSCAPE_W_MIN, LANDSCAPE_W_MAX);
    } else {
      artHeight = clamp(Math.floor(deviceH / floorScale), PORTRAIT_H_MIN, PORTRAIT_H_MAX);
    }
  } else {
    prescale = Math.max(1, Math.ceil(fitScale));
    displayScale = fitScale;
    filtering = 'linear';
  }
  prescale = Math.max(1, prescale);

  const cssPerArt = displayScale / dpr;
  const safeCssPerArt = isFinitePositive(cssPerArt) ? cssPerArt : 1;

  // Req 3.5 / 14.4: smallest integer F with GLYPH_H * F * cssPerArt >= 16.
  const glyphScale = clamp(Math.ceil(16 / (GLYPH_H * safeCssPerArt)), 1, 8);

  // Never larger than the window: the min() only removes float rounding (a few
  // ulps), so every art pixel keeps the same size.
  const canvasCssWidth = Math.min(artWidth * safeCssPerArt, cssWidth);
  const canvasCssHeight = Math.min(artHeight * safeCssPerArt, cssHeight);

  return {
    artWidth,
    artHeight,
    orientation,
    prescale,
    displayScale,
    filtering,
    cssPerArt: safeCssPerArt,
    glyphScale,
    canvasCssWidth,
    canvasCssHeight,
  };
}

// ---------------------------------------------------------------------------
// Regions

interface Bookcase {
  readonly origin: Rect;
  readonly cellW: number;
  readonly cellH: number;
  readonly colGap: number;
  readonly rowGap: number;
  readonly plank: number;
}

interface Built {
  readonly regions: Record<RegionId, Rect>;
  readonly dialog: Rect;
  readonly choiceButtons: [Rect, Rect];
  readonly summaryButton: Rect;
  readonly summaryRow: Rect;
  readonly bookcase: Bookcase;
}

/** Minimum art px for a given CSS target at this cssPerArt. */
function minArt(css: number, cssPerArt: number): number {
  return Math.max(1, Math.ceil(css / cssPerArt));
}

/** The slot mouth never gets narrower than this (a cartridge card is at most 36 art px wide). */
const SLOT_MOUTH_MIN = 56;

/**
 * EJECT key width and slot mouth width on the console strip. The key widens
 * from its square side until its caption fits at the glyph scale (>= 16 CSS);
 * the slot mouth gives up the same width, so the LED, the brand plate and the
 * hatch keep their places and nothing new can overlap.
 */
function ejectAndSlot(side: number, slotBase: number, glyphScale: number): { ejectW: number; slotW: number } {
  const wanted = EJECT_LABEL_CELLS * GLYPH_W * glyphScale + 2 * EJECT_LABEL_PAD_X;
  const ejectW = clamp(wanted, side, side + Math.max(0, slotBase - SLOT_MOUTH_MIN));
  return { ejectW, slotW: slotBase - (ejectW - side) };
}

/** Height of a caption plate holding `lines` text lines (title and goal together) at this glyph scale. */
function captionHeight(lines: number, glyphScale: number): number {
  return 2 * CAPTION_PAD_Y + CAPTION_GAP + lines * GLYPH_H * glyphScale;
}

/** The caption holds the title and the goal at their full line budgets: 2 x TEXT_LINE_BUDGET.caption lines. */
const CAPTION_FULL_LINES = 2 * TEXT_LINE_BUDGET.caption;
/** When space is short (small portrait phones, tiny windows) it still holds one title and one goal line. */
const CAPTION_MIN_LINES = 2;
/** Portrait: the smallest window band in which the room art still draws the moon (a window >= 54 art px tall). */
const PORTRAIT_MOON_WINDOW_BAND = 62;

/** Art px between the TV edge and a dialog frame or button (clear of the CRT corner staircase). */
const TV_MARGIN = 4;
/** Art px from a dialog frame's outer edge to its text (3-px nine-slice border plus 1 px). */
const DIALOG_INSET = 4;
/** Art px between the dialog frame and the button bands, and between two bands. */
const BAND_GAP = 3;

/**
 * The dialog/choice/summary rects that live inside the 320x240 TV screen.
 *
 * Top to bottom: the dialog text box, then three full-width button bands:
 * "play again", "EJECT" and the summary "back to shelf" button. The bands
 * never overlap (Property 3), and full width lets every caption ("Graj jeszcze
 * raz" is 16 cells) sit on one line at glyph scale 2. The completion screen
 * uses the bottom band for its value strip; the summary screen draws its
 * dialog over the two choice bands, so its one button is wide and at the bottom.
 */
function buildTvRects(
  tv: Rect,
  cssPerArt: number,
  glyphScale: number,
): { dialog: Rect; choiceButtons: [Rect, Rect]; summaryButton: Rect; summaryRow: Rect } {
  const lineH = GLYPH_H * glyphScale;
  // Text area of the dialog, inside its frame: 304 art px wide.
  const pad = TV_MARGIN + DIALOG_INSET;
  // Fixed vertical cost besides the dialog text and the three bands: the top
  // margin and frame, the frame below the text, three band gaps, the bottom margin.
  const fixed = pad + DIALOG_INSET + 3 * BAND_GAP + TV_MARGIN;
  // Each band holds one caption line plus padding and is >= 44 CSS; capped so
  // the dialog above still holds its full line budget at this glyph scale.
  const wanted = Math.max(28, lineH + 14, minArt(MIN_TARGET_CSS, cssPerArt));
  const cap = Math.floor((tv.h - fixed - TEXT_LINE_BUDGET.dialog * lineH) / 3);
  const btnH = clamp(wanted, 1, Math.max(1, cap));

  const dialogH = Math.max(0, tv.h - fixed - 3 * btnH);
  const dialog = rect(tv.x + pad, tv.y + pad, tv.w - 2 * pad, dialogH);

  const bandX = tv.x + TV_MARGIN;
  const bandW = tv.w - 2 * TV_MARGIN;
  const firstY = dialog.y + dialog.h + DIALOG_INSET + BAND_GAP;
  const left = rect(bandX, firstY, bandW, btnH);
  const right = rect(bandX, firstY + btnH + BAND_GAP, bandW, btnH);
  const summaryButton = rect(bandX, firstY + 2 * (btnH + BAND_GAP), bandW, btnH);
  // Tall enough for the row's line budget at this glyph scale.
  const summaryRow = rect(
    tv.x + pad,
    tv.y + pad,
    tv.w - 2 * pad,
    TEXT_LINE_BUDGET.summaryRow * GLYPH_H * glyphScale,
  );

  return { dialog, choiceButtons: [left, right], summaryButton, summaryRow };
}

function buildLandscape(scaling: Scaling): Built {
  const { artWidth, artHeight, cssPerArt, glyphScale } = scaling;

  const art = rect(0, 0, artWidth, artHeight);

  // TV cabinet holds the 320x240 screen with a 6-px wood border, plus a wider
  // right side (control panel) when the width allows it.
  const border = TV_BORDER;
  const minCabW = TV_SCREEN_W + 2 * border; // 332
  const colGap = 8;

  // Bookcase cell: 48 art px gives 96 CSS at a 1280x720 window (cssPerArt 2);
  // grows for 44 CSS where cssPerArt is small, clamped so it still fits. It
  // also grows by up to 2 art px to keep 96 CSS when the fit is a little under
  // 2 (1280x630 shows 1.97 CSS per art px); the cap keeps the caption on the
  // canvas at small scales.
  const bigCell = Math.min(minArt(BIG_TARGET_CSS, cssPerArt), BIG_CELL_MAX);
  const rawCell = Math.max(48, minArt(MIN_TARGET_CSS, cssPerArt), bigCell);
  // Cell budget as if the gap were 12 px, so the cells never grow past what the
  // caption below them leaves room for (Property 2 at large glyph scales).
  const maxBookW = artWidth - minCabW - 12 - 4;
  const cellW = clamp(Math.floor(maxBookW / SHELF_COLUMNS), 40, rawCell);
  const cellH = cellW;
  const bookW = cellW * SHELF_COLUMNS;

  // Left-over width (2-px margins kept) widens the cabinet's right side.
  const panelExtra = clamp(artWidth - 4 - colGap - bookW - minCabW, 0, TV_PANEL_EXTRA_MAX);
  const cabW = minCabW + panelExtra;

  const contentW = cabW + colGap + bookW;
  const marginX = Math.max(2, Math.floor((artWidth - contentW) / 2));
  const leftX = marginX;
  const rightX = leftX + cabW + colGap;

  // Vertical structure is fixed (landscape height is always 320): the antenna
  // band, the cabinet, then the console strip the TV stands on.
  const cabTop = ANTENNA_H;
  const screenY = cabTop + border; // 20
  const tvCabinet = rect(leftX, cabTop, cabW, TV_SCREEN_H + 2 * border); // h 252
  const tvScreen = rect(leftX + border, screenY, TV_SCREEN_W, TV_SCREEN_H);

  const stripY = tvCabinet.y + tvCabinet.h; // 266
  const stripH = clamp(Math.max(52, minArt(BIG_TARGET_CSS, cssPerArt)), 52, artHeight - 2 - stripY);
  const consoleBody = rect(leftX, stripY, cabW, stripH);

  const ejectSide = clamp(
    Math.max(48, minArt(MIN_TARGET_CSS, cssPerArt), minArt(BIG_TARGET_CSS, cssPerArt)),
    48,
    stripH - 2,
  );
  const hatchSide = clamp(Math.max(24, minArt(HATCH_CSS, cssPerArt)), 24, stripH - 2);
  const { ejectW, slotW: slotMouthW } = ejectAndSlot(ejectSide, 100, glyphScale);
  const eject = rect(leftX + 6, stripY + (stripH - ejectSide) / 2, ejectW, ejectSide);
  const led = rect(eject.x + eject.w + 10, stripY + (stripH - 16) / 2, 16, 16);
  const slot = rect(led.x + led.w + 10, stripY + (stripH - 18) / 2, slotMouthW, 18);
  const hatch = rect(
    leftX + cabW - 6 - hatchSide,
    stripY + (stripH - hatchSide) / 2,
    hatchSide,
    hatchSide,
  );
  // The big screen button: the same size as the hatch, just left of it (both shrink only on
  // windows far smaller than any phone, so they never reach the EJECT key).
  const bigScreen = rect(hatch.x - 6 - hatchSide, hatch.y, hatchSide, hatchSide);

  // Right column: window + moon up top, bookcase in the middle, caption and
  // notice at the bottom. (The lamp and moon are decorative; the scene places
  // them in wall/floor space and they are not interactive regions.)
  const winW = Math.min(120, bookW);
  const window = rect(rightX + Math.floor((bookW - winW) / 2), 6, winW, 72);
  const bookcaseY = 84;
  const plank = 8;
  const bookcase = rect(rightX, bookcaseY, bookW, 2 * cellH + 3 * plank);
  // Title and goal at their full line budgets; clamped so the plate stays on the
  // canvas at the large glyph scales of windows smaller than any phone.
  const captionY = bookcase.y + bookcase.h + 6;
  const capH = clamp(
    captionHeight(CAPTION_FULL_LINES, glyphScale),
    captionHeight(CAPTION_MIN_LINES, glyphScale),
    artHeight - captionY,
  );
  const caption = rect(rightX, captionY, bookW, capH);
  const noticeY = Math.min(caption.y + caption.h + 6, artHeight - 18);
  const notice = rect(rightX, noticeY, bookW, 14);

  const wall = rect(0, 0, artWidth, artHeight);

  const regions: Record<RegionId, Rect> = {
    art,
    wall,
    window,
    tvCabinet,
    tvScreen,
    consoleBody,
    slot,
    led,
    eject,
    hatch,
    bigScreen,
    bookcase,
    caption,
    notice,
  };

  const tv = buildTvRects(tvScreen, cssPerArt, glyphScale);

  return {
    regions,
    dialog: tv.dialog,
    choiceButtons: tv.choiceButtons,
    summaryButton: tv.summaryButton,
    summaryRow: tv.summaryRow,
    bookcase: {
      origin: bookcase,
      cellW,
      cellH,
      colGap: 0,
      rowGap: plank,
      plank,
    },
  };
}

function buildPortrait(scaling: Scaling): Built {
  const { artWidth, artHeight, cssPerArt, glyphScale } = scaling;

  const art = rect(0, 0, artWidth, artHeight);
  const wall = rect(0, 0, artWidth, artHeight);

  const border = TV_BORDER;
  const minCabW = TV_SCREEN_W + 2 * border; // 332
  const cabW = minCabW + clamp(artWidth - 12 - minCabW, 0, TV_PANEL_EXTRA_MAX); // 346
  const cabX = Math.floor((artWidth - cabW) / 2); // 7

  // Band heights.
  const antennaH = ANTENNA_H;
  const cabH = TV_SCREEN_H + 2 * border; // 252
  const bookH = 120;
  const gap = 10;
  const topMin = 8;
  const stripWanted = clamp(Math.max(80, minArt(MIN_TARGET_CSS, cssPerArt) + 24), 80, 110);
  // The caption grows towards title and goal at their full line budgets, but
  // only into space the strip and a window that still shows the moon leave
  // free; it never drops below one title line and one goal line.
  const restH = antennaH + cabH + gap + gap + bookH + gap;
  const capH = Math.max(
    captionHeight(CAPTION_MIN_LINES, glyphScale),
    Math.min(
      captionHeight(CAPTION_FULL_LINES, glyphScale),
      artHeight - topMin - restH - stripWanted - PORTRAIT_MOON_WINDOW_BAND,
    ),
  );

  // On small screens the glyph scale makes the caption tall. Shrink the
  // decorative window band first, then the strip, so every region stays inside
  // the art canvas (Property 2). Layouts that already fit are unchanged.
  const fixedH = antennaH + cabH + gap + capH + gap + bookH + gap;
  const avail = artHeight - topMin - fixedH;
  const stripH = Math.min(stripWanted, avail);
  const windowBandH = clamp(avail - stripH, 0, 72);

  const contentH =
    windowBandH + antennaH + cabH + gap + capH + gap + bookH + gap + stripH;
  const topMargin = Math.max(8, Math.floor((artHeight - contentH) / 2));

  let y = topMargin;
  const window = rect(Math.floor((artWidth - 120) / 2), y + 4, 120, windowBandH - 8);
  y += windowBandH;

  const cabY = y + antennaH; // leave room for the antenna above the cabinet
  const tvCabinet = rect(cabX, cabY, cabW, cabH);
  const tvScreen = rect(cabX + border, cabY + border, TV_SCREEN_W, TV_SCREEN_H);
  y = cabY + cabH + gap;

  const caption = rect(cabX, y, cabW, capH);
  y += capH + gap;

  const bookX = 6;
  const bookW = artWidth - 2 * bookX; // 348
  const cellW = Math.floor(bookW / SHELF_COLUMNS); // 58
  const plank = 8;
  const cellH = clamp(Math.max(44, minArt(MIN_TARGET_CSS, cssPerArt)), 44, 48);
  const bookcase = rect(bookX, y, bookW, 2 * cellH + 3 * plank);
  y += bookcase.h + gap;

  const stripY = y;
  const consoleBody = rect(cabX, stripY, cabW, stripH);
  y += stripH;

  const ejectSide = clamp(Math.max(48, minArt(MIN_TARGET_CSS, cssPerArt)), 48, stripH - 8);
  const hatchSide = clamp(Math.max(44, minArt(MIN_TARGET_CSS, cssPerArt)), 44, stripH - 8);
  const { ejectW, slotW } = ejectAndSlot(ejectSide, 120, glyphScale);
  const eject = rect(cabX + 8, stripY + (stripH - ejectSide) / 2, ejectW, ejectSide);
  const led = rect(eject.x + eject.w + 12, stripY + (stripH - 16) / 2, 16, 16);
  const slot = rect(led.x + led.w + 12, stripY + (stripH - 18) / 2, slotW, 18);
  // The big screen key and the hatch share the room right of EJECT; on windows far smaller
  // than any phone they shrink so that they never reach it.
  const keySide = Math.max(1, Math.min(hatchSide, Math.floor((cabX + cabW - 8 - (eject.x + eject.w) - 16) / 2)));
  const hatch = rect(cabX + cabW - 8 - keySide, stripY + (stripH - keySide) / 2, keySide, keySide);
  const bigScreen = rect(hatch.x - 8 - keySide, hatch.y, keySide, keySide);

  const noticeY = Math.min(stripY + stripH + 6, artHeight - 18);
  const notice = rect(cabX, noticeY, cabW, 14);

  const regions: Record<RegionId, Rect> = {
    art,
    wall,
    window,
    tvCabinet,
    tvScreen,
    consoleBody,
    slot,
    led,
    eject,
    hatch,
    bigScreen,
    bookcase,
    caption,
    notice,
  };

  const tv = buildTvRects(tvScreen, cssPerArt, glyphScale);

  return {
    regions,
    dialog: tv.dialog,
    choiceButtons: tv.choiceButtons,
    summaryButton: tv.summaryButton,
    summaryRow: tv.summaryRow,
    bookcase: {
      origin: bookcase,
      cellW,
      cellH,
      colGap: 0,
      rowGap: plank,
      plank,
    },
  };
}

/**
 * The cartridge spine cell for slot index `i` on a fixed 6-per-shelf grid.
 * Depends only on `i`, so `cartridgeSlots(n)` is a prefix of
 * `cartridgeSlots(n + 1)` (prefix-stable: a new cartridge takes the next slot).
 */
function slotRect(bookcase: Bookcase, i: number): Rect {
  const col = i % SHELF_COLUMNS;
  const row = Math.floor(i / SHELF_COLUMNS);
  const x = bookcase.origin.x + col * bookcase.cellW;
  const y = bookcase.origin.y + bookcase.plank + row * (bookcase.cellH + bookcase.plank);
  return rect(x, y, bookcase.cellW, bookcase.cellH);
}

// ---------------------------------------------------------------------------
// Big screen ("theatre")

/** Art px around the TV and the control strip in the big-screen layout. */
const THEATRE_MARGIN = 4;
/** Frame of the control strip around its buttons, art px per side. */
const THEATRE_STRIP_PAD = 3;
/** Gap between two control buttons, art px. */
const THEATRE_GAP = 6;
/** Smallest side of a big-screen control button, art px. */
const THEATRE_BUTTON_MIN = 28;
/** CSS px the big-screen buttons aim for: above the 44 minimum, easy to hit on a phone. */
const THEATRE_BUTTON_CSS = 50;

/**
 * Scaling for a fixed art size (the big-screen layout does not stretch its long
 * side): the same near-integer snap and filtering rules as `computeScaling`.
 */
function fitArt(viewport: Viewport, artWidth: number, artHeight: number): Scaling {
  const degenerate = !isFinitePositive(viewport.cssWidth) || !isFinitePositive(viewport.cssHeight);
  const cssWidth = degenerate ? 1280 : viewport.cssWidth;
  const cssHeight = degenerate ? 720 : viewport.cssHeight;
  const dpr = isFinitePositive(viewport.dpr) ? clamp(viewport.dpr, 1, 16) : 1;
  const orientation: Orientation = degenerate || cssWidth >= cssHeight ? 'landscape' : 'portrait';

  const deviceW = Math.max(1, Math.floor(cssWidth * dpr));
  const deviceH = Math.max(1, Math.floor(cssHeight * dpr));
  const fitRaw = Math.min(deviceW / artWidth, deviceH / artHeight);
  const fitScale = isFinitePositive(fitRaw) ? fitRaw : 1;
  const floorScale = Math.floor(fitScale);
  const snapped = floorScale >= 1 && fitScale / floorScale <= 1 + SNAP_TOLERANCE;
  const prescale = Math.max(1, snapped ? floorScale : Math.ceil(fitScale));
  const displayScale = snapped ? floorScale : fitScale;
  const filtering: Filtering = snapped ? 'nearest' : 'linear';
  const rawCssPerArt = displayScale / dpr;
  const cssPerArt = isFinitePositive(rawCssPerArt) ? rawCssPerArt : 1;
  const glyphScale = clamp(Math.ceil(16 / (GLYPH_H * cssPerArt)), 1, 8);
  return {
    artWidth,
    artHeight,
    orientation,
    prescale,
    displayScale,
    filtering,
    cssPerArt,
    glyphScale,
    canvasCssWidth: Math.min(artWidth * cssPerArt, cssWidth),
    canvasCssHeight: Math.min(artHeight * cssPerArt, cssHeight),
  };
}

/** The empty rect of a region the big-screen layout does not show. */
const NONE: Rect = Object.freeze({ x: 0, y: 0, w: 0, h: 0 });

/**
 * The big-screen layout: the TV cabinet as large as the window allows, with a
 * slim control strip beside it (landscape, a column) or below it (portrait, a
 * row). The strip holds three buttons: big screen (back to the whole console),
 * EJECT and the therapist hatch. The button side follows the scale (>= 50 CSS
 * where it can), so the art size is found in a few rounds; it only grows.
 */
function buildTheatre(viewport: Viewport): { scaling: Scaling; built: Built } {
  const landscape =
    !isFinitePositive(viewport.cssWidth) ||
    !isFinitePositive(viewport.cssHeight) ||
    viewport.cssWidth >= viewport.cssHeight;
  const m = THEATRE_MARGIN;
  const pad = THEATRE_STRIP_PAD;
  const cabW = TV_SCREEN_W + 2 * TV_BORDER;
  const cabH = TV_SCREEN_H + 2 * TV_BORDER;
  // Three buttons and two gaps fit beside (landscape) or below (portrait) the cabinet.
  const sideMax = landscape
    ? Math.floor((cabH - 2 * pad - 2 * THEATRE_GAP) / 3)
    : Math.floor((cabW - 2 * pad - 2 * THEATRE_GAP) / 3);
  const artSize = (side: number): [number, number] =>
    landscape ? [m + cabW + m + side + 2 * pad + m, m + cabH + m] : [m + cabW + m, m + cabH + m + side + 2 * pad + m];

  let side = THEATRE_BUTTON_MIN;
  let scaling = fitArt(viewport, ...artSize(side));
  for (let round = 0; round < 4; round++) {
    const wanted = clamp(minArt(THEATRE_BUTTON_CSS, scaling.cssPerArt), THEATRE_BUTTON_MIN, sideMax);
    if (wanted <= side) break;
    side = wanted;
    scaling = fitArt(viewport, ...artSize(side));
  }
  const { artWidth, artHeight, cssPerArt, glyphScale } = scaling;

  const tvCabinet = rect(m, m, cabW, cabH);
  const tvScreen = rect(m + TV_BORDER, m + TV_BORDER, TV_SCREEN_W, TV_SCREEN_H);
  let consoleBody: Rect;
  let bigScreen: Rect;
  let eject: Rect;
  let hatch: Rect;
  if (landscape) {
    const x = m + cabW + m;
    consoleBody = rect(x, m, side + 2 * pad, cabH);
    bigScreen = rect(x + pad, m + pad, side, side);
    eject = rect(x + pad, m + pad + side + THEATRE_GAP, side, side);
    hatch = rect(x + pad, m + cabH - pad - side, side, side);
  } else {
    const y = m + cabH + m;
    consoleBody = rect(m, y, cabW, side + 2 * pad);
    // EJECT keeps its word where the row has room for it, else it is the eject icon.
    const label = EJECT_LABEL_CELLS * GLYPH_W * glyphScale + 2 * EJECT_LABEL_PAD_X;
    const ejectW = clamp(label, side, cabW - 2 * pad - 2 * side - 2 * THEATRE_GAP - 8);
    eject = rect(m + pad, y + pad, ejectW, side);
    hatch = rect(m + cabW - pad - side, y + pad, side, side);
    bigScreen = rect(hatch.x - THEATRE_GAP - side, y + pad, side, side);
  }
  // A notice (e.g. a microphone error) shows over the bottom of the TV picture.
  const notice = rect(tvScreen.x + 4, tvScreen.y + tvScreen.h - 18, tvScreen.w - 8, 14);
  const art = rect(0, 0, artWidth, artHeight);

  const regions: Record<RegionId, Rect> = {
    art,
    wall: art,
    window: NONE,
    tvCabinet,
    tvScreen,
    consoleBody,
    slot: NONE,
    led: NONE,
    eject,
    hatch,
    bigScreen,
    bookcase: NONE,
    caption: NONE,
    notice,
  };
  const tv = buildTvRects(tvScreen, cssPerArt, glyphScale);
  return {
    scaling,
    built: {
      regions,
      dialog: tv.dialog,
      choiceButtons: tv.choiceButtons,
      summaryButton: tv.summaryButton,
      summaryRow: tv.summaryRow,
      bookcase: { origin: NONE, cellW: 0, cellH: 0, colGap: 0, rowGap: 0, plank: 0 },
    },
  };
}

// ---------------------------------------------------------------------------
// Public API

/** Layout options. */
export interface LayoutOptions {
  /** The big-screen layout: only the TV and its control strip (see `Layout.theatre`). */
  readonly theatre?: boolean;
}

/**
 * Compute the full layout for a viewport. Pure and total: never throws, never
 * divides by zero, always returns a usable layout (a degenerate viewport falls
 * back to landscape with prescale >= 1).
 */
export function computeLayout(viewport: Viewport, options: LayoutOptions = {}): Layout {
  const theatre = options.theatre === true;
  let scaling: Scaling;
  let built: Built;
  if (theatre) {
    ({ scaling, built } = buildTheatre(viewport));
  } else {
    scaling = computeScaling(viewport);
    built = scaling.orientation === 'landscape' ? buildLandscape(scaling) : buildPortrait(scaling);
  }
  const { bookcase } = built;

  const cartridgeSlots = (count: number): readonly Rect[] => {
    const n = clamp(Number.isFinite(count) ? Math.floor(count) : 0, 0, MAX_SLOTS);
    const slots: Rect[] = [];
    for (let i = 0; i < n; i++) slots.push(theatre ? NONE : slotRect(bookcase, i));
    return slots;
  };

  return {
    orientation: scaling.orientation,
    theatre,
    artWidth: scaling.artWidth,
    artHeight: scaling.artHeight,
    prescale: scaling.prescale,
    displayScale: scaling.displayScale,
    filtering: scaling.filtering,
    cssPerArt: scaling.cssPerArt,
    glyphScale: scaling.glyphScale,
    canvasCssWidth: scaling.canvasCssWidth,
    canvasCssHeight: scaling.canvasCssHeight,
    regions: built.regions,
    dialog: built.dialog,
    choiceButtons: built.choiceButtons,
    summaryButton: built.summaryButton,
    summaryRow: built.summaryRow,
    textLineBudget: TEXT_LINE_BUDGET,
    cartridgeSlots,
  };
}

/**
 * Convert an art-px rect to CSS px for the DOM button overlay. Multiplies by
 * `cssPerArt`; the scene adds the centred canvas offset.
 */
export function toCssRect(
  r: Rect,
  layout: Pick<Layout, 'cssPerArt'>,
): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const s = layout.cssPerArt;
  return { x: r.x * s, y: r.y * s, w: r.w * s, h: r.h * s };
}

/** Art-grid metrics, re-exported for consumers that need them without font.ts. */
export const ART_GLYPH_W = GLYPH_W;
export const ART_GLYPH_H = GLYPH_H;

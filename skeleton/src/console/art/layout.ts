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
 * pixel are the same size). The art grid flexes with the window so the room
 * fills it: landscape is 640-800 wide and 320-480 tall, portrait 360-480 wide
 * and 640-800 tall. One side sits at its minimum and the other follows the
 * window's aspect: a wide window (2:1 and wider) stretches the width, a 16:9 or
 * 4:3 window (a desktop, a tablet) the height, so a tablet shows the whole room
 * with no letterbox. The canvas is rendered at an integer Phaser prescale and
 * displayed at the fitted size, nearest-neighbour when the fit is at most 3%
 * above an integer (snapped down, so the canvas never exceeds the window; the
 * flexible side is then re-chosen for that integer), otherwise a sharp-bilinear
 * down-sample, so every art pixel is equal in size on screen.
 *
 * ## Targets and text
 * Interactive rects meet the CSS-px minimums (44 CSS everywhere; at a
 * 1280x720-class window the cartridge slots and EJECT are >= 96 CSS and the
 * options key >= 48 CSS). The three console keys (EJECT, big screen, options)
 * are always the same height. Because a drawn cartridge is smaller than its
 * shelf cell, the interactive cartridge rect returned by `cartridgeSlots` is
 * the whole cell around it.
 *
 * _Requirements: 3.5, 5.1-5.8, 6.1-6.3, 14.3, 14.4, 15.5, 21, 24, 25, 26_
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
  | 'theme'
  | 'language'
  | 'album'
  | 'bookcase'
  | 'caption'
  | 'notice'
  | 'instructions';

/**
 * Where the game's instructions (the how-to sentence, its icon and the read-aloud key) go:
 * never on the TV picture. `caption` (the room): on the caption plaque. `below`: a compact
 * strip under the TV (portrait screens, tablets and desktops). `beside`: a column left of
 * the TV (a phone held sideways, where a strip would make the TV much smaller).
 */
export type InstructionPlace = 'caption' | 'below' | 'beside';

/** How many wrapped lines each text region may hold. */
export interface TextLineBudget {
  /** Highlighted-title caption plate (title and goal, each). */
  readonly caption: number;
  /** TV completion / insert dialog box. */
  readonly dialog: number;
  /** One summary row: its label and its value each wrap within this many lines. */
  readonly summaryRow: number;
}

/**
 * Line budgets for the wrapped text regions (Property 12). On the caption
 * plaque the title and the therapy goal each wrap within two lines (the plaque
 * is tall enough for both at once), the TV dialog holds three lines of a title
 * (every completion message and insert title wraps to at most two at font scale
 * 2), and each summary row two (a long Polish label next to its value).
 */
export const TEXT_LINE_BUDGET: TextLineBudget = Object.freeze({
  caption: 2,
  dialog: 3,
  summaryRow: 2,
});

/** Caption plate: art px from the plate edge to the text at the left and right. */
export const CAPTION_PAD_X = 8;
/** Caption plate: art px from the plate edge to the text at the top and bottom. */
export const CAPTION_PAD_Y = 6;
/** Caption plate: art px between the title and the therapy goal. */
export const CAPTION_GAP = 4;

/**
 * Font px of the widest End key caption in the bold cut (PL "Zakończ"; EN "End" is 19);
 * the key is wide enough for it at the base font scale where the row has room. A unit
 * test keeps it equal to `measureText` of every End caption.
 */
export const EJECT_LABEL_FONT_W = 46;
/** EJECT key: art px of key beside the caption on the left and on the right. */
export const EJECT_LABEL_PAD_X = 8;
/** EJECT key: art px of key above and below the caption together (outline, lit lip and the shadow lip). */
export const EJECT_LABEL_PAD_Y = 8;

/** Font px of the widest language key text in the bold cut ("EN"; "PL" is 12). */
export const LANGUAGE_LABEL_FONT_W = 13;

/** The computed layout. Every rect is in art px. */
export interface Layout {
  readonly orientation: Orientation;
  /**
   * The big-screen ("theatre") layout: only the TV, as large as the window
   * allows, and a slim column (landscape) or row (portrait) with the big
   * screen, EJECT and options keys. The shelf, caption, window, slot and the
   * day/night and language keys are empty rects (w = h = 0) and are not drawn.
   */
  readonly theatre: boolean;
  /**
   * Where `regions.instructions` lies: the caption plaque in the room, a compact strip under
   * the TV or a column beside it on the big screen. Fixed for a layout, so a game never jumps.
   */
  readonly instructionsAt: InstructionPlace;
  /** A phone-sized window (its short side under 600 CSS px): the room leaves out the window and the lamp in portrait. */
  readonly phone: boolean;
  /** Shelves on the bookcase: one for up to 6 cartridges, two for more. */
  readonly shelfRows: 1 | 2;
  /** Landscape 640..800 (wide windows), portrait 360..480 (tablets). */
  readonly artWidth: number;
  /** Landscape 320..480 (16:9 and 4:3 windows), portrait 640..800. */
  readonly artHeight: number;
  /** Integer Phaser zoom (device px per art px), always >= 1. */
  readonly prescale: number;
  /** Real device-px-per-art-px actually shown (= prescale when 'nearest'). */
  readonly displayScale: number;
  /** 'nearest' only when the real fit scale is at most 3% above an integer >= 1 (snaps down). */
  readonly filtering: Filtering;
  /** Displayed CSS size / art size; converts art px to CSS px for the DOM overlay. */
  readonly cssPerArt: number;
  /** The base font scale F: the smallest integer with EM (10) * F * cssPerArt >= 16 (`typography.ts`). */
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
  /** Cartridge cells on the bookcase (6 per shelf, `shelfRows` shelves). Prefix-stable. */
  cartridgeSlots(count: number): readonly Rect[];
}

// ---------------------------------------------------------------------------
// Constants

/** The TV screen (and game) is always this size, at every art size (Req 5.3). */
const TV_SCREEN_W = 320;
const TV_SCREEN_H = 240;

/** BOOP Pixel's em in font px (mirrors font.ts EM; not imported to stay dependency-free). */
const FONT_EM = 10;
/** One line of text in font px: the 12-row cell plus one row of leading (the body line, `typography.ts`). */
const TEXT_LINE = 13;
/** The 12-row cell of BOOP Pixel: one line of a title (titles advance one cell per line). */
const FONT_CELL = 12;

/** Art-size ranges (Req 5.2): the fixed side and the flexible side of each orientation. */
const LANDSCAPE_W_MIN = 640;
const LANDSCAPE_W_MAX = 800;
const LANDSCAPE_H_MIN = 320;
const LANDSCAPE_H_MAX = 480;
const PORTRAIT_W_MIN = 360;
const PORTRAIT_W_MAX = 480;
const PORTRAIT_H_MIN = 640;
const PORTRAIT_H_MAX = 800;

/** Near-integer snap window for nearest-neighbour, above floor(fit) only (Req 5.5). */
const SNAP_TOLERANCE = 0.03;

/** CSS-px target minimums (Req 14.3, 14.4). */
const MIN_TARGET_CSS = 44;
const BIG_TARGET_CSS = 96;
/** Largest landscape cell the 96-CSS rule may ask for (see buildLandscape). */
const BIG_CELL_MAX = 50;
/** A window whose short side is under this many CSS px is a phone. */
const PHONE_SHORT_CSS = 600;

/** Columns per bookcase shelf (Req 6.2). */
const SHELF_COLUMNS = 6;
/** Art px of a shelf plank. */
const PLANK = 8;

/** Wood border of the TV cabinet around the screen on the top, left and bottom. */
const TV_BORDER = 6;
/**
 * Extra width of the cabinet's right side, the control panel with the knobs and
 * the speaker grille. It takes only space the layout has left over, so the
 * bookcase cells keep their target size; the right side is TV_BORDER plus this.
 */
const TV_PANEL_EXTRA_MAX = 14;
/** Wall band above the cabinet that holds the rabbit-ear antennas: as low as this on a short art grid... */
const ANTENNA_MIN = 8;
/** ...and as tall as this where there is room. */
const ANTENNA_MAX = 14;

/**
 * The console. Its top deck (the lit top surface with the cartridge slot) is
 * at least DECK_MIN tall; the key row holds the three keys of one height with
 * KEY_PAD above and below; the base under it carries the four-colour stripe.
 */
const DECK_MIN = 5;
const KEY_PAD = 2;
const BASE_MIN = 2;
const BASE_WANTED = 8;
/** Art px between two keys, and from the body's side to the outer keys. */
const KEY_GAP = 6;
/** The largest key height the 96-CSS rule needs (a 1280x630 window shows 1.97 CSS per art px). */
const KEY_ART_MAX = 49;
/** The keys are never lower than this, so they keep the console's proportions on a large screen. */
const KEY_ART_MIN = 48;
/** The big screen and options keys are this share of the key height wide (never under 44 CSS). */
const SIDE_KEY_RATIO = 0.75;
/** The power LED on the front, beside EJECT. */
const LED_SIZE = 12;
/** The top-loading slot mouth on the deck: a cartridge (at most 40 wide) and its guides. */
const SLOT_W = 52;

/** Gap between stacked parts of the room. */
const GAP = 6;

/** The instruction sentence in a column is at least this many CSS px (its em), like the earlier banner. */
const INSTRUCTION_TEXT_MIN_CSS = 20;
/** The instruction plaque's paper: padding at the sides and at the top and bottom, and its 2-px shadow. */
const INSTRUCTION_PAD_X = 8;
const INSTRUCTION_PAD_Y = 6;
const INSTRUCTION_SHADOW = 2;
/** Art px between the instruction region and the TV cabinet. */
const INSTRUCTION_GAP = 4;
/** Art px between the parts inside the plaque (the icon plate, the text, the read-aloud key). */
const PLAQUE_GAP = 8;
/** Art px between the icon plate and the read-aloud key stacked under it. */
const PLAQUE_STACK_GAP = 4;
/** Art px of plate round the icon (`ICON_PLATE_PAD` in instruction-layout.ts). */
const ICON_PLATE_PAD = 4;
/**
 * The widest and the tallest ways-to-play icon at 1x, art px (the Voice microphone is 32
 * wide, the hand 26 tall). The strip under the TV keeps room for any of them; a unit test
 * keeps every icon within these.
 */
export const INSTRUCTION_ICON_MAX_W = 32;
export const INSTRUCTION_ICON_MAX_H = 26;
/** The read-aloud key is never smaller than this many art px (room for its speaker), nor than 44 CSS px. */
export const READ_KEY_MIN_ART = 20;
/**
 * Font px of body text the strip under the TV holds over its lines: the widest shipped
 * sentence (304 font px in the regular cut) and room to wrap whole words.
 */
export const STRIP_TEXT_BUDGET = 330;
/** The strip under the TV holds this many lines of body text at least... */
const STRIP_LINES_MIN = 2;
/** ...and at most this many (a narrow phone). */
const STRIP_LINES_MAX = 4;
/** A column beside the TV is at least this many font px of text wide at the instruction scale... */
const COLUMN_TEXT_MIN = 72;
/** ...and grows into free width up to this many (short lines read well). */
const COLUMN_TEXT_MAX = 120;

/**
 * The font scale of the instruction sentence for `cssPerArt`: the base scale F, more where
 * it needs it for 20 CSS px (the same as `bannerFontScale` in tv-menu-layout.ts).
 */
function instructionScale(cssPerArt: number): number {
  const c = isFinitePositive(cssPerArt) ? cssPerArt : 1;
  const base = clamp(Math.ceil(16 / (FONT_EM * c)), 1, 8);
  return Math.max(base, Math.ceil(INSTRUCTION_TEXT_MIN_CSS / (FONT_EM * c)));
}

/** The side of the read-aloud key at `cssPerArt`: at least 44 CSS px and READ_KEY_MIN_ART art px. */
export function readKeySide(cssPerArt: number): number {
  const c = isFinitePositive(cssPerArt) ? cssPerArt : 1;
  return Math.max(READ_KEY_MIN_ART, Math.ceil(MIN_TARGET_CSS / c));
}

/** How the compact strip under the TV holds its parts. */
export interface InstructionStrip {
  /** Lines of body text the strip keeps room for. */
  readonly lines: number;
  /**
   * True: the icon plate and the read-aloud key stand one over the other at the left (a
   * narrow phone, where that leaves the text the most room). False: the icon at the left
   * end, the key at the right end.
   */
  readonly stacked: boolean;
  /** The content's height inside the plaque's padding, art px. */
  readonly innerH: number;
}

/**
 * The compact strip under the TV for a region `regionW` art px wide, body text at font scale
 * `scale` and `cssPerArt`: room for STRIP_TEXT_BUDGET font px of text over 2 to 4 lines, the
 * icon plate (1x) and the read-aloud key; of the two arrangements the lower one (the icon and
 * the key at the two ends on a tie). Pure; the layout and the plaque plan share it.
 */
export function instructionStrip(regionW: number, scale: number, cssPerArt: number): InstructionStrip {
  const s = Number.isFinite(scale) && scale >= 1 ? Math.floor(scale) : 1;
  const key = readKeySide(cssPerArt);
  const plateW = INSTRUCTION_ICON_MAX_W + 2 * ICON_PLATE_PAD;
  const plateH = INSTRUCTION_ICON_MAX_H + 2 * ICON_PLATE_PAD;
  const innerW = Math.max(1, (Number.isFinite(regionW) ? regionW : 0) - INSTRUCTION_SHADOW - 2 * INSTRUCTION_PAD_X);
  const option = (stacked: boolean): InstructionStrip => {
    const sideW = stacked ? Math.max(plateW, key) + PLAQUE_GAP : plateW + key + 2 * PLAQUE_GAP;
    const textW = Math.max(1, innerW - sideW);
    const lines = clamp(Math.ceil((STRIP_TEXT_BUDGET * s) / textW), STRIP_LINES_MIN, STRIP_LINES_MAX);
    const sideH = stacked ? plateH + PLAQUE_STACK_GAP + key : Math.max(plateH, key);
    return { lines, stacked, innerH: Math.max(lines * TEXT_LINE * s, sideH) };
  };
  const ends = option(false);
  const stacked = option(true);
  return stacked.innerH < ends.innerH ? stacked : ends;
}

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

/** The empty rect of a region a layout does not show. */
const NONE: Rect = Object.freeze({ x: 0, y: 0, w: 0, h: 0 });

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
  readonly phone: boolean;
}

interface Sanitised {
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly dpr: number;
  readonly degenerate: boolean;
}

function sanitise(viewport: Viewport): Sanitised {
  const degenerate = !isFinitePositive(viewport.cssWidth) || !isFinitePositive(viewport.cssHeight);
  // Req 5.8: a non-positive or non-finite viewport falls back to a usable
  // landscape window. Also sanitise the dpr.
  return {
    cssWidth: degenerate ? 1280 : viewport.cssWidth,
    cssHeight: degenerate ? 720 : viewport.cssHeight,
    dpr: isFinitePositive(viewport.dpr) ? clamp(viewport.dpr, 1, 16) : 1,
    degenerate,
  };
}

function computeScaling(viewport: Viewport): Scaling {
  const { cssWidth, cssHeight, dpr, degenerate } = sanitise(viewport);
  const orientation: Orientation = degenerate || cssWidth >= cssHeight ? 'landscape' : 'portrait';
  const landscape = orientation === 'landscape';

  // Flexible art grid (Req 5.2): one side at its minimum, the other matched to the
  // window's aspect. A wide window stretches the long side; a squarer one (16:9, 4:3)
  // keeps the long side at its minimum and grows the short side instead.
  const wMin = landscape ? LANDSCAPE_W_MIN : PORTRAIT_W_MIN;
  const wMax = landscape ? LANDSCAPE_W_MAX : PORTRAIT_W_MAX;
  const hMin = landscape ? LANDSCAPE_H_MIN : PORTRAIT_H_MIN;
  const hMax = landscape ? LANDSCAPE_H_MAX : PORTRAIT_H_MAX;
  const aspect = cssWidth / cssHeight;
  let growWidth: boolean;
  let artWidth: number;
  let artHeight: number;
  if (hMin * aspect >= wMin) {
    growWidth = true;
    artHeight = hMin;
    artWidth = clamp(Math.round(hMin * aspect), wMin, wMax);
  } else {
    growWidth = false;
    artWidth = wMin;
    artHeight = clamp(Math.round(wMin / aspect), hMin, hMax);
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
    // Re-choose the flexible side for the integer scale so the letterbox stays in
    // the other side only (<= 3%). floor() keeps art * scale <= device px, and the
    // result is >= the aspect-matched size, so the fit stays in the window.
    if (growWidth) artWidth = clamp(Math.floor(deviceW / floorScale), wMin, wMax);
    else artHeight = clamp(Math.floor(deviceH / floorScale), hMin, hMax);
  } else {
    prescale = Math.max(1, Math.ceil(fitScale));
    displayScale = fitScale;
    filtering = 'linear';
  }
  prescale = Math.max(1, prescale);

  const cssPerArt = displayScale / dpr;
  const safeCssPerArt = isFinitePositive(cssPerArt) ? cssPerArt : 1;

  // Req 3.5 / 14.4: smallest integer F with FONT_EM * F * cssPerArt >= 16.
  const glyphScale = clamp(Math.ceil(16 / (FONT_EM * safeCssPerArt)), 1, 8);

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
    phone: Math.min(cssWidth, cssHeight) < PHONE_SHORT_CSS,
  };
}

// ---------------------------------------------------------------------------
// Regions

interface Bookcase {
  readonly origin: Rect;
  readonly cellW: number;
  readonly cellH: number;
  readonly rows: 1 | 2;
}

interface Built {
  readonly regions: Record<RegionId, Rect>;
  readonly dialog: Rect;
  readonly choiceButtons: [Rect, Rect];
  readonly summaryButton: Rect;
  readonly summaryRow: Rect;
  readonly bookcase: Bookcase;
  readonly instructionsAt: InstructionPlace;
}

/** Minimum art px for a given CSS target at this cssPerArt. */
function minArt(css: number, cssPerArt: number): number {
  return Math.max(1, Math.ceil(css / cssPerArt));
}

/** Height of a caption plate: `titleLines` at `titleScale`, `goalLines` at `goalScale`, padding and the gap. */
export function captionHeight(titleLines: number, titleScale: number, goalLines: number, goalScale: number): number {
  return 2 * CAPTION_PAD_Y + CAPTION_GAP + TEXT_LINE * (titleLines * titleScale + goalLines * goalScale);
}

/**
 * The caption's heights at a glyph scale F: `full` holds the title (one step
 * larger than the goal, F + 1) and the goal at their whole line budgets; `min`
 * holds both at F at their whole line budgets, the least that always fits
 * every cartridge's text.
 */
function captionHeights(F: number): { full: number; min: number } {
  const n = TEXT_LINE_BUDGET.caption;
  return { full: captionHeight(n, F + 1, n, F), min: captionHeight(n, F, n, F) };
}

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
  const lineH = TEXT_LINE * glyphScale;
  // Text area of the dialog, inside its frame: 304 art px wide.
  const pad = TV_MARGIN + DIALOG_INSET;
  // Fixed vertical cost besides the dialog text and the three bands: the top
  // margin and frame, the frame below the text, three band gaps, the bottom margin.
  const fixed = pad + DIALOG_INSET + 3 * BAND_GAP + TV_MARGIN;
  // Each band holds one caption line plus padding and is >= 44 CSS; capped so
  // the dialog above still holds its full line budget at this glyph scale.
  // 30 art px at least: a 26-px face holds a caption one font scale over the base (24 px) with room to breathe.
  const wanted = Math.max(30, lineH + 14, minArt(MIN_TARGET_CSS, cssPerArt));
  // The dialog's lines: titles advance one cell (12 font px) per line.
  const dialogTextH = TEXT_LINE_BUDGET.dialog * FONT_CELL * glyphScale;
  const cap = Math.floor((tv.h - fixed - dialogTextH) / 3);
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
    TEXT_LINE_BUDGET.summaryRow * TEXT_LINE * glyphScale,
  );

  return { dialog, choiceButtons: [left, right], summaryButton, summaryRow };
}

/**
 * The height of the three console keys: 48 art px (the console's proportions),
 * more where 44 CSS or the 96-CSS desktop rule needs it, never taller than `room`.
 */
function keyHeight(cssPerArt: number, room: number): number {
  const wanted = Math.max(KEY_ART_MIN, minArt(MIN_TARGET_CSS, cssPerArt), Math.min(minArt(BIG_TARGET_CSS, cssPerArt), KEY_ART_MAX));
  return clamp(wanted, 1, Math.max(1, room));
}

interface StripParts {
  readonly slot: Rect;
  readonly led: Rect;
  readonly eject: Rect;
  readonly bigScreen: Rect;
  readonly hatch: Rect;
}

/**
 * The console's parts inside its body: the slot mouth on the top deck (centred),
 * and the key row on the front: EJECT (wide enough for its caption at the glyph
 * scale) and the power LED on the left, the big screen and options keys on the
 * right. All three keys are `keyH` tall, at the same y. On bodies far narrower
 * than any phone's, the keys shrink so that they never meet.
 */
function buildStrip(body: Rect, deckH: number, wantedKeyH: number, glyphScale: number, cssPerArt: number): StripParts {
  // The key row stays inside the body, even on windows far smaller than any phone.
  const keyH = clamp(wantedKeyH, 1, Math.max(1, body.h - deckH - KEY_PAD));
  const keyY = Math.max(body.y, Math.min(body.y + deckH + KEY_PAD, body.y + body.h - keyH));
  const inner = body.w - 2 * KEY_GAP;
  const labelW = EJECT_LABEL_FONT_W * glyphScale + 2 * EJECT_LABEL_PAD_X;
  // Side keys first get their share; EJECT takes what its caption needs from the rest.
  const sideWanted = Math.max(minArt(MIN_TARGET_CSS, cssPerArt), Math.round(keyH * SIDE_KEY_RATIO));
  const sideW = clamp(sideWanted, 1, Math.max(1, Math.floor((inner - 3 * KEY_GAP - LED_SIZE) / 4)));
  const ejectRoom = inner - 2 * sideW - 3 * KEY_GAP - LED_SIZE;
  const ejectW = clamp(Math.max(labelW, keyH), 1, Math.max(1, ejectRoom));
  const eject = rect(body.x + KEY_GAP, keyY, ejectW, keyH);
  const hatch = rect(body.x + body.w - KEY_GAP - sideW, keyY, sideW, keyH);
  const bigScreen = rect(hatch.x - KEY_GAP - sideW, keyY, sideW, keyH);
  const ledSize = Math.min(LED_SIZE, keyH);
  const led = rect(eject.x + eject.w + KEY_GAP, keyY + Math.floor((keyH - ledSize) / 2), ledSize, ledSize);
  const slotW = Math.min(SLOT_W, body.w - 4);
  const slotH = clamp(Math.round(deckH * 0.4), 2, 8);
  const slotY = body.y + Math.max(1, Math.floor((deckH - slotH) / 2));
  const slot = rect(body.x + Math.floor((body.w - slotW) / 2), slotY, slotW, slotH);
  return { slot, led, eject, bigScreen, hatch };
}

/** Size of the day/night and language keys: >= 44 CSS, and the language key's "EN" / "PL" at the glyph scale. */
function toggleSize(cssPerArt: number, glyphScale: number): { w: number; h: number } {
  const min = minArt(MIN_TARGET_CSS, cssPerArt);
  // Capped for windows far smaller than any phone (there the text shrinks to fit the key).
  return {
    w: Math.min(TOGGLE_MAX, Math.max(min, LANGUAGE_LABEL_FONT_W * glyphScale + 12, TOGGLE_MIN_W)),
    h: Math.min(TOGGLE_MAX, Math.max(min, 2 * (FONT_EM + 2) * glyphScale + 12, TOGGLE_MIN_H)),
  };
}

/** The day/night and language keys never grow past this (art px)... */
const TOGGLE_MAX = 64;
/** ...and are never smaller than this, so their pictures read on a large screen. */
const TOGGLE_MIN_W = 30;
const TOGGLE_MIN_H = 38;

/**
 * Places the three wall keys of one size in `band`: the day/night key, the language key
 * and the sticker album key. Landscape (`right`): at the band's right end, the day/night
 * and language keys stacked with the album key left of the day/night key where the band is
 * tall enough, else all three side by side. Portrait
 * (`corners`): the language key in the top-left corner, the day/night key in the
 * top-right with the album key left of it. Shrunk only on windows smaller than any
 * phone. Returns the keys and the x where they start (`left`) and end (`right`, corners).
 */
function placeToggles(
  band: Rect,
  size: { w: number; h: number },
  align: 'right' | 'corners',
): { theme: Rect; language: Rect; album: Rect; left: number; right: number } {
  const w = Math.min(size.w, Math.floor((band.w - 2 * GAP) / 3));
  const h = Math.min(size.h, band.h);
  if (w <= 0 || h <= 0) return { theme: NONE, language: NONE, album: NONE, left: band.x + band.w, right: band.x };
  if (align === 'corners') {
    // Portrait: the language key in the top-left corner, the day/night key in the top-right, the album beside it.
    const language = rect(band.x, band.y, w, h);
    const theme = rect(band.x + band.w - w, band.y, w, h);
    const album = rect(theme.x - GAP - w, band.y, w, h);
    return { theme, language, album, left: album.x, right: language.x + language.w };
  }
  const x = band.x + band.w - w;
  // The album key goes left of the day/night key, so the lamp keeps its place under the language key.
  if (2 * h + GAP <= band.h) {
    const theme = rect(x, band.y, w, h);
    const language = rect(x, band.y + h + GAP, w, h);
    const album = rect(x - GAP - w, band.y, w, h);
    return { theme, language, album, left: album.x, right: band.x };
  }
  const album = rect(x - 2 * (GAP + w), band.y, w, h);
  const theme = rect(x - GAP - w, band.y, w, h);
  const language = rect(x, band.y, w, h);
  return { theme, language, album, left: album.x, right: band.x };
}

/** The tallest window assembly (rod, curtains, frame, sill) the room draws, art px. */
const WINDOW_MAX_H = 156;
/** The widest window assembly. */
const WINDOW_MAX_W = 190;
/** A window lower or narrower than this is not drawn (it would look squeezed). */
const WINDOW_MIN_H = 64;
const WINDOW_MIN_W = 96;
/** Room for the lamp standing on the bookcase, left of the window (landscape). */
const LAMP_SPACE = 22;

function buildLandscape(scaling: Scaling, rows: 1 | 2): Built {
  const { artWidth, artHeight, cssPerArt, glyphScale } = scaling;
  const H = artHeight;
  const art = rect(0, 0, artWidth, H);

  // TV cabinet holds the 320x240 screen with a 6-px wood border, plus a wider
  // right side (control panel) when the width allows it.
  const border = TV_BORDER;
  const minCabW = TV_SCREEN_W + 2 * border; // 332
  const cabH = TV_SCREEN_H + 2 * border; // 252
  const colGap = 8;

  // Bookcase cell: 48 art px gives 96 CSS at a 1280x720 window (cssPerArt 2);
  // grows for 44 CSS where cssPerArt is small, clamped so it still fits. It
  // also grows by up to 2 art px to keep 96 CSS when the fit is a little under
  // 2 (1280x630 shows 1.97 CSS per art px).
  const bigCell = Math.min(minArt(BIG_TARGET_CSS, cssPerArt), BIG_CELL_MAX);
  const rawCell = Math.max(48, minArt(MIN_TARGET_CSS, cssPerArt), bigCell);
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

  // ----- left column: the antennas, the TV and the console under it -----
  const keyRoom = H - ANTENNA_MIN - cabH - DECK_MIN - 2 * KEY_PAD - BASE_MIN;
  const keyH = keyHeight(cssPerArt, keyRoom);
  const keyRow = keyH + 2 * KEY_PAD;
  const stripMin = DECK_MIN + keyRow + BASE_MIN;
  const deckWanted = H >= 400 ? 26 : H >= 340 ? 16 : DECK_MIN;
  const stripWanted = deckWanted + keyRow + BASE_WANTED;
  const stripH = clamp(stripWanted, Math.min(stripMin, H - ANTENNA_MIN - cabH), Math.max(0, H - ANTENNA_MIN - cabH));
  const antennaH = clamp(H - cabH - stripH, 0, ANTENNA_MAX);
  // What is left over is wall above the antennas and floor below the console.
  const leftover = Math.max(0, H - antennaH - cabH - stripH);
  const top = Math.floor(leftover / 2);
  const cabTop = top + antennaH;
  const tvCabinet = rect(leftX, cabTop, cabW, cabH);
  const tvScreen = rect(leftX + border, cabTop + border, TV_SCREEN_W, TV_SCREEN_H);
  const consoleBody = rect(leftX, cabTop + cabH, cabW, stripH);
  const deckH = Math.max(1, stripH - keyRow - Math.min(BASE_WANTED, Math.max(0, stripH - keyRow - DECK_MIN)));
  const strip = buildStrip(consoleBody, Math.max(1, Math.min(deckH, stripH - keyRow)), keyH, glyphScale, cssPerArt);

  // ----- right column: the window band (window, lamp, the two small keys), the bookcase, the caption -----
  const bookH = rows * cellH + (rows + 1) * PLANK;
  const toggles = toggleSize(cssPerArt, glyphScale);
  const caps = captionHeights(glyphScale);
  const colTop = 4;
  const colBottom = 4;
  const bandMin = toggles.h;
  // The caption gets its full height first; it gives back down to its minimum when the band is short.
  const forCaption = H - colTop - colBottom - 2 * GAP - bookH - bandMin;
  const capH = clamp(caps.full, Math.min(caps.min, Math.max(0, forCaption)), Math.max(0, forCaption));
  const bandRoom = Math.max(0, H - colTop - colBottom - 2 * GAP - bookH - capH);
  const bandH = Math.min(bandRoom, WINDOW_MAX_H);
  // Spare height (a tall window) is split above and below the column.
  const spare = bandRoom - bandH;
  const bandY = colTop + Math.floor(spare / 2);
  const band = rect(rightX, bandY, bookW, bandH);
  const keys = placeToggles(band, toggles, 'right');
  const bookY = bandY + bandH + GAP;
  const bookcase = rect(rightX, bookY, bookW, bookH);
  const caption = rect(rightX, bookY + bookH + GAP, bookW, capH);

  // The window: between the lamp and the two keys, as large as the band allows.
  const winLeft = rightX + (keys.left - rightX >= WINDOW_MIN_W + LAMP_SPACE + GAP ? LAMP_SPACE : 0);
  const winRoomW = keys.left - GAP - winLeft;
  const winW = Math.min(WINDOW_MAX_W, winRoomW);
  const window =
    winW >= WINDOW_MIN_W && bandH >= WINDOW_MIN_H
      ? rect(winLeft + Math.floor((winRoomW - winW) / 2), bandY, winW, bandH)
      : NONE;

  const noticeY = Math.min(caption.y + caption.h + 4, H - 18);
  const notice = rect(rightX, Math.max(0, noticeY), bookW, 14);

  const regions: Record<RegionId, Rect> = {
    art,
    wall: art,
    window,
    tvCabinet,
    tvScreen,
    consoleBody,
    slot: strip.slot,
    led: strip.led,
    eject: strip.eject,
    hatch: strip.hatch,
    bigScreen: strip.bigScreen,
    theme: keys.theme,
    language: keys.language,
    album: keys.album,
    bookcase,
    caption,
    notice,
    // While a game runs the caption plaque shows its instructions.
    instructions: caption,
  };

  const tv = buildTvRects(tvScreen, cssPerArt, glyphScale);
  return {
    regions,
    dialog: tv.dialog,
    choiceButtons: tv.choiceButtons,
    summaryButton: tv.summaryButton,
    summaryRow: tv.summaryRow,
    bookcase: { origin: bookcase, cellW, cellH, rows },
    instructionsAt: 'caption',
  };
}

/** Portrait: the widest the bookcase grows on a wide (tablet) art grid. */
const PORTRAIT_BOOK_MAX_W = 360;

function buildPortrait(scaling: Scaling, rows: 1 | 2): Built {
  const { artWidth: W, artHeight: H, cssPerArt, glyphScale, phone } = scaling;
  const art = rect(0, 0, W, H);

  const border = TV_BORDER;
  const minCabW = TV_SCREEN_W + 2 * border; // 332
  const cabW = minCabW + clamp(W - 12 - minCabW, 0, TV_PANEL_EXTRA_MAX); // 346
  const cabX = Math.floor((W - cabW) / 2);
  const cabH = TV_SCREEN_H + 2 * border;

  const toggles = toggleSize(cssPerArt, glyphScale);
  const caps = captionHeights(glyphScale);
  const cellH = clamp(Math.max(44, minArt(MIN_TARGET_CSS, cssPerArt)), 44, 50);
  const bookH = rows * cellH + (rows + 1) * PLANK;
  const keyH = clamp(minArt(MIN_TARGET_CSS, cssPerArt), KEY_ART_MIN, 64);
  const keyRow = keyH + 2 * KEY_PAD;
  const edge = 6;
  const gap = 10;

  // Fixed parts: the margins, the band of the two small keys, the antennas, the TV,
  // the gaps, the bookcase. Then the caption, the console and the window share the rest.
  const fixedH = 2 * edge + toggles.h + GAP + ANTENNA_MAX + cabH + 3 * gap + bookH;
  let rest = H - fixedH;
  const stripMin = DECK_MIN + keyRow + BASE_MIN;
  const stripWanted = 18 + keyRow + BASE_WANTED;
  // The caption keeps its minimum before the console grows past its own.
  const capH = clamp(caps.full, Math.min(caps.min, Math.max(0, rest - stripMin)), Math.max(0, rest - stripMin));
  rest -= capH;
  let stripH = clamp(stripWanted, Math.min(stripMin, Math.max(0, rest)), Math.max(0, rest));
  rest -= stripH;
  // A tablet shows the window above the TV, between the two small keys (it shares their
  // band, so it may reach down past them); a phone does not.
  const keysBandH = toggles.h + GAP;
  const windowH = phone ? 0 : clamp(rest + keysBandH - 4, 0, WINDOW_MAX_H);
  const showWindow = windowH >= WINDOW_MIN_H;
  if (showWindow) rest -= Math.max(0, windowH + 4 - keysBandH);
  // Spare height on a phone grows the console a little (a taller deck), the rest is wall and floor.
  const grow = Math.max(0, Math.min(rest, 12));
  stripH += grow;
  rest -= grow;

  const keysBand = rect(edge, edge, W - 2 * edge, Math.max(0, Math.min(toggles.h, H - 2 * edge)));
  const keys = placeToggles(keysBand, toggles, 'corners');
  let y = edge + keysBand.h + GAP;
  let window: Rect = NONE;
  if (showWindow) {
    // Upright: a little taller than wide reads as a window, never a letterbox slit.
    const winW = Math.min(WINDOW_MAX_W, keys.left - keys.right - 2 * GAP, Math.round(windowH * 1.25));
    if (winW >= WINDOW_MIN_W) window = rect(Math.floor((W - winW) / 2), edge, winW, Math.max(windowH, keysBand.h));
    y = Math.max(y, edge + windowH + 4);
  }
  // The rest of the spare height: a quarter above the TV (wall, with the bunting on a phone), the rest below the console (floor).
  y += Math.floor(Math.max(0, rest) * 0.25);

  const cabY = y + ANTENNA_MAX;
  const tvCabinet = rect(cabX, cabY, cabW, cabH);
  const tvScreen = rect(cabX + border, cabY + border, TV_SCREEN_W, TV_SCREEN_H);
  y = cabY + cabH + gap;

  const caption = rect(cabX, y, cabW, capH);
  y += capH + gap;

  const bookW = Math.min(W - 12, PORTRAIT_BOOK_MAX_W);
  const bookX = Math.floor((W - bookW) / 2);
  const cellW = Math.floor(bookW / SHELF_COLUMNS);
  const bookcase = rect(bookX + Math.floor((bookW - cellW * SHELF_COLUMNS) / 2), y, cellW * SHELF_COLUMNS, bookH);
  y += bookH + gap;

  // Keep the console on the art grid on windows far smaller than any phone.
  stripH = Math.max(0, Math.min(stripH, H - y));
  const consoleBody = rect(cabX, y, cabW, stripH);
  const deckH = Math.max(1, stripH - keyRow - Math.min(BASE_WANTED, Math.max(0, stripH - keyRow - DECK_MIN)));
  const strip = buildStrip(consoleBody, Math.max(1, Math.min(deckH, stripH - keyRow)), keyH, glyphScale, cssPerArt);

  const noticeY = Math.min(consoleBody.y + consoleBody.h + 6, H - 18);
  const notice = rect(cabX, Math.max(0, noticeY), cabW, 14);

  const regions: Record<RegionId, Rect> = {
    art,
    wall: art,
    window,
    tvCabinet,
    tvScreen,
    consoleBody,
    slot: strip.slot,
    led: strip.led,
    eject: strip.eject,
    hatch: strip.hatch,
    bigScreen: strip.bigScreen,
    theme: keys.theme,
    language: keys.language,
    album: keys.album,
    bookcase,
    caption,
    notice,
    instructions: caption,
  };

  const tv = buildTvRects(tvScreen, cssPerArt, glyphScale);
  return {
    regions,
    dialog: tv.dialog,
    choiceButtons: tv.choiceButtons,
    summaryButton: tv.summaryButton,
    summaryRow: tv.summaryRow,
    bookcase: { origin: bookcase, cellW, cellH, rows },
    instructionsAt: 'caption',
  };
}

/**
 * The cartridge cell for slot index `i` on a fixed 6-per-shelf grid.
 * Depends only on `i`, so `cartridgeSlots(n)` is a prefix of
 * `cartridgeSlots(n + 1)` (prefix-stable: a new cartridge takes the next slot).
 */
function slotRect(bookcase: Bookcase, i: number): Rect {
  const col = i % SHELF_COLUMNS;
  const row = Math.floor(i / SHELF_COLUMNS);
  const x = bookcase.origin.x + col * bookcase.cellW;
  const y = bookcase.origin.y + PLANK + row * (bookcase.cellH + PLANK);
  return rect(x, y, bookcase.cellW, bookcase.cellH);
}

// ---------------------------------------------------------------------------
// Big screen ("theatre")

/** Art px around the TV and the control strip in the big-screen layout. */
const THEATRE_MARGIN = 2;
/** The big-screen TV has a slim bezel, so the picture gets the room. */
const THEATRE_BORDER = 4;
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
  const { cssWidth, cssHeight, dpr, degenerate } = sanitise(viewport);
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
  const glyphScale = clamp(Math.ceil(16 / (FONT_EM * cssPerArt)), 1, 8);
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
    phone: Math.min(cssWidth, cssHeight) < PHONE_SHORT_CSS,
  };
}

/** The art px the window has room for at a scaling's display scale (device px over device px per art px). */
function roomFor(viewport: Viewport, scaling: Scaling): { w: number; h: number } {
  const { cssWidth, cssHeight, dpr } = sanitise(viewport);
  const deviceW = Math.max(1, Math.floor(cssWidth * dpr));
  const deviceH = Math.max(1, Math.floor(cssHeight * dpr));
  const per = isFinitePositive(scaling.displayScale) ? scaling.displayScale : 1;
  return { w: Math.floor(deviceW / per), h: Math.floor(deviceH / per) };
}

/**
 * On a phone held sideways the instructions go in the compact strip under the TV when the TV
 * keeps at least this share of the size it has with a column beside it; else in the column.
 * Computers and tablets always get the strip (see `buildTheatre`).
 */
const BELOW_KEEPS_TV = 0.85;

/** The width range of a column beside the TV at instruction scale `s`. */
function columnExtent(s: number): { min: number; max: number } {
  const frame = 2 * INSTRUCTION_PAD_X + INSTRUCTION_SHADOW;
  return { min: COLUMN_TEXT_MIN * s + frame, max: COLUMN_TEXT_MAX * s + frame };
}

/** The height of the compact strip under a TV cabinet `cabW` art px wide at `cssPerArt` (body text at the base scale). */
function stripExtent(cabW: number, cssPerArt: number): number {
  const s = clamp(Math.ceil(16 / (FONT_EM * cssPerArt)), 1, 8);
  return instructionStrip(cabW, s, cssPerArt).innerH + 2 * INSTRUCTION_PAD_Y + INSTRUCTION_SHADOW;
}

interface TheatreFit {
  readonly scaling: Scaling;
  /** The control keys' side, art px. */
  readonly side: number;
  /** The instruction strip's height (below) or column's width (beside), art px. */
  readonly extent: number;
}

/**
 * The big-screen layout: the TV cabinet (a slim bezel) as large as the window
 * allows, with a slim control strip beside it (landscape, a column) or below it
 * (portrait, a row), and the instruction region outside the TV picture: a compact
 * strip right under the TV (portrait screens, tablets and desktops) or a column on its
 * left (a phone held sideways, where the strip would leave the TV much smaller). The strip holds a few
 * lines of body text, the small icon and the read-aloud key, so the game stays the
 * biggest thing on the screen; the column holds the sentence at >= 20 CSS px and grows
 * into the window's free width. The control strip holds three keys of one height: big
 * screen (back to the whole console), End and options. The key side follows the scale
 * (>= 50 CSS where it can), so the art size is found in a few rounds.
 */
function buildTheatre(viewport: Viewport): { scaling: Scaling; built: Built } {
  const landscape =
    !isFinitePositive(viewport.cssWidth) ||
    !isFinitePositive(viewport.cssHeight) ||
    viewport.cssWidth >= viewport.cssHeight;
  const m = THEATRE_MARGIN;
  const pad = THEATRE_STRIP_PAD;
  const border = THEATRE_BORDER;
  const cabW = TV_SCREEN_W + 2 * border;
  const cabH = TV_SCREEN_H + 2 * border;
  // Three buttons and two gaps fit beside (landscape) or below (portrait) the cabinet.
  const sideMax = landscape
    ? Math.floor((cabH - 2 * pad - 2 * THEATRE_GAP) / 3)
    : Math.floor((cabW - 2 * pad - 2 * THEATRE_GAP) / 3);
  const gap = INSTRUCTION_GAP;
  /** The art size for a key side and an instruction extent (0: none). */
  const artSize = (place: 'below' | 'beside', side: number, extent: number): [number, number] => {
    const strip = side + 2 * pad;
    const beside = place === 'beside' && extent > 0 ? extent + gap : 0;
    const below = place === 'below' && extent > 0 ? gap + extent : 0;
    return landscape
      ? [m + beside + cabW + m + strip + m, m + cabH + below + m]
      : [m + cabW + m, m + cabH + below + m + strip + m];
  };

  const fit = (place: 'below' | 'beside'): TheatreFit => {
    let side = THEATRE_BUTTON_MIN;
    let s = 1;
    let extent = place === 'beside' ? columnExtent(s).min : 0;
    let scaling = fitArt(viewport, ...artSize(place, side, extent));
    for (let round = 0; round < 8; round++) {
      const c = scaling.cssPerArt;
      const wantSide = Math.max(side, clamp(minArt(THEATRE_BUTTON_CSS, c), THEATRE_BUTTON_MIN, sideMax));
      const wantS = Math.max(s, instructionScale(c));
      let wantExtent: number;
      if (place === 'below') {
        // The strip has the height its text, icon and key need; it never grows into free space.
        wantExtent = Math.max(extent, stripExtent(cabW, c));
      } else {
        // The free art px beside the TV at this scale: the column grows into it (never past its max).
        const range = columnExtent(wantS);
        const room = roomFor(viewport, scaling);
        const [baseW] = artSize(place, wantSide, 0);
        wantExtent = clamp(room.w - baseW - gap, range.min, range.max);
      }
      if (wantSide === side && wantS === s && wantExtent === extent) break;
      side = wantSide;
      s = wantS;
      extent = wantExtent;
      scaling = fitArt(viewport, ...artSize(place, side, extent));
    }
    return { scaling, side, extent };
  };

  // Portrait: always the strip under the TV. Landscape: the strip too on computers and tablets
  // (a browser window with its toolbars, e.g. 1920x960, as well as full screen), so the game
  // stays the biggest thing; the column only on a phone held sideways (short side under
  // PHONE_SHORT_CSS) when the strip would leave the TV much smaller than the column does, or
  // anywhere the strip would show the TV smaller than the whole console does (e.g. 818x444 at
  // dpr 2): then the column.
  let place: 'below' | 'beside' = 'below';
  let chosen = fit('below');
  if (landscape) {
    const beside = fit('beside');
    const columnForPhone = chosen.scaling.phone && chosen.scaling.cssPerArt < beside.scaling.cssPerArt * BELOW_KEEPS_TV;
    const belowUnderRoom =
      chosen.scaling.cssPerArt < computeScaling(viewport).cssPerArt && beside.scaling.cssPerArt > chosen.scaling.cssPerArt;
    if (columnForPhone || belowUnderRoom) {
      place = 'beside';
      chosen = beside;
    }
  }
  const { scaling, side, extent } = chosen;
  const { artWidth, artHeight, cssPerArt, glyphScale } = scaling;

  // The content is centred on the art grid: every part sits at its offset from the top-left.
  const offX = place === 'beside' ? extent + gap : 0;
  const cabX = m + offX;
  const cabY = m;
  const tvCabinet = rect(cabX, cabY, cabW, cabH);
  const tvScreen = rect(cabX + border, cabY + border, TV_SCREEN_W, TV_SCREEN_H);
  const instructions =
    place === 'beside' ? rect(m, cabY, extent, cabH) : rect(cabX, cabY + cabH + gap, cabW, extent);
  let consoleBody: Rect;
  let bigScreen: Rect;
  let eject: Rect;
  let hatch: Rect;
  if (landscape) {
    const x = cabX + cabW + m;
    consoleBody = rect(x, cabY, side + 2 * pad, cabH);
    bigScreen = rect(x + pad, cabY + pad, side, side);
    eject = rect(x + pad, cabY + pad + side + THEATRE_GAP, side, side);
    hatch = rect(x + pad, cabY + cabH - pad - side, side, side);
  } else {
    // Under the TV the instruction strip, then the console's key row.
    const y = instructions.y + instructions.h + m;
    consoleBody = rect(cabX, y, cabW, side + 2 * pad);
    // End keeps its word where the row has room for it, else it is the house icon.
    const label = EJECT_LABEL_FONT_W * glyphScale + 2 * EJECT_LABEL_PAD_X;
    const ejectW = clamp(label, side, cabW - 2 * pad - 2 * side - 2 * THEATRE_GAP - 8);
    eject = rect(cabX + pad, y + pad, ejectW, side);
    hatch = rect(cabX + cabW - pad - side, y + pad, side, side);
    bigScreen = rect(hatch.x - THEATRE_GAP - side, y + pad, side, side);
  }
  // A notice (e.g. a microphone error) shows over the top of the TV picture for a moment.
  const notice = rect(tvScreen.x + 4, tvScreen.y + 4, tvScreen.w - 8, 14);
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
    theme: NONE,
    language: NONE,
    album: NONE,
    bookcase: NONE,
    caption: NONE,
    notice,
    instructions,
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
      bookcase: { origin: NONE, cellW: 0, cellH: 0, rows: 1 },
      instructionsAt: place,
    },
  };
}

// ---------------------------------------------------------------------------
// Public API

/** Layout options. */
export interface LayoutOptions {
  /** The big-screen layout: only the TV and its control strip (see `Layout.theatre`). */
  readonly theatre?: boolean;
  /**
   * Cartridges on the shelf. Up to 6 stand on one shelf, which leaves room for a
   * taller window; more need two shelves. Default 12 (two shelves).
   */
  readonly cartridges?: number;
}

/**
 * Compute the full layout for a viewport. Pure and total: never throws, never
 * divides by zero, always returns a usable layout (a degenerate viewport falls
 * back to landscape with prescale >= 1).
 */
export function computeLayout(viewport: Viewport, options: LayoutOptions = {}): Layout {
  const theatre = options.theatre === true;
  const count = options.cartridges;
  const rows: 1 | 2 = count !== undefined && Number.isFinite(count) && count <= SHELF_COLUMNS ? 1 : 2;
  let scaling: Scaling;
  let built: Built;
  if (theatre) {
    ({ scaling, built } = buildTheatre(viewport));
  } else {
    scaling = computeScaling(viewport);
    built = scaling.orientation === 'landscape' ? buildLandscape(scaling, rows) : buildPortrait(scaling, rows);
  }
  const { bookcase } = built;
  const maxSlots = SHELF_COLUMNS * bookcase.rows;

  const cartridgeSlots = (n: number): readonly Rect[] => {
    const k = clamp(Number.isFinite(n) ? Math.floor(n) : 0, 0, maxSlots);
    const slots: Rect[] = [];
    for (let i = 0; i < k; i++) slots.push(theatre ? NONE : slotRect(bookcase, i));
    return slots;
  };

  return {
    orientation: scaling.orientation,
    theatre,
    instructionsAt: built.instructionsAt,
    phone: scaling.phone,
    shelfRows: bookcase.rows,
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
export const ART_GLYPH_W = FONT_EM;
export const ART_GLYPH_H = TEXT_LINE;

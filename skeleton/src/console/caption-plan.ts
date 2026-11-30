/**
 * Where the text on the bookcase caption plaque goes. Pure: no Phaser, no DOM.
 * The console scene draws exactly this plan and the wrap-fit property test
 * checks it, so the tested text is the drawn text.
 *
 * The plaque shows the highlighted cartridge's title and, below it, the therapy
 * goal with the goal star beside its first line. The title is set in the
 * `title` role (bold, one font scale larger than the goal, F + 1) wherever it
 * still wraps within its line budget and the plaque is tall enough for both;
 * else in the `heading` role (bold at F). The goal is `body` (regular at F).
 * Each wraps on its own within `TEXT_LINE_BUDGET.caption` lines (the plaque
 * from `computeLayout` holds both at once); nothing is clipped or shrunk. The
 * block is centred vertically.
 */
import { CELL_H, measureText, wrapText, type FontCut } from './art/font';
import { CAPTION_GAP, CAPTION_PAD_X, CAPTION_PAD_Y, TEXT_LINE_BUDGET, type Rect } from './art/layout';
import { TYPE_SCALE, setText, type TypeRole } from './art/typography';

/** The goal star is 7 x 7 cells; one cell is one font-scale step of art px. */
export const GOAL_ICON_CELLS = 7;
/** Art px between the goal star and the goal text. */
const ICON_GAP = 4;

/** One placed line of text, in art px. */
export interface CaptionLine {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface CaptionPlan {
  readonly title: readonly CaptionLine[];
  readonly goal: readonly CaptionLine[];
  /** The goal star's rect; its cell size is the goal scale. */
  readonly icon: Rect;
  /** Font scale of the title (F + 1 where it fits, else F). */
  readonly titleScale: number;
  /** Font scale of the goal (F). */
  readonly goalScale: number;
  /** The title's role: `title` at F + 1, `heading` at F. */
  readonly titleRole: TypeRole;
  /** The cut of the title (bold) and of the goal (regular). */
  readonly titleCut: FontCut;
  readonly goalCut: FontCut;
}

/** Art px a line of `role` advances at `scale`. */
const advance = (role: TypeRole, scale: number): number => TYPE_SCALE[role].line * scale;
/** Height of `n` lines of `role` at `scale`: the advances between them and the last cell. */
const blockH = (role: TypeRole, n: number, scale: number): number => (n <= 0 ? 0 : (n - 1) * advance(role, scale) + CELL_H * scale);

export function planCaption(plate: Rect, glyphScale: number, title: string, goal: string): CaptionPlan {
  const F = Math.max(1, Math.floor(glyphScale));
  const left = plate.x + CAPTION_PAD_X;
  const maxW = Math.max(1, plate.w - 2 * CAPTION_PAD_X);
  const innerH = plate.h - 2 * CAPTION_PAD_Y;
  const iconW = GOAL_ICON_CELLS * F;
  const goalX = left + iconW + ICON_GAP;
  const goalCut = TYPE_SCALE.body.cut;
  const goalLines = wrapText(goal, Math.max(1, maxW - iconW - ICON_GAP), F, goalCut);
  const goalH = blockH('body', goalLines.length, F);

  // The title one step larger when it still fits its budget and the plaque.
  let titleRole: TypeRole = 'heading';
  let titleScale = F;
  let titleLines = wrapText(title, maxW, F, TYPE_SCALE.heading.cut);
  const big = wrapText(title, maxW, F + 1, TYPE_SCALE.title.cut);
  if (big.length <= TEXT_LINE_BUDGET.caption && blockH('title', big.length, F + 1) + CAPTION_GAP + goalH <= innerH) {
    titleRole = 'title';
    titleScale = F + 1;
    titleLines = big;
  }
  const titleCut = TYPE_SCALE[titleRole].cut;
  const titleH = blockH(titleRole, titleLines.length, titleScale);

  const total = titleH + CAPTION_GAP + goalH;
  const top = plate.y + Math.max(CAPTION_PAD_Y, Math.floor((plate.h - total) / 2));
  const goalTop = top + titleH + CAPTION_GAP;

  const place = (lines: readonly string[], x: number, y0: number, role: TypeRole, scale: number): CaptionLine[] =>
    lines.map((text, i) => ({
      text,
      x,
      y: y0 + i * advance(role, scale),
      w: measureText(text, TYPE_SCALE[role].cut) * scale,
      h: CELL_H * scale,
    }));

  return {
    title: place(titleLines, left, top, titleRole, titleScale),
    goal: place(goalLines, goalX, goalTop, 'body', F),
    // The star sits on the goal's first line, centred on its cap height (cell rows 3-9).
    icon: { x: left, y: goalTop + Math.floor(((3 + 10) * F - iconW) / 2), w: iconW, h: iconW },
    titleScale,
    goalScale: F,
    titleRole,
    titleCut,
    goalCut,
  };
}

/** The hint or the empty-shelf message on the caption plaque, as placed lines in one role. */
export interface ShelfMessagePlan {
  readonly lines: readonly CaptionLine[];
  readonly role: TypeRole;
  readonly scale: number;
  readonly cut: FontCut;
}

/**
 * The home hint or the empty-shelf message on the caption plaque. It replaces the
 * title and the goal, so it may use their space together: the `title` role (bold
 * at F + 1) where it wraps within 2 x `TEXT_LINE_BUDGET.caption` balanced lines and
 * fits the plaque, else `body` at F; wrapped at the plaque's inner width, centred
 * across and down. Never sliced: the wrap-fit property test checks every line lies
 * on the plaque.
 */
export function planShelfMessage(plate: Rect, glyphScale: number, text: string): ShelfMessagePlan {
  const F = Math.max(1, Math.floor(glyphScale));
  const maxW = Math.max(1, plate.w - 2 * CAPTION_PAD_X);
  const innerH = plate.h - 2 * CAPTION_PAD_Y;
  const budget = 2 * TEXT_LINE_BUDGET.caption;
  const big = setText(text, { role: 'title', scale: F + 1, maxW, align: 'center', balance: true });
  const block =
    big.lines.length <= budget && big.h <= innerH ? big : setText(text, { role: 'body', scale: F, maxW, align: 'center', balance: true });
  const left = plate.x + CAPTION_PAD_X;
  const top = plate.y + Math.max(CAPTION_PAD_Y, Math.floor((plate.h - block.h) / 2));
  return {
    role: block.role,
    scale: block.scale,
    cut: block.cut,
    lines: block.lines.map((line) => ({ text: line.text, x: left + line.x, y: top + line.y, w: line.w, h: CELL_H * block.scale })),
  };
}

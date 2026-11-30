/**
 * Where the text on the bookcase caption plate goes. Pure: no Phaser, no DOM.
 * The console scene draws exactly this plan and the wrap-fit property test
 * checks it, so the tested text is the drawn text.
 *
 * The plate shows the highlighted cartridge's title and, below it, the therapy
 * goal with the goal icon beside its first line. Each wraps on its own within
 * `TEXT_LINE_BUDGET.caption` lines (the plate from `computeLayout` holds both
 * at once); nothing is clipped or shrunk. The block is centred vertically.
 */
import { GLYPH_H, measureText, wrapText } from './art/font';
import { CAPTION_GAP, CAPTION_PAD_X, CAPTION_PAD_Y, type Rect } from './art/layout';

/** The goal icon is 7 x 7 cells; one cell is one glyph-scale step of art px. */
export const GOAL_ICON_CELLS = 7;
/** Art px between the goal icon and the goal text. */
const ICON_GAP = 4;

/** One placed line of kiro8 text, in art px. */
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
  /** The goal icon's rect; its cell size is the glyph scale. */
  readonly icon: Rect;
}

export function planCaption(plate: Rect, glyphScale: number, title: string, goal: string): CaptionPlan {
  const F = Math.max(1, Math.floor(glyphScale));
  const lineH = GLYPH_H * F;
  const left = plate.x + CAPTION_PAD_X;
  const maxW = Math.max(1, plate.w - 2 * CAPTION_PAD_X);
  const iconW = GOAL_ICON_CELLS * F;
  const goalX = left + iconW + ICON_GAP;

  const titleLines = wrapText(title, maxW, F);
  const goalLines = wrapText(goal, Math.max(1, maxW - iconW - ICON_GAP), F);
  const blockH = (titleLines.length + goalLines.length) * lineH + CAPTION_GAP;
  const top = plate.y + Math.max(CAPTION_PAD_Y, Math.floor((plate.h - blockH) / 2));
  const goalTop = top + titleLines.length * lineH + CAPTION_GAP;

  const place = (lines: readonly string[], x: number, y0: number): CaptionLine[] =>
    lines.map((text, i) => ({ text, x, y: y0 + i * lineH, w: measureText(text) * F, h: lineH }));

  return {
    title: place(titleLines, left, top),
    goal: place(goalLines, goalX, goalTop),
    icon: { x: left, y: goalTop + Math.floor((lineH - iconW) / 2), w: iconW, h: iconW },
  };
}

/**
 * The empty-shelf message on the caption plate. It replaces the title and the
 * goal, so it may use their space together: up to 2 x `TEXT_LINE_BUDGET.caption`
 * lines, wrapped at the plate's inner width and centred vertically. Never
 * sliced: the wrap-fit property test checks every line lies on the plate.
 */
export function planShelfMessage(plate: Rect, glyphScale: number, text: string): readonly CaptionLine[] {
  const F = Math.max(1, Math.floor(glyphScale));
  const lineH = GLYPH_H * F;
  const left = plate.x + CAPTION_PAD_X;
  const lines = wrapText(text, Math.max(1, plate.w - 2 * CAPTION_PAD_X), F);
  const top = plate.y + Math.max(CAPTION_PAD_Y, Math.floor((plate.h - lines.length * lineH) / 2));
  return lines.map((line, i) => ({ text: line, x: left, y: top + i * lineH, w: measureText(line) * F, h: lineH }));
}

/**
 * The instruction plaque: where a game's how-to sentence and its icon go. Pure: no
 * Phaser, no DOM. The sentence never lies on the 320 x 240 TV picture: the layout
 * gives it its own region (`Layout.regions.instructions`: the caption plaque in the
 * room, a band above the TV or a column beside it on the big screen), fixed for the
 * whole game, and this module sets the sentence in it.
 *
 * In a wide region (a band, the caption plaque) the icon plate stands left of the
 * text; in a tall one (a column) above it. The sentence takes the largest role that
 * fits (display, then title, then heading, all bold; then body, regular), never under
 * the instruction scale (at least 20 CSS px, `bannerFontScale`), balanced over its
 * lines. The icon is about two lines of text tall (1x to 3x); it gives way first, and
 * where nothing else fits the plaque shows the text alone.
 */
import type { Rect } from './layout';
import { CELL_H, measureText, type FontCut } from './font';
import { SPACE, TYPE_SCALE, centreBlockY, setText, type TextBlock, type TypeRole } from './typography';
import { bannerFontScale } from './tv-menu-layout';

/** Art px from the plaque's edge to its content at the sides... */
export const INSTRUCTION_PAD_X = SPACE.s;
/** ...and at the top and bottom. */
export const INSTRUCTION_PAD_Y = 6;
/** The plaque's hard drop shadow (kept inside its region on the right and the bottom). */
export const INSTRUCTION_SHADOW = 2;
/** Art px between the icon plate and the text. */
export const INSTRUCTION_GAP = SPACE.s;
/** Art px of plate round the icon. */
export const ICON_PLATE_PAD = SPACE.xs;
/** The largest icon scale. */
export const INSTRUCTION_ICON_MAX = 3;

/** How the plaque stacks its icon and its text. */
export type InstructionArrangement = 'row' | 'column';

export interface InstructionPlan {
  /** The paper, inside the region (its shadow takes the last 2 px on the right and the bottom). */
  readonly plaque: Rect;
  readonly arrangement: InstructionArrangement;
  /** The dark plate under the icon, or null when the plaque shows the text alone. */
  readonly plate: Rect | null;
  /** The icon's scale and its top-left (inside the plate). */
  readonly iconScale: number;
  readonly iconX: number;
  readonly iconY: number;
  /** The set sentence and its top-left. */
  readonly text: TextBlock;
  readonly textX: number;
  readonly textY: number;
  /** False only when even the smallest setting runs past the plaque (never for a shipped sentence). */
  readonly fits: boolean;
}

/** The roles tried for the sentence, largest first, at the instruction scale `s`. */
function candidates(s: number): ReadonlyArray<readonly [TypeRole, number]> {
  return [
    ['display', s + 2],
    ['title', s + 1],
    ['heading', s],
    ['body', s],
  ];
}

/** The icon scale that makes it about two lines of text at `scale` tall (1..INSTRUCTION_ICON_MAX). */
export function instructionIconScale(iconH: number, scale: number): number {
  const h = Number.isFinite(iconH) && iconH > 0 ? iconH : 1;
  return Math.max(1, Math.min(INSTRUCTION_ICON_MAX, Math.round((2 * CELL_H * scale) / h)));
}

const widest = (block: TextBlock): number => Math.max(0, ...block.lines.map((line) => line.w));

/**
 * True when every word fits a line of `maxW` art px whole (or in the pieces its soft
 * hyphens allow, each with its hyphen), so wrapping never cuts a word between letters.
 */
export function wordsFit(text: string, maxW: number, scale: number, cut: FontCut): boolean {
  return text.split(' ').every((word) => {
    const pieces = word.split('\u00ad');
    return pieces.every((piece, i) => measureText(i < pieces.length - 1 ? `${piece}-` : piece, cut) * scale <= maxW);
  });
}

/**
 * Sets `sentence` with its `icon` (w x h art px at 1x; null: no icon) in `region` at
 * `cssPerArt` CSS px per art px.
 */
export function planInstruction(
  region: Rect,
  sentence: string,
  cssPerArt: number,
  icon: { readonly w: number; readonly h: number } | null,
): InstructionPlan {
  const plaque: Rect = {
    x: region.x,
    y: region.y,
    w: Math.max(0, region.w - INSTRUCTION_SHADOW),
    h: Math.max(0, region.h - INSTRUCTION_SHADOW),
  };
  const inner: Rect = {
    x: plaque.x + INSTRUCTION_PAD_X,
    y: plaque.y + INSTRUCTION_PAD_Y,
    w: Math.max(1, plaque.w - 2 * INSTRUCTION_PAD_X),
    h: Math.max(1, plaque.h - 2 * INSTRUCTION_PAD_Y),
  };
  const arrangement: InstructionArrangement = region.w >= region.h ? 'row' : 'column';
  const s = bannerFontScale(cssPerArt);

  type Try = { block: TextBlock; iconScale: number; plateW: number; plateH: number };
  const attempt = (role: TypeRole, scale: number, iconScale: number): Try | null => {
    const plateW = icon === null || iconScale === 0 ? 0 : icon.w * iconScale + 2 * ICON_PLATE_PAD;
    const plateH = icon === null || iconScale === 0 ? 0 : icon.h * iconScale + 2 * ICON_PLATE_PAD;
    const textW = arrangement === 'row' ? inner.w - (plateW > 0 ? plateW + INSTRUCTION_GAP : 0) : inner.w;
    if (textW < 1 || !wordsFit(sentence, textW, scale, TYPE_SCALE[role].cut)) return null;
    const block = setText(sentence, { role, scale, maxW: textW, align: arrangement === 'row' ? 'left' : 'center', balance: true });
    if (block.clipped || widest(block) > textW) return null;
    const fitsH =
      arrangement === 'row'
        ? block.h <= inner.h && plateH <= inner.h
        : plateW <= inner.w && block.h + (plateH > 0 ? plateH + INSTRUCTION_GAP : 0) <= inner.h;
    return fitsH ? { block, iconScale, plateW, plateH } : null;
  };

  let found: Try | null = null;
  outer: for (const [role, scale] of candidates(s)) {
    const wanted = icon === null ? 0 : instructionIconScale(icon.h, scale);
    for (let iconScale = wanted; iconScale >= (icon === null ? 0 : 1); iconScale--) {
      found = attempt(role, scale, iconScale);
      if (found !== null) break outer;
    }
  }
  // Text alone, at the instruction scale, when no icon fits beside it.
  if (found === null && icon !== null) found = attempt('heading', s, 0) ?? attempt('body', s, 0);
  const fits = found !== null;
  const chosen: Try = found ?? {
    block: setText(sentence, { role: 'body', scale: s, maxW: inner.w, align: 'center', balance: true }),
    iconScale: 0,
    plateW: 0,
    plateH: 0,
  };

  const { block, plateW, plateH, iconScale } = chosen;
  const hasIcon = plateW > 0 && icon !== null;
  let plate: Rect | null = null;
  let textX: number;
  let textY: number;
  if (arrangement === 'row') {
    // The icon and the text, as one group, centred in the plaque.
    const textW = widest(block);
    const groupW = (hasIcon ? plateW + INSTRUCTION_GAP : 0) + textW;
    const x0 = inner.x + Math.max(0, Math.floor((inner.w - groupW) / 2));
    if (hasIcon) plate = { x: x0, y: inner.y + Math.floor((inner.h - plateH) / 2), w: plateW, h: plateH };
    textX = x0 + (hasIcon ? plateW + INSTRUCTION_GAP : 0);
    textY = centreBlockY(block, inner.y, inner.h);
  } else {
    // The icon over the text, both centred.
    const groupH = (hasIcon ? plateH + INSTRUCTION_GAP : 0) + block.h;
    const y0 = inner.y + Math.max(0, Math.floor((inner.h - groupH) / 2));
    if (hasIcon) plate = { x: inner.x + Math.floor((inner.w - plateW) / 2), y: y0, w: plateW, h: plateH };
    textX = inner.x;
    textY = y0 + (hasIcon ? plateH + INSTRUCTION_GAP : 0);
  }
  return {
    plaque,
    arrangement,
    plate,
    iconScale: hasIcon ? iconScale : 0,
    iconX: plate === null ? 0 : plate.x + ICON_PLATE_PAD,
    iconY: plate === null ? 0 : plate.y + ICON_PLATE_PAD,
    text: block,
    textX,
    textY,
    fits,
  };
}

export interface NamePlaquePlan {
  readonly plaque: Rect;
  /** The game's name (title or heading, bold) and its top-left. */
  readonly name: TextBlock;
  readonly nameX: number;
  readonly nameY: number;
  /** The therapy goal (body) under it, or null where it does not fit. */
  readonly goal: TextBlock | null;
  readonly goalX: number;
  readonly goalY: number;
}

/**
 * The instruction region before and after a game on the big screen: the game's name (the
 * title role where it fits, else the heading) and, under it, its therapy goal (body), both
 * centred; the goal is left out where it does not fit.
 */
export function planNamePlaque(region: Rect, name: string, goal: string, cssPerArt: number): NamePlaquePlan {
  const plaque: Rect = {
    x: region.x,
    y: region.y,
    w: Math.max(0, region.w - INSTRUCTION_SHADOW),
    h: Math.max(0, region.h - INSTRUCTION_SHADOW),
  };
  const inner: Rect = {
    x: plaque.x + INSTRUCTION_PAD_X,
    y: plaque.y + INSTRUCTION_PAD_Y,
    w: Math.max(1, plaque.w - 2 * INSTRUCTION_PAD_X),
    h: Math.max(1, plaque.h - 2 * INSTRUCTION_PAD_Y),
  };
  const s = bannerFontScale(cssPerArt);
  const set = (text: string, role: TypeRole, scale: number): TextBlock | null =>
    wordsFit(text, inner.w, scale, TYPE_SCALE[role].cut)
      ? setText(text, { role, scale, maxW: inner.w, align: 'center', balance: true })
      : null;
  const names: ReadonlyArray<readonly [TypeRole, number]> = [['title', s + 1], ['heading', s]];
  let chosen: { name: TextBlock; goal: TextBlock | null } | null = null;
  for (const withGoal of [true, false]) {
    for (const [role, scale] of names) {
      const nameBlock = set(name, role, scale);
      if (nameBlock === null) continue;
      const goalBlock = withGoal ? set(goal, 'body', s) : null;
      if (withGoal && goalBlock === null) continue;
      const h = nameBlock.h + (goalBlock === null ? 0 : INSTRUCTION_GAP + goalBlock.h);
      if (h <= inner.h) {
        chosen = { name: nameBlock, goal: goalBlock };
        break;
      }
    }
    if (chosen !== null) break;
  }
  const result = chosen ?? { name: setText(name, { role: 'heading', scale: s, maxW: inner.w, align: 'center', balance: true }), goal: null };
  const total = result.name.h + (result.goal === null ? 0 : INSTRUCTION_GAP + result.goal.h);
  const nameY = inner.y + Math.max(0, Math.floor((inner.h - total) / 2));
  return {
    plaque,
    name: result.name,
    nameX: inner.x,
    nameY,
    goal: result.goal,
    goalX: inner.x,
    goalY: nameY + result.name.h + INSTRUCTION_GAP,
  };
}

/**
 * The instruction plaque: where a game's how-to sentence, its icon and the read-aloud key
 * go. Pure: no Phaser, no DOM. The sentence never lies on the 320 x 240 TV picture: the
 * layout gives it its own region (`Layout.regions.instructions`: the caption plaque in the
 * room, a compact strip under the TV or a column beside it on the big screen), fixed for
 * the whole game, and this module sets the sentence in it.
 *
 * Two styles (`instructionStyle`). Compact (the big screen's strip under the TV, and every
 * big-screen region on a phone): the sentence in the body role at the base scale (at least
 * 16 CSS px), the icon at 1x, so the game stays the biggest thing on the screen. Full (the
 * caption plaque in the room, the column beside the TV on a desktop): the largest role that
 * fits (display, then title, then heading, all bold; then body), never under the instruction
 * scale (at least 20 CSS px, `bannerFontScale`), the icon about two lines of text tall (1x
 * to 3x). Every sentence is balanced over its lines and no word is cut.
 *
 * In a wide region (the strip, the caption plaque) the icon plate stands left of the text
 * and the read-aloud key at the right end, or, in a narrow strip, under the icon
 * (`instructionStrip`); in a tall one (a column) the icon and the key stand side by side
 * over the text. The icon gives way first; where nothing else fits the plaque shows the
 * text alone. The key is at least 44 CSS px (`readKeySide`).
 */
import { instructionStrip, readKeySide, type Layout, type Rect } from './layout';
import { CELL_H, measureText, type FontCut } from './font';
import { SPACE, TYPE_SCALE, baseFontScale, centreBlockY, setText, type TextBlock, type TypeRole } from './typography';
import { bannerFontScale } from './tv-menu-layout';

/** Art px from the plaque's edge to its content at the sides... */
export const INSTRUCTION_PAD_X = SPACE.s;
/** ...and at the top and bottom. */
export const INSTRUCTION_PAD_Y = 6;
/** The plaque's hard drop shadow (kept inside its region on the right and the bottom). */
export const INSTRUCTION_SHADOW = 2;
/** Art px between the icon plate, the text and the read-aloud key. */
export const INSTRUCTION_GAP = SPACE.s;
/** Art px between the icon plate and the read-aloud key stacked under it. */
export const INSTRUCTION_STACK_GAP = SPACE.xs;
/** Art px of plate round the icon. */
export const ICON_PLATE_PAD = SPACE.xs;
/** The largest icon scale. */
export const INSTRUCTION_ICON_MAX = 3;

/** How the plaque stacks its icon, its key and its text. */
export type InstructionArrangement = 'row' | 'column';

/** Compact: body text and a 1x icon (the strip under the TV, a phone). Full: the largest role that fits. */
export type InstructionStyle = 'compact' | 'full';

/**
 * The style of the instructions for a layout: compact on the big screen's strip under the TV
 * and on every big-screen region of a phone; full on the caption plaque in the room and in
 * the column beside the TV on a desktop.
 */
export function instructionStyle(layout: Pick<Layout, 'theatre' | 'instructionsAt' | 'phone'>): InstructionStyle {
  return layout.theatre && (layout.instructionsAt === 'below' || layout.phone) ? 'compact' : 'full';
}

export interface InstructionOptions {
  /** Compact or full (default full). */
  readonly style?: InstructionStyle;
  /** Keep room for the read-aloud key (default true). */
  readonly readKey?: boolean;
}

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
  /** The read-aloud key (at least 44 CSS px), or null when it was not asked for or nothing leaves room. */
  readonly readKey: Rect | null;
  /** The set sentence and its top-left. */
  readonly text: TextBlock;
  readonly textX: number;
  readonly textY: number;
  /** False only when even the smallest setting runs past the plaque (never for a shipped sentence). */
  readonly fits: boolean;
}

/** The roles tried for the sentence, largest first: full at the instruction scale `s`, compact the body at `s`. */
function candidates(style: InstructionStyle, s: number): ReadonlyArray<readonly [TypeRole, number]> {
  if (style === 'compact') return [['body', s]];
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
 * Sets `sentence` with its `icon` (w x h art px at 1x; null: no icon) and the read-aloud key
 * in `region` at `cssPerArt` CSS px per art px.
 */
export function planInstruction(
  region: Rect,
  sentence: string,
  cssPerArt: number,
  icon: { readonly w: number; readonly h: number } | null,
  options: InstructionOptions = {},
): InstructionPlan {
  const style: InstructionStyle = options.style ?? 'full';
  const wantKey = options.readKey !== false;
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
  const s = style === 'compact' ? baseFontScale(cssPerArt) : bannerFontScale(cssPerArt);
  // A row puts the key at its right end, or stacks it under the icon at the left: a compact
  // strip as the layout says (`instructionStrip`), a full plaque where the ends leave too little room.
  const stackings: readonly boolean[] =
    arrangement !== 'row' ? [false] : style === 'compact' ? [instructionStrip(region.w, s, cssPerArt).stacked] : [false, true];
  const keySide = readKeySide(cssPerArt);

  type Try = { block: TextBlock; iconScale: number; plateW: number; plateH: number; key: number; stacked: boolean };
  const attemptWith = (role: TypeRole, scale: number, iconScale: number, key: number, stacked: boolean): Try | null => {
    const plateW = icon === null || iconScale === 0 ? 0 : icon.w * iconScale + 2 * ICON_PLATE_PAD;
    const plateH = icon === null || iconScale === 0 ? 0 : icon.h * iconScale + 2 * ICON_PLATE_PAD;
    let textW: number;
    let fitsH: (h: number) => boolean;
    if (arrangement === 'row') {
      const side = stacked
        ? Math.max(plateW, key) > 0 ? Math.max(plateW, key) + INSTRUCTION_GAP : 0
        : (plateW > 0 ? plateW + INSTRUCTION_GAP : 0) + (key > 0 ? key + INSTRUCTION_GAP : 0);
      const sideH = stacked ? plateH + (plateH > 0 && key > 0 ? INSTRUCTION_STACK_GAP : 0) + key : Math.max(plateH, key);
      textW = inner.w - side;
      fitsH = (h) => h <= inner.h && sideH <= inner.h;
    } else {
      // The icon and the key side by side over the text.
      const topW = plateW + key + (plateW > 0 && key > 0 ? INSTRUCTION_GAP : 0);
      const topH = Math.max(plateH, key);
      textW = inner.w;
      fitsH = (h) => topW <= inner.w && h + (topH > 0 ? topH + INSTRUCTION_GAP : 0) <= inner.h;
    }
    if (textW < 1 || !wordsFit(sentence, textW, scale, TYPE_SCALE[role].cut)) return null;
    const block = setText(sentence, { role, scale, maxW: textW, align: arrangement === 'row' ? 'left' : 'center', balance: true });
    if (block.clipped || widest(block) > textW) return null;
    return fitsH(block.h) ? { block, iconScale, plateW, plateH, key, stacked } : null;
  };
  const attempt = (role: TypeRole, scale: number, iconScale: number, key: number): Try | null => {
    for (const stacked of stackings) {
      const found = attemptWith(role, scale, iconScale, key, stacked);
      if (found !== null) return found;
    }
    return null;
  };

  const roles = candidates(style, s);
  const lowest = icon === null ? 0 : 1;
  let found: Try | null = null;
  // With the key first; without it only where nothing else leaves room.
  for (const key of wantKey ? [keySide, 0] : [0]) {
    outer: for (const [role, scale] of roles) {
      const wanted = icon === null ? 0 : style === 'compact' ? 1 : instructionIconScale(icon.h, scale);
      for (let iconScale = wanted; iconScale >= lowest; iconScale--) {
        found = attempt(role, scale, iconScale, key);
        if (found !== null) break outer;
      }
    }
    // Text alone (and the key), at the instruction scale, when no icon fits beside it.
    if (found === null && icon !== null) {
      found = style === 'compact' ? attempt('body', s, 0, key) : (attempt('heading', s, 0, key) ?? attempt('body', s, 0, key));
    }
    if (found !== null) break;
  }
  const fits = found !== null;
  const chosen: Try = found ?? {
    block: setText(sentence, { role: 'body', scale: s, maxW: inner.w, align: 'center', balance: true }),
    iconScale: 0,
    plateW: 0,
    plateH: 0,
    key: 0,
    stacked: false,
  };

  const { block, plateW, plateH, iconScale, key, stacked } = chosen;
  const hasIcon = plateW > 0 && icon !== null;
  let paper = plaque;
  let plate: Rect | null = null;
  let readKey: Rect | null = null;
  let textX: number;
  let textY: number;
  if (arrangement === 'row' && stacked) {
    // The icon over the key at the left, one width (the icon centred on its plate), the text beside them.
    const colW = Math.max(plateW, key);
    const stackH = plateH + (hasIcon && key > 0 ? INSTRUCTION_STACK_GAP : 0) + key;
    const y0 = inner.y + Math.max(0, Math.floor((inner.h - stackH) / 2));
    if (hasIcon) plate = { x: inner.x, y: y0, w: colW, h: plateH };
    if (key > 0) readKey = { x: inner.x + Math.floor((colW - key) / 2), y: y0 + stackH - key, w: key, h: key };
    textX = inner.x + (colW > 0 ? colW + INSTRUCTION_GAP : 0);
    textY = centreBlockY(block, inner.y, inner.h);
  } else if (arrangement === 'row') {
    // The icon and the text as one group, centred in the room the key leaves; the key at the right end.
    const roomW = inner.w - (key > 0 ? key + INSTRUCTION_GAP : 0);
    const textW = widest(block);
    const groupW = (hasIcon ? plateW + INSTRUCTION_GAP : 0) + textW;
    const x0 = inner.x + Math.max(0, Math.floor((roomW - groupW) / 2));
    if (hasIcon) plate = { x: x0, y: inner.y + Math.floor((inner.h - plateH) / 2), w: plateW, h: plateH };
    if (key > 0) readKey = { x: inner.x + inner.w - key, y: inner.y + Math.floor((inner.h - key) / 2), w: key, h: key };
    textX = x0 + (hasIcon ? plateW + INSTRUCTION_GAP : 0);
    textY = centreBlockY(block, inner.y, inner.h);
  } else {
    // The icon and the key side by side over the text, all centred.
    const topW = (hasIcon ? plateW : 0) + key + (hasIcon && key > 0 ? INSTRUCTION_GAP : 0);
    const topH = Math.max(hasIcon ? plateH : 0, key);
    const groupH = (topH > 0 ? topH + INSTRUCTION_GAP : 0) + block.h;
    let y0 = inner.y + Math.max(0, Math.floor((inner.h - groupH) / 2));
    if (style === 'compact' && fits) {
      // A compact column is only as tall as what it holds, in the middle of its region.
      const h = Math.min(plaque.h, groupH + 2 * INSTRUCTION_PAD_Y);
      paper = { x: plaque.x, y: plaque.y + Math.floor((plaque.h - h) / 2), w: plaque.w, h };
      y0 = paper.y + INSTRUCTION_PAD_Y;
    }
    const x0 = inner.x + Math.floor((inner.w - topW) / 2);
    if (hasIcon) plate = { x: x0, y: y0 + Math.floor((topH - plateH) / 2), w: plateW, h: plateH };
    if (key > 0) readKey = { x: x0 + topW - key, y: y0 + Math.floor((topH - key) / 2), w: key, h: key };
    textX = inner.x;
    textY = y0 + (topH > 0 ? topH + INSTRUCTION_GAP : 0);
  }
  return {
    plaque: paper,
    arrangement,
    plate,
    iconScale: hasIcon ? iconScale : 0,
    // The icon in the middle of its plate.
    iconX: plate === null || icon === null ? 0 : plate.x + Math.floor((plate.w - icon.w * iconScale) / 2),
    iconY: plate === null || icon === null ? 0 : plate.y + Math.floor((plate.h - icon.h * iconScale) / 2),
    readKey,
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

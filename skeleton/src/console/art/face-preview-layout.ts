/**
 * Where the face preview goes while a child plays with the face: a small mirrored
 * picture of the front camera, a meter of the gesture and a status line ("Face
 * found" / "Move into the camera view"). Pure: no Phaser, no DOM. Never on the
 * 320 x 240 TV picture.
 *
 * - Big screen: it shares the instruction region with the instruction plaque. In a
 *   column beside the TV it takes the bottom of the column (the picture as wide as
 *   the column allows); in a band above the TV it takes the right end of the band.
 *   The instruction plaque keeps the rest, always room for three lines of its
 *   sentence (a column) or more than half the band.
 * - The room (big screen off): it stands in the room's window where there is one
 *   (the plaque by the shelf keeps the instructions), else at the right end of the
 *   caption plaque's region.
 *
 * The picture is 4:3 in whole art px (the camera image is drawn at the art grid, so
 * it reads as a 16-bit picture). Status lines are body text at the base scale,
 * wrapped within `FACE_PREVIEW_TEXT_LINES` lines.
 */
import { CELL_H } from './font';
import type { Layout, Rect } from './layout';
import { INSTRUCTION_PAD_Y, INSTRUCTION_SHADOW } from './instruction-layout';
import { SPACE, TYPE_SCALE, setText } from './typography';
import { bannerFontScale } from './tv-menu-layout';

/** The paper's outline (1) and the padding round its content. */
export const FACE_PREVIEW_PAD = SPACE.xs;
/** The hard drop shadow, kept inside the preview's rect on the right and the bottom. */
export const FACE_PREVIEW_SHADOW = 2;
/** Art px between the picture, the meter and the text. */
export const FACE_PREVIEW_GAP = SPACE.xs;
/** The meter's height (outline included). */
export const FACE_METER_H = 6;
/** The status line wraps within this many lines. */
export const FACE_PREVIEW_TEXT_LINES = 3;
/** Art px between the preview and the instruction plaque. */
export const FACE_PREVIEW_SPACING = SPACE.xs;
/** The smallest picture worth showing (art px wide). */
export const FACE_PICTURE_MIN_W = 32;
/** The status lines (I18n keys), in the order the preview may show them: the layout fits every one. */
export const FACE_STATUS_KEYS: readonly string[] = Object.freeze([
  'face.status.starting',
  'face.status.loading',
  'face.status.searching',
  'face.status.found',
]);
/** A band keeps at least this share of its width for the instructions. */
const BAND_KEEP = 0.55;

/** How the preview stacks its parts: the picture over the meter and text, or beside them. */
export type FacePreviewArrangement = 'stack' | 'side';

export interface FacePreviewPlan {
  /** The preview's rect (its paper plus the shadow on the right and the bottom). */
  readonly box: Rect;
  /** The paper (the box without its shadow). */
  readonly paper: Rect;
  readonly arrangement: FacePreviewArrangement;
  /** The mirrored camera picture, 4:3. */
  readonly picture: Rect;
  /** The meter of the gesture. */
  readonly meter: Rect;
  /** The status line's rect (the text is set in it, body at `textScale`). */
  readonly text: Rect;
  readonly textScale: number;
  /** What remains of the instruction region for the instruction plaque. */
  readonly instructions: Rect;
}

type LayoutLike = Pick<Layout, 'theatre' | 'instructionsAt' | 'regions' | 'cssPerArt' | 'glyphScale'>;

const rect = (x: number, y: number, w: number, h: number): Rect => ({
  x: Math.round(x),
  y: Math.round(y),
  w: Math.max(0, Math.round(w)),
  h: Math.max(0, Math.round(h)),
});

/** The height of the longest status, set as body at `scale` in `w` art px (at most FACE_PREVIEW_TEXT_LINES lines). */
function textHeight(texts: readonly string[], scale: number, w: number): number {
  const line = TYPE_SCALE.body.line * scale;
  let lines = 1;
  for (const text of texts) {
    const block = setText(text, { role: 'body', scale, maxW: Math.max(1, w), balance: true });
    lines = Math.max(lines, Math.min(FACE_PREVIEW_TEXT_LINES, block.lines.length));
  }
  return (lines - 1) * line + CELL_H * scale;
}

/** True when every status wraps within `maxLines` lines of `w` art px. */
function textFits(texts: readonly string[], scale: number, w: number, maxLines: number = FACE_PREVIEW_TEXT_LINES): boolean {
  return texts.every((text) => {
    const block = setText(text, { role: 'body', scale, maxW: Math.max(1, w), balance: true });
    return block.lines.length <= maxLines && block.lines.every((l) => l.w <= w);
  });
}

const frame = 1 + FACE_PREVIEW_PAD; // outline and padding on each side

/** A stacked preview of outer width `w` at (x, y): the picture over the meter over the text. */
function stackAt(x: number, y: number, w: number, picW: number, texts: readonly string[], scale: number): Omit<FacePreviewPlan, 'instructions'> {
  const paperW = w - FACE_PREVIEW_SHADOW;
  const innerW = paperW - 2 * frame;
  const picH = Math.round((picW * 3) / 4);
  const textH = textHeight(texts, scale, innerW);
  const paperH = 2 * frame + picH + FACE_PREVIEW_GAP + FACE_METER_H + FACE_PREVIEW_GAP + textH;
  const innerX = x + frame;
  const top = y + frame;
  return {
    box: rect(x, y, w, paperH + FACE_PREVIEW_SHADOW),
    paper: rect(x, y, paperW, paperH),
    arrangement: 'stack',
    picture: rect(innerX + Math.floor((innerW - picW) / 2), top, picW, picH),
    meter: rect(innerX, top + picH + FACE_PREVIEW_GAP, innerW, FACE_METER_H),
    text: rect(innerX, top + picH + FACE_PREVIEW_GAP + FACE_METER_H + FACE_PREVIEW_GAP, innerW, textH),
    textScale: scale,
  };
}

/** The outer height of a stacked preview with a picture `picW` wide, in outer width `w`. */
function stackHeight(w: number, picW: number, texts: readonly string[], scale: number): number {
  return stackAt(0, 0, w, picW, texts, scale).box.h;
}

/** A side preview of outer height `h` at (x, y): the picture on the left, the meter and the text on its right. */
function sideAt(x: number, y: number, h: number, picH: number, textW: number, texts: readonly string[], scale: number): Omit<FacePreviewPlan, 'instructions'> {
  const picW = Math.round((picH * 4) / 3);
  const paperH = h - FACE_PREVIEW_SHADOW;
  const innerH = paperH - 2 * frame;
  const paperW = 2 * frame + picW + FACE_PREVIEW_GAP + textW;
  const top = y + frame;
  const right = x + frame + picW + FACE_PREVIEW_GAP;
  const textH = Math.min(textHeight(texts, scale, textW), Math.max(0, innerH - FACE_METER_H - FACE_PREVIEW_GAP));
  const block = FACE_METER_H + FACE_PREVIEW_GAP + textH;
  const blockY = top + Math.max(0, Math.floor((innerH - block) / 2));
  return {
    box: rect(x, y, paperW + FACE_PREVIEW_SHADOW, h),
    paper: rect(x, y, paperW, paperH),
    arrangement: 'side',
    picture: rect(x + frame, top + Math.floor((innerH - picH) / 2), picW, picH),
    meter: rect(right, blockY, textW, FACE_METER_H),
    text: rect(right, blockY + FACE_METER_H + FACE_PREVIEW_GAP, textW, textH),
    textScale: scale,
  };
}

/** The narrowest text column (from 40 art px up) where every status fits `maxLines` lines, or null. */
function sideTextWidth(texts: readonly string[], scale: number, maxW: number, maxLines: number): number | null {
  for (let w = 40 * scale; w <= maxW; w += 4) if (textFits(texts, scale, w, maxLines)) return w;
  return null;
}

/** The preview in a column (beside the TV): the bottom of the column; the plaque keeps three lines of its sentence. */
function inColumn(region: Rect, texts: readonly string[], scale: number, cssPerArt: number): FacePreviewPlan | null {
  const s = bannerFontScale(cssPerArt);
  const keep = 3 * TYPE_SCALE.heading.line * s + 2 * INSTRUCTION_PAD_Y + INSTRUCTION_SHADOW;
  const room = region.h - keep - FACE_PREVIEW_SPACING;
  const innerW = region.w - FACE_PREVIEW_SHADOW - 2 * frame;
  if (!textFits(texts, scale, innerW)) return null;
  for (let picW = innerW; picW >= FACE_PICTURE_MIN_W; picW -= 4) {
    if (stackHeight(region.w, picW, texts, scale) > room) continue;
    const h = stackHeight(region.w, picW, texts, scale);
    const plan = stackAt(region.x, region.y + region.h - h, region.w, picW, texts, scale);
    const instructions = rect(region.x, region.y, region.w, region.h - h - FACE_PREVIEW_SPACING);
    return { ...plan, instructions };
  }
  return null;
}

/** The preview at the right end of a band (above the TV, or the caption region): the larger of a stacked or a side preview. */
function inBand(region: Rect, texts: readonly string[], scale: number): FacePreviewPlan | null {
  const maxW = Math.floor(region.w * (1 - BAND_KEEP)) - FACE_PREVIEW_SPACING;
  let best: Omit<FacePreviewPlan, 'instructions'> | null = null;
  const area = (p: Omit<FacePreviewPlan, 'instructions'>): number => p.picture.w * p.picture.h;
  // Stacked: as wide as the band allows, the picture as large as the band's height allows.
  for (let w = maxW; w >= FACE_PICTURE_MIN_W + 2 * frame + FACE_PREVIEW_SHADOW; w -= 4) {
    const innerW = w - FACE_PREVIEW_SHADOW - 2 * frame;
    if (!textFits(texts, scale, innerW)) break;
    let found: Omit<FacePreviewPlan, 'instructions'> | null = null;
    for (let picW = innerW; picW >= FACE_PICTURE_MIN_W; picW -= 4) {
      if (stackHeight(w, picW, texts, scale) <= region.h) {
        found = stackAt(region.x + region.w - w, region.y, w, picW, texts, scale);
        break;
      }
    }
    if (found !== null && (best === null || area(found) > area(best))) best = found;
    if (found !== null) break;
  }
  // Side by side: the picture as tall as the band, the text beside it in as many lines as the band holds.
  const innerH = region.h - FACE_PREVIEW_SHADOW - 2 * frame;
  const lineH = TYPE_SCALE.body.line * scale;
  const maxLines = Math.min(FACE_PREVIEW_TEXT_LINES, Math.floor((innerH - FACE_METER_H - FACE_PREVIEW_GAP - CELL_H * scale) / lineH) + 1);
  const textW = maxLines >= 1 ? sideTextWidth(texts, scale, maxW, maxLines) : null;
  if (textW !== null) {
    for (let picH = innerH; picH >= Math.round((FACE_PICTURE_MIN_W * 3) / 4); picH -= 3) {
      const picW = Math.round((picH * 4) / 3);
      const width = 2 * frame + picW + FACE_PREVIEW_GAP + textW + FACE_PREVIEW_SHADOW;
      if (width > maxW) continue;
      const side = sideAt(region.x + region.w - width, region.y, region.h, picH, textW, texts, scale);
      if (best === null || area(side) > area(best)) best = side;
      break;
    }
  }
  if (best === null) return null;
  const instructions = rect(region.x, region.y, best.box.x - FACE_PREVIEW_SPACING - region.x, region.h);
  return { ...best, instructions };
}

/** The preview in the room's window: stacked and centred in it; the instructions keep their region. */
function inWindow(room: Rect, instructions: Rect, texts: readonly string[], scale: number): FacePreviewPlan | null {
  const w = room.w;
  const innerW = w - FACE_PREVIEW_SHADOW - 2 * frame;
  if (!textFits(texts, scale, innerW)) return null;
  for (let picW = innerW; picW >= FACE_PICTURE_MIN_W; picW -= 4) {
    const h = stackHeight(w, picW, texts, scale);
    if (h > room.h) continue;
    const plan = stackAt(room.x, room.y + Math.floor((room.h - h) / 2), w, picW, texts, scale);
    return { ...plan, instructions };
  }
  return null;
}

/**
 * Where the face preview goes in `layout`, with `texts` (every status line it may show,
 * in the current language) fitting it; null when there is no room (the game then shows
 * no preview, and the instructions keep their whole region).
 */
export function planFacePreview(layout: LayoutLike, texts: readonly string[]): FacePreviewPlan | null {
  const region = layout.regions.instructions;
  const scale = Math.max(1, layout.glyphScale);
  if (region.w <= 0 || region.h <= 0) return null;
  if (layout.theatre) {
    if (layout.instructionsAt === 'beside') return inColumn(region, texts, scale, layout.cssPerArt);
    return inBand(region, texts, scale);
  }
  const pane = layout.regions.window;
  if (pane.w >= 80 && pane.h >= 80) {
    const plan = inWindow(pane, region, texts, scale);
    if (plan !== null) return plan;
  }
  return inBand(region, texts, scale);
}

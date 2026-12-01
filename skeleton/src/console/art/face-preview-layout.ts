/**
 * Where the face preview goes while a child plays with the face: a small mirrored
 * picture of the front camera, a meter of the gesture and, where there is room, a status
 * line ("Face found", "Move into the camera view"). Pure: no Phaser, no DOM. Never on
 * the 320 x 240 TV picture, and it never makes the TV smaller: it shares the instruction
 * region the layout already has.
 *
 * - The compact strip under the TV (portrait screens, 4:3 tablets): the picture with an
 *   upright meter beside it at the right end of the strip, as tall as the strip, next to
 *   the read-aloud key; no status line (the instruction plaque says "Move into the camera
 *   view" instead of its sentence while no face is found). The strip keeps its height.
 * - A compact column beside the TV (landscape phones): the picture over its meter at the
 *   bottom of the column, no status line either; the compact plaque keeps the top.
 * - The full column beside the TV (desktops): the picture, the meter and the status line
 *   at the bottom of the column.
 * - The room (big screen off): in the room's window where there is one (the plaque by the
 *   shelf keeps the instructions), else at the right end of the caption plaque's region.
 *
 * Wherever it goes, the instruction plaque keeps the rest of the region, and the caller's
 * `fits` says whether its sentence (and, with no status line in the preview, every status
 * line as its sentence) still fits there; the picture is the largest that leaves that.
 * The picture is 4:3 in whole art px (the camera image is drawn at the art grid, so it
 * reads as a 16-bit picture). Status lines are body text at the base scale.
 */
import { CELL_H } from './font';
import type { Layout, Rect } from './layout';
import { instructionStyle } from './instruction-layout';
import { SPACE, TYPE_SCALE, setText } from './typography';

/** The paper's outline (1) and the padding round its content. */
export const FACE_PREVIEW_PAD = SPACE.xs;
/** The hard drop shadow, kept inside the preview's rect on the right and the bottom. */
export const FACE_PREVIEW_SHADOW = 2;
/** Art px between the picture, the meter and the text. */
export const FACE_PREVIEW_GAP = SPACE.xs;
/** The meter's thickness (outline included): its height under the picture, its width beside it. */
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
  'face.status.count3',
  'face.status.count2',
  'face.status.count1',
]);
/** A strip or a band keeps at least this share of its width for the instructions. */
const BAND_KEEP = 0.55;

/**
 * How the preview holds its parts: `stack` the picture over the meter (and the text),
 * `side` the picture beside the meter and the text, `strip` the picture beside an upright
 * meter (the compact strip under the TV).
 */
export type FacePreviewArrangement = 'stack' | 'side' | 'strip';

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
  /** True: the meter stands upright beside the picture and fills from the bottom. */
  readonly meterUpright: boolean;
  /** The status line's rect (body at `textScale`), or null: the instruction plaque shows the status instead. */
  readonly text: Rect | null;
  readonly textScale: number;
  /** What remains of the instruction region for the instruction plaque. */
  readonly instructions: Rect;
}

/**
 * True when the instruction plaque still fits `region`: its sentence, and with `withStatus`
 * also every status line as its sentence (the preview then has no status line of its own).
 */
export type InstructionFit = (region: Rect, withStatus: boolean) => boolean;

type LayoutLike = Pick<Layout, 'theatre' | 'instructionsAt' | 'regions' | 'cssPerArt' | 'glyphScale' | 'phone'>;
type Part = Omit<FacePreviewPlan, 'instructions'>;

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

/** A stacked preview of outer width `w` at (x, y): the picture over the meter (over the text, with `texts`). */
function stackAt(x: number, y: number, w: number, picW: number, texts: readonly string[] | null, scale: number): Part {
  const paperW = w - FACE_PREVIEW_SHADOW;
  const innerW = paperW - 2 * frame;
  const picH = Math.round((picW * 3) / 4);
  const textH = texts === null ? 0 : textHeight(texts, scale, innerW);
  const paperH = 2 * frame + picH + FACE_PREVIEW_GAP + FACE_METER_H + (texts === null ? 0 : FACE_PREVIEW_GAP + textH);
  const innerX = x + frame;
  const top = y + frame;
  return {
    box: rect(x, y, w, paperH + FACE_PREVIEW_SHADOW),
    paper: rect(x, y, paperW, paperH),
    arrangement: 'stack',
    picture: rect(innerX + Math.floor((innerW - picW) / 2), top, picW, picH),
    meter: rect(innerX, top + picH + FACE_PREVIEW_GAP, innerW, FACE_METER_H),
    meterUpright: false,
    text: texts === null ? null : rect(innerX, top + picH + FACE_PREVIEW_GAP + FACE_METER_H + FACE_PREVIEW_GAP, innerW, textH),
    textScale: scale,
  };
}

/** A side preview of outer height `h` at (x, y): the picture on the left, the meter and the text on its right. */
function sideAt(x: number, y: number, h: number, picH: number, textW: number, texts: readonly string[], scale: number): Part {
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
    meterUpright: false,
    text: rect(right, blockY + FACE_METER_H + FACE_PREVIEW_GAP, textW, textH),
    textScale: scale,
  };
}

/** A strip preview of outer height `h` at (x, y): the picture with an upright meter at its right, no text. */
function stripAt(x: number, y: number, h: number, picH: number, scale: number): Part {
  const picW = Math.round((picH * 4) / 3);
  const paperH = h - FACE_PREVIEW_SHADOW;
  const innerH = paperH - 2 * frame;
  const paperW = 2 * frame + picW + FACE_PREVIEW_GAP + FACE_METER_H;
  const top = y + frame + Math.max(0, Math.floor((innerH - picH) / 2));
  return {
    box: rect(x, y, paperW + FACE_PREVIEW_SHADOW, h),
    paper: rect(x, y, paperW, paperH),
    arrangement: 'strip',
    picture: rect(x + frame, top, picW, picH),
    meter: rect(x + frame + picW + FACE_PREVIEW_GAP, top, FACE_METER_H, picH),
    meterUpright: true,
    text: null,
    textScale: scale,
  };
}

/** The outer width of a strip preview with a picture `picH` tall. */
const stripWidth = (picH: number): number => 2 * frame + Math.round((picH * 4) / 3) + FACE_PREVIEW_GAP + FACE_METER_H + FACE_PREVIEW_SHADOW;

/** The preview in the compact strip under the TV: the right end, as tall as the strip; the strip keeps its height. */
function inStrip(region: Rect, scale: number, fits: InstructionFit): FacePreviewPlan | null {
  const maxW = Math.floor(region.w * (1 - BAND_KEEP)) - FACE_PREVIEW_SPACING;
  const innerH = region.h - FACE_PREVIEW_SHADOW - 2 * frame;
  for (let picH = innerH; Math.round((picH * 4) / 3) >= FACE_PICTURE_MIN_W; picH--) {
    const w = stripWidth(picH);
    if (w > maxW) continue;
    const instructions = rect(region.x, region.y, region.w - w - FACE_PREVIEW_SPACING, region.h);
    if (!fits(instructions, true)) continue;
    return { ...stripAt(region.x + region.w - w, region.y, region.h, picH, scale), instructions };
  }
  return null;
}

/**
 * The preview at the bottom of a column beside the TV, the picture as large as leaves the
 * plaque its room above: with a status line (`texts`) in a full column, without in a compact one.
 */
function inColumn(region: Rect, texts: readonly string[] | null, scale: number, fits: InstructionFit): FacePreviewPlan | null {
  const innerW = region.w - FACE_PREVIEW_SHADOW - 2 * frame;
  if (texts !== null && !textFits(texts, scale, innerW)) return null;
  for (let picW = innerW; picW >= FACE_PICTURE_MIN_W; picW -= 2) {
    const h = stackAt(0, 0, region.w, picW, texts, scale).box.h;
    if (h + FACE_PREVIEW_SPACING >= region.h) continue;
    const instructions = rect(region.x, region.y, region.w, region.h - h - FACE_PREVIEW_SPACING);
    if (!fits(instructions, texts === null)) continue;
    return { ...stackAt(region.x, region.y + region.h - h, region.w, picW, texts, scale), instructions };
  }
  return null;
}

/** The narrowest text column (from 40 art px up) where every status fits `maxLines` lines, or null. */
function sideTextWidth(texts: readonly string[], scale: number, maxW: number, maxLines: number): number | null {
  for (let w = 40 * scale; w <= maxW; w += 4) if (textFits(texts, scale, w, maxLines)) return w;
  return null;
}

/** The preview at the right end of a band (the caption region in the room): the larger of a stacked or a side preview. */
function inBand(region: Rect, texts: readonly string[], scale: number, fits: InstructionFit): FacePreviewPlan | null {
  const maxW = Math.floor(region.w * (1 - BAND_KEEP)) - FACE_PREVIEW_SPACING;
  const area = (p: Part): number => p.picture.w * p.picture.h;
  const candidates: Part[] = [];
  // Stacked: as wide as the band allows, the picture as large as the band's height allows.
  const stackW = maxW;
  const stackInner = stackW - FACE_PREVIEW_SHADOW - 2 * frame;
  if (stackInner >= FACE_PICTURE_MIN_W && textFits(texts, scale, stackInner)) {
    for (let picW = stackInner; picW >= FACE_PICTURE_MIN_W; picW -= 4) {
      if (stackAt(0, 0, stackW, picW, texts, scale).box.h <= region.h) {
        candidates.push(stackAt(region.x + region.w - stackW, region.y, stackW, picW, texts, scale));
        break;
      }
    }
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
      candidates.push(sideAt(region.x + region.w - width, region.y, region.h, picH, textW, texts, scale));
      break;
    }
  }
  candidates.sort((a, b) => area(b) - area(a));
  for (const part of candidates) {
    const instructions = rect(region.x, region.y, part.box.x - FACE_PREVIEW_SPACING - region.x, region.h);
    if (fits(instructions, false)) return { ...part, instructions };
  }
  return null;
}

/** The preview in the room's window: stacked and centred in it; the instructions keep their region. */
function inWindow(room: Rect, instructions: Rect, texts: readonly string[], scale: number): FacePreviewPlan | null {
  const w = room.w;
  const innerW = w - FACE_PREVIEW_SHADOW - 2 * frame;
  if (!textFits(texts, scale, innerW)) return null;
  for (let picW = innerW; picW >= FACE_PICTURE_MIN_W; picW -= 4) {
    const h = stackAt(0, 0, w, picW, texts, scale).box.h;
    if (h > room.h) continue;
    return { ...stackAt(room.x, room.y + Math.floor((room.h - h) / 2), w, picW, texts, scale), instructions };
  }
  return null;
}

/**
 * Where the face preview goes in `layout`, with `texts` (every status line it may show, in
 * the current language) fitting it and the instruction plaque still fitting what is left
 * (`fits`); null when there is no room (the game then shows no preview, and the
 * instructions keep their whole region).
 */
export function planFacePreview(layout: LayoutLike, texts: readonly string[], fits: InstructionFit = () => true): FacePreviewPlan | null {
  const region = layout.regions.instructions;
  const scale = Math.max(1, layout.glyphScale);
  if (region.w <= 0 || region.h <= 0) return null;
  if (layout.theatre) {
    if (layout.instructionsAt === 'below') return inStrip(region, scale, fits);
    const compact = instructionStyle(layout) === 'compact';
    return inColumn(region, compact ? null : texts, scale, fits);
  }
  const pane = layout.regions.window;
  if (pane.w >= 80 && pane.h >= 80) {
    const plan = inWindow(pane, region, texts, scale);
    if (plan !== null) return plan;
  }
  return inBand(region, texts, scale, fits);
}

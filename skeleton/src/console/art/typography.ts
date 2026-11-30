/**
 * The type scale and the spacing scale of the design system. Pure: no Phaser,
 * no DOM. Every piece of text in the console, the panel, the guide and the
 * games is set in Olinek Pixel (`font.ts`) through one of these roles.
 *
 * ## Roles
 * A role is a cut, a step above the base font scale and a line advance:
 *
 * | Role    | Cut     | Scale  | Line  | For                                                        |
 * |---------|---------|--------|-------|------------------------------------------------------------|
 * | display | bold    | F + 2  | 12    | the big word on a big button ("Tap", "Voice")              |
 * | title   | bold    | F + 1  | 12    | a screen's title ("Choose a game"), the insert title       |
 * | heading | bold    | F      | 13    | buttons, keys, game names, the plaque title, the banner    |
 * | body    | regular | F      | 13    | sentences, hints, notices, summary rows                    |
 * | caption | regular | F      | 12    | a one-line note under a heading, the brand badge           |
 *
 * `F` is the base font scale: the smallest whole number with
 * `EM * F * cssPerArt >= MIN_TEXT_CSS` (16 CSS px), so no text anywhere is
 * smaller than 16 CSS px and every size is a whole number of art px per font
 * px (crisp). Lines advance `line * scale` art px. The games use the same
 * roles at fixed scales on their 320x240 picture (`GAME_TYPE`).
 *
 * In the DOM one font px is a whole number of CSS px (`DOM_TYPE`): body and
 * headings at 2 (20 px), titles at 3 (30 px), the display size at 4 (40 px).
 */
import { CAP_HEIGHT, CAP_TOP, CELL_H, EM, measureText, withoutSoftHyphens, wrapText, type FontCut } from './font';

/** The five type roles. */
export type TypeRole = 'display' | 'title' | 'heading' | 'body' | 'caption';

/** One role of the type scale. */
export interface TypeToken {
  readonly cut: FontCut;
  /** Font scale steps above the base scale F. */
  readonly step: number;
  /** Line advance in font px (the 12-row cell plus the leading). */
  readonly line: number;
}

/** The type scale (see the table above). */
export const TYPE_SCALE: Readonly<Record<TypeRole, TypeToken>> = Object.freeze({
  display: Object.freeze({ cut: 'bold', step: 2, line: 12 }),
  title: Object.freeze({ cut: 'bold', step: 1, line: 12 }),
  heading: Object.freeze({ cut: 'bold', step: 0, line: 13 }),
  body: Object.freeze({ cut: 'regular', step: 0, line: 13 }),
  caption: Object.freeze({ cut: 'regular', step: 0, line: 12 }),
});

/** Every role, largest first. */
export const TYPE_ROLES: readonly TypeRole[] = Object.freeze(['display', 'title', 'heading', 'body', 'caption']);

/** No text is smaller than this many CSS px (the em: `EM` font px times the scale). */
export const MIN_TEXT_CSS = 16;

/**
 * The spacing scale in art px. Paddings, gaps and margins use these steps;
 * `hair` is the 1-px outline and bevel unit.
 */
export const SPACE = Object.freeze({ hair: 1, xxs: 2, xs: 4, s: 8, m: 12, l: 16, xl: 24 });
export type SpaceToken = keyof typeof SPACE;

/** The base font scale F: the smallest whole number with `EM * F * cssPerArt >= MIN_TEXT_CSS`. */
export function baseFontScale(cssPerArt: number): number {
  const c = Number.isFinite(cssPerArt) && cssPerArt > 0 ? cssPerArt : 1;
  return Math.max(1, Math.min(8, Math.ceil(MIN_TEXT_CSS / (EM * c))));
}

/** The font scale of a role at `cssPerArt` (the base scale plus the role's step). */
export function fontScale(role: TypeRole, cssPerArt: number): number {
  return baseFontScale(cssPerArt) + TYPE_SCALE[role].step;
}

/** The nominal CSS size of text at font scale `scale` (the em in CSS px). */
export function textCss(scale: number, cssPerArt: number): number {
  return EM * scale * cssPerArt;
}

/** Art px one line of a role advances at font scale `scale`. */
export function lineAdvance(role: TypeRole, scale: number): number {
  return TYPE_SCALE[role].line * scale;
}

/** Horizontal alignment of a text block's lines. */
export type TextAlign = 'left' | 'center' | 'right';

/** One placed line of a text block, in art px from the block's top-left. */
export interface SetLine {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  /** Ink width in art px. */
  readonly w: number;
}

/** A wrapped, aligned block of text in one role and scale. */
export interface TextBlock {
  readonly role: TypeRole;
  readonly cut: FontCut;
  readonly scale: number;
  readonly lines: readonly SetLine[];
  /** The width the block was set in (or the widest line when none was given). */
  readonly w: number;
  /** From the first line's cell top to the last line's cell bottom. */
  readonly h: number;
  /** From the first line's cap line to the last line's baseline: the part the eye centres on. */
  readonly capH: number;
  /** True when the text needed more lines than `maxLines` (the extra lines are dropped). */
  readonly clipped: boolean;
}

export interface SetTextOptions {
  readonly role: TypeRole;
  readonly scale: number;
  /** Wrap width in art px; no wrapping when absent. */
  readonly maxW?: number;
  readonly maxLines?: number;
  readonly align?: TextAlign;
  /**
   * Balance the lines: wrap at the narrowest width that still gives the same
   * number of lines, so a title never leaves one short word alone on its last line.
   */
  readonly balance?: boolean;
}

/**
 * Wraps at the narrowest whole width (art px) that keeps the line count `wrapText` gives at
 * `maxW`, never narrower than the widest word (balancing never splits a word).
 */
function balancedWrap(text: string, maxW: number, scale: number, cut: FontCut): readonly string[] {
  const lines = wrapText(text, maxW, scale, cut);
  if (lines.length < 2) return lines;
  const widest = Math.max(0, ...text.split(' ').map((word) => measureText(withoutSoftHyphens(word), cut) * scale));
  if (widest > maxW) return lines;
  let lo = Math.max(1, widest);
  let hi = Math.floor(maxW);
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (wrapText(text, mid, scale, cut).length <= lines.length) hi = mid;
    else lo = mid + 1;
  }
  return wrapText(text, hi, scale, cut);
}

/**
 * Sets `text` in a role at a font scale: wrapped to `maxW` art px, at most
 * `maxLines` lines, each line placed by `align` inside `maxW` (or the widest
 * line). Pure; the renderer only stamps the lines.
 */
export function setText(text: string, options: SetTextOptions): TextBlock {
  const { role } = options;
  const token = TYPE_SCALE[role];
  const scale = Number.isFinite(options.scale) && options.scale >= 1 ? Math.floor(options.scale) : 1;
  const wrapped =
    options.maxW === undefined
      ? text.split('\n').filter((l) => l.length > 0)
      : options.balance === true
        ? balancedWrap(text, options.maxW, scale, token.cut)
        : wrapText(text, options.maxW, scale, token.cut);
  const max = options.maxLines ?? Infinity;
  const kept = wrapped.slice(0, Math.max(0, max));
  const widths = kept.map((line) => measureText(line, token.cut) * scale);
  const w = options.maxW ?? Math.max(0, ...widths);
  const advance = token.line * scale;
  const align = options.align ?? 'left';
  const lines = kept.map((line, i) => {
    const lw = widths[i] ?? 0;
    const x = align === 'center' ? Math.floor((w - lw) / 2) : align === 'right' ? w - lw : 0;
    return { text: line, x: Math.max(0, x), y: i * advance, w: lw };
  });
  const n = lines.length;
  const h = n === 0 ? 0 : (n - 1) * advance + CELL_H * scale;
  const capH = n === 0 ? 0 : (n - 1) * advance + CAP_HEIGHT * scale;
  return { role, cut: token.cut, scale, lines, w, h, capH, clipped: wrapped.length > kept.length };
}

/**
 * The y of a block's first cell top that centres its cap-height band (cap line
 * of the first line to the baseline of the last) in `[top, top + height)`,
 * kept so the whole cell stays inside when there is room for it.
 */
export function centreBlockY(block: TextBlock, top: number, height: number): number {
  const optical = top + Math.floor((height - block.capH) / 2) - CAP_TOP * block.scale;
  if (block.h > height) return top + Math.floor((height - block.h) / 2);
  return Math.max(top, Math.min(optical, top + height - block.h));
}

/**
 * The largest font scale (from `scales`, tried in order) at which `text` in
 * `role` wraps to at most `maxLines` lines of `maxW` and its block is at most
 * `maxH` tall; the last scale when none fits.
 */
export function fitScale(
  text: string,
  role: TypeRole,
  scales: readonly number[],
  maxW: number,
  maxLines: number,
  maxH = Infinity,
): number {
  for (const scale of scales) {
    const block = setText(text, { role, scale, maxW });
    if (block.lines.length <= maxLines && block.h <= maxH) return scale;
  }
  return scales[scales.length - 1] ?? 1;
}

// ---------------------------------------------------------------------------
// The games: fixed scales on the 320x240 picture (one game px is one art px)

/**
 * Game text on the 320x240 picture. `hud` is the counters and short labels
 * (bold at 2), `label` a word on a lantern or a card (bold at 2), `display`
 * the big letters and numbers for children (bold at 3 or 4, the largest that
 * fits its cloud, tag or card).
 */
export const GAME_TYPE = Object.freeze({
  hud: Object.freeze({ role: 'heading' as TypeRole, scale: 2 }),
  label: Object.freeze({ role: 'heading' as TypeRole, scale: 2 }),
  display: Object.freeze({ role: 'display' as TypeRole, scale: 4, minScale: 3 }),
});

// ---------------------------------------------------------------------------
// The DOM: one font px is a whole number of CSS px

/** One DOM text style: the CSS font size (a multiple of `EM`), the line height and the weight. */
export interface DomTypeToken {
  readonly px: number;
  readonly line: number;
  readonly weight: 400 | 700;
}

/** The type scale in the DOM (the panel, the guide): 2 CSS px per font px for text, 3 for titles. */
export const DOM_TYPE: Readonly<Record<TypeRole, DomTypeToken>> = Object.freeze({
  display: Object.freeze({ px: 4 * EM, line: 4 * TYPE_SCALE.display.line, weight: 700 }),
  title: Object.freeze({ px: 3 * EM, line: 3 * TYPE_SCALE.title.line, weight: 700 }),
  heading: Object.freeze({ px: 2 * EM, line: 2 * TYPE_SCALE.heading.line, weight: 700 }),
  body: Object.freeze({ px: 2 * EM, line: 2 * TYPE_SCALE.body.line, weight: 400 }),
  caption: Object.freeze({ px: 2 * EM, line: 2 * TYPE_SCALE.caption.line, weight: 400 }),
});

/** CSS px of one spacing step in the DOM (one art px is 2 CSS px there). */
export const DOM_ART_PX = 2;

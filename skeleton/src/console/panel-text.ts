/**
 * Text for the DOM panel views: real, selectable text in Olinek Pixel (the
 * TrueType files the build makes from `font.ts`, installed by `font-face.ts`),
 * in one role of the type scale (`DOM_TYPE`) and one palette colour. Screen
 * readers read it as it is; nothing is drawn on a canvas. Not exported from
 * `index.ts`.
 */
import { FONT_FAMILY } from './art/font';
import { cssVariableName, type PaletteToken } from './art/palette';
import { DOM_TYPE, type TypeRole } from './art/typography';

/** The CSS font stack of every DOM text: our pixel font, then a plain fallback while it loads. */
export const FONT_STACK = `"${FONT_FAMILY}",ui-monospace,monospace`;

/** The CSS `font` shorthand of a role (`DOM_TYPE`): one font px is a whole number of CSS px. */
export function domFont(role: TypeRole): string {
  const t = DOM_TYPE[role];
  return `${t.weight} ${t.px}px/${t.line}px ${FONT_STACK}`;
}

/**
 * The CSS custom properties of the type scale, one per role (`--sk-type-body`,
 * ...), for a stylesheet to use as `font: var(--sk-type-body)`.
 */
export function typeCssVariables(): string {
  return (Object.keys(DOM_TYPE) as TypeRole[]).map((role) => `--sk-type-${role}:${domFont(role)};`).join('');
}

/** A text label bound to a role and a colour. */
export interface TextLabel {
  /** The span (class `sk-t sk-t-<role>`) holding the text. */
  readonly element: HTMLSpanElement;
  /** The text currently shown. */
  readonly text: string;
  /** Shows new text. The colour follows the panel's high-contrast class through the palette variables. */
  update(text: string, highContrast?: boolean): void;
}

export interface TextLabelOptions {
  /** Colour token. Default `cream` (text on dark panel fills). */
  readonly token?: PaletteToken;
  /** Type role. Default `heading` (labels, legends, button captions). */
  readonly role?: TypeRole;
  /** Document to create elements in. Default the global `document`. */
  readonly document?: Document;
}

/** A real-text label in the pixel font. The DOM is touched only here and in `update`. */
export function createTextLabel(options: TextLabelOptions = {}): TextLabel {
  const doc = options.document ?? document;
  const role = options.role ?? 'heading';
  const element = doc.createElement('span');
  element.className = `sk-t sk-t-${role}`;
  if (options.token !== undefined) element.style.color = `var(${cssVariableName(options.token)})`;
  let current = '';
  return {
    element,
    get text(): string {
      return current;
    },
    update(text: string): void {
      if (text === current) return;
      current = text;
      element.textContent = text;
    },
  };
}

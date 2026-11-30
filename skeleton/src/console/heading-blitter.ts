/**
 * Heading blitter: draws `kiro8` pixel-font headings and button captions for the
 * DOM panel views. Not exported from `index.ts`.
 *
 * `headingPixels` is pure (no DOM, no Phaser): it turns `rasterizeText` output
 * into RGBA bytes, so it is unit-testable. `createPixelHeading` is the DOM side:
 * a `<canvas aria-hidden="true">` with the pixels, next to a visually hidden
 * `<span>` holding the real text for screen readers. The DOM is touched only
 * inside `createPixelHeading` and its `update`, never at module load.
 */
import { rasterizeText } from './art/font';
import { hexOf, type PaletteToken } from './art/palette';

/** RGBA pixels of one heading line, row-major, 4 bytes per pixel. */
export interface HeadingPixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** A positive integer scale; anything else becomes `fallback` (or its floor, min 1). */
function toIntegerScale(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.floor(value));
}

function rgbOf(hex: string): readonly [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/**
 * Pixels of `text` in the pixel font at integer `scale` (each art px becomes a
 * `scale` x `scale` block). Size is `measureText(text) * scale` by
 * `GLYPH_H * scale`. Ink pixels are the colour of `token` in the current mode
 * (normal palette or high-contrast collapse), alpha 255; clear pixels are fully
 * transparent (all four bytes 0). A non-integer scale is floored, minimum 1.
 */
export function headingPixels(
  text: string,
  token: PaletteToken,
  highContrast: boolean,
  scale: number,
): HeadingPixels {
  const s = toIntegerScale(scale, 1);
  const grid = rasterizeText(text, token);
  const width = grid.width * s;
  const height = grid.height * s;
  const data = new Uint8ClampedArray(width * height * 4);
  const [r, g, b] = rgbOf(hexOf(token, highContrast));

  grid.rows.forEach((row, artY) => {
    for (let artX = 0; artX < grid.width; artX++) {
      if (row[artX] === '.') continue;
      for (let dy = 0; dy < s; dy++) {
        let i = ((artY * s + dy) * width + artX * s) * 4;
        for (let dx = 0; dx < s; dx++) {
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
          data[i + 3] = 255;
          i += 4;
        }
      }
    }
  });
  return { width, height, data };
}

export interface PixelHeadingOptions {
  /** Ink colour token. Default `cream` (text on dark panel fills). */
  readonly token?: PaletteToken;
  /** Draw in the high-contrast colours. Default false. */
  readonly highContrast?: boolean;
  /** CSS px per art px, a positive integer. Default 2. */
  readonly pixelSize?: number;
  /** Document to create elements in. Default the global `document`. */
  readonly document?: Document;
}

export interface PixelHeading {
  /** Inline wrapper holding the canvas and the hidden text; place it in an `h2`, `h3` or button. */
  readonly element: HTMLSpanElement;
  /** The drawn heading, hidden from assistive technology. */
  readonly canvas: HTMLCanvasElement;
  /** Visually hidden real text read by screen readers. */
  readonly label: HTMLSpanElement;
  /** The text currently shown. */
  readonly text: string;
  /**
   * Shows new text (for example after a language change). Redraws only when the
   * text, or the colour mode when `highContrast` is given, actually changes.
   */
  update(text: string, highContrast?: boolean): void;
}

const VISUALLY_HIDDEN =
  'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;' +
  'clip:rect(0,0,0,0);clip-path:inset(50%);white-space:nowrap;border:0';

/**
 * Creates a pixel-font heading. The canvas has one backing pixel per CSS px and
 * is sized so one art px is exactly `pixelSize` CSS px; `image-rendering:
 * pixelated` keeps the squares crisp on high-density screens.
 */
export function createPixelHeading(text: string, options: PixelHeadingOptions = {}): PixelHeading {
  const doc = options.document ?? document;
  const token = options.token ?? 'cream';
  const pixelSize = toIntegerScale(options.pixelSize, 2);
  let highContrast = options.highContrast ?? false;
  let current = text;

  const element = doc.createElement('span');
  element.className = 'sk-pixel-heading';
  element.style.cssText = 'position:relative;display:inline-block;line-height:0';

  const canvas = doc.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:inline-block;vertical-align:middle;image-rendering:pixelated';

  const label = doc.createElement('span');
  label.style.cssText = VISUALLY_HIDDEN;

  element.append(canvas, label);

  function draw(): void {
    label.textContent = current;
    const px = headingPixels(current, token, highContrast, pixelSize);
    canvas.width = px.width;
    canvas.height = px.height;
    canvas.style.width = `${px.width}px`;
    canvas.style.height = `${px.height}px`;
    if (px.width === 0 || px.height === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return; // no 2D context: the hidden label still carries the text
    const image = ctx.createImageData(px.width, px.height);
    image.data.set(px.data);
    ctx.putImageData(image, 0, 0);
  }

  draw();

  return {
    element,
    canvas,
    label,
    get text(): string {
      return current;
    },
    update(next: string, nextHighContrast?: boolean): void {
      const hc = nextHighContrast ?? highContrast;
      if (next === current && hc === highContrast) return;
      current = next;
      highContrast = hc;
      draw();
    },
  };
}

/** Pixel text that wraps between words. */
export interface PixelWords {
  /** Wrapper (class `sk-words`) holding one canvas per word and the hidden full text. */
  readonly element: HTMLSpanElement;
  /** The text currently shown. */
  readonly text: string;
  /** Shows new text or colours; redraws only the words that changed. */
  update(text: string, highContrast: boolean): void;
}

/**
 * Pixel text that may wrap: one `createPixelHeading` per word (each hidden from
 * assistive technology) and one visually hidden span with the whole text, so a
 * button or label keeps its normal accessible name. Layout (gaps, wrapping)
 * comes from the `sk-words` class of the panel stylesheet.
 */
export function createPixelWords(options: Omit<PixelHeadingOptions, 'highContrast'> = {}): PixelWords {
  const doc = options.document ?? document;
  const element = doc.createElement('span');
  element.className = 'sk-words';
  const label = doc.createElement('span');
  label.style.cssText = VISUALLY_HIDDEN;
  element.appendChild(label);
  const words: PixelHeading[] = [];
  let current = '';
  let hc: boolean | undefined;
  return {
    element,
    get text(): string {
      return current;
    },
    update(text: string, highContrast: boolean): void {
      if (text === current && highContrast === hc) return;
      current = text;
      hc = highContrast;
      label.textContent = text;
      const parts = text.split(' ').filter((w) => w.length > 0);
      parts.forEach((word, i) => {
        const existing = words[i];
        if (existing !== undefined) {
          existing.update(word, highContrast);
          return;
        }
        const heading = createPixelHeading(word, { ...options, highContrast });
        heading.element.setAttribute('aria-hidden', 'true');
        element.insertBefore(heading.element, label);
        words.push(heading);
      });
      while (words.length > parts.length) words.pop()?.element.remove();
    },
  };
}

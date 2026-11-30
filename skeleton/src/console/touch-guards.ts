/**
 * Touch guards for long holds. A child holding a finger on the screen (CANDLE
 * KEEPER) must not get the iOS magnifier, the copy menu, text selection, a
 * double-tap zoom or a pull-to-refresh. The therapist panel keeps normal text
 * input. Installed once per page, by every page that starts the console.
 */
export const TOUCH_GUARD_CSS = [
  'html, body { overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }',
  'body { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; touch-action: manipulation; }',
  'canvas, body button { touch-action: none; -webkit-touch-callout: none; }',
  '.sk-panel, .sk-panel * { -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; touch-action: auto; }',
].join('\n');

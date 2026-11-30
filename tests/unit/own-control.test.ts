import { describe, expect, it } from 'vitest';
import { isOwnControl } from '../../skeleton/src/console/own-control';
import { TOUCH_GUARD_CSS } from '../../skeleton/src/console/touch-guards';

describe('own controls and the child signal', () => {
  it('Space is always the child signal, even on a focused console button', () => {
    expect(isOwnControl({ inPanel: false, onButton: true, type: 'keydown', code: 'Space' })).toBe(false);
    expect(isOwnControl({ inPanel: false, onButton: true, type: 'keyup', code: 'Space' })).toBe(false);
  });

  it('Enter on a focused console button is a menu action', () => {
    expect(isOwnControl({ inPanel: false, onButton: true, type: 'keydown', code: 'Enter' })).toBe(true);
    expect(isOwnControl({ inPanel: false, onButton: true, type: 'keyup', code: 'NumpadEnter' })).toBe(true);
  });

  it('a click or tap on a console button is a menu action, anywhere else a signal', () => {
    expect(isOwnControl({ inPanel: false, onButton: true, type: 'pointerdown' })).toBe(true);
    expect(isOwnControl({ inPanel: false, onButton: false, type: 'pointerdown' })).toBe(false);
    expect(isOwnControl({ inPanel: false, onButton: false, type: 'keydown', code: 'Enter' })).toBe(false);
  });

  it('nothing inside the therapist panel is ever a signal', () => {
    expect(isOwnControl({ inPanel: true, onButton: false, type: 'keydown', code: 'Space' })).toBe(true);
    expect(isOwnControl({ inPanel: true, onButton: false, type: 'pointerdown' })).toBe(true);
  });

  it('the touch guards stop the long-press menu, selection and double-tap zoom, but not in the panel', () => {
    expect(TOUCH_GUARD_CSS).toMatch(/-webkit-touch-callout: none/);
    expect(TOUCH_GUARD_CSS).toMatch(/user-select: none/);
    expect(TOUCH_GUARD_CSS).toMatch(/touch-action: manipulation/);
    expect(TOUCH_GUARD_CSS).toMatch(/canvas[^{]*\{[^}]*touch-action: none/);
    expect(TOUCH_GUARD_CSS).toMatch(/\.sk-panel[^{]*\{[^}]*user-select: text/);
  });
});

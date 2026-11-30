/**
 * Which input events belong to the console's own controls and so are never a
 * game signal. Pure: the caller reads the facts off the DOM event.
 *
 * - Anything inside the therapist panel is the panel's.
 * - A click or tap on a console button (a cartridge, EJECT, the hatch, the big
 *   screen button) is a menu action.
 * - Enter on a focused console button is a menu action (keyboard users).
 * - Space is ALWAYS the child's signal, even on a focused button: most
 *   assistive switches send Space, and a button left focused must never turn
 *   the child's switch into "eject" or "open the panel". The buttons ignore
 *   Space (see console-scene.ts), so nothing else happens.
 */

export interface ControlEventFacts {
  /** The event target is inside the therapist panel. */
  readonly inPanel: boolean;
  /** The event target is a console button (or inside one). */
  readonly onButton: boolean;
  /** The DOM event type, e.g. "keydown", "pointerdown". */
  readonly type: string;
  /** KeyboardEvent.code for key events. */
  readonly code?: string;
}

export function isOwnControl(facts: ControlEventFacts): boolean {
  if (facts.inPanel) return true;
  if (!facts.onButton) return false;
  if (facts.type.startsWith('key')) return facts.code === 'Enter' || facts.code === 'NumpadEnter';
  return true;
}

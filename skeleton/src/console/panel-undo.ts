/**
 * "Undo" in the settings panel: after any change made in the panel (a stepper,
 * a choice, a switch, "Reset to default settings") an Undo button shows for
 * `UNDO_SHOW_MS`; it puts back the settings that change touched, as they were
 * before it. Pure: no DOM, no Phaser, no clock (the time comes in as `nowMs`).
 *
 * A run of presses on one control while its Undo shows (+, +, +) is one change:
 * Undo goes back to the value before the first press. A change on another
 * control replaces the pending Undo. A press that changes nothing (a stepper at
 * its end) leaves the pending Undo as it is. Undo itself cannot be undone: its
 * button simply goes away.
 */
import type { ConsoleSettings } from '../settings/console-settings';

/** How long the Undo button shows after a change, ms. */
export const UNDO_SHOW_MS = 8000;

/** The pending Undo. */
export interface PanelUndo {
  /** The control the change was made with (an I18n label key, e.g. `control.volume`, or `panel.reset`). */
  readonly control: string;
  /** The settings before the change. */
  readonly before: ConsoleSettings;
  /** The settings the change touched (Undo puts back exactly these). */
  readonly fields: readonly (keyof ConsoleSettings)[];
  /** Undo shows until this time (exclusive). */
  readonly untilMs: number;
}

/** The settings whose value differs between `a` and `b`, in the order of `a`'s keys. */
export function changedFields(a: ConsoleSettings, b: ConsoleSettings): (keyof ConsoleSettings)[] {
  return (Object.keys(a) as (keyof ConsoleSettings)[]).filter((key) => a[key] !== b[key]);
}

/** True while the Undo button shows at `nowMs`. */
export function undoVisible(undo: PanelUndo | null, nowMs: number): boolean {
  return undo !== null && Number.isFinite(nowMs) && nowMs < undo.untilMs;
}

/**
 * The pending Undo after a change made with `control` from `before` to `after`
 * at `nowMs` (see the module comment for the rules).
 */
export function recordChange(
  pending: PanelUndo | null,
  control: string,
  before: ConsoleSettings,
  after: ConsoleSettings,
  nowMs: number,
): PanelUndo | null {
  const fields = changedFields(before, after);
  if (fields.length === 0) return pending;
  const now = Number.isFinite(nowMs) ? nowMs : 0;
  if (pending !== null && pending.control === control && undoVisible(pending, now)) {
    // The same control again: keep the first "before", add any newly touched setting.
    const merged = [...pending.fields];
    for (const field of fields) if (!merged.includes(field)) merged.push(field);
    // A field changed now but not before keeps its value from just before this press.
    const base: ConsoleSettings = { ...pending.before };
    for (const field of fields) {
      if (!pending.fields.includes(field)) (base as Record<keyof ConsoleSettings, unknown>)[field] = before[field];
    }
    return { control, before: base, fields: merged, untilMs: now + UNDO_SHOW_MS };
  }
  return { control, before, fields, untilMs: now + UNDO_SHOW_MS };
}

/** `current` with every setting the Undo touched put back as it was before the change. */
export function undoneSettings(undo: PanelUndo, current: ConsoleSettings): ConsoleSettings {
  const out: Record<keyof ConsoleSettings, unknown> = { ...current };
  for (const field of undo.fields) out[field] = undo.before[field];
  return out as unknown as ConsoleSettings;
}

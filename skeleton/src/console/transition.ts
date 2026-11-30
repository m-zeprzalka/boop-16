/**
 * Transition: the insert animation between Home and Playing, and the eject
 * return. No Phaser import.
 *
 * The full insert (console-shell Requirement 20) is a plan of steps as plain
 * data (`INSERT_PLAN`): the cartridge leaves the shelf and rises above the
 * console, drops into the slot, clicks (with a short vibration), the power LED
 * turns on, the TV warms up (a bright line opens into the picture with soft
 * static), the game title shows, then the game starts. `insertFrameAt` gives
 * everything the console draws at any moment; the console scene implements
 * `TransitionView` and only draws it. Any signal skips the rest. Reduced
 * motion: a fade of at most 0.5 s. EJECT plays a shorter version backwards.
 *
 * Brightness safety: the cartridge path never changes brightness; the LED
 * turns on once; the warm-up line opens once; the static changes its pattern
 * at most twice a second and fades out; the reduced-motion fade is one
 * monotonic ramp. Nothing flashes more than 3 times per second.
 */

/** One step of the insert plan. `startMs` and `durationMs` are from the start of the insert. */
export interface InsertStep {
  readonly id: 'lift' | 'drop' | 'click' | 'led' | 'warmUp' | 'title';
  readonly startMs: number;
  readonly durationMs: number;
}

/** The full insert, in order (console-shell Requirement 20.1). */
export const INSERT_PLAN: readonly InsertStep[] = Object.freeze([
  Object.freeze({ id: 'lift', startMs: 0, durationMs: 800 }),
  Object.freeze({ id: 'drop', startMs: 800, durationMs: 350 }),
  Object.freeze({ id: 'click', startMs: 1150, durationMs: 100 }),
  Object.freeze({ id: 'led', startMs: 1250, durationMs: 0 }),
  Object.freeze({ id: 'warmUp', startMs: 1300, durationMs: 800 }),
  Object.freeze({ id: 'title', startMs: 2100, durationMs: 500 }),
] as const satisfies readonly InsertStep[]);

/** The whole insert: the end of the last step. */
export const INSERT_TOTAL_MS = Math.max(...INSERT_PLAN.map((s) => s.startMs + s.durationMs));
/** The reduced-motion fade (Requirement 20.3). */
export const REDUCED_INSERT_MS = 400;
/** EJECT, backwards and shorter: pop up out of the slot, then glide back to the shelf (Requirement 20.4). */
export const EJECT_POP_MS = 200;
export const EJECT_RETURN_MS = 550;
export const EJECT_TOTAL_MS = EJECT_POP_MS + EJECT_RETURN_MS;
/** How far above the slot the cartridge hovers before it drops in (art px). */
export const INSERT_HOVER_PX = 22;
/** The warm-up static: its dot pattern changes this often (2 per second) and it fades out over the warm-up. */
export const STATIC_PATTERN_MS = 500;
/** The vibration of the click, where `navigator.vibrate` exists. */
export const CLICK_VIBRATE_MS = 30;

/** Kept for the earlier names: the full insert and the reduced fade. */
export const SLIDE_DURATION_MS = INSERT_TOTAL_MS;
export const FADE_DURATION_MS = REDUCED_INSERT_MS;
export const MAX_SLIDE_MS = 3000;
export const MAX_FADE_MS = 500;

/** How far the spine is pulled out of the shelf before it travels (art px, Req 7.3). */
export const SLIDE_PULL_PX = 4;
/** Share of the slide progress spent pulling the spine out (0..1). */
export const SLIDE_PULL_SHARE = 0.25;

/** A top-left position in art px. Any `Rect` from the layout fits this shape. */
export interface SlidePoint {
  readonly x: number;
  readonly y: number;
}

/** Turn -0 into 0 so integer positions compare cleanly. */
function toInt(value: number): number {
  return Math.round(value) + 0;
}

/**
 * Pure slide path for the insert transition (Req 8.1).
 *
 * Phase 1 (progress 0..SLIDE_PULL_SHARE): the spine rises SLIDE_PULL_PX art px
 * straight up out of the shelf. Phase 2 (the rest): it travels with a smooth
 * ease from that pulled-out spot to the slot. Every result is an integer art
 * px position. The path moves the sprite only; it never changes brightness.
 * Progress is clamped to 0..1; a non-finite progress counts as 0.
 */
export function slidePath(progress: number, shelf: SlidePoint, slot: SlidePoint): SlidePoint {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const fromX = toInt(shelf.x);
  const fromY = toInt(shelf.y);
  const pulledY = fromY - SLIDE_PULL_PX;
  if (p <= SLIDE_PULL_SHARE) {
    const t = SLIDE_PULL_SHARE > 0 ? p / SLIDE_PULL_SHARE : 1;
    return { x: fromX, y: toInt(fromY - SLIDE_PULL_PX * t) };
  }
  const t = (p - SLIDE_PULL_SHARE) / (1 - SLIDE_PULL_SHARE);
  const e = t * t * (3 - 2 * t);
  const toX = toInt(slot.x);
  const toY = toInt(slot.y);
  return {
    x: toInt(fromX + (toX - fromX) * e),
    y: toInt(pulledY + (toY - pulledY) * e),
  };
}

function stepOf(id: InsertStep['id']): InsertStep {
  return INSERT_PLAN.find((s) => s.id === id)!;
}

function share(elapsedMs: number, step: InsertStep): number {
  if (step.durationMs <= 0) return elapsedMs >= step.startMs ? 1 : 0;
  return Math.min(1, Math.max(0, (elapsedMs - step.startMs) / step.durationMs));
}

/** What the console draws at one moment of the full insert. */
export interface InsertFrame {
  /** Cartridge path progress, 0 (on the shelf) .. 1 (in the slot): lift then drop (`insertCartPath`). */
  readonly cart: number;
  /** False once the cartridge is in the slot (the console strip hides it). */
  readonly cartVisible: boolean;
  /** The click is due: the cartridge has reached the slot. */
  readonly click: boolean;
  /** The power LED is on. */
  readonly led: boolean;
  /** TV warm-up: null while the screen is off, then 0..1 (line grows, then opens), 1 = the full picture. */
  readonly warm: number | null;
  /** Static over the warming picture, 0..1 (fades out), and its dot pattern (0 or 1). */
  readonly staticLevel: number;
  readonly staticPattern: number;
  /** The soft warm-up hum is due. */
  readonly hum: boolean;
  /** The title picture is fully shown; its chime is due. */
  readonly title: boolean;
}

/** The full insert's state at `elapsedMs` (clamped to 0..INSERT_TOTAL_MS; non-finite counts as 0). Pure. */
export function insertFrameAt(elapsedMs: number): InsertFrame {
  const t = Number.isFinite(elapsedMs) ? Math.min(INSERT_TOTAL_MS, Math.max(0, elapsedMs)) : 0;
  const drop = stepOf('drop');
  const click = stepOf('click');
  const led = stepOf('led');
  const warmUp = stepOf('warmUp');
  const title = stepOf('title');
  const pathEnd = drop.startMs + drop.durationMs;
  const cart = Math.min(1, t / pathEnd);
  const warm = t < warmUp.startMs ? null : share(t, warmUp);
  const staticLevel = warm === null ? 0 : Math.max(0, 1 - warm) * (warm < 0.35 ? 0 : 1);
  return {
    cart,
    cartVisible: t < pathEnd,
    click: t >= click.startMs,
    led: t >= led.startMs,
    warm,
    staticLevel,
    staticPattern: Math.floor(Math.max(0, t - warmUp.startMs) / STATIC_PATTERN_MS) % 2,
    hum: t >= warmUp.startMs,
    title: t >= title.startMs,
  };
}

/**
 * The cartridge's path during the insert (integer art px). Lift (the first
 * part, by the plan's lift share): pulled 4 px out of the shelf, then eased to
 * a hover point INSERT_HOVER_PX above the slot. Drop: straight down from the
 * hover point into the slot, speeding up like a fall. Progress clamps to 0..1.
 */
export function insertCartPath(progress: number, shelf: SlidePoint, slot: SlidePoint): SlidePoint {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const lift = stepOf('lift');
  const drop = stepOf('drop');
  const liftShare = lift.durationMs / (drop.startMs + drop.durationMs);
  const hover = { x: toInt(slot.x), y: toInt(slot.y) - INSERT_HOVER_PX };
  if (p <= liftShare) return slidePath(liftShare > 0 ? p / liftShare : 1, shelf, hover);
  const u = (p - liftShare) / (1 - liftShare);
  return { x: hover.x, y: toInt(hover.y + (toInt(slot.y) - hover.y) * u * u) };
}

/**
 * The cartridge's path after EJECT (integer art px), `progress` 0 (in the
 * slot) .. 1 (back on the shelf): a quick pop up to the hover point, then the
 * lift path backwards to its spine on the shelf.
 */
export function ejectCartPath(progress: number, shelf: SlidePoint, slot: SlidePoint): SlidePoint {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const popShare = EJECT_POP_MS / EJECT_TOTAL_MS;
  const hover = { x: toInt(slot.x), y: toInt(slot.y) - INSERT_HOVER_PX };
  if (p <= popShare) {
    const u = popShare > 0 ? p / popShare : 1;
    const e = 1 - (1 - u) * (1 - u);
    return { x: hover.x, y: toInt(toInt(slot.y) + (hover.y - toInt(slot.y)) * e) };
  }
  return slidePath(1 - (p - popShare) / (1 - popShare), shelf, hover);
}

export type TransitionKind = 'slide' | 'fade';

/** What the console scene draws. `progress` runs from 0 to 1. */
export interface TransitionView {
  /** The full insert: `progress` x INSERT_TOTAL_MS is the time into it (see `insertFrameAt`). */
  drawSlide(cartridgeId: string, progress: number): void;
  /** Screen opacity of the new content: 0 = hidden, 1 = fully shown. */
  drawFade(cartridgeId: string, progress: number): void;
  /** Remove any transition drawing. */
  clear(): void;
}

export interface TransitionOptions {
  readonly cartridgeId: string;
  readonly reducedMotion: boolean;
}

/** The small contract the console depends on. */
export interface Transition {
  start(options: TransitionOptions): void;
  /** Finish at once. The end callback fires, once. No effect when idle. */
  skip(): void;
  /** Register the end callback. Replaces any earlier one. */
  onEnd(callback: () => void): void;
  /** Advance by elapsed time. Call from the scene update. */
  update(deltaMs: number): void;
  readonly running: boolean;
}

export function createTransition(view: TransitionView): Transition {
  let endCallback: (() => void) | undefined;
  let kind: TransitionKind = 'slide';
  let cartridgeId = '';
  let durationMs = SLIDE_DURATION_MS;
  let elapsedMs = 0;
  let running = false;

  function draw(progress: number): void {
    if (kind === 'slide') view.drawSlide(cartridgeId, progress);
    else view.drawFade(cartridgeId, progress);
  }

  function finish(): void {
    if (!running) return;
    running = false;
    view.clear();
    endCallback?.();
  }

  return {
    start(options: TransitionOptions): void {
      kind = options.reducedMotion ? 'fade' : 'slide';
      durationMs = kind === 'fade' ? Math.min(REDUCED_INSERT_MS, MAX_FADE_MS) : INSERT_TOTAL_MS;
      cartridgeId = options.cartridgeId;
      elapsedMs = 0;
      running = true;
      draw(0);
    },
    skip(): void {
      finish();
    },
    onEnd(callback: () => void): void {
      endCallback = callback;
    },
    update(deltaMs: number): void {
      if (!running) return;
      if (Number.isFinite(deltaMs) && deltaMs > 0) elapsedMs += deltaMs;
      if (elapsedMs >= durationMs) {
        draw(1);
        finish();
        return;
      }
      draw(elapsedMs / durationMs);
    },
    get running(): boolean {
      return running;
    },
  };
}

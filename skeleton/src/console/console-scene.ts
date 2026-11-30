/**
 * ConsoleScene: the Phaser scene that draws the console (Home screen, TV frame,
 * shelf, EJECT, hatch, summary). It renders state and reports user actions. It
 * holds no flow rules: Shell_Flow, Scanner, Session_Tracker and the signal
 * pipeline live in pure modules and are driven by boot.ts (task 6.4).
 *
 * ## Interface
 *
 * Construct with `new ConsoleScene(props)` and pass the instance in the Phaser
 * game config. `props` (ConsoleSceneProps):
 *   - shelf               entries to draw, one cartridge each (from buildShelf)
 *   - settings            initial language, highContrast, reducedMotion
 *   - onPickCartridge(id)       click / tap / Enter on a cartridge button
 *   - onPickHighlighted()       Enter key in Home, picks the highlighted entry
 *   - onMoveHighlight(dir)      arrow keys in Home: 1 = next, -1 = previous
 *   - onEject()                 EJECT button, or the "EJECT" completion choice
 *   - onSummaryDismiss()        "back to shelf" button on the Summary
 *   - onPlayAgain()             "play again" completion choice
 *   - onHatchToggle()           the hatch button
 *   - onBlankPress()            click / tap outside every button: send to the
 *                               signal pipeline as a press
 *   - onTransitionEnd()         insert transition finished (send `transitionEnd`)
 *   - onViewportChange(vp)      TV viewport changed (resize, layout)
 *   - onReady()                 scene created; setters may now be called
 *   - onFrame(deltaMs)          every frame, for boot's frame loop
 *
 * Methods that push state (safe to call before `create`; they are kept and
 * drawn when the scene is ready):
 *   - setShellState(state)      screen + cartridge id. Entering `inserting`
 *                               starts the transition, leaving `summary` for
 *                               `home` plays the cartridge back to the shelf.
 *   - setHighlightIndex(i|null) shelf Highlight (null: none)
 *   - setSummary(summary|null)  Session_Summary for the `summary` screen
 *   - setCompletion(view|null)  game complete: summary + choice index
 *                               (0 = play again, 1 = EJECT) shown on the TV
 *   - setPanelOpen(open)        therapist panel open/closed (dims the console)
 *   - setSettings(partial)      language / highContrast / reducedMotion; all
 *                               text and colours are redrawn
 *   - setLanguage(lang)         shortcut for setSettings({ language })
 *   - setNotice(key|null)       an I18n key shown in the console base (e.g.
 *                               'sound.error')
 *   - skipTransition()          finish the transition now (press while Inserting)
 *   - getTvViewport()           the 320x240 TV rect in art px, see TvViewport
 *   - setArtLayout(layout)      the layout the Phaser host sized the canvas with
 *
 * ## One art grid
 * Everything is drawn in art px from `computeLayout` (the host's layout, or one
 * computed from the canvas size until the host sets it), recomputed on resize.
 * The camera zoom is the layout's integer prescale, so every art px is exactly
 * `prescale` canvas px and every position is a whole art px. The static room
 * (wall, window and moon, lamp, floor, rug, TV cabinet with antennas, knobs and
 * speaker) is painted by the pure `room-art` module into one texture; the TV
 * picture, brand plate and notice are drawn on top. No gradients, no blur.
 *
 * Layering: this scene must render ABOVE the game scene. Its camera is
 * transparent and the room texture leaves the TV screen transparent, so while
 * the screen is `playing` and no completion view is set nothing is drawn over
 * the TV screen and the game scene shows through the hole. The Phaser host puts
 * the game camera on the layout's `tvScreen`. The CRT overlay is the host's.
 *
 * Accessibility: every button is mirrored by a real, transparent DOM <button>
 * over the canvas. It gives keyboard focus, a visible focus outline, Enter and
 * Space activation and a localized aria-label (I18n). Pointer clicks on a
 * button reach the DOM button, never the canvas.
 *
 * Insert (2.6 s, `INSERT_PLAN` in transition.ts, drawn from `insertFrameAt`):
 * the picked cartridge's spine card leaves the shelf and rises above the
 * console, drops into the slot (hidden behind the console strip) with a click
 * and a short vibration, the LED turns on, the TV warms up (a bright line opens
 * to the picture under soft static, with a low hum), then the title picture
 * (insert title in kiro8) and a soft two-note chime. Any signal skips the rest.
 * Reduced motion: no movement, only the <= 0.5 s fade. EJECT: after the
 * summary the cartridge pops up out of the slot and glides back to the shelf. Completion: the friendly message in a 16-bit dialog box
 * (nine-slice dialog sprites), the "play again" / "EJECT" pixel buttons with
 * the ghost pointer on the scanner's choice, and the values in a strip below.
 * Summary: one tall dialog with kiro8 labels and body-font values, the
 * message, and the wide "back to shelf" button. All rects come from the layout.
 *
 * Art: all drawn in code from pixel data. No image files.
 */
import Phaser from 'phaser';
import {
  EJECT_LABEL_PAD_X,
  EJECT_LABEL_PAD_Y,
  computeLayout,
  toCssRect,
  type Layout,
  type Rect,
} from './art/layout';
import { GHOST_IDLE_ANIM, POINTER_BOB_ANIM, frameAt } from './art/motion';
import { hexOf, toInt, type PaletteToken } from './art/palette';
import { GLYPH_H, measureText, rasterizeText, wrapText } from './art/font';
import { SPRITES, SPRITE_PALETTE, type SpriteName } from './art/sprites';
import { LABEL_ACCENT, LABEL_BG, cartridgeShell, cartridgeSize, labelPictureSprite, shelfDecoration } from './art/cartridge-art';
import { getSharedBeepPlayer } from './beep';
import { CONSOLE_BRAND } from './brand';
import { planCaption, planShelfMessage } from './caption-plan';
import type { ShelfEntry } from './discovery';
import { inkBounds, paintRoom, paintScreenGlow, planRoom, rasterToRgba, type RoomPlan, type RoomRaster } from './room-art';
import { createShellFlow, type ShellState } from './shell-flow';
import { ghostFrameKey, registerArt, spriteKey, textTexture } from './texture-factory';
import {
  CLICK_VIBRATE_MS,
  EJECT_TOTAL_MS,
  INSERT_PLAN,
  INSERT_TOTAL_MS,
  SLIDE_PULL_SHARE,
  createTransition,
  ejectCartPath,
  insertCartPath,
  insertFrameAt,
  type Transition,
  type TransitionView,
} from './transition';
import { t, type Lang } from '../i18n/i18n';
import type { SessionSummary } from '../session/session-tracker';
import { buildSummaryLines, type SummaryLines } from './summary-format';

// ---------------------------------------------------------------------------
// Public types

export interface ConsoleViewSettings {
  readonly language: Lang;
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
  /** The big-screen setting (the TV fills the window while a game is on); lights the big screen button. */
  readonly bigScreen?: boolean;
  /** The look of the room and the games: the Halloween night (default) or a sunny day. */
  readonly theme?: 'night' | 'day';
}

/** The completion choice shown on the TV when the game is complete. */
export interface CompletionView {
  readonly summary: SessionSummary;
  /** 0 = play again, 1 = EJECT. */
  readonly choiceIndex: 0 | 1;
  /** True when the Game_Logic reported isComplete. */
  readonly targetReached: boolean;
}

/**
 * Where the 320x240 game goes, in art px (the layout's `tvScreen`). One game
 * pixel is one art pixel, so `scale` is always 1 and `width` x `height` is
 * 320 x 240. `cssPerArt` converts art px to CSS px for the DOM overlay.
 */
export interface TvViewport {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly cssPerArt: number;
}

export interface ConsoleSceneProps {
  readonly shelf: readonly ShelfEntry[];
  readonly settings: ConsoleViewSettings;
  readonly onPickCartridge: (id: string) => void;
  readonly onPickHighlighted: () => void;
  readonly onMoveHighlight: (direction: 1 | -1) => void;
  readonly onEject: () => void;
  readonly onSummaryDismiss: () => void;
  readonly onPlayAgain: () => void;
  readonly onHatchToggle: () => void;
  /** The big screen button: turns the big-screen setting on or off. */
  readonly onBigScreenToggle?: () => void;
  /** The day / night switch on the home screen. */
  readonly onThemeToggle?: () => void;
  /** The small EN / PL switch on the home screen. */
  readonly onLanguageToggle?: () => void;
  readonly onBlankPress: () => void;
  readonly onTransitionEnd: () => void;
  readonly onViewportChange?: (viewport: TvViewport) => void;
  readonly onReady?: () => void;
  readonly onFrame?: (deltaMs: number) => void;
}

// ---------------------------------------------------------------------------
// Constants

/** Art px the highlighted cartridge rises out of its shelf. */
const RAISE_ART_PX = 4;
/** Art px the ghost pointer bobs up on its raised frame (<= 2 Hz, see POINTER_BOB_ANIM). */
const POINTER_BOB_PX = 2;

/** The cartridge slides back from the slot to the shelf in this long (after the Summary). */
const SLIDE_BACK_MS = EJECT_TOTAL_MS;
/** Body font for descriptions, numbers and the notice (design: Pass 1, Type). */
const BODY_FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
/** Minimum CSS px of body text (Req 3.4). */
const BODY_MIN_CSS = 16;

/** Glyph scale of the brand on the TV Home picture. */
const TV_LOGO_SCALE = 4;
/** The four colours of the console's 16-bit stripe, top to bottom. */
const STRIPE_TOKENS: readonly PaletteToken[] = ['pumpkin', 'gold', 'mint', 'periwinkle'];
/** Art px the ember shadow of the TV logo sits down-right of the gold letters. */
const LOGO_SHADOW = 2;
/** Scale of the ghost on the TV Home picture. */
const TV_GHOST_SCALE = 3;

/** Share of the cartridge path spent on the lift (the rest is the drop into the slot). */
const INSERT_LIFT_SHARE = (() => {
  const lift = INSERT_PLAN.find((s) => s.id === 'lift');
  const drop = INSERT_PLAN.find((s) => s.id === 'drop');
  return lift !== undefined && drop !== undefined ? lift.durationMs / (drop.startMs + drop.durationMs) : 0.7;
})();
/** The warm-up static: one dot every STATIC_STEP art px, at most this alpha. */
const STATIC_STEP = 5;
const STATIC_ALPHA = 0.35;
/** Share of the warm-up in which the bright line grows across the screen; then it opens. */
const WARM_LINE_SHARE = 0.35;
/** Art px from a dialog frame's outer edge to its text (mirrors layout.ts DIALOG_INSET). */
const DIALOG_INSET = 4;
/** Art px between two rows or blocks of dialog text. */
const TEXT_GAP = 3;
/** The two soft notes of the insert chime (Hz) and the gap between them (ms). */
const CHIME_NOTES = [523, 784] as const;
const CHIME_GAP_MS = 110;

/** What the Summary shows before the controller sets one (never negative). */
const EMPTY_SUMMARY: SessionSummary = { repetitions: 0, activeMs: 0, longestHoldMs: 0 };

// ---------------------------------------------------------------------------
// Small pixel helpers

/** Therapy goal icon: a star, coloured by the label accent. */
const GOAL_ICON: readonly string[] = [
  '...a...',
  '...a...',
  'aaaaaaa',
  '.aaaaa.',
  '..aaa..',
  '.aa.aa.',
  '.a...a.',
];

function hexToInt(color: string): number {
  const value = parseInt(color.replace('#', ''), 16);
  return Number.isFinite(value) ? value : 0xffffff;
}

/** Lighten (factor > 0, toward white) or darken (factor < 0, toward black) a 0xRRGGBB colour. */
function shade(hex: number, factor: number): number {
  const ch = (shift: number): number => {
    const v = (hex >> shift) & 0xff;
    const out = factor >= 0 ? v + (255 - v) * factor : v * (1 + factor);
    return Math.max(0, Math.min(255, Math.round(out)));
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Palette tokens that read as a light source and stay yellow in high contrast (mirrors room-art). */
const GLOWING_TOKENS: ReadonlySet<PaletteToken> = new Set<PaletteToken>(['gold', 'cream', 'pumpkin']);

function drawPixels(
  g: Phaser.GameObjects.Graphics,
  rows: readonly string[],
  colors: Readonly<Record<string, number>>,
  x: number,
  y: number,
  cell: number,
): void {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      const color = colors[row.charAt(rx)];
      if (color === undefined) continue;
      g.fillStyle(color, 1);
      g.fillRect(x + rx * cell, y + ry * cell, cell, cell);
    }
  });
}

/** A rect grown by `d` art px on every side. */
function inflate(r: Rect, d: number): Rect {
  return { x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d };
}

/** Smooth 0..1 ease (smoothstep), for motion only. */
function ease(t: number): number {
  const p = Math.min(1, Math.max(0, t));
  return p * p * (3 - 2 * p);
}

/** A short stable hash of the parts of a layout the room texture depends on. */
function roomSignature(layout: Layout): string {
  const text = JSON.stringify([layout.artWidth, layout.artHeight, layout.glyphScale, layout.orientation, layout.regions]);
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${layout.artWidth}x${layout.artHeight}-${(h >>> 0).toString(36)}`;
}

// ---------------------------------------------------------------------------
// DOM mirror of the canvas buttons (keyboard focus, aria-label, focus outline)

interface ButtonSpec {
  readonly id: string;
  /** In art px. */
  readonly rect: Rect;
  readonly label: string;
  readonly onClick: () => void;
}

interface DomButton {
  readonly element: HTMLButtonElement;
  handler: () => void;
}

class DomButtons {
  private readonly layer: HTMLDivElement;
  private readonly buttons = new Map<string, DomButton>();

  /** `focusColours` gives the focus ring and its halo in the current mode. */
  constructor(
    private readonly parent: HTMLElement,
    private readonly focusColours: () => { readonly ring: string; readonly halo: string },
  ) {
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    this.layer = document.createElement('div');
    this.layer.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;';
    parent.appendChild(this.layer);
  }

  sync(specs: readonly ButtonSpec[], toCss: (rect: Rect) => Rect, canvas: HTMLCanvasElement): void {
    const parentBox = this.parent.getBoundingClientRect();
    const canvasBox = canvas.getBoundingClientRect();
    const offsetX = canvasBox.left - parentBox.left;
    const offsetY = canvasBox.top - parentBox.top;
    const wanted = new Set<string>();
    for (const spec of specs) {
      wanted.add(spec.id);
      let entry = this.buttons.get(spec.id);
      if (entry === undefined) {
        entry = this.create(spec);
        this.buttons.set(spec.id, entry);
      }
      entry.handler = spec.onClick;
      entry.element.setAttribute('aria-label', spec.label);
      entry.element.title = spec.label;
      const css = toCss(spec.rect);
      const style = entry.element.style;
      style.left = `${offsetX + css.x}px`;
      style.top = `${offsetY + css.y}px`;
      style.width = `${css.w}px`;
      style.height = `${css.h}px`;
    }
    for (const [id, entry] of this.buttons) {
      if (!wanted.has(id)) {
        entry.element.remove();
        this.buttons.delete(id);
      }
    }
  }

  /** True when the last activation came from the keyboard (Enter), not from a pointer. */
  lastByKeyboard = false;

  focus(id: string): void {
    this.buttons.get(id)?.element.focus();
  }

  /** Takes focus off any console button (focus goes back to the page). */
  blurAll(): void {
    const active = document.activeElement;
    if (active instanceof HTMLElement && this.layer.contains(active)) active.blur();
  }

  contains(node: EventTarget | null): boolean {
    return node instanceof Node && this.layer.contains(node);
  }

  destroy(): void {
    this.layer.remove();
    this.buttons.clear();
  }

  private create(spec: ButtonSpec): DomButton {
    const element = document.createElement('button');
    element.type = 'button';
    element.style.cssText =
      'position:absolute;margin:0;padding:0;border:0;background:transparent;' +
      'cursor:pointer;pointer-events:auto;border-radius:2px;';
    element.addEventListener('focus', () => {
      // A 2 px periwinkle focus glow (yellow in high contrast), backed by an ink halo so it
      // reads on any art behind it. Gold stays the scanner highlight, so the two never mix.
      const { ring, halo } = this.focusColours();
      element.style.outline = `2px solid ${ring}`;
      element.style.outlineOffset = '2px';
      element.style.boxShadow = `0 0 0 4px ${halo}`;
    });
    element.addEventListener('blur', () => {
      element.style.outline = 'none';
      element.style.boxShadow = 'none';
    });
    const entry: DomButton = { element, handler: spec.onClick };
    // Space is always the child's signal (most assistive switches send Space), never a menu
    // action: the button ignores it and the key reaches the press adapter. Enter still works.
    const keepSpace = (event: KeyboardEvent): void => {
      if (event.code === 'Space' || event.key === ' ') event.preventDefault();
    };
    element.addEventListener('keydown', keepSpace);
    element.addEventListener('keyup', keepSpace);
    element.addEventListener('click', (event) => {
      // detail 0: Enter on a focused button. Anything else is a mouse or touch click, which
      // must not leave focus behind on a console button.
      this.lastByKeyboard = event.detail === 0;
      entry.handler();
      if (!this.lastByKeyboard) element.blur();
    });
    this.layer.appendChild(element);
    return entry;
  }
}

// ---------------------------------------------------------------------------
// Scene

interface TextOptions {
  readonly bold?: boolean;
  readonly align?: 'left' | 'center' | 'right';
  readonly originX?: number;
  readonly originY?: number;
  readonly wrap?: number;
  readonly family?: string;
}

export class ConsoleScene extends Phaser.Scene {
  private readonly props: ConsoleSceneProps;

  private settings: ConsoleViewSettings;
  private shell: ShellState = createShellFlow();
  private highlightIndex: number | null = 0;
  private summary: SessionSummary | null = null;
  private summaryTargetReached = false;
  private completion: CompletionView | null = null;
  private panelOpen = false;
  private noticeKey: string | null = null;

  private ready = false;
  /** The static room (wall, window, lamp, floor, rug, TV cabinet); transparent over the TV screen. */
  private roomImage!: Phaser.GameObjects.Image;
  private roomKey: string | null = null;
  private layerScreen!: Phaser.GameObjects.Container;
  private layerFade!: Phaser.GameObjects.Container;
  private layerShelf!: Phaser.GameObjects.Container;
  private layerMoving!: Phaser.GameObjects.Container;
  private layerBase!: Phaser.GameObjects.Container;
  private layerModal!: Phaser.GameObjects.Container;

  /** The layout the Phaser host sized the canvas with (null until set: computed from the canvas). */
  private artLayout: Layout | null = null;
  private lay: Layout = computeLayout({ cssWidth: 1280, cssHeight: 720, dpr: 1 });
  private plan: RoomPlan = planRoom(this.lay);
  private viewport: TvViewport = { x: 0, y: 0, width: 320, height: 240, scale: 1, cssPerArt: 1 };
  private readonly artModes = new Set<boolean>();

  /** The idle ghost on the TV picture (Home, insert title, completion), animated with `frameAt`. */
  private homeGhost: Phaser.GameObjects.Image | null = null;
  private homeGhostFrame = 0;
  private idleMs = 0;

  /** The ghost pointer above the highlighted spine, bobbing with `frameAt` (<= 2 Hz). */
  private homePointer: Phaser.GameObjects.Image | null = null;
  private homePointerBaseY = 0;
  private homePointerFrame = 0;

  /** The ghost pointer on the selected TV button, nudging right with `frameAt` (<= 2 Hz). */
  private menuPointer: Phaser.GameObjects.Image | null = null;
  private menuPointerBaseX = 0;
  private menuPointerFrame = 0;

  private transition!: Transition;
  private moving: Phaser.GameObjects.Container | null = null;
  private fadeCover: Phaser.GameObjects.Rectangle | null = null;
  /** TV warm-up drawing during the insert slide: the dark screen, the bright line and its opening. */
  private warmUp: Phaser.GameObjects.Graphics | null = null;
  private returningId: string | null = null;
  /** Set while the insert slide runs and the cartridge has not reached the slot: LED off, TV dark. */
  private insertDark = false;
  /** True when the picked spine was the raised (highlighted) one, so the slide starts pulled out. */
  private insertFromRaised = false;
  /** The click (with vibration) and the warm-up hum play once per insert. */
  private clickPending = false;
  private humPending = false;
  /** The insert chime plays once per insert, when the title shows. */
  private chimePending = false;
  private ledImage: Phaser.GameObjects.Image | null = null;

  private dom: DomButtons | null = null;
  private specs: ButtonSpec[] = [];
  private pendingFocus: string | null = null;
  private readonly onKeyDown = (event: KeyboardEvent): void => this.handleKey(event);

  constructor(props: ConsoleSceneProps) {
    super('console');
    this.props = props;
    this.settings = props.settings;
  }

  // ----- state setters ------------------------------------------------------

  setShellState(next: ShellState): void {
    const previous = this.shell;
    this.shell = next;
    if (this.ready) {
      if (next.screen === 'inserting' && previous.screen !== 'inserting' && next.cartridgeId !== null) {
        this.startInsert(next.cartridgeId);
      } else if (next.screen !== 'inserting' && this.transition.running) {
        this.transition.skip();
      }
      if (previous.screen === 'summary' && next.screen === 'home' && previous.cartridgeId !== null) {
        this.playReturn(previous.cartridgeId);
      } else if (next.screen === 'home') {
        this.clearMoving();
      }
    }
    this.redraw();
  }

  setHighlightIndex(index: number | null): void {
    this.highlightIndex = index;
    this.redraw();
  }

  setSummary(summary: SessionSummary | null, targetReached = false): void {
    this.summary = summary;
    this.summaryTargetReached = targetReached;
    this.redraw();
  }

  setCompletion(view: CompletionView | null): void {
    this.completion = view;
    this.redraw();
  }

  setPanelOpen(open: boolean): void {
    if (open === this.panelOpen) return;
    this.panelOpen = open;
    // The panel view moves focus into itself on open. On close the hatch button gets it back
    // only when the panel was opened from the keyboard; after a click or a tap focus goes back
    // to the page, so the child's next Space or Enter is a signal and never reopens the panel.
    this.pendingFocus = !open && this.dom?.lastByKeyboard === true ? 'hatch' : null;
    if (!open && this.pendingFocus === null) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) active.blur();
    }
    this.redraw();
  }

  setSettings(partial: Partial<ConsoleViewSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.redraw();
  }

  setLanguage(language: Lang): void {
    this.setSettings({ language });
  }

  setNotice(key: string | null): void {
    this.noticeKey = key;
    this.redraw();
  }

  skipTransition(): void {
    this.transition.skip();
  }

  getTvViewport(): TvViewport {
    return this.viewport;
  }

  /** The layout the Phaser host sized the canvas with; safe before `create`. */
  setArtLayout(layout: Layout): void {
    this.artLayout = layout;
    this.layout();
  }

  // ----- Phaser lifecycle ---------------------------------------------------

  create(): void {
    this.roomImage = this.add.image(0, 0, '__DEFAULT').setOrigin(0, 0);
    this.layerScreen = this.add.container(0, 0);
    this.layerFade = this.add.container(0, 0);
    this.layerShelf = this.add.container(0, 0);
    this.layerMoving = this.add.container(0, 0);
    this.layerBase = this.add.container(0, 0);
    this.layerModal = this.add.container(0, 0);
    // The camera stays transparent: the room covers everything but the TV screen.
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)');

    this.transition = createTransition(this.transitionView());
    this.transition.onEnd(() => this.props.onTransitionEnd());

    const parent = this.game.canvas.parentElement ?? document.body;
    this.dom = new DomButtons(parent, () => ({
      ring: hexOf('periwinkle', this.settings.highContrast),
      halo: hexOf('ink', this.settings.highContrast),
    }));

    this.input.on('pointerdown', () => {
      if (!this.panelOpen) this.props.onBlankPress();
    });
    window.addEventListener('keydown', this.onKeyDown);
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.teardown());
    this.events.once('destroy', () => this.teardown());

    this.ready = true;
    this.layout();
    if (this.shell.screen === 'inserting' && this.shell.cartridgeId !== null) {
      this.startInsert(this.shell.cartridgeId);
    }
    this.props.onReady?.();
  }

  override update(_time: number, delta: number): void {
    this.transition.update(delta);
    this.animateIdle(delta);
    this.props.onFrame?.(delta);
  }

  private teardown(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.scale.off('resize', this.layout, this);
    this.dom?.destroy();
    this.dom = null;
    this.ready = false;
  }

  /** Idle ghost on the TV: 2 frames at 1 Hz; held on frame 0 under reduced motion. */
  private animateIdle(delta: number): void {
    if (Number.isFinite(delta) && delta > 0) this.idleMs += delta;
    const ghost = this.homeGhost;
    if (ghost !== null) {
      const frame = frameAt(GHOST_IDLE_ANIM, this.idleMs, this.settings.reducedMotion);
      if (frame !== this.homeGhostFrame) {
        this.homeGhostFrame = frame;
        ghost.setTexture(ghostFrameKey('idle', frame, this.settings.highContrast));
      }
    }
    // Ghost pointer beside the highlighted spine bobs up 2 art px (<= 2 Hz; static when reduced).
    const pointer = this.homePointer;
    if (pointer !== null) {
      const frame = frameAt(POINTER_BOB_ANIM, this.idleMs, this.settings.reducedMotion);
      if (frame !== this.homePointerFrame) {
        this.homePointerFrame = frame;
        pointer.setY(this.homePointerBaseY - frame * POINTER_BOB_PX);
      }
    }
    // Ghost pointer on the selected TV button nudges toward its caption (same spec, same limits).
    const menu = this.menuPointer;
    if (menu !== null) {
      const frame = frameAt(POINTER_BOB_ANIM, this.idleMs, this.settings.reducedMotion);
      if (frame !== this.menuPointerFrame) {
        this.menuPointerFrame = frame;
        menu.setX(this.menuPointerBaseX + frame * POINTER_BOB_PX);
      }
    }
  }

  // ----- keyboard -----------------------------------------------------------

  private handleKey(event: KeyboardEvent): void {
    if (this.shell.screen !== 'home' || this.panelOpen || this.props.shelf.length === 0) return;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        this.props.onMoveHighlight(1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        this.props.onMoveHighlight(-1);
        break;
      case 'Enter':
        // A focused button handles Enter itself through its click event.
        if (this.dom?.contains(event.target) === true) return;
        event.preventDefault();
        this.props.onPickHighlighted();
        break;
      default:
        break;
    }
  }

  // ----- layout -------------------------------------------------------------

  private layout(): void {
    if (!this.ready) return;
    const layout =
      this.artLayout ?? computeLayout({ cssWidth: this.scale.width, cssHeight: this.scale.height, dpr: 1 });
    this.lay = layout;
    this.plan = planRoom(layout);

    // One art px = `prescale` canvas px, from the canvas top-left.
    const cam = this.cameras.main;
    cam.setViewport(0, 0, this.scale.width, this.scale.height);
    cam.setOrigin(0, 0);
    cam.setZoom(Math.max(1, Math.round(layout.prescale)));
    cam.setScroll(0, 0);

    const tv = layout.regions.tvScreen;
    const next: TvViewport = { x: tv.x, y: tv.y, width: tv.w, height: tv.h, scale: 1, cssPerArt: layout.cssPerArt };
    const changed =
      next.x !== this.viewport.x ||
      next.y !== this.viewport.y ||
      next.width !== this.viewport.width ||
      next.height !== this.viewport.height ||
      next.cssPerArt !== this.viewport.cssPerArt;
    this.viewport = next;
    this.redraw();
    if (changed) this.props.onViewportChange?.(next);
  }

  private toCss(rect: Rect): Rect {
    return toCssRect(rect, this.lay);
  }

  /** Canvas px per art px. */
  private get prescale(): number {
    return Math.max(1, Math.round(this.lay.prescale));
  }

  /** Body-font size in art px for at least 16 CSS px. */
  private get bodyArtPx(): number {
    return Math.max(6, Math.ceil(BODY_MIN_CSS / this.lay.cssPerArt));
  }

  // ----- art textures -------------------------------------------------------

  private ensureArt(): void {
    const hc = this.settings.highContrast;
    if (this.artModes.has(hc)) return;
    registerArt(this, hc);
    this.artModes.add(hc);
  }

  /** Uploads a palette-index raster as a canvas texture (once per key). */
  private putRaster(key: string, raster: RoomRaster, highContrast: boolean): boolean {
    if (this.textures.exists(key)) return true;
    const texture = this.textures.createCanvas(key, raster.width, raster.height);
    if (texture === null) return false;
    const ctx = texture.getContext();
    const image = ctx.createImageData(raster.width, raster.height);
    image.data.set(rasterToRgba(raster, highContrast));
    ctx.putImageData(image, 0, 0);
    texture.refresh();
    return true;
  }

  /** Repaints the room texture when the layout or the mode changed. */
  private ensureRoom(): void {
    const hc = this.settings.highContrast;
    const key = `room:${roomSignature(this.lay)}${hc ? ':hc' : ''}`;
    if (key === this.roomKey) return;
    if (!this.putRaster(key, paintRoom(this.lay, hc), hc)) return;
    this.roomImage.setTexture(key);
    const old = this.roomKey;
    this.roomKey = key;
    if (old !== null && old !== key && this.textures.exists(old)) this.textures.remove(old);
  }

  private screenGlowKey(): string {
    const hc = this.settings.highContrast;
    const key = `room:screen${hc ? ':hc' : ''}`;
    const tv = this.lay.regions.tvScreen;
    this.putRaster(key, paintScreenGlow(tv.w, tv.h, hc), hc);
    return key;
  }

  // ----- drawing helpers ----------------------------------------------------

  private colour(token: PaletteToken): number {
    return toInt(token, this.settings.highContrast);
  }

  private tr(key: string, values?: Record<string, string | number>): string {
    return t(key, this.settings.language, values);
  }

  /** Body-font text (descriptions, numbers, notices), rendered at canvas resolution. */
  private text(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    content: string,
    size: number,
    color: string,
    options: TextOptions = {},
  ): Phaser.GameObjects.Text {
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: options.family ?? BODY_FONT,
      fontSize: `${size}px`,
      fontStyle: options.bold === true ? 'bold' : 'normal',
      color,
      align: options.align ?? 'center',
      // Rendered at canvas resolution, so text is never stretched by the camera zoom.
      resolution: Math.max(2, this.prescale),
    };
    if (options.wrap !== undefined) style.wordWrap = { width: options.wrap, useAdvancedWrap: true };
    const label = this.add.text(x, y, content, style);
    label.setOrigin(options.originX ?? 0.5, options.originY ?? 0.5);
    layer.add(label);
    return label;
  }

  private gfx(layer: Phaser.GameObjects.Container): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    layer.add(g);
    return g;
  }

  private addSpec(id: string, rect: Rect, label: string, onClick: () => void): void {
    this.specs.push({ id, rect, label, onClick });
  }

  // ----- redraw -------------------------------------------------------------

  private redraw(): void {
    if (!this.ready) return;
    this.ensureArt();
    this.ensureRoom();
    this.homeGhost = null;
    this.homePointer = null;
    this.menuPointer = null;
    this.ledImage = null;
    this.layerScreen.removeAll(true);
    this.layerShelf.removeAll(true);
    this.layerBase.removeAll(true);
    this.layerModal.removeAll(true);
    this.specs = [];

    this.drawScreen();
    this.drawShelf();
    this.drawBase();
    this.drawBrandPlate();
    this.drawNotice();
    if (this.panelOpen) this.drawPanel();

    this.dom?.sync(this.specs, (rect) => this.toCss(rect), this.game.canvas);
    if (this.pendingFocus !== null) {
      this.dom?.focus(this.pendingFocus);
      this.pendingFocus = null;
    }
  }

  private isTvHole(): boolean {
    return this.shell.screen === 'playing' && this.completion === null && !this.transition.running;
  }

  // ----- TV picture -----------------------------------------------------------

  /** Whatever the TV shows when the game is not on it. Nothing at all while the TV is a hole. */
  private drawScreen(): void {
    if (this.isTvHole()) return;
    const tv = this.lay.regions.tvScreen;
    if (this.shell.screen === 'home') {
      this.drawHomePicture(tv);
    } else if (this.completion !== null) {
      this.drawCompletion(tv, this.completion);
    } else if (this.shell.screen === 'summary') {
      this.drawSummaryPicture(tv, this.summary ?? EMPTY_SUMMARY, this.summaryTargetReached);
    } else if (this.shell.screen === 'inserting') {
      this.drawInsertPicture(tv);
    } else {
      // Playing while the insert still finishes: the screen stays dark.
      const g = this.gfx(this.layerScreen);
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(tv.x, tv.y, tv.w, tv.h);
    }
  }

  /** Home: the console's title picture, the brand, the idle ghost and the purpose line. */
  private drawHomePicture(tv: Rect): void {
    const hc = this.settings.highContrast;
    const layer = this.layerScreen;
    layer.add(this.add.image(tv.x, tv.y, this.screenGlowKey()).setOrigin(0, 0));

    // Brand, centred on its ink, with a thin ember drop shadow down-right (light from the top-left),
    // at the largest scale that fits, and the four-colour 16-bit stripe under it.
    const ink = inkBounds(rasterizeText(CONSOLE_BRAND, 'gold').rows);
    const s = Math.max(1, Math.min(TV_LOGO_SCALE, Math.floor((tv.w - 32) / Math.max(1, ink.w))));
    const logoX = tv.x + Math.floor((tv.w - ink.w * s) / 2) - ink.x * s;
    const logoY = tv.y + 30 - ink.y * s;
    if (!hc) {
      const shadow = textTexture(this, CONSOLE_BRAND, 'ember', s, hc);
      layer.add(this.add.image(logoX + LOGO_SHADOW, logoY + LOGO_SHADOW, shadow).setOrigin(0, 0));
    }
    layer.add(this.add.image(logoX, logoY, textTexture(this, CONSOLE_BRAND, 'gold', s, hc)).setOrigin(0, 0));
    const stripeY = tv.y + 30 + ink.h * s + 5;
    const stripe = this.gfx(layer);
    STRIPE_TOKENS.forEach((token, i) => {
      stripe.fillStyle(hc ? (i % 2 === 0 ? 0xffff00 : 0xffffff) : this.colour(token), 1);
      stripe.fillRect(logoX + ink.x * s, stripeY + i * 2, ink.w * s, 2);
    });

    const ghostSize = 16 * TV_GHOST_SCALE;
    const frame = frameAt(GHOST_IDLE_ANIM, this.idleMs, this.settings.reducedMotion);
    const ghost = this.add
      .image(tv.x + Math.floor((tv.w - ghostSize) / 2), tv.y + 96, ghostFrameKey('idle', frame, hc))
      .setOrigin(0, 0)
      .setScale(TV_GHOST_SCALE);
    layer.add(ghost);
    this.homeGhost = ghost;
    this.homeGhostFrame = frame;

    // The purpose line in the body font, cream on indigoDeep (a TEXT_PAIRS pair).
    this.text(layer, tv.x + tv.w / 2, tv.y + 190, this.tr('console.purpose'), this.bodyArtPx, this.cssHex('cream'), {
      family: BODY_FONT,
      bold: false,
      wrap: tv.w - 32,
      originY: 0,
    });
  }

  private cssHex(token: PaletteToken): string {
    return `#${this.colour(token).toString(16).padStart(6, '0')}`;
  }

  // ----- TV dialogs: insert title, completion, summary ------------------------

  private get glyph(): number {
    return Math.max(1, this.lay.glyphScale);
  }

  /**
   * Preferred kiro8 scale on the TV: at least 2, so the 320x240 picture reads the
   * same on every screen (the TV is one art grid); never below the glyph scale.
   * Callers fall back to `glyph` when the larger text does not fit.
   */
  private get tvScale(): number {
    return Math.max(2, this.glyph);
  }

  /** Text scales to try on the TV, largest first. */
  private get tvScales(): readonly number[] {
    return this.tvScale === this.glyph ? [this.glyph] : [this.tvScale, this.glyph];
  }

  /** Body-font size on the TV for a kiro8 scale: matched to its cell, never under 16 CSS px. */
  private tvBodyPx(scale: number): number {
    return Math.max(this.bodyArtPx, Math.round(GLYPH_H * scale * 0.75));
  }

  /** The lit TV background behind every TV picture: the dithered glow (flat black in high contrast). */
  private drawScreenGlow(tv: Rect): void {
    this.layerScreen.add(this.add.image(tv.x, tv.y, this.screenGlowKey()).setOrigin(0, 0));
  }

  /**
   * A 16-bit menu window from the nine-slice dialog sprites: ink border,
   * lavender bevel, indigoDeep fill (black, white, black in high contrast).
   * `outer` is the frame's outer edge in art px.
   */
  private dialogFrame(layer: Phaser.GameObjects.Container, outer: Rect): void {
    const hc = this.settings.highContrast;
    const c = 8; // corner and edge tile size
    const r: Rect = {
      x: Math.round(outer.x),
      y: Math.round(outer.y),
      w: Math.max(2 * c, Math.round(outer.w)),
      h: Math.max(2 * c, Math.round(outer.h)),
    };
    const g = this.gfx(layer);
    g.fillStyle(this.colour('indigoDeep'), 1);
    g.fillRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6);
    const edge = (x: number, y: number, w: number, h: number, name: SpriteName): Phaser.GameObjects.TileSprite => {
      const tile = this.add.tileSprite(x, y, w, h, spriteKey(name, hc)).setOrigin(0, 0);
      layer.add(tile);
      return tile;
    };
    if (r.w > 2 * c) {
      edge(r.x + c, r.y, r.w - 2 * c, c, 'dialogEdgeH');
      edge(r.x + c, r.y + r.h - c, r.w - 2 * c, c, 'dialogEdgeH').setFlipY(true);
    }
    if (r.h > 2 * c) {
      edge(r.x, r.y + c, c, r.h - 2 * c, 'dialogEdgeV');
      edge(r.x + r.w - c, r.y + c, c, r.h - 2 * c, 'dialogEdgeV').setFlipX(true);
    }
    this.stamp(layer, spriteKey('dialogTL', hc), r.x, r.y);
    this.stamp(layer, spriteKey('dialogTR', hc), r.x + r.w - c, r.y);
    this.stamp(layer, spriteKey('dialogBL', hc), r.x, r.y + r.h - c);
    this.stamp(layer, spriteKey('dialogBR', hc), r.x + r.w - c, r.y + r.h - c);
  }

  /** Line gap that fits `count` lines of `lineH` into `height` (at most TEXT_GAP, never negative). */
  private lineGap(count: number, lineH: number, height: number): number {
    if (count <= 1) return 0;
    return Math.max(0, Math.min(TEXT_GAP, Math.floor((height - count * lineH) / (count - 1))));
  }

  /**
   * kiro8 lines, each centred in `box`, starting at `top`. An optional shadow
   * token draws a hard 1-glyph-px offset copy down-right (normal mode only).
   * Returns the drawn height.
   */
  private pixelLines(
    layer: Phaser.GameObjects.Container,
    lines: readonly string[],
    box: Rect,
    top: number,
    token: PaletteToken,
    scale: number,
    gap: number,
    shadow?: PaletteToken,
  ): number {
    const hc = this.settings.highContrast;
    const lineH = GLYPH_H * scale;
    lines.forEach((line, i) => {
      // The blank right column of the last glyph is not ink: shift half a column for true centring.
      const w = measureText(line) * scale - scale;
      const x = box.x + Math.floor((box.w - w) / 2);
      const y = top + i * (lineH + gap);
      if (shadow !== undefined && !hc) this.stamp(layer, textTexture(this, line, shadow, scale, hc), x + scale, y + scale);
      this.stamp(layer, textTexture(this, line, token, scale, hc), x, y);
    });
    return lines.length * lineH + Math.max(0, lines.length - 1) * gap;
  }

  /** The friendly ghost on the TV, idle-animated (static under reduced motion). */
  private tvGhost(layer: Phaser.GameObjects.Container, x: number, y: number, scale: number): void {
    const frame = frameAt(GHOST_IDLE_ANIM, this.idleMs, this.settings.reducedMotion);
    const ghost = this.stamp(layer, ghostFrameKey('idle', frame, this.settings.highContrast), x, y, scale);
    this.homeGhost = ghost;
    this.homeGhostFrame = frame;
  }

  /**
   * A pixel button on its layout rect: ink outline, pumpkin face with a gold
   * top light and an ember lip (gold face with a cream light when selected),
   * an ink kiro8 caption, and the ghost pointer on the selected one. High
   * contrast: white frame on black, or a yellow face with black text when selected.
   */
  private pixelButton(layer: Phaser.GameObjects.Container, r: Rect, label: string, selected: boolean): void {
    const hc = this.settings.highContrast;
    const g = this.gfx(layer);
    g.fillStyle(this.colour('ink'), 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    let lip = 2;
    if (hc) {
      lip = 0;
      if (selected) {
        g.fillStyle(this.colour('gold'), 1);
        g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      } else {
        this.frameRect(g, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, this.colour('cream'));
        this.frameRect(g, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 }, this.colour('cream'));
      }
    } else {
      const face: PaletteToken = selected ? 'gold' : 'pumpkin';
      const light: PaletteToken = selected ? 'cream' : 'gold';
      const shade: PaletteToken = selected ? 'pumpkin' : 'ember';
      g.fillStyle(this.colour(shade), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      g.fillStyle(this.colour(face), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2 - lip);
      g.fillStyle(this.colour(light), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, 1);
      g.fillRect(r.x + 1, r.y + 1, 1, r.h - 2 - lip);
    }

    // The pointer column is always reserved, so the caption never moves when the choice changes.
    const faceH = r.h - 2 - lip;
    const pointerX = r.x + 6;
    const token: PaletteToken = hc && !selected ? 'cream' : 'ink';
    // Largest TV scale whose caption fits on one line of the face; else the glyph scale, wrapped.
    const layoutFor = (scale: number): { ps: number; capLeft: number; lines: readonly string[] } => {
      const ps = Math.max(1, Math.min(scale, Math.floor((faceH - 2) / 10)));
      const capLeft = pointerX + 10 * ps + 2 * POINTER_BOB_PX + 4;
      return { ps, capLeft, lines: wrapText(label, r.x + r.w - 6 - capLeft, scale) };
    };
    let F = this.glyph;
    let plan = layoutFor(F);
    for (const scale of this.tvScales) {
      const candidate = layoutFor(scale);
      if (candidate.lines.length === 1 && GLYPH_H * scale <= faceH - 2) {
        F = scale;
        plan = candidate;
        break;
      }
    }
    const { ps, capLeft } = plan;
    const lineH = GLYPH_H * F;
    const lines = plan.lines.slice(0, 2);
    const fit = lines.length * lineH <= faceH ? lines : lines.slice(0, 1);
    const gap = this.lineGap(fit.length, lineH, faceH - 2);
    const textH = fit.length * lineH + (fit.length - 1) * gap;
    const top = r.y + 1 + Math.floor((faceH - textH) / 2);
    fit.forEach((line, i) => {
      const w = measureText(line) * F - F;
      const x = Math.max(capLeft, r.x + Math.floor((r.w - w) / 2));
      this.stamp(layer, textTexture(this, line, token, F, hc), x, top + i * (lineH + gap));
    });

    if (!selected) return;
    const pointerY = r.y + 1 + Math.floor((faceH - 10 * ps) / 2);
    if (hc) {
      // Static in high contrast, drawn edge-aware so the outline reads on the yellow face.
      this.drawSpriteArt(this.gfx(layer), SPRITES.ghostPointer.rows, pointerX, pointerY, ps);
      return;
    }
    const frame = frameAt(POINTER_BOB_ANIM, this.idleMs, this.settings.reducedMotion);
    this.menuPointer = this.stamp(layer, spriteKey('ghostPointer', false), pointerX + frame * POINTER_BOB_PX, pointerY, ps);
    this.menuPointerBaseX = pointerX;
    this.menuPointerFrame = frame;
  }

  /** Insert: the game's title on the lit TV, gold kiro8 with an ember shadow, and the ghost. */
  private drawInsertPicture(tv: Rect): void {
    const layer = this.layerScreen;
    this.drawScreenGlow(tv);
    const entry = this.entryById(this.shell.cartridgeId);
    const text = this.tr('insert.title', { title: entry === undefined ? '' : this.localizedTitle(entry) });
    const box = this.lay.dialog;
    const F = this.glyph;
    let scale = this.tvScale;
    let lines = wrapText(text, box.w, scale);
    if (lines.length > 3) {
      scale = F;
      lines = wrapText(text, box.w, F);
    }
    lines = lines.slice(0, this.lay.textLineBudget.dialog);
    const gap = 2 * scale;
    const textH = lines.length * GLYPH_H * scale + (lines.length - 1) * gap;
    const ghostScale = textH + 48 + 16 <= tv.h - 24 ? 3 : 2;
    const ghostH = 16 * ghostScale;
    const blockH = ghostH + 16 + textH;
    const top = tv.y + Math.max(8, Math.floor((tv.h - blockH) / 2));
    this.tvGhost(layer, tv.x + Math.floor((tv.w - ghostH) / 2), top, ghostScale);
    this.pixelLines(layer, lines, box, top + ghostH + 16, 'gold', scale, gap, 'ember');
  }

  /**
   * Completion: the friendly message in a dialog box (kiro8, within 4 lines),
   * the "play again" and "EJECT" pixel buttons with the scanner's choice
   * marked, and the session values in a strip below.
   */
  private drawCompletion(tv: Rect, view: CompletionView): void {
    const layer = this.layerScreen;
    const d = this.lay.dialog;
    const lines = buildSummaryLines(view.summary, view.targetReached, this.settings.language);
    this.drawScreenGlow(tv);
    this.dialogFrame(layer, inflate(d, DIALOG_INSET));

    const budget = this.lay.textLineBudget.dialog;
    // Largest TV scale whose message fits the box within the line budget, leaving room to breathe.
    let F = this.glyph;
    let message: readonly string[] = wrapText(lines.message, d.w, F).slice(0, budget);
    for (const scale of this.tvScales) {
      const wrapped = wrapText(lines.message, d.w, scale);
      if (wrapped.length <= budget && wrapped.length * GLYPH_H * scale <= d.h) {
        F = scale;
        message = wrapped;
        break;
      }
    }
    const lineH = GLYPH_H * F;
    const gap = this.lineGap(message.length, lineH, d.h);
    const msgH = message.length * lineH + (message.length - 1) * gap;
    // The ghost joins in when the box has room for it above the message.
    const ghostScale = Math.min(3, Math.floor((d.h - msgH - 3 * TEXT_GAP) / 16));
    const ghostH = ghostScale >= 2 ? 16 * ghostScale : 0;
    const between = ghostH > 0 ? Math.min(12, Math.floor((d.h - msgH - ghostH) / 3)) : 0;
    const blockH = ghostH + between + msgH;
    const top = d.y + Math.floor((d.h - blockH) / 2);
    if (ghostH > 0) this.tvGhost(layer, d.x + Math.floor((d.w - ghostH) / 2), top, ghostScale);
    this.pixelLines(layer, message, d, top + ghostH + between, 'cream', F, gap);

    const [again, eject] = this.lay.choiceButtons;
    this.pixelButton(layer, again, this.tr('button.playAgain'), view.choiceIndex === 0);
    this.pixelButton(layer, eject, this.tr('button.eject'), view.choiceIndex === 1);
    this.drawValueStrip(layer, this.lay.summaryButton, view.summary, lines);

    if (this.panelOpen) return;
    this.addSpec('play-again', again, this.tr('a11y.playAgain'), () => this.props.onPlayAgain());
    this.addSpec('choice-eject', eject, this.tr('a11y.eject'), () => this.props.onEject());
  }

  /**
   * The session values in one small window: an icon and a body-font number
   * for repetitions, active time and longest hold, spread evenly. Falls back to
   * the bare repetition count, then to no icons, when the values are too wide.
   */
  private drawValueStrip(layer: Phaser.GameObjects.Container, r: Rect, summary: SessionSummary, lines: SummaryLines): void {
    this.dialogFrame(layer, r);
    const inner = inflate(r, -DIALOG_INSET);
    const icons: readonly SpriteName[] = ['statPress', 'statClock', 'statHold'];
    const values = lines.rows.map((row) => row.value);
    const count = String(Math.max(0, Math.floor(Number.isFinite(summary.repetitions) ? summary.repetitions : 0)));
    const iconS = Math.max(1, Math.min(this.tvScale, Math.floor(inner.h / 10)));
    const iconW = 10 * iconS;
    const colour = this.cssHex('gold');
    const make = (content: string): Phaser.GameObjects.Text =>
      this.text(layer, 0, 0, content, this.tvBodyPx(iconS), colour, { originX: 0, originY: 0.5, align: 'left' });
    const texts = values.map(make);
    const width = (withIcons: boolean): number =>
      texts.reduce((sum, t) => sum + Math.ceil(t.width) + (withIcons ? iconW + 3 : 0), 0);
    let withIcons = true;
    if (width(true) > inner.w - 8) {
      texts[0]?.setText(count);
      if (width(true) > inner.w - 8) withIcons = false;
    }
    const used = width(withIcons);
    const space = Math.max(0, Math.floor((inner.w - used) / (texts.length + 1)));
    const cy = inner.y + Math.floor(inner.h / 2);
    const g = this.gfx(layer);
    let x = inner.x + space;
    texts.forEach((label, i) => {
      if (withIcons) {
        const icon = SPRITES[icons[i] ?? 'statPress'];
        this.drawSpriteArt(g, icon.rows, x, cy - Math.floor(iconW / 2), iconS);
        x += iconW + 3;
      }
      label.setPosition(x, cy);
      x += Math.ceil(label.width) + space;
    });
  }

  /**
   * Summary: one tall dialog with the heading, a row per value (kiro8 label,
   * body-font number on the right), the friendly message, and the large
   * "back to shelf" button. Picks the richest arrangement that fits: heading
   * and icons first, then a body-font message, then without icons, then
   * without the heading. No minus signs, scores or failure words: the values
   * come from buildSummaryLines.
   */
  private drawSummaryPicture(tv: Rect, summary: SessionSummary, targetReached: boolean): void {
    const layer = this.layerScreen;
    const hc = this.settings.highContrast;
    const lines = buildSummaryLines(summary, targetReached, this.settings.language);
    const button = this.lay.summaryButton;
    const d = this.lay.dialog;
    const outer: Rect = {
      x: d.x - DIALOG_INSET,
      y: d.y - DIALOG_INSET,
      w: d.w + 2 * DIALOG_INSET,
      h: button.y - 3 - (d.y - DIALOG_INSET),
    };
    this.drawScreenGlow(tv);
    this.dialogFrame(layer, outer);
    const box = inflate(outer, -DIALOG_INSET);
    // The value rows keep 3 art px clear of the frame on both sides.
    const rowsBox: Rect = { x: box.x + 3, y: box.y, w: box.w - 6, h: box.h };
    const budget = this.lay.textLineBudget.summaryRow;

    interface Texts {
      readonly values: readonly Phaser.GameObjects.Text[];
      readonly message: Phaser.GameObjects.Text;
    }
    const makeTexts = (scale: number): Texts => ({
      values: lines.rows.map((row) =>
        this.text(layer, 0, 0, row.value, this.tvBodyPx(scale), this.cssHex('gold'), { originX: 1, originY: 0, align: 'right' }),
      ),
      message: this.text(layer, 0, 0, lines.message, this.tvBodyPx(scale), this.cssHex('cream'), {
        originX: 0.5,
        originY: 0,
        wrap: box.w,
      }),
    });

    interface RowPlan {
      readonly label: readonly string[];
      readonly beside: boolean;
      readonly h: number;
    }
    interface Plan {
      readonly scale: number;
      readonly texts: Texts;
      readonly title: readonly string[];
      readonly icons: boolean;
      readonly message: readonly string[] | null; // kiro8 lines, or null for the body-font message
      readonly rows: readonly RowPlan[];
      readonly h: number;
    }

    const plansFor = (scale: number, texts: Texts): Plan[] => {
      const lineH = GLYPH_H * scale;
      const block = (n: number): number => n * lineH + Math.max(0, n - 1) * TEXT_GAP;
      const iconW = 10 * scale + 3;
      const planRow = (label: string, value: Phaser.GameObjects.Text, icon: boolean): RowPlan => {
        const avail = rowsBox.w - (icon ? iconW : 0);
        const vh = Math.ceil(value.height);
        // The last glyph's blank right column may sit in the gap before the value.
        const narrow = avail - Math.ceil(value.width) - 6 + scale;
        const longest = Math.max(...label.split(' ').map((word) => measureText(word) * scale));
        // Beside the value when every word fits next to it, else the value goes on a line below.
        const nearValue = longest <= narrow ? wrapText(label, narrow, scale) : [];
        if (nearValue.length > 0 && nearValue.length <= budget) {
          return { label: nearValue, beside: true, h: Math.max(block(nearValue.length), vh) };
        }
        const full = wrapText(label, avail, scale).slice(0, budget);
        return { label: full, beside: false, h: block(full.length) + 2 + vh };
      };
      const title = wrapText(lines.title, box.w, scale);
      const pixelMessage = wrapText(lines.message, box.w, scale);
      const plan = (withTitle: boolean, icons: boolean, pixel: boolean): Plan => {
        const rows = lines.rows.map((row, i) => planRow(row.label, texts.values[i]!, icons));
        const rowsH = rows.reduce((sum, row) => sum + row.h, 0) + (rows.length - 1) * TEXT_GAP;
        const titleH = withTitle ? block(title.length) + TEXT_GAP : 0;
        const messageH = pixel ? block(pixelMessage.length) : Math.ceil(texts.message.height);
        return {
          scale,
          texts,
          title: withTitle ? title : [],
          icons,
          message: pixel ? pixelMessage : null,
          rows,
          h: titleH + rowsH + messageH + 2 * TEXT_GAP + 1,
        };
      };
      const plans: Plan[] = [];
      for (const withTitle of [true, false]) {
        for (const pixel of [true, false]) {
          for (const icons of [true, false]) plans.push(plan(withTitle, icons, pixel));
        }
      }
      return plans;
    };

    // Rank: every value beside its label (even rows) first, then the heading, then the
    // kiro8 message, then the icons. Ties keep the order above.
    const score = (p: Plan): number =>
      (p.rows.every((row) => row.beside) ? 16 : 0) +
      (p.title.length > 0 ? 8 : 0) +
      (p.message !== null ? 4 : 0) +
      (p.icons ? 2 : 0);
    const best = (plans: readonly Plan[]): Plan | undefined =>
      plans.filter((p) => p.h <= box.h).reduce<Plan | undefined>((a, p) => (a === undefined || score(p) > score(a) ? p : a), undefined);

    // The richest arrangement that fits, at the largest TV scale first.
    const made: Texts[] = [];
    let chosen: Plan | undefined;
    for (const scale of this.tvScales) {
      const texts = makeTexts(scale);
      made.push(texts);
      const plans = plansFor(scale, texts);
      chosen = best(plans);
      if (chosen !== undefined) break;
      // Nothing fits even at the glyph scale: the most compact arrangement.
      if (scale === this.glyph) chosen = plans[plans.length - 1];
    }
    if (chosen === undefined) return;
    for (const texts of made) {
      if (texts === chosen.texts) continue;
      texts.values.forEach((v) => v.destroy());
      texts.message.destroy();
    }
    const F = chosen.scale;
    const lineH = GLYPH_H * F;
    const values = chosen.texts.values;

    // Spread the spare height evenly around the blocks (heading, rows, message).
    const blocks = chosen.title.length > 0 ? 3 : 2;
    const spare = Math.max(0, box.h - chosen.h);
    const pad = Math.min(14, Math.floor(spare / (blocks + 1)));
    let y = box.y + pad + Math.floor((spare - pad * (blocks + 1)) / 2);

    if (chosen.title.length > 0) {
      y += this.pixelLines(layer, chosen.title, box, y, 'gold', F, TEXT_GAP, 'ember') + TEXT_GAP + pad;
    }

    const g = this.gfx(layer);
    const iconW = 10 * F + 3;
    chosen.rows.forEach((row, i) => {
      const value = values[i]!;
      let x = rowsBox.x;
      if (chosen.icons) {
        const icon = SPRITES[(['statPress', 'statClock', 'statHold'] as const)[i] ?? 'statPress'];
        this.drawSpriteArt(g, icon.rows, x, y, F);
        x += iconW;
      }
      row.label.forEach((line, j) => {
        this.stamp(layer, textTexture(this, line, 'cream', F, hc), x, y + j * (lineH + TEXT_GAP));
      });
      const labelH = row.label.length * lineH + (row.label.length - 1) * TEXT_GAP;
      const vh = Math.ceil(value.height);
      // Beside: centred on the label's last line; otherwise on its own line below.
      const lastLineY = y + labelH - lineH;
      const vy = row.beside ? lastLineY + Math.floor((lineH - vh) / 2) : y + labelH + 2;
      value.setPosition(rowsBox.x + rowsBox.w, Math.max(y, vy));
      y += row.h + TEXT_GAP;
    });
    y += pad - TEXT_GAP;

    // A dotted lavender rule between the values and the message.
    const ruleY = y - Math.ceil(pad / 2) - 1;
    if (pad >= 2) {
      g.fillStyle(this.colour('lavender'), 1);
      for (let x = box.x + 4; x < box.x + box.w - 4; x += 2) g.fillRect(x, ruleY, 1, 1);
    }
    if (chosen.message !== null) {
      chosen.texts.message.destroy();
      this.pixelLines(layer, chosen.message, box, y + 1, 'cream', F, TEXT_GAP);
    } else {
      chosen.texts.message.setPosition(box.x + Math.floor(box.w / 2), y + 1);
    }

    this.pixelButton(layer, button, this.tr('button.backToShelf'), true);
    if (!this.panelOpen) {
      this.addSpec('dismiss', button, this.tr('a11y.backToShelf'), () => this.props.onSummaryDismiss());
    }
  }

  // ----- brand plate and notice ---------------------------------------------

  /** The brand from CONSOLE_BRAND in the pixel font, gold on an ink plate on the console strip. */
  private drawBrandPlate(): void {
    const plate = this.plan.brandPlate;
    if (plate === null) return;
    const hc = this.settings.highContrast;
    const g = this.gfx(this.layerBase);
    const r = plate.rect;
    g.fillStyle(this.colour('ink'), 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    if (hc) {
      g.fillStyle(this.colour('cream'), 1);
      g.fillRect(r.x, r.y, r.w, 1);
      g.fillRect(r.x, r.y + r.h - 1, r.w, 1);
      g.fillRect(r.x, r.y, 1, r.h);
      g.fillRect(r.x + r.w - 1, r.y, 1, r.h);
    } else {
      // A lit top edge and a plum lower lip: the plate sits proud of the strip.
      g.fillStyle(this.colour('plum'), 1);
      g.fillRect(r.x + 1, r.y + r.h - 1, r.w - 2, 1);
    }
    const key = textTexture(this, CONSOLE_BRAND, 'gold', plate.scale, hc);
    this.layerBase.add(this.add.image(plate.text.x, plate.text.y, key).setOrigin(0, 0));
  }

  /** The notice (for example a microphone error), body font, cream on an ink plate. */
  private drawNotice(): void {
    if (this.noticeKey === null) return;
    const area = this.lay.regions.notice;
    const layer = this.layerBase;
    const g = this.gfx(layer);
    const label = this.text(layer, 0, 0, this.tr(this.noticeKey), this.bodyArtPx, this.cssHex('cream'), {
      family: BODY_FONT,
      bold: false,
      wrap: area.w - 8,
      originX: 0.5,
      originY: 0,
    });
    const h = Math.max(area.h, Math.ceil(label.height) + 4);
    const y = Math.max(0, Math.min(area.y, this.lay.artHeight - 1 - h));
    g.fillStyle(this.colour('pumpkin'), 1);
    g.fillRect(area.x, y, area.w, h);
    g.fillStyle(this.colour('ink'), 1);
    g.fillRect(area.x + 1, y + 1, area.w - 2, h - 2);
    label.setPosition(area.x + Math.floor(area.w / 2), y + 2);
    layer.bringToTop(label);
  }

  // ----- shelf position of the cartridge -----------------------------------

  /** Id of the cartridge that is not on the shelf right now, if any. */
  private cartridgeOffShelf(): string | null {
    if (this.shell.screen !== 'home') return this.shell.cartridgeId;
    return this.returningId;
  }

  /** The cartridge standing in a shelf cell, facing the room (art px); `raised` lifts it 4 px. */
  private spineCard(cell: Rect, raised: boolean): Rect {
    const { w, h } = cartridgeSize(cell);
    return {
      x: cell.x + Math.floor((cell.w - w) / 2),
      y: cell.y + cell.h - h - 1 - (raised ? RAISE_ART_PX : 0),
      w,
      h,
    };
  }

  /** The spine card of shelf entry `index` (not raised), or null when it has no cell. */
  private shelfCard(index: number): Rect | null {
    if (index < 0) return null;
    const cell = this.lay.cartridgeSlots(index + 1)[index];
    return cell === undefined ? null : this.spineCard(cell, false);
  }

  /** Where a card ends inside the console: centred on the slot, its top on the strip's top lip, so the strip hides it. */
  private slotTarget(card: Rect): { x: number; y: number } {
    const slot = this.lay.regions.slot;
    return { x: slot.x + Math.floor((slot.w - card.w) / 2), y: this.lay.regions.consoleBody.y };
  }

  /** A moving copy of a spine card: a container with its top-left at the card's origin. */
  private buildMovingCard(entry: ShelfEntry, card: Rect): Phaser.GameObjects.Container {
    const container = this.add.container(card.x, card.y);
    const g = this.add.graphics();
    container.add(g);
    this.drawCardArt(g, entry, { x: 0, y: 0, w: card.w, h: card.h }, this.settings.highContrast);
    return container;
  }

  // ----- bookcase, spines, caption ------------------------------------------

  /** Darkest outline colour: ink normally, white in high contrast. */
  private get edgeColour(): number {
    return this.settings.highContrast ? 0xffffff : this.colour('ink');
  }

  /** Adds a sprite-texture image (origin top-left) to a layer at integer art px. */
  private stamp(
    layer: Phaser.GameObjects.Container,
    key: string,
    x: number,
    y: number,
    scale = 1,
  ): Phaser.GameObjects.Image {
    const img = this.add.image(Math.round(x), Math.round(y), key).setOrigin(0, 0);
    if (scale !== 1) img.setScale(scale);
    layer.add(img);
    return img;
  }

  /** 1-art-px rectangle outline in `color`. */
  private frameRect(g: Phaser.GameObjects.Graphics, r: Rect, color: number): void {
    g.fillStyle(color, 1);
    g.fillRect(r.x, r.y, r.w, 1);
    g.fillRect(r.x, r.y + r.h - 1, r.w, 1);
    g.fillRect(r.x, r.y, 1, r.h);
    g.fillRect(r.x + r.w - 1, r.y, 1, r.h);
  }

  /**
   * Draws a sprite's rows straight onto a Graphics at integer scale `s`. Normal
   * colours come from the palette; high contrast flattens to white outlines,
   * yellow light sources and black elsewhere (same rule as the room art).
   */
  private drawSpriteArt(
    g: Phaser.GameObjects.Graphics,
    rows: readonly string[],
    x: number,
    y: number,
    s: number,
  ): void {
    const hc = this.settings.highContrast;
    const ox = Math.round(x);
    const oy = Math.round(y);
    const clear = (c: number, r: number): boolean => {
      const ch = rows[r]?.charAt(c) ?? '';
      return ch === '' || SPRITE_PALETTE[ch] === undefined;
    };
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] ?? '';
      for (let c = 0; c < row.length; c++) {
        const token = SPRITE_PALETTE[row.charAt(c)];
        if (token === undefined) continue;
        let color: number;
        if (hc) {
          if (token === 'ink') {
            const edge = clear(c - 1, r) || clear(c + 1, r) || clear(c, r - 1) || clear(c, r + 1);
            color = edge ? 0xffffff : 0x000000;
          } else {
            color = GLOWING_TOKENS.has(token) ? 0xffff00 : 0x000000;
          }
        } else {
          color = this.colour(token);
        }
        g.fillStyle(color, 1);
        g.fillRect(ox + c * s, oy + r * s, s, s);
      }
    }
  }

  private drawShelf(): void {
    // Big screen: no shelf, no caption, only the TV and its control strip.
    if (this.lay.theatre) return;
    const layer = this.layerShelf;
    const hc = this.settings.highContrast;
    const book = this.lay.regions.bookcase;
    const entries = this.props.shelf;
    const cells = this.lay.cartridgeSlots(entries.length);

    this.drawBookcase(layer, book, hc);

    const off = this.cartridgeOffShelf();
    const home = this.shell.screen === 'home';
    const highlight = home && !this.panelOpen ? this.highlightIndex : null;

    // Empty cells hold a few decorations (books, a one-button switch), standing on the plank.
    for (const [index, cell] of this.lay.cartridgeSlots(12).entries()) {
      if (index < entries.length) continue;
      const decor = shelfDecoration(index);
      if (decor === null) continue;
      const dw = decor.rows[0]?.length ?? 0;
      const dh = decor.rows.length;
      if (dw > cell.w || dh > cell.h) continue;
      this.drawSpriteArt(this.gfx(layer), decor.rows, cell.x + Math.floor((cell.w - dw) / 2), cell.y + cell.h - dh, 1);
    }

    entries.forEach((entry, index) => {
      const cell = cells[index];
      if (cell === undefined || entry.manifest.id === off) return;
      this.drawSpine(layer, entry, cell, highlight === index, hc);
      if (home && !this.panelOpen) {
        const title = this.localizedTitle(entry);
        const goal = this.localizedGoal(entry);
        this.addSpec(`cart:${entry.manifest.id}`, cell, this.tr('a11y.cartridge', { title, goal }), () =>
          this.props.onPickCartridge(entry.manifest.id),
        );
      }
    });

    // Home: the highlighted cartridge. With a cartridge in the console: that one ("now playing").
    const shown = home ? (highlight === null ? undefined : entries[highlight]) : this.entryById(this.shell.cartridgeId);
    this.drawCaption(layer, shown, entries.length === 0, hc);
  }

  /** The wooden bookcase: ink outline, wood frame, dark back panel, shelf planks and a top ornament. */
  private drawBookcase(layer: Phaser.GameObjects.Container, book: Rect, hc: boolean): void {
    const g = this.gfx(layer);
    const frameT = 3;
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(book.x, book.y, book.w, book.h);
    const inner: Rect = { x: book.x + frameT, y: book.y + frameT, w: book.w - 2 * frameT, h: book.h - 2 * frameT };
    g.fillStyle(hc ? 0x000000 : this.colour('woodDark'), 1);
    g.fillRect(inner.x, inner.y, inner.w, inner.h);

    if (!hc) {
      // Wood frame ring, lit on the top and left, shaded on the bottom and right.
      g.fillStyle(this.colour('wood'), 1);
      g.fillRect(book.x + 1, book.y + 1, book.w - 2, frameT - 1);
      g.fillRect(book.x + 1, book.y + book.h - frameT, book.w - 2, frameT - 1);
      g.fillRect(book.x + 1, book.y + 1, frameT - 1, book.h - 2);
      g.fillRect(book.x + book.w - frameT, book.y + 1, frameT - 1, book.h - 2);
      g.fillStyle(this.colour('woodLight'), 1);
      g.fillRect(book.x + 1, book.y + 1, book.w - 2, 1);
      g.fillRect(book.x + 1, book.y + 1, 1, book.h - 2);
      g.fillStyle(this.colour('woodDark'), 1);
      g.fillRect(book.x + 1, book.y + book.h - 2, book.w - 2, 1);
      g.fillRect(book.x + book.w - 2, book.y + 1, 1, book.h - 2);
    }

    // A plank under every shelf row of the fixed grid, so the case reads as full even with few books.
    const rowBottoms = new Set<number>();
    for (const c of this.lay.cartridgeSlots(12)) {
      const yb = c.y + c.h;
      if (yb > inner.y && yb <= inner.y + inner.h - 1) rowBottoms.add(yb);
    }
    for (const yb of rowBottoms) {
      g.fillStyle(hc ? 0xffffff : this.colour('wood'), 1);
      g.fillRect(inner.x, yb, inner.w, 3);
      if (!hc) {
        g.fillStyle(this.colour('woodLight'), 1);
        g.fillRect(inner.x, yb, inner.w, 1);
        g.fillStyle(this.colour('woodDark'), 1);
        g.fillRect(inner.x, yb + 2, inner.w, 1);
      }
    }

    this.drawOrnament(layer, book, hc);
  }

  /** A small pumpkin resting on top of the bookcase (landscape only, where the wall is above it). */
  private drawOrnament(layer: Phaser.GameObjects.Container, book: Rect, hc: boolean): void {
    if (this.lay.orientation !== 'landscape') return;
    const sprite = SPRITES.pumpkin;
    const ow = sprite.rows[0]?.length ?? 16;
    const oh = sprite.rows.length;
    const oy = book.y - oh + 1;
    const ox = book.x + book.w - ow - 6;
    if (oy < 2 || ox < book.x) return;
    const g = this.gfx(layer);
    this.drawSpriteArt(g, sprite.rows, ox, oy, 1);
  }

  /** One cartridge as a standing book: a labelColours card with the labelArt sprite as its emblem. */
  private drawSpine(
    layer: Phaser.GameObjects.Container,
    entry: ShelfEntry,
    cell: Rect,
    highlighted: boolean,
    hc: boolean,
  ): void {
    const card = this.spineCard(cell, highlighted);
    const edge = this.edgeColour;
    const g = this.gfx(layer);
    this.drawCardArt(g, entry, card, hc);
    if (highlighted) {
      this.frameRect(g, { x: card.x - 1, y: card.y - 1, w: card.w + 2, h: card.h + 2 }, hc ? 0xffff00 : this.colour('gold'));
      this.frameRect(g, { x: card.x - 2, y: card.y - 2, w: card.w + 4, h: card.h + 4 }, edge);
      this.placePointer(layer, card, hc);
    }
  }

  /**
   * One cartridge in `card` (art px on `g`): the lilac shell with grip
   * ridges, side notches and gold contacts, and the printed label in the
   * manifest's colours with the game's picture. High contrast: a white outline,
   * white ridges, a yellow band, the picture in the high-contrast rule.
   */
  private drawCardArt(g: Phaser.GameObjects.Graphics, entry: ShelfEntry, card: Rect, hc: boolean): void {
    const colors = entry.manifest.labelColors;
    const bg = hc ? 0x000000 : hexToInt(colors.background);
    const accent = hc ? 0xffff00 : hexToInt(colors.accent);
    const shell = cartridgeShell(card.w, card.h);
    const rows = shell.rows;
    const clear = (c: number, r: number): boolean => {
      const ch = rows[r]?.charAt(c) ?? '';
      return ch === '' || ch === '.';
    };
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] ?? '';
      for (let c = 0; c < row.length; c++) {
        const ch = row.charAt(c);
        if (ch === '.') continue;
        let color: number;
        if (ch === LABEL_BG) color = bg;
        else if (ch === LABEL_ACCENT) color = accent;
        else {
          const token = SPRITE_PALETTE[ch];
          if (token === undefined) continue;
          if (hc && token === 'ink') {
            const edge = clear(c - 1, r) || clear(c + 1, r) || clear(c, r - 1) || clear(c, r + 1);
            color = edge ? 0xffffff : 0x000000;
          } else {
            color = this.colour(token);
          }
        }
        g.fillStyle(color, 1);
        g.fillRect(card.x + c, card.y + r, 1, 1);
      }
    }
    // The label picture, centred in the label below the band.
    const picture = labelPictureSprite(entry.manifest.labelArt);
    const pw = picture.rows[0]?.length ?? 0;
    const ph = picture.rows.length;
    const area = shell.picture;
    this.drawSpriteArt(
      g,
      picture.rows,
      card.x + area.x + Math.floor((area.w - pw) / 2),
      card.y + area.y + Math.max(0, Math.floor((area.h - ph) / 2)),
      1,
    );
  }

  /** The 2-frame ghost pointer bobbing above the highlighted spine (<= 2 Hz; static when reduced/HC). */
  private placePointer(layer: Phaser.GameObjects.Container, card: Rect, hc: boolean): void {
    const sprite = SPRITES.ghostPointer;
    const sw = sprite.rows[0]?.length ?? 10;
    const sh = sprite.rows.length;
    const s = this.lay.glyphScale >= 2 ? 2 : 1;
    const x = card.x + Math.floor((card.w - sw * s) / 2);
    const baseY = card.y - sh * s - 1;
    if (baseY < 1) return;
    if (hc) {
      // Static in high contrast: drawn edge-aware so the outline stays visible on black.
      this.drawSpriteArt(this.gfx(layer), sprite.rows, x, baseY, s);
      return;
    }
    const frame = frameAt(POINTER_BOB_ANIM, this.idleMs, this.settings.reducedMotion);
    const img = this.stamp(layer, spriteKey('ghostPointer', false), x, baseY - frame * POINTER_BOB_PX, s);
    this.homePointer = img;
    this.homePointerBaseY = baseY;
    this.homePointerFrame = frame;
  }

  /**
   * The caption plaque: cream paper with an ink border. Shows the highlighted
   * cartridge's title (kiro8) and its therapy goal with a small goal icon, each
   * wrapped within 2 lines by `planCaption`; the empty-shelf message (`planShelfMessage`) when the shelf is empty.
   */
  private drawCaption(
    layer: Phaser.GameObjects.Container,
    highlighted: ShelfEntry | undefined,
    empty: boolean,
    hc: boolean,
  ): void {
    const cap = this.lay.regions.caption;
    const g = this.gfx(layer);
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(cap.x, cap.y, cap.w, cap.h);
    g.fillStyle(hc ? 0x000000 : this.colour('cream'), 1);
    g.fillRect(cap.x + 1, cap.y + 1, cap.w - 2, cap.h - 2);

    const token: PaletteToken = hc ? 'cream' : 'ink';
    const F = Math.max(1, this.lay.glyphScale);

    if (empty) {
      for (const line of planShelfMessage(cap, F, this.tr('shelf.empty'))) {
        this.stamp(layer, textTexture(this, line.text, token, F, hc), line.x, line.y, 1);
      }
      return;
    }
    if (highlighted === undefined) return;

    // Title, then the goal icon (cartridge accent) and the therapy goal, as planned by the pure caption plan.
    const plan = planCaption(cap, F, this.localizedTitle(highlighted), this.localizedGoal(highlighted));
    for (const line of [...plan.title, ...plan.goal]) {
      this.stamp(layer, textTexture(this, line.text, token, F, hc), line.x, line.y, 1);
    }
    const accentInt = hc ? 0xffff00 : hexToInt(highlighted.manifest.labelColors.accent);
    drawPixels(this.gfx(layer), GOAL_ICON, { a: accentInt }, plan.icon.x, plan.icon.y, F);
  }

  private localizedTitle(entry: ShelfEntry): string {
    return this.settings.language === 'pl' ? entry.manifest.title.pl : entry.manifest.title.en;
  }

  private localizedGoal(entry: ShelfEntry): string {
    return this.settings.language === 'pl' ? entry.manifest.therapyGoal.pl : entry.manifest.therapyGoal.en;
  }

  private entryById(id: string | null): ShelfEntry | undefined {
    return id === null ? undefined : this.props.shelf.find((e) => e.manifest.id === id);
  }

  // ----- interim console strip -----------------------------------------------

  // ----- console strip -------------------------------------------------------

  private drawBase(): void {
    const hc = this.settings.highContrast;
    const layer = this.layerBase;
    const { consoleBody: body, slot, led, eject, hatch, bigScreen } = this.lay.regions;

    this.drawConsoleBody(layer, body, hc);
    this.drawVents(layer, hc);
    this.drawSlotMouth(layer, slot, hc);

    // Power LED: steady on while a cartridge is in, dark otherwise; never blinking. During the
    // insert slide it stays dark until the cartridge clicks into the slot.
    if (led.w > 0 && led.h > 0) {
      const powered = this.shell.screen !== 'home' && !this.insertDark;
      const ledSprite = SPRITES.consoleLedOn;
      const lw = ledSprite.rows[0]?.length ?? 8;
      const lh = ledSprite.rows.length;
      const ls = Math.max(1, Math.min(Math.floor(led.w / lw), Math.floor(led.h / lh)));
      this.ledImage = this.stamp(
        layer,
        spriteKey(powered ? 'consoleLedOn' : 'consoleLedOff', hc),
        led.x + Math.floor((led.w - lw * ls) / 2),
        led.y + Math.floor((led.h - lh * ls) / 2),
        ls,
      );
    }

    this.drawEjectKey(layer, eject, hc);
    const ejectInteractive =
      (this.shell.screen === 'inserting' || this.shell.screen === 'playing') && !this.panelOpen;
    if (ejectInteractive) {
      this.addSpec('eject', eject, this.tr('a11y.eject'), () => this.props.onEject());
    }

    if (bigScreen.w > 0 && bigScreen.h > 0) {
      this.drawBigScreenKey(layer, bigScreen, hc);
      if (!this.panelOpen && this.props.onBigScreenToggle !== undefined) {
        const toggle = this.props.onBigScreenToggle;
        const on = this.settings.bigScreen === true;
        this.addSpec('big', bigScreen, this.tr(on ? 'a11y.bigScreenOff' : 'a11y.bigScreenOn'), () => toggle());
      }
    }

    this.drawHatch(layer, hatch, hc);
    if (!this.panelOpen) {
      this.addSpec('hatch', hatch, this.tr('a11y.hatch'), () => this.props.onHatchToggle());
    }
  }

  /**
   * The console body: lilac plastic with rounded corners and one ink
   * outline, lit from the top-left (a cream edge and a lavender band on top, a
   * lavender left edge), plum shadow on the right and a plum base, and the
   * four-colour 16-bit stripe running along the front above the base (in the
   * big-screen strip: four dots). High contrast: black with a white outline and
   * a yellow and white stripe.
   */
  private drawConsoleBody(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    if (r.w < 4 || r.h < 4) return;
    const g = this.gfx(layer);
    // Outline with the four corner pixels cut off (rounded corners).
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(r.x + 1, r.y, r.w - 2, r.h);
    g.fillRect(r.x, r.y + 1, r.w, r.h - 2);
    const ix = r.x + 1;
    const iy = r.y + 1;
    const iw = r.w - 2;
    const ih = r.h - 2;
    const theatre = this.lay.theatre;
    if (hc) {
      g.fillStyle(0x000000, 1);
      g.fillRect(ix, iy, iw, ih);
    } else {
      g.fillStyle(this.colour('lilac'), 1);
      g.fillRect(ix, iy, iw, ih);
      g.fillStyle(this.colour('cream'), 1);
      g.fillRect(ix + 1, iy, iw - 2, 1);
      g.fillStyle(this.colour('lavender'), 1);
      g.fillRect(ix, iy + 1, iw, 2);
      g.fillRect(ix, iy + 1, 1, ih - 1);
      g.fillStyle(this.colour('plum'), 1);
      g.fillRect(ix + iw - 1, iy + 3, 1, ih - 3);
      g.fillRect(ix, iy + ih - 3, iw, 3);
      // The deck edge: a thin plum groove under the lit top.
      g.fillRect(ix + 1, iy + 4, iw - 2, 1);
    }
    // The 16-bit stripe (or four dots on the slim big-screen strip).
    const stripeColour = (i: number): number =>
      hc ? (i % 2 === 0 ? 0xffff00 : 0xffffff) : this.colour(STRIPE_TOKENS[i] ?? 'gold');
    if (!theatre && iw > 24) {
      const y0 = iy + ih - 3 - STRIPE_TOKENS.length - 1;
      STRIPE_TOKENS.forEach((_, i) => {
        g.fillStyle(stripeColour(i), 1);
        g.fillRect(ix + 3, y0 + i, iw - 6, 1);
      });
    } else {
      // The slim big-screen strip: the stripe runs along it between EJECT and the next key.
      const { eject, hatch, bigScreen } = this.lay.regions;
      const n = STRIPE_TOKENS.length;
      if (r.h > r.w) {
        const x0 = ix + Math.floor((iw - n) / 2);
        const from = eject.y + eject.h + 6;
        const to = hatch.y - 6;
        STRIPE_TOKENS.forEach((_, i) => {
          g.fillStyle(stripeColour(i), 1);
          if (to > from) g.fillRect(x0 + i, from, 1, to - from);
        });
      } else {
        const y0 = iy + Math.floor((ih - n) / 2);
        const from = eject.x + eject.w + 6;
        const to = bigScreen.x - 6;
        STRIPE_TOKENS.forEach((_, i) => {
          g.fillStyle(stripeColour(i), 1);
          if (to > from) g.fillRect(from, y0 + i, to - from, 1);
        });
      }
    }
  }

  /** Vent slits on the console front, in the free space between the slot and the big screen key. */
  private drawVents(layer: Phaser.GameObjects.Container, hc: boolean): void {
    if (this.lay.theatre) return;
    const { consoleBody: body, slot, bigScreen } = this.lay.regions;
    const plate = this.plan.brandPlate?.rect ?? null;
    const x0 = slot.x + slot.w + 8;
    const x1 = bigScreen.x - 8;
    const y0 = body.y + 8;
    let y1 = body.y + body.h - 12;
    if (plate !== null && plate.x < x1 && plate.x + plate.w > x0) y1 = Math.min(y1, plate.y - 3);
    if (x1 - x0 < 8 || y1 - y0 < 6) return;
    const g = this.gfx(layer);
    for (let x = x0; x < x1; x += 3) {
      g.fillStyle(hc ? 0xffffff : this.colour('plum'), 1);
      g.fillRect(x, y0, 1, y1 - y0);
      if (!hc) {
        g.fillStyle(this.colour('lavender'), 1);
        g.fillRect(x + 1, y0 + 1, 1, y1 - y0 - 1);
      }
    }
  }

  /**
   * The cartridge slot: a dark recessed mouth with a plum rim and an ink outline.
   * While a cartridge is in the console its top end shows in the mouth: the lilac
   * shell with its grip ridges and a line of the label's accent colour.
   */
  private drawSlotMouth(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    if (r.w < 6 || r.h < 6) return;
    const g = this.gfx(layer);
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    if (hc) {
      g.fillStyle(0x000000, 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    } else {
      g.fillStyle(this.colour('plum'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      g.fillStyle(this.colour('indigoDeep'), 1);
      g.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(r.x + 2, r.y + 2, r.w - 4, 1);
    }
    const inside = this.shell.screen !== 'home' && !this.insertDark ? this.entryById(this.shell.cartridgeId) : undefined;
    if (inside === undefined || this.moving !== null) return;
    const cw = Math.min(r.w - 8, cartridgeSize({ w: 48, h: 48 }).w);
    const cx = r.x + Math.floor((r.w - cw) / 2);
    const top = r.y + 3;
    const ch = r.h - 5;
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(cx, top, cw, ch);
    g.fillStyle(hc ? 0x000000 : this.colour('lilac'), 1);
    g.fillRect(cx + 1, top + 1, cw - 2, ch - 1);
    g.fillStyle(hc ? 0xffffff : this.colour('lavender'), 1);
    g.fillRect(cx + 1, top + 1, cw - 2, 1);
    g.fillStyle(hc ? 0xffffff : this.colour('plum'), 1);
    for (let y = top + 3; y < top + ch - 3; y += 2) g.fillRect(cx + 3, y, cw - 6, 1);
    g.fillStyle(hc ? 0xffff00 : hexToInt(inside.manifest.labelColors.accent), 1);
    g.fillRect(cx + 3, top + ch - 2, cw - 6, 2);
  }

  /**
   * A big, chunky pumpkin EJECT key with its kiro8 label; on the slim big-screen
   * strip, where the word does not fit, the eject symbol (a triangle over a bar).
   */
  private drawEjectKey(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    const g = this.gfx(layer);
    const face = hc ? 0xffff00 : this.colour('pumpkin');
    const shadow = hc ? 0xffffff : this.colour('ember');
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle(shadow, 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    g.fillStyle(face, 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 4);
    if (!hc) {
      g.fillStyle(this.colour('gold'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, 1);
    }
    const label = this.tr('button.eject');
    const len = Math.max(1, [...label].length);
    if (r.w < len * 8 + 2 * EJECT_LABEL_PAD_X) {
      this.drawEjectSymbol(g, r, hc ? 0x000000 : this.colour('ink'));
      return;
    }
    // The layout widens the key so the caption fits at the glyph scale (>= 16 CSS px).
    const s = Math.max(
      1,
      Math.min(
        Math.floor((r.w - 2 * EJECT_LABEL_PAD_X) / (len * 8)),
        Math.floor((r.h - EJECT_LABEL_PAD_Y) / 10),
      ),
    );
    // Centre the drawn ink horizontally (glyphs keep blank columns at their right).
    const ink = inkBounds(rasterizeText(label, 'ink').rows);
    const th = 10 * s;
    this.stamp(
      layer,
      textTexture(this, label, 'ink', s, hc),
      r.x + Math.floor((r.w - ink.w * s) / 2) - ink.x * s,
      r.y + Math.floor((r.h - 4 - th) / 2),
      1,
    );
  }

  /** The eject symbol: an upward triangle over a bar, centred on the key face. */
  private drawEjectSymbol(g: Phaser.GameObjects.Graphics, r: Rect, colour: number): void {
    const size = Math.max(6, Math.floor(Math.min(r.w, r.h - 3) * 0.55));
    const half = Math.floor(size / 2);
    const cx = r.x + Math.floor(r.w / 2);
    const triH = Math.max(3, Math.floor(size * 0.55));
    const top = r.y + Math.floor((r.h - 3 - (triH + 2 + Math.max(2, Math.floor(size / 6)))) / 2);
    g.fillStyle(colour, 1);
    for (let row = 0; row < triH; row++) {
      const w = Math.max(1, Math.round(((row + 1) / triH) * size));
      g.fillRect(cx - Math.floor(w / 2), top + row, w, 1);
    }
    g.fillRect(cx - half, top + triH + 2, size, Math.max(2, Math.floor(size / 6)));
  }

  /**
   * The big screen key: lavender with a plum lip, lit gold while the big-screen
   * setting is on. Its symbol is four corner brackets pointing out (make the TV
   * big) or, on the big-screen strip, pointing in (back to the whole console).
   */
  private drawBigScreenKey(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    const g = this.gfx(layer);
    const on = this.settings.bigScreen === true;
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle(hc ? 0xffffff : this.colour('plum'), 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    g.fillStyle(hc ? (on ? 0xffff00 : 0x000000) : this.colour(on ? 'gold' : 'lavender'), 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 4);
    if (!hc) {
      g.fillStyle(this.colour('cream'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, 1);
    }
    const ink = hc ? (on ? 0x000000 : 0xffffff) : this.colour('ink');
    const faceH = r.h - 3;
    const size = Math.max(8, Math.floor(Math.min(r.w, faceH) * 0.6));
    const x0 = r.x + Math.floor((r.w - size) / 2);
    const y0 = r.y + Math.floor((faceH - size) / 2);
    const arm = Math.max(3, Math.floor(size / 3));
    const t = size >= 16 ? 2 : 1;
    const inward = this.lay.theatre;
    g.fillStyle(ink, 1);
    // Four corner brackets; pointing in, they sit one arm in from each corner.
    const corners: Array<[number, number, 1 | -1, 1 | -1]> = [
      [x0, y0, 1, 1],
      [x0 + size, y0, -1, 1],
      [x0, y0 + size, 1, -1],
      [x0 + size, y0 + size, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      const px = inward ? cx + sx * (arm - t) : cx;
      const py = inward ? cy + sy * (arm - t) : cy;
      // Horizontal arm and vertical arm of the bracket. Inward brackets open toward the corner.
      const hx = inward ? (sx === 1 ? px - arm + t : px) : sx === 1 ? px : px - arm;
      const vy = inward ? (sy === 1 ? py - arm + t : py) : sy === 1 ? py : py - arm;
      const bx = sx === 1 ? px : px - t;
      const by = sy === 1 ? py : py - t;
      g.fillRect(hx, by, arm, t);
      g.fillRect(bx, vy, t, arm);
    }
  }

  /** The therapist hatch: a small door with a bevel and a keyhole. */
  private drawHatch(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    const g = this.gfx(layer);
    const edge = this.edgeColour;
    g.fillStyle(edge, 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    if (hc) {
      g.fillStyle(0x000000, 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    } else {
      g.fillStyle(this.colour('lilac'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      g.fillStyle(this.colour('lavender'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, 1);
      g.fillRect(r.x + 1, r.y + 1, 1, r.h - 2);
      g.fillStyle(this.colour('plum'), 1);
      g.fillRect(r.x + 1, r.y + r.h - 2, r.w - 2, 1);
      g.fillRect(r.x + r.w - 2, r.y + 1, 1, r.h - 2);
    }
    this.frameRect(g, { x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 6 }, edge);

    const kx = r.x + Math.floor(r.w / 2);
    const ky = r.y + Math.floor(r.h * 0.42);
    const rad = Math.max(2, Math.floor(r.w / 9));
    g.fillStyle(hc ? 0xffff00 : this.colour('gold'), 1);
    g.fillCircle(kx, ky, rad + 1);
    g.fillStyle(hc ? 0x000000 : this.colour('ink'), 1);
    g.fillCircle(kx, ky, rad);
    g.fillRect(kx - 1, ky, 2, rad * 2);
  }

  // ----- therapist panel backdrop -------------------------------------------
  // The panel itself is a DOM view (therapist-panel-view.ts); the scene only dims the console behind it.

  private drawPanel(): void {
    const g = this.gfx(this.layerModal);
    g.fillStyle(0x000000, 0.75);
    g.fillRect(0, 0, this.lay.artWidth, this.lay.artHeight);
  }

  // ----- transition view ----------------------------------------------------

  private clearMoving(): void {
    this.moving?.destroy();
    this.moving = null;
    this.fadeCover?.destroy();
    this.fadeCover = null;
    this.warmUp?.destroy();
    this.warmUp = null;
  }

  /** Starts the insert transition for a picked cartridge: the slide (or the reduced-motion fade). */
  private startInsert(id: string): void {
    this.clearMoving();
    const index = this.props.shelf.findIndex((e) => e.manifest.id === id);
    this.insertFromRaised = index >= 0 && index === this.highlightIndex;
    this.insertDark = !this.settings.reducedMotion;
    this.chimePending = true;
    this.clickPending = true;
    this.humPending = true;
    this.transition.start({ cartridgeId: id, reducedMotion: this.settings.reducedMotion });
  }

  /** The cartridge clicks into the slot: a short tick through the shared limiter and a short vibration. */
  private clickIn(): void {
    if (!this.clickPending) return;
    this.clickPending = false;
    // A soft, low "tok" (not a sharp click): a short sine drop at half loudness.
    getSharedBeepPlayer().beep({ frequency: 520, endFrequency: 300, durationMs: 50, type: 'sine', gain: 0.5 });
    const nav = globalThis.navigator as (Navigator & { vibrate?: (ms: number) => boolean }) | undefined;
    try {
      nav?.vibrate?.(CLICK_VIBRATE_MS);
    } catch {
      // No vibration here: the click is enough.
    }
  }

  /** The power LED turns on, once and steady. */
  private ledOn(): void {
    if (!this.insertDark) return;
    this.insertDark = false;
    this.ledImage?.setTexture(spriteKey('consoleLedOn', this.settings.highContrast));
  }

  /** The TV warms up: a very quiet, short sine swell (a hint of a hum, never a buzz). */
  private warmHum(): void {
    if (!this.humPending) return;
    this.humPending = false;
    getSharedBeepPlayer().beep({ frequency: 220, endFrequency: 330, durationMs: 350, type: 'sine', gain: 0.25 });
  }

  /** The title shows: the soft two-note chime, once. */
  private titleChime(): void {
    if (!this.chimePending) return;
    this.chimePending = false;
    // Two short, soft sine notes through the shared limiter (volume and mic mute included).
    const beeps = getSharedBeepPlayer();
    beeps.beep({ frequency: CHIME_NOTES[0], durationMs: 110, type: 'sine', gain: 0.7 });
    this.time.delayedCall(CHIME_GAP_MS, () =>
      beeps.beep({ frequency: CHIME_NOTES[1], durationMs: 140, type: 'sine', gain: 0.7 }),
    );
  }

  /** Reduced motion: the cartridge is in at once; the click, the LED and the chime stay. */
  private arriveInSlot(): void {
    this.clickIn();
    this.ledOn();
    this.titleChime();
  }

  /** Moves the picked cartridge's card along the slide path (0 = on the shelf, 1 = in the slot). */
  private placeSlide(id: string, progress: number): void {
    const index = this.props.shelf.findIndex((e) => e.manifest.id === id);
    const entry = this.props.shelf[index];
    const card = this.shelfCard(index);
    if (entry === undefined || card === null) return;
    if (this.moving === null) {
      this.moving = this.buildMovingCard(entry, card);
      this.layerMoving.add(this.moving);
    }
    const pos = insertCartPath(progress, card, this.slotTarget(card));
    // A highlighted spine is already 4 px out: hold it there instead of dropping it back first.
    const pulled = card.y - RAISE_ART_PX;
    const y =
      this.insertFromRaised && progress <= INSERT_LIFT_SHARE * SLIDE_PULL_SHARE ? Math.min(pos.y, pulled) : pos.y;
    this.moving.setPosition(pos.x, y);
  }

  /**
   * The TV during the insert slide. `warm` null: the screen is off (ink). Then
   * 0..1: a bright 2-px cream line grows across the middle, then opens up and
   * down to reveal the title picture, a 1-px cream edge on each side. Every
   * pixel brightens once and settles once, so nothing flashes (<= 3 per second).
   */
  private drawWarmUp(warm: number | null, staticLevel = 0, staticPattern = 0): void {
    if (this.warmUp === null) {
      this.warmUp = this.add.graphics();
      this.layerFade.add(this.warmUp);
    }
    const g = this.warmUp;
    g.clear();
    const tv = this.lay.regions.tvScreen;
    const off = this.colour('ink');
    const bright = this.colour('cream');
    const cy = tv.y + Math.floor(tv.h / 2);
    if (warm === null || warm < WARM_LINE_SHARE) {
      g.fillStyle(off, 1);
      g.fillRect(tv.x, tv.y, tv.w, tv.h);
      if (warm === null) return;
      const lw = Math.max(8, Math.round(tv.w * (0.2 + 0.8 * ease(warm / WARM_LINE_SHARE))));
      const lx = tv.x + Math.floor((tv.w - lw) / 2);
      g.fillStyle(this.colour('lavender'), 1);
      g.fillRect(lx + 2, cy - 2, lw - 4, 1);
      g.fillRect(lx + 2, cy + 1, lw - 4, 1);
      g.fillStyle(bright, 1);
      g.fillRect(lx, cy - 1, lw, 2);
      return;
    }
    const open = ease((warm - WARM_LINE_SHARE) / (1 - WARM_LINE_SHARE));
    // Soft static over the opening picture: sparse lavender dots on a fixed grid, the pattern
    // swapping at most twice a second (staticPattern), fading out as the picture opens.
    if (staticLevel > 0) {
      g.fillStyle(this.colour('lavender'), STATIC_ALPHA * Math.min(1, staticLevel));
      for (let y = tv.y + 1; y < tv.y + tv.h - 1; y += STATIC_STEP) {
        for (let x = tv.x + 1; x < tv.x + tv.w - 1; x += STATIC_STEP) {
          const h = (x * 73856093) ^ (y * 19349663) ^ (staticPattern * 83492791);
          if ((h >>> 0) % 7 < 2) g.fillRect(x, y, 1, 1);
        }
      }
    }
    if (open >= 1) return;
    const half = Math.round((open * tv.h) / 2);
    const top = Math.max(tv.y, cy - 1 - half);
    const bottom = Math.min(tv.y + tv.h, cy + 1 + half);
    g.fillStyle(off, 1);
    if (top > tv.y) g.fillRect(tv.x, tv.y, tv.w, top - tv.y);
    if (bottom < tv.y + tv.h) g.fillRect(tv.x, bottom, tv.w, tv.y + tv.h - bottom);
    g.fillStyle(bright, 1);
    g.fillRect(tv.x, top, tv.w, 1);
    g.fillRect(tv.x, bottom - 1, tv.w, 1);
  }

  private transitionView(): TransitionView {
    return {
      drawSlide: (id, progress) => {
        const f = insertFrameAt(progress * INSERT_TOTAL_MS);
        this.placeSlide(id, f.cart);
        if (f.click) this.clickIn();
        if (f.led) this.ledOn();
        if (f.hum) this.warmHum();
        if (f.title) this.titleChime();
        this.drawWarmUp(f.warm, f.staticLevel, f.staticPattern);
      },
      drawFade: (_id, progress) => {
        // Reduced motion: no slide and no warm-up, only a <= 0.5 s fade of the title picture.
        this.arriveInSlot();
        if (this.fadeCover === null) {
          const tv = this.lay.regions.tvScreen;
          this.fadeCover = this.add.rectangle(tv.x, tv.y, tv.w, tv.h, this.colour('ink')).setOrigin(0, 0);
          this.layerFade.add(this.fadeCover);
        }
        this.fadeCover.setAlpha(1 - progress);
      },
      clear: () => {
        // The cartridge is in the console now: the strip hides it, so its moving copy goes.
        this.clearMoving();
        this.insertDark = false;
        this.redraw();
      },
    };
  }

  /** Cartridge returns from the slot to its shelf position after the Summary (the slide path in reverse). */
  private playReturn(id: string): void {
    const index = this.props.shelf.findIndex((e) => e.manifest.id === id);
    const entry = this.entryById(id);
    this.clearMoving();
    const card = this.shelfCard(index);
    if (card === null || entry === undefined || this.settings.reducedMotion) return;
    const slot = this.slotTarget(card);
    this.returningId = id;
    const cart = this.buildMovingCard(entry, card);
    cart.setPosition(slot.x, slot.y);
    this.layerMoving.add(cart);
    this.moving = cart;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: SLIDE_BACK_MS,
      onUpdate: (tween) => {
        const pos = ejectCartPath(tween.getValue() ?? 0, card, slot);
        cart.setPosition(pos.x, pos.y);
      },
      onComplete: () => {
        if (this.moving === cart) this.moving = null;
        cart.destroy();
        this.returningId = null;
        this.redraw();
      },
    });
  }
}

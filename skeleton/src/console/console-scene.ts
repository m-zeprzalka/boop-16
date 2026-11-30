/**
 * ConsoleScene: the Phaser scene that draws the console (Home screen with the
 * games menu on the TV, the shelf, "How do you want to play?", the tutorial
 * banner, End, the options key, the completion and the summary). It renders
 * state and reports user actions. It holds no flow rules: Shell_Flow, the menus,
 * Session_Tracker and the signal pipeline live in pure modules and are driven by
 * boot.ts (task 6.4).
 *
 * ## Interface
 *
 * Construct with `new ConsoleScene(props)` and pass the instance in the Phaser
 * game config. `props` (ConsoleSceneProps):
 *   - shelf               entries to draw, one cartridge each (from buildShelf)
 *   - settings            initial language, highContrast, reducedMotion
 *   - onPickCartridge(id)       click / tap / Enter on a game on the TV menu or the shelf
 *   - onPickHighlighted()       Enter key in Home (not on a button), picks the highlighted game
 *   - onMoveHighlight(dir)      arrow keys in Home: 1 = next, -1 = previous
 *   - onFocusCartridge(i)       keyboard focus reached game i's button
 *   - onChooseControl(source)   a way to play chosen on "How do you want to play?"
 *   - onEject()                 the End key
 *   - onSummaryDismiss()        "Back to the games" on the Summary
 *   - onPlayAgain()             "Play again" on the completion choice or the Summary
 *   - onBackToGames()           "Back to the games" on the completion choice
 *   - onHatchToggle()           the options key (a gear: the therapist panel)
 *   - onBigScreenToggle()       the big screen key
 *   - onThemeToggle()           the day/night key on the wall
 *   - onLanguageToggle()        the EN / PL key on the wall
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
 *                               (0 = play again, 1 = back to the games, null = none) shown on the TV
 *   - setControlChoice(view|null) "How do you want to play?" (its buttons, the marked one)
 *   - setTutorial(view|null)    the tutorial banner over the bottom of the running game
 *   - setPanelOpen(open)        therapist panel open/closed (dims the console)
 *   - setSettings(partial)      language / highContrast / reducedMotion; all
 *                               text and colours are redrawn
 *   - setLanguage(lang)         shortcut for setSettings({ language })
 *   - setNotice(key|null)       an I18n key shown in the console base (e.g.
 *                               'sound.error')
 *   - skipTransition()          finish the transition now (press while Inserting)
 *   - getTvViewport()           the 320x240 TV rect in art px, see TvViewport
 *   - setArtLayout(layout)      the layout the Phaser host sized the canvas with
 *   - setDim(level)             the room's dim round the TV during the zoom into the big screen
 *   - setControlsHidden(hidden) hides the DOM buttons while the canvas moves
 *
 * ## One art grid
 * Everything is drawn in art px from `computeLayout` (the host's layout, or one
 * computed from the canvas size until the host sets it), recomputed on resize.
 * The camera zoom is the layout's integer prescale, so every art px is exactly
 * `prescale` canvas px and every position is a whole art px. The static room
 * (wall, curtained window with the moon or the sun, lamp, bunting, floor, rug, TV
 * cabinet with antennas, knobs and speaker) is painted by the pure `room-art` module
 * into one texture in the night or day look; the TV picture (the animated start screen
 * from `tv-home-art`), the console, the shelf, the caption plaque, the wall keys and
 * the notice are drawn on top. No gradients, no blur.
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
import { POINTER_BOB_ANIM, frameAt } from './art/motion';
import { hexOf, toInt, type PaletteToken, type RoomTheme } from './art/palette';
import { GLYPH_H, measureText, rasterizeText, wrapText } from './art/font';
import { SPRITES, SPRITE_PALETTE, type SpriteName } from './art/sprites';
import {
  CART_MIN_H,
  CART_MIN_W,
  LABEL_ACCENT,
  LABEL_BG,
  LABEL_PICTURE_H,
  LABEL_PICTURE_W,
  cartridgeShell,
  cartridgeSize,
  labelPictureSprite,
} from './art/cartridge-art';
import { HD_GHOST, HD_GHOST_ANIM_SPECS, hdGhostSprite } from '../art/ghost';
import { CONTROL_ICONS, controlIconFor, controlIconSize, type ControlIconName } from './art/control-icons';
import { bannerFontArt, bannerRect, BANNER_MARGIN, BANNER_PAD, planControlChoice, planTvMenu } from './art/tv-menu-layout';
import { spriteTextureData } from './art/sprites';
import type { ControlChoiceView, TutorialView } from './console-controller';
import { tutorialText } from './tutorial';
import type { SignalSource } from '../settings/console-settings';
import { gameTextureData } from '../art/game-palette';
import { getSharedBeepPlayer } from './beep';
import { CONSOLE_BRAND } from './brand';
import { planCaption, planShelfMessage } from './caption-plan';
import type { ShelfEntry } from './discovery';
import { inkBounds, paintRoom, paintScreenGlow, planRoom, rasterToRgba, type RoomPlan, type RoomRaster } from './room-art';
import { paintLogo, paintTvHome } from './tv-home-art';
import { createShellFlow, type ShellState } from './shell-flow';
import { registerArt, spriteKey, textTexture } from './texture-factory';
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
  /** One-switch scanning: the highlights move by themselves (the keyboard focus then does not follow them). */
  readonly scanning?: boolean;
}

/** The completion choice shown on the TV when the game is complete. */
export interface CompletionView {
  readonly summary: SessionSummary;
  /** The scanning highlight: 0 = play again, 1 = back to the games; null without scanning. */
  readonly choiceIndex: 0 | 1 | null;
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
  /** Keyboard focus reached game `index` (the TV menu or the shelf). */
  readonly onFocusCartridge?: (index: number) => void;
  /** A way to play was chosen on "How do you want to play?". */
  readonly onChooseControl?: (source: SignalSource) => void;
  readonly onEject: () => void;
  readonly onSummaryDismiss: () => void;
  readonly onPlayAgain: () => void;
  /** "Back to the games" on the completion choice. */
  readonly onBackToGames?: () => void;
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
/** The HD ghost's side, art px (frames are 32x32). */
const HD_GHOST_PX = 32;
/** Art px an inserted cartridge stands up out of the slot mouth. */
const CART_STICK_OUT = 7;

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

/** The ids of the TV's menu buttons (the ways to play, the completion choice, the summary's buttons). */
const TV_MENU_IDS = /^(ctl:|play-again|back-to-games|summary-play-again|dismiss)/;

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
  /** Called when the button gets keyboard focus. */
  readonly onFocus?: () => void;
  /**
   * Space on the focused button chooses it (the ways to play with scanning off). Elsewhere
   * Space is always the child's signal and the buttons ignore it.
   */
  readonly spaceActivates?: boolean;
}

interface DomButton {
  readonly element: HTMLButtonElement;
  handler: () => void;
  onFocus: (() => void) | undefined;
  spaceActivates: boolean;
  /** A Space keydown on this button that its keyup may complete. */
  spaceArmed: boolean;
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
      entry.onFocus = spec.onFocus;
      entry.spaceActivates = spec.spaceActivates === true;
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

  /** Moves keyboard focus to a button; false when it is missing or cannot take focus now (hidden). */
  focus(id: string): boolean {
    const element = this.buttons.get(id)?.element;
    if (element === undefined) return false;
    element.focus();
    return document.activeElement === element;
  }

  /** The id of the focused console button, or null. */
  focusedId(): string | null {
    for (const [id, entry] of this.buttons) if (entry.element === document.activeElement) return id;
    return null;
  }

  /** Hides or shows every button (focus stays where it is; a hidden button cannot be clicked). */
  setHidden(hidden: boolean): void {
    this.layer.style.visibility = hidden ? 'hidden' : 'visible';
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
      entry.spaceArmed = false;
    });
    const entry: DomButton = {
      element,
      handler: spec.onClick,
      onFocus: spec.onFocus,
      spaceActivates: spec.spaceActivates === true,
      spaceArmed: false,
    };
    element.addEventListener('focus', () => entry.onFocus?.());
    // Space is always the child's signal (most assistive switches send Space), never a menu
    // action: the button ignores it and the key reaches the press adapter. Enter still works.
    // A button that takes Space (a way to play, with scanning off) chooses on the keyup that
    // follows a keydown on it, never on a keyup left over from a key pressed elsewhere.
    const isSpace = (event: KeyboardEvent): boolean => event.code === 'Space' || event.key === ' ';
    element.addEventListener('keydown', (event) => {
      if (!isSpace(event)) return;
      event.preventDefault();
      if (entry.spaceActivates && !event.repeat) entry.spaceArmed = true;
    });
    element.addEventListener('keyup', (event) => {
      if (!isSpace(event)) return;
      event.preventDefault();
      if (!entry.spaceActivates || !entry.spaceArmed) return;
      entry.spaceArmed = false;
      this.lastByKeyboard = true;
      entry.handler();
    });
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
  /** The summary's scanning highlight (0 play again, 1 back to the games), null without scanning. */
  private summaryChoice: 0 | 1 | null = null;
  private completion: CompletionView | null = null;
  /** "How do you want to play?" while the screen is `choosing`. */
  private controlChoice: ControlChoiceView | null = null;
  /** The tutorial banner over the running game, or null. */
  private tutorial: TutorialView | null = null;
  /** The banner's animated icon and its frame. */
  private hintIcon: { readonly image: Phaser.GameObjects.Image; readonly name: ControlIconName; frame: number; readonly scale: number } | null = null;
  /** A button that should get keyboard focus as soon as the buttons show (after the zoom). */
  private wantFocus: string | null = null;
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

  /** The HD ghost on the TV picture (Home, insert title, completion), animated with `frameAt`. */
  private homeGhost: Phaser.GameObjects.Image | null = null;
  private homeGhostFrame = 0;
  private idleMs = 0;
  /** The dim over the room while the view zooms into the TV (0 = none). */
  private dim = 0;
  private dimCover: Phaser.GameObjects.Graphics | null = null;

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
  /** The shape that cuts the moving cartridge off at the slot mouth. */
  private movingMaskShape: Phaser.GameObjects.Graphics | null = null;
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
      // Back to the games from anywhere (the summary, the completion choice, End before a game):
      // the cartridge pops up out of the slot and glides back to the shelf.
      if (previous.screen !== 'home' && next.screen === 'home' && previous.cartridgeId !== null) {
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

  setSummary(summary: SessionSummary | null, targetReached = false, choiceIndex: 0 | 1 | null = null): void {
    this.summary = summary;
    this.summaryTargetReached = targetReached;
    this.summaryChoice = choiceIndex;
    this.redraw();
  }

  /** "How do you want to play?": the ways to play and the marked one. Its preselected button gets focus (scanning off). */
  setControlChoice(view: ControlChoiceView | null): void {
    const entering = view !== null && this.controlChoice === null;
    this.controlChoice = view;
    if (entering && view !== null && !view.scanning) {
      const source = view.options[view.preselected];
      if (source !== undefined) this.wantFocus = `ctl:${source}`;
    }
    if (view === null && this.wantFocus?.startsWith('ctl:') === true) this.wantFocus = null;
    this.redraw();
  }

  /** The tutorial banner over the running game, or null to hide it. */
  setTutorial(view: TutorialView | null): void {
    this.tutorial = view;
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

  /**
   * Dims the room round the TV cabinet (0..1, ink): the lights go down as the view
   * zooms into the TV, and up again on the way out. The TV itself stays bright.
   */
  setDim(level: number): void {
    const next = Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0;
    if (next === this.dim) return;
    this.dim = next;
    this.drawDim();
  }

  /** Hides the DOM buttons (while the canvas moves during the zoom, they would not line up). */
  setControlsHidden(hidden: boolean): void {
    this.dom?.setHidden(hidden);
    // A hidden button cannot take focus: the preselected way to play gets it once the zoom ends.
    if (!hidden) this.applyWantedFocus();
  }

  private applyWantedFocus(): void {
    if (this.wantFocus === null || this.dom === null) return;
    if (this.dom.focus(this.wantFocus)) this.wantFocus = null;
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
    this.layerBase = this.add.container(0, 0);
    // The moving cartridge is over the console, but cut off at the slot mouth's lower edge
    // (`updateMovingMask`), so it goes into the slot rather than in front of the console.
    this.layerMoving = this.add.container(0, 0);
    this.movingMaskShape = this.make.graphics({}, false);
    this.layerMoving.setMask(this.movingMaskShape.createGeometryMask());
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

  /** The look of the room and the TV pictures. */
  private get theme(): RoomTheme {
    return this.settings.theme === 'day' ? 'day' : 'night';
  }

  /** Texture key of an HD ghost `idle` frame in the current mode (generated once). */
  private hdGhostKey(frame: number): string {
    const hc = this.settings.highContrast;
    const index = Math.max(0, Math.min(HD_GHOST.idle.length - 1, Math.floor(frame)));
    const key = `hdghost:idle:${index}${hc ? ':hc' : ''}`;
    if (!this.textures.exists(key)) {
      const sprite = HD_GHOST.idle[index] ?? HD_GHOST.idle[0];
      if (sprite !== undefined) {
        const { data, palette } = gameTextureData(hdGhostSprite(sprite, hc), hc);
        this.textures.generate(key, { data: [...data], palette: palette as unknown as Phaser.Types.Create.Palette, pixelWidth: 1 });
      }
    }
    return key;
  }

  /** The moving cartridge shows only above the slot mouth's lower edge (all of it where there is no slot). */
  private updateMovingMask(): void {
    const shape = this.movingMaskShape;
    if (shape === null) return;
    const slot = this.lay.regions.slot;
    const bottom = slot.w > 0 && slot.h > 0 ? slot.y + slot.h : this.lay.artHeight;
    shape.clear();
    shape.fillStyle(0xffffff, 1);
    shape.fillRect(0, 0, this.lay.artWidth, bottom);
  }

  /** The dim cover: ink over everything but the TV cabinet, at the zoom's level. */
  private drawDim(): void {
    if (!this.ready) return;
    if (this.dimCover === null) {
      this.dimCover = this.add.graphics();
      this.dimCover.setDepth(1000);
    }
    const g = this.dimCover;
    g.clear();
    if (this.dim <= 0) return;
    const cab = this.lay.regions.tvCabinet;
    const W = this.lay.artWidth;
    const H = this.lay.artHeight;
    g.fillStyle(toInt('ink', this.settings.highContrast), this.dim);
    g.fillRect(0, 0, W, cab.y);
    g.fillRect(0, cab.y + cab.h, W, H - cab.y - cab.h);
    g.fillRect(0, cab.y, cab.x, cab.h);
    g.fillRect(cab.x + cab.w, cab.y, W - cab.x - cab.w, cab.h);
  }

  private teardown(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.scale.off('resize', this.layout, this);
    this.dom?.destroy();
    this.dom = null;
    this.ready = false;
  }

  /** The ghost on the TV floats (4 frames at 2 a second); still under reduced motion. */
  private animateIdle(delta: number): void {
    if (Number.isFinite(delta) && delta > 0) this.idleMs += delta;
    const ghost = this.homeGhost;
    if (ghost !== null) {
      const frame = frameAt(HD_GHOST_ANIM_SPECS.idle, this.idleMs, this.settings.reducedMotion);
      if (frame !== this.homeGhostFrame) {
        this.homeGhostFrame = frame;
        ghost.setTexture(this.hdGhostKey(frame));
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
    // The tutorial banner's icon: a calm loop of the same colours (frame 0 under reduced motion).
    const hint = this.hintIcon;
    if (hint !== null) {
      const frame = frameAt(CONTROL_ICONS[hint.name].anim, this.idleMs, this.settings.reducedMotion);
      if (frame !== hint.frame) {
        hint.frame = frame;
        hint.image.setTexture(this.iconKey(hint.name, frame));
      }
    }
  }

  /** Texture key of a ways-to-play icon frame in the current mode (generated once). */
  private iconKey(name: ControlIconName, frame: number): string {
    const hc = this.settings.highContrast;
    const frames = CONTROL_ICONS[name].frames;
    const index = Math.max(0, Math.min(frames.length - 1, Math.floor(frame)));
    const key = `icon:${name}:${index}${hc ? ':hc' : ''}`;
    if (!this.textures.exists(key)) {
      const sprite = frames[index] ?? frames[0];
      if (sprite !== undefined) {
        const { data, palette } = spriteTextureData(sprite, hc);
        this.textures.generate(key, { data: [...data], palette: palette as unknown as Phaser.Types.Create.Palette, pixelWidth: 1 });
      }
    }
    return key;
  }

  // ----- keyboard -----------------------------------------------------------

  private handleKey(event: KeyboardEvent): void {
    if (this.panelOpen) return;
    const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (this.shell.screen === 'home') {
      if (this.props.shelf.length === 0) return;
      if (direction !== 0) {
        event.preventDefault();
        this.props.onMoveHighlight(direction);
        // Without scanning the arrows also move the keyboard focus, so Enter starts that game.
        const entry = this.highlightIndex === null ? undefined : this.props.shelf[this.highlightIndex];
        if (this.settings.scanning !== true && entry !== undefined) this.dom?.focus(`game:${entry.manifest.id}`);
        return;
      }
      if (event.key === 'Enter') {
        // A focused button handles Enter itself through its click event.
        if (this.dom?.contains(event.target) === true) return;
        event.preventDefault();
        this.props.onPickHighlighted();
      }
      return;
    }
    // On the TV's other menus the arrows move the focus between their buttons.
    if (direction === 0) return;
    const ids = this.specs.map((spec) => spec.id).filter((id) => TV_MENU_IDS.test(id));
    if (ids.length === 0) return;
    event.preventDefault();
    const at = ids.indexOf(this.dom?.focusedId() ?? '');
    const next = at < 0 ? (direction === 1 ? 0 : ids.length - 1) : (at + direction + ids.length) % ids.length;
    const id = ids[next];
    if (id !== undefined) this.dom?.focus(id);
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
    this.updateMovingMask();
    this.redraw();
    this.drawDim();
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

  /** Repaints the room texture when the layout, the mode or the look changed. */
  private ensureRoom(): void {
    const hc = this.settings.highContrast;
    const key = `room:${roomSignature(this.lay)}:${this.theme}${hc ? ':hc' : ''}`;
    if (key === this.roomKey) return;
    if (!this.putRaster(key, paintRoom(this.lay, hc, this.theme), hc)) return;
    this.roomImage.setTexture(key);
    const old = this.roomKey;
    this.roomKey = key;
    if (old !== null && old !== key && this.textures.exists(old)) this.textures.remove(old);
  }

  private screenGlowKey(): string {
    const hc = this.settings.highContrast;
    const key = `room:screen:${this.theme}${hc ? ':hc' : ''}`;
    const tv = this.lay.regions.tvScreen;
    this.putRaster(key, paintScreenGlow(tv.w, tv.h, hc, this.theme), hc);
    return key;
  }

  /** The start screen's painted background (sky, moon or sun, hills) in the current look. */
  private tvHomeKey(): string {
    const hc = this.settings.highContrast;
    const key = `room:tvhome:${this.theme}${hc ? ':hc' : ''}`;
    const tv = this.lay.regions.tvScreen;
    this.putRaster(key, paintTvHome(tv.w, tv.h, this.theme, hc), hc);
    return key;
  }

  /** The brand logo (outlined, extruded) at a glyph scale; returns its key and art. */
  private logoKey(scale: number): { key: string; art: ReturnType<typeof paintLogo> } {
    const hc = this.settings.highContrast;
    const art = paintLogo(rasterizeText(CONSOLE_BRAND, 'gold').rows, scale, hc);
    const key = `room:logo:${scale}${hc ? ':hc' : ''}`;
    this.putRaster(key, art.raster, hc);
    return { key, art };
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

  private addSpec(
    id: string,
    rect: Rect,
    label: string,
    onClick: () => void,
    extra: Pick<ButtonSpec, 'onFocus' | 'spaceActivates'> = {},
  ): void {
    this.specs.push({ id, rect, label, onClick, ...extra });
  }

  // ----- redraw -------------------------------------------------------------

  private redraw(): void {
    if (!this.ready) return;
    this.ensureArt();
    this.ensureRoom();
    this.homeGhost = null;
    this.homePointer = null;
    this.menuPointer = null;
    this.hintIcon = null;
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
    this.applyWantedFocus();
  }

  private isTvHole(): boolean {
    return this.shell.screen === 'playing' && this.completion === null && !this.transition.running;
  }

  // ----- TV picture -----------------------------------------------------------

  /** Whatever the TV shows when the game is not on it. While the game runs, only the tutorial banner. */
  private drawScreen(): void {
    const tv = this.lay.regions.tvScreen;
    if (this.isTvHole()) {
      if (this.tutorial !== null) this.drawTutorialBanner(tv, this.tutorial);
      return;
    }
    if (this.shell.screen === 'home') {
      this.drawGamesMenu(tv);
    } else if (this.shell.screen === 'choosing' && this.controlChoice !== null && !this.transition.running) {
      this.drawControlChoice(tv, this.controlChoice);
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

  /**
   * Home: the games menu on the TV, like a many-in-one cartridge. The painted sky and
   * hills (moon or sun, by the look), the small console logo, "Choose a game", and a
   * big labelled cartridge per game (the cartridge picture and the game's name in the
   * body font, >= 16 CSS px), each a DOM-mirrored button. Nothing moves on its own:
   * the highlighted cell (keyboard or scanning) gets the gold frame.
   */
  private drawGamesMenu(tv: Rect): void {
    const hc = this.settings.highContrast;
    const layer = this.layerScreen;
    layer.add(this.add.image(tv.x, tv.y, this.tvHomeKey()).setOrigin(0, 0));
    const entries = this.props.shelf;
    const plan = planTvMenu(tv, entries.length, this.lay.cssPerArt);

    // The small console logo, centred at the top.
    const { key, art } = this.logoKey(1);
    this.stamp(layer, key, tv.x + Math.floor((tv.w - art.inkW) / 2) - art.inkX, plan.logo.y + 1 - art.inkY);

    this.tvTitle(layer, this.tr(entries.length === 0 ? 'shelf.empty' : 'home.title'), plan.title, 1);

    // The names first: the tallest one sets the room every cartridge gets, so all are one size.
    const names = entries.map((entry, index) => {
      const cell = plan.cells[index];
      return cell === undefined
        ? null
        : this.text(layer, cell.x + Math.floor(cell.w / 2), 0, this.localizedTitle(entry), plan.nameFontArt, this.cssHex('cream'), {
            bold: true,
            wrap: cell.w - 8,
            originY: 0,
          });
    });
    const nameH = Math.max(0, ...names.map((name) => (name === null ? 0 : Math.ceil(name.height))));
    const cellH = plan.cells[0]?.h ?? 0;
    const cellW = plan.cells[0]?.w ?? 0;
    const roomH = cellH - 8 - nameH - 2;
    const roomW = cellW - 8;
    const cartScale = roomH >= 2 * CART_MIN_H && roomW >= 2 * CART_MIN_W ? 2 : 1;

    entries.forEach((entry, index) => {
      const cell = plan.cells[index];
      const name = names[index];
      if (cell === undefined || name === undefined || name === null) return;
      const selected = this.highlightIndex === index && !this.panelOpen;
      this.drawMenuCell(layer, cell, entry, selected, name, nameH, cartScale, hc);
      if (this.panelOpen) return;
      this.addSpec(
        `game:${entry.manifest.id}`,
        cell,
        this.tr('a11y.game', { title: this.localizedTitle(entry) }),
        () => this.props.onPickCartridge(entry.manifest.id),
        { onFocus: () => this.props.onFocusCartridge?.(index) },
      );
    });
  }

  /**
   * A heading on the TV picture in kiro8 at the largest TV scale whose lines fit the box
   * (at most `maxLines`), centred: gold with an ember shadow at night, ink with a cream
   * emboss by day (both readable), yellow in high contrast.
   */
  private tvTitle(layer: Phaser.GameObjects.Container, text: string, box: Rect, maxLines: number): void {
    const gap = 3;
    const fits = (scale: number, lines: readonly string[]): boolean =>
      lines.length <= maxLines && lines.length * GLYPH_H * scale + (lines.length - 1) * gap <= box.h;
    let scale = 1;
    let lines: readonly string[] = wrapText(text, box.w, 1).slice(0, maxLines);
    for (const candidate of [2, ...this.tvScales.filter((sc) => sc < 2)]) {
      const wrapped = wrapText(text, box.w, candidate);
      if (fits(candidate, wrapped)) {
        scale = candidate;
        lines = wrapped;
        break;
      }
    }
    const height = lines.length * GLYPH_H * scale + (lines.length - 1) * gap;
    const day = this.theme === 'day' && !this.settings.highContrast;
    this.pixelLines(layer, lines, box, box.y + Math.max(0, Math.floor((box.h - height) / 2)), day ? 'ink' : 'gold', scale, gap, day ? 'cream' : 'ember');
  }

  /**
   * One game on the TV menu: a dark plate (a 16-bit menu window) with the cartridge
   * picture and the game's name under it in cream. Highlighted: a plum plate inside a
   * gold frame. High contrast: black with a white outline, yellow when highlighted.
   */
  private drawMenuCell(
    layer: Phaser.GameObjects.Container,
    cell: Rect,
    entry: ShelfEntry,
    selected: boolean,
    name: Phaser.GameObjects.Text,
    nameBandH: number,
    cartScale: number,
    hc: boolean,
  ): void {
    const g = this.gfx(layer);
    if (!hc) {
      // A hard 1-px ink drop shadow, the plate, its lit bevel.
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(cell.x + 1, cell.y + 1, cell.w, cell.h);
    }
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(cell.x, cell.y, cell.w, cell.h);
    g.fillStyle(hc ? 0x000000 : this.colour(selected ? 'plum' : 'indigoDeep'), 1);
    g.fillRect(cell.x + 1, cell.y + 1, cell.w - 2, cell.h - 2);
    if (!hc) {
      g.fillStyle(this.colour(selected ? 'lilac' : 'indigo'), 1);
      g.fillRect(cell.x + 1, cell.y + 1, cell.w - 2, 1);
      g.fillRect(cell.x + 1, cell.y + 1, 1, cell.h - 2);
    }
    if (selected) {
      const frame = hc ? 0xffff00 : this.colour('gold');
      this.frameRect(g, { x: cell.x + 1, y: cell.y + 1, w: cell.w - 2, h: cell.h - 2 }, frame);
      this.frameRect(g, { x: cell.x + 2, y: cell.y + 2, w: cell.w - 4, h: cell.h - 4 }, frame);
    }

    // The name centred in the band at the bottom, then the cartridge (or its label picture) above it,
    // at the menu's one scale (twice the shelf size where every cell has room for it).
    const bandTop = cell.y + cell.h - 4 - nameBandH;
    name.setY(bandTop + Math.floor((nameBandH - Math.ceil(name.height)) / 2));
    const room: Rect = { x: cell.x + 4, y: cell.y + 4, w: cell.w - 8, h: bandTop - 2 - (cell.y + 4) };
    const scale = cartScale;
    if (room.h >= CART_MIN_H * scale && room.w >= CART_MIN_W * scale) {
      const size = cartridgeSize({ w: Math.floor(room.w / scale) + 8, h: Math.floor(room.h / scale) + 6 });
      const card: Rect = {
        x: room.x + Math.floor((room.w - size.w * scale) / 2),
        y: room.y + Math.floor((room.h - size.h * scale) / 2),
        w: size.w * scale,
        h: size.h * scale,
      };
      this.drawCardArt(g, entry, card, hc, Infinity, scale);
    } else if (room.h >= LABEL_PICTURE_H && room.w >= LABEL_PICTURE_W) {
      const picture = labelPictureSprite(entry.manifest.labelArt);
      this.drawSpriteArt(
        g,
        picture.rows,
        room.x + Math.floor((room.w - LABEL_PICTURE_W) / 2),
        room.y + Math.floor((room.h - LABEL_PICTURE_H) / 2),
        1,
      );
    }
    layer.bringToTop(name);
  }

  /**
   * "How do you want to play?": the question at the top and one big button per way to
   * play, each with its icon on a dark plate, its name in kiro8 and a short hint in the
   * body font. The marked button (the scanning highlight, or the way played last) has
   * the gold face. With scanning off Enter or Space on the focused button chooses it.
   */
  private drawControlChoice(tv: Rect, choice: ControlChoiceView): void {
    const layer = this.layerScreen;
    this.drawScreenGlow(tv);
    const plan = planControlChoice(tv, choice.options.length, this.lay.cssPerArt);
    this.tvTitle(layer, this.tr('choose.title'), plan.title, 2);
    choice.options.forEach((source, i) => {
      const r = plan.buttons[i];
      if (r === undefined) return;
      const marked = choice.selected !== null ? choice.selected === i : i === choice.preselected;
      this.drawControlButton(layer, r, source, marked, plan.hintFontArt);
      if (this.panelOpen) return;
      this.addSpec(`ctl:${source}`, r, this.tr(`a11y.choose.${source}`), () => this.props.onChooseControl?.(source), {
        spaceActivates: !choice.scanning,
      });
    });
  }

  /** The face of a big TV button (as `pixelButton`); returns the face rect inside the outline and above the lip. */
  private bigButtonFace(g: Phaser.GameObjects.Graphics, r: Rect, marked: boolean): Rect {
    const hc = this.settings.highContrast;
    g.fillStyle(this.colour('ink'), 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    if (hc) {
      if (marked) {
        g.fillStyle(this.colour('gold'), 1);
        g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      } else {
        this.frameRect(g, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, this.colour('cream'));
        this.frameRect(g, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 }, this.colour('cream'));
      }
      return { x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 6 };
    }
    const lip = 3;
    g.fillStyle(this.colour(marked ? 'pumpkin' : 'ember'), 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    g.fillStyle(this.colour(marked ? 'gold' : 'pumpkin'), 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2 - lip);
    g.fillStyle(this.colour(marked ? 'cream' : 'gold'), 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, 1);
    g.fillRect(r.x + 1, r.y + 1, 1, r.h - 2 - lip);
    return { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 - lip };
  }

  /** One way to play as a big button: the icon on a dark plate, the name, the hint. */
  private drawControlButton(layer: Phaser.GameObjects.Container, r: Rect, source: SignalSource, marked: boolean, hintPx: number): void {
    const hc = this.settings.highContrast;
    const g = this.gfx(layer);
    const face = this.bigButtonFace(g, r, marked);
    const ink: PaletteToken = hc && !marked ? 'cream' : 'ink';
    const iconName = controlIconFor(source);
    const icon = controlIconSize(iconName);

    // The name: kiro8, the largest TV scale that fits one line.
    const label = this.tr(`choose.${source}`);
    let labelScale = 1;
    for (const scale of [3, 2, 1]) {
      if (measureText(label) * scale - scale <= face.w - 6) {
        labelScale = scale;
        break;
      }
    }
    const labelH = GLYPH_H * labelScale;
    const hint = this.text(layer, face.x + Math.floor(face.w / 2), 0, this.tr(`choose.${source}.hint`), hintPx, this.cssHex(ink), {
      wrap: face.w - 8,
      originY: 0,
    });
    let hintH = Math.ceil(hint.height);
    // The icon as large as the rest leaves room for (3x, 2x or 1x), on its plate.
    const plateFor = (scale: number): { w: number; h: number } => ({ w: icon.w * scale + 8, h: icon.h * scale + 8 });
    const stackH = (scale: number, withHint: boolean): number =>
      plateFor(scale).h + 6 + labelH + (withHint ? 4 + hintH : 0);
    let withHint = true;
    let iconScale = [3, 2, 1].find((sc) => plateFor(sc).w <= face.w - 8 && stackH(sc, true) <= face.h - 8);
    if (iconScale === undefined) {
      withHint = false;
      hint.setVisible(false);
      hintH = 0;
      iconScale = [3, 2, 1].find((sc) => plateFor(sc).w <= face.w - 8 && stackH(sc, false) <= face.h - 4) ?? 1;
    }
    const plate = plateFor(iconScale);
    const total = stackH(iconScale, withHint);
    let y = face.y + Math.max(2, Math.floor((face.h - total) / 2));

    const plateRect: Rect = { x: face.x + Math.floor((face.w - plate.w) / 2), y, w: plate.w, h: plate.h };
    this.iconPlate(g, plateRect);
    this.stamp(layer, this.iconKey(iconName, 0), plateRect.x + 4, plateRect.y + 4, iconScale);
    y += plate.h + 6;

    const labelW = measureText(label) * labelScale - labelScale;
    this.stamp(layer, textTexture(this, label, ink, labelScale, hc), face.x + Math.floor((face.w - labelW) / 2), y);
    y += labelH + 4;
    if (withHint) {
      hint.setY(y);
      layer.bringToTop(hint);
    }
  }

  /** The dark plate under a ways-to-play icon: indigoDeep with an ink outline (black and white in high contrast). */
  private iconPlate(g: Phaser.GameObjects.Graphics, r: Rect): void {
    const hc = this.settings.highContrast;
    this.roundRect(g, r, hc ? 0xffffff : this.colour('ink'), 2);
    g.fillStyle(hc ? 0x000000 : this.colour('indigoDeep'), 1);
    g.fillRect(r.x + 2, r.y + 1, r.w - 4, r.h - 2);
    g.fillRect(r.x + 1, r.y + 2, r.w - 2, r.h - 4);
  }

  /**
   * The tutorial banner over the bottom of the running game: a cream paper plaque
   * (black with a white border in high contrast) with a calm animated icon on a dark
   * plate (a tapping finger, a sound wave or a tilting phone) and the game's sentence
   * for this way of playing in bold body font, >= 20 CSS px. No flashing: the icon's
   * frames keep their colours; under reduced motion it rests on frame 0.
   */
  private drawTutorialBanner(tv: Rect, tutorial: TutorialView): void {
    const layer = this.layerScreen;
    const hc = this.settings.highContrast;
    const entry = this.entryById(tutorial.cartridgeId);
    const sentence = tutorialText(entry?.manifest, tutorial.source, this.settings.language);
    const fontPx = bannerFontArt(this.lay.cssPerArt);
    const iconName = controlIconFor(tutorial.source);
    const icon = controlIconSize(iconName);
    const iconScale = Math.max(1, Math.min(2, Math.floor((fontPx * 2.6) / icon.h)));
    const plate = { w: icon.w * iconScale + 6, h: icon.h * iconScale + 6 };
    const textX = tv.x + BANNER_MARGIN + BANNER_PAD + plate.w + 6;
    const wrap = tv.x + tv.w - BANNER_MARGIN - BANNER_PAD - textX;
    const g = this.gfx(layer);
    const label = this.text(layer, 0, 0, sentence, fontPx, hc ? '#ffffff' : this.cssHex('ink'), {
      bold: true,
      align: 'left',
      originX: 0,
      originY: 0,
      wrap,
    });
    const r = bannerRect(tv, Math.max(plate.h, Math.ceil(label.height)), entry?.manifest.tutorialAt ?? 'bottom');
    if (hc) {
      g.fillStyle(0xffffff, 1);
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle(0x000000, 1);
      g.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    } else {
      // Cream paper, one ink outline, a lavender inner rule, a hard ink drop shadow (like the caption plaque).
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(r.x + 2, r.y + 2, r.w, r.h);
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle(this.colour('cream'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      this.frameRect(g, { x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 6 }, this.colour('lavender'));
    }
    const plateRect: Rect = { x: r.x + BANNER_PAD, y: r.y + Math.floor((r.h - plate.h) / 2), w: plate.w, h: plate.h };
    this.iconPlate(g, plateRect);
    const frame = frameAt(CONTROL_ICONS[iconName].anim, this.idleMs, this.settings.reducedMotion);
    const image = this.stamp(layer, this.iconKey(iconName, frame), plateRect.x + 3, plateRect.y + 3, iconScale);
    this.hintIcon = { image, name: iconName, frame, scale: iconScale };
    label.setPosition(textX, r.y + Math.floor((r.h - label.height) / 2));
    layer.bringToTop(label);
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

  /** The friendly HD ghost on the TV at a whole scale, floating (static under reduced motion). */
  private tvGhost(layer: Phaser.GameObjects.Container, x: number, y: number, scale: number): void {
    const frame = frameAt(HD_GHOST_ANIM_SPECS.idle, this.idleMs, this.settings.reducedMotion);
    const ghost = this.stamp(layer, this.hdGhostKey(frame), x, y, scale);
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

  /**
   * Insert: the game's title on the lit TV and the ghost. Night: gold kiro8 with an
   * ember shadow; day: ink with a cream emboss on the pale sky (both readable).
   */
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
    const ghostScale = textH + 2 * HD_GHOST_PX + 16 <= tv.h - 24 ? 2 : 1;
    const ghostH = HD_GHOST_PX * ghostScale;
    const blockH = ghostH + 12 + textH;
    const top = tv.y + Math.max(8, Math.floor((tv.h - blockH) / 2));
    this.tvGhost(layer, tv.x + Math.floor((tv.w - ghostH) / 2), top, ghostScale);
    const day = this.theme === 'day' && !this.settings.highContrast;
    this.pixelLines(layer, lines, box, top + ghostH + 12, day ? 'ink' : 'gold', scale, gap, day ? 'cream' : 'ember');
  }

  /**
   * Completion: the friendly message in a dialog box (kiro8, within 4 lines),
   * the "Play again" and "Back to the games" pixel buttons (the scanning choice
   * marked, none without scanning), and the session values in a strip below.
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
    const ghostScale = Math.min(2, Math.floor((d.h - msgH - 3 * TEXT_GAP) / HD_GHOST_PX));
    const ghostH = ghostScale >= 1 ? HD_GHOST_PX * ghostScale : 0;
    const between = ghostH > 0 ? Math.min(12, Math.floor((d.h - msgH - ghostH) / 3)) : 0;
    const blockH = ghostH + between + msgH;
    const top = d.y + Math.floor((d.h - blockH) / 2);
    if (ghostH > 0) this.tvGhost(layer, d.x + Math.floor((d.w - ghostH) / 2), top, ghostScale);
    this.pixelLines(layer, message, d, top + ghostH + between, 'cream', F, gap);

    const [again, back] = this.lay.choiceButtons;
    this.pixelButton(layer, again, this.tr('button.playAgain'), view.choiceIndex === 0);
    this.pixelButton(layer, back, this.tr('button.backToGames'), view.choiceIndex === 1);
    this.drawValueStrip(layer, this.lay.summaryButton, view.summary, lines);

    if (this.panelOpen) return;
    this.addSpec('play-again', again, this.tr('a11y.playAgain'), () => this.props.onPlayAgain());
    this.addSpec('back-to-games', back, this.tr('a11y.backToGames'), () => this.props.onBackToGames?.());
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
   * body-font number on the right), the friendly message, and the two large
   * buttons "Play again" and "Back to the games" (the scanning choice marked,
   * none without scanning). Picks the richest arrangement that fits: heading
   * and icons first, then a body-font message, then without icons, then
   * without the heading. No minus signs, scores or failure words: the values
   * come from buildSummaryLines.
   */
  private drawSummaryPicture(tv: Rect, summary: SessionSummary, targetReached: boolean): void {
    const layer = this.layerScreen;
    const hc = this.settings.highContrast;
    const lines = buildSummaryLines(summary, targetReached, this.settings.language);
    const again = this.lay.choiceButtons[1];
    const button = this.lay.summaryButton;
    const d = this.lay.dialog;
    const outer: Rect = {
      x: d.x - DIALOG_INSET,
      y: d.y - DIALOG_INSET,
      w: d.w + 2 * DIALOG_INSET,
      h: again.y - 3 - (d.y - DIALOG_INSET),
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

    this.pixelButton(layer, again, this.tr('button.playAgain'), this.summaryChoice === 0);
    this.pixelButton(layer, button, this.tr('button.backToGames'), this.summaryChoice === 1);
    if (!this.panelOpen) {
      this.addSpec('summary-play-again', again, this.tr('a11y.playAgain'), () => this.props.onPlayAgain());
      this.addSpec('dismiss', button, this.tr('a11y.backToGames'), () => this.props.onSummaryDismiss());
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
    // A tutorial banner at the top of the TV keeps its place: the notice goes to the bottom then.
    const tv = this.lay.regions.tvScreen;
    const bannerOnTop =
      this.isTvHole() && this.tutorial !== null && this.entryById(this.tutorial.cartridgeId)?.manifest.tutorialAt === 'top';
    const wantedY = bannerOnTop && this.lay.theatre ? tv.y + tv.h - 4 - h : area.y;
    const y = Math.max(0, Math.min(wantedY, this.lay.artHeight - 1 - h));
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

  /** Where a card ends inside the console: centred on the slot mouth, its top standing up out of it; the console hides the rest. */
  private slotTarget(card: Rect): { x: number; y: number } {
    const slot = this.lay.regions.slot;
    return { x: slot.x + Math.floor((slot.w - card.w) / 2), y: slot.y - CART_STICK_OUT };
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

    entries.forEach((entry, index) => {
      const cell = cells[index];
      if (cell === undefined || entry.manifest.id === off) return;
      this.drawSpine(layer, entry, cell, highlight === index, hc);
      if (home && !this.panelOpen) {
        const title = this.localizedTitle(entry);
        const goal = this.localizedGoal(entry);
        this.addSpec(
          `cart:${entry.manifest.id}`,
          cell,
          this.tr('a11y.cartridge', { title, goal }),
          () => this.props.onPickCartridge(entry.manifest.id),
          { onFocus: () => this.props.onFocusCartridge?.(index) },
        );
      }
    });

    // Home: the highlighted cartridge. With a cartridge in the console: that one ("now playing").
    const shown = home ? (highlight === null ? undefined : entries[highlight]) : this.entryById(this.shell.cartridgeId);
    this.drawCaption(layer, shown, entries.length === 0, hc);
  }

  /**
   * The wooden wall shelf: one ink outline, a wood frame lit on the top and left, a
   * top board that overhangs a little, a dark back panel of upright boards, and a
   * plank under each row of cartridges with its lit front edge and a hard shadow
   * under it. High contrast: white outlines and planks on black.
   */
  private drawBookcase(layer: Phaser.GameObjects.Container, book: Rect, hc: boolean): void {
    if (book.w < 8 || book.h < 8) return;
    const g = this.gfx(layer);
    const frameT = 3;
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(book.x, book.y, book.w, book.h);
    const inner: Rect = { x: book.x + frameT, y: book.y + frameT, w: book.w - 2 * frameT, h: book.h - 2 * frameT };
    g.fillStyle(hc ? 0x000000 : this.colour('woodDark'), 1);
    g.fillRect(inner.x, inner.y, inner.w, inner.h);

    if (!hc) {
      // Upright boards of the back panel, and the shadow of the top board.
      g.fillStyle(this.colour('ink'), 1);
      for (let x = inner.x + 23; x < inner.x + inner.w - 4; x += 24) g.fillRect(x, inner.y, 1, inner.h);
      g.fillStyle(this.colour('wood'), 1);
      for (let x = inner.x + 24; x < inner.x + inner.w - 4; x += 24) g.fillRect(x, inner.y + 2, 1, inner.h - 2);
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(inner.x, inner.y, inner.w, 2);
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

    // A plank under every shelf row, so the case reads as full even with few cartridges.
    for (const c of this.lay.cartridgeSlots(6 * this.lay.shelfRows)) {
      const yb = c.y + c.h;
      if (yb <= inner.y || yb + 4 > book.y + book.h) continue;
      if (c.x !== this.lay.cartridgeSlots(1)[0]?.x) continue;
      if (hc) {
        g.fillStyle(0xffffff, 1);
        g.fillRect(inner.x, yb, inner.w, 2);
        continue;
      }
      g.fillStyle(this.colour('woodLight'), 1);
      g.fillRect(inner.x, yb, inner.w, 1);
      g.fillStyle(this.colour('wood'), 1);
      g.fillRect(inner.x, yb + 1, inner.w, 2);
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(inner.x, yb + 3, inner.w, 1);
      // The plank's shadow on the back panel, a hard dither.
      for (let x = inner.x; x < inner.x + inner.w; x += 2) g.fillRect(x + ((yb >> 0) & 1), yb + 4, 1, 1);
    }

    // The top board overhangs the frame by 2 px on each side.
    const top: Rect = { x: Math.max(0, book.x - 2), y: Math.max(0, book.y - 3), w: 0, h: 4 };
    const right = Math.min(this.lay.artWidth, book.x + book.w + 2);
    const board: Rect = { ...top, w: right - top.x };
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(board.x, board.y, board.w, board.h);
    g.fillStyle(hc ? 0x000000 : this.colour('woodLight'), 1);
    g.fillRect(board.x + 1, board.y + 1, board.w - 2, 1);
    if (!hc) {
      g.fillStyle(this.colour('wood'), 1);
      g.fillRect(board.x + 1, board.y + 2, board.w - 2, 1);
    }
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
  private drawCardArt(
    g: Phaser.GameObjects.Graphics,
    entry: ShelfEntry,
    card: Rect,
    hc: boolean,
    maxRows = Infinity,
    scale = 1,
  ): void {
    const colors = entry.manifest.labelColors;
    const bg = hc ? 0x000000 : hexToInt(colors.background);
    const accent = hc ? 0xffff00 : hexToInt(colors.accent);
    const s = Math.max(1, Math.floor(scale));
    const shell = cartridgeShell(Math.floor(card.w / s), Math.floor(card.h / s));
    const rows = shell.rows;
    const clear = (c: number, r: number): boolean => {
      const ch = rows[r]?.charAt(c) ?? '';
      return ch === '' || ch === '.';
    };
    for (let r = 0; r < Math.min(rows.length, maxRows); r++) {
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
        g.fillRect(card.x + c * s, card.y + r * s, s, s);
      }
    }
    if (maxRows < rows.length) return;
    // The label picture, centred in the label below the band.
    const picture = labelPictureSprite(entry.manifest.labelArt);
    const pw = picture.rows[0]?.length ?? 0;
    const ph = picture.rows.length;
    const area = shell.picture;
    this.drawSpriteArt(
      g,
      picture.rows,
      card.x + (area.x + Math.floor((area.w - pw) / 2)) * s,
      card.y + (area.y + Math.max(0, Math.floor((area.h - ph) / 2))) * s,
      s,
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
   * The caption plaque: cream paper with one ink outline, a lavender inner rule and a
   * hard ink drop shadow. Shows the highlighted cartridge's title (kiro8, one scale
   * larger than the goal where it fits) and, under a dotted rule, its therapy goal in
   * plum with the goal star, each wrapped within 2 lines by `planCaption`; the
   * empty-shelf message (`planShelfMessage`) when the shelf is empty.
   */
  private drawCaption(
    layer: Phaser.GameObjects.Container,
    highlighted: ShelfEntry | undefined,
    empty: boolean,
    hc: boolean,
  ): void {
    const cap = this.lay.regions.caption;
    if (cap.w < 8 || cap.h < 8) return;
    const g = this.gfx(layer);
    // The plate keeps 2 px of its region free on the right and bottom for its drop shadow.
    const plate: Rect = { x: cap.x, y: cap.y, w: cap.w - 2, h: cap.h - 2 };
    if (!hc) {
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(plate.x + 2, plate.y + 2, plate.w, plate.h);
    }
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(plate.x, plate.y, plate.w, plate.h);
    g.fillStyle(hc ? 0x000000 : this.colour('cream'), 1);
    g.fillRect(plate.x + 1, plate.y + 1, plate.w - 2, plate.h - 2);
    if (!hc) {
      this.frameRect(g, { x: plate.x + 3, y: plate.y + 3, w: plate.w - 6, h: plate.h - 6 }, this.colour('lavender'));
      g.fillStyle(this.colour('gold'), 1);
      for (const [x, y] of [[plate.x + 3, plate.y + 3], [plate.x + plate.w - 4, plate.y + 3], [plate.x + 3, plate.y + plate.h - 4], [plate.x + plate.w - 4, plate.y + plate.h - 4]] as const) {
        g.fillRect(x, y, 1, 1);
      }
    }

    const token: PaletteToken = hc ? 'cream' : 'ink';
    const F = Math.max(1, this.lay.glyphScale);

    // No games, or none highlighted yet on the games list: a short line instead of a title.
    const message = empty ? 'shelf.empty' : highlighted === undefined && this.shell.screen === 'home' ? 'home.hint' : null;
    if (message !== null) {
      for (const line of planShelfMessage(cap, F, this.tr(message))) {
        this.stamp(layer, textTexture(this, line.text, token, F, hc), line.x, line.y, 1);
      }
      return;
    }
    if (highlighted === undefined) return;

    // Title, a dotted rule, then the goal icon (cartridge accent) and the therapy goal, as planned by the pure caption plan.
    const plan = planCaption(cap, F, this.localizedTitle(highlighted), this.localizedGoal(highlighted));
    for (const line of plan.title) {
      this.stamp(layer, textTexture(this, line.text, token, plan.titleScale, hc), line.x, line.y, 1);
    }
    for (const line of plan.goal) {
      this.stamp(layer, textTexture(this, line.text, hc ? 'cream' : 'plum', plan.goalScale, hc), line.x, line.y, 1);
    }
    const lastTitle = plan.title[plan.title.length - 1];
    const firstGoal = plan.goal[0];
    if (!hc && lastTitle !== undefined && firstGoal !== undefined) {
      const ruleY = Math.floor((lastTitle.y + lastTitle.h + firstGoal.y) / 2) - 1;
      g.fillStyle(this.colour('lavender'), 1);
      for (let x = plate.x + 8; x < plate.x + plate.w - 8; x += 2) g.fillRect(x, ruleY, 1, 1);
    }
    const accentInt = hc ? 0xffff00 : hexToInt(highlighted.manifest.labelColors.accent);
    drawPixels(this.gfx(layer), GOAL_ICON, { a: accentInt }, plan.icon.x, plan.icon.y, plan.goalScale);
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

    if (this.lay.theatre) this.drawTheatreStrip(layer, body, hc);
    else this.drawConsoleBody(layer, body, hc);
    this.drawSlotMouth(layer, slot, hc);
    this.drawFront(layer, hc);

    // Power LED: steady on while a cartridge is in, dark otherwise; never blinking. During the
    // insert slide it stays dark until the cartridge clicks into the slot.
    if (led.w > 0 && led.h > 0) {
      const powered = this.shell.screen !== 'home' && !this.insertDark;
      const g = this.gfx(layer);
      // The LED's round bezel, set into the front.
      g.fillStyle(this.edgeColour, 1);
      g.fillRect(led.x + 1, led.y, led.w - 2, led.h);
      g.fillRect(led.x, led.y + 1, led.w, led.h - 2);
      if (!hc) {
        g.fillStyle(this.colour('plum'), 1);
        g.fillRect(led.x + 1, led.y + 1, led.w - 2, led.h - 2);
      }
      const ledSprite = SPRITES.consoleLedOn;
      const lw = ledSprite.rows[0]?.length ?? 8;
      const lh = ledSprite.rows.length;
      const ls = Math.max(1, Math.min(Math.floor((led.w - 2) / lw), Math.floor((led.h - 2) / lh)));
      this.ledImage = this.stamp(
        layer,
        spriteKey(powered ? 'consoleLedOn' : 'consoleLedOff', hc),
        led.x + Math.floor((led.w - lw * ls) / 2),
        led.y + Math.floor((led.h - lh * ls) / 2),
        ls,
      );
    }

    // End works only while a game is in the console (before it starts, too); elsewhere it rests, dimmed.
    const inGame = this.shell.screen === 'inserting' || this.shell.screen === 'choosing' || this.shell.screen === 'playing';
    this.drawEjectKey(layer, eject, hc, inGame);
    const ejectInteractive = inGame && !this.panelOpen;
    if (ejectInteractive) {
      this.addSpec('eject', eject, this.tr('a11y.end'), () => this.props.onEject());
    }

    if (bigScreen.w > 0 && bigScreen.h > 0) {
      this.drawBigScreenKey(layer, bigScreen, hc);
      if (!this.panelOpen && this.props.onBigScreenToggle !== undefined) {
        const toggle = this.props.onBigScreenToggle;
        const on = this.settings.bigScreen === true;
        this.addSpec('big', bigScreen, this.tr(on ? 'a11y.bigScreenOff' : 'a11y.bigScreenOn'), () => toggle());
      }
    }

    this.drawOptionsKey(layer, hatch, hc);
    if (!this.panelOpen) {
      this.addSpec('hatch', hatch, this.tr('a11y.options'), () => this.props.onHatchToggle());
    }

    this.drawToggles(hc);
  }

  /** Fills a rect with its four corner pixels cut off (a rounded 1-px corner). */
  private roundRect(g: Phaser.GameObjects.Graphics, r: Rect, colour: number, cut = 1): void {
    if (r.w <= 2 * cut || r.h <= 2 * cut) {
      g.fillStyle(colour, 1);
      g.fillRect(r.x, r.y, r.w, r.h);
      return;
    }
    g.fillStyle(colour, 1);
    g.fillRect(r.x + cut, r.y, r.w - 2 * cut, r.h);
    g.fillRect(r.x, r.y + cut, r.w, r.h - 2 * cut);
    if (cut >= 2) {
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    }
  }

  /** The depth of the console's top deck above the key row (the lit top surface with the slot). */
  private get deckH(): number {
    const { consoleBody: body, eject } = this.lay.regions;
    return Math.max(1, eject.y - 2 - body.y);
  }

  /** The 16-bit stripe colour `i` (yellow and white in high contrast). */
  private stripeColour(i: number): number {
    const hc = this.settings.highContrast;
    return hc ? (i % 2 === 0 ? 0xffff00 : 0xffffff) : this.colour(STRIPE_TOKENS[i] ?? 'gold');
  }

  /**
   * The console body, a 16-bit console seen a little from above: rounded corners and
   * one ink outline; the lit top deck (cream edge, lavender top, a plum crease where it
   * meets the front) with a power slider and a vent grille where it is deep enough; the
   * lilac front, lit on the left and shaded on the right; a recessed well round each key;
   * the four-colour stripe along the base; little rubber feet. High contrast: black with
   * white outlines and a yellow and white stripe.
   */
  private drawConsoleBody(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    if (r.w < 8 || r.h < 8) return;
    const g = this.gfx(layer);
    const { eject, hatch, bigScreen, slot } = this.lay.regions;
    const deck = Math.min(this.deckH, r.h - 2);
    const keyBottom = eject.y + eject.h + 2;
    const base = r.y + r.h - keyBottom;

    // Silhouette: ink with rounded corners (2-1 px).
    this.roundRect(g, r, this.edgeColour, 2);
    const ix = r.x + 1;
    const iw = r.w - 2;
    if (hc) {
      g.fillStyle(0x000000, 1);
      g.fillRect(ix + 1, r.y + 1, iw - 2, r.h - 2);
      g.fillRect(ix, r.y + 2, iw, r.h - 4);
      g.fillStyle(0xffffff, 1);
      g.fillRect(ix + 1, r.y + deck, iw - 2, 1);
    } else {
      // The top deck, seen from above: a cream lit edge, then lavender.
      g.fillStyle(this.colour('lavender'), 1);
      g.fillRect(ix + 1, r.y + 1, iw - 2, deck);
      g.fillRect(ix, r.y + 2, iw, deck - 1);
      g.fillStyle(this.colour('cream'), 1);
      g.fillRect(ix + 2, r.y + 1, iw - 4, 1);
      // The front: lilac, lit on the left, shaded on the right.
      g.fillStyle(this.colour('lilac'), 1);
      g.fillRect(ix, r.y + deck + 1, iw, r.h - deck - 3);
      g.fillRect(ix + 1, r.y + r.h - 2, iw - 2, 1);
      g.fillStyle(this.colour('lavender'), 1);
      g.fillRect(ix, r.y + deck + 1, 1, r.h - deck - 3);
      g.fillStyle(this.colour('plum'), 1);
      g.fillRect(ix + iw - 1, r.y + deck + 1, 1, r.h - deck - 3);
      // The crease between the deck and the front.
      g.fillRect(ix, r.y + deck, iw, 1);
      // The base: a plum band at the bottom of the front.
      g.fillRect(ix + 1, r.y + r.h - 3, iw - 2, 2);
    }

    // Deck details where the deck is deep enough: a power slider on the left, a vent grille on the right.
    if (deck >= 10 && !hc) {
      const sy = r.y + Math.floor(deck / 2) - 2;
      const sx = r.x + 10;
      g.fillStyle(this.colour('plum'), 1);
      g.fillRect(sx, sy, 22, 5);
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(sx + 1, sy + 1, 20, 3);
      g.fillStyle(this.colour('pumpkin'), 1);
      g.fillRect(sx + 13, sy, 7, 5);
      g.fillStyle(this.colour('gold'), 1);
      g.fillRect(sx + 13, sy, 7, 1);
      g.fillStyle(this.colour('ember'), 1);
      g.fillRect(sx + 13, sy + 4, 7, 1);
      // The vent grille, unless the brand plate sits on the deck there (a narrow phone).
      const plateOnDeck = this.plan.brandPlate !== null && this.plan.brandPlate.rect.y < eject.y;
      const v0 = slot.x + slot.w + 14;
      const v1 = plateOnDeck ? v0 : r.x + r.w - 12;
      for (let x = v0; x < v1; x += 3) {
        g.fillStyle(this.colour('plum'), 1);
        g.fillRect(x, r.y + 4, 1, deck - 6);
        g.fillStyle(this.colour('cream'), 1);
        g.fillRect(x + 1, r.y + 5, 1, deck - 7);
      }
    }

    // A recessed well round each key: an ink rim and a plum floor, 2 px out from the key.
    for (const key of [eject, bigScreen, hatch]) {
      if (key.w <= 0 || key.h <= 0) continue;
      const well: Rect = { x: key.x - 2, y: key.y - 2, w: key.w + 4, h: key.h + 4 };
      this.roundRect(g, well, hc ? 0xffffff : this.colour('ink'));
      g.fillStyle(hc ? 0x000000 : this.colour('plum'), 1);
      g.fillRect(well.x + 1, well.y + 1, well.w - 2, well.h - 2);
    }

    // The four-colour stripe: along the base under the keys, or across the front's middle when the base is thin.
    const n = STRIPE_TOKENS.length;
    if (base >= n + 3) {
      const y0 = keyBottom + Math.floor((base - 2 - n) / 2);
      STRIPE_TOKENS.forEach((_, i) => {
        g.fillStyle(this.stripeColour(i), 1);
        g.fillRect(ix + 3, y0 + i, iw - 6, 1);
      });
    } else {
      const x0 = this.lay.regions.led.x + this.lay.regions.led.w + 6;
      const x1 = bigScreen.x - 6;
      const y0 = keyBottom - n - 2;
      if (x1 > x0) {
        STRIPE_TOKENS.forEach((_, i) => {
          g.fillStyle(this.stripeColour(i), 1);
          g.fillRect(x0, y0 + i, x1 - x0, 1);
        });
      }
    }

    // Rubber feet under the corners where the floor shows below the console.
    if (!hc && r.y + r.h + 2 <= this.lay.artHeight) {
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(r.x + 8, r.y + r.h, 14, 2);
      g.fillRect(r.x + r.w - 22, r.y + r.h, 14, 2);
    }
  }

  /** The slim big-screen strip: the same lilac plastic, keys in their wells, the stripe between them. */
  private drawTheatreStrip(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    if (r.w < 4 || r.h < 4) return;
    const g = this.gfx(layer);
    this.roundRect(g, r, this.edgeColour, 2);
    const ix = r.x + 1;
    const iy = r.y + 1;
    const iw = r.w - 2;
    const ih = r.h - 2;
    if (hc) {
      g.fillStyle(0x000000, 1);
      g.fillRect(ix, iy + 1, iw, ih - 2);
      g.fillRect(ix + 1, iy, iw - 2, ih);
    } else {
      g.fillStyle(this.colour('lilac'), 1);
      g.fillRect(ix, iy + 1, iw, ih - 2);
      g.fillRect(ix + 1, iy, iw - 2, ih);
      g.fillStyle(this.colour('cream'), 1);
      g.fillRect(ix + 1, iy, iw - 2, 1);
      g.fillStyle(this.colour('lavender'), 1);
      g.fillRect(ix, iy + 1, 1, ih - 2);
      g.fillRect(ix + 1, iy + 1, iw - 2, 1);
      g.fillStyle(this.colour('plum'), 1);
      g.fillRect(ix + iw - 1, iy + 1, 1, ih - 2);
      g.fillRect(ix + 1, iy + ih - 1, iw - 2, 1);
    }
    const { eject, hatch, bigScreen } = this.lay.regions;
    for (const key of [eject, bigScreen, hatch]) {
      const well: Rect = { x: key.x - 1, y: key.y - 1, w: key.w + 2, h: key.h + 2 };
      g.fillStyle(hc ? 0xffffff : this.colour('ink'), 1);
      g.fillRect(well.x, well.y, well.w, well.h);
    }
    const n = STRIPE_TOKENS.length;
    if (r.h > r.w) {
      const x0 = ix + Math.floor((iw - n) / 2);
      const from = eject.y + eject.h + 6;
      const to = hatch.y - 6;
      STRIPE_TOKENS.forEach((_, i) => {
        g.fillStyle(this.stripeColour(i), 1);
        if (to > from) g.fillRect(x0 + i, from, 1, to - from);
      });
    } else {
      const y0 = iy + Math.floor((ih - n) / 2);
      const from = eject.x + eject.w + 6;
      const to = bigScreen.x - 6;
      // The brand badge in the middle of the row where it fits, the stripe running out to both sides.
      const ink = inkBounds(rasterizeText(CONSOLE_BRAND, 'gold').rows);
      const badge: Rect = { x: 0, y: iy + Math.floor((ih - ink.h - 6) / 2), w: ink.w + 6, h: ink.h + 6 };
      const fits = to - from >= badge.w + 16 && badge.h <= ih - 2;
      const bx = from + Math.floor((to - from - badge.w) / 2);
      const segments: Array<[number, number]> = fits ? [[from, bx - 5], [bx + badge.w + 5, to]] : [[from, to]];
      STRIPE_TOKENS.forEach((_, i) => {
        g.fillStyle(this.stripeColour(i), 1);
        for (const [a, b] of segments) if (b > a) g.fillRect(a, y0 + i, b - a, 1);
      });
      if (fits) {
        g.fillStyle(this.edgeColour, 1);
        g.fillRect(bx, badge.y, badge.w, badge.h);
        g.fillStyle(hc ? 0x000000 : this.colour('ink'), 1);
        g.fillRect(bx + 1, badge.y + 1, badge.w - 2, badge.h - 2);
        if (!hc) {
          g.fillStyle(this.colour('plum'), 1);
          g.fillRect(bx + 1, badge.y + badge.h - 1, badge.w - 2, 1);
        }
        this.stamp(layer, textTexture(this, CONSOLE_BRAND, 'gold', 1, hc), bx + 3 - ink.x, badge.y + 3 - ink.y, 1);
      }
    }
  }

  /** The brand badge and the two controller ports on the console front. */
  private drawFront(layer: Phaser.GameObjects.Container, hc: boolean): void {
    const g = this.gfx(layer);
    for (const port of this.plan.ports) {
      this.roundRect(g, port, this.edgeColour);
      g.fillStyle(hc ? 0x000000 : this.colour('indigoDeep'), 1);
      g.fillRect(port.x + 1, port.y + 1, port.w - 2, port.h - 2);
      g.fillStyle(hc ? 0xffffff : this.colour('lavender'), 1);
      for (let x = port.x + 3; x < port.x + port.w - 3; x += 3) g.fillRect(x, port.y + Math.floor(port.h / 2), 1, 1);
      if (!hc) {
        g.fillStyle(this.colour('lavender'), 1);
        g.fillRect(port.x + 1, port.y + port.h, port.w - 2, 1);
      }
    }
  }

  /**
   * The cartridge slot on the top deck: a raised plum lip round a dark mouth. While a
   * cartridge is in the console it stands up out of the mouth: the top of its shell with
   * the grip ridges and the top of its label.
   */
  private drawSlotMouth(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    if (r.w < 6 || r.h < 2) return;
    const g = this.gfx(layer);
    const lip: Rect = { x: r.x - 2, y: r.y - 1, w: r.w + 4, h: r.h + 2 };
    this.roundRect(g, lip, hc ? 0xffffff : this.colour('plum'));
    if (!hc) {
      g.fillStyle(this.colour('cream'), 1);
      g.fillRect(lip.x + 1, lip.y + lip.h - 1, lip.w - 2, 1);
    }
    g.fillStyle(this.colour('ink'), 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    const inside = this.shell.screen !== 'home' && !this.insertDark ? this.entryById(this.shell.cartridgeId) : undefined;
    if (inside === undefined || this.moving !== null) return;
    const size = cartridgeSize({ w: 48, h: 48 });
    const card: Rect = { x: r.x + Math.floor((r.w - size.w) / 2), y: r.y - CART_STICK_OUT, w: size.w, h: size.h };
    this.drawCardArt(g, inside, card, hc, CART_STICK_OUT + Math.max(1, r.h - 1));
  }

  /** A key cap in its well: a face colour, a lit top and left edge and a darker 3-px lip in front. */
  private keyCap(g: Phaser.GameObjects.Graphics, r: Rect, face: number, light: number, lip: number): number {
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle(lip, 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    g.fillStyle(face, 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 5);
    if (!this.settings.highContrast) {
      g.fillStyle(light, 1);
      g.fillRect(r.x + 2, r.y + 1, r.w - 3, 1);
      g.fillRect(r.x + 1, r.y + 1, 1, r.h - 6);
    }
    return r.h - 4;
  }

  /**
   * The big pumpkin End key with its kiro8 label ("End" / "Zakończ"); where the word
   * does not fit (the slim big-screen strip), a little house: back to the games.
   */
  private drawEjectKey(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean, active: boolean): void {
    if (r.w <= 2 || r.h <= 5) return;
    const g = this.gfx(layer);
    // Active: the pumpkin key (yellow in high contrast). Resting: a quiet lavender key (black with a white word).
    const faceH = active
      ? this.keyCap(
          g,
          r,
          hc ? 0xffff00 : this.colour('pumpkin'),
          hc ? 0xffff00 : this.colour('gold'),
          hc ? 0xffffff : this.colour('ember'),
        )
      : this.keyCap(
          g,
          r,
          hc ? 0x000000 : this.colour('lavender'),
          hc ? 0xffffff : this.colour('cream'),
          hc ? 0xffffff : this.colour('lilac'),
        );
    const token: PaletteToken = active ? 'ink' : hc ? 'cream' : 'plum';
    const label = this.tr('button.end');
    const len = Math.max(1, [...label].length);
    if (r.w < len * 8 + 2 * EJECT_LABEL_PAD_X) {
      this.drawHomeSymbol(g, r, active ? (hc ? 0x000000 : this.colour('ink')) : hc ? 0xffffff : this.colour('plum'), active);
      return;
    }
    // The layout widens the key so the caption fits at the glyph scale (>= 16 CSS px).
    const s = Math.max(
      1,
      Math.min(Math.floor((r.w - 2 * EJECT_LABEL_PAD_X) / (len * 8)), Math.floor((r.h - EJECT_LABEL_PAD_Y) / 10)),
    );
    // Centre the drawn ink on the face (glyphs keep blank columns at their right).
    const ink = inkBounds(rasterizeText(label, 'ink').rows);
    this.stamp(
      layer,
      textTexture(this, label, token, s, hc),
      r.x + Math.floor((r.w - ink.w * s) / 2) - ink.x * s,
      r.y + 1 + Math.floor((faceH - ink.h * s) / 2) - ink.y * s,
      1,
    );
  }

  /** A little house (back to the games): a roof over a box with a door, centred on the key face. */
  private drawHomeSymbol(g: Phaser.GameObjects.Graphics, r: Rect, colour: number, active: boolean): void {
    const size = Math.max(8, Math.floor(Math.min(r.w - 6, r.h - 8) * 0.6));
    const cx = r.x + Math.floor(r.w / 2);
    const roofH = Math.max(3, Math.floor(size * 0.45));
    const bodyW = Math.max(4, Math.floor(size * 0.7)) & ~1;
    const bodyH = Math.max(3, size - roofH);
    const top = r.y + Math.floor((r.h - 4 - (roofH + bodyH)) / 2);
    g.fillStyle(colour, 1);
    for (let row = 0; row < roofH; row++) {
      const w = Math.max(2, Math.round(((row + 1) / roofH) * (size + 2)));
      g.fillRect(cx - Math.floor(w / 2), top + row, w, 1);
    }
    const bx = cx - bodyW / 2;
    const by = top + roofH;
    g.fillRect(bx, by, bodyW, bodyH);
    // The door: a hole in the face colour (the key's cap shows through).
    const doorW = Math.max(2, Math.floor(bodyW / 3));
    const doorH = Math.max(2, Math.floor(bodyH * 0.6));
    const hc = this.settings.highContrast;
    const face = active ? (hc ? 0xffff00 : this.colour('pumpkin')) : hc ? 0x000000 : this.colour('lavender');
    g.fillStyle(face, 1);
    g.fillRect(cx - Math.floor(doorW / 2), by + bodyH - doorH, doorW, doorH);
  }

  /**
   * The big screen key: a lavender cap, lit gold while the big-screen setting is on.
   * Its symbol is four corner brackets pointing out (make the TV big) or, on the
   * big-screen strip, pointing in (back to the whole console).
   */
  private drawBigScreenKey(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    if (r.w <= 2 || r.h <= 5) return;
    const g = this.gfx(layer);
    const on = this.settings.bigScreen === true;
    const faceH = this.keyCap(
      g,
      r,
      hc ? (on ? 0xffff00 : 0x000000) : this.colour(on ? 'gold' : 'lavender'),
      hc ? 0xffffff : this.colour('cream'),
      hc ? 0xffffff : this.colour(on ? 'pumpkin' : 'lilac'),
    );
    const ink = hc ? (on ? 0x000000 : 0xffffff) : this.colour('ink');
    const size = Math.max(8, Math.floor(Math.min(r.w - 6, faceH - 4) * 0.7));
    const x0 = r.x + Math.floor((r.w - size) / 2);
    const y0 = r.y + 1 + Math.floor((faceH - size) / 2);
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

  /**
   * The options key (the therapist's settings): a lavender cap with a gear. The gear
   * is drawn on the art grid: a ring with eight square teeth and a hole in the middle.
   */
  private drawOptionsKey(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    if (r.w <= 2 || r.h <= 5) return;
    const g = this.gfx(layer);
    const faceH = this.keyCap(
      g,
      r,
      hc ? 0x000000 : this.colour('lavender'),
      hc ? 0xffffff : this.colour('cream'),
      hc ? 0xffffff : this.colour('lilac'),
    );
    const outer = Math.max(4, Math.floor(Math.min(r.w - 8, faceH - 6) / 2));
    const cx = r.x + r.w / 2;
    const cy = r.y + 1 + faceH / 2;
    this.drawGear(g, cx, cy, outer, hc ? 0xffffff : this.colour('ink'), hc ? 0x000000 : this.colour('plum'));
  }

  /** A gear of outer radius `outer` centred at (cx, cy): eight teeth, a ring and a hole (art px, no anti-aliasing). */
  private drawGear(g: Phaser.GameObjects.Graphics, cx: number, cy: number, outer: number, ink: number, body: number): void {
    const toothLen = Math.max(1, Math.round(outer * 0.28));
    const ring = outer - toothLen;
    const hole = Math.max(1, Math.round(ring * 0.42));
    const inGear = (x: number, y: number): boolean => {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      if (d <= hole) return false;
      if (d <= ring) return true;
      if (d > outer) return false;
      // Eight teeth: within a narrow band round each 45-degree spoke.
      const a = Math.atan2(dy, dx);
      const k = Math.round(a / (Math.PI / 4));
      const off = Math.abs(a - k * (Math.PI / 4)) * d;
      return off <= Math.max(1, outer * 0.2);
    };
    for (let y = Math.floor(cy - outer - 1); y <= Math.ceil(cy + outer + 1); y++) {
      for (let x = Math.floor(cx - outer - 1); x <= Math.ceil(cx + outer + 1); x++) {
        if (!inGear(x, y)) continue;
        const edge = !inGear(x - 1, y) || !inGear(x + 1, y) || !inGear(x, y - 1) || !inGear(x, y + 1);
        g.fillStyle(edge ? ink : body, 1);
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  /**
   * The day/night key and the language key, on the wall (DOM-mirrored, >= 44 CSS).
   * Day/night is a rocker light switch: a sun on its top half and a moon on its lower
   * half, the half of the current look pressed in and lit. The language key shows
   * "EN" over "PL" in kiro8, the current language on gold.
   */
  private drawToggles(hc: boolean): void {
    const { theme: themeKey, language: langKey } = this.lay.regions;
    const layer = this.layerBase;
    if (themeKey.w > 4 && themeKey.h > 8) {
      this.drawThemeSwitch(layer, themeKey, hc);
      const toggle = this.props.onThemeToggle;
      if (!this.panelOpen && toggle !== undefined) {
        const label = this.tr(this.theme === 'day' ? 'a11y.theme.toNight' : 'a11y.theme.toDay');
        this.addSpec('theme', themeKey, label, () => toggle());
      }
    }
    if (langKey.w > 4 && langKey.h > 8) {
      this.drawLanguageKey(layer, langKey, hc);
      const toggle = this.props.onLanguageToggle;
      if (!this.panelOpen && toggle !== undefined) {
        const label = this.tr(this.settings.language === 'pl' ? 'a11y.language.toEn' : 'a11y.language.toPl');
        this.addSpec('language', langKey, label, () => toggle());
      }
    }
  }

  /** A wall plate: ink outline, a cream (lavender-bevelled) plate and a hard ink shadow; returns the inner rect. */
  private wallPlate(g: Phaser.GameObjects.Graphics, r: Rect, hc: boolean): Rect {
    if (!hc) {
      g.fillStyle(this.colour('ink'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w, r.h);
    }
    this.roundRect(g, { x: r.x, y: r.y, w: r.w - 1, h: r.h - 1 }, this.edgeColour);
    g.fillStyle(hc ? 0x000000 : this.colour('cream'), 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 3, r.h - 3);
    if (!hc) {
      g.fillStyle(this.colour('lavender'), 1);
      g.fillRect(r.x + 1, r.y + r.h - 3, r.w - 3, 1);
      g.fillRect(r.x + r.w - 3, r.y + 1, 1, r.h - 3);
    }
    return { x: r.x + 3, y: r.y + 3, w: r.w - 7, h: r.h - 7 };
  }

  private drawThemeSwitch(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    const g = this.gfx(layer);
    const inner = this.wallPlate(g, r, hc);
    const day = this.theme === 'day';
    const halfH = Math.floor(inner.h / 2);
    const top: Rect = { x: inner.x, y: inner.y, w: inner.w, h: halfH };
    const bottom: Rect = { x: inner.x, y: inner.y + halfH, w: inner.w, h: inner.h - halfH };
    // The rocker: the pressed half is sunk (a dark edge on its top), the other stands out.
    for (const [half, active, isSun] of [[top, day, true], [bottom, !day, false]] as const) {
      g.fillStyle(this.edgeColour, 1);
      g.fillRect(half.x, half.y, half.w, half.h);
      const fill = hc
        ? active ? 0xffff00 : 0x000000
        : active ? this.colour(isSun ? 'gold' : 'indigo') : this.colour('lavender');
      g.fillStyle(fill, 1);
      g.fillRect(half.x + 1, half.y + 1, half.w - 2, half.h - 2);
      if (!hc) {
        g.fillStyle(active ? this.colour(isSun ? 'pumpkin' : 'indigoDeep') : this.colour('cream'), 1);
        g.fillRect(half.x + 1, half.y + 1, half.w - 2, 1);
      }
      const size = Math.max(5, Math.min(half.w - 4, half.h - 4));
      const cx = half.x + half.w / 2;
      const cy = half.y + half.h / 2 + (active ? 0.5 : 0);
      if (isSun) this.drawSunIcon(g, cx, cy, size, active, hc);
      else this.drawMoonIcon(g, cx, cy, size, active, hc);
    }
  }

  /** A small sun: a disc with eight short rays. */
  private drawSunIcon(g: Phaser.GameObjects.Graphics, cx: number, cy: number, size: number, active: boolean, hc: boolean): void {
    const r = Math.max(1.5, size * 0.24);
    const ray = hc ? (active ? 0x000000 : 0xffffff) : this.colour(active ? 'ember' : 'plum');
    const disc = hc ? (active ? 0x000000 : 0xffffff) : this.colour(active ? 'cream' : 'gold');
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 2 * Math.PI;
      for (let d = r + 1.5; d <= size / 2; d += 1) {
        g.fillStyle(ray, 1);
        g.fillRect(Math.round(cx - 0.5 + Math.cos(a) * d), Math.round(cy - 0.5 + Math.sin(a) * d), 1, 1);
      }
    }
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d > r) continue;
        g.fillStyle(d > r - 1 ? ray : disc, 1);
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  /** A small crescent moon. */
  private drawMoonIcon(g: Phaser.GameObjects.Graphics, cx: number, cy: number, size: number, active: boolean, hc: boolean): void {
    const r = Math.max(2, size * 0.36);
    const colour = hc ? (active ? 0x000000 : 0xffffff) : this.colour(active ? 'cream' : 'plum');
    const ox = r * 0.55;
    const oy = -r * 0.35;
    g.fillStyle(colour, 1);
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const inDisc = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
        const inBite = Math.hypot(x + 0.5 - (cx + ox), y + 0.5 - (cy + oy)) <= r * 0.86;
        if (inDisc && !inBite) g.fillRect(x, y, 1, 1);
      }
    }
    if (active && !hc) {
      // A tiny star beside the moon.
      g.fillStyle(this.colour('gold'), 1);
      g.fillRect(Math.round(cx + r * 0.5), Math.round(cy + r * 0.45), 1, 1);
    }
  }

  private drawLanguageKey(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    const g = this.gfx(layer);
    const inner = this.wallPlate(g, r, hc);
    const halfH = Math.floor(inner.h / 2);
    const pl = this.settings.language === 'pl';
    const rows: Array<[Rect, string, boolean]> = [
      [{ x: inner.x, y: inner.y, w: inner.w, h: halfH }, 'EN', !pl],
      [{ x: inner.x, y: inner.y + halfH, w: inner.w, h: inner.h - halfH }, 'PL', pl],
    ];
    for (const [half, text, active] of rows) {
      g.fillStyle(this.edgeColour, 1);
      g.fillRect(half.x, half.y, half.w, half.h);
      g.fillStyle(hc ? (active ? 0xffff00 : 0x000000) : this.colour(active ? 'gold' : 'lavender'), 1);
      g.fillRect(half.x + 1, half.y + 1, half.w - 2, half.h - 2);
      // The largest whole scale up to the glyph scale whose two letters fit the half.
      const scale = Math.max(1, Math.min(this.lay.glyphScale, Math.floor((half.w - 3) / 15), Math.floor((half.h - 2) / 7)));
      const ink = inkBounds(rasterizeText(text, 'ink').rows);
      const token: PaletteToken = hc ? (active ? 'ink' : 'cream') : 'ink';
      this.stamp(
        layer,
        textTexture(this, text, token, scale, hc),
        half.x + Math.floor((half.w - ink.w * scale) / 2) - ink.x * scale,
        half.y + Math.floor((half.h - ink.h * scale) / 2) - ink.y * scale,
        1,
      );
    }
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

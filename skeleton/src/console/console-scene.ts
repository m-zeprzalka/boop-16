/**
 * ConsoleScene: the Phaser scene that draws the console (Home screen with the
 * games menu on the TV, the shelf, "How do you want to play?", the game's
 * instructions beside or under the TV with their read-aloud key, End, the options key, the
 * completion and the summary). It renders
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
 *   - onReadAloud()             the read-aloud key on the instructions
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
 *                               (0 = play again, 1 = back to the games, null = none) shown on the TV,
 *                               and the run's new sticker ("New sticker!") when it earned one
 *   - setControlChoice(view|null) "How do you want to play?" (its buttons, the marked one)
 *   - setTutorial(view|null)    the game's instructions (never on the TV picture: the layout's
 *                               `instructions` region), lively at the start, then quiet
 *   - setReadAloud(state)       what the read-aloud key shows (ready, reading, unavailable)
 *   - setPanelOpen(open)        therapist panel open/closed (dims the console)
 *   - setSettings(partial)      language / highContrast / reducedMotion; all
 *                               text and colours are redrawn
 *   - setLanguage(lang)         shortcut for setSettings({ language })
 *   - setNotice(key|null)       an I18n key shown in the console base (e.g.
 *                               'sound.error')
 *   - setFaceView(feed|null)    the face source's status and camera video: while a game
 *                               runs with the face, a small mirrored camera picture with a
 *                               meter and a status line beside the TV (`face-preview.ts`)
 *   - pushFaceReading(reading)  one reading of the face model for that preview
 *   - skipTransition()          finish the transition now (press while Inserting)
 *   - getTvViewport()           the 320x240 TV rect in art px, see TvViewport
 *   - setArtLayout(layout)      the layout the Phaser host sized the canvas with
 *   - setAlbum(album)           the stickers earned on this device; the sticker album key on the
 *                               wall opens them on the TV over the games list (clicks only)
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
 * (the insert title in the title role) and a soft two-note chime. Any signal skips the rest.
 * Reduced motion: no movement, only the <= 0.5 s fade. EJECT: after the
 * summary the cartridge pops up out of the slot and glides back to the shelf. Completion: the friendly message in a 16-bit dialog box
 * (nine-slice dialog sprites), the "play again" / "EJECT" pixel buttons with
 * the ghost pointer on the scanner's choice, and the values in a strip below.
 * Summary: one tall dialog with body labels and heading values, the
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
import { CAP_HEIGHT, CELL_H, measureText, rasterizeText } from './art/font';
import { SPACE, TYPE_SCALE, centreBlockY, setText, type TextAlign, type TextBlock, type TypeRole } from './art/typography';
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
import { CONTROL_ICONS, controlIconFor, controlIconFrames, controlIconSize, type ControlIconName } from './art/control-icons';
import { planControlChoice, planTvMenu, tvTitleScale } from './art/tv-menu-layout';
import { instructionStyle, planInstruction, planNamePlaque, type InstructionPlan } from './art/instruction-layout';
import { SPEAKER_GLYPH, SPEAKER_OFF_GLYPH, glyphScale, glyphSize } from './art/read-key';
import { READ_ALOUD_LABEL, type ReadAloudState } from './read-aloud';
import { spriteTextureData } from './art/sprites';
import type { ControlChoiceView, TutorialView } from './console-controller';
import { tutorialText } from './tutorial';
import { FacePreview, type FacePreviewFeed } from './face-preview';
import { FACE_STATUS_KEYS, planFacePreview, type FacePreviewPlan } from './art/face-preview-layout';
import type { FaceReading } from '../adapters/face-adapter';
import type { SignalSource } from '../settings/console-settings';
import { gameTextureData } from '../art/game-palette';
import { getSharedBeepPlayer } from './beep';
import { CONSOLE_BRAND } from './brand';
import { planCaption, planShelfMessage } from './caption-plan';
import type { ShelfEntry } from './discovery';
import { BRAND_CUT, inkBounds, paintRoom, paintScreenGlow, planRoom, rasterToRgba, type RoomPlan, type RoomRaster } from './room-art';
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
import { planAlbum, type AlbumPlan } from './art/album-layout';
import {
  ANIMAL_IDS,
  STICKER_SIZE,
  animalNameKey,
  animalSilhouetteSprite,
  scaleSprite,
  stickerSprite,
  type AnimalId,
} from '../art/stickers';
import { albumPage, albumPageCount, type StickerAlbum } from '../session/sticker-album';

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
  /** The face gesture (the Face button's hint and icon, the instructions): the mouth (default) or the eyes. */
  readonly faceGesture?: 'mouth' | 'eyes';
}

/** One layout shared by every ways-to-play button (`planControlStack`). */
interface ControlStack {
  readonly labelRole: TypeRole;
  readonly hintScale: number;
  readonly iconScale: number;
  /** The icon plate's height: the tallest icon at `iconScale` and its padding. */
  readonly plateH: number;
  readonly withHint: boolean;
  /** The whole stack: plate, name and (where shown) the tallest hint. */
  readonly height: number;
}

/** The completion choice shown on the TV when the game is complete. */
export interface CompletionView {
  readonly summary: SessionSummary;
  /** The scanning highlight: 0 = play again, 1 = back to the games; null without scanning. */
  readonly choiceIndex: 0 | 1 | null;
  /** True when the Game_Logic reported isComplete. */
  readonly targetReached: boolean;
  /** The sticker this run earned for the album ("New sticker!"), or null / missing for none. */
  readonly sticker?: AnimalId | null;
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
  /** The read-aloud key on the instructions: read them aloud, stop reading, or say why it cannot. */
  readonly onReadAloud?: () => void;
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

/** Glyph scale of the brand on the TV Home picture. */
const TV_LOGO_SCALE = 4;
/** The four colours of the console's 16-bit stripe, top to bottom. */
const STRIPE_TOKENS: readonly PaletteToken[] = ['pumpkin', 'gold', 'mint', 'periwinkle'];
/** Art px from a games-menu tile's edge to its cartridge and name. */
const MENU_CELL_PAD = 3;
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
const TV_MENU_IDS = /^(ctl:|play-again|back-to-games|summary-play-again|dismiss|album-)/;
/** The sticker album's buttons on the TV (the arrow keys move between them while it is open). */
const ALBUM_IDS = /^album-/;
/** A new sticker on the completion settles up into place this far, over STICKER_SETTLE_MS (none under reduced motion). */
const STICKER_SETTLE_PX = 4;
const STICKER_SETTLE_MS = 400;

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
      'cursor:pointer;pointer-events:auto;border-radius:0;';
    element.addEventListener('focus', () => {
      // The design system's focus ring: 4 px periwinkle (yellow in high contrast), 2 px outside,
      // backed by a 2-px ink halo so it reads on any art behind it. Gold stays the scanner
      // highlight, so the two never mix.
      const { ring, halo } = this.focusColours();
      element.style.outline = `4px solid ${ring}`;
      element.style.outlineOffset = '2px';
      element.style.boxShadow = `0 0 0 2px ${halo}`;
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
  /** The game's instructions while it runs (lively or quiet), or null. */
  private tutorial: TutorialView | null = null;
  /** What the read-aloud key on the instructions shows. */
  private readAloud: ReadAloudState = 'noVoice';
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

  // The sticker album: the stickers on this device, whether it is open on the TV and its page.
  private album: StickerAlbum = [];
  private albumOpen = false;
  private albumPageIndex = 0;
  /** The new sticker on the completion and when it appeared (it settles up into place). */
  private newSticker: { readonly image: Phaser.GameObjects.Image; readonly baseY: number } | null = null;
  private newStickerShownAt: { readonly id: AnimalId; readonly atMs: number } | null = null;

  private dom: DomButtons | null = null;
  /** The face preview (a camera picture, a meter and a status) while a game runs with the face. */
  private facePreview: FacePreview | null = null;
  /** The face feed set before the scene was created (applied in `create`). */
  private pendingFaceFeed: FacePreviewFeed | null = null;
  /** The last face preview plan, for its layout and its texts. */
  private facePlanCache: { readonly layout: Layout; readonly key: string; readonly plan: FacePreviewPlan | null } | null = null;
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
    // The sticker album lives on the games list: going into a game closes it.
    if (next.screen !== 'home') this.albumOpen = false;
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

  /** The game's instructions while it runs, or null when no game runs. */
  setTutorial(view: TutorialView | null): void {
    this.tutorial = view;
    this.redraw();
  }

  /** What the read-aloud key shows: ready, reading now, or unavailable (no voice, the sound off). */
  setReadAloud(state: ReadAloudState): void {
    if (state === this.readAloud) return;
    this.readAloud = state;
    if (this.tutorial !== null) this.redraw();
  }

  setCompletion(view: CompletionView | null): void {
    this.completion = view;
    if (view === null) this.newStickerShownAt = null;
    this.redraw();
  }

  /** The stickers in the album on this device (after a finished game, or when it is cleared). */
  setAlbum(album: StickerAlbum): void {
    this.album = album;
    this.redraw();
  }

  /** The sticker album key: opens the album on the TV over the games list, or closes it. */
  private toggleAlbum(): void {
    if (this.shell.screen !== 'home' || this.panelOpen) return;
    this.albumOpen = !this.albumOpen;
    this.albumPageIndex = 0;
    // Keyboard users land on Close; a click leaves the focus where it was.
    this.wantFocus = this.albumOpen && this.dom?.lastByKeyboard === true ? 'album-close' : null;
    this.pendingFocus = !this.albumOpen && this.dom?.lastByKeyboard === true ? 'album' : null;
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

  /** The face source's status and camera video (null: the face is not the way to play now). */
  setFaceView(feed: FacePreviewFeed | null): void {
    this.pendingFaceFeed = feed;
    if (this.facePreview === null) return;
    this.facePreview.setFeed(feed);
    this.redraw();
  }

  /** One reading of the face model: the preview's picture, meter and status follow it (no full redraw). */
  pushFaceReading(reading: FaceReading): void {
    this.facePreview?.push(reading, performance.now());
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

    this.facePreview = new FacePreview({
      scene: this,
      highContrast: () => this.settings.highContrast,
      colour: (token) => this.colour(token),
      tr: (key) => this.tr(key),
      stampText: (layer, block, x, y, token) => this.stampText(layer, block, x, y, token),
      onStatusChange: () => this.redraw(),
    });
    this.facePreview.setFeed(this.pendingFaceFeed);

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
    this.facePreview?.destroy();
    this.facePreview = null;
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
    // A new sticker on the completion settles up into its place once (still under reduced motion).
    const sticker = this.newSticker;
    if (sticker !== null && this.newStickerShownAt !== null) {
      const t = Math.min(1, Math.max(0, (this.idleMs - this.newStickerShownAt.atMs) / STICKER_SETTLE_MS));
      const rise = this.settings.reducedMotion ? 0 : Math.round(STICKER_SETTLE_PX * (1 - t) * (1 - t));
      if (sticker.image.y !== sticker.baseY + rise) sticker.image.setY(sticker.baseY + rise);
    }
    // The lively instruction icon: a calm loop of the same colours (frame 0 under reduced motion).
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
    const frames = controlIconFrames(name, hc);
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
    if (this.albumOpen && this.shell.screen === 'home') {
      this.handleAlbumKey(event);
      return;
    }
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

  /** While the album is open: Escape closes it, the arrow keys move between its buttons. */
  private handleAlbumKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.toggleAlbum();
      return;
    }
    const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (direction === 0) return;
    const ids = this.specs.map((spec) => spec.id).filter((id) => ALBUM_IDS.test(id));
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

  /** The font scale of a type role on this layout: the base scale F (>= 16 CSS px) plus the role's step. */
  private scaleOf(role: TypeRole): number {
    return Math.max(1, this.lay.glyphScale) + TYPE_SCALE[role].step;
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
    const art = paintLogo(rasterizeText(CONSOLE_BRAND, 'gold', BRAND_CUT).rows, scale, hc);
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

  /** Sets `text` in a type role at a font scale (wrapped to `maxW`, aligned inside it). Pure layout, nothing drawn. */
  private setType(
    text: string,
    role: TypeRole,
    scale: number,
    maxW?: number,
    align: TextAlign = 'left',
    maxLines?: number,
    balance = false,
  ): TextBlock {
    return setText(text, { role, scale, maxW, align, maxLines, balance });
  }

  /**
   * Stamps a set text block with its top-left at (x, y) in `token`. An optional
   * hard shadow (one font px down and right, never in high contrast) lifts a title
   * off a picture. Every piece of console text goes through here.
   */
  private stampText(
    layer: Phaser.GameObjects.Container,
    block: TextBlock,
    x: number,
    y: number,
    token: PaletteToken,
    shadow?: PaletteToken,
  ): void {
    const hc = this.settings.highContrast;
    for (const line of block.lines) {
      if (shadow !== undefined && !hc) {
        this.stamp(layer, textTexture(this, line.text, shadow, block.scale, hc, block.cut), x + line.x + block.scale, y + line.y + block.scale);
      }
      this.stamp(layer, textTexture(this, line.text, token, block.scale, hc, block.cut), x + line.x, y + line.y);
    }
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
    this.newSticker = null;
    this.layerScreen.removeAll(true);
    this.layerShelf.removeAll(true);
    this.layerBase.removeAll(true);
    this.layerModal.removeAll(true);
    this.specs = [];

    this.drawScreen();
    this.drawShelf();
    this.drawTheatreInstructions();
    this.drawFacePreview();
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

  /** Whatever the TV shows when the game is not on it. While the game runs nothing covers it. */
  private drawScreen(): void {
    const tv = this.lay.regions.tvScreen;
    if (this.isTvHole()) return;
    if (this.shell.screen === 'home') {
      if (this.albumOpen) this.drawAlbum(tv);
      else this.drawGamesMenu(tv);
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
   * hills (moon or sun, by the look), the small console logo, "Choose a game" (title),
   * and a big labelled cartridge per game: the cartridge picture and the game's name
   * (heading, bold, at the base scale; regular where a bold word would not fit its
   * tile), each a DOM-mirrored button. Nothing moves on its own: the highlighted cell
   * (keyboard or scanning) gets the gold frame.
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

    this.tvTitle(layer, this.tr(entries.length === 0 ? 'shelf.empty' : 'home.title'), plan.title, 1, plan.titleScale);

    // The names first: one role for every tile (bold where every name fits two lines), and the
    // tallest name sets the room every cartridge gets, so all are one size.
    const nameW = (plan.cells[0]?.w ?? 0) - 2 * MENU_CELL_PAD;
    const setNames = (role: TypeRole): Array<TextBlock | null> =>
      entries.map((entry, index) =>
        plan.cells[index] === undefined ? null : this.setType(this.localizedTitle(entry), role, plan.nameScale, nameW, 'center', undefined, true),
      );
    let names = setNames('heading');
    if (names.some((name) => name !== null && name.lines.length > 2)) names = setNames('caption');
    const nameH = Math.max(0, ...names.map((name) => name?.h ?? 0));
    const cellH = plan.cells[0]?.h ?? 0;
    const cellW = plan.cells[0]?.w ?? 0;
    const roomH = cellH - 2 * MENU_CELL_PAD - nameH - SPACE.xxs;
    const roomW = cellW - 2 * MENU_CELL_PAD;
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

  // ----- the sticker album ------------------------------------------------------

  /** Texture of an animal's sticker or its silhouette at a whole scale, in the current mode (generated once). */
  private stickerKey(id: AnimalId, kind: 'sticker' | 'shadow', scale: number): string {
    const hc = this.settings.highContrast;
    const key = `sticker:${kind}:${id}:${scale}${hc ? ':hc' : ''}`;
    if (!this.textures.exists(key)) {
      const base = kind === 'sticker' ? stickerSprite(id, hc) : animalSilhouetteSprite(id, hc);
      const { data, palette } = gameTextureData(scaleSprite(base, scale), hc);
      this.textures.generate(key, { data: [...data], palette: palette as unknown as Phaser.Types.Create.Palette, pixelWidth: 1 });
    }
    return key;
  }

  /**
   * The sticker album on the TV, over the games list (`planAlbum`): the title, a paper page
   * with a place for each animal of the page (its sticker and its name; the animal's
   * silhouette and "?" while it is missing), and a row of buttons: the previous page, the
   * page number, the next page (round and round) and Close. Clicks only: nothing turns or
   * moves by itself. High contrast: a black page with a white frame and white names.
   */
  private drawAlbum(tv: Rect): void {
    const hc = this.settings.highContrast;
    const layer = this.layerScreen;
    this.drawScreenGlow(tv);
    const names = ANIMAL_IDS.map((id) => this.tr(animalNameKey(id)));
    const plan = planAlbum(tv, this.lay.cssPerArt, names, this.tr('album.close'));
    const pages = albumPageCount(plan.perPage);
    const page = ((this.albumPageIndex % pages) + pages) % pages;
    this.albumPageIndex = page;
    this.tvTitle(layer, this.tr('album.title'), plan.title, 1, plan.titleScale);
    this.drawPlaquePaper(this.gfx(layer), plan.page, false);
    const px = STICKER_SIZE * plan.stickerScale;
    albumPage(this.album, page, plan.perPage).forEach((slot, i) => {
      const cell = plan.cells[i];
      if (cell === undefined) return;
      const x = cell.x + Math.floor((cell.w - px) / 2);
      // The silhouette is the bare animal: it sits where the sticker's animal would be.
      const inset = slot.collected ? 0 : (STICKER_SIZE - 16) / 2 * plan.stickerScale;
      this.stamp(layer, this.stickerKey(slot.id, slot.collected ? 'sticker' : 'shadow', plan.stickerScale), x + inset, cell.y + inset);
      const name = this.setType(slot.collected ? this.tr(animalNameKey(slot.id)) : '?', plan.nameRole, plan.nameScale, cell.w, 'center');
      const token: PaletteToken = hc ? 'cream' : slot.collected ? 'ink' : 'plum';
      this.stampText(layer, name, cell.x, cell.y + px + 2, token);
    });

    const day = this.theme === 'day' && !hc;
    if (pages > 1) {
      this.albumButton(layer, plan.previous, '', -1);
      this.albumButton(layer, plan.next, '', 1);
      const label = this.setType(this.tr('album.page', { page: page + 1, pages }), 'heading', this.glyph, plan.pageLabel.w, 'center');
      this.stampText(layer, label, plan.pageLabel.x, centreBlockY(label, plan.pageLabel.y, plan.pageLabel.h), day ? 'ink' : 'cream');
    }
    this.albumButton(layer, plan.close, this.tr('album.close'));
    if (this.panelOpen) return;
    const turn = (step: number): void => {
      this.albumPageIndex = (page + step + pages) % pages;
      this.redraw();
    };
    if (pages > 1) {
      this.addSpec('album-previous', plan.previous, this.tr('a11y.album.previous'), () => turn(-1));
      this.addSpec('album-next', plan.next, this.tr('a11y.album.next'), () => turn(1));
    }
    this.addSpec('album-close', plan.close, this.tr('a11y.album.close'), () => this.toggleAlbum());
  }

  /**
   * A small TV pixel button of the album (the primary button's look: an `ink` outline, a
   * `pumpkin` face with a `gold` lit edge and an `ember` lip) with its caption centred: a
   * chunky pixel arrow (`arrow` -1 back, 1 on), or a word in the title role where one line
   * fits, else the heading. High contrast: a white frame on black, white caption.
   */
  private albumButton(layer: Phaser.GameObjects.Container, r: Rect, label: string, arrow: -1 | 0 | 1 = 0): void {
    const hc = this.settings.highContrast;
    const g = this.gfx(layer);
    g.fillStyle(this.colour('ink'), 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    const lip = hc ? 0 : 2;
    if (hc) {
      this.frameRect(g, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, this.colour('cream'));
      this.frameRect(g, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 }, this.colour('cream'));
    } else {
      g.fillStyle(this.colour('ember'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      g.fillStyle(this.colour('pumpkin'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2 - lip);
      g.fillStyle(this.colour('gold'), 1);
      g.fillRect(r.x + 1, r.y + 1, r.w - 2, 1);
      g.fillRect(r.x + 1, r.y + 1, 1, r.h - 2 - lip);
    }
    const faceH = r.h - 2 - lip;
    if (arrow !== 0) {
      // A solid triangle as tall as half the face, with a short stem: one whole shape, never a glyph.
      const half = Math.max(3, Math.floor(faceH / 4));
      const cx = r.x + Math.floor(r.w / 2);
      const cy = r.y + 1 + Math.floor(faceH / 2);
      g.fillStyle(hc ? this.colour('cream') : this.colour('ink'), 1);
      // The head: its tip outermost, its base `half` px back; then the stem behind the base.
      const tipX = cx + arrow * Math.floor(half / 2);
      for (let i = 0; i <= half; i++) g.fillRect(tipX - arrow * i, cy - i, 1, 2 * i + 1);
      const stemW = half;
      const stemH = 2 * Math.max(1, Math.floor(half / 2)) + 1;
      const baseX = tipX - arrow * half;
      g.fillRect(arrow === 1 ? baseX - stemW : baseX + 1, cy - Math.floor(stemH / 2), stemW, stemH);
      return;
    }
    const roomW = r.w - 2 * SPACE.xs;
    const big = this.setType(label, 'title', this.tvTitle2, roomW, 'center');
    const caption =
      big.lines.length === 1 && big.lines[0]!.w <= roomW && big.h <= faceH - 2 ? big : this.setType(label, 'heading', this.glyph, roomW, 'center', 1);
    this.stampText(layer, caption, r.x + SPACE.xs, centreBlockY(caption, r.y + 1, faceH), hc ? 'cream' : 'ink');
  }

  /**
   * A title on the TV picture (the title role) at `scale`, or the base scale where it would
   * need more than `maxLines` lines, centred in `box`: gold with an ember shadow at night,
   * ink with a cream emboss by day (both readable), yellow in high contrast.
   */
  private tvTitle(layer: Phaser.GameObjects.Container, text: string, box: Rect, maxLines: number, scale: number): void {
    let block = this.setType(text, 'title', scale, box.w, 'center', undefined, true);
    if (block.lines.length > maxLines || block.h > box.h) {
      block = this.setType(text, 'title', this.scaleOf('heading'), box.w, 'center', maxLines, true);
    }
    const day = this.theme === 'day' && !this.settings.highContrast;
    this.stampText(layer, block, box.x, centreBlockY(block, box.y, box.h), day ? 'ink' : 'gold', day ? 'cream' : 'ember');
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
    name: TextBlock,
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
    const pad = MENU_CELL_PAD;
    const bandTop = cell.y + cell.h - pad - nameBandH;
    const nameY = bandTop + Math.floor((nameBandH - name.h) / 2);
    const room: Rect = { x: cell.x + pad, y: cell.y + pad, w: cell.w - 2 * pad, h: bandTop - SPACE.xxs - (cell.y + pad) };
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
    this.stampText(layer, name, cell.x + pad, nameY, 'cream');
  }

  /**
   * "How do you want to play?": the question at the top and one big button per way to
   * play, each with its icon on a dark plate, its name (display) and a short hint
   * (body). The marked button (the scanning highlight, or the way played last) has
   * the gold face. With scanning off Enter or Space on the focused button chooses it.
   */
  private drawControlChoice(tv: Rect, choice: ControlChoiceView): void {
    const layer = this.layerScreen;
    this.drawScreenGlow(tv);
    const plan = planControlChoice(tv, choice.options.length, this.lay.cssPerArt, this.tr('choose.title'));
    this.tvTitle(layer, this.tr('choose.title'), plan.title, 2, plan.titleScale);
    const stack = this.planControlStack(choice.options, plan.buttons[0], plan.hintScale);
    choice.options.forEach((source, i) => {
      const r = plan.buttons[i];
      if (r === undefined) return;
      const marked = choice.selected !== null ? choice.selected === i : i === choice.preselected;
      this.drawControlButton(layer, r, source, marked, stack);
      if (this.panelOpen) return;
      this.addSpec(`ctl:${source}`, r, this.tr(this.choiceKey('a11y.choose', source)), () => this.props.onChooseControl?.(source), {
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

  /**
   * One layout for every ways-to-play button, so they read as a set: the tallest hint
   * kept where it can be, the largest icon scale (3x, then 2x, then 1x) and, for that
   * icon, the largest name role (display, title, heading) on one line for every name;
   * one stack, so the plates, the names and the hints line up across the buttons.
   */
  private planControlStack(options: readonly SignalSource[], button: Rect | undefined, hintScale: number): ControlStack {
    const faceW = (button?.w ?? 0) - 4;
    const faceH = (button?.h ?? 0) - 7;
    const inner = faceW - 2 * SPACE.s;
    const oneLine = (role: TypeRole): boolean =>
      options.every((source) => this.setType(this.tr(`choose.${source}`), role, this.scaleOf(role), inner).lines.length === 1);
    const roles = (['display', 'title', 'heading'] as const).filter(oneLine);
    const hintH = Math.max(
      0,
      ...options.map((source) => this.setType(this.tr(this.choiceKey('choose', source, 'hint')), 'body', hintScale, inner, 'center', 3, true).h),
    );
    const sizes = options.map((source) => controlIconSize(controlIconFor(source, this.settings.faceGesture)));
    const iconW = Math.max(1, ...sizes.map((size) => size.w));
    const iconH = Math.max(1, ...sizes.map((size) => size.h));
    const height = (role: TypeRole, scale: number, withHint: boolean): number =>
      iconH * scale + SPACE.s + SPACE.s + CELL_H * this.scaleOf(role) + (withHint ? SPACE.xs + hintH : 0);
    const fits = (role: TypeRole, scale: number, withHint: boolean, room: number): boolean =>
      iconW * scale + SPACE.s <= inner && height(role, scale, withHint) <= room;
    const make = (labelRole: TypeRole, iconScale: number, withHint: boolean): ControlStack => ({
      labelRole,
      hintScale,
      iconScale,
      plateH: iconH * iconScale + SPACE.s,
      withHint,
      height: height(labelRole, iconScale, withHint),
    });
    // Keep the hint and an icon of at least 2x, giving up the name's size first; then any icon; then the hint.
    const order: ReadonlyArray<readonly [number, boolean]> = [[3, true], [2, true], [1, true], [3, false], [2, false], [1, false]];
    for (const [iconScale, withHint] of order) {
      for (const role of roles) {
        if (fits(role, iconScale, withHint, faceH - (withHint ? SPACE.s : SPACE.xs))) return make(role, iconScale, withHint);
      }
    }
    return make(roles[roles.length - 1] ?? 'heading', 1, false);
  }

  /** One way to play as a big button: the icon on a dark plate, the name and the hint, laid out by `stack`. */
  private drawControlButton(layer: Phaser.GameObjects.Container, r: Rect, source: SignalSource, marked: boolean, stack: ControlStack): void {
    const g = this.gfx(layer);
    const face = this.bigButtonFace(g, r, marked);
    const ink: PaletteToken = this.settings.highContrast && !marked ? 'cream' : 'ink';
    const iconName = controlIconFor(source, this.settings.faceGesture);
    const icon = controlIconSize(iconName);
    const inner = face.w - 2 * SPACE.s;
    const label = this.setType(this.tr(`choose.${source}`), stack.labelRole, this.scaleOf(stack.labelRole), inner, 'center', 1);
    const hint = this.setType(this.tr(this.choiceKey('choose', source, 'hint')), 'body', stack.hintScale, inner, 'center', 3, true);
    let y = face.y + Math.max(SPACE.xxs, Math.floor((face.h - stack.height) / 2));
    // Every plate is as tall as the tallest icon's, so every name sits on one line across the buttons.
    const plateW = icon.w * stack.iconScale + SPACE.s;
    const plateRect: Rect = { x: face.x + Math.floor((face.w - plateW) / 2), y, w: plateW, h: stack.plateH };
    this.iconPlate(g, plateRect);
    this.stamp(
      layer,
      this.iconKey(iconName, 0),
      plateRect.x + SPACE.xs,
      plateRect.y + Math.floor((stack.plateH - icon.h * stack.iconScale) / 2),
      stack.iconScale,
    );
    y += stack.plateH + SPACE.s;
    this.stampText(layer, label, face.x + SPACE.s, y, ink);
    y += label.h + SPACE.xs;
    if (stack.withHint) this.stampText(layer, hint, face.x + SPACE.s, y, ink);
  }

  /**
   * The I18n key of a way to play's text: `<prefix>.<source>[.<suffix>]`; the face with the eyes
   * gesture has its own (`choose.face.eyes.hint`, `a11y.choose.face.eyes`).
   */
  private choiceKey(prefix: string, source: SignalSource, suffix?: string): string {
    const eyes = source === 'face' && this.settings.faceGesture === 'eyes' ? '.eyes' : '';
    return `${prefix}.${source}${eyes}${suffix === undefined ? '' : `.${suffix}`}`;
  }

  // ----- the face preview (never on the TV picture) ---------------------------

  /**
   * Where the face preview goes now, or null (no face game running, or no room). The plaque
   * left beside it must still hold its sentence (and the status lines, where the preview has
   * none of its own) with its read-aloud key. Kept until the layout, the language or the
   * gesture changes.
   */
  private facePlan(): FacePreviewPlan | null {
    const tutorial = this.tutorial;
    if (this.facePreview === null || !this.facePreview.active || !this.isTvHole() || tutorial === null) return null;
    const lang = this.settings.language;
    const gesture = this.settings.faceGesture;
    const key = `${tutorial.cartridgeId}|${lang}|${gesture ?? ''}`;
    const cached = this.facePlanCache;
    if (cached !== null && cached.layout === this.lay && cached.key === key) return cached.plan;
    const entry = this.entryById(tutorial.cartridgeId);
    const sentence = tutorialText(entry?.manifest, 'face', lang, gesture);
    const statuses = FACE_STATUS_KEYS.map((k) => this.tr(k));
    const icon = controlIconSize(controlIconFor('face', gesture));
    const style = instructionStyle(this.lay);
    const cssPerArt = this.lay.cssPerArt;
    const fits = (region: Rect, withStatus: boolean): boolean =>
      [sentence, ...(withStatus ? statuses : [])].every((text) => {
        const plan = planInstruction(region, text, cssPerArt, icon, { style });
        return plan.fits && plan.readKey !== null;
      });
    const plan = planFacePreview(this.lay, statuses, fits);
    this.facePlanCache = { layout: this.lay, key, plan };
    return plan;
  }

  /**
   * The status the instruction plaque says instead of its sentence, where the face preview has
   * no status line of its own (the compact hints): until a face is found; null once it is.
   */
  private faceStatusSentence(): string | null {
    const plan = this.facePlan();
    if (plan === null || plan.text !== null || this.facePreview === null) return null;
    const key = this.facePreview.statusKey(performance.now());
    return key === 'face.status.found' ? null : this.tr(key);
  }

  /** The instruction plaque's region: the layout's, less the face preview's share while it shows. */
  private instructionRegion(): Rect {
    return this.facePlan()?.instructions ?? this.lay.regions.instructions;
  }

  private drawFacePreview(): void {
    const plan = this.facePlan();
    if (plan !== null) this.facePreview?.draw(this.layerShelf, plan, performance.now());
  }

  /** The dark plate under a ways-to-play icon: indigoDeep with an ink outline (black and white in high contrast). */
  private iconPlate(g: Phaser.GameObjects.Graphics, r: Rect): void {
    const hc = this.settings.highContrast;
    this.roundRect(g, r, hc ? 0xffffff : this.colour('ink'), 2);
    g.fillStyle(hc ? 0x000000 : this.colour('indigoDeep'), 1);
    g.fillRect(r.x + 2, r.y + 1, r.w - 4, r.h - 2);
    g.fillRect(r.x + 1, r.y + 2, r.w - 2, r.h - 4);
  }

  // ----- the game's instructions (never on the TV picture) -------------------

  /**
   * The paper of the instruction plaque: cream with one ink outline, a lavender inner rule,
   * gold corner pins and a hard 2-px ink drop shadow while it is lively; lavender paper with a
   * lilac rule and no pins once it is quiet. High contrast: black with a 2-px white border
   * (1 px once quiet).
   */
  private drawPlaquePaper(g: Phaser.GameObjects.Graphics, r: Rect, quiet: boolean): void {
    if (r.w < 8 || r.h < 8) return;
    if (this.settings.highContrast) {
      g.fillStyle(0xffffff, 1);
      g.fillRect(r.x, r.y, r.w, r.h);
      const border = quiet ? 1 : 2;
      g.fillStyle(0x000000, 1);
      g.fillRect(r.x + border, r.y + border, r.w - 2 * border, r.h - 2 * border);
      return;
    }
    g.fillStyle(this.colour('ink'), 1);
    g.fillRect(r.x + 2, r.y + 2, r.w, r.h);
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle(this.colour(quiet ? 'lavender' : 'cream'), 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    this.frameRect(g, { x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 6 }, this.colour(quiet ? 'lilac' : 'lavender'));
    if (quiet) return;
    g.fillStyle(this.colour('gold'), 1);
    for (const [x, y] of [[r.x + 3, r.y + 3], [r.x + r.w - 4, r.y + 3], [r.x + 3, r.y + r.h - 4], [r.x + r.w - 4, r.y + r.h - 4]] as const) {
      g.fillRect(x, y, 1, 1);
    }
  }

  /**
   * The game's instructions in `region` (under or beside the TV, or the caption plaque): the
   * icon of the way to play on its dark plate, the game's sentence for it and the read-aloud
   * key, set by `planInstruction` (compact on the big screen's strip and on a phone: body text
   * and a 1x icon; else the largest bold role that fits, >= 20 CSS px). Lively at the start:
   * cream paper and a calm animated icon (its frames keep their colours; frame 0 under reduced
   * motion). Then quiet: the same sentence on lavender paper with a still icon.
   */
  private drawInstructionPlaque(layer: Phaser.GameObjects.Container, region: Rect, tutorial: TutorialView): void {
    const entry = this.entryById(tutorial.cartridgeId);
    // With the face in the compact hints, "Move into the camera view" until a face is found.
    const status = tutorial.source === 'face' ? this.faceStatusSentence() : null;
    const sentence = status ?? tutorialText(entry?.manifest, tutorial.source, this.settings.language, this.settings.faceGesture);
    const iconName = controlIconFor(tutorial.source, this.settings.faceGesture);
    const plan = planInstruction(region, sentence, this.lay.cssPerArt, controlIconSize(iconName), { style: instructionStyle(this.lay) });
    const quiet = !tutorial.lively;
    const g = this.gfx(layer);
    this.drawPlaquePaper(g, plan.plaque, quiet);
    if (plan.plate !== null) {
      this.iconPlate(g, plan.plate);
      const frame = quiet ? 0 : frameAt(CONTROL_ICONS[iconName].anim, this.idleMs, this.settings.reducedMotion);
      const image = this.stamp(layer, this.iconKey(iconName, frame), plan.iconX, plan.iconY, plan.iconScale);
      if (!quiet) this.hintIcon = { image, name: iconName, frame, scale: plan.iconScale };
    }
    if (plan.readKey !== null) {
      this.drawReadKey(g, plan.readKey);
      const onRead = this.props.onReadAloud;
      if (!this.panelOpen && onRead !== undefined) {
        this.addSpec('read', plan.readKey, this.tr(READ_ALOUD_LABEL[this.readAloud]), () => onRead());
      }
    }
    this.stampInstructionText(layer, plan);
  }

  /**
   * The read-aloud key: a lavender key cap with a speaker and two sound waves, gold while the
   * app reads (a click stops it); where reading aloud is not available (no voice for the
   * language, the sound off) the speaker is crossed out in plum and a click says why. High
   * contrast: white on black, black on yellow while reading.
   */
  private drawReadKey(g: Phaser.GameObjects.Graphics, r: Rect): void {
    if (r.w <= 6 || r.h <= 8) return;
    const hc = this.settings.highContrast;
    const on = this.readAloud === 'speaking';
    const available = on || this.readAloud === 'ready';
    const faceH = this.keyCap(
      g,
      r,
      hc ? (on ? 0xffff00 : 0x000000) : this.colour(on ? 'gold' : 'lavender'),
      hc ? 0xffffff : this.colour('cream'),
      hc ? 0xffffff : this.colour(on ? 'pumpkin' : 'lilac'),
    );
    const glyph = available ? SPEAKER_GLYPH : SPEAKER_OFF_GLYPH;
    const scale = glyphScale(glyph, r.w - 2, faceH);
    const size = glyphSize(glyph);
    const x0 = r.x + Math.floor((r.w - size.w * scale) / 2);
    const y0 = r.y + 1 + Math.floor((faceH - size.h * scale) / 2);
    g.fillStyle(hc ? (on ? 0x000000 : 0xffffff) : this.colour(available ? 'ink' : 'plum'), 1);
    glyph.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === '#') g.fillRect(x0 + x * scale, y0 + y * scale, scale, scale);
    });
  }

  /** A name plaque in the instruction region (the big screen before and after the game): the game's name and its goal. */
  private drawNamePlaque(layer: Phaser.GameObjects.Container, region: Rect, entry: ShelfEntry): void {
    const hc = this.settings.highContrast;
    const plan = planNamePlaque(region, this.localizedTitle(entry), this.localizedGoal(entry), this.lay.cssPerArt);
    this.drawPlaquePaper(this.gfx(layer), plan.plaque, false);
    this.stampText(layer, plan.name, plan.nameX, plan.nameY, hc ? 'cream' : 'ink');
    if (plan.goal !== null) this.stampText(layer, plan.goal, plan.goalX, plan.goalY, hc ? 'cream' : 'plum');
  }

  private stampInstructionText(layer: Phaser.GameObjects.Container, plan: InstructionPlan): void {
    this.stampText(layer, plan.text, plan.textX, plan.textY, this.settings.highContrast ? 'cream' : 'ink');
  }

  /**
   * The big screen's instruction region (a strip under the TV or a column beside it): the
   * instructions while the game runs, the game's name before it starts and once it is complete.
   */
  private drawTheatreInstructions(): void {
    if (!this.lay.theatre) return;
    const region = this.lay.regions.instructions;
    if (region.w < 16 || region.h < 16) return;
    const layer = this.layerShelf;
    if (this.isTvHole() && this.tutorial !== null) {
      this.drawInstructionPlaque(layer, this.instructionRegion(), this.tutorial);
      return;
    }
    const entry = this.entryById(this.shell.cartridgeId);
    if (entry !== undefined && this.shell.screen !== 'home') this.drawNamePlaque(layer, region, entry);
  }

  private cssHex(token: PaletteToken): string {
    return `#${this.colour(token).toString(16).padStart(6, '0')}`;
  }

  // ----- TV dialogs: insert title, completion, summary ------------------------

  /** The base font scale F of this layout (>= 16 CSS px). */
  private get glyph(): number {
    return Math.max(1, this.lay.glyphScale);
  }

  /** The title scale on the TV (`tvTitleScale`: F + 1, at most 2 unless F is larger). */
  private get tvTitle2(): number {
    return tvTitleScale(this.lay.cssPerArt);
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
   * an ink caption (heading), and the ghost pointer on the selected one. High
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
    const ps = Math.max(1, Math.min(this.glyph, Math.floor((faceH - 2) / 10)));
    const capLeft = pointerX + 10 * ps + 2 * POINTER_BOB_PX + SPACE.xs;
    const capW = r.x + r.w - 6 - capLeft;
    // The caption (heading, bold): one step larger where one line of it fits the face, else the base scale (up to two
    // lines). Decided on the normal face (2-px lip), so high contrast never sets a larger caption than the normal look.
    const normalFaceH = r.h - 4;
    const big = this.setType(label, 'heading', this.tvTitle2, capW);
    const caption =
      big.lines.length === 1 && big.h <= normalFaceH - 2 ? big : this.setType(label, 'heading', this.glyph, capW, 'left', 2);
    const widest = Math.max(0, ...caption.lines.map((line) => line.w));
    // Centred on the whole button where the pointer column stays clear, else right of it.
    const x = Math.max(capLeft, r.x + Math.floor((r.w - widest) / 2));
    this.stampText(layer, { ...caption, lines: caption.lines.map((line) => ({ ...line, x: Math.floor((widest - line.w) / 2) })) }, x, centreBlockY(caption, r.y + 1, faceH), token);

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
   * Insert: the game's title on the lit TV and the ghost. Night: gold title text with an
   * ember shadow; day: ink with a cream emboss on the pale sky (both readable).
   */
  private drawInsertPicture(tv: Rect): void {
    const layer = this.layerScreen;
    this.drawScreenGlow(tv);
    const entry = this.entryById(this.shell.cartridgeId);
    const text = this.tr('insert.title', { title: entry === undefined ? '' : this.localizedTitle(entry) });
    const box = this.lay.dialog;
    let block = this.setType(text, 'title', this.tvTitle2, box.w, 'center', undefined, true);
    if (block.lines.length > 3) block = this.setType(text, 'title', this.glyph, box.w, 'center', this.lay.textLineBudget.dialog, true);
    const ghostScale = block.h + 2 * HD_GHOST_PX + SPACE.l <= tv.h - SPACE.xl ? 2 : 1;
    const ghostH = HD_GHOST_PX * ghostScale;
    const blockH = ghostH + SPACE.m + block.h;
    const top = tv.y + Math.max(SPACE.s, Math.floor((tv.h - blockH) / 2));
    this.tvGhost(layer, tv.x + Math.floor((tv.w - ghostH) / 2), top, ghostScale);
    const day = this.theme === 'day' && !this.settings.highContrast;
    this.stampText(layer, block, box.x, top + ghostH + SPACE.m, day ? 'ink' : 'gold', day ? 'cream' : 'ember');
  }

  /**
   * Completion: the friendly message in a dialog box (title role, within 4 lines; the
   * base scale where the larger one does not fit), the "Play again" and "Back to the
   * games" pixel buttons (the scanning choice marked, none without scanning), and the
   * session values in a strip below.
   */
  private drawCompletion(tv: Rect, view: CompletionView): void {
    const layer = this.layerScreen;
    const d = this.lay.dialog;
    const lines = buildSummaryLines(view.summary, view.targetReached, this.settings.language);
    this.drawScreenGlow(tv);
    this.dialogFrame(layer, inflate(d, DIALOG_INSET));

    if (view.sticker !== undefined && view.sticker !== null) {
      this.drawNewSticker(layer, d, view.sticker);
    } else {
      const budget = this.lay.textLineBudget.dialog;
      let message = this.setType(lines.message, 'title', this.tvTitle2, d.w, 'center', undefined, true);
      if (message.lines.length > budget || message.h > d.h) {
        message = this.setType(lines.message, 'title', this.glyph, d.w, 'center', budget, true);
      }
      // The ghost joins in when the box has room for it above the message.
      const ghostScale = Math.min(2, Math.floor((d.h - message.h - SPACE.s) / HD_GHOST_PX));
      const ghostH = ghostScale >= 1 ? HD_GHOST_PX * ghostScale : 0;
      const between = ghostH > 0 ? Math.min(SPACE.m, Math.floor((d.h - message.h - ghostH) / 3)) : 0;
      const blockH = ghostH + between + message.h;
      const top = d.y + Math.floor((d.h - blockH) / 2);
      if (ghostH > 0) this.tvGhost(layer, d.x + Math.floor((d.w - ghostH) / 2), top, ghostScale);
      this.stampText(layer, message, d.x, top + ghostH + between, 'cream');
    }

    const [again, back] = this.lay.choiceButtons;
    this.pixelButton(layer, again, this.tr('button.playAgain'), view.choiceIndex === 0);
    this.pixelButton(layer, back, this.tr('button.backToGames'), view.choiceIndex === 1);
    this.drawValueStrip(layer, this.lay.summaryButton, view.summary, lines);

    if (this.panelOpen) return;
    this.addSpec('play-again', again, this.tr('a11y.playAgain'), () => this.props.onPlayAgain());
    this.addSpec('back-to-games', back, this.tr('a11y.backToGames'), () => this.props.onBackToGames?.());
  }

  /**
   * The calm happy moment of a new sticker in the completion's box: the ghost beside the new
   * sticker (3x where the box has room, else 2x), "New sticker!" (title, cream) and the animal's name
   * (heading, gold) under them; where the box is short (a phone) the words stand beside the
   * sticker. Two little steady sparkles at the sticker's top corners; the sticker settles up
   * 4 art px into place once (`STICKER_SETTLE_MS`; still under reduced motion). Nothing flashes.
   */
  private drawNewSticker(layer: Phaser.GameObjects.Container, d: Rect, id: AnimalId): void {
    const hc = this.settings.highContrast;
    const title = this.setType(this.tr('album.new'), 'title', this.tvTitle2, d.w, 'center', 2, true);
    const name = this.setType(this.tr(animalNameKey(id)), 'heading', this.glyph, d.w, 'center', 1);
    const words = title.h + SPACE.xxs + name.h;
    const sizeAt = (scale: number): number => STICKER_SIZE * scale;
    const stack = (scale: number, ghost: number): number => Math.max(sizeAt(scale), HD_GHOST_PX * ghost) + SPACE.s + words;
    // Stacked with a big sticker where the box is tall enough; else the words beside a 2x sticker; else small.
    const wordsW = Math.max(...title.lines.map((l) => l.w), ...name.lines.map((l) => l.w));
    // Beside the sticker the words keep a wide gap, so its sparkle never touches them.
    const besideW = (scale: number, ghost: number): number =>
      HD_GHOST_PX * ghost + (ghost > 0 ? SPACE.m : 0) + sizeAt(scale) + SPACE.xl + wordsW;
    const fitsBeside = (scale: number, ghost: number): boolean =>
      Math.max(sizeAt(scale), HD_GHOST_PX * ghost, words) <= d.h && besideW(scale, ghost) <= d.w;
    let place: { scale: number; ghost: number; beside: boolean } | null = null;
    for (const [scale, ghost] of [[3, 2], [2, 2], [2, 1], [2, 0]] as const) {
      if (stack(scale, ghost) <= d.h) {
        place = { scale, ghost, beside: false };
        break;
      }
    }
    for (const [scale, ghost] of [[2, 2], [2, 1], [2, 0]] as const) {
      if (place === null && fitsBeside(scale, ghost)) place = { scale, ghost, beside: true };
    }
    for (const [scale, ghost] of [[1, 1], [1, 0]] as const) {
      if (place === null && stack(scale, ghost) <= d.h) place = { scale, ghost, beside: false };
    }
    if (place === null) place = { scale: 1, ghost: 0, beside: true };
    const px = sizeAt(place.scale);
    const ghostPx = HD_GHOST_PX * place.ghost;
    const ghostGap = place.ghost > 0 ? SPACE.m : 0;
    let stickerX: number;
    let stickerY: number;
    if (!place.beside) {
      const rowW = ghostPx + ghostGap + px;
      const rowH = Math.max(px, ghostPx);
      const top = d.y + Math.floor((d.h - stack(place.scale, place.ghost)) / 2);
      const left = d.x + Math.floor((d.w - rowW) / 2);
      if (ghostPx > 0) this.tvGhost(layer, left, top + rowH - ghostPx, place.ghost);
      stickerX = left + ghostPx + ghostGap;
      stickerY = top + rowH - px;
      const wordsTop = top + rowH + SPACE.s;
      this.stampText(layer, title, d.x, wordsTop, 'cream');
      this.stampText(layer, name, d.x, wordsTop + title.h + SPACE.xxs, hc ? 'cream' : 'gold');
    } else {
      // A short box: the ghost, the sticker, then the words beside them, all on one line.
      const rowW = ghostPx + ghostGap + px + SPACE.xl + wordsW;
      const left = d.x + Math.max(0, Math.floor((d.w - rowW) / 2));
      const mid = d.y + Math.floor(d.h / 2);
      if (ghostPx > 0) this.tvGhost(layer, left, mid - Math.floor(ghostPx / 2), place.ghost);
      stickerX = left + ghostPx + ghostGap;
      stickerY = mid - Math.floor(px / 2);
      const wx = stickerX + px + SPACE.xl;
      const wy = mid - Math.floor(words / 2);
      const t2 = this.setType(this.tr('album.new'), 'title', this.tvTitle2, d.x + d.w - wx, 'left', 2, true);
      const n2 = this.setType(this.tr(animalNameKey(id)), 'heading', this.glyph, d.x + d.w - wx, 'left', 1);
      this.stampText(layer, t2, wx, wy, 'cream');
      this.stampText(layer, n2, wx, wy + t2.h + SPACE.xxs, hc ? 'cream' : 'gold');
    }
    // Two steady sparkles at the sticker's top corners (a plus of gold with a cream heart).
    const g = this.gfx(layer);
    const a = place.scale;
    for (const [cx, cy] of [[stickerX - 4 * a, stickerY + 2 * a], [stickerX + px + 3 * a, stickerY]] as const) {
      g.fillStyle(hc ? 0xffff00 : this.colour('gold'), 1);
      g.fillRect(cx, cy - 2 * a, a, 5 * a);
      g.fillRect(cx - 2 * a, cy, 5 * a, a);
      if (!hc) {
        g.fillStyle(this.colour('cream'), 1);
        g.fillRect(cx, cy, a, a);
      }
    }
    if (this.newStickerShownAt?.id !== id) this.newStickerShownAt = { id, atMs: this.idleMs };
    const t = Math.min(1, Math.max(0, (this.idleMs - this.newStickerShownAt.atMs) / STICKER_SETTLE_MS));
    const rise = this.settings.reducedMotion ? 0 : Math.round(STICKER_SETTLE_PX * (1 - t) * (1 - t));
    const image = this.stamp(layer, this.stickerKey(id, 'sticker', place.scale), stickerX, stickerY + rise);
    this.newSticker = { image, baseY: stickerY };
  }

  /**
   * The session values in one small window: an icon and the value (heading, gold) for
   * repetitions, active time and longest hold, spread evenly. Falls back to the bare
   * repetition count, then to no icons, when the values are too wide.
   */
  private drawValueStrip(layer: Phaser.GameObjects.Container, r: Rect, summary: SessionSummary, lines: SummaryLines): void {
    this.dialogFrame(layer, r);
    const inner = inflate(r, -DIALOG_INSET);
    const icons: readonly SpriteName[] = ['statPress', 'statClock', 'statHold'];
    const count = String(Math.max(0, Math.floor(Number.isFinite(summary.repetitions) ? summary.repetitions : 0)));
    const scale = this.glyph;
    const iconS = Math.max(1, Math.min(this.tvTitle2, Math.floor(inner.h / 10)));
    const iconW = 10 * iconS;
    const set = (values: readonly string[]): TextBlock[] => values.map((value) => this.setType(value, 'heading', scale));
    let texts = set(lines.rows.map((row) => row.value));
    const width = (withIcons: boolean): number =>
      texts.reduce((sum, t) => sum + t.w + (withIcons ? iconW + SPACE.xs : 0), 0);
    let withIcons = true;
    if (width(true) > inner.w - SPACE.s) {
      texts = set([count, ...lines.rows.slice(1).map((row) => row.value)]);
      if (width(true) > inner.w - SPACE.s) withIcons = false;
    }
    const used = width(withIcons);
    const space = Math.max(0, Math.floor((inner.w - used) / (texts.length + 1)));
    const g = this.gfx(layer);
    let x = inner.x + space;
    texts.forEach((label, i) => {
      if (withIcons) {
        const icon = SPRITES[icons[i] ?? 'statPress'];
        this.drawSpriteArt(g, icon.rows, x, inner.y + Math.floor((inner.h - iconW) / 2), iconS);
        x += iconW + SPACE.xs;
      }
      this.stampText(layer, label, x, centreBlockY(label, inner.y, inner.h), 'gold');
      x += label.w + space;
    });
  }

  /**
   * Summary: one tall dialog with the heading (title, gold), a row per value (the label
   * in body cream, the value in heading gold on the right), the friendly message (body),
   * and the two large buttons "Play again" and "Back to the games" (the scanning choice
   * marked, none without scanning). Picks the richest arrangement that fits: the message
   * first, then every value beside its label (its words whole), the heading, rows one
   * scale larger, then the icons. No minus signs, scores or failure words: the values
   * come from buildSummaryLines.
   */
  private drawSummaryPicture(tv: Rect, summary: SessionSummary, targetReached: boolean): void {
    const layer = this.layerScreen;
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
    // The value rows keep SPACE.xs clear of the frame on both sides.
    const rowsBox: Rect = { x: box.x + SPACE.xs, y: box.y, w: box.w - 2 * SPACE.xs, h: box.h };
    const budget = this.lay.textLineBudget.summaryRow;
    const F = this.glyph;
    const gap = SPACE.xs;

    interface RowPlan {
      readonly label: TextBlock;
      readonly value: TextBlock;
      readonly beside: boolean;
      readonly h: number;
    }
    interface Plan {
      readonly title: TextBlock | null;
      readonly icons: boolean;
      /** Font scale of the rows and the message: one step over the base where the dialog has room. */
      readonly scale: number;
      readonly rows: readonly RowPlan[];
      /** The friendly message, left out only where nothing else fits (it is on the completion screen too). */
      readonly message: TextBlock | null;
      readonly h: number;
    }
    const iconWAt = (S: number): number => 10 * S + SPACE.xs;
    // The repetitions value may drop its word ("32 powtórzenia" -> "32") to stay beside its label, as on the value strip.
    const count = String(Math.max(0, Math.floor(Number.isFinite(summary.repetitions) ? summary.repetitions : 0)));
    const planRow = (label: string, valueText: string, icon: boolean, S: number, short?: string): RowPlan => {
      const full = planRowAs(label, valueText, icon, S);
      if (full.beside || short === undefined) return full;
      const bare = planRowAs(label, short, icon, S);
      return bare.beside ? bare : full;
    };
    const planRowAs = (label: string, valueText: string, icon: boolean, S: number): RowPlan => {
      const avail = rowsBox.w - (icon ? iconWAt(S) : 0);
      const value = this.setType(valueText, 'heading', S);
      // Beside the value when the label fits next to it within the budget, its words whole; else the value on a line below.
      const narrow = avail - value.w - SPACE.s;
      const widestWord = Math.max(0, ...label.split(' ').map((word) => measureText(word, TYPE_SCALE.body.cut) * S));
      const near = this.setType(label, 'body', S, narrow, 'left');
      if (widestWord <= narrow && near.lines.length > 0 && near.lines.length <= budget) {
        return { label: near, value, beside: true, h: Math.max(near.h, value.h) };
      }
      const full = this.setType(label, 'body', S, avail, 'left', budget);
      return { label: full, value, beside: false, h: full.h + SPACE.xxs + value.h };
    };
    const plan = (withTitle: boolean, icons: boolean, titleScale: number, S: number, withMessage: boolean): Plan => {
      const title = withTitle ? this.setType(lines.title, 'title', titleScale, box.w, 'center') : null;
      const rows = lines.rows.map((row, i) => planRow(row.label, row.value, icons, S, i === 0 ? count : undefined));
      const rowsH = rows.reduce((sum, row) => sum + row.h, 0) + (rows.length - 1) * gap;
      const titleH = title === null ? 0 : title.h + gap;
      const message = withMessage ? this.setType(lines.message, 'body', S, box.w, 'center', undefined, true) : null;
      const messageH = message === null ? 0 : gap + message.h;
      return { title, icons, scale: S, rows, message, h: titleH + rowsH + messageH + 2 * gap };
    };
    const scales = [...new Set([this.tvTitle2, F])];
    const plans: Plan[] = [];
    for (const S of scales) {
      // The heading is never smaller than the rows under it.
      for (const titleScale of scales.filter((t) => t >= S)) {
        for (const withTitle of [true, false]) {
          for (const icons of [true, false]) {
            for (const withMessage of [true, false]) plans.push(plan(withTitle, icons, titleScale, S, withMessage));
          }
        }
      }
    }
    // Rank: the message first, then every value beside its label, the heading, a heading larger than the rows,
    // larger rows, the icons.
    const score = (p: Plan): number =>
      (p.message !== null ? 64 : 0) +
      (p.rows.every((row) => row.beside) ? 32 : 0) +
      (p.title !== null ? 16 + (p.title.scale > p.scale ? 8 : 0) : 0) +
      (p.scale > F ? 4 : 0) +
      (p.icons ? 2 : 0);
    const fitting = plans.filter((p) => p.h <= box.h);
    const chosen =
      fitting.reduce<Plan | undefined>((a, p) => (a === undefined || score(p) > score(a) ? p : a), undefined) ??
      plans.reduce((a, p) => (p.h < a.h ? p : a));
    const S = chosen.scale;
    const iconW = iconWAt(S);

    // Spread the spare height evenly around the blocks (heading, rows, message).
    const blocks = 1 + (chosen.title !== null ? 1 : 0) + (chosen.message !== null ? 1 : 0);
    const spare = Math.max(0, box.h - chosen.h);
    const pad = Math.min(SPACE.l, Math.floor(spare / (blocks + 1)));
    let y = box.y + pad + Math.floor((spare - pad * (blocks + 1)) / 2);

    if (chosen.title !== null) {
      this.stampText(layer, chosen.title, box.x, y, 'gold', 'ember');
      y += chosen.title.h + gap + pad;
    }

    const g = this.gfx(layer);
    chosen.rows.forEach((row, i) => {
      let x = rowsBox.x;
      if (chosen.icons) {
        const icon = SPRITES[(['statPress', 'statClock', 'statHold'] as const)[i] ?? 'statPress'];
        this.drawSpriteArt(g, icon.rows, x, y + Math.floor(((CELL_H - 2) * S - 10 * S) / 2) + S, S);
        x += iconW;
      }
      this.stampText(layer, row.label, x, y, 'cream');
      // Beside: on the label's last line; otherwise on its own line below.
      const lastLineY = y + (row.label.lines[row.label.lines.length - 1]?.y ?? 0);
      const vy = row.beside ? lastLineY : y + row.label.h + SPACE.xxs;
      this.stampText(layer, row.value, rowsBox.x + rowsBox.w - row.value.w, vy, 'gold');
      y += row.h + gap;
    });
    y += pad;

    // A dotted lavender rule between the values and the message.
    const ruleY = y - Math.ceil(pad / 2) - 1;
    if (chosen.message !== null) {
      if (pad >= 2) {
        g.fillStyle(this.colour('lavender'), 1);
        for (let x = box.x + SPACE.xs; x < box.x + box.w - SPACE.xs; x += 2) g.fillRect(x, ruleY, 1, 1);
      }
      this.stampText(layer, chosen.message, box.x, y + 1, 'cream');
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
    const key = textTexture(this, CONSOLE_BRAND, 'gold', plate.scale, hc, BRAND_CUT);
    this.layerBase.add(this.add.image(plate.text.x, plate.text.y, key).setOrigin(0, 0));
  }

  /** The notice (for example a microphone error): body text, cream on an ink plate with a pumpkin rim. */
  private drawNotice(): void {
    if (this.noticeKey === null) return;
    const area = this.lay.regions.notice;
    const layer = this.layerBase;
    const g = this.gfx(layer);
    const label = this.setType(this.tr(this.noticeKey), 'body', this.glyph, area.w - 2 * SPACE.s, 'center', undefined, true);
    const h = Math.max(area.h, label.h + 2 * SPACE.xs);
    const y = Math.max(0, Math.min(area.y, this.lay.artHeight - 1 - h));
    g.fillStyle(this.colour('pumpkin'), 1);
    g.fillRect(area.x, y, area.w, h);
    g.fillStyle(this.colour('ink'), 1);
    g.fillRect(area.x + 1, y + 1, area.w - 2, h - 2);
    this.stampText(layer, label, area.x + SPACE.s, centreBlockY(label, y + 1, h - 2), 'cream');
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
    // On the games list, and once a session has ended (the completion choice or the summary),
    // a click on a cartridge starts that game; the one in the console goes back to the shelf.
    const sessionEnded = this.shell.screen === 'summary' || (this.shell.screen === 'playing' && this.completion !== null);
    const pickable = (home || sessionEnded) && !this.panelOpen && !this.transition.running;

    entries.forEach((entry, index) => {
      const cell = cells[index];
      if (cell === undefined || entry.manifest.id === off) return;
      this.drawSpine(layer, entry, cell, highlight === index, hc);
      if (pickable) {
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

    // While a game runs the caption plaque holds its instructions (never the TV picture).
    if (this.isTvHole() && this.tutorial !== null) {
      this.drawInstructionPlaque(layer, this.instructionRegion(), this.tutorial);
      return;
    }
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
   * hard ink drop shadow. Shows the highlighted cartridge's title (the title role, one
   * scale larger than the goal where it fits) and, under a dotted rule, its therapy goal in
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
      const plan = planShelfMessage(cap, F, this.tr(message));
      for (const line of plan.lines) {
        this.stamp(layer, textTexture(this, line.text, token, plan.scale, hc, plan.cut), line.x, line.y, 1);
      }
      return;
    }
    if (highlighted === undefined) return;

    // Title, a dotted rule, then the goal icon (cartridge accent) and the therapy goal, as planned by the pure caption plan.
    const plan = planCaption(cap, F, this.localizedTitle(highlighted), this.localizedGoal(highlighted));
    for (const line of plan.title) {
      this.stamp(layer, textTexture(this, line.text, token, plan.titleScale, hc, plan.titleCut), line.x, line.y, 1);
    }
    for (const line of plan.goal) {
      this.stamp(layer, textTexture(this, line.text, hc ? 'cream' : 'plum', plan.goalScale, hc, plan.goalCut), line.x, line.y, 1);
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
      const ink = inkBounds(rasterizeText(CONSOLE_BRAND, 'gold', BRAND_CUT).rows);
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
        this.stamp(layer, textTexture(this, CONSOLE_BRAND, 'gold', 1, hc, BRAND_CUT), bx + 3 - ink.x, badge.y + 3 - ink.y, 1);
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
   * The big pumpkin End key with its label ("End" / "Zakończ", title or heading); where the word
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
    const roomW = r.w - 2 * EJECT_LABEL_PAD_X;
    const roomH = faceH - EJECT_LABEL_PAD_Y + 4;
    // The key label: the larger of title and heading whose one line fits the face (>= 16 CSS px).
    const block = (['title', 'heading'] as const)
      .map((role) => this.setType(label, role, this.scaleOf(role)))
      .find((b) => b.w <= roomW && CAP_HEIGHT * b.scale <= roomH);
    if (block === undefined) {
      this.drawHomeSymbol(g, r, active ? (hc ? 0x000000 : this.colour('ink')) : hc ? 0xffffff : this.colour('plum'), active);
      return;
    }
    this.stampText(layer, block, r.x + Math.floor((r.w - block.w) / 2), centreBlockY(block, r.y + 1, faceH), token);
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
   * "EN" over "PL" (heading), the current language on gold.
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
    const albumKey = this.lay.regions.album;
    if (albumKey !== undefined && albumKey.w > 4 && albumKey.h > 8) {
      this.drawAlbumKey(layer, albumKey, hc);
      // It opens the album on the games list; during a game the TV is the game's.
      if (!this.panelOpen && this.shell.screen === 'home') {
        const label = this.albumOpen
          ? this.tr('a11y.album.close')
          : this.tr('a11y.album.open', { count: this.album.length, total: ANIMAL_IDS.length });
        this.addSpec('album', albumKey, label, () => this.toggleAlbum());
      }
    }
  }

  /**
   * The sticker album key on the wall, the size and style of the language key: a wall plate
   * with a key face (lavender, gold while the album is open) and a sticker book on it: a
   * pumpkin cover with an ember spine, cream pages under it and a cream sticker with a gold
   * star on the cover. High contrast: white lines on black (yellow while open).
   */
  private drawAlbumKey(layer: Phaser.GameObjects.Container, r: Rect, hc: boolean): void {
    const g = this.gfx(layer);
    const inner = this.wallPlate(g, r, hc);
    const open = this.albumOpen && this.shell.screen === 'home';
    g.fillStyle(this.edgeColour, 1);
    g.fillRect(inner.x, inner.y, inner.w, inner.h);
    g.fillStyle(hc ? (open ? 0xffff00 : 0x000000) : this.colour(open ? 'gold' : 'lavender'), 1);
    g.fillRect(inner.x + 1, inner.y + 1, inner.w - 2, inner.h - 2);
    if (!hc) {
      g.fillStyle(this.colour(open ? 'pumpkin' : 'cream'), 1);
      g.fillRect(inner.x + 1, inner.y + 1, inner.w - 2, 1);
    }
    // The book: as tall as the face allows, a little narrower than tall.
    const h = Math.max(9, Math.min(inner.h - 6, Math.round((inner.w - 5) * 1.35)));
    const w = Math.max(7, Math.min(inner.w - 7, Math.round(h * 0.75)));
    const x = inner.x + Math.floor((inner.w - w - 2) / 2);
    const y = inner.y + Math.floor((inner.h - h - 2) / 2) + (open ? 1 : 0);
    const line = hc ? (open ? 0x000000 : 0xffffff) : this.colour('ink');
    const fill = (colour: number, rx: number, ry: number, rw: number, rh: number): void => {
      g.fillStyle(colour, 1);
      g.fillRect(rx, ry, rw, rh);
    };
    const back = hc ? (open ? 0xffff00 : 0x000000) : 0;
    // The pages, peeking out at the right and the bottom.
    fill(line, x + 2, y + 2, w, h);
    fill(hc ? back : this.colour('cream'), x + 3, y + 3, w - 2, h - 2);
    // The cover with its spine.
    fill(line, x, y, w, h);
    fill(hc ? back : this.colour('pumpkin'), x + 1, y + 1, w - 2, h - 2);
    if (!hc) {
      fill(this.colour('ember'), x + 1, y + 1, 2, h - 2);
      fill(this.colour('gold'), x + 3, y + 1, w - 4, 1);
    } else {
      fill(line, x + 3, y + 1, 1, h - 2);
    }
    // A sticker on the cover: a cream square with a star (yellow in high contrast).
    const sw = Math.max(3, Math.min(w - 6, Math.floor(h * 0.45)));
    const sx = x + 3 + Math.floor((w - 4 - sw) / 2);
    const sy = y + Math.floor((h - sw) / 2);
    fill(line, sx - 1, sy - 1, sw + 2, sw + 2);
    fill(hc ? (open ? 0x000000 : 0xffff00) : this.colour('cream'), sx, sy, sw, sw);
    const star = hc ? (open ? 0xffff00 : 0x000000) : this.colour('gold');
    const c = Math.floor(sw / 2);
    if (sw >= 5) {
      fill(star, sx + c, sy + 1, 1, sw - 2);
      fill(star, sx + 1, sy + c, sw - 2, 1);
      fill(star, sx + c - 1, sy + c - 1, 3, 3);
    } else {
      fill(star, sx + c, sy + c, 1, 1);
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
      // The heading at the base scale (smaller only on windows far smaller than any phone).
      let block = this.setType(text, 'heading', this.glyph);
      for (let sc = this.glyph - 1; sc >= 1 && (block.w > half.w - 4 || CAP_HEIGHT * block.scale > half.h - 4); sc--) {
        block = this.setType(text, 'heading', sc);
      }
      const token: PaletteToken = hc ? (active ? 'ink' : 'cream') : 'ink';
      this.stampText(layer, block, half.x + Math.floor((half.w - block.w) / 2), centreBlockY(block, half.y, half.h), token);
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
    // A soft, low "tok" (not a sharp click): a short sine drop, well under half loudness.
    getSharedBeepPlayer().beep({ frequency: 520, endFrequency: 300, durationMs: 50, type: 'sine', gain: 0.35 });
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
    getSharedBeepPlayer().beep({ frequency: 220, endFrequency: 330, durationMs: 350, type: 'sine', gain: 0.15 });
  }

  /** The title shows: the soft two-note chime, once. */
  private titleChime(): void {
    if (!this.chimePending) return;
    this.chimePending = false;
    // Two short, soft sine notes through the shared limiter (the volume and the voice gate included).
    const beeps = getSharedBeepPlayer();
    beeps.beep({ frequency: CHIME_NOTES[0], durationMs: 110, type: 'sine', gain: 0.5 });
    this.time.delayedCall(CHIME_GAP_MS, () =>
      beeps.beep({ frequency: CHIME_NOTES[1], durationMs: 140, type: 'sine', gain: 0.5 }),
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

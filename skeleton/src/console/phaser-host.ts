/**
 * Phaser host: creates the Phaser.Game, the console scene, the CRT overlay
 * scene, and mounts or removes the cartridge's Game_Scene on the TV viewport.
 *
 * This file is the only place besides console-scene.ts that imports Phaser. boot.ts
 * loads it with a dynamic import() so that nothing that re-exports boot.ts
 * pulls Phaser in statically.
 *
 * Scene order (bottom to top): game scene, console scene (TV is a hole while
 * playing), CRT overlay.
 *
 * ## Sizing (one art grid)
 * `computeLayout` of the container size and devicePixelRatio decides the art
 * size, the integer prescale and the displayed CSS size. Phaser's own zoom
 * only stretches the canvas CSS size, so the prescale is applied as the game
 * size instead: the canvas backing store is `art * prescale` canvas px
 * (`pixelArt`, `roundPixels`), one art px is exactly `prescale` canvas px, and
 * a scene that wants to draw in art px sets its camera zoom to the prescale.
 * The canvas is shown at `canvasCssWidth x canvasCssHeight`, centred on whole
 * device px, `image-rendering: pixelated` when the fit is an integer and the
 * browser's linear filter otherwise (a slight down-sample, so art pixels stay
 * equal in size). The layout is recomputed on window resize, orientation
 * change and devicePixelRatio change. The letterbox around the canvas shows
 * the wall tile as the page background, at the same CSS size per art px, and
 * below the room's floor line the skirting board and the floor colour.
 *
 * The game camera covers the layout's 320 x 240 `tvScreen` with zoom =
 * prescale, so one game pixel is one art pixel (Req 5.3-5.7, 12.2).
 */
import Phaser from 'phaser';
import type { GameSceneCtor } from '../cartridge';
import { computeLayout, type Layout, type Viewport } from './art/layout';
import { PALETTE, toInt } from './art/palette';
import { SPRITES } from './art/sprites';
import { ConsoleScene, type ConsoleSceneProps, type ConsoleViewSettings } from './console-scene';
import { letterboxFloorCss, wallTileHex } from './room-art';
import { TV_FADE_MS, stepZoom, tvFadeAt, tvZoomDim, tvZoomTransform, type CssBox } from './tv-zoom';
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  canvasPlacement,
  crtOverlayRuns,
  tvCanvasViewport,
  wallTileCssSize,
  type CanvasRect,
} from './host-geometry';

const GAME_KEY = 'game';
const CRT_KEY = 'crt';
export { GAME_HEIGHT, GAME_WIDTH };

export interface MountOptions {
  /** A Game_Scene class: `new (args) => Phaser.Scene`. */
  readonly scene: unknown;
  readonly getState: () => unknown;
  /** ConsoleSettings.volume / 100 */
  readonly soundVolume: number;
}

export interface PhaserHost {
  readonly game: Phaser.Game;
  readonly consoleScene: ConsoleScene;
  /** Language, high contrast and reduced motion at once; the CRT overlay follows high contrast. */
  setViewSettings(partial: Partial<ConsoleViewSettings>): void;
  /**
   * The big-screen layout on or off: only the TV and its control strip, as large as the
   * window allows. The view zooms smoothly into the TV (and back out), or fades under
   * reduced motion.
   */
  setTheatre(on: boolean): void;
  /** Adds the game scene below the console scene. Done after the current frame, never inside it. */
  mountGame(options: MountOptions): void;
  /** Stops and removes the game scene. Done after the current frame. */
  unmountGame(): void;
  destroy(): void;
}

export interface PhaserHostOptions {
  readonly parent: string | HTMLElement;
  readonly props: ConsoleSceneProps;
  /** Error while adding the game scene (for example a throwing constructor). */
  readonly onMountError: (error: unknown) => void;
}

/**
 * Light CRT effect over the TV rectangle only, on the art grid: 1-art-px
 * scanlines on every other row at one constant low alpha, a pixel staircase of
 * ink in each corner for the curve, a short dithered cream glass highlight at
 * the top-left (the moonlight side) and a faint reflected moon at the top-right.
 * Every run comes from `crtOverlayRuns` in art px and is drawn as
 * `prescale x prescale` canvas px, so it stays crisp and lines up with the game
 * pixels. Static: drawn once per layout or mode change, no tween, so it never
 * flickers. Not drawn in high contrast.
 */
class CrtScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private ready = false;

  constructor(
    private readonly getViewport: () => CanvasRect,
    private readonly isEnabled: () => boolean,
  ) {
    // Active from boot: Phaser only auto-starts the first scene of the config array.
    super({ key: CRT_KEY, active: true });
  }

  create(): void {
    this.g = this.add.graphics();
    this.ready = true;
    this.redraw();
  }

  redraw(): void {
    if (!this.ready) return;
    const g = this.g;
    g.clear();
    if (!this.isEnabled()) return;
    const vp = this.getViewport();
    const s = Math.max(1, Math.round(vp.scale));
    if (vp.width <= 0 || vp.height <= 0) return;
    const colours = { ink: toInt('ink', false), cream: toInt('cream', false) } as const;
    for (const run of crtOverlayRuns(vp.width / s, vp.height / s)) {
      g.fillStyle(colours[run.colour], run.alpha);
      g.fillRect(vp.x + run.x * s, vp.y + run.y * s, run.w * s, run.h * s);
    }
  }
}

/** The element Phaser puts the canvas in, if it can be found. */
function resolveParent(parent: string | HTMLElement): HTMLElement | null {
  return typeof parent === 'string' ? document.getElementById(parent) : parent;
}

function devicePixelRatioNow(): number {
  const dpr = window.devicePixelRatio;
  return Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
}

/** CSS size of the canvas container; the window when the container has no size yet. */
function containerSize(element: HTMLElement | null): { width: number; height: number } {
  const box = element?.getBoundingClientRect();
  const width = box !== undefined && box.width > 0 ? box.width : window.innerWidth;
  const height = box !== undefined && box.height > 0 ? box.height : window.innerHeight;
  return { width, height };
}

/** The 8x8 wall tile (in the room's look) as a PNG data URL, each art px drawn as `scale` x `scale` px. */
function wallTileDataUrl(scale: number, contrast: boolean, theme: 'night' | 'day'): string | null {
  const rows = wallTileHex(theme, contrast);
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  if (width === 0 || height === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return null;
  rows.forEach((row, y) => {
    row.forEach((colour, x) => {
      ctx.fillStyle = colour;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    });
  });
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/** Page background properties the host sets, cleared again on destroy. */
const PAGE_STYLE_KEYS = [
  'backgroundImage',
  'backgroundSize',
  'backgroundPosition',
  'backgroundRepeat',
  'imageRendering',
] as const;

export function createPhaserHost(options: PhaserHostOptions): PhaserHost {
  let crt: CrtScene | null = null;
  let consoleScene: ConsoleScene;
  let game: Phaser.Game | null = null;
  let mountedKey: string | null = null;
  let mountedScene: Phaser.Scene | null = null;
  let appliedCamera = '';
  let destroyed = false;
  let highContrast = options.props.settings.highContrast;
  let reducedMotion = options.props.settings.reducedMotion;
  let theme: 'night' | 'day' = options.props.settings.theme ?? 'night';
  /** The big-screen layout is on the canvas now (during a zoom the room layout stays until the end). */
  let theatre = false;
  const cartridges = options.props.shelf.length;

  const parentElement = resolveParent(options.parent);
  const readViewport = (): Viewport => {
    const size = containerSize(game?.canvas?.parentElement ?? parentElement);
    return { cssWidth: size.width, cssHeight: size.height, dpr: devicePixelRatioNow() };
  };
  const layoutFor = (big: boolean): Layout => computeLayout(readViewport(), { theatre: big, cartridges });
  let layout: Layout = layoutFor(theatre);

  function applyCamera(): void {
    const scene = mountedScene;
    const cam = scene?.cameras?.main;
    if (cam === undefined || scene === null) return;
    const vp = tvCanvasViewport(layout);
    const key = `${vp.x},${vp.y},${vp.width},${vp.height},${vp.scale}`;
    if (key === appliedCamera) return;
    appliedCamera = key;
    cam.setViewport(vp.x, vp.y, vp.width, vp.height);
    cam.setZoom(vp.scale);
    cam.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    // Anything the game draws outside 320 x 240 stays off the TV.
    cam.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }

  // ----- canvas placement and letterbox --------------------------------------

  let wallTileKey = '';
  let wallTileUrl: string | null = null;

  /** The page background around the canvas: the wall tile, lined up with the canvas art grid. */
  function applyWallTile(canvas: HTMLCanvasElement): void {
    const body = document.body;
    if (body === null) return;
    const scale = Math.max(1, Math.round(layout.prescale));
    const key = `${scale}|${highContrast}|${theme}`;
    if (key !== wallTileKey) {
      wallTileKey = key;
      wallTileUrl = wallTileDataUrl(scale, highContrast, theme);
    }
    const style = body.style;
    if (layout.theatre) {
      // Big screen: the room is dark round the TV, so the page around the canvas is too.
      const dark = toInt('ink', highContrast).toString(16).padStart(6, '0');
      style.backgroundImage = `linear-gradient(#${dark}, #${dark})`;
      style.backgroundSize = '100% 100%';
      style.backgroundPosition = '0 0';
      style.backgroundRepeat = 'no-repeat';
      style.imageRendering = 'pixelated';
      return;
    }
    if (wallTileUrl === null) return;
    const tileRows = SPRITES.wallTile.rows;
    const tileCss = wallTileCssSize(layout, tileRows[0]?.length ?? 8);
    const tileCssH = wallTileCssSize(layout, tileRows.length);
    const canvasBox = canvas.getBoundingClientRect();
    const bodyBox = body.getBoundingClientRect();
    // The floor continues below the room's floor line; the wall tile shows everywhere above it.
    const floor = letterboxFloorCss(layout, canvasBox.top - bodyBox.top, devicePixelRatioNow(), highContrast, theme);
    style.backgroundImage = `${floor}, url("${wallTileUrl}")`;
    style.backgroundSize = `100% 100%, ${tileCss}px ${tileCssH}px`;
    style.backgroundPosition = `0 0, ${canvasBox.left - bodyBox.left}px ${canvasBox.top - bodyBox.top}px`;
    style.backgroundRepeat = 'no-repeat, repeat';
    style.imageRendering = 'pixelated';
  }

  /** Size, centre and filter the canvas for the current layout, then let Phaser re-read its bounds. */
  function applyCanvas(): void {
    const current = game;
    const canvas = current?.canvas;
    if (current === null || canvas === undefined || canvas === null) return;
    const holder = canvas.parentElement;
    if (holder !== null && getComputedStyle(holder).position === 'static') holder.style.position = 'relative';
    const place = canvasPlacement(layout, containerSize(holder ?? parentElement), devicePixelRatioNow());
    const style = canvas.style;
    style.position = 'absolute';
    style.margin = '0';
    style.left = `${place.left}px`;
    style.top = `${place.top}px`;
    style.width = `${place.cssWidth}px`;
    style.height = `${place.cssHeight}px`;
    style.imageRendering = place.imageRendering;
    if (current.scale.width !== place.backingWidth || current.scale.height !== place.backingHeight) {
      current.scale.resize(place.backingWidth, place.backingHeight); // also refreshes the bounds
    } else {
      current.scale.refresh(); // input mapping follows the new CSS size and position
    }
    applyWallTile(canvas);
  }

  /** Recompute the layout for the current window and apply it everywhere. */
  function relayout(): void {
    if (destroyed || game === null) return;
    layout = layoutFor(theatre);
    applyCanvas();
    consoleScene.setArtLayout(layout);
    appliedCamera = '';
    applyCamera();
    crt?.redraw();
  }

  // ----- the zoom into the TV (and the reduced-motion fade) -------------------------

  /** Where the zoom wants to be: 1 = the big screen, 0 = the room. */
  let zoomTarget: 0 | 1 = 0;
  /** Zoom progress while the room layout is on the canvas (0 = the room as it is, 1 = its TV on the big TV). */
  let zoomProgress = 0;
  /** The room canvas's box and TV, and the big screen's TV, in the holder's CSS px, for this zoom. */
  let zoomBoxes: { canvas: CssBox; roomTv: CssBox; bigTv: CssBox } | null = null;
  let zooming = false;
  /** Going out: swap to the room layout on the next step, before that frame is drawn. */
  let swapToRoom = false;
  /** Reduced motion: ms into the fade, or null when no fade runs. */
  let fadeMs: number | null = null;
  let fadeSwapped = false;
  /**
   * The zoom runs on the wall clock, not on Phaser's frame time: Phaser smooths and caps a
   * slow frame's delta, and on a slow tablet that would drag the zoom out.
   */
  let zoomClock: number | null = null;
  function zoomDelta(): number {
    const now = performance.now();
    const delta = zoomClock === null ? 16 : Math.max(0, Math.min(250, now - zoomClock));
    zoomClock = now;
    return delta;
  }

  function tvBox(l: Layout): { canvas: CssBox; tv: CssBox } {
    const place = canvasPlacement(l, containerSize(game?.canvas?.parentElement ?? parentElement), devicePixelRatioNow());
    const tv = l.regions.tvScreen;
    return {
      canvas: { x: place.left, y: place.top, w: place.cssWidth, h: place.cssHeight },
      tv: { x: place.left + tv.x * l.cssPerArt, y: place.top + tv.y * l.cssPerArt, w: tv.w * l.cssPerArt, h: tv.h * l.cssPerArt },
    };
  }

  /** The holder's dim (behind the canvas, so the letterbox dims with the room). */
  function setHolderDim(level: number): void {
    const holder = game?.canvas?.parentElement;
    if (holder === null || holder === undefined) return;
    holder.style.backgroundColor = level > 0 ? `rgba(23, 14, 43, ${level.toFixed(3)})` : '';
  }

  function applyZoomFrame(): void {
    const canvas = game?.canvas;
    if (canvas === undefined || canvas === null || zoomBoxes === null) return;
    const t = tvZoomTransform(zoomBoxes.canvas, zoomBoxes.roomTv, zoomBoxes.bigTv, zoomProgress);
    canvas.style.transformOrigin = '0 0';
    canvas.style.transform = `translate(${t.x}px, ${t.y}px) scale(${t.scale})`;
    const dim = highContrast ? 0 : tvZoomDim(zoomProgress);
    consoleScene.setDim(dim);
    setHolderDim(dim);
  }

  function clearZoomStyle(): void {
    const canvas = game?.canvas;
    if (canvas !== undefined && canvas !== null) {
      canvas.style.transform = '';
      canvas.style.opacity = '';
    }
    consoleScene.setDim(0);
    setHolderDim(0);
    consoleScene.setControlsHidden(false);
  }

  /** Ends any zoom or fade at once, in its target's state. */
  function finishZoom(): void {
    zooming = false;
    swapToRoom = false;
    fadeMs = null;
    zoomClock = null;
    zoomBoxes = null;
    const wantBig = zoomTarget === 1;
    zoomProgress = wantBig ? 1 : 0;
    clearZoomStyle();
    if (theatre !== wantBig) {
      theatre = wantBig;
      relayout();
    }
  }

  /** One frame of the zoom or the fade, from Phaser's step (before the frame is drawn, so a swap never shows a blank). */
  function stepTvZoom(): void {
    if (fadeMs === null && !zooming) return;
    const deltaMs = zoomDelta();
    if (fadeMs !== null) {
      fadeMs += deltaMs;
      const f = tvFadeAt(fadeMs);
      if (f.swap && !fadeSwapped) {
        fadeSwapped = true;
        theatre = zoomTarget === 1;
        relayout();
      }
      const canvas = game?.canvas;
      if (canvas !== undefined && canvas !== null) canvas.style.opacity = f.done ? '' : String(f.opacity);
      if (f.done) finishZoom();
      return;
    }
    if (!zooming) return;
    if (swapToRoom) {
      // The resize clears the canvas; here, before Phaser draws this frame, so no blank frame shows.
      swapToRoom = false;
      theatre = false;
      relayout();
      applyZoomFrame();
      return;
    }
    zoomProgress = stepZoom(zoomProgress, zoomTarget, deltaMs);
    applyZoomFrame();
    if (zoomTarget === 1 && zoomProgress >= 1) finishZoom();
    else if (zoomTarget === 0 && zoomProgress <= 0) finishZoom();
  }

  /** Starts the move to `on`: a zoom (or, under reduced motion, a fade); turns round a zoom already under way. */
  function startTvZoom(on: boolean): void {
    zoomTarget = on ? 1 : 0;
    const wantBig = on;
    if (game === null || !game.isBooted) {
      theatre = wantBig;
      if (game !== null) relayout();
      return;
    }
    if (reducedMotion) {
      if (theatre === wantBig && fadeMs === null) return;
      zooming = false;
      zoomBoxes = null;
      clearZoomStyle();
      fadeMs = 0;
      fadeSwapped = false;
      zoomClock = null;
      return;
    }
    if (!zooming && theatre === wantBig) return;
    if (!zooming) {
      // The room layout drives the zoom; going out, swap to it now with its TV on the big TV.
      const roomLayout = theatre ? layoutFor(false) : layout;
      const bigLayout = layoutFor(true);
      const room = tvBox(roomLayout);
      const big = tvBox(bigLayout);
      zoomBoxes = { canvas: room.canvas, roomTv: room.tv, bigTv: big.tv };
      zooming = true;
      zoomClock = null;
      consoleScene.setControlsHidden(true);
      if (theatre) {
        zoomProgress = 1;
        swapToRoom = true;
      } else {
        zoomProgress = 0;
        applyZoomFrame();
      }
    }
  }

  let relayoutFrame: number | null = null;
  function scheduleRelayout(): void {
    if (relayoutFrame !== null) return;
    relayoutFrame = requestAnimationFrame(() => {
      relayoutFrame = null;
      // A new window size ends any zoom at once: its boxes belong to the old size.
      if (zooming || fadeMs !== null) finishZoom();
      relayout();
    });
  }

  // devicePixelRatio has no event of its own: watch a resolution query and renew it on each change.
  let dprQuery: MediaQueryList | null = null;
  function onDprChange(): void {
    watchDpr();
    scheduleRelayout();
  }
  function watchDpr(): void {
    dprQuery?.removeEventListener('change', onDprChange);
    dprQuery = null;
    if (typeof matchMedia !== 'function') return;
    dprQuery = matchMedia(`(resolution: ${devicePixelRatioNow()}dppx)`);
    dprQuery.addEventListener('change', onDprChange);
  }

  const props: ConsoleSceneProps = {
    ...options.props,
    onViewportChange: (vp) => {
      appliedCamera = '';
      applyCamera();
      crt?.redraw();
      options.props.onViewportChange?.(vp);
    },
    onFrame: (deltaMs) => {
      applyCamera();
      options.props.onFrame?.(deltaMs);
    },
  };
  consoleScene = new ConsoleScene(props);
  consoleScene.setArtLayout(layout);
  crt = new CrtScene(
    () => tvCanvasViewport(layout),
    () => !highContrast,
  );

  const initial = canvasPlacement(layout, containerSize(parentElement), devicePixelRatioNow());
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: options.parent,
    backgroundColor: PALETTE.indigoDeep,
    pixelArt: true,
    roundPixels: true,
    width: initial.backingWidth,
    height: initial.backingHeight,
    scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.NO_CENTER, zoom: 1 },
    // Every sound goes through the shared beep player (one AudioContext, one limiter);
    // Phaser's own sound manager would open a second, unused AudioContext.
    audio: { noAudio: true },
    scene: [consoleScene, crt],
  });
  if (game.isBooted) applyCanvas();
  else game.events.once(Phaser.Core.Events.BOOT, () => relayout());
  game.events.on(Phaser.Core.Events.PRE_STEP, () => stepTvZoom());

  window.addEventListener('resize', scheduleRelayout);
  window.addEventListener('orientationchange', scheduleRelayout);
  watchDpr();

  // Scene changes are applied in microtasks, in order, so they never run inside Phaser's scene loop.
  function later(task: () => void): void {
    queueMicrotask(() => {
      if (!destroyed) task();
    });
  }

  function removeMounted(): void {
    if (game === null || mountedKey === null) return;
    game.scene.remove(mountedKey);
    mountedKey = null;
    mountedScene = null;
    appliedCamera = '';
  }

  return {
    get game(): Phaser.Game {
      return game as Phaser.Game;
    },
    consoleScene,
    setTheatre(on: boolean): void {
      startTvZoom(on);
    },
    setViewSettings(partial: Partial<ConsoleViewSettings>): void {
      if (partial.highContrast !== undefined) highContrast = partial.highContrast;
      if (partial.reducedMotion !== undefined) reducedMotion = partial.reducedMotion;
      if (partial.theme !== undefined) theme = partial.theme;
      consoleScene.setSettings(partial);
      crt?.redraw();
      if ((partial.highContrast !== undefined || partial.theme !== undefined) && game?.canvas) applyWallTile(game.canvas);
    },
    mountGame(mount: MountOptions): void {
      later(() => {
        try {
          removeMounted();
          const Ctor = mount.scene as GameSceneCtor<unknown>;
          // getViewSettings reads the host's live modes, so a change reaches the scene on its next frame.
          const instance = new Ctor({
            getState: mount.getState,
            soundVolume: mount.soundVolume,
            getViewSettings: () => ({ highContrast, reducedMotion, theme }),
          });
          const key = instance.sys.settings.key || GAME_KEY;
          game!.scene.add(key, instance, true);
          game!.scene.sendToBack(key);
          mountedKey = key;
          mountedScene = instance;
          appliedCamera = '';
          applyCamera();
          // The game owns its background; a game that sets none gets indigoDeep, never black.
          const cam = instance.cameras?.main;
          if (cam !== undefined && cam.transparent) cam.setBackgroundColor(PALETTE.indigoDeep);
        } catch (error) {
          options.onMountError(error);
        }
      });
    },
    unmountGame(): void {
      later(removeMounted);
    },
    destroy(): void {
      destroyed = true;
      window.removeEventListener('resize', scheduleRelayout);
      window.removeEventListener('orientationchange', scheduleRelayout);
      dprQuery?.removeEventListener('change', onDprChange);
      dprQuery = null;
      if (relayoutFrame !== null) cancelAnimationFrame(relayoutFrame);
      relayoutFrame = null;
      if (document.body !== null) for (const key of PAGE_STYLE_KEYS) document.body.style[key] = '';
      game?.destroy(true);
      game = null;
    },
  };
}

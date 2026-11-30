/**
 * Boot: wires the console together in the browser.
 *
 *   signal source -> adapter -> SignalEngine -> (frame) -> dispatch -> scanner / shell / game
 *
 * Pure orchestration lives in console-controller.ts. Phaser lives in
 * phaser-host.ts and console-scene.ts and is loaded with a dynamic import(), so
 * this module can be re-exported from the public API without a static Phaser import.
 *
 * The therapist panel (DOM views) opens from the hatch. While it is open, console-controller.ts
 * keeps every signal away from the game path (signal-gate.ts).
 *
 * Requirements: 2.1, 2.4, 2.9, 2.10, 5.x, 6.4, 8.x, 12.5, 12.12, 12.13, 15.x, 16.2, 16.7; therapist-panel 1, 2, 3.20-3.24, 4.10, 4.13, 8.1, 8.9, 8.10, 13.
 */
import { MotionAdapter, requestMotionPermission, type MotionPermissionApi } from '../adapters/motion-adapter';
import { PressAdapter } from '../adapters/press-adapter';
import type { PressEventListener, PressEventLike, PressEventTarget } from '../adapters/press-adapter';
import type { GateSettings } from '../adapters/level-gate';
import { SoundAdapter, type SoundAdapterError } from '../adapters/sound-adapter';
import { OWN_SOUND_MARGIN_MS, SignalEngine } from '../engine/signal-engine';
import {
  clampConsoleSettings,
  encodeConsoleSettings,
  usesMicrophone,
  type ConsoleSettings,
  type SignalSource,
} from '../settings/console-settings';
import { createBlowFilter } from '../adapters/blow-detector';
import { resolveConsoleSettings, type ResolverContext } from '../settings/settings-resolver';
import { readStoredSettingsText, writeStoredSettingsText, type StorageLike } from '../settings/settings-store';
import { buildAddressWithQuery, diffSettings } from '../settings/settings-sync';
import { getSharedBeepPlayer } from './beep';
import { loadCartridgeModules, type ModuleLoaders } from './cartridge-loader';
import { createConsoleController, type ConsoleController, type ControllerView } from './console-controller';
import { needsCalibrationOnLoad, computeGateForSensitivity, soundErrorKey } from './calibration-wizard';
import { buildShelf } from './discovery';
import { createMotionRest } from './motion-rest';
import { isOwnControl } from './own-control';
import { TOUCH_GUARD_CSS } from './touch-guards';
import type { ShellScreen } from './shell-flow';
import { keepScreenAwake, type WakeLockEnv } from './wake-lock';
import { createPanelCalibrationView, type PanelCalibrationViewHandle } from './panel-calibration-view';
import { createPanelLinkView, type PanelLinkViewHandle } from './panel-link-view';
import { createPanelMotionView, type MotionStatus, type PanelMotionViewHandle } from './panel-motion-view';
import { acceptsGameSignals, createPanelState, reducePanel, type PanelEvent, type PanelState } from './panel-reducer';
import { createTherapistPanelView, type TherapistPanelView } from './therapist-panel-view';

export interface StartConsoleOptions {
  /** Open with this cartridge already inserted (standalone page). */
  readonly standaloneCartridgeId?: string;
}

export interface ConsoleHandle {
  /** The settings in force now. */
  getSettings(): ConsoleSettings;
  /**
   * Applies new settings at once and persists them (address bar and Settings_Store).
   * The seam for the therapist panel. Values are clamped; an unchanged value does nothing.
   */
  applySettings(next: ConsoleSettings): void;
  destroy(): void;
}

/**
 * True for events that act on one of the console's own buttons. Those must not
 * also count as a press: a click on a cartridge or Enter on a focused button is
 * a menu action, not a signal. Space is different: the buttons ignore it, so a
 * Space (what most assistive switches send) is always the child's signal, even
 * when a button has focus. (Requirement 5.8, 4.x)
 */
function isOwnControlEvent(event: Event): boolean {
  const target = event.target;
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
  return isOwnControl({
    // Input inside the therapist panel is never a game signal (the panel also stops it at its root).
    inPanel: target.closest('.sk-panel') !== null,
    onButton: target.closest('button') !== null,
    type: event.type,
    code: event.type.startsWith('key') ? (event as KeyboardEvent).code : undefined,
  });
}

function installTouchGuards(): () => void {
  const style = document.createElement('style');
  style.dataset['skTouchGuards'] = '';
  style.textContent = TOUCH_GUARD_CSS;
  document.head.appendChild(style);
  // A long press or a right click outside the panel opens no menu.
  const onContextMenu = (event: Event): void => {
    const target = event.target;
    if (target instanceof Element && target.closest('.sk-panel') !== null) return;
    event.preventDefault();
  };
  window.addEventListener('contextmenu', onContextMenu);
  return () => {
    window.removeEventListener('contextmenu', onContextMenu);
    style.remove();
  };
}

/**
 * Calls `onGranted` when the site's microphone permission turns to "granted"
 * (the person allowed it in the browser's settings), where the browser can
 * tell (the Permissions API; Firefox cannot, so nothing happens there).
 */
function watchMicrophonePermission(onGranted: () => void): () => void {
  const permissions = (navigator as Navigator & { permissions?: Permissions }).permissions;
  let status: PermissionStatus | null = null;
  let stopped = false;
  const onChange = (): void => {
    if (status?.state === 'granted') onGranted();
  };
  try {
    void permissions?.query({ name: 'microphone' as PermissionName }).then(
      (result) => {
        if (stopped) return;
        status = result;
        result.addEventListener('change', onChange);
      },
      () => undefined,
    );
  } catch {
    // No microphone permission query here.
  }
  return () => {
    stopped = true;
    status?.removeEventListener('change', onChange);
  };
}

/** Browser fullscreen for the big screen button, where the browser has it (not on iPhone). */
function requestPageFullscreen(): void {
  const root = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
  if (document.fullscreenElement !== null && document.fullscreenElement !== undefined) return;
  try {
    void root.requestFullscreen?.().catch(() => undefined);
  } catch {
    // No fullscreen here: the big-screen layout alone still fills the window.
  }
}

function exitPageFullscreen(): void {
  if (document.fullscreenElement === null || document.fullscreenElement === undefined) return;
  try {
    void document.exitFullscreen?.().catch(() => undefined);
  } catch {
    // Nothing to undo.
  }
}

/** `window` as a PressEventTarget that leaves out events on the console's own buttons. */
function createPressTarget(): PressEventTarget {
  const wrapped = new Map<PressEventListener, EventListener>();
  return {
    addEventListener(type, listener): void {
      const wrapper: EventListener = (event) => {
        if (isOwnControlEvent(event)) return;
        listener(event as unknown as PressEventLike);
      };
      wrapped.set(listener, wrapper);
      window.addEventListener(type, wrapper);
    },
    removeEventListener(type, listener): void {
      const wrapper = wrapped.get(listener);
      if (wrapper === undefined) return;
      window.removeEventListener(type, wrapper);
      wrapped.delete(listener);
    },
  };
}

function readStorage(): StorageLike | undefined {
  // Reading the property itself can throw (blocked storage), so it is guarded here.
  try {
    return window.localStorage ?? undefined;
  } catch {
    return undefined;
  }
}

function readContext(): ResolverContext {
  const language = typeof navigator === 'undefined' ? '' : (navigator.language ?? '');
  const prefersReducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    browserLanguageStartsWithPl: language.toLowerCase().startsWith('pl'),
    prefersReducedMotion,
  };
}

function readSettings(storage: StorageLike | undefined): ConsoleSettings {
  return resolveConsoleSettings(location.search, readStoredSettingsText(storage), readContext());
}

/** Query in the address bar (no new history entry, no reload) and the Settings_Store. Never throws. */
function persistSettings(settings: ConsoleSettings, storage: StorageLike | undefined): void {
  const query = encodeConsoleSettings(settings);
  try {
    history.replaceState(history.state, '', buildAddressWithQuery(location.pathname, query, location.hash));
  } catch {
    // The address bar is a convenience; carry on without it.
  }
  writeStoredSettingsText(storage, query);
}

/**
 * Starts the console in `parent` (an element or an element id).
 * Resolves once the Phaser game is created.
 */
export async function startConsole(
  parent: string | HTMLElement,
  options: StartConsoleOptions = {},
): Promise<ConsoleHandle> {
  // Discovery: manifests eagerly, cartridge code lazily on pick (2.1, 2.9, 2.10).
  const manifests = import.meta.glob('/apps/*/cartridge.json', { eager: true, import: 'default' });
  const logicLoaders: ModuleLoaders = import.meta.glob('/apps/*/logic.ts');
  const sceneLoaders: ModuleLoaders = import.meta.glob('/apps/*/scene.ts');
  const { shelf, warnings } = buildShelf(
    Object.entries(manifests).map(([path, data]) => ({
      folder: path.split('/').slice(-2, -1)[0] ?? path,
      data,
    })),
  );
  for (const warning of warnings) console.warn(warning);

  const storage = readStorage();
  let settings = readSettings(storage);
  const engine = new SignalEngine({
    acceptanceDelayMs: settings.acceptanceDelayMs,
    ignoreRepeatMs: settings.ignoreRepeatMs,
    holdThresholdMs: settings.holdThresholdMs,
  });

  const { createPhaserHost } = await import('./phaser-host');

  let controller: ConsoleController | undefined;
  let signalMode: SignalSource = settings.signalSource;
  let shellScreen: ShellScreen = 'home';
  let onShellScreen = (_screen: ShellScreen): void => undefined;
  let toggleBigScreen = (): void => undefined;

  const host = createPhaserHost({
    parent,
    onMountError: (error) => {
      console.warn('Could not start the game scene. Back to the shelf.', error);
      controller?.eject();
    },
    props: {
      shelf,
      settings: {
        language: settings.language,
        highContrast: settings.highContrast,
        reducedMotion: settings.reducedMotion,
        bigScreen: settings.bigScreen,
        theme: settings.theme,
      },
      onPickCartridge: (id) => controller?.pick(id),
      onPickHighlighted: () => controller?.pickHighlighted(),
      onMoveHighlight: (direction) => controller?.moveHighlight(direction),
      onEject: () => controller?.eject(),
      onSummaryDismiss: () => controller?.dismissSummary(),
      onPlayAgain: () => controller?.playAgain(),
      onHatchToggle: () => togglePanel(),
      onBigScreenToggle: () => toggleBigScreen(),
      onThemeToggle: () => {
        applySettings({ ...settings, theme: settings.theme === 'day' ? 'night' : 'day' });
        panelView?.render(panelState);
      },
      onLanguageToggle: () => {
        applySettings({ ...settings, language: settings.language === 'pl' ? 'en' : 'pl' });
        panelView?.render(panelState);
      },
      // In press mode the PressAdapter already hears this click; in sound mode it is
      // the only way a pointer reaches the pipeline, as one press.
      onBlankPress: () => {
        if (usesMicrophone(signalMode)) controller?.directPress(performance.now());
      },
      onTransitionEnd: () => controller?.transitionEnded(),
      onFrame: (deltaMs) => controller?.frame(deltaMs, performance.now()),
    },
  });
  const scene = host.consoleScene;

  // The controller drives the scene; boot also hears every screen change (big screen, motion rest).
  const view: ControllerView = {
    setShellState: (state) => {
      scene.setShellState(state);
      if (state.screen !== shellScreen) {
        shellScreen = state.screen;
        onShellScreen(state.screen);
      }
    },
    setHighlightIndex: (index) => scene.setHighlightIndex(index),
    setSummary: (summary, targetReached) => scene.setSummary(summary, targetReached),
    setCompletion: (completion) => scene.setCompletion(completion),
    setPanelOpen: (open) => scene.setPanelOpen(open),
    skipTransition: () => scene.skipTransition(),
  };

  const ctl = createConsoleController({
    shelf,
    settings,
    view,
    engine,
    loadCartridge: (entry) => loadCartridgeModules(entry, logicLoaders, sceneLoaders),
    mountGame: (loaded, getState) =>
      host.mountGame({ scene: loaded.scene, getState, soundVolume: settings.volume / 100 }),
    unmountGame: () => host.unmountGame(),
    warn: (message) => console.warn(message),
  });
  controller = ctl;

  // Own sound mutes the engine in sound mode (15.9). No background music is played at all (15.7).
  const beeps = getSharedBeepPlayer();
  beeps.setVolume(settings.volume / 100);
  const unsubscribeSound = beeps.onSound(({ startMs, durationMs }) => {
    if (usesMicrophone(signalMode)) ctl.mute(startMs, startMs + durationMs + OWN_SOUND_MARGIN_MS);
  });

  // Signal source (15.1 - 15.4). In motion mode the press adapter stays active too: the engine
  // hears the signal on while the key (or tap) or the tilt is on (motion-adapter 2.3).
  const press = new PressAdapter({ target: createPressTarget() });
  let pressOn = false;
  let motionOn = false;
  const onRaw = (timestamp: number, on: boolean): void => {
    pressOn = on;
    ctl.onRaw(timestamp, on || (signalMode === 'motion' && motionOn));
  };
  let sound: SoundAdapter | null = null;
  let soundStarting: Promise<void> | null = null;
  let removeGestureListeners = (): void => undefined;
  // Calibration levels live in panelState.calibratedLevels and the Gate here: memory only,
  // never in the URL, the Settings_Store or any other storage (therapist-panel 8.9).
  let soundGate: GateSettings | null = null;

  // ----- therapist panel ---------------------------------------------------
  let panelState: PanelState = createPanelState(settings);
  let panelView: TherapistPanelView | null = null;
  let calibrationView: PanelCalibrationViewHandle | null = null;
  let linkView: PanelLinkViewHandle | null = null;

  /** Keeps the signal gate (and with it Scanner and Game_Logic) in step with the panel state. */
  function syncPanelGate(): void {
    const open = !acceptsGameSignals(panelState);
    if (open !== ctl.panelOpen) ctl.setPanelOpen(open, performance.now());
  }

  function dispatchPanel(event: PanelEvent): void {
    const before = panelState;
    panelState = reducePanel(panelState, event);
    if (event.type === 'settingChanged' && panelState.settings !== before.settings) {
      applySettings(panelState.settings);
    }
    syncPanelGate();
  }

  function openPanel(): void {
    if (panelView === null || !acceptsGameSignals(panelState)) return;
    dispatchPanel({ type: 'open', nowMs: performance.now() });
    panelView.render(panelState);
  }

  function togglePanel(): void {
    if (acceptsGameSignals(panelState)) openPanel();
  }

  // ----- sound source ------------------------------------------------------
  function fallBackToPress(error?: SoundAdapterError): void {
    if (!usesMicrophone(settings.signalSource)) return;
    // The message says why (blocked, an in-app browser, busy, no microphone) and what to do.
    const key = soundErrorKey(error?.reason);
    if (panelView === null || !panelView.isOpen()) scene.setNotice(key);
    // Shows the microphone error in the panel and sets the source to press: the same path as
    // a change from the panel, which stops the microphone, restarts the press adapter and persists.
    if (panelView !== null) panelView.reportSoundError(key, error?.name, error?.reason);
    else applySettings({ ...settings, signalSource: 'press' });
  }

  function currentSoundGate(): GateSettings | undefined {
    const levels = panelState.calibratedLevels;
    if (levels !== null) return computeGateForSensitivity(levels, settings.sensitivity);
    return soundGate ?? undefined;
  }

  const onSoundRaw = (timestamp: number, on: boolean): void => {
    ctl.onRaw(timestamp, on);
    calibrationView?.pushSoundRaw(timestamp, on);
  };

  /**
   * Starts the Sound_Adapter unless it already runs. Must be called from a user gesture
   * (the sound radio, the wizard start button or the first click or key on load).
   */
  function ensureSoundStarted(): Promise<void> {
    if (sound !== null && soundStarting !== null) return soundStarting;
    removeGestureListeners();
    const adapter = new SoundAdapter({
      onError: fallBackToPress,
      onLevel: (level) => calibrationView?.pushLevel(level),
      initialGate: currentSoundGate(),
      // Breathing exercises: only blowing reaches the gate, never voice, humming or hissing.
      frameFilter: signalMode === 'blow' ? createBlowFilter() : undefined,
    });
    sound = adapter;
    const starting = adapter.start(onSoundRaw);
    soundStarting = sound === adapter ? starting : null; // an immediate error already dropped the adapter
    return starting;
  }

  function startPress(): void {
    press.start(onRaw);
  }

  /** On load the microphone may only be requested from a user gesture. */
  function startSoundOnFirstGesture(): void {
    const onGesture = (): void => {
      removeGestureListeners();
      if (usesMicrophone(settings.signalSource)) void ensureSoundStarted();
    };
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    removeGestureListeners = () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      removeGestureListeners = () => undefined;
    };
  }

  /** Stops the adapter and releases the microphone. */
  function stopSound(): void {
    removeGestureListeners();
    sound?.stop(); // releases the microphone
    sound = null;
    soundStarting = null;
  }

  // ----- motion source -----------------------------------------------------
  let motion: MotionAdapter | null = null;
  let motionStatus: MotionStatus = 'waiting';
  let motionView: PanelMotionViewHandle | null = null;
  let removeMotionGestureListeners = (): void => undefined;
  /** No reading this long after access was given: the device has no motion sensor. */
  const MOTION_SENSOR_WAIT_MS = 1500;

  const motionApi = (): MotionPermissionApi | undefined =>
    (globalThis as { DeviceMotionEvent?: MotionPermissionApi }).DeviceMotionEvent;

  // Each game start makes the phone's position the child's new rest (start) position (motion-rest.ts).
  const motionRest = createMotionRest();
  const onMotionRaw = (timestamp: number, on: boolean): void => {
    motionOn = on;
    ctl.onRaw(timestamp, on || pressOn);
    calibrationView?.pushMotionRaw(timestamp, on);
    if (motionRest.signal(performance.now(), on)) motion?.setStartPosition();
  };

  function setMotionStatus(next: MotionStatus): void {
    motionStatus = next;
    motionView?.refresh();
  }

  /** Starts listening to the phone's motion once access is given; reports a device with no sensor. */
  function startMotionAdapter(): void {
    if (motion !== null) return;
    const adapter = new MotionAdapter({
      target: window as unknown as ConstructorParameters<typeof MotionAdapter>[0]['target'],
      getTargetAngle: () => settings.motionAngle,
      onAngle: (angle) => {
        // Readings came after all (a slow sensor): the device has one.
        if (motionStatus !== 'ready') setMotionStatus('ready');
        motionView?.pushAngle(angle);
      },
    });
    motion = adapter;
    adapter.start(onMotionRaw);
    setMotionStatus('ready');
    setTimeout(() => {
      if (motion === adapter && !adapter.hasReadings) setMotionStatus('unsupported');
    }, MOTION_SENSOR_WAIT_MS);
  }

  /**
   * Asks for motion access (iOS needs it from a user gesture: the radio click, the panel's
   * "Enable motion" button or the first click or key on load), then starts the adapter.
   */
  let motionRequesting = false;
  function ensureMotionStarted(): void {
    if (motion !== null || motionRequesting) return;
    motionRequesting = true;
    removeMotionGestureListeners();
    void requestMotionPermission(motionApi()).then((permission) => {
      motionRequesting = false;
      if (signalMode !== 'motion') return;
      if (permission === 'granted') startMotionAdapter();
      else setMotionStatus(permission === 'denied' ? 'denied' : 'unsupported');
    });
  }

  /** On load in motion mode: start at once where no permission is needed, else on the first gesture. */
  function startMotionOnLoad(): void {
    const api = motionApi();
    if (api === undefined) {
      setMotionStatus('unsupported');
      return;
    }
    if (typeof api.requestPermission !== 'function') {
      startMotionAdapter();
      return;
    }
    const onGesture = (): void => {
      removeMotionGestureListeners();
      if (signalMode === 'motion') ensureMotionStarted();
    };
    window.addEventListener('pointerup', onGesture, true);
    window.addEventListener('keyup', onGesture, true);
    removeMotionGestureListeners = () => {
      window.removeEventListener('pointerup', onGesture, true);
      window.removeEventListener('keyup', onGesture, true);
      removeMotionGestureListeners = () => undefined;
    };
  }

  function stopMotion(): void {
    removeMotionGestureListeners();
    motion?.stop();
    motion = null;
    motionOn = false;
    setMotionStatus('waiting');
  }

  /** Switches the adapter that feeds the engine. The old source's signal is reported off. */
  function switchSource(mode: SignalSource): void {
    if (mode === signalMode) return;
    const from = signalMode;
    signalMode = mode;
    const at = performance.now();
    if (usesMicrophone(from)) stopSound();
    if (from === 'motion') stopMotion();
    if (usesMicrophone(mode)) {
      // Voice and blowing use different frame filters: a switch between them restarts the microphone.
      press.stop();
      pressOn = false;
      ctl.onRaw(at, false);
      void ensureSoundStarted();
    } else {
      ctl.onRaw(at, false);
      if (usesMicrophone(from)) startPress();
      if (mode === 'motion') ensureMotionStarted();
    }
  }

  /**
   * Applies new settings at once. repetitionTarget reaches the controller too,
   * which uses it only when it next creates a Game_Logic state (3.16).
   */
  function applySettings(requested: ConsoleSettings): void {
    const next = clampConsoleSettings(requested);
    const change = diffSettings(settings, next);
    if (!change.any) return;
    settings = next;
    if (panelState.settings !== next) panelState = { ...panelState, settings: next };
    ctl.updateSettings(next);
    if (change.language || change.highContrast || change.reducedMotion) {
      host.setViewSettings({
        language: next.language,
        highContrast: next.highContrast,
        reducedMotion: next.reducedMotion,
      });
    }
    if (change.volume) beeps.setVolume(next.volume / 100);
    if (change.signalSource) {
      // Levels measured for the voice do not fit blowing (and back): calibrate again for the new source.
      if (usesMicrophone(next.signalSource)) {
        soundGate = null;
        if (panelState.calibratedLevels !== null) panelState = { ...panelState, calibratedLevels: null };
      }
      switchSource(next.signalSource);
    }
    if (change.theme) host.setViewSettings({ theme: next.theme });
    if (change.bigScreen) {
      host.setViewSettings({ bigScreen: next.bigScreen });
      syncTheatre();
    }
    persistSettings(next, storage);
  }

  // Panel views: DOM only, appended to the canvas parent.
  const panelParent =
    host.game.canvas?.parentElement ??
    (typeof parent === 'string' ? document.getElementById(parent) : parent) ??
    document.body;
  panelView = createTherapistPanelView({
    parent: panelParent,
    getState: () => panelState,
    dispatch: dispatchPanel,
    onRequestSoundSource: () => void ensureSoundStarted(),
    onRequestMotionSource: () => ensureMotionStarted(),
  });
  calibrationView = createPanelCalibrationView({
    view: panelView,
    getState: () => panelState,
    dispatch: dispatchPanel,
    getSoundAdapter: () => sound,
    getFilters: () => ({
      acceptanceDelayMs: settings.acceptanceDelayMs,
      ignoreRepeatMs: settings.ignoreRepeatMs,
      holdThresholdMs: settings.holdThresholdMs,
    }),
    ensureSoundStarted,
    onGateChanged: (gate) => {
      soundGate = gate;
      sound?.setGateSettings(gate);
    },
  });
  linkView = createPanelLinkView({ view: panelView, dispatch: dispatchPanel });
  motionView = createPanelMotionView({
    view: panelView,
    getState: () => panelState,
    getStatus: () => motionStatus,
    onEnable: () => ensureMotionStarted(),
    onSetStart: () => motion?.setStartPosition(),
  });

  // ----- big screen -----------------------------------------------------------
  /** The TV fills the window while a game is on, when the big-screen setting is on. */
  function syncTheatre(): void {
    host.setTheatre(settings.bigScreen && shellScreen === 'playing');
  }
  toggleBigScreen = () => {
    const on = !settings.bigScreen;
    // The button press is a user gesture, so the browser may also go fullscreen (not on iPhone).
    if (on) requestPageFullscreen();
    else exitPageFullscreen();
    applySettings({ ...settings, bigScreen: on });
    panelView?.render(panelState);
  };

  onShellScreen = (screen) => {
    syncTheatre();
    if (screen === 'playing' && signalMode === 'motion' && motion !== null && motion.hasReadings) {
      if (motionRest.gameStarted(performance.now(), motionOn)) motion.setStartPosition();
    }
  };

  const removeTouchGuards = installTouchGuards();

  // When the microphone gets allowed in the browser's settings, go back to the microphone source.
  const stopMicWatch = watchMicrophonePermission(() => {
    if (panelView?.hasMicrophoneError() === true) panelView.retryMicrophone();
  });

  // The screen never sleeps while the console is open (a phone on the child's arm is never touched).
  const wakeLock = keepScreenAwake({
    wakeLock: (navigator as Navigator & { wakeLock?: WakeLockEnv['wakeLock'] }).wakeLock,
    document,
    window,
  });

  if (usesMicrophone(signalMode)) {
    // No microphone without a gesture: the first click or key starts it.
    startSoundOnFirstGesture();
  } else {
    startPress();
    if (signalMode === 'motion') startMotionOnLoad();
  }

  ctl.start(options.standaloneCartridgeId);

  // Sound mode on load without levels: open the panel on the wizard, asking to calibrate (8.1).
  if (needsCalibrationOnLoad(settings.signalSource, panelState.calibratedLevels)) openPanel();

  return {
    getSettings: () => settings,
    applySettings(next: ConsoleSettings): void {
      applySettings(next);
      panelView?.render(panelState);
    },
    destroy(): void {
      wakeLock.stop();
      stopMicWatch();
      removeTouchGuards();
      removeGestureListeners();
      press.stop();
      sound?.stop();
      stopMotion();
      motionView?.destroy();
      linkView?.destroy();
      calibrationView?.destroy();
      panelView?.destroy();
      unsubscribeSound();
      host.destroy();
    },
  };
}

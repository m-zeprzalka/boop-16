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
import { SoundAdapter } from '../adapters/sound-adapter';
import { OWN_SOUND_MARGIN_MS, SignalEngine } from '../engine/signal-engine';
import {
  clampConsoleSettings,
  encodeConsoleSettings,
  type ConsoleSettings,
  type SignalSource,
} from '../settings/console-settings';
import { resolveConsoleSettings, type ResolverContext } from '../settings/settings-resolver';
import { readStoredSettingsText, writeStoredSettingsText, type StorageLike } from '../settings/settings-store';
import { buildAddressWithQuery, diffSettings } from '../settings/settings-sync';
import { getSharedBeepPlayer } from './beep';
import { loadCartridgeModules, type ModuleLoaders } from './cartridge-loader';
import { createConsoleController, type ConsoleController } from './console-controller';
import { needsCalibrationOnLoad, computeGateForSensitivity } from './calibration-wizard';
import { buildShelf } from './discovery';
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
 * also count as a press: a click on a cartridge or a Space on a focused button
 * is a menu action, not a signal. (Requirement 5.8, 4.x)
 */
function isOwnControlEvent(event: Event): boolean {
  const target = event.target;
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
  // Input inside the therapist panel is never a game signal (the panel also stops it at its root).
  if (target.closest('.sk-panel') !== null) return true;
  if (target.closest('button') === null) return false;
  if (event.type.startsWith('key')) {
    const code = (event as KeyboardEvent).code;
    return code === 'Enter' || code === 'Space' || code === 'NumpadEnter';
  }
  return true;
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
      },
      onPickCartridge: (id) => controller?.pick(id),
      onPickHighlighted: () => controller?.pickHighlighted(),
      onMoveHighlight: (direction) => controller?.moveHighlight(direction),
      onEject: () => controller?.eject(),
      onSummaryDismiss: () => controller?.dismissSummary(),
      onPlayAgain: () => controller?.playAgain(),
      onHatchToggle: () => togglePanel(),
      // In press mode the PressAdapter already hears this click; in sound mode it is
      // the only way a pointer reaches the pipeline, as one press.
      onBlankPress: () => {
        if (signalMode === 'sound') controller?.directPress(performance.now());
      },
      onTransitionEnd: () => controller?.transitionEnded(),
      onFrame: (deltaMs) => controller?.frame(deltaMs, performance.now()),
    },
  });
  const scene = host.consoleScene;

  const ctl = createConsoleController({
    shelf,
    settings,
    view: scene,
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
    if (signalMode === 'sound') ctl.mute(startMs, startMs + durationMs + OWN_SOUND_MARGIN_MS);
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
  function fallBackToPress(): void {
    if (settings.signalSource !== 'sound') return;
    if (panelView === null || !panelView.isOpen()) scene.setNotice('sound.error');
    // Shows the microphone error in the panel and sets the source to press: the same path as
    // a change from the panel, which stops the microphone, restarts the press adapter and persists.
    if (panelView !== null) panelView.reportSoundError();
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
      if (settings.signalSource === 'sound') void ensureSoundStarted();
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

  const onMotionRaw = (timestamp: number, on: boolean): void => {
    motionOn = on;
    ctl.onRaw(timestamp, on || pressOn);
    calibrationView?.pushMotionRaw(timestamp, on);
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
    if (from === 'sound') stopSound();
    if (from === 'motion') stopMotion();
    if (mode === 'sound') {
      press.stop();
      pressOn = false;
      ctl.onRaw(at, false);
      void ensureSoundStarted();
    } else {
      ctl.onRaw(at, false);
      if (from === 'sound') startPress();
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
    if (change.signalSource) switchSource(next.signalSource);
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

  if (signalMode === 'sound') {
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

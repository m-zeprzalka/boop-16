/**
 * Boot: wires the console together in the browser.
 *
 *   signal source -> adapter -> SignalEngine -> (frame) -> dispatch -> scanner / shell / game
 *
 * Pure orchestration lives in console-controller.ts. Phaser lives in
 * phaser-host.ts and console-scene.ts and is loaded with a dynamic import(), so
 * this module can be re-exported from the public API without a static Phaser import.
 *
 * The settings panel (DOM views) opens from the options key. While it is open, console-controller.ts
 * keeps every signal away from the game path (signal-gate.ts).
 *
 * Nothing starts on its own: the panel never opens by itself, and the microphone, the
 * motion sensor and the camera listen only while a game is played with them
 * (`activeSignalSource`); on the games list a tap or a key is the only signal. The way to
 * play is chosen on the TV at the start of every game, and that click starts its source
 * (the microphone and the camera need the gesture). The face model is loaded only then.
 *
 * Requirements: 2.1, 2.4, 2.9, 2.10, 5.x, 6.4, 8.x, 12.5, 12.12, 12.13, 15.x, 16.2, 16.7; therapist-panel 1, 2, 3.20-3.24, 4.10, 4.13, 8.1, 8.9, 8.10, 13.
 */
import { FaceAdapter, type FaceAdapterError, type FaceStatus } from '../adapters/face-adapter';
import { MotionAdapter, requestMotionPermission, type MotionPermissionApi } from '../adapters/motion-adapter';
import { PressAdapter } from '../adapters/press-adapter';
import type { PressEventListener, PressEventLike, PressEventTarget } from '../adapters/press-adapter';
import type { GateSettings } from '../adapters/level-gate';
import { SoundAdapter, type SoundAdapterError } from '../adapters/sound-adapter';
import { OWN_SOUND_MARGIN_MS, SignalEngine } from '../engine/signal-engine';
import {
  clampConsoleSettings,
  decodeConsoleSettings,
  encodeConsoleSettings,
  usesMicrophone,
  type ConsoleSettings,
  type SignalSource,
} from '../settings/console-settings';
import { resolveConsoleSettings, type ResolverContext } from '../settings/settings-resolver';
import {
  readFaceCpu,
  readSeenTutorialsText,
  readStickerAlbumText,
  readStoredSettingsText,
  writeFaceCpu,
  writeSeenTutorialsText,
  writeStickerAlbumText,
  writeStoredSettingsText,
  type StorageLike,
} from '../settings/settings-store';
import { EMPTY_ALBUM, earnSticker, formatStickerAlbum, parseStickerAlbum, type StickerAlbum } from '../session/sticker-album';
import { ANIMAL_IDS } from '../art/stickers';
import { buildAddressWithQuery, diffSettings } from '../settings/settings-sync';
import { getSharedBeepPlayer } from './beep';
import { loadCartridgeModules, type ModuleLoaders } from './cartridge-loader';
import { createConsoleController, type ConsoleController, type ControllerView } from './console-controller';
import { computeGateForSensitivity, defaultGateForSensitivity, soundErrorKey } from './calibration-wizard';
import { activeSignalSource, controlOptions, isNavigationKey } from './control-choice';
import { addSeenTutorial, formatSeenTutorials, parseSeenTutorials, tutorialText } from './tutorial';
import {
  READ_ALOUD_LABEL,
  SPEECH_MUTE_AHEAD_MS,
  createReadAloud,
  readAloudState,
  readAloudText,
  type ReadAloudState,
  type SpeechSynthesisLike,
  type UtteranceLike,
} from './read-aloud';
import { buildShelf } from './discovery';
import { createMotionRest } from './motion-rest';
import { isOwnControl } from './own-control';
import { TOUCH_GUARD_CSS } from './touch-guards';
import type { ShellScreen } from './shell-flow';
import { keepScreenAwake, type WakeLockEnv } from './wake-lock';
import { createPanelCalibrationView, type PanelCalibrationViewHandle } from './panel-calibration-view';
import { createPanelLinkView, type PanelLinkViewHandle } from './panel-link-view';
import { createPanelMotionView, type MotionStatus, type PanelMotionViewHandle } from './panel-motion-view';
import { createPanelFaceView, type PanelFaceViewHandle } from './panel-face-view';
import { cameraMayExist, openFaceCamera, watchCameras, type FaceVideoCamera } from './face-camera';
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

/**
 * `window` as a PressEventTarget that leaves out events on the console's own buttons and,
 * while a menu is shown, the keys that move between buttons (arrows, Tab): choosing with the
 * keyboard never counts as a signal. Only their keydown is left out, so a key held from a
 * game into a menu still gets its release.
 */
function createPressTarget(menuShown: () => boolean): PressEventTarget {
  const wrapped = new Map<PressEventListener, EventListener>();
  return {
    addEventListener(type, listener): void {
      const wrapper: EventListener = (event) => {
        if (isOwnControlEvent(event)) return;
        if (event.type === 'keydown' && menuShown() && isNavigationKey((event as KeyboardEvent).code)) return;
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

/** The browser's reduced-motion wish. The browser's language is not read: English is the default. */
function readContext(): ResolverContext {
  const prefersReducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { prefersReducedMotion };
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
  /** The source that feeds the signal engine now (a tap or a key on every menu; see syncSource). */
  let signalMode: SignalSource = 'press';
  let shellScreen: ShellScreen = 'home';
  let onShellScreen = (_screen: ShellScreen): void => undefined;
  let toggleBigScreen = (): void => undefined;
  let readAloudKey = (): void => undefined;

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
        scanning: settings.scanning,
        faceGesture: settings.faceGesture,
      },
      onPickCartridge: (id) => controller?.pick(id),
      onPickHighlighted: () => controller?.pickHighlighted(),
      onMoveHighlight: (direction) => controller?.moveHighlight(direction),
      onFocusCartridge: (index) => controller?.focusCartridge(index),
      onChooseControl: (source) => controller?.chooseControl(source),
      onEject: () => controller?.eject(),
      onSummaryDismiss: () => controller?.dismissSummary(),
      onPlayAgain: () => controller?.playAgain(),
      onBackToGames: () => controller?.backToGames(),
      onHatchToggle: () => togglePanel(),
      onBigScreenToggle: () => toggleBigScreen(),
      onReadAloud: () => readAloudKey(),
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

  // The sticker album, kept on this device only (the settings store): a finished game adds a sticker.
  let album: StickerAlbum = parseStickerAlbum(readStickerAlbumText(storage));
  const saveAlbum = (next: StickerAlbum): void => {
    album = next;
    writeStickerAlbumText(storage, formatStickerAlbum(next));
    scene.setAlbum(next);
    panelView?.render(panelState);
  };
  scene.setAlbum(album);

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
    setSummary: (summary, targetReached, choiceIndex) => scene.setSummary(summary, targetReached, choiceIndex),
    setCompletion: (completion) => scene.setCompletion(completion),
    setPanelOpen: (open) => scene.setPanelOpen(open),
    skipTransition: () => scene.skipTransition(),
    setControlChoice: (choice) => scene.setControlChoice(choice),
    setTutorial: (tutorial) => scene.setTutorial(tutorial),
  };

  // Phone movement is offered only on a touch device with a motion sensor, when it is turned on.
  const touchDevice = typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
  const motionSensor = (globalThis as { DeviceMotionEvent?: unknown }).DeviceMotionEvent !== undefined;
  // The face is offered where there is a camera (known a moment after load; a camera plugged in later counts too).
  let cameraAvailable = false;
  const checkCameras = (): void => {
    void cameraMayExist().then((found) => {
      cameraAvailable = found;
    });
  };
  checkCameras();
  const stopCameraWatch = watchCameras(checkCameras);
  const seenTutorials = (): readonly string[] => parseSeenTutorials(readSeenTutorialsText(storage));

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
    controlOptions: () =>
      controlOptions({ motionControl: settings.motionControl, touch: touchDevice, motionSensor, camera: cameraAvailable }),
    // Inside the click (or key) that chose: the choice is kept for next time, and the
    // game's screen change then starts its source (syncSource) in the same gesture.
    onControlChosen: (source) => {
      applySettings({ ...settings, signalSource: source });
      panelView?.render(panelState);
    },
    tutorialSeen: (id) => seenTutorials().includes(id),
    markTutorialSeen: (id) => writeSeenTutorialsText(storage, formatSeenTutorials(addSeenTutorial(seenTutorials(), id))),
    // A finished game: a new sticker for the album (a random one of those still missing).
    earnSticker: () => {
      const earned = earnSticker(album, Math.random());
      if (earned.sticker !== null) saveAlbum(earned.album);
      return earned.sticker;
    },
  });
  controller = ctl;

  // The app's own sound and the voice (15.9): the microphone runs with echo cancellation, and
  // while the app plays a sound (plus OWN_SOUND_MARGIN_MS) the voice gate is raised (ducking,
  // `duckedGateSettings`) instead of muting the engine, so a child can speak over the Music Box
  // while the music itself does not count. The engine is never muted for a tap or a key.
  // No background music is played at all (15.7).
  const beeps = getSharedBeepPlayer();
  beeps.setVolume(settings.volume / 100);
  /** The latest own-sound window, so a microphone that starts during a sound is ducked too. */
  let ownSound: { start: number; end: number } | null = null;
  const unsubscribeSound = beeps.onSound(({ startMs, durationMs }) => {
    const end = startMs + durationMs + OWN_SOUND_MARGIN_MS;
    ownSound = ownSound !== null && startMs <= ownSound.end ? { start: Math.min(ownSound.start, startMs), end: Math.max(ownSound.end, end) } : { start: startMs, end };
    sound?.duck(startMs, end);
  });

  // ----- reading the instructions aloud --------------------------------------------
  // Only on a click on the read-aloud key, with a voice of the console's language that runs on
  // the device (read-aloud.ts). While the app speaks (from the click to the utterance's end or
  // error event) the voice signal is kept off: the engine is muted in voice mode, renewed while
  // it speaks, then for OWN_SOUND_MARGIN_MS. The camera (the face) cannot hear the speech, so the
  // face is never muted. Speech is louder than the soft game sounds and may
  // not pass through the microphone's echo cancellation, so the gate is not just raised here.
  const synth = (globalThis as { speechSynthesis?: SpeechSynthesisLike }).speechSynthesis;
  const Utterance = (globalThis as { SpeechSynthesisUtterance?: new (text: string) => UtteranceLike }).SpeechSynthesisUtterance;
  const muteForSpeech = (aheadMs: number): void => {
    if (signalMode !== 'sound') return;
    const now = performance.now();
    ctl.mute(now, now + aheadMs);
  };
  let shownReadAloud: ReadAloudState | null = null;
  let syncReadAloud = (): void => undefined;
  const reader = createReadAloud({
    synth: Utterance === undefined ? undefined : synth,
    createUtterance: (text) => new (Utterance as new (text: string) => UtteranceLike)(text),
    now: () => performance.now(),
    onSpeakingChange: (speaking) => {
      muteForSpeech(speaking ? SPEECH_MUTE_AHEAD_MS : OWN_SOUND_MARGIN_MS);
      syncReadAloud();
    },
    onSpeakingTick: () => muteForSpeech(SPEECH_MUTE_AHEAD_MS),
    onVoicesChange: () => syncReadAloud(),
  });
  syncReadAloud = () => {
    const state = readAloudState(reader.hasVoice(settings.language), reader.speaking, settings.volume);
    if (state === shownReadAloud) return;
    shownReadAloud = state;
    scene.setReadAloud(state);
  };
  /** How long the note of an unavailable read-aloud key stays. */
  const READ_NOTE_MS = 5000;
  readAloudKey = () => {
    if (reader.speaking) {
      reader.stop();
      return;
    }
    const state = readAloudState(reader.hasVoice(settings.language), false, settings.volume);
    if (state !== 'ready') {
      showNotice(READ_ALOUD_LABEL[state], READ_NOTE_MS);
      return;
    }
    const manifest = shelf.find((entry) => entry.manifest.id === ctl.shell.cartridgeId)?.manifest;
    const sentence = tutorialText(manifest, settings.signalSource, settings.language, settings.faceGesture);
    reader.speak(readAloudText(sentence, ctl.sayPrompt, settings.language), settings.language, settings.volume);
  };
  syncReadAloud();

  // Signal source (15.1 - 15.4). In motion and face mode the press adapter stays active too: the
  // engine hears the signal on while the key (or tap) or the tilt or the face gesture is on
  // (motion-adapter 2.3, face-adapter 2.7).
  const press = new PressAdapter({ target: createPressTarget(() => ctl.menuShown) });
  let pressRunning = false;
  let pressOn = false;
  let motionOn = false;
  let faceOn = false;
  const onRaw = (timestamp: number, on: boolean): void => {
    pressOn = on;
    ctl.onRaw(timestamp, on || (signalMode === 'motion' && motionOn) || (signalMode === 'face' && faceOn));
  };
  let sound: SoundAdapter | null = null;
  let soundStarting: Promise<void> | null = null;
  // Calibration levels live in panelState.calibratedLevels and the Gate here: memory only,
  // never in the URL, the Settings_Store or any other storage (therapist-panel 8.9).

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
    if (panelState.settings !== before.settings) {
      applySettings(panelState.settings);
    }
    syncPanelGate();
    if (event.type === 'close' && before.screen === 'open') afterPanelClosed();
  }

  function openPanel(): void {
    if (panelView === null || !acceptsGameSignals(panelState)) return;
    dispatchPanel({ type: 'open', nowMs: performance.now() });
    panelView.render(panelState);
  }

  function togglePanel(): void {
    if (acceptsGameSignals(panelState)) openPanel();
  }

  /** The settings closed: whatever the calibration or the motion test started stops unless a game needs it. */
  function afterPanelClosed(): void {
    syncSource();
  }

  // ----- notices -------------------------------------------------------------
  /** How long a notice (the short microphone message) stays on the screen. */
  const NOTICE_MS = 8000;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  function clearNotice(): void {
    if (noticeTimer !== null) clearTimeout(noticeTimer);
    noticeTimer = null;
    scene.setNotice(null);
  }
  /** Shows a short notice, then takes it away again (it never covers the game for long). */
  function showNotice(key: string, ms = NOTICE_MS): void {
    clearNotice();
    scene.setNotice(key);
    noticeTimer = setTimeout(clearNotice, ms);
  }

  // ----- sound source ------------------------------------------------------
  function fallBackToPress(error?: SoundAdapterError): void {
    const key = soundErrorKey(error?.reason);
    // The calibration in the settings asked for the microphone: the settings show the error.
    if (!usesMicrophone(settings.signalSource) || !usesMicrophone(signalMode)) {
      panelView?.reportSoundError(key, error?.name, error?.reason, false);
      return;
    }
    // A short, clear line on the screen; the full reason and the steps to turn the microphone
    // on wait in the settings (the gear). The game goes on with tapping.
    if (panelView === null || !panelView.isOpen()) showNotice('sound.error.short');
    // Shows the microphone error in the panel and sets the way to play to tapping: the same path
    // as a change from the panel, which stops the microphone, restarts the press adapter and persists.
    if (panelView !== null) panelView.reportSoundError(key, error?.name, error?.reason);
    else applySettings({ ...settings, signalSource: 'press' });
  }

  function currentSoundGate(): GateSettings | undefined {
    const levels = panelState.calibratedLevels;
    if (levels !== null) return computeGateForSensitivity(levels, settings.sensitivity);
    // No calibration: the sensitivity still sets how loud a sound must be.
    return defaultGateForSensitivity(settings.sensitivity);
  }

  const onSoundRaw = (timestamp: number, on: boolean): void => {
    ctl.onRaw(timestamp, on);
    calibrationView?.pushSoundRaw(timestamp, on);
  };

  /**
   * Starts the Sound_Adapter unless it already runs. Must be called from a user gesture
   * (the Voice button of "How do you want to play?", Play again, or the calibration's start button).
   */
  function ensureSoundStarted(): Promise<void> {
    if (sound !== null && soundStarting !== null) return soundStarting;
    const adapter = new SoundAdapter({
      onError: fallBackToPress,
      onLevel: (level) => calibrationView?.pushLevel(level),
      initialGate: currentSoundGate(),
    });
    sound = adapter;
    const starting = adapter.start(onSoundRaw);
    if (ownSound !== null) adapter.duck(ownSound.start, ownSound.end);
    soundStarting = sound === adapter ? starting : null; // an immediate error already dropped the adapter
    return starting;
  }

  function startPress(): void {
    if (pressRunning) return;
    pressRunning = true;
    press.start(onRaw);
  }

  function stopPress(): void {
    if (!pressRunning) return;
    pressRunning = false;
    press.stop();
    pressOn = false;
  }

  /** Stops the adapter and releases the microphone. */
  function stopSound(): void {
    if (sound === null) return;
    sound.stop(); // releases the microphone
    sound = null;
    soundStarting = null;
  }

  // ----- motion source -----------------------------------------------------
  let motion: MotionAdapter | null = null;
  let motionStatus: MotionStatus = 'waiting';
  let motionView: PanelMotionViewHandle | null = null;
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
   * Asks for motion access (iOS needs it from a user gesture: the Move button of "How do you
   * want to play?" or the settings' "Turn on the motion sensor" button), then starts the adapter.
   */
  let motionRequesting = false;
  function ensureMotionStarted(): void {
    if (motion !== null || motionRequesting) return;
    motionRequesting = true;
    void requestMotionPermission(motionApi()).then((permission) => {
      motionRequesting = false;
      if (signalMode !== 'motion' && acceptsGameSignals(panelState)) return;
      if (permission === 'granted') startMotionAdapter();
      else setMotionStatus(permission === 'denied' ? 'denied' : 'unsupported');
    });
  }

  function stopMotion(): void {
    if (motion === null) return;
    motion.stop();
    motion = null;
    motionOn = false;
    setMotionStatus('waiting');
  }

  // ----- face source (the front camera and the on-device face model) -----------
  let face: FaceAdapter | null = null;
  let faceCamera: FaceVideoCamera | null = null;
  /** What the preview shows before the first reading: the camera opening, the model loading, running. */
  let faceFeedStatus: FaceStatus | null = null;
  let faceView: PanelFaceViewHandle | null = null;

  const onFaceRaw = (timestamp: number, on: boolean): void => {
    faceOn = on;
    ctl.onRaw(timestamp, on || pressOn);
  };

  /** Tells the scene's face preview where the face stands (only on a real change: never once a frame). */
  function pushFaceFeed(): void {
    scene.setFaceView(face === null || faceFeedStatus === null ? null : { status: faceFeedStatus, video: faceCamera?.frame ?? null });
  }

  /** The face could not start: a short notice, the reason and its help in the settings, and back to tapping. */
  function faceFailed(error: FaceAdapterError): void {
    face = null;
    faceOn = false;
    faceCamera = null;
    faceFeedStatus = null;
    pushFaceFeed();
    const detail = [error.name, error.message].filter((part) => part !== undefined).join(': ');
    faceView?.reportError(error.reason, detail === '' ? undefined : detail);
    console.warn('The face stopped:', error);
    if (settings.signalSource !== 'face') return;
    // The camera did start when the model fails: the notice says what really failed.
    if (panelView === null || !panelView.isOpen()) showNotice(error.reason === 'model' ? 'face.error.model.short' : 'face.error.short');
    // The same path as a change in the settings: the press adapter alone, persisted.
    dispatchPanel({ type: 'settingChanged', field: 'signalSource', value: 'press' });
    panelView?.render(panelState);
  }

  /**
   * Opens the camera (inside the click that chose Face: the browser's prompt needs the gesture)
   * and loads the face model at the same time, the first time from this site's `face/` folder.
   */
  function ensureFaceStarted(): void {
    if (face !== null) return;
    faceView?.clearError();
    const adapter = new FaceAdapter({
      openCamera: () =>
        openFaceCamera().then((camera) => {
          if (face === adapter) faceCamera = camera;
          return camera;
        }),
      loadDetector: () =>
        import('./face-landmarker').then((module) =>
          module.loadFaceLandmarker(`${import.meta.env.BASE_URL}face`, {
            // A phone whose GPU failed on the frames once starts on the CPU from then on.
            preferCpu: readFaceCpu(storage),
            onMoveToCpu: () => {
              writeFaceCpu(storage);
              // "Getting ready…" while the CPU model is made, not "Move into the camera view".
              if (face === null) return;
              faceFeedStatus = 'loading';
              pushFaceFeed();
            },
            onCpuReady: () => {
              if (face === null || faceFeedStatus !== 'loading') return;
              faceFeedStatus = 'searching';
              pushFaceFeed();
            },
          }),
        ),
      getGesture: () => settings.faceGesture,
      getSensitivity: () => settings.faceSensitivity,
      onStatus: (status) => {
        if (face !== adapter) return;
        // Found or not changes with every frame: the preview follows that from the readings.
        const next: FaceStatus = status === 'found' ? 'searching' : status;
        if (next === faceFeedStatus) return;
        faceFeedStatus = next;
        pushFaceFeed();
      },
      onReading: (reading) => {
        if (face === adapter) scene.pushFaceReading(reading);
      },
      onError: (error) => {
        if (face === adapter) faceFailed(error);
      },
    });
    face = adapter;
    faceFeedStatus = 'starting';
    pushFaceFeed();
    void adapter.start(onFaceRaw);
  }

  /** Turns the camera off (its light goes out); the model stays loaded for the next game. */
  function stopFace(): void {
    if (face === null) return;
    const adapter = face;
    face = null;
    adapter.stop();
    faceOn = false;
    faceCamera = null;
    faceFeedStatus = null;
    pushFaceFeed();
  }

  // No camera frames come while the page is hidden: the face signal goes off then.
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') face?.release(performance.now());
  };
  document.addEventListener('visibilitychange', onVisibility);

  /**
   * Starts and stops the signal sources for the screen (`activeSignalSource`): the chosen way
   * of playing during a game, a tap or a key everywhere else. The microphone, the motion
   * sensor and the camera never run on the games list. While the settings are open the
   * calibration and the motion test may keep them on; they stop when the settings close. The
   * old source's signal is reported off.
   */
  function syncSource(): void {
    const mode = activeSignalSource(shellScreen, settings);
    // The panel state (not the view): it is already closed when its close is handled.
    const tools = !acceptsGameSignals(panelState);
    if (mode !== signalMode) {
      signalMode = mode;
      pressOn = false;
      motionOn = false;
      faceOn = false;
      ctl.onRaw(performance.now(), false);
    }
    if (mode === 'sound') {
      stopPress();
      void ensureSoundStarted();
    } else {
      startPress();
      if (!tools) stopSound();
    }
    if (mode === 'motion') ensureMotionStarted();
    else if (!tools) stopMotion();
    if (mode === 'face') ensureFaceStarted();
    else stopFace();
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
    // A new language reads with another voice: what was being read stops.
    if (change.language) reader.stop();
    if (change.language || change.volume) syncReadAloud();
    if (change.signalSource || change.scanning) syncSource();
    if (change.theme) host.setViewSettings({ theme: next.theme });
    if (change.face) host.setViewSettings({ faceGesture: next.faceGesture });
    if (change.scanning) host.setViewSettings({ scanning: next.scanning });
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
    // "Try the microphone again": the voice is the way to play again; it listens once a game is on.
    onRequestSoundSource: () => syncSource(),
    getDefaults: () => decodeConsoleSettings('', readContext()),
    getAlbumCount: () => ({ count: album.length, total: ANIMAL_IDS.length }),
    onClearAlbum: () => saveAlbum(EMPTY_ALBUM),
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

  faceView = createPanelFaceView({
    view: panelView,
    getState: () => panelState,
    // "Try the camera again" (a click): the face is the way to play again; it starts once a game is on.
    onRetry: () => {
      dispatchPanel({ type: 'settingChanged', field: 'signalSource', value: 'face' });
      panelView?.render(panelState);
      syncSource();
    },
  });

  // ----- big screen -----------------------------------------------------------
  /** The TV fills the window from "How do you want to play?" to the end of the game, when the big-screen setting is on. */
  function syncTheatre(): void {
    host.setTheatre(settings.bigScreen && (shellScreen === 'choosing' || shellScreen === 'playing'));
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
    // A microphone notice belongs to the game it happened in, and so does reading its instructions.
    if (screen !== 'playing') {
      clearNotice();
      reader.stop();
    }
    syncSource();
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

  // On the games list only a tap or a key is a signal: no microphone, no motion sensor, no panel.
  startPress();

  ctl.start(options.standaloneCartridgeId);

  return {
    getSettings: () => settings,
    applySettings(next: ConsoleSettings): void {
      applySettings(next);
      panelView?.render(panelState);
    },
    destroy(): void {
      clearNotice();
      reader.destroy();
      wakeLock.stop();
      stopMicWatch();
      removeTouchGuards();
      stopPress();
      sound?.stop();
      stopMotion();
      stopFace();
      stopCameraWatch();
      document.removeEventListener('visibilitychange', onVisibility);
      faceView?.destroy();
      motionView?.destroy();
      linkView?.destroy();
      calibrationView?.destroy();
      panelView?.destroy();
      unsubscribeSound();
      host.destroy();
    },
  };
}

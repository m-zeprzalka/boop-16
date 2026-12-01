import type { ConsoleSettings } from './console-settings';

/** Which groups of settings differ between two Console_Settings. Pure. */
export interface SettingsChange {
  readonly any: boolean;
  /** acceptanceDelayMs, ignoreRepeatMs or holdThresholdMs */
  readonly filters: boolean;
  readonly scanInterval: boolean;
  readonly repetitionTarget: boolean;
  readonly language: boolean;
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
  readonly volume: boolean;
  readonly signalSource: boolean;
  readonly sensitivity: boolean;
  readonly stepReveal: boolean;
  readonly motionAngle: boolean;
  readonly timingWindow: boolean;
  readonly bigScreen: boolean;
  readonly theme: boolean;
  /** One-switch scanning turned on or off. */
  readonly scanning: boolean;
  /** Phone movement offered as a way to play, or not. */
  readonly motionControl: boolean;
  /** repetitionsAuto, gameSpeed or song: settings a game reads when it starts. */
  readonly gameOptions: boolean;
  /** The face gesture or the face sensitivity (the face source reads them on every frame). */
  readonly face: boolean;
}

/** Compares two settings field by field. */
export function diffSettings(prev: ConsoleSettings, next: ConsoleSettings): SettingsChange {
  const filters =
    prev.acceptanceDelayMs !== next.acceptanceDelayMs ||
    prev.ignoreRepeatMs !== next.ignoreRepeatMs ||
    prev.holdThresholdMs !== next.holdThresholdMs;
  const scanInterval = prev.scanIntervalMs !== next.scanIntervalMs;
  const repetitionTarget = prev.repetitionTarget !== next.repetitionTarget;
  const language = prev.language !== next.language;
  const highContrast = prev.highContrast !== next.highContrast;
  const reducedMotion = prev.reducedMotion !== next.reducedMotion;
  const volume = prev.volume !== next.volume;
  const signalSource = prev.signalSource !== next.signalSource;
  const sensitivity = prev.sensitivity !== next.sensitivity;
  const stepReveal = prev.stepReveal !== next.stepReveal;
  const motionAngle = prev.motionAngle !== next.motionAngle;
  const timingWindow = prev.timingWindow !== next.timingWindow;
  const bigScreen = prev.bigScreen !== next.bigScreen;
  const theme = prev.theme !== next.theme;
  const scanning = prev.scanning !== next.scanning;
  const motionControl = prev.motionControl !== next.motionControl;
  const gameOptions =
    prev.repetitionsAuto !== next.repetitionsAuto || prev.gameSpeed !== next.gameSpeed || prev.song !== next.song;
  const face = prev.faceGesture !== next.faceGesture || prev.faceSensitivity !== next.faceSensitivity;
  return {
    any:
      filters || scanInterval || repetitionTarget || language || highContrast ||
      reducedMotion || volume || signalSource || sensitivity || stepReveal || motionAngle || timingWindow ||
      bigScreen || theme || scanning || motionControl || gameOptions || face,
    filters,
    scanInterval,
    repetitionTarget,
    language,
    highContrast,
    reducedMotion,
    volume,
    signalSource,
    sensitivity,
    stepReveal,
    motionAngle,
    timingWindow,
    bigScreen,
    theme,
    scanning,
    motionControl,
    gameOptions,
    face,
  };
}

/**
 * The address to show after a settings change: the same path and hash, with
 * the query replaced by `query` (no leading "?"). Pure.
 */
export function buildAddressWithQuery(pathname: string, query: string, hash: string): string {
  return `${pathname}?${query}${hash}`;
}

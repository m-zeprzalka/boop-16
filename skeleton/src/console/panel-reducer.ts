import { FACE_GESTURES } from '../adapters/face-gate';
import { SIGNAL_SOURCES, SONG_IDS, clampConsoleSettings, STEP_REVEAL_VALUES, type ConsoleSettings } from '../settings/console-settings';
import { pushLogEntry } from '../session/event-log';

/** Pure therapist-panel state machine. No Phaser, no DOM. */

export type PanelScreen = 'closed' | 'open';

export interface TestAreaEntry {
  readonly kind: 'press' | 'hold';
  readonly atMs: number; // time since the Test_Area was opened/reset
}

export type CalibrationUiPhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running'; readonly phase: 'silence' | 'sound'; readonly progress: number }
  | { readonly kind: 'success' }
  | { readonly kind: 'failure'; readonly reason: 'insufficient-separation' | 'insufficient-samples' };

export interface PanelState {
  readonly screen: PanelScreen;
  readonly settings: ConsoleSettings;
  readonly calibration: CalibrationUiPhase;
  readonly calibratedLevels: { readonly silenceLevel: number; readonly soundLevel: number } | null;
  readonly linkCopyStatus: 'idle' | 'copied' | 'failed';
  readonly testArea: readonly TestAreaEntry[];
  readonly testAreaOpenedAtMs: number;
  readonly rawSignalOn: boolean;
}

export type PanelEvent =
  | { readonly type: 'open'; readonly nowMs: number }
  | { readonly type: 'close' }
  | {
      readonly type: 'settingChanged';
      readonly field: keyof ConsoleSettings;
      readonly value: ConsoleSettings[keyof ConsoleSettings];
    }
  /** "Reset to default settings", confirmed: every setting takes the given default value. */
  | { readonly type: 'settingsReset'; readonly defaults: ConsoleSettings }
  /** "Undo": the settings go back to the given ones (the settings before the last change, `panel-undo.ts`). */
  | { readonly type: 'settingsUndone'; readonly settings: ConsoleSettings }
  | { readonly type: 'calibrationStarted' }
  | { readonly type: 'calibrationProgress'; readonly phase: 'silence' | 'sound'; readonly progress: number }
  | { readonly type: 'calibrationFinished'; readonly silenceLevel: number; readonly soundLevel: number }
  | { readonly type: 'calibrationFailed'; readonly reason: 'insufficient-separation' | 'insufficient-samples' }
  | { readonly type: 'linkCopied' }
  | { readonly type: 'linkCopyFailed' }
  | { readonly type: 'testEntryAdded'; readonly entry: TestAreaEntry }
  | { readonly type: 'testReset'; readonly nowMs: number }
  | { readonly type: 'rawSignalChanged'; readonly on: boolean };

export const TEST_AREA_MAX_ENTRIES = 10;

export function createPanelState(settings: ConsoleSettings): PanelState {
  return {
    screen: 'closed',
    settings: clampConsoleSettings(settings),
    calibration: { kind: 'idle' },
    calibratedLevels: null,
    linkCopyStatus: 'idle',
    testArea: [],
    testAreaOpenedAtMs: 0,
    rawSignalOn: false,
  };
}

/** True exactly when the panel is closed. */
export function acceptsGameSignals(state: PanelState): boolean {
  return state.screen === 'closed';
}

const BOOLEAN_FIELDS: ReadonlySet<string> = new Set([
  'highContrast',
  'reducedMotion',
  'bigScreen',
  'repetitionsAuto',
  'scanning',
  'motionControl',
]);
const NUMBER_FIELDS: ReadonlySet<string> = new Set([
  'gameSpeed',
  'scanIntervalMs',
  'repetitionTarget',
  'acceptanceDelayMs',
  'ignoreRepeatMs',
  'holdThresholdMs',
  'volume',
  'sensitivity',
  'motionAngle',
  'timingWindow',
  'faceSensitivity',
]);
/** String fields and the values each accepts. */
const STRING_FIELDS: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
  ['signalSource', SIGNAL_SOURCES],
  ['faceGesture', FACE_GESTURES],
  ['theme', ['night', 'day']],
  ['song', SONG_IDS],
  ['language', ['en', 'pl']],
  ['stepReveal', STEP_REVEAL_VALUES],
]);

/** Replaces one field with a clamped value. An invalid value or unknown field keeps the current settings. */
function applySettingChange(settings: ConsoleSettings, field: string, value: unknown): ConsoleSettings {
  let valid = false;
  const allowed = STRING_FIELDS.get(field);
  if (allowed !== undefined) valid = typeof value === 'string' && allowed.includes(value);
  else if (BOOLEAN_FIELDS.has(field)) valid = typeof value === 'boolean';
  else if (NUMBER_FIELDS.has(field)) valid = typeof value === 'number' && !Number.isNaN(value);
  if (!valid) return settings;
  // Setting the number of repetitions sets a length of the therapist's own: no longer automatic.
  const extra = field === 'repetitionTarget' ? { repetitionsAuto: false } : {};
  return clampConsoleSettings({ ...settings, [field]: value, ...extra } as ConsoleSettings);
}

function clampProgress(progress: number): number {
  if (!(progress > 0)) return 0; // also maps NaN to 0
  return progress > 1 ? 1 : progress;
}

export function reducePanel(state: PanelState, event: PanelEvent): PanelState {
  const open = state.screen === 'open';
  switch (event.type) {
    case 'open':
      if (open) return state;
      return {
        ...state,
        screen: 'open',
        testArea: [],
        testAreaOpenedAtMs: event.nowMs,
      };
    case 'close':
      if (!open && state.calibration.kind !== 'running') return state;
      return {
        ...state,
        screen: 'closed',
        calibration: state.calibration.kind === 'running' ? { kind: 'idle' } : state.calibration,
      };
    case 'settingChanged': {
      const settings = applySettingChange(state.settings, event.field, event.value);
      return settings === state.settings ? state : { ...state, settings };
    }
    case 'settingsReset': {
      const settings = clampConsoleSettings(event.defaults);
      return { ...state, settings };
    }
    case 'settingsUndone': {
      const settings = clampConsoleSettings(event.settings);
      return { ...state, settings };
    }
    case 'calibrationStarted':
      if (!open) return state;
      return { ...state, calibration: { kind: 'running', phase: 'silence', progress: 0 } };
    case 'calibrationProgress':
      if (!open || state.calibration.kind !== 'running') return state;
      return {
        ...state,
        calibration: { kind: 'running', phase: event.phase, progress: clampProgress(event.progress) },
      };
    case 'calibrationFinished':
      if (!open || state.calibration.kind !== 'running') return state;
      if (!Number.isFinite(event.silenceLevel) || !Number.isFinite(event.soundLevel)) return state;
      return {
        ...state,
        calibration: { kind: 'success' },
        calibratedLevels: { silenceLevel: event.silenceLevel, soundLevel: event.soundLevel },
      };
    case 'calibrationFailed':
      if (!open || state.calibration.kind !== 'running') return state;
      return { ...state, calibration: { kind: 'failure', reason: event.reason } };
    case 'linkCopied':
      if (!open) return state;
      return { ...state, linkCopyStatus: 'copied' };
    case 'linkCopyFailed':
      if (!open) return state;
      return { ...state, linkCopyStatus: 'failed' };
    case 'testEntryAdded':
      if (!open) return state;
      return { ...state, testArea: pushLogEntry(state.testArea, event.entry, TEST_AREA_MAX_ENTRIES) };
    case 'testReset':
      if (!open) return state;
      return { ...state, testArea: [], testAreaOpenedAtMs: event.nowMs };
    case 'rawSignalChanged':
      if (state.rawSignalOn === event.on) return state;
      return { ...state, rawSignalOn: event.on };
    default:
      return state;
  }
}

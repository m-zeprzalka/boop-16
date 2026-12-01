/**
 * The ways to play and when each signal source listens. Pure: no DOM, no Phaser.
 *
 * - `controlOptions`: the buttons of "How do you want to play?": tap or a key and the
 *   voice always; phone movement only when the therapist turned it on (Advanced) and
 *   the device is a touch device with a motion sensor; the face (a gesture seen by the
 *   front camera) wherever there is a camera.
 * - `preselectedControl`: the button that starts focused: the way the child played last.
 * - `activeSignalSource`: the source that feeds the signal engine on each screen. The
 *   microphone, the motion sensor and the camera listen only during a game (and on the
 *   summary with one-switch scanning on, so the child can choose there); on the games
 *   list and on "How do you want to play?" only a tap or a key is a signal.
 */
import type { ConsoleSettings, SignalSource } from '../settings/console-settings';
import type { ShellScreen } from './shell-flow';

/** What the device can do (read once by boot from the browser). */
export interface ControlEnvironment {
  /** The therapist turned phone movement on (`ConsoleSettings.motionControl`). */
  readonly motionControl: boolean;
  /** A touch screen (a phone or a tablet). */
  readonly touch: boolean;
  /** The browser has a motion sensor API (DeviceMotionEvent). */
  readonly motionSensor: boolean;
  /** The browser has the camera API, WebAssembly and a camera (`cameraMayExist`). Missing: no camera. */
  readonly camera?: boolean;
}

/** True when phone movement can be offered as a way to play. */
export function motionAvailable(env: ControlEnvironment): boolean {
  return env.motionControl === true && env.touch === true && env.motionSensor === true;
}

/** True when the face can be offered as a way to play: there is a camera. */
export function faceAvailable(env: ControlEnvironment): boolean {
  return env.camera === true;
}

/** The ways to play on the choice screen, in their order on the TV: Tap, Voice, then Move and Face where offered. */
export function controlOptions(env: ControlEnvironment): readonly SignalSource[] {
  const options: SignalSource[] = ['press', 'sound'];
  if (motionAvailable(env)) options.push('motion');
  if (faceAvailable(env)) options.push('face');
  return options;
}

/** Index of the option that starts focused: the last way of playing when it is offered, else the first. */
export function preselectedControl(options: readonly SignalSource[], last: SignalSource): number {
  const index = options.indexOf(last);
  return index >= 0 ? index : 0;
}

/**
 * The source that listens on `screen`. Only a game (Playing) listens to the chosen way of
 * playing; with one-switch scanning on the summary does too, so its buttons can be chosen
 * with the same signal. Everywhere else a tap or a key is the only signal: the microphone,
 * the motion sensor and the camera are never on at the games list.
 */
export function activeSignalSource(
  screen: ShellScreen,
  settings: Pick<ConsoleSettings, 'signalSource' | 'scanning'>,
): SignalSource {
  if (screen === 'playing') return settings.signalSource;
  if (screen === 'summary' && settings.scanning) return settings.signalSource;
  return 'press';
}

/** Keys that move between buttons. In a menu they never count as a signal. */
const NAVIGATION_KEYS: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Tab',
  'ShiftLeft',
  'ShiftRight',
  'Home',
  'End',
]);

/** True for a key that moves between buttons (arrows, Tab, Shift, Home, End), by `KeyboardEvent.code`. */
export function isNavigationKey(code: string | undefined): boolean {
  return code !== undefined && NAVIGATION_KEYS.has(code);
}

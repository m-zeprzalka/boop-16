import { MOTION_ANGLE_MAX, motionHysteresisDeg } from '../adapters/motion-adapter';
import { t, type Lang } from '../i18n/i18n';
import { createPixelWords, type PixelWords } from './heading-blitter';
import type { PanelState } from './panel-reducer';
import type { TherapistPanelView } from './therapist-panel-view';

/**
 * The motion controls of the therapist panel (plain DOM, no Phaser): a status
 * line, "Enable motion" (asks for motion access from this click, as iOS needs),
 * "Set start position", and a live meter of the phone's angle from the start
 * position with the target-angle line and the lower off line. It fills
 * `view.slots.motion` and is shown only while the source is motion. Only the
 * angle is read; nothing is stored.
 *
 * It reuses the Level_Meter look of the calibration view (`sk-meter-*`).
 *
 * _Requirements: motion-adapter 3.1, 3.3, 3.4, 3.5_
 */

/** Where the host stands with motion access. */
export type MotionStatus = 'waiting' | 'ready' | 'denied' | 'unsupported';

export interface PanelMotionViewProps {
  readonly view: TherapistPanelView;
  readonly getState: () => PanelState;
  readonly getStatus: () => MotionStatus;
  /** Called from the "Enable motion" click (a user gesture). */
  readonly onEnable: () => void;
  /** Called from the "Set start position" click. */
  readonly onSetStart: () => void;
}

export interface PanelMotionViewHandle {
  /** Feed every angle (degrees) the motion adapter reads. */
  pushAngle(angleDeg: number): void;
  /** Redraw after the host's motion status changed. */
  refresh(): void;
  destroy(): void;
}

const ART_PX = 2;
const STATUS_KEY: Readonly<Record<MotionStatus, string>> = {
  waiting: 'motion.status.waiting',
  ready: 'motion.status.ready',
  denied: 'motion.status.denied',
  unsupported: 'motion.status.unsupported',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  return node;
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

/** Share (0..1) of the meter for an angle; the meter ends at MOTION_ANGLE_MAX + 10 degrees. */
export function motionMeterShare(angleDeg: number): number {
  if (!Number.isFinite(angleDeg)) return 0;
  return Math.min(1, Math.max(0, angleDeg / (MOTION_ANGLE_MAX + 10)));
}

export function createPanelMotionView(props: PanelMotionViewProps): PanelMotionViewHandle {
  const { view } = props;
  const lang = (s: PanelState): Lang => s.settings.language;
  let destroyed = false;
  let angle = Number.NaN;

  const captioned = (button: HTMLButtonElement): PixelWords => {
    const words = createPixelWords({ token: 'cream', pixelSize: ART_PX });
    button.appendChild(words.element);
    return words;
  };

  const box = el('div', 'sk-cal');
  const status = el('p', 'sk-cal-message');
  status.setAttribute('role', 'status');
  const actions = el('div', 'sk-cal-actions');
  const enableButton = el('button');
  enableButton.type = 'button';
  const enableCaption = captioned(enableButton);
  const startButton = el('button');
  startButton.type = 'button';
  const startCaption = captioned(startButton);
  actions.append(enableButton, startButton);

  const meterLabel = el('p', 'sk-meter-label');
  const meterLabelText = createPixelWords({ token: 'cream', pixelSize: ART_PX });
  meterLabel.appendChild(meterLabelText.element);
  const track = el('div', 'sk-meter-track');
  track.setAttribute('role', 'meter');
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', String(MOTION_ANGLE_MAX + 10));
  const fill = el('div', 'sk-meter-fill');
  const targetLine = el('div', 'sk-meter-line');
  const offLine = el('div', 'sk-meter-line sk-off');
  track.append(fill, offLine, targetLine);
  const value = el('p', 'sk-cal-status');
  const meter = el('div', 'sk-meter');
  meter.append(meterLabel, track, value);

  box.append(status, actions, meter);
  view.slots.motion.appendChild(box);

  enableButton.addEventListener('click', () => {
    props.onEnable();
    refresh();
  });
  startButton.addEventListener('click', () => {
    props.onSetStart();
    refresh();
  });

  function refresh(): void {
    if (destroyed) return;
    const state = props.getState();
    const l = lang(state);
    const hc = state.settings.highContrast;
    const motionStatus = props.getStatus();
    box.hidden = state.settings.signalSource !== 'motion';
    setText(status, t(STATUS_KEY[motionStatus], l));
    enableButton.hidden = motionStatus === 'ready' || motionStatus === 'unsupported';
    startButton.hidden = motionStatus !== 'ready';
    meter.hidden = motionStatus !== 'ready';
    enableCaption.update(t('motion.enable', l), hc);
    startCaption.update(t('motion.setStart', l), hc);
    enableButton.setAttribute('aria-label', t('motion.enable', l));
    startButton.setAttribute('aria-label', t('motion.setStart', l));
    meterLabelText.update(t('motion.meter', l), hc);

    const target = state.settings.motionAngle;
    targetLine.style.left = `${(motionMeterShare(target) * 100).toFixed(2)}%`;
    offLine.style.left = `${(motionMeterShare(target - motionHysteresisDeg(target)) * 100).toFixed(2)}%`;
    fill.style.transform = `scaleX(${motionMeterShare(angle).toFixed(3)})`;
    const shown = Number.isFinite(angle) ? Math.round(angle) : 0;
    const text = t('motion.meter.value', l, { angle: shown, target });
    setText(value, text);
    track.setAttribute('aria-valuenow', String(shown));
    track.setAttribute('aria-valuetext', text);
    track.setAttribute('aria-label', t('motion.meter', l));
  }

  const unsubscribe = view.addRenderHook(() => refresh());
  refresh();

  return {
    pushAngle(angleDeg: number): void {
      angle = angleDeg;
      if (props.getState().screen === 'open') refresh();
    },
    refresh,
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      unsubscribe();
      box.remove();
    },
  };
}

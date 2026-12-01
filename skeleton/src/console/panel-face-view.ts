import type { FaceAdapterErrorReason } from '../adapters/face-adapter';
import { t, type Lang } from '../i18n/i18n';
import { cameraErrorKey, cameraHelpKeys } from './camera-help';
import { isInAppBrowser, micPlatform } from './mic-help';
import type { PanelState } from './panel-reducer';
import type { TherapistPanelView } from './therapist-panel-view';

/**
 * The face (camera) parts of the settings panel (plain DOM, no Phaser), like the
 * microphone's:
 *
 * - at the top of the settings (`view.slots.camera`), only after the camera or the
 *   face reader failed: the reason (with the browser's error name), the steps that
 *   turn the camera on for this phone and browser, and "Try the camera again"
 *   (it chooses Face again from this click, a user gesture);
 * - in the Advanced "Face and camera" section (`view.slots.face`): one line that says
 *   when the camera is on and that the picture never leaves the device.
 *
 * _Requirements: face-adapter 2.6, 3.4, 3.5_
 */
export interface PanelFaceViewProps {
  readonly view: TherapistPanelView;
  readonly getState: () => PanelState;
  /** Called from "Try the camera again" (a user gesture): the face is the way to play again. */
  readonly onRetry: () => void;
}

export interface PanelFaceViewHandle {
  /** Shows why the face could not start and the steps to fix it. */
  reportError(reason: FaceAdapterErrorReason | undefined, detail?: string): void;
  /** True while a camera error (and its help) is shown. */
  hasError(): boolean;
  /** Clears the error (the face started, or the therapist tries again). */
  clearError(): void;
  destroy(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  return node;
}

export function createPanelFaceView(props: PanelFaceViewProps): PanelFaceViewHandle {
  const { view } = props;
  const lang = (s: PanelState): Lang => s.settings.language;
  let destroyed = false;
  let error = false;
  let reason: FaceAdapterErrorReason | undefined;
  let detail: string | undefined;

  const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const touchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints;
  const platform = micPlatform(agent, touchPoints > 1);
  const inApp = isInAppBrowser(agent);

  // The error and its help, at the top of the settings (the same look as the microphone's).
  const status = el('p', 'sk-error');
  status.setAttribute('role', 'alert');
  const help = el('div', 'sk-mic-help');
  const helpTitle = el('p', 'sk-mic-help-title');
  const steps = el('ol');
  const retry = el('button');
  retry.type = 'button';
  help.append(helpTitle, steps, retry);
  view.slots.camera.append(status, help);

  // The note in the Advanced section.
  const info = el('p', 'sk-desc');
  view.slots.face.appendChild(info);

  retry.addEventListener('click', () => {
    error = false;
    // Inside the click: a user gesture, which the browser's camera prompt may need.
    props.onRetry();
    refresh();
  });

  function refresh(): void {
    if (destroyed) return;
    const state = props.getState();
    const l = lang(state);
    view.slots.camera.hidden = !error;
    status.hidden = !error;
    help.hidden = !error;
    if (error) {
      const text = `${t(cameraErrorKey(reason), l)}${detail === undefined ? '' : ` (${detail})`}`;
      if (status.textContent !== text) status.textContent = text;
      helpTitle.textContent = t('camera.help.title', l);
      steps.replaceChildren(
        ...cameraHelpKeys(reason, platform, inApp).map((key) => {
          const item = el('li');
          item.textContent = t(key, l);
          return item;
        }),
      );
      retry.textContent = t('camera.retry', l);
    }
    const note = t('face.panel.info', l);
    if (info.textContent !== note) info.textContent = note;
  }

  const unsubscribe = view.addRenderHook(() => refresh());
  refresh();

  return {
    reportError(nextReason, nextDetail): void {
      error = true;
      reason = nextReason;
      detail = nextDetail;
      refresh();
    },
    hasError: () => error,
    clearError(): void {
      if (!error) return;
      error = false;
      refresh();
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      unsubscribe();
      status.remove();
      help.remove();
      info.remove();
    },
  };
}

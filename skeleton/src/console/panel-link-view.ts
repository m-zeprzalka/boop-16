import { encodeConsoleSettings, type ConsoleSettings } from '../settings/console-settings';
import { t } from '../i18n/i18n';
import type { PanelEvent, PanelState } from './panel-reducer';
import type { TherapistPanelView } from './therapist-panel-view';
import { createPixelWords } from './heading-blitter';

/**
 * "Copy link for parent" for the therapist panel (plain DOM, no Phaser).
 * It fills `view.slots.link` and redraws from the panel state in a render hook.
 * It makes no network request. Calibration levels are never part of the link.
 */

const STYLE_ID = 'sk-panel-link-style';

// The link field is an inset dark pixel field: cream on ink (16.7:1), a 1-art-px lit lip at the
// bottom right, square corners. Selected text is ink on gold (13.1:1). The "copied" message is
// mint on indigoDeep (11.9:1). High contrast: white or yellow on black (>= 19.6:1).
const CSS = `
.sk-panel .sk-link-copy{max-width:100%}
.sk-panel .sk-link-copy .sk-words{justify-content:center}
.sk-panel .sk-link-field{display:block;width:100%;min-height:48px;margin:0;padding:12px 14px;border:0;border-radius:0;
  background:var(--sk-ink);color:var(--sk-cream);caret-color:var(--sk-gold);
  font:16px/1.5 "Trebuchet MS","Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums;text-overflow:ellipsis;
  box-shadow:inset -2px -2px 0 0 var(--sk-dusk),0 0 0 2px var(--sk-edge)}
.sk-panel .sk-link-field::selection{background:var(--sk-gold);color:var(--sk-ink)}
.sk-panel .sk-link-message[data-status=copied]{color:var(--sk-mint)}
.sk-panel.sk-contrast .sk-link-field{box-shadow:inset 0 0 0 2px #fff}
`;

/** The parts of `window.location` the link needs. A plain object works in tests. */
export interface LocationLike {
  readonly origin: string;
  readonly pathname: string;
}

/**
 * Settings link: current page address (origin + pathname, no hash), a query string
 * with the encoded settings. Pure; never reads calibration levels.
 */
export function buildParentLink(location: LocationLike, settings: ConsoleSettings): string {
  return `${location.origin}${location.pathname}?${encodeConsoleSettings(settings)}`;
}

export interface PanelLinkViewProps {
  readonly view: TherapistPanelView;
  /** Sends a reducer event (linkCopied / linkCopyFailed). */
  readonly dispatch: (event: PanelEvent) => void;
  /** Defaults to `window.location`. */
  readonly getLocation?: () => LocationLike;
  /** Defaults to `navigator.clipboard` (may be missing). */
  readonly getClipboard?: () => { writeText(text: string): Promise<void> } | undefined;
}

export interface PanelLinkViewHandle {
  /** The link for the current settings. */
  getLink(): string;
  destroy(): void;
}

export function createPanelLinkView(props: PanelLinkViewProps): PanelLinkViewHandle {
  const slot = props.view.slots.link;
  const doc = slot.ownerDocument;
  const getLocation = props.getLocation ?? ((): LocationLike => window.location);
  const getClipboard =
    props.getClipboard ?? ((): { writeText(text: string): Promise<void> } | undefined => navigator.clipboard);

  let ownStyle: HTMLStyleElement | null = null;
  if (doc.getElementById(STYLE_ID) === null) {
    ownStyle = doc.createElement('style');
    ownStyle.id = STYLE_ID;
    ownStyle.textContent = CSS;
    doc.head.appendChild(ownStyle);
  }

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'sk-link-copy';
  // Pixel caption; its hidden full text is the button's accessible name.
  const caption = createPixelWords({ token: 'cream', pixelSize: 2, document: doc });
  button.appendChild(caption.element);

  const field = doc.createElement('input');
  field.type = 'text';
  field.className = 'sk-link-field';
  field.readOnly = true;
  field.spellcheck = false;
  field.autocomplete = 'off';

  const message = doc.createElement('p');
  message.className = 'sk-desc sk-link-message';
  message.setAttribute('role', 'status');
  message.hidden = true;

  slot.append(button, field, message);

  let lastState: PanelState | null = null;
  let link = '';
  // Link text a copy result belongs to; the message disappears once settings change.
  let resultLink: string | null = null;
  let destroyed = false;

  const selectAll = (): void => {
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length);
  };

  const redraw = (state: PanelState): void => {
    lastState = state;
    const lang = state.settings.language;
    link = buildParentLink(getLocation(), state.settings);
    caption.update(t('link.copy', lang), state.settings.highContrast);
    field.setAttribute('aria-label', t('link.field', lang));
    if (field.value !== link) field.value = link;
    const showResult = resultLink === link && state.linkCopyStatus !== 'idle';
    message.hidden = !showResult;
    message.dataset.status = showResult ? state.linkCopyStatus : 'idle';
    message.textContent = showResult
      ? t(state.linkCopyStatus === 'copied' ? 'link.copied' : 'link.copyManually', lang)
      : '';
  };

  const finish = (ok: boolean, forLink: string): void => {
    if (destroyed) return;
    resultLink = forLink;
    props.dispatch({ type: ok ? 'linkCopied' : 'linkCopyFailed' });
    if (lastState !== null) redraw({ ...lastState, linkCopyStatus: ok ? 'copied' : 'failed' });
    if (!ok) selectAll();
  };

  button.addEventListener('click', () => {
    if (lastState === null) return;
    const forLink = buildParentLink(getLocation(), lastState.settings);
    let write: Promise<void> | undefined;
    try {
      write = getClipboard()?.writeText(forLink);
    } catch {
      write = undefined;
    }
    if (write === undefined) {
      finish(false, forLink);
      return;
    }
    write.then(
      () => finish(true, forLink),
      () => finish(false, forLink),
    );
  });

  const unsubscribe = props.view.addRenderHook(redraw);

  return {
    getLink: () => link,
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      unsubscribe();
      button.remove();
      field.remove();
      message.remove();
      ownStyle?.remove();
    },
  };
}

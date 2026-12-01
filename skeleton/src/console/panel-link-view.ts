import { encodeConsoleSettings, type ConsoleSettings } from '../settings/console-settings';
import { t } from '../i18n/i18n';
import type { PanelEvent, PanelState } from './panel-reducer';
import type { TherapistPanelView } from './therapist-panel-view';
import { createTextLabel } from './panel-text';
import { QR_QUIET_ZONE, encodeQr, qrPath } from './qr-code';

/**
 * "Copy link for parent" for the therapist panel (plain DOM, no Phaser).
 * It fills `view.slots.link` and redraws from the panel state in a render hook: the link as a
 * QR code (`qr-code.ts`, drawn as crisp SVG squares, ink on cream with its quiet zone; black on
 * white in high contrast) beside the copy button, so a parent can scan it with a phone, and the
 * link itself in a read-only field. It makes no network request. Calibration levels are never
 * part of the link.
 */

const STYLE_ID = 'sk-panel-link-style';

// The link field is an inset dark pixel field: cream on ink (16.7:1), a 1-art-px lit lip at the
// bottom right, square corners. Selected text is ink on gold (13.1:1). The "copied" message is
// mint on indigoDeep (11.9:1). High contrast: white or yellow on black (>= 19.6:1).
const CSS = `
.sk-panel .sk-link-row{display:flex;flex-wrap:wrap;align-items:flex-start;gap:16px;margin:0 0 16px}
.sk-panel .sk-link-side{display:flex;flex-direction:column;align-items:flex-start;gap:8px;flex:1 1 200px;min-width:0}
.sk-panel .sk-link-qr{display:block;flex:none;max-width:100%;height:auto;background:var(--sk-cream);
  box-shadow:0 0 0 2px var(--sk-edge);shape-rendering:crispEdges}
.sk-panel .sk-link-qr path{fill:var(--sk-ink)}
.sk-panel .sk-link-copy{max-width:100%}
.sk-panel .sk-link-field{display:block;width:100%;min-height:48px;margin:0;padding:12px 14px;border:0;border-radius:0;
  background:var(--sk-ink);color:var(--sk-cream);caret-color:var(--sk-gold);
  font:var(--sk-type-body);font-variant-numeric:tabular-nums;text-overflow:ellipsis;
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

/** The QR code aims at about this many CSS px wide (it is easy to scan from a phone at arm's length)... */
export const QR_TARGET_CSS = 240;
/** ...with whole CSS px per module, never fewer than this... */
export const QR_MODULE_MIN_CSS = 4;
/** ...nor more than this. */
export const QR_MODULE_MAX_CSS = 8;

/** CSS px per QR module for a symbol `size` modules wide (plus its quiet zone): whole, 4 to 8. */
export function qrModuleCss(size: number): number {
  const modules = Math.max(1, size + 2 * QR_QUIET_ZONE);
  return Math.max(QR_MODULE_MIN_CSS, Math.min(QR_MODULE_MAX_CSS, Math.floor(QR_TARGET_CSS / modules)));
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
  const caption = createTextLabel({ token: 'cream', document: doc });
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

  // The QR code beside the copy button (it wraps above it in a narrow panel).
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const qr = doc.createElementNS(SVG_NS, 'svg');
  qr.setAttribute('class', 'sk-link-qr');
  qr.setAttribute('role', 'img');
  const qrModules = doc.createElementNS(SVG_NS, 'path');
  qr.appendChild(qrModules);
  const qrHint = doc.createElement('p');
  qrHint.className = 'sk-desc sk-link-qr-hint';
  const side = doc.createElement('div');
  side.className = 'sk-link-side';
  side.append(button, qrHint);
  const row = doc.createElement('div');
  row.className = 'sk-link-row';
  row.append(qr, side);

  slot.append(row, field, message);
  let qrLink: string | null = null;
  const drawQr = (text: string): void => {
    if (text === qrLink) return;
    qrLink = text;
    const code = encodeQr(text);
    qr.style.display = code === null ? 'none' : '';
    qrHint.hidden = code === null;
    if (code === null) return;
    const units = code.size + 2 * QR_QUIET_ZONE;
    const css = units * qrModuleCss(code.size);
    qr.setAttribute('viewBox', `0 0 ${units} ${units}`);
    qr.setAttribute('width', String(css));
    qr.setAttribute('height', String(css));
    qrModules.setAttribute('d', qrPath(code));
  };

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
    drawQr(link);
    qr.setAttribute('aria-label', t('link.qr', lang));
    qrHint.textContent = t('link.qr.hint', lang);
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
      row.remove();
      button.remove();
      field.remove();
      message.remove();
      ownStyle?.remove();
    },
  };
}

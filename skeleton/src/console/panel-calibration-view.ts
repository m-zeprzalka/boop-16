import { usesMicrophone } from '../settings/console-settings';
import { type GateSettings } from '../adapters/level-gate';
import { PressAdapter, type PressEventTarget } from '../adapters/press-adapter';
import {
  CALIBRATION_SILENCE_MS,
  CALIBRATION_SOUND_MS,
  DEFAULT_GATE_SETTINGS,
  type SoundAdapter,
} from '../adapters/sound-adapter';
import { SignalEngine, type FilterSettings, type SignalEvent } from '../engine/signal-engine';
import { t, type Lang } from '../i18n/i18n';
import {
  CALIBRATION_ASK_FIRST_KEY,
  CALIBRATION_RETRY_KEY,
  calibrationPhaseMessageKey,
  calibrationStatusKey,
  computeGateForSensitivity,
  showsRetry,
  showsStart,
} from './calibration-wizard';
import type { PanelEvent, PanelState } from './panel-reducer';
import type { TherapistPanelView } from './therapist-panel-view';
import { createPixelWords, type PixelWords } from './heading-blitter';

/**
 * Calibration wizard, Level_Meter and Test_Area for the therapist panel (plain DOM, no Phaser).
 * It fills `view.slots.calibration` and `view.slots.test` and redraws from the panel state in a
 * render hook. It owns the Test_Area's own SignalEngine and PressAdapter: pad input never
 * reaches the game, and the host never has to route it.
 */

export interface PanelCalibrationViewProps {
  readonly view: TherapistPanelView;
  readonly getState: () => PanelState;
  /** Sends a reducer event. The view redraws itself afterwards. */
  readonly dispatch: (event: PanelEvent) => void;
  /** The current Sound_Adapter, or null before it exists. */
  readonly getSoundAdapter: () => SoundAdapter | null;
  /** The current filter settings (acceptance delay, ignore-repeat window, hold threshold). */
  readonly getFilters: () => FilterSettings;
  /**
   * Called synchronously from the wizard's start click, so the host can start the microphone
   * from a user gesture. It must do nothing when the adapter already runs. May return a promise.
   */
  readonly ensureSoundStarted?: () => Promise<void> | void;
  /** Called whenever the Gate and Hysteresis_Margin applied to the adapter changed. */
  readonly onGateChanged?: (gate: GateSettings) => void;
  /** Monotonic ms, the same clock as the adapters' timestamps. Defaults to `performance.now()`. */
  readonly now?: () => number;
}

export interface PanelCalibrationViewHandle {
  /**
   * Feed every Sound_Level (0..1) read by the Sound_Adapter (its `onLevel` option).
   * Only the level is read. Nothing is stored.
   */
  pushLevel(level: number): void;
  /**
   * Feed the Sound_Adapter's raw on/off changes (the callback given to `adapter.start`).
   * They reach the Test_Area through its filters, only while the panel is open and the source is sound.
   */
  pushSoundRaw(timestamp: number, on: boolean): void;
  /** Feed the Motion_Adapter's raw on/off changes; they reach the Test_Area while the source is motion. */
  pushMotionRaw(timestamp: number, on: boolean): void;
  destroy(): void;
}

/** Sound_Level shown at the right end of the meter. Speech sits well below 1. */
export const METER_MAX_LEVEL = 0.5;
/** A new fade indication starts at most every 400 ms (2.5 per second, under the limit of 3). */
export const FADE_MIN_GAP_MS = 400;
export const FADE_DURATION_MS = 450;
/** Reduced motion: the fade is at most 0.5 s. */
export const FADE_DURATION_REDUCED_MS = 300;
const TICK_MS = 50;
const PROGRESS_STEP = 0.02;

const STYLE_ID = 'sk-panel-calibration-style';

/** CSS px per art px, the same as the therapist panel window. */
const ART_PX = 2;

/** Notched 1-art-px outline drawn outside the box (pixel-window corners), as in the panel. */
const NOTCHED = (c: string): string => `0 -2px 0 0 ${c},0 2px 0 0 ${c},-2px 0 0 0 ${c},2px 0 0 0 ${c}`;
/** Hard 1-art-px `ink` drop shadow of a notched box, no blur. */
const DROP = '4px 2px 0 0 var(--sk-ink),2px 4px 0 0 var(--sk-ink)';
/** Pixel dashes along one edge of a box (8 px on, 8 px off, 2 px thick). */
const DASHES = (colour: string): string => {
  const h = `repeating-linear-gradient(to right,${colour} 0 8px,transparent 8px 16px)`;
  const v = `repeating-linear-gradient(to bottom,${colour} 0 8px,transparent 8px 16px)`;
  return `${h} 0 0/100% 2px no-repeat,${h} 0 100%/100% 2px no-repeat,${v} 0 0/2px 100% no-repeat,${v} 100% 0/2px 100% no-repeat`;
};
/** The off-threshold line: periwinkle dashes on an ink line (a pattern, so it never relies on colour). */
const OFF_DASHES = 'repeating-linear-gradient(to bottom,var(--sk-periwinkle) 0 6px,var(--sk-ink) 6px 10px)';
const PAD_BEVEL =
  'inset 2px 2px 0 0 var(--sk-lavender),inset 4px 4px 0 0 var(--sk-lilac),inset -4px -4px 0 0 var(--sk-ink)';

// Colours come from the panel's palette variables, so high contrast follows the mode.
// Text pairs (all >= 7:1): cream on indigoDeep 13.9:1, gold on indigoDeep 10.9:1, cream on ink 16.7:1,
// cream on plum 9.5:1 (the panel's button captions); high contrast white or yellow on black >= 19.6:1.
// Gate and off-threshold lines differ by pattern (solid vs dashed), not by colour alone.
// Pixel units: 1 art px = 2 CSS px. Nothing here blinks; the pad fade starts at most 2.5 times a second.
const CSS = `
.sk-panel .sk-cal[hidden],.sk-panel .sk-cal [hidden],.sk-panel .sk-test [hidden]{display:none!important}
.sk-panel .sk-cal,.sk-panel .sk-test{display:flex;flex-direction:column;gap:14px}
.sk-panel .sk-cal p,.sk-panel .sk-test p{margin:0}
.sk-panel .sk-cal-status{color:var(--sk-cream)}
.sk-panel .sk-cal-ask{color:var(--sk-gold)}
.sk-panel .sk-cal-message{padding:10px 14px;font-weight:700;color:var(--sk-cream);background:var(--sk-ink);
  box-shadow:inset -2px -2px 0 0 var(--sk-dusk)}
.sk-panel .sk-cal-actions{display:flex;flex-wrap:wrap;gap:12px}
.sk-panel .sk-cal-actions button{max-width:100%}
.sk-panel .sk-cal-actions button .sk-words{justify-content:center}

.sk-panel .sk-bar{position:relative;height:24px;border:2px solid var(--sk-edge);background:var(--sk-indigo);overflow:hidden}
.sk-panel .sk-bar-fill{position:absolute;inset:0;transform:scaleX(0);transform-origin:left center;transition:transform .12s linear;
  background:linear-gradient(var(--sk-cream) 0 2px,var(--sk-gold) 2px calc(100% - 2px),var(--sk-ember) 0)}
.sk-panel .sk-bar::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(var(--sk-ink),var(--sk-ink)) 0 0/100% 2px no-repeat,
    repeating-linear-gradient(to right,transparent 0 14px,var(--sk-ink) 14px 16px)}

.sk-panel .sk-meter{display:flex;flex-direction:column;gap:12px;margin-top:6px}
.sk-panel .sk-meter-label{line-height:0}
.sk-panel .sk-meter-track{position:relative;height:32px;margin:8px 0;border:2px solid var(--sk-edge);background:var(--sk-indigo);
  box-shadow:inset 0 2px 0 0 var(--sk-ink)}
.sk-panel .sk-meter-fill{position:absolute;left:0;top:0;bottom:0;width:100%;transform:scaleX(0);transform-origin:left center;
  transition:transform .12s linear;
  background:linear-gradient(var(--sk-cream) 0 2px,var(--sk-mint) 2px calc(100% - 2px),var(--sk-dusk) 0)}
.sk-panel .sk-meter-line{position:absolute;top:-10px;bottom:-10px;width:4px;margin-left:-2px;background:var(--sk-gold);
  box-shadow:0 0 0 2px var(--sk-ink)}
.sk-panel .sk-meter-line.sk-off{background:${OFF_DASHES}}
.sk-panel .sk-legend{display:flex;flex-wrap:wrap;gap:8px 24px}
.sk-panel .sk-legend > span{display:inline-flex;align-items:center;gap:12px;min-height:28px}
.sk-panel .sk-legend i{flex:none;display:inline-block;width:4px;height:24px;margin:0 2px;background:var(--sk-gold);
  box-shadow:0 0 0 2px var(--sk-ink)}
.sk-panel .sk-legend i.sk-off{background:${OFF_DASHES}}

.sk-panel .sk-pad{position:relative;display:flex;align-items:center;justify-content:center;min-height:136px;margin:2px 4px 4px 2px;
  padding:24px 28px;text-align:center;color:var(--sk-cream);background:var(--sk-plum);cursor:pointer;
  user-select:none;-webkit-user-select:none;touch-action:none;
  box-shadow:${PAD_BEVEL},${NOTCHED('var(--sk-edge)')},${DROP}}
.sk-panel .sk-pad::before{content:"";position:absolute;inset:12px;pointer-events:none;background:${DASHES('var(--sk-gold)')}}
.sk-panel .sk-pad:hover{background:var(--sk-plum)}
.sk-panel .sk-pad:active{transform:translate(2px,2px);
  box-shadow:inset 4px 4px 0 0 var(--sk-ink),inset -2px -2px 0 0 var(--sk-lilac),${NOTCHED('var(--sk-edge)')}}
.sk-panel .sk-pad-text{position:relative;max-width:26em;font-size:18px;font-weight:700;line-height:1.4}
.sk-panel .sk-pad-glow{position:absolute;inset:0;pointer-events:none;opacity:0;
  box-shadow:inset 0 0 0 4px var(--sk-gold),inset 0 0 0 8px var(--sk-cream)}

.sk-panel .sk-test-count,.sk-panel .sk-test-label{line-height:0}
.sk-panel .sk-test-raw{font-variant-numeric:tabular-nums}
.sk-panel .sk-test-frame{margin:0;padding:10px 14px;color:var(--sk-cream);background:var(--sk-ink);
  box-shadow:inset -2px -2px 0 0 var(--sk-dusk)}
.sk-panel ol.sk-test-frame{padding-left:44px;display:flex;flex-direction:column;gap:2px;font-variant-numeric:tabular-nums}
.sk-panel .sk-test-log li{min-height:24px}
.sk-panel .sk-test-log li::marker{color:var(--sk-cream)}

.sk-panel.sk-contrast .sk-cal-message,.sk-panel.sk-contrast .sk-test-frame{box-shadow:inset 0 0 0 2px #fff}
.sk-panel.sk-contrast .sk-pad{box-shadow:inset 0 0 0 2px #fff,${NOTCHED('#fff')}}
.sk-panel.sk-contrast .sk-pad:active{box-shadow:inset 0 0 0 4px #fff,${NOTCHED('#fff')}}
.sk-panel.sk-reduced .sk-bar-fill,.sk-panel.sk-reduced .sk-meter-fill{transition:none}
.sk-panel.sk-reduced .sk-pad:active{transform:none}
`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  return node;
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function setAttr(node: HTMLElement, name: string, value: string): void {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

function clamp01(value: number): number {
  if (!(value > 0)) return 0; // maps NaN to 0
  return value > 1 ? 1 : value;
}

const toPercent = (level: number): number => clamp01(level / METER_MAX_LEVEL) * 100;

interface CalibrationRun {
  cancelled: boolean;
}

/** With the blow source the wizard asks for blowing, not for "the sound the child will make". */
function blowWording(key: string, state: PanelState): string {
  if (state.settings.signalSource !== 'blow') return key;
  if (key === 'calibration.phase.sound') return 'calibration.phase.blow';
  if (key === 'calibration.failure.separation') return 'calibration.failure.blow';
  return key;
}

export function createPanelCalibrationView(props: PanelCalibrationViewProps): PanelCalibrationViewHandle {
  const { view } = props;
  const now = props.now ?? ((): number => performance.now());
  const lang = (s: PanelState): Lang => s.settings.language;
  let destroyed = false;

  // ---- style -------------------------------------------------------------
  let ownStyle: HTMLStyleElement | null = null;
  if (document.getElementById(STYLE_ID) === null) {
    ownStyle = el('style');
    ownStyle.id = STYLE_ID;
    ownStyle.textContent = CSS;
    document.head.appendChild(ownStyle);
  }

  // ---- wizard + meter DOM ------------------------------------------------
  /** Pixel caption inside a button; the hidden full text is the button's accessible name. */
  const captioned = (button: HTMLButtonElement): PixelWords => {
    const words = createPixelWords({ token: 'cream', pixelSize: ART_PX });
    button.appendChild(words.element);
    return words;
  };
  /** Wrapping pixel label in `node` (headings, labels, the accepted count). */
  const pixelText = (node: HTMLElement, token: 'cream' | 'gold'): PixelWords => {
    const words = createPixelWords({ token, pixelSize: ART_PX });
    node.appendChild(words.element);
    return words;
  };

  const cal = el('div', 'sk-cal');
  const calStatus = el('p', 'sk-cal-status');
  const calAskFirst = el('p', 'sk-cal-ask');
  const calMessage = el('p', 'sk-cal-message');
  calMessage.setAttribute('role', 'status');
  const calBar = el('div', 'sk-bar');
  calBar.setAttribute('role', 'progressbar');
  calBar.setAttribute('aria-valuemin', '0');
  calBar.setAttribute('aria-valuemax', '100');
  const calBarFill = el('div', 'sk-bar-fill');
  calBar.appendChild(calBarFill);
  const calActions = el('div', 'sk-cal-actions');
  const startButton = el('button');
  startButton.type = 'button';
  const startCaption = captioned(startButton);
  const retryButton = el('button');
  retryButton.type = 'button';
  const retryCaption = captioned(retryButton);
  calActions.append(startButton, retryButton);

  const meterLabel = el('p', 'sk-meter-label');
  const meterLabelText = pixelText(meterLabel, 'cream');
  const meterTrack = el('div', 'sk-meter-track');
  meterTrack.setAttribute('role', 'meter');
  meterTrack.setAttribute('aria-valuemin', '0');
  meterTrack.setAttribute('aria-valuemax', '100');
  const meterFill = el('div', 'sk-meter-fill');
  const gateLine = el('div', 'sk-meter-line');
  const offLine = el('div', 'sk-meter-line sk-off');
  meterTrack.append(meterFill, offLine, gateLine);
  const legend = el('div', 'sk-legend');
  const legendGate = el('span');
  const legendGateMark = el('i');
  legendGateMark.setAttribute('aria-hidden', 'true');
  const legendGateText = el('span');
  legendGate.append(legendGateMark, legendGateText);
  const legendOff = el('span');
  const legendOffMark = el('i', 'sk-off');
  legendOffMark.setAttribute('aria-hidden', 'true');
  const legendOffText = el('span');
  legendOff.append(legendOffMark, legendOffText);
  legend.append(legendGate, legendOff);
  const meterBox = el('div', 'sk-meter');
  meterBox.append(meterLabel, meterTrack, legend);

  cal.append(calStatus, calAskFirst, calMessage, calBar, calActions, meterBox);
  view.slots.calibration.appendChild(cal);

  // ---- test area DOM -----------------------------------------------------
  const test = el('div', 'sk-test');
  const pad = el('div', 'sk-pad');
  pad.tabIndex = 0;
  pad.setAttribute('role', 'button');
  const padText = el('span', 'sk-pad-text');
  const padGlow = el('span', 'sk-pad-glow');
  padGlow.setAttribute('aria-hidden', 'true');
  pad.append(padText, padGlow);
  const countEl = el('p', 'sk-test-count');
  const countText = pixelText(countEl, 'gold');
  const rawEl = el('p', 'sk-test-raw');
  const logLabel = el('p', 'sk-test-label');
  const logLabelText = pixelText(logLabel, 'cream');
  const logList = el('ol', 'sk-test-log sk-test-frame');
  const emptyEl = el('p', 'sk-test-frame');
  const resetButton = el('button');
  resetButton.type = 'button';
  const resetCaption = captioned(resetButton);
  const resetRow = el('div', 'sk-cal-actions');
  resetRow.appendChild(resetButton);
  test.append(pad, countEl, rawEl, logLabel, emptyEl, logList, resetRow);
  view.slots.test.appendChild(test);

  // ---- Test_Area signal path (own engine, own press adapter) ----------------
  let engine = new SignalEngine(props.getFilters());
  let lastFilters = props.getFilters();
  let lastTs = now();
  let count = 0;
  let lastFadeAt = Number.NEGATIVE_INFINITY;
  let latestLevel = 0;

  const filtersEqual = (a: FilterSettings, b: FilterSettings): boolean =>
    a.acceptanceDelayMs === b.acceptanceDelayMs &&
    a.ignoreRepeatMs === b.ignoreRepeatMs &&
    a.holdThresholdMs === b.holdThresholdMs;

  const syncFilters = (at: number): void => {
    const f = props.getFilters();
    if (!filtersEqual(f, lastFilters)) {
      lastFilters = f;
      engine.setFilterSettings(f, at);
    }
  };

  const startFade = (): void => {
    const at = now();
    if (at - lastFadeAt < FADE_MIN_GAP_MS) return;
    lastFadeAt = at;
    if (typeof padGlow.animate !== 'function') return;
    const reduced = props.getState().settings.reducedMotion;
    padGlow.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: reduced ? FADE_DURATION_REDUCED_MS : FADE_DURATION_MS,
      easing: 'ease-out',
    });
  };

  /** Adds entries for engine events. Sends reducer events only; the caller redraws. */
  const emit = (events: readonly SignalEvent[]): void => {
    for (const event of events) {
      if (event.type === 'release') continue;
      if (event.type === 'press') {
        count += 1;
        startFade();
      }
      const openedAt = props.getState().testAreaOpenedAtMs;
      props.dispatch({
        type: 'testEntryAdded',
        entry: { kind: event.type, atMs: Math.max(0, event.timestamp - openedAt) },
      });
    }
  };

  const feedRaw = (source: 'press' | 'sound' | 'motion', timestamp: number, on: boolean): void => {
    if (destroyed) return;
    const state = props.getState();
    // The pad also tests the filters in motion mode, where the button press stays active.
    const active = state.settings.signalSource;
    const accepted = source === active || (source === 'press' && active === 'motion');
    if (state.screen !== 'open' || !accepted) return;
    // A DOM event may carry a time slightly before the last tick. Never go backwards.
    const at = Math.max(timestamp, lastTs);
    lastTs = at;
    syncFilters(at);
    const events = engine.setRaw(on, at);
    props.dispatch({ type: 'rawSignalChanged', on });
    emit(events);
    view.render(props.getState());
  };

  const padAdapter = new PressAdapter({ target: pad as unknown as PressEventTarget });
  padAdapter.start((timestamp, on) => feedRaw('press', timestamp, on));

  pad.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); // no page scroll
  });
  pad.addEventListener('pointerdown', (e) => {
    try {
      pad.setPointerCapture(e.pointerId); // so the release is seen even outside the pad
    } catch {
      /* not capturable: ignore */
    }
  });

  // Panel input never counts as a game signal: stop it at the panel root.
  const STOPPED = [
    'pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup',
    'touchstart', 'touchend', 'touchcancel', 'keydown', 'keyup',
  ] as const;
  const stop = (e: Event): void => e.stopPropagation();
  for (const type of STOPPED) view.root.addEventListener(type, stop);

  const resetTest = (): void => {
    engine = new SignalEngine(props.getFilters());
    lastFilters = props.getFilters();
    count = 0;
    if (props.getState().rawSignalOn) props.dispatch({ type: 'rawSignalChanged', on: false });
  };

  resetButton.addEventListener('click', () => {
    props.dispatch({ type: 'testReset', nowMs: now() });
    resetTest();
    prevOpenedAt = props.getState().testAreaOpenedAtMs;
    view.render(props.getState());
  });

  // ---- wizard actions ----------------------------------------------------
  let currentRun: CalibrationRun | null = null;

  const runCalibration = async (run: CalibrationRun, ensured: Promise<void> | void): Promise<void> => {
    try {
      await ensured;
    } catch {
      /* the host reports microphone errors itself; calibrate then fails with no samples */
    }
    if (run.cancelled || destroyed) return;
    const adapter = props.getSoundAdapter();
    let phase: 'silence' | 'sound' = 'silence';
    let phaseStart = now();
    let sentProgress = 0;
    const result =
      adapter === null
        ? ({ ok: false, reason: 'insufficient-samples' } as const)
        : await adapter.calibrate((p) => {
            if (run.cancelled || destroyed) return;
            const at = now();
            let changed = false;
            if (p.phase !== phase) {
              phase = p.phase;
              phaseStart = at;
              sentProgress = 0;
              changed = true;
            }
            const duration = phase === 'silence' ? CALIBRATION_SILENCE_MS : CALIBRATION_SOUND_MS;
            const progress = clamp01((at - phaseStart) / duration);
            if (changed || progress - sentProgress >= PROGRESS_STEP) {
              sentProgress = progress;
              props.dispatch({ type: 'calibrationProgress', phase, progress });
              view.render(props.getState());
            }
          });
    if (run.cancelled || destroyed) return;
    currentRun = null;
    if (result.ok) {
      props.dispatch({
        type: 'calibrationFinished',
        silenceLevel: result.silenceLevel,
        soundLevel: result.soundLevel,
      });
    } else {
      props.dispatch({ type: 'calibrationFailed', reason: result.reason });
    }
    view.render(props.getState());
  };

  const onStart = (): void => {
    if (currentRun !== null) return;
    // Start the microphone synchronously inside this click (user gesture).
    const ensured = props.ensureSoundStarted?.();
    const run: CalibrationRun = { cancelled: false };
    currentRun = run;
    props.dispatch({ type: 'calibrationStarted' });
    view.render(props.getState());
    void runCalibration(run, ensured);
  };
  startButton.addEventListener('click', onStart);
  retryButton.addEventListener('click', onStart);

  // ---- drawing -----------------------------------------------------------
  let lastLogKey = '';
  let lastGateKey = '';

  const refreshMeter = (state: PanelState): void => {
    const adapter = props.getSoundAdapter();
    const gate = adapter?.getGateSettings() ?? DEFAULT_GATE_SETTINGS;
    const gatePct = toPercent(gate.gate);
    const offPct = toPercent(gate.gate - gate.hysteresisMargin);
    const key = `${gatePct}|${offPct}`;
    if (key !== lastGateKey) {
      lastGateKey = key;
      gateLine.style.left = `${gatePct}%`;
      offLine.style.left = `${offPct}%`;
    }
    const levelPct = toPercent(latestLevel);
    meterFill.style.transform = `scaleX(${(levelPct / 100).toFixed(3)})`;
    setAttr(meterTrack, 'aria-valuenow', String(Math.round(levelPct / 10) * 10));
    setAttr(meterTrack, 'aria-valuetext', `${Math.round(levelPct / 10) * 10}%`);
    setAttr(meterTrack, 'aria-label', t('meter.label', lang(state)));
  };

  const refresh = (state: PanelState): void => {
    if (destroyed) return;
    const l = lang(state);

    // wizard
    const isSound = usesMicrophone(state.settings.signalSource);
    cal.hidden = !isSound;
    const phase = state.calibration;
    setText(calStatus, t(calibrationStatusKey(state.calibratedLevels), l));
    calAskFirst.hidden = !(state.calibratedLevels === null && phase.kind === 'idle');
    setText(calAskFirst, t(CALIBRATION_ASK_FIRST_KEY, l));
    calMessage.hidden = phase.kind === 'idle';
    setText(calMessage, phase.kind === 'idle' ? '' : t(blowWording(calibrationPhaseMessageKey(phase), state), l));
    const running = phase.kind === 'running';
    calBar.hidden = !running;
    if (phase.kind === 'running') {
      const pct = Math.round(phase.progress * 100);
      calBarFill.style.transform = `scaleX(${phase.progress.toFixed(3)})`;
      setAttr(calBar, 'aria-valuenow', String(pct));
      setAttr(calBar, 'aria-valuetext', `${pct}%`);
      setAttr(calBar, 'aria-label', t('calibration.progress', l));
    }
    const retry = showsRetry(phase);
    startButton.hidden = !(showsStart(phase) && !retry);
    retryButton.hidden = !retry;
    const hc = state.settings.highContrast;
    startCaption.update(t('calibration.start', l), hc);
    retryCaption.update(t(CALIBRATION_RETRY_KEY, l), hc);

    // meter
    meterLabelText.update(t('meter.label', l), hc);
    setText(legendGateText, t('meter.gate', l));
    setText(legendOffText, t('meter.offThreshold', l));
    if (isSound) refreshMeter(state);

    // test area
    setText(padText, t('test.pad', l));
    setAttr(pad, 'aria-label', t('test.pad', l));
    countText.update(t('test.count', l, { count }), hc);
    setText(rawEl, `${t('test.raw', l)}: ${t(state.rawSignalOn ? 'test.raw.on' : 'test.raw.off', l)}`);
    logLabelText.update(t('test.log', l), hc);
    resetCaption.update(t('test.reset', l), hc);
    emptyEl.hidden = state.testArea.length > 0;
    setText(emptyEl, t('test.empty', l));
    logList.hidden = state.testArea.length === 0;
    logLabel.hidden = false;
    const logKey = `${l}|${state.testArea.map((e) => `${e.kind}@${e.atMs}`).join(',')}`;
    if (logKey !== lastLogKey) {
      lastLogKey = logKey;
      logList.replaceChildren(
        ...state.testArea.map((entry) => {
          const li = el('li');
          li.textContent = t(entry.kind === 'hold' ? 'test.entry.hold' : 'test.entry.press', l, {
            time: (entry.atMs / 1000).toFixed(1),
          });
          return li;
        }),
      );
    }
  };

  // ---- ticking while open --------------------------------------------------
  let timer: ReturnType<typeof setInterval> | null = null;

  const tick = (): void => {
    if (destroyed) return;
    const state = props.getState();
    if (state.screen !== 'open') return;
    const at = Math.max(now(), lastTs);
    lastTs = at;
    syncFilters(at);
    const events = engine.advanceTo(at);
    if (events.length > 0) {
      emit(events);
      view.render(props.getState());
    } else {
      refresh(state);
    }
  };

  const startTick = (): void => {
    if (timer === null) timer = setInterval(tick, TICK_MS);
  };
  const stopTick = (): void => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  // ---- render hook ---------------------------------------------------------
  let prevScreen: PanelState['screen'] = 'closed';
  let prevOpenedAt = Number.NaN;
  let prevSource: PanelState['settings']['signalSource'] | null = null;
  let prevAdapter: SoundAdapter | null = null;
  let prevSensitivity = Number.NaN;
  let prevLevels: PanelState['calibratedLevels'] | undefined;
  let prevGate: GateSettings | null = null;

  const hook = (state: PanelState): void => {
    if (destroyed) return;
    const at = Math.max(now(), lastTs);

    // Test_Area: fresh clock and counters on every open and every reset.
    if (state.screen === 'open') {
      if (prevScreen !== 'open' || state.testAreaOpenedAtMs !== prevOpenedAt) resetTest();
      startTick();
    } else {
      stopTick();
    }
    prevScreen = state.screen;
    prevOpenedAt = state.testAreaOpenedAtMs;

    // A source change drops the old source's raw state.
    if (prevSource !== null && prevSource !== state.settings.signalSource) {
      engine = new SignalEngine(props.getFilters());
      lastFilters = props.getFilters();
      if (state.rawSignalOn) props.dispatch({ type: 'rawSignalChanged', on: false });
    }
    prevSource = state.settings.signalSource;
    syncFilters(at);

    // The panel closed (or the phase left "running") while a run is active: cancel it.
    const adapter = props.getSoundAdapter();
    if (currentRun !== null && state.calibration.kind !== 'running') {
      currentRun.cancelled = true;
      currentRun = null;
      adapter?.cancelCalibration();
    }

    // Sensitivity or calibration levels changed: recompute the Gate and apply it at once.
    if (
      adapter !== null &&
      (adapter !== prevAdapter ||
        state.settings.sensitivity !== prevSensitivity ||
        state.calibratedLevels !== prevLevels)
    ) {
      adapter.setSensitivity(1 - state.settings.sensitivity / 100);
      const computed =
        state.calibratedLevels === null
          ? adapter.getGateSettings()
          : computeGateForSensitivity(state.calibratedLevels, state.settings.sensitivity);
      if (
        prevGate === null ||
        prevGate.gate !== computed.gate ||
        prevGate.hysteresisMargin !== computed.hysteresisMargin
      ) {
        prevGate = { gate: computed.gate, hysteresisMargin: computed.hysteresisMargin };
        props.onGateChanged?.(prevGate);
      }
    }
    prevAdapter = adapter;
    prevSensitivity = state.settings.sensitivity;
    prevLevels = state.calibratedLevels;

    refresh(props.getState());
  };

  const unsubscribe = view.addRenderHook(hook);
  hook(props.getState());

  return {
    pushLevel(level: number): void {
      latestLevel = Number.isFinite(level) ? level : 0;
    },
    pushSoundRaw(timestamp: number, on: boolean): void {
      feedRaw('sound', timestamp, on);
    },
    pushMotionRaw(timestamp: number, on: boolean): void {
      feedRaw('motion', timestamp, on);
    },
    destroy(): void {
      if (destroyed) return;
      if (currentRun !== null) {
        currentRun.cancelled = true;
        currentRun = null;
        props.getSoundAdapter()?.cancelCalibration();
      }
      destroyed = true;
      stopTick();
      unsubscribe();
      padAdapter.stop();
      for (const type of STOPPED) view.root.removeEventListener(type, stop);
      cal.remove();
      test.remove();
      ownStyle?.remove();
    },
  };
}

import { SONG_IDS, type ConsoleSettings } from '../settings/console-settings';
import type { SoundAdapterErrorReason } from '../adapters/sound-adapter';
import { isInAppBrowser, micHelpKeys, micPlatform } from './mic-help';
import {
  PERCENT_MAX,
  PERCENT_MIN,
  REPETITION_TARGET_MAX,
  REPETITION_TARGET_MIN,
  SCAN_INTERVAL_MAX_MS,
  SCAN_INTERVAL_MIN_MS,
} from '../settings/console-settings';
import { repetitionsCountKey, t, type Lang } from '../i18n/i18n';
import { PALETTE, paletteCssVariables, type PaletteToken } from './art/palette';
import { GHOST, spriteTextureData, type Sprite } from './art/sprites';
import { createPixelHeading, type PixelHeading } from './heading-blitter';
import type { PanelEvent, PanelState } from './panel-reducer';

/**
 * Settings panel view (plain DOM, no Phaser). It draws a modal dialog over the
 * canvas parent with a normal mouse, touch and keyboard form for adults.
 *
 * Radically simple at the top: language, day or night, volume, high contrast and
 * "Reset to default settings" (with a confirmation). Everything else waits in a
 * collapsed "Advanced settings (for therapists)" section, closed every time the
 * panel opens, so nothing changes by accident; with the defaults it is never needed.
 * It owns no state: it reads `getState()`, sends `PanelEvent`s through
 * `dispatch`, and redraws only the nodes whose bound value changed.
 * It knows nothing about boot wiring, storage or the microphone.
 *
 * Look: a 16-bit menu window ("pixel headings, readable body"). Headings,
 * labels and button captions are `kiro8` pixel text from the heading blitter
 * (canvas hidden from assistive technology, real text in a visually hidden
 * span); descriptions and numbers use the body font at >= 16 px. Every colour
 * comes from the palette CSS variables, so high contrast follows the mode.
 */

export interface TherapistPanelViewProps {
  /** Element the overlay is appended to (the canvas parent). */
  readonly parent: HTMLElement;
  readonly getState: () => PanelState;
  readonly dispatch: (event: PanelEvent) => void;
  /** Element that receives focus when the panel closes (the hatch button). */
  readonly getHatchElement?: () => HTMLElement | null;
  /** Called from "Try the microphone again" (a user gesture): the voice is the way to play again. */
  readonly onRequestSoundSource?: () => void;
  /** The default settings for this device ("Reset to default settings"). */
  readonly getDefaults?: () => ConsoleSettings;
}

/** Empty containers that tasks 10.2 and 10.3 fill with the wizard, test area and link controls. */
export interface TherapistPanelSlots {
  /** Calibration wizard and Level_Meter (the voice). */
  readonly calibration: HTMLElement;
  /** Test_Area. */
  readonly test: HTMLElement;
  /** Copy link button and read-only link field. */
  readonly link: HTMLElement;
  /** Motion access, start position and the live angle meter. Shown while phone movement is turned on. */
  readonly motion: HTMLElement;
}

export interface TherapistPanelView {
  /** Shows the panel, moves focus in and installs the Tab trap. Does not dispatch. */
  open(): void;
  /** Hides the panel, removes the trap and returns focus to the hatch. Does not dispatch. */
  close(): void;
  /** Redraws changed nodes and syncs visibility with `state.screen`. */
  render(state: PanelState): void;
  /**
   * Shows a microphone error (an I18n key, default `sound.error`, and the browser's error name)
   * with the steps to turn the microphone on, and (unless `switchToPress` is false) sets the
   * way to play back to tapping.
   */
  reportSoundError(key?: string, detail?: string, reason?: SoundAdapterErrorReason, switchToPress?: boolean): void;
  /** True while a microphone error (and its help) is shown. */
  hasMicrophoneError(): boolean;
  /** Clears the error and chooses the voice again. */
  retryMicrophone(): void;
  isOpen(): boolean;
  readonly root: HTMLElement;
  readonly slots: TherapistPanelSlots;
  /** Registers a function run on every render with the state (for 10.2 to 10.3). Returns an unsubscribe. */
  addRenderHook(hook: (state: PanelState) => void): () => void;
  destroy(): void;
}

type NumericField =
  | 'acceptanceDelayMs'
  | 'ignoreRepeatMs'
  | 'holdThresholdMs'
  | 'repetitionTarget'
  | 'scanIntervalMs'
  | 'volume'
  | 'sensitivity'
  | 'motionAngle'
  | 'timingWindow'
  | 'gameSpeed';

type ToggleField = 'highContrast' | 'reducedMotion' | 'bigScreen' | 'repetitionsAuto' | 'scanning' | 'motionControl';

interface SliderSpec {
  readonly field: NumericField;
  readonly labelKey: string;
  readonly descKey?: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly format: (value: number, lang: Lang) => string;
}

const ms = (v: number, lang: Lang): string => t('unit.ms', lang, { value: v });
const percent = (v: number, lang: Lang): string => t('unit.percent', lang, { value: v });
const degrees = (v: number, lang: Lang): string => t('unit.degrees', lang, { value: v });

const SLIDERS: Readonly<Record<NumericField, SliderSpec>> = {
  timingWindow: {
    field: 'timingWindow', labelKey: 'control.timingWindow', descKey: 'control.timingWindow.desc',
    min: 20, max: 100, step: 10, format: percent,
  },
  gameSpeed: {
    field: 'gameSpeed', labelKey: 'control.gameSpeed', descKey: 'control.gameSpeed.desc',
    min: 40, max: 160, step: 10, format: percent,
  },
  motionAngle: {
    field: 'motionAngle', labelKey: 'control.motionAngle', descKey: 'control.motionAngle.desc',
    min: 5, max: 90, step: 1, format: degrees,
  },
  acceptanceDelayMs: {
    field: 'acceptanceDelayMs', labelKey: 'control.acceptanceDelay', descKey: 'control.acceptanceDelay.desc',
    min: 0, max: 2000, step: 50, format: ms,
  },
  ignoreRepeatMs: {
    field: 'ignoreRepeatMs', labelKey: 'control.ignoreRepeat', descKey: 'control.ignoreRepeat.desc',
    min: 0, max: 3000, step: 50, format: ms,
  },
  holdThresholdMs: {
    field: 'holdThresholdMs', labelKey: 'control.holdThreshold', descKey: 'control.holdThreshold.desc',
    min: 300, max: 5000, step: 100, format: ms,
  },
  repetitionTarget: {
    field: 'repetitionTarget', labelKey: 'control.repetitionTarget', descKey: 'control.repetitionTarget.desc',
    min: REPETITION_TARGET_MIN, max: REPETITION_TARGET_MAX, step: 1,
    format: (v, lang) => t(repetitionsCountKey(v, lang), lang, { count: v }),
  },
  scanIntervalMs: {
    field: 'scanIntervalMs', labelKey: 'control.scanInterval', descKey: 'control.scanInterval.desc',
    min: SCAN_INTERVAL_MIN_MS, max: SCAN_INTERVAL_MAX_MS, step: 100,
    format: (v, lang) => t('unit.seconds', lang, { value: (v / 1000).toFixed(1) }),
  },
  volume: {
    field: 'volume', labelKey: 'control.volume',
    min: PERCENT_MIN, max: PERCENT_MAX, step: 5, format: percent,
  },
  sensitivity: {
    field: 'sensitivity', labelKey: 'control.sensitivity', descKey: 'control.sensitivity.desc',
    min: PERCENT_MIN, max: PERCENT_MAX, step: 1, format: percent,
  },
};

const STYLE_ID = 'sk-therapist-panel-style';

/** CSS px per art px for pixel text and pixel frames in the panel. */
const ART_PX = 2;

/**
 * CSS box-shadow pixel art (no image, colour from a CSS variable, so high
 * contrast follows the mode). The icon is drawn by a 2x2 pseudo-element: its
 * own background is the top-left pixel (which must be set) and every other set
 * pixel is a hard shadow copy at `(x * 2, y * 2)`.
 */
function pixelIconShadow(rows: readonly string[], colour: string): string {
  const parts: string[] = [];
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch !== '.' && (x !== 0 || y !== 0)) parts.push(`${x * ART_PX}px ${y * ART_PX}px 0 0 ${colour}`);
    });
  });
  return parts.join(',');
}

/** Close icon, 7x7 art px. */
const CLOSE_ICON = ['k.....k', 'kk...kk', '.kk.kk.', '..kkk..', '.kk.kk.', 'kk...kk', 'k.....k'];
/** Menu cursor marking the chosen segment, 4x7 art px. */
const CURSOR_ICON = ['k...', 'kk..', 'kkk.', 'kkkk', 'kkk.', 'kk..', 'k...'];

/** Notched 1-art-px outline drawn outside the box (pixel-window corners, no border-radius). */
const NOTCHED = (c: string): string => `0 -2px 0 0 ${c},0 2px 0 0 ${c},-2px 0 0 0 ${c},2px 0 0 0 ${c}`;
/** Hard 1-art-px `ink` drop shadow of a notched box, no blur. */
const DROP = '4px 2px 0 0 var(--sk-ink),2px 4px 0 0 var(--sk-ink)';
const BODY_FONT = '"Trebuchet MS","Segoe UI",system-ui,sans-serif';
/** Slider fill end: the knob centre (knob 28 px, travel = track width - knob). */
const FILL_END = 'calc(14px + (100% - 28px) * var(--sk-p,0))';
const TRACK_BG =
  `linear-gradient(to right,var(--sk-ember) 0 ${FILL_END},transparent 0) 0 100%/100% 2px no-repeat,` +
  `linear-gradient(to right,transparent 0 ${FILL_END},var(--sk-ink) 0) 0 0/100% 2px no-repeat,` +
  `linear-gradient(to right,var(--sk-gold) 0 ${FILL_END},var(--sk-indigo) 0)`;
const KNOB =
  'box-sizing:border-box;width:28px;height:28px;border:2px solid var(--sk-edge);border-radius:0;cursor:pointer;' +
  'background:linear-gradient(to right,transparent 0 8px,var(--sk-ember) 8px 10px,transparent 10px 14px,' +
  'var(--sk-ember) 14px 16px,transparent 16px) 0 50%/100% 12px no-repeat,var(--sk-pumpkin);' +
  'box-shadow:inset 2px 2px 0 0 var(--sk-gold),inset -2px -2px 0 0 var(--sk-ember)';
const KNOB_HC = 'background:var(--sk-cream);box-shadow:inset 0 0 0 2px #000';
const TRACK = `box-sizing:border-box;height:16px;border:2px solid var(--sk-edge);border-radius:0;background:${TRACK_BG}`;
/** Switch track and knob as background layers (knob: ink square with a light face), knob on `side`. */
const SWITCH_BG = (face: string, track: string, side: 'left' | 'right'): string => {
  const at = (inset: number): string => `${side} ${inset}px top ${inset}px`;
  return (
    `linear-gradient(${face},${face}) ${at(6)}/16px 16px no-repeat,` +
    `linear-gradient(var(--sk-ink),var(--sk-ink)) ${at(4)}/20px 20px no-repeat,${track}`
  );
};

// Colours: every text/background pair is >= 7:1 (cream on indigoDeep 13.9:1, cream on plum 9.5:1,
// gold on plum 7.5:1, cream on ink 16.7:1; high contrast white or yellow on black >= 19.6:1).
// Pixel units: 1 art px = 2 CSS px; outlines, bevels and offsets are whole art px.
const CSS = `
.sk-panel{${paletteCssVariables(false)}
  --sk-edge:var(--sk-ink);
  position:absolute;inset:0;z-index:50;overflow-y:auto;overflow-x:hidden;box-sizing:border-box;
  padding:0 16px;background:rgba(38,27,82,.6);color:var(--sk-cream);font:16px/1.5 ${BODY_FONT};
  opacity:0;visibility:hidden;transition:opacity .25s ease,visibility 0s linear .25s}
.sk-panel.sk-open{opacity:1;visibility:visible;transition:opacity .25s ease,visibility 0s}
.sk-panel.sk-reduced,.sk-panel.sk-reduced.sk-open{transition-duration:.25s}
.sk-panel *,.sk-panel *::before,.sk-panel *::after{box-sizing:border-box}
.sk-panel *{font-size:16px}
.sk-panel .sk-row[hidden],.sk-panel [hidden]{display:none}
.sk-panel .sk-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
  clip:rect(0,0,0,0);clip-path:inset(50%);white-space:nowrap;border:0}
.sk-panel canvas{image-rendering:pixelated}
.sk-panel .sk-words{position:relative;display:inline-flex;flex-wrap:wrap;align-items:center;column-gap:12px;row-gap:6px;
  line-height:0;max-width:100%}

.sk-panel .sk-sheet{position:relative;width:100%;max-width:640px;margin:20px auto 24px;display:flex;flex-direction:column;gap:34px;
  padding:0 22px 24px;color:var(--sk-cream);
  background:var(--sk-dither,none) 0 0/8px 8px repeat,var(--sk-indigo-deep);image-rendering:pixelated;
  box-shadow:inset 2px 2px 0 0 var(--sk-lavender),inset -2px -2px 0 0 var(--sk-plum),
    inset 4px 4px 0 0 var(--sk-ink),inset -4px -4px 0 0 var(--sk-ink),${NOTCHED('var(--sk-edge)')},${DROP}}

.sk-panel header{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;
  margin:4px -18px 0;padding:10px 12px 10px 14px;background:var(--sk-plum);
  box-shadow:inset 0 2px 0 0 var(--sk-lilac),0 2px 0 0 var(--sk-edge)}
.sk-panel h2{position:relative;flex:1 1 auto;display:flex;align-items:center;gap:12px;min-width:0;margin:0;line-height:0}
.sk-panel .sk-ghost{flex:none;width:32px;height:32px}
.sk-panel .sk-title-sm{display:none!important}
.sk-panel .sk-close{margin-left:auto;padding:10px 14px}
.sk-panel .sk-close::before{content:"";flex:none;width:2px;height:2px;margin:0 12px 12px 0;background:var(--sk-cream);
  box-shadow:${pixelIconShadow(CLOSE_ICON, 'var(--sk-cream)')}}

.sk-panel section{position:relative;display:flex;flex-direction:column;gap:22px;margin:0;padding:30px 18px 18px;
  background:var(--sk-indigo-deep);box-shadow:inset 2px 2px 0 0 var(--sk-ink),inset -2px -2px 0 0 var(--sk-dusk)}
.sk-panel h3{position:absolute;top:-15px;left:12px;max-width:calc(100% - 24px);margin:0;padding:5px 10px;
  display:flex;align-items:center;line-height:0;background:var(--sk-plum);
  box-shadow:inset 2px 2px 0 0 var(--sk-lilac),${NOTCHED('var(--sk-edge)')}}
.sk-panel fieldset{margin:0;padding:0;border:0;min-width:0}
.sk-panel legend{float:left;width:100%;margin:0 0 10px;padding:0}
.sk-panel legend + *{clear:both}
.sk-panel .sk-row{display:flex;flex-direction:column;gap:8px}
.sk-panel .sk-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 16px}
.sk-panel .sk-head label{line-height:0}
.sk-panel .sk-value{font-size:18px;font-weight:700;line-height:1.2;color:var(--sk-cream);font-variant-numeric:tabular-nums}
.sk-panel .sk-desc,.sk-panel .sk-purpose{margin:0;color:var(--sk-cream);line-height:1.45}
.sk-panel .sk-purpose{padding:0 4px}
.sk-panel .sk-guide{color:var(--sk-cream);text-decoration:underline;text-underline-offset:3px;padding:10px 4px;min-height:44px;display:inline-flex;align-items:center}
.sk-panel .sk-slot:not([hidden]){display:flex;flex-direction:column;gap:14px}
.sk-panel .sk-slot > button{align-self:flex-start}

.sk-panel button{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-width:44px;min-height:44px;
  padding:10px 16px;border:0;border-radius:0;background:var(--sk-plum);color:var(--sk-cream);
  font:700 16px/1.25 ${BODY_FONT};cursor:pointer;
  box-shadow:inset 2px 2px 0 0 var(--sk-lilac),inset -2px -2px 0 0 var(--sk-ink),${NOTCHED('var(--sk-edge)')},${DROP}}
.sk-panel button:hover{box-shadow:inset 2px 2px 0 0 var(--sk-lavender),inset -2px -2px 0 0 var(--sk-ink),
  ${NOTCHED('var(--sk-edge)')},${DROP}}
.sk-panel button:active{transform:translate(2px,2px);
  box-shadow:inset 2px 2px 0 0 var(--sk-ink),inset -2px -2px 0 0 var(--sk-lilac),${NOTCHED('var(--sk-edge)')}}

.sk-panel .sk-choice{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:2px;padding:2px;
  background:var(--sk-ink);box-shadow:inset -2px -2px 0 0 var(--sk-dusk)}
.sk-panel .sk-choice label{position:relative;display:flex;align-items:center;gap:6px;min-height:48px;min-width:44px;
  padding:8px 12px 8px 10px;cursor:pointer;background:var(--sk-indigo-deep);
  box-shadow:inset 2px 2px 0 0 var(--sk-ink)}
.sk-panel .sk-choice label:hover{background:var(--sk-indigo)}
.sk-panel .sk-choice label::before{content:"";flex:none;width:2px;height:2px;margin:0 6px 12px 0;
  background:var(--sk-gold);box-shadow:${pixelIconShadow(CURSOR_ICON, 'var(--sk-gold)')};visibility:hidden}
.sk-panel .sk-choice label.sk-on{background:var(--sk-plum);
  box-shadow:inset 0 0 0 2px var(--sk-gold),inset 4px 4px 0 0 var(--sk-lilac)}
.sk-panel .sk-choice label.sk-on::before{visibility:visible}
.sk-panel .sk-choice input{position:absolute;left:0;top:0;width:1px;height:1px;margin:0;opacity:0;pointer-events:none}
.sk-panel .sk-row-3{container-type:inline-size}
.sk-panel .sk-choice-3{grid-template-columns:1fr}
@container (min-width:480px){.sk-panel .sk-choice-3{grid-template-columns:repeat(3,1fr)}}

.sk-panel .sk-toggle{display:flex;flex-wrap:wrap;align-items:center;gap:12px;min-height:44px;min-width:44px;padding:4px 0;cursor:pointer}
.sk-panel .sk-toggle > span:first-child{flex:1 1 0;line-height:0}
.sk-panel .sk-toggle .sk-value{flex:none;text-align:right}
.sk-panel .sk-toggle .sk-switch{flex:none;display:flex;align-items:center;gap:12px;margin-left:auto}
.sk-panel .sk-toggle input{-webkit-appearance:none;appearance:none;flex:none;width:64px;height:32px;margin:0;cursor:pointer;
  border:2px solid var(--sk-edge);border-radius:0;
  background:${SWITCH_BG('var(--sk-lavender)', 'var(--sk-indigo)', 'left')};box-shadow:inset 0 2px 0 0 var(--sk-ink)}
.sk-panel .sk-toggle input:checked{background:${SWITCH_BG('var(--sk-cream)', 'var(--sk-gold)', 'right')};
  box-shadow:inset 0 -2px 0 0 var(--sk-ember)}

.sk-panel input[type=range]{-webkit-appearance:none;appearance:none;display:block;width:100%;height:44px;margin:0;
  background:transparent;cursor:pointer}
.sk-panel input[type=range]::-webkit-slider-runnable-track{${TRACK}}
.sk-panel input[type=range]::-moz-range-track{${TRACK}}
.sk-panel input[type=range]::-moz-range-progress{background:transparent}
.sk-panel input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;margin-top:-8px;${KNOB}}
.sk-panel input[type=range]::-moz-range-thumb{${KNOB}}

.sk-panel :focus-visible{outline:2px solid var(--sk-gold);outline-offset:2px}
.sk-panel .sk-choice label:has(:focus-visible),.sk-panel .sk-toggle:has(:focus-visible){
  z-index:1;outline:2px solid var(--sk-gold);outline-offset:2px}
.sk-panel .sk-error{margin:0;padding:10px 14px;background:var(--sk-ink);color:var(--sk-cream);font-weight:700;
  box-shadow:inset 0 0 0 2px var(--sk-pumpkin)}
.sk-panel .sk-mic-help:not([hidden]){display:flex;flex-direction:column;gap:8px;padding:10px 14px;background:var(--sk-ink);
  color:var(--sk-cream);box-shadow:inset 0 0 0 2px var(--sk-pumpkin)}
.sk-panel .sk-mic-help-title{margin:0;font-weight:700}
.sk-panel .sk-mic-help ol{margin:0;padding-left:22px;line-height:1.45;display:flex;flex-direction:column;gap:6px}
.sk-panel .sk-mic-help button{align-self:flex-start}

.sk-panel .sk-top{padding-top:22px}
.sk-panel .sk-reset-confirm:not([hidden]){display:flex;flex-direction:column;gap:12px;padding:12px 14px;background:var(--sk-ink);
  box-shadow:inset 0 0 0 2px var(--sk-pumpkin)}
.sk-panel .sk-reset-confirm p{margin:0;font-weight:700}
.sk-panel .sk-reset-buttons{display:flex;flex-wrap:wrap;gap:12px}
.sk-panel .sk-reset-yes{background:var(--sk-ember)}
.sk-panel details.sk-advanced{display:flex;flex-direction:column}
.sk-panel details.sk-advanced > summary{list-style:none;display:flex;align-items:center;gap:12px;min-height:52px;padding:10px 14px;
  cursor:pointer;background:var(--sk-plum);line-height:0;
  box-shadow:inset 2px 2px 0 0 var(--sk-lilac),inset -2px -2px 0 0 var(--sk-ink),${NOTCHED('var(--sk-edge)')},${DROP}}
.sk-panel details.sk-advanced > summary::-webkit-details-marker{display:none}
.sk-panel details.sk-advanced > summary::before{content:"";flex:none;width:2px;height:2px;margin:0 6px 12px 0;
  background:var(--sk-gold);box-shadow:${pixelIconShadow(CURSOR_ICON, 'var(--sk-gold)')}}
.sk-panel details.sk-advanced[open] > summary::before{transform:rotate(90deg) translate(4px,-6px)}
.sk-panel .sk-advanced-desc{margin:14px 4px 0}
.sk-panel .sk-advanced-body{display:flex;flex-direction:column;gap:34px;margin-top:30px}
.sk-panel.sk-contrast details.sk-advanced > summary{background:#000;box-shadow:inset 0 0 0 2px #fff}

.sk-panel.sk-contrast{${paletteCssVariables(true)}
  --sk-edge:#fff;background:#000}
.sk-panel.sk-contrast .sk-sheet{background:#000;box-shadow:0 0 0 2px #fff}
.sk-panel.sk-contrast section,.sk-panel.sk-contrast .sk-choice label{box-shadow:inset 0 0 0 2px #fff}
.sk-panel.sk-contrast .sk-choice label.sk-on{box-shadow:inset 0 0 0 4px #ff0}
.sk-panel.sk-contrast .sk-choice label:hover{background:#000}
.sk-panel.sk-contrast input[type=range]::-webkit-slider-thumb{${KNOB_HC}}
.sk-panel.sk-contrast input[type=range]::-moz-range-thumb{${KNOB_HC}}
.sk-panel.sk-contrast :focus-visible,.sk-panel.sk-contrast .sk-choice label:has(:focus-visible),
.sk-panel.sk-contrast .sk-toggle:has(:focus-visible){outline:2px solid #ff0;outline-offset:2px}

@media (max-width:679.98px){
  .sk-panel .sk-title-lg{display:none!important}
  .sk-panel .sk-title-sm{display:inline-block!important}
  .sk-panel .sk-close .sk-pixel-heading{display:none!important}
  .sk-panel .sk-close{padding:10px 15px}
  .sk-panel .sk-close::before{margin:0 12px 12px 0}
}
@media (max-width:479.98px){
  .sk-panel{padding:0;background:var(--sk-indigo-deep)}
  .sk-panel .sk-sheet{max-width:none;min-height:100%;margin:0;padding:0 14px 20px;gap:32px;
    box-shadow:inset 2px 2px 0 0 var(--sk-lavender),inset -2px -2px 0 0 var(--sk-plum),
      inset 4px 4px 0 0 var(--sk-ink),inset -4px -4px 0 0 var(--sk-ink)}
  .sk-panel header{margin:4px -10px 0;padding:8px 10px}
  .sk-panel section{padding:30px 12px 16px}
  .sk-panel.sk-contrast{background:#000}
  .sk-panel.sk-contrast .sk-sheet{box-shadow:inset 0 0 0 2px #fff}
}
`;

/** 4x4 ordered (Bayer) threshold matrix. */
const BAYER_4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
/** Cells of 16 lit in the window texture: 2 = a sparse, very quiet diagonal dot grid. */
const DITHER_LEVEL = 2;

/**
 * The window fill texture: an 8x8 CSS-px tile (4x4 art px) of `indigoDeep` with
 * `indigo` dots on the Bayer cells below `DITHER_LEVEL`, as a PNG data URL.
 * `null` when there is no 2D canvas (the fill then stays flat).
 */
function ditherDataUrl(doc: Document): string | null {
  try {
    const canvas = doc.createElement('canvas');
    canvas.width = 4 * ART_PX;
    canvas.height = 4 * ART_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = PALETTE.indigoDeep;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = PALETTE.indigo;
    BAYER_4.forEach((row, y) => {
      row.forEach((v, x) => {
        if (v < DITHER_LEVEL) ctx.fillRect(x * ART_PX, y * ART_PX, ART_PX, ART_PX);
      });
    });
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/** Draws a sprite into `canvas` at an integer CSS scale (one backing px per CSS px). */
function drawSprite(canvas: HTMLCanvasElement, sprite: Sprite, highContrast: boolean, scale: number): void {
  const { data, palette } = spriteTextureData(sprite, highContrast);
  const width = (data[0]?.length ?? 0) * scale;
  const height = data.length * scale;
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  data.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const colour = palette[ch];
      if (colour === undefined) return;
      ctx.fillStyle = colour;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    });
  });
}

/**
 * Pixel text that wraps between words: one `createPixelHeading` per word (each
 * hidden from assistive technology) and one visually hidden span with the
 * whole text, so labels and legends keep a normal accessible name.
 */
interface PixelWords {
  readonly element: HTMLSpanElement;
  update(text: string, highContrast: boolean): void;
}

function createPixelWords(token: PaletteToken): PixelWords {
  const element = document.createElement('span');
  element.className = 'sk-words';
  const label = document.createElement('span');
  label.className = 'sk-sr';
  element.appendChild(label);
  const words: PixelHeading[] = [];
  let current: string | undefined;
  let hc = false;
  return {
    element,
    update(text, highContrast): void {
      if (text === current && highContrast === hc) return;
      current = text;
      hc = highContrast;
      label.textContent = text;
      const parts = text.split(' ').filter((w) => w.length > 0);
      parts.forEach((word, i) => {
        const existing = words[i];
        if (existing !== undefined) {
          existing.update(word, highContrast);
          return;
        }
        const heading = createPixelHeading(word, { token, highContrast, pixelSize: ART_PX });
        heading.element.setAttribute('aria-hidden', 'true');
        element.insertBefore(heading.element, label);
        words.push(heading);
      });
      while (words.length > parts.length) words.pop()?.element.remove();
    },
  };
}

const FOCUSABLE = 'button,input,select,textarea,a[href],summary,[tabindex]:not([tabindex="-1"])';

let instanceCounter = 0;

interface Binding {
  last: string | undefined;
  readonly key: (state: PanelState) => string;
  readonly apply: (state: PanelState) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createTherapistPanelView(props: TherapistPanelViewProps): TherapistPanelView {
  const id = `sk-panel-${++instanceCounter}`;
  const bindings: Binding[] = [];
  const hooks = new Set<(state: PanelState) => void>();
  let opened = false;
  let destroyed = false;
  let soundError = false;
  let soundErrorText = 'sound.error';
  let soundErrorDetail: string | undefined;
  let soundErrorReason: SoundAdapterErrorReason | undefined;
  let lastScreen: PanelState['screen'] | undefined;

  const lang = (s: PanelState): Lang => s.settings.language;
  const hc = (s: PanelState): boolean => s.settings.highContrast;
  const bind = (key: (s: PanelState) => string, apply: (s: PanelState) => void): void => {
    bindings.push({ last: undefined, key, apply });
  };
  /** Binds the text of a node to an I18n key; redraws only when the language changes. */
  const bindText = (node: HTMLElement, i18nKey: string, attr?: 'aria-label'): void => {
    bind(
      (s) => lang(s),
      (s) => {
        const text = t(i18nKey, lang(s));
        if (attr === undefined) node.textContent = text;
        else node.setAttribute(attr, text);
      },
    );
  };
  /** Redraws pixel text from an I18n key when the language or the colour mode changes. */
  const bindPixel = (update: (text: string, highContrast: boolean) => void, i18nKey: string): void => {
    bind(
      (s) => `${lang(s)}|${hc(s)}`,
      (s) => update(t(i18nKey, lang(s)), hc(s)),
    );
  };
  /** Appends wrapping pixel text (labels, legends, section headings) bound to an I18n key. */
  const pixelWords = (parent: HTMLElement, i18nKey: string, token: PaletteToken = 'cream'): void => {
    const words = createPixelWords(token);
    parent.appendChild(words.element);
    bindPixel((text, highContrast) => words.update(text, highContrast), i18nKey);
  };
  /** One-line pixel caption (title, button captions), hidden from assistive technology. */
  const pixelCaption = (token: PaletteToken, pixelSize: number, className: string): PixelHeading => {
    const heading = createPixelHeading('', { token, pixelSize });
    heading.element.classList.add(className);
    heading.element.setAttribute('aria-hidden', 'true');
    return heading;
  };

  // ---- style -------------------------------------------------------------
  let ownStyle: HTMLStyleElement | null = null;
  if (document.getElementById(STYLE_ID) === null) {
    ownStyle = el('style');
    ownStyle.id = STYLE_ID;
    ownStyle.textContent = CSS;
    document.head.appendChild(ownStyle);
  }

  // ---- shell -------------------------------------------------------------
  if (getComputedStyle(props.parent).position === 'static') props.parent.style.position = 'relative';

  const root = el('div', 'sk-panel');
  root.id = id;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', `${id}-title`);
  const dither = ditherDataUrl(document);
  if (dither !== null) root.style.setProperty('--sk-dither', `url("${dither}")`);

  const sheet = el('div', 'sk-sheet');
  root.appendChild(sheet);

  const header = el('header');
  const title = el('h2');
  title.id = `${id}-title`;
  const ghost = el('canvas', 'sk-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  const ghostSprite = GHOST.idle[0];
  if (ghostSprite !== undefined) bind((s) => String(hc(s)), (s) => drawSprite(ghost, ghostSprite, hc(s), ART_PX));
  // Two sizes of the same title; CSS shows one (3x on wide screens, 2x below 680 px).
  const titleLarge = pixelCaption('gold', 3, 'sk-title-lg');
  const titleSmall = pixelCaption('gold', ART_PX, 'sk-title-sm');
  const titleText = el('span', 'sk-sr');
  bindText(titleText, 'panel.title');
  bindPixel((text, highContrast) => {
    titleLarge.update(text, highContrast);
    titleSmall.update(text, highContrast);
  }, 'panel.title');
  title.append(ghost, titleLarge.element, titleSmall.element, titleText);
  const closeButton = el('button', 'sk-close');
  closeButton.type = 'button';
  const closeCaption = pixelCaption('cream', ART_PX, 'sk-cap');
  closeButton.appendChild(closeCaption.element);
  bindPixel((text, highContrast) => closeCaption.update(text, highContrast), 'button.closePanel');
  bindText(closeButton, 'a11y.closePanel', 'aria-label');
  header.append(title, closeButton);
  sheet.appendChild(header);

  const status = el('p', 'sk-error');
  status.setAttribute('role', 'alert');
  status.hidden = true;
  bind(
    (s) => `${soundError}|${soundErrorText}|${soundErrorDetail ?? ''}|${lang(s)}`,
    (s) => {
      status.hidden = !soundError;
      status.textContent = soundError
        ? `${t(soundErrorText, lang(s))}${soundErrorDetail === undefined ? '' : ` (${soundErrorDetail})`}`
        : '';
    },
  );
  sheet.appendChild(status);

  // How to turn the microphone on: the steps for this phone and browser, and "Try again".
  // A page can ask for the microphone but never force the browser's prompt once access is
  // blocked, so the person gets the way to turn it on themselves.
  const micHelp = el('div', 'sk-mic-help');
  micHelp.hidden = true;
  const micHelpTitle = el('p', 'sk-mic-help-title');
  const micSteps = el('ol');
  const micRetry = el('button');
  micRetry.type = 'button';
  micHelp.append(micHelpTitle, micSteps, micRetry);
  sheet.appendChild(micHelp);
  const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const touchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints;
  const platform = micPlatform(agent, touchPoints > 1);
  const inApp = isInAppBrowser(agent);
  bind(
    (s) => `${soundError}|${soundErrorReason ?? ''}|${lang(s)}`,
    (s) => {
      micHelp.hidden = !soundError;
      if (!soundError) return;
      micHelpTitle.textContent = t('mic.help.title', lang(s));
      micSteps.replaceChildren(
        ...micHelpKeys(soundErrorReason, platform, inApp).map((key) => {
          const item = el('li');
          item.textContent = t(key, lang(s));
          return item;
        }),
      );
      micRetry.textContent = t('mic.retry', lang(s));
    },
  );
  const retryMicrophone = (): void => {
    soundError = false;
    // Inside the click: a user gesture, which the browser's microphone prompt may need.
    send({ type: 'settingChanged', field: 'signalSource', value: 'sound' });
    props.onRequestSoundSource?.();
    render(props.getState());
  };
  micRetry.addEventListener('click', retryMicrophone);

  const section = (groupKey: string, parent: HTMLElement = sheet): HTMLElement => {
    const sec = el('section');
    const heading = el('h3');
    heading.id = `${id}-${groupKey}`;
    pixelWords(heading, groupKey, 'gold');
    sec.setAttribute('aria-labelledby', heading.id);
    sec.appendChild(heading);
    parent.appendChild(sec);
    return sec;
  };

  const render = (state: PanelState): void => {
    if (destroyed) return;
    root.classList.toggle('sk-contrast', state.settings.highContrast);
    root.classList.toggle('sk-reduced', state.settings.reducedMotion);
    for (const b of bindings) {
      const key = b.key(state);
      if (key !== b.last) {
        b.last = key;
        b.apply(state);
      }
    }
    if (state.screen !== lastScreen) {
      lastScreen = state.screen;
      if (state.screen === 'open' && !opened) open();
      else if (state.screen === 'closed' && opened) close();
    }
    for (const hook of hooks) hook(state);
  };

  const send = (event: PanelEvent): void => {
    props.dispatch(event);
    render(props.getState());
  };

  const requestClose = (): void => {
    send({ type: 'close' });
    close();
  };

  // ---- control builders --------------------------------------------------
  const descFor = (row: HTMLElement, descKey: string | undefined): string | undefined => {
    if (descKey === undefined) return undefined;
    const desc = el('p', 'sk-desc');
    desc.id = `${row.id}-desc`;
    bindText(desc, descKey);
    row.appendChild(desc);
    return desc.id;
  };

  const buildChoice = <F extends 'language' | 'stepReveal' | 'theme' | 'song'>(
    parent: HTMLElement,
    field: F,
    labelKey: string,
    descKey: string | undefined,
    options: ReadonlyArray<{ value: ConsoleSettings[F]; labelKey: string }>,
    onChosen?: (value: ConsoleSettings[F]) => void,
  ): HTMLElement => {
    const row = el('div', 'sk-row');
    row.id = `${id}-${field}`;
    const set = el('fieldset');
    const legend = el('legend');
    pixelWords(legend, labelKey);
    set.appendChild(legend);
    const group = el('div', options.length === 3 ? 'sk-choice sk-choice-3' : 'sk-choice');
    if (options.length === 3) row.classList.add('sk-row-3');
    const inputs: Array<{ input: HTMLInputElement; label: HTMLLabelElement; value: ConsoleSettings[F] }> = [];
    for (const opt of options) {
      const label = el('label');
      const input = el('input');
      input.type = 'radio';
      input.name = `${id}-${field}`;
      input.value = String(opt.value);
      input.addEventListener('change', () => {
        if (!input.checked) return;
        send({ type: 'settingChanged', field, value: opt.value });
        onChosen?.(opt.value);
      });
      const text = el('span');
      pixelWords(text, opt.labelKey);
      label.append(input, text);
      group.appendChild(label);
      inputs.push({ input, label, value: opt.value });
    }
    set.appendChild(group);
    const descId = descFor(row, descKey);
    if (descId !== undefined) set.setAttribute('aria-describedby', descId);
    row.insertBefore(set, row.firstChild);
    bind(
      (s) => String(s.settings[field]),
      (s) => {
        for (const o of inputs) {
          o.input.checked = o.value === s.settings[field];
          o.label.classList.toggle('sk-on', o.input.checked);
        }
      },
    );
    parent.appendChild(row);
    return row;
  };

  const buildSlider = (parent: HTMLElement, spec: SliderSpec): HTMLElement => {
    const row = el('div', 'sk-row');
    row.id = `${id}-${spec.field}`;
    const head = el('div', 'sk-head');
    const label = el('label');
    label.htmlFor = `${row.id}-input`;
    pixelWords(label, spec.labelKey);
    const value = el('output', 'sk-value');
    value.htmlFor = `${row.id}-input`;
    head.append(label, value);
    const input = el('input');
    input.type = 'range';
    input.id = `${row.id}-input`;
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.step);
    row.append(head, input);
    const descId = descFor(row, spec.descKey);
    if (descId !== undefined) input.setAttribute('aria-describedby', descId);
    input.addEventListener('input', () => {
      send({ type: 'settingChanged', field: spec.field, value: Number(input.value) });
    });
    bind(
      (s) => String(s.settings[spec.field]),
      (s) => {
        const v = s.settings[spec.field];
        if (Number(input.value) !== v) input.value = String(v);
        // Gold fill of the pixel track up to the knob centre (0..1 of the range).
        const p = Math.min(1, Math.max(0, (v - spec.min) / (spec.max - spec.min)));
        input.style.setProperty('--sk-p', String(p));
      },
    );
    bind(
      (s) => `${s.settings[spec.field]}|${lang(s)}`,
      (s) => {
        const text = spec.format(s.settings[spec.field], lang(s));
        value.textContent = text;
        input.setAttribute('aria-valuetext', text);
      },
    );
    parent.appendChild(row);
    return row;
  };

  const buildToggle = (parent: HTMLElement, field: ToggleField, labelKey: string, descKey?: string): HTMLElement => {
    const row = el('div', 'sk-row');
    row.id = `${id}-${field}`;
    const label = el('label', 'sk-toggle');
    const text = el('span');
    pixelWords(text, labelKey);
    const state = el('span', 'sk-value');
    const input = el('input');
    input.type = 'checkbox';
    // State text and switch wrap together below a long label (narrow screens).
    const control = el('span', 'sk-switch');
    control.append(state, input);
    label.append(text, control);
    input.addEventListener('change', () => {
      send({ type: 'settingChanged', field, value: input.checked });
    });
    bind(
      (s) => `${s.settings[field]}|${lang(s)}`,
      (s) => {
        input.checked = s.settings[field];
        label.classList.toggle('sk-on', input.checked);
        state.textContent = t(s.settings[field] ? 'value.on' : 'value.off', lang(s));
      },
    );
    row.appendChild(label);
    const descId = descFor(row, descKey);
    if (descId !== undefined) input.setAttribute('aria-describedby', descId);
    parent.appendChild(row);
    return row;
  };

  /** A plain button with a pixel caption; its accessible name is the caption's text. */
  const buildButton = (parent: HTMLElement, i18nKey: string, className?: string): HTMLButtonElement => {
    const button = el('button', className);
    button.type = 'button';
    const caption = pixelCaption('cream', ART_PX, 'sk-cap');
    button.appendChild(caption.element);
    bindPixel((text, highContrast) => caption.update(text, highContrast), i18nKey);
    bindText(button, i18nKey, 'aria-label');
    parent.appendChild(button);
    return button;
  };

  // ---- sections ----------------------------------------------------------
  // The top level: what anyone may change. No heading: it is the panel itself.
  const top = el('section', 'sk-top');
  top.setAttribute('aria-labelledby', `${id}-title`);
  sheet.appendChild(top);
  buildChoice(top, 'language', 'control.language', undefined, [
    { value: 'en', labelKey: 'control.language.en' },
    { value: 'pl', labelKey: 'control.language.pl' },
  ]);
  buildChoice(top, 'theme', 'control.theme', undefined, [
    { value: 'night', labelKey: 'control.theme.night' },
    { value: 'day', labelKey: 'control.theme.day' },
  ]);
  buildSlider(top, SLIDERS.volume);
  buildToggle(top, 'highContrast', 'control.highContrast', 'control.highContrast.desc');

  // "Reset to default settings", with a confirmation, so it never happens by accident.
  const resetRow = el('div', 'sk-row');
  const resetButton = buildButton(resetRow, 'panel.reset');
  const resetConfirm = el('div', 'sk-reset-confirm');
  resetConfirm.hidden = true;
  resetConfirm.setAttribute('role', 'group');
  const resetQuestion = el('p');
  resetQuestion.id = `${id}-reset-question`;
  bindText(resetQuestion, 'panel.reset.confirm');
  resetConfirm.setAttribute('aria-labelledby', resetQuestion.id);
  const resetButtons = el('div', 'sk-reset-buttons');
  const resetYes = buildButton(resetButtons, 'panel.reset.yes', 'sk-reset-yes');
  const resetNo = buildButton(resetButtons, 'panel.reset.no');
  resetConfirm.append(resetQuestion, resetButtons);
  resetRow.appendChild(resetConfirm);
  top.appendChild(resetRow);
  const showResetConfirm = (show: boolean): void => {
    resetConfirm.hidden = !show;
    resetButton.hidden = show;
    (show ? resetNo : resetButton).focus();
  };
  resetButton.addEventListener('click', () => showResetConfirm(true));
  resetNo.addEventListener('click', () => showResetConfirm(false));
  resetYes.addEventListener('click', () => {
    const defaults = props.getDefaults?.();
    if (defaults !== undefined) send({ type: 'settingsReset', defaults });
    showResetConfirm(false);
  });

  // Advanced settings (for therapists): collapsed, and closed again every time the panel opens.
  const advanced = el('details', 'sk-advanced');
  const advancedSummary = el('summary');
  pixelWords(advancedSummary, 'panel.advanced', 'gold');
  advanced.appendChild(advancedSummary);
  const advancedDesc = el('p', 'sk-desc sk-advanced-desc');
  bindText(advancedDesc, 'panel.advanced.desc');
  advanced.appendChild(advancedDesc);
  const advancedBody = el('div', 'sk-advanced-body');
  advanced.appendChild(advancedBody);
  sheet.appendChild(advanced);

  const voiceSection = section('panel.group.voice', advancedBody);
  buildSlider(voiceSection, SLIDERS.sensitivity);
  const calibrationSlot = el('div', 'sk-slot');
  calibrationSlot.id = `${id}-calibration`;
  voiceSection.appendChild(calibrationSlot);

  const filterSection = section('panel.group.filters', advancedBody);
  buildSlider(filterSection, SLIDERS.acceptanceDelayMs);
  buildSlider(filterSection, SLIDERS.ignoreRepeatMs);
  buildSlider(filterSection, SLIDERS.holdThresholdMs);

  const testSection = section('panel.group.test', advancedBody);
  const testSlot = el('div', 'sk-slot');
  testSlot.id = `${id}-test`;
  testSection.appendChild(testSlot);

  const gameSection = section('panel.group.game', advancedBody);
  buildToggle(gameSection, 'repetitionsAuto', 'control.repetitionsAuto');
  buildSlider(gameSection, SLIDERS.repetitionTarget);
  buildChoice(gameSection, 'stepReveal', 'control.stepReveal', 'control.stepReveal.desc', [
    { value: 'none', labelKey: 'control.stepReveal.none' },
    { value: 'numbers', labelKey: 'control.stepReveal.numbers' },
    { value: 'letters', labelKey: 'control.stepReveal.letters' },
  ]);
  buildSlider(gameSection, SLIDERS.timingWindow);
  buildSlider(gameSection, SLIDERS.gameSpeed);
  buildChoice(
    gameSection,
    'song',
    'control.song',
    'control.song.desc',
    SONG_IDS.map((value) => ({ value, labelKey: `song.${value}` })),
  );

  const scanningSection = section('panel.group.scanning', advancedBody);
  buildToggle(scanningSection, 'scanning', 'control.scanning', 'control.scanning.desc');
  const scanSpeedRow = buildSlider(scanningSection, SLIDERS.scanIntervalMs);
  bind(
    (s) => String(s.settings.scanning),
    (s) => {
      scanSpeedRow.hidden = !s.settings.scanning;
    },
  );

  const motionSection = section('panel.group.motion', advancedBody);
  buildToggle(motionSection, 'motionControl', 'control.motionControl', 'control.motionControl.desc');
  const motionAngleRow = buildSlider(motionSection, SLIDERS.motionAngle);
  const motionSlot = el('div', 'sk-slot');
  motionSlot.id = `${id}-motion`;
  motionSection.appendChild(motionSlot);
  bind(
    (s) => String(s.settings.motionControl),
    (s) => {
      motionAngleRow.hidden = !s.settings.motionControl;
      motionSlot.hidden = !s.settings.motionControl;
    },
  );

  const displaySection = section('panel.group.display', advancedBody);
  buildToggle(displaySection, 'reducedMotion', 'control.reducedMotion');
  buildToggle(displaySection, 'bigScreen', 'control.bigScreen');

  const linkSection = section('panel.group.link', advancedBody);
  const linkSlot = el('div', 'sk-slot');
  linkSlot.id = `${id}-link`;
  linkSection.appendChild(linkSlot);
  // The one-page guide for the therapist and the parent (EN and PL), next to the link it explains.
  const guide = el('a', 'sk-guide');
  guide.target = '_blank';
  guide.rel = 'noopener';
  bind(
    (s) => lang(s),
    (s) => {
      guide.textContent = t('panel.guide', lang(s));
      guide.href = `${import.meta.env.BASE_URL}guide.html#${lang(s)}`;
    },
  );
  linkSection.appendChild(guide);

  const purpose = el('p', 'sk-purpose');
  bindText(purpose, 'panel.purpose');
  sheet.appendChild(purpose);

  // ---- focus handling ----------------------------------------------------
  const focusables = (): HTMLElement[] =>
    Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (node) =>
        !(node as HTMLButtonElement).disabled &&
        node.closest('[hidden]') === null &&
        node.getClientRects().length > 0,
    );

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      requestClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusables();
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const first = items[0] as HTMLElement;
    const last = items[items.length - 1] as HTMLElement;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !root.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !root.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };

  const onFocusIn = (e: FocusEvent): void => {
    if (opened && e.target instanceof Node && !root.contains(e.target)) {
      focusables()[0]?.focus();
    }
  };

  closeButton.addEventListener('click', requestClose);

  function open(): void {
    if (destroyed || opened) return;
    opened = true;
    lastScreen = 'open';
    root.classList.add('sk-open');
    root.scrollTop = 0;
    // The advanced settings start closed and the reset unconfirmed, every time.
    advanced.open = false;
    resetConfirm.hidden = true;
    resetButton.hidden = false;
    root.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    focusables()[0]?.focus();
  }

  function close(): void {
    if (destroyed || !opened) return;
    opened = false;
    lastScreen = 'closed';
    root.classList.remove('sk-open');
    root.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('focusin', onFocusIn);
    props.getHatchElement?.()?.focus();
  }

  props.parent.appendChild(root);
  render(props.getState());

  return {
    open,
    close,
    render,
    hasMicrophoneError: () => soundError,
    retryMicrophone,
    reportSoundError(key?: string, detail?: string, reason?: SoundAdapterErrorReason, switchToPress = true): void {
      soundError = true;
      soundErrorText = key ?? 'sound.error';
      soundErrorDetail = detail;
      soundErrorReason = reason;
      if (switchToPress) send({ type: 'settingChanged', field: 'signalSource', value: 'press' });
      else render(props.getState());
    },
    isOpen: () => opened,
    root,
    slots: { calibration: calibrationSlot, test: testSlot, link: linkSlot, motion: motionSlot },
    addRenderHook(hook): () => void {
      hooks.add(hook);
      return () => {
        hooks.delete(hook);
      };
    },
    destroy(): void {
      if (destroyed) return;
      document.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('keydown', onKeyDown);
      destroyed = true;
      opened = false;
      hooks.clear();
      bindings.length = 0;
      root.remove();
      ownStyle?.remove();
    },
  };
}

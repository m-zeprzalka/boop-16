/**
 * Debug page: try the press and sound adapters by hand.
 * Settings and gate live in memory only. No storage, no cookie, no network.
 * No Phaser. Imports only from the skeleton public API.
 * Look: the shared palette tokens, the wall tile, and pixel-font headings and
 * button captions drawn onto small canvases (the real text stays for screen readers).
 * Production builds register the offline service worker, which caches only the app's own files.
 */
import {
  GHOST,
  OWN_SOUND_MARGIN_MS,
  PALETTE,
  PressAdapter,
  SPRITES,
  SignalEngine,
  SoundAdapter,
  paletteCssVariables,
  pushLogEntry,
  rasterizeText,
  registerServiceWorker,
  spriteTextureData,
  wrapText,
  type Adapter,
  type PaletteToken,
  type SignalEvent,
  type Sprite,
  type SoundAdapterError,
} from './skeleton/src/index';
import { installFontFaces } from './skeleton/src/console/font-face';

const MAX_LOG_ENTRIES = 100;

// The page's text is set in the console's pixel font (the TrueType files the build makes from font.ts).
installFontFaces(document, import.meta.env.BASE_URL);
const MUTE_MS = 1000 + OWN_SOUND_MARGIN_MS;
const TICK_MS = 20;
/** Level bar shows 0 to this value. Voice levels are small, so the full range 0..1 would hide them. */
const LEVEL_SCALE_MAX = 0.5;

// ---- look: palette tokens, pixel art and pixel-font text ------------------

/** CSS px per art px for the wall tile, the ghost and the select arrow. */
const WALL_PIXEL = 2;
const GHOST_PIXEL = 3;
const ARROW_PIXEL = 2;
/** Down arrow for the source select, in sprite palette letters (`c` = cream). */
const SELECT_ARROW: Sprite = { rows: ['ccccccc', '.ccccc.', '..ccc..', '...c...'] };

/** Paints a grid (one char per art px) at an integer pixel size; `colourOf` returns null for clear. */
function paintGrid(
  canvas: HTMLCanvasElement,
  rows: readonly string[],
  colourOf: (ch: string) => string | null,
  pixelSize: number,
): void {
  const artW = rows.reduce((w, row) => Math.max(w, row.length), 0);
  canvas.width = artW * pixelSize;
  canvas.height = rows.length * pixelSize;
  canvas.style.width = `${canvas.width}px`;
  canvas.style.height = `${canvas.height}px`;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const colour = colourOf(ch);
      if (colour === null) return;
      ctx.fillStyle = colour;
      ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
    });
  });
}

function paintSprite(canvas: HTMLCanvasElement, sprite: Sprite, pixelSize: number): void {
  const { data, palette } = spriteTextureData(sprite, false);
  paintGrid(canvas, data, (ch) => palette[ch] ?? null, pixelSize);
}

function spriteDataUrl(sprite: Sprite, pixelSize: number): string {
  const canvas = document.createElement('canvas');
  paintSprite(canvas, sprite, pixelSize);
  return `url("${canvas.toDataURL()}")`;
}

/** Text lines stacked into one grid; `center` centres each line in the widest one. */
function textRows(lines: readonly string[], token: PaletteToken, align: 'start' | 'center'): string[] {
  const grids = lines.map((line) => rasterizeText(line, token, 'bold'));
  const width = grids.reduce((w, g) => Math.max(w, g.width), 0);
  return grids.flatMap((g) => {
    const left = align === 'center' ? Math.floor((width - g.width) / 2) : 0;
    return g.rows.map((row) => ('.'.repeat(left) + row).padEnd(width, '.'));
  });
}

/** The largest size whose text fits on one line, else the smallest size wrapped to the width. */
function fitText(text: string, widthCss: number, sizes: readonly number[]): { lines: readonly string[]; size: number } {
  for (const size of sizes) {
    const lines = wrapText(text, widthCss, size, 'bold');
    if (lines.length <= 1) return { lines, size };
  }
  const size = sizes[sizes.length - 1] ?? 2;
  return { lines: wrapText(text, widthCss, size, 'bold'), size };
}

interface PixelTextOptions {
  readonly token: PaletteToken;
  /** CSS px per art px to try, largest first; each keeps the 10-px cell at least 16 CSS px. */
  readonly sizes: readonly number[];
  readonly align: 'start' | 'center';
}

/**
 * Replaces the text of `el` with a pixel-font canvas (hidden from assistive
 * technology) and a visually hidden span holding the same text. Wraps to the
 * width of `el` and redraws only when the lines or the size change.
 */
function pixelateText(el: HTMLElement, options: PixelTextOptions): void {
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  const canvas = document.createElement('canvas');
  canvas.className = 'pixel-text';
  canvas.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'sr-only';
  label.textContent = text;
  el.replaceChildren(canvas, label);

  const ink = PALETTE[options.token];
  let drawn = '';
  const draw = (): void => {
    const style = getComputedStyle(el);
    const width = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (!(width > 0)) return; // hidden: draw when it appears
    const { lines, size } = fitText(text, width, options.sizes);
    const key = `${size}|${lines.join('\n')}`;
    if (key === drawn) return;
    drawn = key;
    paintGrid(canvas, textRows(lines, options.token, options.align), (ch) => (ch === '.' ? null : ink), size);
  };
  // Draw on the next frame so a size change never re-enters the observer callback.
  new ResizeObserver(() => requestAnimationFrame(draw)).observe(el);
  draw();
}

function applyLook(): void {
  const tokens = document.createElement('style');
  tokens.textContent = `:root {\n${paletteCssVariables(false)}\n}`;
  document.head.append(tokens);
  document.documentElement.style.backgroundImage = spriteDataUrl(SPRITES.wallTile, WALL_PIXEL);

  const select = document.querySelector<HTMLSelectElement>('select');
  if (select !== null) select.style.backgroundImage = spriteDataUrl(SELECT_ARROW, ARROW_PIXEL);

  const ghost = document.querySelector<HTMLCanvasElement>('canvas.ghost');
  const idle = GHOST.idle[0];
  if (ghost !== null && idle !== undefined) paintSprite(ghost, idle, GHOST_PIXEL);

  for (const h1 of document.querySelectorAll<HTMLElement>('h1')) {
    pixelateText(h1, { token: 'cream', sizes: [3, 2], align: 'start' });
  }
  for (const h2 of document.querySelectorAll<HTMLElement>('h2')) {
    pixelateText(h2, { token: 'gold', sizes: [2], align: 'start' });
  }
  for (const button of document.querySelectorAll<HTMLElement>('button')) {
    pixelateText(button, { token: 'ink', sizes: [2], align: 'center' });
  }
}

applyLook();

// ---- behaviour ------------------------------------------------------------

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`Missing element #${id}`);
  return el as T;
}

const sourceSelect = byId<HTMLSelectElement>('source');
const micStart = byId<HTMLButtonElement>('mic-start');
const errorBox = byId<HTMLParagraphElement>('error');
const rawState = byId<HTMLParagraphElement>('raw-state');
const soundPanel = byId<HTMLElement>('sound-panel');
const levelFill = byId<HTMLDivElement>('level-fill');
const gateLine = byId<HTMLDivElement>('gate-line');
const offLine = byId<HTMLDivElement>('off-line');
const gateText = byId<HTMLParagraphElement>('gate-text');
const calibrateButton = byId<HTMLButtonElement>('calibrate');
const calibrationText = byId<HTMLParagraphElement>('calibration-text');
const muteButton = byId<HTMLButtonElement>('mute');
const muteText = byId<HTMLParagraphElement>('mute-text');
const eventList = byId<HTMLOListElement>('events');
const pressCountText = byId<HTMLParagraphElement>('press-count');

const filterInputs = {
  acceptanceDelayMs: byId<HTMLInputElement>('acceptance'),
  ignoreRepeatMs: byId<HTMLInputElement>('ignore'),
  holdThresholdMs: byId<HTMLInputElement>('hold'),
};
const filterOutputs = {
  acceptanceDelayMs: byId<HTMLOutputElement>('acceptance-out'),
  ignoreRepeatMs: byId<HTMLOutputElement>('ignore-out'),
  holdThresholdMs: byId<HTMLOutputElement>('hold-out'),
};

type FilterKey = keyof typeof filterInputs;
const filterKeys = Object.keys(filterInputs) as FilterKey[];

/** Reads a range input and keeps the value inside its own min and max. */
function readFilter(key: FilterKey): number {
  const input = filterInputs[key];
  const min = Number(input.min);
  const max = Number(input.max);
  const value = Number(input.value);
  const safe = Number.isNaN(value) ? min : value;
  return Math.min(max, Math.max(min, safe));
}

function readAllFilters(): Record<FilterKey, number> {
  return {
    acceptanceDelayMs: readFilter('acceptanceDelayMs'),
    ignoreRepeatMs: readFilter('ignoreRepeatMs'),
    holdThresholdMs: readFilter('holdThresholdMs'),
  };
}

let engine = new SignalEngine(readAllFilters());
let adapter: Adapter | null = null;
let soundAdapter: SoundAdapter | null = null;
let log: readonly string[] = [];
let muteUntil = 0;
let calibrating = false;
let lastLevel = 0;

function now(): number {
  return performance.now();
}

function showError(message: string | null): void {
  errorBox.hidden = message === null;
  errorBox.textContent = message ?? '';
}

function renderLog(): void {
  eventList.replaceChildren(
    ...log.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }),
  );
  pressCountText.textContent = `Presses accepted: ${engine.pressCount}`;
}

function record(events: readonly SignalEvent[]): void {
  if (events.length === 0) return;
  for (const event of events) {
    log = pushLogEntry(log, `${event.type.toUpperCase()}  ${event.timestamp.toFixed(0)} ms`, MAX_LOG_ENTRIES);
  }
  renderLog();
}

function setRawDisplay(on: boolean): void {
  rawState.dataset.on = String(on);
  rawState.textContent = on ? 'ON' : 'OFF';
}

function handleRaw(timestamp: number, on: boolean): void {
  setRawDisplay(on);
  record(engine.setRaw(on, timestamp));
}

function describeError(error: SoundAdapterError): string {
  return error.kind === 'permission-denied'
    ? 'The microphone is blocked. Allow microphone access in your browser settings, then press "Start microphone" again.'
    : 'No microphone could be used on this device or in this browser. Try the Press source instead.';
}

function stopAdapter(): void {
  adapter?.stop();
  adapter = null;
  soundAdapter = null;
  calibrating = false;
  calibrateButton.disabled = true;
  calibrationText.textContent = '';
  setRawDisplay(false);
  levelFill.style.width = '0%';
}

function resetEngine(): void {
  engine = new SignalEngine(readAllFilters());
  log = [];
  muteUntil = 0;
  muteText.textContent = '';
  renderLog();
}

function startPress(): void {
  const press = new PressAdapter();
  adapter = press;
  press.start(handleRaw);
}

async function startSound(): Promise<void> {
  showError(null);
  stopAdapter();
  resetEngine();
  const sound = new SoundAdapter({
    onLevel: (level) => {
      lastLevel = level;
    },
    onError: (error) => {
      showError(describeError(error));
      stopAdapter();
    },
  });
  adapter = sound;
  soundAdapter = sound;
  // Calibration works once the microphone is running, so enable the button after start resolves.
  await sound.start(handleRaw);
  if (soundAdapter === sound) {
    calibrateButton.disabled = false;
  }
}

function applySource(): void {
  showError(null);
  stopAdapter();
  resetEngine();
  const isSound = sourceSelect.value === 'sound';
  soundPanel.hidden = !isSound;
  micStart.hidden = !isSound;
  if (!isSound) startPress();
}

function updateFilters(): void {
  for (const key of filterKeys) {
    filterOutputs[key].textContent = String(readFilter(key));
  }
  engine.setFilterSettings(readAllFilters(), now());
}

function percent(level: number): string {
  return `${Math.min(100, Math.max(0, (level / LEVEL_SCALE_MAX) * 100)).toFixed(1)}%`;
}

function renderSoundPanel(): void {
  if (soundAdapter === null) return;
  const { gate, hysteresisMargin } = soundAdapter.getGateSettings();
  const offLevel = Math.max(0, gate - hysteresisMargin);
  levelFill.style.width = percent(lastLevel);
  gateLine.style.left = percent(gate);
  offLine.style.left = percent(offLevel);
  gateText.textContent = `Gate: ${gate.toFixed(3)}. Off at: ${offLevel.toFixed(3)}. Level: ${lastLevel.toFixed(3)}.`;
}

function tick(): void {
  const t = now();
  record(engine.advanceTo(t));
  if (muteUntil > 0) {
    const remaining = muteUntil - t;
    muteText.textContent = remaining > 0 ? `Muted: ${Math.ceil(remaining)} ms left` : 'Mute finished.';
    if (remaining <= 0) muteUntil = 0;
  }
  renderSoundPanel();
}

async function runCalibration(): Promise<void> {
  if (soundAdapter === null || calibrating) return;
  const sound = soundAdapter;
  calibrating = true;
  calibrateButton.disabled = true;
  calibrationText.textContent = 'Starting calibration. Stay quiet.';
  const result = await sound.calibrate(({ phase }) => {
    calibrationText.textContent =
      phase === 'silence' ? 'Step 1 of 2: stay quiet (2 s).' : 'Step 2 of 2: make your sound (3 s).';
  });
  if (soundAdapter !== sound) return;
  calibrating = false;
  calibrateButton.disabled = false;
  if (result.ok) {
    calibrationText.textContent = `Done. New gate: ${result.gate.toFixed(3)}.`;
  } else if (result.reason === 'insufficient-separation') {
    calibrationText.textContent =
      'The sound was too close to the quiet level. The old gate is kept. Try a louder sound.';
  } else {
    calibrationText.textContent = 'Not enough readings. The old gate is kept. Try again.';
  }
}

function mute(): void {
  const start = now();
  record(engine.setMuteWindow(start, start + MUTE_MS));
  muteUntil = start + MUTE_MS;
  muteText.textContent = `Muted: ${MUTE_MS} ms left`;
}

sourceSelect.addEventListener('change', applySource);
micStart.addEventListener('click', () => void startSound());
calibrateButton.addEventListener('click', () => void runCalibration());
muteButton.addEventListener('click', mute);
for (const key of filterKeys) {
  filterInputs[key].addEventListener('input', updateFilters);
}

updateFilters();
renderLog();
applySource();
setInterval(tick, TICK_MS);
registerServiceWorker();

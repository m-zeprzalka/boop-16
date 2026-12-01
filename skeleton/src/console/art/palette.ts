/**
 * Palette: the 16 colours of the "Moonlit playroom" art direction, the
 * 4-colour high-contrast collapse, material ramps and contrast helpers.
 * Pure data and functions. No DOM, no Phaser.
 */

export type PaletteToken =
  | 'ink'
  | 'indigoDeep'
  | 'indigo'
  | 'dusk'
  | 'periwinkle'
  | 'plum'
  | 'lilac'
  | 'lavender'
  | 'cream'
  | 'gold'
  | 'pumpkin'
  | 'ember'
  | 'mint'
  | 'wood'
  | 'woodDark'
  | 'woodLight';

/** Every token, in the order of the design table. */
export const PALETTE_TOKENS: ReadonlyArray<PaletteToken> = Object.freeze([
  'ink',
  'indigoDeep',
  'indigo',
  'dusk',
  'periwinkle',
  'plum',
  'lilac',
  'lavender',
  'cream',
  'gold',
  'pumpkin',
  'ember',
  'mint',
  'wood',
  'woodDark',
  'woodLight',
] as const);

/** Hex strings "#rrggbb"; exactly 16 entries. */
export const PALETTE: Readonly<Record<PaletteToken, string>> = Object.freeze({
  ink: '#170e2b', // every outline; darkest shade; text on light
  indigoDeep: '#261b52', // wall shadow; panel fill; TV-off screen
  indigo: '#3a3486', // wall mid
  dusk: '#5560b4', // wall light; night-sky dither; ghost shadow
  periwinkle: '#8f9de6', // wall/sky highlight; focus glow
  plum: '#5c2b66', // console shadow; label backing
  lilac: '#a67fd0', // console mid
  lavender: '#d8c6f4', // console light; panel bevel
  cream: '#fff3cf', // moon; ghost body; paper; text on dark
  gold: '#ffd54f', // candle gold; highlight frame; lamp glow
  pumpkin: '#ff8f2e', // pumpkin; power LED; slider knob; primary accent
  ember: '#b9481c', // pumpkin/warm shadow
  mint: '#a3f2d4', // ghost mint tint; success
  wood: '#7a462c', // bookcase & TV veneer mid
  woodDark: '#3f2319', // wood shadow
  woodLight: '#b8763f', // wood highlight
});

/** The four colours of the high-contrast set. */
export const HC_COLOURS = Object.freeze({
  hcBg: '#000000', // all backgrounds and fills
  hcInk: '#ffffff', // all outlines on fills, body text, controls
  hcAccent: '#ffff00', // highlight, selected state
  hcWarn: '#ff8f2e', // the one notice colour
} as const);

/**
 * The high-contrast colour each token collapses to. Dark tokens and fills
 * become `hcBg`; light tokens used for text and lit edges become `hcInk`;
 * highlight tokens become `hcAccent`; `pumpkin` keeps its orange as `hcWarn`
 * (same hex) so pumpkins, the LED and the slider knob stay recognisable.
 * `ink` collapses to black because it is also the text colour on light
 * backgrounds (`ink` on `gold` / `pumpkin` / `cream`).
 */
export const HIGH_CONTRAST: Readonly<Record<PaletteToken, string>> = Object.freeze({
  ink: HC_COLOURS.hcBg,
  indigoDeep: HC_COLOURS.hcBg,
  indigo: HC_COLOURS.hcBg,
  dusk: HC_COLOURS.hcBg,
  periwinkle: HC_COLOURS.hcAccent,
  plum: HC_COLOURS.hcBg,
  lilac: HC_COLOURS.hcBg,
  lavender: HC_COLOURS.hcInk,
  cream: HC_COLOURS.hcInk,
  gold: HC_COLOURS.hcAccent,
  pumpkin: HC_COLOURS.hcWarn,
  ember: HC_COLOURS.hcBg,
  mint: HC_COLOURS.hcInk,
  wood: HC_COLOURS.hcBg,
  woodDark: HC_COLOURS.hcBg,
  woodLight: HC_COLOURS.hcInk,
});

// ---------------------------------------------------------------------------
// The day look of the room

/** The two looks of the console room and the TV pictures. */
export type RoomTheme = 'night' | 'day';

/**
 * Day-only colours of the console room (the sunny day look): a warm butter
 * wallpaper, a blue sky and green leaves. The console, the cartridges, the
 * dialogs and every outline keep the 16 `PALETTE` tokens in both looks; only the
 * room raster and the TV pictures use these. High contrast ignores the look.
 */
export type DayToken =
  | 'dayWallDeep'
  | 'dayWallShade'
  | 'dayWall'
  | 'dayWallLight'
  | 'daySkyDeep'
  | 'daySky'
  | 'daySkyLight'
  | 'dayLeafDeep'
  | 'dayLeaf'
  | 'dayLeafLight'
  | 'dayFloor';

/** Every day token, in table order (the room raster stores them after the 16 console tokens). */
export const DAY_TOKENS: ReadonlyArray<DayToken> = Object.freeze([
  'dayWallDeep',
  'dayWallShade',
  'dayWall',
  'dayWallLight',
  'daySkyDeep',
  'daySky',
  'daySkyLight',
  'dayLeafDeep',
  'dayLeaf',
  'dayLeafLight',
  'dayFloor',
] as const);

export const DAY_PALETTE: Readonly<Record<DayToken, string>> = Object.freeze({
  dayWallDeep: '#c98f5e', // skirting shade; wallpaper shadow
  dayWallShade: '#eac288', // wallpaper stripe
  dayWall: '#f8dfa6', // wallpaper
  dayWallLight: '#fff0c4', // sunlit wall round the window
  daySkyDeep: '#3d82d4', // sky zenith
  daySky: '#76b5ec', // sky
  daySkyLight: '#bfe3fa', // horizon haze; cloud shade
  dayLeafDeep: '#1f4d3a', // tree and hill shadow; the TV's day ground band
  dayLeaf: '#4f9a55', // leaves and hills
  dayLeafLight: '#a2d46c', // lit leaves
  dayFloor: '#d29659', // sunlit floor boards
});

/** Day colours in high contrast (never drawn there: high contrast has one look). */
export const DAY_HIGH_CONTRAST: Readonly<Record<DayToken, string>> = Object.freeze({
  dayWallDeep: HC_COLOURS.hcBg,
  dayWallShade: HC_COLOURS.hcBg,
  dayWall: HC_COLOURS.hcBg,
  dayWallLight: HC_COLOURS.hcBg,
  daySkyDeep: HC_COLOURS.hcBg,
  daySky: HC_COLOURS.hcBg,
  daySkyLight: HC_COLOURS.hcInk,
  dayLeafDeep: HC_COLOURS.hcBg,
  dayLeaf: HC_COLOURS.hcBg,
  dayLeafLight: HC_COLOURS.hcInk,
  dayFloor: HC_COLOURS.hcBg,
});

/** A colour of the room raster: a console token or a day token. */
export type RoomColour = PaletteToken | DayToken;

/** The hex of a console or day colour in the current mode. */
export function roomHexOf(colour: RoomColour, highContrast: boolean): string {
  if ((DAY_TOKENS as readonly string[]).includes(colour)) {
    const day = colour as DayToken;
    return highContrast ? DAY_HIGH_CONTRAST[day] : DAY_PALETTE[day];
  }
  return hexOf(colour as PaletteToken, highContrast);
}

/** Body-text pairs on the day TV picture and the day room; each >= 7:1 (checked by a test). */
export const DAY_TEXT_PAIRS: ReadonlyArray<{ readonly fg: RoomColour; readonly bg: RoomColour }> = Object.freeze([
  { fg: 'cream', bg: 'dayLeafDeep' }, // the purpose line on the TV's day ground band
  { fg: 'ink', bg: 'daySkyLight' }, // ink text on the pale day sky
  { fg: 'ink', bg: 'dayWall' }, // ink on the day wallpaper
]);

/** The hex colour of a token in the current mode. */
export function hexOf(token: PaletteToken, highContrast: boolean): string {
  return highContrast ? HIGH_CONTRAST[token] : PALETTE[token];
}

/** Number as 0xRRGGBB for Phaser fills. */
export function toInt(token: PaletteToken, highContrast: boolean): number {
  return parseHex(hexOf(token, highContrast));
}

/**
 * Text/background pairs used for body text. Each must meet >= 7:1 in normal
 * colours and after the high-contrast collapse (checked by Property 6).
 */
export const TEXT_PAIRS: ReadonlyArray<{ readonly fg: PaletteToken; readonly bg: PaletteToken }> =
  Object.freeze([
    { fg: 'cream', bg: 'indigoDeep' }, // panel and summary text
    { fg: 'cream', bg: 'ink' }, // text on the darkest plates
    { fg: 'lavender', bg: 'indigoDeep' }, // secondary panel text
    { fg: 'gold', bg: 'indigoDeep' }, // highlighted text
    { fg: 'mint', bg: 'indigoDeep' }, // success text
    { fg: 'gold', bg: 'ink' }, // the console brand plate
    { fg: 'ink', bg: 'pumpkin' }, // captions on primary buttons
    { fg: 'ink', bg: 'gold' }, // captions on highlighted buttons
    { fg: 'ink', bg: 'cream' }, // text on paper
    { fg: 'plum', bg: 'cream' }, // the therapy goal on the caption plaque
    { fg: 'ink', bg: 'lavender' }, // the quiet instruction plaque
  ]);

export type MaterialName = 'wall' | 'console' | 'wood' | 'ghost' | 'glow';

/** A 3-tone ramp (shadow -> mid -> light), always outlined in `ink`. */
export interface MaterialRamp {
  readonly shadow: PaletteToken;
  readonly mid: PaletteToken;
  readonly light: PaletteToken;
  readonly outline: 'ink';
}

export const MATERIAL_RAMPS: Readonly<Record<MaterialName, MaterialRamp>> = Object.freeze({
  wall: Object.freeze({ shadow: 'indigoDeep', mid: 'indigo', light: 'dusk', outline: 'ink' }),
  console: Object.freeze({ shadow: 'plum', mid: 'lilac', light: 'lavender', outline: 'ink' }),
  wood: Object.freeze({ shadow: 'woodDark', mid: 'wood', light: 'woodLight', outline: 'ink' }),
  ghost: Object.freeze({ shadow: 'dusk', mid: 'mint', light: 'cream', outline: 'ink' }),
  glow: Object.freeze({ shadow: 'pumpkin', mid: 'gold', light: 'cream', outline: 'ink' }),
} satisfies Record<MaterialName, MaterialRamp>);

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function parseHex(hex: string): number {
  if (!HEX_RE.test(hex)) throw new Error(`Not a #rrggbb colour: ${hex}`);
  return Number.parseInt(hex.slice(1), 16);
}

function channelToLinear(value8: number): number {
  const c = value8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of a "#rrggbb" colour, 0 (black) to 1 (white). */
export function relativeLuminance(hex: string): number {
  const n = parseHex(hex);
  const r = channelToLinear((n >> 16) & 0xff);
  const g = channelToLinear((n >> 8) & 0xff);
  const b = channelToLinear(n & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two "#rrggbb" colours, 1 to 21. Order does not matter. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** CSS custom-property name of a token: `ink` -> `--sk-ink`, `indigoDeep` -> `--sk-indigo-deep`. */
export function cssVariableName(token: PaletteToken): string {
  return `--sk-${token.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`)}`;
}

/**
 * CSS custom properties for the panel and the debug page, one per token,
 * e.g. `--sk-ink: #170e2b;`. In high contrast every variable holds its
 * collapsed colour, so CSS that uses `var(--sk-cream)` follows the mode.
 */
export function paletteCssVariables(highContrast: boolean): string {
  return PALETTE_TOKENS.map(
    (token) => `${cssVariableName(token)}: ${hexOf(token, highContrast)};`,
  ).join('\n');
}

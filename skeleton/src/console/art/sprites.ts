/**
 * Sprite kit: the original pixel art of the "Moonlit playroom" art direction.
 *
 * Pure data and functions. No DOM, no Phaser. Each sprite is rows of single
 * characters; a character is either transparent (`.` or space) or a key of
 * {@link SPRITE_PALETTE} that maps to a {@link PaletteToken}. A renderer turns a
 * sprite into a Phaser texture with `scene.textures.generate(key, data)`, which
 * reads exactly this row-string + char->colour format.
 *
 * Drawing rules every sprite here follows:
 * - Readable silhouette first; one 1-px `ink` outline of a single thickness
 *   around every object (`ink` is the darkest palette colour, never pure black).
 * - One light source: moonlight from the top-left. Each material uses its
 *   3-tone ramp from `MATERIAL_RAMPS` (light on the upper-left, mid in the body,
 *   shadow on the lower-right). No pillow shading.
 * - Ordered (Bayer) dithering, never noise, for glows, the night sky in the
 *   window and the wall: a clean dot grid or alternating step, never random.
 * - Cute and round, never scary. Nothing resembling a real console or any
 *   trademarked character.
 *
 * Char legend (see {@link SPRITE_PALETTE}):
 *   k ink        d indigoDeep  i indigo    u dusk      p periwinkle
 *   q plum       l lilac       v lavender  c cream     g gold
 *   o pumpkin    e ember       m mint      w wood      b woodDark   h woodLight
 */

import type { PaletteToken } from './palette';
import { hexOf } from './palette';

/** A sprite is rows of single characters; `.`/space are transparent. */
export interface Sprite {
  readonly rows: readonly string[];
}

/**
 * Char -> PaletteToken map. One letter per palette colour, chosen to be
 * readable in the raw art below. `.` and space are transparent and are not
 * keys here.
 */
export const SPRITE_PALETTE: Readonly<Record<string, PaletteToken>> = Object.freeze({
  k: 'ink',
  d: 'indigoDeep',
  i: 'indigo',
  u: 'dusk',
  p: 'periwinkle',
  q: 'plum',
  l: 'lilac',
  v: 'lavender',
  c: 'cream',
  g: 'gold',
  o: 'pumpkin',
  e: 'ember',
  m: 'mint',
  w: 'wood',
  b: 'woodDark',
  h: 'woodLight',
});

const SPRITE_CHARS: ReadonlySet<string> = new Set(Object.keys(SPRITE_PALETTE));

function sprite(rows: readonly string[]): Sprite {
  return { rows };
}

// --------------------------------------------------------------------------
// The friendly ghost (16x16): ghost ramp dusk (shade) -> mint (mid) ->
// cream (lit upper-left). Big `ink` eyes, one `pumpkin` cheek pixel. Shared by
// Ghost Hop and Candle Keeper so every game draws the same character.
// --------------------------------------------------------------------------

const GHOST_IDLE_0 = sprite([
  '......kkkk......',
  '....kkcccckk....',
  '...kcccccmmmk...',
  '..kcccmmmmmmuk..',
  '..kccmmmmmmmuk..',
  '.kccmkkmmkkmmuk.',
  '.kcmmkkmmkkmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmommmmmmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmmmmmmmmuuk.',
  '.kcmmmmmmmmmuuk.',
  '.kcmmmmmmmmmuuk.',
  '.kcmmmkmmmkmuuk.',
  '..kkkk.kkk.kkk..',
]);

const GHOST_IDLE_1 = sprite([
  '......kkkk......',
  '....kkcccckk....',
  '...kcccccmmmk...',
  '..kcccmmmmmmuk..',
  '..kccmmmmmmmuk..',
  '.kccmkkmmkkmmuk.',
  '.kcmmkkmmkkmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmommmmmmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmmmmmmmmuuk.',
  '.kcmmmmmmmmmuuk.',
  '.kcmmmkmmmkmuuk.',
  '..kkkk.kkk.kkk..',
  '................',
]);

const GHOST_HOP_0 = sprite([
  '......kkkk......',
  '....kkcccckk....',
  '...kcccccmmmk...',
  '..kcccmmmmmmuk..',
  '..kccmmmmmmmuk..',
  '.kccmkkmmkkmmuk.',
  '.kcmmkkmmkkmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmommmmmmmuk.',
  '.kcmmmmmmmmmmuk.',
  '..kcmmmmmmmmuk..',
  '..kcmmmmmmmmuk..',
  '...kcmmmmmmuk...',
  '....kummmuuk....',
  '.....kkmmkk.....',
  '......k..k......',
]);

const GHOST_HOP_1 = sprite([
  '......kkkk......',
  '....kkcccckk....',
  '...kcccccmmmk...',
  '..kcccmmmmmmuk..',
  '..kccmmmmmmmuk..',
  '.kccmkkmmkkmmuk.',
  '.kcmmkkmmkkmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmommmmmmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmmmmmmmmuuk.',
  '.kcummmmmmmuuk..',
  '..kkummuuummkk..',
  '....kkmmmmkk....',
  '......kkkk......',
]);

const GHOST_CARRY_0 = sprite([
  '......kkkk......',
  '....kkcccckk....',
  '...kcccccmmmk...',
  '..kcccmmmmmmuk..',
  '..kccmmmmmmmuk..',
  '.kccmkkmmkkmmuk.',
  '.kcmmkkmmkkmmuk.',
  '.kcmmmmmmmmmmuk.',
  '.kcmmommmmmmmuk.',
  '.kcmmmmmmkgkmuk.',
  '.kcmmmmmmkokmuk.',
  '.kcmmmmmmkgkuuk.',
  '.kcmmmmmkkkkuuk.',
  '.kcummmmkcckuuk.',
  '.kkumkk.kkkkk...',
  '..k...k.........',
]);

const GHOST_CARRY_1 = sprite([
  '......kkkk......',
  '....kkcccckk....',
  '...kcccccmmmk...',
  '..kcccmmmmmmuk..',
  '..kccmmmmmmmuk..',
  '.kccmkkmmkkmmuk.',
  '.kcmmkkmmkkmmuk.',
  '.kcmmmmmmmkgk...',
  '.kcmmommmmkok...',
  '.kcmmmmmmmkgk...',
  '.kcmmmmmmkkkk...',
  '.kcmmmmmmkcck...',
  '.kcmmmmmmkkkkuk.',
  '.kcummmuummmuuk.',
  '.kkumkk.kkmuuk..',
  '..k...k.k...k...',
]);

/** Equal-size frames for the ghost's three animations. */
export type GhostAnim = 'idle' | 'hop' | 'carry';

export const GHOST: Readonly<Record<GhostAnim, readonly Sprite[]>> = Object.freeze({
  idle: Object.freeze([GHOST_IDLE_0, GHOST_IDLE_1]),
  hop: Object.freeze([GHOST_HOP_0, GHOST_HOP_1]),
  carry: Object.freeze([GHOST_CARRY_0, GHOST_CARRY_1]),
});

// --------------------------------------------------------------------------
// Small game objects.
// --------------------------------------------------------------------------

/** Pumpkin (16x14): pumpkin ramp ember (shade, right) -> pumpkin (mid), gold ribs lit on the left, mint stalk. */
const PUMPKIN = sprite([
  '......kmk.......',
  '......kmk.......',
  '....kkkokkk.....',
  '..kkooooooookk..',
  '.koggoooooeeeok.',
  'koggooooooooeeok',
  'kogooooooooooeok',
  'kogooooooooooeok',
  'kogooooooooooeok',
  'koggooooooooeeok',
  '.koooooooooeeok.',
  '..kkoooooooekk..',
  '....kkoookk.....',
  '......kkk.......',
]);

/** Candle (10x16): cream wax with dusk shade, gold flame with a pumpkin core, ink holder. */
const CANDLE = sprite([
  '....gc....',
  '...gggc...',
  '...gooc...',
  '...ggoc...',
  '....go....',
  '....gk....',
  '...kkkk...',
  '..kcccck..',
  '..kcccuk..',
  '..kcccuk..',
  '..kcccuk..',
  '..kcccuk..',
  '..kcccuk..',
  '..kcccuk..',
  '.kkccccuk.',
  '.kkkkkkkk.',
]);

/** Lantern (14x18): wood frame, warm gold glass dithered to cream, ink cage. */
const LANTERN = sprite([
  '.....kkk....',
  '....kbwbk...',
  '...kkkkkkk..',
  '..kbwwwwbk..',
  '..kkkkkkkk..',
  '.kbgcgcgbk..',
  '.kbcgogcgk..',
  '.kgcgogcgbk.',
  '.kbgcgogcbk.',
  '.kbgcgcgcgk.',
  '.kbcgcgogbk.',
  '.kbgcgcgcbk.',
  '.kbgcgogcgk.',
  '.kkkkkkkkk..',
  '..kbwwwwbk..',
  '..kkkkkkkk..',
  '...kb..bk...',
  '...kk..kk...',
]);

/** Gravestone (16x18): lavender stone, dusk shade on the right, mint moss and one gold flower at the base. Rounded, not grim. */
const GRAVESTONE = sprite([
  '......kkkk......',
  '....kkvvvvkk....',
  '...kvvvvvvvuk...',
  '..kvvvvvvvvvuk..',
  '..kvvvvvvvvvuk..',
  '.kvvvvvvvvvvuuk.',
  '.kvvvvvvvvvvuuk.',
  '.kvvvvvvvvvvuuk.',
  '.kvvvvvvvvvvuuk.',
  '.kvvvvvvvvvvuuk.',
  '.kvvvvvvvvvvuuk.',
  '.kvvvvvvvvvvuuk.',
  '.kmvvvvvvvvmuuk.',
  '.kmmvvvvvvmmuuk.',
  'kmgommmmmmmmmmmk',
  'kmmmmmmmmmmmmmmk',
  '.kkkkkkkkkkkkkk.',
  '................',
]);

/** Music box (20x17): lilac lid, wood body, a gold music cylinder behind an ink window, a crank on the right. */
const MUSIC_BOX = sprite([
  'kkkkkkkkkkkkkkkk....',
  'kvvvvvvvvvvvvvvk....',
  'kllllllllllllllk....',
  'kkkkkkkkkkkkkkkk.gg.',
  'kbwwwwwwwwwwwwbk.gg.',
  'kbwkkkkkkkkkkwbkkk..',
  'kbwkgcgcgcgckwbk....',
  'kbwkcgcgcgcckwbk....',
  'kbwkgcgcgcgckwbk....',
  'kbwkcgcgcgcckwbk....',
  'kbwkgcgcgcgckwbk....',
  'kbwkkkkkkkkkkwbk....',
  'kbwwwwwwwwwwwwbk....',
  'kbwhhhhhhhhhhwbk....',
  'kbwwwwwwwwwwwwbk....',
  'kkbbbbbbbbbbbbkk....',
  '.kk..........kk.....',
]);

/** Music note (8x10): ink note with a cream highlight. */
const NOTE = sprite([
  '.....kk.',
  '....kck.',
  '....kck.',
  '....kck.',
  '.kk.kck.',
  'kckkkck.',
  'kcckkkk.',
  'kcck....',
  '.kk.....',
  '........',
]);

/** Moon (16x16): gold core dithered out to a cream rim, a friendly sleepy face. */
const MOON = sprite([
  '......kkkk......',
  '....kkcccckk....',
  '...kcgcgcgcck...',
  '..kcgcgcgcgcck..',
  '.kccgcgcgcgccck.',
  '.kcgcgcgcgcgcck.',
  'kccgkkcgcgkkgcck',
  'kcgcgcgcgcgcgcck',
  'kcgcgcgcgcgcgcck',
  'kcgckcgcgckcgcck',
  '.kcgckcgckcgcck.',
  '.kccgckkkcgccck.',
  '..kcgcgcgcgcck..',
  '...kcgcgcgcck...',
  '....kkcccckk....',
  '......kkkk......',
]);

/** Window (24x29): ink + wood frame, a crossbar, night sky dithered indigo<->dusk with periwinkle sparkles, a small moon, a wooden sill. */
const WINDOW = sprite([
  'kkkkkkkkkkkkkkkkkkkkkkkk',
  'kbbbbbbbbbbbbbbbbbbbbbbk',
  'kbkkkkkkkkkkkkkkkkkkkkbk',
  'kbkdiudiudikkiduiduidkbk',
  'kbkiduiduidkkdiudiudikbk',
  'kbkdiccccdikkiduiduidkbk',
  'kbkducggcdukkdiudiudikbk',
  'kbkidcggcidkkiduipuidkbk',
  'kbkdiccccdikkdiudiudikbk',
  'kbkiduiduidkkiduiduidkbk',
  'kbkdiudiudikkdiudiudikbk',
  'kbkiduipuidkkiduiduidkbk',
  'kbkdiudiudikkdiudiudikbk',
  'kbkkkkkkkkkkkkkkkkkkkkbk',
  'kbkdiudiudikkiduiduidkbk',
  'kbkiduiduidkkdiudiudikbk',
  'kbkdiudiudikkiduiduidkbk',
  'kbkiduipuidkkdiudiudikbk',
  'kbkdiudiudikkiduiduidkbk',
  'kbkiduiduidkkdiudipuikbk',
  'kbkdiudiudikkiduiduidkbk',
  'kbkiduiduidkkdiudiudikbk',
  'kbkkkkkkkkkkkkkkkkkkkkbk',
  'kbbbbbbbbbbbbbbbbbbbbbbk',
  'kbhhhhhhhhhhhhhhhhhhhhbk',
  'kbwwwwwwwwwwwwwwwwwwwwbk',
  'kbbbbbbbbbbbbbbbbbbbbbbk',
  'kkkkkkkkkkkkkkkkkkkkkkkk',
  '........................',
]);

/** Lamp (14x24): a warm gold shade over a dithered glow, a wooden stand on a round base. */
const LAMP = sprite([
  '.....kkkk.....',
  '....kggggk....',
  '...kggggggk...',
  '..kggggggggk..',
  '.kgggcgcgggek.',
  'kggcgcgcgcggek',
  'kgcgcgcgcgcgek',
  'kkkkkkkkkkkkkk',
  '...kccccck....',
  '....kgcgk.....',
  '.....kwk......',
  '.....kwk......',
  '.....kwk......',
  '.....kwk......',
  '.....kwk......',
  '.....kwk......',
  '.....kwk......',
  '.....kwk......',
  '....kbwbk.....',
  '...kbwwwbk....',
  '..kbwwwwwbk...',
  '.kkbbbbbbbkk..',
  '.kwwwwwwwwwwk.',
  '.kkkkkkkkkkkk.',
]);

/** Rug (24x8): a soft oval rug, plum with lilac stripes, grounding the console strip. */
const RUG = sprite([
  '....kkkkkkkkkkkkkkkk....',
  '..kkqlqlqlqlqlqlqlqlkk..',
  '.kqlqvlqlqlqlqlqvlqlqlk.',
  'kqlqlqlqlqlqlqlqlqlqlqlk',
  'kqlqlqlqlqlqlqlqlqlqlqlk',
  '.kqlqvlqlqlqlqlqvlqlqlk.',
  '..kkqlqlqlqlqlqlqlqlkk..',
  '....kkkkkkkkkkkkkkkk....',
]);

// --------------------------------------------------------------------------
// Tileable surfaces and parts.
// --------------------------------------------------------------------------

/** Wall tile (8x8): an ordered indigo dither (indigoDeep dots on indigo), tiles seamlessly. */
const WALL_TILE = sprite([
  'didididi',
  'iiiiiiii',
  'didididi',
  'iiiiiiii',
  'didididi',
  'iiiiiiii',
  'didididi',
  'iiiiiiii',
]);

/** Bookcase shelf plank (16x8): wood veneer, lit top edge, woodDark lip. Tiles horizontally. */
const BOOKCASE_SHELF = sprite([
  'kkkkkkkkkkkkkkkk',
  'khhhhhhhhhhhhhhk',
  'kwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwk',
  'kbwwwwwwwwwwwwbk',
  'kbbbbbbbbbbbbbbk',
  'kkkkkkkkkkkkkkkk',
  'kbbbbbbbbbbbbbbk',
]);

/** Bookcase side post (8x16): wood upright, lit left edge, woodDark right edge. Tiles vertically. */
const BOOKCASE_SIDE = sprite([
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
  'khwwwwbk',
]);

// TV cabinet: tileable wood veneer edges + four corners wrap the 320x240 hole.

/** TV cabinet top/bottom edge (8x8): horizontal wood veneer, lit top row. Tiles horizontally. */
const TV_EDGE_H = sprite([
  'hhhhhhhh',
  'wwwwwwww',
  'wwwwwwww',
  'wbwbwbwb',
  'wwwwwwww',
  'wwwwwwww',
  'bbbbbbbb',
  'kkkkkkkk',
]);

/** TV cabinet left/right edge (8x8): vertical wood veneer, lit left column. Tiles vertically. */
const TV_EDGE_V = sprite([
  'hwwwbwbk',
  'hwwwwwbk',
  'hwwwbwbk',
  'hwwwwwbk',
  'hwwwbwbk',
  'hwwwwwbk',
  'hwwwbwbk',
  'hwwwwwbk',
]);

/** TV cabinet top-left corner (8x8): rounded wood, ink outline. */
const TV_CORNER_TL = sprite([
  '...kkkkk',
  '.kkhhhhh',
  '.khhwwww',
  'khhwwwww',
  'khwwwwwb',
  'khwwwbwb',
  'khwwwwwb',
  'khwwwbwb',
]);

/** TV cabinet top-right corner (8x8). */
const TV_CORNER_TR = sprite([
  'kkkkk...',
  'hhhhhkk.',
  'wwwwhhk.',
  'wwwwwhhk',
  'bwwwwwhk',
  'bwbwwwhk',
  'bwwwwwhk',
  'bwbwwwhk',
]);

/** TV cabinet bottom-left corner (8x8). */
const TV_CORNER_BL = sprite([
  'khwwwbwb',
  'khwwwwwb',
  'khwwwwwb',
  'khhwwwwb',
  'khbwwwww',
  '.khbwwww',
  '.kkbbbbb',
  '...kkkkk',
]);

/** TV cabinet bottom-right corner (8x8). */
const TV_CORNER_BR = sprite([
  'bwbwwwhk',
  'bwwwwwhk',
  'bwwwwwhk',
  'bwwwwhhk',
  'wwwwwbhk',
  'wwwwbhk.',
  'bbbbbkk.',
  'kkkkk...',
]);

/** Rabbit-ear antennas (24x14): two symmetric ink rods with cream tips rising from a wood base. */
const TV_ANTENNA = sprite([
  '.c....................c.',
  '..k..................k..',
  '...k................k...',
  '....k..............k....',
  '.....k............k.....',
  '......k..........k......',
  '.......k........k.......',
  '........k......k........',
  '.........k....k.........',
  '..........k..k..........',
  '...........kk...........',
  '........kbwwwwbk........',
  '........kbwwwwbk........',
  '........kkkkkkkk........',
]);

/** TV control knob (6x6): round lavender knob, ink outline, gold pip. */
const TV_KNOB = sprite([
  '.kkkk.',
  'klvvlk',
  'klvgvk',
  'klvvvk',
  'kllllk',
  '.kkkk.',
]);

/** TV speaker grille (12x16): ink louvres on a wood panel. */
const TV_SPEAKER = sprite([
  'kkkkkkkkkkkk',
  'kbwwwwwwwwbk',
  'kbkkkkkkkkbk',
  'kbwwwwwwwwbk',
  'kbkkkkkkkkbk',
  'kbwwwwwwwwbk',
  'kbkkkkkkkkbk',
  'kbwwwwwwwwbk',
  'kbkkkkkkkkbk',
  'kbwwwwwwwwbk',
  'kbkkkkkkkkbk',
  'kbwwwwwwwwbk',
  'kbkkkkkkkkbk',
  'kbwwwwwwwwbk',
  'kbbbbbbbbbbk',
  'kkkkkkkkkkkk',
]);

// Console body: a lilac/lavender strip with a cream top lip, a cartridge slot,
// and a pumpkin power LED (on/off).

/** Console strip (16x12): cream top lip, lavender bevel, lilac body, plum shade, ink outline. Tiles horizontally. */
const CONSOLE_STRIP = sprite([
  'kkkkkkkkkkkkkkkk',
  'kcccccccccccccck',
  'kvvvvvvvvvvvvvvk',
  'kllllllllllllllk',
  'kllllllllllllllk',
  'kllllllllllllllk',
  'klllllllllllllqk',
  'kqllllllllllllqk',
  'kqqllllllllllqqk',
  'kqqqqqqqqqqqqqqk',
  'kqqqqqqqqqqqqqqk',
  'kkkkkkkkkkkkkkkk',
]);

/** Cartridge slot (20x10): a dark recessed mouth in the console. */
const CONSOLE_SLOT = sprite([
  'kkkkkkkkkkkkkkkkkkkk',
  'kqqqqqqqqqqqqqqqqqqk',
  'kqkkkkkkkkkkkkkkkkqk',
  'kqkddddddddddddddkqk',
  'kqkddddddddddddddkqk',
  'kqkddddddddddddddkqk',
  'kqkkkkkkkkkkkkkkkkqk',
  'kqqqqqqqqqqqqqqqqqqk',
  'kkkkkkkkkkkkkkkkkkkk',
  '....................',
]);

/** Power LED, lit (8x8): a glowing pumpkin dot dithered to gold with a cream catch-light. */
const CONSOLE_LED_ON = sprite([
  '..kkkk..',
  '.kgogok.',
  'kgcoogok',
  'kocooook',
  'koooooek',
  'kgoooeek',
  '.kooeek.',
  '..kkkk..',
]);

/** Power LED, dark (8x8): the same lens unlit, ember on plum. */
const CONSOLE_LED_OFF = sprite([
  '..kkkk..',
  '.kqqqqk.',
  'kqeqeqqk',
  'kqqqqqqk',
  'kqqqqeqk',
  'kqeqqqqk',
  '.kqqqqk.',
  '..kkkk..',
]);

// Dialog box: a 16-bit menu frame as a nine-slice. Corners + tileable edges;
// the centre is a flat `indigoDeep` fill the renderer repeats.

/** Dialog top-left corner (8x8): ink border, lavender bevel, indigoDeep fill. */
const DIALOG_TL = sprite([
  'kkkkkkkk',
  'kvvvvvvv',
  'kvkkkkkk',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
]);

/** Dialog top-right corner (8x8). */
const DIALOG_TR = sprite([
  'kkkkkkkk',
  'vvvvvvvk',
  'kkkkkkvk',
  'dddddkvk',
  'dddddkvk',
  'dddddkvk',
  'dddddkvk',
  'dddddkvk',
]);

/** Dialog bottom-left corner (8x8). */
const DIALOG_BL = sprite([
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkkkkkk',
  'kvvvvvvv',
  'kkkkkkkk',
]);

/** Dialog bottom-right corner (8x8). */
const DIALOG_BR = sprite([
  'dddddkvk',
  'dddddkvk',
  'dddddkvk',
  'dddddkvk',
  'dddddkvk',
  'kkkkkkvk',
  'vvvvvvvk',
  'kkkkkkkk',
]);

/** Dialog top/bottom edge (8x8): ink line, bevel, fill. Tiles horizontally. */
const DIALOG_EDGE_H = sprite([
  'kkkkkkkk',
  'vvvvvvvv',
  'kkkkkkkk',
  'dddddddd',
  'dddddddd',
  'dddddddd',
  'dddddddd',
  'dddddddd',
]);

/** Dialog left/right edge (8x8): ink line, bevel, fill. Tiles vertically. */
const DIALOG_EDGE_V = sprite([
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
  'kvkddddd',
]);

// Progress bar: a pixel meter. End caps plus one empty / one full cell, tiled.

/** Progress bar left cap (6x12). */
const PROGRESS_CAP_LEFT = sprite([
  '.kkkkk',
  'kkdddd',
  'kdiiii',
  'kdiiii',
  'kdiiii',
  'kdiiii',
  'kdiiii',
  'kdiiii',
  'kdiiii',
  'kdiiii',
  'kkdddd',
  '.kkkkk',
]);

/** Progress bar right cap (6x12). */
const PROGRESS_CAP_RIGHT = sprite([
  'kkkkk.',
  'ddddkk',
  'iiiidk',
  'iiiidk',
  'iiiidk',
  'iiiidk',
  'iiiidk',
  'iiiidk',
  'iiiidk',
  'iiiidk',
  'ddddkk',
  'kkkkk.',
]);

/** Progress bar empty cell (8x12): indigo trough. Tiles horizontally. */
const PROGRESS_CELL_EMPTY = sprite([
  'kkkkkkkk',
  'dddddddd',
  'iiiiiiii',
  'iiiiiiii',
  'iiiiiiii',
  'iiiiiiii',
  'iiiiiiii',
  'iiiiiiii',
  'iiiiiiii',
  'iiiiiiii',
  'dddddddd',
  'kkkkkkkk',
]);

/** Progress bar filled cell (8x12): mint fill, lit top, dusk shade. Tiles horizontally. */
const PROGRESS_CELL_FULL = sprite([
  'kkkkkkkk',
  'dddddddd',
  'cmmmmmmm',
  'mmmmmmmu',
  'mmmmmmmu',
  'mmmmmmmu',
  'mmmmmmmu',
  'mmmmmmmu',
  'mmmmmmmu',
  'mmmmmmmu',
  'dddddddd',
  'kkkkkkkk',
]);

/** Ghost pointer (10x10): a small friendly ghost hand pointing right, beside the highlighted cartridge. */
const GHOST_POINTER = sprite([
  '..kkkk....',
  '.kcccmk...',
  'kcccmmmk..',
  'kccmmmkkkk',
  'kcmmmmmmmk',
  'kcmmmmmmmk',
  'kcmmmkkkkk',
  'kcmmmk....',
  '.kmkmk....',
  '..k.k.....',
]);

// Summary value icons (10x10), shown next to the numbers on the TV.

/** Repetitions: one round pumpkin push button on a lilac base (one signal = one press). */
const STAT_PRESS = sprite([
  '...kkkk...',
  '..kgcgok..',
  '..kgooek..',
  '..kooeek..',
  '.kkkkkkkk.',
  'kvvvvvvvvk',
  'kvllllllqk',
  'kqqqqqqqqk',
  '.kkkkkkkk.',
  '..........',
]);

/** Active time: a cream clock face with ink hands, dusk shade on the lower right. */
const STAT_CLOCK = sprite([
  '..kkkkkk..',
  '.kcccccuk.',
  'kccckcccuk',
  'kccckcccuk',
  'kccckkkcuk',
  'kcccccccuk',
  'kccccccuuk',
  '.kccccuuk.',
  '..kkkkkk..',
  '..........',
]);

/** Longest hold: a small candle, the flame kept up while the signal is held. */
const STAT_HOLD = sprite([
  '....g.....',
  '...ggc....',
  '...goc....',
  '....k.....',
  '..kkkkk...',
  '..kccuk...',
  '..kccuk...',
  '..kccuk...',
  '.kkkkkkk..',
  '..........',
]);

// --------------------------------------------------------------------------
// Cartridge spines, one per labelArt key. A spine stands like a book (tall,
// narrow): a plum/lilac body, a lavender-framed cream icon window and a plum
// title plate with a gold title line. The ghost and candle spines have their
// own larger picture windows (see CART_GHOST and CART_CANDLE).
// --------------------------------------------------------------------------

function spine(icon: readonly [string, string, string, string, string]): Sprite {
  return sprite([
    'kkkkkkkkkkkk',
    'kllllllllllk',
    'klvvvvvvvvlk',
    'klkkkkkkkklk',
    'klk' + icon[0] + 'klk',
    'klk' + icon[1] + 'klk',
    'klk' + icon[2] + 'klk',
    'klk' + icon[3] + 'klk',
    'klk' + icon[4] + 'klk',
    'klkkkkkkkklk',
    'kllllllllllk',
    'kllllllllllk',
    'klqqqqqqqqlk',
    'klqgggggqqlk',
    'klqqqqqqqqlk',
    'kllllllllllk',
    'kllllllllllk',
    'kllllllllllk',
    'klvvvvvvvvlk',
    'kllllllllllk',
    'kllllllllllk',
    'klvvvvvvvvlk',
    'kllllllllllk',
    'kllllllllllk',
    'kllllllllllk',
    'klvvvvvvvvlk',
    'kllllllllllk',
    'kkkkkkkkkkkk',
  ]);
}

/**
 * GHOST HOP spine: a full-width moonlit picture window (10x18 art px, dusk sky)
 * instead of the small cream window. A crescent moon and a star at the top-left,
 * the friendly ghost (cream head lit from the top-left, both `ink` eyes, the
 * `pumpkin` cheek under the left eye, a mint body with a scalloped hem) hovering above a
 * rounded gravestone (cream -> lavender -> lilac, a small pumpkin carving) that
 * stands in the grass. Ghost and stone are two separate `ink`-outlined shapes
 * with one sky row between them. Same 12x28 size and title plate as the others.
 */
const CART_GHOST = sprite([
  'kkkkkkkkkkkk',
  'klvvvvvvvvlk',
  'kkkkkkkkkkkk',
  'kuuccuuuuuuk',
  'kuccuuuucuuk',
  'kuugguuuuuuk',
  'kuuuuuuuuuuk',
  'kuuukkkkuuuk',
  'kuukcccckuuk',
  'kukcccccckuk',
  'kukckcckckuk',
  'kukcommmmkuk',
  'kukmkmmkmkuk',
  'kuukukkukuuk',
  'kuuuuuuuuuuk',
  'kuuukkkkuuuk',
  'kuukccvlkuuk',
  'kuukcvvlkuuk',
  'kuukvovlkuuk',
  'kkkkvvllkkkk',
  'kmmmmmmmmmmk',
  'kkkkkkkkkkkk',
  'kllllllllllk',
  'klqqqqqqqqlk',
  'klqgggggqqlk',
  'klqqqqqqqqlk',
  'kllllllllllk',
  'kkkkkkkkkkkk',
]);
/**
 * CANDLE KEEPER spine: a full-width night-sky picture window (10x18 art px,
 * indigo sky, periwinkle stars) like CART_GHOST. The friendly ghost (the same
 * cream face lit from the top-left, both `ink` eyes, the `pumpkin` cheek, a
 * mint body with a scalloped hem) lifts a lit candle at its right shoulder
 * (`gold` flame tip, `pumpkin` core, `cream` wax). Below it a small lit lantern
 * stands on a wooden post in the grass: a wooden cap, an `ink` cage around
 * `gold` glass with a `cream` highlight on the upper-left and a `pumpkin` flame.
 * Ghost and lantern are two separate `ink`-outlined shapes with one sky row
 * between them. Same 12x28 size and title plate as the others.
 */
const CART_CANDLE = sprite([
  'kkkkkkkkkkkk',
  'klvvvvvvvvlk',
  'kkkkkkkkkkkk',
  'kiipiiiiiiik',
  'kiiiiiiiigik',
  'kiiikkkkkokk',
  'kiikcccckckk',
  'kikcccccckik',
  'kikckcckckik',
  'kikcommmmkik',
  'kikmkmmkmkik',
  'kiikikkikiik',
  'kiiiiiiiiipk',
  'kpiiikhwkiik',
  'kiiikkkkkkik',
  'kiiikcgogkik',
  'kiiikcoogkik',
  'kiiikgooekik',
  'kiiikkkkkkik',
  'kkkkkkhwkkkk',
  'kmmmmmmmmmmk',
  'kkkkkkkkkkkk',
  'kllllllllllk',
  'klqqqqqqqqlk',
  'klqgggggqqlk',
  'klqqqqqqqqlk',
  'kllllllllllk',
  'kkkkkkkkkkkk',
]);
const CART_MUSICBOX = spine(['cccckc', 'ccckkc', 'cccckc', 'ckkckc', 'ckkccc']);
const CART_PUMPKIN = spine(['cccmcc', 'cooooc', 'oooooo', 'okooko', 'cooooc']);
const CART_DEFAULT = spine(['cccccc', 'ccggcc', 'cggggc', 'ccggcc', 'cccccc']);

// --------------------------------------------------------------------------
// Registry.
// --------------------------------------------------------------------------

/** Every named static sprite. Ghost animation frames live in {@link GHOST}. */
export const SPRITES = Object.freeze({
  moon: MOON,
  lamp: LAMP,
  window: WINDOW,
  rug: RUG,
  wallTile: WALL_TILE,
  bookcaseShelf: BOOKCASE_SHELF,
  bookcaseSide: BOOKCASE_SIDE,
  tvEdgeH: TV_EDGE_H,
  tvEdgeV: TV_EDGE_V,
  tvCornerTL: TV_CORNER_TL,
  tvCornerTR: TV_CORNER_TR,
  tvCornerBL: TV_CORNER_BL,
  tvCornerBR: TV_CORNER_BR,
  tvAntenna: TV_ANTENNA,
  tvKnob: TV_KNOB,
  tvSpeaker: TV_SPEAKER,
  consoleStrip: CONSOLE_STRIP,
  consoleSlot: CONSOLE_SLOT,
  consoleLedOn: CONSOLE_LED_ON,
  consoleLedOff: CONSOLE_LED_OFF,
  dialogTL: DIALOG_TL,
  dialogTR: DIALOG_TR,
  dialogBL: DIALOG_BL,
  dialogBR: DIALOG_BR,
  dialogEdgeH: DIALOG_EDGE_H,
  dialogEdgeV: DIALOG_EDGE_V,
  gravestone: GRAVESTONE,
  lantern: LANTERN,
  candle: CANDLE,
  pumpkin: PUMPKIN,
  musicBox: MUSIC_BOX,
  note: NOTE,
  ghostPointer: GHOST_POINTER,
  statPress: STAT_PRESS,
  statClock: STAT_CLOCK,
  statHold: STAT_HOLD,
  progressCapLeft: PROGRESS_CAP_LEFT,
  progressCapRight: PROGRESS_CAP_RIGHT,
  progressCellEmpty: PROGRESS_CELL_EMPTY,
  progressCellFull: PROGRESS_CELL_FULL,
  cartGhost: CART_GHOST,
  cartCandle: CART_CANDLE,
  cartMusicbox: CART_MUSICBOX,
  cartPumpkin: CART_PUMPKIN,
  cartDefault: CART_DEFAULT,
} satisfies Record<string, Sprite>);

/** The name of any sprite in {@link SPRITES}. */
export type SpriteName = keyof typeof SPRITES;

/** Label art key used when a Manifest has no `labelArt` (mirrors `DEFAULT_LABEL_ART`). */
export const DEFAULT_LABEL_KEY = 'default';

/** Cartridge spine sprite per `labelArt` key. Unknown/missing keys fall back to the default spine. */
const LABEL_SPRITES: Readonly<Record<string, Sprite>> = Object.freeze({
  ghost: CART_GHOST,
  candle: CART_CANDLE,
  musicbox: CART_MUSICBOX,
  pumpkin: CART_PUMPKIN,
  [DEFAULT_LABEL_KEY]: CART_DEFAULT,
});

/**
 * The cartridge-spine sprite for a `labelArt` key. An unknown, empty or missing
 * key returns the default spine, so every cartridge is always drawable
 * (Requirement 1.5).
 */
export function labelArtSprite(key: string | undefined): Sprite {
  if (key !== undefined && Object.prototype.hasOwnProperty.call(LABEL_SPRITES, key)) {
    const found = LABEL_SPRITES[key];
    if (found !== undefined) return found;
  }
  return LABEL_SPRITES[DEFAULT_LABEL_KEY] as Sprite;
}

/** The shape Phaser `TextureManager.generate` accepts: mutable rows + a char->CSS-colour map. */
export interface TextureData {
  readonly data: string[];
  readonly palette: Record<string, string>;
}

/**
 * Turn a sprite into data for `scene.textures.generate(key, { data, palette,
 * pixelWidth: 1 })`. Every non-transparent character maps to its token's hex in
 * the current mode; `.` and space stay transparent. The palette carries all 16
 * tokens, so every sprite shares one map.
 */
export function spriteTextureData(sprite: Sprite, highContrast: boolean): TextureData {
  const palette: Record<string, string> = {};
  for (const [char, token] of Object.entries(SPRITE_PALETTE)) {
    palette[char] = hexOf(token, highContrast);
  }
  return { data: [...sprite.rows], palette };
}

/** Every character that may legally appear in a sprite row (palette keys only). */
export const SPRITE_CHAR_KEYS: readonly string[] = Object.freeze(Object.keys(SPRITE_PALETTE));

/** True when every character of every row of `sprite` is transparent or a palette key. */
export function usesOnlyPaletteChars(sprite: Sprite): boolean {
  return sprite.rows.every((row) =>
    [...row].every((ch) => ch === '.' || ch === ' ' || SPRITE_CHARS.has(ch)),
  );
}

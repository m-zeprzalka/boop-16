/**
 * The HD ghost: the friendly ghost of the console, drawn again at 32x32 art px
 * per frame for game scenes. Same character as the 16x16 console `GHOST`:
 * round dome head, wide body, three scalloped hem bumps, two big `ink` eyes
 * (one `cream` highlight pixel each), one 2 px `pumpkin` blush under the
 * left eye, no mouth and no arms; a small round hand nub only in `wave`,
 * `carry`, `lift` and `shield`, which hold a candle for CANDLE KEEPER.
 *
 * Pure data. No DOM, no Phaser. Original art.
 *
 * Drawing rules every frame follows:
 * - One 1 px `ink` outline: every opaque pixel next to a transparent pixel is
 *   `ink`; curves step 3-2-1 / 1-2-3, so no doubled corners and no jaggies.
 * - Moonlight from the top-left. Hue-shifted ghost ramp, light to dark:
 *   `cream` (warm moonlit crescent on the dome, thinning down the lit side)
 *   -> `mint` (body) -> `lavender` (1 px terminator) -> `dusk` (core
 *   shadow, lower right, widening toward the hem) -> `indigo` (deepest
 *   occlusion under the right hem bump). A 1 px `periwinkle` rim light runs
 *   along the shadow edge of the lower body. Clean clusters, no orphan pixels,
 *   no pillow shading, no dithering on the body.
 * - All frames are 32x32 and share one anchor: the bottom centre (between
 *   columns 15 and 16, below row 31). Grounded poses touch row 31; the float
 *   frames lift 1-2 px. Squash and stretch keep the body's area about equal.
 * - The body of every pose lies in columns `HD_GHOST_BODY_COLUMNS`; only the
 *   hand nub of `wave` and the candle and hand nub of `carry`, `lift` and
 *   `shield` reach outside them.
 * - The candle frames (`carry`, `lift`, `shield`) draw the candle (`cream`
 *   wax shaded `dusk`, `ink` outline), its `woodLight`/`wood` dish and the
 *   1 px `ink` wick, but no flame: the scene draws the Candle_Flame at the
 *   live Flame_Size on each frame's `WICK_ANCHOR`. The wind blows from the
 *   right, so `shield` leans into it and cups the wick from the right.
 *
 * Char legend (console characters, see `SPRITE_PALETTE`):
 *   k ink   c cream   m mint   v lavender   u dusk   i indigo   p periwinkle
 *   o pumpkin   h woodLight   w wood
 *
 * Animations (`HD_GHOST_ANIMS`, frame 0 is always the calm rest look):
 * - `idle` (loop): rest, up 1, up 2, up 1; a gentle float with a swaying hem.
 * - `hopUp` (one-shot): rest, anticipation squash, take-off stretch.
 * - `hopAir` (one-shot): rest, apex, fall. The scene plays frames 1-2 along the arc.
 * - `land` (one-shot): rest, landing squash, rebound; the scene plays 1, 2, then 0.
 * - `wave` (loop): rest, hand out, hand up, hand high.
 * - `happyLoop` (one-shot): rest, rising, lean back, lean forward, happy squash.
 * - `carry` (loop): the candle held low at the right side on the hand nub,
 *   floating like `idle`. Frame 0 is the candle rest look.
 * - `lift` (one-shot): the `carry` rest, the candle half-way up, the candle
 *   raised to chest height in front of the body edge. The scene then loops
 *   `shield`.
 * - `shield` (loop): the candle held up, the body leaning a little into the
 *   wind, the hand nub cupped beside the wick on the windward side; floating
 *   like `idle`.
 *
 * Looping animations are `idle: true` and stay within `MAX_FLASH_HZ`
 * (`withinFlashLimit`). One-shot Pose_Sequences (`idle: false`) are started by
 * a signal and step faster: the scene drives them from the hop, press or
 * celebration clock. Every frame keeps the same colours, so no pose change is
 * a flash.
 *
 * _Requirements: 16.6, 16.7, 16.8, 16.10, 16.13, 16.14, 17.1, 17.2, 17.7, 20.7_
 * _Candle Keeper requirements: 16.8, 16.9, 16.10, 16.12, 16.14_
 */

import type { AnimSpec } from '../console/art/motion';
import type { Sprite } from '../console/art/sprites';

/** The nine HD ghost animations. */
export type HdGhostAnim =
  | 'idle'
  | 'hopUp'
  | 'hopAir'
  | 'land'
  | 'wave'
  | 'happyLoop'
  | 'carry'
  | 'lift'
  | 'shield';

/** The HD ghost animations that hold the candle; each frame has a `WICK_ANCHOR`. */
export type HdGhostCandleAnim = 'carry' | 'lift' | 'shield';

/** Width and height of every HD ghost frame, in art px. */
export const HD_GHOST_SIZE = 32;

/**
 * The columns the ghost's body uses in every pose (squash, stretch and leans
 * included). Only the hand nub of `wave` and the candle and hand nub of
 * `carry`, `lift` and `shield` reach outside them.
 */
export const HD_GHOST_BODY_COLUMNS: Readonly<{ left: number; right: number }> = Object.freeze({
  left: 2,
  right: 29,
});

function frame(rows: readonly string[]): Sprite {
  return Object.freeze({ rows: Object.freeze([...rows]) });
}

/** Rest: the calm resting look, hem on the bottom row. Frame 0 of every animation but the candle ones. */
const REST = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupk....',
  '....kcmmmmmkkmmmmmmkkmvuuupk....',
  '....kcmmmmmmmmmmmmmmmmvuuupk....',
  '....kcmmmoommmmmmmmmmvvuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Idle float: up 1 px, hem tips swaying left. */
const FLOAT_UP_1 = frame([
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupk....',
  '....kcmmmmmkkmmmmmmkkmvuuupk....',
  '....kcmmmmmmmmmmmmmmmmvuuupk....',
  '....kcmmmoommmmmmmmmmvvuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvkkmmmmvvkkuuuiiikk....',
  '....kmmmmk..kmmmmk..kuiiik......',
  '.....kkkk....kkkk....kkkk.......',
  '................................',
]);

/** Idle float: up 2 px, hem at rest. */
const FLOAT_UP_2 = frame([
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupk....',
  '....kcmmmmmkkmmmmmmkkmvuuupk....',
  '....kcmmmmmmmmmmmmmmmmvuuupk....',
  '....kcmmmoommmmmmmmmmvvuuupk....',
  '....kcmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
  '................................',
  '................................',
]);

/** Idle float: up 1 px, hem tips swaying right. */
const FLOAT_UP_1_BACK = frame([
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupk....',
  '....kcmmmmmkkmmmmmmkkmvuuupk....',
  '....kcmmmmmmmmmmmmmmmmvuuupk....',
  '....kcmmmoommmmmmmmmmvvuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kkmmmvvvkkmmvviikkuiiipk....',
  '......kmmmvk..kmvvvk..kiiipk....',
  '.......kkkk....kkkk....kkkk.....',
  '................................',
]);

/** Anticipation squash: wider and lower before take-off. */
const HOP_SQUASH = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '............kkkkkkkk............',
  '.........kkkcccccccmkkk.........',
  '.......kkccccccmmmmmmmmkk.......',
  '......kccccccmmmmmmmmmmmvk......',
  '.....kcccccmmmmmmmmmmmmmvuk.....',
  '....kcccccmmmmmmmmmmmmmmvuuk....',
  '....kccccmmmmmmmmmmmmmmmvuuk....',
  '...kccccmmmmmmmmmmmmmmmmvuuuk...',
  '...kccccmmkkmmmmmmmmkkmmvuuuk...',
  '...kcccmmkckkmmmmmmkckkvuuuuk...',
  '...kcccmmkkkkmmmmmmkkkkvuuupk...',
  '...kccmmmmkkmmmmmmmmkkvvuuupk...',
  '...kcmmmmmmmmmmmmmmmmmvvuuupk...',
  '...kcmmmoommmmmmmmmmmmvuuuupk...',
  '...kmmmmmmmmmmmmmmmmmmvuuuupk...',
  '...kmmmmmmmmmmmmmmmmmvvuuuupk...',
  '...kmmmmmmmmmmmmmmmmmvuuuuupk...',
  '...kmmmmmmmmmmmmmmmmvvuuuuupk...',
  '...kmmmmmmmmmmmmmmmvvuuuuuupk...',
  '...kmmmmmmmmmmmmmmvvuuuuuuupk...',
  '...kmmmmmmmmmmmmmmvvuuuuuuupk...',
  '...kmmmmmvvvmmmmvvvuuuuuuuipk...',
  '...kmmmmmvvkkmmmvuukkuuuiiipk...',
  '....kmmmmvk..kmmvvk..kuuiiik....',
  '.....kkkkk....kkkk....kkkkk.....',
]);

/** Take-off stretch: tall and narrow, the body tapering to a small hem. */
const HOP_STRETCH = frame([
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '..........kcccccmmmmmk..........',
  '.........kccccmmmmmmmmk.........',
  '........kccccmmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmvk.......',
  '.......kcccmmmmmmmmmmmmvk.......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '......kccmmmmmmmmmmmmmmvuk......',
  '.....kcccmmkkmmmmmmkkmmvuuk.....',
  '.....kccmmkckkmmmmkckkvuupk.....',
  '.....kccmmkkkkmmmmkkkkvuupk.....',
  '.....kcmmmkkkkmmmmkkkkvuupk.....',
  '.....kcmmmmkkmmmmmmkkmvuupk.....',
  '.....kcmmmmmmmmmmmmmmmvuupk.....',
  '.....kcmmoommmmmmmmmmmvuupk.....',
  '.....kcmmmmmmmmmmmmmmvuuupk.....',
  '.....kcmmmmmmmmmmmmmmvuuupk.....',
  '.....kmmmmmmmmmmmmmmmvuuupk.....',
  '......kmmmmmmmmmmmmmmvuupk......',
  '......kmmmmmmmmmmmmmvuuupk......',
  '......kmmmmmmmmmmmmmvuuupk......',
  '.......kmmmmmmmmmmmvvuupk.......',
  '.......kmmmmmmmmmmmvuuupk.......',
  '.......kmmmmmmmmmmvvuuupk.......',
  '........kmmmmmmmmmvvuupk........',
  '........kmmmmmmmmvvuuupk........',
  '........kmmmmmmmvvuuuupk........',
  '........kmmvvmmvvvuuuupk........',
  '........kmmvkkmvvvkkuupk........',
  '.........kmk..kvvk..kuk.........',
  '.........kkk..kkkk..kkk.........',
]);

/** In the air, at the top: round head, hem gathered under the body. */
const AIR_APEX = frame([
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvvuupk....',
  '....kcmmmmmkkmmmmmmkkmvuuupk....',
  '....kcmmmmmmmmmmmmmmmmvuuupk....',
  '....kcmmmoommmmmmmmmmmvuuupk....',
  '....kmmmmmmmmmmmmmmmmvvuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '.....kmmmmmmmmmmmmmmvvuuupk.....',
  '.....kmmmmmmmmmmmmmmvuuuupk.....',
  '......kmmmmmmmmmmmmvvuuupk......',
  '......kmmmmmmmmmmmvvuuuupk......',
  '.......kmmmmmmmmmmvvuuupk.......',
  '.......kmmmmmmmmmvvuuuupk.......',
  '.......kmmmvvmmmvvuuuuupk.......',
  '.......kmmmvkkmmvvkkuiipk.......',
  '........kmmk..kmvk..kiik........',
  '.........kk....kk....kk.........',
]);

/** In the air, falling: the hem flares out like a bell. */
const AIR_FALL = frame([
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '..........kcccccmmmmmk..........',
  '.........kccccmmmmmmmmk.........',
  '........kccccmmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '.......kcccmmmmmmmmmmmmmk.......',
  '......kcccmmmmmmmmmmmmmmvk......',
  '......kccmmmmmmmmmmmmmmmvk......',
  '.....kcccmmkkmmmmmmkkmmmvvk.....',
  '.....kccmmkckkmmmmkckkmvvpk.....',
  '.....kccmmkkkkmmmmkkkkmvupk.....',
  '.....kcmmmkkkkmmmmkkkkmvupk.....',
  '.....kcmmmmkkmmmmmmkkmmvupk.....',
  '.....kcmmmmmmmmmmmmmmmvvupk.....',
  '.....kcmmoommmmmmmmmmmvuupk.....',
  '.....kmmmmmmmmmmmmmmmmvuupk.....',
  '.....kmmmmmmmmmmmmmmmvvuupk.....',
  '.....kmmmmmmmmmmmmmmmvuuupk.....',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '...kmmmmmmmmmmmmmmmvvuuuuuupk...',
  '...kmmmmmmmmmmmmmmmvuuuuuuupk...',
  '...kmmmmmmmmmmmmmmvvuuuuuuupk...',
  '...kmmmmmmmmmmmmmvvuuuuuuuupk...',
  '...kmmmmmvvvmmmmvvuuuuuuuuipk...',
  '...kmmmmmvvkkmmmvuukkuuuiiipk...',
  '....kmmmmvk..kmmvvk..kuuiiik....',
  '.....kkkkk....kkkk....kkkkk.....',
]);

/** Landing squash: widest and lowest pose. */
const LAND_SQUASH = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '...........kkkkkkkkkk...........',
  '.......kkkkcccccccmmmkkkk.......',
  '.....kkccccccmmmmmmmmmmmmkk.....',
  '....kccccccmmmmmmmmmmmmmmvuk....',
  '...kcccccmmmmmmmmmmmmmmmmvuuk...',
  '...kccccmmmmmmmmmmmmmmmmmvuuk...',
  '..kccccmmmkkmmmmmmmmkkmmvvuuuk..',
  '..kcccmmmkckkmmmmmmkckkmvuuuuk..',
  '..kcccmmmkkkkmmmmmmkkkkmvuuuuk..',
  '..kccmmmmmkkmmmmmmmmkkmvvuuuuk..',
  '..kccmmmmmmmmmmmmmmmmmmvuuuupk..',
  '..kcmmmmoommmmmmmmmmmmmvuuuupk..',
  '..kcmmmmmmmmmmmmmmmmmmvvuuuupk..',
  '..kmmmmmmmmmmmmmmmmmmmvuuuuupk..',
  '..kmmmmmmmmmmmmmmmmmmvvuuuuupk..',
  '..kmmmmmmmmmmmmmmmmmvvuuuuuupk..',
  '..kmmmmmmmmmmmmmmmmvvuuuuuuupk..',
  '..kmmmmmmmmmmmmmmmvvuuuuuuuupk..',
  '..kmmmmmmmmmmmmmmvvuuuuuuuuipk..',
  '..kvvvmmvvkkmmmvvvuukkuuuuuipk..',
  '...kvvmmvk..kmmvvvvk..kuuiiik...',
  '....kkkkk....kkkkkk....kkkkk....',
]);

/** Landing rebound: a little taller and narrower than rest, then rest. */
const LAND_REBOUND = frame([
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '..........kcccccmmmmmk..........',
  '.........kccccmmmmmmmmk.........',
  '........kccccmmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmvk.......',
  '.......kcccmmmmmmmmmmmmvk.......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '......kccmmmmmmmmmmmmmmvuk......',
  '.....kcccmmkkmmmmmmkkmmuuuk.....',
  '.....kccmmkckkmmmmkckkvuupk.....',
  '.....kccmmkkkkmmmmkkkkvuupk.....',
  '.....kcmmmkkkkmmmmkkkkvuupk.....',
  '.....kcmmmmkkmmmmmmkkmvuupk.....',
  '.....kcmmmmmmmmmmmmmmmvuupk.....',
  '.....kcmmoommmmmmmmmmvuuupk.....',
  '.....kcmmmmmmmmmmmmmmvuuupk.....',
  '.....kmmmmmmmmmmmmmmmvuuupk.....',
  '.....kmmmmmmmmmmmmmmvvuuupk.....',
  '.....kmmmmmmmmmmmmmmvuuuupk.....',
  '.....kmmmmmmmmmmmmmmvuuuupk.....',
  '.....kmmmmmmmmmmmmmvvuuuupk.....',
  '.....kmmmmmmmmmmmmmvuuuuupk.....',
  '.....kmmmmmmmmmmmmvvuuuuupk.....',
  '.....kmmmmmmmmmmmvvuuuuuupk.....',
  '.....kmmmmmmmmmmmvvuuuuuupk.....',
  '.....kmmmvvvmmmmvvuuuuuuupk.....',
  '.....kmmmvvkkmmmvuukkuuiipk.....',
  '......kmmvk..kmmvvk..kuiik......',
  '.......kkk....kkkk....kkk.......',
]);

/** Wave: the hand nub comes out at the side. */
const WAVE_OUT = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '.kkkkccmmmkkkkmmmmkkkkmvuupk....',
  'kccmmcmmmmkkkkmmmmkkkkvuuupk....',
  'kcmmmcmmmmmkkmmmmmmkkmvuuupk....',
  'kmmmmcmmmmmmmmmmmmmmmmvuuupk....',
  'kmmvmcmmmoommmmmmmmmmvvuuupk....',
  '.kvvkmmmmmmmmmmmmmmmmvuuuupk....',
  '..kkkmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Wave: the hand nub raised beside the head. */
const WAVE_UP = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.kkk...kccccmmmmmmmmmmmmk.......',
  'kccmk.kccccmmmmmmmmmmmmmmk......',
  'kcmmk.kcccmmmmmmmmmmmmmvuk......',
  'kmmmmkcccmmmmmmmmmmmmmmvuuk.....',
  'kmmvmmccmmmmmmmmmmmmmmmvuuk.....',
  '.kvvmcccmmmkkmmmmmmkkmmvuuuk....',
  '..kkkccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupk....',
  '....kcmmmmmkkmmmmmmkkmvuuupk....',
  '....kcmmmmmmmmmmmmmmmmvuuupk....',
  '....kcmmmoommmmmmmmmmvvuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Wave: the hand nub raised high. */
const WAVE_HIGH = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.kkk.....kkcccccmmmmmkk.........',
  'kccmk...kcccccmmmmmmmmmk........',
  'kcmmk..kccccmmmmmmmmmmmmk.......',
  'kmmmmkkccccmmmmmmmmmmmmmmk......',
  'kmmmmmccccmmmmmmmmmmmmmvuk......',
  '.kvvmmcccmmmmmmmmmmmmmmvuuk.....',
  '..kvvmccmmmmmmmmmmmmmmmvuuk.....',
  '...kvcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupk....',
  '....kcmmmmmkkmmmmmmkkmvuuupk....',
  '....kcmmmmmmmmmmmmmmmmvuuupk....',
  '....kcmmmoommmmmmmmmmvvuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmmvuuuupk....',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Happy loop: rising, eyes closed in joy. */
const HAPPY_UP = frame([
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '..........kcccccmmmmmk..........',
  '.........kccccmmmmmmmmk.........',
  '........kccccmmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmvk.......',
  '.......kcccmmmmmmmmmmmmvk.......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '......kccmmkkmmmmmmkkmmvuk......',
  '.....kcccmkkkkmmmmkkkkmuuuk.....',
  '.....kccmmkmmkmmmmkmmkvuupk.....',
  '.....kccmmmmmmmmmmmmmmvuupk.....',
  '.....kcmmoommmmmmmmmmmvuupk.....',
  '.....kcmmmmmmmmmmmmmmmvuupk.....',
  '.....kcmmmmmmmmmmmmmmmvuupk.....',
  '.....kcmmmmmmmmmmmmmmvuuupk.....',
  '.....kcmmmmmmmmmmmmmmvuuupk.....',
  '.....kmmmmmmmmmmmmmmmvuuupk.....',
  '.....kmmmmmmmmmmmmmmvvuuupk.....',
  '.....kmmmmmmmmmmmmmmvuuuupk.....',
  '.....kmmmmmmmmmmmmmmvuuuupk.....',
  '.....kmmmmmmmmmmmmmvvuuuupk.....',
  '.....kmmmmmmmmmmmmmvuuuuupk.....',
  '.....kmmmmmmmmmmmmvvuuuuupk.....',
  '.....kmmmmmmmmmmmvvuuuuuupk.....',
  '.....kmmmmmmmmmmmvvuuuuuupk.....',
  '.....kmmmvvvmmmmvvuuuuuuupk.....',
  '.....kmmmvvkkmmmvuukkuuiipk.....',
  '......kmmvk..kmmvvk..kuiik......',
  '.......kkk....kkkk....kkk.......',
]);

/** Happy loop: leaning back over the top of the loop. */
const HAPPY_BACK = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '..........kkkkkk................',
  '........kkcccccmkk..............',
  '......kkcccccmmmmmkk............',
  '.....kcccccmmmmmmmmmk...........',
  '....kccccmmmmmmmmmmmmk..........',
  '....kccccmmmmmmmmmmmmmkk........',
  '....kcccmmmmmmmmmmmmmvuk........',
  '...kcccmmmmmmmmmmmmmmvuuk.......',
  '...kccmmmmmmmmmmmmmmmvuuk.......',
  '..kcccmmmkkmmmmmmkkmmvuuuk......',
  '..kccmmmkkkkmmmmkkkkmvuupk......',
  '..kccmmmkmmkmmmmkmmkmvuupk......',
  '..kcmmmmmmmmmmmmmmmmvuuupk......',
  '..kcmmmoommmmmmmmmmmvuuupk......',
  '...kcmmmmmmmmmmmmmmmmvuuupk.....',
  '...kcmmmmmmmmmmmmmmmvvuuupk.....',
  '...kmmmmmmmmmmmmmmmmvuuuupk.....',
  '...kmmmmmmmmmmmmmmmmvuuuupk.....',
  '...kmmmmmmmmmmmmmmmvvuuuupk.....',
  '...kmmmmmmmmmmmmmmmvuuuuupk.....',
  '...kmmmmmmmmmmmmmmvvuuuuupk.....',
  '...kmmmmmmmmmmmmmmvuuuuuupk.....',
  '...kmmmmmmmmmmmmmvvuuuuuupk.....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Happy loop: leaning forward on the way down. */
const HAPPY_FORWARD = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '................kkkkkk..........',
  '..............kkcccccmkk........',
  '............kkcccccmmmmmkk......',
  '...........kcccccmmmmmmmmmk.....',
  '..........kccccmmmmmmmmmmmmk....',
  '........kkcccmmmmmmmmmmmmmmk....',
  '........kcccmmmmmmmmmmmmmvuk....',
  '.......kcccmmmmmmmmmmmmmmvuuk...',
  '.......kccmmmmmmmmmmmmmmmvuuk...',
  '......kcccmmmkkmmmmmmkkmmvuuuk..',
  '......kccmmmkkkkmmmmkkkkmvuupk..',
  '......kccmmmkmmkmmmmkmmkmvuupk..',
  '......kcmmmmmmmmmmmmmmmmvuuupk..',
  '......kcmmmoommmmmmmmmmmvuuupk..',
  '.....kcmmmmmmmmmmmmmmmmvuuupk...',
  '.....kcmmmmmmmmmmmmmmmvvuuupk...',
  '.....kmmmmmmmmmmmmmmmmvuuuupk...',
  '.....kmmmmmmmmmmmmmmmmvuuuupk...',
  '.....kmmmmmmmmmmmmmmmvvuuuupk...',
  '.....kmmmmmmmmmmmmmmmvuuuuupk...',
  '.....kmmmmmmmmmmmmmmvvuuuuupk...',
  '.....kmmmmmmmmmmmmmmvuuuuuupk...',
  '.....kmmmmmmmmmmmmmvvuuuuuupk...',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Happy loop: a happy squash at the bottom of the loop. */
const HAPPY_SQUASH = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '............kkkkkkkk............',
  '.........kkkcccccccmkkk.........',
  '.......kkccccccmmmmmmmmkk.......',
  '......kccccccmmmmmmmmmmmvk......',
  '.....kcccccmmmmmmmmmmmmmvuk.....',
  '....kcccccmmmmmmmmmmmmmmvuuk....',
  '....kccccmmmmmmmmmmmmmmmvuuk....',
  '...kccccmmmmmmmmmmmmmmmmvuuuk...',
  '...kccccmmmmmmmmmmmmmmmmvuuuk...',
  '...kcccmmmkkmmmmmmmmkkmvuuuuk...',
  '...kcccmmkkkkmmmmmmkkkkvuuupk...',
  '...kccmmmkmmkmmmmmmkmmkvuuupk...',
  '...kcmmmmmmmmmmmmmmmmmvvuuupk...',
  '...kcmmmoommmmmmmmmmmmvuuuupk...',
  '...kmmmmmmmmmmmmmmmmmmvuuuupk...',
  '...kmmmmmmmmmmmmmmmmmvvuuuupk...',
  '...kmmmmmmmmmmmmmmmmmvuuuuupk...',
  '...kmmmmmmmmmmmmmmmmvvuuuuupk...',
  '...kmmmmmmmmmmmmmmmvvuuuuuupk...',
  '...kmmmmmmmmmmmmmmvvuuuuuuupk...',
  '...kmmmmmmmmmmmmmmvvuuuuuuupk...',
  '...kmmmmmvvvmmmmvvvuuuuuuuipk...',
  '...kmmmmmvvkkmmmvuukkuuuiiipk...',
  '....kmmmmvk..kmmvvk..kuuiiik....',
  '.....kkkkk....kkkk....kkkkk.....',
]);

/** Carry: the candle low at the right side on its dish, held by the hand nub under it. No flame: the scene draws it on the wick. */
const CARRY_REST = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupkk...',
  '....kcmmmmmkkmmmmmmkkmvuuukkkkk.',
  '....kcmmmmmmmmmmmmmmmmvuuukccuk.',
  '....kcmmmoommmmmmmmmmvvuuukccuk.',
  '....kmmmmmmmmmmmmmmmmvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmmvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmvvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmvuuuukhhhwwk',
  '....kmmmmmmmmmmmmmmvvuuuuukkkkk.',
  '....kmmmmmmmmmmmmmmvuuuuuuuccmk.',
  '....kmmmmmmmmmmmmmvvuuuuuuucmmk.',
  '....kmmmmmmmmmmmmvvuuuuuuuuvvk..',
  '....kmmmmvvvmmmmvvuuuuuuuupkk...',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Carry float: up 1 px, hem tips swaying left. */
const CARRY_UP_1 = frame([
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupkk...',
  '....kcmmmmmkkmmmmmmkkmvuuukkkkk.',
  '....kcmmmmmmmmmmmmmmmmvuuukccuk.',
  '....kcmmmoommmmmmmmmmvvuuukccuk.',
  '....kmmmmmmmmmmmmmmmmvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmmvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmvvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmvuuuukhhhwwk',
  '....kmmmmmmmmmmmmmmvvuuuuukkkkk.',
  '....kmmmmmmmmmmmmmmvuuuuuuuccmk.',
  '....kmmmmmmmmmmmmmvvuuuuuuucmmk.',
  '....kmmmmmmmmmmmmvvuuuuuuuuvvk..',
  '....kmmmmvvvmmmmvvuuuuuuuupkk...',
  '....kmmmmvkkmmmmvvkkuuuiiikk....',
  '....kmmmmk..kmmmmk..kuiiik......',
  '.....kkkk....kkkk....kkkk.......',
  '................................',
]);

/** Carry float: up 2 px, hem at rest. */
const CARRY_UP_2 = frame([
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupkk...',
  '....kcmmmmmkkmmmmmmkkmvuuukkkkk.',
  '....kcmmmmmmmmmmmmmmmmvuuukccuk.',
  '....kcmmmoommmmmmmmmmvvuuukccuk.',
  '....kcmmmmmmmmmmmmmmmvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmmvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmvvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmvuuuukhhhwwk',
  '....kmmmmmmmmmmmmmmvvuuuuukkkkk.',
  '....kmmmmmmmmmmmmmmvuuuuuuuccmk.',
  '....kmmmmmmmmmmmmmvvuuuuuuucmmk.',
  '....kmmmmmmmmmmmmvvuuuuuuuuvvk..',
  '....kmmmmvvvmmmmvvuuuuuuuupkk...',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
  '................................',
  '................................',
]);

/** Carry float: up 1 px, hem tips swaying right. */
const CARRY_UP_1_BACK = frame([
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvuupk....',
  '....kcmmmmkkkkmmmmkkkkvuuupkk...',
  '....kcmmmmmkkmmmmmmkkmvuuukkkkk.',
  '....kcmmmmmmmmmmmmmmmmvuuukccuk.',
  '....kcmmmoommmmmmmmmmvvuuukccuk.',
  '....kmmmmmmmmmmmmmmmmvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmmvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmvvuuuukccuk.',
  '....kmmmmmmmmmmmmmmmvuuuukhhhwwk',
  '....kmmmmmmmmmmmmmmvvuuuuukkkkk.',
  '....kmmmmmmmmmmmmmmvuuuuuuuccmk.',
  '....kmmmmmmmmmmmmmvvuuuuuuucmmk.',
  '....kmmmmmmmmmmmmvvuuuuuuuuvvk..',
  '....kmmmmvvvmmmmvvuuuuuuuupkk...',
  '....kkmmmvvvkkmmvviikkuiiipk....',
  '......kmmmvk..kmvvvk..kiiipk....',
  '.......kkkk....kkkk....kkkk.....',
  '................................',
]);

/** Lift: the candle half-way up, moving in toward the body. */
const LIFT_MID = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuuuk....',
  '....kccmmmkckkmmmmkckkmvuupk....',
  '....kccmmmkkkkmmmmkkkkmvukkkkk..',
  '....kcmmmmkkkkmmmmkkkkvuukccuk..',
  '....kcmmmmmkkmmmmmmkkmvuukccuk..',
  '....kcmmmmmmmmmmmmmmmmvuukccuk..',
  '....kcmmmoommmmmmmmmmvvuukccuk..',
  '....kmmmmmmmmmmmmmmmmvuuukccuk..',
  '....kmmmmmmmmmmmmmmmmvuukhhhwwk.',
  '....kmmmmmmmmmmmmmmmvvuuukkkkk..',
  '....kmmmmmmmmmmmmmmmvuuuuuccmk..',
  '....kmmmmmmmmmmmmmmvvuuuuucmmk..',
  '....kmmmmmmmmmmmmmmvuuuuuuvvk...',
  '....kmmmmmmmmmmmmmvvuuuuupkk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Lift: the candle raised to chest height in front of the body edge, the nub holding the dish by its right end. */
const LIFT_HIGH = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '.............kkkkkk.............',
  '...........kkcccccmkk...........',
  '.........kkcccccmmmmmkk.........',
  '........kcccccmmmmmmmmmk........',
  '.......kccccmmmmmmmmmmmmk.......',
  '......kccccmmmmmmmmmmmmmmk......',
  '......kcccmmmmmmmmmmmmmvuk......',
  '.....kcccmmmmmmmmmmmmmmvuuk.....',
  '.....kccmmmmmmmmmmmmmmmvuuk.....',
  '....kcccmmmkkmmmmmmkkmmvuukk....',
  '....kccmmmkckkmmmmkckkmvkkkkk...',
  '....kccmmmkkkkmmmmkkkkmvkccuk...',
  '....kcmmmmkkkkmmmmkkkkvukccuk...',
  '....kcmmmmmkkmmmmmmkkmvukccuk...',
  '....kcmmmmmmmmmmmmmmmmvukccuk...',
  '....kcmmmoommmmmmmmmmvvukccuk...',
  '....kmmmmmmmmmmmmmmmmvukhhhwwk..',
  '....kmmmmmmmmmmmmmmmmvuukkkkkk..',
  '....kmmmmmmmmmmmmmmmvvuuuuuccmk.',
  '....kmmmmmmmmmmmmmmmvuuuuuucmmk.',
  '....kmmmmmmmmmmmmmmvvuuuuuuvvk..',
  '....kmmmmmmmmmmmmmmvuuuuuupkk...',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Shield: candle held up, the body leaning a little into the wind (dome 2 px, face 1 px to the right), the hand nub cupped beside the wick on the windward (right) side. */
const SHIELD_REST = frame([
  '................................',
  '................................',
  '................................',
  '................................',
  '...............kkkkkk...........',
  '.............kkcccccmkk.........',
  '...........kkcccccmmmmmkk.......',
  '..........kcccccmmmmmmmmmk......',
  '.........kccccmmmmmmmmmmmmk..kk.',
  '........kcccmmmmmmmmmmmmmmk.kcmk',
  '.......kcccmmmmmmmmmmmmmvuk.kmmk',
  '......kcccmmmmmmmmmmmmmmvuukmmvk',
  '......kccmmmmmmmmmmmmmmmvuuuvvk.',
  '.....kcccmmmkkmmmmmmkkmmvukukk..',
  '.....kccmmmkckkmmmmkckkmkkkkk...',
  '.....kccmmmkkkkmmmmkkkkmkccuk...',
  '.....kcmmmmkkkkmmmmkkkkvkccuk...',
  '.....kcmmmmmkkmmmmmmkkmvkccuk...',
  '.....kcmmmmmmmmmmmmmmmmvkccuk...',
  '.....kcmmmoommmmmmmmmmvvkccuk...',
  '.....kmmmmmmmmmmmmmmmmvkhhhwwk..',
  '.....kmmmmmmmmmmmmmmmmvukkkkk...',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
]);

/** Shield float: up 1 px, hem tips swaying left. */
const SHIELD_UP_1 = frame([
  '................................',
  '................................',
  '................................',
  '...............kkkkkk...........',
  '.............kkcccccmkk.........',
  '...........kkcccccmmmmmkk.......',
  '..........kcccccmmmmmmmmmk......',
  '.........kccccmmmmmmmmmmmmk..kk.',
  '........kcccmmmmmmmmmmmmmmk.kcmk',
  '.......kcccmmmmmmmmmmmmmvuk.kmmk',
  '......kcccmmmmmmmmmmmmmmvuukmmvk',
  '......kccmmmmmmmmmmmmmmmvuuuvvk.',
  '.....kcccmmmkkmmmmmmkkmmvukukk..',
  '.....kccmmmkckkmmmmkckkmkkkkk...',
  '.....kccmmmkkkkmmmmkkkkmkccuk...',
  '.....kcmmmmkkkkmmmmkkkkvkccuk...',
  '.....kcmmmmmkkmmmmmmkkmvkccuk...',
  '.....kcmmmmmmmmmmmmmmmmvkccuk...',
  '.....kcmmmoommmmmmmmmmvvkccuk...',
  '.....kmmmmmmmmmmmmmmmmvkhhhwwk..',
  '.....kmmmmmmmmmmmmmmmmvukkkkk...',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvkkmmmmvvkkuuuiiikk....',
  '....kmmmmk..kmmmmk..kuiiik......',
  '.....kkkk....kkkk....kkkk.......',
  '................................',
]);

/** Shield float: up 2 px, hem at rest. */
const SHIELD_UP_2 = frame([
  '................................',
  '................................',
  '...............kkkkkk...........',
  '.............kkcccccmkk.........',
  '...........kkcccccmmmmmkk.......',
  '..........kcccccmmmmmmmmmk......',
  '.........kccccmmmmmmmmmmmmk..kk.',
  '........kcccmmmmmmmmmmmmmmk.kcmk',
  '.......kcccmmmmmmmmmmmmmvuk.kmmk',
  '......kcccmmmmmmmmmmmmmmvuukmmvk',
  '......kccmmmmmmmmmmmmmmmvuuuvvk.',
  '.....kcccmmmkkmmmmmmkkmmvukukk..',
  '.....kccmmmkckkmmmmkckkmkkkkk...',
  '.....kccmmmkkkkmmmmkkkkmkccuk...',
  '.....kcmmmmkkkkmmmmkkkkvkccuk...',
  '.....kcmmmmmkkmmmmmmkkmvkccuk...',
  '.....kcmmmmmmmmmmmmmmmmvkccuk...',
  '.....kcmmmoommmmmmmmmmvvkccuk...',
  '.....kmmmmmmmmmmmmmmmmvkhhhwwk..',
  '.....kmmmmmmmmmmmmmmmmvukkkkk...',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kmmmmvvkkmmmvuukkuuiiipk....',
  '.....kmmmvk..kmmvvk..kuiiik.....',
  '......kkkk....kkkk....kkkk......',
  '................................',
  '................................',
]);

/** Shield float: up 1 px, hem tips swaying right. */
const SHIELD_UP_1_BACK = frame([
  '................................',
  '................................',
  '................................',
  '...............kkkkkk...........',
  '.............kkcccccmkk.........',
  '...........kkcccccmmmmmkk.......',
  '..........kcccccmmmmmmmmmk......',
  '.........kccccmmmmmmmmmmmmk..kk.',
  '........kcccmmmmmmmmmmmmmmk.kcmk',
  '.......kcccmmmmmmmmmmmmmvuk.kmmk',
  '......kcccmmmmmmmmmmmmmmvuukmmvk',
  '......kccmmmmmmmmmmmmmmmvuuuvvk.',
  '.....kcccmmmkkmmmmmmkkmmvukukk..',
  '.....kccmmmkckkmmmmkckkmkkkkk...',
  '.....kccmmmkkkkmmmmkkkkmkccuk...',
  '.....kcmmmmkkkkmmmmkkkkvkccuk...',
  '.....kcmmmmmkkmmmmmmkkmvkccuk...',
  '.....kcmmmmmmmmmmmmmmmmvkccuk...',
  '.....kcmmmoommmmmmmmmmvvkccuk...',
  '.....kmmmmmmmmmmmmmmmmvkhhhwwk..',
  '.....kmmmmmmmmmmmmmmmmvukkkkk...',
  '....kmmmmmmmmmmmmmmmvvuuuupk....',
  '....kmmmmmmmmmmmmmmmvuuuuupk....',
  '....kmmmmmmmmmmmmmmvvuuuuupk....',
  '....kmmmmmmmmmmmmmmvuuuuuupk....',
  '....kmmmmmmmmmmmmmvvuuuuuupk....',
  '....kmmmmmmmmmmmmvvuuuuuuupk....',
  '....kmmmmvvvmmmmvvuuuuuuuupk....',
  '....kkmmmvvvkkmmvviikkuiiipk....',
  '......kmmmvk..kmvvvk..kiiipk....',
  '.......kkkk....kkkk....kkkk.....',
  '................................',
]);

/** Equal-size frames of each HD ghost animation; frame 0 is the calm rest look. */
export const HD_GHOST: Readonly<Record<HdGhostAnim, readonly Sprite[]>> = Object.freeze({
  idle: Object.freeze([REST, FLOAT_UP_1, FLOAT_UP_2, FLOAT_UP_1_BACK]),
  hopUp: Object.freeze([REST, HOP_SQUASH, HOP_STRETCH]),
  hopAir: Object.freeze([REST, AIR_APEX, AIR_FALL]),
  land: Object.freeze([REST, LAND_SQUASH, LAND_REBOUND]),
  wave: Object.freeze([REST, WAVE_OUT, WAVE_UP, WAVE_HIGH]),
  happyLoop: Object.freeze([REST, HAPPY_UP, HAPPY_BACK, HAPPY_FORWARD, HAPPY_SQUASH]),
  carry: Object.freeze([CARRY_REST, CARRY_UP_1, CARRY_UP_2, CARRY_UP_1_BACK]),
  lift: Object.freeze([CARRY_REST, LIFT_MID, LIFT_HIGH]),
  shield: Object.freeze([SHIELD_REST, SHIELD_UP_1, SHIELD_UP_2, SHIELD_UP_1_BACK]),
});

/** A whole art-pixel point inside a 32x32 HD ghost frame (x right, y down from the top-left). */
export interface WickPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * The Wick_Anchor of every candle frame, by animation and frame index: the
 * wick tip, the 1 px `ink` wick right above the middle of the candle's top
 * outline. The scene draws the Candle_Flame with its bottom-centre pixel on
 * this point, so the flame rises from the wick at the live Flame_Size; the
 * frames themselves draw no flame.
 */
export const WICK_ANCHOR: Readonly<Record<HdGhostCandleAnim, readonly WickPoint[]>> = Object.freeze({
  carry: Object.freeze([
    Object.freeze({ x: 28, y: 16 }),
    Object.freeze({ x: 28, y: 15 }),
    Object.freeze({ x: 28, y: 14 }),
    Object.freeze({ x: 28, y: 15 }),
  ]),
  lift: Object.freeze([
    Object.freeze({ x: 28, y: 16 }),
    Object.freeze({ x: 27, y: 14 }),
    Object.freeze({ x: 26, y: 13 }),
  ]),
  shield: Object.freeze([
    Object.freeze({ x: 26, y: 13 }),
    Object.freeze({ x: 26, y: 12 }),
    Object.freeze({ x: 26, y: 11 }),
    Object.freeze({ x: 26, y: 12 }),
  ]),
});

/**
 * One AnimSpec per HD ghost animation. Loops (`idle: true`): `idle`, `carry`
 * and `shield` at 2 frames per second, `wave` at 3. Pose_Sequences
 * (`idle: false`): `hopUp` 20 fps (squash then stretch in the first 100 ms of
 * the 350 ms hop), `hopAir` 8 fps, `land` 12 fps, `happyLoop` 4 fps (four
 * poses in 1,000 ms), `lift` 12 fps (the candle is up 167 ms after the press,
 * then the scene loops `shield`).
 */
export const HD_GHOST_ANIM_SPECS: Readonly<Record<HdGhostAnim, AnimSpec>> = Object.freeze({
  idle: Object.freeze({ name: 'hdGhostIdle', frames: 4, fps: 2, idle: true }),
  hopUp: Object.freeze({ name: 'hdGhostHopUp', frames: 3, fps: 20, idle: false }),
  hopAir: Object.freeze({ name: 'hdGhostHopAir', frames: 3, fps: 8, idle: false }),
  land: Object.freeze({ name: 'hdGhostLand', frames: 3, fps: 12, idle: false }),
  wave: Object.freeze({ name: 'hdGhostWave', frames: 4, fps: 3, idle: true }),
  happyLoop: Object.freeze({ name: 'hdGhostHappyLoop', frames: 5, fps: 4, idle: false }),
  carry: Object.freeze({ name: 'hdGhostCarry', frames: 4, fps: 2, idle: true }),
  lift: Object.freeze({ name: 'hdGhostLift', frames: 3, fps: 12, idle: false }),
  shield: Object.freeze({ name: 'hdGhostShield', frames: 4, fps: 2, idle: true }),
});

/**
 * The ghost's soft shadow under it: `ink` only, an ordered checker that
 * thickens to a small solid core, so the surface shows through its rim and it
 * never reads as a hole. Three steady sizes, large (the ghost at rest) to
 * small (the ghost high in a hop or the happy loop). Odd widths, so the checker
 * is mirror-symmetric about the centre column, which goes under the ghost's
 * bottom-centre anchor. Not a Prop_Sprite: it has no outline, it is cast on
 * the crown of the step under the ghost (`crownShadow` in `night-world.ts`),
 * and a renderer leaves it out in high contrast (no dither there).
 */
export const HD_GHOST_SHADOWS: readonly Sprite[] = Object.freeze([
  frame([
    '.....k.k.k.k.k.k.....',
    '..k.k.k.kkkkk.k.k.k..',
    '.....k.k.k.k.k.k.....',
  ]),
  frame([
    '....k.k.k.k....',
    '.k.k.kkkkk.k.k.',
    '....k.k.k.k....',
  ]),
  frame([
    '..k.k.k..',
    '.k.k.k.k.',
  ]),
]);

/** The ghost ramp's shade tones: dusk (core shadow), indigo (occlusion) and periwinkle (rim light). */
const SHADE_TONES = /[uip]/g;
/** The body tone the shade tones take in high contrast (mint, which maps to hcInk). */
const HC_BODY = 'm';

/**
 * The HD ghost frame to draw. Normal mode: the frame itself. High contrast:
 * the shade tones (dusk and indigo map to hcBg, periwinkle to hcAccent) are
 * drawn in the body tone, so the whole body is hcInk and the silhouette stays
 * whole on the black sky, with no stripe down its shaded side. The eyes, the
 * hem scallops and the outline stay `ink`, the cheek stays `pumpkin`.
 */
export function hdGhostSprite(sprite: Sprite, highContrast: boolean): Sprite {
  if (!highContrast) return sprite;
  return { rows: sprite.rows.map((row) => row.replace(SHADE_TONES, HC_BODY)) };
}

/** The HD ghost animations as one list, in `HdGhostAnim` order. */
export const HD_GHOST_ANIMS: readonly AnimSpec[] = Object.freeze([
  HD_GHOST_ANIM_SPECS.idle,
  HD_GHOST_ANIM_SPECS.hopUp,
  HD_GHOST_ANIM_SPECS.hopAir,
  HD_GHOST_ANIM_SPECS.land,
  HD_GHOST_ANIM_SPECS.wave,
  HD_GHOST_ANIM_SPECS.happyLoop,
  HD_GHOST_ANIM_SPECS.carry,
  HD_GHOST_ANIM_SPECS.lift,
  HD_GHOST_ANIM_SPECS.shield,
]);

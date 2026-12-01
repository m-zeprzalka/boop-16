import Phaser from 'phaser';
import {
  CANDLE_FLAME_ANIMS,
  CANDLE_KEEPER_METRICS,
  CANDLE_KEEPER_TILES,
  CANDLE_PATH_METRICS,
  CHIMNEY_SMOKE_ANIM,
  DAY_WORLD,
  EDGE_FRAMING,
  FLOAT_MS,
  GAME_VIEW_H,
  GAME_VIEW_W,
  GRASS_SWAY_ANIM,
  HAPPY_LOOP_MS,
  HD_GHOST,
  HD_GHOST_ANIM_SPECS,
  HUD_FRAME,
  NIGHT_WORLD,
  PROGRESS_HUD,
  RING_CENTRE_IN_FRAME,
  SCROLL_MS,
  SKY_DEPTH,
  SPARK_PUFF_MS,
  SPRITES,
  STAR_TWINKLE_ANIM,
  WICK_ANCHOR,
  WIND_LEAF_ANIM,
  candleCameraOffset,
  candleGhostFrame,
  candlePathLayout,
  floatPath,
  frameAt,
  gameLook,
  gameToInt,
  getSharedBeepPlayer,
  hdGhostSprite,
  houseSprite,
  lanternSprite,
  lanternTagRect,
  lanternTagSprite,
  lanternTagWidth,
  lookKeySuffix,
  lookTextureData,
  lookToInt,
  moonHaloRect,
  moonRect,
  moonSprite,
  pathSprite,
  playGamePhrase,
  progressCountText,
  revealAt,
  ringSegmentPositions,
  ringSegmentsLit,
  stumpSprite,
  tightTextSprite,
} from '../../skeleton/src/index';
import type {
  CandlePathLayout,
  GameLook,
  GameSceneCtor,
  GameToken,
  HdGhostCandleAnim,
  Point,
  Sprite,
  ViewSettings,
} from '../../skeleton/src/index';
import { CANDLE_KEEPER_JINGLE, candlePose, flameSize, lanternChime, ringFill, soundCues } from './logic';
import type { CandleKeeperState } from './logic';

/*
 * CANDLE KEEPER, render only. The friendly ghost carries its candle up a
 * windy path through the autumn night of GHOST HOP to a little old house on a
 * hill. Everything is drawn on the 320 x 240 TV grid in whole art pixels from
 * the shared game-art module (`NIGHT_WORLD`, `CANDLE_KEEPER_TILES`,
 * `DAY_WORLD`, `HD_GHOST`), every texture generated with `lookTextureData`
 * once per look (night, `:day` and `:hc` keys), the first time that look is
 * drawn. The scene reads `getState()` and `getViewSettings()`
 * every frame and reads no input.
 *
 * Parallax layers, far to near (each shifts by its own whole-pixel fraction
 * of the View_Offset, so distant things drift slowly), the same world as GHOST
 * HOP:
 *   0.0  night sky: an ordered-dither gradient of the night ramp, with stars
 *        that twinkle no faster than once a second (static, never scrolls)
 *   0.06 slow drifting clouds, behind the moon, its halo and the sun's rays
 *        (`SKY_DEPTH`): nothing in the sky ever covers them
 *   <=0.1 the big friendly moon and its steady dithered halo (`moonRect`)
 *   0.2  far hills with the cosy cottage on the ridge, its windows lit
 *   0.35 near hills
 *   0.5  the round trees (green and autumn) and little pumpkin patches
 *   0.8  the wind leaves, drifting right to left in slow gusts
 *   1.0  the ground: the lawn and the cobbled path, which winds and rises
 *        gently from the Start_Stop (`candlePathLayout`) to the house's door;
 *        GHOST HOP's picket fence steps up along the lawn's far edge until the
 *        lawn swells into a little hill under the house, and the climb hides
 *        the far hills and trees more and more. On it: the Start_Stump,
 *        mushrooms, grass tufts swaying in the wind, the old house with its
 *        windows still dark and a thin wisp of chimney smoke.
 *   1.2  a darker band of foreground grass
 * Screen-fixed edge framing (`EDGE_FRAMING`): the leafy branch in the
 * top-right corner and the dark bush in the bottom-left corner. The lit
 * lantern post of GHOST HOP's corner is left out: here a lit lantern is a
 * lantern the child has lit.
 *
 * The ground follows the path's rise, so it is drawn per run in 128-px chunks
 * composed from the shared lawn and path tiles (sampled in world
 * coordinates, so the textures run on across every stair step with no seam),
 * generated the first time each chunk comes into view.
 *
 * The wind is only visual: leaves drift behind every game element, grass
 * sways in a wave that travels with the wind, the smoke wavers; position and
 * pose changes only, each loop at its `CANDLE_KEEPER_ANIMS` rate (3 changes a
 * second or fewer). Reduced motion: no leaves, no grass sway, no smoke
 * movement, no star twinkle, no cloud drift; layers move only with the
 * View_Offset. High contrast: the game palette's HC mapping (silhouettes on
 * black), no halo, clouds, hills, cottage, trees, pumpkin patches, framing,
 * smoke, leaves or dither; the path keeps a white edge so its climb reads,
 * and the Start_Stump is white with black rings.
 *
 * The lanterns: one on its tall wooden lamp post half way between every Stop
 * and the next (`candlePathLayout`), each with a big tag nailed to the post
 * under the head. Unlit: cold iron and dark glass, a quiet moonlit plank.
 * Lit (lantern k lit while k <= the lit count, from the render of the hold
 * that lit it): a warm steady flame behind the glass, a steady dithered halo
 * round the head and a dithered light pool on the path at its foot, the plank
 * warmed by the lantern; each switched on once and never changing after. A
 * lit lantern's tag shows its Reveal (`revealAt` of the run's kind, language
 * and k), big and clear for a child with poor sight: branded into the plank
 * bold at font scale 4, a capital 28 art px tall (`lanternTagSprite`,
 * as wide as the reveal needs: `lanternTagRect`), until the run ends; unlit
 * tags stay bare, already as wide as they will be. A run that reveals nothing
 * shows no tags. High contrast: a solid hcAccent pane in the lit lantern, hcBg
 * glass in the unlit one, no halo or pool, and every tag a black plate in a
 * white frame, the reveal white on it.
 *
 * The view: the View_Offset eases in whole pixels toward
 * `candleCameraOffset(layout, litCount)` within SCROLL_MS, with no overshoot
 * (re-aimed mid-scroll it eases out from where it is); under reduced motion
 * it jumps in one frame. The target is clamped to the World_Bounds, so the
 * view never shows past the start or the house.
 *
 * The progress display, screen-fixed top-left as in GHOST HOP
 * (`PROGRESS_HUD`): the lantern icon, "lit / total" bold at font scale 2
 * and the design-system pixel meter with its mint fill, both only growing in
 * a run, on an indigoDeep plate (high contrast: white frames on black).
 *
 * A fresh state (play again, or a new target, reveal or language) is drawn at
 * once from the Start_Stop: every lantern unlit, no reveal, the view at the
 * start.
 *
 * The ghost and its candle (HD_GHOST, `hdGhostSprite` in high contrast):
 * resting, it holds the candle low (`carry` rest frame, then the slow `carry`
 * loop); the press that opens a hold starts the one-shot `lift` in the same
 * render (the candle is up 167 ms later), then the `shield` loop cups the
 * flame against the wind. The Candle_Flame (`candleFlames` at `flameSize`,
 * a shape-only sway) stands on the drawn frame's `WICK_ANCHOR`; the Glow_Ring
 * floats over the ghost's head (`RING_CENTRE_IN_FRAME`, clear of the ghost
 * and the flame in every candle pose and on a Float) and shows
 * `ringSegmentsLit(ringFill(state))` lit segments of 12 round a little flame
 * that lights while the ring holds any light, so ring and flame grow together
 * during a hold, wait and drain during a Rest and reset once per lit lantern.
 * A larger lit count lights the lantern in the same render as the hold (so
 * the child sees at once that the sound was long enough), with one Spark_Puff
 * of 6 sparks that ends within SPARK_PUFF_MS, and starts the Float to it:
 * along `floatPath` over FLOAT_MS (the logic's float clock), the candle held
 * up and a short ember trail behind it; a hold in mid-float re-aims from the
 * drawn position. The Finale lights every house window once, the ghost flies
 * one Happy_Loop over the last stop (candle held high, within HAPPY_LOOP_MS,
 * inside the TV), then rests by the house; a run made ready early lights the
 * windows at once. The scene keeps drawing under the Completion_View.
 *
 * Day (the console's `theme` is `day`): GHOST HOP's sunny day (the day
 * palette and `DAY_WORLD`: a blue sky with no stars, the sun and its rays,
 * white clouds, hazy hills, sunlit trees); the unlit lanterns' glass and the
 * house's dark windows show the sky, while a lit lantern, its halo and pool,
 * the candle, the ring and the lit windows of the Finale glow as at night.
 * The theme is read every frame; a switch swaps the textures only.
 *
 * Reduced motion: the Float is a one-frame move (no arc, no embers, no
 * sparks), the poses are static (`shield` rest while holding, `carry` rest
 * otherwise, one static happy pose), the flame does not sway; the ring, the
 * flame size, the lighting, the windows and the sounds stay.
 *
 * Sound: only through the shared beep player, from `soundCues(prev, next)`:
 * a Lantern_Chime when a lantern is lit and the press is released, and the
 * Jingle once when the Finale starts. Never a sound while a press is open, so
 * the game's own sound never cuts a hold; nothing on a Rest.
 */

const VIEW_W = GAME_VIEW_W;
const VIEW_H = GAME_VIEW_H;
/** The sky fills down to GHOST HOP's ground line; the lawn and the hills cover the rest. */
const SKY_H = 200;

const KEY = 'candle-keeper';

/** The theme part of a look (high contrast draws the night's high-contrast art). */
function themeOf(look: GameLook): 'night' | 'day' {
  return look === 'day' ? 'day' : 'night';
}

// Parallax fractions, far to near (the moon's comes from `moonRect`).
const FRACTION = {
  clouds: 0.06,
  farHills: 0.2,
  nearHills: 0.35,
  mid: 0.5,
  leaves: 0.8,
  ground: 1,
  foreground: 1.2,
} as const;

/** Draw order. The wind (grass, leaves, smoke) stays behind the house, the ghost and every later game element. */
const DEPTH = {
  sky: 0,
  stars: 1,
  farHills: 4,
  cottage: 4.5,
  nearHills: 5,
  patches: 6.5,
  trees: 7,
  ground: 8,
  grass: 9,
  details: 9.5,
  leaves: 10,
  smoke: 10.5,
  /** The lit lantern's pool on the path: over the ground, the grass and the tufts, under the stump. */
  lanternPool: 10.6,
  /** The lit lantern's halo: behind the lantern head and its tag. */
  lanternGlow: 10.8,
  stump: 11,
  house: 11.2,
  lantern: 11.4,
  tag: 11.5,
  /** The branch: over the far layers (it never meets the path). */
  branch: 12.6,
  /** The ember trail behind the floating candle. */
  ember: 12.8,
  ghost: 13,
  flame: 13.2,
  ring: 13.4,
  spark: 13.6,
  foreground: 14,
  /** The bush: over the foreground grass. */
  framing: 15,
  hud: 20,
} as const;

// The lanterns' lights: the halo centred on the glass, the pool's dense middle row a little below the lantern's foot.
const GLOW_W = CANDLE_KEEPER_METRICS.lanternGlow.w;
const GLOW_H = CANDLE_KEEPER_METRICS.lanternGlow.h;
const POOL_W = CANDLE_KEEPER_METRICS.lanternPool.w;
const POOL_H = CANDLE_KEEPER_METRICS.lanternPool.h;
/** The pool's dense middle row (see `buildLanternPool`): `h - 4`. */
const POOL_CORE_ROW = POOL_H - 4;
/** That middle row lies this far below the lantern's foot row, on the path band. */
const POOL_DROP = 2;
/** How far a lit lantern's light reaches beyond its sprite on either side (for culling). */
const LIGHT_REACH = Math.ceil(Math.max(GLOW_W, POOL_W) / 2);

// ---- the ghost, its candle and its light -----------------------------------------

/** The candle animations the scene draws, each with a Wick_Anchor per frame. */
const CANDLE_ANIMS: readonly HdGhostCandleAnim[] = ['carry', 'lift', 'shield'];
/** One `lift` pose in ms; the press shows frame 1 at once and frame 2 one pose later. */
const LIFT_POSE_MS = 1000 / HD_GHOST_ANIM_SPECS.lift.fps;
/** After the press the candle is up (`lift` frame 2) for one pose, then the `shield` loop starts. */
const SHIELD_FROM_MS = 2 * LIFT_POSE_MS;
/** The candle held high: the floating pose and the happy pose. */
const HIGH_ANIM: HdGhostCandleAnim = 'lift';
const HIGH_FRAME = 2;
/** The Happy_Loop: one turn, never longer than HAPPY_LOOP_MS. */
const LOOP_MS = HAPPY_LOOP_MS;
const LOOP_RADIUS = CANDLE_PATH_METRICS.happyLoopRadius;
/** The ember trail: one ember every EMBER_GAP_MS back along the float, freshest first. */
const EMBER_GAP_MS = 70;
const EMBER_COUNT = CANDLE_KEEPER_TILES.embers.length;
/** The Spark_Puff: SPARK_COUNT sparks fly out from the lantern glass, SPARK_REACH px at most. */
const SPARK_COUNT = 6;
const SPARK_REACH = 11;
const SPARK_SIZE = CANDLE_KEEPER_TILES.lanternSpark[0]!.rows.length;
const SPARK_FRAMES = CANDLE_KEEPER_TILES.lanternSpark.length;
const SPARK_HALF = Math.floor(SPARK_SIZE / 2);
const RING_SEGMENT_COUNT = 12;

/** The ghost's drawn look: a candle animation frame at a ghost point (bottom-centre of its frame, world px). */
interface GhostLook {
  readonly anim: HdGhostCandleAnim;
  readonly frame: number;
  readonly point: Point;
}

/** A Float on its way: from the drawn point when it began to the Stop of the lantern just lit. */
interface FloatTrack {
  readonly from: Point;
  readonly to: Point;
}

/** A Spark_Puff at a lantern's glass centre (world px), started at scene time `start`. */
interface SparkPuff {
  readonly x: number;
  readonly y: number;
  readonly start: number;
}

// The pixel meter: caps and cells from the console sprite kit.
const CAP_W = SPRITES.progressCapLeft.rows[0]?.length ?? 0;
const METER_INNER_W = PROGRESS_HUD.meter.w - 2 * CAP_W;
const METER_H = PROGRESS_HUD.meter.h;

// Band periods for screen-wrapped repeats (trees, pumpkin patches, the cottage), as in GHOST HOP.
const TREE_PERIOD = 136;
const PATCH_PERIOD = 136;
/** The pumpkin patches sit half way between two trees. */
const PATCH_OFFSET = 62;
const COTTAGE_PERIOD = 224;
const TREE_Y = 122;
const PATCH_Y = 166;
const COTTAGE_Y = 110;

// Drifting clouds: own slow horizontal drift (whole pixels), plus a little parallax.
const CLOUD_SPAN = 400;
/** Cloud drift in art px per ms: ~4 px/s, very slow; a position move, never a brightness change. */
const CLOUD_DRIFT = 0.004;
const CLOUD_PLACEMENTS: ReadonlyArray<{ readonly sprite: number; readonly worldX: number; readonly y: number }> = [
  { sprite: 0, worldX: 18, y: 30 },
  { sprite: 1, worldX: 150, y: 52 },
  { sprite: 2, worldX: 250, y: 24 },
  { sprite: 1, worldX: 336, y: 62 },
];

/** Fixed small stars (1 px) across the upper sky, as in GHOST HOP; they never scroll. */
const SMALL_STARS: ReadonlyArray<readonly [number, number]> = [
  [18, 20], [40, 12], [64, 30], [88, 18], [110, 40], [132, 14], [150, 54],
  [176, 24], [198, 46], [214, 16], [236, 60], [262, 28], [286, 48], [304, 22],
  [52, 70], [96, 86], [140, 96], [184, 78], [228, 100], [274, 84], [30, 108], [120, 122],
];
/** Fixed bright stars that twinkle (slow, 2-frame); they never scroll. */
const TWINKLE_STARS: ReadonlyArray<readonly [number, number]> = [
  [46, 34], [128, 58], [206, 36], [292, 72],
];

// ---- the ground ----------------------------------------------------------------

/** The lawn's far edge lies this far above the path line: GHOST HOP's lawn top (176) at the Start_Stop. */
const LAWN_DEPTH = 28;
/** The hill under the house: its height over the lawn and its half width. */
const HOUSE_HILL_H = 26;
const HOUSE_HILL_R = 100;
/** World rows of GHOST HOP's lawn and path tiles, so the textures line up with its ground. */
const FILL_ORIGIN_Y = 184;
const PATH_ORIGIN_Y = 199;
/** Width of one ground chunk texture. */
const CHUNK_W = 128;
/** The path's last columns before the door round off its end over this many px. */
const PATH_TAPER = 5;
/**
 * GHOST HOP's picket fence stands along the lawn's far edge: one picket and
 * its rail every `FENCE_UNIT` px, each unit on the edge under its picket, so
 * the fence steps up the slope; its lowest `FENCE_SUNK` rows stay hidden
 * behind the lawn, as in GHOST HOP (fence 166..188, lawn from 176).
 */
const FENCE_UNIT = 8;
const FENCE_POST_W = 5;
const FENCE_SUNK = 13;
/** The fence ends this far (in hill half widths) left of the hill's crest, before the hill swells. */
const FENCE_HILL_REACH = 0.8;

/** The path band at one world column: first and last row, inclusive. */
interface PathSpan {
  readonly top: number;
  readonly bottom: number;
}

/**
 * The ground of one run, per world column from x 0: the path line (the row
 * the lanterns, the Start_Stump and the house stand on), the lawn's far edge
 * and the path band. A pure function of the layout, so of the Lantern_Count.
 */
interface GroundProfile {
  readonly width: number;
  readonly line: readonly number[];
  readonly lawn: readonly number[];
  readonly path: ReadonlyArray<PathSpan | null>;
  /** The picket fence runs along the lawn's far edge up to (not including) this world x, ending on a picket. */
  readonly fenceEnd: number;
}

function smooth(t: number): number {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return u * u * (3 - 2 * u);
}

function buildGroundProfile(layout: CandlePathLayout): GroundProfile {
  const m = CANDLE_PATH_METRICS;
  const houseMetrics = CANDLE_KEEPER_METRICS.house;
  const width = Math.max(VIEW_W, layout.worldRight) + CHUNK_W;
  // The path line passes each lantern's foot at its Stop's ground line.
  const anchors: Array<readonly [number, number]> = [];
  for (let p = 0; p <= layout.count; p++) {
    const stop = p === 0 ? layout.startStop : layout.stops[p - 1]!;
    anchors.push([stop.x + m.lanternDx, layout.groundY[p] ?? m.startGroundY]);
  }
  const house = layout.house;
  const houseLine = house.y + house.h;
  const doorX = house.x + houseMetrics.door.x;
  const doorEnd = house.x + houseMetrics.door.x + houseMetrics.door.w;
  const hillX = house.x + house.w / 2;
  const [lastX, lastY] = anchors[anchors.length - 1]!;

  const lineRaw = (x: number): number => {
    const [firstX, firstY] = anchors[0]!;
    if (x <= firstX) return firstY;
    if (x >= doorX) return houseLine;
    if (x >= lastX) return lastY + (houseLine - lastY) * smooth((x - lastX) / (doorX - lastX));
    // Anchors are 72 px apart from the first one on.
    const i = Math.min(anchors.length - 2, Math.floor((x - firstX) / m.spacing));
    const [x0, y0] = anchors[i]!;
    const [x1, y1] = anchors[i + 1]!;
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  };
  const hill = (x: number): number => {
    const d = Math.abs(x - hillX) / HOUSE_HILL_R;
    return d >= 1 ? 0 : HOUSE_HILL_H * (0.5 + 0.5 * Math.cos(Math.PI * d));
  };

  const line: number[] = [];
  const lawn: number[] = [];
  const path: Array<PathSpan | null> = [];
  for (let x = 0; x < width; x++) {
    const raw = lineRaw(x);
    const y = Math.round(raw);
    line.push(y);
    lawn.push(Math.round(raw - LAWN_DEPTH - hill(x)));
    if (x > doorEnd) {
      path.push(null);
      continue;
    }
    // The band widens and narrows in two slow waves, so the path seems to wind toward and away from us.
    const away = Math.round(1 + Math.sin((2 * Math.PI * x) / 176 + 0.6));
    const near = Math.round(1 + Math.sin((2 * Math.PI * x) / 248 + 2.1));
    const top = y - 1 - away;
    let bottom = y + 6 + near;
    const toEnd = doorEnd - x;
    if (toEnd < PATH_TAPER) bottom = Math.min(bottom, y + 1 + toEnd);
    path.push({ top, bottom });
  }
  // The fence stops where the house's hill begins to swell, right after a picket.
  const fenceUnits = Math.floor((hillX - FENCE_HILL_REACH * HOUSE_HILL_R) / FENCE_UNIT);
  const fenceEnd = fenceUnits * FENCE_UNIT + FENCE_POST_W;
  return { width, line, lawn, path, fenceEnd };
}

function wrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/** The tile character at world (x, y) of a tile repeating from world row `originY`. */
function tileAt(sprite: Sprite, x: number, y: number, originY: number): string {
  const rows = sprite.rows;
  const row = rows[wrap(y - originY, rows.length)] ?? '';
  return row[wrap(x, row.length)] ?? '.';
}

/**
 * One ground chunk: world columns `x0 .. x0 + CHUNK_W - 1`, rows `top .. 239`.
 * Over the lawn's far edge, GHOST HOP's picket fence, stepping up the slope
 * picket by picket. The lawn's lit edge (the first two rows of GHOST HOP's ground tile)
 * follows the lawn's far edge; below it the lawn fill, and the cobbled path
 * band with a moonlit top lip and a shaded lower lip. Tiles are sampled in
 * world coordinates, so neighbouring chunks and stair steps meet with no seam.
 */
function groundChunk(profile: GroundProfile, x0: number, top: number, highContrast: boolean): Sprite {
  const cobbles = pathSprite(highContrast);
  const edge = NIGHT_WORLD.ground.rows;
  const fence = NIGHT_WORLD.fence.rows;
  const column = (x: number): number => Math.min(profile.width - 1, Math.max(0, x));
  const rows: string[] = [];
  for (let y = top; y < VIEW_H; y++) {
    let row = '';
    for (let x = x0; x < x0 + CHUNK_W; x++) {
      const i = column(x);
      const lawnTop = profile.lawn[i]!;
      const span = profile.path[i] ?? null;
      let ch: string;
      if (y < lawnTop) {
        ch = '.';
        if (x < profile.fenceEnd) {
          const post = column(x - wrap(x, FENCE_UNIT) + Math.floor(FENCE_POST_W / 2));
          const r = y - (profile.lawn[post]! + FENCE_SUNK - fence.length);
          if (r >= 0 && r < fence.length) ch = fence[r]![wrap(x, fence[r]!.length)]!;
        }
      } else if (span !== null && y >= span.top && y <= span.bottom) {
        if (y === span.top) ch = wrap(x, 2) === 0 ? 'y' : 'x';
        else if (y === span.bottom) ch = 't';
        else ch = tileAt(cobbles, x, y, PATH_ORIGIN_Y);
      } else if (y === lawnTop) ch = edge[0]![wrap(x, 16)]!;
      else if (y === lawnTop + 1) ch = edge[1]![wrap(x, 16)]!;
      else ch = tileAt(NIGHT_WORLD.groundFill, x, y, FILL_ORIGIN_Y);
      row += ch;
    }
    rows.push(row);
  }
  return { rows };
}

// ---- ground details: grass, mushrooms, tufts (world-placed, fraction 1) ---------

/** One world-placed sprite on the ground: its texture name and its top-left in world px. */
interface Placement {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  /** For swaying grass: the loop's time offset, so a wave travels with the wind. */
  readonly phase: number;
}

const GRASS_W = CANDLE_KEEPER_TILES.grassSway[0]!.rows[0]!.length;
const GRASS_H = CANDLE_KEEPER_TILES.grassSway[0]!.rows.length;
const TUFT_H = NIGHT_WORLD.grassTufts[0]!.rows.length;
const MUSHROOM_H = NIGHT_WORLD.mushrooms[0]!.rows.length;
/** The wind's wave through the grass: ms of loop offset per px, so the grass far left bends a little later. */
const GRASS_WAVE_MS_PER_PX = 4;
/** The near lawn's own row of grass stands this far below the path, once it fits above the foreground grass. */
const NEAR_ROW_DROP = 26;
const NEAR_ROW_MAX_BOTTOM = 224;

/**
 * Grass, tufts and mushrooms for one run, between the path's pieces: per Stop
 * a swaying clump on the lawn behind the path (between the Stop's lantern tag
 * and the next Stop's ghost), a tuft beside the ghost, a mushroom at the
 * path's lower edge and a swaying clump on the near lawn; more on the house's
 * hill. Each stands on the ground under it.
 */
function groundPlacements(layout: CandlePathLayout, profile: GroundProfile): { grass: Placement[]; details: Placement[] } {
  const m = CANDLE_PATH_METRICS;
  const at = (x: number): number => Math.min(profile.width - 1, Math.max(0, Math.round(x)));
  /** The highest path top (or the line) under a sprite spanning `x .. x + w - 1`. */
  const pathTop = (x: number, w: number): number => {
    let top = Infinity;
    for (let c = at(x); c <= at(x + w - 1); c++) top = Math.min(top, profile.path[c]?.top ?? profile.line[c]! - 1);
    return top;
  };
  const pathBottom = (x: number, w: number): number => {
    let bottom = -Infinity;
    for (let c = at(x); c <= at(x + w - 1); c++) bottom = Math.max(bottom, profile.path[c]?.bottom ?? profile.line[c]!);
    return bottom;
  };
  const lawnTop = (x: number, w: number): number => {
    let top = -Infinity;
    for (let c = at(x); c <= at(x + w - 1); c++) top = Math.max(top, profile.lawn[c]!);
    return top;
  };
  const grass: Placement[] = [];
  const details: Placement[] = [];
  const startX = layout.startStop.x;
  const grassPiece = (x: number, bottom: number): void => {
    grass.push({ name: 'grass', x, y: bottom - GRASS_H + 1, w: GRASS_W, phase: x * GRASS_WAVE_MS_PER_PX });
  };
  for (let p = -1; p < layout.count; p++) {
    const sx = startX + p * m.spacing;
    // Behind the path, from the lamp post to the next ghost: roots on the lawn just over the path.
    const bx = sx + m.lanternDx + 18;
    grassPiece(bx, pathTop(bx, GRASS_W) - 1);
    // On the near lawn under the ghost and the lantern, a little below the path.
    const fx = sx + 6;
    grassPiece(fx, pathBottom(fx, GRASS_W) + 10);
    // A small tuft on the lawn under the ghost, a mushroom at the path's lower edge.
    const tx = sx + 4;
    details.push({ name: p % 2 === 0 ? 'tuft0' : 'tuft1', x: tx, y: pathTop(tx, 7) - TUFT_H, w: 7, phase: 0 });
    const mx = sx + m.lanternDx + 32;
    if (p >= 0 && p % 2 === 1) {
      details.push({ name: 'mushroom0', x: mx, y: pathBottom(mx, 7) - MUSHROOM_H + 3, w: 7, phase: 0 });
    }
    // Where the path has climbed, the near lawn below it gets a row of its own: a clump and a tuft.
    const nx = sx + m.lanternDx + 4;
    const nearBottom = pathBottom(nx, GRASS_W) + NEAR_ROW_DROP;
    if (nearBottom <= NEAR_ROW_MAX_BOTTOM) {
      grassPiece(nx, nearBottom);
      details.push({ name: p % 2 === 0 ? 'tuft1' : 'tuft0', x: nx - 16, y: nearBottom - TUFT_H - 3, w: 7, phase: 0 });
    }
  }
  // The house's hill: clumps on its shoulders, clear of the door and the path's end.
  const house = layout.house;
  for (const dx of [-30, house.w - 6, house.w + 22]) {
    const x = house.x + dx;
    const ground = dx < 0 ? pathTop(x, GRASS_W) - 1 : lawnTop(x, GRASS_W) + 14;
    grassPiece(x, ground);
  }
  return { grass, details };
}

// ---- the wind leaves ---------------------------------------------------------------

/** One leaf in the wind: its kind, its rest place, its share of the wind and its bob. */
interface LeafSpec {
  readonly kind: number;
  readonly x: number;
  readonly y: number;
  readonly speed: number;
  readonly bob: number;
  readonly phase: number;
}
/** Leaves in the air band over the hills and the path, under the moon, the branch and the progress display. */
const LEAVES: readonly LeafSpec[] = [
  { kind: 0, x: 30, y: 96, speed: 1, bob: 3, phase: 0 },
  { kind: 3, x: 118, y: 128, speed: 0.85, bob: 2, phase: 1.3 },
  { kind: 2, x: 214, y: 84, speed: 1.15, bob: 3, phase: 2.6 },
  { kind: 1, x: 300, y: 146, speed: 0.75, bob: 2, phase: 4.1 },
  { kind: 3, x: 176, y: 112, speed: 1.05, bob: 3, phase: 3.3 },
  { kind: 0, x: 352, y: 136, speed: 0.9, bob: 2, phase: 5.2 },
];
/** A leaf leaves the view on the left and comes back from the right over this span. */
const LEAF_SPAN = VIEW_W + 48;
/** The wind, in art px per second: a steady breeze plus a gust every `GUST_S` seconds. */
const BREEZE = 7;
const GUST = 12;
const GUST_S = 6.5;

/** How far the wind has carried a leaf of share 1 after `seconds`: always forward, faster in each gust. */
function windTravel(seconds: number): number {
  const gust = seconds - (GUST_S / (2 * Math.PI)) * Math.sin((2 * Math.PI * seconds) / GUST_S);
  return BREEZE * seconds + GUST * gust;
}

// ---- the sky -------------------------------------------------------------------------

/** 4x4 ordered (Bayer) matrix, values 0..15, for the sky gradient. */
const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Game sprite characters of the night-sky ramp, zenith (dark) to horizon (light). */
const NIGHT_TONES = ['z', '1', '2', '3'] as const;

/**
 * The night sky of GHOST HOP as one 320 x SKY_H sprite: an ordered-dither
 * vertical gradient across the four night-ramp tones, darkest at the zenith.
 * Only night-ramp characters, so high contrast collapses it to black.
 */
function buildSky(): Sprite {
  const rows: string[] = [];
  for (let y = 0; y < SKY_H; y++) {
    const pos = (y / (SKY_H - 1)) * (NIGHT_TONES.length - 1);
    const lo = Math.min(NIGHT_TONES.length - 1, Math.floor(pos));
    const hi = Math.min(NIGHT_TONES.length - 1, lo + 1);
    const frac = pos - lo;
    let row = '';
    for (let x = 0; x < VIEW_W; x++) row += BAYER4[y & 3]![x & 3]! / 16 < frac ? NIGHT_TONES[hi]! : NIGHT_TONES[lo]!;
    rows.push(row);
  }
  return { rows };
}

/** A world-placed repeating item that scrolls at a parallax fraction (wrapped over its band). */
interface BandItem {
  readonly obj: Phaser.GameObjects.Image;
  readonly worldX: number;
}

type Skinned = Phaser.GameObjects.Components.Texture & Phaser.GameObjects.GameObject;

class CandleKeeperScene extends Phaser.Scene {
  private readonly getState: () => CandleKeeperState;
  private readonly getViewSettings: () => ViewSettings;

  /** Look-dependent objects with a fixed texture name, swapped between the night, `:day` and `:hc` textures. */
  private readonly skinned: Array<{ obj: Skinned; base: string }> = [];

  private halo?: Phaser.GameObjects.Image;
  private moon?: Phaser.GameObjects.Image;
  private farHills?: Phaser.GameObjects.TileSprite;
  private nearHills?: Phaser.GameObjects.TileSprite;
  private foreground?: Phaser.GameObjects.TileSprite;
  private branch?: Phaser.GameObjects.Image;
  private bush?: Phaser.GameObjects.Image;
  private twinkleStars: Phaser.GameObjects.Image[] = [];
  private smallStars: Phaser.GameObjects.Image[] = [];
  private clouds: Array<{ readonly obj: Phaser.GameObjects.Image; readonly worldX: number; readonly w: number }> = [];
  private cottages: BandItem[] = [];
  private trees: BandItem[] = [];
  private patches: BandItem[] = [];
  private leaves: Phaser.GameObjects.Image[] = [];

  // The run's world: the ground chunks and what stands on the ground.
  private layout: CandlePathLayout = candlePathLayout(1);
  private profile: GroundProfile = buildGroundProfile(this.layout);
  private grass: Placement[] = [];
  private details: Placement[] = [];
  private chunkPool: Phaser.GameObjects.Image[] = [];
  private grassPool: Phaser.GameObjects.Image[] = [];
  private detailPool: Phaser.GameObjects.Image[] = [];
  private stump?: Phaser.GameObjects.Image;
  private house?: Phaser.GameObjects.Image;
  private smoke?: Phaser.GameObjects.Image;
  private ghost?: Phaser.GameObjects.Image;
  private flame?: Phaser.GameObjects.Image;
  private ringImgs: Phaser.GameObjects.Image[] = [];
  private ringCore?: Phaser.GameObjects.Image;
  private emberImgs: Phaser.GameObjects.Image[] = [];
  private sparkImgs: Phaser.GameObjects.Image[] = [];

  // The ghost's motion.
  private float: FloatTrack | null = null;
  private sparks: SparkPuff[] = [];
  /** The ghost point last drawn (world px), where a new Float starts. */
  private drawnPoint: Point = { x: 0, y: 0 };
  /** Scene time the ghost came to rest (after a release, a float or a run start): the carry loop starts there. */
  private restSince = 0;
  private lastPose = '';
  /** Scene time the Finale started (the Happy_Loop runs from here), or null. */
  private finaleSince: number | null = null;
  private windowsLit = false;
  private prevState: CandleKeeperState | null = null;
  private jinglePlayed = false;
  /** The lit count the ghost's motion has taken in (a larger one starts a Float). */
  private ghostLit = 0;

  // The lanterns in view, their tags and their lights (pooled, re-used as the view scrolls).
  private lanternImgs: Phaser.GameObjects.Image[] = [];
  private tagImgs: Phaser.GameObjects.Image[] = [];
  private glowImgs: Phaser.GameObjects.Image[] = [];
  private poolImgs: Phaser.GameObjects.Image[] = [];

  // The progress display.
  private hudPlate?: Phaser.GameObjects.Graphics;
  private hudIcon?: Phaser.GameObjects.Image;
  private hudCount?: Phaser.GameObjects.Image;
  private meterFill?: Phaser.GameObjects.TileSprite;
  private hudFrameKey = '';

  private count = 0;
  private lastLit = 0;
  private runReveal: CandleKeeperState['reveal'] = 'none';
  private runLanguage: CandleKeeperState['language'] = 'en';
  private offset = 0;
  private scrollFrom = 0;
  private scrollTarget = 0;
  private scrollStart = 0;
  /** True when the current scroll was re-aimed mid-way: it eases out from where the view was. */
  private scrollEaseOut = false;
  /** The look drawn now: night, day or high contrast (`gameLook` of the view settings). */
  private look: GameLook = 'night';
  /** Every texture's sprite per look, so a look's textures are generated on its first use. */
  private readonly builders = new Map<string, (look: GameLook) => Sprite>();
  private ready = false;

  constructor(args: { getState: () => CandleKeeperState; soundVolume: number; getViewSettings: () => ViewSettings }) {
    super('candle-keeper-scene');
    this.getState = args.getState;
    this.getViewSettings = args.getViewSettings;
  }

  create(): void {
    const vs = this.getViewSettings();
    this.look = gameLook(vs);
    this.registerTextures();

    const sky = this.add.image(0, 0, this.tex('sky')).setOrigin(0, 0).setDepth(DEPTH.sky);
    this.track(sky, 'sky');
    for (const [x, y] of SMALL_STARS) {
      const star = this.add.image(x, y, this.tex('starSmall')).setOrigin(0, 0).setDepth(DEPTH.stars);
      this.track(star, 'starSmall');
      this.smallStars.push(star);
    }
    for (const [x, y] of TWINKLE_STARS) {
      this.twinkleStars.push(this.add.image(x, y, this.tex('twinkle0')).setOrigin(0.5, 0.5).setDepth(DEPTH.stars));
    }

    this.halo = this.add.image(0, 0, this.tex('moonHalo')).setOrigin(0, 0).setDepth(SKY_DEPTH.halo);
    this.track(this.halo, 'moonHalo');
    for (const place of CLOUD_PLACEMENTS) {
      const name = `cloud${place.sprite}`;
      const obj = this.add.image(0, place.y, this.tex(name)).setOrigin(0, 0).setDepth(SKY_DEPTH.clouds);
      this.track(obj, name);
      this.clouds.push({ obj, worldX: place.worldX, w: obj.width });
    }
    this.moon = this.add.image(0, 0, this.tex('moon')).setOrigin(0, 0).setDepth(SKY_DEPTH.moon);
    this.track(this.moon, 'moon');

    this.farHills = this.tile(0, 104, VIEW_W, 96, 'farHills', DEPTH.farHills);
    for (let i = 0; i < 2; i++) {
      const obj = this.add.image(0, COTTAGE_Y, this.tex('cottage')).setOrigin(0, 0).setDepth(DEPTH.cottage);
      this.track(obj, 'cottage');
      this.cottages.push({ obj, worldX: 60 + i * COTTAGE_PERIOD });
    }
    this.nearHills = this.tile(0, 136, VIEW_W, 64, 'nearHills', DEPTH.nearHills);
    const treeCount = Math.ceil(VIEW_W / TREE_PERIOD) + 2;
    for (let i = 0; i < treeCount; i++) {
      const name = i % 2 === 0 ? 'tree0' : 'tree1';
      const obj = this.add.image(0, TREE_Y, this.tex(name)).setOrigin(0, 0).setDepth(DEPTH.trees);
      this.track(obj, name);
      this.trees.push({ obj, worldX: i * TREE_PERIOD });
    }
    const patchCount = Math.ceil(VIEW_W / PATCH_PERIOD) + 2;
    for (let i = 0; i < patchCount; i++) {
      const obj = this.add.image(0, PATCH_Y, this.tex('pumpkinPatch')).setOrigin(0, 0).setDepth(DEPTH.patches);
      this.track(obj, 'pumpkinPatch');
      this.patches.push({ obj, worldX: PATCH_OFFSET + i * PATCH_PERIOD });
    }

    for (const leaf of LEAVES) {
      this.leaves.push(this.add.image(0, leaf.y, this.tex(`leaf${leaf.kind}:0`)).setOrigin(0, 0).setDepth(DEPTH.leaves));
    }

    this.stump = this.add.image(0, 0, this.tex('stump')).setOrigin(0, 0).setDepth(DEPTH.stump);
    this.track(this.stump, 'stump');
    this.smoke = this.add.image(0, 0, this.tex('smoke0')).setOrigin(0, 0).setDepth(DEPTH.smoke);
    this.house = this.add.image(0, 0, this.tex('houseUnlit')).setOrigin(0, 0).setDepth(DEPTH.house);
    this.track(this.house, 'houseUnlit');
    this.ghost = this.add.image(0, 0, this.tex('ghost:carry:0')).setOrigin(0, 0).setDepth(DEPTH.ghost);
    this.track(this.ghost, 'ghost:carry:0');
    this.flame = this.add.image(0, 0, this.tex('flame:1:0')).setOrigin(0, 0).setDepth(DEPTH.flame);
    for (let i = 0; i < RING_SEGMENT_COUNT; i++) {
      this.ringImgs.push(this.add.image(0, 0, this.tex('ringUnlit')).setOrigin(0, 0).setDepth(DEPTH.ring));
    }
    this.ringCore = this.add.image(0, 0, this.tex('ringCoreUnlit')).setOrigin(0, 0).setDepth(DEPTH.ring);
    for (let i = 0; i < EMBER_COUNT; i++) {
      this.emberImgs.push(this.add.image(0, 0, this.tex(`ember${i}`)).setOrigin(0, 0).setDepth(DEPTH.ember).setVisible(false));
    }

    this.foreground = this.tile(0, 229, VIEW_W, 7, 'foregroundGrass', DEPTH.foreground);
    const { branch, bush } = EDGE_FRAMING;
    this.branch = this.add.image(branch.x, branch.y, this.tex('branch')).setOrigin(0, 0).setDepth(DEPTH.branch);
    this.track(this.branch, 'branch');
    this.bush = this.add.image(bush.x, bush.y, this.tex('foregroundBush')).setOrigin(0, 0).setDepth(DEPTH.framing);
    this.track(this.bush, 'foregroundBush');
    this.buildHud();

    const state = this.getState();
    const now = this.game.loop.time;
    this.startRun(state, now);
    this.applyLook(this.look);
    this.ready = true;
    this.draw(state, now, vs);
  }

  override update(time: number): void {
    if (!this.ready) return;
    const state = this.getState();
    const vs = this.getViewSettings();
    // High contrast and the day/night theme may change while a run goes on: swap the look only.
    const look = gameLook(vs);
    if (look !== this.look) this.applyLook(look);
    // A new run (play again, or a new target, reveal or language): draw it at once from the Start_Stop.
    if (
      state.lanternCount !== this.count ||
      state.litCount < this.lastLit ||
      state.reveal !== this.runReveal ||
      state.language !== this.runLanguage
    ) {
      this.startRun(state, time);
    }
    this.lastLit = state.litCount;
    this.scroll(state, time, vs);
    this.draw(state, time, vs);

    // The chime and the jingle, in the same render that the logic asks for them.
    const prev = this.prevState;
    this.prevState = state;
    if (prev !== null && prev !== state) this.playCues(prev, state);
  }

  /**
   * Plays the sounds of one update through the shared beep player only (one
   * limiter; each sound is reported through `onSound`, so in sound mode the
   * console ignores the microphone for it plus 150 ms). `soundCues` never asks
   * for a sound while a press is open. The player plays nothing at volume 0.
   */
  private playCues(prev: CandleKeeperState, next: CandleKeeperState): void {
    const cues = soundCues(prev, next);
    const jingle = cues.jingle && !this.jinglePlayed;
    if (cues.chime === null && !jingle) return;
    const player = getSharedBeepPlayer();
    if (cues.chime !== null) playGamePhrase(player, 'chime', lanternChime(cues.chime));
    if (jingle) {
      this.jinglePlayed = true;
      playGamePhrase(player, 'jingle', CANDLE_KEEPER_JINGLE);
    }
  }

  /**
   * Lay out the path, the ground and its details for the run's Lantern_Count,
   * fix the run's reveal kind and language, and put the view on its target at
   * once (no scroll carried over).
   */
  private startRun(state: CandleKeeperState, time: number): void {
    this.lastLit = state.litCount;
    // The ghost rests at the lit count's Stop with every reached lantern lit; no float, spark or sound carried over.
    this.float = null;
    this.sparks = [];
    this.restSince = time;
    this.lastPose = '';
    this.finaleSince = null;
    this.windowsLit = false;
    this.prevState = state;
    this.jinglePlayed = state.finaleStarted;
    this.ghostLit = state.litCount;
    this.runReveal = state.reveal;
    this.runLanguage = state.language;
    if (state.lanternCount !== this.count) {
      this.layout = candlePathLayout(state.lanternCount);
      this.count = state.lanternCount;
      this.profile = buildGroundProfile(this.layout);
      const { grass, details } = groundPlacements(this.layout, this.profile);
      this.grass = grass;
      this.details = details;
      // The plate fits this run's widest count.
      this.hudFrameKey = '';
    }
    this.drawnPoint = this.stopPoint(state.litCount);
    this.offset = candleCameraOffset(this.layout, state.litCount);
    this.scrollFrom = this.offset;
    this.scrollTarget = this.offset;
    this.scrollStart = time - SCROLL_MS;
    this.scrollEaseOut = false;
  }

  /**
   * Move the View_Offset toward the lit count's camera target: eased in whole
   * pixels within SCROLL_MS (smoothstep from rest, an ease-out when re-aimed
   * mid-scroll), both monotone, so never past the target; one-frame jump
   * under reduced motion. Every value lies between two clamped targets, so the
   * view stays inside the World_Bounds.
   */
  private scroll(state: CandleKeeperState, time: number, vs: ViewSettings): void {
    const target = candleCameraOffset(this.layout, state.litCount);
    if (vs.reducedMotion) {
      this.offset = target;
      this.scrollFrom = target;
      this.scrollTarget = target;
      this.scrollStart = time - SCROLL_MS;
      this.scrollEaseOut = false;
      return;
    }
    if (target !== this.scrollTarget) {
      this.scrollEaseOut = this.offset !== this.scrollTarget;
      this.scrollFrom = this.offset;
      this.scrollTarget = target;
      this.scrollStart = time;
    }
    const t = clamp01((time - this.scrollStart) / SCROLL_MS);
    const eased = this.scrollEaseOut ? 1 - (1 - t) * (1 - t) * (1 - t) : t * t * (3 - 2 * t);
    this.offset = Math.round(this.scrollFrom + (this.scrollTarget - this.scrollFrom) * eased);
  }

  // ---- textures ----------------------------------------------------------------------

  private tex(name: string): string {
    return `${KEY}:${name}${lookKeySuffix(this.look)}`;
  }

  private track(obj: Skinned, base: string): void {
    this.skinned.push({ obj, base });
  }

  private tile(x: number, y: number, w: number, h: number, name: string, depth: number): Phaser.GameObjects.TileSprite {
    const ts = this.add.tileSprite(x, y, w, h, this.tex(name)).setOrigin(0, 0).setDepth(depth);
    this.track(ts, name);
    return ts;
  }

  /**
   * Register texture `name` with its sprite per look, and generate it for the
   * look drawn now; another look's texture is generated when that look is
   * first drawn (`applyLook`).
   */
  private regLooks(name: string, build: (look: GameLook) => Sprite): void {
    if (!this.builders.has(name)) this.builders.set(name, build);
    this.generate(name, this.look);
  }

  private generate(name: string, look: GameLook): void {
    const key = `${KEY}:${name}${lookKeySuffix(look)}`;
    const build = this.builders.get(name);
    if (build === undefined || this.textures.exists(key)) return;
    const { data, palette } = lookTextureData(build(look), look);
    this.textures.generate(key, { data, palette: palette as unknown as Phaser.Types.Create.Palette, pixelWidth: 1 });
  }

  private registerTextures(): void {
    const reg = (name: string, sprite: Sprite): void => this.regLooks(name, () => sprite);
    // A sprite with its own day version (the night one in high contrast, which collapses it).
    const regDay = (name: string, night: Sprite, day: Sprite): void =>
      this.regLooks(name, (look) => (look === 'day' ? day : night));
    const hc = (look: GameLook): boolean => look === 'highContrast';
    const sky = buildSky();
    reg('sky', sky);
    reg('starSmall', NIGHT_WORLD.starSmall);
    reg('twinkle0', NIGHT_WORLD.starTwinkle[0]!);
    reg('twinkle1', NIGHT_WORLD.starTwinkle[1]!);
    this.regLooks('moon', (look) => (look === 'day' ? DAY_WORLD.sun : moonSprite(hc(look))));
    regDay('moonHalo', NIGHT_WORLD.moonHalo, DAY_WORLD.sunRays);
    NIGHT_WORLD.clouds.forEach((sprite, i) => regDay(`cloud${i}`, sprite, DAY_WORLD.clouds[i]!));
    regDay('farHills', NIGHT_WORLD.farHills, DAY_WORLD.farHills);
    regDay('cottage', NIGHT_WORLD.cottage, DAY_WORLD.cottage);
    reg('nearHills', NIGHT_WORLD.nearHills);
    regDay('tree0', NIGHT_WORLD.trees[0]!, DAY_WORLD.trees[0]!);
    regDay('tree1', NIGHT_WORLD.trees[1]!, DAY_WORLD.trees[1]!);
    reg('pumpkinPatch', NIGHT_WORLD.pumpkinPatch);
    reg('branch', NIGHT_WORLD.branch);
    reg('foregroundBush', NIGHT_WORLD.foregroundBush);
    reg('foregroundGrass', NIGHT_WORLD.foregroundGrass);
    reg('tuft0', NIGHT_WORLD.grassTufts[0]!);
    reg('tuft1', NIGHT_WORLD.grassTufts[1]!);
    reg('mushroom0', NIGHT_WORLD.mushrooms[0]!);
    this.regLooks('stump', (look) => stumpSprite(hc(look)));
    this.regLooks('houseUnlit', (look) => houseSprite(false, themeOf(look)));
    CANDLE_KEEPER_TILES.chimneySmoke.forEach((sprite, i) => reg(`smoke${i}`, sprite));
    CANDLE_KEEPER_TILES.grassSway.forEach((sprite, i) => reg(`grass${i}`, sprite));
    CANDLE_KEEPER_TILES.windLeaves.forEach((frames, kind) => frames.forEach((sprite, i) => reg(`leaf${kind}:${i}`, sprite)));
    for (const anim of CANDLE_ANIMS) {
      HD_GHOST[anim].forEach((sprite, i) => this.regLooks(`ghost:${anim}:${i}`, (look) => hdGhostSprite(sprite, hc(look))));
    }
    CANDLE_KEEPER_TILES.candleFlames.forEach((frames, size) =>
      frames.forEach((sprite, i) => reg(`flame:${size + 1}:${i}`, sprite)),
    );
    reg('ringLit', CANDLE_KEEPER_TILES.ringSegmentLit);
    this.regLooks('ringUnlit', (look) =>
      hc(look) ? CANDLE_KEEPER_TILES.ringSegmentUnlitHc : CANDLE_KEEPER_TILES.ringSegmentUnlit,
    );
    reg('ringCoreLit', CANDLE_KEEPER_TILES.ringCoreLit);
    this.regLooks('ringCoreUnlit', (look) => (hc(look) ? CANDLE_KEEPER_TILES.ringCoreUnlitHc : CANDLE_KEEPER_TILES.ringCoreUnlit));
    CANDLE_KEEPER_TILES.lanternSpark.forEach((sprite, i) => reg(`spark${i}`, sprite));
    CANDLE_KEEPER_TILES.embers.forEach((sprite, i) => reg(`ember${i}`, sprite));
    reg('houseLit', CANDLE_KEEPER_TILES.houseLit);
    this.regLooks('lanternUnlit', (look) => lanternSprite(false, hc(look), themeOf(look)));
    this.regLooks('lanternLit', (look) => lanternSprite(true, hc(look), themeOf(look)));
    reg('lanternGlow', CANDLE_KEEPER_TILES.lanternGlow);
    reg('lanternPool', CANDLE_KEEPER_TILES.lanternPool);
    reg('lanternIcon', CANDLE_KEEPER_TILES.lanternIcon);
    reg('meterCapLeft', SPRITES.progressCapLeft);
    reg('meterCapRight', SPRITES.progressCapRight);
    reg('meterEmpty', SPRITES.progressCellEmpty);
    reg('meterFull', SPRITES.progressCellFull);
  }

  /** The bare tag of an unlit lantern, as wide as the tag it becomes with Reveal `text`, generated on first use. */
  private bareTagTex(text: string): string {
    const w = lanternTagWidth(text);
    const name = `tag:${w}`;
    this.regLooks(name, (look) => lanternTagSprite(text, false, look === 'highContrast'));
    return this.tex(name);
  }

  /** The tag of a lit lantern with Reveal `text` ('' for none) in the current mode, generated on first use. */
  private litTagTex(text: string): string {
    const name = `tagLit:${text}`;
    this.regLooks(name, (look) => lanternTagSprite(text, true, look === 'highContrast'));
    return this.tex(name);
  }

  /** The "lit / total" count `text` (cream; white in high contrast), generated on first use. */
  private countTex(text: string): string {
    const name = `count:${text}`;
    this.regLooks(name, () => tightTextSprite(text, 'c', 2));
    return this.tex(name);
  }

  /** The texture of ground chunk `index` of this run in the current mode, generated when first needed. */
  private chunkTex(index: number): string {
    const name = `ground:${this.count}:${index}`;
    const x0 = index * CHUNK_W;
    let top = VIEW_H - 1;
    for (let x = x0; x < x0 + CHUNK_W; x++) top = Math.min(top, this.profile.lawn[Math.min(this.profile.width - 1, x)]!);
    // Room for the fence over the lawn's edge.
    top -= NIGHT_WORLD.fence.rows.length - FENCE_SUNK;
    const profile = this.profile;
    this.regLooks(name, (look) => groundChunk(profile, x0, top, look === 'highContrast'));
    return this.tex(name);
  }

  /**
   * Draw in `look` from now on: generate its textures the first time, swap
   * every look-dependent object; atmosphere and framing drop out in high
   * contrast, the stars by day. Nothing of the run changes.
   */
  private applyLook(look: GameLook): void {
    this.look = look;
    for (const name of this.builders.keys()) this.generate(name, look);
    const highContrast = look === 'highContrast';
    this.cameras.main.setBackgroundColor(lookToInt('nightDeep', look));
    for (const { obj, base } of this.skinned) obj.setTexture(this.tex(base));
    for (const star of [...this.smallStars, ...this.twinkleStars]) star.setVisible(look !== 'day');
    this.halo?.setVisible(!highContrast);
    for (const cloud of this.clouds) cloud.obj.setVisible(!highContrast);
    this.farHills?.setVisible(!highContrast);
    this.nearHills?.setVisible(!highContrast);
    for (const item of [...this.cottages, ...this.trees, ...this.patches]) item.obj.setVisible(!highContrast);
    this.branch?.setVisible(!highContrast);
    this.bush?.setVisible(!highContrast);
    this.foreground?.setVisible(!highContrast);
    this.hudFrameKey = '';
  }

  // ---- the progress display ------------------------------------------------------------

  /** The plate, the lantern icon, the count and the pixel meter, screen-fixed where GHOST HOP has them. */
  private buildHud(): void {
    const { icon, count, meter } = PROGRESS_HUD;
    this.hudPlate = this.add.graphics().setDepth(DEPTH.hud);
    this.hudIcon = this.add.image(icon.x, icon.y, this.tex('lanternIcon')).setOrigin(0, 0).setDepth(DEPTH.hud + 1);
    this.track(this.hudIcon, 'lanternIcon');
    this.hudCount = this.add.image(count.x, count.y, this.countTex(progressCountText(0, 1))).setOrigin(0, 0);
    this.hudCount.setDepth(DEPTH.hud + 1);
    const capLeft = this.add.image(meter.x, meter.y, this.tex('meterCapLeft')).setOrigin(0, 0).setDepth(DEPTH.hud + 1);
    this.track(capLeft, 'meterCapLeft');
    const trough = this.add
      .tileSprite(meter.x + CAP_W, meter.y, METER_INNER_W, METER_H, this.tex('meterEmpty'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud + 1);
    this.track(trough, 'meterEmpty');
    this.meterFill = this.add
      .tileSprite(meter.x + CAP_W, meter.y, METER_INNER_W, METER_H, this.tex('meterFull'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud + 2);
    this.track(this.meterFill, 'meterFull');
    const capRight = this.add
      .image(meter.x + CAP_W + METER_INNER_W, meter.y, this.tex('meterCapRight'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud + 1);
    this.track(capRight, 'meterCapRight');
  }

  /**
   * The plate behind the progress display, as in GHOST HOP: an `ink` line, a
   * 1-px `indigo` bevel lit on the top-left and an `indigoDeep` fill (cream
   * on indigoDeep is a TEXT_PAIRS pair), as wide as this run's widest count.
   * High contrast: a white frame on black, and a white frame round the meter.
   */
  private drawHudPlate(highContrast: boolean): void {
    const plate = this.hudPlate;
    if (plate === undefined) return;
    const { bounds, icon, count, meter } = PROGRESS_HUD;
    const pad = icon.x - bounds.x - HUD_FRAME;
    const widest = this.textures.get(this.countTex(progressCountText(this.count, this.count))).getSourceImage().width;
    const right = Math.max(count.x + widest, meter.x + meter.w) + pad + HUD_FRAME;
    const w = right - bounds.x;
    const key = `${highContrast}:${w}`;
    if (key === this.hudFrameKey) return;
    this.hudFrameKey = key;
    const c = (token: GameToken): number => gameToInt(token, highContrast);
    const { x, y, h } = bounds;
    plate.clear();
    plate.fillStyle(c('ink'));
    plate.fillRect(x, y, w, h);
    if (highContrast) {
      plate.fillStyle(c('cream'));
      plate.fillRect(x, y, w, h);
      plate.fillStyle(c('ink'));
      plate.fillRect(x + 1, y + 1, w - 2, h - 2);
      plate.fillStyle(c('cream'));
      plate.fillRect(meter.x - 1, meter.y - 1, meter.w + 2, meter.h + 2);
      plate.fillStyle(c('ink'));
      plate.fillRect(meter.x, meter.y, meter.w, meter.h);
      return;
    }
    plate.fillStyle(c('indigo'));
    plate.fillRect(x + 1, y + 1, w - 2, h - 2);
    plate.fillStyle(c('indigoDeep'));
    plate.fillRect(x + 2, y + 2, w - 3, h - 3);
  }

  /** "lit / total" and the meter's mint fill: both only grow during a run. */
  private drawHud(lit: number, vs: ViewSettings): void {
    this.drawHudPlate(vs.highContrast);
    if (this.hudCount) setTex(this.hudCount, this.countTex(progressCountText(lit, this.count)));
    const fill = Math.floor((lit / this.count) * METER_INNER_W);
    if (this.meterFill) {
      this.meterFill.setVisible(fill > 0);
      if (fill > 0 && this.meterFill.width !== fill) this.meterFill.setSize(fill, METER_H);
    }
  }

  // ---- per-frame draw ----------------------------------------------------------------

  private draw(state: CandleKeeperState, time: number, vs: ViewSettings): void {
    const rm = vs.reducedMotion;
    const px = (fraction: number): number => Math.round(this.offset * fraction);

    const twinkleKey = this.tex(frameAt(STAR_TWINKLE_ANIM, time, rm) >= 1 ? 'twinkle1' : 'twinkle0');
    for (const star of this.twinkleStars) setTex(star, twinkleKey);

    const moon = moonRect(this.layout, this.offset);
    const halo = moonHaloRect(this.layout, this.offset);
    this.moon?.setPosition(moon.x, moon.y);
    this.halo?.setPosition(halo.x, halo.y);

    const cloudScroll = px(FRACTION.clouds) + (rm ? 0 : Math.round(time * CLOUD_DRIFT));
    for (const cloud of this.clouds) {
      const base = wrap(cloud.worldX - cloudScroll, CLOUD_SPAN);
      const x = base < VIEW_W ? base : base - CLOUD_SPAN;
      const visible = !vs.highContrast && x > -cloud.w && x < VIEW_W;
      cloud.obj.setVisible(visible);
      if (visible) cloud.obj.setX(x);
    }

    if (this.farHills) this.farHills.tilePositionX = px(FRACTION.farHills);
    if (this.nearHills) this.nearHills.tilePositionX = px(FRACTION.nearHills);
    if (this.foreground) this.foreground.tilePositionX = px(FRACTION.foreground);
    placeBand(this.cottages, px(FRACTION.farHills), COTTAGE_PERIOD, !vs.highContrast);
    placeBand(this.trees, px(FRACTION.mid), TREE_PERIOD, !vs.highContrast);
    placeBand(this.patches, px(FRACTION.mid), PATCH_PERIOD, !vs.highContrast);

    const scroll = px(FRACTION.ground);
    this.drawGround(scroll);
    this.drawGrass(time, rm, scroll);
    this.drawLeaves(time, vs, px(FRACTION.leaves));
    const lit = Math.min(this.count, Math.max(0, Math.floor(state.litCount)));
    this.drawGhost(state, time, vs, scroll);
    this.drawHouse(time, vs, scroll, state);
    this.drawLanterns(state, lit, vs, scroll);
    this.drawSparks(time, vs, scroll);
    this.drawHud(lit, vs);
  }

  /**
   * The lanterns in view on their posts, with their tags, at the ground's
   * offset. Lantern k is lit while k <= `lit`: the lit lantern, its steady
   * halo and pool (none in high contrast) and its warmed tag with the Reveal
   * of the run's kind and language for k ('' when the run shows none).
   */
  private drawLanterns(state: CandleKeeperState, lit: number, vs: ViewSettings, scroll: number): void {
    const glows = !vs.highContrast;
    let used = 0;
    let lights = 0;
    for (let i = 1; i <= this.count; i++) {
      const body = this.layout.lanterns[i - 1]!;
      const x = body.x - scroll;
      if (x + body.w + LIGHT_REACH <= 0 || x - LIGHT_REACH >= VIEW_W) continue;
      const isLit = i <= lit;
      const lantern = this.pooled(this.lanternImgs, used, DEPTH.lantern);
      setTex(lantern, this.tex(isLit ? 'lanternLit' : 'lanternUnlit'));
      lantern.setPosition(x, body.y).setVisible(true);
      // The tag: as wide as its reveal needs, bare until the lantern is lit; none when the run reveals nothing.
      const text = revealAt(state.reveal, state.language, i);
      const tagRect = lanternTagRect(this.layout, i, text);
      const tag = this.pooled(this.tagImgs, used, DEPTH.tag);
      if (state.reveal === 'none' || tagRect === null) {
        tag.setVisible(false);
      } else {
        setTex(tag, isLit ? this.litTagTex(text) : this.bareTagTex(text));
        tag.setPosition(tagRect.x - scroll, tagRect.y).setVisible(true);
      }
      used++;
      if (!isLit || !glows) continue;
      const glass = this.layout.lanternGlass[i - 1]!;
      const glow = this.pooled(this.glowImgs, lights, DEPTH.lanternGlow);
      setTex(glow, this.tex('lanternGlow'));
      glow
        .setPosition(
          glass.x + Math.floor(glass.w / 2) - Math.floor(GLOW_W / 2) - scroll,
          glass.y + Math.floor(glass.h / 2) - Math.floor(GLOW_H / 2),
        )
        .setVisible(true);
      const pool = this.pooled(this.poolImgs, lights, DEPTH.lanternPool);
      setTex(pool, this.tex('lanternPool'));
      const footRow = body.y + body.h - 1;
      pool
        .setPosition(body.x + CANDLE_KEEPER_METRICS.lantern.postX - Math.floor(POOL_W / 2) - scroll, footRow + POOL_DROP - POOL_CORE_ROW)
        .setVisible(true);
      lights++;
    }
    for (let k = used; k < this.lanternImgs.length; k++) this.lanternImgs[k]!.setVisible(false);
    for (let k = used; k < this.tagImgs.length; k++) this.tagImgs[k]!.setVisible(false);
    for (let k = lights; k < this.glowImgs.length; k++) this.glowImgs[k]!.setVisible(false);
    for (let k = lights; k < this.poolImgs.length; k++) this.poolImgs[k]!.setVisible(false);
  }

  /** The ground chunks in view, at the ground's offset. */
  private drawGround(scroll: number): void {
    const first = Math.floor(scroll / CHUNK_W);
    const last = Math.floor((scroll + VIEW_W - 1) / CHUNK_W);
    let used = 0;
    for (let i = first; i <= last; i++) {
      const img = this.pooled(this.chunkPool, used++, DEPTH.ground);
      const key = this.chunkTex(i);
      setTex(img, key);
      img.setPosition(i * CHUNK_W - scroll, VIEW_H - img.height).setVisible(true);
    }
    for (; used < this.chunkPool.length; used++) this.chunkPool[used]!.setVisible(false);
  }

  /**
   * The grass clumps, tufts and mushrooms in view. The clumps sway with the
   * wind (`GRASS_SWAY_ANIM`), in a wave that runs right to left; at rest under
   * reduced motion.
   */
  private drawGrass(time: number, rm: boolean, scroll: number): void {
    let used = 0;
    for (const item of this.grass) {
      if (item.x + item.w <= scroll || item.x >= scroll + VIEW_W) continue;
      const img = this.pooled(this.grassPool, used++, DEPTH.grass);
      setTex(img, this.tex(`grass${frameAt(GRASS_SWAY_ANIM, time + item.phase, rm)}`));
      img.setPosition(item.x - scroll, item.y).setVisible(true);
    }
    for (; used < this.grassPool.length; used++) this.grassPool[used]!.setVisible(false);
    used = 0;
    for (const item of this.details) {
      if (item.x + item.w <= scroll || item.x >= scroll + VIEW_W) continue;
      const img = this.pooled(this.detailPool, used++, DEPTH.details);
      setTex(img, this.tex(item.name));
      img.setPosition(item.x - scroll, item.y).setVisible(true);
    }
    for (; used < this.detailPool.length; used++) this.detailPool[used]!.setVisible(false);
  }

  /**
   * The leaves ride the wind right to left in slow gusts, a little bob up and
   * down, each tumbling between its two flutter frames (`WIND_LEAF_ANIM`).
   * None under reduced motion or in high contrast.
   */
  private drawLeaves(time: number, vs: ViewSettings, scroll: number): void {
    const show = !vs.reducedMotion && !vs.highContrast;
    const seconds = time / 1000;
    const travel = windTravel(seconds);
    LEAVES.forEach((leaf, i) => {
      const img = this.leaves[i];
      if (img === undefined) return;
      img.setVisible(show);
      if (!show) return;
      const x = wrap(Math.round(leaf.x - leaf.speed * travel - scroll), LEAF_SPAN) - 24;
      const y = leaf.y + Math.round(leaf.bob * Math.sin(seconds * 1.3 + leaf.phase));
      const frame = frameAt(WIND_LEAF_ANIM, time + leaf.phase * 1000, false);
      setTex(img, this.tex(`leaf${leaf.kind}:${frame}`));
      img.setPosition(x, y);
    });
  }

  /**
   * The Start_Stump, the old house and its chimney smoke. The windows light once
   * when the Finale starts (or when the run is made ready before it) and stay
   * lit until the run ends.
   */
  private drawHouse(time: number, vs: ViewSettings, scroll: number, state: CandleKeeperState): void {
    if (state.finaleStarted || state.readyForSummary) this.windowsLit = true;
    const start = this.layout.startStop;
    const stump = stumpSprite(false);
    const stumpW = stump.rows[0]!.length;
    this.stump?.setPosition(start.x - Math.floor(stumpW / 2) - scroll, (this.layout.groundY[0] ?? 0) - stump.rows.length);

    const house = this.layout.house;
    const hx = house.x - scroll;
    const onScreen = hx + house.w > 0 && hx < VIEW_W;
    if (this.house) setTex(this.house, this.tex(this.windowsLit ? 'houseLit' : 'houseUnlit'));
    this.house?.setPosition(hx, house.y).setVisible(onScreen);
    const smoke = this.smoke;
    if (smoke) {
      const { smoke: s, house: hm } = CANDLE_KEEPER_METRICS;
      const visible = onScreen && !vs.highContrast;
      smoke.setVisible(visible);
      if (visible) {
        setTex(smoke, this.tex(`smoke${frameAt(CHIMNEY_SMOKE_ANIM, time, vs.reducedMotion)}`));
        // The wisp's lowest puff rises from just behind the chimney pot's rim.
        smoke.setPosition(hx + hm.chimneyTop.x - s.base.x, house.y + hm.chimneyTop.y - s.base.y + 1);
      }
    }
  }

  /** The ghost's rest point (bottom-centre of its frame, world px) at Stop `stop`, clamped to the path. */
  private stopPoint(stop: number): Point {
    const p = Math.min(this.layout.count, Math.max(0, Math.floor(stop)));
    return p === 0 ? this.layout.startStop : (this.layout.stops[p - 1] ?? this.layout.startStop);
  }

  /**
   * Takes in a larger lit count: the lantern a hold lights shines at once, in
   * the same render as the hold (the child sees at once that the sound was
   * long enough), with one Spark_Puff on its glass, and the ghost floats over
   * to it from where it is drawn (a hold in mid-float re-aims from there;
   * several holds in one update light every lantern and float to the last).
   * The Float ends when the logic's float clock reaches FLOAT_MS. Under
   * reduced motion there is no Float and no spark: the ghost is at the new
   * Stop in the same render.
   */
  private stepFloat(state: CandleKeeperState, time: number, rm: boolean): void {
    const lit = Math.min(this.count, Math.max(0, Math.floor(state.litCount)));
    if (lit > this.ghostLit) {
      this.ghostLit = lit;
      if (rm) {
        this.float = null;
        this.restSince = time;
        return;
      }
      const glass = this.layout.lanternGlass[lit - 1];
      if (glass !== undefined) {
        this.sparks.push({ x: glass.x + Math.floor(glass.w / 2), y: glass.y + Math.floor(glass.h / 2), start: time });
      }
      this.float = { from: this.drawnPoint, to: this.stopPoint(lit) };
    }
    if (this.float !== null && (rm || state.floatClockMs >= FLOAT_MS)) {
      this.float = null;
      this.restSince = time;
    }
  }

  /**
   * The ghost's look this frame. Finale: one Happy_Loop over the last Stop
   * with the candle held high, then the rest by the house (reduced motion: one
   * static happy pose). Float: along `floatPath`, candle held up. A press that
   * opens a hold: `lift` from frame 1 at once, then the `shield` loop
   * (reduced motion: the static shield). Otherwise the candle held low:
   * `carry`, from its rest frame when the ghost came to rest.
   */
  private ghostLook(state: CandleKeeperState, time: number, rm: boolean): GhostLook {
    const lit = Math.min(this.count, Math.max(0, Math.floor(state.litCount)));
    const rest = this.stopPoint(lit);
    if (state.finaleStarted) {
      this.finaleSince ??= time;
      if (rm) return { anim: HIGH_ANIM, frame: HIGH_FRAME, point: rest };
      const loopT = time - this.finaleSince;
      if (loopT < LOOP_MS) return { anim: HIGH_ANIM, frame: HIGH_FRAME, point: this.loopPoint(rest, loopT) };
      return this.restLook(rest, time, this.finaleSince + LOOP_MS, rm);
    }
    if (this.float !== null) {
      return { anim: HIGH_ANIM, frame: HIGH_FRAME, point: floatPath(state.floatClockMs, this.float.from, this.float.to) };
    }
    if (candlePose(state) === 'lifted' && state.openPress !== null) {
      const held = state.openPress.holdClockMs;
      if (rm) return { anim: 'shield', frame: 0, point: rest };
      if (held < SHIELD_FROM_MS) {
        return { anim: 'lift', frame: Math.min(2, 1 + Math.floor(held / LIFT_POSE_MS)), point: rest };
      }
      return { anim: 'shield', frame: frameAt(HD_GHOST_ANIM_SPECS.shield, held - SHIELD_FROM_MS, false), point: rest };
    }
    return this.restLook(rest, time, this.restSince, rm);
  }

  /** The candle held low at `point`: the `carry` rest frame, then its slow loop from `since`. */
  private restLook(point: Point, time: number, since: number, rm: boolean): GhostLook {
    return { anim: 'carry', frame: frameAt(HD_GHOST_ANIM_SPECS.carry, time - since, rm), point };
  }

  /**
   * One Happy_Loop over the last Stop: up and forward, over the top and back
   * down to the rest, eased at both ends; it loops backwards when a forward
   * loop would leave the TV. Whole pixels.
   */
  private loopPoint(rest: Point, loopT: number): Point {
    const frameHalf = Math.floor(candleGhostFrame(rest).w / 2);
    const screenX = rest.x - this.offset;
    const dir = screenX + LOOP_RADIUS + frameHalf + 4 <= VIEW_W ? 1 : -1;
    const u = clamp01(loopT / LOOP_MS);
    const angle = u * u * (3 - 2 * u) * Math.PI * 2;
    return {
      x: Math.round(rest.x + dir * LOOP_RADIUS * Math.sin(angle)),
      y: Math.round(rest.y - LOOP_RADIUS * (1 - Math.cos(angle))),
    };
  }

  /**
   * The ghost with its candle, the Candle_Flame on the drawn frame's
   * Wick_Anchor, the Glow_Ring over its head, and the ember trail of a Float.
   */
  private drawGhost(state: CandleKeeperState, time: number, vs: ViewSettings, scroll: number): void {
    const rm = vs.reducedMotion;
    this.stepFloat(state, time, rm);
    const pose = candlePose(state);
    if (pose !== this.lastPose) {
      // The carry loop starts from its rest frame each time the ghost lowers the candle.
      if (pose === 'resting') this.restSince = time;
      this.lastPose = pose;
    }
    const look = this.ghostLook(state, time, rm);
    this.drawnPoint = look.point;
    const frame = candleGhostFrame(look.point);
    const x = frame.x - scroll;
    if (this.ghost) {
      setTex(this.ghost, this.tex(`ghost:${look.anim}:${look.frame}`));
      this.ghost.setPosition(x, frame.y);
    }

    // The flame: its bottom-centre pixel on the wick, at the state's Flame_Size; it sways in shape only.
    const wick = WICK_ANCHOR[look.anim][look.frame] ?? WICK_ANCHOR.carry[0]!;
    const size = flameSize(state);
    const frames = CANDLE_KEEPER_TILES.candleFlames[size - 1] ?? CANDLE_KEEPER_TILES.candleFlames[0]!;
    const sway = frameAt(CANDLE_FLAME_ANIMS[size - 1] ?? CANDLE_FLAME_ANIMS[0]!, time, rm);
    const flameSprite = frames[sway] ?? frames[0]!;
    const fw = flameSprite.rows[0]?.length ?? 0;
    const fh = flameSprite.rows.length;
    if (this.flame) {
      setTex(this.flame, this.tex(`flame:${size}:${sway}`));
      this.flame.setPosition(x + wick.x - Math.floor(fw / 2), frame.y + wick.y - (fh - 1));
    }

    // The Glow_Ring over the ghost's head: floor(fill * 12) lit segments, clockwise from the top;
    // it rides with the ghost's frame, so it stays steady while the ghost bobs; gone once the run is complete.
    const showRing = !state.finaleStarted && !state.readyForSummary;
    const litSegments = ringSegmentsLit(ringFill(state));
    const centre = { x: x + RING_CENTRE_IN_FRAME.x, y: frame.y + RING_CENTRE_IN_FRAME.y };
    ringSegmentPositions(centre).forEach((p, i) => {
      const img = this.ringImgs[i];
      if (img === undefined) return;
      img.setVisible(showRing);
      if (!showRing) return;
      setTex(img, this.tex(i < litSegments ? 'ringLit' : 'ringUnlit'));
      img.setPosition(p.x, p.y);
    });
    // The little flame in the ring's middle: lit while the ring holds any light, so the ring reads as the candle's.
    const core = this.ringCore;
    if (core) {
      core.setVisible(showRing);
      if (showRing) {
        const { w, h } = CANDLE_KEEPER_METRICS.ringCore;
        setTex(core, this.tex(litSegments > 0 ? 'ringCoreLit' : 'ringCoreUnlit'));
        core.setPosition(Math.round(centre.x) - Math.floor(w / 2), Math.round(centre.y) - Math.floor(h / 2));
      }
    }

    // The ember trail: where the wick was a moment ago, fresh to cool. None under reduced motion.
    const float = this.float;
    this.emberImgs.forEach((img, k) => {
      const back = state.floatClockMs - (k + 1) * EMBER_GAP_MS;
      const show = float !== null && !rm && back > 0;
      img.setVisible(show);
      if (!show) return;
      const p = candleGhostFrame(floatPath(back, float.from, float.to));
      const ember = CANDLE_KEEPER_TILES.embers[k]!;
      const ew = ember.rows[0]?.length ?? 1;
      setTex(img, this.tex(`ember${k}`));
      img.setPosition(p.x - scroll + wick.x - Math.floor(ew / 2), p.y + wick.y - 2);
    });
  }

  /**
   * The Spark_Puffs: SPARK_COUNT warm sparks fly out from the lit lantern's
   * glass in whole pixels, easing out, each through the three spark frames
   * once, and are gone within SPARK_PUFF_MS. None under reduced motion.
   */
  private drawSparks(time: number, vs: ViewSettings, scroll: number): void {
    this.sparks = vs.reducedMotion ? [] : this.sparks.filter((puff) => time - puff.start < SPARK_PUFF_MS);
    let used = 0;
    for (const puff of this.sparks) {
      const age = Math.max(0, time - puff.start);
      const u = clamp01(age / SPARK_PUFF_MS);
      const out = 1 - (1 - u) * (1 - u);
      const frame = Math.min(SPARK_FRAMES - 1, Math.floor(u * SPARK_FRAMES));
      for (let k = 0; k < SPARK_COUNT; k++) {
        const angle = (2 * Math.PI * k) / SPARK_COUNT - Math.PI / 2;
        const img = this.pooled(this.sparkImgs, used++, DEPTH.spark);
        setTex(img, this.tex(`spark${frame}`));
        img
          .setPosition(
            Math.round(puff.x + Math.cos(angle) * SPARK_REACH * out) - SPARK_HALF - scroll,
            Math.round(puff.y + Math.sin(angle) * SPARK_REACH * out) - SPARK_HALF,
          )
          .setVisible(true);
      }
    }
    for (; used < this.sparkImgs.length; used++) this.sparkImgs[used]!.setVisible(false);
  }

  /** Pool image `i` (created on first use) at `depth`. */
  private pooled(pool: Phaser.GameObjects.Image[], i: number, depth: number): Phaser.GameObjects.Image {
    let img = pool[i];
    if (img === undefined) {
      img = this.add.image(0, 0, this.tex('starSmall')).setOrigin(0, 0).setDepth(depth);
      pool.push(img);
    }
    return img;
  }
}

/** Lay a repeating band of items at `worldX - scroll`, wrapped over the band span so items slide in with no pop. */
function placeBand(items: readonly BandItem[], scroll: number, period: number, shown: boolean): void {
  const span = period * items.length;
  for (const item of items) {
    const x = wrap(item.worldX - scroll + period, span) - period;
    const visible = shown && x >= -period && x <= VIEW_W;
    item.obj.setVisible(visible);
    if (visible) item.obj.setX(Math.round(x));
  }
}

/** Set a texture only when it changes (most frames change nothing). */
function setTex(obj: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite, key: string): void {
  if (obj.texture.key !== key) obj.setTexture(key);
}

function clamp01(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

export const GameScene: GameSceneCtor<CandleKeeperState> = CandleKeeperScene;
export default GameScene;

/**
 * Shared game-art module: the 32-colour game palette, the HD ghost, the
 * graveyard tiles and particles, the Candle Keeper tiles and ring geometry,
 * the Music Box tiles,
 * and the pure row geometry and reveal helpers.
 * Pure (no Phaser, no DOM). Apps reach it through `skeleton/src/index.ts`.
 *
 * _Requirements: 16.1, 16.10_
 * _Candle Keeper requirements: 16.1, 16.10_
 */

import type { AnimSpec } from '../console/art/motion';
import { CANDLE_KEEPER_ANIMS } from './candle-keeper-tiles';
import { MUSIC_BOX_ANIMS } from './music-box-tiles';
import { HD_GHOST_ANIMS } from './ghost';
import { GRAVEYARD_ANIMS } from './graveyard';

export {
  GAME_HIGH_CONTRAST,
  GAME_PALETTE,
  GAME_RAMPS,
  GAME_RAMP_TOKENS,
  GAME_SPRITE_CHAR_KEYS,
  GAME_SPRITE_PALETTE,
  GAME_TOKENS,
  gameContrastRatio,
  gameHexOf,
  gameTextureData,
  gameToInt,
} from './game-palette';
export type { GameRampName, GameRampToken, GameToken } from './game-palette';

export {
  HD_GHOST,
  HD_GHOST_ANIMS,
  HD_GHOST_ANIM_SPECS,
  HD_GHOST_BODY_COLUMNS,
  HD_GHOST_SHADOWS,
  HD_GHOST_SIZE,
  WICK_ANCHOR,
  hdGhostSprite,
} from './ghost';
export type { HdGhostAnim, HdGhostCandleAnim, WickPoint } from './ghost';

export {
  CANDLE_FLAME_ANIMS,
  CANDLE_KEEPER_ANIMS,
  CANDLE_KEEPER_METRICS,
  CANDLE_KEEPER_TILES,
  CHIMNEY_SMOKE_ANIM,
  GRASS_SWAY_ANIM,
  LANTERN_SPARK_ANIM,
  TAG_REVEAL_SCALE,
  WIND_LEAF_ANIM,
  lanternSprite,
  lanternTagSprite,
} from './candle-keeper-tiles';
export type { CandleKeeperMetrics, CandleKeeperTiles } from './candle-keeper-tiles';

// Music Box tiles (music-box-tiles.ts): the box, the key, the notes and the stage room
export {
  DANCER_TURN_ANIM,
  MUSIC_BOX_ANIMS,
  MUSIC_BOX_METRICS,
  MUSIC_BOX_TILES,
  SPARKLE_TWINKLE_ANIM,
  musicBoxSprite,
  musicKeySprite,
  noteSlotSprite,
} from './music-box-tiles';
export type { MusicBoxTiles } from './music-box-tiles';

// Pumpkin Catch tiles (pumpkin-catch-tiles.ts): basket, shelf, trapdoor, catch-window glow, "now!" halo, miss hop
export {
  PUMPKIN_CATCH_METRICS,
  PUMPKIN_CATCH_TILES,
  PUMPKIN_HOP_MS,
  catchZoneSprite,
  nowHaloSprite,
  pumpkinHopLift,
  trapdoorSprite,
} from './pumpkin-catch-tiles';
export type { PumpkinCatchTiles } from './pumpkin-catch-tiles';

// Candle Keeper geometry (candle-layout.ts): timing, path, camera, float and ring
export {
  CANDLE_PATH_METRICS,
  CELEBRATION_MS,
  FLOAT_MS,
  HAPPY_LOOP_MS,
  RING_CENTRE_FROM_WICK,
  RING_DRAIN_MS,
  RING_RADIUS,
  RING_REST_MS,
  RING_SEGMENTS,
  RING_SEGMENT_OFFSETS,
  SCROLL_MS,
  SPARK_PUFF_MS,
  candleCameraOffset,
  candleFlightBand,
  candleGhostFrame,
  candlePathLayout,
  floatPath,
  ringSegmentPositions,
  ringSegmentsLit,
} from './candle-layout';
export type { CandlePathLayout, Point } from './candle-layout';

export {
  FIREFLY_ANIM,
  GRAVEYARD,
  GRAVEYARD_ANIMS,
  STAR_PUFF_ANIM,
  STAR_TWINKLE_ANIM,
  crownRow,
  crownShadow,
  engravedReveal,
  moonSprite,
  pathSprite,
  pumpkinSprite,
  tightTextSprite,
} from './graveyard';
export type { RevealStep } from './graveyard';

export {
  EDGE_FRAMING,
  EN_ALPHABET,
  GAME_VIEW_H,
  GAME_VIEW_W,
  GRAVESTONE_VARIANTS,
  HAPPY_LOOP_RADIUS,
  HOP_ARC,
  HOP_MS,
  HUD_FRAME,
  HUD_TEXT_SCALE,
  METER_CELLS,
  MOON_HALO_SIZE,
  MOON_PARALLAX,
  MOON_RADIUS,
  MOON_REST,
  MOON_SIZE,
  PL_ALPHABET,
  PROGRESS_HUD,
  REAIM_ARC,
  REVEAL_STEP_MS,
  REVEAL_TABLET,
  ROW_METRICS,
  SKY_DEPTH,
  TIGHT_GAP,
  TIGHT_SPACE,
  cameraOffset,
  ghostFlightBand,
  gravestoneVariant,
  hopPath,
  maxViewOffset,
  moonDisc,
  moonHaloRect,
  moonParallax,
  moonRect,
  progressCountText,
  revealAt,
  revealRect,
  revealTabletWidth,
  rowLayout,
  tightText,
  tightTextWidth,
} from './scene-layout';
export type {
  Disc,
  EdgeFraming,
  ProgressHudLayout,
  RowLayout,
  RowMetrics,
  ScrollingWorld,
  TightGlyph,
  TightText,
} from './scene-layout';

/**
 * Every game animation of the shared art module in one list: the HD ghost
 * animations, then the graveyard tile animations, then the Candle Keeper tile
 * animations. Frame 0 of each is the calm resting look; every looping
 * (`idle: true`) spec passes `withinFlashLimit`.
 */
export const GAME_ANIMATIONS: readonly AnimSpec[] = Object.freeze([
  ...HD_GHOST_ANIMS,
  ...GRAVEYARD_ANIMS,
  ...CANDLE_KEEPER_ANIMS,
  ...MUSIC_BOX_ANIMS,
]);

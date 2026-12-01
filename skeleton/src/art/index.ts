/**
 * Shared game-art module: the 32-colour game palette, the HD ghost, the
 * autumn-night tiles and particles, the Candle Keeper tiles and ring geometry,
 * the Music Box tiles, the Magic Pot tiles,
 * and the pure row geometry and reveal helpers.
 * Pure (no Phaser, no DOM). Apps reach it through `skeleton/src/index.ts`.
 *
 * _Requirements: 16.1, 16.10_
 * _Candle Keeper requirements: 16.1, 16.10_
 */

import type { AnimSpec } from '../console/art/motion';
import { CANDLE_KEEPER_ANIMS } from './candle-keeper-tiles';
import { MUSIC_BOX_ANIMS } from './music-box-tiles';
import { MAGIC_POT_ANIMS } from './magic-pot-tiles';
import { HD_GHOST_ANIMS } from './ghost';
import { NIGHT_WORLD_ANIMS } from './night-world';
import { DAY_WORLD_ANIMS } from './day-world';

export {
  GAME_DAY_PALETTE,
  GAME_HIGH_CONTRAST,
  GAME_LOOKS,
  GAME_PALETTE,
  GAME_RAMPS,
  GAME_RAMP_TOKENS,
  GAME_SPRITE_CHAR_KEYS,
  GAME_SPRITE_PALETTE,
  GAME_TOKENS,
  gameContrastRatio,
  gameHexOf,
  gameLook,
  gameTextureData,
  gameToInt,
  lookHexOf,
  lookKeySuffix,
  lookTextureData,
  lookToInt,
  STICKER_SPRITE_PALETTE,
  STICKER_TONES,
  STICKER_TONES_HIGH_CONTRAST,
} from './game-palette';
export type { GameLook, GameRampName, GameRampToken, GameTheme, GameToken, StickerToneToken } from './game-palette';

// The animal stickers (stickers.ts): 24 animals, their die-cut stickers and silhouettes
export {
  ANIMAL_IDS,
  ANIMAL_SIZE,
  STICKER_BORDER,
  STICKER_SIZE,
  animalInkBox,
  animalNameKey,
  animalSilhouetteSprite,
  animalSprite,
  isAnimalId,
  plateAnimal,
  scaleSprite,
  stickerSprite,
} from './stickers';
export type { AnimalId, PlateAnimal } from './stickers';

// The sunny day of the shared world (day-world.ts): sun and rays, white clouds, hazy hills, butterflies
export { BUTTERFLY_ANIM, DAY_WORLD, DAY_WORLD_ANIMS } from './day-world';
export type { DayWorld } from './day-world';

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
  houseSprite,
  lanternSprite,
  lanternTagSprite,
  lanternTagWidth,
} from './candle-keeper-tiles';
export type { CandleKeeperMetrics, CandleKeeperTiles } from './candle-keeper-tiles';

// Music Box tiles (music-box-tiles.ts): the box, the key, the notes and the stage room
export {
  DANCER_TURN_ANIM,
  MUSIC_BOX_ANIMS,
  MUSIC_BOX_DAY_TILES,
  MUSIC_BOX_METRICS,
  MUSIC_BOX_TILES,
  SPARKLE_TWINKLE_ANIM,
  musicBoxSprite,
  musicKeySprite,
  noteSlotSprite,
  songPlaqueSprite,
  stageSkyBodySprite,
  stageWindowSprite,
} from './music-box-tiles';
export type { MusicBoxTiles } from './music-box-tiles';

// Pumpkin Catch tiles (pumpkin-catch-tiles.ts): basket, shelf, trapdoor, catch-window glow, "now!" halo, miss hop
export {
  PUMPKIN_CATCH_METRICS,
  PUMPKIN_CATCH_TILES,
  PUMPKIN_HOP_MS,
  basketSprite,
  catchZoneSprite,
  nowHaloSprite,
  pumpkinHopLift,
  rollingPumpkinSprite,
  trapdoorSprite,
} from './pumpkin-catch-tiles';
export type { PumpkinCatchTiles } from './pumpkin-catch-tiles';

// Magic Pot tiles (magic-pot-tiles.ts): ingredients, cauldron and potion, thought bubble, cupboard, hat, rainbow
export {
  BUBBLE_TAIL,
  INGREDIENT_SIZE,
  MAGIC_POT_ANIMS,
  MAGIC_POT_INGREDIENTS,
  MAGIC_POT_METRICS,
  MAGIC_POT_SPARKLE,
  MAGIC_POT_SPARKLE_ANIM,
  MAGIC_POT_TILES,
  MAGIC_POT_WIGGLE_MS,
  POTION_BUBBLE_ANIM,
  POTION_SPLASH_ANIM,
  bigIngredientSprite,
  cauldronSprite,
  cubbyDimSprite,
  cubbyDoorSprite,
  cubbyLightSprite,
  cubbyX,
  cupboardSprite,
  highContrastBubble,
  ingredientInkBox,
  ingredientOffsetIn,
  ingredientSprite,
  labelCardSprite,
  magicPotIconSprite,
  openCubbies,
  potionSprite,
  rainbowSprite,
  shineSprite,
  splashSprite,
  thoughtBubbleSprite,
  wiggleOffset,
  witchHatSprite,
} from './magic-pot-tiles';
export type { IngredientInkBox, MagicPotIngredient, MagicPotTiles, PotionColour } from './magic-pot-tiles';
// The Letter_Card (letter-card.ts): the big letter to say when the voice is the signal
export { LETTER_CARD, letterCardSprite } from './letter-card';

// Candle Keeper geometry (candle-layout.ts): timing, path, camera, float and ring
export {
  CANDLE_PATH_METRICS,
  CELEBRATION_MS,
  FLOAT_MS,
  HAPPY_LOOP_MS,
  RING_CENTRE_IN_FRAME,
  RING_IN_FRAME,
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
  lanternTagRect,
  ringSegmentPositions,
  ringSegmentsLit,
} from './candle-layout';
export type { CandlePathLayout, Point } from './candle-layout';

export {
  FIREFLY_ANIM,
  NIGHT_WORLD,
  NIGHT_WORLD_ANIMS,
  STAR_PUFF_ANIM,
  STAR_TWINKLE_ANIM,
  cottageSprite,
  crownRow,
  crownShadow,
  moonSprite,
  pathSprite,
  pumpkinSprite,
  inkRows,
  revealCloud,
  revealInk,
  stepPumpkinSprite,
  stumpSprite,
  tightTextSprite,
  treeSprite,
} from './night-world';
export type { StepLook } from './night-world';

export {
  EDGE_FRAMING,
  EN_ALPHABET,
  GAME_VIEW_H,
  GAME_VIEW_W,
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
  REVEAL_CLOUD,
  ROW_METRICS,
  SKY_DEPTH,
  GAME_TEXT_CUT,
  STEP_VARIANTS,
  cameraOffset,
  ghostFlightBand,
  hopPath,
  maxViewOffset,
  moonDisc,
  moonHaloRect,
  moonParallax,
  moonRect,
  progressCountText,
  ANIMAL_REVEAL_PREFIX,
  PLATE_ANIMAL_SCALE,
  animalAt,
  animalOfReveal,
  animalReveal,
  revealAt,
  revealCloudWidth,
  revealStyleOf,
  revealRect,
  rowLayout,
  stepVariant,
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
 * animations, then the autumn-night and the day tile animations, then the
 * Candle Keeper, the Music Box and the Magic Pot tile animations. Frame 0 of each is the calm resting look; every looping
 * (`idle: true`) spec passes `withinFlashLimit`.
 */
export const GAME_ANIMATIONS: readonly AnimSpec[] = Object.freeze([
  ...HD_GHOST_ANIMS,
  ...NIGHT_WORLD_ANIMS,
  ...DAY_WORLD_ANIMS,
  ...CANDLE_KEEPER_ANIMS,
  ...MUSIC_BOX_ANIMS,
  ...MAGIC_POT_ANIMS,
]);

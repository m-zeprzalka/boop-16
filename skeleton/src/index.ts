/** Public API of the skeleton template. Apps import only from here. Phaser-free. */
export { CONSOLE_BRAND } from './console/brand';

// Signal engine
export * from './engine/index';

// Adapter interface and level gate
export type { Adapter, RawSignalCallback } from './adapters/adapter';
export { applyHysteresis } from './adapters/level-gate';
export type { GateSettings } from './adapters/level-gate';

// Calibration
export {
  HYSTERESIS_FRACTION,
  MIN_PHASE_SAMPLES,
  MIN_SEPARATION,
  applySensitivity,
  computeGate,
  computeHysteresisMargin,
  finishCalibration,
  summarize,
} from './adapters/calibration';
export type { CalibrationResult } from './adapters/calibration';

// Press adapter
export { PressAdapter, reduceDownSources } from './adapters/press-adapter';
export type {
  DownSourceAction,
  DownSourceId,
  PressAdapterOptions,
  PressEventLike,
  PressEventListener,
  PressEventTarget,
  VisibilityEventTarget,
} from './adapters/press-adapter';

// Sound adapter
export {
  CALIBRATION_SILENCE_MS,
  CALIBRATION_SOUND_MS,
  DEFAULT_GATE_SETTINGS,
  SAMPLE_INTERVAL_MS,
  SoundAdapter,
  computeRms,
} from './adapters/sound-adapter';
export type {
  AnalyserLike,
  AudioContextFactory,
  AudioContextLike,
  CalibrationPhase,
  CalibrationProgress,
  CalibrationProgressCallback,
  MediaFactory,
  MediaSource,
  MediaStreamLike,
  MediaTrackLike,
  SoundAdapterError,
  SoundAdapterErrorKind,
  SoundAdapterOptions,
  SoundAudioConstraints,
  SoundScheduler,
} from './adapters/sound-adapter';

// Motion adapter
export {
  MOTION_ANGLE_DEFAULT,
  MOTION_ANGLE_MAX,
  MOTION_ANGLE_MIN,
  MOTION_HYSTERESIS_DEG,
  MOTION_SMOOTHING,
  MotionAdapter,
  angleGate,
  clampMotionAngle,
  gravityAngleDeg,
  requestMotionPermission,
  smoothGravity,
} from './adapters/motion-adapter';
export type {
  MotionAdapterOptions,
  MotionEventLike,
  MotionEventListener,
  MotionEventTarget,
  MotionPermission,
  MotionPermissionApi,
  Vec3,
} from './adapters/motion-adapter';

// Face gate and face adapter (a face gesture seen by the front camera; the model runs on the device)
export {
  FACE_GATE_IDLE,
  FACE_GESTURES,
  FACE_GESTURE_TUNING,
  FACE_METER_ON_SHARE,
  FACE_SENSITIVITY_DEFAULT,
  FACE_SENSITIVITY_MAX,
  FACE_SENSITIVITY_MIN,
  clampFaceSensitivity,
  faceGateParams,
  faceMeterShare,
  gestureScore,
  isFaceGesture,
  stepFaceGate,
} from './adapters/face-gate';
export type {
  FaceCategory,
  FaceFrame,
  FaceGateParams,
  FaceGateState,
  FaceGesture,
  FaceGestureTuning,
} from './adapters/face-gate';
export { FACE_FRAME_INTERVAL_MS, FACE_MAX_DETECT_FAILURES, FaceAdapter, classifyCameraError } from './adapters/face-adapter';
export type {
  FaceAdapterError,
  FaceAdapterErrorReason,
  FaceAdapterOptions,
  FaceCamera,
  FaceDetector,
  FaceFrameScheduler,
  FaceReading,
  FaceStatus,
} from './adapters/face-adapter';

// Session
export { pushLogEntry } from './session/event-log';
export { createSessionTracker, updateSessionTracker } from './session/session-tracker';
export type { SessionSummary, SessionTrackerState } from './session/session-tracker';

// Manifest validator
export { validateManifest } from './console/manifest-validator';
export type { ManifestValidationError, ManifestValidationResult } from './console/manifest-validator';

// Scanner
export {
  MAX_SCAN_INTERVAL_MS,
  MIN_SCAN_INTERVAL_MS,
  advanceScanner,
  createScanner,
  moveScanner,
  pickedIndex,
} from './console/scanner';
export type { ScannerState } from './console/scanner';

// Shell flow
export { createShellFlow, reduceShellFlow } from './console/shell-flow';
export type { ShellEvent, ShellScreen, ShellState } from './console/shell-flow';

// The ways to play and the instructions (the tutorial)
export {
  activeSignalSource,
  controlOptions,
  faceAvailable,
  isNavigationKey,
  motionAvailable,
  preselectedControl,
} from './console/control-choice';
export type { ControlEnvironment } from './console/control-choice';
export {
  TUTORIAL_FIRST_REPETITIONS,
  TUTORIAL_MEMORY_MAX,
  TUTORIAL_REMINDER_MS,
  addSeenTutorial,
  formatSeenTutorials,
  parseSeenTutorials,
  tutorialModeFor,
  tutorialText,
  tutorialLively,
} from './console/tutorial';
export type { TutorialMode } from './console/tutorial';

// Settings codec
export {
  SETTINGS_LINK_VERSION,
  isSettingsLink,
  DEFAULT_CONSOLE_SETTINGS,
  PERCENT_MAX,
  PERCENT_MIN,
  REPETITION_TARGET_MAX,
  REPETITION_TARGET_MIN,
  SCAN_INTERVAL_MAX_MS,
  SCAN_INTERVAL_MIN_MS,
  clampConsoleSettings,
  decodeConsoleSettings,
  encodeConsoleSettings,
  STEP_REVEAL_VALUES,
  isSignalSource,
  isStepReveal,
  usesMicrophone,
} from './settings/console-settings';
export type { ConsoleSettings, DecodeContext, SignalSource } from './settings/console-settings';

// Settings store and resolver
export {
  SETTINGS_STORAGE_KEY,
  STICKERS_STORAGE_KEY,
  TUTORIALS_STORAGE_KEY,
  readSeenTutorialsText,
  readStickerAlbumText,
  readStoredSettingsText,
  writeSeenTutorialsText,
  writeStickerAlbumText,
  writeStoredSettingsText,
} from './settings/settings-store';
export type { StorageLike } from './settings/settings-store';
export { resolveConsoleSettings } from './settings/settings-resolver';
export { buildAddressWithQuery, diffSettings } from './settings/settings-sync';
export type { SettingsChange } from './settings/settings-sync';
export type { ResolverContext } from './settings/settings-resolver';

// Summary message selector
export { selectSummaryMessage } from './session/summary-message-selector';
export type { SummaryMessageKey } from './session/summary-message-selector';

// Panel reducer
export { TEST_AREA_MAX_ENTRIES, acceptsGameSignals, createPanelState, reducePanel } from './console/panel-reducer';
export type { PanelEvent, PanelScreen, PanelState, TestAreaEntry } from './console/panel-reducer';

// Calibration wizard logic
export {
  CALIBRATION_ASK_FIRST_KEY,
  CALIBRATION_RETRY_KEY,
  calibrationPhaseMessageKey,
  calibrationStatusKey,
  computeGateForSensitivity,
  showsRetry,
  showsStart,
} from './console/calibration-wizard';
export type {
  CalibrationFailureReason,
  CalibrationLevels,
  CalibrationUiPhase,
  GateComputation,
} from './console/calibration-wizard';

// Signal gate
export { createSignalGate, gatePanelChange, gateRaw, gateSignalEvents } from './console/signal-gate';
export type { RawGateResult, SignalGateResult, SignalGateState } from './console/signal-gate';

// I18n
export { STRING_KEYS, pluralKeyPl, repetitionsCountKey, t } from './i18n/i18n';
export type { Lang, PluralFormPl } from './i18n/i18n';

// Beep helper
export { FINALE_JINGLE, clampVolume, createBeepPlayer, getSharedBeepPlayer } from './console/beep';
export type {
  BeepOptions,
  BeepPlayer,
  BeepPlayerDeps,
  PhraseNote,
  SoundInterval,
  SoundIntervalListener,
} from './console/beep';

// Game sound levels: every game sound at its own share of the volume (pure)
export { GAME_SOUND_GAIN, playGameBeep, playGamePhrase } from './sound/game-sound';
export type { GameSoundKind } from './sound/game-sound';

// Art tokens: palette, pixel font, sprites, layout, motion (pure, Phaser-free)
export {
  HC_COLOURS,
  HIGH_CONTRAST,
  MATERIAL_RAMPS,
  PALETTE,
  PALETTE_TOKENS,
  TEXT_PAIRS,
  contrastRatio,
  cssVariableName,
  hexOf,
  paletteCssVariables,
  relativeLuminance,
  toInt,
} from './console/art/palette';
export type { MaterialName, MaterialRamp, PaletteToken } from './console/art/palette';
export {
  ASCENT,
  CAP_HEIGHT,
  CAP_TOP,
  CELL_H,
  DESCENT,
  EM,
  FONT_CHARS,
  FONT_FAMILY,
  FONT_METRICS,
  GLYPH_H,
  SOFT_HYPHEN,
  TRACKING,
  X_HEIGHT,
  X_TOP,
  glyphOf,
  glyphTable,
  hasGlyphs,
  layoutLine,
  measureText,
  missingGlyphs,
  rasterizeText,
  textPixels,
  withoutSoftHyphens,
  wrapText,
} from './console/art/font';
export type { FontCut, Glyph, PlacedGlyph } from './console/art/font';
export {
  DOM_TYPE,
  GAME_TYPE,
  MIN_TEXT_CSS,
  SPACE,
  TYPE_ROLES,
  TYPE_SCALE,
  baseFontScale,
  centreBlockY,
  fitScale,
  fontScale,
  lineAdvance,
  setText,
  textCss,
} from './console/art/typography';
export type { DomTypeToken, SetLine, SetTextOptions, SpaceToken, TextAlign, TextBlock, TypeRole, TypeToken } from './console/art/typography';
export {
  DEFAULT_LABEL_KEY,
  GHOST,
  SPRITES,
  SPRITE_CHAR_KEYS,
  SPRITE_PALETTE,
  labelArtSprite,
  spriteTextureData,
  usesOnlyPaletteChars,
} from './console/art/sprites';
export type { GhostAnim, Sprite, SpriteName, TextureData } from './console/art/sprites';
export { ART_GLYPH_H, ART_GLYPH_W, TEXT_LINE_BUDGET, computeLayout, toCssRect } from './console/art/layout';
export type { Filtering, InstructionPlace, Layout, Orientation, Rect, RegionId, TextLineBudget, Viewport } from './console/art/layout';
export { instructionIconScale, planInstruction } from './console/art/instruction-layout';
export type { InstructionArrangement, InstructionPlan } from './console/art/instruction-layout';
export {
  BANNER_TEXT_MIN_CSS,
  MENU_NAME_MIN_CSS,
  MENU_TARGET_MIN_CSS,
  artPxFor,
  bannerFontScale,
  menuGrid,
  planControlChoice,
  planTvMenu,
  tvTitleScale,
} from './console/art/tv-menu-layout';
export type { ControlChoicePlan, TvMenuPlan } from './console/art/tv-menu-layout';
export { CONTROL_ICONS, controlIconFor, controlIconSize } from './console/art/control-icons';
export type { ControlIconName } from './console/art/control-icons';
export {
  ANIMATIONS,
  GHOST_IDLE_ANIM,
  LAMP_GLOW_ANIM,
  LED_BREATHE_ANIM,
  MAX_FLASH_HZ,
  POINTER_BOB_ANIM,
  PROGRESS_METER_ANIM,
  FACE_HINT_ANIM,
  TAP_HINT_ANIM,
  TILT_HINT_ANIM,
  VOICE_HINT_ANIM,
  TV_STATIC_ANIM,
  TV_WARM_UP_ANIM,
  frameAt,
  withinFlashLimit,
} from './console/art/motion';
export type { AnimSpec } from './console/art/motion';

// Shared game art: game palette, HD ghost, autumn-night tiles, row geometry and reveals (pure, Phaser-free)
export {
  EDGE_FRAMING,
  EN_ALPHABET,
  FIREFLY_ANIM,
  GAME_ANIMATIONS,
  GAME_HIGH_CONTRAST,
  GAME_PALETTE,
  GAME_RAMPS,
  GAME_RAMP_TOKENS,
  GAME_SPRITE_CHAR_KEYS,
  GAME_SPRITE_PALETTE,
  GAME_TOKENS,
  GAME_VIEW_H,
  GAME_VIEW_W,
  HAPPY_LOOP_RADIUS,
  HD_GHOST,
  HD_GHOST_ANIMS,
  HD_GHOST_ANIM_SPECS,
  HD_GHOST_BODY_COLUMNS,
  HD_GHOST_SHADOWS,
  HD_GHOST_SIZE,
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
  NIGHT_WORLD,
  NIGHT_WORLD_ANIMS,
  PL_ALPHABET,
  PROGRESS_HUD,
  REAIM_ARC,
  REVEAL_CLOUD,
  ROW_METRICS,
  SKY_DEPTH,
  STAR_PUFF_ANIM,
  GAME_TEXT_CUT,
  STEP_VARIANTS,
  STAR_TWINKLE_ANIM,
  cameraOffset,
  crownRow,
  crownShadow,
  gameContrastRatio,
  gameHexOf,
  gameTextureData,
  gameToInt,
  ghostFlightBand,
  hdGhostSprite,
  hopPath,
  maxViewOffset,
  moonDisc,
  moonHaloRect,
  moonParallax,
  moonRect,
  moonSprite,
  pathSprite,
  progressCountText,
  pumpkinSprite,
  revealAt,
  inkRows,
  revealCloud,
  revealInk,
  revealCloudWidth,
  revealStyleOf,
  revealRect,
  rowLayout,
  stepPumpkinSprite,
  stepVariant,
  stumpSprite,
  tightText,
  tightTextSprite,
  tightTextWidth,
} from './art/index';

// The day look of the game art: the day palette, the look of a scene, the day world (pure, Phaser-free)
export {
  BUTTERFLY_ANIM,
  DAY_WORLD,
  DAY_WORLD_ANIMS,
  GAME_DAY_PALETTE,
  GAME_LOOKS,
  cottageSprite,
  gameLook,
  houseSprite,
  lookHexOf,
  lookKeySuffix,
  lookTextureData,
  lookToInt,
  treeSprite,
} from './art/index';
export type { DayWorld, GameLook, GameTheme } from './art/index';
export type {
  Disc,
  EdgeFraming,
  GameRampName,
  GameRampToken,
  GameToken,
  HdGhostAnim,
  ProgressHudLayout,
  RowLayout,
  RowMetrics,
  ScrollingWorld,
  StepLook,
  TightGlyph,
  TightText,
} from './art/index';

// Candle Keeper art: tiles, their animations and metrics, the wick anchors (pure, Phaser-free)
export {
  CANDLE_FLAME_ANIMS,
  CANDLE_KEEPER_ANIMS,
  CANDLE_KEEPER_METRICS,
  CANDLE_KEEPER_TILES,
  CHIMNEY_SMOKE_ANIM,
  GRASS_SWAY_ANIM,
  LANTERN_SPARK_ANIM,
  TAG_REVEAL_SCALE,
  WICK_ANCHOR,
  WIND_LEAF_ANIM,
  lanternSprite,
  lanternTagSprite,
  lanternTagWidth,
} from './art/index';
export type { CandleKeeperMetrics, CandleKeeperTiles, HdGhostCandleAnim, WickPoint } from './art/index';

// Candle Keeper geometry: timing, rising path, camera, float and glow ring (pure, Phaser-free)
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
} from './art/index';
export type { CandlePathLayout, Point } from './art/index';

// Music Box art: the box, the wind-up key, the notes and the stage room (pure, Phaser-free)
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
} from './art/index';
export type { MusicBoxTiles } from './art/index';

// Pumpkin Catch art: basket, shelf, trapdoor, catch-window glow, "now!" halo, miss hop (pure, Phaser-free)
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
} from './art/index';
export type { PumpkinCatchTiles } from './art/index';

// Magic Pot art: ingredients, cauldron and potion, thought bubble, cupboard, hat, rainbow (pure, Phaser-free)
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
} from './art/index';
export type { IngredientInkBox, MagicPotIngredient, MagicPotTiles, PotionColour } from './art/index';
// The Letter_Card: the big letter a child says when the voice is the signal (pure, Phaser-free)
export { LETTER_CARD, letterCardSprite } from './art/index';

// The animal stickers and the animal reveals on the plates (pure, Phaser-free)
export {
  ANIMAL_IDS,
  ANIMAL_REVEAL_PREFIX,
  ANIMAL_SIZE,
  PLATE_ANIMAL_SCALE,
  STICKER_BORDER,
  STICKER_SIZE,
  STICKER_SPRITE_PALETTE,
  STICKER_TONES,
  animalAt,
  animalInkBox,
  animalNameKey,
  animalOfReveal,
  animalReveal,
  animalSilhouetteSprite,
  animalSprite,
  isAnimalId,
  plateAnimal,
  scaleSprite,
  stickerSprite,
} from './art/index';
export type { AnimalId, PlateAnimal, StickerToneToken } from './art/index';

// The sticker album: earned stickers, kept on this device (pure)
export {
  EMPTY_ALBUM,
  albumPage,
  albumPageCount,
  albumPageOf,
  animalName,
  earnSticker,
  formatStickerAlbum,
  hasSticker,
  isAlbumFull,
  missingStickers,
  parseStickerAlbum,
  revealWords,
} from './session/sticker-album';
export type { AlbumSlot, StickerAlbum, StickerEarned } from './session/sticker-album';

// Insert transition path (pure)
export { slidePath } from './console/transition';
export type { SlidePoint } from './console/transition';

// Console boot (loads Phaser only through a dynamic import)
export { startConsole } from './console/boot';
export type { ConsoleHandle, StartConsoleOptions } from './console/boot';

// Offline support: registers the service worker in production builds
export { registerServiceWorker } from './offline';

// Cartridge contract
export type {
  LocalizedText,
  SignalSourceKind,
  HowTo,
  LabelColors,
  Manifest,
  GameSettings,
  GameLogic,
  GameSceneCtor,
  StepReveal,
  ViewSettings,
} from './cartridge';

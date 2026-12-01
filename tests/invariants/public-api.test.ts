import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as api from '../../skeleton/src/index';
import type {
  AnimSpec, Filtering, GhostAnim, Layout, MaterialName, MaterialRamp, Orientation, PaletteToken,
  Rect, RegionId, SlidePoint, Sprite, SpriteName, TextLineBudget, TextureData, Viewport,
  GameRampName, GameRampToken, GameToken, HdGhostAnim, PhraseNote, ProgressHudLayout, RowLayout,
  RowMetrics, StepReveal, ViewSettings, GameLook, GameTheme, DayWorld,
  CandleKeeperMetrics, CandleKeeperTiles, HdGhostCandleAnim, Point, WickPoint,
  CandlePathLayout, ScrollingWorld,
} from '../../skeleton/src/index';

// Compile-time check that the art types are reachable through the public API.
export type ArtTypes = [
  AnimSpec, Filtering, GhostAnim, Layout, MaterialName, MaterialRamp, Orientation, PaletteToken,
  Rect, RegionId, SlidePoint, Sprite, SpriteName, TextLineBudget, TextureData, Viewport,
];

// Compile-time check that the shared game-art, beep phrase and cartridge types are public (ghost-hop 16.1).
export type GameArtTypes = [
  GameRampName, GameRampToken, GameToken, HdGhostAnim, PhraseNote, ProgressHudLayout, RowLayout,
  RowMetrics, StepReveal, ViewSettings,
];

// Compile-time check that the day look's types are public, and that a view's theme is a game theme (ghost-hop 23.1).
export type DayLookTypes = [GameLook, GameTheme, DayWorld];
export const themeOfView = (view: ViewSettings): GameTheme | undefined => view.theme;

// Compile-time check that the Candle Keeper art types are public (candle-keeper 16.1).
export type CandleKeeperArtTypes = [
  CandleKeeperMetrics, CandleKeeperTiles, HdGhostCandleAnim, Point, WickPoint, CandlePathLayout, ScrollingWorld,
];

// A Candle Keeper path layout is a world the shared moon helpers accept (compile-time, candle-keeper 16.1).
export const asScrollingWorld = (layout: CandlePathLayout): ScrollingWorld => layout;

describe('public API', () => {
  it('exports the key template members without loading Phaser', () => {
    for (const name of [
      'CONSOLE_BRAND', 'SignalEngine', 'validateManifest', 'createScanner', 'advanceScanner',
      'createShellFlow', 'reduceShellFlow', 'encodeConsoleSettings', 'decodeConsoleSettings',
      'createSessionTracker', 'updateSessionTracker', 't', 'startConsole',
      'createBeepPlayer', 'getSharedBeepPlayer',
      'SETTINGS_LINK_VERSION', 'isSettingsLink', 'SETTINGS_STORAGE_KEY',
      'readStoredSettingsText', 'writeStoredSettingsText', 'resolveConsoleSettings',
      'selectSummaryMessage', 'createPanelState', 'reducePanel', 'acceptsGameSignals',
      'computeGateForSensitivity', 'calibrationPhaseMessageKey', 'calibrationStatusKey',
      'showsRetry', 'showsStart',
      'controlOptions', 'preselectedControl', 'activeSignalSource', 'motionAvailable', 'isNavigationKey',
      'tutorialModeFor', 'tutorialLively', 'tutorialText', 'parseSeenTutorials', 'addSeenTutorial',
      'readSeenTutorialsText', 'writeSeenTutorialsText', 'TUTORIALS_STORAGE_KEY',
      'planTvMenu', 'planControlChoice', 'planInstruction', 'CONTROL_ICONS',
      'createSignalGate', 'gateSignalEvents', 'gatePanelChange', 'gateRaw',
      'pluralKeyPl', 'repetitionsCountKey',
      'FaceAdapter', 'stepFaceGate', 'faceGateParams', 'gestureScore', 'FACE_GATE_IDLE', 'classifyCameraError',
      'faceAvailable', 'FACE_HINT_ANIM',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it('exports the pure art modules and slidePath', () => {
    for (const name of [
      // palette
      'PALETTE', 'PALETTE_TOKENS', 'HIGH_CONTRAST', 'HC_COLOURS', 'TEXT_PAIRS', 'MATERIAL_RAMPS',
      'hexOf', 'toInt', 'relativeLuminance', 'contrastRatio', 'cssVariableName', 'paletteCssVariables',
      // font
      'GLYPH_H', 'CELL_H', 'EM', 'CAP_HEIGHT', 'FONT_CHARS', 'FONT_FAMILY', 'glyphOf', 'glyphTable',
      'measureText', 'wrapText', 'hasGlyphs', 'rasterizeText', 'textPixels',
      // typography
      'TYPE_SCALE', 'TYPE_ROLES', 'SPACE', 'MIN_TEXT_CSS', 'DOM_TYPE', 'GAME_TYPE', 'baseFontScale', 'fontScale', 'setText',
      // sprites
      'SPRITE_PALETTE', 'SPRITES', 'GHOST', 'DEFAULT_LABEL_KEY', 'SPRITE_CHAR_KEYS',
      'labelArtSprite', 'spriteTextureData', 'usesOnlyPaletteChars',
      // layout
      'computeLayout', 'toCssRect', 'TEXT_LINE_BUDGET', 'ART_GLYPH_W', 'ART_GLYPH_H',
      // motion
      'MAX_FLASH_HZ', 'ANIMATIONS', 'GHOST_IDLE_ANIM', 'POINTER_BOB_ANIM', 'LAMP_GLOW_ANIM',
      'LED_BREATHE_ANIM', 'TV_WARM_UP_ANIM', 'TV_STATIC_ANIM', 'PROGRESS_METER_ANIM',
      'frameAt', 'withinFlashLimit',
      // transition
      'slidePath',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it('exports the shared game-art module and the finale jingle (ghost-hop 16.1)', () => {
    for (const name of [
      // game palette
      'GAME_PALETTE', 'GAME_HIGH_CONTRAST', 'GAME_SPRITE_PALETTE', 'GAME_RAMPS', 'GAME_TOKENS',
      'gameHexOf', 'gameToInt', 'gameTextureData',
      // HD ghost
      'HD_GHOST', 'HD_GHOST_ANIMS', 'HD_GHOST_ANIM_SPECS', 'HD_GHOST_SIZE',
      // the autumn night (and the tile set's earlier name, still read by other scenes)
      'NIGHT_WORLD', 'NIGHT_WORLD_ANIMS', 'GAME_ANIMATIONS',
      'stepPumpkinSprite', 'stumpSprite', 'revealCloud', 'pumpkinSprite',
      // scene layout and reveals
      'rowLayout', 'cameraOffset', 'hopPath', 'HOP_MS', 'revealAt', 'revealRect', 'revealCloudWidth', 'REVEAL_CLOUD',
      'EN_ALPHABET', 'PL_ALPHABET', 'STEP_VARIANTS', 'stepVariant', 'PROGRESS_HUD',
      // beep phrase
      'FINALE_JINGLE',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
    expect(api.GAME_ANIMATIONS).toEqual([
      ...api.HD_GHOST_ANIMS,
      ...api.NIGHT_WORLD_ANIMS,
      ...api.DAY_WORLD_ANIMS,
      ...api.CANDLE_KEEPER_ANIMS,
      ...api.MUSIC_BOX_ANIMS,
      ...api.MAGIC_POT_ANIMS,
    ]);
  });

  it('exports the day look: the day palette, the look of a scene and the day tiles (ghost-hop 23.1)', () => {
    for (const name of [
      'GAME_DAY_PALETTE', 'GAME_LOOKS', 'gameLook', 'lookHexOf', 'lookToInt', 'lookTextureData', 'lookKeySuffix',
      'DAY_WORLD', 'DAY_WORLD_ANIMS', 'BUTTERFLY_ANIM', 'cottageSprite', 'treeSprite', 'houseSprite',
      'MUSIC_BOX_DAY_TILES', 'stageWindowSprite',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it('exports the Music Box tiles, metrics and per-mode sprites (music-box 7.1)', () => {
    for (const name of [
      'MUSIC_BOX_TILES', 'MUSIC_BOX_METRICS', 'MUSIC_BOX_ANIMS', 'DANCER_TURN_ANIM', 'SPARKLE_TWINKLE_ANIM',
      'musicBoxSprite', 'musicKeySprite', 'noteSlotSprite', 'songPlaqueSprite', 'stageSkyBodySprite',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it('exports the Pumpkin Catch tiles, the trapdoor, the window glow, the "now!" halo and the miss hop (pumpkin-catch 4.1, 6.1)', () => {
    for (const name of [
      'PUMPKIN_CATCH_TILES', 'PUMPKIN_CATCH_METRICS', 'PUMPKIN_HOP_MS',
      'trapdoorSprite', 'catchZoneSprite', 'nowHaloSprite', 'pumpkinHopLift', 'rollingPumpkinSprite', 'basketSprite',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it('exports the Magic Pot tiles: ingredients, cauldron, potion, bubble, cupboard, hat and rainbow (magic-pot 6.1)', () => {
    for (const name of [
      'MAGIC_POT_INGREDIENTS', 'MAGIC_POT_METRICS', 'MAGIC_POT_TILES', 'MAGIC_POT_ANIMS', 'MAGIC_POT_WIGGLE_MS',
      'ingredientSprite', 'bigIngredientSprite', 'cauldronSprite', 'potionSprite', 'thoughtBubbleSprite',
      'cupboardSprite', 'cubbyLightSprite', 'cubbyDoorSprite', 'labelCardSprite', 'witchHatSprite', 'rainbowSprite',
      'openCubbies', 'cubbyX', 'wiggleOffset',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it('exports the Letter_Card, the big letter to say in voice mode (music-box 12.1, pumpkin-catch 10.1)', () => {
    for (const name of ['LETTER_CARD', 'letterCardSprite']) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it('exports the Candle Keeper tiles, wick anchors and ring geometry (candle-keeper 16.1, 16.10)', () => {
    for (const name of [
      // tiles, metrics and their animations
      'CANDLE_KEEPER_TILES', 'CANDLE_KEEPER_METRICS', 'CANDLE_KEEPER_ANIMS', 'CANDLE_FLAME_ANIMS',
      'WIND_LEAF_ANIM', 'GRASS_SWAY_ANIM', 'CHIMNEY_SMOKE_ANIM', 'LANTERN_SPARK_ANIM',
      // per-mode lantern and tag sprites with the branded reveal, the tag's width and place
      'lanternSprite', 'lanternTagSprite', 'TAG_REVEAL_SCALE', 'lanternTagWidth', 'lanternTagRect',
      // HD ghost candle frames
      'WICK_ANCHOR',
      // glow-ring geometry
      'RING_SEGMENTS', 'RING_RADIUS', 'RING_CENTRE_IN_FRAME', 'RING_IN_FRAME', 'RING_SEGMENT_OFFSETS',
      'ringSegmentPositions', 'ringSegmentsLit',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
    expect(api.RING_SEGMENTS).toBe(12);
    for (const spec of api.CANDLE_KEEPER_ANIMS) expect(api.GAME_ANIMATIONS, spec.name).toContain(spec);
  });

  it('exports the Candle Keeper timing constants and path helpers (candle-keeper 16.1, 21.3)', () => {
    for (const name of [
      'CANDLE_PATH_METRICS', 'candlePathLayout', 'candleCameraOffset', 'floatPath',
      'candleFlightBand', 'candleGhostFrame',
    ]) {
      expect((api as Record<string, unknown>)[name], name).toBeDefined();
    }
    expect({
      FLOAT_MS: api.FLOAT_MS,
      RING_REST_MS: api.RING_REST_MS,
      RING_DRAIN_MS: api.RING_DRAIN_MS,
      CELEBRATION_MS: api.CELEBRATION_MS,
      SCROLL_MS: api.SCROLL_MS,
      SPARK_PUFF_MS: api.SPARK_PUFF_MS,
      HAPPY_LOOP_MS: api.HAPPY_LOOP_MS,
    }).toEqual({
      FLOAT_MS: 800,
      RING_REST_MS: 500,
      RING_DRAIN_MS: 1500,
      CELEBRATION_MS: 3000,
      SCROLL_MS: 600,
      SPARK_PUFF_MS: 600,
      HAPPY_LOOP_MS: 1200,
    });
    // The helpers are usable through the public API alone.
    const layout = api.candlePathLayout(30);
    expect(layout.count).toBe(30);
    expect(api.candleCameraOffset(layout, 0)).toBe(0);
    expect(api.floatPath(api.FLOAT_MS, layout.startStop, layout.stops[0]!)).toEqual(layout.stops[0]);
  });

  it('does not export the DOM panel view, texture factory or heading blitter', () => {
    const src = readFileSync('skeleton/src/index.ts', 'utf8');
    expect(src).not.toMatch(/therapist-panel-view/);
    expect(src).not.toMatch(/texture-factory/);
    expect(src).not.toMatch(/heading-blitter/);
  });

  it('has no static Phaser import in index.ts, boot.ts or the shared game-art barrel', () => {
    for (const f of ['skeleton/src/index.ts', 'skeleton/src/console/boot.ts', 'skeleton/src/art/index.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/^\s*(import|export)[^;]*from\s+['"]phaser['"]/m);
      expect(src, f).not.toMatch(/^\s*import[^;]*from\s+['"]\.\/(phaser-host|console-scene)['"]/m);
    }
  });
});

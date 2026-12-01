import Phaser from 'phaser';
import {
  BUTTERFLY_ANIM,
  DAY_WORLD,
  FIREFLY_ANIM,
  GAME_VIEW_H,
  GAME_VIEW_W,
  HD_GHOST,
  HD_GHOST_ANIM_SPECS,
  HD_GHOST_SHADOWS,
  HD_GHOST_SIZE,
  HUD_FRAME,
  NIGHT_WORLD,
  PROGRESS_HUD,
  SKY_DEPTH,
  SPRITES,
  STAR_PUFF_ANIM,
  STAR_TWINKLE_ANIM,
  cottageSprite,
  frameAt,
  gameLook,
  gameToInt,
  getSharedBeepPlayer,
  hdGhostSprite,
  lookKeySuffix,
  lookTextureData,
  lookToInt,
  moonSprite,
  playGamePhrase,
  progressCountText,
  pumpkinSprite,
  tightTextSprite,
  treeSprite,
} from '../../skeleton/src/index';
import type { GameLook, GameSceneCtor, GameToken, HdGhostAnim, Sprite, ViewSettings } from '../../skeleton/src/index';
import {
  GHOST_GLIDE_JINGLE,
  GHOST_SCREEN_X,
  catchChime,
  inReach,
  isLifting,
  lanternLabel,
  soundCues,
} from './logic';
import type { GhostGlideState } from './logic';
import {
  JOIN_TRAIL_MS,
  LANTERN_CENTRE,
  RISE_STAGGER_MS,
  RISE_TO_SKY_MS,
  SKY_LANTERNS,
  SKY_SPOTS,
  SMALL_LANTERN,
  easeInOut,
  glowSprite,
  highContrastLantern,
  lanternLabelOffset,
  lanternLabelSprite,
  paperLanternSprite,
} from './tiles';

/*
 * GHOST GLIDE, render only. The friendly HD ghost glides to the right over the
 * autumn landscape of GHOST HOP: the night sky with its stars, slow clouds and
 * the big friendly moon (always over the clouds), the far hills with the cosy
 * cottage, the near hills, round trees and pumpkin patches, the picket fence
 * and the lawn. The ghost keeps its column (GHOST_SCREEN_X) and the world
 * flies by, each layer at its own whole-pixel fraction of the logic's
 * `flownPx`:
 *   0     sky and stars (static; the stars twinkle no faster than once a second)
 *   0.06  clouds (plus their own slow drift), under the moon's face
 *   0.15  far hills and the cottage
 *   0.3   near hills
 *   0.5   round trees and pumpkin patches
 *   0.7   the picket fence
 *   0.8   fireflies (butterflies by day), behind the ghost and the lanterns
 *   1     the lawn, its tufts, mushrooms and little pumpkins
 *   1.2   a band of foreground grass
 *
 * The ghost is drawn at the logic's height (`REST_CY - height`): resting with
 * its gentle float on the lawn, a take-off stretch, the round "apex" pose while
 * it rises, the bell-shaped hem while it sinks, a landing squash. Its soft
 * shadow on the lawn shrinks as it rises.
 *
 * The lantern is drawn at exactly the logic's place (`GHOST_SCREEN_X + dx`,
 * `REST_CY - height`), its glow's rim at exactly the glow radius (the catch
 * window): calm while it floats in, brighter once it is over the ghost's
 * column or has turned back to wait (steady: on once, never flashing). Its
 * label (a letter to say, a reveal or a face) is in ink on the lit paper.
 * A catch: a small puff of stars at the spot, and the lantern, small now,
 * flies to the trail of the last three lanterns floating behind the ghost.
 *
 * The celebration: the flight slows to a stop (the logic's `flownPx`), the
 * ghost lands and waves, and the lanterns it gathered (up to SKY_LANTERNS)
 * float up into the sky one after another and stay there, steady.
 *
 * Day: the same world in the sun (`DAY_WORLD`: no stars, the sun and its rays,
 * white clouds, hazy far hills, sunlit trees and cottage, butterflies), the
 * lanterns and their glow as at night. Reduced motion: no particles, no cloud
 * drift, no twinkle, still far layers (only the fence and the lawn move with
 * the flight), no take-off or landing squash, no float, the trail without lag,
 * the celebration's lanterns placed at once. High contrast: the HC palette, no
 * halo, clouds, hills, cottage, trees, patches, flies, tufts or foreground; the
 * glow is one accent ring; the lantern one whole white shape with a yellow rim.
 * The look is read every frame; a change swaps textures only.
 *
 * Sound only through the shared beep player: the catch chime and the jingle,
 * which the logic makes due only while no press is open.
 */

const VIEW_W = GAME_VIEW_W;
const VIEW_H = GAME_VIEW_H;
const KEY = 'ghost-glide';

const DEPTH = {
  sky: 0,
  stars: 1,
  farHills: 4,
  cottage: 4.5,
  nearHills: 5,
  trees: 6,
  patches: 6.5,
  fence: 7,
  ground: 8,
  details: 9,
  flies: 9.5,
  shadow: 10,
  glow: 11,
  lantern: 12,
  label: 12.1,
  trail: 12.5,
  sky_lanterns: 12.6,
  ghost: 13,
  joining: 13.5,
  puff: 14,
  foreground: 15,
  hud: 20,
} as const;

// ---- layout (whole screen px) ------------------------------------------------

/** The ghost's centre on the screen when it rests on the lawn (its hem then touches y 212). */
const REST_CY = 198;
const GHOST_HALF = HD_GHOST_SIZE / 2;
/** The ghost frame's top-left from its centre: frames share a bottom-centre anchor, the hem 14 px under the centre. */
const GHOST_TOP_FROM_CENTRE = 17;
/** The lawn under the ghost, where its shadow falls: just under the resting ghost's hem, so it peeks out round it. */
const SHADOW_Y = 213;
const SKY_H = 200;
const FAR_HILLS_Y = 112;
const NEAR_HILLS_Y = 146;
/** The cottage stands on a crest of the far hills: its little mound's top on the crest (10 px into the tile). */
const COTTAGE_Y = FAR_HILLS_Y + 10 - 36;
const TREE_Y = 126;
const PATCH_Y = 168;
const FENCE_Y = 166;
const GROUND_Y = 180;
const GROUND_FILL_Y = 196;
const FOREGROUND_Y = 232;
const MOON_X = 250;
const MOON_Y = 8;

const FRACTION = {
  clouds: 0.06,
  farHills: 0.15,
  nearHills: 0.3,
  mid: 0.5,
  fence: 0.7,
  flies: 0.8,
  ground: 1,
  foreground: 1.2,
} as const;

/** World-placed repeats: count and period of each band (count * period covers the view and one more). */
/** The cottage scrolls with the far hills (160-px tile), so its span is a whole number of tiles. */
const COTTAGE_BAND = { count: 2, period: 320, worldX: 104 } as const;
const TREE_BAND = { count: 4, period: 116 } as const;
const PATCH_BAND = { count: 3, period: 150, offset: 70 } as const;
const FLY_BAND = { count: 4, period: 104 } as const;

/** Clouds: sprite, world x, y; they drift slowly right to left (whole px) and wrap. */
const CLOUD_PLACEMENTS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 10, 26],
  [1, 136, 56],
  [2, 232, 20],
  [1, 330, 72],
];
const CLOUD_SPAN = 440;
/** Cloud drift in art px per ms: ~4 px/s, a position change only. */
const CLOUD_DRIFT = 0.004;

const SMALL_STARS: ReadonlyArray<readonly [number, number]> = [
  [16, 60], [36, 84], [62, 66], [104, 72], [132, 18], [150, 40], [172, 26], [196, 58], [214, 14],
  [236, 74], [300, 70], [312, 30], [124, 100], [176, 96], [262, 104], [222, 118], [26, 112], [88, 120],
];
const TWINKLE_STARS: ReadonlyArray<readonly [number, number]> = [[140, 56], [206, 38], [284, 96], [58, 94]];

/** Lawn details at parallax 1: sprite name, world x, foot y. */
const DETAILS: ReadonlyArray<readonly [string, number, number]> = [
  ['tuft0', 8, 204],
  ['pumpkinUnlit', 40, 222],
  ['mushroom0', 74, 214],
  ['tuft1', 118, 228],
  ['pumpkinUnlit', 150, 208],
  ['tuft0', 182, 220],
  ['mushroom1', 214, 202],
  ['pumpkinUnlit', 244, 230],
  ['tuft1', 276, 206],
  ['pumpkinUnlit', 306, 216],
  ['tuft0', 340, 226],
  ['mushroom0', 372, 208],
];
const DETAIL_SPAN = 400;

// ---- motion of the ghost and the extras -------------------------------------------

/** Above this upward / below this downward speed (px/s) the ghost shows its rising / sinking pose. */
const POSE_SWITCH_PX_S = 6;
/** The take-off stretch and the landing squash and rebound, in ms. */
const TAKEOFF_MS = 140;
const LAND_POSE_MS = 1000 / HD_GHOST_ANIM_SPECS.land.fps;
/** The wave's pose order (wave frames 1 hand out, 2 up, 3 high). */
const WAVE_ORDER = [1, 2, 3, 2, 3, 1] as const;
const WAVE_STEP_MS = 1000 / HD_GHOST_ANIM_SPECS.wave.fps;
/** Heights above which the shadow takes its next smaller size. */
const SHADOW_STEPS: readonly number[] = [10, 48];

/** The trail behind the ghost: up to three small lanterns, each a little lower and later than the one before. */
const TRAIL_SLOTS: ReadonlyArray<{ readonly dx: number; readonly dy: number; readonly lagMs: number }> = [
  { dx: -26, dy: 4, lagMs: 160 },
  { dx: -44, dy: 6, lagMs: 320 },
  { dx: -62, dy: 8, lagMs: 480 },
];
const SMALL_W = SMALL_LANTERN.rows[0]!.length;
const SMALL_H = SMALL_LANTERN.rows.length;
const SMALL_CX = Math.floor(SMALL_W / 2);
const SMALL_CY = Math.floor(SMALL_H / 2);
/** Ghost heights kept for the trail's lag. */
const HISTORY_MS = 700;

/** A puff of stars where a lantern was caught: six stars fly out a little and fade through the particle frames. */
const PUFF_STARS: ReadonlyArray<readonly [number, number]> = [
  [0, 16], [60, 18], [120, 15], [180, 17], [240, 16], [300, 18],
];
const PUFF_STEP_MS = 1000 / STAR_PUFF_ANIM.fps;
const PUFF_MS = STAR_PUFF_ANIM.frames * PUFF_STEP_MS;
const PUFF_HALF = Math.floor((NIGHT_WORLD.starParticle[0]?.rows.length ?? 1) / 2);

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const NIGHT_TONES = ['z', '1', '2', '3'] as const;

/** The night sky: an ordered-dither vertical gradient over the four night tones (blue by day). */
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

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/** A world-placed repeating item that scrolls at a parallax fraction and wraps over its band. */
interface BandItem {
  readonly obj: Phaser.GameObjects.Image;
  readonly worldX: number;
  readonly y: number;
  readonly phase: number;
}

/** A caught lantern on its way to the trail. */
interface Joiner {
  readonly fromX: number;
  readonly fromY: number;
  readonly start: number;
}

interface Puff {
  readonly x: number;
  readonly y: number;
  readonly start: number;
}

type Skinned = Phaser.GameObjects.Components.Texture & Phaser.GameObjects.GameObject;

const GHOST_ANIMS: readonly HdGhostAnim[] = ['idle', 'hopUp', 'hopAir', 'land', 'wave'];

class GhostGlideScene extends Phaser.Scene {
  private readonly getState: () => GhostGlideState;
  private readonly getViewSettings: () => ViewSettings;
  private readonly skinned: Array<{ obj: Skinned; base: string }> = [];

  private moonHalo?: Phaser.GameObjects.Image;
  private smallStars: Phaser.GameObjects.Image[] = [];
  private twinkles: Phaser.GameObjects.Image[] = [];
  private clouds: Array<{ readonly obj: Phaser.GameObjects.Image; readonly worldX: number }> = [];
  private farHills?: Phaser.GameObjects.TileSprite;
  private nearHills?: Phaser.GameObjects.TileSprite;
  private fence?: Phaser.GameObjects.TileSprite;
  private ground?: Phaser.GameObjects.TileSprite;
  private groundFill?: Phaser.GameObjects.TileSprite;
  private foreground?: Phaser.GameObjects.TileSprite;
  private cottages: BandItem[] = [];
  private trees: BandItem[] = [];
  private patches: BandItem[] = [];
  private flies: BandItem[] = [];
  private details: Array<BandItem & { readonly decor: boolean }> = [];

  private ghost?: Phaser.GameObjects.Image;
  private shadow?: Phaser.GameObjects.Image;
  private glow?: Phaser.GameObjects.Image;
  private lantern?: Phaser.GameObjects.Image;
  private label?: Phaser.GameObjects.Image;
  private trail: Phaser.GameObjects.Image[] = [];
  private joining?: Phaser.GameObjects.Image;
  private skyLanterns: Phaser.GameObjects.Image[] = [];
  private puffStars: Phaser.GameObjects.Image[] = [];

  private hudPlate?: Phaser.GameObjects.Graphics;
  private hudCount?: Phaser.GameObjects.Image;
  private meterFill?: Phaser.GameObjects.TileSprite;
  private hudFrameKey = '';

  private prevState: GhostGlideState | null = null;
  private target = 0;
  private history: Array<{ readonly t: number; readonly cy: number }> = [];
  private airPose: 'rise' | 'fall' = 'rise';
  private tookOffAt = Number.NEGATIVE_INFINITY;
  private landedAt = Number.NEGATIVE_INFINITY;
  private joiner: Joiner | null = null;
  private puff: Puff | null = null;
  /** Scene time the gathered lanterns started to float up into the sky, or null before the finale. */
  private releasedAt: number | null = null;
  /** Where each sky lantern starts its flight (screen px). */
  private releaseFrom: Array<readonly [number, number]> = [];
  private landedForFinaleAt: number | null = null;
  /** The look drawn now: night, day or high contrast (`gameLook` of the view settings). */
  private look: GameLook = 'night';
  /** Every texture's sprite per look, so a look's textures are generated on its first use. */
  private readonly builders = new Map<string, (look: GameLook) => Sprite>();
  private ready = false;

  constructor(args: { getState: () => GhostGlideState; soundVolume: number; getViewSettings: () => ViewSettings }) {
    super('ghost-glide-scene');
    this.getState = args.getState;
    this.getViewSettings = args.getViewSettings;
  }

  create(): void {
    const vs = this.getViewSettings();
    this.look = gameLook(vs);
    this.registerTextures();

    this.track(this.add.image(0, 0, this.tex('sky')).setOrigin(0, 0).setDepth(DEPTH.sky), 'sky');
    for (const [x, y] of SMALL_STARS) {
      const star = this.add.image(x, y, this.tex('starSmall')).setOrigin(0, 0).setDepth(DEPTH.stars);
      this.track(star, 'starSmall');
      this.smallStars.push(star);
    }
    for (const [x, y] of TWINKLE_STARS) {
      this.twinkles.push(this.add.image(x, y, this.tex('twinkle0')).setOrigin(0.5, 0.5).setDepth(DEPTH.stars));
    }
    // The moon (the sun by day) over its halo and over the clouds, top right, clear of the progress display.
    const moonW = moonSprite(false).rows[0]!.length;
    const haloW = NIGHT_WORLD.moonHalo.rows[0]!.length;
    const haloInset = Math.floor((haloW - moonW) / 2);
    this.moonHalo = this.add
      .image(MOON_X - haloInset, MOON_Y - haloInset, this.tex('moonHalo'))
      .setOrigin(0, 0)
      .setDepth(SKY_DEPTH.halo);
    this.track(this.moonHalo, 'moonHalo');
    for (const [sprite, worldX, y] of CLOUD_PLACEMENTS) {
      const obj = this.add.image(0, y, this.tex(`cloud${sprite}`)).setOrigin(0, 0).setDepth(SKY_DEPTH.clouds);
      this.track(obj, `cloud${sprite}`);
      this.clouds.push({ obj, worldX });
    }
    this.track(this.add.image(MOON_X, MOON_Y, this.tex('moon')).setOrigin(0, 0).setDepth(SKY_DEPTH.moon), 'moon');

    this.farHills = this.tile(0, FAR_HILLS_Y, VIEW_W, 96, 'farHills', DEPTH.farHills);
    for (let i = 0; i < COTTAGE_BAND.count; i++) {
      const obj = this.add.image(0, COTTAGE_Y, this.tex('cottage')).setOrigin(0, 0).setDepth(DEPTH.cottage);
      this.track(obj, 'cottage');
      this.cottages.push({ obj, worldX: COTTAGE_BAND.worldX + i * COTTAGE_BAND.period, y: COTTAGE_Y, phase: 0 });
    }
    this.nearHills = this.tile(0, NEAR_HILLS_Y, VIEW_W, 64, 'nearHills', DEPTH.nearHills);
    for (let i = 0; i < TREE_BAND.count; i++) {
      const name = i % 2 === 0 ? 'tree0' : 'tree1';
      const obj = this.add.image(0, TREE_Y + (i % 2) * 4, this.tex(name)).setOrigin(0, 0).setDepth(DEPTH.trees);
      this.track(obj, name);
      this.trees.push({ obj, worldX: 20 + i * TREE_BAND.period, y: TREE_Y + (i % 2) * 4, phase: 0 });
    }
    for (let i = 0; i < PATCH_BAND.count; i++) {
      const obj = this.add.image(0, PATCH_Y, this.tex('pumpkinPatch')).setOrigin(0, 0).setDepth(DEPTH.patches);
      this.track(obj, 'pumpkinPatch');
      this.patches.push({ obj, worldX: PATCH_BAND.offset + i * PATCH_BAND.period, y: PATCH_Y, phase: 0 });
    }
    this.fence = this.tile(0, FENCE_Y, VIEW_W, NIGHT_WORLD.fence.rows.length, 'fence', DEPTH.fence);
    this.ground = this.tile(0, GROUND_Y, VIEW_W, NIGHT_WORLD.ground.rows.length, 'ground', DEPTH.ground);
    this.groundFill = this.tile(0, GROUND_FILL_Y, VIEW_W, VIEW_H - GROUND_FILL_Y, 'groundFill', DEPTH.ground);
    for (const [name, worldX, y] of DETAILS) {
      const obj = this.add.image(0, y, this.tex(name)).setOrigin(0, 1).setDepth(DEPTH.details);
      this.track(obj, name);
      this.details.push({ obj, worldX, y, phase: 0, decor: name !== 'pumpkinUnlit' });
    }
    for (let i = 0; i < FLY_BAND.count; i++) {
      const obj = this.add.image(0, 0, this.tex(`fly${i % 3}:0`)).setOrigin(0.5, 0.5).setDepth(DEPTH.flies);
      this.flies.push({ obj, worldX: 30 + i * FLY_BAND.period, y: 150 + ((i * 13) % 26), phase: i * 1.9 });
    }
    this.foreground = this.tile(0, FOREGROUND_Y, VIEW_W, NIGHT_WORLD.foregroundGrass.rows.length, 'foregroundGrass', DEPTH.foreground);

    this.shadow = this.add.image(GHOST_SCREEN_X, SHADOW_Y, this.tex('shadow0')).setOrigin(0.5, 0.5).setDepth(DEPTH.shadow);
    this.glow = this.add.image(0, 0, this.tex('starSmall')).setOrigin(0, 0).setDepth(DEPTH.glow).setVisible(false);
    this.lantern = this.add.image(0, 0, this.tex('lantern:plain')).setOrigin(0, 0).setDepth(DEPTH.lantern).setVisible(false);
    this.label = this.add.image(0, 0, this.tex('starSmall')).setOrigin(0, 0).setDepth(DEPTH.label).setVisible(false);
    for (let i = 0; i < TRAIL_SLOTS.length; i++) {
      const img = this.add.image(0, 0, this.tex('smallLantern')).setOrigin(0, 0).setDepth(DEPTH.trail - i * 0.01).setVisible(false);
      this.track(img, 'smallLantern');
      this.trail.push(img);
    }
    this.joining = this.add.image(0, 0, this.tex('smallLantern')).setOrigin(0, 0).setDepth(DEPTH.joining).setVisible(false);
    this.track(this.joining, 'smallLantern');
    for (let i = 0; i < SKY_LANTERNS; i++) {
      const img = this.add.image(0, 0, this.tex('smallLantern')).setOrigin(0, 0).setDepth(DEPTH.sky_lanterns).setVisible(false);
      this.track(img, 'smallLantern');
      this.skyLanterns.push(img);
    }
    for (let i = 0; i < PUFF_STARS.length; i++) {
      this.puffStars.push(this.add.image(0, 0, this.tex('puff0')).setOrigin(0, 0).setDepth(DEPTH.puff).setVisible(false));
    }
    this.ghost = this.add.image(0, 0, this.tex('ghost:idle:0')).setOrigin(0, 0).setDepth(DEPTH.ghost);
    this.buildHud();

    const state = this.getState();
    this.startRun(state);
    this.applyLook(this.look);
    this.ready = true;
    this.draw(state, this.game.loop.time, vs);
  }

  override update(time: number): void {
    if (!this.ready) return;
    const state = this.getState();
    const vs = this.getViewSettings();
    // High contrast and the day/night theme may change mid-flight: swap the look only.
    const look = gameLook(vs);
    if (look !== this.look) this.applyLook(look);
    const prev = this.prevState;
    if (state.target !== this.target || (prev !== null && (state.caught < prev.caught || state.flownPx < prev.flownPx))) {
      this.startRun(state);
    } else if (prev !== null && prev !== state) {
      if (state.caught > prev.caught && state.lastCatch !== null) {
        // The caught lantern puffs into stars and flies, small now, to the trail.
        const x = GHOST_SCREEN_X + state.lastCatch.dx;
        const y = REST_CY - state.lastCatch.height;
        this.joiner = vs.reducedMotion ? null : { fromX: x, fromY: y, start: time };
        this.puff = vs.reducedMotion ? null : { x: Math.round(x), y: Math.round(y), start: time };
      }
      if (prev.height > 0 && state.height <= 0) this.landedAt = time;
      if (prev.height <= 0 && state.height > 0) this.tookOffAt = time;
      this.playCues(prev, state);
    }
    this.prevState = state;
    this.draw(state, time, vs);
  }

  private startRun(state: GhostGlideState): void {
    this.target = state.target;
    this.prevState = state;
    this.history = [];
    this.joiner = null;
    this.puff = null;
    this.releasedAt = null;
    this.releaseFrom = [];
    this.landedForFinaleAt = null;
    this.tookOffAt = Number.NEGATIVE_INFINITY;
    this.landedAt = Number.NEGATIVE_INFINITY;
    this.airPose = 'rise';
    this.hudFrameKey = '';
  }

  /** Sounds through the shared beep player only: the catch chime and the jingle. A try and a landing play nothing. */
  private playCues(prev: GhostGlideState, next: GhostGlideState): void {
    const cues = soundCues(prev, next);
    if (cues.chime === null && !cues.jingle) return;
    const player = getSharedBeepPlayer();
    if (cues.chime !== null) playGamePhrase(player, 'chime', catchChime(cues.chime));
    if (cues.jingle) playGamePhrase(player, 'jingle', GHOST_GLIDE_JINGLE);
  }

  // ---- textures ----------------------------------------------------------------------

  private tex(name: string): string {
    return `${KEY}:${name}${lookKeySuffix(this.look)}`;
  }

  private track(obj: Skinned, base: string): void {
    this.skinned.push({ obj, base });
  }

  private tile(x: number, y: number, w: number, h: number, name: string, depth: number): Phaser.GameObjects.TileSprite {
    const obj = this.add.tileSprite(x, y, w, h, this.tex(name)).setOrigin(0, 0).setDepth(depth);
    this.track(obj, name);
    return obj;
  }

  /** Register texture `name` with its sprite per look, and generate it for the look drawn now. */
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

  /** `regLooks` for a sprite that only tells high contrast apart (the night's sprite by day). */
  private regModes(name: string, build: (highContrast: boolean) => Sprite): void {
    this.regLooks(name, (look) => build(look === 'highContrast'));
  }

  private registerTextures(): void {
    const reg = (name: string, sprite: Sprite): void => this.regLooks(name, () => sprite);
    const regDay = (name: string, night: Sprite, day: Sprite): void => this.regLooks(name, (look) => (look === 'day' ? day : night));
    reg('sky', buildSky());
    reg('starSmall', NIGHT_WORLD.starSmall);
    reg('twinkle0', NIGHT_WORLD.starTwinkle[0]!);
    reg('twinkle1', NIGHT_WORLD.starTwinkle[1]!);
    this.regLooks('moon', (look) => (look === 'day' ? DAY_WORLD.sun : moonSprite(look === 'highContrast')));
    regDay('moonHalo', NIGHT_WORLD.moonHalo, DAY_WORLD.sunRays);
    NIGHT_WORLD.clouds.forEach((sprite, i) => regDay(`cloud${i}`, sprite, DAY_WORLD.clouds[i]!));
    regDay('farHills', NIGHT_WORLD.farHills, DAY_WORLD.farHills);
    reg('nearHills', NIGHT_WORLD.nearHills);
    this.regLooks('cottage', (look) => cottageSprite(look === 'day' ? 'day' : 'night'));
    this.regLooks('tree0', (look) => treeSprite(0, look === 'day' ? 'day' : 'night'));
    this.regLooks('tree1', (look) => treeSprite(1, look === 'day' ? 'day' : 'night'));
    reg('pumpkinPatch', NIGHT_WORLD.pumpkinPatch);
    reg('fence', NIGHT_WORLD.fence);
    reg('ground', NIGHT_WORLD.ground);
    reg('groundFill', NIGHT_WORLD.groundFill);
    reg('foregroundGrass', NIGHT_WORLD.foregroundGrass);
    reg('tuft0', NIGHT_WORLD.grassTufts[0]!);
    reg('tuft1', NIGHT_WORLD.grassTufts[1]!);
    reg('mushroom0', NIGHT_WORLD.mushrooms[0]!);
    reg('mushroom1', NIGHT_WORLD.mushrooms[1]!);
    this.regModes('pumpkinUnlit', (hc) => pumpkinSprite('unlit', hc));
    for (let kind = 0; kind < 3; kind++) {
      for (let frame = 0; frame < 2; frame++) {
        regDay(`fly${kind}:${frame}`, NIGHT_WORLD.firefly[frame]!, DAY_WORLD.butterflies[kind]![frame]!);
      }
    }
    HD_GHOST_SHADOWS.forEach((sprite, i) => reg(`shadow${i}`, sprite));
    NIGHT_WORLD.starParticle.forEach((sprite, i) => reg(`puff${i}`, sprite));
    for (const anim of GHOST_ANIMS) {
      HD_GHOST[anim].forEach((sprite, i) => this.regModes(`ghost:${anim}:${i}`, (hc) => hdGhostSprite(sprite, hc)));
    }
    this.regModes('lantern:plain', (hc) => paperLanternSprite(false, hc));
    this.regModes('lantern:face', (hc) => paperLanternSprite(true, hc));
    this.regModes('smallLantern', (hc) => (hc ? highContrastLantern(SMALL_LANTERN) : SMALL_LANTERN));
    reg('meterCapLeft', SPRITES.progressCapLeft);
    reg('meterCapRight', SPRITES.progressCapRight);
    reg('meterEmpty', SPRITES.progressCellEmpty);
    reg('meterFull', SPRITES.progressCellFull);
  }

  /** The glow round the lantern, per radius and look (generated once each). */
  private glowTex(radius: number, now: boolean): string {
    const name = `glow:${radius}:${now ? 'now' : 'calm'}`;
    this.regModes(name, (hc) => glowSprite(radius, now, hc));
    return this.tex(name);
  }

  private labelTex(text: string): string {
    const name = `label:${text}`;
    this.regLooks(name, (look) => lanternLabelSprite(text, look === 'highContrast'));
    return this.tex(name);
  }

  private countTex(text: string): string {
    const name = `count:${text}`;
    this.regModes(name, () => tightTextSprite(text, 'c', 2));
    return this.tex(name);
  }

  /**
   * Draw in `look` from now on: generate its textures the first time and swap
   * every look-dependent object; the atmosphere and the decoration drop out in
   * high contrast, the stars by day. Nothing of the run changes.
   */
  private applyLook(look: GameLook): void {
    this.look = look;
    for (const name of this.builders.keys()) this.generate(name, look);
    const highContrast = look === 'highContrast';
    this.cameras.main.setBackgroundColor(lookToInt('nightDeep', look));
    for (const { obj, base } of this.skinned) obj.setTexture(this.tex(base));
    for (const star of [...this.smallStars, ...this.twinkles]) star.setVisible(look !== 'day');
    this.moonHalo?.setVisible(!highContrast);
    this.farHills?.setVisible(!highContrast);
    this.nearHills?.setVisible(!highContrast);
    this.foreground?.setVisible(!highContrast);
    for (const item of [...this.cottages, ...this.trees, ...this.patches]) item.obj.setVisible(!highContrast);
    for (const item of this.details) item.obj.setVisible(!highContrast || !item.decor);
    this.hudFrameKey = '';
  }

  // ---- the progress display (as in the other games) ----------------------------------

  private buildHud(): void {
    const { icon, count, meter } = PROGRESS_HUD;
    const capW = SPRITES.progressCapLeft.rows[0]?.length ?? 0;
    const innerW = meter.w - 2 * capW;
    this.hudPlate = this.add.graphics().setDepth(DEPTH.hud);
    const iconImg = this.add.image(icon.x + 1, icon.y - 1, this.tex('smallLantern')).setOrigin(0, 0).setDepth(DEPTH.hud + 1);
    this.track(iconImg, 'smallLantern');
    this.hudCount = this.add.image(count.x, count.y, this.countTex(progressCountText(0, 1))).setOrigin(0, 0);
    this.hudCount.setDepth(DEPTH.hud + 1);
    this.track(this.add.image(meter.x, meter.y, this.tex('meterCapLeft')).setOrigin(0, 0).setDepth(DEPTH.hud + 1), 'meterCapLeft');
    const trough = this.add.tileSprite(meter.x + capW, meter.y, innerW, meter.h, this.tex('meterEmpty')).setOrigin(0, 0);
    trough.setDepth(DEPTH.hud + 1);
    this.track(trough, 'meterEmpty');
    this.meterFill = this.add.tileSprite(meter.x + capW, meter.y, innerW, meter.h, this.tex('meterFull')).setOrigin(0, 0);
    this.meterFill.setDepth(DEPTH.hud + 2);
    this.track(this.meterFill, 'meterFull');
    const capRight = this.add.image(meter.x + capW + innerW, meter.y, this.tex('meterCapRight')).setOrigin(0, 0);
    capRight.setDepth(DEPTH.hud + 1);
    this.track(capRight, 'meterCapRight');
  }

  private drawHudPlate(highContrast: boolean): void {
    const plate = this.hudPlate;
    if (plate === undefined) return;
    const { bounds, icon, count, meter } = PROGRESS_HUD;
    const pad = icon.x - bounds.x - HUD_FRAME;
    const widest = this.textures.get(this.countTex(progressCountText(this.target, this.target))).getSourceImage().width;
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

  private drawHud(caught: number, vs: ViewSettings): void {
    this.drawHudPlate(vs.highContrast);
    if (this.hudCount) setTex(this.hudCount, this.countTex(progressCountText(caught, this.target)));
    const capW = SPRITES.progressCapLeft.rows[0]?.length ?? 0;
    const innerW = PROGRESS_HUD.meter.w - 2 * capW;
    const fill = Math.floor((caught / this.target) * innerW);
    if (this.meterFill) {
      this.meterFill.setVisible(fill > 0);
      if (fill > 0 && this.meterFill.width !== fill) this.meterFill.setSize(fill, PROGRESS_HUD.meter.h);
    }
  }

  // ---- per-frame draw ----------------------------------------------------------------

  private draw(state: GhostGlideState, time: number, vs: ViewSettings): void {
    const rm = vs.reducedMotion;
    const caught = Math.min(this.target, Math.max(0, Math.floor(state.caught)));
    const ghostCy = Math.round(REST_CY - state.height);
    this.history.push({ t: time, cy: ghostCy });
    while (this.history.length > 2 && this.history[0]!.t < time - HISTORY_MS) this.history.shift();

    this.drawWorld(state, time, vs);
    this.drawGhost(state, time, rm, ghostCy);
    this.drawLantern(state);
    this.drawTrail(state, time, rm, ghostCy, caught);
    this.drawSky(state, time, rm, ghostCy, caught);
    this.drawPuff(time);
    this.drawHud(caught, vs);
  }

  /** The parallax world, each layer at its whole-pixel fraction of the flight; far layers still under reduced motion. */
  private drawWorld(state: GhostGlideState, time: number, vs: ViewSettings): void {
    const rm = vs.reducedMotion;
    const flown = state.flownPx;
    const px = (fraction: number, alsoReduced = false): number => (rm && !alsoReduced ? 0 : Math.round(flown * fraction));
    const twinkle = this.tex(frameAt(STAR_TWINKLE_ANIM, time, rm) >= 1 ? 'twinkle1' : 'twinkle0');
    for (const star of this.twinkles) setTex(star, twinkle);

    const drift = rm ? 0 : Math.round(time * CLOUD_DRIFT) + px(FRACTION.clouds);
    for (const { obj, worldX } of this.clouds) {
      const base = mod(worldX - drift + obj.width, CLOUD_SPAN) - obj.width;
      const visible = !vs.highContrast && base < VIEW_W;
      obj.setVisible(visible);
      if (visible) obj.setX(base);
    }
    if (this.farHills) this.farHills.tilePositionX = 40 + px(FRACTION.farHills);
    if (this.nearHills) this.nearHills.tilePositionX = 90 + px(FRACTION.nearHills);
    if (this.fence) this.fence.tilePositionX = px(FRACTION.fence, true);
    if (this.ground) this.ground.tilePositionX = px(FRACTION.ground, true);
    if (this.groundFill) this.groundFill.tilePositionX = px(FRACTION.ground, true);
    if (this.foreground) this.foreground.tilePositionX = px(FRACTION.foreground, true);
    placeBand(this.cottages, px(FRACTION.farHills), COTTAGE_BAND.count * COTTAGE_BAND.period);
    placeBand(this.trees, px(FRACTION.mid), TREE_BAND.count * TREE_BAND.period);
    placeBand(this.patches, px(FRACTION.mid), PATCH_BAND.count * PATCH_BAND.period);
    placeBand(this.details, px(FRACTION.ground, true), DETAIL_SPAN);

    // Fireflies at night, butterflies by day, over the meadow behind the ghost; none in high contrast.
    const flyFrame = Math.min(1, frameAt(this.look === 'day' ? BUTTERFLY_ANIM : FIREFLY_ANIM, time, rm));
    const flyOffset = px(FRACTION.flies);
    const span = FLY_BAND.count * FLY_BAND.period;
    this.flies.forEach((fly, i) => {
      fly.obj.setVisible(!vs.highContrast);
      if (vs.highContrast) return;
      const sway = rm ? 0 : Math.sin(time / 900 + fly.phase);
      setTex(fly.obj, this.tex(`fly${i % 3}:${flyFrame}`));
      const x = mod(fly.worldX - flyOffset + 12, span) - 12;
      fly.obj.setPosition(Math.round(x + sway * 8), Math.round(fly.y + sway * 4));
    });
  }

  /**
   * The ghost at the logic's height: the resting float on the lawn, a take-off
   * stretch, the round pose while it rises, the bell-shaped hem while it sinks,
   * a landing squash and rebound; in the finale it waves once it has landed.
   */
  private drawGhost(state: GhostGlideState, time: number, rm: boolean, cy: number): void {
    const ghost = this.ghost;
    if (ghost === undefined) return;
    const grounded = state.height <= 0 && !isLifting(state);
    if (state.velocity > POSE_SWITCH_PX_S) this.airPose = 'rise';
    else if (state.velocity < -POSE_SWITCH_PX_S) this.airPose = 'fall';
    const finale = state.finaleStarted || state.readyForSummary;
    if (finale && grounded && this.landedForFinaleAt === null) this.landedForFinaleAt = time;

    let key: string;
    if (finale && grounded) {
      const since = time - (this.landedForFinaleAt ?? time);
      key = rm ? 'ghost:wave:2' : `ghost:wave:${WAVE_ORDER[Math.floor(since / WAVE_STEP_MS) % WAVE_ORDER.length]}`;
    } else if (grounded || state.height <= 0) {
      const sinceLand = time - this.landedAt;
      if (!rm && sinceLand < LAND_POSE_MS) key = 'ghost:land:1';
      else if (!rm && sinceLand < 2 * LAND_POSE_MS) key = 'ghost:land:2';
      else key = `ghost:idle:${frameAt(HD_GHOST_ANIM_SPECS.idle, time, rm)}`;
    } else if (!rm && time - this.tookOffAt < TAKEOFF_MS) {
      key = 'ghost:hopUp:2';
    } else {
      key = this.airPose === 'rise' ? 'ghost:hopAir:1' : 'ghost:hopAir:2';
    }
    setTex(ghost, this.tex(key));
    ghost.setPosition(GHOST_SCREEN_X - GHOST_HALF, cy - GHOST_TOP_FROM_CENTRE);

    // The soft shadow on the lawn, smaller the higher the ghost flies; none in high contrast.
    const shadow = this.shadow;
    if (shadow !== undefined) {
      shadow.setVisible(this.look !== 'highContrast');
      const size = SHADOW_STEPS.filter((h) => state.height > h).length;
      setTex(shadow, this.tex(`shadow${size}`));
    }
  }

  /** The lantern at exactly the logic's place, its glow rim at exactly the glow radius, its label on the paper. */
  private drawLantern(state: GhostGlideState): void {
    const lantern = state.lantern;
    const show = lantern !== null;
    this.glow?.setVisible(show);
    this.lantern?.setVisible(show);
    if (lantern === null) {
      this.label?.setVisible(false);
      return;
    }
    const x = Math.round(GHOST_SCREEN_X + lantern.dx);
    const y = Math.round(REST_CY - lantern.height);
    const text = lanternLabel(state, lantern.index);
    if (this.glow) {
      setTex(this.glow, this.glowTex(state.glowPx, inReach(state)));
      this.glow.setPosition(x - state.glowPx, y - state.glowPx);
    }
    if (this.lantern) {
      setTex(this.lantern, this.tex(text === '' ? 'lantern:face' : 'lantern:plain'));
      this.lantern.setPosition(x - LANTERN_CENTRE.x, y - LANTERN_CENTRE.y);
    }
    if (this.label) {
      this.label.setVisible(text !== '');
      if (text !== '') {
        const offset = lanternLabelOffset(text);
        setTex(this.label, this.labelTex(text));
        this.label.setPosition(x + offset.x, y + offset.y);
      }
    }
  }

  /** The ghost's centre `lagMs` ago (the trail follows its path a little later). */
  private pastCy(time: number, lagMs: number, fallback: number): number {
    const at = time - lagMs;
    let best = fallback;
    for (const sample of this.history) {
      if (sample.t > at) break;
      best = sample.cy;
    }
    return this.history.length > 0 && this.history[0]!.t > at ? this.history[0]!.cy : best;
  }

  /**
   * The last three lanterns float behind the ghost, each a little later on its
   * path (no lag under reduced motion); a lantern just caught flies to the
   * first place. Until the finale releases them into the sky.
   */
  private drawTrail(state: GhostGlideState, time: number, rm: boolean, cy: number, caught: number): void {
    const released = this.releasedAt !== null;
    const joiner = this.joiner;
    const joining = joiner !== null && time - joiner.start < JOIN_TRAIL_MS;
    if (!joining) this.joiner = null;
    const settled = Math.max(0, caught - (joining ? 1 : 0));
    const slotPos = (i: number): readonly [number, number] => {
      const slot = TRAIL_SLOTS[i]!;
      const slotCy = rm ? cy : this.pastCy(time, slot.lagMs, cy);
      return [GHOST_SCREEN_X + slot.dx, slotCy + slot.dy];
    };
    // While one joins, the others already make room for it.
    const shift = joining ? 1 : 0;
    this.trail.forEach((img, i) => {
      const show = !released && i >= shift && i < Math.min(TRAIL_SLOTS.length, settled + shift);
      img.setVisible(show);
      if (!show) return;
      const [x, y] = slotPos(i);
      img.setPosition(x - SMALL_CX, Math.round(y) - SMALL_CY);
    });
    if (this.joining) {
      this.joining.setVisible(joining && !released);
      if (joining && joiner !== null) {
        const u = easeInOut((time - joiner.start) / JOIN_TRAIL_MS);
        const [tx, ty] = slotPos(0);
        const x = joiner.fromX + (tx - joiner.fromX) * u;
        const y = joiner.fromY + (ty - joiner.fromY) * u - Math.round(10 * 4 * u * (1 - u));
        this.joining.setPosition(Math.round(x) - SMALL_CX, Math.round(y) - SMALL_CY);
      }
    }
    // Remember where the trail is, so the finale releases the lanterns from there.
    if (!released && (state.finaleStarted || state.readyForSummary) && caught >= this.target) {
      const shown = Math.min(TRAIL_SLOTS.length, caught);
      this.releaseFrom = Array.from({ length: Math.min(SKY_LANTERNS, caught) }, (_, i) =>
        i < shown ? slotPos(i) : ([GHOST_SCREEN_X, cy] as const),
      );
      this.releasedAt = time;
      this.joiner = null;
    }
  }

  /** The finale: the gathered lanterns float up into the sky one after another and stay there, steady. */
  private drawSky(state: GhostGlideState, time: number, rm: boolean, cy: number, caught: number): void {
    const releasedAt = this.releasedAt;
    const count = releasedAt === null ? 0 : Math.min(SKY_LANTERNS, caught);
    this.skyLanterns.forEach((img, i) => {
      const show = i < count;
      img.setVisible(show);
      if (!show || releasedAt === null) return;
      const [sx, sy] = SKY_SPOTS[i]!;
      const [fx, fy] = this.releaseFrom[i] ?? [GHOST_SCREEN_X, cy];
      const u = rm ? 1 : easeInOut((time - releasedAt - i * RISE_STAGGER_MS) / RISE_TO_SKY_MS);
      const x = fx + (sx - fx) * u;
      const y = fy + (sy - fy) * u;
      img.setPosition(Math.round(x) - SMALL_CX, Math.round(y) - SMALL_CY);
    });
    void state;
  }

  /** The puff of stars where a lantern was caught, played once (none under reduced motion). */
  private drawPuff(time: number): void {
    const puff = this.puff;
    const t = puff === null ? PUFF_MS : time - puff.start;
    const on = puff !== null && t < PUFF_MS;
    if (!on) this.puff = null;
    this.puffStars.forEach((star, i) => {
      star.setVisible(on);
      if (!on || puff === null) return;
      const [angle, dist] = PUFF_STARS[i]!;
      const frame = Math.min(STAR_PUFF_ANIM.frames - 1, Math.floor(t / PUFF_STEP_MS));
      const u = easeInOut(t / PUFF_MS);
      const rad = (angle * Math.PI) / 180;
      const x = puff.x + Math.cos(rad) * dist * u;
      const y = puff.y + Math.sin(rad) * dist * u;
      setTex(star, this.tex(`puff${frame}`));
      star.setPosition(Math.round(x) - PUFF_HALF, Math.round(y) - PUFF_HALF);
    });
  }
}

/** Place a band of world items at `offset` (whole px), wrapped over `span`. */
function placeBand(items: readonly BandItem[], offset: number, span: number): void {
  for (const item of items) {
    const w = item.obj.width;
    const x = mod(item.worldX - offset + w, span) - w;
    item.obj.setPosition(x, item.y);
  }
}

function setTex(obj: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite, key: string): void {
  if (obj.texture.key !== key) obj.setTexture(key);
}

export const GameScene: GameSceneCtor<GhostGlideState> = GhostGlideScene;
export default GameScene;

import Phaser from 'phaser';
import {
  BUTTERFLY_ANIM,
  DAY_WORLD,
  EDGE_FRAMING,
  FIREFLY_ANIM,
  HAPPY_LOOP_RADIUS,
  HD_GHOST,
  HD_GHOST_ANIM_SPECS,
  HD_GHOST_SHADOWS,
  HD_GHOST_SIZE,
  HOP_ARC,
  HOP_MS,
  HUD_FRAME,
  NIGHT_WORLD,
  PROGRESS_HUD,
  REAIM_ARC,
  ROW_METRICS,
  SKY_DEPTH,
  SPRITES,
  STAR_PUFF_ANIM,
  STAR_TWINKLE_ANIM,
  cameraOffset,
  crownShadow,
  frameAt,
  gameLook,
  gameToInt,
  getSharedBeepPlayer,
  hdGhostSprite,
  hopPath,
  lookKeySuffix,
  lookTextureData,
  lookToInt,
  moonHaloRect,
  moonRect,
  moonSprite,
  pathSprite,
  playGameBeep,
  playGamePhrase,
  progressCountText,
  pumpkinSprite,
  revealAt,
  revealCloud,
  revealRect,
  rowLayout,
  stepPumpkinSprite,
  stepVariant,
  stumpSprite,
  tightTextSprite,
} from '../../skeleton/src/index';
import type {
  AnimSpec,
  GameLook,
  GameSceneCtor,
  GameToken,
  HdGhostAnim,
  RowLayout,
  Sprite,
  StepLook,
  ViewSettings,
} from '../../skeleton/src/index';
import { GHOST_HOP_JINGLE, HAPPY_LOOP_MS, IDLE_WAIT_MS, SCROLL_MS, STAR_PUFF_MS, boingTone, soundCues } from './logic';
import type { GhostHopState } from './logic';

/*
 * GHOST HOP, render only. The friendly ghost hops along a row of big pumpkins
 * through a cosy autumn night that scrolls with the camera. Everything is
 * drawn on the 320 x 240 TV grid in whole art pixels from the shared game-art
 * module (`NIGHT_WORLD`, `DAY_WORLD`, `HD_GHOST`), every texture generated
 * with `lookTextureData` once per look (night, `:day` and `:hc` keys), the
 * first time that look is drawn. The scene reads
 * `getState()` and `getViewSettings()` every frame and reads no input.
 *
 * Parallax layers, far to near (each shifts by its own whole-pixel fraction
 * of the View_Offset from `cameraOffset`, so distant things drift slowly):
 *   0.0  night sky: an ordered-dither gradient of the night ramp, with stars
 *        that twinkle no faster than once a second (static, never scrolls)
 *   0.06 slow drifting night clouds in ordered dither (their own very slow
 *        drift too), behind the moon, its halo and the sun's rays, so nothing
 *        in the sky ever covers them (`SKY_DEPTH`); none in high contrast
 *   <=0.1 the big friendly moon and its steady dithered halo pool (`moonRect`);
 *        on a long row the fraction shrinks so the moon never drifts under the
 *        step count
 *   0.2  far hills (a cool, light bluish haze) with a cosy cottage on the
 *        ridge, its windows lit
 *   0.35 near hills: a darker, richer green with taller rolls
 *   0.5  a whitewashed picket fence, round trees (green and autumn) and
 *        little pumpkin patches in the meadow
 *   1.0  the ground and the worn path, with grass tufts, mushrooms and fireflies,
 *        and the row: the Start_Stump, then one big Step_Pumpkin per
 *        repetition (variant by index), each lit from inside once the ghost
 *        has landed on it, with its steady warm glow and light pool, and the
 *        Reveal_Clouds floating over the reached steps
 *   1.2  a darker band of foreground grass
 * Screen-fixed edge framing (`EDGE_FRAMING`): a leafy branch from the
 * top-right corner, right of the moon (which only drifts left, away from it)
 * and above the ghost's flight, and a dark bush and a lit lantern post in the
 * bottom corners, under the row; so none covers the moon, the row, the ghost,
 * the clouds or the HUD at any offset. None in high contrast.
 *
 * The row (task 10.2, task 16): a Step_Pumpkin lights when the hop to it lands
 * (HOP_MS after the press, at once under reduced motion) and stays lit: its
 * carved face glows, a steady dithered warm glow rings it and a light pool
 * lies on the path under it. At the end every step pumpkin switches to the
 * brighter steady Glow once. A reveal appears on a big friendly Reveal_Cloud
 * over its step the moment the hop lands (`revealCloud`): the cloud and its
 * number or letter together, big and clear (bold at font scale 4, a capital
 * 28 art px tall, ink on cream), and it stays. The step count and the pixel
 * meter sit top-left on a small plate, clear of the moon and the row.
 *
 * The ghost (task 10.3), the HD ghost drawn from the logic state alone, its
 * bottom-centre anchor on whole art pixels:
 * - At rest it floats over its step (the `idle` loop, 2 changes a second).
 * - A larger Position starts the Hop in the same render, with the boing: the
 *   anticipation squash at once, the take-off stretch, then the apex and fall
 *   poses along `hopPath` on an arc, and the landing squash and rebound. Pose
 *   timings come from `HD_GHOST_ANIM_SPECS`; the clock is the state's
 *   `hopClockMs`. A press in mid-air re-aims the hop from the drawn position.
 * - A landing leaves a star puff: a fan of `starParticle` stars that fly out in
 *   whole pixels and are gone within STAR_PUFF_MS; the whole puff changes look
 *   only on its appearance, one `STAR_PUFF_ANIM` step and its end (no flash).
 * - After each 10 s without a press the ghost waves (pose changes only, 3 a
 *   second); the next press ends the wave; never during the celebration.
 * - The finale: the final landing glows every step pumpkin, the ghost flies
 *   one happy loop (within HAPPY_LOOP_MS, inside the TV) and floats over the
 *   last step; the jingle plays once; the console's completion dialog follows
 *   when the logic is ready for the summary, with the ghost still drawn under it.
 * - A soft dithered `ink` shadow lies on the top of the step under the ghost
 *   (`crownShadow`) and shrinks while the ghost is high; it is gone over
 *   the gaps between steps (none in high contrast).
 * Sound: the boing (`boingTone`, a pitch glide) and the jingle (`playPhrase`)
 * from `soundCues`, only through the shared beep player, which plays at the
 * console's volume and reports each sound so the microphone is ignored during
 * it plus 150 ms. No AudioContext of its own, no music.
 *
 * High contrast: the game palette's HC mapping (the sky and props collapse to
 * black with white/orange silhouettes), no halo, night clouds, hills, cottage,
 * trees, pumpkin patches, framing, glows, light pools, fireflies, shadow,
 * foreground blades or dither; a plain path, one white moon face, a white
 * stump, orange step pumpkins with black faces that turn hcAccent when lit;
 * the Reveal_Clouds white with black text, and the count white on black.
 * Day (the console's `theme` is `day`): the same world in the day palette
 * (`GAME_DAY_PALETTE`) and the day's own tiles (`DAY_WORLD`): a blue sky
 * with no stars, the friendly sun and its steady rays where the moon and its
 * halo are, white clouds, hazy far hills, the cottage with sky in its
 * windows, sunlit trees and butterflies where the fireflies are. Before it is
 * lit a step pumpkin is pale and sun-washed; lit, it is bright orange with its
 * face aglow, its warm ring and pool, as at night. The theme is read every
 * frame: a switch swaps the textures (each look generated once, on its first
 * use) and changes nothing else, so a run goes on where it was.
 *
 * Reduced motion: no star twinkle, no firefly drift, a one-frame View_Offset
 * jump, reveals at once; the ghost does not float, a hop is a one-frame move,
 * no star puff, a static wave pose, and the celebration is one static happy
 * pose with the glowing pumpkins; boing, lighting, glow, reveals and jingle stay.
 */

const VIEW_W = 320;
const SKY_H = ROW_METRICS.groundY; // the sky fills down to the ground line

const KEY = 'ghost-hop';

// Parallax fractions, far to near (the moon's comes from `moonRect`).
const FRACTION = {
  sky: 0,
  clouds: 0.06,
  farHills: 0.2,
  nearHills: 0.35,
  mid: 0.5,
  fireflies: 0.8,
  ground: 1,
  foreground: 1.2,
} as const;

// Draw order of the row (above the path at 10 and the ground details at 11), the ghost and the HUD.
// The fireflies (parallax 0.8) fly behind the row, so they never cross a step or a cloud.
const DEPTH = {
  pool: 10.5,
  firefly: 10.8,
  /** The lit step's steady glow ring, behind the step. */
  halo: 11.2,
  step: 11.5,
  shadow: 11.55,
  /** The Reveal_Clouds float behind the ghost, which may fly in front of one. */
  cloud: 12.4,
  ghost: 13,
  puff: 13.5,
  /** The branch: over the far layers and the row's depth band (it never meets the row). */
  branch: 12.6,
  /** The bush and the lantern: over the foreground grass. */
  framing: 15,
  hud: 20,
} as const;

/** A new Reveal_Cloud appears this far below its place and settles up into it over CLOUD_SETTLE_MS. */
const CLOUD_SETTLE_PX = 3;
const CLOUD_SETTLE_MS = 200;

/** A lit step's light pool: centred under the step, its bright core row a little above the step's foot. */
const POOL_W = NIGHT_WORLD.lightPool.rows[0]?.length ?? 0;
const POOL_CORE_ROW = NIGHT_WORLD.lightPool.rows.length - 4;
/** A lit step's glow ring: centred on the step's body, a little below the footprint's middle (the stem is on top). */
const HALO_W = NIGHT_WORLD.stepHalo.rows[0]?.length ?? 0;
const HALO_H = NIGHT_WORLD.stepHalo.rows.length;
const HALO_DROP = 3;

// The pixel meter: caps and cells from the console sprite kit.
const CAP_W = SPRITES.progressCapLeft.rows[0]?.length ?? 0;
const METER_INNER_W = PROGRESS_HUD.meter.w - 2 * CAP_W;
const METER_H = PROGRESS_HUD.meter.h;

// Band periods for world-placed repeats (trees, pumpkin patches, ground details, fireflies, the cottage).
const TREE_PERIOD = 136;
const PATCH_PERIOD = 136;
/** The pumpkin patches sit half way between two trees. */
const PATCH_OFFSET = 62;
const DETAIL_PERIOD = 58;
const FIREFLY_PERIOD = 92;
const COTTAGE_PERIOD = 224;
/** The mid band stands on the meadow's far edge: trees and patches sink a few rows behind the grass. */
const TREE_Y = 122;
const PATCH_Y = 166;
const COTTAGE_Y = 110;

// Drifting clouds: own slow horizontal drift (whole pixels), plus a little parallax.
const CLOUD_SPAN = 400;
/** Cloud drift in art px per ms: ~4 px/s, very slow; a position move, never a brightness change. */
const CLOUD_DRIFT = 0.004;
/** Each cloud: sprite index and a resting world x / y in the upper sky. */
const CLOUD_PLACEMENTS: ReadonlyArray<{ readonly sprite: number; readonly worldX: number; readonly y: number }> = [
  { sprite: 0, worldX: 18, y: 30 },
  { sprite: 1, worldX: 150, y: 52 },
  { sprite: 2, worldX: 250, y: 24 },
  { sprite: 1, worldX: 336, y: 62 },
];

// ---- the ghost's motion: whole art px, pose timings from the AnimSpecs ----

const GHOST_HALF = HD_GHOST_SIZE / 2;
/** One pose of a one-shot Pose_Sequence, in ms. */
const poseMs = (spec: AnimSpec): number => 1000 / spec.fps;
/** The anticipation squash, then the take-off stretch (hopUp frames 1 and 2). */
const SQUASH_MS = poseMs(HD_GHOST_ANIM_SPECS.hopUp);
const TAKEOFF_MS = 2 * SQUASH_MS;
/** The apex pose, then the fall (hopAir frames 1 and 2). */
const AIR_POSE_MS = poseMs(HD_GHOST_ANIM_SPECS.hopAir);
/** The landing squash, then the rebound (land frames 1 and 2), then rest. */
const LAND_POSE_MS = poseMs(HD_GHOST_ANIM_SPECS.land);
const LAND_MS = 2 * LAND_POSE_MS;
/** The happy loop's four poses (happyLoop frames 1-4), from the final landing squash on. */
const LOOP_POSE_MS = poseMs(HD_GHOST_ANIM_SPECS.happyLoop);
const LOOP_MS = Math.min(HAPPY_LOOP_MS, 4 * LOOP_POSE_MS);
const LOOP_START_MS = HOP_MS + LAND_POSE_MS;
/** The wave's pose order (wave frames 1 hand out, 2 up, 3 high), one step per `wave` frame time. */
const WAVE_ORDER = [1, 2, 3, 2, 3, 1] as const;
/** Reduced motion: the one static wave pose and the one static happy pose. */
const WAVE_STILL = 2;
const HAPPY_STILL = 1;
/** The ghost's shadow is cast on a step's top while the ghost's centre is this close to the step's centre. */
const SHADOW_REACH = 10;
/** Height above its rest over that step (art px) from which the shadow takes its next smaller size. */
const SHADOW_STEPS: readonly number[] = [6, 16];
/** The shadow's size while the ghost flies its happy loop: one steady size. */
const LOOP_SHADOW = 1;

/** One star of a puff: it leaves the side of the hem and flies out `angle` degrees up from outward. */
interface PuffStar {
  readonly side: -1 | 1;
  readonly angle: number;
  readonly dist: number;
  /** The `starParticle` frame it starts on; one STAR_PUFF_ANIM step later it shows the next. */
  readonly phase: number;
}
function fan(stars: ReadonlyArray<Omit<PuffStar, 'side'>>): readonly PuffStar[] {
  return ([-1, 1] as const).flatMap((side) => stars.map((s) => ({ ...s, side })));
}
/** Six stars on a landing; eight on the final landing. */
const PUFF_STARS = fan([
  { angle: -10, dist: 11, phase: 1 },
  { angle: 30, dist: 17, phase: 2 },
  { angle: 65, dist: 15, phase: 1 },
]);
const FINAL_PUFF_STARS = fan([
  { angle: -10, dist: 11, phase: 1 },
  { angle: 25, dist: 18, phase: 2 },
  { angle: 55, dist: 20, phase: 2 },
  { angle: 85, dist: 16, phase: 1 },
]);
const STAR_POOL = 2 * FINAL_PUFF_STARS.length;
/** Where the stars leave the hem, from the ghost's bottom centre. */
const PUFF_HEM_DX = 13;
const PUFF_HEM_DY = 3;
/** The stars sink this far by the end, so each flies a small arc. */
const PUFF_SINK = 3;
const PUFF_STEP_MS = 1000 / STAR_PUFF_ANIM.fps;
const PUFF_HALF = Math.floor((NIGHT_WORLD.starParticle[0]?.rows.length ?? 1) / 2);

/** A hop being drawn: from the ghost's drawn bottom centre to the rest over the new step (world px). */
interface HopTrack {
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  /** Re-aimed in mid-air: no take-off squash, a lower arc. */
  readonly airborne: boolean;
}

/** The ghost as drawn this frame: bottom centre (world px) and frame. */
interface GhostPose {
  readonly x: number;
  readonly y: number;
  readonly anim: HdGhostAnim;
  readonly frame: number;
}

/** A star puff on the row: the landing point (world px) and its start (scene time). */
interface Puff {
  readonly x: number;
  readonly y: number;
  readonly start: number;
  readonly stars: readonly PuffStar[];
}

/** The ghost's anims that get textures (carry is CANDLE KEEPER's). */
const GHOST_ANIMS: readonly HdGhostAnim[] = ['idle', 'hopUp', 'hopAir', 'land', 'wave', 'happyLoop'];

/** 4x4 ordered (Bayer) matrix, values 0..15, for the sky gradient. */
const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
function bayer4(x: number, y: number): number {
  return BAYER4[y & 3]![x & 3]!;
}

/** Game sprite characters of the night-sky ramp, zenith (dark) to horizon (light). */
const NIGHT_TONES = ['z', '1', '2', '3'] as const;

/**
 * The night sky as one 320 x SKY_H sprite: an ordered-dither vertical gradient
 * across the four night-ramp tones, darkest at the zenith. Only night-ramp
 * characters, so high contrast collapses the whole sky to black with no dither.
 */
function buildSky(): Sprite {
  const rows: string[] = [];
  for (let y = 0; y < SKY_H; y++) {
    const pos = (y / (SKY_H - 1)) * (NIGHT_TONES.length - 1);
    const lo = Math.min(NIGHT_TONES.length - 1, Math.floor(pos));
    const hi = Math.min(NIGHT_TONES.length - 1, lo + 1);
    const frac = pos - lo;
    const lower = NIGHT_TONES[lo]!;
    const upper = NIGHT_TONES[hi]!;
    let row = '';
    for (let x = 0; x < VIEW_W; x++) {
      row += bayer4(x, y) / 16 < frac ? upper : lower;
    }
    rows.push(row);
  }
  return { rows };
}

/** Fixed small stars (1 px) across the upper sky; they never scroll. */
const SMALL_STARS: ReadonlyArray<readonly [number, number]> = [
  [18, 20], [40, 12], [64, 30], [88, 18], [110, 40], [132, 14], [150, 54],
  [176, 24], [198, 46], [214, 16], [236, 60], [262, 28], [286, 48], [304, 22],
  [52, 70], [96, 86], [140, 96], [184, 78], [228, 100], [274, 84], [30, 108], [120, 122],
];

/** Fixed bright stars that twinkle (slow, 2-frame); they never scroll. */
const TWINKLE_STARS: ReadonlyArray<readonly [number, number]> = [
  [46, 34], [128, 58], [206, 36], [292, 72],
];

/** A world-placed repeating item that scrolls at a parallax fraction. */
interface BandItem {
  readonly obj: Phaser.GameObjects.Image;
  readonly worldX: number;
  readonly baseY: number;
  readonly phase: number;
  /** A firefly's butterfly kind by day (index into `DAY_WORLD.butterflies`). */
  readonly kind?: number;
}

/** How many butterfly kinds fly by day. */
const BUTTERFLY_KINDS = DAY_WORLD.butterflies.length;

/** The theme part of a look (high contrast draws the night's high-contrast art). */
function themeOf(look: GameLook): 'night' | 'day' {
  return look === 'day' ? 'day' : 'night';
}

/** One Step_Pumpkin of the row with its glow ring, light pool and (once shown) Reveal_Cloud. */
interface RowStep {
  readonly index: number;
  readonly pumpkin: Phaser.GameObjects.Image;
  readonly halo: Phaser.GameObjects.Image;
  readonly pool: Phaser.GameObjects.Image;
  cloud: Phaser.GameObjects.Image | null;
}

const STEP_LOOKS: readonly StepLook[] = ['unlit', 'lit', 'glow'];

class GhostHopScene extends Phaser.Scene {
  private readonly getState: () => GhostHopState;
  private readonly getViewSettings: () => ViewSettings;

  // Look-dependent objects, swapped between the night, `:day` and `:hc` textures.
  private readonly skinned: Array<{ obj: Phaser.GameObjects.Components.Texture & Phaser.GameObjects.GameObject; base: string }> =
    [];

  private sky?: Phaser.GameObjects.Image;
  private halo?: Phaser.GameObjects.Image;
  private moon?: Phaser.GameObjects.Image;
  private farHills?: Phaser.GameObjects.TileSprite;
  private nearHills?: Phaser.GameObjects.TileSprite;
  private fence?: Phaser.GameObjects.TileSprite;
  private groundFill?: Phaser.GameObjects.TileSprite;
  private groundSurface?: Phaser.GameObjects.TileSprite;
  private path?: Phaser.GameObjects.TileSprite;
  private foreground?: Phaser.GameObjects.TileSprite;
  private branch?: Phaser.GameObjects.Image;
  private bush?: Phaser.GameObjects.Image;
  private lantern?: Phaser.GameObjects.Image;
  private ghost?: Phaser.GameObjects.Image;
  private ghostShadow?: Phaser.GameObjects.Image;
  private starPool: Phaser.GameObjects.Image[] = [];
  private puffs: Puff[] = [];
  private smallStars: Phaser.GameObjects.Image[] = [];
  private twinkleStars: Phaser.GameObjects.Image[] = [];
  private clouds: Array<{ readonly obj: Phaser.GameObjects.Image; readonly worldX: number; readonly w: number }> = [];
  private cottages: BandItem[] = [];
  private trees: BandItem[] = [];
  private patches: BandItem[] = [];
  private details: BandItem[] = [];
  private fireflies: BandItem[] = [];

  // The row.
  private stump?: Phaser.GameObjects.Image;
  private row: RowStep[] = [];
  /** Steps whose hop has landed (their pumpkins are lit), 0..count. */
  private landed = 0;
  /** Scene time each step's hop landed, by index; -Infinity when it was already reached. */
  private landedAt: number[] = [];
  private lastPosition = 0;
  private runReveal: GhostHopState['reveal'] = 'none';
  private runLanguage: GhostHopState['language'] = 'en';

  // The ghost.
  /** The Position the ghost was last drawn hopping to or resting at. */
  private ghostPosition = 0;
  /** The ghost's drawn bottom centre last frame (world px), where a new hop starts. */
  private ghostX = 0;
  private ghostY = 0;
  private hop: HopTrack | null = null;
  /** The hop clock last frame (-1 right after a new hop), to see the landing frame. */
  private prevHopClock = 0;
  /** The state drawn last frame, for the sound cues; null until a run is drawn. */
  private prevState: GhostHopState | null = null;
  private jinglePlayed = false;

  // The progress display.
  private hudPlate?: Phaser.GameObjects.Graphics;
  private hudIcon?: Phaser.GameObjects.Image;
  private hudCount?: Phaser.GameObjects.Image;
  private meterCapLeft?: Phaser.GameObjects.Image;
  private meterCapRight?: Phaser.GameObjects.Image;
  private meterTrough?: Phaser.GameObjects.TileSprite;
  private meterFill?: Phaser.GameObjects.TileSprite;
  private hudFrameKey = '';

  private layout: RowLayout = rowLayout(1);
  private count = 1;

  // View_Offset tracking (whole pixels).
  private offset = 0;
  private scrollFrom = 0;
  private scrollTarget = 0;
  private scrollStart = 0;
  /** A scroll that starts while another is still moving eases out (no restart from rest). */
  private scrollEaseOut = false;

  /** The look drawn now: night, day or high contrast (`gameLook` of the view settings). */
  private look: GameLook = 'night';
  /** Every texture's sprite per look, so a look's textures are generated on its first use. */
  private readonly builders = new Map<string, (look: GameLook) => Sprite>();
  private ready = false;

  constructor(args: {
    getState: () => GhostHopState;
    soundVolume: number;
    getViewSettings: () => ViewSettings;
  }) {
    super('ghost-hop-scene');
    this.getState = args.getState;
    this.getViewSettings = args.getViewSettings;
  }

  create(): void {
    const vs = this.getViewSettings();
    this.look = gameLook(vs);
    this.registerTextures();

    const state = this.getState();
    this.layout = rowLayout(state.steps);
    this.count = this.layout.count;

    this.sky = this.add.image(0, 0, this.tex('sky')).setOrigin(0, 0).setDepth(0);
    this.track(this.sky, 'sky');

    for (const [x, y] of SMALL_STARS) {
      const star = this.add.image(x, y, this.tex('starSmall')).setOrigin(0, 0).setDepth(1);
      this.track(star, 'starSmall');
      this.smallStars.push(star);
    }
    for (const [x, y] of TWINKLE_STARS) {
      const star = this.add.image(x, y, this.tex('twinkle0')).setOrigin(0.5, 0.5).setDepth(1);
      this.twinkleStars.push(star);
    }

    const halo = moonHaloRect(this.layout, 0);
    this.halo = this.add.image(halo.x, halo.y, this.tex('moonHalo')).setOrigin(0, 0).setDepth(SKY_DEPTH.halo);
    for (let i = 0; i < CLOUD_PLACEMENTS.length; i++) {
      const place = CLOUD_PLACEMENTS[i]!;
      const name = `cloud${place.sprite}`;
      // Behind the moon's face (over its halo only), so no cloud ever covers the disc.
      const obj = this.add.image(0, place.y, this.tex(name)).setOrigin(0, 0).setDepth(SKY_DEPTH.clouds);
      this.track(obj, name);
      this.clouds.push({ obj, worldX: place.worldX, w: obj.width });
    }
    const moon = moonRect(this.layout, 0);
    this.moon = this.add.image(moon.x, moon.y, this.tex('moon')).setOrigin(0, 0).setDepth(SKY_DEPTH.moon);
    this.track(this.moon, 'moon');

    this.farHills = this.tile(0, 104, VIEW_W, 96, 'farHills', 4);
    // A cosy cottage on the far ridge, its windows lit (its base hidden behind the near hills).
    for (let i = 0; i < 2; i++) {
      const obj = this.add.image(0, COTTAGE_Y, this.tex('cottage')).setOrigin(0, 0).setDepth(4.5);
      this.track(obj, 'cottage');
      this.cottages.push({ obj, worldX: 60 + i * COTTAGE_PERIOD, baseY: COTTAGE_Y, phase: 0 });
    }
    this.nearHills = this.tile(0, 136, VIEW_W, 64, 'nearHills', 5);
    this.fence = this.tile(0, 166, VIEW_W, 23, 'fence', 6);

    // Round trees and little pumpkin patches in the meadow, behind the row.
    const treeCount = Math.ceil(VIEW_W / TREE_PERIOD) + 2;
    for (let i = 0; i < treeCount; i++) {
      const name = i % 2 === 0 ? 'tree0' : 'tree1';
      const obj = this.add.image(0, TREE_Y, this.tex(name)).setOrigin(0, 0).setDepth(7);
      this.track(obj, name);
      this.trees.push({ obj, worldX: i * TREE_PERIOD, baseY: TREE_Y, phase: 0 });
    }
    const patchCount = Math.ceil(VIEW_W / PATCH_PERIOD) + 2;
    for (let i = 0; i < patchCount; i++) {
      const obj = this.add.image(0, PATCH_Y, this.tex('pumpkinPatch')).setOrigin(0, 0).setDepth(6.5);
      this.track(obj, 'pumpkinPatch');
      this.patches.push({ obj, worldX: PATCH_OFFSET + i * PATCH_PERIOD, baseY: PATCH_Y, phase: 0 });
    }

    this.groundFill = this.tile(0, 184, VIEW_W, 56, 'groundFill', 8);
    this.groundSurface = this.tile(0, 176, VIEW_W, 16, 'ground', 9);
    this.path = this.tile(0, 199, VIEW_W, 8, 'path', 10);

    // Scattered ground details (grass tufts and mushrooms) on the path layer.
    const detailSprites = ['tuft0', 'tuft1', 'mushroom0', 'mushroom1', 'tuft0'];
    const detailCount = Math.ceil(VIEW_W / DETAIL_PERIOD) + 2;
    for (let i = 0; i < detailCount; i++) {
      const name = detailSprites[i % detailSprites.length]!;
      const isMushroom = name.startsWith('mushroom');
      const obj = this.add.image(0, 190, this.tex(name)).setOrigin(0, 1).setDepth(11);
      this.track(obj, name);
      this.details.push({ obj, worldX: 24 + i * DETAIL_PERIOD, baseY: isMushroom ? 207 : 194, phase: 0 });
    }

    // Fireflies at night, butterflies by day, on the same band.
    const fireflyCount = Math.ceil(VIEW_W / FIREFLY_PERIOD) + 2;
    for (let i = 0; i < fireflyCount; i++) {
      const kind = i % BUTTERFLY_KINDS;
      const obj = this.add.image(0, 0, this.tex(`fly${kind}:0`)).setOrigin(0.5, 0.5).setDepth(DEPTH.firefly);
      this.fireflies.push({
        obj,
        worldX: 40 + i * FIREFLY_PERIOD,
        baseY: 146 + ((i * 37) % 42),
        phase: (i * 1.7) % (Math.PI * 2),
        kind,
      });
    }

    this.ghostShadow = this.add.image(0, 0, this.tex('shadow:start:0')).setOrigin(0, 0).setDepth(DEPTH.shadow);
    this.ghost = this.add.image(0, 0, this.tex('ghost:idle:0')).setOrigin(0, 0).setDepth(DEPTH.ghost);
    for (let i = 0; i < STAR_POOL; i++) {
      const star = this.add.image(0, 0, this.tex('puff0')).setOrigin(0, 0).setDepth(DEPTH.puff);
      this.starPool.push(star.setVisible(false));
    }

    this.foreground = this.tile(0, 229, VIEW_W, 7, 'foregroundGrass', 14);

    // Edge framing (screen-fixed, at its EDGE_FRAMING rects): a branch from the top-right, right of
    // the moon and above the ghost's flight; a bush and a lantern in the bottom corners, under the row.
    const { branch, bush, lantern } = EDGE_FRAMING;
    this.branch = this.add.image(branch.x, branch.y, this.tex('branch')).setOrigin(0, 0).setDepth(DEPTH.branch);
    this.track(this.branch, 'branch');
    this.bush = this.add.image(bush.x, bush.y, this.tex('foregroundBush')).setOrigin(0, 0).setDepth(DEPTH.framing);
    this.track(this.bush, 'foregroundBush');
    this.lantern = this.add.image(lantern.x, lantern.y, this.tex('lanternPost')).setOrigin(0, 0).setDepth(DEPTH.framing);
    this.track(this.lantern, 'lanternPost');

    this.stump = this.add.image(0, 0, this.tex('stump')).setOrigin(0, 0).setDepth(DEPTH.step);
    this.track(this.stump, 'stump');
    this.buildRow();
    this.buildHud();

    this.applyLook(this.look);

    const now = this.game.loop.time;
    this.startRun(state, now, vs, false);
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
    // A new run (play again, or a new target): draw it at once from the Start_Stump.
    if (
      state.steps !== this.count ||
      state.position < this.lastPosition ||
      state.reveal !== this.runReveal ||
      state.language !== this.runLanguage
    ) {
      this.startRun(state, time, vs, true);
    }
    this.lastPosition = state.position;

    const target = cameraOffset(this.layout, state.position);
    if (vs.reducedMotion) {
      this.offset = target;
      this.scrollTarget = target;
      this.scrollFrom = target;
    } else {
      if (target !== this.scrollTarget) {
        // Re-aimed while still moving: ease out from where the view is, so the
        // scroll keeps going instead of starting again from rest.
        this.scrollEaseOut = this.offset !== this.scrollTarget;
        this.scrollFrom = this.offset;
        this.scrollTarget = target;
        this.scrollStart = time;
      }
      const t = clamp01((time - this.scrollStart) / SCROLL_MS);
      const eased = this.scrollEaseOut ? 1 - (1 - t) * (1 - t) * (1 - t) : t * t * (3 - 2 * t);
      this.offset = Math.round(this.scrollFrom + (this.scrollTarget - this.scrollFrom) * eased);
    }

    this.draw(state, time, vs);

    // The boing of a hop and the finale's jingle, in the same render that starts them.
    const prev = this.prevState;
    this.prevState = state;
    if (prev !== null && prev !== state) this.playCues(prev, state);
  }

  /**
   * Plays the sounds of one update through the shared beep player only (one
   * limiter; each sound reported through `onSound`, so the console ignores the
   * microphone for it plus 150 ms). The console keeps the player at the live
   * volume setting (`soundVolume` is its value when the scene was mounted), and
   * the player plays nothing at volume 0. Kept under reduced motion.
   */
  private playCues(prev: GhostHopState, next: GhostHopState): void {
    const cues = soundCues(prev, next);
    const jingle = cues.jingle && !this.jinglePlayed;
    if (!cues.boing && !jingle) return;
    const player = getSharedBeepPlayer();
    if (cues.boing) playGameBeep(player, 'boing', boingTone(next.position));
    if (jingle) {
      this.jinglePlayed = true;
      playGamePhrase(player, 'jingle', GHOST_HOP_JINGLE);
    }
  }

  /**
   * Begin drawing a run: the row for its step count, every step pumpkin unlit
   * and no cloud (or, for a scene created mid-run, the reached steps already
   * lit with their clouds), and the view on its target at once.
   */
  private startRun(state: GhostHopState, time: number, vs: ViewSettings, fresh: boolean): void {
    if (state.steps !== this.count || this.row.length === 0) {
      this.layout = rowLayout(state.steps);
      this.count = this.layout.count;
      this.buildRow();
    }

    this.runReveal = state.reveal;
    this.runLanguage = state.language;
    this.lastPosition = state.position;
    this.landed = 0;
    this.landedAt = [];
    for (const item of this.row) {
      item.cloud?.destroy();
      item.cloud = null;
    }
    // A scene that starts mid-run shows the steps already reached as reached.
    if (!fresh) this.advanceLanded(state, vs, Number.NEGATIVE_INFINITY);

    this.offset = cameraOffset(this.layout, state.position);
    this.scrollFrom = this.offset;
    this.scrollTarget = this.offset;
    this.scrollStart = time - SCROLL_MS;
    this.scrollEaseOut = false;

    // The ghost rests at the Position, with no hop, puff or sound carried over.
    this.ghostPosition = this.clampPosition(state.position);
    const rest = this.restPoint(this.ghostPosition);
    this.ghostX = rest.x;
    this.ghostY = rest.y;
    this.hop = null;
    this.prevHopClock = state.hopClockMs;
    this.puffs = [];
    this.prevState = state;
    // A scene that starts after the final hop landed does not play the jingle late.
    this.jinglePlayed = !fresh && state.celebrationMs >= HOP_MS;
  }

  private clampPosition(position: number): number {
    return Math.min(this.count, Math.max(0, Math.floor(position)));
  }

  /** The resting ghost's bottom centre over step `p` (world px). */
  private restPoint(p: number): { readonly x: number; readonly y: number } {
    const rect = this.layout.ghostRest[p] ?? this.layout.ghostRest[0]!;
    return { x: rect.x + GHOST_HALF, y: rect.y + rect.h };
  }

  /** Light the steps whose hop has landed; the hop to `position` lands at HOP_MS. */
  private advanceLanded(state: GhostHopState, vs: ViewSettings, at: number): void {
    const p = Math.min(this.count, Math.max(0, Math.floor(state.position)));
    const arrived = vs.reducedMotion || state.hopClockMs >= HOP_MS;
    const target = p === 0 ? 0 : arrived ? p : p - 1;
    for (let i = this.landed + 1; i <= target; i++) this.landedAt[i] = at;
    this.landed = Math.max(this.landed, target);
  }

  // ---- texture registration -------------------------------------------------

  private tex(name: string): string {
    return `${KEY}:${name}${lookKeySuffix(this.look)}`;
  }

  private track(
    obj: Phaser.GameObjects.Components.Texture & Phaser.GameObjects.GameObject,
    base: string,
  ): void {
    this.skinned.push({ obj, base });
  }

  private tile(
    x: number,
    y: number,
    w: number,
    h: number,
    name: string,
    depth: number,
  ): Phaser.GameObjects.TileSprite {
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
    this.textures.generate(key, {
      data,
      palette: palette as unknown as Phaser.Types.Create.Palette,
      pixelWidth: 1,
    });
  }

  private registerTextures(): void {
    const sky = buildSky();
    const reg = (name: string, sprite: Sprite): void => this.regLooks(name, () => sprite);
    // A sprite with its own day version (the night one in high contrast, which collapses it).
    const regDay = (name: string, night: Sprite, day: Sprite): void =>
      this.regLooks(name, (look) => (look === 'day' ? day : night));
    const hc = (look: GameLook): boolean => look === 'highContrast';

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
    reg('fence', NIGHT_WORLD.fence);
    regDay('tree0', NIGHT_WORLD.trees[0]!, DAY_WORLD.trees[0]!);
    regDay('tree1', NIGHT_WORLD.trees[1]!, DAY_WORLD.trees[1]!);
    reg('pumpkinPatch', NIGHT_WORLD.pumpkinPatch);
    reg('branch', NIGHT_WORLD.branch);
    reg('foregroundBush', NIGHT_WORLD.foregroundBush);
    reg('lanternPost', NIGHT_WORLD.lanternPost);
    reg('groundFill', NIGHT_WORLD.groundFill);
    reg('ground', NIGHT_WORLD.ground);
    this.regLooks('path', (look) => pathSprite(hc(look)));
    reg('foregroundGrass', NIGHT_WORLD.foregroundGrass);
    reg('tuft0', NIGHT_WORLD.grassTufts[0]!);
    reg('tuft1', NIGHT_WORLD.grassTufts[1]!);
    reg('mushroom0', NIGHT_WORLD.mushrooms[0]!);
    reg('mushroom1', NIGHT_WORLD.mushrooms[1]!);
    for (let kind = 0; kind < BUTTERFLY_KINDS; kind++) {
      for (let frame = 0; frame < 2; frame++) {
        regDay(`fly${kind}:${frame}`, NIGHT_WORLD.firefly[frame]!, DAY_WORLD.butterflies[kind]![frame]!);
      }
    }
    for (const anim of GHOST_ANIMS) {
      HD_GHOST[anim].forEach((sprite, i) => this.regLooks(`ghost:${anim}:${i}`, (look) => hdGhostSprite(sprite, hc(look))));
    }
    HD_GHOST_SHADOWS.forEach((_, size) => {
      reg(`shadow:start:${size}`, crownShadow(stumpSprite(false), size));
      NIGHT_WORLD.stepUnlit.forEach((step, v) => reg(`shadow:step${v}:${size}`, crownShadow(step, size)));
    });
    NIGHT_WORLD.starParticle.forEach((sprite, i) => reg(`puff${i}`, sprite));
    this.regLooks('stump', (look) => stumpSprite(hc(look)));
    NIGHT_WORLD.stepUnlit.forEach((_, v) => {
      for (const step of STEP_LOOKS) {
        this.regLooks(`step${v}:${step}`, (look) => stepPumpkinSprite(v, step, hc(look), themeOf(look)));
      }
    });
    this.regLooks('pumpkinLit', (look) => pumpkinSprite('lit', hc(look)));
    reg('lightPool', NIGHT_WORLD.lightPool);
    reg('glowPool', NIGHT_WORLD.glowPool);
    reg('stepHalo', NIGHT_WORLD.stepHalo);
    reg('meterCapLeft', SPRITES.progressCapLeft);
    reg('meterCapRight', SPRITES.progressCapRight);
    reg('meterEmpty', SPRITES.progressCellEmpty);
    reg('meterFull', SPRITES.progressCellFull);
  }

  /** The texture of the Reveal_Cloud for `text` (a letter, a number or an animal), generated on first use (white with black text in HC). */
  private cloudTex(text: string): string {
    const name = `cloud:${text}`;
    this.regLooks(name, (look) => revealCloud(text, true, look === 'highContrast'));
    return this.tex(name);
  }

  /** The texture of the step count `text`, generated on first use (cream; white in HC). */
  private countTex(text: string): string {
    const name = `count:${text}`;
    this.regLooks(name, () => tightTextSprite(text, 'c', 2));
    return this.tex(name);
  }

  /**
   * Draw in `look` from now on: generate its textures the first time, swap
   * every look-dependent object, hide the glows and the atmosphere in high
   * contrast and the stars by day. Nothing of the run changes.
   */
  private applyLook(look: GameLook): void {
    this.look = look;
    for (const name of this.builders.keys()) this.generate(name, look);
    const highContrast = look === 'highContrast';
    this.cameras.main.setBackgroundColor(lookToInt('nightDeep', look));
    for (const { obj, base } of this.skinned) obj.setTexture(this.tex(base));
    // No stars by day (the row, the clouds, the twinkles and the fireflies pick their texture in `draw`).
    for (const star of [...this.smallStars, ...this.twinkleStars]) star.setVisible(look !== 'day');
    this.halo?.setVisible(!highContrast);
    for (const ff of this.fireflies) ff.obj.setVisible(!highContrast);
    // Atmospheric and framing layers drop out in high contrast (silhouettes only, no dither).
    for (const cloud of this.clouds) cloud.obj.setVisible(!highContrast);
    this.farHills?.setVisible(!highContrast);
    this.nearHills?.setVisible(!highContrast);
    for (const item of [...this.cottages, ...this.trees, ...this.patches]) item.obj.setVisible(!highContrast);
    this.branch?.setVisible(!highContrast);
    this.bush?.setVisible(!highContrast);
    this.lantern?.setVisible(!highContrast);
    // The foreground blades are decoration; in high contrast the ground stays one calm band.
    this.foreground?.setVisible(!highContrast);
    this.hudFrameKey = '';
  }

  // ---- the row and the progress display -------------------------------------

  /** One Step_Pumpkin, glow ring and light pool per step of the current layout. */
  private buildRow(): void {
    for (const item of this.row) {
      item.pumpkin.destroy();
      item.halo.destroy();
      item.pool.destroy();
      item.cloud?.destroy();
    }
    this.row = [];
    for (let i = 1; i <= this.layout.count; i++) {
      const pumpkin = this.add.image(0, 0, this.tex(`step${stepVariant(i)}:unlit`)).setOrigin(0, 0).setDepth(DEPTH.step);
      const halo = this.add.image(0, 0, this.tex('stepHalo')).setOrigin(0, 0).setDepth(DEPTH.halo).setVisible(false);
      const pool = this.add.image(0, 0, this.tex('lightPool')).setOrigin(0, 0).setDepth(DEPTH.pool).setVisible(false);
      this.row.push({ index: i, pumpkin, halo, pool, cloud: null });
    }
  }

  /** The step count's plate, pumpkin icon, count and pixel meter (screen-fixed). */
  private buildHud(): void {
    const { icon, count, meter } = PROGRESS_HUD;
    this.hudPlate = this.add.graphics().setDepth(DEPTH.hud);
    this.hudIcon = this.add.image(icon.x, icon.y, this.tex('pumpkinLit')).setOrigin(0, 0).setDepth(DEPTH.hud + 1);
    this.track(this.hudIcon, 'pumpkinLit');
    this.hudCount = this.add.image(count.x, count.y, this.countTex(progressCountText(0, 1))).setOrigin(0, 0);
    this.hudCount.setDepth(DEPTH.hud + 1);
    this.meterCapLeft = this.add.image(meter.x, meter.y, this.tex('meterCapLeft')).setOrigin(0, 0).setDepth(DEPTH.hud + 1);
    this.track(this.meterCapLeft, 'meterCapLeft');
    this.meterTrough = this.add
      .tileSprite(meter.x + CAP_W, meter.y, METER_INNER_W, METER_H, this.tex('meterEmpty'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud + 1);
    this.track(this.meterTrough, 'meterEmpty');
    this.meterFill = this.add
      .tileSprite(meter.x + CAP_W, meter.y, METER_INNER_W, METER_H, this.tex('meterFull'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud + 2);
    this.track(this.meterFill, 'meterFull');
    this.meterCapRight = this.add
      .image(meter.x + CAP_W + METER_INNER_W, meter.y, this.tex('meterCapRight'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud + 1);
    this.track(this.meterCapRight, 'meterCapRight');
  }

  /**
   * The plate behind the progress display: an `ink` line, a 1-px bevel lit on
   * the top-left, an `indigoDeep` fill (cream text on indigoDeep is a TEXT_PAIRS
   * pair). As wide as this run's widest count. High contrast: a white frame on
   * black, and a white frame around the meter so its length shows.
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
    const { x, y, h } = { x: bounds.x, y: bounds.y, h: bounds.h };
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

  // ---- per-frame draw --------------------------------------------------------

  private draw(state: GhostHopState, time: number, vs: ViewSettings): void {
    const px = (fraction: number): number => Math.round(this.offset * fraction);

    // Stars twinkle (slow); small stars are steady.
    const twinkleFrame = frameAt(STAR_TWINKLE_ANIM, time, vs.reducedMotion);
    const twinkleKey = this.tex(twinkleFrame >= 1 ? 'twinkle1' : 'twinkle0');
    for (const star of this.twinkleStars) {
      if (star.texture.key !== twinkleKey) star.setTexture(twinkleKey);
    }

    // The moon drifts left with the view (never right of its rest, so never under the branch).
    const moon = moonRect(this.layout, this.offset);
    const halo = moonHaloRect(this.layout, this.offset);
    this.moon?.setPosition(moon.x, moon.y);
    this.halo?.setPosition(halo.x, halo.y);

    // Clouds drift slowly on their own (whole pixels), plus a little parallax; none in high contrast.
    const cloudScroll = px(FRACTION.clouds) + (vs.reducedMotion ? 0 : Math.round(time * CLOUD_DRIFT));
    for (const cloud of this.clouds) {
      const base = (((cloud.worldX - cloudScroll) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN;
      const x = base < VIEW_W ? base : base - CLOUD_SPAN;
      const visible = !vs.highContrast && x > -cloud.w && x < VIEW_W;
      cloud.obj.setVisible(visible);
      if (visible) cloud.obj.setX(x);
    }

    if (this.farHills) this.farHills.tilePositionX = px(FRACTION.farHills);
    if (this.nearHills) this.nearHills.tilePositionX = px(FRACTION.nearHills);
    if (this.fence) this.fence.tilePositionX = px(FRACTION.mid);
    if (this.groundFill) this.groundFill.tilePositionX = px(FRACTION.ground);
    if (this.groundSurface) this.groundSurface.tilePositionX = px(FRACTION.ground);
    if (this.path) this.path.tilePositionX = px(FRACTION.ground);
    if (this.foreground) this.foreground.tilePositionX = px(FRACTION.foreground);

    this.placeBand(this.cottages, px(FRACTION.farHills), COTTAGE_PERIOD, 0, false, time, vs, true);
    this.placeBand(this.trees, px(FRACTION.mid), TREE_PERIOD, 0, false, time, vs, true);
    this.placeBand(this.patches, px(FRACTION.mid), PATCH_PERIOD, 0, false, time, vs, true);
    this.placeBand(this.details, px(FRACTION.ground), DETAIL_PERIOD, 0, false, time, vs);
    this.placeBand(this.fireflies, px(FRACTION.fireflies), FIREFLY_PERIOD, 6, true, time, vs);

    this.drawGhost(state, time, vs, px(FRACTION.ground));
    this.drawPuffs(time, vs, px(FRACTION.ground));

    this.advanceLanded(state, vs, time);
    this.drawRow(state, time, vs, px(FRACTION.ground));
    this.drawHud(state, vs);
  }

  // ---- the ghost ---------------------------------------------------------------

  /**
   * The ghost, its shadow and the landing puffs. A larger Position starts a hop
   * from where the ghost is drawn now (mid-air when a hop is still running);
   * the hop lands when the state's hop clock reaches HOP_MS.
   */
  private drawGhost(state: GhostHopState, time: number, vs: ViewSettings, scroll: number): void {
    const p = this.clampPosition(state.position);
    const rest = this.restPoint(p);
    const clock = state.hopClockMs;
    if (p > this.ghostPosition) {
      const airborne = this.hop !== null && this.prevHopClock < HOP_MS;
      this.hop = { fromX: this.ghostX, fromY: this.ghostY, toX: rest.x, toY: rest.y, airborne };
      this.ghostPosition = p;
      this.prevHopClock = -1;
    }
    const hop = this.hop;
    if (hop !== null && this.prevHopClock < HOP_MS && clock >= HOP_MS && !vs.reducedMotion) {
      this.puffs.push({ x: hop.toX, y: hop.toY, start: time, stars: state.complete ? FINAL_PUFF_STARS : PUFF_STARS });
    }
    this.prevHopClock = clock;

    const pose = this.ghostPose(state, vs, rest, hop, clock);
    this.ghostX = pose.x;
    this.ghostY = pose.y;
    if (this.ghost) {
      setTex(this.ghost, this.tex(`ghost:${pose.anim}:${pose.frame}`));
      this.ghost.setPosition(pose.x - GHOST_HALF - scroll, pose.y - HD_GHOST_SIZE);
    }

    // The shadow lies on the top of the step under the ghost and shrinks while the ghost is high.
    const shadow = this.ghostShadow;
    if (shadow) {
      const q = pose.anim === 'happyLoop' ? this.count : this.stepUnder(pose.x);
      shadow.setVisible(q !== null && !vs.highContrast);
      if (q !== null && !vs.highContrast) {
        let size = pose.anim === 'happyLoop' ? LOOP_SHADOW : 0;
        const height = this.restPoint(q).y - pose.y;
        while (pose.anim !== 'happyLoop' && size < SHADOW_STEPS.length && height >= SHADOW_STEPS[size]!) size++;
        const rect = q === 0 ? this.layout.start : this.layout.steps[q - 1]!;
        setTex(shadow, this.tex(`shadow:${this.surfaceName(q)}:${size}`));
        shadow.setPosition(rect.x - scroll, rect.y);
      }
    }
  }

  /** The step (0 the Start_Stump) whose top is under a ghost centred at world `x`, or null over a gap. */
  private stepUnder(x: number): number | null {
    const { startX } = this.layout;
    const q = Math.min(this.count, Math.max(0, Math.round((x - startX) / ROW_METRICS.spacing)));
    const centre = q === 0 ? startX : this.layout.stepX[q - 1]!;
    return Math.abs(x - centre) <= SHADOW_REACH ? q : null;
  }

  /** The texture name part of the step sprite at position `q`. */
  private surfaceName(q: number): string {
    return q === 0 ? 'start' : `step${stepVariant(q)}`;
  }

  /** Which pose the ghost shows this frame, and where. */
  private ghostPose(
    state: GhostHopState,
    vs: ViewSettings,
    rest: { readonly x: number; readonly y: number },
    hop: HopTrack | null,
    clock: number,
  ): GhostPose {
    const at = (anim: HdGhostAnim, frame: number): GhostPose => ({ x: rest.x, y: rest.y, anim, frame });
    const celebrating = state.complete && !state.readyForSummary;
    if (vs.reducedMotion) {
      // No float, no arc, no loop: one-frame moves and static poses.
      if (celebrating) return at('happyLoop', HAPPY_STILL);
      if (state.idleWaveActive) return at('wave', WAVE_STILL);
      return at('idle', 0);
    }
    if (hop !== null && clock < HOP_MS) return this.hopPose(hop, clock);

    const sinceLanding = hop === null ? Number.POSITIVE_INFINITY : clock - HOP_MS;
    if (sinceLanding < LAND_POSE_MS) return at('land', 1);
    if (state.complete && hop !== null) {
      const loopT = clock - LOOP_START_MS;
      if (celebrating && loopT < LOOP_MS) return this.loopPose(rest, loopT);
    } else if (sinceLanding < LAND_MS) {
      return at('land', 2);
    }
    if (state.idleWaveActive) {
      const waveT = (state.idleMs - IDLE_WAIT_MS) % IDLE_WAIT_MS;
      const step = Math.floor((waveT * HD_GHOST_ANIM_SPECS.wave.fps) / 1000);
      return at('wave', WAVE_ORDER[Math.min(WAVE_ORDER.length - 1, Math.max(0, step))]!);
    }
    // At rest: the gentle float, starting from the calm frame once the ghost has settled.
    const settled = hop === null ? 0 : state.complete ? LOOP_START_MS + LOOP_MS : HOP_MS + LAND_MS;
    return at('idle', frameAt(HD_GHOST_ANIM_SPECS.idle, clock - settled, false));
  }

  /**
   * A hop in the air: x along `hopPath`, y on an arc over the line between the
   * two rests. On the ground first the anticipation squash (no lift), then the
   * take-off stretch, the apex pose and the fall.
   */
  private hopPose(hop: HopTrack, clock: number): GhostPose {
    const x = hopPath(clock, hop.fromX, hop.toX);
    if (!hop.airborne && clock < SQUASH_MS) return { x, y: hop.fromY, anim: 'hopUp', frame: 1 };
    const start = hop.airborne ? 0 : SQUASH_MS;
    const u = clamp01((clock - start) / (HOP_MS - start));
    const line = hop.fromY + (hop.toY - hop.fromY) * u;
    const y = Math.round(line - (hop.airborne ? REAIM_ARC : HOP_ARC) * 4 * u * (1 - u));
    if (!hop.airborne && clock < TAKEOFF_MS) return { x, y, anim: 'hopUp', frame: 2 };
    const airT = clock - (hop.airborne ? 0 : TAKEOFF_MS);
    return { x, y, anim: 'hopAir', frame: airT < AIR_POSE_MS ? 1 : 2 };
  }

  /**
   * One happy loop over the last step: up and forward, over the top and back
   * down to the rest, eased at both ends. It loops backwards when a forward
   * loop would leave the TV (a row that ends at the right edge of the view).
   */
  private loopPose(rest: { readonly x: number; readonly y: number }, loopT: number): GhostPose {
    const screenX = rest.x - cameraOffset(this.layout, this.count);
    const dir = screenX + HAPPY_LOOP_RADIUS + GHOST_HALF <= VIEW_W ? 1 : -1;
    const u = clamp01(loopT / LOOP_MS);
    const angle = u * u * (3 - 2 * u) * Math.PI * 2;
    const lift = HAPPY_LOOP_RADIUS * (1 - Math.cos(angle));
    const frame = 1 + Math.min(3, Math.max(0, Math.floor(loopT / LOOP_POSE_MS)));
    return {
      x: Math.round(rest.x + dir * HAPPY_LOOP_RADIUS * Math.sin(angle)),
      y: Math.round(rest.y - lift),
      anim: 'happyLoop',
      frame,
    };
  }

  /**
   * The star puffs: each star leaves the side of the hem and flies out in whole
   * pixels on a small arc, easing out, for STAR_PUFF_MS. All stars of a puff
   * change frame together, once (one STAR_PUFF_ANIM step), so a puff changes
   * look three times in all: on, one step, off. None under reduced motion.
   */
  private drawPuffs(time: number, vs: ViewSettings, scroll: number): void {
    this.puffs = vs.reducedMotion ? [] : this.puffs.filter((puff) => time - puff.start < STAR_PUFF_MS);
    let used = 0;
    for (const puff of this.puffs) {
      const age = Math.max(0, time - puff.start);
      const u = age / STAR_PUFF_MS;
      const out = 1 - (1 - u) * (1 - u);
      const step = Math.floor(age / PUFF_STEP_MS);
      for (const star of puff.stars) {
        const img = this.starPool[used];
        if (img === undefined) break;
        used++;
        const rad = (star.angle * Math.PI) / 180;
        const x = puff.x + star.side * (PUFF_HEM_DX + Math.cos(rad) * star.dist * out);
        const y = puff.y - PUFF_HEM_DY - Math.sin(rad) * star.dist * out + PUFF_SINK * u * u;
        const frame = Math.min(NIGHT_WORLD.starParticle.length - 1, star.phase + step);
        setTex(img, this.tex(`puff${frame}`));
        img.setPosition(Math.round(x) - PUFF_HALF - scroll, Math.round(y) - PUFF_HALF).setVisible(true);
      }
    }
    for (; used < this.starPool.length; used++) this.starPool[used]!.setVisible(false);
  }

  /**
   * The Start_Stump, the Step_Pumpkins with their glow rings and light pools,
   * and the Reveal_Clouds, at the ground's offset.
   */
  private drawRow(state: GhostHopState, time: number, vs: ViewSettings, scroll: number): void {
    const hc = vs.highContrast;
    const start = this.layout.start;
    this.stump?.setPosition(start.x - scroll, start.y);

    // The Glow switches on once, when the final hop has landed, and stays.
    const glow = state.complete && this.landed >= this.count;
    for (const item of this.row) {
      const i = item.index;
      const rect = this.layout.steps[i - 1]!;
      const x = rect.x - scroll;
      // Cull what is off screen (the glow ring and the pool reach past the pumpkin).
      const reach = Math.max(POOL_W, HALO_W);
      const visible = x + rect.w + reach > 0 && x - reach < VIEW_W;
      item.pumpkin.setVisible(visible);
      const lit = i <= this.landed;
      item.pool.setVisible(visible && lit && !hc);
      item.halo.setVisible(visible && lit && !hc);
      if (item.cloud !== null) item.cloud.setVisible(visible);
      if (!visible) continue;

      // Dark until the ghost lands on it, then lit from inside for good; the finale's glow is brighter.
      const look: StepLook = !lit ? 'unlit' : glow ? 'glow' : 'lit';
      setTex(item.pumpkin, this.tex(`step${stepVariant(i)}:${look}`));
      item.pumpkin.setPosition(x, rect.y);
      const cx = x + Math.floor(rect.w / 2);
      if (lit && !hc) {
        setTex(item.pool, this.tex(glow ? 'glowPool' : 'lightPool'));
        setTex(item.halo, this.tex('stepHalo'));
        item.pool.setPosition(cx - Math.floor(POOL_W / 2), rect.y + rect.h - 1 - POOL_CORE_ROW);
        item.halo.setPosition(cx - Math.floor(HALO_W / 2), rect.y + Math.floor((rect.h - HALO_H) / 2) + HALO_DROP);
      }

      const text = lit ? revealAt(state.reveal, state.language, i) : '';
      const box = revealRect(this.layout, i, text);
      if (box === null) {
        item.cloud?.setVisible(false);
        continue;
      }
      // The cloud and its text appear together, the moment the hop lands, and settle up into
      // place in a few whole-pixel steps (a move only, the text readable all the way; none
      // under reduced motion).
      const key = this.cloudTex(text);
      if (item.cloud === null) {
        item.cloud = this.add.image(0, 0, key).setOrigin(0, 0).setDepth(DEPTH.cloud);
      }
      setTex(item.cloud, key);
      const since = time - (this.landedAt[i] ?? Number.NEGATIVE_INFINITY);
      const rise = vs.reducedMotion ? 0 : Math.round(CLOUD_SETTLE_PX * (1 - easeOut(clamp01(since / CLOUD_SETTLE_MS))));
      item.cloud.setPosition(box.x - scroll, box.y + rise).setVisible(true);
    }
  }

  /** The step count "reached / total" and the pixel meter; both only grow during a run. */
  private drawHud(state: GhostHopState, vs: ViewSettings): void {
    this.drawHudPlate(vs.highContrast);
    const reached = Math.min(this.count, Math.max(0, Math.floor(state.position)));
    if (this.hudCount) setTex(this.hudCount, this.countTex(progressCountText(reached, this.count)));
    const fill = Math.floor((reached / this.count) * METER_INNER_W);
    if (this.meterFill) {
      this.meterFill.setVisible(fill > 0);
      if (fill > 0 && this.meterFill.width !== fill) this.meterFill.setSize(fill, METER_H);
    }
  }

  /**
   * Lay a repeating band of world-placed items: each item sits at
   * `worldX - scroll`, wrapped over the band span so items slide in from the
   * left with no pop. Fireflies also pulse and (unless reduced motion) drift.
   */
  private placeBand(
    items: readonly BandItem[],
    scroll: number,
    period: number,
    driftY: number,
    isFirefly: boolean,
    time: number,
    vs: ViewSettings,
    hiddenInHc = false,
  ): void {
    if (items.length === 0) return;
    const span = period * items.length;
    // Fireflies glow at night; by day the same band holds butterflies beating their wings.
    const flyFrame = isFirefly
      ? Math.min(1, frameAt(this.look === 'day' ? BUTTERFLY_ANIM : FIREFLY_ANIM, time, vs.reducedMotion))
      : 0;
    const hcHidden = (isFirefly || hiddenInHc) && vs.highContrast;
    for (const item of items) {
      const drift = isFirefly && !vs.reducedMotion ? Math.sin(time / 900 + item.phase) : 0;
      const worldX = item.worldX + (isFirefly ? drift * 10 : 0);
      let x = (((worldX - scroll + period) % span) + span) % span;
      x -= period;
      const visible = x >= -period && x <= VIEW_W;
      item.obj.setVisible(visible && !hcHidden);
      if (!visible) continue;
      const y = isFirefly ? item.baseY + Math.round(drift * driftY) : item.baseY;
      item.obj.setPosition(Math.round(x), y);
      if (isFirefly) setTex(item.obj, this.tex(`fly${item.kind ?? 0}:${flyFrame}`));
    }
  }
}

function clamp01(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

/** A cubic ease-out: fast first, gentle at the end. */
function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t) * (1 - t);
}

/** Set a texture only when it changes (most frames change nothing). */
function setTex(obj: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite, key: string): void {
  if (obj.texture.key !== key) obj.setTexture(key);
}

export const GameScene: GameSceneCtor<GhostHopState> = GhostHopScene;
export default GameScene;

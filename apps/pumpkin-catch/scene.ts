import Phaser from 'phaser';
import {
  BUTTERFLY_ANIM,
  DAY_WORLD,
  FIREFLY_ANIM,
  GAME_VIEW_H,
  GAME_VIEW_W,
  HD_GHOST,
  HD_GHOST_ANIM_SPECS,
  HD_GHOST_SIZE,
  HUD_FRAME,
  LETTER_CARD,
  NIGHT_WORLD,
  PROGRESS_HUD,
  PUMPKIN_CATCH_METRICS,
  PUMPKIN_CATCH_TILES,
  PUMPKIN_HOP_MS,
  SPRITES,
  STAR_TWINKLE_ANIM,
  basketSprite,
  catchZoneSprite,
  frameAt,
  gameLook,
  gameToInt,
  getSharedBeepPlayer,
  hdGhostSprite,
  letterCardSprite,
  lookKeySuffix,
  lookTextureData,
  lookToInt,
  moonSprite,
  nowHaloSprite,
  playGamePhrase,
  progressCountText,
  pumpkinHopLift,
  pumpkinSprite,
  rollingPumpkinSprite,
  tightTextSprite,
  trapdoorSprite,
} from '../../skeleton/src/index';
import type { GameLook, GameSceneCtor, GameToken, HdGhostAnim, Sprite, ViewSettings } from '../../skeleton/src/index';
import {
  BASKET_PX,
  DROP_MS,
  PUMPKIN_CATCH_JINGLE,
  SHELF_PX,
  catchChime,
  doorWidthPx,
  overDoor,
  promptLetter,
  soundCues,
} from './logic';
import type { PumpkinCatchState } from './logic';

/*
 * PUMPKIN CATCH, render only. A moonlit pumpkin patch: the night sky with
 * slow clouds, the big friendly moon and the hills, trees and fence of GHOST
 * HOP's world, a wooden shelf on posts across the patch, and under a double
 * trapdoor in the shelf a wicker basket standing on the lawn with our friendly
 * ghost beside it; little pumpkins, tufts and mushrooms on the lawn and a few
 * fireflies over it. A big lit pumpkin (28 px, `rollingPumpkinSprite`) rolls
 * along the shelf from left to right, as fast as the therapist's Game speed. The trapdoor is the catch window, to the pixel: it is as wide
 * as the logic's window (`doorWidthPx`, from the Timing window and the help),
 * a steady warm glow stands on the shelf over exactly its span, and a small
 * gold arrow points at it.
 *
 * - "Now!": while the pumpkin is over the trapdoor it stands upright and glows
 *   (the brighter pumpkin smiling at the child, a warm halo rising behind it over the shelf, the trapdoor's edging
 *   lit and the glow over it brighter). In high contrast the halo is one
 *   accent ring. Steady: switched on as it rolls on and off as it rolls off.
 * - A catch: the trapdoor opens and the pumpkin drops into the basket
 *   (DROP_MS), a soft chime rises with the count, the ghost waves, and the next
 *   pumpkin rolls in from the left.
 * - A miss: nothing bad happens. The pumpkin gives a little friendly hop
 *   (PUMPKIN_HOP_MS) and rolls on; the first misses in a row widen the
 *   trapdoor a little, and after three the pumpkin rolls on to the trapdoor
 *   and waits there, glowing, for the signal (the logic's help).
 * - The celebration: every pumpkin in the basket glows, the ghost waves, a
 *   short jingle plays. The scene keeps drawing under the Completion_View.
 * - Letters to say (`promptLetters`, the voice is the signal): a big letter
 *   card over the trapdoor's arrow shows the letter for the pumpkin rolling
 *   now (A, B, C... in the console language), the next one after each catch.
 *   It lights up with the "now!" cue (cream in a gold frame, a warm glow) and
 *   rests (soft lavender) while the pumpkin is elsewhere.
 * - The moon (or the sun by day) and its halo (or rays) are drawn over
 *   everything else in the sky: the clouds drift behind them.
 *
 * Everything is drawn on the 320 x 240 TV grid in whole art pixels from the
 * shared art (`NIGHT_WORLD`, `DAY_WORLD`, `pumpkinSprite`, `HD_GHOST`,
 * `PUMPKIN_CATCH_TILES`), every texture generated with `lookTextureData` once
 * per look (night, `:day` and `:hc` keys), the first time that look is drawn.
 * The scene reads `getState()` and
 * `getViewSettings()` every frame and reads no input.
 *
 * Day (the console's `theme` is `day`): the same patch in the sun, with the
 * day palette and `DAY_WORLD`: a blue sky with no stars, the sun and its rays
 * where the moon is, white clouds, hazy hills, sunlit trees and butterflies
 * where the fireflies are; the rolling pumpkin, the glow and the "now!" cue
 * are as at night. The theme is read every frame; a switch swaps the
 * textures only.
 *
 * Reduced motion: the pumpkin slides without turning, a miss lifts it 2 px
 * for the hop's time with no arc, a catch puts it in the basket at once (no
 * drop, no open door), the ghost stays still, no star twinkle, no cloud drift,
 * the fireflies and butterflies rest. High contrast:
 * the HC palette, no hills or moon halo, no glow dither (the window is a solid
 * accent bar with edge ticks, the "now!" halo an accent ring). Sound only
 * through the shared beep player: the catch chime and the jingle; a miss
 * makes no sound.
 */

const VIEW_W = GAME_VIEW_W;
const VIEW_H = GAME_VIEW_H;
const KEY = 'pumpkin-catch';

const DEPTH = {
  sky: 0,
  stars: 1,
  clouds: 1.8,
  moonHalo: 2.5,
  moon: 3,
  farHills: 4,
  nearHills: 5,
  trees: 5.5,
  fence: 6,
  posts: 7,
  ground: 8,
  decor: 9,
  flies: 9.5,
  basketBack: 10,
  caught: 11,
  basketFront: 12,
  ghost: 13,
  zone: 14,
  halo: 14.5,
  shelf: 15,
  door: 16,
  pumpkin: 17,
  marker: 18,
  card: 19,
  hud: 20,
} as const;

// ---- layout (whole screen px) --------------------------------------------------

const M = PUMPKIN_CATCH_METRICS;
const SKY_H = 180;
const GROUND_Y = 178;
/** The shelf's top surface: the rolling pumpkin's bottom row sits on it. */
const SHELF_Y = 120;
/** The track: place 0 is just off the left edge, place 1 just off the right edge (the logic's SHELF_PX). */
const TRACK_X0 = -16;
const TRACK_LEN = SHELF_PX;
/** The rolling pumpkin's square (`rollingPumpkinSprite`). */
const PUMPKIN = M.pumpkin.size;
/** The middle of the trapdoor and the basket: the logic's BASKET_PX along the shelf. */
const BASKET_X = TRACK_X0 + BASKET_PX;
const BASKET_LEFT = BASKET_X - Math.floor(M.basket.w / 2);
/** The basket stands on the lawn, a little in front of the fence's foot. */
const BASKET_TOP = GROUND_Y + 14 - M.basket.h;
const GHOST_X = BASKET_LEFT + M.basket.w + 4;
const GHOST_Y = BASKET_TOP + M.basket.h - HD_GHOST_SIZE - 2;
const POST_XS = [22, 104, 300] as const;
const MOON_X = 244;
const MOON_Y = 16;
/** The arrow over the trapdoor: clear of the rolling pumpkin at the top of its hop. */
const MARKER_Y = SHELF_Y - PUMPKIN - 8 - M.marker.h - 2;
/** The letter card over the arrow (voice mode), its body centred on the trapdoor. */
const CARD_X = BASKET_X - Math.floor(LETTER_CARD.bodyW / 2) - LETTER_CARD.margin;
const CARD_Y = MARKER_Y - LETTER_CARD.h;

/** Quarter turns of a rolling pumpkin: one every this many px along the shelf (its circumference / 4). */
const QUARTER_TURN_PX = Math.round((Math.PI * PUMPKIN) / 4);
/** How many caught pumpkins peek over the rim. */
const SHOWN_CAUGHT = 3;
const CAUGHT_SLOTS: readonly number[] = [-24, 0, 24];
/** A caught pumpkin's bottom row, under the basket's rim: it peeks over the rim. */
const CAUGHT_BOTTOM = BASKET_TOP + M.basket.rimY + 8;
/** The ghost waves for this long after a catch. */
const WAVE_MS = 900;

const SMALL_STARS: ReadonlyArray<readonly [number, number]> = [
  [14, 18], [42, 34], [70, 12], [98, 46], [126, 22], [152, 58], [180, 30], [206, 70], [292, 54], [306, 22],
  [30, 84], [84, 96], [140, 88], [196, 104], [262, 96],
];
const TWINKLE_STARS: ReadonlyArray<readonly [number, number]> = [[56, 26], [168, 44], [224, 84], [276, 72]];
/** The lawn in front: small unlit pumpkins in twos and threes, grass tufts and mushrooms, clear of the basket and the ghost. */
const DECOR_PUMPKINS: ReadonlyArray<readonly [number, number]> = [
  [10, 212],
  [26, 218],
  [56, 204],
  [118, 216],
  [214, 210],
  [230, 216],
  [292, 222],
];
const DECOR_DETAILS: ReadonlyArray<readonly [string, number, number]> = [
  ['tuft0', 92, 199],
  ['tuft1', 150, 228],
  ['tuft0', 282, 198],
  ['mushroom0', 140, 205],
  ['mushroom1', 268, 214],
  ['tuft1', 6, 196],
];
/** Round trees behind the fence at both edges of the patch, their feet hidden by the fence. */
const TREES: ReadonlyArray<readonly [number, number, number]> = [[0, -6, 112], [1, 292, 112]];
/** Slow clouds in the upper sky: sprite, resting x, y. They drift right to left and wrap. */
const CLOUDS: ReadonlyArray<readonly [number, number, number]> = [[0, 20, 34], [1, 150, 58], [2, 300, 22]];
const CLOUD_SPAN = 420;
/** Cloud drift in art px per ms: ~4 px/s, a position change only. */
const CLOUD_DRIFT = 0.004;
/** Fireflies at night, butterflies by day, over the lawn (rest x, rest y, phase). */
const FLIES: ReadonlyArray<readonly [number, number, number]> = [[64, 196, 0], [158, 210, 2.1], [300, 204, 4.2]];
const FLY_KINDS = DAY_WORLD.butterflies.length;
const FOREGROUND_Y = 233;

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const NIGHT_TONES = ['z', '1', '2', '3'] as const;

/** The night sky: an ordered-dither vertical gradient over the four night tones. */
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

function trackX(pos: number): number {
  return Math.round(TRACK_X0 + pos * TRACK_LEN);
}

interface Drop {
  readonly fromX: number;
  readonly start: number;
  /** The trapdoor's width when the pumpkin was caught: the open door keeps it while the pumpkin drops. */
  readonly doorW: number;
}

type Skinned = Phaser.GameObjects.Components.Texture & Phaser.GameObjects.GameObject;

class PumpkinCatchScene extends Phaser.Scene {
  private readonly getState: () => PumpkinCatchState;
  private readonly getViewSettings: () => ViewSettings;
  private readonly skinned: Array<{ obj: Skinned; base: string }> = [];

  private moonHalo?: Phaser.GameObjects.Image;
  private smallStars: Phaser.GameObjects.Image[] = [];
  private clouds: Phaser.GameObjects.Image[] = [];
  private flies: Phaser.GameObjects.Image[] = [];
  private trees: Phaser.GameObjects.Image[] = [];
  /** The lawn's tufts and mushrooms: decoration, left out in high contrast. */
  private lawnDecor: Phaser.GameObjects.Image[] = [];
  private foreground?: Phaser.GameObjects.TileSprite;
  private farHills?: Phaser.GameObjects.TileSprite;
  private nearHills?: Phaser.GameObjects.TileSprite;
  private twinkles: Phaser.GameObjects.Image[] = [];
  private pumpkin?: Phaser.GameObjects.Image;
  private falling?: Phaser.GameObjects.Image;
  private door?: Phaser.GameObjects.Image;
  private ghost?: Phaser.GameObjects.Image;
  private zone?: Phaser.GameObjects.Image;
  private halo?: Phaser.GameObjects.Image;
  private card?: Phaser.GameObjects.Image;
  private caughtImgs: Phaser.GameObjects.Image[] = [];

  private hudPlate?: Phaser.GameObjects.Graphics;
  private hudCount?: Phaser.GameObjects.Image;
  private meterFill?: Phaser.GameObjects.TileSprite;
  private hudFrameKey = '';

  private drop: Drop | null = null;
  private waveSince = Number.NEGATIVE_INFINITY;
  private hopSince = Number.NEGATIVE_INFINITY;
  private prevState: PumpkinCatchState | null = null;
  private lastX = trackX(0);
  private target = 0;
  /** The look drawn now: night, day or high contrast (`gameLook` of the view settings). */
  private look: GameLook = 'night';
  /** Every texture's sprite per look, so a look's textures are generated on its first use. */
  private readonly builders = new Map<string, (look: GameLook) => Sprite>();
  private ready = false;

  constructor(args: { getState: () => PumpkinCatchState; soundVolume: number; getViewSettings: () => ViewSettings }) {
    super('pumpkin-catch-scene');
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
    const moon = this.add.image(MOON_X, MOON_Y, this.tex('moon')).setOrigin(0, 0).setDepth(DEPTH.moon);
    this.track(moon, 'moon');
    const haloW = NIGHT_WORLD.moonHalo.rows[0]!.length;
    const haloH = NIGHT_WORLD.moonHalo.rows.length;
    const moonW = moonSprite(false).rows[0]!.length;
    this.moonHalo = this.add
      .image(MOON_X + Math.floor(moonW / 2) - Math.floor(haloW / 2), MOON_Y + Math.floor(moonW / 2) - Math.floor(haloH / 2), this.tex('moonHalo'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.moonHalo);
    this.track(this.moonHalo, 'moonHalo');
    for (const [sprite, , y] of CLOUDS) {
      const cloud = this.add.image(0, y, this.tex(`cloud${sprite}`)).setOrigin(0, 0).setDepth(DEPTH.clouds);
      this.track(cloud, `cloud${sprite}`);
      this.clouds.push(cloud);
    }
    this.farHills = this.add.tileSprite(0, 92, VIEW_W, 96, this.tex('farHills')).setOrigin(0, 0).setDepth(DEPTH.farHills);
    this.track(this.farHills, 'farHills');
    this.farHills.tilePositionX = 40;
    this.nearHills = this.add.tileSprite(0, 124, VIEW_W, 64, this.tex('nearHills')).setOrigin(0, 0).setDepth(DEPTH.nearHills);
    this.track(this.nearHills, 'nearHills');
    this.nearHills.tilePositionX = 90;
    for (const [variant, x, y] of TREES) {
      const tree = this.add.image(x, y, this.tex(`tree${variant}`)).setOrigin(0, 0).setDepth(DEPTH.trees);
      this.track(tree, `tree${variant}`);
      this.trees.push(tree);
    }
    const fenceH = NIGHT_WORLD.fence.rows.length;
    this.track(this.add.tileSprite(0, GROUND_Y - fenceH + 6, VIEW_W, fenceH, this.tex('fence')).setOrigin(0, 0).setDepth(DEPTH.fence), 'fence');

    for (const x of POST_XS) {
      this.track(this.add.image(x, SHELF_Y + M.plank.h - 2, this.tex('post')).setOrigin(0, 0).setDepth(DEPTH.posts), 'post');
    }
    const edgeH = NIGHT_WORLD.ground.rows.length;
    this.track(this.add.tileSprite(0, GROUND_Y, VIEW_W, edgeH, this.tex('ground')).setOrigin(0, 0).setDepth(DEPTH.ground), 'ground');
    this.track(
      this.add.tileSprite(0, GROUND_Y + edgeH, VIEW_W, VIEW_H - GROUND_Y - edgeH, this.tex('groundFill')).setOrigin(0, 0).setDepth(DEPTH.ground),
      'groundFill',
    );
    for (const [x, y] of DECOR_PUMPKINS) {
      this.track(this.add.image(x, y, this.tex('pumpkinUnlit')).setOrigin(0, 0).setDepth(DEPTH.decor), 'pumpkinUnlit');
    }
    for (const [name, x, y] of DECOR_DETAILS) {
      const detail = this.add.image(x, y, this.tex(name)).setOrigin(0, 1).setDepth(DEPTH.decor);
      this.track(detail, name);
      this.lawnDecor.push(detail);
    }
    FLIES.forEach((_, i) => {
      this.flies.push(this.add.image(0, 0, this.tex(`fly${i % FLY_KINDS}:0`)).setOrigin(0.5, 0.5).setDepth(DEPTH.flies));
    });
    this.foreground = this.add
      .tileSprite(0, FOREGROUND_Y, VIEW_W, NIGHT_WORLD.foregroundGrass.rows.length, this.tex('foregroundGrass'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.decor);
    this.track(this.foreground, 'foregroundGrass');

    this.track(this.add.image(BASKET_LEFT, BASKET_TOP, this.tex('basketBack')).setOrigin(0, 0).setDepth(DEPTH.basketBack), 'basketBack');
    for (let i = 0; i < SHOWN_CAUGHT; i++) {
      this.caughtImgs.push(
        this.add.image(0, 0, this.tex('bigLit')).setOrigin(0.5, 1).setDepth(DEPTH.caught).setVisible(false),
      );
    }
    this.track(this.add.image(BASKET_LEFT, BASKET_TOP, this.tex('basketFront')).setOrigin(0, 0).setDepth(DEPTH.basketFront), 'basketFront');
    this.ghost = this.add.image(GHOST_X, GHOST_Y, this.tex('ghost:idle:0')).setOrigin(0, 0).setDepth(DEPTH.ghost);

    this.zone = this.add.image(BASKET_X, SHELF_Y, this.tex('starSmall')).setOrigin(0.5, 1).setDepth(DEPTH.zone);
    this.halo = this.add.image(0, 0, this.tex('nowHalo')).setOrigin(0.5, 0.5).setDepth(DEPTH.halo).setVisible(false);
    this.track(this.halo, 'nowHalo');
    this.track(this.add.tileSprite(0, SHELF_Y, VIEW_W, M.plank.h, this.tex('plank')).setOrigin(0, 0).setDepth(DEPTH.shelf), 'plank');
    // Origin at the top middle: the door's span is centred on BASKET_X whatever its (even) width.
    this.door = this.add.image(BASKET_X, SHELF_Y, this.tex('starSmall')).setOrigin(0.5, 0).setDepth(DEPTH.door);
    const marker = this.add
      .image(BASKET_X - Math.floor(M.marker.w / 2), MARKER_Y, this.tex('marker'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.marker);
    this.track(marker, 'marker');
    this.card = this.add.image(CARD_X, CARD_Y, this.tex('marker')).setOrigin(0, 0).setDepth(DEPTH.card).setVisible(false);
    this.pumpkin = this.add.image(0, 0, this.tex('bigLit')).setOrigin(0.5, 0.5).setDepth(DEPTH.pumpkin);
    this.falling = this.add.image(0, 0, this.tex('bigLit')).setOrigin(0.5, 0.5).setDepth(DEPTH.caught).setVisible(false);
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
    // High contrast and the day/night theme may change while the pumpkin rolls: swap the look only.
    const look = gameLook(vs);
    if (look !== this.look) this.applyLook(look);
    const prev = this.prevState;
    if (state.target !== this.target || (prev !== null && state.caught < prev.caught)) this.startRun(state);
    else if (prev !== null && prev !== state) {
      if (state.caught > prev.caught) {
        // The caught pumpkin drops from where it was drawn, through the door it was caught over; the ghost waves.
        this.drop = vs.reducedMotion ? null : { fromX: this.lastX, start: time, doorW: doorWidthPx(prev) };
        this.waveSince = time;
        this.hopSince = Number.NEGATIVE_INFINITY;
      }
      // A signal while the pumpkin was elsewhere: it gives a little friendly hop.
      if (state.missTotal > prev.missTotal) this.hopSince = time;
      this.playCues(prev, state);
    }
    this.prevState = state;
    this.draw(state, time, vs);
  }

  private startRun(state: PumpkinCatchState): void {
    this.target = state.target;
    this.drop = null;
    this.waveSince = Number.NEGATIVE_INFINITY;
    this.hopSince = Number.NEGATIVE_INFINITY;
    this.prevState = state;
    this.hudFrameKey = '';
  }

  /** Sounds through the shared beep player only: the catch chime and the jingle. A miss plays nothing. */
  private playCues(prev: PumpkinCatchState, next: PumpkinCatchState): void {
    const cues = soundCues(prev, next);
    if (cues.catchChime === null && !cues.jingle) return;
    const player = getSharedBeepPlayer();
    if (cues.catchChime !== null) playGamePhrase(player, 'chime', catchChime(cues.catchChime));
    if (cues.jingle) playGamePhrase(player, 'jingle', PUMPKIN_CATCH_JINGLE);
  }

  // ---- textures ----------------------------------------------------------------------

  private tex(name: string): string {
    return `${KEY}:${name}${lookKeySuffix(this.look)}`;
  }

  private track(obj: Skinned, base: string): void {
    this.skinned.push({ obj, base });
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

  /** `regLooks` for a sprite that only tells high contrast apart (the night's sprite by day). */
  private regModes(name: string, build: (highContrast: boolean) => Sprite): void {
    this.regLooks(name, (look) => build(look === 'highContrast'));
  }

  private registerTextures(): void {
    const reg = (name: string, sprite: Sprite): void => this.regLooks(name, () => sprite);
    // A sprite with its own day version (the night one in high contrast, which collapses it).
    const regDay = (name: string, night: Sprite, day: Sprite): void =>
      this.regLooks(name, (look) => (look === 'day' ? day : night));
    const T = PUMPKIN_CATCH_TILES;
    reg('sky', buildSky());
    reg('starSmall', NIGHT_WORLD.starSmall);
    reg('twinkle0', NIGHT_WORLD.starTwinkle[0]!);
    reg('twinkle1', NIGHT_WORLD.starTwinkle[1]!);
    this.regLooks('moon', (look) => (look === 'day' ? DAY_WORLD.sun : moonSprite(look === 'highContrast')));
    regDay('moonHalo', NIGHT_WORLD.moonHalo, DAY_WORLD.sunRays);
    NIGHT_WORLD.clouds.forEach((sprite, i) => regDay(`cloud${i}`, sprite, DAY_WORLD.clouds[i]!));
    regDay('farHills', NIGHT_WORLD.farHills, DAY_WORLD.farHills);
    reg('nearHills', NIGHT_WORLD.nearHills);
    regDay('tree0', NIGHT_WORLD.trees[0]!, DAY_WORLD.trees[0]!);
    regDay('tree1', NIGHT_WORLD.trees[1]!, DAY_WORLD.trees[1]!);
    reg('fence', NIGHT_WORLD.fence);
    reg('ground', NIGHT_WORLD.ground);
    reg('groundFill', NIGHT_WORLD.groundFill);
    reg('tuft0', NIGHT_WORLD.grassTufts[0]!);
    reg('tuft1', NIGHT_WORLD.grassTufts[1]!);
    reg('mushroom0', NIGHT_WORLD.mushrooms[0]!);
    reg('mushroom1', NIGHT_WORLD.mushrooms[1]!);
    reg('foregroundGrass', NIGHT_WORLD.foregroundGrass);
    for (let kind = 0; kind < FLY_KINDS; kind++) {
      for (let frame = 0; frame < 2; frame++) {
        regDay(`fly${kind}:${frame}`, NIGHT_WORLD.firefly[frame]!, DAY_WORLD.butterflies[kind]![frame]!);
      }
    }
    this.regModes('pumpkinUnlit', (hc) => pumpkinSprite('unlit', hc));
    this.regModes('pumpkinLit', (hc) => pumpkinSprite('lit', hc));
    this.regModes('bigLit', (hc) => rollingPumpkinSprite('lit', hc));
    this.regModes('bigGlow', (hc) => rollingPumpkinSprite('glow', hc));
    this.regModes('basketBack', (hc) => basketSprite('back', hc));
    this.regModes('basketFront', (hc) => basketSprite('front', hc));
    reg('plank', T.plank);
    reg('post', T.post);
    reg('marker', T.marker);
    this.regModes('nowHalo', (hc) => nowHaloSprite(hc));
    const anims: readonly HdGhostAnim[] = ['idle', 'wave'];
    for (const anim of anims) {
      HD_GHOST[anim].forEach((sprite, i) => this.regModes(`ghost:${anim}:${i}`, (hc) => hdGhostSprite(sprite, hc)));
    }
    reg('meterCapLeft', SPRITES.progressCapLeft);
    reg('meterCapRight', SPRITES.progressCapRight);
    reg('meterEmpty', SPRITES.progressCellEmpty);
    reg('meterFull', SPRITES.progressCellFull);
  }

  /** The glow over the trapdoor's span, per width and look (generated once each). */
  private zoneTex(width: number, now: boolean): string {
    const name = `zone:${now ? 'now' : 'calm'}:${width}`;
    this.regModes(name, (hc) => catchZoneSprite(width, now, hc));
    return this.tex(name);
  }

  /** The trapdoor, per width and look (generated once each). */
  private doorTex(width: number, look: 'shut' | 'lit' | 'open'): string {
    const name = `door:${look}:${width}`;
    this.regModes(name, () => trapdoorSprite(width, look));
    return this.tex(name);
  }

  private countTex(text: string): string {
    const name = `count:${text}`;
    this.regModes(name, () => tightTextSprite(text, 'c', 2));
    return this.tex(name);
  }

  /** The letter card for a letter, resting or lit (generated once per letter, look and mode). */
  private cardTex(letter: string, lit: boolean): string {
    const name = `card:${letter}:${lit ? 'lit' : 'rest'}`;
    this.regModes(name, (hc) => letterCardSprite(letter, lit ? 'lit' : 'rest', hc));
    return this.tex(name);
  }

  /**
   * Draw in `look` from now on: generate its textures the first time and swap
   * every look-dependent object; the atmosphere and the decoration drop out
   * in high contrast, the stars by day. Nothing of the run changes.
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
    for (const item of [...this.trees, ...this.lawnDecor]) item.setVisible(!highContrast);
    this.foreground?.setVisible(!highContrast);
    this.hudFrameKey = '';
  }

  // ---- the progress display (as in the other games) ----------------------------------

  private buildHud(): void {
    const { icon, count, meter } = PROGRESS_HUD;
    const capW = SPRITES.progressCapLeft.rows[0]?.length ?? 0;
    const innerW = meter.w - 2 * capW;
    this.hudPlate = this.add.graphics().setDepth(DEPTH.hud);
    this.track(this.add.image(icon.x, icon.y, this.tex('pumpkinLit')).setOrigin(0, 0).setDepth(DEPTH.hud + 1), 'pumpkinLit');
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

  private draw(state: PumpkinCatchState, time: number, vs: ViewSettings): void {
    const rm = vs.reducedMotion;
    const caught = Math.min(this.target, Math.max(0, Math.floor(state.caught)));
    const twinkle = this.tex(frameAt(STAR_TWINKLE_ANIM, time, rm) >= 1 ? 'twinkle1' : 'twinkle0');
    for (const star of this.twinkles) setTex(star, twinkle);

    // Clouds drift slowly right to left and wrap; none in high contrast.
    const drift = rm ? 0 : Math.round(time * CLOUD_DRIFT);
    CLOUDS.forEach(([, x0], i) => {
      const cloud = this.clouds[i];
      if (cloud === undefined) return;
      const base = (((x0 - drift) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN;
      const x = base < VIEW_W ? base : base - CLOUD_SPAN;
      const visible = vs.highContrast === false && x > -cloud.width && x < VIEW_W;
      cloud.setVisible(visible);
      if (visible) cloud.setX(x);
    });
    // Fireflies glow over the lawn at night; by day butterflies flutter there. None in high contrast.
    const flyFrame = Math.min(1, frameAt(this.look === 'day' ? BUTTERFLY_ANIM : FIREFLY_ANIM, time, rm));
    FLIES.forEach(([x0, y0, phase], i) => {
      const fly = this.flies[i];
      if (fly === undefined) return;
      fly.setVisible(!vs.highContrast);
      if (vs.highContrast) return;
      const sway = rm ? 0 : Math.sin(time / 900 + phase);
      setTex(fly, this.tex(`fly${i % FLY_KINDS}:${flyFrame}`));
      fly.setPosition(Math.round(x0 + sway * 10), Math.round(y0 + sway * 5));
    });

    const now = overDoor(state) && !state.celebrating;
    this.drawZone(state, time, now);
    this.drawPumpkin(state, time, rm, now);
    this.drawBasket(state, caught, time, rm);
    this.drawGhost(state, time, rm);
    this.drawHud(caught, vs);
    this.drawCard(state, now);
  }

  /**
   * The letter card (voice mode only): the letter for the pumpkin rolling now,
   * lit with the "now!" cue and resting otherwise; gone once every pumpkin is caught.
   */
  private drawCard(state: PumpkinCatchState, now: boolean): void {
    const card = this.card;
    if (card === undefined) return;
    const letter = promptLetter(state);
    card.setVisible(letter !== '');
    if (letter !== '') setTex(card, this.cardTex(letter, now));
  }

  /**
   * The catch window: the trapdoor, exactly as wide as the window that catches
   * now, and the steady glow over exactly its span; both brighter while the
   * pumpkin is over the door ("now!"). While a caught pumpkin drops, the door
   * stays open at the width it was caught through.
   */
  private drawZone(state: PumpkinCatchState, time: number, now: boolean): void {
    const width = doorWidthPx(state);
    const done = state.caught >= state.target;
    const drop = this.drop;
    const dropping = drop !== null && time - drop.start < DROP_MS;
    if (this.zone) {
      setTex(this.zone, this.zoneTex(width, now));
      // While the door stands open for a drop its glow rests; it comes back on as the door shuts.
      this.zone.setVisible(!done && !dropping);
    }
    if (this.door) {
      if (dropping && drop !== null) setTex(this.door, this.doorTex(drop.doorW, 'open'));
      else setTex(this.door, this.doorTex(width, now ? 'lit' : 'shut'));
    }
  }

  /**
   * The rolling pumpkin, turning a quarter turn every QUARTER_TURN_PX and
   * lifted by its hop after a miss; glowing, with the halo behind it, while it
   * is over the trapdoor. None once every pumpkin is caught.
   */
  private drawPumpkin(state: PumpkinCatchState, time: number, rm: boolean, now: boolean): void {
    const img = this.pumpkin;
    if (img === undefined) return;
    const x = trackX(state.pos);
    this.lastX = x;
    const show = state.caught < state.target;
    img.setVisible(show);
    this.halo?.setVisible(show && now);
    if (show) {
      // It rolls a quarter turn at a time, and stands upright, smiling at the child, while it is over the trapdoor.
      const quarter = rm || now ? 0 : Math.floor((x - TRACK_X0) / QUARTER_TURN_PX) % 4;
      const lift = pumpkinHopLift(time - this.hopSince, rm);
      const y = SHELF_Y - PUMPKIN / 2;
      setTex(img, this.tex(now ? 'bigGlow' : 'bigLit'));
      img.setPosition(x, y - lift).setAngle(quarter * 90);
      this.halo?.setPosition(x, y - lift);
      if (time - this.hopSince >= PUMPKIN_HOP_MS) this.hopSince = Number.NEGATIVE_INFINITY;
    }

    // The caught pumpkin drops through the open trapdoor into the basket.
    const drop = this.drop;
    const dropping = drop !== null && time - drop.start < DROP_MS;
    if (this.falling) {
      this.falling.setVisible(dropping);
      if (dropping && drop !== null) {
        const u = Math.min(1, (time - drop.start) / DROP_MS);
        const slide = Math.min(1, u * 3);
        const fx = Math.round(drop.fromX + (BASKET_X - drop.fromX) * slide);
        const fromY = SHELF_Y - PUMPKIN / 2;
        const toY = CAUGHT_BOTTOM - PUMPKIN / 2;
        const fy = Math.round(fromY + (toY - fromY) * u * u);
        setTex(this.falling, this.tex('bigGlow'));
        this.falling.setPosition(fx, fy).setAngle(0);
      }
    }
    if (!dropping) this.drop = null;
  }

  /** The caught pumpkins peek over the rim (up to three); in the celebration they all glow. */
  private drawBasket(state: PumpkinCatchState, caught: number, time: number, rm: boolean): void {
    const dropping = this.drop !== null && time - this.drop.start < DROP_MS && !rm;
    const inBasket = Math.max(0, caught - (dropping ? 1 : 0));
    const look = state.celebrating || state.readyForSummary ? 'bigGlow' : 'bigLit';
    this.caughtImgs.forEach((img, i) => {
      const show = i < Math.min(SHOWN_CAUGHT, inBasket);
      img.setVisible(show);
      if (!show) return;
      setTex(img, this.tex(look));
      img.setPosition(BASKET_X + (CAUGHT_SLOTS[i] ?? 0), CAUGHT_BOTTOM - (i === 1 ? 3 : 0));
    });
  }

  /** The ghost beside the basket: a gentle float, a wave after a catch and all through the celebration. */
  private drawGhost(state: PumpkinCatchState, time: number, rm: boolean): void {
    const ghost = this.ghost;
    if (ghost === undefined) return;
    const waving = state.celebrating || state.readyForSummary || time - this.waveSince < WAVE_MS;
    let key: string;
    if (rm) key = waving ? 'ghost:wave:2' : 'ghost:idle:0';
    else if (waving) key = `ghost:wave:${1 + (frameAt(HD_GHOST_ANIM_SPECS.wave, time - this.waveSince, false) % 3)}`;
    else key = `ghost:idle:${frameAt(HD_GHOST_ANIM_SPECS.idle, time, false)}`;
    setTex(ghost, this.tex(key));
  }
}

function setTex(obj: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite, key: string): void {
  if (obj.texture.key !== key) obj.setTexture(key);
}

export const GameScene: GameSceneCtor<PumpkinCatchState> = PumpkinCatchScene;
export default GameScene;

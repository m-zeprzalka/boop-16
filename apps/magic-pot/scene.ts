import Phaser from 'phaser';
import {
  BUBBLE_TAIL,
  BUTTERFLY_ANIM,
  DAY_WORLD,
  FIREFLY_ANIM,
  GAME_VIEW_H,
  GAME_VIEW_W,
  HD_GHOST,
  HD_GHOST_ANIM_SPECS,
  HUD_FRAME,
  INGREDIENT_SIZE,
  MAGIC_POT_INGREDIENTS,
  MAGIC_POT_METRICS,
  MAGIC_POT_SPARKLE,
  MAGIC_POT_SPARKLE_ANIM,
  MAGIC_POT_TILES,
  MAGIC_POT_WIGGLE_MS,
  NIGHT_WORLD,
  POTION_BUBBLE_ANIM,
  POTION_SPLASH_ANIM,
  PROGRESS_HUD,
  SPRITES,
  STAR_TWINKLE_ANIM,
  bigIngredientSprite,
  cauldronSprite,
  cottageSprite,
  cubbyDoorSprite,
  cubbyLightSprite,
  cubbyX,
  cupboardSprite,
  frameAt,
  gameLook,
  gameToInt,
  getSharedBeepPlayer,
  hdGhostSprite,
  highContrastBubble,
  ingredientOffsetIn,
  ingredientSprite,
  labelCardSprite,
  lookKeySuffix,
  lookTextureData,
  lookToInt,
  magicPotIconSprite,
  moonSprite,
  openCubbies,
  playGameBeep,
  playGamePhrase,
  potionSprite,
  progressCountText,
  pumpkinSprite,
  rainbowSprite,
  shineSprite,
  splashSprite,
  thoughtBubbleSprite,
  tightTextSprite,
  treeSprite,
  wiggleOffset,
  witchHatSprite,
} from '../../skeleton/src/index';
import type {
  GameLook,
  GameSceneCtor,
  GameToken,
  HdGhostAnim,
  MagicPotIngredient,
  PotionColour,
  Sprite,
  ViewSettings,
} from '../../skeleton/src/index';
import {
  FINALE_MS,
  INTO_POT_MS,
  MAGIC_POT_JINGLE,
  helpLevel,
  pickBoing,
  soundCues,
  splashChime,
  tagFor,
  wishOf,
  wishWord,
} from './logic';
import type { MagicPotState } from './logic';

/*
 * MAGIC POT, render only. A corner of the moonlit garden: the night sky with
 * stars, slow clouds and the big friendly moon above them, the hills, a round
 * tree and the cottage at the left; on the lawn at the right the friendly
 * cauldron with its bubbling potion, our ghost floating beside it, and over
 * the ghost a big thought bubble with the ingredient it wishes for (twice as
 * big as on the shelf). Across the bottom stands the ingredient cupboard:
 * four cubbies with dark backs, two to four of them open with an ingredient
 * in the middle of each window (placed by its ink, `ingredientOffsetIn`), the
 * others shut with little doors, and a drawer under each cubby.
 *
 * - The light: the lit cubby's back glows warm with a gold frame (steady; it
 *   moves at most once per 1.25 s).
 * - A pick: the wish's bubble goes, the ingredient hops out of its cubby in an
 *   arc and sinks into the potion (INTO_POT_MS), a splash jumps up, the potion
 *   takes its colour, the ghost waves; a soft boing and a splash chime. The
 *   next wish's bubble comes with the next wish.
 * - A miss: the judged ingredient wiggles side to side (MAGIC_POT_WIGGLE_MS) and
 *   stays; no sound.
 * - The help: after one miss the wanted ingredient shines (a soft glow, two
 *   sparkles) and stands 2 px taller; after three the other open cubbies dim
 *   while the light waits on the wanted one.
 * - Labels: with letters or numbers every open cubby's drawer has a label card
 *   and the bubble shows the wanted one's card; with the word prompt the
 *   bubble shows the word to say.
 * - The finale: the potion turns into a rainbow, a rainbow grows out of the
 *   cauldron and arches over the garden down behind the cupboard, every open cubby glows, sparkles drift down, the
 *   ghost does a happy loop and gets a witch's hat with a little puff of
 *   sparkles; one jingle.
 *
 * Everything is drawn on the 320 x 240 TV grid in whole art pixels from the
 * shared art, every texture generated with `lookTextureData` once per look
 * (night, `:day` and `:hc` keys), the first time that look is drawn. The scene
 * reads `getState()` and `getViewSettings()` every frame and reads no input.
 * Day: the shared day world (blue sky, the sun above white clouds, hazy hills,
 * sunlit tree and cottage, butterflies); the cupboard, the cauldron, the
 * ghost, the ingredients and the bubble look as at night. Reduced motion: no
 * arc (the ingredient goes straight into the pot), a still 2-px nudge for the
 * wiggle, no bubble loop, no drift, a still ghost, the rainbow and the hat at
 * once, no puff. High contrast: the HC palette and the HC versions of the
 * cupboard, the cauldron, the ingredients and the hat; no hills, tree,
 * cottage, clouds or glows. Sound only through the shared beep player.
 */

const VIEW_W = GAME_VIEW_W;
const VIEW_H = GAME_VIEW_H;
const KEY = 'magic-pot';

const DEPTH = {
  sky: 0,
  stars: 1,
  moonHalo: 2,
  clouds: 2.3,
  moon: 3,
  farHills: 4,
  nearHills: 5,
  cottage: 5.5,
  trees: 5.6,
  ground: 8,
  rainbow: 8.5,
  decor: 9,
  cauldron: 10,
  potion: 11,
  splash: 12,
  ghost: 13,
  hat: 13.5,
  tail: 14,
  bubble: 15,
  wish: 16,
  cupboard: 20,
  light: 21,
  shine: 21.5,
  item: 22,
  dim: 23,
  card: 24,
  flying: 30,
  sparkle: 31,
  hud: 40,
} as const;

// ---- layout (whole screen px) --------------------------------------------------

const M = MAGIC_POT_METRICS;
const SKY_H = 160;
const GROUND_Y = 150;
const CUP_X = Math.round((VIEW_W - M.cupboard.w) / 2);
const CUP_Y = VIEW_H - M.cupboard.h;
const CUBBY_Y = CUP_Y + M.cupboard.top;
const POT_X = 238;
const POT_Y = GROUND_Y - M.cauldron.h + 6;
const MOUTH_X = POT_X + M.cauldron.mouth.cx;
const MOUTH_Y = POT_Y + M.cauldron.mouth.cy;
const GHOST_X = 196;
const GHOST_Y = 116;
/** The thought bubble grows up and left from its lower right corner. */
const BUBBLE_RIGHT = 246;
const BUBBLE_BOTTOM = 104;
const BUBBLE_PAD = 11;
const BIG = 2 * INGREDIENT_SIZE;
const MOON_X = 260;
const MOON_Y = 8;
/** The middle of a cubby's window (from its top-left): every ingredient's ink is centred on it. */
const CUBBY_MID_X = Math.floor(M.cupboard.cubbyW / 2);
const CUBBY_MID_Y = Math.floor(M.cupboard.cubbyH / 2);
/** How high the hop rises over the higher of its two ends. */
const HOP_RISE = 34;
/** The new ingredients drop into their cubbies this far, in this time. */
const POP_PX = 6;
const POP_MS = 220;
/** The ghost waves this long after a pick. */
const WAVE_MS = 900;
/** The finale: the rainbow grows in this time; the hat comes with a puff at HAT_AT_MS. */
const RAINBOW_GROW_MS = 900;
const HAT_AT_MS = 700;
const PUFF_MS = 520;
const HAPPY_LOOP_FRAME_MS = 250;

const SMALL_STARS: ReadonlyArray<readonly [number, number]> = [
  [12, 62], [36, 84], [70, 58], [96, 76], [128, 120], [150, 4], [250, 70], [306, 74], [8, 112], [112, 102],
];
const TWINKLE_STARS: ReadonlyArray<readonly [number, number]> = [[52, 70], [100, 124], [236, 92]];
/** Slow clouds in the upper sky: sprite, resting x, y. They drift right to left and wrap. */
const CLOUDS: ReadonlyArray<readonly [number, number, number]> = [[0, 20, 52], [1, 170, 30], [2, 300, 62]];
const CLOUD_SPAN = 420;
const CLOUD_DRIFT = 0.004;
/** The lawn beside the cupboard: small pumpkins and a tuft (x, y of the top-left). */
const LAWN_PUMPKINS: ReadonlyArray<readonly [number, number, 'unlit' | 'lit']> = [
  [10, 170, 'lit'],
  [4, 196, 'unlit'],
  [18, 214, 'unlit'],
  [296, 176, 'unlit'],
  [300, 204, 'lit'],
];
/** Fireflies at night, butterflies by day (rest x, rest y, phase). */
const FLIES: ReadonlyArray<readonly [number, number, number]> = [[40, 132, 0], [150, 138, 2.1]];
const FLY_KINDS = DAY_WORLD.butterflies.length;
/** The finale's sparkles: x, starting y, fall speed (px/ms), twinkle phase. */
const SPARKLES: ReadonlyArray<readonly [number, number, number, number]> = [
  [88, -8, 0.022, 0], [118, 40, 0.018, 260], [150, 10, 0.025, 520], [176, 70, 0.02, 130],
  [204, -20, 0.023, 390], [228, 30, 0.019, 650], [60, 90, 0.021, 210], [140, 120, 0.017, 470],
];
const PUFF_DIRS: ReadonlyArray<readonly [number, number]> = [[-1, -0.4], [1, -0.4], [-0.6, -1], [0.6, -1], [0, -1.15]];

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const NIGHT_TONES = ['z', '1', '2', '3'] as const;

/** The sky: an ordered-dither vertical gradient over the four sky tones (blue by day). */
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

/** The first opaque row and the middle of the top of a ghost frame (where the hat goes). */
function headOf(sprite: Sprite): { readonly top: number; readonly cx: number } {
  for (let y = 0; y < sprite.rows.length; y++) {
    const row = sprite.rows[y]!;
    const first = row.search(/[^. ]/);
    if (first < 0) continue;
    let last = first;
    for (let x = row.length - 1; x >= first; x--) {
      if (row[x] !== '.' && row[x] !== ' ') {
        last = x;
        break;
      }
    }
    return { top: y, cx: (first + last + 1) / 2 };
  }
  return { top: 0, cx: 16 };
}

/**
 * Where an ingredient's picture goes (the top-left of its 32 x 32 frame) in
 * the cubby that holds `slot` of `count` open slots: its ink in the middle of
 * the cubby's window, not on the cubby's floor.
 */
function itemPos(kind: MagicPotIngredient, slot: number, count: number): { readonly x: number; readonly y: number; readonly cubby: number } {
  const cubby = openCubbies(count)[slot] ?? 0;
  const at = ingredientOffsetIn(kind, M.cupboard.cubbyW, M.cupboard.cubbyH);
  return { x: CUP_X + cubbyX(cubby) + at.x, y: CUBBY_Y + at.y, cubby };
}

interface Hop {
  readonly kind: MagicPotIngredient;
  readonly fromX: number;
  readonly fromY: number;
  readonly start: number;
}

type Skinned = Phaser.GameObjects.Components.Texture & Phaser.GameObjects.GameObject;

class MagicPotScene extends Phaser.Scene {
  private readonly getState: () => MagicPotState;
  private readonly getViewSettings: () => ViewSettings;
  private readonly skinned: Array<{ obj: Skinned; base: string }> = [];

  private moonHalo?: Phaser.GameObjects.Image;
  private smallStars: Phaser.GameObjects.Image[] = [];
  private twinkles: Phaser.GameObjects.Image[] = [];
  private clouds: Phaser.GameObjects.Image[] = [];
  private flies: Phaser.GameObjects.Image[] = [];
  /** Decoration left out in high contrast: hills, tree, cottage, lawn pumpkins. */
  private scenery: Array<Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite> = [];
  private rainbow?: Phaser.GameObjects.Image;
  private cauldron?: Phaser.GameObjects.Image;
  private potion?: Phaser.GameObjects.Image;
  private splash?: Phaser.GameObjects.Image;
  private ghost?: Phaser.GameObjects.Image;
  private hat?: Phaser.GameObjects.Image;
  private tail: Phaser.GameObjects.Image[] = [];
  private bubble?: Phaser.GameObjects.Image;
  private wishPic?: Phaser.GameObjects.Image;
  private wishCard?: Phaser.GameObjects.Image;
  private wishWordImg?: Phaser.GameObjects.Image;
  private cubbyLights: Phaser.GameObjects.Image[] = [];
  private doors: Phaser.GameObjects.Image[] = [];
  private dims: Phaser.GameObjects.Image[] = [];
  private cards: Phaser.GameObjects.Image[] = [];
  private items: Phaser.GameObjects.Image[] = [];
  private shine?: Phaser.GameObjects.Image;
  private flying?: Phaser.GameObjects.Image;
  private sparkles: Phaser.GameObjects.Image[] = [];
  private puff: Phaser.GameObjects.Image[] = [];

  private hudPlate?: Phaser.GameObjects.Graphics;
  private hudCount?: Phaser.GameObjects.Image;
  private meterFill?: Phaser.GameObjects.TileSprite;
  private hudFrameKey = '';

  private hop: Hop | null = null;
  private splashSince = Number.NEGATIVE_INFINITY;
  private wiggleSince = Number.NEGATIVE_INFINITY;
  private waveSince = Number.NEGATIVE_INFINITY;
  private popSince = Number.NEGATIVE_INFINITY;
  private finaleSince = Number.NEGATIVE_INFINITY;
  private prevState: MagicPotState | null = null;
  private target = 0;
  private look: GameLook = 'night';
  private readonly builders = new Map<string, (look: GameLook) => Sprite>();
  private readonly heads = new Map<string, { readonly top: number; readonly cx: number }>();
  private ready = false;

  constructor(args: { getState: () => MagicPotState; soundVolume: number; getViewSettings: () => ViewSettings }) {
    super('magic-pot-scene');
    this.getState = args.getState;
    this.getViewSettings = args.getViewSettings;
  }

  create(): void {
    const vs = this.getViewSettings();
    this.look = gameLook(vs);
    this.registerTextures();
    const img = (x: number, y: number, name: string, depth: number, track = true): Phaser.GameObjects.Image => {
      const image = this.add.image(x, y, this.tex(name)).setOrigin(0, 0).setDepth(depth);
      if (track) this.track(image, name);
      return image;
    };

    // The sky, the stars, the moon (or the sun) above the clouds.
    img(0, 0, 'sky', DEPTH.sky);
    for (const [x, y] of SMALL_STARS) this.smallStars.push(img(x, y, 'starSmall', DEPTH.stars));
    for (const [x, y] of TWINKLE_STARS) {
      this.twinkles.push(this.add.image(x, y, this.tex('twinkle0')).setOrigin(0.5, 0.5).setDepth(DEPTH.stars));
    }
    const haloW = NIGHT_WORLD.moonHalo.rows[0]!.length;
    const moonW = moonSprite(false).rows[0]!.length;
    this.moonHalo = img(MOON_X + Math.floor(moonW / 2) - Math.floor(haloW / 2), MOON_Y + Math.floor(moonW / 2) - Math.floor(haloW / 2), 'moonHalo', DEPTH.moonHalo);
    img(MOON_X, MOON_Y, 'moon', DEPTH.moon);
    for (const [sprite, , y] of CLOUDS) this.clouds.push(img(0, y, `cloud${sprite}`, DEPTH.clouds));

    // The hills, the cottage and a round tree, the lawn.
    const far = this.add.tileSprite(0, 58, VIEW_W, 96, this.tex('farHills')).setOrigin(0, 0).setDepth(DEPTH.farHills);
    far.tilePositionX = 70;
    this.track(far, 'farHills');
    const near = this.add.tileSprite(0, 92, VIEW_W, 64, this.tex('nearHills')).setOrigin(0, 0).setDepth(DEPTH.nearHills);
    near.tilePositionX = 30;
    this.track(near, 'nearHills');
    this.scenery.push(far, near);
    this.scenery.push(img(56, GROUND_Y - 44, 'cottage', DEPTH.cottage));
    this.scenery.push(img(4, GROUND_Y - 52, 'tree0', DEPTH.trees));
    this.scenery.push(img(100, GROUND_Y - 50, 'tree1', DEPTH.trees - 0.2));
    const edgeH = NIGHT_WORLD.ground.rows.length;
    this.track(this.add.tileSprite(0, GROUND_Y, VIEW_W, edgeH, this.tex('ground')).setOrigin(0, 0).setDepth(DEPTH.ground), 'ground');
    this.track(
      this.add.tileSprite(0, GROUND_Y + edgeH, VIEW_W, VIEW_H - GROUND_Y - edgeH, this.tex('groundFill')).setOrigin(0, 0).setDepth(DEPTH.ground),
      'groundFill',
    );
    for (const [x, y, lit] of LAWN_PUMPKINS) this.scenery.push(img(x, y, lit === 'lit' ? 'pumpkinLit' : 'pumpkinUnlit', DEPTH.decor));
    FLIES.forEach((_, i) => {
      this.flies.push(this.add.image(0, 0, this.tex(`fly${i % FLY_KINDS}:0`)).setOrigin(0.5, 0.5).setDepth(DEPTH.decor));
    });

    // The rainbow of the finale: its right foot in the cauldron, its left foot behind the cupboard.
    this.rainbow = img(MOUTH_X - M.rainbow.rightFootX, MOUTH_Y + 2 - M.rainbow.rightFootY, 'rainbow', DEPTH.rainbow).setVisible(false);

    // The cauldron, its potion and the splash; the ghost and its hat.
    this.cauldron = img(POT_X, POT_Y, 'cauldron', DEPTH.cauldron);
    this.potion = this.add.image(POT_X + M.potion.x, POT_Y + M.potion.y, this.tex('potion:water:0')).setOrigin(0, 0).setDepth(DEPTH.potion);
    this.splash = this.add.image(MOUTH_X, MOUTH_Y + 2, this.tex('splash:water:0')).setOrigin(0.5, 1).setDepth(DEPTH.splash).setVisible(false);
    this.ghost = this.add.image(GHOST_X, GHOST_Y, this.tex('ghost:idle:0')).setOrigin(0, 0).setDepth(DEPTH.ghost);
    this.hat = img(0, 0, 'hat', DEPTH.hat).setVisible(false);

    // The thought bubble with the wish.
    BUBBLE_TAIL.forEach((_, i) => this.tail.push(img(0, 0, `tail${i}`, DEPTH.tail)));
    this.bubble = this.add.image(0, 0, this.tex('starSmall')).setOrigin(0, 0).setDepth(DEPTH.bubble);
    this.wishPic = this.add.image(0, 0, this.tex('big:pumpkin')).setOrigin(0, 0).setDepth(DEPTH.wish);
    this.wishCard = this.add.image(0, 0, this.tex('starSmall')).setOrigin(0, 0).setDepth(DEPTH.wish).setVisible(false);
    this.wishWordImg = this.add.image(0, 0, this.tex('starSmall')).setOrigin(0, 0).setDepth(DEPTH.wish).setVisible(false);

    // The cupboard: per cubby its light, door and dimming; per slot its ingredient and card.
    img(CUP_X, CUP_Y, 'cupboard', DEPTH.cupboard);
    for (let c = 0; c < M.cupboard.cubbies; c++) {
      const x = CUP_X + cubbyX(c);
      this.cubbyLights.push(img(x, CUBBY_Y, 'light', DEPTH.light).setVisible(false));
      this.doors.push(img(x, CUBBY_Y, 'door', DEPTH.light));
      this.dims.push(img(x, CUBBY_Y, 'dim', DEPTH.dim).setVisible(false));
    }
    this.shine = img(0, 0, 'shine', DEPTH.shine).setVisible(false);
    for (let s = 0; s < M.cupboard.cubbies; s++) {
      this.items.push(this.add.image(0, 0, this.tex('item:pumpkin')).setOrigin(0, 0).setDepth(DEPTH.item).setVisible(false));
      this.cards.push(this.add.image(0, 0, this.tex('starSmall')).setOrigin(0, 0).setDepth(DEPTH.card).setVisible(false));
    }
    this.flying = this.add.image(0, 0, this.tex('item:pumpkin')).setOrigin(0, 0).setDepth(DEPTH.flying).setVisible(false);
    for (let i = 0; i < SPARKLES.length; i++) {
      this.sparkles.push(this.add.image(0, 0, this.tex('sparkle0')).setOrigin(0.5, 0.5).setDepth(DEPTH.sparkle).setVisible(false));
    }
    for (let i = 0; i < PUFF_DIRS.length; i++) {
      this.puff.push(this.add.image(0, 0, this.tex('sparkle1')).setOrigin(0.5, 0.5).setDepth(DEPTH.sparkle).setVisible(false));
    }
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
    // High contrast and the day/night theme may change at any time: swap the look only.
    const look = gameLook(vs);
    if (look !== this.look) this.applyLook(look);
    const prev = this.prevState;
    if (state.target !== this.target || (prev !== null && state.brewed < prev.brewed)) this.startRun(state);
    else if (prev !== null && prev !== state) {
      if (state.brewed > prev.brewed && state.picked >= 0) {
        const kind = state.shelf[state.picked] ?? wishOf(state);
        const from = itemPos(kind, state.picked, state.shelf.length);
        this.hop = { kind, fromX: from.x, fromY: from.y - (helpLevel(prev) >= 1 ? 2 : 0), start: time };
        this.waveSince = time;
      }
      if (state.missTotal > prev.missTotal) this.wiggleSince = time;
      if (state.round !== prev.round) this.popSince = time;
      if (state.phase === 'finale' && prev.phase !== 'finale') this.finaleSince = time;
      const cues = soundCues(prev, state);
      if (cues.splash !== null) this.splashSince = time;
      this.playCues(cues);
    }
    this.prevState = state;
    this.draw(state, time, vs);
  }

  private startRun(state: MagicPotState): void {
    this.target = state.target;
    this.hop = null;
    this.splashSince = Number.NEGATIVE_INFINITY;
    this.wiggleSince = Number.NEGATIVE_INFINITY;
    this.waveSince = Number.NEGATIVE_INFINITY;
    this.popSince = Number.NEGATIVE_INFINITY;
    this.finaleSince = state.phase === 'finale' ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
    this.prevState = state;
    this.hudFrameKey = '';
  }

  /** Sounds through the shared beep player only: the boing, the splash chime, the jingle. A miss plays nothing. */
  private playCues(cues: ReturnType<typeof soundCues>): void {
    if (cues.boing === null && cues.splash === null && !cues.jingle) return;
    const player = getSharedBeepPlayer();
    if (cues.boing !== null) playGameBeep(player, 'boing', pickBoing(cues.boing));
    if (cues.splash !== null) playGamePhrase(player, 'chime', splashChime(cues.splash));
    if (cues.jingle) playGamePhrase(player, 'jingle', MAGIC_POT_JINGLE);
  }

  // ---- textures ----------------------------------------------------------------------

  private tex(name: string): string {
    return `${KEY}:${name}${lookKeySuffix(this.look)}`;
  }

  private track(obj: Skinned, base: string): void {
    this.skinned.push({ obj, base });
  }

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
    reg('ground', NIGHT_WORLD.ground);
    reg('groundFill', NIGHT_WORLD.groundFill);
    this.regModes('pumpkinUnlit', (hc) => pumpkinSprite('unlit', hc));
    this.regModes('pumpkinLit', (hc) => pumpkinSprite('lit', hc));
    for (let kind = 0; kind < FLY_KINDS; kind++) {
      for (let frame = 0; frame < 2; frame++) regDay(`fly${kind}:${frame}`, NIGHT_WORLD.firefly[frame]!, DAY_WORLD.butterflies[kind]![frame]!);
    }
    this.regModes('rainbow', (hc) => rainbowSprite(hc));
    this.regModes('cauldron', (hc) => cauldronSprite(hc));
    this.regModes('hat', (hc) => witchHatSprite(hc));
    BUBBLE_TAIL.forEach((sprite, i) => this.regModes(`tail${i}`, (hc) => (hc ? highContrastBubble(sprite) : sprite)));
    this.regModes('cupboard', (hc) => cupboardSprite(hc));
    this.regModes('light', (hc) => cubbyLightSprite(hc));
    this.regModes('door', (hc) => cubbyDoorSprite(hc));
    reg('dim', MAGIC_POT_TILES.dim);
    this.regModes('shine', (hc) => shineSprite(hc));
    for (const kind of MAGIC_POT_INGREDIENTS) {
      this.regModes(`item:${kind}`, (hc) => ingredientSprite(kind, hc));
      this.regModes(`big:${kind}`, (hc) => bigIngredientSprite(kind, hc));
    }
    MAGIC_POT_SPARKLE.forEach((sprite, i) => reg(`sparkle${i}`, sprite));
    const anims: readonly HdGhostAnim[] = ['idle', 'wave', 'happyLoop'];
    for (const anim of anims) {
      HD_GHOST[anim].forEach((sprite, i) => {
        this.regModes(`ghost:${anim}:${i}`, (hc) => hdGhostSprite(sprite, hc));
        this.heads.set(`ghost:${anim}:${i}`, headOf(sprite));
      });
    }
    this.regModes('icon', (hc) => magicPotIconSprite(hc));
    reg('meterCapLeft', SPRITES.progressCapLeft);
    reg('meterCapRight', SPRITES.progressCapRight);
    reg('meterEmpty', SPRITES.progressCellEmpty);
    reg('meterFull', SPRITES.progressCellFull);
  }

  private potionTex(colour: PotionColour, frame: number): string {
    const name = `potion:${colour}:${frame}`;
    this.regModes(name, (hc) => potionSprite(colour, frame, hc));
    return this.tex(name);
  }

  private splashTex(colour: PotionColour, frame: number): string {
    const name = `splash:${colour}:${frame}`;
    this.regModes(name, (hc) => splashSprite(colour, frame, hc));
    return this.tex(name);
  }

  private bubbleTex(w: number, h: number): string {
    const name = `bubble:${w}x${h}`;
    this.regModes(name, (hc) => (hc ? highContrastBubble(thoughtBubbleSprite(w, h)) : thoughtBubbleSprite(w, h)));
    return this.tex(name);
  }

  private cardTex(text: string): string {
    const name = `card:${text}`;
    this.regLooks(name, (look) => labelCardSprite(text, look === 'highContrast'));
    return this.tex(name);
  }

  /** The word to say: ink on the cream bubble, white on the high-contrast black one. */
  private wordTex(text: string): string {
    const name = `word:${text}`;
    this.regModes(name, (hc) => tightTextSprite(text, hc ? 'c' : 'k', 2));
    return this.tex(name);
  }

  private countTex(text: string): string {
    const name = `count:${text}`;
    this.regLooks(name, () => tightTextSprite(text, 'c', 2));
    return this.tex(name);
  }

  /**
   * Draw in `look` from now on: generate its textures the first time and swap
   * every look-dependent object; the scenery drops out in high contrast, the
   * stars by day. Nothing of the run changes.
   */
  private applyLook(look: GameLook): void {
    this.look = look;
    for (const name of this.builders.keys()) this.generate(name, look);
    const highContrast = look === 'highContrast';
    this.cameras.main.setBackgroundColor(lookToInt('nightDeep', look));
    for (const { obj, base } of this.skinned) obj.setTexture(this.tex(base));
    for (const star of [...this.smallStars, ...this.twinkles]) star.setVisible(look !== 'day');
    this.moonHalo?.setVisible(!highContrast);
    for (const item of this.scenery) item.setVisible(!highContrast);
    this.hudFrameKey = '';
  }

  // ---- the progress display (as in the other games) ----------------------------------

  private buildHud(): void {
    const { icon, count, meter } = PROGRESS_HUD;
    const capW = SPRITES.progressCapLeft.rows[0]?.length ?? 0;
    const innerW = meter.w - 2 * capW;
    this.hudPlate = this.add.graphics().setDepth(DEPTH.hud);
    this.track(this.add.image(icon.x, icon.y, this.tex('icon')).setOrigin(0, 0).setDepth(DEPTH.hud + 1), 'icon');
    this.hudCount = this.add.image(count.x, count.y, this.countTex(progressCountText(0, 1))).setOrigin(0, 0).setDepth(DEPTH.hud + 1);
    this.track(this.add.image(meter.x, meter.y, this.tex('meterCapLeft')).setOrigin(0, 0).setDepth(DEPTH.hud + 1), 'meterCapLeft');
    const trough = this.add.tileSprite(meter.x + capW, meter.y, innerW, meter.h, this.tex('meterEmpty')).setOrigin(0, 0).setDepth(DEPTH.hud + 1);
    this.track(trough, 'meterEmpty');
    this.meterFill = this.add.tileSprite(meter.x + capW, meter.y, innerW, meter.h, this.tex('meterFull')).setOrigin(0, 0).setDepth(DEPTH.hud + 2);
    this.track(this.meterFill, 'meterFull');
    const capRight = this.add.image(meter.x + capW + innerW, meter.y, this.tex('meterCapRight')).setOrigin(0, 0).setDepth(DEPTH.hud + 1);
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

  private drawHud(brewed: number, vs: ViewSettings): void {
    this.drawHudPlate(vs.highContrast);
    if (this.hudCount) setTex(this.hudCount, this.countTex(progressCountText(brewed, this.target)));
    const capW = SPRITES.progressCapLeft.rows[0]?.length ?? 0;
    const innerW = PROGRESS_HUD.meter.w - 2 * capW;
    const fill = Math.floor((brewed / this.target) * innerW);
    if (this.meterFill) {
      this.meterFill.setVisible(fill > 0);
      if (fill > 0 && this.meterFill.width !== fill) this.meterFill.setSize(fill, PROGRESS_HUD.meter.h);
    }
  }

  // ---- per-frame draw ----------------------------------------------------------------

  private draw(state: MagicPotState, time: number, vs: ViewSettings): void {
    const rm = vs.reducedMotion;
    const brewed = Math.min(this.target, Math.max(0, Math.floor(state.brewed)));
    this.drawSky(time, vs);
    this.drawPot(state, time, rm);
    this.drawGhost(state, time, rm);
    this.drawBubble(state);
    this.drawCupboard(state, time, rm);
    this.drawHop(time, rm);
    this.drawFinale(state, time, rm);
    this.drawHud(brewed, vs);
  }

  private drawSky(time: number, vs: ViewSettings): void {
    const rm = vs.reducedMotion;
    const twinkle = this.tex(frameAt(STAR_TWINKLE_ANIM, time, rm) >= 1 ? 'twinkle1' : 'twinkle0');
    for (const star of this.twinkles) setTex(star, twinkle);
    const drift = rm ? 0 : Math.round(time * CLOUD_DRIFT);
    CLOUDS.forEach(([, x0], i) => {
      const cloud = this.clouds[i];
      if (cloud === undefined) return;
      const base = (((x0 - drift) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN;
      const x = base < VIEW_W ? base : base - CLOUD_SPAN;
      const visible = !vs.highContrast && x > -cloud.width && x < VIEW_W;
      cloud.setVisible(visible);
      if (visible) cloud.setX(x);
    });
    const flyFrame = Math.min(1, frameAt(this.look === 'day' ? BUTTERFLY_ANIM : FIREFLY_ANIM, time, rm));
    FLIES.forEach(([x0, y0, phase], i) => {
      const fly = this.flies[i];
      if (fly === undefined) return;
      fly.setVisible(!vs.highContrast);
      if (vs.highContrast) return;
      const sway = rm ? 0 : Math.sin(time / 900 + phase);
      setTex(fly, this.tex(`fly${i % FLY_KINDS}:${flyFrame}`));
      fly.setPosition(Math.round(x0 + sway * 10), Math.round(y0 + sway * 4));
    });
  }

  /** The potion takes each ingredient's colour as it lands, and the rainbow in the finale; its bubbles move twice a second. */
  private drawPot(state: MagicPotState, time: number, rm: boolean): void {
    const colour: PotionColour = state.phase === 'finale' ? 'rainbow' : state.potion;
    const frame = frameAt(POTION_BUBBLE_ANIM, time, rm);
    if (this.potion) setTex(this.potion, this.potionTex(colour, frame));
    const since = time - this.splashSince;
    const splashing = !rm && since >= 0 && since < (POTION_SPLASH_ANIM.frames * 1000) / POTION_SPLASH_ANIM.fps;
    if (this.splash) {
      this.splash.setVisible(splashing);
      if (splashing) setTex(this.splash, this.splashTex(state.potion, frameAt(POTION_SPLASH_ANIM, since, false)));
    }
  }

  /** The ghost floats beside the pot, waves after a pick, and in the finale loops happily and gets its hat. */
  private drawGhost(state: MagicPotState, time: number, rm: boolean): void {
    const ghost = this.ghost;
    if (ghost === undefined) return;
    const finale = state.phase === 'finale' || state.readyForSummary;
    const sinceFinale = time - this.finaleSince;
    const waving = finale || time - this.waveSince < WAVE_MS;
    let key: string;
    if (rm) key = waving ? 'ghost:wave:2' : 'ghost:idle:0';
    else if (finale && sinceFinale >= 0 && sinceFinale < HD_GHOST.happyLoop.length * HAPPY_LOOP_FRAME_MS) {
      key = `ghost:happyLoop:${Math.floor(sinceFinale / HAPPY_LOOP_FRAME_MS)}`;
    } else if (waving) {
      const from = finale ? this.finaleSince : this.waveSince;
      key = `ghost:wave:${1 + (frameAt(HD_GHOST_ANIM_SPECS.wave, time - from, false) % 3)}`;
    } else key = `ghost:idle:${frameAt(HD_GHOST_ANIM_SPECS.idle, time, false)}`;
    setTex(ghost, this.tex(key));

    // The witch's hat sits on the head of whatever pose the ghost is in.
    const hat = this.hat;
    if (hat === undefined) return;
    const wearing = finale && (rm || sinceFinale >= HAT_AT_MS || !Number.isFinite(sinceFinale));
    hat.setVisible(wearing);
    if (wearing) {
      const head = this.heads.get(key) ?? { top: 4, cx: 16 };
      hat.setPosition(Math.round(GHOST_X + head.cx - M.hat.w / 2), GHOST_Y + head.top + 4 - M.hat.h);
    }
  }

  /**
   * The thought bubble with the wish at twice the size, its label card or its
   * word. It goes as the wish is picked (the ingredient's hop then has the sky
   * to itself) and comes back with the next wish; none in the finale.
   */
  private drawBubble(state: MagicPotState): void {
    const show = state.phase === 'think' || state.phase === 'scan';
    const kind = wishOf(state);
    const tag = tagFor(state, state.wanted);
    const word = wishWord(state);
    const cardW = tag === '' ? 0 : this.textures.get(this.cardTex(tag)).getSourceImage().width;
    const wordW = word === '' ? 0 : this.textures.get(this.wordTex(word)).getSourceImage().width;
    const picW = BIG + (cardW > 0 ? 6 + cardW : 0);
    const w = Math.max(picW, wordW) + 2 * BUBBLE_PAD;
    const h = BIG + 2 * BUBBLE_PAD - 2 + (word === '' ? 0 : 22);
    const x = BUBBLE_RIGHT - w;
    const y = BUBBLE_BOTTOM - h;
    for (const part of [this.bubble, this.wishPic, ...this.tail]) part?.setVisible(show);
    this.wishCard?.setVisible(show && tag !== '');
    this.wishWordImg?.setVisible(show && word !== '');
    if (!show) return;
    if (this.bubble) setTex(this.bubble, this.bubbleTex(w, h)).setPosition(x, y);
    const picX = x + Math.floor((w - picW) / 2);
    const picY = y + BUBBLE_PAD - 1;
    // The big picture's ink in the middle of its BIG x BIG place, as in the cubbies.
    const big = ingredientOffsetIn(kind, BIG, BIG, 2);
    if (this.wishPic) setTex(this.wishPic, this.tex(`big:${kind}`)).setPosition(picX + big.x, picY + big.y);
    if (this.wishCard && tag !== '') {
      setTex(this.wishCard, this.cardTex(tag)).setPosition(picX + BIG + 6, picY + Math.floor((BIG - M.cupboard.cardH) / 2));
    }
    if (this.wishWordImg && word !== '') {
      setTex(this.wishWordImg, this.wordTex(word)).setPosition(x + Math.floor((w - wordW) / 2), picY + BIG);
    }
    // The tail: three puffs from the ghost's head up to the bubble.
    const puffs: ReadonlyArray<readonly [number, number]> = [
      [GHOST_X + 14, GHOST_Y + 2],
      [GHOST_X + 9, BUBBLE_BOTTOM + 3],
      [GHOST_X + 2, BUBBLE_BOTTOM - 3],
    ];
    this.tail.forEach((img, i) => {
      const [px, py] = puffs[i]!;
      img.setPosition(px - Math.floor(img.width / 2), py - Math.floor(img.height / 2));
    });
  }

  /** The open cubbies with their ingredients, the light, the doors, the help and the cards. */
  private drawCupboard(state: MagicPotState, time: number, rm: boolean): void {
    const n = state.shelf.length;
    const open = openCubbies(n);
    const finale = state.phase === 'finale' || state.readyForSummary;
    const help = state.phase === 'scan' ? helpLevel(state) : 0;
    const litCubby = state.phase === 'scan' && state.lit >= 0 ? (open[state.lit] ?? -1) : -1;
    const wantedCubby = open[state.wanted] ?? -1;
    for (let c = 0; c < M.cupboard.cubbies; c++) {
      const isOpen = open.includes(c);
      this.doors[c]?.setVisible(!isOpen);
      this.cubbyLights[c]?.setVisible(isOpen && (c === litCubby || finale));
      this.dims[c]?.setVisible(isOpen && help >= 3 && c !== wantedCubby && !finale);
    }
    const popU = rm ? 1 : Math.min(1, Math.max(0, (time - this.popSince) / POP_MS));
    const popDy = -Math.round(POP_PX * (1 - popU) * (1 - popU));
    const wiggling = time - this.wiggleSince < MAGIC_POT_WIGGLE_MS;
    for (let s = 0; s < this.items.length; s++) {
      const item = this.items[s]!;
      const card = this.cards[s]!;
      const kind = state.shelf[s];
      const flyingAway = state.phase === 'brew' && s === state.picked;
      const showItem = kind !== undefined && !flyingAway;
      item.setVisible(showItem);
      const tag = tagFor(state, s);
      card.setVisible(kind !== undefined && tag !== '');
      if (kind === undefined) continue;
      const pos = itemPos(kind, s, n);
      if (showItem) {
        const lift = s === state.wanted && help >= 1 ? 2 : 0;
        const dx = wiggling && s === state.missSlot ? wiggleOffset(time - this.wiggleSince, rm) : 0;
        setTex(item, this.tex(`item:${kind}`)).setPosition(pos.x + dx, pos.y - lift + popDy);
      }
      if (tag !== '') {
        const tex = this.cardTex(tag);
        const w = this.textures.get(tex).getSourceImage().width;
        setTex(card, tex).setPosition(CUP_X + cubbyX(pos.cubby) + Math.floor((M.cupboard.cubbyW - w) / 2), CUP_Y + M.cupboard.cardY);
      }
    }
    const shine = this.shine;
    if (shine) {
      const on = help >= 1 && !finale;
      shine.setVisible(on);
      if (on) {
        // Centred on the wanted ingredient's ink: the middle of its cubby, 2 px up as it stands taller.
        const cubby = open[state.wanted] ?? 0;
        const half = Math.floor(M.shine / 2);
        shine.setPosition(CUP_X + cubbyX(cubby) + CUBBY_MID_X - half, CUBBY_Y + CUBBY_MID_Y - 2 - half);
      }
    }
  }

  /** The picked ingredient hops in an arc from its cubby and sinks into the potion. */
  private drawHop(time: number, rm: boolean): void {
    const img = this.flying;
    if (img === undefined) return;
    const hop = this.hop;
    const u = hop === null ? 1 : (time - hop.start) / INTO_POT_MS;
    if (hop === null || rm || u >= 1 || u < 0) {
      img.setVisible(false);
      if (u >= 1) this.hop = null;
      return;
    }
    const toX = MOUTH_X - INGREDIENT_SIZE / 2;
    const toY = MOUTH_Y - INGREDIENT_SIZE + 10;
    const ease = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
    const apex = Math.min(hop.fromY, toY) - HOP_RISE;
    // A parabola through the start, the apex at the middle and the end.
    const a = hop.fromY;
    const b = 4 * apex - 3 * a - toY;
    const c = 2 * a + 2 * toY - 4 * apex;
    const t = u;
    const y = Math.round(a + b * t + c * t * t);
    const x = Math.round(hop.fromX + (toX - hop.fromX) * (0.15 * t + 0.85 * ease));
    setTex(img, this.tex(`item:${hop.kind}`));
    img.setVisible(true).setPosition(x, y);
    // Below the potion's surface it sinks out of sight.
    const under = y + INGREDIENT_SIZE - (MOUTH_Y + 1);
    if (under > 0) img.setCrop(0, 0, INGREDIENT_SIZE, Math.max(0, INGREDIENT_SIZE - under));
    else img.setCrop();
  }

  /** The finale: the rainbow grows from the pot, the sparkles drift down, the puff as the hat comes. */
  private drawFinale(state: MagicPotState, time: number, rm: boolean): void {
    const finale = state.phase === 'finale' || state.readyForSummary;
    const since = Number.isFinite(this.finaleSince) ? time - this.finaleSince : FINALE_MS;
    const rainbow = this.rainbow;
    if (rainbow) {
      rainbow.setVisible(finale);
      if (finale) {
        const u = rm ? 1 : Math.min(1, Math.max(0, since / RAINBOW_GROW_MS));
        const shown = Math.round(M.rainbow.w * (1 - (1 - u) * (1 - u)));
        rainbow.setCrop(M.rainbow.w - shown, 0, shown, M.rainbow.h);
      }
    }
    this.sparkles.forEach((img, i) => {
      const [x, y0, speed, phase] = SPARKLES[i]!;
      img.setVisible(finale);
      if (!finale) return;
      const y = rm ? y0 + 40 : ((Math.round(y0 + since * speed) + 20) % 170) - 10;
      setTex(img, this.tex(`sparkle${frameAt(MAGIC_POT_SPARKLE_ANIM, time + phase, rm)}`)).setPosition(x, y);
    });
    const puffU = (since - HAT_AT_MS) / PUFF_MS;
    const puffing = finale && !rm && puffU >= 0 && puffU < 1;
    this.puff.forEach((img, i) => {
      img.setVisible(puffing);
      if (!puffing) return;
      const [dx, dy] = PUFF_DIRS[i]!;
      const r = 6 + 16 * puffU;
      img.setPosition(Math.round(GHOST_X + 16 + dx * r), Math.round(GHOST_Y + 2 + dy * r));
    });
  }
}

function setTex<O extends Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite>(obj: O, key: string): O {
  if (obj.texture.key !== key) obj.setTexture(key);
  return obj;
}

export const GameScene: GameSceneCtor<MagicPotState> = MagicPotScene;
export default GameScene;

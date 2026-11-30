import Phaser from 'phaser';
import {
  GAME_VIEW_H,
  GAME_VIEW_W,
  GRAVEYARD,
  HD_GHOST,
  HD_GHOST_ANIM_SPECS,
  HD_GHOST_SIZE,
  HUD_FRAME,
  PROGRESS_HUD,
  PUMPKIN_CATCH_METRICS,
  PUMPKIN_CATCH_TILES,
  SPRITES,
  STAR_TWINKLE_ANIM,
  catchZoneSprite,
  frameAt,
  gameTextureData,
  gameToInt,
  getSharedBeepPlayer,
  hdGhostSprite,
  moonSprite,
  progressCountText,
  pumpkinSprite,
  tightTextSprite,
} from '../../skeleton/src/index';
import type { GameSceneCtor, GameToken, HdGhostAnim, Sprite, ViewSettings } from '../../skeleton/src/index';
import { BASKET_POS, DROP_MS, PUMPKIN_CATCH_JINGLE, catchChime, halfWindow, soundCues } from './logic';
import type { PumpkinCatchState } from './logic';

/*
 * PUMPKIN CATCH, render only. A moonlit pumpkin patch: the night sky, the big
 * friendly moon and the hills of GHOST HOP's world, a wooden shelf on posts
 * across the patch, and under a little trapdoor in the shelf a wicker basket
 * with our friendly ghost beside it. A lit pumpkin rolls along the shelf from
 * left to right; a steady warm glow on the shelf round the trapdoor shows the
 * catch window, and a small gold arrow points at it.
 *
 * - A catch: the trapdoor swings open and the pumpkin drops into the basket
 *   (DROP_MS), a soft chime rises with the count, the ghost waves, and the next
 *   pumpkin rolls in from the left.
 * - A miss: nothing bad happens. The pumpkin rolls on and round again, and the
 *   glow grows wider with every miss in a row (the logic's help), until the
 *   whole shelf glows and any signal catches.
 * - The celebration: every pumpkin in the basket glows, the ghost waves, a
 *   short jingle plays. The scene keeps drawing under the Completion_View.
 *
 * Everything is drawn on the 320 x 240 TV grid in whole art pixels from the
 * shared art (`GRAVEYARD`, `pumpkinSprite`, `HD_GHOST`, `PUMPKIN_CATCH_TILES`),
 * every texture generated once per mode. The scene reads `getState()` and
 * `getViewSettings()` every frame and reads no input.
 *
 * Reduced motion: the pumpkin slides without turning, a catch puts it in the
 * basket at once (no drop, no open door), the ghost stays still, no star
 * twinkle. High contrast: the HC palette, no hills, halo or glow dither (the
 * window is a solid accent bar). Sound only through the shared beep player:
 * the catch chime and the jingle; a miss makes no sound.
 */

const VIEW_W = GAME_VIEW_W;
const VIEW_H = GAME_VIEW_H;
const KEY = 'pumpkin-catch';
const HC = ':hc';

const DEPTH = {
  sky: 0,
  stars: 1,
  halo: 2,
  moon: 3,
  farHills: 4,
  nearHills: 5,
  fence: 6,
  posts: 7,
  ground: 8,
  decor: 9,
  basketBack: 10,
  caught: 11,
  basketFront: 12,
  ghost: 13,
  zone: 14,
  shelf: 15,
  door: 16,
  pumpkin: 17,
  marker: 18,
  hud: 20,
} as const;

// ---- layout (whole screen px) --------------------------------------------------

const M = PUMPKIN_CATCH_METRICS;
const SKY_H = 180;
const GROUND_Y = 178;
/** The shelf's top surface: the rolling pumpkin's bottom row sits on it. */
const SHELF_Y = 120;
/** The track: place 0 is just off the left edge, place 1 just off the right edge. */
const TRACK_X0 = -16;
const TRACK_LEN = VIEW_W + 32;
const PUMPKIN = 14;
const BASKET_X = Math.round(TRACK_X0 + BASKET_POS * TRACK_LEN);
const DOOR_X = BASKET_X - Math.floor(M.door.w / 2);
const BASKET_LEFT = BASKET_X - Math.floor(M.basket.w / 2);
const BASKET_TOP = SHELF_Y + 22;
const GHOST_X = BASKET_LEFT + M.basket.w + 2;
const GHOST_Y = BASKET_TOP + M.basket.h - HD_GHOST_SIZE - 2;
const POST_XS = [22, 104, BASKET_X + 40, 300] as const;
const MOON_X = 236;
const MOON_Y = 16;

/** Quarter turns of a rolling pumpkin: one every this many px along the shelf (its circumference / 4). */
const QUARTER_TURN_PX = Math.round((Math.PI * PUMPKIN) / 4);
/** How many caught pumpkins peek over the rim. */
const SHOWN_CAUGHT = 3;
const CAUGHT_SLOTS: readonly number[] = [-12, 0, 12];
/** The ghost waves for this long after a catch. */
const WAVE_MS = 900;

const SMALL_STARS: ReadonlyArray<readonly [number, number]> = [
  [14, 18], [42, 34], [70, 12], [98, 46], [126, 22], [152, 58], [180, 30], [206, 70], [292, 54], [306, 22],
  [30, 84], [84, 96], [140, 88], [196, 104], [262, 96],
];
const TWINKLE_STARS: ReadonlyArray<readonly [number, number]> = [[56, 26], [168, 44], [224, 84], [276, 72]];
const DECOR_PUMPKINS: ReadonlyArray<readonly [number, number]> = [[10, 208], [44, 222], [250, 214], [286, 226]];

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
}

type Skinned = Phaser.GameObjects.Components.Texture & Phaser.GameObjects.GameObject;

class PumpkinCatchScene extends Phaser.Scene {
  private readonly getState: () => PumpkinCatchState;
  private readonly getViewSettings: () => ViewSettings;
  private readonly skinned: Array<{ obj: Skinned; base: string }> = [];

  private halo?: Phaser.GameObjects.Image;
  private farHills?: Phaser.GameObjects.TileSprite;
  private nearHills?: Phaser.GameObjects.TileSprite;
  private twinkles: Phaser.GameObjects.Image[] = [];
  private pumpkin?: Phaser.GameObjects.Image;
  private falling?: Phaser.GameObjects.Image;
  private door?: Phaser.GameObjects.Image;
  private ghost?: Phaser.GameObjects.Image;
  private zone?: Phaser.GameObjects.Image;
  private zoneBar?: Phaser.GameObjects.Graphics;
  private caughtImgs: Phaser.GameObjects.Image[] = [];

  private hudPlate?: Phaser.GameObjects.Graphics;
  private hudCount?: Phaser.GameObjects.Image;
  private meterFill?: Phaser.GameObjects.TileSprite;
  private hudFrameKey = '';

  private drop: Drop | null = null;
  private waveSince = Number.NEGATIVE_INFINITY;
  private prevState: PumpkinCatchState | null = null;
  private lastX = trackX(0);
  private target = 0;
  private highContrast = false;
  private ready = false;

  constructor(args: { getState: () => PumpkinCatchState; soundVolume: number; getViewSettings: () => ViewSettings }) {
    super('pumpkin-catch-scene');
    this.getState = args.getState;
    this.getViewSettings = args.getViewSettings;
  }

  create(): void {
    const vs = this.getViewSettings();
    this.highContrast = vs.highContrast;
    this.registerTextures();

    this.track(this.add.image(0, 0, this.tex('sky')).setOrigin(0, 0).setDepth(DEPTH.sky), 'sky');
    for (const [x, y] of SMALL_STARS) {
      this.track(this.add.image(x, y, this.tex('starSmall')).setOrigin(0, 0).setDepth(DEPTH.stars), 'starSmall');
    }
    for (const [x, y] of TWINKLE_STARS) {
      this.twinkles.push(this.add.image(x, y, this.tex('twinkle0')).setOrigin(0.5, 0.5).setDepth(DEPTH.stars));
    }
    const moon = this.add.image(MOON_X, MOON_Y, this.tex('moon')).setOrigin(0, 0).setDepth(DEPTH.moon);
    this.track(moon, 'moon');
    const haloW = GRAVEYARD.moonHalo.rows[0]!.length;
    const haloH = GRAVEYARD.moonHalo.rows.length;
    const moonW = moonSprite(false).rows[0]!.length;
    this.halo = this.add
      .image(MOON_X + Math.floor(moonW / 2) - Math.floor(haloW / 2), MOON_Y + Math.floor(moonW / 2) - Math.floor(haloH / 2), this.tex('moonHalo'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.halo);
    this.track(this.halo, 'moonHalo');
    this.farHills = this.add.tileSprite(0, 92, VIEW_W, 96, this.tex('farHills')).setOrigin(0, 0).setDepth(DEPTH.farHills);
    this.track(this.farHills, 'farHills');
    this.farHills.tilePositionX = 40;
    this.nearHills = this.add.tileSprite(0, 124, VIEW_W, 64, this.tex('nearHills')).setOrigin(0, 0).setDepth(DEPTH.nearHills);
    this.track(this.nearHills, 'nearHills');
    this.nearHills.tilePositionX = 90;
    const fenceH = GRAVEYARD.fence.rows.length;
    this.track(this.add.tileSprite(0, GROUND_Y - fenceH + 6, VIEW_W, fenceH, this.tex('fence')).setOrigin(0, 0).setDepth(DEPTH.fence), 'fence');

    for (const x of POST_XS) {
      this.track(this.add.image(x, SHELF_Y + M.plank.h - 2, this.tex('post')).setOrigin(0, 0).setDepth(DEPTH.posts), 'post');
    }
    const edgeH = GRAVEYARD.ground.rows.length;
    this.track(this.add.tileSprite(0, GROUND_Y, VIEW_W, edgeH, this.tex('ground')).setOrigin(0, 0).setDepth(DEPTH.ground), 'ground');
    this.track(
      this.add.tileSprite(0, GROUND_Y + edgeH, VIEW_W, VIEW_H - GROUND_Y - edgeH, this.tex('groundFill')).setOrigin(0, 0).setDepth(DEPTH.ground),
      'groundFill',
    );
    for (const [x, y] of DECOR_PUMPKINS) {
      this.track(this.add.image(x, y, this.tex('pumpkinUnlit')).setOrigin(0, 0).setDepth(DEPTH.decor), 'pumpkinUnlit');
    }

    this.track(this.add.image(BASKET_LEFT, BASKET_TOP, this.tex('basketBack')).setOrigin(0, 0).setDepth(DEPTH.basketBack), 'basketBack');
    for (let i = 0; i < SHOWN_CAUGHT; i++) {
      this.caughtImgs.push(
        this.add.image(0, 0, this.tex('pumpkinLit')).setOrigin(0.5, 1).setDepth(DEPTH.caught).setVisible(false),
      );
    }
    this.track(this.add.image(BASKET_LEFT, BASKET_TOP, this.tex('basketFront')).setOrigin(0, 0).setDepth(DEPTH.basketFront), 'basketFront');
    this.ghost = this.add.image(GHOST_X, GHOST_Y, this.tex('ghost:idle:0')).setOrigin(0, 0).setDepth(DEPTH.ghost);

    this.zone = this.add.image(BASKET_X, SHELF_Y, this.tex('starSmall')).setOrigin(0.5, 1).setDepth(DEPTH.zone);
    this.zoneBar = this.add.graphics().setDepth(DEPTH.zone);
    this.track(this.add.tileSprite(0, SHELF_Y, VIEW_W, M.plank.h, this.tex('plank')).setOrigin(0, 0).setDepth(DEPTH.shelf), 'plank');
    this.door = this.add.image(DOOR_X, SHELF_Y, this.tex('doorShut')).setOrigin(0, 0).setDepth(DEPTH.door);
    const marker = this.add
      .image(BASKET_X - 3, SHELF_Y - PUMPKIN - 12, this.tex('marker'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.marker);
    this.track(marker, 'marker');
    this.pumpkin = this.add.image(0, 0, this.tex('pumpkinLit')).setOrigin(0.5, 0.5).setDepth(DEPTH.pumpkin);
    this.falling = this.add.image(0, 0, this.tex('pumpkinLit')).setOrigin(0.5, 0.5).setDepth(DEPTH.caught).setVisible(false);
    this.buildHud();

    const state = this.getState();
    this.startRun(state);
    this.applyMode(vs.highContrast);
    this.ready = true;
    this.draw(state, this.game.loop.time, vs);
  }

  override update(time: number): void {
    if (!this.ready) return;
    const state = this.getState();
    const vs = this.getViewSettings();
    if (vs.highContrast !== this.highContrast) this.applyMode(vs.highContrast);
    const prev = this.prevState;
    if (state.target !== this.target || (prev !== null && state.caught < prev.caught)) this.startRun(state);
    else if (prev !== null && prev !== state) {
      if (state.caught > prev.caught) {
        // The caught pumpkin drops from where it was drawn; the ghost waves.
        this.drop = vs.reducedMotion ? null : { fromX: this.lastX, start: time };
        this.waveSince = time;
      }
      this.playCues(prev, state);
    }
    this.prevState = state;
    this.draw(state, time, vs);
  }

  private startRun(state: PumpkinCatchState): void {
    this.target = state.target;
    this.drop = null;
    this.waveSince = Number.NEGATIVE_INFINITY;
    this.prevState = state;
    this.hudFrameKey = '';
  }

  /** Sounds through the shared beep player only: the catch chime and the jingle. A miss plays nothing. */
  private playCues(prev: PumpkinCatchState, next: PumpkinCatchState): void {
    const cues = soundCues(prev, next);
    if (cues.catchChime === null && !cues.jingle) return;
    const player = getSharedBeepPlayer();
    if (cues.catchChime !== null) player.playPhrase(catchChime(cues.catchChime));
    if (cues.jingle) player.playPhrase(PUMPKIN_CATCH_JINGLE);
  }

  // ---- textures ----------------------------------------------------------------------

  private tex(name: string): string {
    return this.highContrast ? `${KEY}:${name}${HC}` : `${KEY}:${name}`;
  }

  private track(obj: Skinned, base: string): void {
    this.skinned.push({ obj, base });
  }

  private regModes(name: string, build: (highContrast: boolean) => Sprite): void {
    for (const hc of [false, true]) {
      const key = `${KEY}:${name}${hc ? HC : ''}`;
      if (this.textures.exists(key)) continue;
      const { data, palette } = gameTextureData(build(hc), hc);
      this.textures.generate(key, { data, palette: palette as unknown as Phaser.Types.Create.Palette, pixelWidth: 1 });
    }
  }

  private registerTextures(): void {
    const reg = (name: string, sprite: Sprite): void => this.regModes(name, () => sprite);
    const T = PUMPKIN_CATCH_TILES;
    reg('sky', buildSky());
    reg('starSmall', GRAVEYARD.starSmall);
    reg('twinkle0', GRAVEYARD.starTwinkle[0]!);
    reg('twinkle1', GRAVEYARD.starTwinkle[1]!);
    this.regModes('moon', (hc) => moonSprite(hc));
    reg('moonHalo', GRAVEYARD.moonHalo);
    reg('farHills', GRAVEYARD.farHills);
    reg('nearHills', GRAVEYARD.nearHills);
    reg('fence', GRAVEYARD.fence);
    reg('ground', GRAVEYARD.ground);
    reg('groundFill', GRAVEYARD.groundFill);
    this.regModes('pumpkinUnlit', (hc) => pumpkinSprite('unlit', hc));
    this.regModes('pumpkinLit', (hc) => pumpkinSprite('lit', hc));
    this.regModes('pumpkinGlow', (hc) => pumpkinSprite('glow', hc));
    reg('basketBack', T.basketBack);
    reg('basketFront', T.basketFront);
    reg('plank', T.plank);
    reg('post', T.post);
    reg('doorShut', T.doorShut);
    reg('doorOpen', T.doorOpen);
    reg('marker', T.marker);
    const anims: readonly HdGhostAnim[] = ['idle', 'wave'];
    for (const anim of anims) {
      HD_GHOST[anim].forEach((sprite, i) => this.regModes(`ghost:${anim}:${i}`, (hc) => hdGhostSprite(sprite, hc)));
    }
    reg('meterCapLeft', SPRITES.progressCapLeft);
    reg('meterCapRight', SPRITES.progressCapRight);
    reg('meterEmpty', SPRITES.progressCellEmpty);
    reg('meterFull', SPRITES.progressCellFull);
  }

  private zoneTex(width: number): string {
    const name = `zone:${width}`;
    this.regModes(name, () => catchZoneSprite(width));
    return this.tex(name);
  }

  private countTex(text: string): string {
    const name = `count:${text}`;
    this.regModes(name, () => tightTextSprite(text, 'c', 2));
    return this.tex(name);
  }

  private applyMode(highContrast: boolean): void {
    this.highContrast = highContrast;
    this.cameras.main.setBackgroundColor(gameToInt('nightDeep', highContrast));
    for (const { obj, base } of this.skinned) obj.setTexture(this.tex(base));
    this.halo?.setVisible(!highContrast);
    this.farHills?.setVisible(!highContrast);
    this.nearHills?.setVisible(!highContrast);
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

    this.drawZone(state, vs);
    this.drawPumpkin(state, time, rm);
    this.drawBasket(state, caught, time, rm);
    this.drawGhost(state, time, rm);
    this.drawHud(caught, vs);
  }

  /** The catch window: a steady warm glow on the shelf, as wide as the window that catches now. */
  private drawZone(state: PumpkinCatchState, vs: ViewSettings): void {
    const width = Math.min(TRACK_LEN, Math.round(2 * halfWindow(state) * TRACK_LEN));
    const done = state.caught >= state.target;
    if (this.zone) {
      setTex(this.zone, this.zoneTex(width));
      this.zone.setVisible(!vs.highContrast && !done);
    }
    const bar = this.zoneBar;
    if (bar) {
      bar.clear();
      if (vs.highContrast && !done) {
        bar.fillStyle(gameToInt('gold', true), 1);
        bar.fillRect(Math.max(0, BASKET_X - Math.floor(width / 2)), SHELF_Y - 2, Math.min(VIEW_W, width), 2);
      }
    }
  }

  /** The rolling pumpkin, turning a quarter turn every QUARTER_TURN_PX; none once every pumpkin is caught. */
  private drawPumpkin(state: PumpkinCatchState, time: number, rm: boolean): void {
    const img = this.pumpkin;
    if (img === undefined) return;
    const x = trackX(state.pos);
    this.lastX = x;
    const show = state.caught < state.target;
    img.setVisible(show);
    if (!show) return;
    const quarter = rm ? 0 : Math.floor((x - TRACK_X0) / QUARTER_TURN_PX) % 4;
    img.setPosition(x, SHELF_Y - PUMPKIN / 2).setAngle(quarter * 90);

    // The trapdoor is open while a caught pumpkin drops through it.
    const drop = this.drop;
    const dropping = drop !== null && time - drop.start < DROP_MS;
    if (this.door) setTex(this.door, this.tex(dropping ? 'doorOpen' : 'doorShut'));
    if (this.falling) {
      this.falling.setVisible(dropping);
      if (dropping && drop !== null) {
        const u = Math.min(1, (time - drop.start) / DROP_MS);
        const slide = Math.min(1, u * 3);
        const fx = Math.round(drop.fromX + (BASKET_X - drop.fromX) * slide);
        const fy = Math.round(SHELF_Y - PUMPKIN / 2 + (BASKET_TOP + M.basket.rimY - (SHELF_Y - PUMPKIN / 2)) * u * u);
        this.falling.setPosition(fx, fy).setAngle(0);
      }
    }
    if (!dropping) this.drop = null;
  }

  /** The caught pumpkins peek over the rim (up to three); in the celebration they all glow. */
  private drawBasket(state: PumpkinCatchState, caught: number, time: number, rm: boolean): void {
    const dropping = this.drop !== null && time - this.drop.start < DROP_MS && !rm;
    const inBasket = Math.max(0, caught - (dropping ? 1 : 0));
    const look = state.celebrating || state.readyForSummary ? 'pumpkinGlow' : 'pumpkinLit';
    this.caughtImgs.forEach((img, i) => {
      const show = i < Math.min(SHOWN_CAUGHT, inBasket);
      img.setVisible(show);
      if (!show) return;
      setTex(img, this.tex(look));
      img.setPosition(BASKET_X + (CAUGHT_SLOTS[i] ?? 0), BASKET_TOP + M.basket.rimY + 4 - (i === 1 ? 2 : 0));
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

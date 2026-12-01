import Phaser from 'phaser';
import {
  CANDLE_FLAME_ANIMS,
  CANDLE_KEEPER_TILES,
  DANCER_TURN_ANIM,
  GAME_VIEW_H,
  GAME_VIEW_W,
  HD_GHOST,
  HD_GHOST_ANIM_SPECS,
  HD_GHOST_SIZE,
  HUD_FRAME,
  LETTER_CARD,
  MUSIC_BOX_DAY_TILES,
  MUSIC_BOX_METRICS,
  MUSIC_BOX_TILES,
  PROGRESS_HUD,
  SPARKLE_TWINKLE_ANIM,
  SPRITES,
  frameAt,
  gameLook,
  gameToInt,
  getSharedBeepPlayer,
  hdGhostSprite,
  letterCardSprite,
  lookKeySuffix,
  lookTextureData,
  lookToInt,
  musicBoxSprite,
  musicKeySprite,
  noteSlotSprite,
  playGameBeep,
  playGamePhrase,
  progressCountText,
  pumpkinSprite,
  songPlaqueSprite,
  stageSkyBodySprite,
  stageWindowSprite,
  tightTextSprite,
} from '../../skeleton/src/index';
import type { GameLook, GameSceneCtor, GameToken, PhraseNote, Sprite, ViewSettings } from '../../skeleton/src/index';
import { KEY_CLICK, KEY_NOTCHES, keyNotch, promptLetter, soundCues } from './logic';
import type { MusicBoxState } from './logic';
import { melodyAt, phraseNotes } from './melodies';

/*
 * MUSIC BOX, render only. A haunted music box stands on a shelf on a little
 * stage at night: plum curtains, a scalloped valance, indigo wallpaper, a
 * window behind the box with the night sky, a few stars and a sleepy moon, a
 * soft pool of lamp light behind the box, a candle on its holder and a
 * friendly pumpkin. The box's lid is open; on its gold turntable our friendly ghost is
 * the dancer. A big wind-up key sits on the box's right side. A plaque under
 * the shelf names the song (the console's language).
 *
 * Everything is drawn on the 320 x 240 TV grid in whole art pixels from the
 * shared game-art module (`MUSIC_BOX_TILES`, `HD_GHOST`, a Candle Keeper
 * flame, a small pumpkin), every texture generated with `lookTextureData`
 * once per look (night, `:day` and `:hc` keys), the first time that look is
 * drawn. The scene reads
 * `getState()` and `getViewSettings()` every frame and reads no input.
 *
 * - Every accepted press turns the key one notch at once (4 frames per turn)
 *   and lights the next note of the repetition row under the shelf (rows of up
 *   to 10; the progress display top-left shows "played / total" and the meter).
 * - While a phrase plays the dancer turns on the turntable (4 poses, 3 changes
 *   a second) and one note floats up from the box for every note of the tune,
 *   rising in whole pixels and fading in three steps.
 * - The Finale plays the whole melody: the dancer turns and sparkles fall
 *   gently over the stage. The scene keeps drawing under the Completion_View.
 *
 * The moon (or the sun by day) in the window is its own sprite, drawn over the
 * window, the floating notes, the Finale's sparkles and everything else in the
 * sky; no star or cloud is near it and the notes rise left of it.
 *
 * Letters to say (`promptLetters`, the voice is the signal): a big letter card
 * beside the window shows the letter of the next repetition (A, B, C... in
 * the console language), the next one in the render of each repetition. It
 * stays lit (cream in a gold frame, a steady warm glow) for the whole run,
 * also while the box plays: the console keeps listening during the music, so
 * the child may say the next letter at any time. A repetition during a phrase
 * counts at once (the key, the note row, the card) and its music waits behind
 * the phrase, at most one phrase (see the logic).
 *
 * Day (the console's `theme` is `day`): the same stage in daylight, drawn with
 * the day tiles (`MUSIC_BOX_DAY_TILES`): soft lavender wallpaper with cream
 * diamonds, the window full of blue sky with a little sun and a cloud, and a
 * sunlit pool behind the box; the box, the curtains, the candle and the notes
 * are as at night. The theme is read every frame; a switch swaps the textures
 * only.
 *
 * Reduced motion: no floating notes (one still note above the box while it
 * plays), no sparkles, the dancer stays in one happy pose while it plays and
 * at rest otherwise, no flame sway; the key, the note row and every sound stay.
 * High contrast: the game palette's HC mapping; no wallpaper dither, window,
 * light pool or curtains' folds, the box and the key in light tones.
 *
 * Sound, only through the shared beep player (one limiter; `onSound` tells the
 * console when the box plays): the Key_Click for accepted presses and each
 * phrase from `soundCues`, soft (`playGameBeep` at the `click` level and
 * `playGamePhrase` at the `music` level of the volume).
 */

const VIEW_W = GAME_VIEW_W;
const VIEW_H = GAME_VIEW_H;
const KEY = 'music-box';

const DEPTH = {
  wall: 0,
  pool: 1,
  window: 1.5,
  skirting: 2,
  shelf: 5,
  slots: 5.5,
  props: 6,
  box: 6.5,
  key: 6.6,
  dancer: 7,
  notes: 8,
  curtains: 10,
  valance: 11,
  sparkles: 12,
  /** The window's moon or sun: over the notes and the Finale's sparkles (nothing in the sky covers it). */
  skyBody: 12.5,
  plaque: 18,
  card: 19,
  hud: 20,
} as const;

// ---- layout (whole screen px) --------------------------------------------------

const M = MUSIC_BOX_METRICS;
const SHELF_X = Math.round((VIEW_W - M.shelf.w) / 2);
const SHELF_Y = 178;
const CORBEL_XS = [SHELF_X + 22, SHELF_X + M.shelf.w - 34] as const;
const BOX_X = Math.round((VIEW_W - M.box.w) / 2);
const BOX_Y = SHELF_Y - M.box.h;
const KEY_X = BOX_X + M.box.keyMount.x - 2;
const KEY_Y = BOX_Y + M.box.keyMount.y - M.key.shaftY;
const DANCER_X = BOX_X + M.box.turntable.x - HD_GHOST_SIZE / 2;
const DANCER_Y = BOX_Y + M.box.turntable.y - HD_GHOST_SIZE;
const CANDLE_X = SHELF_X + 36;
const CANDLE_Y = SHELF_Y - M.candle.h + 2;
const PUMPKIN_RIGHT = SHELF_X + M.shelf.w - 18;
const POOL_W = MUSIC_BOX_TILES.lightPool.rows[0]!.length;
const POOL_H = MUSIC_BOX_TILES.lightPool.rows.length;
const SKIRTING_Y = VIEW_H - MUSIC_BOX_TILES.skirting.rows.length;
/** The stage window: centred behind the box, its top under the valance's bobbles, its foot behind the lid. */
const WINDOW_X = Math.round((VIEW_W - M.window.w) / 2);
const WINDOW_Y = 20;

/** The moon or the sun: its own sprite over the window, centred on its spot in the upper-right pane. */
const SKY_BODY_CX = WINDOW_X + M.window.skyBody.cx;
const SKY_BODY_CY = WINDOW_Y + M.window.skyBody.cy;

/** The repetition row: up to 10 note slots under the shelf, 14 px apart. */
const ROW_MAX = 10;
const SLOT_GAP = 14;
const SLOT_Y = SHELF_Y + 14;
/** The song plaque under the note row, centred (its body's top). */
const PLAQUE_Y = VIEW_H - M.plaque.h - M.plaque.shadow - 1;

/** The letter card beside the window, right of it, its body's top-left. */
const CARD_BODY_X = WINDOW_X + M.window.w + 4;
const CARD_BODY_Y = 24;

// ---- floating notes ------------------------------------------------------------

/** A note rises NOTE_RISE px over NOTE_LIFE_MS, in whole pixels, fading in three steps. */
const NOTE_LIFE_MS = 1300;
const NOTE_RISE = 30;
const NOTE_FADE: readonly { readonly untilMs: number; readonly alpha: number }[] = [
  { untilMs: 650, alpha: 1 },
  { untilMs: 1000, alpha: 0.66 },
  { untilMs: NOTE_LIFE_MS, alpha: 0.33 },
];
/** The notes' lanes over the lid, left of the window's moon or sun (which is drawn over them anyway). */
const NOTE_LANES: readonly number[] = [-28, -15, -2, 10];
const MAX_NOTES = 10;
const NOTE_FROM_X = BOX_X + M.box.notesFrom.x - Math.floor(M.note.w / 2);
const NOTE_FROM_Y = BOX_Y + M.box.notesFrom.y - M.note.h;

// ---- the dancer ----------------------------------------------------------------

/** Reduced motion: the one still happy pose (waving, hand up) while the box plays. */
const STILL_HAPPY = 1;

// ---- sparkles --------------------------------------------------------------------

const SPARKLES: ReadonlyArray<{ readonly x: number; readonly speed: number; readonly phase: number }> = [
  { x: 72, speed: 22, phase: 10 },
  { x: 96, speed: 30, phase: 120 },
  { x: 118, speed: 26, phase: 60 },
  { x: 140, speed: 34, phase: 170 },
  { x: 162, speed: 24, phase: 30 },
  { x: 184, speed: 28, phase: 140 },
  { x: 206, speed: 32, phase: 90 },
  { x: 228, speed: 23, phase: 190 },
  { x: 250, speed: 29, phase: 40 },
];
const SPARKLE_TOP = 24;
const SPARKLE_SPAN = SHELF_Y - SPARKLE_TOP;

interface FloatingNote {
  readonly born: number;
  readonly lane: number;
  readonly colour: number;
}

type Skinned = Phaser.GameObjects.Components.Texture & Phaser.GameObjects.GameObject;

class MusicBoxScene extends Phaser.Scene {
  private readonly getState: () => MusicBoxState;
  private readonly getViewSettings: () => ViewSettings;
  private readonly skinned: Array<{ obj: Skinned; base: string }> = [];

  private pool?: Phaser.GameObjects.Image;
  private wall?: Phaser.GameObjects.TileSprite;
  private window?: Phaser.GameObjects.Image;
  private skyBody?: Phaser.GameObjects.Image;
  private plaque?: Phaser.GameObjects.Image;
  private card?: Phaser.GameObjects.Image;
  private box?: Phaser.GameObjects.Image;
  private key?: Phaser.GameObjects.Image;
  private dancer?: Phaser.GameObjects.Image;
  private flame?: Phaser.GameObjects.Image;
  private slotImgs: Phaser.GameObjects.Image[] = [];
  private noteImgs: Phaser.GameObjects.Image[] = [];
  private stillNote?: Phaser.GameObjects.Image;
  private sparkleImgs: Phaser.GameObjects.Image[] = [];

  private hudPlate?: Phaser.GameObjects.Graphics;
  private hudCount?: Phaser.GameObjects.Image;
  private meterFill?: Phaser.GameObjects.TileSprite;
  private hudFrameKey = '';

  private notes: FloatingNote[] = [];
  /** Scene times at which the playing phrase's notes start; each sends one floating note up. */
  private pendingNotes: Array<{ readonly at: number; readonly colour: number }> = [];
  private nextLane = 0;
  private danceSince = 0;
  private wasPlaying = false;
  private finaleSince: number | null = null;
  private prevState: MusicBoxState | null = null;
  private target = 0;
  private melodyIndex = -1;
  /** The look drawn now: night, day or high contrast (`gameLook` of the view settings). */
  private look: GameLook = 'night';
  /** Every texture's sprite per look, so a look's textures are generated on its first use. */
  private readonly builders = new Map<string, (look: GameLook) => Sprite>();
  private ready = false;

  constructor(args: { getState: () => MusicBoxState; soundVolume: number; getViewSettings: () => ViewSettings }) {
    super('music-box-scene');
    this.getState = args.getState;
    this.getViewSettings = args.getViewSettings;
  }

  create(): void {
    const vs = this.getViewSettings();
    this.look = gameLook(vs);
    this.registerTextures();

    this.wall = this.add.tileSprite(0, 0, VIEW_W, VIEW_H, this.tex('wall')).setOrigin(0, 0).setDepth(DEPTH.wall);
    this.track(this.wall, 'wall');
    this.pool = this.add
      .image(Math.round(VIEW_W / 2 - POOL_W / 2), Math.round(BOX_Y + 40 - POOL_H / 2), this.tex('lightPool'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.pool);
    this.track(this.pool, 'lightPool');
    this.window = this.add.image(WINDOW_X, WINDOW_Y, this.tex('window')).setOrigin(0, 0).setDepth(DEPTH.window);
    this.track(this.window, 'window');
    // The moon (17 px) and the sun (19 px) share one centre pixel; placed per look in `applyLook`.
    this.skyBody = this.add.image(SKY_BODY_CX, SKY_BODY_CY, this.tex('skyBody')).setOrigin(0, 0).setDepth(DEPTH.skyBody);
    this.track(this.skyBody, 'skyBody');
    this.track(this.add.image(0, SKIRTING_Y, this.tex('skirting')).setOrigin(0, 0).setDepth(DEPTH.skirting), 'skirting');

    this.track(this.add.image(SHELF_X, SHELF_Y, this.tex('shelf')).setOrigin(0, 0).setDepth(DEPTH.shelf), 'shelf');
    for (const x of CORBEL_XS) {
      this.track(this.add.image(x, SHELF_Y + M.shelf.h - 1, this.tex('corbel')).setOrigin(0, 0).setDepth(DEPTH.shelf), 'corbel');
    }
    this.track(this.add.image(CANDLE_X, CANDLE_Y, this.tex('candle')).setOrigin(0, 0).setDepth(DEPTH.props), 'candle');
    this.flame = this.add.image(0, 0, this.tex('flame:0')).setOrigin(0, 0).setDepth(DEPTH.props + 0.1);
    const pumpkin = this.add.image(PUMPKIN_RIGHT, SHELF_Y + 1, this.tex('pumpkin')).setOrigin(1, 1).setDepth(DEPTH.props);
    this.track(pumpkin, 'pumpkin');

    this.box = this.add.image(BOX_X, BOX_Y, this.tex('box')).setOrigin(0, 0).setDepth(DEPTH.box);
    this.track(this.box, 'box');
    this.key = this.add.image(KEY_X, KEY_Y, this.tex('key0')).setOrigin(0, 0).setDepth(DEPTH.key);
    this.dancer = this.add.image(DANCER_X, DANCER_Y, this.tex('ghost:idle:0')).setOrigin(0, 0).setDepth(DEPTH.dancer);
    this.stillNote = this.add.image(NOTE_FROM_X + 26, NOTE_FROM_Y - 6, this.tex('note0')).setOrigin(0, 0).setDepth(DEPTH.notes);
    this.track(this.stillNote, 'note0');

    const curtainW = M.curtain.w;
    this.track(this.add.image(0, 0, this.tex('curtainLeft')).setOrigin(0, 0).setDepth(DEPTH.curtains), 'curtainLeft');
    this.track(
      this.add.image(VIEW_W - curtainW, 0, this.tex('curtainRight')).setOrigin(0, 0).setDepth(DEPTH.curtains),
      'curtainRight',
    );
    this.track(this.add.image(0, 0, this.tex('valance')).setOrigin(0, 0).setDepth(DEPTH.valance), 'valance');
    for (let i = 0; i < SPARKLES.length; i++) {
      this.sparkleImgs.push(this.add.image(0, 0, this.tex('sparkle0')).setOrigin(0, 0).setDepth(DEPTH.sparkles).setVisible(false));
    }
    this.buildHud();
    this.plaque = this.add.image(0, PLAQUE_Y, this.tex('skyBody')).setOrigin(0, 0).setDepth(DEPTH.plaque);
    this.card = this.add
      .image(CARD_BODY_X - LETTER_CARD.margin, CARD_BODY_Y - LETTER_CARD.margin, this.tex('skyBody'))
      .setOrigin(0, 0)
      .setDepth(DEPTH.card)
      .setVisible(false);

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
    // High contrast and the day/night theme may change while the box plays: swap the look only.
    const look = gameLook(vs);
    if (look !== this.look) this.applyLook(look);
    // A new run (play again, or a new target or melody): draw it at once from the start.
    if (state.target !== this.target || state.melodyIndex !== this.melodyIndex || (this.prevState !== null && state.turns < this.prevState.turns)) {
      this.startRun(state, time);
    }
    const prev = this.prevState;
    this.prevState = state;
    if (prev !== null && prev !== state) this.playCues(prev, state, time);
    this.draw(state, time, vs);
  }

  /** A fresh run: no notes in the air, no sparkles, the dancer at rest, no sound carried over. */
  private startRun(state: MusicBoxState, time: number): void {
    this.target = state.target;
    this.melodyIndex = state.melodyIndex;
    this.notes = [];
    this.pendingNotes = [];
    this.danceSince = time;
    this.wasPlaying = state.playing;
    this.finaleSince = null;
    this.prevState = state;
    this.hudFrameKey = '';
  }

  /**
   * Plays the sounds of one update through the shared beep player only: the
   * Key_Click, then the phrase that starts. Each is reported through `onSound`,
   * so the console knows when the box plays its own sound. The player plays
   * nothing at volume 0. Also queues the floating notes of a phrase that
   * starts (one per note of the tune).
   */
  private playCues(prev: MusicBoxState, next: MusicBoxState, time: number): void {
    const melody = melodyAt(next.melodyIndex);
    const cues = soundCues(prev, next, (k) => phraseNotes(melody, k));
    if (!cues.click && cues.phrase === null) return;
    const player = getSharedBeepPlayer();
    if (cues.click) playGameBeep(player, 'click', KEY_CLICK);
    if (cues.phrase !== null) {
      playGamePhrase(player, 'music', cues.phrase);
      this.queueNotes(cues.phrase, time);
    }
  }

  private queueNotes(notes: readonly PhraseNote[], time: number): void {
    this.pendingNotes = notes.map((note) => ({ at: time + note.startMs, colour: Math.round(note.frequency) % 4 }));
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
    const T = MUSIC_BOX_TILES;
    const D = MUSIC_BOX_DAY_TILES;
    this.regLooks('wall', (look) => (look === 'day' ? D.wall : T.wall));
    this.regLooks('lightPool', (look) => (look === 'day' ? D.lightPool : T.lightPool));
    this.regLooks('window', (look) => stageWindowSprite(look === 'day' ? 'day' : 'night'));
    this.regLooks('skyBody', (look) => stageSkyBodySprite(look === 'day' ? 'day' : 'night'));
    reg('skirting', T.skirting);
    reg('shelf', T.shelf);
    reg('corbel', T.corbel);
    reg('candle', T.candle);
    reg('curtainLeft', T.curtain);
    reg('curtainRight', { rows: T.curtain.rows.map((row) => [...row].reverse().join('')) });
    reg('valance', T.valance);
    this.regModes('box', (hc) => musicBoxSprite(hc));
    for (let n = 0; n < KEY_NOTCHES; n++) this.regModes(`key${n}`, (hc) => musicKeySprite(n, hc));
    this.regModes('slotLit', (hc) => noteSlotSprite(true, hc));
    this.regModes('slotUnlit', (hc) => noteSlotSprite(false, hc));
    T.floatNotes.forEach((sprite, i) => reg(`note${i}`, sprite));
    reg('noteIcon', T.noteIcon);
    this.regModes('pumpkin', (hc) => pumpkinSprite('lit', hc));
    CANDLE_KEEPER_TILES.candleFlames[1]!.forEach((sprite, i) => reg(`flame:${i}`, sprite));
    T.sparkle.forEach((sprite, i) => this.regLooks(`sparkle${i}`, (look) => (look === 'day' ? D.sparkle[i]! : sprite)));
    HD_GHOST.idle.forEach((sprite, i) => this.regModes(`ghost:idle:${i}`, (hc) => hdGhostSprite(sprite, hc)));
    T.dancer.forEach((sprite, i) => this.regModes(`dancer${i}`, (hc) => hdGhostSprite(sprite, hc)));
    reg('meterCapLeft', SPRITES.progressCapLeft);
    reg('meterCapRight', SPRITES.progressCapRight);
    reg('meterEmpty', SPRITES.progressCellEmpty);
    reg('meterFull', SPRITES.progressCellFull);
  }

  private countTex(text: string): string {
    const name = `count:${text}`;
    this.regModes(name, () => tightTextSprite(text, 'c', 2));
    return this.tex(name);
  }

  /** The song plaque for a song's name (generated once per name and look). */
  private plaqueTex(title: string): string {
    const name = `plaque:${title}`;
    this.regModes(name, () => songPlaqueSprite(title));
    return this.tex(name);
  }

  /** The lit letter card for a letter (generated once per letter and look). */
  private cardTex(letter: string): string {
    const name = `card:${letter}`;
    this.regModes(name, (hc) => letterCardSprite(letter, 'lit', hc));
    return this.tex(name);
  }

  /**
   * Draw in `look` from now on: generate its textures the first time and swap
   * every look-dependent object; the wall, the window and the room's glow drop
   * out in high contrast. Nothing of the run changes.
   */
  private applyLook(look: GameLook): void {
    this.look = look;
    for (const name of this.builders.keys()) this.generate(name, look);
    const highContrast = look === 'highContrast';
    this.cameras.main.setBackgroundColor(lookToInt('indigoDeep', look));
    for (const { obj, base } of this.skinned) obj.setTexture(this.tex(base));
    this.pool?.setVisible(!highContrast);
    this.wall?.setVisible(!highContrast);
    this.window?.setVisible(!highContrast);
    if (this.skyBody) {
      const { width, height } = this.textures.get(this.tex('skyBody')).getSourceImage();
      this.skyBody.setPosition(SKY_BODY_CX - Math.floor(width / 2), SKY_BODY_CY - Math.floor(height / 2)).setVisible(!highContrast);
    }
    this.hudFrameKey = '';
  }

  // ---- the progress display (as in GHOST HOP and CANDLE KEEPER) ----------------------

  private buildHud(): void {
    const { icon, count, meter } = PROGRESS_HUD;
    const capW = SPRITES.progressCapLeft.rows[0]?.length ?? 0;
    const innerW = meter.w - 2 * capW;
    this.hudPlate = this.add.graphics().setDepth(DEPTH.hud);
    const iconImg = this.add.image(icon.x, icon.y - 1, this.tex('noteIcon')).setOrigin(0, 0).setDepth(DEPTH.hud + 1);
    this.track(iconImg, 'noteIcon');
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

  /** The plate: an `ink` line, an `indigo` bevel and an `indigoDeep` fill; white frames on black in high contrast. */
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

  private drawHud(turns: number, vs: ViewSettings): void {
    this.drawHudPlate(vs.highContrast);
    if (this.hudCount) setTex(this.hudCount, this.countTex(progressCountText(turns, this.target)));
    const capW = SPRITES.progressCapLeft.rows[0]?.length ?? 0;
    const innerW = PROGRESS_HUD.meter.w - 2 * capW;
    const fill = Math.floor((turns / this.target) * innerW);
    if (this.meterFill) {
      this.meterFill.setVisible(fill > 0);
      if (fill > 0 && this.meterFill.width !== fill) this.meterFill.setSize(fill, PROGRESS_HUD.meter.h);
    }
  }

  // ---- per-frame draw ----------------------------------------------------------------

  private draw(state: MusicBoxState, time: number, vs: ViewSettings): void {
    const rm = vs.reducedMotion;
    const turns = Math.min(this.target, Math.max(0, Math.floor(state.turns)));

    if (this.key) setTex(this.key, this.tex(`key${keyNotch(state)}`));
    this.drawFlame(time, rm);
    this.drawDancer(state, time, rm);
    this.drawSlots(turns);
    this.drawNotes(state, time, rm);
    this.drawSparkles(state, time, rm);
    this.drawHud(turns, vs);
    this.drawPlaque(state);
    this.drawCard(state);
  }

  /** The plaque under the shelf names the song in the run's language. */
  private drawPlaque(state: MusicBoxState): void {
    if (this.plaque === undefined) return;
    setTex(this.plaque, this.plaqueTex(melodyAt(state.melodyIndex).title[state.language]));
    // The plaque's body (its width less the shadow) centred, on a whole pixel.
    this.plaque.setX(Math.round((VIEW_W - (this.plaque.width - M.plaque.shadow)) / 2));
  }

  /**
   * The letter card (voice mode only): the letter of the next repetition, lit
   * and ready the whole time, during the music too (the console keeps
   * listening while the box plays); the next letter in the render of each
   * repetition; gone once every repetition is done.
   */
  private drawCard(state: MusicBoxState): void {
    const card = this.card;
    if (card === undefined) return;
    const letter = promptLetter(state);
    card.setVisible(letter !== '');
    if (letter !== '') setTex(card, this.cardTex(letter));
  }

  /** The candle's small flame on its wick, swaying in shape only (still under reduced motion). */
  private drawFlame(time: number, rm: boolean): void {
    const flame = this.flame;
    if (flame === undefined) return;
    const frames = CANDLE_KEEPER_TILES.candleFlames[1]!;
    const sway = frameAt(CANDLE_FLAME_ANIMS[1]!, time, rm);
    const sprite = frames[sway] ?? frames[0]!;
    const w = sprite.rows[0]?.length ?? 0;
    const h = sprite.rows.length;
    setTex(flame, this.tex(`flame:${sway}`));
    flame.setPosition(CANDLE_X + M.candle.wick.x - Math.floor(w / 2), CANDLE_Y + M.candle.wick.y - (h - 1));
  }

  /**
   * The dancer on the turntable: it turns while a phrase plays (from the pose
   * it had, 3 changes a second), and floats gently at rest. Reduced motion: one
   * happy pose while the box plays, the calm rest frame otherwise.
   */
  private drawDancer(state: MusicBoxState, time: number, rm: boolean): void {
    const dancer = this.dancer;
    if (dancer === undefined) return;
    if (state.playing && !this.wasPlaying) this.danceSince = time;
    if (!state.playing && this.wasPlaying) this.danceSince = time;
    this.wasPlaying = state.playing;
    if (state.playing) {
      const pose = rm ? STILL_HAPPY : frameAt(DANCER_TURN_ANIM, time - this.danceSince, false);
      setTex(dancer, this.tex(`dancer${pose}`));
    } else {
      setTex(dancer, this.tex(`ghost:idle:${frameAt(HD_GHOST_ANIM_SPECS.idle, time - this.danceSince, rm)}`));
    }
  }

  /** The repetition row: up to 10 slots; a note lights for every accepted repetition. */
  private drawSlots(turns: number): void {
    const target = this.target;
    const block = Math.floor(Math.max(0, Math.min(turns, target - 1)) / ROW_MAX);
    const inRow = Math.min(ROW_MAX, target - block * ROW_MAX);
    const lit = Math.max(0, Math.min(inRow, turns - block * ROW_MAX));
    const rowW = (inRow - 1) * SLOT_GAP + M.note.w;
    const x0 = Math.round(VIEW_W / 2 - rowW / 2);
    for (let i = 0; i < ROW_MAX; i++) {
      let img = this.slotImgs[i];
      if (img === undefined) {
        img = this.add.image(0, 0, this.tex('slotUnlit')).setOrigin(0, 0).setDepth(DEPTH.slots);
        this.slotImgs.push(img);
      }
      const shown = i < inRow;
      img.setVisible(shown);
      if (!shown) continue;
      setTex(img, this.tex(i < lit ? 'slotLit' : 'slotUnlit'));
      img.setPosition(x0 + i * SLOT_GAP, SLOT_Y);
    }
  }

  /**
   * The floating notes: one leaves the box for every note of the tune as it
   * starts, rises NOTE_RISE px in whole pixels with a one-pixel sway and fades
   * in three steps. Reduced motion: one still note beside the lid while the box plays.
   */
  private drawNotes(state: MusicBoxState, time: number, rm: boolean): void {
    const due = this.pendingNotes.filter((n) => n.at <= time);
    this.pendingNotes = this.pendingNotes.filter((n) => n.at > time);
    if (!rm) {
      for (const n of due) {
        this.notes.push({ born: n.at, lane: this.nextLane, colour: n.colour });
        this.nextLane = (this.nextLane + 1) % NOTE_LANES.length;
      }
    }
    this.notes = rm ? [] : this.notes.filter((n) => time - n.born < NOTE_LIFE_MS).slice(-MAX_NOTES);
    let used = 0;
    for (const note of this.notes) {
      const age = time - note.born;
      const img = this.pooledNote(used++);
      const rise = Math.floor((age / NOTE_LIFE_MS) * NOTE_RISE);
      const sway = [0, 1, 0, -1][Math.floor(age / 260) % 4] ?? 0;
      const alpha = NOTE_FADE.find((step) => age < step.untilMs)?.alpha ?? 0.33;
      setTex(img, this.tex(`note${note.colour}`));
      img.setPosition(NOTE_FROM_X + (NOTE_LANES[note.lane] ?? 0) + sway, NOTE_FROM_Y - rise).setAlpha(alpha).setVisible(true);
    }
    for (let i = used; i < this.noteImgs.length; i++) this.noteImgs[i]!.setVisible(false);
    this.stillNote?.setVisible(rm && state.playing);
  }

  private pooledNote(i: number): Phaser.GameObjects.Image {
    let img = this.noteImgs[i];
    if (img === undefined) {
      img = this.add.image(0, 0, this.tex('note0')).setOrigin(0, 0).setDepth(DEPTH.notes);
      this.noteImgs.push(img);
    }
    return img;
  }

  /** The Finale's sparkles fall slowly over the stage and twinkle twice a second. None under reduced motion. */
  private drawSparkles(state: MusicBoxState, time: number, rm: boolean): void {
    if (state.finaleStarted) this.finaleSince ??= time;
    const show = state.finaleStarted && state.playing && !rm && this.finaleSince !== null;
    SPARKLES.forEach((spark, i) => {
      const img = this.sparkleImgs[i];
      if (img === undefined) return;
      img.setVisible(show);
      if (!show) return;
      const t = (time - (this.finaleSince ?? time)) / 1000;
      const y = SPARKLE_TOP + Math.floor((spark.phase + t * spark.speed) % SPARKLE_SPAN);
      const frame = frameAt(SPARKLE_TWINKLE_ANIM, time + spark.phase * 10, false);
      setTex(img, this.tex(`sparkle${frame}`));
      img.setPosition(spark.x - 3, y);
    });
  }
}

/** Set a texture only when it changes (most frames change nothing). */
function setTex(obj: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite, key: string): void {
  if (obj.texture.key !== key) obj.setTexture(key);
}

export const GameScene: GameSceneCtor<MusicBoxState> = MusicBoxScene;
export default GameScene;

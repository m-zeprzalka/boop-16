/**
 * The face preview while a child plays with the face (Phaser; drawn by the console
 * scene, never on the TV picture): a small mirrored picture of the front camera on
 * the art grid (so it reads as a 16-bit picture), a meter of the gesture with its
 * on line, and a status line: "Starting the camera…", "Getting ready…", then "Face
 * found" or "Move into the camera view". `planFacePreview` places it. In the compact
 * hints (the strip under the TV, a phone's column) the meter stands upright beside the
 * picture and there is no status line: the instruction plaque says it instead (the scene
 * redraws on `onStatusChange`).
 *
 * The picture is drawn into a small canvas texture from the camera's video element
 * after every reading: it stays in the page's memory and is never stored or sent.
 * In high contrast it is grey with more contrast, on black with a white border.
 *
 * Calm by design: the status follows the face with a little delay (`FACE_LOST_MS`), so
 * a frame the model misses never flickers the text; the lit look (the meter's mint fill
 * and the picture's mint frame while the signal is on) changes at most `FACE_LIT_MIN_MS`
 * apart, so it never changes more than 3 times a second.
 *
 * _Requirements: face-adapter 3.2, 3.3, 3.6_
 */
import type Phaser from 'phaser';
import type { FaceReading, FaceStatus } from '../adapters/face-adapter';
import { FACE_METER_ON_SHARE, faceMeterShare } from '../adapters/face-gate';
import { FACE_PREVIEW_TEXT_LINES, type FacePreviewPlan } from './art/face-preview-layout';
import { MAX_FLASH_HZ } from './art/motion';
import { hexOf, type PaletteToken } from './art/palette';
import { centreBlockY, setText, type TextBlock } from './art/typography';

/** What boot tells the preview: where the face source stands and the camera's video (null until it is open). */
export interface FacePreviewFeed {
  readonly status: FaceStatus;
  readonly video: HTMLVideoElement | null;
}

/** What the preview needs from the scene that draws it. */
export interface FacePreviewHost {
  readonly scene: Phaser.Scene;
  highContrast(): boolean;
  colour(token: PaletteToken): number;
  tr(key: string): string;
  /** Stamps a set text block at (x, y) in a colour (the scene's own text path). */
  stampText(layer: Phaser.GameObjects.Container, block: TextBlock, x: number, y: number, token: PaletteToken): void;
  /**
   * The status changed while the preview has no status line of its own (the compact hints):
   * the instruction plaque shows it instead, so the scene redraws.
   */
  onStatusChange?(): void;
}

/**
 * When a game first finds the face, the status says "Get ready…" this long before the game's
 * own sentence: a calm moment while the face settles (the face gate counts nothing then).
 */
export const FACE_READY_MS = 1000;

/** The status says "Move into the camera view" only once no face was seen for this long. */
export const FACE_LOST_MS = 700;
/** The lit look changes at most this often: a whole on and off cycle at most MAX_FLASH_HZ times a second. */
export const FACE_LIT_MIN_MS = Math.ceil(1000 / (2 * MAX_FLASH_HZ));

const TEXTURE_KEY = 'face:camera';

export class FacePreview {
  private feed: FacePreviewFeed | null = null;
  private plan: FacePreviewPlan | null = null;
  private reading: FaceReading | null = null;
  private lastFaceAt = Number.NEGATIVE_INFINITY;
  /** When this game first found the face (for "Get ready…"). */
  private firstFaceAt: number | null = null;
  private lit = false;
  private litAt = Number.NEGATIVE_INFINITY;
  private texture: Phaser.Textures.CanvasTexture | null = null;
  private meter: Phaser.GameObjects.Graphics | null = null;
  private frame: Phaser.GameObjects.Graphics | null = null;
  private textLayer: Phaser.GameObjects.Container | null = null;
  private shownKey: string | null = null;
  /** The status the scene last drew (the plaque's sentence when the preview has no status line). */
  private drawnKey: string | null = null;

  constructor(private readonly host: FacePreviewHost) {}

  /** True while the face source runs (the scene then leaves room for the preview). */
  get active(): boolean {
    return this.feed !== null;
  }

  /** The face source's status and video; null when it stops. The scene redraws after this. */
  setFeed(feed: FacePreviewFeed | null): void {
    if (feed === null || this.feed?.video !== feed.video) {
      this.reading = null;
      this.lastFaceAt = Number.NEGATIVE_INFINITY;
      this.firstFaceAt = null;
      this.lit = false;
      this.litAt = Number.NEGATIVE_INFINITY;
    }
    this.feed = feed;
    if (feed === null) this.plan = null;
  }

  /** Draws the whole preview in `layer` (from the scene's redraw; the layer was just cleared). */
  draw(layer: Phaser.GameObjects.Container, plan: FacePreviewPlan, nowMs: number): void {
    const scene = this.host.scene;
    this.plan = plan;
    const hc = this.host.highContrast();
    const g = scene.add.graphics();
    layer.add(g);
    this.paper(g, plan.paper, hc);
    // The picture: a canvas texture as large as the picture rect, one texel per art px.
    const { w, h } = plan.picture;
    if (this.texture === null || this.texture.width !== w || this.texture.height !== h || !scene.textures.exists(TEXTURE_KEY)) {
      if (scene.textures.exists(TEXTURE_KEY)) scene.textures.remove(TEXTURE_KEY);
      this.texture = scene.textures.createCanvas(TEXTURE_KEY, Math.max(1, w), Math.max(1, h));
    }
    this.paint(hc);
    layer.add(scene.add.image(plan.picture.x, plan.picture.y, TEXTURE_KEY).setOrigin(0, 0));
    this.frame = scene.add.graphics();
    layer.add(this.frame);
    this.meter = scene.add.graphics();
    layer.add(this.meter);
    this.textLayer = scene.add.container(0, 0);
    layer.add(this.textLayer);
    this.shownKey = null;
    this.drawnKey = this.statusKey(nowMs);
    this.refresh(nowMs);
  }

  /** One more reading of the face model: the picture, the meter and the status follow it. */
  push(reading: FaceReading, nowMs: number): void {
    this.reading = reading;
    if (reading.face) {
      this.lastFaceAt = nowMs;
      this.firstFaceAt ??= nowMs;
    }
    if (reading.on !== this.lit && nowMs - this.litAt >= FACE_LIT_MIN_MS) {
      this.lit = reading.on;
      this.litAt = nowMs;
    }
    if (this.plan === null || this.meter === null || !this.meter.active) return;
    this.paint(this.host.highContrast());
    this.refresh(nowMs);
    // No status line here: the instruction plaque says it, and is redrawn when it changes.
    if (this.plan.text === null) {
      const key = this.statusKey(nowMs);
      if (key !== this.drawnKey) {
        this.drawnKey = key;
        this.host.onStatusChange?.();
      }
    }
  }

  /** The status line's I18n key now. */
  statusKey(nowMs: number): string {
    const status = this.feed?.status ?? 'starting';
    if (status === 'starting') return 'face.status.starting';
    if (status === 'loading') return 'face.status.loading';
    // The model is ready but has not read a frame yet: still getting ready.
    if (this.reading === null) return 'face.status.loading';
    if (!(nowMs - this.lastFaceAt < FACE_LOST_MS)) return 'face.status.searching';
    // The first second with the face in this game: "Get ready…", then the game's sentence.
    return this.firstFaceAt !== null && nowMs - this.firstFaceAt < FACE_READY_MS ? 'face.status.ready' : 'face.status.found';
  }

  /** Forgets the texture (the scene is going away). */
  destroy(): void {
    const scene = this.host.scene;
    if (scene.textures?.exists(TEXTURE_KEY)) scene.textures.remove(TEXTURE_KEY);
    this.texture = null;
    this.feed = null;
    this.plan = null;
  }

  /** Cream paper with one ink outline and a hard 2-px ink shadow; black with a white border in high contrast. */
  private paper(g: Phaser.GameObjects.Graphics, r: FacePreviewPlan['paper'], hc: boolean): void {
    if (hc) {
      g.fillStyle(0xffffff, 1);
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle(0x000000, 1);
      g.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
      return;
    }
    g.fillStyle(this.host.colour('ink'), 1);
    g.fillRect(r.x + 2, r.y + 2, r.w, r.h);
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle(this.host.colour('cream'), 1);
    g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  }

  /** Draws the mirrored camera picture (centre crop, 4:3) into the texture. */
  private paint(hc: boolean): void {
    const texture = this.texture;
    if (texture === null) return;
    const ctx = texture.getContext();
    const w = texture.width;
    const h = texture.height;
    ctx.save();
    ctx.fillStyle = hexOf('indigoDeep', hc);
    ctx.fillRect(0, 0, w, h);
    const video = this.feed?.video ?? null;
    if (video !== null && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      let sw = vw;
      let sh = (vw * 3) / 4;
      if (sh > vh) {
        sh = vh;
        sw = (vh * 4) / 3;
      }
      ctx.imageSmoothingEnabled = true;
      if (hc) ctx.filter = 'grayscale(1) contrast(1.4)';
      // Mirrored, like a mirror: the child's right hand is on the right.
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      try {
        ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, w, h);
      } catch {
        // A frame that cannot be drawn yet: the plate stays dark.
      }
    }
    ctx.restore();
    texture.refresh();
  }

  /** The picture's frame, the meter and the status line for the current reading. */
  private refresh(nowMs: number): void {
    const plan = this.plan;
    const meter = this.meter;
    const frame = this.frame;
    const textLayer = this.textLayer;
    if (plan === null || meter === null || frame === null || textLayer === null || !meter.active) return;
    const hc = this.host.highContrast();
    const c = (token: PaletteToken): number => this.host.colour(token);
    // The picture's 1-px frame: ink, mint while the signal is on (white and yellow in high contrast).
    const p = plan.picture;
    frame.clear();
    frame.fillStyle(this.lit ? c(hc ? 'gold' : 'mint') : hc ? 0xffffff : c('ink'), 1);
    frame.fillRect(p.x - 1, p.y - 1, p.w + 2, 1);
    frame.fillRect(p.x - 1, p.y + p.h, p.w + 2, 1);
    frame.fillRect(p.x - 1, p.y, 1, p.h);
    frame.fillRect(p.x + p.w, p.y, 1, p.h);
    // The meter: an ink track, the smoothed score as a fill, a gold line where it turns on.
    const m = plan.meter;
    meter.clear();
    meter.fillStyle(hc ? 0xffffff : c('ink'), 1);
    meter.fillRect(m.x, m.y, m.w, m.h);
    meter.fillStyle(hc ? 0x000000 : c('indigoDeep'), 1);
    meter.fillRect(m.x + 1, m.y + 1, m.w - 2, m.h - 2);
    const reading = this.reading;
    const share = reading === null ? 0 : faceMeterShare(reading.level, reading.params);
    const fill = this.lit ? c(hc ? 'gold' : 'mint') : hc ? 0xffffff : c('lavender');
    if (plan.meterUpright) {
      // Upright beside the picture: it fills from the bottom; the on line across it.
      const fillH = Math.round(share * (m.h - 2));
      if (fillH > 0) {
        meter.fillStyle(fill, 1);
        meter.fillRect(m.x + 1, m.y + m.h - 1 - fillH, m.w - 2, fillH);
      }
      meter.fillStyle(c('gold'), 1);
      meter.fillRect(m.x, m.y + m.h - 1 - Math.round(FACE_METER_ON_SHARE * (m.h - 2)), m.w, 1);
    } else {
      const fillW = Math.round(share * (m.w - 2));
      if (fillW > 0) {
        meter.fillStyle(fill, 1);
        meter.fillRect(m.x + 1, m.y + 1, fillW, m.h - 2);
      }
      meter.fillStyle(c('gold'), 1);
      meter.fillRect(m.x + 1 + Math.round(FACE_METER_ON_SHARE * (m.w - 2)), m.y, 1, m.h);
    }
    // The status line: set again only when it changes (none in the compact hints).
    if (plan.text === null) return;
    const textRect = plan.text;
    const key = this.statusKey(nowMs);
    if (key === this.shownKey) return;
    this.shownKey = key;
    textLayer.removeAll(true);
    const block = setText(this.host.tr(key), {
      role: 'body',
      scale: plan.textScale,
      maxW: textRect.w,
      maxLines: FACE_PREVIEW_TEXT_LINES,
      align: 'center',
      balance: true,
    });
    this.host.stampText(textLayer, block, textRect.x, centreBlockY(block, textRect.y, textRect.h), hc ? 'cream' : 'ink');
  }
}

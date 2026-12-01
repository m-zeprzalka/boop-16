import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  GHOST_GLIDE_METRICS,
  LABEL_MAX_W,
  LANTERN_CENTRE,
  LANTERN_H,
  LANTERN_W,
  SKY_LANTERNS,
  SKY_SPOTS,
  SMALL_LANTERN,
  easeInOut,
  glowSprite,
  highContrastLantern,
  lanternLabelOffset,
  lanternLabelScale,
  lanternLabelStyle,
  lanternLabelSprite,
  paperLanternSprite,
} from '../../apps/ghost-glide/tiles';
import { MAX_GLOW_PX, MIN_GLOW_PX } from '../../apps/ghost-glide/logic';
import {
  EN_ALPHABET,
  GAME_SPRITE_PALETTE,
  GAME_VIEW_H,
  GAME_VIEW_W,
  PL_ALPHABET,
  PROGRESS_HUD,
  gameContrastRatio,
  labelArtSprite,
} from '../../skeleton/src/index';
import type { GameToken, Sprite } from '../../skeleton/src/index';
import { labelPictureSprite, LABEL_PICTURE_H, LABEL_PICTURE_W } from '../../skeleton/src/console/art/cartridge-art';

const opaque = (ch: string | undefined): boolean => ch !== undefined && ch !== '.' && ch !== ' ';

function expectWellFormed(sprite: Sprite, name: string): void {
  const w = sprite.rows[0]?.length ?? 0;
  expect(w, name).toBeGreaterThan(0);
  for (const row of sprite.rows) {
    expect(row.length, name).toBe(w);
    for (const ch of row) if (opaque(ch)) expect(GAME_SPRITE_PALETTE[ch], `${name}: ${ch}`).toBeDefined();
  }
}

/** Every opaque pixel next to a transparent one (or the edge) is `ink`: one outline round the prop. */
function expectInkOutline(sprite: Sprite, name: string): void {
  const at = (x: number, y: number): string | undefined => sprite.rows[y]?.[x];
  sprite.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (!opaque(ch)) return;
      const edge = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((n) => !opaque(n));
      if (edge) expect(ch, `${name} (${x}, ${y})`).toBe('k');
    }),
  );
}

const LABELS: readonly string[] = [
  ...new Set([...EN_ALPHABET, ...PL_ALPHABET, ...Array.from({ length: 100 }, (_, i) => String(i + 1))]),
];

describe('ghost-glide tiles', () => {
  it('the paper lantern (plain and with a face) is well formed, outlined in ink, and its centre lies on the lit paper', () => {
    for (const face of [false, true]) {
      const sprite = paperLanternSprite(face);
      expectWellFormed(sprite, `lantern ${face}`);
      expect(sprite.rows).toHaveLength(LANTERN_H);
      expect(sprite.rows[0]).toHaveLength(LANTERN_W);
      expectInkOutline(sprite, `lantern ${face}`);
      expect(['c', '7']).toContain(sprite.rows[LANTERN_CENTRE.y]![LANTERN_CENTRE.x]);
      expectWellFormed(paperLanternSprite(face, true), `lantern hc ${face}`);
    }
    expect(GHOST_GLIDE_METRICS.lantern).toEqual({ w: LANTERN_W, h: LANTERN_H, cx: LANTERN_CENTRE.x, cy: LANTERN_CENTRE.y });
  });

  it('every letter (EN and PL) and every number 1-100 fits on the lit paper, in ink at least 7:1 against it, day and night', () => {
    const paper = paperLanternSprite(false);
    const tokenOf = (ch: string): GameToken => GAME_SPRITE_PALETTE[ch]!;
    for (const label of LABELS) {
      const text = lanternLabelSprite(label);
      expectWellFormed(text, label);
      // A letter or a digit bold at 2; a longer number at 2 in the regular cut where it fits the paper, else at 1.
      const scale = lanternLabelScale(label);
      if ([...label].length === 1) expect(lanternLabelStyle(label), label).toEqual({ cut: 'bold', scale: 2 });
      else expect(scale, label).toBeGreaterThanOrEqual(1);
      expect(text.rows[0]!.length, label).toBeLessThanOrEqual(LABEL_MAX_W);
      const off = lanternLabelOffset(label);
      text.rows.forEach((row, y) =>
        [...row].forEach((ch, x) => {
          if (!opaque(ch)) return;
          const px = LANTERN_CENTRE.x + off.x + x;
          const py = LANTERN_CENTRE.y + off.y + y;
          const under = paper.rows[py]?.[px];
          // On the paper itself, never on its outline, a cap or off the lantern.
          expect(['c', '7', 'g', '6', 'o'], `${label} at (${px}, ${py}): ${under}`).toContain(under);
          for (const theme of ['night', 'day'] as const) {
            expect(gameContrastRatio(tokenOf(ch), tokenOf(under!), false, theme), `${label} ${theme}`).toBeGreaterThanOrEqual(7);
          }
        }),
      );
    }
    expect(lanternLabelSprite('').rows).toEqual(['.']);
  });

  it('the glow rim lies at exactly the glow radius for every Timing window, in every look', () => {
    for (let r = MIN_GLOW_PX; r <= MAX_GLOW_PX; r++) {
      for (const now of [false, true]) {
        for (const hc of [false, true]) {
          const sprite = glowSprite(r, now, hc);
          expectWellFormed(sprite, `glow ${r}`);
          expect(sprite.rows).toHaveLength(2 * r + 1);
          let farthest = 0;
          sprite.rows.forEach((row, y) =>
            [...row].forEach((ch, x) => {
              if (!opaque(ch)) return;
              farthest = Math.max(farthest, Math.hypot(x - r, y - r));
              if (hc) expect(ch).toBe('g');
            }),
          );
          expect(farthest).toBeGreaterThan(r - 0.5);
          expect(farthest).toBeLessThanOrEqual(r + 0.5);
          // The rim is whole: the four points at exactly the radius are drawn.
          for (const [x, y] of [[r, 0], [0, r], [2 * r, r], [r, 2 * r]] as const) expect(opaque(sprite.rows[y]![x])).toBe(true);
        }
      }
    }
  });

  it('the small lantern and its high-contrast version are well formed and outlined', () => {
    expectWellFormed(SMALL_LANTERN, 'small');
    expectInkOutline(SMALL_LANTERN, 'small');
    expectWellFormed(highContrastLantern(SMALL_LANTERN), 'small hc');
    // It fits the progress display's icon cell (one px over the top is inside the plate's frame).
    expect(SMALL_LANTERN.rows[0]!.length).toBeLessThanOrEqual(PROGRESS_HUD.icon.w);
  });

  it('the celebration sky keeps clear of the progress display and inside the view', () => {
    expect(SKY_SPOTS).toHaveLength(SKY_LANTERNS);
    const w = SMALL_LANTERN.rows[0]!.length;
    const h = SMALL_LANTERN.rows.length;
    const hud = PROGRESS_HUD.bounds;
    for (const [cx, cy] of SKY_SPOTS) {
      const left = cx - Math.floor(w / 2);
      const top = cy - Math.floor(h / 2);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(left + w).toBeLessThanOrEqual(GAME_VIEW_W);
      expect(top + h).toBeLessThanOrEqual(GAME_VIEW_H);
      const overlaps = left < hud.x + hud.w && left + w > hud.x && top < hud.y + hud.h && top + h > hud.y;
      expect(overlaps).toBe(false);
    }
  });

  it('the ease starts and ends softly and stays in 0..1', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBe(0.5);
    expect(easeInOut(-1)).toBe(0);
    expect(easeInOut(2)).toBe(1);
    expect(easeInOut(Number.NaN)).toBe(0);
  });

  it('the cartridge label picture is the glide picture, 22 x 16', () => {
    const manifest = JSON.parse(readFileSync(resolve(__dirname, '../../apps/ghost-glide/cartridge.json'), 'utf8')) as { labelArt: string };
    const picture = labelPictureSprite(manifest.labelArt);
    expect(picture).not.toBe(labelPictureSprite(undefined));
    expect(picture.rows).toHaveLength(LABEL_PICTURE_H);
    for (const row of picture.rows) expect(row).toHaveLength(LABEL_PICTURE_W);
    expect(labelArtSprite).toBeDefined();
  });

  it('the art is pure: tiles.ts and logic.ts import only the public API and each other, never Phaser or the DOM', () => {
    for (const file of ['tiles.ts', 'logic.ts']) {
      const src = readFileSync(resolve(__dirname, '../../apps/ghost-glide', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const specs = [...src.matchAll(/from\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const spec of specs) expect(spec === '../../skeleton/src/index' || spec?.startsWith('./'), `${file}: ${spec}`).toBe(true);
      expect(src).not.toMatch(/\b(document|window|navigator)\./);
    }
  });
});

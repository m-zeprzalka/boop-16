import { describe, expect, it } from 'vitest';
import { measureText } from '../../skeleton/src/console/art/font';
import {
  MUSIC_BOX_ANIMS,
  MUSIC_BOX_METRICS,
  MUSIC_BOX_TILES,
  musicBoxSprite,
  musicKeySprite,
  noteSlotSprite,
  songPlaqueSprite,
  stageSkyBodySprite,
  stageWindowSprite,
} from '../../skeleton/src/art/music-box-tiles';
import { gameContrastRatio } from '../../skeleton/src/art/game-palette';
import { tightTextWidth } from '../../skeleton/src/art/scene-layout';
import { GAME_VIEW_W } from '../../skeleton/src/art/scene-layout';
import { t } from '../../skeleton/src/i18n/i18n';
import { SONG_IDS } from '../../skeleton/src/settings/console-settings';
import { GAME_HIGH_CONTRAST, GAME_SPRITE_PALETTE } from '../../skeleton/src/art/game-palette';
import { HC_COLOURS } from '../../skeleton/src/console/art/palette';
import { withinFlashLimit } from '../../skeleton/src/console/art/motion';
import type { Sprite } from '../../skeleton/src/console/art/sprites';

const opaque = (ch: string | undefined): boolean => ch !== undefined && ch !== '.' && ch !== ' ';

function at(s: Sprite, x: number, y: number): string | undefined {
  return s.rows[y]?.[x];
}

/** Every opaque pixel that shares an edge with a transparent one (or the edge) is `ink`. */
function hasInkOutline(s: Sprite): boolean {
  return s.rows.every((row, y) =>
    [...row].every((ch, x) => {
      if (!opaque(ch)) return true;
      const open = [at(s, x - 1, y), at(s, x + 1, y), at(s, x, y - 1), at(s, x, y + 1)].some((n) => !opaque(n));
      return !open || ch === 'k';
    }),
  );
}

/** Share of inner (non-outline) opaque pixels whose high-contrast colour is not hcBg. */
function hcVisibleShare(s: Sprite): number {
  let inner = 0;
  let visible = 0;
  for (const row of s.rows) {
    for (const ch of row) {
      if (!opaque(ch) || ch === 'k') continue;
      inner++;
      const token = GAME_SPRITE_PALETTE[ch];
      if (token !== undefined && GAME_HIGH_CONTRAST[token] !== HC_COLOURS.hcBg) visible++;
    }
  }
  return inner === 0 ? 1 : visible / inner;
}

const PROPS: ReadonlyArray<readonly [string, Sprite]> = [
  ['box', MUSIC_BOX_TILES.box],
  ...MUSIC_BOX_TILES.key.map((s, i) => [`key${i}`, s] as const),
  ['noteSlotLit', MUSIC_BOX_TILES.noteSlotLit],
  ['noteSlotUnlit', MUSIC_BOX_TILES.noteSlotUnlit],
  ...MUSIC_BOX_TILES.floatNotes.map((s, i) => [`floatNote${i}`, s] as const),
  ['candle', MUSIC_BOX_TILES.candle],
  ['corbel', MUSIC_BOX_TILES.corbel],
];

const ALL: ReadonlyArray<readonly [string, Sprite]> = [
  ...PROPS,
  ['wall', MUSIC_BOX_TILES.wall],
  ['curtain', MUSIC_BOX_TILES.curtain],
  ['valance', MUSIC_BOX_TILES.valance],
  ['shelf', MUSIC_BOX_TILES.shelf],
  ['lightPool', MUSIC_BOX_TILES.lightPool],
  ['skirting', MUSIC_BOX_TILES.skirting],
];

describe('music-box tiles (music-box 7)', () => {
  it('every sprite is rectangular and uses only game palette characters', () => {
    for (const [name, s] of ALL) {
      const w = s.rows[0]?.length ?? 0;
      expect(w, name).toBeGreaterThan(0);
      for (const row of s.rows) {
        expect(row.length, name).toBe(w);
        for (const ch of row) if (opaque(ch)) expect(GAME_SPRITE_PALETTE[ch], `${name} '${ch}'`).toBeDefined();
      }
    }
  });

  it('every prop has a single ink outline', () => {
    for (const [name, s] of PROPS) expect(hasInkOutline(s), name).toBe(true);
  });

  it('notes are open shapes: transparent round them, and most of their inside is not ink', () => {
    for (const s of [MUSIC_BOX_TILES.noteSlotLit, MUSIC_BOX_TILES.noteSlotUnlit, ...MUSIC_BOX_TILES.floatNotes]) {
      const all = s.rows.join('');
      const transparent = [...all].filter((ch) => !opaque(ch)).length;
      const ink = [...all].filter((ch) => ch === 'k').length;
      expect(transparent / all.length).toBeGreaterThan(0.3);
      expect(ink / (all.length - transparent)).toBeLessThan(0.6);
      expect(opaque(s.rows[0]![0])).toBe(false);
    }
  });

  it('the box, the key frames and the note slots stay visible in high contrast', () => {
    const hc: ReadonlyArray<readonly [string, Sprite]> = [
      ['box', musicBoxSprite(true)],
      ...[0, 1, 2, 3].map((n) => [`key${n}`, musicKeySprite(n, true)] as const),
      ['slotLit', noteSlotSprite(true, true)],
      ['slotUnlit', noteSlotSprite(false, true)],
    ];
    for (const [name, s] of hc) expect(hcVisibleShare(s), name).toBeGreaterThanOrEqual(0.5);
  });

  it('the key has four same-sized notch frames that differ, and wraps any notch', () => {
    const frames = [0, 1, 2, 3].map((n) => musicKeySprite(n, false));
    expect(new Set(frames.map((f) => f.rows.join('\n'))).size).toBe(4);
    for (const f of frames) {
      expect(f.rows.length).toBe(MUSIC_BOX_METRICS.key.h);
      expect(f.rows[0]!.length).toBe(MUSIC_BOX_METRICS.key.w);
    }
    expect(musicKeySprite(5, false)).toBe(frames[1]);
    expect(musicKeySprite(-1, false)).toBe(frames[3]);
  });

  it('the metrics match the sprites and the anchors sit on the box', () => {
    const box = MUSIC_BOX_TILES.box;
    expect(box.rows.length).toBe(MUSIC_BOX_METRICS.box.h);
    expect(box.rows[0]!.length).toBe(MUSIC_BOX_METRICS.box.w);
    const { turntable, keyMount } = MUSIC_BOX_METRICS.box;
    expect(opaque(at(box, turntable.x, turntable.y - 1))).toBe(true);
    expect(opaque(at(box, keyMount.x - 1, keyMount.y))).toBe(true);
    expect(MUSIC_BOX_TILES.candle.rows.length).toBe(MUSIC_BOX_METRICS.candle.h);
    expect(at(MUSIC_BOX_TILES.candle, MUSIC_BOX_METRICS.candle.wick.x, MUSIC_BOX_METRICS.candle.wick.y)).toBe('k');
  });

  it('every Music Box loop stays within the flash limit', () => {
    for (const spec of MUSIC_BOX_ANIMS) expect(withinFlashLimit(spec), spec.name).toBe(true);
  });

  it('the moon and the sun of the stage window are their own outlined sprites, centred on a spot no star or cloud reaches (music-box 13.1)', () => {
    const { cx, cy } = MUSIC_BOX_METRICS.window.skyBody;
    for (const theme of ['night', 'day'] as const) {
      const body = stageSkyBodySprite(theme);
      const w = body.rows[0]!.length;
      const h = body.rows.length;
      // Odd squares, so the moon and the sun share one centre pixel.
      expect(w % 2, theme).toBe(1);
      expect(h, theme).toBe(w);
      expect(hasInkOutline(body), theme).toBe(true);
      const window = stageWindowSprite(theme);
      const x0 = cx - Math.floor(w / 2);
      const y0 = cy - Math.floor(h / 2);
      // The whole body lies inside one pane of the window's sky, clear of the frame and the muntins.
      const sky = theme === 'day' ? ['1', '2', '3'] : ['z', '1', '2'];
      for (let y = -1; y <= h; y++) {
        for (let x = -1; x <= w; x++) {
          expect(sky, `${theme} ${x},${y}`).toContain(at(window, x0 + x, y0 + y));
        }
      }
    }
    expect(stageSkyBodySprite('day')).not.toBe(stageSkyBodySprite('night'));
  });

  it('the stage window shows no moon or sun of its own: no warm light in its sky (music-box 13.1)', () => {
    for (const theme of ['night', 'day'] as const) {
      const chars = new Set(stageWindowSprite(theme).rows.join(''));
      for (const warm of ['6', '7', 'g']) expect(chars.has(warm), `${theme} ${warm}`).toBe(false);
    }
  });

  it('the song plaque names every song in both languages on one line inside the 320-px screen, ink on cream (music-box 11.3)', () => {
    for (const id of SONG_IDS.filter((song) => song !== 'auto')) {
      for (const lang of ['en', 'pl'] as const) {
        const title = t(`song.${id}`, lang);
        const plaque = songPlaqueSprite(title);
        const w = plaque.rows[0]!.length;
        expect(plaque.rows.length).toBe(MUSIC_BOX_METRICS.plaque.h + MUSIC_BOX_METRICS.plaque.shadow);
        // The regular cut, so the longest name fits on one line.
        expect(w, title).toBe(measureText(title, 'regular') * MUSIC_BOX_METRICS.plaque.textScale + 18 + MUSIC_BOX_METRICS.plaque.shadow);
        expect(w, title).toBeLessThanOrEqual(GAME_VIEW_W - 16);
        for (const row of plaque.rows) expect(row.length).toBe(w);
      }
    }
    // Ink on cream in every look: night and day keep the console tokens; high contrast is black on white.
    expect(gameContrastRatio('ink', 'cream', false)).toBeGreaterThanOrEqual(7);
    expect(gameContrastRatio('ink', 'cream', true)).toBeGreaterThanOrEqual(7);
  });
});

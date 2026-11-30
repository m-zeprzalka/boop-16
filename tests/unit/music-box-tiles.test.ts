import { describe, expect, it } from 'vitest';
import {
  MUSIC_BOX_ANIMS,
  MUSIC_BOX_METRICS,
  MUSIC_BOX_TILES,
  musicBoxSprite,
  musicKeySprite,
  noteSlotSprite,
} from '../../skeleton/src/art/music-box-tiles';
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
});

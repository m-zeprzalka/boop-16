import { describe, expect, it } from 'vitest';
import {
  ALL_ICONS,
  APPLE_TOUCH_ICON,
  ICON_ART,
  ICON_BACKGROUND_CHAR,
  ICON_GRID,
  ICON_KEY,
  MANIFEST_ICONS,
  MASKABLE_SAFE_RADIUS,
  iconScale,
  insideSafeZone,
  renderIcon,
  type IconSpec,
} from '../../skeleton/pwa/icons';
import { encodePng } from '../../skeleton/pwa/png';
import { HD_GHOST } from '../../skeleton/src/art/ghost';
import { GAME_PALETTE, GAME_SPRITE_PALETTE } from '../../skeleton/src/art/game-palette';
import { PALETTE } from '../../skeleton/src/console/art/palette';
import { decodeRgba, readHeader } from '../helpers/png-reader';

// Feature: pwa-offline, Requirement 2: icons drawn in code from the pixel art.

const hexAt = (rgba: Uint8Array, size: number, x: number, y: number): string => {
  const i = (y * size + x) * 4;
  return `#${[rgba[i], rgba[i + 1], rgba[i + 2]].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('')}`;
};

const rendered = new Map(ALL_ICONS.map((spec) => [spec.fileName, renderIcon(spec.size, spec.purpose)] as const));
const iconOf = (spec: IconSpec) => {
  const icon = rendered.get(spec.fileName);
  if (icon === undefined) throw new Error(spec.fileName);
  return icon;
};

describe('icon set', () => {
  it('has 192 and 512 `any` icons, a 512 maskable icon and a 180 apple-touch-icon', () => {
    expect(MANIFEST_ICONS.map((i) => [i.size, i.purpose])).toEqual([
      [192, 'any'],
      [512, 'any'],
      [512, 'maskable'],
    ]);
    expect(APPLE_TOUCH_ICON.size).toBe(180);
    expect(new Set(ALL_ICONS.map((i) => i.fileName)).size).toBe(ALL_ICONS.length);
    for (const icon of ALL_ICONS) expect(icon.fileName).toMatch(/^icons\/[a-z0-9-]+\.png$/);
  });
});

describe('icon art', () => {
  it('is a square grid of game palette characters on the night-blue background', () => {
    expect(ICON_ART.rows).toHaveLength(ICON_GRID);
    for (const row of ICON_ART.rows) {
      expect(row).toHaveLength(ICON_GRID);
      for (const char of row) expect(GAME_SPRITE_PALETTE[char], char).toBeDefined();
    }
    expect(GAME_SPRITE_PALETTE[ICON_BACKGROUND_CHAR]).toBe('indigoDeep');
    expect(ICON_ART.rows[0]?.[0]).toBe(ICON_BACKGROUND_CHAR);
  });

  it('contains the HD ghost rest frame pixel for pixel', () => {
    const ghost = HD_GHOST.idle[0]?.rows ?? [];
    const { x, y } = ICON_ART.subject;
    // The ghost's first opaque row and column sit at the subject's top-left corner.
    const top = ghost.findIndex((row) => /[^.]/.test(row));
    const left = Math.min(...ghost.map((row) => row.search(/[^.]/)).filter((i) => i >= 0));
    ghost.forEach((row, gy) => {
      [...row].forEach((char, gx) => {
        if (char === '.') return;
        expect(ICON_ART.rows[y - top + gy]?.[x - left + gx], `${gx},${gy}`).toBe(char);
      });
    });
  });

  it('draws a gold key with an ink outline', () => {
    const chars = new Set(ICON_KEY.rows.join('').replace(/\./g, ''));
    expect(chars).toContain('g');
    expect(chars).toContain('k');
    for (const char of chars) expect(GAME_SPRITE_PALETTE[char], char).toBeDefined();
    expect(new Set(ICON_KEY.rows.map((r) => r.length)).size).toBe(1);
    expect(ICON_ART.rows.join('')).toContain('g');
  });

  it('keeps the subject inside the artwork and the artwork inside the grid', () => {
    const { artwork, subject } = ICON_ART;
    expect(subject.x).toBeGreaterThanOrEqual(artwork.x);
    expect(subject.y).toBeGreaterThanOrEqual(artwork.y);
    expect(subject.x + subject.width).toBeLessThanOrEqual(artwork.x + artwork.width);
    expect(subject.y + subject.height).toBeLessThanOrEqual(artwork.y + artwork.height);
    expect(artwork.x + artwork.width).toBeLessThanOrEqual(ICON_GRID);
    expect(artwork.y + artwork.height).toBeLessThanOrEqual(ICON_GRID);
  });
});

describe('rendered icons', () => {
  for (const spec of ALL_ICONS) {
    describe(spec.fileName, () => {
      it('is opaque, the right size, with background-coloured corners', () => {
        const icon = iconOf(spec);
        expect([icon.width, icon.height]).toEqual([spec.size, spec.size]);
        expect(icon.rgba.length).toBe(spec.size * spec.size * 4);
        for (let i = 3; i < icon.rgba.length; i += 4) {
          if (icon.rgba[i] !== 255) throw new Error(`pixel ${(i - 3) / 4} is not opaque`);
        }
        const last = spec.size - 1;
        for (const [x, y] of [[0, 0], [last, 0], [0, last], [last, last]] as const) {
          expect(hexAt(icon.rgba, spec.size, x, y)).toBe(PALETTE.indigoDeep);
        }
      });

      it('scales by a whole number with nearest neighbour: only palette colours, art pixels as uniform squares', () => {
        const icon = iconOf(spec);
        const palette = new Set(Object.values(GAME_PALETTE));
        const offset = Math.floor((spec.size - ICON_GRID * icon.scale) / 2);
        expect(Number.isInteger(icon.scale)).toBe(true);
        expect(icon.scale).toBeGreaterThanOrEqual(3);
        for (let y = 0; y < spec.size; y++) {
          for (let x = 0; x < spec.size; x++) {
            const hex = hexAt(icon.rgba, spec.size, x, y);
            if (!palette.has(hex)) throw new Error(`${x},${y} ${hex} is not a palette colour`);
            const ax = Math.floor((x - offset) / icon.scale);
            const ay = Math.floor((y - offset) / icon.scale);
            const char = ICON_ART.rows[ay]?.[ax] ?? ICON_BACKGROUND_CHAR;
            const token = GAME_SPRITE_PALETTE[char] ?? 'indigoDeep';
            if (hex !== GAME_PALETTE[token]) throw new Error(`${x},${y} is ${hex}, art px ${ax},${ay} is ${char}`);
          }
        }
      });

      it('encodes to a PNG that decodes back to the same pixels', () => {
        const icon = iconOf(spec);
        const png = encodePng(icon);
        expect(readHeader(png)).toMatchObject({ width: spec.size, height: spec.size });
        expect(Buffer.from(decodeRgba(png)).equals(Buffer.from(icon.rgba))).toBe(true);
      });
    });
  }

  it('crops nothing but empty background: all the artwork stays inside every icon with a margin', () => {
    for (const spec of ALL_ICONS) {
      const scale = iconScale(spec.size, spec.purpose);
      const offset = Math.floor((spec.size - ICON_GRID * scale) / 2);
      const { x, y, width, height } = ICON_ART.artwork;
      expect(offset + x * scale, spec.fileName).toBeGreaterThanOrEqual(scale);
      expect(offset + y * scale, spec.fileName).toBeGreaterThanOrEqual(scale);
      expect(offset + (x + width) * scale, spec.fileName).toBeLessThanOrEqual(spec.size - scale);
      expect(offset + (y + height) * scale, spec.fileName).toBeLessThanOrEqual(spec.size - scale);
    }
  });

  it('keeps the ghost and the key inside the safe zone of the maskable icon', () => {
    const spec = MANIFEST_ICONS.find((i) => i.purpose === 'maskable');
    expect(spec).toBeDefined();
    if (spec === undefined) return;
    const icon = iconOf(spec);
    expect(insideSafeZone(icon.subject, spec.size)).toBe(true);
    // Every subject corner is within 40 % of the size from the centre.
    const r = spec.size * MASKABLE_SAFE_RADIUS;
    const c = spec.size / 2;
    for (const x of [icon.subject.x, icon.subject.x + icon.subject.width]) {
      for (const y of [icon.subject.y, icon.subject.y + icon.subject.height]) {
        expect(Math.hypot(x - c, y - c)).toBeLessThanOrEqual(r);
      }
    }
    // The subject is as large as the safe zone allows: one scale step more would leave it.
    const bigger = icon.scale + 1;
    const offset = Math.floor((spec.size - ICON_GRID * bigger) / 2);
    const { x, y, width, height } = ICON_ART.subject;
    expect(
      insideSafeZone(
        { x: offset + x * bigger, y: offset + y * bigger, width: width * bigger, height: height * bigger },
        spec.size,
      ),
    ).toBe(false);
  });

  it('draws the ghost body colours and the gold key in every icon', () => {
    for (const spec of ALL_ICONS) {
      const icon = iconOf(spec);
      const colours = new Set<string>();
      for (let y = 0; y < spec.size; y += 1) {
        for (let x = 0; x < spec.size; x += 1) colours.add(hexAt(icon.rgba, spec.size, x, y));
      }
      for (const token of ['mint', 'cream', 'ink', 'gold', 'indigo'] as const) {
        expect(colours, `${spec.fileName} ${token}`).toContain(PALETTE[token]);
      }
    }
  });
});

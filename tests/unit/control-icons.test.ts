import { describe, expect, it } from 'vitest';
import { CONTROL_ICONS, controlIconFor, controlIconFrames, controlIconSize } from '../../skeleton/src/console/art/control-icons';
import { HIGH_CONTRAST } from '../../skeleton/src/console/art/palette';
import { SPRITE_PALETTE } from '../../skeleton/src/console/art/sprites';
import { withinFlashLimit } from '../../skeleton/src/console/art/motion';

describe('the ways-to-play icons', () => {
  it.each(Object.entries(CONTROL_ICONS))('%s: 2-4 equal frames of palette chars, a calm loop with frame 0 at rest', (_name, icon) => {
    expect(icon.frames.length).toBeGreaterThanOrEqual(2);
    expect(icon.frames.length).toBeLessThanOrEqual(4);
    expect(icon.anim.frames).toBe(icon.frames.length);
    expect(icon.anim.idle).toBe(true);
    expect(withinFlashLimit(icon.anim)).toBe(true);
    const w = icon.frames[0]!.rows[0]!.length;
    const h = icon.frames[0]!.rows.length;
    for (const frame of icon.frames) {
      expect(frame.rows).toHaveLength(h);
      for (const row of frame.rows) {
        expect(row).toHaveLength(w);
        for (const ch of row) if (ch !== '.') expect(SPRITE_PALETTE[ch], ch).toBeDefined();
      }
    }
  });

  it('every frame of an icon uses the same colours, so the loop changes shape, never brightness', () => {
    for (const icon of Object.values(CONTROL_ICONS)) {
      const colours = (rows: readonly string[]) => new Set(rows.join('').replace(/\./g, ''));
      const first = colours(icon.frames[0]!.rows);
      for (const frame of icon.frames) for (const ch of colours(frame.rows)) expect(first.has(ch) || ch === 'g').toBe(true);
    }
  });

  it('maps each way to play to its icon and reports its size', () => {
    expect(controlIconFor('press')).toBe('tap');
    expect(controlIconFor('sound')).toBe('voice');
    expect(controlIconFor('motion')).toBe('tilt');
    for (const name of ['tap', 'voice', 'tilt'] as const) {
      const size = controlIconSize(name);
      expect(size.w).toBeGreaterThanOrEqual(16);
      expect(size.h).toBeGreaterThanOrEqual(16);
    }
  });

  it('Voice is a microphone with waves on both sides that travel outward', () => {
    const frames = CONTROL_ICONS.voice.frames;
    expect(frames).toHaveLength(3);
    const w = frames[0]!.rows[0]!.length;
    const gold = (rows: readonly string[], left: boolean): number =>
      rows.join('\n').split('\n').reduce((n, row) => n + [...(left ? row.slice(0, 7) : row.slice(w - 7))].filter((ch) => ch === 'g').length, 0);
    for (const frame of frames) {
      // The waves are mirrored: as much gold on the left edge as on the right.
      expect(gold(frame.rows, true)).toBeGreaterThan(0);
      expect(gold(frame.rows, true)).toBe(gold(frame.rows, false));
      // The microphone (grille, band, stand) stands in the middle and is the same in every frame.
      expect(frame.rows.map((row) => row.slice(7, w - 7))).toEqual(frames[0]!.rows.map((row) => row.slice(7, w - 7)));
    }
    // The gold band of the capsule.
    expect(frames[0]!.rows.some((row) => /kg{8}k/.test(row))).toBe(true);
  });

  it('in high contrast the microphone is one whole light shape: no body colour collapses to black', () => {
    const SPRITE_TOKENS = SPRITE_PALETTE as Record<string, keyof typeof HIGH_CONTRAST>;
    for (const frame of controlIconFrames('voice', true)) {
      for (const ch of new Set(frame.rows.join('').replace(/[.k]/g, ''))) {
        const token = SPRITE_TOKENS[ch]!;
        expect(HIGH_CONTRAST[token], `${ch} (${token})`).not.toBe('#000000');
      }
    }
    // The other icons and the normal look keep their frames.
    expect(controlIconFrames('voice', false)).toBe(CONTROL_ICONS.voice.frames);
    expect(controlIconFrames('tap', true)).toBe(CONTROL_ICONS.tap.frames);
  });
});

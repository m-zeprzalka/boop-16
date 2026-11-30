import { describe, expect, it } from 'vitest';
import { CONTROL_ICONS, controlIconFor, controlIconSize } from '../../skeleton/src/console/art/control-icons';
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
});

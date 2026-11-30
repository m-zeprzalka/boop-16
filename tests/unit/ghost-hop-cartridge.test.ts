import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';
import { PALETTE } from '../../skeleton/src/console/art/palette';

const appDir = join(__dirname, '..', '..', 'apps', 'ghost-hop');
const raw: unknown = JSON.parse(readFileSync(join(appDir, 'cartridge.json'), 'utf8'));

describe('Ghost Hop manifest (apps/ghost-hop/cartridge.json)', () => {
  it('validates and keeps id, titles, therapy goals, best signals and label art', () => {
    const result = validateManifest(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const m = result.manifest;
    expect(m.id).toBe('ghost-hop');
    expect(m.title).toEqual({ en: 'Ghost Hop', pl: 'Skok Duszka' });
    expect(m.therapyGoal).toEqual({ en: 'Cause and effect', pl: 'Przyczyna i skutek' });
    expect(m.bestSignals).toEqual(['press', 'sound']);
    expect(m.labelArt).toBe('ghost');
  });

  it('takes every labelColors value from the console PALETTE', () => {
    const result = validateManifest(raw);
    if (!result.ok) throw new Error(result.errors.join('; '));
    const paletteHex = new Set(Object.values(PALETTE).map((hex) => hex.toLowerCase()));
    const { background, accent, text } = result.manifest.labelColors;
    for (const hex of [background, accent, text]) expect(paletteHex.has(hex.toLowerCase()), hex).toBe(true);
    expect(result.manifest.labelColors).toEqual({
      background: PALETTE.indigoDeep,
      accent: PALETTE.pumpkin,
      text: PALETTE.cream,
    });
  });

  it('main.ts opens the console with the ghost-hop cartridge already inserted', () => {
    const main = readFileSync(join(appDir, 'main.ts'), 'utf8');
    expect(main).toMatch(/from\s+['"]\.\.\/\.\.\/skeleton\/src\/index['"]/);
    expect(main).toMatch(/startConsole\([^)]*standaloneCartridgeId:\s*['"]ghost-hop['"]/);
  });
});

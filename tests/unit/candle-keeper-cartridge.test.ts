import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';
import { PALETTE } from '../../skeleton/src/console/art/palette';
import { logic } from '../../apps/candle-keeper/logic';

const appDir = join(__dirname, '..', '..', 'apps', 'candle-keeper');
const raw: unknown = JSON.parse(readFileSync(join(appDir, 'cartridge.json'), 'utf8'));

describe('Candle Keeper cartridge (apps/candle-keeper/)', () => {
  it('has the five cartridge files', () => {
    for (const file of ['cartridge.json', 'logic.ts', 'scene.ts', 'index.html', 'main.ts']) {
      expect(existsSync(join(appDir, file)), file).toBe(true);
    }
  });

  it('validates and keeps id, titles, therapy goals, best signals and label art', () => {
    const result = validateManifest(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const m = result.manifest;
    expect(m.id).toBe('candle-keeper');
    expect(m.title).toEqual({ en: 'Candle Keeper', pl: 'Strażnik Świecy' });
    expect(m.therapyGoal).toEqual({ en: 'Long holds', pl: 'Długie przytrzymanie' });
    expect(m.bestSignals).toEqual(['sound', 'press']);
    expect(m.howTo?.press.en).toMatch(/^Hold your finger down/);
    expect(m.howTo?.voice.en).toMatch(/^Make a long sound/);
    expect(m.labelArt).toBe('candle');
  });

  it('takes every labelColors value from the console PALETTE', () => {
    const result = validateManifest(raw);
    if (!result.ok) throw new Error(result.errors.join('; '));
    const paletteHex = new Set(Object.values(PALETTE).map((hex) => hex.toLowerCase()));
    const { background, accent, text } = result.manifest.labelColors;
    for (const hex of [background, accent, text]) expect(paletteHex.has(hex.toLowerCase()), hex).toBe(true);
    expect(result.manifest.labelColors).toEqual({
      background: PALETTE.indigoDeep,
      accent: PALETTE.gold,
      text: PALETTE.cream,
    });
  });

  it('main.ts opens the console with the candle-keeper cartridge already inserted', () => {
    const main = readFileSync(join(appDir, 'main.ts'), 'utf8');
    expect(main).toMatch(/from\s+['"]\.\.\/\.\.\/skeleton\/src\/index['"]/);
    expect(main).toMatch(/startConsole\([^)]*standaloneCartridgeId:\s*['"]candle-keeper['"]/);
  });

  it('the logic implements repetitions and isReadyForSummary', () => {
    expect(typeof logic.repetitions).toBe('function');
    expect(typeof logic.isReadyForSummary).toBe('function');
  });
});

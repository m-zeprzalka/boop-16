import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { validateManifest } from '../../skeleton/src/console/manifest-validator';

const appsDir = join(__dirname, '..', '..', 'apps');

describe('Manifest_Validator', () => {
  const folders = readdirSync(appsDir).filter((f) => existsSync(join(appsDir, f, 'cartridge.json')));

  it('finds the three shipped cartridges', () => {
    expect(folders).toEqual(expect.arrayContaining(['ghost-hop', 'candle-keeper', 'music-box']));
  });

  for (const folder of ['ghost-hop', 'candle-keeper', 'music-box']) {
    it(`accepts apps/${folder}/cartridge.json`, () => {
      const json = JSON.parse(readFileSync(join(appsDir, folder, 'cartridge.json'), 'utf8'));
      const result = validateManifest(json);
      expect(result.ok).toBe(true);
    });
  }

  it('accepts a manifest without labelArt and leaves it absent (default art is applied by Discovery)', () => {
    const json = JSON.parse(readFileSync(join(appsDir, 'ghost-hop', 'cartridge.json'), 'utf8'));
    delete json.labelArt;
    const result = validateManifest(json);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.manifest.labelArt).toBeUndefined();
  });

  it('rejects non-objects without throwing', () => {
    for (const v of [null, undefined, 3, 'x', []]) expect(validateManifest(v).ok).toBe(false);
  });
});

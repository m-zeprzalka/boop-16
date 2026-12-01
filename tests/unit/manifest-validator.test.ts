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

  it('keeps a well-formed howTo and rejects a broken one with a clear message', () => {
    const json = JSON.parse(readFileSync(join(appsDir, 'ghost-hop', 'cartridge.json'), 'utf8'));
    const ok = validateManifest(json);
    expect(ok.ok && ok.manifest.howTo?.press.en).toBe('Tap to make the ghost hop!');
    const broken = validateManifest({ ...json, howTo: { press: { en: 'Tap!', pl: '' }, voice: { en: 'x'.repeat(81), pl: 'Głos!' } } });
    expect(broken.ok).toBe(false);
    if (!broken.ok) {
      expect(broken.errors).toContain('howTo.press.pl: must be a non-empty string');
      expect(broken.errors).toContain('howTo.voice.en: must be at most 80 characters');
    }
    expect(validateManifest({ ...json, howTo: 'Tap!' }).ok).toBe(false);
    const without = { ...json };
    delete without.howTo;
    expect(validateManifest(without).ok).toBe(true);
  });

  it('keeps a whole-number order from 1 to 999 and rejects anything else', () => {
    const json = JSON.parse(readFileSync(join(appsDir, 'ghost-glide', 'cartridge.json'), 'utf8'));
    const ok = validateManifest(json);
    expect(ok.ok && ok.manifest.order).toBe(4);
    for (const order of [0, -1, 1000, 2.5, '3', null, Number.NaN]) {
      const bad = validateManifest({ ...json, order });
      expect(bad.ok, String(order)).toBe(false);
      if (!bad.ok) expect(bad.errors).toContain('order: when present, must be a whole number from 1 to 999');
    }
    const without = { ...json };
    delete without.order;
    const plain = validateManifest(without);
    expect(plain.ok && plain.manifest.order).toBeUndefined();
  });

  it('ignores the withdrawn tutorialAt field (the instructions are never on the TV picture)', () => {
    const json = JSON.parse(readFileSync(join(appsDir, 'ghost-hop', 'cartridge.json'), 'utf8'));
    const result = validateManifest({ ...json, tutorialAt: 'top' });
    expect(result.ok).toBe(true);
    if (result.ok) expect('tutorialAt' in result.manifest).toBe(false);
  });

  it('puts the six games in the agreed order', () => {
    const order = (folder: string): number | undefined => {
      const result = validateManifest(JSON.parse(readFileSync(join(appsDir, folder, 'cartridge.json'), 'utf8')));
      return result.ok ? result.manifest.order : undefined;
    };
    const titles = readdirSync(appsDir)
      .filter((folder) => existsSync(join(appsDir, folder, 'cartridge.json')))
      .sort((a, b) => (order(a) ?? 1000) - (order(b) ?? 1000))
      .map((folder) => JSON.parse(readFileSync(join(appsDir, folder, 'cartridge.json'), 'utf8')).id as string);
    expect(titles.slice(0, 4)).toEqual(['candle-keeper', 'pumpkin-catch', 'ghost-hop', 'ghost-glide']);
    expect(titles.at(-1)).toBe('music-box');
    expect(titles).toHaveLength(6);
  });

  it('no longer accepts blowing as a best signal (withdrawn)', () => {
    const json = JSON.parse(readFileSync(join(appsDir, 'ghost-hop', 'cartridge.json'), 'utf8'));
    expect(validateManifest({ ...json, bestSignals: ['press', 'blow'] }).ok).toBe(false);
  });
});

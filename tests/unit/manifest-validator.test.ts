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

  it('keeps tutorialAt top or bottom and rejects anything else', () => {
    const json = JSON.parse(readFileSync(join(appsDir, 'ghost-glide', 'cartridge.json'), 'utf8'));
    const ok = validateManifest(json);
    expect(ok.ok && ok.manifest.tutorialAt).toBe('top');
    const bad = validateManifest({ ...json, tutorialAt: 'middle' });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors).toContain('tutorialAt: when present, must be "top" or "bottom"');
  });

  it('no longer accepts blowing as a best signal (withdrawn)', () => {
    const json = JSON.parse(readFileSync(join(appsDir, 'ghost-hop', 'cartridge.json'), 'utf8'));
    expect(validateManifest({ ...json, bestSignals: ['press', 'blow'] }).ok).toBe(false);
  });
});

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Every game plays its sounds softly: a scene plays a sound only through
 * `playGameBeep` or `playGamePhrase` (`skeleton/src/sound/game-sound.ts`), each
 * at its kind's share of the volume, never straight through the beep player at
 * the full volume. The suite finds the games by `apps/<folder>/cartridge.json`,
 * so a new game is covered with no change here.
 */

const appsDir = resolve(__dirname, '../../apps');
const games = readdirSync(appsDir, { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(resolve(appsDir, e.name, 'cartridge.json')))
  .map((e) => e.name);

describe('every game plays its sounds softly', () => {
  it('finds the games', () => {
    expect(games.length).toBeGreaterThanOrEqual(2);
  });

  it.each(games)('%s plays sounds only through playGameBeep and playGamePhrase', (folder) => {
    const scene = resolve(appsDir, folder, 'scene.ts');
    if (!existsSync(scene)) return;
    const code = readFileSync(scene, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(code, folder).not.toMatch(/\.(beep|playPhrase)\s*\(/);
    if (/getSharedBeepPlayer\s*\(/.test(code)) expect(code, folder).toMatch(/playGame(Beep|Phrase)\s*\(/);
  });
});

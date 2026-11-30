import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The day look is drawing only (ghost-hop 23.4; candle-keeper, music-box and
 * pumpkin-catch, the day look requirement): the time of day and high
 * contrast reach a game only through `getViewSettings()` in its scene, so no
 * game's logic reads them and a switch while playing can never change a
 * run's rules, timing or progress. Every scene reads the look every frame.
 */

const APPS = 'apps';

/** Strips block and line comments so prose mentions do not count. */
function code(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const games = readdirSync(APPS).filter((name) => existsSync(join(APPS, name, 'cartridge.json')));

/** Names a logic module has no reason to mention: the look and where it comes from. */
const LOOK_NAME = /\b(theme|highContrast|reducedMotion|ViewSettings|getViewSettings|gameLook|GameLook|GAME_DAY_PALETTE)\b/;

describe('the day look is drawing only', () => {
  it('finds the games', () => {
    expect(games.length).toBeGreaterThanOrEqual(4);
  });

  it.each(games)('%s: the logic never reads the theme or any view setting', (game) => {
    const logic = join(APPS, game, 'logic.ts');
    expect(existsSync(logic)).toBe(true);
    expect(code(logic)).not.toMatch(LOOK_NAME);
  });

  it.each(games)('%s: the scene reads the look from the view settings every frame', (game) => {
    const scene = code(join(APPS, game, 'scene.ts'));
    // update() reads the view settings and turns them into a look, then swaps textures only when it changes.
    const update = scene.slice(scene.indexOf('override update('));
    expect(update).toMatch(/this\.getViewSettings\(\)/);
    expect(update).toMatch(/gameLook\(vs\)/);
    expect(scene).toMatch(/private applyLook\(look: GameLook\)/);
  });
});

/**
 * The ways-to-play icons, drawn in code: a tapping hand (Tap), a face making a
 * sound (Voice) and a tilting phone (Move). They mark the buttons of "How do you
 * want to play?" and animate calmly on the tutorial banner (`TAP_HINT_ANIM`,
 * `VOICE_HINT_ANIM`, `TILT_HINT_ANIM` in motion.ts): every frame keeps the same
 * colours, so nothing flashes, and frame 0 is the resting look for reduced motion.
 *
 * Pure: no Phaser, no DOM. Sprite chars are `SPRITE_PALETTE` keys. The icons are
 * drawn on a dark plate (`indigoDeep`), so the cream hand and the gold waves read
 * on any button or banner colour.
 */
import { TAP_HINT_ANIM, TILT_HINT_ANIM, VOICE_HINT_ANIM, type AnimSpec } from './motion';
import type { Sprite } from './sprites';

export const TAP_ICON: readonly Sprite[] = Object.freeze([
  {
    rows: [
      '......................',
      '......................',
      '......................',
      '......................',
      '........kk............',
      '.......kcvk...........',
      '.......kcvk...........',
      '.......kcvk...........',
      '.......kcvk...........',
      '.......kcvkkk.........',
      '.......kcvkcvkkk......',
      '.......kcvkcvkcvkk....',
      '...kk..kcvkcvkcvkvk...',
      '..kcvk.kcvkcvkcvkvk...',
      '..kccvkkcccccccccvk...',
      '...kccvkcccccccccvk...',
      '....kccccccccccccvk...',
      '....kcccccccccccvvk...',
      '.....kcccccccccvvk....',
      '......kccccccvvvk.....',
      '.......kllllllllk.....',
      '.......klllllllqk.....',
      '.......kqqqqqqqqk.....',
      '........kkkkkkkk......',
      '......................',
      '......................',
    ],
  },
  {
    rows: [
      '......................',
      '........gg............',
      '........gg............',
      '....g........g........',
      '.....g......g.........',
      '......................',
      '........kk............',
      '.......kcvk...........',
      '.......kcvk...........',
      '.......kcvk...........',
      '.......kcvk...........',
      '.......kcvkkk.........',
      '.......kcvkcvkkk......',
      '.......kcvkcvkcvkk....',
      '...kk..kcvkcvkcvkvk...',
      '..kcvk.kcvkcvkcvkvk...',
      '..kccvkkcccccccccvk...',
      '...kccvkcccccccccvk...',
      '....kccccccccccccvk...',
      '....kcccccccccccvvk...',
      '.....kcccccccccvvk....',
      '......kccccccvvvk.....',
      '.......kllllllllk.....',
      '.......klllllllqk.....',
      '.......kqqqqqqqqk.....',
      '........kkkkkkkk......',
    ],
  },
]);

export const VOICE_ICON: readonly Sprite[] = Object.freeze([
  {
    rows: [
      '............................',
      '............................',
      '.....kkkkkk.................',
      '...kkcccccckk...............',
      '..kkcccccccckk..............',
      '.kkcccccccccckk.............',
      '.kcccccccckkcck.............',
      'kccccccccckkccck...k........',
      'kcccccccccccccck..gkk.......',
      'kcccccccccccccck...gk.......',
      'kccccccccccccckkk..gk.......',
      'kcccccccccccckkkk..gk.......',
      'kcccccccooccvkeek..gk.......',
      '.kcccccccccvvvkkk..gk.......',
      '.kkcccccccvvvkk...gkk.......',
      '..kkcccccvvvkk.....k........',
      '...kkcccvvvkk...............',
      '.....kkkkkk.................',
      '............................',
      '............................',
    ],
  },
  {
    rows: [
      '............................',
      '............................',
      '.....kkkkkk.................',
      '...kkcccccckk...............',
      '..kkcccccccckk........k.....',
      '.kkcccccccccckk......gk.....',
      '.kcccccccckkcck.......gk....',
      'kccccccccckkccck...k..ggk...',
      'kcccccccccccccck..gkk..gk...',
      'kcccccccccccccck...gk..gk...',
      'kccccccccccccckkk..gk..gk...',
      'kcccccccccccckkkk..gk..gk...',
      'kcccccccooccvkeek..gk..gk...',
      '.kcccccccccvvvkkk..gk..gk...',
      '.kkcccccccvvvkk...gkk..gk...',
      '..kkcccccvvvkk.....k..ggk...',
      '...kkcccvvvkk.........gk....',
      '.....kkkkkk..........gk.....',
      '......................k.....',
      '............................',
    ],
  },
  {
    rows: [
      '............................',
      '............................',
      '.....kkkkkk.............gk..',
      '...kkcccccckk...........ggk.',
      '..kkcccccccckk........k..gkk',
      '.kkcccccccccckk......gk...gk',
      '.kcccccccckkcck.......gk..gk',
      'kccccccccckkccck...k..ggk..g',
      'kcccccccccccccck..gkk..gk..g',
      'kcccccccccccccck...gk..gk..g',
      'kccccccccccccckkk..gk..gk..g',
      'kcccccccccccckkkk..gk..gk..g',
      'kcccccccooccvkeek..gk..gk..g',
      '.kcccccccccvvvkkk..gk..gk..g',
      '.kkcccccccvvvkk...gkk..gk..g',
      '..kkcccccvvvkk.....k..ggk..g',
      '...kkcccvvvkk.........gk..gk',
      '.....kkkkkk..........gk...gk',
      '......................k..gkk',
      '........................ggk.',
    ],
  },
]);

export const TILT_ICON: readonly Sprite[] = Object.freeze([
  {
    rows: [
      '......................',
      '......................',
      '.......gggggggg.......',
      '.....gggggggggggg.....',
      '....ggg........ggg....',
      '...gg.kkkkkkkkkk.gg...',
      '..gg..kllllllllk.ggg..',
      '.gg...klpppppplk...g..',
      '......klpppppplk...g..',
      '......klpppppplk......',
      '......klpppppplk......',
      '......klpppppplk......',
      '......klpppppplk......',
      '......klpppppplk......',
      '......klpppppplk......',
      '......klpppppplk......',
      '......klpppppplk......',
      '......klpppppplk......',
      '......kllllllllk......',
      '......kllllllllk......',
      '......kkkkkkkkkk......',
      '......................',
    ],
  },
  {
    rows: [
      '......................',
      '......................',
      '.......gggggggg.......',
      '.....gggggggggggg.....',
      '....ggg..kkk...ggg....',
      '...gg....klkkk...gg...',
      '..gg.....klllkkk.ggg..',
      '.gg.....klppplllkk.g..',
      '........klpppppllkkg..',
      '.......klppppppplk....',
      '.......klpppppplkk....',
      '......klppppppplk.....',
      '......klppppppplk.....',
      '.....klppppppplk......',
      '.....klppppppplk......',
      '....kklpppppplk.......',
      '....klllppppplk.......',
      '...kklllllpplk........',
      '....kklllllllk........',
      '......kkklllk.........',
      '........kkklk.........',
      '..........kkk.........',
    ],
  },
]);

export type ControlIconName = 'tap' | 'voice' | 'tilt';

/** The frames and the animation of each icon. */
export const CONTROL_ICONS: Readonly<Record<ControlIconName, { readonly frames: readonly Sprite[]; readonly anim: AnimSpec }>> =
  Object.freeze({
    tap: { frames: TAP_ICON, anim: TAP_HINT_ANIM },
    voice: { frames: VOICE_ICON, anim: VOICE_HINT_ANIM },
    tilt: { frames: TILT_ICON, anim: TILT_HINT_ANIM },
  });

/** The icon of a way to play. */
export function controlIconFor(source: 'press' | 'sound' | 'motion'): ControlIconName {
  return source === 'sound' ? 'voice' : source === 'motion' ? 'tilt' : 'tap';
}

/** The largest width and height over an icon's frames, art px (frames share one size). */
export function controlIconSize(name: ControlIconName): { readonly w: number; readonly h: number } {
  const frames = CONTROL_ICONS[name].frames;
  return {
    w: Math.max(...frames.map((f) => f.rows[0]?.length ?? 0)),
    h: Math.max(...frames.map((f) => f.rows.length)),
  };
}

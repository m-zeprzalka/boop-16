/**
 * The ways-to-play icons, drawn in code: a tapping hand (Tap), a retro microphone
 * with sound waves (Voice), a tilting phone (Move) and a friendly face in a camera's
 * viewfinder (Face: the mouth opening, or the eyes opening wide). They mark the buttons
 * of "How do you want to play?" and animate calmly on the instruction plaque
 * (`TAP_HINT_ANIM`, `VOICE_HINT_ANIM`, `TILT_HINT_ANIM`, `FACE_HINT_ANIM` in motion.ts):
 * every frame keeps the same colours, so nothing flashes, and frame 0 is the resting
 * look for reduced motion. In high contrast the microphone and the face are one whole
 * white shape (`controlIconFrames`).
 *
 * Pure: no Phaser, no DOM. Sprite chars are `SPRITE_PALETTE` keys. The icons are
 * drawn on a dark plate (`indigoDeep`), so the cream hand and the gold waves read
 * on any button or banner colour.
 */
import { FACE_HINT_ANIM, TAP_HINT_ANIM, TILT_HINT_ANIM, VOICE_HINT_ANIM, type AnimSpec } from './motion';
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

/**
 * Voice: a retro studio microphone (a grille capsule with a gold band in a U yoke on a
 * round stand) with sound waves on both sides that travel outward: the inner waves, both,
 * then the outer ones. The lit side is cream, the body lavender, the shade lilac.
 */
export const VOICE_ICON: readonly Sprite[] = Object.freeze([
  {
    rows: [
      '................................',
      '.............kkkkkk.............',
      '............kccvvvlk............',
      '...........kccvvvvvlk...........',
      '....kg.....kckkkkkklk.....gk....',
      '...kg......kccvvvvvlk......gk...',
      '...kg...k..kckkkkkklk..k...gk...',
      '...kg..kvk.kccvvvvvlk.kvk..gk...',
      '...kg..kgkkkckkkkkklkkkgk..gk...',
      '...kg..kvk.kccvvvvvlk.kvk..gk...',
      '....kg.kvk.kckkkkkklk.kvk.gk....',
      '.......kvk.kcvvvvvvlk.kvk.......',
      '.......kvk.kggggggggk.kvk.......',
      '.......kvk.koooooooek.kvk.......',
      '.......kvk..kvvvvvlk..kvk.......',
      '.......kvk...kkkkkk...kvk.......',
      '.......kvvk..........kvvk.......',
      '........kvvkkkkkkkkkkvvk........',
      '.........kvvvvvvvvvvvvk.........',
      '..........kkkkkvvkkkkk..........',
      '..............kvvk..............',
      '..............kvlk..............',
      '..........kkcccvvvvlkk..........',
      '.........kcvvvvvvvvvvlk.........',
      '.........kllllllllllllk.........',
      '..........kkkkkkkkkkkk..........',
    ],
  },
  {
    rows: [
      '................................',
      '.............kkkkkk.............',
      '.kg.........kccvvvlk.........gk.',
      'kg.........kccvvvvvlk.........gk',
      'kg..kg.....kckkkkkklk.....gk..gk',
      'kg.kg......kccvvvvvlk......gk.gk',
      'kg.kg...k..kckkkkkklk..k...gk.gk',
      'kg.kg..kvk.kccvvvvvlk.kvk..gk.gk',
      'kg.kg..kgkkkckkkkkklkkkgk..gk.gk',
      'kg.kg..kvk.kccvvvvvlk.kvk..gk.gk',
      'kg..kg.kvk.kckkkkkklk.kvk.gk..gk',
      'kg.....kvk.kcvvvvvvlk.kvk.....gk',
      '.kg....kvk.kggggggggk.kvk....gk.',
      '.......kvk.koooooooek.kvk.......',
      '.......kvk..kvvvvvlk..kvk.......',
      '.......kvk...kkkkkk...kvk.......',
      '.......kvvk..........kvvk.......',
      '........kvvkkkkkkkkkkvvk........',
      '.........kvvvvvvvvvvvvk.........',
      '..........kkkkkvvkkkkk..........',
      '..............kvvk..............',
      '..............kvlk..............',
      '..........kkcccvvvvlkk..........',
      '.........kcvvvvvvvvvvlk.........',
      '.........kllllllllllllk.........',
      '..........kkkkkkkkkkkk..........',
    ],
  },
  {
    rows: [
      '................................',
      '.............kkkkkk.............',
      '.kg.........kccvvvlk.........gk.',
      'kg.........kccvvvvvlk.........gk',
      'kg.........kckkkkkklk.........gk',
      'kg.........kccvvvvvlk.........gk',
      'kg......k..kckkkkkklk..k......gk',
      'kg.....kvk.kccvvvvvlk.kvk.....gk',
      'kg.....kgkkkckkkkkklkkkgk.....gk',
      'kg.....kvk.kccvvvvvlk.kvk.....gk',
      'kg.....kvk.kckkkkkklk.kvk.....gk',
      'kg.....kvk.kcvvvvvvlk.kvk.....gk',
      '.kg....kvk.kggggggggk.kvk....gk.',
      '.......kvk.koooooooek.kvk.......',
      '.......kvk..kvvvvvlk..kvk.......',
      '.......kvk...kkkkkk...kvk.......',
      '.......kvvk..........kvvk.......',
      '........kvvkkkkkkkkkkvvk........',
      '.........kvvvvvvvvvvvvk.........',
      '..........kkkkkvvkkkkk..........',
      '..............kvvk..............',
      '..............kvlk..............',
      '..........kkcccvvvvlkk..........',
      '.........kcvvvvvvvvvvlk.........',
      '.........kllllllllllllk.........',
      '..........kkkkkkkkkkkk..........',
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

/**
 * Face (the mouth): a round friendly face in a camera's viewfinder (gold corner brackets),
 * the mouth closed in a small smile, then open wide.
 */
export const FACE_ICON: readonly Sprite[] = Object.freeze([
  {
    rows: [
      'ggggg................ggggg',
      'ggggg................ggggg',
      'gg......................gg',
      'gg......................gg',
      'gg........kkkkkk........gg',
      '........kkcccccckk........',
      '......kkcccccccccckk......',
      '......kcccccccccccck......',
      '.....kcccccccccccccck.....',
      '....kcccccccccccccccck....',
      '....kcccckkcccckkcccck....',
      '....kcccckkcccckkcccck....',
      '...kcccccccccccccccccvk...',
      '...kccccccccccccccccvvk...',
      '...kcccooccccccccoovvvk...',
      '....kcccccccccccccvvvk....',
      '....kccccckcccckcvvvvk....',
      '....kcccccckeekcvvvvvk....',
      '.....kcccccckkcvvvvvk.....',
      '......kcccccccvvvvvk......',
      '......kkcccccvvvvvkk......',
      'gg......kkccvvvvkk......gg',
      'gg........kkkkkk........gg',
      'gg......................gg',
      'ggggg................ggggg',
      'ggggg................ggggg',
    ],
  },
  {
    rows: [
      'ggggg................ggggg',
      'ggggg................ggggg',
      'gg......................gg',
      'gg......................gg',
      'gg........kkkkkk........gg',
      '........kkcccccckk........',
      '......kkcccccccccckk......',
      '......kcccccccccccck......',
      '.....kcccccccccccccck.....',
      '....kcccccccccccccccck....',
      '....kcccckkcccckkcccck....',
      '....kcccckkcccckkcccck....',
      '...kcccccccccccccccccvk...',
      '...kccccccccccccccccvvk...',
      '...kcccoocckkkkccoovvvk...',
      '....kccccckeeeekccvvvk....',
      '....kccccckeeeekcvvvvk....',
      '....kccccckeoookvvvvvk....',
      '.....kccccckkkkvvvvvk.....',
      '......kcccccccvvvvvk......',
      '......kkcccccvvvvvkk......',
      'gg......kkccvvvvkk......gg',
      'gg........kkkkkk........gg',
      'gg......................gg',
      'ggggg................ggggg',
      'ggggg................ggggg',
    ],
  },
]);

/** Face (the eyes): the same face in the viewfinder, calm happy eyes, then the eyes open wide under raised brows. */
export const FACE_EYES_ICON: readonly Sprite[] = Object.freeze([
  {
    rows: [
      'ggggg................ggggg',
      'ggggg................ggggg',
      'gg......................gg',
      'gg......................gg',
      'gg........kkkkkk........gg',
      '........kkcccccckk........',
      '......kkcccccccccckk......',
      '......kcccccccccccck......',
      '.....kcccccccccccccck.....',
      '....kccckkkcccckkkccck....',
      '....kcccccccccccccccck....',
      '....kccckckcccckckccck....',
      '...kccccckcccccckccccvk...',
      '...kccccccccccccccccvvk...',
      '...kcccooccccccccoovvvk...',
      '....kcccccccccccccvvvk....',
      '....kccccccccccccvvvvk....',
      '....kcccccckcckcvvvvvk....',
      '.....kcccccceecvvvvvk.....',
      '......kcccccccvvvvvk......',
      '......kkcccccvvvvvkk......',
      'gg......kkccvvvvkk......gg',
      'gg........kkkkkk........gg',
      'gg......................gg',
      'ggggg................ggggg',
      'ggggg................ggggg',
    ],
  },
  {
    rows: [
      'ggggg................ggggg',
      'ggggg................ggggg',
      'gg......................gg',
      'gg......................gg',
      'gg........kkkkkk........gg',
      '........kkcccccckk........',
      '......kkckkcccckkckk......',
      '......kckcckcckcckck......',
      '.....kcccccccccccccck.....',
      '....kcccckkcccckkcccck....',
      '....kccckckkcckckkccck....',
      '....kccckkkkcckkkkccck....',
      '...kccccckkcccckkccccvk...',
      '...kccccccccccccccccvvk...',
      '...kcccooccccccccoovvvk...',
      '....kcccccccccccccvvvk....',
      '....kccccccccccccvvvvk....',
      '....kcccccckcckcvvvvvk....',
      '.....kcccccceecvvvvvk.....',
      '......kcccccccvvvvvk......',
      '......kkcccccvvvvvkk......',
      'gg......kkccvvvvkk......gg',
      'gg........kkkkkk........gg',
      'gg......................gg',
      'ggggg................ggggg',
      'ggggg................ggggg',
    ],
  },
]);

export type ControlIconName = 'tap' | 'voice' | 'tilt' | 'face' | 'faceEyes';

/** The frames and the animation of each icon. */
export const CONTROL_ICONS: Readonly<Record<ControlIconName, { readonly frames: readonly Sprite[]; readonly anim: AnimSpec }>> =
  Object.freeze({
    tap: { frames: TAP_ICON, anim: TAP_HINT_ANIM },
    voice: { frames: VOICE_ICON, anim: VOICE_HINT_ANIM },
    tilt: { frames: TILT_ICON, anim: TILT_HINT_ANIM },
    face: { frames: FACE_ICON, anim: FACE_HINT_ANIM },
    faceEyes: { frames: FACE_EYES_ICON, anim: FACE_HINT_ANIM },
  });

/**
 * The frames to draw in a mode. In high contrast lilac and plum collapse to black, which
 * would cut the microphone's shade side and its stand out of the white shape on the black
 * plate, so the Voice icon draws them lavender there (white), and the band's ember shade
 * pumpkin: one whole white microphone with black grille lines, a yellow and orange band
 * and yellow waves.
 */
export function controlIconFrames(name: ControlIconName, highContrast: boolean): readonly Sprite[] {
  const frames = CONTROL_ICONS[name].frames;
  if (!highContrast || name !== 'voice') return frames;
  return frames.map((frame) => ({ rows: frame.rows.map((row) => row.replace(/[lq]/g, 'v').replace(/e/g, 'o')) }));
}

/** The icon of a way to play; the face shows its gesture (the mouth by default). */
export function controlIconFor(source: 'press' | 'sound' | 'motion' | 'face', gesture: 'mouth' | 'eyes' = 'mouth'): ControlIconName {
  if (source === 'face') return gesture === 'eyes' ? 'faceEyes' : 'face';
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

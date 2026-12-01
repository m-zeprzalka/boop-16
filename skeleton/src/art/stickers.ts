/**
 * The animal stickers: 24 cute animals drawn in code, for the sticker album and
 * for the game plates (`stepReveal: 'animals'`: an animal instead of a letter
 * on a cloud, a tag, a lantern or a card).
 *
 * Each animal is drawn once on a 16 x 16 grid (`ANIMAL_SIZE`) with material
 * characters; `animalSprite` turns that drawing into the finished picture the
 * same way for every animal:
 *   1. the outline: every pixel on the edge of the silhouette becomes `ink`
 *      (one 1-px outline round the whole animal);
 *   2. the shade: a body pixel with the outline on its right or below it takes
 *      its material's shade tone (`SHADE`), so the light comes from the
 *      top-left as everywhere else;
 *   3. the details (`DETAIL`): eyes, noses and spots in `ink`, glints in
 *      `cream`, a blush in `rose`, a beak in `gold`; never shaded.
 * High contrast is its own drawing of the same grid: the whole animal one white
 * shape with its `ink` outline and `ink` details, and a few accents in yellow
 * (gold things: a beak, a bee) or orange (a fox, a ladybug) (`HC_MATERIAL`).
 *
 * The stickers are day/night-neutral: they use the console tokens, the warm
 * tones and the sticker tones (`STICKER_TONES` in `game-palette.ts`), which are
 * the same by day and at night.
 *
 * `stickerSprite` puts an animal on its die-cut sticker: a 2-px `cream` paper
 * border that follows the silhouette (rounded), a soft `lavender` shade along its
 * lower-right edge and one `ink` outline: 22 x 22 (`STICKER_SIZE`). A plate shows
 * the bare animal at 2x (1x on a small lantern or card); the album and the
 * completion show the sticker at 2x. Scale only by whole numbers (`scaleSprite`).
 *
 * Pure data and functions: no DOM, no Phaser. Original art.
 */
import type { Sprite } from '../console/art/sprites';

/** The animals, in the order the plates show them (step 1 is the cat). */
export const ANIMAL_IDS = Object.freeze([
  'cat',
  'dog',
  'owl',
  'bat',
  'fox',
  'hedgehog',
  'frog',
  'rabbit',
  'bear',
  'squirrel',
  'mouse',
  'duck',
  'fish',
  'turtle',
  'snail',
  'ladybug',
  'butterfly',
  'bee',
  'pig',
  'cow',
  'sheep',
  'chick',
  'horse',
  'deer',
] as const);

export type AnimalId = (typeof ANIMAL_IDS)[number];

/** True for one of the animals. */
export function isAnimalId(value: unknown): value is AnimalId {
  return typeof value === 'string' && (ANIMAL_IDS as readonly string[]).includes(value);
}

/** The I18n key of an animal's name ("Cat" / "Kot"). */
export function animalNameKey(id: AnimalId): string {
  return `animal.${id}`;
}

/** An animal's drawing grid: 16 x 16 art px. */
export const ANIMAL_SIZE = 16;
/** The paper border of a sticker round its animal, art px. */
export const STICKER_BORDER = 2;
/** A sticker: the animal, its paper border and one outline on every side. */
export const STICKER_SIZE = ANIMAL_SIZE + 2 * STICKER_BORDER + 2;

/*
 * Material legend of the drawings (every other character is a game or
 * sticker palette character and is shaded by `SHADE`):
 *   *  ink detail (eyes, nose, mouth, spots)     +  cream glint in an eye
 *   !  rose blush                                %  deep rose nose
 *   $  gold detail (a beak, an iris)             &  pumpkin detail (a beak, a bill)
 *   ^  dark wood detail (spines, feathers)       ~  lavender detail (a wing)
 *   =  cream detail (an eye white, a muzzle)     :  ember detail (stripes)
 */
const DETAIL: Readonly<Record<string, string>> = Object.freeze({
  '*': 'k',
  '+': 'c',
  '!': 'P',
  '%': 'R',
  $: 'g',
  '&': 'o',
  '^': 'b',
  '~': 'v',
  '=': 'c',
  ':': 'e',
});

/** Each body material's shade tone, one step darker on the same ramp. */
const SHADE: Readonly<Record<string, string>> = Object.freeze({
  o: 'e',
  e: 'b',
  g: '6',
  '6': 'o',
  '7': 'g',
  c: 'v',
  v: 'l',
  l: 'q',
  q: 'd',
  p: 'u',
  u: 'i',
  m: 'p',
  w: 'b',
  h: 'w',
  '5': 'h',
  P: 'R',
  Q: 'P',
  C: 'e',
  G: 'F',
  H: 'G',
  A: 'B',
});

/**
 * High contrast, by material: `c` white, `g` yellow, `o` orange, `k` black.
 * A material not listed is white (the body), so the animal is one whole shape.
 */
const HC_MATERIAL: Readonly<Record<string, string>> = Object.freeze({
  '*': 'k',
  '+': 'c',
  $: 'g',
  '&': 'o',
  g: 'g',
  '6': 'g',
  o: 'o',
  e: 'o',
  C: 'o',
  ':': 'o',
  '^': 'k',
});

interface AnimalArt {
  /** 16 rows of 16 material characters. */
  readonly rows: readonly string[];
  /** High contrast: materials that differ from `HC_MATERIAL` for this animal. */
  readonly hc?: Readonly<Record<string, string>>;
}

// prettier-ignore
const ART: Readonly<Record<AnimalId, AnimalArt>> = {
  cat: {
    rows: [
      '................',
      '.oo..........oo.',
      '.ooo........ooo.',
      '.oQoo......ooQo.',
      '.oQQooooooooQQo.',
      '.ooQoo:oo:ooQoo.',
      '.6oooo:oo:ooooo.',
      'oooooooooooooooo',
      'ooo+*oooooo+*ooo',
      'ooo**oooooo**ooo',
      'o!ooo==%%==ooo!o',
      'oooo===**===oooo',
      '.oooo=*==*=oooo.',
      '..oooo====oooo..',
      '...oooooooooo...',
      '................',
    ],
  },
  dog: {
    rows: [
      '................',
      '.....hhhhhh.....',
      '...hhhhhhhhhh...',
      '.bbhhhhhhhhhhbb.',
      'bbb*hhhhhhhh*bbb',
      'bbb*h+*hh+*h*bbb',
      'bbb*h**hh**h*bbb',
      'bbb*hhh==hhh*bbb',
      'bbb*hh=**=hh*bbb',
      '.bb*h==**==h*bb.',
      '.bb*h=*==*=h*bb.',
      '..b*hh=!!=hh*b..',
      '...*hhh==hhh*...',
      '....hhhhhhhh....',
      '................',
      '................',
    ],
  },
  owl: {
    rows: [
      '................',
      '.ww..........ww.',
      '.www........www.',
      '.whwwwwwwwwwwww.',
      'ww===wwwwww===ww',
      'w=$$$=wwww=$$$=w',
      'w=$+*=wwww=$+*=w',
      'w=$**=w&&w=$**=w',
      'ww===ww&&ww===ww',
      'wwwwwwwhhwwwwwww',
      '.wwwwhhhhhhwwww.',
      '.wwwhh^hh^hhwww.',
      '.wwwhhhhhhhhwww.',
      '..wwhh^hh^hhww..',
      '...wwhhhhhhww...',
      '................',
    ],
  },
  bat: {
    rows: [
      '................',
      '................',
      '....ll....ll....',
      '....lll..lll....',
      '....llllllll....',
      'q...llllllll...q',
      'qq..l+*ll+*l..qq',
      'qqq.l**ll**l.qqq',
      'qqqqll!**!llqqqq',
      'qqqqqllllllqqqqq',
      'qqqqqllllllqqqqq',
      'qq.qqllllllqq.qq',
      'q...qqllllqq...q',
      '......llll......',
      '................',
      '................',
    ],
  },
  fox: {
    rows: [
      '................',
      '.oo..........oo.',
      '.ooo........ooo.',
      '.o=oo......oo=o.',
      '.o==oooooooo==o.',
      '.o6oooooooooooo.',
      'oooooooooooooooo',
      'oooo+*oooo+*oooo',
      'o=oo**oooo**oo=o',
      'o===oooooooo===o',
      '.o===oooooo===o.',
      '..o==========o..',
      '...o========o...',
      '....o==**==o....',
      '......=**=......',
      '................',
    ],
  },
  hedgehog: {
    rows: [
      '................',
      '................',
      '....w.w.w.......',
      '..w.wwwwwww.....',
      '...ww^ww^www....',
      '.www^ww^ww^ww...',
      '..w^ww^ww^ww55..',
      'wwww^ww^ww^5555.',
      '.w^ww^ww^ww5+*55',
      'www^ww^ww^w5!555',
      '.ww^ww^ww^w55***',
      '..wwwwwwwww555..',
      '...55.....55....',
      '................',
      '................',
      '................',
    ],
  },
  frog: {
    rows: [
      '................',
      '................',
      '..GGGG....GGGG..',
      '.GGG+*G..G+*GGG.',
      '.GGG**GGGG**GGG.',
      'GGGGGGGGGGGGGGGG',
      'GHGGGGGGGGGGGGGG',
      'G!*GGGGGGGGGG*!G',
      'GGG**********GGG',
      '.GGHHHHHHHHHHGG.',
      '.GHHHHHHHHHHHHG.',
      '..GGHHHHHHHHGG..',
      '.GGGGG....GGGGG.',
      '................',
      '................',
      '................',
    ],
  },
  rabbit: {
    rows: [
      '...cc......cc...',
      '..cQQc....cQQc..',
      '..cQQc....cQQc..',
      '..cQQc....cQQc..',
      '..cQQc....cQQc..',
      '..cccccccccccc..',
      '.cccccccccccccc.',
      '.ccc+*cccc+*ccc.',
      '.ccc**cccc**ccc.',
      '.c!cccc%%cccc!c.',
      '.ccccc*cc*ccccc.',
      '..cccccccccccc..',
      '...cccccccccc...',
      '................',
      '................',
      '................',
    ],
  },
  bear: {
    rows: [
      '................',
      '..www......www..',
      '.ww5ww....ww5ww.',
      '.ww5wwwwwwww5ww.',
      '.whwwwwwwwwwwww.',
      'wwwwwwwwwwwwwwww',
      'wwww+*wwww+*wwww',
      'wwww**wwww**wwww',
      'w!wwww5555wwww!w',
      'wwwww55**55wwwww',
      '.wwww5*55*5wwww.',
      '.wwwww5**5wwwww.',
      '..wwwwwwwwwwww..',
      '...wwwwwwwwww...',
      '................',
      '................',
    ],
  },
  squirrel: {
    rows: [
      '................',
      '.........oooo...',
      '........oooooo..',
      '..o....oo6666oo.',
      '.ooo...o6oooo6oo',
      '.oooo..o6ooooooo',
      'ooooooo*o6oooooo',
      'oo+*ooo*o6ooooo.',
      'oo**ooo*oo6oooo.',
      '*ooooo*ooo6oooo.',
      '.ooo==oooo6ooo..',
      '..oo==ooo6ooo...',
      '..oo==oooooo....',
      '..oooooooooo....',
      '...oo...oo......',
      '................',
    ],
  },
  mouse: {
    rows: [
      '................',
      '.AAAA......AAAA.',
      'AAQQAA....AAQQAA',
      'AQQQQA....AQQQQA',
      'AQQQQAAAAAAQQQQA',
      'AAQQAAAAAAAAQQAA',
      '.AAAAAAAAAAAAAA.',
      '..AA+*AAAA+*AA..',
      '..AA**AAAA**AA..',
      '..A!AAAAAAAA!A..',
      '...AAAA%%AAAA...',
      '....AAA**AAA....',
      '.....AAAAAA.....',
      '................',
      '................',
      '................',
    ],
  },
  duck: {
    rows: [
      '................',
      '...cccc.........',
      '..cccccc........',
      '..cc+*ccc.......',
      'ooocc**cc.......',
      'ooooccccc.......',
      '.oo!cccc.....cc.',
      '...ccccc....ccc.',
      '..ccccccccccccc.',
      '.cccc~~~~cccccc.',
      '.ccccc~~~~cccc..',
      '.cccccccccccccc.',
      '..cccccccccccc..',
      '...cccccccccc...',
      '................',
      '................',
    ],
  },
  fish: {
    rows: [
      '................',
      '................',
      '......uuu.......',
      '.....uuuuu...uu.',
      '...pppppppp.uuu.',
      '..pppp*pp*ppuuu.',
      '.p+*pp*pp*ppuuu.',
      'pp**pp*pp*pppuu.',
      'pppppp*pp*pppuu.',
      'p*ppmmmmmmmppuu.',
      '.pppmmmmmmppuuu.',
      '..pppppppppp.uuu',
      '....uu..uu....uu',
      '................',
      '................',
      '................',
    ],
  },
  turtle: {
    rows: [
      '................',
      '................',
      '.........GGGGG..',
      '.......GGHGGGGG.',
      '.HHHH..GHHGFGGGG',
      'HHHHHH.GHGFGGGFG',
      'HHH*HH.GGFGGGGFG',
      'HHH*HHHGFFGGGFFG',
      'H!HHHHHFGGFFFGGG',
      '.HHHH.HHHHHHHHHH',
      '......HHHHHHHHH.',
      '.......HH...HH..',
      '.......HH...HH..',
      '................',
      '................',
      '................',
    ],
  },
  snail: {
    rows: [
      '................',
      '................',
      '..*..*..........',
      '..*..*..hhhhh...',
      '..77777hh^^^hh..',
      '.7+*7+*h^hhh^hh.',
      '.7**7**h^h^h^hh.',
      '.77777.h^h^^hhh.',
      '..7777.h^hhhhhh.',
      '..7777..hhhhhh..',
      '..77777777777777',
      '...7777777777777',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  ladybug: {
    rows: [
      '................',
      '....*......*....',
      '.....*....*.....',
      '......****......',
      '.....*+**+*.....',
      '...CCC****CCC...',
      '..CQCCC**CCCCC..',
      '.CQ**CC**CC**CC.',
      '.CC**CC**CC**CC.',
      '.CCCCCC**CCCCCC.',
      '.C**CCC**CCC**C.',
      '..C**CC**CC**C..',
      '...CCCC**CCCC...',
      '.....CC**CC.....',
      '................',
      '................',
    ],
  },
  butterfly: {
    rows: [
      '................',
      '....*......*....',
      '.....*....*.....',
      '.lll...**...lll.',
      'lvlll..**..lllll',
      'll$$ll.**.ll$$ll',
      'll$$lll**lll$$ll',
      'lllllll**lllllll',
      '.llllll**llllll.',
      '..lll.l**l.lll..',
      '..llll.**.llll..',
      '.llvll.**.llvll.',
      '.lllll.**.lllll.',
      '..lll..**..lll..',
      '.......**.......',
      '................',
    ],
  },
  bee: {
    rows: [
      '................',
      '......vvv.vvv...',
      '.....vcvvvcvvv..',
      '.....vvvvvvvvv..',
      '......vvv.vvv...',
      '...ggg**gg**g...',
      '..g7gg**gg**gg..',
      '.g+*gg**gg**ggg.',
      '.g**gg**gg**ggg*',
      '.g!ggg**gg**ggg.',
      '..gggg**gg**gg..',
      '...ggg**gg**g...',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  pig: {
    rows: [
      '................',
      '.PPP........PPP.',
      '.PRPP......PPRP.',
      '.PRRPPPPPPPPRRP.',
      '.PQPPPPPPPPPPPP.',
      'PPPPPPPPPPPPPPPP',
      'PPPP+*PPPP+*PPPP',
      'PPPP**PPPP**PPPP',
      'P!PPPQQQQQQPPP!P',
      'PPPPQR*RR*RQPPPP',
      '.PPPQRRRRRRQPPP.',
      '.PPPPQQQQQQPPPP.',
      '..PPPPPPPPPPPP..',
      '...PPPPPPPPPP...',
      '................',
      '................',
    ],
  },
  cow: {
    rows: [
      '..77........77..',
      '..777......777..',
      '...77cccccc77...',
      '.cccc**cccccccc.',
      'cccc***ccccc**cc',
      '.cccccccccccc*c.',
      '..cc**cccc**cc..',
      '..cc**cccc**cc..',
      '..cccccccccccc..',
      '..cPPPPPPPPPPc..',
      '.cPP*PPPPPP*PPc.',
      '.cPPPPPPPPPPPPc.',
      '..cPPPPPPPPPPc..',
      '...PPPPPPPPPP...',
      '................',
      '................',
    ],
  },
  sheep: {
    rows: [
      '................',
      '...cc.cccc.cc...',
      '..cc~cc~~cc~cc..',
      '.cc~cccccccc~cc.',
      '.c~ccBBBBBBcc~c.',
      'BBccBBBBBBBBccBB',
      'BBBcB+*BB+*BcBBB',
      '.BBcB**BB**BcBB.',
      '..c~BBBBBBBB~c..',
      '..ccBBB%%BBBcc..',
      '..c~cBB**BBc~c..',
      '...ccBBBBBBcc...',
      '...c~cccccc~c...',
      '....BB....BB....',
      '....BB....BB....',
      '................',
    ],
  },
  chick: {
    rows: [
      '................',
      '.......*.*......',
      '........*.......',
      '....gggggggg....',
      '...g7ggggggggg..',
      '..g7gggggggggg..',
      '..ggg**gg**ggg..',
      '.gggg**gg**gggg.',
      '.g!ggg&&&&ggg!g.',
      '.gggggg&&gggggg.',
      '.g6gggggggggg6g.',
      '..g66gggggg66g..',
      '...gggggggggg...',
      '....&&&..&&&....',
      '....&&&..&&&....',
      '................',
    ],
  },
  horse: {
    rows: [
      '................',
      '.........hh.....',
      '........hhh^^...',
      '.......hhhh^^^..',
      '......hhhhhh^^^.',
      '.....hh+*hhh^^^.',
      '....hhh**hhhh^^^',
      '...hhhhhhhhhh^^^',
      '..hhhhhhhhhhhh^^',
      '.hhhhhhhhhhhhh^.',
      '555hhhh..hhhhh^.',
      '5%55hh...hhhhh^.',
      '.555h....hhhhh..',
      '.........hhhhh..',
      '.........hhhhh..',
      '................',
    ],
  },
  deer: {
    rows: [
      '.h.h........h.h.',
      '.hhh..h..h..hhh.',
      '..hh.hh..hh.hh..',
      '...hhh....hhh...',
      '55.5555555555.55',
      '5555555555555555',
      '.55555555555555.',
      '..55+*5555+*55..',
      '..55**5555**55..',
      '..5=55555555=5..',
      '...55======55...',
      '....5==**==5....',
      '.....======.....',
      '................',
      '................',
      '................',
    ],
  },
};

const T = '.';

function gridOf(rows: readonly string[]): string[][] {
  return Array.from({ length: ANIMAL_SIZE }, (_, y) =>
    Array.from({ length: ANIMAL_SIZE }, (_, x) => {
      const ch = rows[y]?.[x] ?? T;
      return ch === ' ' ? T : ch;
    }),
  );
}

const at = (g: readonly (readonly string[])[], x: number, y: number): string => g[y]?.[x] ?? T;

function toSprite(g: readonly (readonly string[])[]): Sprite {
  return Object.freeze({ rows: Object.freeze(g.map((row) => row.join(''))) });
}

/** The drawing's edge pixels: opaque pixels with a transparent pixel (or the grid's edge) beside them. */
function edgeMask(g: readonly (readonly string[])[]): boolean[][] {
  return g.map((row, y) =>
    row.map((ch, x) => ch !== T && [at(g, x - 1, y), at(g, x + 1, y), at(g, x, y - 1), at(g, x, y + 1)].some((n) => n === T)),
  );
}

/**
 * The finished 16 x 16 picture of animal `id`: the ink outline, the shade on
 * its lower-right edges and its details (see the module comment). High
 * contrast: one white shape, `ink` outline and details, yellow or orange accents.
 */
export function animalSprite(id: AnimalId, highContrast = false, onDark = false): Sprite {
  const art = ART[id] ?? ART.cat;
  const g = gridOf(art.rows);
  const edge = edgeMask(g);
  const isBody = (x: number, y: number): boolean => {
    const ch = at(g, x, y);
    return ch !== T && edge[y]?.[x] !== true && DETAIL[ch] === undefined;
  };
  const out = g.map((row, y) =>
    row.map((ch, x) => {
      if (ch === T) return T;
      // On a dark plate in high contrast the edge is white, so the whole silhouette shows.
      if (edge[y]?.[x] === true) return highContrast && onDark ? 'c' : 'k';
      if (highContrast) {
        // Where two body materials meet (a muzzle, an ear, a belly) an ink line keeps the shape.
        const meets = (nx: number, ny: number): boolean => isBody(x, y) && isBody(nx, ny) && at(g, nx, ny) !== ch;
        if (meets(x + 1, y) || meets(x, y + 1)) return 'k';
        return art.hc?.[ch] ?? HC_MATERIAL[ch] ?? 'c';
      }
      const detail = DETAIL[ch];
      if (detail !== undefined) return detail;
      const shade = SHADE[ch];
      const nextToOutline = edge[y]?.[x + 1] === true || edge[y + 1]?.[x] === true;
      return shade !== undefined && nextToOutline ? shade : ch;
    }),
  );
  return toSprite(out);
}

/** Is (dx, dy) inside the rounded paper border round a pixel? */
function inBorder(dx: number, dy: number): boolean {
  return dx * dx + dy * dy <= STICKER_BORDER * STICKER_BORDER + 1;
}

/** The opaque pixels of a sprite, as a mask. */
function opaqueMask(sprite: Sprite): boolean[][] {
  return sprite.rows.map((row) => [...row].map((ch) => ch !== T && ch !== ' '));
}

/**
 * Animal `id` on its die-cut sticker, `STICKER_SIZE` square: the picture, a
 * 2-px `cream` paper border round its silhouette (rounded), a `lavender` shade
 * along the paper's lower-right edge and one `ink` outline. High contrast: the
 * high-contrast animal (one white shape) on black paper with a white die-cut edge.
 */
export function stickerSprite(id: AnimalId, highContrast = false): Sprite {
  const animal = animalSprite(id, highContrast, true);
  const mask = opaqueMask(animal);
  const n = STICKER_SIZE;
  const off = STICKER_BORDER + 1;
  const inAnimal = (x: number, y: number): boolean => mask[y - off]?.[x - off] === true;
  const paper: boolean[][] = Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) => {
      for (let dy = -STICKER_BORDER; dy <= STICKER_BORDER; dy++) {
        for (let dx = -STICKER_BORDER; dx <= STICKER_BORDER; dx++) {
          if (inBorder(dx, dy) && inAnimal(x + dx, y + dy)) return true;
        }
      }
      return false;
    }),
  );
  const isPaper = (x: number, y: number): boolean => paper[y]?.[x] === true;
  const g = Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) => {
      if (inAnimal(x, y)) return animal.rows[y - off]?.[x - off] ?? T;
      if (isPaper(x, y)) {
        // High contrast: black paper, so the white animal stands out on it.
        if (highContrast) return 'k';
        // The paper's lower-right rim is in soft shade.
        const rim = !isPaper(x + 1, y) || !isPaper(x, y + 1) || !isPaper(x + 1, y + 1);
        return rim ? 'v' : 'c';
      }
      const touches = isPaper(x - 1, y) || isPaper(x + 1, y) || isPaper(x, y - 1) || isPaper(x, y + 1);
      return touches ? (highContrast ? 'c' : 'k') : T;
    }),
  );
  return toSprite(g);
}

/**
 * The empty place of animal `id` in the album: the animal's silhouette, one flat
 * tone with a dotted rim, so a child sees who is still to come. Normal: a
 * `lavender` shape with a `lilac` dotted rim on the cream page; high contrast:
 * a white dotted rim only, on the black page.
 */
export function animalSilhouetteSprite(id: AnimalId, highContrast = false): Sprite {
  const g = gridOf(ART[id]?.rows ?? ART.cat.rows);
  const edge = edgeMask(g);
  const out = g.map((row, y) =>
    row.map((ch, x) => {
      if (ch === T) return T;
      if (edge[y]?.[x] === true) return (x + y) % 2 === 0 ? (highContrast ? 'c' : 'l') : highContrast ? T : 'v';
      return highContrast ? T : 'v';
    }),
  );
  return toSprite(out);
}

/** `sprite` scaled by a whole number `n` (1 or more): each pixel an `n` x `n` block. */
export function scaleSprite(sprite: Sprite, n: number): Sprite {
  const k = Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1;
  if (k === 1) return sprite;
  const rows: string[] = [];
  for (const row of sprite.rows) {
    const wide = [...row].map((ch) => ch.repeat(k)).join('');
    for (let i = 0; i < k; i++) rows.push(wide);
  }
  return Object.freeze({ rows: Object.freeze(rows) });
}

/** The ink box of an animal's picture (its opaque pixels), in its 16 x 16 grid. */
export function animalInkBox(id: AnimalId): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const mask = opaqueMask(animalSprite(id));
  let left = ANIMAL_SIZE;
  let right = -1;
  let top = ANIMAL_SIZE;
  let bottom = -1;
  mask.forEach((row, y) =>
    row.forEach((on, x) => {
      if (!on) return;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }),
  );
  if (right < 0) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/** An animal's pixels for a plate, from the top-left of its ink box: each `[x, y, char]`. */
export interface PlateAnimal {
  readonly pixels: ReadonlyArray<readonly [number, number, string]>;
  /** The ink box's size at the scale, art px. */
  readonly w: number;
  readonly h: number;
}

/**
 * Animal `id` for a plate, at a whole `scale` (2 on a cloud, a tag or a letter
 * card; 1 on a lantern or a cubby card): the pixels of its picture from the
 * top-left of its ink box, so a plate centres it by its ink. High contrast: the
 * white shape with its `ink` outline on a light plate, or with a white edge on
 * a dark one (`onDark`).
 */
export function plateAnimal(id: AnimalId, scale: number, highContrast = false, onDark = false): PlateAnimal {
  const k = Number.isFinite(scale) ? Math.max(1, Math.floor(scale)) : 1;
  const box = animalInkBox(id);
  const rows = animalSprite(id, highContrast, onDark).rows;
  const pixels: Array<readonly [number, number, string]> = [];
  for (let y = 0; y < box.h; y++) {
    for (let x = 0; x < box.w; x++) {
      const ch = rows[box.y + y]?.[box.x + x] ?? T;
      if (ch === T || ch === ' ') continue;
      for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) pixels.push([x * k + dx, y * k + dy, ch]);
    }
  }
  return { pixels, w: box.w * k, h: box.h * k };
}

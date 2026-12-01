#!/usr/bin/env node
/**
 * Screenshot harness for visual review (design.md, "Verification (visual)"). Development only:
 * it is not in package.json, not a Vite page and not part of the build, and it adds no dependency.
 * It never downloads a browser or a package; it drives a headless Chromium already on this machine.
 *
 * Set two environment variables in your own shell (they are machine-specific, never commit them):
 *   SK_CHROMIUM_PATH    a headless Chromium executable, e.g. the Playwright headless shell:
 *                         find "$HOME" -type f -name chrome-headless-shell 2>/dev/null
 *   SK_PLAYWRIGHT_CORE  a playwright-core package folder (or its index.js) already on disk:
 *                         find "$HOME" -path '*node_modules/playwright-core/package.json' 2>/dev/null
 *                       Use one whose browsers.json lists the same chromium revision as the executable.
 *
 * Run:  node scripts/screenshots.mjs [--viewports=1280x630,390x844] [--modes=normal] [--screens=home]
 *   --viewports  WxH or WxH@dpr, comma separated (default 1280x720,1280x630,1920x1080,390x844,844x390;
 *                phones, the shorter side under 600, default to dpr 3 with touch)
 *   --modes      normal,high-contrast,reduced-motion,day (day: the sunny day theme, theme=day)
 *   --screens    home,highlight,insert,choose,tutorial,playing,completion,summary,panel,debug, the GHOST HOP
 *                scenario gh-start,gh-hop,gh-wave,gh-scroll,gh-celebration,gh-completion,gh-reveal
 *                and the CANDLE KEEPER scenario ck-start,ck-holding,ck-full,ck-float,ck-rest,
 *                ck-scroll,ck-celebration,ck-completion,ck-summary,ck-reveal
 *                and the MUSIC BOX scenario mb-start,mb-phrase,mb-queue,mb-finale,mb-completion
 *                and the PUMPKIN CATCH scenario pc-start,pc-in-window,pc-miss-bounce,pc-catch,pc-wait
 *                and the MAGIC POT scenario mp-think,mp-lit,mp-miss,mp-hop,mp-wait,mp-finale,mp-completion
 *                and the GHOST GLIDE scenario gg-start,gg-wait,gg-catch,gg-rising,gg-celebration
 *   --games      folders in apps/ (default: every apps/<name>/cartridge.json); the gh-* screens
 *                need ghost-hop among them, the ck-* screens candle-keeper, the mb-* music-box,
 *                the pc-* pumpkin-catch, the mp-* magic-pot, the gg-* ghost-glide
 *   --out        folder name under .screenshots/ (default: a timestamp)
 *   --copy-to    a folder under docs/kiro-log/ that also gets the PNGs (evidence log)
 *   --insert-ms  delay after the cartridge click for the mid-insert "insert" shot (default 180; the
 *                insert lasts 2,600 ms: about 500 the lift, 1,000 the drop, 1,500 the warm-up, 2,200 the title)
 *   --lang       en or pl: the console language and the button names the harness clicks (default en)
 *
 * Writes .screenshots/<out>/<screen>[-<game>]-<w>x<h>-<mode>[-pl].png (open panel: one shot per
 * scroll step, -2, -3, ...) and console-errors.json with page console errors, page errors, failed
 * requests and harness problems. The Vite dev server and the browser are closed on exit.
 *
 * The game screens follow a first-time visitor, with clicks only: the game is chosen on the TV's
 * games menu ("insert" a moment after that click), then "How do you want to play?" ("choose"),
 * then Tap is clicked and the tutorial banner shows ("tutorial"); "playing" comes after the first
 * press, "completion" when the run is done, "summary" after a click on End. "highlight" turns
 * one-switch scanning on (scanning=1 in the link) and shoots after one scan step. The scenario
 * runs below remember every game's tutorial as seen, so their shots show the game, not the
 * first-time banner.
 *
 * GHOST HOP scenario (gh-*). Each run gets its own browser context with the Playwright clock
 * installed before load (page.clock.install), so requestAnimationFrame, timers, performance.now,
 * Date and event time stamps are virtual. After the insert the clock is paused and only
 * page.clock.runFor(ms) moves the game, so the 10 s idle wave and a long row take no real waiting.
 * State comes only from the settings link (codec) and Space presses; there is no debug URL parameter.
 *   gh-start        the ghost on the Start_Stump of a long row (40 step pumpkins), all of them unlit
 *   gh-hop          mid-hop: 120 ms after the second press, made once the first hop has landed, so
 *                   the first landing's star puff is still in the air
 *   gh-wave         idle wait plus 600 ms after the second press with no press: the idle wave
 *   gh-scroll       at position 20 of 40, after the view has scrolled and settled
 *   gh-celebration  just after the final hop lands, before the completion choices open
 *   gh-completion   the completion choices after the celebration ended on its own (no press)
 *   gh-reveal       gh-reveal-numbers: a 100-step row run to its end, shot after the final
 *                   hop with the row end in view (two- and three-digit numbers 96-100 on their clouds);
 *                   gh-reveal-letters: a 6-step row at position 5 (EN B C D E, PL Ą B C Ć),
 *                   in the --lang language; gh-reveal-animals: the same row with the animals
 *                   (the cat, the dog, the owl, the bat, the fox) on their clouds
 * Timings (HOP_MS, SCROLL_MS, IDLE_WAIT_MS, CELEBRATION_MS) are read from apps/ghost-hop/logic.ts
 * when it exports them, else the design values are used.
 *
 * CANDLE KEEPER scenario (ck-*), driven the same way (Playwright clock, settings link, Space held
 * with page.keyboard.down / up across page.clock.runFor):
 *   ck-start        the ghost at the Start_Stop (the stump) of a long path (30 lanterns), unlit path
 *                   to the dark house
 *   ck-holding      mid-hold: half the hold threshold after the press, `shield`, the ring over the
 *                   ghost's head about half full
 *   ck-full         at the hold threshold: the ring full, the float to the first lantern just starting
 *   ck-float        half way through the float, candle held up
 *   ck-rest         an early release (60 % of the threshold), shot while the ring drains
 *   ck-scroll       at lantern 15 of 30, after the view has scrolled and settled
 *   ck-celebration  the final lantern lit and released: house windows lit, inside CELEBRATION_MS
 *   ck-completion   the completion choices after the celebration ended on its own
 *   ck-summary      the session summary after EJECT, with the longest hold
 *   ck-reveal       ck-reveal-numbers: a 12-lantern path at lantern 10 (two-digit tags);
 *                   ck-reveal-letters: a 6-lantern path at lantern 5, in the --lang language;
 *                   ck-reveal-animals: the same path with an animal on each lit tag
 * Timings (FLOAT_MS, RING_REST_MS, RING_DRAIN_MS, CELEBRATION_MS) are read from
 * apps/candle-keeper/logic.ts and SCROLL_MS from skeleton/src/art/candle-layout.ts, else the
 * design values are used.
 *
 * MUSIC BOX scenario (mb-*), driven the same way, on a 12-repetition run:
 *   mb-start        the box at rest, the key at its first notch, an unlit note row
 *   mb-phrase       600 ms into the first phrase: the dancer turning, notes floating up
 *   mb-queue        three more quick presses during that phrase: the key three notches on,
 *                   four notes lit; only one phrase waits behind the one playing (the rest
 *                   only count)
 *   mb-finale       the last repetition played: the Finale, sparkles falling
 *   mb-completion   the completion choices after the Finale ended on its own
 *
 * PUMPKIN CATCH scenario (pc-*), driven the same way, on a 3-pumpkin run at the default Timing
 * window. Where the pumpkin is depends on time, so the scenario first plays one run to its end
 * (any rhythm completes it: after three misses in a row the pumpkin waits on the trapdoor) and
 * clicks "Play again"; the second run starts at that known moment, with the first
 * pumpkin at the left end of the shelf, and every shot below is timed from it:
 *   pc-start        the first pumpkin rolling in from the left, the trapdoor and its glow ahead
 *   pc-in-window    the pumpkin over the trapdoor: the "now!" cue (it glows, the halo, the lit door)
 *   pc-miss-bounce  a signal when the pumpkin has rolled past the trapdoor: its little hop, mid-air;
 *                   the trapdoor one help step wider
 *   pc-catch        a signal when it is back over the trapdoor (one lap later): the open trapdoor,
 *                   the pumpkin dropping into the basket, the ghost waving
 *   pc-wait         three quick misses with the next pumpkin: the trapdoor at its widest and the
 *                   pumpkin waiting on it, glowing, for the signal (the help)
 * Timings (BASE_LAP_MS, BASKET_POS, SLOW_DOWN, DROP_MS) are read from apps/pumpkin-catch/logic.ts,
 * else the design values are used.
 *
 * MAGIC POT scenario (mp-*), driven the same way on a 2-ingredient run (a fixed length, letter
 * labels, the default speed: 2 s on each cubby). As for pc-*, a first run is played to its end and
 * "Play again" is clicked, so the second run starts at a known moment:
 *   mp-think       the first wish in the bubble, the two open cubbies, nothing lit yet
 *   mp-lit         the light on the left cubby (not the wish)
 *   mp-miss        a signal while it is lit: the ingredient wiggles, the wish shines (the help)
 *   mp-hop         a signal while the wish is lit: the wish hops in its arc toward the cauldron
 *   mp-wait        three misses on the next wish: the light waits on it, the other cubby dims
 *   mp-finale      the last ingredient in: the rainbow, the sparkles, the ghost with its hat
 *   mp-completion  the completion choices after the finale ended on its own
 * Timings (THINK_MS, BASE_DWELL_MS, INTO_POT_MS, BREW_MS, FINALE_MS) are read from
 * apps/magic-pot/logic.ts, else the design values are used.
 * GHOST GLIDE scenario (gg-*), driven the same way, on a 4-lantern run. It leans on the game's help:
 * a lantern that passes the ghost turns back and waits over it, so every shot is timed from a
 * known moment (a lantern waiting, or the press that caught one), whenever the clock was paused:
 *   gg-start        the ghost resting on the lawn, the first lantern (A) floating in from the right
 *   gg-wait         no signal: lantern A passed, turned back and waits over the resting ghost, lit
 *   gg-catch        a hold: the ghost rose into lantern A's glow; the puff of stars, the lantern
 *                   flying, small now, to the trail behind the ghost
 *   gg-rising       a hold while lantern B floats in: the ghost rising, B's glow lit over its column
 *   gg-celebration  the last lantern caught and the signal off: the ghost landed and waving, the
 *                   gathered lanterns floating up into the sky
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer as createNetServer } from 'node:net';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

process.env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = '1';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/kiroween-2026/';
const SHOTS_DIR = resolve(ROOT, '.screenshots');
const LOG_DIR = resolve(ROOT, 'docs', 'kiro-log');

const ALL_MODES = ['normal', 'high-contrast', 'reduced-motion', 'day'];
/** The GHOST HOP scenario screens (see the comment at the top). */
const GH_SCREENS = ['gh-start', 'gh-hop', 'gh-wave', 'gh-scroll', 'gh-celebration', 'gh-completion', 'gh-reveal'];
/** The CANDLE KEEPER scenario screens (see the comment at the top). */
const CK_SCREENS = [
  'ck-start',
  'ck-holding',
  'ck-full',
  'ck-float',
  'ck-rest',
  'ck-scroll',
  'ck-celebration',
  'ck-completion',
  'ck-summary',
  'ck-reveal',
];
/** The MUSIC BOX scenario screens (see the comment at the top). */
const MB_SCREENS = ['mb-start', 'mb-phrase', 'mb-queue', 'mb-finale', 'mb-completion'];
/** The PUMPKIN CATCH scenario screens (see the comment at the top). */
const PC_SCREENS = ['pc-start', 'pc-in-window', 'pc-miss-bounce', 'pc-catch', 'pc-wait'];
/** The MAGIC POT scenario screens (see the comment at the top). */
const MP_SCREENS = ['mp-think', 'mp-lit', 'mp-miss', 'mp-hop', 'mp-wait', 'mp-finale', 'mp-completion'];
/** The GHOST GLIDE scenario screens (see the comment at the top). */
const GG_SCREENS = ['gg-start', 'gg-wait', 'gg-catch', 'gg-rising', 'gg-celebration'];
const ALL_SCREENS = [
  'home',
  'highlight',
  'insert',
  'choose',
  'tutorial',
  'playing',
  'completion',
  'summary',
  'panel',
  'debug',
  ...GH_SCREENS,
  ...CK_SCREENS,
  ...MB_SCREENS,
  ...PC_SCREENS,
  ...MP_SCREENS,
  ...GG_SCREENS,
];
const DEFAULT_VIEWPORTS = '1280x720,1280x630,1920x1080,390x844,844x390';
const GAME_SCREENS = ['insert', 'choose', 'tutorial', 'playing', 'completion', 'summary'];

/** Low repetition target so "completion" is reached with a few presses. */
const REPETITION_TARGET = 2;
/**
 * Presses tried before the completion choice must show: enough for a timing game's tries too. After
 * three misses in a row Pumpkin Catch's pumpkin rolls on to the trapdoor and waits there, but it has
 * to roll there in game time, and a slow headless phone canvas (dpr 3) runs game time slower than
 * real time (Phaser clamps a long frame to 200 ms).
 */
const COMPLETION_PRESSES = 12 * (REPETITION_TARGET + 1) + 2;
const SETTLE_MS = 500;
/** The full insert animation (INSERT_TOTAL_MS in skeleton/src/console/transition.ts is 2,600 ms). */
const INSERT_FULL_MS = 2_600;
/** Before this long after the click the insert is surely still running: one tap skips its rest. */
const INSERT_SKIP_BEFORE_MS = 1_800;
/** Animation frames after the click (or the skip) for the game to mount, even at Phaser's clamped frame time. */
const INSERT_DONE_FRAMES = 40;
const AFTER_PRESS_MS = 700;
const COMPLETION_WAIT_MS = 1500;
/** The ways-to-play buttons show once the zoom into the TV ends; the focus ring then settles. */
const CHOOSE_SETTLE_MS = 300;
const PANEL_OPEN_MS = 500;
const MAX_PANEL_STEPS = 20;
const READY_TIMEOUT_MS = 30000;

// GHOST HOP scenario, all in virtual (Playwright clock) time.
const GH_GAME = 'ghost-hop';
/** The gh-* screens shot in one run on the long row, in order. */
const GH_ROW_SCREENS = GH_SCREENS.filter((s) => s !== 'gh-reveal');
/** Each reveal shot: the row length and the position it is shot at. */
const GH_REVEALS = [
  { reveal: 'numbers', target: 100, position: 100 },
  { reveal: 'letters', target: 6, position: 5 },
  { reveal: 'animals', target: 6, position: 5 },
];
const GH_LONG_TARGET = 40;
const GH_SCROLL_POSITION = 20;
/** How far ahead of the page's clock it is paused (pauseAt needs a time in the future). */
const GH_FREEZE_LEAD_MS = 250;
/** The longest lead tried when a slow page has already passed the shorter one. */
const GH_FREEZE_MAX_LEAD_MS = 4000;
const GH_SETTLE_MS = 500;
const GH_HOP_SHOT_MS = 120;
/** gh-hop: the second press comes this long after the first hop landed (its puff is still flying). */
const GH_SECOND_PRESS_AFTER_LANDING_MS = 80;
/** How far into the idle wave the gh-wave shot is taken. */
const GH_WAVE_SHOT_MS = 600;
/** How long each quick press stays on (after the acceptance delay). */
const GH_TAP_MS = 40;
/** Off time between quick presses (after the ignore-repeat window). */
const GH_PRESS_GAP_MS = 100;
/** gh-celebration: this long after the final hop landed. */
const GH_CELEBRATION_SHOT_MS = 400;
const GH_COMPLETION_TRIES = 6;
/** Design values, used when apps/ghost-hop/logic.ts does not export a timing. */
const GH_DESIGN_TIMES = { HOP_MS: 350, SCROLL_MS: 600, IDLE_WAIT_MS: 10_000, CELEBRATION_MS: 3_000 };

// CANDLE KEEPER scenario, all in virtual (Playwright clock) time.
const CK_GAME = 'candle-keeper';
/** The ck-* screens shot in one run on the long path, in order. */
const CK_PATH_SCREENS = CK_SCREENS.filter((s) => s !== 'ck-reveal');
/** ck-reveal shots: the reveal mode, the lantern count and the lantern to shoot at. */
const CK_REVEALS = [
  { reveal: 'numbers', target: 12, position: 10 },
  { reveal: 'letters', target: 6, position: 5 },
  { reveal: 'animals', target: 6, position: 5 },
];
const CK_LONG_TARGET = 30;
const CK_SCROLL_POSITION = 15;
/** ck-rest: the early release comes at this fraction of the hold threshold. */
const CK_REST_FRACTION = 0.6;
/** ck-rest: shot this far into the drain, after the ring has waited RING_REST_MS. */
const CK_REST_DRAIN_SHOT_FRACTION = 0.3;
/** Extra on-time after the hold threshold, so the hold surely fires before the release. */
const CK_HOLD_EXTRA_MS = 40;
/** ck-celebration: this long after the final float ended (the release came during the float). */
const CK_CELEBRATION_SHOT_MS = 600;
const CK_DESIGN_TIMES = { FLOAT_MS: 800, SCROLL_MS: 600, RING_REST_MS: 500, RING_DRAIN_MS: 1_500, CELEBRATION_MS: 3_000 };

// MUSIC BOX scenario, all in virtual (Playwright clock) time.
const MB_GAME = 'music-box';
const MB_TARGET = 12;
const MB_PHRASE_SHOT_MS = 600;
const MB_QUEUE_PRESSES = 3;
/** Long enough for any phrase of any melody (they are at most 3.5 s). */
const MB_PHRASE_MAX_MS = 3_600;
/** The Finale plays a whole melody (at most 8 phrases); the completion shot waits it out. */
const MB_FINALE_SHOT_MS = 2_000;
const MB_FINALE_MAX_MS = 30_000;

// PUMPKIN CATCH scenario, all in virtual (Playwright clock) time.
const PC_GAME = 'pumpkin-catch';
const PC_TARGET = 3;
/** The first run: a signal every this long until the completion choice shows. */
const PC_SYNC_GAP_MS = 900;
const PC_SYNC_MAX_STEPS = 60;
/** pc-start: this long after the second run began. */
const PC_START_SHOT_MS = 1_000;
/** pc-miss-bounce: the signal comes when the pumpkin is this far along the shelf (past the trapdoor). */
const PC_MISS_AT_POS = 0.82;
/** pc-catch: shot this far into the drop (the pumpkin between the open leaves, over the basket). */
const PC_CATCH_SHOT_FRACTION = 0.8;
/** pc-wait: the quick misses with the next pumpkin, then the time for it to reach the trapdoor. */
const PC_WAIT_MISSES = 3;
const PC_DESIGN_TIMES = { BASE_LAP_MS: 4_500, BASKET_POS: 0.62, SLOW_DOWN: 1.25, DROP_MS: 700 };

// MAGIC POT scenario, all in virtual (Playwright clock) time.
const MP_GAME = 'magic-pot';
const MP_TARGET = 2;
const MP_DESIGN_TIMES = { THINK_MS: 1_000, BASE_DWELL_MS: 2_000, INTO_POT_MS: 700, BREW_MS: 1_600, FINALE_MS: 3_200 };
/** mp-miss and mp-hop: shot this long after the press. */
const MP_MISS_SHOT_MS = 120;
const MP_HOP_SHOT_MS = 330;
/** mp-finale: shot this long into the finale (the rainbow grown, the hat on). */
const MP_FINALE_SHOT_MS = 1_600;
// GHOST GLIDE scenario, all in virtual (Playwright clock) time.
const GG_GAME = 'ghost-glide';
const GG_TARGET = 4;
/** gg-start: this long after the clock was paused. */
const GG_START_SHOT_MS = 2_500;
/** Long enough with no signal for any lantern to float past the ghost, turn back and settle over it. */
const GG_SETTLE_WAIT_MS = 12_000;
/** A hold that lifts the resting ghost into the waiting lantern's glow (it catches within about 0.5 s). */
const GG_CATCH_HOLD_MS = 1_000;
/** gg-catch: this long into that hold (the puff and the lantern flying to the trail). */
const GG_CATCH_SHOT_MS = 650;
/** After a hold, time for the ghost to glide down and land (the next lantern then floats in). */
const GG_LAND_MS = 3_500;
/**
 * gg-rising: the hold starts this long after the hold that caught lantern A ended (B floats in once
 * the ghost has landed, about 1.3 s after it), and the shot comes this far into it. The logic then
 * catches B as the ghost glides down through its glow, so two more lanterns are left (C and D).
 */
const GG_RISE_AFTER_CATCH_MS = 4_600;
const GG_RISE_SHOT_MS = 1_100;
const GG_RISE_HOLD_MS = 2_000;
const GG_LEFT_AFTER_RISE = 2;
/** gg-celebration: this long after the last hold ends (the finale is 3,000 ms). */
const GG_CELEBRATION_SHOT_MS = 2_600;

// ---------------------------------------------------------------------------
// arguments and environment

function fail(message) {
  console.error(`screenshots: ${message}`);
  process.exit(2);
}

function list(value, fallback) {
  return (value ?? fallback)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

function pick(name, values, allowed) {
  for (const v of values) if (!allowed.includes(v)) fail(`unknown ${name} "${v}". Allowed: ${allowed.join(', ')}`);
  return values;
}

function parseViewport(text) {
  const m = /^(\d+)x(\d+)(?:@(\d+(?:\.\d+)?))?$/.exec(text);
  if (m === null) fail(`bad viewport "${text}", expected WxH or WxH@dpr`);
  const width = Number(m[1]);
  const height = Number(m[2]);
  const phone = Math.min(width, height) < 600;
  const dpr = m[3] === undefined ? (phone ? 3 : 1) : Number(m[3]);
  return { width, height, dpr, phone, label: `${width}x${height}` };
}

function discoverGames() {
  const appsDir = resolve(ROOT, 'apps');
  const games = [];
  for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
    const file = join(appsDir, entry.name, 'cartridge.json');
    if (!entry.isDirectory() || !existsSync(file)) continue;
    try {
      games.push({ folder: entry.name, manifest: JSON.parse(readFileSync(file, 'utf8')) });
    } catch (error) {
      console.warn(`screenshots: skipping apps/${entry.name}: ${error.message}`);
    }
  }
  return games;
}

const { values: args } = parseArgs({
  options: {
    viewports: { type: 'string' },
    modes: { type: 'string' },
    screens: { type: 'string' },
    games: { type: 'string' },
    out: { type: 'string' },
    'copy-to': { type: 'string' },
    'insert-ms': { type: 'string' },
    lang: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
});

if (args.help) {
  console.log('See the comment at the top of scripts/screenshots.mjs for flags and environment variables.');
  process.exit(0);
}

const chromiumPath = process.env.SK_CHROMIUM_PATH;
const playwrightPath = process.env.SK_PLAYWRIGHT_CORE;
if (!chromiumPath) fail('SK_CHROMIUM_PATH is not set. Point it to a headless Chromium executable (see the top of this file).');
if (!playwrightPath) fail('SK_PLAYWRIGHT_CORE is not set. Point it to a playwright-core package folder (see the top of this file).');
if (!existsSync(chromiumPath)) fail(`SK_CHROMIUM_PATH does not exist: ${chromiumPath}`);
if (!existsSync(playwrightPath)) fail(`SK_PLAYWRIGHT_CORE does not exist: ${playwrightPath}`);

const viewports = list(args.viewports, DEFAULT_VIEWPORTS).map(parseViewport);
const modes = pick('mode', list(args.modes, ALL_MODES.join(',')), ALL_MODES);
const screens = new Set(pick('screen', list(args.screens, ALL_SCREENS.join(',')), ALL_SCREENS));
const allGames = discoverGames();
const gameIds = pick('game', list(args.games, allGames.map((g) => g.folder).join(',')), allGames.map((g) => g.folder));
const games = allGames.filter((g) => gameIds.includes(g.folder));
const ghGame = games.find((g) => g.folder === GH_GAME);
const wantGh = ghGame !== undefined && GH_SCREENS.some((s) => screens.has(s));
if (ghGame === undefined && args.screens !== undefined && GH_SCREENS.some((s) => screens.has(s))) {
  fail(`the gh-* screens need the ${GH_GAME} game; add it to --games`);
}
const mbGame = games.find((g) => g.folder === MB_GAME);
const wantMb = mbGame !== undefined && MB_SCREENS.some((s) => screens.has(s));
if (mbGame === undefined && args.screens !== undefined && MB_SCREENS.some((s) => screens.has(s))) {
  fail(`the mb-* screens need the ${MB_GAME} game; add it to --games`);
}
const pcGame = games.find((g) => g.folder === PC_GAME);
const wantPc = pcGame !== undefined && PC_SCREENS.some((s) => screens.has(s));
if (pcGame === undefined && args.screens !== undefined && PC_SCREENS.some((s) => screens.has(s))) {
  fail(`the pc-* screens need the ${PC_GAME} game; add it to --games`);
}
const mpGame = games.find((g) => g.folder === MP_GAME);
const wantMp = mpGame !== undefined && MP_SCREENS.some((s) => screens.has(s));
if (mpGame === undefined && args.screens !== undefined && MP_SCREENS.some((s) => screens.has(s))) {
  fail(`the mp-* screens need the ${MP_GAME} game; add it to --games`);
}
const ggGame = games.find((g) => g.folder === GG_GAME);
const wantGg = ggGame !== undefined && GG_SCREENS.some((s) => screens.has(s));
if (ggGame === undefined && args.screens !== undefined && GG_SCREENS.some((s) => screens.has(s))) {
  fail(`the gg-* screens need the ${GG_GAME} game; add it to --games`);
}
const ckGame = games.find((g) => g.folder === CK_GAME);
const wantCk = ckGame !== undefined && CK_SCREENS.some((s) => screens.has(s));
if (ckGame === undefined && args.screens !== undefined && CK_SCREENS.some((s) => screens.has(s))) {
  fail(`the ck-* screens need the ${CK_GAME} game; add it to --games`);
}
const insertMs = args['insert-ms'] === undefined ? 180 : Number(args['insert-ms']);
if (!Number.isFinite(insertMs) || insertMs < 0) fail(`bad --insert-ms "${args['insert-ms']}"`);
const lang = pick('lang', [args.lang ?? 'en'], ['en', 'pl'])[0];

const runName = args.out ?? new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
if (!/^[\w.-]+$/.test(runName) || /^\.+$/.test(runName)) fail(`bad --out "${runName}", use letters, digits, ".", "_" or "-"`);
const outDir = join(SHOTS_DIR, runName);

let copyDir = null;
if (args['copy-to'] !== undefined) {
  copyDir = resolve(ROOT, args['copy-to']);
  const rel = relative(LOG_DIR, copyDir);
  if (rel.startsWith('..') || isAbsolute(rel)) fail(`--copy-to must be a folder under docs/kiro-log/, got "${args['copy-to']}"`);
}

// ---------------------------------------------------------------------------
// resources (closed on every exit path)

let browser = null;
let server = null;
let closing = null;

function cleanup() {
  closing ??= (async () => {
    try {
      await browser?.close();
    } catch {
      // already gone
    }
    try {
      await server?.close();
    } catch {
      // already gone
    }
  })();
  return closing;
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.error(`screenshots: ${signal}, closing the browser and the server`);
    void cleanup().finally(() => process.exit(130));
  });
}

async function loadPlaywright(path) {
  const mod = path.endsWith('.mjs')
    ? await import(pathToFileURL(path).href)
    : createRequire(import.meta.url)(statSync(path).isDirectory() ? resolve(path) : path);
  const chromium = mod.chromium ?? mod.default?.chromium;
  if (chromium === undefined) fail(`SK_PLAYWRIGHT_CORE does not export chromium: ${path}`);
  return chromium;
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const probe = createNetServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolvePort(port));
    });
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

/** GHOST HOP timings from its logic module where it exports them, else the design values. */
async function ghostHopTimes(server) {
  let mod = {};
  try {
    mod = await server.ssrLoadModule(`/apps/${GH_GAME}/logic.ts`);
  } catch (error) {
    console.warn(`screenshots: apps/${GH_GAME}/logic.ts did not load (${error.message}), using the design timings`);
  }
  const times = {};
  for (const [key, fallback] of Object.entries(GH_DESIGN_TIMES)) {
    const value = mod[key];
    times[key] = typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
  }
  return times;
}

/** PUMPKIN CATCH timings and the basket's place from its logic module, else the design values. */
async function pumpkinCatchTimes(server) {
  let mod = {};
  try {
    mod = await server.ssrLoadModule(`/apps/${PC_GAME}/logic.ts`);
  } catch (error) {
    console.warn(`screenshots: apps/${PC_GAME}/logic.ts did not load (${error.message}), using the design timings`);
  }
  const times = {};
  for (const [key, fallback] of Object.entries(PC_DESIGN_TIMES)) {
    const value = mod[key];
    times[key] = typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
  }
  return times;
}

/** MAGIC POT timings from its logic, else the design values. */
async function magicPotTimes(server) {
  let mod = {};
  try {
    mod = await server.ssrLoadModule(`/apps/${MP_GAME}/logic.ts`);
  } catch (error) {
    console.warn(`screenshots: apps/${MP_GAME}/logic.ts did not load (${error.message}), using the design timings`);
  }
  const times = {};
  for (const [key, fallback] of Object.entries(MP_DESIGN_TIMES)) {
    const value = mod[key];
    times[key] = typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
  }
  return times;
}

// ---------------------------------------------------------------------------
// run

/** CANDLE KEEPER timings from its logic and the shared path geometry, else the design values. */
async function candleKeeperTimes(server) {
  const mods = [];
  for (const path of [`/apps/${CK_GAME}/logic.ts`, '/skeleton/src/art/candle-layout.ts']) {
    try {
      mods.push(await server.ssrLoadModule(path));
    } catch (error) {
      console.warn(`screenshots: ${path} did not load (${error.message}), using the design timings`);
    }
  }
  const times = {};
  for (const [key, fallback] of Object.entries(CK_DESIGN_TIMES)) {
    const value = mods.map((m) => m[key]).find((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
    times[key] = value ?? fallback;
  }
  return times;
}

async function main() {
  const chromium = await loadPlaywright(playwrightPath);
  const { createServer } = await import('vite');
  const port = await freePort();
  server = await createServer({
    root: ROOT,
    configFile: resolve(ROOT, 'vite.config.ts'),
    logLevel: 'warn',
    clearScreen: false,
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null },
  });
  await server.listen();
  const origin = `http://127.0.0.1:${port}`;

  // The real codec and strings, so links and button labels match the app.
  const codec = await server.ssrLoadModule('/skeleton/src/settings/console-settings.ts');
  const i18n = await server.ssrLoadModule('/skeleton/src/i18n/i18n.ts');
  const store = await server.ssrLoadModule('/skeleton/src/settings/settings-store.ts');
  const label = (key, values) => i18n.t(key, lang, values);
  const settingsFor = (mode, overrides = {}) =>
    codec.clampConsoleSettings({
      ...codec.DEFAULT_CONSOLE_SETTINGS,
      language: lang,
      // The harness sets each run's length itself (reps=N in the link), never the games' automatic length.
      repetitionsAuto: false,
      repetitionTarget: REPETITION_TARGET,
      // A fixed length, so the repetition target above (or a scenario's) is the one the game gets.
      repetitionsAuto: false,
      highContrast: mode === 'high-contrast',
      reducedMotion: mode === 'reduced-motion',
      theme: mode === 'day' ? 'day' : 'night',
      // A scenario that sets a length sets it as the therapist would (it goes in the link);
      // otherwise each game picks its own default length (the alphabet for the letter games).
      repetitionsAuto: !('repetitionTarget' in overrides),
      ...overrides,
    });
  /** The console page with the settings in its link, exactly as a therapist would share it. */
  const consoleLink = (settings) => `${origin}${BASE}?${codec.encodeConsoleSettings(settings)}`;
  const ghTimes = wantGh ? await ghostHopTimes(server) : GH_DESIGN_TIMES;
  const ckTimes = wantCk ? await candleKeeperTimes(server) : CK_DESIGN_TIMES;
  const pcTimes = wantPc ? await pumpkinCatchTimes(server) : PC_DESIGN_TIMES;
  const mpTimes = wantMp ? await magicPotTimes(server) : MP_DESIGN_TIMES;

  browser = await chromium.launch({ executablePath: chromiumPath, headless: true });
  mkdirSync(outDir, { recursive: true });

  const files = [];
  const problems = [];

  const watch = (page, shotName) => {
    page.on('console', (msg) => {
      if (msg.type() === 'error') problems.push({ shot: shotName, type: 'console', text: msg.text(), url: msg.location()?.url });
    });
    page.on('pageerror', (error) => problems.push({ shot: shotName, type: 'pageerror', text: String(error?.stack ?? error) }));
    page.on('requestfailed', (req) =>
      problems.push({ shot: shotName, type: 'requestfailed', text: req.failure()?.errorText ?? 'failed', url: req.url() }),
    );
    page.on('response', (res) => {
      if (res.status() >= 400) problems.push({ shot: shotName, type: 'http', text: String(res.status()), url: res.url() });
    });
  };

  // Warm-up: Vite transforms and pre-bundles once, so timed screens below are not slowed by it.
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    watch(page, 'warm-up');
    await page.goto(`${origin}${BASE}`, { waitUntil: 'networkidle' });
    for (const game of games) {
      for (const file of ['logic.ts', 'scene.ts']) {
        await page.evaluate((url) => import(url).then(() => undefined), `${BASE}apps/${game.folder}/${file}`).catch((error) =>
          problems.push({ shot: 'warm-up', type: 'harness', text: `${game.folder}/${file}: ${error.message}` }),
        );
      }
    }
    await context.close();
  }

  const wantHome = ['home', 'highlight', 'panel'].some((s) => screens.has(s));
  const wantGames = GAME_SCREENS.some((s) => screens.has(s));

  for (const vp of viewports) {
    for (const mode of modes) {
      const settings = settingsFor(mode);
      const link = consoleLink(settings);
      const holdMs = settings.holdThresholdMs + 150; // long enough to count as a hold, also a press
      const contextOptions = {
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.dpr,
        isMobile: vp.phone,
        hasTouch: vp.phone,
        reducedMotion: mode === 'reduced-motion' ? 'reduce' : 'no-preference',
        locale: 'en-US',
      };
      const context = await browser.newContext(contextOptions);
      const tag = (screen, game) => `${screen}${game ? `-${game}` : ''}-${vp.label}-${mode}${lang === 'en' ? '' : `-${lang}`}`;
      const shot = async (page, name) => {
        const file = join(outDir, `${name}.png`);
        await page.screenshot({ path: file });
        files.push(file);
      };
      const button = (page, name) => page.getByRole('button', { name, exact: true });

      /**
       * Opens the console and waits until the options key exists (the scene has drawn). With
       * `clock`, the Playwright clock is installed before load (it then runs in real time).
       */
      const openConsole = async (name, { ctx = context, url = link, clock = false } = {}) => {
        const page = await ctx.newPage();
        watch(page, name);
        if (clock) await page.clock.install();
        await page.goto(url, { waitUntil: 'load' });
        await page.locator('canvas').first().waitFor({ timeout: READY_TIMEOUT_MS });
        await button(page, label('a11y.options')).waitFor({ state: 'attached', timeout: READY_TIMEOUT_MS });
        return page;
      };

      /** Nothing focused, so no button eats the Space key. */
      const blurActive = (page) =>
        page.evaluate(() => {
          const active = document.activeElement;
          if (active instanceof HTMLElement) active.blur();
        });

      /** One signal: a key held for the hold threshold, with nothing focused so no button eats it. */
      const press = async (page) => {
        await blurActive(page);
        await page.keyboard.down('Space');
        await wait(holdMs);
        await page.keyboard.up('Space');
      };

      /** Clicks the game on the TV's games menu (as a first-time visitor would); returns the click time. */
      const clickCartridge = async (page, game) => {
        const gameLabel = label('a11y.game', { title: game.manifest.title[lang] ?? game.manifest.title.en });
        await button(page, gameLabel).click();
        const clickedAt = Date.now();
        // Count animation frames from the click (awaited in waitInserted).
        await page.evaluate((frames) => {
          window.__skInsertFrames = new Promise((done) => {
            let left = frames;
            const tick = () => (--left <= 0 ? done(undefined) : requestAnimationFrame(tick));
            requestAnimationFrame(tick);
          });
        }, INSERT_DONE_FRAMES);
        return clickedAt;
      };

      /**
       * Waits until the insert has ended and the game is mounted. Any signal skips the insert (by
       * design, and the press only skips it), so while it surely still runs one short tap ends it;
       * a later call waits the whole animation out. The insert runs on Phaser's frame time, which
       * advances at most ~17 ms per frame for the first frames after start, so also wait for enough
       * frames since the click (a dpr-3 phone canvas draws at ~8 fps).
       */
      const waitInserted = async (page, clickedAt) => {
        if (Date.now() - clickedAt < INSERT_SKIP_BEFORE_MS) {
          await blurActive(page);
          await page.keyboard.down('Space');
          await wait(60);
          await page.keyboard.up('Space');
        } else {
          await wait(clickedAt + INSERT_FULL_MS + SETTLE_MS - Date.now());
        }
        await page.evaluate(() => window.__skInsertFrames);
        await wait(SETTLE_MS);
      };

      /**
       * Waits for "How do you want to play?" (its buttons show once the zoom into the TV ends).
       * While the insert still runs (a slow dpr-3 phone canvas plays it in frame time) a short
       * Space skips it, as any signal does; with nothing focused it chooses nothing on the screen.
       */
      const waitChoose = async (page) => {
        const tap = button(page, label('a11y.choose.press'));
        const end = Date.now() + 2 * READY_TIMEOUT_MS;
        while (!(await tap.isVisible())) {
          if (Date.now() > end) throw new Error('no "How do you want to play?" buttons');
          if ((await tap.count()) === 0) {
            await blurActive(page);
            await page.keyboard.down('Space');
            await wait(60);
            await page.keyboard.up('Space');
          }
          await wait(500);
        }
        return tap;
      };

      /** "How do you want to play?": clicks Tap once it shows; the game starts with that click. */
      const chooseTap = async (page) => {
        const tap = await waitChoose(page);
        await tap.click();
      };

      /** Every game's tutorial counts as seen in this context (the scenario shots show the game). */
      const seenAll = (ctx) =>
        ctx.addInitScript(
          ({ key, ids }) => {
            try {
              window.localStorage.setItem(key, ids.join(','));
            } catch {
              // No storage: the first-time banner shows, as on a first visit.
            }
          },
          { key: store.TUTORIALS_STORAGE_KEY, ids: allGames.map((g) => g.manifest.id) },
        );

      /** Runs one shot sequence; on failure closes its page and retries once (slow headless phones). */
      const attempt = async (name, run) => {
        for (let tries = 1; ; tries++) {
          try {
            await run();
            return;
          } catch (error) {
            // A page left open keeps rendering and slows every later shot in this context.
            await Promise.all(context.pages().map((p) => p.close().catch(() => undefined)));
            const text = String(error?.message ?? error).split('\n')[0];
            if (tries < 2) {
              console.error(`screenshots: ${name}: ${text} (retrying once)`);
              continue;
            }
            problems.push({ shot: name, type: 'harness', text });
            console.error(`screenshots: ${name}: ${text}`);
            return;
          }
        }
      };

      if (wantHome) {
        await attempt(tag('home'), async () => {
          const page = await openConsole(tag('home'));
          const readyAt = Date.now();
          await wait(SETTLE_MS);
          if (screens.has('home')) await shot(page, tag('home'));
          if (screens.has('highlight')) {
            // The scanning highlight moves only with one-switch scanning on (scanning=1 in the link).
            const scanPage = await openConsole(`${tag('highlight')}-scan`, { url: consoleLink({ ...settings, scanning: true }) });
            const scanReadyAt = Date.now();
            await wait(scanReadyAt + settings.scanIntervalMs + 400 - Date.now()); // one scan step
            await shot(scanPage, tag('highlight'));
            await scanPage.close();
          }
          void readyAt;
          if (screens.has('panel')) {
            await button(page, label('a11y.options')).click();
            await page.locator('[role="dialog"]').first().waitFor({ state: 'visible', timeout: READY_TIMEOUT_MS });
            await wait(PANEL_OPEN_MS);
            await shot(page, tag('panel'));
            for (let step = 2; step <= MAX_PANEL_STEPS; step++) {
              const moved = await page.evaluate(() => {
                const dialog = document.querySelector('[role="dialog"]');
                const nodes = dialog === null ? [] : [dialog, ...dialog.querySelectorAll('*')];
                const scroller =
                  nodes.find((el) => {
                    const overflow = getComputedStyle(el).overflowY;
                    return (overflow === 'auto' || overflow === 'scroll') && el.scrollHeight > el.clientHeight + 1;
                  }) ?? document.scrollingElement;
                if (scroller === null) return false;
                const before = scroller.scrollTop;
                scroller.scrollTop = before + Math.round(scroller.clientHeight * 0.9);
                return scroller.scrollTop > before;
              });
              if (!moved) break;
              await wait(150);
              await shot(page, `${tag('panel')}-${step}`);
            }
          }
          await page.close();
        });
      }

      if (wantGames) {
        for (const game of games) {
          const name = tag('game', game.folder);
          await attempt(name, async () => {
            const page = await openConsole(name);
            await wait(SETTLE_MS);
            const clickedAt = await clickCartridge(page, game);
            if (screens.has('insert')) {
              await wait(clickedAt + insertMs - Date.now());
              await shot(page, tag('insert', game.folder));
            }
            if (!['choose', 'tutorial', 'playing', 'completion', 'summary'].some((s) => screens.has(s))) return void (await page.close());

            await waitInserted(page, clickedAt);
            await waitChoose(page);
            await wait(CHOOSE_SETTLE_MS);
            if (screens.has('choose')) await shot(page, tag('choose', game.folder));
            await chooseTap(page);
            await wait(AFTER_PRESS_MS);
            if (screens.has('tutorial')) await shot(page, tag('tutorial', game.folder));
            if (!['playing', 'completion', 'summary'].some((s) => screens.has(s))) return void (await page.close());
            await press(page);
            await wait(AFTER_PRESS_MS);
            if (screens.has('playing')) await shot(page, tag('playing', game.folder));
            if (!['completion', 'summary'].some((s) => screens.has(s))) return void (await page.close());

            const playAgain = button(page, label('a11y.playAgain'));
            let complete = (await playAgain.count()) > 0;
            // A timing game (Pumpkin Catch) may miss: after three misses its pumpkin waits on the trapdoor.
            for (let i = 0; !complete && i < COMPLETION_PRESSES; i++) {
              await press(page);
              complete = await playAgain.waitFor({ state: 'attached', timeout: COMPLETION_WAIT_MS }).then(
                () => true,
                () => false,
              );
            }
            if (!complete) throw new Error(`no completion choice after ${COMPLETION_PRESSES} more presses`);
            await wait(AFTER_PRESS_MS);
            if (screens.has('completion')) await shot(page, tag('completion', game.folder));

            if (screens.has('summary')) {
              await button(page, label('a11y.end')).first().click();
              await button(page, label('a11y.backToGames')).waitFor({ state: 'attached', timeout: READY_TIMEOUT_MS });
              await wait(AFTER_PRESS_MS);
              await shot(page, tag('summary', game.folder));
            }
            await page.close();
          });
        }
      }

      if (wantGh || wantCk || wantMb || wantPc || wantMp || wantGg) {
        const t = ghTimes;
        /**
         * Pauses the page clock a little ahead of its current time (pauseAt needs a time in the
         * future). A slow page (a dpr-3 phone canvas) can take longer than the lead between the
         * read and the pause, so the lead doubles and the pause is tried again.
         */
        const pauseSoon = async (page) => {
          for (let lead = GH_FREEZE_LEAD_MS; ; lead *= 2) {
            try {
              await page.clock.pauseAt((await page.evaluate(() => Date.now())) + lead);
              return;
            } catch (error) {
              if (lead >= GH_FREEZE_MAX_LEAD_MS || !/past/i.test(String(error?.message ?? error))) throw error;
            }
          }
        };
        /**
         * One GHOST HOP run in a fresh context (the Playwright clock belongs to a context, and a
         * paused clock must not reach other pages): load with the clock installed, insert the
         * cartridge in real time, pause the clock, then run `body` in virtual time.
         */
        const clockRun = (name, game, overrides, body) =>
          attempt(name, async () => {
            const runSettings = settingsFor(mode, overrides);
            const ctx = await browser.newContext(contextOptions);
            await seenAll(ctx);
            try {
              const page = await openConsole(name, { ctx, url: consoleLink(runSettings), clock: true });
              await wait(SETTLE_MS);
              await waitInserted(page, await clickCartridge(page, game));
              await chooseTap(page);
              await pauseSoon(page);
              await body(page, runSettings);
            } finally {
              await ctx.close();
            }
          });
        const ghRun = (name, overrides, body) => clockRun(name, ghGame, overrides, body);
        const keyDown = async (page) => {
          await blurActive(page);
          await page.keyboard.down('Space');
        };
        /** One quick press in virtual time, then off long enough for the next one to count. */
        const step = async (page, s) => {
          await keyDown(page);
          await page.clock.runFor(s.acceptanceDelayMs + GH_TAP_MS);
          await page.keyboard.up('Space');
          await page.clock.runFor(s.ignoreRepeatMs + GH_PRESS_GAP_MS);
        };
        const lastRowScreen = Math.max(...GH_ROW_SCREENS.map((s, i) => (screens.has(s) ? i : -1)));

        if (wantGh && lastRowScreen >= 0) {
          await ghRun(tag('gh-row', GH_GAME), { repetitionTarget: GH_LONG_TARGET }, async (page, s) => {
            /** Shoots `screen` if asked; true when no later row screen is asked for. */
            const stop = async (screen) => {
              if (screens.has(screen)) await shot(page, tag(screen, GH_GAME));
              return GH_ROW_SCREENS.indexOf(screen) >= lastRowScreen;
            };
            await page.clock.runFor(GH_SETTLE_MS);
            if (await stop('gh-start')) return;

            // The first press; the second comes once that hop has landed, while its star puff
            // is still flying, and is held during the shot. Time below counts from its acceptance.
            await keyDown(page);
            await page.clock.runFor(s.acceptanceDelayMs + GH_TAP_MS);
            await page.keyboard.up('Space');
            await page.clock.runFor(
              Math.max(t.HOP_MS + GH_SECOND_PRESS_AFTER_LANDING_MS - GH_TAP_MS, s.ignoreRepeatMs + GH_PRESS_GAP_MS),
            );
            await keyDown(page);
            await page.clock.runFor(s.acceptanceDelayMs + GH_HOP_SHOT_MS);
            const hopShot = await stop('gh-hop');
            await page.keyboard.up('Space');
            if (hopShot) return;

            // No press for the idle wait: the wave starts, the shot is taken inside it.
            await page.clock.runFor(t.IDLE_WAIT_MS + GH_WAVE_SHOT_MS - GH_HOP_SHOT_MS);
            if (await stop('gh-wave')) return;

            for (let position = 3; position <= GH_SCROLL_POSITION; position++) await step(page, s);
            await page.clock.runFor(t.HOP_MS + t.SCROLL_MS + GH_SETTLE_MS);
            if (await stop('gh-scroll')) return;

            for (let position = GH_SCROLL_POSITION + 1; position < GH_LONG_TARGET; position++) await step(page, s);
            // The final press, then shot once its hop has landed, inside CELEBRATION_MS.
            await keyDown(page);
            await page.clock.runFor(s.acceptanceDelayMs + GH_TAP_MS);
            await page.keyboard.up('Space');
            const celebrationAt = t.HOP_MS + GH_CELEBRATION_SHOT_MS;
            await page.clock.runFor(celebrationAt - GH_TAP_MS);
            if (await stop('gh-celebration')) return;

            // No press: the celebration ends on its own and the completion choices open.
            await page.clock.runFor(Math.max(0, t.CELEBRATION_MS - celebrationAt));
            const playAgain = button(page, label('a11y.playAgain'));
            for (let tries = 0; (await playAgain.count()) === 0; tries++) {
              if (tries >= GH_COMPLETION_TRIES) {
                throw new Error(`no completion choice ${t.CELEBRATION_MS + tries * GH_SETTLE_MS} ms after the final press`);
              }
              await page.clock.runFor(GH_SETTLE_MS);
            }
            await page.clock.runFor(GH_SETTLE_MS);
            await stop('gh-completion');
          });
        }

        if (wantGh && screens.has('gh-reveal')) {
          for (const { reveal, target, position: shotAt } of GH_REVEALS) {
            const name = tag(`gh-reveal-${reveal}`, GH_GAME);
            await ghRun(name, { repetitionTarget: target, stepReveal: reveal }, async (page, s) => {
              await page.clock.runFor(GH_SETTLE_MS);
              for (let position = 1; position <= shotAt; position++) await step(page, s);
              await page.clock.runFor(t.HOP_MS + t.SCROLL_MS + GH_SETTLE_MS);
              await shot(page, name);
            });
          }
        }

        if (wantCk) {
          const c = ckTimes;
          /** One full hold in virtual time: on past the hold threshold, off, then wait out the float. */
          const holdStep = async (page, s) => {
            await keyDown(page);
            await page.clock.runFor(s.acceptanceDelayMs + s.holdThresholdMs + CK_HOLD_EXTRA_MS);
            await page.keyboard.up('Space');
            await page.clock.runFor(Math.max(c.FLOAT_MS, s.ignoreRepeatMs) + GH_PRESS_GAP_MS);
          };
          const lastPathScreen = Math.max(...CK_PATH_SCREENS.map((s, i) => (screens.has(s) ? i : -1)));

          if (lastPathScreen >= 0) {
            await clockRun(tag('ck-path', CK_GAME), ckGame, { repetitionTarget: CK_LONG_TARGET }, async (page, s) => {
              /** Shoots `screen` if asked; true when no later path screen is asked for. */
              const stop = async (screen) => {
                if (screens.has(screen)) await shot(page, tag(screen, CK_GAME));
                return CK_PATH_SCREENS.indexOf(screen) >= lastPathScreen;
              };
              await page.clock.runFor(GH_SETTLE_MS);
              if (await stop('ck-start')) return;

              // The first hold, shot half way, at the threshold and in the middle of the float.
              await keyDown(page);
              await page.clock.runFor(s.acceptanceDelayMs + Math.round(s.holdThresholdMs / 2));
              if (await stop('ck-holding')) return void (await page.keyboard.up('Space'));
              await page.clock.runFor(s.holdThresholdMs - Math.round(s.holdThresholdMs / 2));
              if (await stop('ck-full')) return void (await page.keyboard.up('Space'));
              await page.clock.runFor(Math.round(c.FLOAT_MS / 2));
              const floatShot = await stop('ck-float');
              await page.keyboard.up('Space');
              if (floatShot) return;
              await page.clock.runFor(Math.max(c.FLOAT_MS, s.ignoreRepeatMs) + GH_PRESS_GAP_MS);

              // An early release: a Rest; the ring waits, then drains.
              await keyDown(page);
              await page.clock.runFor(s.acceptanceDelayMs + Math.round(s.holdThresholdMs * CK_REST_FRACTION));
              await page.keyboard.up('Space');
              await page.clock.runFor(c.RING_REST_MS + Math.round(c.RING_DRAIN_MS * CK_REST_DRAIN_SHOT_FRACTION));
              if (await stop('ck-rest')) return;
              await page.clock.runFor(c.RING_DRAIN_MS + s.ignoreRepeatMs);

              for (let lit = 2; lit <= CK_SCROLL_POSITION; lit++) await holdStep(page, s);
              await page.clock.runFor(c.SCROLL_MS + GH_SETTLE_MS);
              if (await stop('ck-scroll')) return;

              for (let lit = CK_SCROLL_POSITION + 1; lit < CK_LONG_TARGET; lit++) await holdStep(page, s);
              // The final hold, released during its float; the Finale starts when the float ends.
              await keyDown(page);
              await page.clock.runFor(s.acceptanceDelayMs + s.holdThresholdMs + CK_HOLD_EXTRA_MS);
              await page.keyboard.up('Space');
              await page.clock.runFor(c.FLOAT_MS + CK_CELEBRATION_SHOT_MS);
              if (await stop('ck-celebration')) return;

              // No press: the celebration ends on its own and the completion choices open.
              await page.clock.runFor(Math.max(0, c.CELEBRATION_MS - CK_CELEBRATION_SHOT_MS));
              const playAgain = button(page, label('a11y.playAgain'));
              for (let tries = 0; (await playAgain.count()) === 0; tries++) {
                if (tries >= GH_COMPLETION_TRIES) {
                  throw new Error(`no completion choice ${c.CELEBRATION_MS + tries * GH_SETTLE_MS} ms after the final float`);
                }
                await page.clock.runFor(GH_SETTLE_MS);
              }
              await page.clock.runFor(GH_SETTLE_MS);
              if (await stop('ck-completion')) return;

              await button(page, label('a11y.end')).first().dispatchEvent('click');
              await page.clock.runFor(GH_SETTLE_MS);
              await button(page, label('a11y.backToGames')).waitFor({ state: 'attached', timeout: READY_TIMEOUT_MS });
              await page.clock.runFor(GH_SETTLE_MS);
              await stop('ck-summary');
            });
          }

          if (screens.has('ck-reveal')) {
            for (const { reveal, target, position: shotAt } of CK_REVEALS) {
              const name = tag(`ck-reveal-${reveal}`, CK_GAME);
              await clockRun(name, ckGame, { repetitionTarget: target, stepReveal: reveal }, async (page, s) => {
                await page.clock.runFor(GH_SETTLE_MS);
                for (let lit = 1; lit <= shotAt; lit++) await holdStep(page, s);
                await page.clock.runFor(c.SCROLL_MS + GH_SETTLE_MS);
                await shot(page, name);
              });
            }
          }
        }

        if (wantMb) {
          const lastMbScreen = Math.max(...MB_SCREENS.map((s, i) => (screens.has(s) ? i : -1)));
          await clockRun(tag('mb-run', MB_GAME), mbGame, { repetitionTarget: MB_TARGET }, async (page, s) => {
            /** Shoots `screen` if asked; true when no later music-box screen is asked for. */
            const stop = async (screen) => {
              if (screens.has(screen)) await shot(page, tag(screen, MB_GAME));
              return MB_SCREENS.indexOf(screen) >= lastMbScreen;
            };
            await page.clock.runFor(GH_SETTLE_MS);
            if (await stop('mb-start')) return;
            await step(page, s);
            await page.clock.runFor(Math.max(0, MB_PHRASE_SHOT_MS - s.ignoreRepeatMs - GH_PRESS_GAP_MS));
            if (await stop('mb-phrase')) return;
            for (let i = 0; i < MB_QUEUE_PRESSES; i++) await step(page, s);
            await page.clock.runFor(GH_SETTLE_MS);
            if (await stop('mb-queue')) return;
            // The rest of the repetitions, each after the box has gone quiet (the playing phrase and
            // the one queued behind it: further quick presses only count).
            await page.clock.runFor(2 * MB_PHRASE_MAX_MS);
            for (let i = MB_QUEUE_PRESSES + 1; i < MB_TARGET; i++) {
              await step(page, s);
              await page.clock.runFor(MB_PHRASE_MAX_MS);
            }
            await page.clock.runFor(MB_FINALE_SHOT_MS);
            if (await stop('mb-finale')) return;
            const playAgain = button(page, label('a11y.playAgain'));
            for (let waited = 0; (await playAgain.count()) === 0; waited += GH_SETTLE_MS) {
              if (waited >= MB_FINALE_MAX_MS) throw new Error(`no completion choice ${waited} ms into the Finale`);
              await page.clock.runFor(GH_SETTLE_MS);
            }
            await page.clock.runFor(GH_SETTLE_MS);
            await stop('mb-completion');
          });
        }

        if (wantPc) {
          const p = pcTimes;
          const lastPcScreen = Math.max(...PC_SCREENS.map((s, i) => (screens.has(s) ? i : -1)));
          await clockRun(tag('pc-run', PC_GAME), pcGame, { repetitionTarget: PC_TARGET }, async (page, s) => {
            /** Shoots `screen` if asked; true when no later pumpkin-catch screen is asked for. */
            const stop = async (screen) => {
              if (screens.has(screen)) await shot(page, tag(screen, PC_GAME));
              return PC_SCREENS.indexOf(screen) >= lastPcScreen;
            };
            // 1. The first run to its end, then a click on "Play again": the second run starts with that click.
            const playAgain = button(page, label('a11y.playAgain'));
            for (let i = 0; (await playAgain.count()) === 0; i++) {
              if (i >= PC_SYNC_MAX_STEPS) throw new Error(`no completion choice after ${i} signals`);
              await step(page, s);
              await page.clock.runFor(PC_SYNC_GAP_MS);
            }
            /** Virtual ms since the second run began. */
            let t = 0;
            const runTo = async (ms) => {
              if (ms > t) await page.clock.runFor(ms - t);
              t = Math.max(t, ms);
            };
            /** One quick signal whose press is accepted at `at` (the acceptance delay before it). */
            const pressAt = async (at) => {
              await runTo(at - s.acceptanceDelayMs);
              await keyDown(page);
              await page.clock.runFor(s.acceptanceDelayMs + GH_TAP_MS);
              await page.keyboard.up('Space');
              await page.clock.runFor(s.ignoreRepeatMs + GH_PRESS_GAP_MS);
              t += s.acceptanceDelayMs + GH_TAP_MS + s.ignoreRepeatMs + GH_PRESS_GAP_MS;
            };
            // The clock is paused, so the click is sent straight to the button (no wait for animation frames).
            await playAgain.dispatchEvent('click');
            t = 0; // the click on "Play again" starts the second run
            await page.clock.runFor(s.ignoreRepeatMs + GH_PRESS_GAP_MS);
            t = s.ignoreRepeatMs + GH_PRESS_GAP_MS;

            const lap = p.BASE_LAP_MS;
            const doorAt = p.BASKET_POS * lap;
            await runTo(PC_START_SHOT_MS);
            if (await stop('pc-start')) return;
            await runTo(doorAt);
            if (await stop('pc-in-window')) return;
            const missAt = PC_MISS_AT_POS * lap;
            await pressAt(missAt);
            if (await stop('pc-miss-bounce')) return;
            // Off the right end the pumpkin comes round one step slower; catch it over the trapdoor.
            const catchAt = lap + p.BASKET_POS * lap * p.SLOW_DOWN;
            await pressAt(catchAt);
            await runTo(catchAt + PC_CATCH_SHOT_FRACTION * p.DROP_MS);
            if (await stop('pc-catch')) return;
            // The next pumpkin: quick misses near the left end, then it rolls on to the trapdoor and waits.
            for (let i = 0; i < PC_WAIT_MISSES; i++) await pressAt(t);
            await runTo(catchAt + doorAt + p.DROP_MS);
            await stop('pc-wait');
          });
        }

        if (wantGg) {
          const lastGgScreen = Math.max(...GG_SCREENS.map((s, i) => (screens.has(s) ? i : -1)));
          await clockRun(tag('gg-run', GG_GAME), ggGame, { repetitionsAuto: false, repetitionTarget: GG_TARGET }, async (page, s) => {
            /** Shoots `screen` if asked; true when no later ghost-glide screen is asked for. */
            const stop = async (screen) => {
              if (screens.has(screen)) await shot(page, tag(screen, GG_GAME));
              return GG_SCREENS.indexOf(screen) >= lastGgScreen;
            };
            /** Holds the signal `ms` past its acceptance, shooting `screen` `shotAt` ms into it; true to stop. */
            const hold = async (ms, screen, shotAt) => {
              await keyDown(page);
              await page.clock.runFor(s.acceptanceDelayMs + (screen === null ? ms : shotAt));
              const done = screen === null ? false : await stop(screen);
              if (!done && screen !== null) await page.clock.runFor(ms - shotAt);
              await page.keyboard.up('Space');
              return done;
            };
            await page.clock.runFor(GG_START_SHOT_MS);
            if (await stop('gg-start')) return;
            // No signal: lantern A floats past, turns back and waits over the resting ghost.
            await page.clock.runFor(GG_SETTLE_WAIT_MS - GG_START_SHOT_MS);
            if (await stop('gg-wait')) return;
            if (await hold(GG_CATCH_HOLD_MS, 'gg-catch', GG_CATCH_SHOT_MS)) return;
            // Lantern B floats in once the ghost has landed; a hold lifts the ghost towards it.
            await page.clock.runFor(GG_RISE_AFTER_CATCH_MS + s.ignoreRepeatMs);
            if (await hold(GG_RISE_HOLD_MS, 'gg-rising', GG_RISE_SHOT_MS)) return;
            // The rest of the run: each lantern caught once it waits over the resting ghost.
            for (let i = 0; i < GG_LEFT_AFTER_RISE; i++) {
              await page.clock.runFor(GG_LAND_MS + GG_SETTLE_WAIT_MS + s.ignoreRepeatMs);
              await hold(GG_CATCH_HOLD_MS, null, 0);
            }
            await page.clock.runFor(GG_CELEBRATION_SHOT_MS);
            await stop('gg-celebration');
          });
        }
      }

      if (wantMp) {
        const p = mpTimes;
        const lastMpScreen = Math.max(...MP_SCREENS.map((s, i) => (screens.has(s) ? i : -1)));
        const pauseAhead = async (page) => {
          for (let lead = GH_FREEZE_LEAD_MS; ; lead *= 2) {
            try {
              await page.clock.pauseAt((await page.evaluate(() => Date.now())) + lead);
              return;
            } catch (error) {
              if (lead >= GH_FREEZE_MAX_LEAD_MS || !/past/i.test(String(error?.message ?? error))) throw error;
            }
          }
        };
        const name = tag('mp-run', MP_GAME);
        await attempt(name, async () => {
          const runSettings = settingsFor(mode, { repetitionTarget: MP_TARGET, repetitionsAuto: false, stepReveal: 'letters' });
          const ctx = await browser.newContext(contextOptions);
          await seenAll(ctx);
          try {
            const page = await openConsole(name, { ctx, url: consoleLink(runSettings), clock: true });
            await wait(SETTLE_MS);
            await waitInserted(page, await clickCartridge(page, mpGame));
            await chooseTap(page);
            await pauseAhead(page);
            const s = runSettings;
            const stop = async (screen) => {
              if (screens.has(screen)) await shot(page, tag(screen, MP_GAME));
              return MP_SCREENS.indexOf(screen) >= lastMpScreen;
            };
            const tapDown = async () => {
              await blurActive(page);
              await page.keyboard.down('Space');
            };
            // 1. The first run to its end (any rhythm completes it), then a click on "Play again".
            const playAgain = button(page, label('a11y.playAgain'));
            for (let i = 0; (await playAgain.count()) === 0; i++) {
              if (i >= 120) throw new Error(`no completion choice after ${i} signals`);
              await tapDown();
              await page.clock.runFor(s.acceptanceDelayMs + GH_TAP_MS);
              await page.keyboard.up('Space');
              await page.clock.runFor(s.ignoreRepeatMs + 900);
            }
            let t = 0;
            const runTo = async (ms) => {
              if (ms > t) await page.clock.runFor(ms - t);
              t = Math.max(t, ms);
            };
            /** A quick signal that starts at `at` (the judged moment); its press is accepted after the delay. */
            const signalAt = async (at) => {
              await runTo(at);
              await tapDown();
              await page.clock.runFor(s.acceptanceDelayMs + GH_TAP_MS);
              await page.keyboard.up('Space');
              t += s.acceptanceDelayMs + GH_TAP_MS;
            };
            await playAgain.dispatchEvent('click');
            t = 0; // the click on "Play again" starts the second run
            const dwell = p.BASE_DWELL_MS;
            // The first wish: slot 0 lit from THINK_MS, the wish (slot 1) one dwell later.
            await runTo(p.THINK_MS / 2);
            if (await stop('mp-think')) return;
            await runTo(p.THINK_MS + dwell * 0.3);
            if (await stop('mp-lit')) return;
            await signalAt(p.THINK_MS + dwell * 0.4);
            await runTo(t + MP_MISS_SHOT_MS);
            if (await stop('mp-miss')) return;
            const pickAt = p.THINK_MS + dwell * 1.4;
            await signalAt(pickAt);
            await runTo(pickAt + s.acceptanceDelayMs + MP_HOP_SHOT_MS);
            if (await stop('mp-hop')) return;
            // The next wish (slot 0 of two): three misses while slot 1 is lit, then the light waits.
            const round2 = pickAt + s.acceptanceDelayMs + p.BREW_MS;
            const other = round2 + p.THINK_MS + dwell;
            const gap = (dwell * 0.8) / 3;
            for (let i = 0; i < 3; i++) {
              await signalAt(other + 80 + i * Math.max(gap, s.ignoreRepeatMs + GH_PRESS_GAP_MS));
              await page.clock.runFor(s.ignoreRepeatMs + GH_PRESS_GAP_MS);
              t += s.ignoreRepeatMs + GH_PRESS_GAP_MS;
            }
            await runTo(t + 400);
            if (await stop('mp-wait')) return;
            await signalAt(t + 200);
            await runTo(t + s.acceptanceDelayMs + p.BREW_MS + MP_FINALE_SHOT_MS);
            if (await stop('mp-finale')) return;
            for (let waited = 0; (await playAgain.count()) === 0; waited += GH_SETTLE_MS) {
              if (waited >= p.FINALE_MS * 3) throw new Error(`no completion choice ${waited} ms into the finale`);
              await page.clock.runFor(GH_SETTLE_MS);
            }
            await page.clock.runFor(GH_SETTLE_MS);
            await stop('mp-completion');
          } finally {
            await ctx.close();
          }
        });
      }

      if (screens.has('debug')) {
        await attempt(tag('debug'), async () => {
          const page = await context.newPage();
          watch(page, tag('debug'));
          await page.goto(`${origin}${BASE}debug.html?${codec.encodeConsoleSettings(settings)}`, { waitUntil: 'load' });
          await wait(SETTLE_MS);
          const file = join(outDir, `${tag('debug')}.png`);
          await page.screenshot({ path: file, fullPage: true });
          files.push(file);
          await page.close();
        });
      }

      await context.close();
    }
  }

  writeFileSync(join(outDir, 'console-errors.json'), `${JSON.stringify(problems, null, 2)}\n`);
  // A retried sequence may write the same file twice.
  const shots = [...new Set(files)];
  files.length = 0;
  files.push(...shots);

  if (copyDir !== null) {
    mkdirSync(copyDir, { recursive: true });
    for (const file of files) copyFileSync(file, join(copyDir, relative(outDir, file)));
  }

  for (const file of files) console.log(relative(ROOT, file));
  console.log(relative(ROOT, join(outDir, 'console-errors.json')));
  if (copyDir !== null) console.log(`copied ${files.length} PNG(s) to ${relative(ROOT, copyDir)}`);
  const harness = problems.filter((p) => p.type === 'harness').length;
  console.log(`${files.length} screenshot(s), ${problems.length - harness} page problem(s), ${harness} harness problem(s)`);
  return harness === 0 ? 0 : 1;
}

main().then(
  (code) => cleanup().then(() => process.exit(code)),
  (error) => {
    console.error(error);
    return cleanup().then(() => process.exit(1));
  },
);

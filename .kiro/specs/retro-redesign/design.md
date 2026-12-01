# Design Document

> Later change: the monospaced `kiro8` font and the body font described here were replaced by Olinek Pixel, our proportional pixel font with a regular and a bold cut, set everywhere (canvas and DOM) through one type scale. See console-shell Requirement 35 and the "Typography" and "Components" sections of `.kiro/steering/design-system.md`.

## Overview

Skeleton Key works end to end, but it does not look like a retro console. The console scene draws everything with Phaser `Graphics` in a 1280x720 design space that is scaled by a non-integer factor, the brand is bold monospace, the cartridge icons are tiny pixel arrays, the therapist panel is a plain system-font form, and the whole thing scales to about 0.3 on a phone where nothing is readable. This feature is a visual overhaul: a single, deliberate 16-bit art direction applied to the console, the games, the therapist panel, the debug page, and a real phone-portrait layout — with **no change to the signal pipeline, the flow, the settings, the session logic, or any test that already passes.**

The art direction is **Moonlit playroom**: a child's room at night, drawn like the interior of a 16-bit console adventure game. Indigo walls, a round window with a friendly moon, a warm lamp, a wood-veneer CRT television with rabbit-ear antennas, a lilac-and-cream console with a pumpkin-orange power light, and cartridges standing like books on a wooden bookcase. The glowing TV — with the moon reflected on its glass — is the one bold thing; everything around it stays quiet.

The redesign is organised as a small, pure **design-token layer** (palette, pixel font, sprite data, a layout function, motion tables) under `skeleton/src/console/art/`, plus thin Phaser- and DOM-side renderers that consume it. The token layer has no Phaser and no DOM, so it is unit- and property-testable exactly like the existing pure modules (`scanner`, `shell-flow`, `panel-reducer`). Every public interface the flow depends on (`ConsoleSceneProps`, the `ConsoleScene` state setters, `PhaserHost`, `TherapistPanelView`, `Transition`) keeps its shape, so `boot.ts` and `console-controller.ts` are untouched.

Scope: the visual presentation of the whole app, and a phone-portrait layout. Out of scope: any gameplay rule, the signal engine, the adapters, the settings codec/store/resolver, the session tracker, the i18n table contents (no new string keys are required), and the module boundaries from the three implemented specs.

This feature supports exercises set by a therapist. It is not a medical device.

---

## Pass 1 — The token system

Everything visual is chosen once here, as data, and reused everywhere. This is the contract the renderers and the new steering file enforce.

### Palette (16 colours)

One grid, one light source (moonlight from the window, top-left), hard 1-px outlines in the **darkest palette colour `ink` (never pure black)**, 3-tone ramps per material, ordered (Bayer) dithering for wall / sky / glow instead of smooth gradients.

| # | Token | Hex | Role |
|---|---|---|---|
| 1 | `ink` | `#170e2b` | every outline; darkest shade; text on light |
| 2 | `indigoDeep` | `#261b52` | wall shadow; panel fill; TV-off screen |
| 3 | `indigo` | `#3a3486` | wall mid |
| 4 | `dusk` | `#5560b4` | wall light; night-sky dither; ghost shadow |
| 5 | `periwinkle` | `#8f9de6` | wall/sky highlight; focus glow |
| 6 | `plum` | `#5c2b66` | console shadow; label backing |
| 7 | `lilac` | `#a67fd0` | console mid |
| 8 | `lavender` | `#d8c6f4` | console light; panel bevel |
| 9 | `cream` | `#fff3cf` | moon; ghost body; paper; text on dark |
| 10 | `gold` | `#ffd54f` | candle gold; highlight frame; lamp glow |
| 11 | `pumpkin` | `#ff8f2e` | pumpkin; power LED; slider knob; primary accent |
| 12 | `ember` | `#b9481c` | pumpkin/warm shadow |
| 13 | `mint` | `#a3f2d4` | ghost mint tint; success |
| 14 | `wood` | `#7a462c` | bookcase & TV veneer mid |
| 15 | `woodDark` | `#3f2319` | wood shadow |
| 16 | `woodLight` | `#b8763f` | wood highlight |

Material ramps (shadow -> mid -> light), all outlined in `ink`:

- Wall: `indigoDeep` -> `indigo` -> `dusk`, periwinkle sparkle dither near the window only.
- Console: `plum` -> `lilac` -> `lavender`.
- Wood (TV cabinet, bookcase): `woodDark` -> `wood` -> `woodLight`.
- Ghost: `dusk` (shade) -> `mint` (mid) -> `cream` (lit side). Eyes `ink`, cheeks a single `pumpkin` pixel.
- Moon / glow: `gold` core dithered out to `cream`, never a soft gradient.

**High-contrast set** (`highContrast: true`): a 4-colour collapse, CRT off, every text/background pair >= 7:1.

| HC token | Hex | Replaces |
|---|---|---|
| `hcBg` | `#000000` | all backgrounds and fills |
| `hcInk` | `#ffffff` | all outlines, body text, controls |
| `hcAccent` | `#ffff00` | highlight, LED, selected state |
| `hcWarn` | `#ff8f2e` | the one error/notice colour |

Measured ratios (sRGB): `cream` on `indigoDeep` 13.9:1, `cream` on `ink` 16.7:1, `lavender` on `indigoDeep` 9.8:1, `gold` on `indigoDeep` 10.9:1, `ink` on `pumpkin` 8.1:1, `ink` on `gold` 13.1:1, `mint` on `indigoDeep` 11.9:1; HC white-on-black 21:1, yellow-on-black 19.6:1. Body text always uses a pair >= 7:1; decorative pixels may use any pair.

### Type

**Pixel font (`kiro8`), our own, drawn in code.** Fixed cell **8 wide x 10 tall**, monospaced: 7 drawn columns + 1 right blank column baked in, so text width is exactly `length * 8` art px (measurement is additive with no gap term). Cap height 6, with one row of head-room for diacritic marks (acute, dot, caron) and one descender row for `g j p q y` and the ogonek on `ą ę`. Rounded, friendly letterforms (no sharp serifs), one consistent weight.

Glyph coverage required (checked by a property against every EN + PL string after placeholder substitution, plus every manifest `title`/`therapyGoal`):

- `A`–`Z`, `a`–`z`, `0`–`9`, space.
- Polish lowercase `ą ć ę ł ń ó ś ź ż` and capitals `Ą Ć Ę Ł Ń Ó Ś Ź Ż`.
- Punctuation in use: `! % ( ) , - . / : ?` and the apostrophe `'`.

The brand **`KIRO-8`** is set in `kiro8` from the single `CONSOLE_BRAND` constant (unchanged), with extra letter-spacing and a gold-on-ink plate — the one place all-caps is allowed.

**Panel & summary body font (DOM and long sentences):** `"Trebuchet MS", "Segoe UI", system-ui, sans-serif`, 16 CSS px minimum, `font-variant-numeric: tabular-nums` for values. Chosen deliberately: Trebuchet's rounded humanist shapes echo the pixel font, it is installed almost everywhere, it reads cleanly at 16 px, and it ships no font file (works offline). Pixel font is used for **headings, labels and button captions**; the body font for **descriptions, numbers and the not-a-medical-device note** — exactly the "pixel headings, readable body" split the user asked for.

Text-size rule (one grid, so glyphs must grow on dense screens): the pixel-font scale `F` is the **smallest integer such that the full glyph cell is at least 16 CSS px tall: `GLYPH_H(10) * F * cssPerArt >= 16`**, where `cssPerArt = displayed canvas CSS size / art size`. On a 1280x630 desktop (`cssPerArt ≈ 1.75`) `F = 1` gives a 17.5 CSS-px cell for headings; on a 390x844 phone (`cssPerArt ≈ 1.08`) `F = 2` gives a 21.6 CSS-px cell. The DOM body font is sized directly in CSS px and is always >= 16. Using the full 10-row cell (not the 6-row cap height) as the size basis guarantees headings read at a true 16 CSS px even where a descender or diacritic uses the outer rows.

### Layout

One pure function `computeLayout(viewport)` decides **orientation, a flexible art size, a prescale, a display scale, a filtering mode, the glyph scale and every rectangle**. It never touches Phaser or the DOM.

**Why not integer-only scaling.** Floor-to-integer device scaling makes the console tiny on common desktop windows: a 1280x720 browser window is roughly a 1280x630 viewport at `dpr = 1`, and `floor(630 / 360) = 1`, so a fixed 640x360 grid would fill barely half the window; a 1366x768 laptop (~1366x657 viewport) is the same. Instead the art grid **flexes** per orientation and the canvas is displayed at the fitted size, with nearest-neighbour used only when the fit is (near) integer and a "sharp bilinear" display otherwise, so every art pixel still ends up the same size on screen.

```
viewport = { cssWidth, cssHeight, dpr }

orientation = cssWidth >= cssHeight ? 'landscape' : 'portrait'

// Flexible art grid: the short side has a fixed minimum; the long side
// stretches within a range to match the window's aspect ratio. Extra
// space goes to wall / floor, never to the 320x240 TV screen.
landscape: artW in 640..800, artH in 320..400   // short side (height) min 320
portrait : artW in 360..400, artH in 640..800   // short side (width)  min 360

// Pick artH (landscape) / artW (portrait) to match the viewport aspect,
// clamped to the range. The minimum (320 tall / 360 wide) is proven to fit
// the TV cabinet + rabbit-ear antennas + the console strip around the
// 320x240 screen at 1:1; the opposite axis stretches to fill the window.

deviceW   = round(cssWidth  * dpr)
deviceH   = round(cssHeight * dpr)
fitS (S)  = min(deviceW / artW, deviceH / artH)      // real-valued fit, device px
cssPerArt = (artSize * ... )                          // = displayed CSS size / art size

// Display rule: never nearest-neighbour at a non-integer scale.
if S is within ~3% of an integer >= 1:
    prescale P    = that integer
    displayScale  = P            // exact integer; nearest-neighbour
    filtering     = 'nearest'
else:
    prescale P    = ceil(S)      // integer Phaser zoom (pixelArt, nearest-neighbour internally)
    displayScale  = S            // non-integer; canvas CSS size = art * S / dpr
    filtering     = 'linear'     // "sharp bilinear" down-sample of the integer-prescaled canvas

glyphScale F = smallest integer with GLYPH_H(10) * F * cssPerArt >= 16
```

The art canvas is the Phaser internal resolution rendered at integer prescale `P` (`pixelArt: true`, Phaser zoom `P`, nearest-neighbour), so Phaser never samples at a fractional step. The resulting canvas is then displayed at the fitted CSS size: when `filtering === 'nearest'` the fit is already (near) integer and the browser shows crisp squares; when `filtering === 'linear'` the already-pixel-perfect prescaled canvas is down-sampled with linear filtering so all art pixels stay equal in size with no shimmering seams. The displayed canvas fills **>= 95%** of the limiting viewport dimension. The **letterbox around it shows the wall tile** (a repeating pattern, drawn by the same wall sprite, on the page background behind the canvas) so the room appears to extend past the canvas edges. The 320x240 TV screen sits **1:1 on the art grid**, so a game pixel and a console pixel are the same size regardless of the flex.

ASCII wireframes (not to exact scale; `computeLayout` assigns the exact rects):

Landscape — the TV is the hero, bookcase at the right, console strip beneath the TV. Grid flexes 640–800 x 320–400; minimum (shown) proven to fit the cabinet, antennas and strip around the 320x240 screen.

```
 640..800 x 320..400  (moonlight from top-left)
+----------------------------------------------------------------+
| ( (  ) )  rabbit ears          . * moon dither *               |
|  +=========================+        +----------------------+   |
|  |  TV cabinet (wood)      |        |  bookcase (wood)     |   |
|  |  +-------------------+  |        | [=][=][=] shelf 1    |   |
|  |  |                   |  |  window| spines stand like    |   |
|  |  |   GAME 320x240    |  |  + moon|  books; highlighted  |   |
|  |  |   (TV screen)     |  |  glow  |  one slides 4px out  |   |
|  |  |                   |  |        | [=][=][=] shelf 2    |   |
|  |  +-------------------+  |        +----------------------+   |
|  +=========================+                                   |
|  [ lilac-cream console strip ]   lamp glow ))                   |
|   (EJECT)  o LED  [__slot__]  (hatch)                           |
+----------------------------------------------------------------+
```

Portrait — the TV on top, a horizontal bookcase band, console strip at the bottom; single column, big tap targets. Grid flexes 360–400 x 640–800; minimum width 360 (shown).

```
 360..400 x 640..800
+--------------------------------+
| ( ( ) )     * moon *           |
| +============================+ |
| |  TV cabinet (wood)         | |
| |  +----------------------+  | |
| |  |   GAME 320x240       |  | |
| |  |   (TV screen)        |  | |
| |  +----------------------+  | |
| +============================+ |
| +----------------------------+ |
| | bookcase                   | |
| | [==]  [==]  [==]  ( < > )   | |  <- spines; scanning highlight
| +----------------------------+ |
| +----------------------------+ |
| | console strip              | |
| | (EJECT)  o LED   (hatch)   | |
| | [______ slot ______]       | |
+--------------------------------+
```

Alignment rules: all rects are integer art px; outlines are 1 art px of `ink`; the TV screen is exactly 320x240 at every art size; the bookcase lays cartridge spines on a fixed grid (up to 6 per shelf, wrapping to a second shelf) so a new `cartridge.json` just fills the next slot with no console-code change; interactive rects never overlap; the slot, LED, EJECT and hatch share one baseline in the console strip. At a 1280x720 viewport, cartridge and EJECT rects are >= 96x96 CSS and the hatch >= 48x48; at every viewport, interactive rects are >= 44 CSS and the pixel-font cell height is >= 16 CSS by the `F` rule.

### Principles

- Equal-sized art pixels everywhere; `pixelArt: true` with integer Phaser prescale; never nearest-neighbour at a non-integer scale (a near-integer fit snaps to the integer, otherwise a sharp-bilinear display down-samples the integer-prescaled canvas); every drawn coordinate is rounded; one grid for console, game and text.
- Readable silhouettes over detail; hard `ink` outlines of one thickness; one moonlight source with 3-tone ramps.
- Ordered dithering for the wall, the night sky and every glow — never a smooth CSS/Phaser gradient.
- Motion is sparse: 2–4 frames, slow, nothing changes brightness more than 3 times per second. Under reduced motion all idle animation stops (single static frame) and the insert slide becomes a 0.5 s fade.
- Sound style (unchanged engine): short Web-Audio blips through the existing limiter; a soft two-note "insert" chime; no audio files; microphone muted during the app's own sound + 150 ms; no background music in sound mode.

---

## Architecture

```mermaid
graph TD
    subgraph pure["skeleton/src/console/art/ (pure: no Phaser, no DOM)"]
        PAL[palette.ts<br/>16 colours + HC map]
        FONT[font.ts<br/>kiro8 glyph data + rasterizeText/measureText]
        SPR[sprites.ts<br/>pixel-array sprites + motion frames]
        LAY[layout.ts<br/>computeLayout]
        MOT[motion.ts<br/>animation + flash-rate tables]
    end
    subgraph phaser["Phaser side (scene.ts files + skeleton/src/console/*)"]
        TEX[texture-factory<br/>scene.textures.generate]
        CS[console-scene.ts<br/>render only]
        PH[phaser-host.ts<br/>sizing, camera, CRT]
        GS[apps/*/scene.ts<br/>sprite-kit render]
    end
    subgraph dom["DOM side (skeleton/src/console/*-view.ts, debug.ts)"]
        PV[therapist-panel-view + calibration + link]
        HB[heading-blitter<br/>pixel font to small canvas]
        DBG[debug.ts]
    end
    PAL --> TEX & CS & PV & GS & DBG
    FONT --> TEX & CS & HB
    SPR --> TEX & CS & GS
    LAY --> CS & PH
    MOT --> CS & GS
    TEX --> CS & GS
    HB --> PV
    PAL --> HB

    CTRL[console-controller.ts<br/>UNCHANGED] -.->|state setters| CS
    BOOT[boot.ts<br/>UNCHANGED flow] -.-> PH
```

Public-API rule kept intact: the pure token modules are exported from `skeleton/src/index.ts` (Phaser-free), so apps reach sprite data, the palette and `rasterizeText` through the public API and make the single `this.textures.generate(...)` Phaser call themselves inside their own `scene.ts`. The Phaser texture helper and the DOM heading-blitter are **not** exported from `index.ts`. `index.ts` and `boot.ts` stay free of static Phaser imports (the existing `public-api` invariant test still passes).

### What changes, and what must not

| File | Change | Interface preserved |
|---|---|---|
| `skeleton/src/console/art/*` | **New** pure modules: `palette.ts`, `font.ts`, `sprites.ts`, `layout.ts`, `motion.ts` | exported from `index.ts` |
| `skeleton/src/console/texture-factory.ts` | **New** Phaser-side: builds textures from sprite/font data | used only by scene files |
| `console-scene.ts` | Rewrite drawing to the art grid + sprite kit + pixel font; drive from `computeLayout`; spines show label art, titles wrap onto the caption plate | `ConsoleSceneProps`, every state setter, `getTvViewport()`, the DOM-button overlay, the ABOVE-game layering all keep working |
| `phaser-host.ts` | Game internal size = flexible art canvas; integer Phaser prescale with fitted CSS display (nearest or sharp-bilinear); camera viewport in art px at zoom 1; CRT redone on the art grid; **stop forcing a black game-camera background** | `PhaserHost`, `MountOptions`, `createPhaserHost` signature |
| `transition.ts` | Slide now moves a cartridge sprite 4 px out of the shelf then into the slot; reduced-motion fade unchanged | `Transition`, `TransitionView`, timings |
| `therapist-panel-view.ts` | Restyle CSS to the 16-bit menu window; pixel-font headings via the blitter | `TherapistPanelView`, `TherapistPanelViewProps`, slots, reducer contract |
| `panel-calibration-view.ts`, `panel-link-view.ts` | Restyle to shared tokens | handles & props unchanged |
| `apps/*/scene.ts` | Render with the shared sprite kit (ghost hops / carries, music box winds) + pixel progress bar; set own camera background | `GameSceneCtor` contract; `logic.ts` **untouched** |
| `index.html`, `apps/*/index.html`, `debug.html` | Wall-tile page background; `image-rendering: pixelated` on the canvas | entry points unchanged |
| `debug.ts` | Restyle to shared tokens | behaviour unchanged |
| `.kiro/steering/design-system.md` | **New** steering file (see below) | — |

`console-controller.ts`, `boot.ts`, the engine, the adapters, and all settings/session/i18n modules are **not modified**. Every existing test keeps passing unchanged; this feature **adds** new unit, property and invariant tests under `tests/` and **may extend** the existing structure/invariant scan with assertions about the new `art/` modules (see Testing Strategy). No new runtime dependency is added (no font files, no image files, Phaser stays pinned at 3.90.0).

---

## Components and Interfaces

### `skeleton/src/console/art/palette.ts` (pure)

```typescript
export type PaletteToken =
  | 'ink' | 'indigoDeep' | 'indigo' | 'dusk' | 'periwinkle' | 'plum' | 'lilac'
  | 'lavender' | 'cream' | 'gold' | 'pumpkin' | 'ember' | 'mint'
  | 'wood' | 'woodDark' | 'woodLight';

/** Hex strings "#rrggbb"; exactly 16 entries. */
export const PALETTE: Readonly<Record<PaletteToken, string>>;

/** The high-contrast colour each token collapses to (black/white/yellow/pumpkin). */
export const HIGH_CONTRAST: Readonly<Record<PaletteToken, string>>;

/** Number as 0xRRGGBB for Phaser fills. */
export function toInt(token: PaletteToken, highContrast: boolean): number;

/** Text/background pairs that must meet >= 7:1 (used by the contrast property). */
export const TEXT_PAIRS: ReadonlyArray<{ fg: PaletteToken; bg: PaletteToken }>;

export function contrastRatio(a: string, b: string): number; // WCAG relative luminance
```

### `skeleton/src/console/art/font.ts` (pure)

```typescript
export const GLYPH_W = 8;   // 7 drawn + 1 blank column
export const GLYPH_H = 10;  // cap height 6, 1 head row, 1 descender row
export const CAP_HEIGHT = 6;

/** One entry per supported character; each is GLYPH_H rows of GLYPH_W chars ('#' ink, '.' clear). */
export const GLYPHS: Readonly<Record<string, readonly string[]>>;

/** Characters the renderer can draw (keys of GLYPHS). */
export const GLYPH_CHARS: readonly string[];

/** Monospaced => length * GLYPH_W. Additive: measureText(a + b) === measureText(a) + measureText(b). */
export function measureText(text: string): number;

/** True when every character of `text` has a glyph (unknown chars are reported, not drawn). */
export function hasGlyphs(text: string): boolean;

/**
 * Wraps `text` to lines that each fit within `maxWidthArt` art px at glyph scale `F`.
 * Pure: breaks on spaces; a single word longer than the line is split by characters.
 * Word order is preserved and no characters are lost or added except that the break
 * spaces between words are consumed. Line width uses measureText(line) * F.
 */
export function wrapText(text: string, maxWidthArt: number, scale: number): readonly string[];

/**
 * Lays a string onto one pixel grid: rows of a single palette letter / '.'.
 * `color` is the ink token for the text. Pure; no scaling (scale is applied by
 * the renderer via pixelWidth or CSS, so the grid stays integer).
 */
export function rasterizeText(
  text: string,
  color: PaletteToken,
): { readonly rows: readonly string[]; readonly width: number; readonly height: number };
```

### `skeleton/src/console/art/sprites.ts` (pure)

```typescript
/** A sprite is rows of single characters; each char is a PaletteToken letter or '.'/' ' (clear). */
export interface Sprite { readonly rows: readonly string[] }

/** Named, static sprites: moon, lamp, window, rug, bookcase, tvCabinet, consoleBody,
 *  gravestone, lantern, candle, pumpkin, musicBox, note, ghostPointer, and one per labelArt key. */
export type SpriteName = /* string union of all sprite keys */ string;
export const SPRITES: Readonly<Record<SpriteName, Sprite>>;

/** Multi-frame animations keyed by name; each frame is a Sprite of equal size. */
export type GhostAnim = 'idle' | 'hop' | 'carry';
export const GHOST: Readonly<Record<GhostAnim, readonly Sprite[]>>; // 2-4 frames each

/** Char -> PaletteToken map used to turn a Sprite into a Phaser texture palette. */
export const SPRITE_PALETTE: Readonly<Record<string, PaletteToken>>;
```

### `skeleton/src/console/art/layout.ts` (pure)

```typescript
export type Orientation = 'landscape' | 'portrait';
export interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export interface Viewport { readonly cssWidth: number; readonly cssHeight: number; readonly dpr: number }

export type RegionId =
  | 'art' | 'wall' | 'window' | 'tvCabinet' | 'tvScreen' | 'consoleBody'
  | 'slot' | 'led' | 'eject' | 'hatch' | 'bookcase' | 'caption' | 'notice';

export interface Layout {
  readonly orientation: Orientation;
  readonly artWidth: number;   // flexible: landscape 640..800, portrait 360..400
  readonly artHeight: number;  // flexible: landscape 320..400, portrait 640..800
  readonly prescale: number;   // integer Phaser zoom (device px per art px), >= 1
  readonly displayScale: number; // real CSS-to-art ratio actually shown (= prescale when 'nearest')
  readonly filtering: 'nearest' | 'linear'; // 'nearest' when the fit is (near) integer, else sharp-bilinear
  readonly cssPerArt: number;  // displayed CSS size / art size; art px -> CSS px for the DOM overlay
  readonly glyphScale: number; // F, integer >= 1
  readonly canvasCssWidth: number;
  readonly canvasCssHeight: number;
  readonly regions: Readonly<Record<RegionId, Rect>>;   // all in art px
  /** Up to 12 cartridge spine rects on the bookcase, in art px. */
  cartridgeSlots(count: number): readonly Rect[];
}

export function computeLayout(viewport: Viewport): Layout;
```

`tvScreen` is always exactly 320x240 art px at every flex size. `prescale` is always an integer `>= 1`; `filtering` is `'nearest'` only when the real fit scale is within ~3% of an integer, otherwise `'linear'` with the canvas displayed at the fitted (non-integer) CSS size while Phaser still renders at integer `prescale`. `computeLayout` is the single source of every rectangle; `console-scene.ts` reads it to draw and to place the DOM buttons, and `phaser-host.ts` reads it to size the game, pick the Phaser zoom (`prescale`), set the display filtering and place the camera.

### `skeleton/src/console/art/motion.ts` (pure)

```typescript
export interface AnimSpec {
  readonly name: string;
  readonly frames: number;      // 2-4
  readonly fps: number;         // frame changes per second; brightness-changing anims <= 3
  readonly idle: boolean;       // dropped to a single frame under reduced motion
}

export const ANIMATIONS: readonly AnimSpec[]; // ghost idle, pointer bob, lamp flicker (<=3Hz), LED breathe, ...

/** Frame index for an animation at time t, honouring reduced motion (always 0 when reduced && idle). */
export function frameAt(spec: AnimSpec, elapsedMs: number, reducedMotion: boolean): number;

/** True iff the spec never changes brightness faster than 3 times per second. */
export function withinFlashLimit(spec: AnimSpec): boolean;
```

### `skeleton/src/console/texture-factory.ts` (Phaser side; not exported from `index.ts`)

```typescript
import type Phaser from 'phaser';
/** Registers every static sprite, ghost animation frame and label-art texture on the scene,
 *  using scene.textures.generate(key, { data, palette, pixelWidth: 1 }). Idempotent per key. */
export function registerArt(scene: Phaser.Scene): void;

/** One-off texture for a rendered string (cached by `${text}|${color}|${F}`), via generate with pixelWidth F. */
export function textTexture(scene: Phaser.Scene, text: string, color: PaletteToken, scale: number): string;
```

Phaser's native `TextureManager.generate(key, { data, palette, pixelWidth })` already consumes exactly our row-string + char->colour format (`.`/space = transparent), so no custom rasteriser runs on the Phaser side; the pure `rasterizeText` only builds the row grid for strings.

### DOM heading blitter (inside the panel view layer)

A tiny pure-ish helper fills a `<canvas>` (`image-rendering: pixelated`, `aria-hidden="true"`) from `rasterizeText`, placed next to a visually-hidden real `<span>` carrying the actual localized text for screen readers. Panel `h2`/`h3` captions and button labels use it; descriptions and numbers stay in the body font. No new dependency; the heading canvas is redrawn only when the text or language changes.

### `console-scene.ts` (rewrite, same interface)

Keeps `ConsoleSceneProps`, every `set*` setter, `skipTransition()`, `getTvViewport()`, the transparent-TV-hole layering, and the DOM `<button>` overlay for keyboard focus and aria-labels. New internals: a `layout` from `computeLayout(viewport)` recomputed on resize; textures registered once via `registerArt`; the console, bookcase, TV cabinet, lamp, window+moon and console strip drawn from sprites; cartridge spines placed on `cartridgeSlots`. Each spine shows the Manifest `labelArt` sprite and `labelColors` (not the full title), standing like a book; the **highlighted cartridge's localized title is drawn on the `caption` plate** in `kiro8` text (word-wrapped), and the invisible DOM `<button>` over each spine carries the accessible name (title + therapy goal), so keyboard and screen-reader users get the full text even though the spine art is compact. The highlighted spine slides 4 art px out of the shelf with a `gold` frame and a 2-frame ghost pointer (`<= 2 Hz`, static under reduced motion); brand, captions, completion and summary drawn as `kiro8` text wrapped with `wrapText` and a 16-bit dialog box on the TV. `TvViewport` now reports the TV rect in **art px** plus `cssPerArt` for the DOM mapping (the controller and boot never read its fields, so the flow is unaffected).

### `phaser-host.ts` (same interface)

Game internal resolution is set to the chosen flexible art canvas (`artWidth x artHeight`); Phaser renders at integer zoom `prescale` with `pixelArt: true`, and the canvas is displayed at the layout's `canvasCssWidth x canvasCssHeight` with `image-rendering` set from `filtering` (`pixelated` for `'nearest'`, `auto`/linear for the sharp-bilinear `'linear'` case), centred, letterboxed by the wall tile, and never nearest-neighbour at a non-integer scale. `applyCamera` sets the game-scene camera viewport to the `tvScreen` rect in art px at zoom 1 and `centerOn(160,120)`, and **no longer calls `cam.setBackgroundColor(0x000000)`** — the game scene owns its background (default `indigoDeep` when a game sets none), so Candle Keeper's own backdrop shows through. The CRT overlay scene is redrawn on the art grid: 1-art-px scanlines at low alpha, pixel-stepped corner curvature, a soft diagonal glass highlight and the reflected moon; off in high contrast; never flickers.

### Therapist panel & debug page (restyle only)

The panel becomes a 16-bit menu window: `ink` outer border, `lavender` bevel highlight, `indigoDeep` fill, a hard 2-px `ink` offset shadow (no blur, no soft grey card shadow), `kiro8` headings and button captions via the blitter, pixel slider tracks with a `pumpkin` knob, pixel on/off switches, full-screen sheet below 480 px. Body text, descriptions and numbers in the body font at >= 16 CSS px. High contrast and reduced motion honour the same rules as today. The debug page uses the same tokens (shared CSS custom properties) so it reads as the same product. The panel DOM structure, the focus trap, the 44-px targets and the `panel-reducer` contract are unchanged.

---

## Data Models

```mermaid
classDiagram
    class Sprite { +string[] rows }
    class Layout {
      +Orientation orientation
      +int artWidth
      +int artHeight
      +int scale
      +number cssPerArt
      +int glyphScale
      +Rect regions
      +cartridgeSlots(count) Rect[]
    }
    class AnimSpec { +int frames +number fps +bool idle }
    class PaletteEntry { +PaletteToken token +string hex +string hcHex }
    Layout --> Rect : regions / slots
    Sprite --> PaletteToken : chars map to
    AnimSpec --> Sprite : frames
```

All token data is plain readonly data (string rows, numbers, records), trivially comparable with `toEqual` and generatable/iterable in fast-check — matching the existing pure-module style. No class instances cross a module boundary except the Phaser objects, which stay on the Phaser side.

---

## Pass 2 — Review against the brief

What I changed because the first instinct read as a generic, templated default:

- **Palette.** Dropped the obvious "retro" cream + terracotta and the near-black-with-one-acid-accent look. The night room is built on indigo/plum with pumpkin and candle-gold as warm points and ghost-mint as the single cool pop — the user's own palette words, not a stock scheme. Outlines are `ink` (#170e2b), never pure black, to keep the picture soft.
- **Panel.** Replaced the SaaS card kit — identical rounded cards, soft grey blur shadows, gradient washes — with one chunky 16-bit menu window: hard `ink` border, bevel highlight, flat fill, a hard offset shadow with no blur. It reads as a game menu, not a settings dashboard.
- **Type.** No ALL-CAPS eyebrow labels, no middle-dot meta strings, no monospace data labels, no "->" on buttons. Sentence case throughout; the only all-caps is the `KIRO-8` logo. The old bold-monospace brand is gone in favour of the `kiro8` pixel lettering from the single constant. Numbers use a tabular body font, not a monospace "code" font.
- **Boldness in one place.** The glowing CRT with rabbit ears and the reflected moon is the only loud element; the wall, bookcase and console strip are quiet, flat, dithered surfaces so the eye goes to the TV.
- **One accessory removed before finishing.** I cut the decorative **star-sticker sparkles scattered across the wall** that the first sketch had around the window. They competed with the moon, which is meant to be the single light motif; the wall now carries only a faint periwinkle dither near the window. (The lamp stays because it justifies the warm glow on the console; the rug stays because it grounds the console strip.)
- **Phone.** The 1280x720 canvas scaled to ~0.3 is replaced by a real portrait art grid (360x640) with its own layout, large tap targets and 2–3x glyphs, so the phone is a first-class view, not a shrunk desktop.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — a formal statement about what the system should do, used as the bridge between the human-readable spec and machine-verifiable guarantees.* All property tests are Phaser-free and DOM-free, live under `tests/property/`, and run >= 100 iterations.

### Property 1: Layout prescale is a valid integer, the art size is in range, and the canvas fills the viewport

For every `Viewport` with `cssWidth`, `cssHeight` in a realistic range (240–3840) and `dpr` in {1, 2, 3} — including the anchors 1280x630 dpr1 and 390x844 dpr3 — `computeLayout` returns `prescale` an integer `>= 1`, `glyphScale` an integer `>= 1`, `artWidth`/`artHeight` within the orientation's allowed ranges (landscape 640–800 x 320–400, portrait 360–400 x 640–800) with the short side at its minimum when the window is at or below that aspect, `filtering` equal to `'nearest'` only when the real fit scale is within ~3% of an integer (else `'linear'`), and the displayed canvas (`canvasCssWidth` x `canvasCssHeight`) filling `>= 95%` of the limiting viewport dimension while preserving the art aspect ratio (equal-sized art pixels).

**Validates: Requirements 5.2, 5.4, 5.5, 5.6, 5.7**

### Property 2: Every region lies inside the art canvas and the TV is exactly 320x240

For every `Viewport` in range, every rect in `regions` and every rect from `cartridgeSlots(n)` (`n` = 1..12) lies fully within `[0, artWidth] x [0, artHeight]`, and `regions.tvScreen` is exactly 320 wide by 240 tall.

**Validates: Requirements 5.3, 6.1**

### Property 3: No two interactive regions overlap

For every `Viewport` in range and every `n` in 1..12, the interactive rects (`eject`, `hatch`, every `cartridgeSlots` entry, and the completion/summary buttons' rects) are pairwise non-overlapping.

**Validates: Requirements 6.3**

### Property 4: Targets and text meet the CSS-px minimums

At a 1280x720 viewport with `dpr = 1`, each cartridge slot and the `eject` rect are `>= 96` CSS px on both sides and the `hatch` is `>= 48`; and for every `Viewport` in range — including the 1280x630 dpr1 and 390x844 dpr3 anchors — each interactive rect is `>= 44` CSS px on both sides and the pixel-font cell height `GLYPH_H * glyphScale * cssPerArt` is `>= 16` CSS px.

**Validates: Requirements 14.3, 14.4, 3.5**

### Property 5: Sprites use only palette letters and are rectangular

For every `Sprite` in `SPRITES` and every ghost animation frame, each row has the same length as the first row (rectangular), the sprite has `>= 1` row, and every character is either `.`/space or a key of `SPRITE_PALETTE` that maps to a `PaletteToken` present in `PALETTE`.

**Validates: Requirements 1.2**

### Property 6: The palette has at most 16 colours and high contrast meets 7:1

`PALETTE` has exactly 16 entries, all distinct `#rrggbb`; `HIGH_CONTRAST` defines a colour for every token; and for every pair in `TEXT_PAIRS`, `contrastRatio` of the two normal colours is `>= 7:1`, and in high contrast every text-on-background pair is `>= 7:1`.

**Validates: Requirements 2.1, 2.2, 2.4, 2.5**

### Property 7: Every UI character has a glyph

For every entry in the i18n table, after substituting each `{name}` placeholder with a representative value (a multi-digit number, a one-decimal number, and a sample title), `hasGlyphs` of both the `en` and `pl` strings is true; and `hasGlyphs` is true for every manifest `title.en/pl` and `therapyGoal.en/pl` on the shelf. Covers the Polish diacritics `ą ć ę ł ń ó ś ź ż` and their capitals.

**Validates: Requirements 3.1, 3.6**

### Property 8: Glyphs are uniform and text measurement is additive

For every character in `GLYPH_CHARS`, its glyph has exactly `GLYPH_H` rows each of length `GLYPH_W`; `measureText('')` is 0; and for all strings `a`, `b` drawn from `GLYPH_CHARS`, `measureText(a + b) === measureText(a) + measureText(b)` and equals `(a.length + b.length) * GLYPH_W`.

**Validates: Requirements 3.2, 3.3**

### Property 9: Motion stays within the flash limit and reduced motion stops idle animation

For every `AnimSpec` in `ANIMATIONS`, `withinFlashLimit(spec)` is true (no brightness change faster than 3 Hz); and for every `spec` with `idle === true` and every `elapsedMs`, `frameAt(spec, elapsedMs, /*reducedMotion*/ true) === 0`.

**Validates: Requirements 14.1, 14.2**

### Property 10: The brand text comes from the one constant

`rasterizeText(CONSOLE_BRAND, 'gold')` produces a non-empty grid and `hasGlyphs(CONSOLE_BRAND)` is true; no palette/sprite/font module hard-codes the literal `"KIRO-8"` (guarded by a source scan in the structure test).

**Validates: Requirements 1.3**

### Property 11: Word wrapping fits the width and preserves the text

For every string drawn from `GLYPH_CHARS` (including spaces), every `maxWidthArt` in a realistic range and every glyph scale `F` in {1, 2, 3}, `wrapText(text, maxWidthArt, F)` returns lines where each line's `measureText(line) * F <= maxWidthArt` (unless the line is a single word longer than `maxWidthArt`, which is split by characters so each piece still fits), concatenating the lines with single spaces at the original break points reproduces the input word sequence in order, and no non-space character is lost or added.

**Validates: Requirements 4.1, 4.2, 4.3**

### Property 12: Every wrapped UI string fits its region

For every manifest `title`/`therapyGoal` and every completion, summary, caption and insert string in both `en` and `pl` (after placeholder substitution), and for every `Viewport` in range, `wrapText` of the string at the region's `maxWidthArt` and the viewport's `glyphScale` produces at most the region's line budget `N` (caption plate 2 lines, TV dialog 4 lines, summary row 1 line), and every produced line fits the region width.

**Validates: Requirements 4.4**

---

## Error Handling

- **Unknown glyph:** `rasterizeText` skips a character it has no glyph for and leaves its 8-px cell blank; `hasGlyphs` returns false for that string so the font property catches it at test time rather than showing tofu at runtime. Rendering never throws.
- **Over-long word in wrapping:** `wrapText` splits a single word wider than `maxWidthArt` by characters so no line overflows; it never loops or drops characters.
- **Unknown or missing `labelArt`:** the sprite factory falls back to a default cartridge-spine sprite (same behaviour as the current `DEFAULT_LABEL_ART`), so an unknown key still produces a drawable spine.
- **Degenerate viewport** (0 or NaN size, huge dpr): `computeLayout` clamps `prescale` to `>= 1`, clamps the art size into its range, and never divides by zero; it always returns a usable landscape layout for a non-positive or non-finite size.
- **Texture already registered:** `registerArt`/`textTexture` check `scene.textures.exists(key)` and reuse, so re-entering a scene or re-rendering a caption does not leak or error.
- **High contrast:** when on, the CRT overlay draws nothing and the renderers select `HIGH_CONTRAST` colours; no code path depends on the CRT being present.
- **Reduced motion:** the transition falls back to the existing <= 0.5 s fade and `frameAt` pins idle animations to frame 0; no timer-driven brightness change runs.

---

## Testing Strategy

### Unit tests (`tests/unit/`, Phaser-free)

- `layout.test.ts`: landscape/portrait selection at representative sizes; the 1280x630 dpr1 anchor (96-px targets, canvas fills >= 95%, F value); a dense phone (390x844 dpr3); the near-integer-fit snap to `'nearest'` vs the `'linear'` sharp-bilinear case; the clamp on a degenerate viewport.
- `palette.test.ts`: 16 distinct colours; a couple of named contrast ratios as concrete values; HC mapping totality.
- `font.test.ts`: the specific Polish strings render (e.g. `Strażnik Świecy`, `Wspiera ćwiczenia ustalone przez terapeutę.`); the brand renders; `measureText` of a known string; `wrapText` of a long sentence onto the caption and dialog widths.
- `sprites.test.ts`: the ghost has 3 animations with 2–4 equal-size frames; each labelArt key resolves to a sprite; the default fallback.
- `motion.test.ts`: each `AnimSpec` example and its reduced-motion collapse.

### Property tests (`tests/property/`, fast-check, Phaser-free)

One file per group, each test prefaced with `// Feature: retro-redesign, Property N: <title>`:

- `layout.property.test.ts` — Properties 1, 2, 3, 4
- `art-palette.property.test.ts` — Properties 5, 6
- `font.property.test.ts` — Properties 7, 8, 10, 11, 12
- `motion.property.test.ts` — Property 9

### Invariant tests (`tests/invariants/`)

- Extend the existing structure scan: assert `skeleton/src/console/art/*` import no `phaser` and no DOM globals (they are pure), that `index.ts` still has no static Phaser import, and that `"KIRO-8"` appears only in `brand.ts`.
- The existing `one-signal`, `public-api`, `storage-boundary` and structure/privacy invariants must still pass unchanged — this feature adds pure modules and re-skins renderers, so none of them should move.

### Why these are the right boundaries

The visual math — layout, palette contrast, font coverage and measurement, motion frequency — is pure and has a large input space, so it is exactly what property-based testing is for. The pixel-accurate *appearance* (do the moonlight ramps read, is the ghost cute, does the panel look like a 16-bit window) is not expressible as a numeric property and is covered by the screenshot verification below. Phaser rendering, camera placement and DOM styling are thin consumers of the tested pure layer and are verified visually, not unit-tested, consistent with the existing specs' split.

---

## Verification (visual)

Automated tests cannot judge whether the result is beautiful, so every visual task ends by **looking at screenshots and fixing what looks wrong**.

- A development-only script `scripts/screenshots.mjs` (not shipped, not in the build, not a project dependency) drives the dev server with headless Chromium. It reads **both the Chromium executable path and the `playwright-core` module path from environment variables**, so no machine-specific path is ever committed; it launches the existing headless shell by `executablePath` and sets `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD`, never installing browsers or global tools. Screenshots are written to a **git-ignored `.screenshots/` folder** at the repo root; selected before/after images may be **copied into `docs/kiro-log/`** for the evidence log. The `.gitignore` adds `.screenshots/` only and **never ignores `.kiro`**.
- Matrix: viewports **1280x720, 1920x1080, 390x844, 844x390**, each in **normal, high-contrast and reduced-motion** modes, capturing **home, highlight, insert, playing (ghost-hop, candle-keeper, music-box), completion, summary, and the open therapist panel**.
- Each visual implementation task reviews its slice of this matrix and corrects contrast, alignment, silhouettes, CRT readability and the pixel grid before it is considered done. Findings and before/after shots are logged in `docs/kiro-log/`.

---

## New steering file: `.kiro/steering/design-system.md`

Added during implementation (not now) so later game specs inherit the look. Front matter:

```yaml
---
inclusion: fileMatch
fileMatchPattern: ["apps/**", "skeleton/src/console/**", "index.html", "debug.html"]
---
```

Contents: the 16-colour palette with hex and the high-contrast set; the one-grid / integer-scale rule; the `kiro8` font (cell size, coverage incl. Polish diacritics, the body-font split); the sprite rules (row-string format, `ink` outlines, moonlight ramps, dithering); the motion and flash-rate limits and reduced-motion behaviour; the sound style; and the friendly-ghost description so every future game draws the same character.

---

## Dependencies

No new dependency. Phaser 3.90.0 (pinned), Vite, TypeScript, Vitest and fast-check are already present and listed in the README. All art and sound remain original and generated in code (no image or audio files). The screenshot script (`scripts/screenshots.mjs`) reads a locally present `playwright-core` module path and a headless Chromium executable path from environment variables; it is a dev tool, not a project dependency, and adds nothing to `package.json` or the build.

---

## Preserved constraints (unchanged by this feature)

- One on/off signal does everything; games still see only `press`/`release`/`hold`; a game never learns the source.
- Nothing flashes more than 3 times per second (TV static, warm-up, highlight, LED, lamp, meter); reduced motion replaces the insert slide with a <= 0.5 s fade and stops idle motion; high contrast turns the CRT off and holds text >= 7:1.
- Original pixel art only, drawn in code; a friendly Halloween room; no NES look, no Nintendo names or logos, no third-party trademarks, characters or music.
- All UI text flows through I18n in EN and PL; Phaser only draws and animates and never reads game input; audio is synthesised with a limiter and no files; no accounts, no network for user data, no AI/LLM at runtime, no data leaves the device.
- Every public interface the console flow depends on keeps its shape; `console-controller.ts`, `boot.ts`, the signal pipeline, settings, session and all existing tests are untouched.

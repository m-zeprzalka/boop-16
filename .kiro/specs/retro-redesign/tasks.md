# Implementation Plan: Retro Redesign

## Overview

The plan builds the pure design-token layer first (`skeleton/src/console/art/`: palette, font with `wrapText`, sprites, layout, motion), tests each module right after it is written, exports it through the public API and adds boundary guards. Then it adds the Phaser-side texture factory and the dev-only screenshot harness, and re-skins the renderers in this order: phaser host (scaling, camera, CRT), console scene (three steps in separate waves), therapist panel, debug page, the three game scenes. It ends with the design-system steering file. All code is TypeScript (strict). Tests never import Phaser. `console-controller.ts`, `boot.ts`, the signal pipeline, settings, session, i18n keys and every `apps/*/logic.ts` stay unchanged.

Each visual task ends with a screenshot review: run `scripts/screenshots.mjs` for that task's slice of the matrix, open each PNG, fix what looks wrong (contrast, alignment, silhouettes, grid seams, blur, clipped or unreadable text, flashing) and re-run until the images look right. The harness reads `SK_CHROMIUM_PATH` (a Chromium headless shell already present under `~/.cache/ms-playwright/`) and `SK_PLAYWRIGHT_CORE` (a `playwright-core` module already present on the machine) from the environment. Nothing is ever installed.

## Tasks

- [x] 1. Palette module
  - [x] 1.1 Implement `skeleton/src/console/art/palette.ts`
    - `PaletteToken` union and `PALETTE` with the 16 `#rrggbb` colours from the design table
    - `HIGH_CONTRAST` mapping every token to `hcBg` `#000000`, `hcInk` `#ffffff`, `hcAccent` `#ffff00` or `hcWarn` `#ff8f2e`
    - `toInt(token, highContrast)`, `contrastRatio(a, b)` (WCAG relative luminance), `TEXT_PAIRS` (every fg/bg pair used for body text)
    - `MATERIAL_RAMPS` (wall, console, wood, ghost, glow: shadow, mid, light tokens; outline `ink`)
    - `paletteCssVariables(highContrast)`: a pure string of CSS custom properties (`--sk-ink`, ...) for the panel and debug page
    - No Phaser and no DOM imports
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 11.1, 15.5_
  - [x] 1.2 Write property test for the palette in `tests/property/art-palette.property.test.ts`
    - **Property 6: The palette has at most 16 colours and high contrast meets 7:1**
    - **Validates: Requirements 2.1, 2.2, 2.4, 2.5**
  - [x] 1.3 Write unit tests in `tests/unit/palette.test.ts`
    - 16 distinct colours; named ratios (`cream` on `indigoDeep` about 13.9:1, HC white on black 21:1); HC map totality; every ramp has 3 distinct tokens; `paletteCssVariables` contains one variable per token in both modes
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 2. Pixel font and word wrapping
  - [x] 2.1 Implement glyph data and measurement in `skeleton/src/console/art/font.ts`
    - `GLYPH_W = 8`, `GLYPH_H = 10`, `CAP_HEIGHT = 6`; `GLYPHS` as 10 rows of 8 chars (`#`/`.`), 7 drawn columns plus a blank right column
    - Full coverage: `A`-`Z`, `a`-`z`, `0`-`9`, space, `ą ć ę ł ń ó ś ź ż` and `Ą Ć Ę Ł Ń Ó Ś Ź Ż`, `! % ( ) , - . / : ?` and `'`
    - Scan every EN and PL string in `skeleton/src/i18n/i18n.ts` and every `apps/*/cartridge.json` `title`/`therapyGoal`; add a glyph for any further character found (do not edit the strings)
    - `GLYPH_CHARS`, `measureText` (`length * GLYPH_W`), `hasGlyphs`, `rasterizeText(text, color)` (unknown character leaves a blank 8 px cell and never throws)
    - _Requirements: 1.3, 3.1, 3.2, 3.3, 3.6, 15.5_
  - [x] 2.2 Implement `wrapText(text, maxWidthArt, scale)` in `skeleton/src/console/art/font.ts`
    - Break on spaces so `measureText(line) * scale <= maxWidthArt`; split a too-long word by characters; keep word order and every non-space character; never loop on a width smaller than one glyph (one character per line)
    - _Requirements: 4.1, 4.2, 4.3_
  - [x] 2.3 Write property test in `tests/property/font-glyphs.property.test.ts`
    - **Property 8: Glyphs are uniform and text measurement is additive**
    - **Validates: Requirements 3.2, 3.3**
  - [x] 2.4 Write property test in `tests/property/font-coverage.property.test.ts`
    - Iterate `STRING_KEYS` with `t` in `en` and `pl`, substituting each `{name}` with a multi-digit number, a one-decimal number and a sample title; read every manifest from `apps/*/cartridge.json`
    - **Property 7: Every UI character has a glyph**
    - **Validates: Requirements 3.1, 3.6**
  - [x] 2.5 Write property test in `tests/property/font-brand.property.test.ts`
    - **Property 10: The brand text comes from the one constant** (raster and glyph part; the source scan is in task 6.2)
    - **Validates: Requirements 1.3**
  - [x] 2.6 Write property test in `tests/property/wrap-text.property.test.ts`
    - Strings over `GLYPH_CHARS` with spaces, `maxWidthArt` 8-800, scale 1-3
    - **Property 11: Word wrapping fits the width and preserves the text**
    - **Validates: Requirements 4.1, 4.2, 4.3**
  - [x] 2.7 Write unit tests in `tests/unit/font.test.ts`
    - `Strażnik Świecy` and `Wspiera ćwiczenia ustalone przez terapeutę.` have glyphs and rasterize; `CONSOLE_BRAND` rasterizes; `measureText` of a known string; a long sentence wrapped to caption and dialog widths; an unknown character gives a blank cell
    - _Requirements: 3.1, 3.2, 3.6, 4.1, 4.2_

- [x] 3. Sprite kit
  - [x] 3.1 Implement `skeleton/src/console/art/sprites.ts`
    - `Sprite`, `SPRITES` with moon, lamp, window, rug, wall tile, bookcase, tvCabinet (with rabbit-ear antennas), consoleBody, cartridge spine, dialog frame, gravestone, lantern, candle, pumpkin, musicBox, note, ghostPointer, progress-bar parts
    - One label sprite per `labelArt` key: `ghost`, `candle`, `musicbox`, `pumpkin`, and the `default` key (value of `DEFAULT_LABEL_ART`)
    - `GHOST` with `idle`, `hop` and `carry`, each 2-4 equal-size frames; friendly look: `dusk`/`mint`/`cream` ramp, `ink` eyes, one `pumpkin` cheek pixel
    - `SPRITE_PALETTE` (char to `PaletteToken`), `labelArtSprite(key)` falling back to the default spine sprite for an unknown or missing key
    - `spriteTextureData(sprite, highContrast)` returning `{ data, palette }` in the shape Phaser `textures.generate` accepts (`.` and space transparent), so apps and the texture factory share it
    - All art original; `ink` outlines; ordered dithering for wall, sky and glow; no Nintendo or NES likeness
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 2.3, 12.1, 15.5_
  - [x] 3.2 Write property test in `tests/property/art-sprites.property.test.ts`
    - **Property 5: Sprites use only palette letters and are rectangular**
    - **Validates: Requirements 1.2**
  - [x] 3.3 Write unit tests in `tests/unit/sprites.test.ts`
    - Ghost has 3 animations with 2-4 equal-size frames; every key used by `apps/*/cartridge.json` resolves to its own sprite; unknown and missing keys give the default; `spriteTextureData` maps every used char in both modes
    - _Requirements: 1.4, 1.5_

- [x] 4. Layout engine
  - [x] 4.1 Implement `computeLayout(viewport)` in `skeleton/src/console/art/layout.ts`
    - Orientation (`cssWidth >= cssHeight` is landscape); flexible art size (landscape 640-800 x 320-400, portrait 360-400 x 640-800, short side at its minimum, long side matched to the viewport aspect)
    - Fit scale from device px; prescale snaps to an integer within 3% (`nearest`), else `ceil` (`linear`); `displayScale`, `cssPerArt`, `canvasCssWidth/Height` filling >= 95% of the limiting dimension with equal art pixels
    - `glyphScale` = smallest integer F with `GLYPH_H * F * cssPerArt >= 16`
    - Landscape and portrait `regions` from the wireframes; `tvScreen` exactly 320x240; integer rects; slot, LED, EJECT and hatch on one baseline
    - Add the rects the scene and Property 12 need: TV `dialog` box, completion/summary choice buttons, `summaryRow`, and a `TEXT_LINE_BUDGET` (caption 2, dialog 4, summary row 1)
    - `cartridgeSlots(count)` for up to 12 spines, 6 per shelf, prefix-stable so a new cartridge takes the next slot
    - `toCssRect(rect, layout)` for the DOM button overlay
    - Non-positive or non-finite viewport returns a usable landscape layout with prescale >= 1
    - If 96 px targets or 16 px glyph cells do not fit, adjust region sizes here (not the strings)
    - _Requirements: 3.5, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 6.1, 6.2, 6.3, 14.3, 14.4, 15.5_
  - [x] 4.2 Write property test in `tests/property/layout-scale.property.test.ts`
    - Viewports 240-3840 per side, dpr in {1, 2, 3}, plus the 1280x630 dpr 1 and 390x844 dpr 3 anchors
    - **Property 1: Layout prescale is a valid integer, the art size is in range, and the canvas fills the viewport**
    - **Validates: Requirements 5.2, 5.4, 5.5, 5.6, 5.7**
  - [x] 4.3 Write property test in `tests/property/layout-regions.property.test.ts`
    - **Property 2: Every region lies inside the art canvas and the TV is exactly 320x240**
    - **Validates: Requirements 5.3, 6.1**
  - [x] 4.4 Write property test in `tests/property/layout-overlap.property.test.ts`
    - **Property 3: No two interactive regions overlap**
    - **Validates: Requirements 6.3**
  - [x] 4.5 Write property test in `tests/property/layout-targets.property.test.ts`
    - **Property 4: Targets and text meet the CSS-px minimums**
    - **Validates: Requirements 14.3, 14.4, 3.5**
  - [x] 4.6 Write property test in `tests/property/wrap-fit.property.test.ts`
    - Every manifest `title`/`therapyGoal` and every completion, summary, caption and insert string in EN and PL after placeholder substitution, for every viewport in range, wrapped at the region width and the layout's `glyphScale`
    - **Property 12: Every wrapped UI string fits its region**
    - **Validates: Requirements 4.4**
  - [x] 4.7 Write unit tests in `tests/unit/layout.test.ts`
    - Orientation at representative sizes; 1280x630 dpr 1 anchor (96 px targets, >= 95% fill, F); 390x844 dpr 3 (F = 2 or more); near-integer snap to `nearest` and the `linear` case; degenerate viewport; 6 spines per shelf; `cartridgeSlots(n)` is a prefix of `cartridgeSlots(n + 1)` for n 1-11; `toCssRect` math
    - _Requirements: 5.1, 5.5, 5.6, 5.8, 6.2, 7.5, 14.3_

- [x] 5. Motion tables and insert slide path
  - [x] 5.1 Implement `skeleton/src/console/art/motion.ts`
    - `AnimSpec`, `ANIMATIONS` (ghost idle, ghost pointer bob <= 2 Hz, lamp flicker <= 3 Hz, LED breathe, TV warm-up/static, progress meter), `frameAt(spec, elapsedMs, reducedMotion)` (frame 0 when reduced and idle), `withinFlashLimit(spec)`
    - _Requirements: 14.1, 14.2, 15.5_
  - [x] 5.2 Write property test in `tests/property/motion.property.test.ts`
    - **Property 9: Motion stays within the flash limit and reduced motion stops idle animation**
    - **Validates: Requirements 14.1, 14.2**
  - [x] 5.3 Write unit tests in `tests/unit/motion.test.ts`
    - Each `AnimSpec` frame sequence over one cycle and its reduced-motion collapse to frame 0
    - _Requirements: 14.1, 14.2_
  - [x] 5.4 Add a pure slide path to `skeleton/src/console/transition.ts`
    - Export `slidePath(progress, shelf, slot)`: first pull the spine 4 art px out of the shelf, then move it into the slot; integer art px; no brightness change
    - Keep `Transition`, `TransitionView`, `createTransition` and every timing constant unchanged; the reduced-motion fade stays <= 0.5 s
    - _Requirements: 8.1, 8.2, 15.2_
  - [x] 5.5 Write unit tests in `tests/unit/transition.test.ts`
    - `slidePath` starts at the shelf rect, reaches 4 px out, ends at the slot, stays integer; `createTransition` uses `fade` under reduced motion with `FADE_DURATION_MS <= MAX_FADE_MS` and ends once; `skip` fires the end callback once
    - _Requirements: 8.1, 8.2, 14.1_

- [x] 6. Public API and boundary guards
  - [x] 6.1 Export the art modules from `skeleton/src/index.ts`
    - Named exports from `palette`, `font`, `sprites`, `layout`, `motion` (with their types); no name collisions; do not export `texture-factory` or `heading-blitter`; no static Phaser import
    - _Requirements: 15.6_
  - [x] 6.2 Write invariant test in `tests/invariants/art-boundary.test.ts`
    - Files in `skeleton/src/console/art/` import no `phaser` and use no DOM globals; `index.ts` exports `PALETTE`, `computeLayout`, `wrapText`, `rasterizeText`, `SPRITES`, `GHOST`, `frameAt` and does not reference `texture-factory` or `heading-blitter`; `"KIRO-8"` appears in no `.ts` file under `skeleton/src/` or `apps/` except `skeleton/src/console/brand.ts`
    - _Requirements: 1.3, 15.5, 15.6_

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck` and `npx vitest run`; every pre-existing test still passes unchanged.
  - _Requirements: 15.4_

- [x] 8. Texture factory
  - [x] 8.1 Implement `skeleton/src/console/texture-factory.ts`
    - `registerArt(scene, highContrast)` registers every static sprite, ghost frame and label sprite via `scene.textures.generate(key, { data, palette, pixelWidth: 1 })` using `spriteTextureData`; HC textures get their own keys
    - `textTexture(scene, text, color, scale)` from `rasterizeText`, cached by `${text}|${color}|${scale}`; both check `scene.textures.exists(key)` and reuse
    - Only `import type` from Phaser; not exported from `index.ts`
    - _Requirements: 1.2, 1.3, 12.1_
  - [x] 8.2 Write unit tests in `tests/unit/texture-factory.test.ts`
    - Use a fake scene `{ textures: { exists, generate } }` (no Phaser loaded): every sprite key registered once, second call generates nothing, text keys cached, HC keys distinct
    - _Requirements: 1.2, 1.3_

- [x] 9. Screenshot harness
  - [x] 9.1 Write `scripts/screenshots.mjs`
    - Read `SK_CHROMIUM_PATH` and `SK_PLAYWRIGHT_CORE` from the environment and exit with a clear message when either is missing; set `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`; launch with `executablePath`; never install a browser, package or global tool; no machine-specific path in the file
    - Start the Vite dev server through Vite's Node API on a free port and close it at the end, so one run finishes on its own
    - Flags: `--viewports` (default `1280x720,1920x1080,390x844,844x390`; phones at dpr 3), `--modes` (`normal,high-contrast,reduced-motion`), `--screens` (`home,highlight,insert,playing,completion,summary,panel,debug`), `--games` (`ghost-hop,candle-keeper,music-box`), `--copy-to <dir under docs/kiro-log/>`
    - Build settings links with `encodeConsoleSettings` loaded through `ssrLoadModule` (high contrast, reduced motion, low repetition target); also emulate `prefers-reduced-motion` in reduced-motion mode; drive screens with one key and clicks on the DOM buttons; capture `insert` mid-transition; capture the open panel in scroll steps down to the bottom
    - Write `.screenshots/<screen>[-<game>]-<w>x<h>-<mode>.png` and print the list
    - Run it once now for the full matrix and copy a few "before" images into `docs/kiro-log/`
    - Do not add it to `package.json`, the Vite pages or the build
    - _Requirements: 16.1, 16.2, 16.4_
  - [x] 9.2 Add `.screenshots/` to `.gitignore`
    - Keep `node_modules` and `dist`; never ignore `.kiro`
    - _Requirements: 16.3_
  - [x] 9.3 Write invariant test in `tests/invariants/screenshot-harness.test.ts`
    - `package.json` has no `playwright` or `playwright-core` dependency and no script running the harness; `.gitignore` has `.screenshots/` and no line matching `.kiro`; the script reads both env variables and contains no absolute home or cache path and no install command; `findPages` returns no page under `scripts/`
    - _Requirements: 16.1, 16.3_

- [x] 10. Phaser host scaling and CRT
  - [x] 10.1 Rework sizing and camera in `skeleton/src/console/phaser-host.ts`
    - Game internal size = `artWidth x artHeight` from `computeLayout`; `pixelArt: true`; Phaser zoom = `prescale`; canvas CSS size = `canvasCssWidth x canvasCssHeight`, centred; `image-rendering: pixelated` for `nearest`, `auto` for `linear`; recompute on resize
    - Letterbox shows the wall tile: build a small data-URL pattern from the wall sprite and set it as the page background
    - Game camera viewport = `regions.tvScreen` in art px at zoom 1, `centerOn(160, 120)`, bounds 320x240; remove `cam.setBackgroundColor(0x000000)` (default `indigoDeep` only when a game sets none)
    - In `index.html` and `apps/*/index.html`: `indigoDeep` page background fallback and `image-rendering: pixelated` on the canvas
    - Keep `PhaserHost`, `MountOptions` and `createPhaserHost` unchanged
    - Screenshot review: `--screens=home,playing --games=ghost-hop --modes=normal`, all four viewports; check fill >= 95%, wall-tile letterbox, crisp equal pixels and no blur at integer fits (console art is redrawn in task 11, so misplaced console art is expected here)
    - _Requirements: 5.4, 5.5, 5.6, 5.7, 12.2, 15.2_
  - [x] 10.2 Redraw the CRT overlay on the art grid in `skeleton/src/console/phaser-host.ts`
    - 1-art-px scanlines at a constant low alpha, pixel-stepped corner curvature, a diagonal glass highlight and the reflected moon, all inside `tvScreen`; drawn once per layout or mode change, no tween, no flicker
    - Draw nothing in high contrast
    - Screenshot review: `--screens=playing --modes=normal,high-contrast`, viewports 1280x720 and 390x844; check game text stays readable under the overlay and HC shows no overlay
    - _Requirements: 2.5, 9.1, 9.2, 9.3, 14.1_

- [x] 11. Console scene rewrite on the art grid
  - [x] 11.1 Draw the room and the TV in `skeleton/src/console/console-scene.ts`
    - Replace the 1280x720 design space with `computeLayout`, recomputed on resize; call `registerArt` once; read every rect from the layout
    - Draw the dithered wall, window with moon, lamp glow, rug, TV cabinet with rabbit ears and the transparent TV hole; the `KIRO-8` brand plate from `CONSOLE_BRAND` via `textTexture` (gold on ink); the `notice` text in the body font at >= 16 CSS px
    - `getTvViewport()` reports the TV rect in art px plus `cssPerArt`; align the CRT reflected moon with the window moon
    - Swap to `HIGH_CONTRAST` colours in HC mode; body text only uses `TEXT_PAIRS`; idle animation via `frameAt` (static under reduced motion)
    - Keep `ConsoleSceneProps`, every `set*` setter, `skipTransition()` and the layering
    - Screenshot review: `--screens=home`, all four viewports, all three modes
    - _Requirements: 1.1, 1.3, 2.4, 2.5, 3.4, 6.4, 7.1, 9.1, 14.1, 14.2, 15.2_
  - [x] 11.2 Draw the bookcase, highlight, caption and console strip in `skeleton/src/console/console-scene.ts`
    - Spines on `cartridgeSlots(shelf.length)` with `labelArtSprite(labelArt)` and `labelColors`; the highlighted spine slides 4 art px out with a `gold` frame and a 2-frame ghost pointer (<= 2 Hz, static under reduced motion)
    - Highlighted localized title on the `caption` plate, wrapped with `wrapText` within 2 lines
    - Console strip with EJECT, LED, slot and hatch on one baseline
    - DOM `<button>` overlay placed with `toCssRect`; accessible name = localized title and therapy goal; >= 44 CSS px; Tab order with a visible focus outline
    - Screenshot review: `--screens=home,highlight`, all four viewports, all three modes; check the highlight, caption wrap and button outlines
    - _Requirements: 1.5, 4.4, 6.2, 6.4, 7.2, 7.3, 7.4, 7.5, 8.5, 14.3, 14.4, 14.5_
  - [x] 11.3 Draw the TV dialog and the insert transition in `skeleton/src/console/console-scene.ts`
    - `TransitionView.drawSlide` moves the cartridge sprite along `slidePath` from its spine into the slot; `drawFade` keeps the <= 0.5 s fade under reduced motion; insert title on the TV in `kiro8`
    - Completion message in a 16-bit dialog box on the TV (`dialog` rect), wrapped within 4 lines; choice buttons on their layout rects with DOM buttons and focus outlines
    - Summary: labels in `kiro8`, repetitions, active time and longest hold numbers in the body font at >= 16 CSS px, each row within 1 line
    - Screenshot review: `--screens=insert,completion,summary`, all four viewports, all three modes
    - _Requirements: 3.4, 4.4, 8.1, 8.2, 8.3, 8.4, 14.1, 14.2, 14.5_

- [x] 12. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck` and `npx vitest run`; every existing test still passes unchanged.

- [x] 13. Therapist panel restyle
  - [x] 13.1 Implement `skeleton/src/console/heading-blitter.ts`
    - Pure `headingPixels(text, token, highContrast, scale)` returning width, height and RGBA bytes from `rasterizeText` and the palette
    - DOM `createPixelHeading(text, options)` returning a `<canvas aria-hidden="true">` (`image-rendering: pixelated`) next to a visually hidden `<span>` with the real text; redraw only when text or language changes; no DOM access at module load
    - _Requirements: 3.4, 10.2_
  - [x] 13.2 Write unit tests in `tests/unit/heading-blitter.test.ts`
    - `headingPixels` size equals `measureText(text) * scale` by `GLYPH_H * scale`; ink pixels use the token colour; clear pixels are transparent; HC colours in HC mode
    - _Requirements: 10.2_
  - [x] 13.3 Restyle the panel window, headings and controls in `skeleton/src/console/therapist-panel-view.ts`
    - CSS from `paletteCssVariables`: `ink` border, `lavender` bevel, `indigoDeep` fill, hard 2 px `ink` offset shadow with no blur
    - Headings and button captions via `createPixelHeading`; descriptions and numbers in `"Trebuchet MS", "Segoe UI", system-ui, sans-serif` at >= 16 px with tabular numbers
    - Pixel slider track with a `pumpkin` knob; pixel on/off switches; full-screen sheet below 480 px; HC and reduced-motion rules as today; visible focus outline
    - Keep the DOM structure, focus trap, 44 px targets, slots and the `panel-reducer` contract; existing panel tests pass
    - Screenshot review: `--screens=panel`, all four viewports, all three modes
    - _Requirements: 2.5, 10.1, 10.2, 10.3, 10.4, 10.5, 14.5_
  - [x] 13.4 Restyle the calibration, link and test area in `skeleton/src/console/panel-calibration-view.ts` and `skeleton/src/console/panel-link-view.ts`
    - Same tokens, pixel headings, body font, pixel meter and buttons; keep handles, props and 7:1 text pairs
    - Screenshot review: `--screens=panel` (scroll steps covering calibration, link and test area), all four viewports, all three modes
    - _Requirements: 10.1, 10.2, 10.3, 10.5_

- [x] 14. Restyle the debug page in `debug.html` and `debug.ts`
  - Use `paletteCssVariables` and the body font; draw headings with `rasterizeText` onto small pixelated canvases (with real text for screen readers); import only from the public API
  - Keep every behaviour, element id and the no-network and no-storage rules
  - Screenshot review: `--screens=debug --modes=normal`, all four viewports
  - _Requirements: 11.1, 11.2_

- [x] 15. Restyle Ghost Hop in `apps/ghost-hop/scene.ts`
  - Register textures with `spriteTextureData` from the public API; gravestones in a row, the `GHOST` hop animation on each press, idle frame otherwise; pixel progress bar; own camera background; the scene cannot see reduced motion, so idle motion stays slow and within the flash limit
  - Keep `GameSceneCtor`, render only, no input; do not touch `logic.ts`
  - Screenshot review: `--screens=playing,completion --games=ghost-hop`, all four viewports, all three modes
  - _Requirements: 1.4, 12.1, 12.2, 12.3, 14.1_

- [x] 16. Restyle Candle Keeper in `apps/candle-keeper/scene.ts`
  - Same world as Ghost Hop: the `GHOST` carry animation with the candle, lanterns, a gentle wind cue, pixel progress bar; own backdrop now visible through the TV
  - Keep `GameSceneCtor`, render only, no input; do not touch `logic.ts`
  - Screenshot review: `--screens=playing,completion --games=candle-keeper`, all four viewports, all three modes
  - _Requirements: 1.4, 12.1, 12.2, 12.3, 14.1_

- [x] 17. Restyle Music Box in `apps/music-box/scene.ts`
  - Music box sprite that winds one step per repetition, rising notes, pixel progress bar, own camera background
  - Keep `GameSceneCtor`, render only, no input; do not touch `logic.ts`
  - Screenshot review: `--screens=playing,completion --games=music-box`, all four viewports, all three modes
  - _Requirements: 12.1, 12.2, 12.3, 14.1_

- [x] 18. Design-system steering file
  - [x] 18.1 Write `.kiro/steering/design-system.md`
    - Front matter `inclusion: fileMatch` with `fileMatchPattern: ["apps/**", "skeleton/src/console/**", "index.html", "debug.html"]`
    - Palette with hex and the HC set; one grid and integer prescale rule; `kiro8` cell, coverage and body-font split; sprite rules; motion and flash limits; reduced motion; sound style; the friendly-ghost description
    - _Requirements: 13.1, 13.2_
  - [x] 18.2 Write unit test in `tests/unit/design-system-steering.test.ts`
    - Front matter and all four patterns present; every `PALETTE` and `HIGH_CONTRAST` hex appears in the file; `GLYPH_W` and `GLYPH_H` values match the text
    - _Requirements: 13.1, 13.2_

- [x] 19. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run typecheck`, `npx vitest run` and `npm run build`; run the full screenshot matrix once and copy selected before/after pairs into `docs/kiro-log/`.
  - _Requirements: 15.4, 16.2, 16.4_

## Notes

- All test sub-tasks are required. Each sits right after the code it tests.
- Each property has its own test file, so property tests can run in parallel waves. This refines the design's per-group file list without changing any property.
- Property tests use fast-check with at least 100 runs and start with `// Feature: retro-redesign, Property N: <title>` and `// **Validates: Requirements X.Y**`.
- Tests never import Phaser. `texture-factory.ts` uses only `import type` from Phaser, so its test runs against a fake scene.
- `console-scene.ts` is edited only by 11.1, 11.2 and 11.3, each in its own wave. `phaser-host.ts` is edited only by 10.1 and 10.2, in separate waves.
- Game scenes cannot see high contrast or reduced motion through `GameSceneCtor`; this plan keeps that contract and does not add the flags.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "5.1", "5.4"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.1", "3.1", "5.2", "5.3", "5.5"] },
    { "id": 2, "tasks": ["2.2", "3.2", "3.3", "4.1"] },
    { "id": 3, "tasks": ["2.3", "2.4", "2.5", "2.6", "2.7", "4.2", "4.3", "4.4", "4.5", "4.6", "4.7"] },
    { "id": 4, "tasks": ["6.1"] },
    { "id": 5, "tasks": ["6.2"] },
    { "id": 6, "tasks": ["7"] },
    { "id": 7, "tasks": ["8.1", "9.1", "9.2"] },
    { "id": 8, "tasks": ["8.2", "9.3"] },
    { "id": 9, "tasks": ["10.1"] },
    { "id": 10, "tasks": ["10.2"] },
    { "id": 11, "tasks": ["11.1"] },
    { "id": 12, "tasks": ["11.2"] },
    { "id": 13, "tasks": ["11.3"] },
    { "id": 14, "tasks": ["12"] },
    { "id": 15, "tasks": ["13.1", "14", "15", "16", "17"] },
    { "id": 16, "tasks": ["13.2", "13.3"] },
    { "id": 17, "tasks": ["13.4"] },
    { "id": 18, "tasks": ["18.1"] },
    { "id": 19, "tasks": ["18.2"] },
    { "id": 20, "tasks": ["19"] }
  ]
}
```

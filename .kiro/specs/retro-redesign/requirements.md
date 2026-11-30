# Requirements Document

## Introduction

Skeleton Key works end to end but does not yet look like a retro console. This feature is a visual overhaul that applies one deliberate 16-bit art direction — "Moonlit playroom" — to the console, the games, the therapist panel and the debug page, and adds a real phone-portrait layout. The work is organised as a pure design-token layer (palette, pixel font, sprite data, a layout function and motion tables) with thin Phaser-side and DOM-side renderers that consume it, so the visual math stays unit- and property-testable.

The overhaul changes only presentation. It does not change the signal pipeline, the shell flow, the settings codec or store, the session tracker, the i18n string keys, or the module boundaries from the three implemented specs. Every public interface the console flow depends on keeps its shape, and every existing test keeps passing while new tests are added.

This feature supports exercises set by a therapist. It is not a medical device.

## Glossary

- **Console**: The whole browser shell: wall, window, lamp, TV, bookcase, console strip, EJECT button and hatch.
- **Art_Tokens**: The pure modules under `skeleton/src/console/art/` (`palette.ts`, `font.ts`, `sprites.ts`, `layout.ts`, `motion.ts`). They import neither Phaser nor the DOM.
- **Palette**: The Art_Tokens module that defines the 16 colours, the high-contrast set, and contrast-ratio helpers.
- **Pixel_Font**: The Art_Tokens `kiro8` font: an 8-wide by 10-tall monospaced glyph set with measurement helpers.
- **Text_Wrapper**: The pure `wrapText` function that breaks a string into lines that fit a given art-pixel width at a given glyph scale.
- **Sprite_Kit**: The Art_Tokens sprite data: named static sprites, ghost animation frames and the sprite-to-palette map.
- **Layout_Engine**: The pure `computeLayout` function that decides orientation, art size, prescale, display scale, filtering mode, glyph scale and every region rectangle.
- **Console_Scene**: The Phaser scene that renders the Console from the Art_Tokens. It renders only and never reads game input.
- **Phaser_Host**: The module that sizes the game canvas, sets the Phaser zoom and filtering, places the camera and hosts the CRT_Overlay.
- **CRT_Overlay**: The Phaser overlay that draws scanlines, corner curvature, a glass highlight and the reflected moon over the TV screen.
- **Therapist_Panel**: The DOM therapist settings panel, restyled to the 16-bit menu window.
- **Debug_Page**: The standalone debug page, restyled to the shared design tokens.
- **Game_Scene**: The Phaser `scene.ts` of a game, restyled to render with the Sprite_Kit. Its `logic.ts` is pure and unchanged.
- **Design_System_Steering**: The steering file `.kiro/steering/design-system.md` added so later game specs inherit the look.
- **Screenshot_Script**: The dev-only `scripts/screenshots.mjs` used for visual verification.
- **Manifest**: The `cartridge.json` of an app, with `title` {en, pl}, `therapyGoal` {en, pl}, `labelColors` and `labelArt`.
- **High_Contrast_Mode**: The mode in which the Palette collapses to the 4-colour high-contrast set and the CRT_Overlay is off.
- **Reduced_Motion_Mode**: The mode in which idle animation stops and the insert transition becomes a fade of at most 0.5 seconds.
- **CONSOLE_BRAND**: The single constant holding the brand text "KIRO-8".
- **cssPerArt**: The ratio of displayed canvas CSS size to art size; the factor that converts art pixels to CSS pixels.
- **GLYPH_H**: The Pixel_Font cell height in art pixels (10).
- **GLYPH_W**: The Pixel_Font cell width in art pixels (8).

## Requirements

### Requirement 1: Pixel art direction and brand

**User Story:** As a child, I want a friendly, hand-drawn console, so that the screen feels like a cosy night-time playroom.

#### Acceptance Criteria

1. THE Console SHALL render all art as original pixel art in the Moonlit Playroom direction with no third-party trademarks and no resemblance to a Nintendo console.
2. WHERE a sprite is drawn, THE Sprite_Kit SHALL define it as rectangular rows of equal length in which every character is either transparent or a Palette token.
3. THE Console SHALL render the brand text from the single CONSOLE_BRAND constant using the Pixel_Font.
4. THE Sprite_Kit SHALL provide the friendly ghost with idle, hop and carry animations, each having 2 to 4 equal-size frames.
5. IF a Manifest supplies an unknown or missing `labelArt`, THEN THE Sprite_Kit SHALL return a default cartridge-spine sprite.

### Requirement 2: Palette and high contrast

**User Story:** As a therapist, I want strong, consistent colours, so that the screen stays readable for every child.

#### Acceptance Criteria

1. THE Palette SHALL define exactly 16 distinct colours, each as a `#rrggbb` string.
2. THE Palette SHALL define a high-contrast colour for every Palette token.
3. THE Palette SHALL render each material as a shadow, mid and light ramp outlined in the `ink` token.
4. WHERE body text is drawn on a background, THE Console SHALL use a text-and-background colour pair whose contrast ratio is at least 7:1.
5. WHILE High_Contrast_Mode is active, THE Console SHALL use the 4-colour high-contrast set, keep every text-and-background pair at a contrast ratio of at least 7:1, and draw no CRT_Overlay.

### Requirement 3: Pixel font and readable text

**User Story:** As a child, I want crisp readable lettering, so that I can tell the games apart.

#### Acceptance Criteria

1. THE Pixel_Font SHALL define a glyph for `A`–`Z`, `a`–`z`, `0`–`9`, space, the Polish letters `ą ć ę ł ń ó ś ź ż` and their capitals, and the punctuation `! % ( ) , - . / : ?` and the apostrophe.
2. THE Pixel_Font SHALL compute `measureText(text)` as `text length * GLYPH_W` and SHALL keep measurement additive, so `measureText(a + b)` equals `measureText(a) + measureText(b)`.
3. THE Pixel_Font SHALL store each glyph as exactly GLYPH_H rows, each of length GLYPH_W.
4. THE Console SHALL render headings, labels and button captions in the Pixel_Font, and render descriptions, numbers and the not-a-medical-device note in the body font at a size of at least 16 CSS pixels.
5. THE Console SHALL set the Pixel_Font glyph scale to the smallest integer F for which `GLYPH_H * F * cssPerArt` is at least 16, so heading cell height is at least 16 CSS pixels.
6. THE Pixel_Font SHALL provide a glyph for every character used in the English and Polish i18n strings after placeholder substitution, and for every Manifest `title` and `therapyGoal` in both languages.

### Requirement 4: Word wrapping

**User Story:** As a therapist, I want long titles and messages to wrap cleanly, so that text never spills out of its box.

#### Acceptance Criteria

1. WHEN text is wrapped, THE Text_Wrapper SHALL break lines on spaces so that each returned line fits within the given maximum art-pixel width at the given glyph scale.
2. IF a single word is wider than the maximum width, THEN THE Text_Wrapper SHALL split that word by characters so that each piece fits within the maximum width.
3. THE Text_Wrapper SHALL preserve the original word order and SHALL preserve every non-space character of the input.
4. THE Console SHALL wrap the highlighted cartridge title onto the caption plate within 2 lines, the TV completion dialog within 4 lines, and each summary row within 1 line, for every Manifest `title` and `therapyGoal` and every completion, summary, caption and insert string in English and Polish, at every supported viewport.

### Requirement 5: Flexible art grid and scaling

**User Story:** As a parent, I want the console to fill my browser window and my phone, so that nothing is tiny or blurry.

#### Acceptance Criteria

1. THE Layout_Engine SHALL select landscape orientation when `cssWidth` is at least `cssHeight`, and portrait orientation otherwise.
2. THE Layout_Engine SHALL choose an art size within landscape 640–800 by 320–400 art pixels or portrait 360–400 by 640–800 art pixels, setting the short side to its minimum and stretching the long side to match the viewport aspect ratio.
3. THE Layout_Engine SHALL size the TV screen region at exactly 320 by 240 art pixels at every art size.
4. THE Layout_Engine SHALL return a prescale that is an integer of at least 1.
5. WHEN the fit scale is within 3% of an integer of at least 1, THE Layout_Engine SHALL set the prescale to that integer and set the filtering to nearest-neighbour.
6. IF the fit scale is not within 3% of an integer, THEN THE Layout_Engine SHALL set the prescale to the ceiling of the fit scale and set the filtering to linear with the canvas displayed at the fitted size.
7. THE Layout_Engine SHALL size the displayed canvas to fill at least 95% of the limiting viewport dimension while preserving the art aspect ratio so that every art pixel has equal size.
8. IF the viewport size is non-positive or non-finite, THEN THE Layout_Engine SHALL return a usable landscape layout with a prescale of at least 1.

### Requirement 6: Region layout for landscape and portrait

**User Story:** As a child, I want every part of the console in a sensible place, so that the TV, shelf and buttons are easy to find.

#### Acceptance Criteria

1. THE Layout_Engine SHALL place every region rectangle fully within the art canvas bounds.
2. THE Layout_Engine SHALL place up to 12 cartridge spine rectangles on a fixed bookcase grid of up to 6 spines per shelf.
3. THE Layout_Engine SHALL keep all interactive rectangles pairwise non-overlapping.
4. THE Console_Scene SHALL read every drawing rectangle and every DOM-button rectangle from the Layout_Engine.

### Requirement 7: Console home screen and bookcase

**User Story:** As a child, I want to see the room and choose a game, so that I can start playing with one signal.

#### Acceptance Criteria

1. WHEN the Console shows the Home screen, THE Console_Scene SHALL draw the Moonlit Playroom with the wall, the window and moon, the lamp, the TV cabinet with antennas, the console strip and the bookcase.
2. THE Console_Scene SHALL draw each cartridge as a book-like spine that shows its `labelArt` sprite and its `labelColors`.
3. WHILE a cartridge is highlighted, THE Console_Scene SHALL slide that spine 4 art pixels out of the shelf, frame it in the `gold` token, and draw the localized title of that cartridge on the caption plate.
4. THE Console_Scene SHALL set each cartridge DOM button's accessible name to the localized title and therapy goal of that cartridge.
5. WHEN an app folder with a valid Manifest is added, THE Console_Scene SHALL place that cartridge in the next free spine slot with no change to console code.

### Requirement 8: Insert, TV output, completion and summary

**User Story:** As a child, I want the cartridge to slide in and the TV to show my progress, so that playing feels like a real console.

#### Acceptance Criteria

1. WHILE the insert transition plays, THE Console_Scene SHALL slide a cartridge sprite out of the shelf and into the slot.
2. WHERE Reduced_Motion_Mode is active, THE Console_Scene SHALL replace the insert slide with a fade of at most 0.5 seconds.
3. WHEN a game reports completion, THE Console_Scene SHALL draw the completion message in a 16-bit dialog box on the TV screen using wrapped Pixel_Font text.
4. WHEN the Summary screen is shown, THE Console_Scene SHALL draw the repetition count, the active time and the longest hold with localized labels.
5. THE Console_Scene SHALL draw the EJECT button and the hatch on the console strip.

### Requirement 9: CRT overlay

**User Story:** As a child, I want the TV to glow like an old set, so that the game feels warm and real.

#### Acceptance Criteria

1. WHILE a game plays and High_Contrast_Mode is off, THE CRT_Overlay SHALL draw scanlines, pixel-stepped corner curvature, a diagonal glass highlight and the reflected moon on the art grid.
2. WHILE High_Contrast_Mode is active, THE CRT_Overlay SHALL draw nothing.
3. THE CRT_Overlay SHALL keep game text readable and SHALL hold a steady brightness with no flicker.

### Requirement 10: Therapist panel restyle

**User Story:** As a therapist, I want the settings panel to match the console, so that the whole product feels like one piece.

#### Acceptance Criteria

1. THE Therapist_Panel SHALL render as a 16-bit menu window with an `ink` border, a `lavender` bevel, an `indigoDeep` fill and a hard 2-pixel `ink` offset shadow with no blur.
2. THE Therapist_Panel SHALL render headings and button captions in the Pixel_Font, and render descriptions and numbers in the body font at a size of at least 16 CSS pixels.
3. THE Therapist_Panel SHALL render each slider with a pixel track and a `pumpkin` knob and render each switch as a pixel on/off control.
4. WHERE the viewport width is below 480 CSS pixels, THE Therapist_Panel SHALL present as a full-screen sheet.
5. THE Therapist_Panel SHALL keep its existing DOM structure, focus trap, 44-pixel targets and panel-reducer contract.

### Requirement 11: Debug page restyle

**User Story:** As a developer, I want the debug page to use the same look, so that it reads as the same product.

#### Acceptance Criteria

1. THE Debug_Page SHALL use the shared design tokens for its palette, Pixel_Font headings and body font.
2. THE Debug_Page SHALL keep its existing behaviour.

### Requirement 12: Game scenes with the sprite kit

**User Story:** As a child, I want the games to use the same friendly ghost and style, so that every game feels part of the same world.

#### Acceptance Criteria

1. THE Game_Scene SHALL render using the shared Sprite_Kit, including the ghost hop and carry animations, the music box wind and a pixel progress bar.
2. THE Game_Scene SHALL set its own camera background.
3. THE Game_Scene SHALL leave its `logic.ts` module unchanged.

### Requirement 13: Design-system steering file

**User Story:** As a developer, I want a shared design-system document, so that later game specs inherit the same look.

#### Acceptance Criteria

1. THE Design_System_Steering SHALL exist at `.kiro/steering/design-system.md` with file-match inclusion covering `apps/**`, `skeleton/src/console/**`, `index.html` and `debug.html`.
2. THE Design_System_Steering SHALL document the palette and high-contrast set, the one-grid and integer-prescale rule, the Pixel_Font coverage and body-font split, the sprite rules, the motion and flash-rate limits, the reduced-motion behaviour, the sound style and the friendly-ghost description.

### Requirement 14: Accessibility and safety

**User Story:** As a therapist, I want the console to be safe and reachable for every child, so that it supports exercises without harm.

#### Acceptance Criteria

1. THE Console SHALL change the brightness of any element at most 3 times per second, including TV static, warm-up, highlight, LED, lamp and progress meter.
2. WHILE Reduced_Motion_Mode is active, THE Console SHALL hold idle animation on a single static frame and replace the insert slide with a fade of at most 0.5 seconds.
3. WHEN the viewport is 1280 by 720 CSS pixels, THE Console SHALL size each cartridge slot and the EJECT button at least 96 by 96 CSS pixels and the hatch at least 48 by 48 CSS pixels.
4. THE Console SHALL size every interactive rectangle at least 44 by 44 CSS pixels and keep the Pixel_Font cell height at least 16 CSS pixels at every supported viewport.
5. THE Console SHALL keep every interactive element reachable by the Tab key with a visible focus outline.

### Requirement 15: Preserved behaviour

**User Story:** As a developer, I want the overhaul to touch only presentation, so that the proven pipeline and tests stay intact.

#### Acceptance Criteria

1. THE feature SHALL leave the signal pipeline, the shell flow, the settings codec and store, the session tracker and the i18n string keys unchanged.
2. THE feature SHALL keep the shape of every public interface the console flow depends on, including `ConsoleSceneProps`, the Console_Scene state setters, `PhaserHost`, `TherapistPanelView` and `Transition`.
3. THE feature SHALL keep `console-controller.ts` and `boot.ts` unmodified.
4. THE feature SHALL keep every existing test passing and SHALL add new tests under `tests/unit`, `tests/property` and `tests/invariants`.
5. THE Art_Tokens modules SHALL remain free of Phaser imports and DOM imports.
6. THE public API at `skeleton/src/index.ts` SHALL export the pure Art_Tokens modules and SHALL remain free of static Phaser imports.

### Requirement 16: Visual verification

**User Story:** As a developer, I want a safe screenshot tool, so that I can judge the look without committing machine-specific paths or shipping a browser.

#### Acceptance Criteria

1. THE Screenshot_Script SHALL read the Chromium executable path and the `playwright-core` module path from environment variables, and SHALL stay out of the build and out of the project dependencies.
2. THE Screenshot_Script SHALL write screenshots to a git-ignored `.screenshots/` folder and SHALL allow selected before and after images to be copied into `docs/kiro-log/`.
3. THE repository `.gitignore` SHALL ignore `.screenshots/` and SHALL NOT ignore `.kiro`.
4. THE visual verification SHALL capture the viewports 1280x720, 1920x1080, 390x844 and 844x390, each in normal, high-contrast and reduced-motion modes, across the home, highlight, insert, playing, completion, summary and open-panel screens.

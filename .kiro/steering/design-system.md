---
inclusion: fileMatch
fileMatchPattern: ["apps/**", "skeleton/src/console/**", "skeleton/src/art/**", "index.html", "debug.html"]
---

# Design system

"Moonlit playroom": a child's room at night, drawn like a 16-bit console adventure game. Indigo wall, a tall curtained window with a friendly moon, a warm lamp, a wood CRT TV with rabbit-ear antennas, a lilac-and-cream 16-bit console with a pumpkin power LED, cartridges standing on a wooden wall shelf. The glowing TV is the one bold thing. Everything around it stays quiet. The same room has a sunny day look (see "Day and night").

The source of truth is `skeleton/src/console/art/`: `palette.ts`, `font.ts`, `sprites.ts`, `layout.ts`, `motion.ts`. These modules are pure (no Phaser, no DOM). Apps reach them only through `skeleton/src/index.ts`. Change a value there, not in a scene.

The source of truth for game art is `skeleton/src/art/`: `game-palette.ts`, `ghost.ts`, `night-world.ts`, `scene-layout.ts`. Same rules: pure, reached through `skeleton/src/index.ts`, changed there and not in a scene. See "Game art".

## Palette
- The console uses only these 16 tokens (`PALETTE`). Game scenes may also use the game palette (see "Game art"). Never write a raw hex in a scene or view. Use `PALETTE`, `hexOf(token, highContrast)` or `toInt(token, highContrast)`. DOM CSS uses `var(--sk-<token>)` from `paletteCssVariables`.
- `ink` is the darkest colour and every outline. Never pure black outside high contrast.

| Token | Hex | Role | High contrast |
|---|---|---|---|
| `ink` | `#170e2b` | every outline; text on light | `#000000` |
| `indigoDeep` | `#261b52` | wall shadow; panel fill; TV-off screen | `#000000` |
| `indigo` | `#3a3486` | wall mid | `#000000` |
| `dusk` | `#5560b4` | wall light; night-sky dither; ghost shadow | `#000000` |
| `periwinkle` | `#8f9de6` | sky sparkle; focus glow | `#ffff00` |
| `plum` | `#5c2b66` | console shadow; label backing | `#000000` |
| `lilac` | `#a67fd0` | console mid | `#000000` |
| `lavender` | `#d8c6f4` | console light; panel bevel | `#ffffff` |
| `cream` | `#fff3cf` | moon; ghost body; paper; text on dark | `#ffffff` |
| `gold` | `#ffd54f` | candle; highlight frame; lamp glow | `#ffff00` |
| `pumpkin` | `#ff8f2e` | pumpkin; power LED; slider knob; primary accent | `#ff8f2e` |
| `ember` | `#b9481c` | pumpkin and warm shadow | `#000000` |
| `mint` | `#a3f2d4` | ghost body; success | `#ffffff` |
| `wood` | `#7a462c` | bookcase and TV veneer mid | `#000000` |
| `woodDark` | `#3f2319` | wood shadow | `#000000` |
| `woodLight` | `#b8763f` | wood highlight | `#ffffff` |

- High contrast (`HC_COLOURS`) has 4 colours: `hcBg` `#000000` (backgrounds, fills), `hcInk` `#ffffff` (outlines on fills, body text, controls), `hcAccent` `#ffff00` (highlight, selected state), `hcWarn` `#ff8f2e` (the one notice colour). Every token collapses as in the table (`HIGH_CONTRAST`).
- Body text uses a pair from `TEXT_PAIRS`. Each is at least 7:1 in both modes. Decorative pixels may use any pair.
- Material ramps (`MATERIAL_RAMPS`, shadow -> mid -> light, outline `ink`): wall `indigoDeep` -> `indigo` -> `dusk`; console `plum` -> `lilac` -> `lavender`; wood `woodDark` -> `wood` -> `woodLight`; ghost `dusk` -> `mint` -> `cream`; glow `pumpkin` -> `gold` -> `cream`.

## Day and night
- `ConsoleSettings.theme` (`night` default, `day`; `theme=day` in the link; a panel choice and the day/night key on the wall) sets the look of the room, the page letterbox and every TV picture of the console. Games get it as `ViewSettings.theme`.
- Night is the cosy Halloween night above. Day: butter wallpaper, sunlight round the window, a blue sky with soft clouds and a smiling sun in the window, the lamp off (a cream shade), sunlit floor boards.
- The day colours are the room's only: `DAY_PALETTE` (`palette.ts`). The console, the cartridges, the dialogs and every outline keep the 16 tokens in both looks. The room raster stores the 16 tokens first and the day tokens after them (`ROOM_COLOURS`); use `roomHexOf(colour, highContrast)`.

| Token | Hex | Role |
|---|---|---|
| `dayWallDeep` | `#c98f5e` | skirting shade; wallpaper shadow |
| `dayWallShade` | `#eac288` | wallpaper stripe |
| `dayWall` | `#f8dfa6` | wallpaper |
| `dayWallLight` | `#fff0c4` | sunlit wall round the window |
| `daySkyDeep` | `#3d82d4` | sky zenith |
| `daySky` | `#76b5ec` | sky; the day TV glow |
| `daySkyLight` | `#bfe3fa` | horizon haze; cloud shade |
| `dayLeafDeep` | `#1f4d3a` | tree and hill shadow; the TV's day ground band |
| `dayLeaf` | `#4f9a55` | leaves and hills |
| `dayLeafLight` | `#a2d46c` | lit leaves |
| `dayFloor` | `#d29659` | sunlit floor boards |

- Day body-text pairs (`DAY_TEXT_PAIRS`, each >= 7:1): `cream` on `dayLeafDeep` (the purpose line), `ink` on `daySkyLight`, `ink` on `dayWall`. The insert title by day is `ink` with a `cream` emboss on the day sky.
- High contrast has one look (black, white, yellow); the window still shows the moon or the sun.

## One grid, integer scale
- One art grid for console, game and text. A game pixel and a console pixel are the same size.
- The TV screen, and every game, is exactly 320x240 art px at every art size.
- Art size flexes with the window: one side stays at its minimum, the other follows the window's aspect. Landscape: a 2:1 or wider window gives 640-800 wide x 320 tall; a 16:9 or 4:3 window gives 640 wide x 320-480 tall (1280x720 is 640x360, 1024x768 is 640x480). Portrait: a tall phone gives 360 wide x 640-800 tall; a tablet held upright gives 360-480 wide x 640 tall. So tablets show the whole room with no letterbox. Extra space goes to wall and floor, never to the TV screen.
- `computeLayout(viewport)` decides all scaling. Never scale by hand.
  - Fit within 3% above an integer >= 1: snap down to that integer, display nearest-neighbour (`image-rendering: pixelated`), re-choose the long side for that integer. The canvas never exceeds the window.
  - Otherwise: render at integer prescale `ceil(fit)` (Phaser `pixelArt: true`) and display at the fit with linear filtering (sharp bilinear), so every art pixel stays the same size.
  - Never nearest-neighbour at a non-integer scale.
- Every rect and drawn coordinate is a whole art px. Console rects come from `computeLayout`; do not hard-code positions.
- The letterbox around the canvas shows the wall tile, so the room continues past the edges.
- Interactive rects are at least 44 CSS px and never overlap. At a 1280x720 window, cartridge cells and End are at least 96 CSS px and the options key at least 48 CSS px.

## Text
- `kiro8` is our own pixel font, drawn in code in `font.ts`. Cell `GLYPH_W = 8` wide x `GLYPH_H = 10` tall, monospaced: 7 drawn columns + 1 blank column. Text width is `length * 8` art px.
- Cell rows: row 0 holds diacritic marks, cap height 6 (rows 1-6), rows 7-8 hold descenders and the ogonek, row 9 is padding.
- Coverage: `A`-`Z`, `a`-`z`, `0`-`9`, space, `ą ć ę ł ń ó ś ź ż`, `Ą Ć Ę Ł Ń Ó Ś Ź Ż`, `! % ( ) , - . / : ?` and the apostrophe. A string with any other character needs a new glyph first; the font-coverage property test checks every EN and PL string and every manifest title and goal.
- Glyph scale `F` is the smallest integer with `GLYPH_H * F * cssPerArt >= 16` (`layout.glyphScale`). Scale text only by whole numbers.
- Wrap with `wrapText(text, maxWidthArt, scale)` and stay inside `TEXT_LINE_BUDGET` (caption 2 lines, dialog 4, summary row 2). Never clip or shrink text.
- Pixel font for headings, labels and button captions. Body font for descriptions, numbers and the not-a-medical-device note: `"Trebuchet MS", "Segoe UI", system-ui, sans-serif`, at least 16 CSS px, `font-variant-numeric: tabular-nums` for values. No font files.
- DOM headings use `createPixelHeading` (pixel font on a small canvas, `image-rendering: pixelated`, hidden real text for screen readers).
- Sentence case everywhere. No all-caps labels. The only all-caps text is the console logo (`CONSOLE_BRAND` in `brand.ts`) and the "EN" / "PL" of the language key. On the console the logo is `gold` on an `ink` badge; on the TV games menu it is the small outlined logo (`paintLogo`: `gold` letters lit `cream` on their top edge and `pumpkin` in their lower third, a 2-px `ember` extrude, one `ink` outline).
- All UI text comes from i18n, in EN and PL.

## Pixel art
- Art is drawn in code as sprites. No image files.
- Format: `Sprite = { rows: string[] }`, one character per pixel. `.` or space is transparent; every other character is a key of `SPRITE_PALETTE`: `k` ink, `d` indigoDeep, `i` indigo, `u` dusk, `p` periwinkle, `q` plum, `l` lilac, `v` lavender, `c` cream, `g` gold, `o` pumpkin, `e` ember, `m` mint, `w` wood, `b` woodDark, `h` woodLight.
- Texture: `scene.textures.generate(key, { ...spriteTextureData(sprite, highContrast), pixelWidth: 1 })`. Keep separate keys per mode (the console's texture factory adds `:hc`). Console code uses `registerArt`, `spriteKey` and `textTexture` from `texture-factory.ts`.
- Readable silhouette first, detail second.
- One 1-px `ink` outline of a single thickness around every object.
- One light source: moonlight from the top-left. Light on the upper-left, mid in the body, shadow on the lower-right. No pillow shading.
- Each material uses its 3-tone ramp. No extra in-between tones.
- Ordered (Bayer) dithering for glows, the night sky and the wall: a regular dot grid or alternating steps, never random noise.
- No gradients, no anti-aliasing, no blur, no soft or alpha edges on sprites. Shadows are hard 1-px `ink` offsets.
- Few frames: 2-4 equal-size frames per animation. Frame 0 is the calm resting look.
- Cute and round, never scary. Nothing that resembles a real console or any trademarked character. No NES look.

## The friendly ghost
- The console ghost is `GHOST` in `sprites.ts`, 16x16, drawn by the therapist panel and as the ghost pointer. The TV pictures of the console (the insert title at 2x or 1x, the completion at 2x or 1x) and every game use the HD ghost (`HD_GHOST`, see "Game art"); none of them draws the 16x16 `GHOST`. A new game reuses it, never redraws it.
- Look: round dome head, wide body, three scalloped bumps at the hem, two big 2x2 `ink` eyes, one `pumpkin` cheek pixel under the left eye. No mouth, no teeth, no arms. Ramp `dusk` (shade, right side) -> `mint` (body) -> `cream` (lit upper-left), `ink` outline.
- Animations, 2 frames each:
  - `idle`: rest, then the hem lifts 1 px (a gentle float). Driven by `GHOST_IDLE_ANIM`, one change per second.
  - `hop`: in the air the body tapers to a narrow tail; on landing it squashes to a round bottom.
  - `carry`: holds a small candle (`gold` flame with a `pumpkin` core, `cream` wax, `ink` holder) at its right side; frame 1 lifts the candle 2 px.
- The shelf pointer is `ghostPointer` (10x10), a small ghost hand pointing at the highlighted cartridge.

## The console and the room
- The console (`buildStrip` in `layout.ts`, drawn by `console-scene.ts`) is a 16-bit console seen a little from above: rounded corners and one `ink` outline; a lit top deck (`cream` edge, `lavender` top, a `plum` crease) with the top-loading slot (a `plum` lip round an `ink` mouth; an inserted cartridge stands up out of it), and where the deck is deep enough a power slider and a vent grille; a `lilac` front lit on the left and shaded on the right; the four-colour stripe along the base; rubber feet where the floor shows.
- Three keys of one height in one row, each in a recessed well (`ink` rim, `plum` floor): End (`pumpkin` cap, `gold` lit edge, `ember` lip, the `kiro8` word "End" / "Zakończ", 7 cells wide where it fits; a little house, back to the games, on the big-screen strip; while there is nothing to end it rests as a quiet `lavender` cap with a `plum` word), big screen (`lavender` cap, `gold` while the setting is on, corner brackets) and options (`lavender` cap with a gear on the art grid: eight teeth, a ring, a hole; accessible name "Settings"). On a narrow phone, where the wider End key fills the key row, the brand badge sits on the deck right of the slot instead of the vent grille. Between them: the power LED in a bezel, the brand badge and two controller ports.
- Two wall keys, DOM-mirrored and >= 44 CSS: the day/night key, a rocker light switch on a `cream` wall plate (a sun on its top half, a moon on its lower half; the current half pressed in and lit, `gold` or `indigo`), and the language key ("EN" over "PL" in `kiro8`, the current language on `gold`, the other on `lavender`). Landscape: at the right end of the window band. Portrait: the language key top-left, the day/night key top-right.
- The window: a curtain rod with round finials and rings, two gathered `lilac` curtains in soft folds with `gold` tie-backs, a wooden casing with the depth of the wall (the reveal: shaded top, lit left, the lit stool), a sash (mullion and meeting rail with a brass lock), the sky outside with the moon or the sun over the neighbours' roof and round trees, two short dithered reflection streaks, a sill with its hard shadow. A phone held upright shows no window and no lamp; a string of pennants (`pumpkin`, `gold`, `mint`, `lilac`) hangs between its two wall keys instead.
- The lamp stands only at the right end of a landscape bookcase on a desktop or a tablet. The shelf holds only cartridges (one shelf for up to 6).
- The caption plaque: `cream` paper, one `ink` outline, a `lavender` inner rule with `gold` corner pins, a hard 2-px `ink` drop shadow, at least 8 art px of padding at the sides and 6 at the top and bottom; the title in `ink` one glyph scale larger than the goal where it fits, a dotted `lavender` rule, the goal star and the goal in `plum`.
- The TV games menu (Home; `tv-home-art.ts` paints its background, `art/tv-menu-layout.ts` places it): a painted sky (night: stars and a big smiling moon; day: clouds and a smiling sun) with hills, a cottage, round trees and little pumpkins; the outlined logo small (glyph scale 1) at the top; the title "Choose a game" in `kiro8` (`gold` with an `ember` shadow at night, `ink` with a `cream` emboss by day); a grid of big labelled cartridges (one row up to 3, then 2x2, 3x2, 4x2, 3x3, 4x3). Each game is a dark plate (`indigoDeep`, a lit `indigo` bevel, one outline, a hard 1-px shadow) with the cartridge and the game's name in the bold body font, `cream`, at least 16 CSS px; all cartridges one size, twice the shelf size where every cell has room. The highlighted game: a `plum` plate inside a 2-px `gold` frame (`hcAccent` in high contrast). Nothing on it moves; the flying ghost of the earlier start screen is gone.
- How do you want to play? (the TV after the insert): the question in `kiro8` (up to two lines) over the dithered screen glow, and big buttons side by side drawn like the TV's pixel buttons (`pumpkin` face, `gold` when marked; high contrast: white frame on black, yellow when marked). Each has its icon on a dark plate (`indigoDeep` with an `ink` outline), its name in `kiro8` and a short hint in the body font. The icons (`art/control-icons.ts`): a pointing hand (Tap), a face making a sound with waves (Voice), a tilting phone with an arrow (Move).
- The tutorial banner, over the bottom of a running game (or its top when the manifest says `tutorialAt: "top"`; at most half the TV): a `cream` paper plaque with one `ink` outline, a `lavender` inner rule and a hard 2-px `ink` shadow (high contrast: black with a 2-px white border), the icon on its dark plate on the left, and the game's sentence in the bold body font, `ink`, at least 20 CSS px.

## Motion and flashing
- Motion is sparse and slow. Every animation is an `AnimSpec` in `motion.ts`, listed in `ANIMATIONS`. Pick frames with `frameAt(spec, elapsedMs, reducedMotion)`. Do not invent timings in a scene.
- Nothing changes brightness more than 3 times per second (`MAX_FLASH_HZ = 3`). This includes TV static, warm-up, highlights, LED, lamp and meter. Every spec must pass `withinFlashLimit`.
- Current specs: `ghostIdle` 2 frames at 1/s; `pointerBob` 2 at 2/s; `lampGlow` 2 at 0.5/s (a glow, never a flicker); `ledBreathe` 4 at 1/s; `tvWarmUp` 3 at 3/s, played once, not idle; `tvStatic` 2 at 2/s; `progressMeter` 2 at 1/s; the tutorial banner's icons `tapHint` 2 at 1.5/s, `voiceHint` 3 at 2/s and `tiltHint` 2 at 1/s (every frame keeps the icon's colours).
- Reduced motion stops every idle animation on frame 0 (`frameAt` does this for `idle: true`), replaces the insert slide with a 0.5 s fade with no warm-up, and cuts other motion.
- The zoom into the big screen (`tv-zoom.ts`): after the insert the room dims and the canvas zooms until the room's TV lies on the big screen's TV (`TV_ZOOM_MS` 750, smootherstep, on the wall clock), then the big-screen layout takes over for "How do you want to play?" and the game; End zooms back out before the summary. One dimming in, one brightening out. Reduced motion: a 400 ms fade (`TV_FADE_MS`) instead.

## High contrast and CRT
- High contrast draws every token with `hexOf(token, true)` and the `:hc` textures, and turns the CRT off (no scanlines, no curve, no glass highlight).
- The CRT is light and on the TV rect only: 1-art-px scanlines on every other row at alpha 0.1 (`CRT_SCANLINE_ALPHA`), `ink` pixel-staircase corners for the curve, a dithered glass highlight at the top-left and a faint reflected moon at the top-right. It is static and never flickers. Game text stays readable under it.

## Game art
- The console keeps its 16 colours. Game scenes and `skeleton/src/art/` may use the 32-colour game palette (`GAME_PALETTE`): the 16 console tokens plus these 16. Use `GAME_PALETTE`, `gameHexOf(token, highContrast)` or `gameToInt(token, highContrast)`, never a raw hex.

| Token | Hex | Char | Role | High contrast | Day |
|---|---|---|---|---|---|
| `mossDeep` | `#1c3438` | `f` | grass and foliage shadow | `#000000` | `#2a5a3c` |
| `mossShade` | `#2b5245` | `r` | grass mid-shadow | `#000000` | `#3e8048` |
| `mossMid` | `#4d7f4f` | `n` | grass body | `#ffffff` | `#66a84a` |
| `mossLight` | `#8fc27a` | `j` | grass highlight, tufts | `#ffffff` | `#a6d65c` |
| `stoneDeep` | `#2f2f52` | `s` | stone shadow (path, lantern) | `#000000` | `#5c5f7e` |
| `stoneShade` | `#4f5482` | `t` | stone mid-shadow, cottage wall shade | `#000000` | `#9198b8` |
| `stoneMid` | `#7f86b3` | `x` | stone body, moonlit picket | `#ffffff` | `#c7cce2` |
| `stoneLight` | `#b9bedb` | `y` | stone lit face, picket lit edge | `#ffffff` | `#f1f3fa` |
| `nightDeep` | `#151b40` | `z` | sky zenith | `#000000` | `#4a94e4` |
| `nightShade` | `#172d55` | `1` | sky upper band | `#000000` | `#68aeee` |
| `nightMid` | `#22456f` | `2` | sky lower band | `#000000` | `#8ec8f4` |
| `nightLight` | `#3b6a8f` | `3` | horizon haze | `#000000` | `#bfe3f9` |
| `warmDeep` | `#6e6235` | `4` | warm pool shadow | `#000000` | `#6e6235` |
| `warmShade` | `#d4905c` | `5` | warm pool mid | `#ff8f2e` | `#d4905c` |
| `warmMid` | `#ffb347` | `6` | lit-pumpkin glow | `#ffff00` | `#ffb347` |
| `warmLight` | `#fff1a6` | `7` | glow highlight, moon core | `#ffffff` | `#fff1a6` |

- High contrast uses `GAME_HIGH_CONTRAST`: console tokens collapse as in the console table; the new tokens collapse as above.
- Day uses `GAME_DAY_PALETTE` (the Day column): the 16 console tokens keep their colour (the ghost, the pumpkins, the wood, the flames and every text pair look the same); the night sky becomes a blue day sky with a pale horizon haze, the moss sunlit greens, the stone a whitewashed daylight grey; the warm light stays, so a lit thing still reads as lit. High contrast wins over the day. Every game text pair stays at least 7:1 by day, every `ink` outline at least 4.5:1 on the day sky, hills, path and wall.
- Game sprites use `GAME_SPRITE_PALETTE` (the 16 console characters plus the 16 above) and become textures with `gameTextureData(sprite, highContrast, theme)` (or `lookTextureData(sprite, look)`), the same shape as `spriteTextureData`, with separate keys per look: `lookKeySuffix` gives none at night, `:day` by day and `:hc` in high contrast.
- Game material ramps (`GAME_RAMPS`) have 4 tones, shadow -> light, outline `ink`: moss, stone, nightSky, warmLight.
- Games may use: layered parallax (each layer moves by its own fixed fraction of the view offset, in whole px, ground and row at 1, no seams); steady dithered light pools (ordered dither, switched on once, never pulsing); small particles (a 4-8 pixel puff, played once).
- One shared game ghost: `HD_GHOST` in `skeleton/src/art/ghost.ts`, 32x32, the same character as the console ghost. Frame 0 is the rest look; all frames share a bottom-centre anchor. Animations (`HD_GHOST_ANIM_SPECS`): loops `idle` 4 frames at 2/s, `wave` 4 at 3/s, `carry` 4 at 2/s and `shield` 4 at 2/s (candle for Candle Keeper); one-shot `hopUp` 3 at 20/s, `hopAir` 3 at 8/s, `land` 3 at 12/s, `happyLoop` 5 at 4/s and `lift` 3 at 12/s. Game animations have 2-6 frames. `carry`, `lift` and `shield` draw the candle (wax and holder) but no flame: the scene draws the live flame on each frame's `WICK_ANCHOR`, so `carry` has no drawn flame.
- The shared world is a friendly autumn night, never a graveyard: no gravestones, crosses, skulls, coffins, cemetery fences, churches or dead trees anywhere in the games. Shared tiles: `NIGHT_WORLD` in `skeleton/src/art/night-world.ts` (sky bands, stars, moon and halo, night clouds, hills, a cosy cottage with lit windows, round trees green and autumn, a pumpkin patch, a whitewashed picket fence, ground, path, grass, mushrooms, firefly, the Start_Stump, the Step_Pumpkins unlit, lit and glowing, the small unlit, lit and glowing pumpkins, the light pool, the brighter glow pool and the steady glow ring of a lit step, star particle; `GRAVEYARD` is the same object under its earlier name). A game on the moonlit row reuses them. In high contrast draw the moon with `moonSprite(true)` (one white face with its features), the path with `pathSprite(true)` (one plain band), the stump with `stumpSprite(true)` (white with black rings) and the steps with `stepPumpkinSprite(variant, look, true)`; leave out the cottage, the trees and the pumpkin patch. Fireflies fly behind the row, never over a step or a cloud. Their animations: `starTwinkle` 2 at 1/s, `firefly` 2 at 2/s, `starPuff` 4 at 3/s once.
- Ghost Glide art lives in its cartridge (`apps/ghost-glide/tiles.ts`, pure): the round paper lantern lit from inside (`paperLanternSprite`, a face when there is no label; one whole white shape with a yellow rim in high contrast), its label in `ink` at glyph scale 2, the glow whose rim is exactly the catch window (`glowSprite`: an `ink` edge and a warm ring over a soft dither; one accent ring in high contrast), and the small lantern of the trail, the progress icon and the celebration's sky. The ghost flies with `hopAir` poses (round while rising, the bell hem while sinking) and rests with `idle`.
- The Ghost Hop row: the ghost starts on the Start_Stump and hops from big pumpkin to big pumpkin (`stepPumpkinSprite(variant, look, highContrast)`, 44x36, three smiling variants by `stepVariant(index)`). A Step_Pumpkin is dark and moonlit (`unlit`: an ember body, a dark carved face) until the ghost lands on it, then lit from inside for good (`lit`: a bright body, warm light in the carved face with a thin ember rim, a steady dithered glow ring `stepHalo` and a light pool on the path), and every step switches to the brighter `glow` once at the finale. Lighting up changes colours only, never the shape. High contrast: an orange body with black seams, the face black when unlit and `hcAccent` when lit or glowing.
- Candle Keeper art: `CANDLE_KEEPER_TILES` in `skeleton/src/art/candle-keeper-tiles.ts` (unlit, lit and glowing lanterns, the lantern pool, tag and icon, the house unlit and lit, chimney smoke, wind leaves, swaying grass, four candle flames, the glow-ring segments and the ring's little flame core, the lantern spark and embers) and the path geometry in `skeleton/src/art/candle-layout.ts`. The ghost starts at the shared Start_Stump. The ghost holds the candle with `carry` at rest, raises it with the one-shot `lift`, and cups it against the wind from the right with the `shield` loop while a press is open; the flame is drawn on the frame's `WICK_ANCHOR` (the Wick_Anchor). The Glow_Ring floats over the ghost's head (`RING_CENTRE_IN_FRAME`, radius `RING_RADIUS` 14) and rides with the ghost's frame, so it never covers the ghost or the flame in any candle pose or on a Float; its core flame lights while the ring holds any light. The ring and the flame grow only while a press is open; after an early release they wait `RING_REST_MS` (500 ms), then drain during a Rest over `RING_DRAIN_MS` (1500 ms); the ring resets once per lit lantern. The flame never goes out. The wind is only visual. Each lantern stands on a tall lamp post half way between two Stops, with a big tag nailed under its head (`lanternTagSprite`, `lanternTagWidth`, `lanternTagRect`: 46 px tall, 36 to 58 px wide, the reveal branded in at glyph scale 4); an unlit lantern's tag is a quiet moonlit plank. A lantern lights in the render of the hold that lights it, and the ghost then floats to it.
- Music Box art: `MUSIC_BOX_TILES` in `skeleton/src/art/music-box-tiles.ts` (the box with its open lid, mirror, turntable and moon plaque; the butterfly wind-up key in 4 notch frames; note slots for the repetition row; floating notes; the stage room: wallpaper, curtains, valance, shelf, corbels, candle, light pool, skirting, and the stage window behind the box, `stageWindowSprite(theme)`, with the night sky or a blue sky; its sleepy moon or little sun is its own sprite, `stageSkyBodySprite(theme)`; the song plaque, `songPlaqueSprite(title)`), with `musicBoxSprite`, `musicKeySprite` and `noteSlotSprite` for high contrast. The HD ghost is the dancer on the turntable: it turns through happy poses while a phrase plays (`DANCER_TURN_ANIM`, 3 changes a second) and floats with `idle` at rest. The key turns one notch per repetition, in the same render as the press. Notes float up one per note of the tune; the Finale's sparkles fall slowly (`SPARKLE_TWINKLE_ANIM`).
- Pumpkin Catch art: `PUMPKIN_CATCH_TILES` in `skeleton/src/art/pumpkin-catch-tiles.ts` (the wicker basket in two halves, standing on the lawn under the trapdoor, the shelf plank and post, the arrow marker), plus sprites built per width or mode: `basketSprite(half, highContrast)` (calm in high contrast), `rollingPumpkinSprite(look, highContrast)` (the 28-px rolling pumpkin, upright while it is over the trapdoor), `trapdoorSprite(width, look)` (the double trapdoor, `shut`, `lit` or `open`), `catchZoneSprite(width, now, highContrast)` (the steady glow over exactly the trapdoor's span, with a tick at each edge; a solid accent bar in high contrast) and `nowHaloSprite(highContrast)` (the "now!" halo; one accent ring in high contrast). The trapdoor is the catch window: the scene draws it exactly as wide as the logic's window. While the pumpkin is over it, the pumpkin, the trapdoor and the glow light up and stay lit (never flashing); a signal elsewhere makes the pumpkin hop (`pumpkinHopLift`, `PUMPKIN_HOP_MS` 360 ms, a still 2-px lift under reduced motion).
- Potion Pot art: `skeleton/src/art/potion-pot-tiles.ts`: the six ingredients (`ingredientSprite(kind, highContrast)`, 32x32, a different colour and shape each, standing on the bottom row; `bigIngredientSprite` the same picture at 2x for the thought bubble; each has a high-contrast silhouette in white, yellow or orange with black detail), the friendly iron cauldron with a gold band and a sleepy smile (`cauldronSprite`), the potion with its bubbles (`potionSprite(colour, frame, highContrast)`, `POTION_BUBBLE_ANIM` 2 at 2/s; plain water, the last ingredient's colour, the rainbow in the finale), the thought bubble (`thoughtBubbleSprite`, a cream cloud of big puffs; `highContrastBubble` black with a white outline) and its tail, the ingredient cupboard (`cupboardSprite`: four cubbies with dark backs and drawers with brass label holders; `cubbyLightSprite` the lit cubby's warm dithered back and gold frame, `cubbyDoorSprite` a shut cubby, `cubbyDimSprite` the dimming of the waiting help, `labelCardSprite(text)` a cream card with a letter or number), the help's ring of light and sparkles (`shineSprite`), the witch's hat, the rainbow (its right foot in the cauldron, its left behind the cupboard) and the finale's sparkles. The light moves at most once per 1.25 s; a wrong ingredient wiggles (`wiggleOffset`, a still 2-px nudge under reduced motion).
- The ghost's soft shadow is an `ink` checker (`HD_GHOST_SHADOWS`, three steady sizes, smaller while the ghost is high) cast on the top of the step under it (a Step_Pumpkin or the Start_Stump) with `crownShadow(step, size)`, so it follows the top's curve and never spills into the sky; none in high contrast. In high contrast draw the HD ghost with `hdGhostSprite(frame, true)`: its shade tones take the body tone, so the body stays one whole `hcInk` shape.
- Game text on the row (the Reveal_Clouds, the step count) is `kiro8` set by ink (`tightText`: glyphs 1 font px apart), always inside the rect the layout reserves; the step count is at glyph scale 2. A reveal (a letter or a number on a cloud or a lantern tag) is big and clear for a child with poor sight: glyph scale 4 (`revealScaleOf`: a capital 20 x 24 art px; "100" at 3), set with `revealInk` (the mark lifted 2 px off the cap, the kiro8 acute drawn as a slanted stroke, the ogonek kept). In GHOST HOP it sits on a friendly cloud floating over its step, just above the resting ghost (`revealCloud(text)`, `REVEAL_CLOUD`, `revealCloudWidth(text)`: 50 px tall, 42 px wide for any letter or digit, up to 60 px, so neighbours keep 4 px of sky): a `cream` cloud with round puffs on top and lumps at the sides, a soft `lavender` shade along its lower and right edge and one `ink` outline, the text in `ink` on it (at least 7:1); white with black text in high contrast. It appears with its text the moment the hop lands (settling up 3 px over 200 ms; in place under reduced motion) and stays. `pumpkinSprite` keeps lit and glowing faces `hcAccent` in high contrast.
- The sun and the moon, with their rays and glow, are drawn over everything else in the sky: the clouds drift behind the halo or the rays, the face is on top (`SKY_DEPTH`: clouds 2, halo 2.3, face 3).
- The Letter_Card (`letterCardSprite(letter, look, highContrast)`, `LETTER_CARD`, in `skeleton/src/art/letter-card.ts`): when the voice is the signal (`GameSettings.promptLetters`) a game shows the letter to say, one letter of the console language's alphabet per repetition, in `kiro8` at glyph scale 4, `ink` on paper (at least 7:1 in every look) on one fixed card; `rest` (lavender paper) while the game does not listen or it is not the moment, `lit` (cream paper, a gold frame and a steady warm glow; an accent frame and ring in high contrast) when it is time to say it. It changes look at most once per repetition or pass.
- Every game animation is in `GAME_ANIMATIONS`. Loops (`idle: true`) change at most 3 times per second and pass `withinFlashLimit`. A one-shot pose sequence started by a signal (`idle: false`) may change pose faster than 3 per second as long as brightness does not: its frames keep the same colours.
- Scenes read `highContrast`, `reducedMotion` and `theme` from `getViewSettings()` every frame; `gameLook` turns them into the look (`highContrast`, else `day` or `night`; a missing theme is night). A scene registers each texture with its sprite per look and generates a look's textures the first time that look is drawn; a change of look swaps textures and visibility only, never the game state, the view or a sound, and no game logic reads the look. High contrast drops light pools and dither.
- The day (`theme` `day`): the shared world's day tiles are `DAY_WORLD` in `skeleton/src/art/day-world.ts`: a warm sun with a gentle, wide-awake face (open eyes with a glint, rosy cheeks) and its steady rays, drawn in the moon's and the halo's rects; white puffy clouds with no outline (so they never look like a Reveal_Cloud), far hills with a haze along their crest, the cottage with sky in its windows (`cottageSprite`), sunlit trees (`treeSprite`) and butterflies (`BUTTERFLY_ANIM`, 2 frames at 2/s, resting with wings raised) where the fireflies are. No stars by day. A Step_Pumpkin is pale and sun-washed until lit (`stepPumpkinSprite(variant, look, highContrast, theme)`); unlit lanterns and the house's dark windows show the sky (`lanternSprite(lit, highContrast, theme)`, `houseSprite(lit, theme)`); lit pumpkins, lanterns, candles, the ring and lit windows glow as at night. The Music Box stage by day: `MUSIC_BOX_DAY_TILES` (lavender wallpaper with cream diamonds, a sunlit pool, the window full of blue sky, the Finale's sparkles with an `ink` rim so they stay clear on the light wall). The sun and the rays never move or pulse. Reduced motion stops loops on frame 0, shows no particles, and moves parallax only when the view offset changes.

## UI
- Menus and dialogs are 16-bit menu windows: the nine-slice `dialog*` sprites (`ink` border, `lavender` bevel, `indigoDeep` fill). The DOM panel copies this with square or notched corners, inset bevel shadows and a hard `ink` drop shadow.
- No rounded SaaS cards: no `border-radius`, no soft or blurred shadows, no gradients, no glass effects, no pill buttons.
- Highlight: `gold` frame plus the ghost pointer (the shelf), `gold` frame round a `plum` plate (the TV games menu). Keyboard focus: `periwinkle` glow. Highlights move only with one-switch scanning on; otherwise only the keyboard moves them.
- Button captions: `ink` on `pumpkin` (primary) or `ink` on `gold` (highlighted).
- Progress: the pixel meter from the `progressCap*` and `progressCell*` sprites, `mint` fill. It only grows.
- Games set their own camera background (a `PALETTE` or `GAME_PALETTE` colour); the host does not force black.

## Sound
- Synthesized with Web Audio only. No audio files.
- Every sound goes through `getSharedBeepPlayer()`: one limiter on all output, and its `onSound` lets the console ignore the microphone during the sound plus 150 ms. A game never creates its own `AudioContext`.
- Short, soft blips: square or triangle, 70-90 ms, peak gain 0.25 before the limiter. Step blips rise with progress (`440 + 40 * (step % 8)` Hz). Chimes are at most two soft notes.
- Games may add a boing: a 100-160 ms triangle or sine blip from `440 + 40 * (step % 8)` Hz with a pitch glide (`beep({ endFrequency })`), peak gain at most 0.25.
- One short jingle at the end of a game: at most 8 notes and 2,500 ms, played once with `playPhrase` (e.g. `FINALE_JINGLE`, 8 notes, 2,320 ms). `playPhrase` reports one sound interval, so the microphone is ignored for the whole jingle plus 150 ms.
- MUSIC BOX is the one game with music: each repetition plays one phrase (about two bars, 2 to 3.5 s, at most 8 notes) of a traditional public-domain lullaby in our own arrangement (`apps/music-box/melodies.ts`), at most one phrase waits behind the one playing (further quick repetitions count but add no music, so the box falls quiet soon after the child stops), and its Finale plays the whole melody phrase by phrase. Every phrase goes through `playPhrase`, so in sound mode the microphone is ignored for it plus 150 ms. A Key_Click (70 ms triangle tick) marks every repetition.
- A hold game plays no sound while a press is open: its cues (a lantern chime, the jingle) wait for the release, so the game's own sound never opens a mute window that cuts the child's hold.
- Respect the volume setting; play nothing at volume 0.
- No background music in sound mode. Lullabies are traditional public-domain tunes in our own arrangement.

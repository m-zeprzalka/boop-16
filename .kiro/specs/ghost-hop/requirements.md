# Requirements Document

## Introduction

GHOST HOP is game 1 of Skeleton Key, in `apps/ghost-hop/`. It replaces the Placeholder_Game of the console-shell spec. Therapy goal: cause and effect. Best signals: press and sound.

The friendly ghost floats through a cosy autumn night under a big friendly moon. A row of big pumpkins runs from left to right, one Step_Pumpkin per repetition. Every accepted press makes the ghost hop onto the next pumpkin at once, with a soft boing and a little puff of stars, and that pumpkin lights up with a warm, steady glow. The child cannot lose. When the ghost reaches the last pumpkin, all pumpkins glow brighter, the ghost does a happy loop, a short music-box jingle plays, and then the console shows the session summary. The therapist can choose to reveal a number or a letter on each step the ghost reaches, shown on a small friendly cloud over the step.

The art is original pixel art in a detailed 16-bit to 32-bit style: a 32-colour game palette, layered parallax, soft dithered light pools and small particle effects. The ghost sprite and the night-world tiles live in a new shared art module, `skeleton/src/art/`, because CANDLE KEEPER reuses them and apps never import each other. The console keeps its 16 colours.

The feature also extends the cartridge contract (a "ready for summary" signal and view settings for game scenes), adds the step-reveal setting to the settings link and the therapist panel, extends the shared beep player for the boing and the jingle, redraws the Ghost Hop cartridge label, and updates `design-system.md` and `structure.md`.

This feature supports exercises set by a therapist. It is not a medical device.

Out of scope: the gameplay and art migration of CANDLE KEEPER and MUSIC BOX (they keep their current scenes), spoken reveals, other reveal kinds, and the motion adapter.

## Decisions

These decisions settle the open points of the feature description. Later documents follow them.

1. **Start stump.** The ghost starts on a Start_Stump (a low tree stump that is not a step) at the left end of the row. The row then has exactly `repetitionTarget` Step_Pumpkins. The "first one" the ghost floats on is read as this first step of the row. This keeps both rules true: the number of Step_Pumpkins equals the target, and the game completes after exactly target presses.
2. **Celebration before the summary.** Game_Logic gets an optional `isReadyForSummary(state)`. The Console_Controller shows the Completion_View when this is true. A Game_Logic without the function uses `isComplete(state)` instead, so CANDLE KEEPER and MUSIC BOX keep their behaviour. Ghost Hop reports ready 3,000 ms (CELEBRATION_MS) after the final press. Elapsed game time drives this.
3. **Press during the celebration.** A press during the Celebration ends it at once (ready for summary). It is not a repetition. The Console_Controller counts a press as a repetition only while `isComplete` is false for the state that receives it, so the summary count equals the presses that moved the ghost. The presses on the completion choices are not counted either. This refines therapist-panel Requirement 11.12. Ejecting during the Celebration shows the summary with the target marked as reached.
4. **View settings for game scenes.** The Game_Scene constructor arguments gain `getViewSettings()`, which returns the current `highContrast` and `reducedMotion`. The scene reads it every frame, so live changes apply at once. Scenes that ignore it keep working.
5. **Step reveal setting.** A new console setting `stepReveal` (`none`, `numbers`, `letters`; default `none`) travels in the URL as `reveal`, after `sens`, and is written only when it is not `none`. Invalid values fall back to `none`. The link version stays `v=1`, so older links open with `none`. GameSettings gets `stepReveal`. The panel always shows the control, and games that do not use reveals ignore it. The kind and the alphabet language are fixed when the Ghost_Hop_State is created, so a letter on a step never changes under the child. Reveals are shown only, with no speech. **Assumption:** when the target is longer than the alphabet (26 EN letters, 32 PL letters), letters wrap to the start.
6. **Feedback time.** The Ghost_Hop_Logic applies a press in the same update that receives it. The Ghost_Hop_Scene starts the Hop and the Boing on the first frame it renders after that update. This is within 100 ms of the press event at 30 frames per second or more.
7. **Idle wave.** The ghost waves for 2,000 ms after each full 10,000 ms without a press that moved the ghost. The wave stops on the next press and is not shown during or after the Celebration. Under reduced motion the wave is one static pose.
8. **Camera.** "Camera" means the View_Offset that the Ghost_Hop_Scene applies to its own layers inside the 320x240 TV. The Phaser_Host camera setup stays unchanged. A row that fits on screen is centred and does not scroll. Otherwise the view scrolls in whole pixels over at most 600 ms, keeps the ghost and the next Step_Pumpkin in view, and never shows past the World_Bounds. Under reduced motion the view jumps.
9. **Sound.** All sound goes through the shared beep player. The player gains a pitch glide (for the Boing) and a phrase function that reports one sound interval for the whole Jingle, so the microphone mute covers the Jingle plus 150 ms. The Jingle is an original music-box phrase of at most 8 notes and 2,500 ms. Ghost Hop plays no background music in any mode.
10. **Art.** The shared art module `skeleton/src/art/` holds the 32-colour Game_Palette (the 16 console colours plus four 4-tone ramps: moss, stone, night sky, warm light), the HD_Ghost (32x32 frames) and the Night_World_Tiles. Console art in `skeleton/src/console/art/` stays as it is, including the 16x16 GHOST for console screens. The HD_Ghost keeps the console ghost's look. It may show a small round hand nub only to wave or to carry the candle.
11. **Flashing and poses.** Looping animations (idle float, wave, star twinkle) change at most 3 times per second. A Pose_Sequence started by a signal (hop, land, happy loop) may change pose faster, because its frames keep the same colours and do not flash. The Step_Pumpkin Glow is a steady light that switches on once.
12. **Label.** The `ghost` cartridge spine in the console Sprite_Kit is redrawn to show the ghost above a gravestone. It stays 12x28 and uses the 16 console colours. The Ghost Hop `labelColors` use console palette hex values.
13. **Tests.** The placeholder-logic property test drops `ghost-hop` (CANDLE KEEPER and MUSIC BOX are still placeholders). The design-system steering test follows the new fileMatch list and the Game_Palette hex values.
14. **Owner feedback: big letters, at once.** Some children have poor sight. The Reveal_Clouds and their text become much bigger: kiro8 at glyph scale 4 (a capital 20 x 24 art px; "100" at scale 3), on a 50 px tall cloud 42 to 60 px wide that billows with round lumps, 4 px of sky between two clouds a row spacing apart. A bigger plate was chosen over a camera zoom: a zoom would crop the moon, the HUD and the next steps out of the 320 x 240 view, scale the pixel art unevenly and break the scrolling view of Requirement 6.9. The text appears with its cloud, the moment the hop lands: the two steps of REVEAL_STEP_MS are gone (Requirement 22.3 is replaced by Requirement 25). The level length defaults to the alphabet of the console language when the run shows letters (26 EN, 32 PL), set by the console.
15. **The sun and the moon on top.** In the sky the night clouds drift behind the moon's halo (the sun's rays by day), and the moon's (the sun's) face is drawn over both, so nothing in the sky ever covers them.

## Glossary

- **Console**: The whole browser shell defined in the console-shell spec: console body, TV, shelf, EJECT button and hatch.
- **Console_Controller**: The pure orchestration module `skeleton/src/console/console-controller.ts` that steps the Shell_Flow, the Scanners, the Game_Logic and the Session_Tracker.
- **Phaser_Host**: The module `skeleton/src/console/phaser-host.ts` that mounts the Game_Scene on the TV viewport.
- **Shell_Flow**: The pure state machine with the screens Home, Inserting, Playing and Summary.
- **Cartridge_Contract**: The TypeScript interfaces in `skeleton/src/cartridge.ts` (Manifest, GameSettings, Game_Logic, Game_Scene constructor).
- **Game_Logic**: The pure `logic.ts` module of a cartridge, as defined by the Cartridge_Contract.
- **Game_Scene**: The render-only Phaser `scene.ts` module of a cartridge.
- **GameSettings**: The settings record passed to `Game_Logic.create`: `repetitionTarget`, the three filters, `language` and, with this feature, `stepReveal`.
- **Console_Settings**: The settings record of the console that travels in the URL (console-shell Requirement 12, therapist-panel Requirement 4).
- **Settings_Codec**: The pure module `skeleton/src/settings/console-settings.ts` that encodes Console_Settings as a query string and decodes them.
- **Settings_Store**: The module that keeps the last settings query string in localStorage on this device only.
- **Settings_Link**: A URL whose query string is the encoding of Console_Settings.
- **Link_Version**: The `v` query parameter of a Settings_Link, currently `1`.
- **Therapist_Panel**: The settings panel opened from the hatch (therapist-panel spec).
- **I18n**: The pure string module `skeleton/src/i18n/i18n.ts` with EN and PL strings.
- **Session_Tracker**: The pure module that builds the Session_Summary.
- **Session_Summary**: Repetition count, active time and longest hold of one game run.
- **Completion_View**: The summary and the choices "play again" and "EJECT" drawn on the TV when a game is ready for the summary.
- **Completion_Scanner**: The Scanner over the two choices of the Completion_View.
- **Eject_Button**: The EJECT button on the console body.
- **Signal_Engine**: The pure engine that turns an on/off Timeline into press, release and hold events with the Filter_Settings.
- **Signal_Event**: One event of type `press`, `release` or `hold` from the Signal_Engine.
- **Accepted_Signal**: A `press` Signal_Event emitted by the Signal_Engine after the filters.
- **Filter_Settings**: Acceptance delay 0-2000 ms, ignore-repeat window 0-3000 ms, hold threshold 300-5000 ms.
- **Timeline**: A sequence of timestamped raw on/off changes fed to the Signal_Engine.
- **Standalone_Page**: `apps/ghost-hop/index.html`, which opens the Console with the Ghost Hop cartridge inserted.
- **Placeholder_Game**: The temporary game of the console-shell spec that this feature replaces in `apps/ghost-hop/`.
- **Ghost_Hop_Cartridge**: The files in `apps/ghost-hop/`: `cartridge.json`, `logic.ts`, `scene.ts`, `index.html`, `main.ts`.
- **Ghost_Hop_Logic**: The pure Game_Logic in `apps/ghost-hop/logic.ts`.
- **Ghost_Hop_State**: The state value of the Ghost_Hop_Logic: Step_Count, Position, Hop clock, Idle_Time, Celebration clock, ready flag, Step_Reveal kind and language.
- **Ghost_Hop_Scene**: The render-only Game_Scene in `apps/ghost-hop/scene.ts`.
- **Row**: The Start_Stump followed by the Step_Pumpkins, from left to right.
- **Start_Stump**: The low friendly tree stump at Position 0, which is not a step, where the ghost starts.
- **Step_Pumpkin**: One of the big pumpkins at Positions 1 to the Step_Count that the ghost hops onto, in one of three states: unlit, lit, Glow.
- **Step_Count**: The number of Step_Pumpkins, equal to `repetitionTarget` clamped to 1-100.
- **Position**: The index of the step the ghost is on or hopping to: 0 is the Start_Stump, 1 to Step_Count are Step_Pumpkins.
- **Reached_Step**: A Step_Pumpkin whose index is at most the Position.
- **Pumpkin**: A Step_Pumpkin; the small pumpkin of the progress display is the Pumpkin icon.
- **Glow**: The brighter steady state of every Step_Pumpkin during and after the Celebration.
- **Hop**: The move of the ghost from one step to the next after a press.
- **Hop_Clock**: The elapsed game time since the last press that moved the ghost, kept in the Ghost_Hop_State.
- **HOP_MS**: The Hop duration, 350 ms.
- **Hop_Path**: The pure function that gives the ghost's drawn position for the Hop_Clock and the Hop's start and end.
- **Boing**: The soft sound of one Hop.
- **Star_Puff**: The small burst of star particles when a Hop lands.
- **Idle_Time**: The elapsed game time since the last press that moved the ghost, or since the Ghost_Hop_State was created.
- **Idle_Wave**: The gentle wave of the ghost that invites the child to press.
- **WAVE_MS**: The length of one Idle_Wave, 2,000 ms.
- **Celebration**: The end of a run: Step_Pumpkins Glow, Happy_Loop and Jingle, from the final press until Ready_For_Summary.
- **Celebration_Clock**: The elapsed game time since the press that reached the last Step_Pumpkin.
- **CELEBRATION_MS**: The Celebration length, 3,000 ms.
- **Happy_Loop**: The ghost's loop-the-loop flight during the Celebration.
- **Jingle**: The short original music-box phrase played once during the Celebration.
- **Ready_For_Summary**: The value of `isReadyForSummary(state)`: true when the Celebration has ended or was skipped by a press.
- **Row_Layout**: The pure function that gives the whole-pixel positions of the Start_Stump, the Step_Pumpkins, the Reveal_Clouds and the World_Bounds for a Step_Count.
- **World_Bounds**: The horizontal span from a fixed margin left of the Start_Stump to the same margin right of the last Step_Pumpkin.
- **View_Offset**: The horizontal scroll, in whole art px, that the Ghost_Hop_Scene applies to its world layers inside the 320 px wide TV.
- **Camera_Function**: The pure function that gives the target View_Offset for a Row_Layout and a Position.
- **Parallax_Layer**: One background layer (sky, far hills, near hills, fence and trees, ground) that moves by a fixed fraction of the View_Offset.
- **Light_Pool**: A soft area of light around the moon or a lit Step_Pumpkin, drawn with ordered dithering.
- **Step_Reveal**: The Console_Settings field `stepReveal`: `none`, `numbers` or `letters`.
- **Reveal**: The text shown over a Reached_Step: a number, a letter or nothing.
- **Reveal_Cloud**: The small friendly cloud that floats over a Reached_Step, above the ghost resting there, and shows its Reveal.
- **Reveal_Sequence**: The pure function that gives the Reveal for a Step_Reveal kind, a language and a step index.
- **EN_Alphabet**: The 26 letters A B C D E F G H I J K L M N O P Q R S T U V W X Y Z.
- **PL_Alphabet**: The 32 letters A Ą B C Ć D E Ę F G H I J K L Ł M N Ń O Ó P R S Ś T U W Y Z Ź Ż.
- **Shared_Art_Module**: The pure game-art module in `skeleton/src/art/`, exported through `skeleton/src/index.ts`.
- **Game_Palette**: The 32 colours of the Shared_Art_Module: the 16 console PALETTE tokens and 16 game tokens.
- **HD_Ghost**: The game ghost of the Shared_Art_Module, drawn in frames of 32 by 32 art px.
- **Night_World_Tiles**: The friendly autumn night of the Shared_Art_Module: the sky, moon, hills, cottage, trees, pumpkin patch, picket fence, ground, grass, the Start_Stump, the Step_Pumpkins, the small pumpkins, the Reveal_Cloud and the star particles. It has no graves.
- **Prop_Sprite**: A ghost frame, the Start_Stump, a Step_Pumpkin, a small pumpkin or a fence piece.
- **Pose_Sequence**: A one-shot set of frames started by a signal (hop, land squash, happy loop).
- **AnimSpec**: The animation record of the design system: name, frame count, frames per second and idle flag.
- **Sprite_Kit**: The console sprites in `skeleton/src/console/art/sprites.ts`, including the cartridge spines.
- **Pixel_Font**: The `kiro8` font in `skeleton/src/console/art/font.ts`.
- **TEXT_PAIRS**: The text and background colour pairs of the design system, each at least 7:1 in both modes.
- **Shared_Beep_Player**: The one sound player of the page returned by `getSharedBeepPlayer()`, with an output limiter and the `onSound` interval report.
- **Sound_Cues**: The pure function that gives the sounds to play for one update from the previous and the returned Ghost_Hop_State.
- **High_Contrast_Mode**: The mode set by `highContrast`.
- **Reduced_Motion_Mode**: The mode set by `reducedMotion`.
- **CRT_Overlay**: The scanline, curve and glass overlay of the TV, off in High_Contrast_Mode.
- **Design_System_Steering**: The file `.kiro/steering/design-system.md`.
- **Structure_Steering**: The file `.kiro/steering/structure.md`.

## Requirements

### Requirement 1: Cartridge files and manifest

**User Story:** As a developer, I want GHOST HOP to be a normal cartridge, so that the console runs it like every other game.

#### Acceptance Criteria

1. THE Ghost_Hop_Cartridge SHALL consist of `cartridge.json`, `logic.ts`, `scene.ts`, `index.html` and `main.ts` in `apps/ghost-hop/`, and SHALL replace the Placeholder_Game code in these files.
2. THE Ghost_Hop_Cartridge manifest SHALL keep the id `ghost-hop`, the title "Ghost Hop" / "Skok Duszka", the therapy goal "Cause and effect" / "Przyczyna i skutek", the best signals `press` and `sound`, and the `labelArt` key `ghost`.
3. THE Ghost_Hop_Cartridge manifest SHALL take its `labelColors` values from the hex values of the console PALETTE.
4. THE Ghost_Hop_Cartridge files SHALL import only from `skeleton/src/index.ts` and from files in `apps/ghost-hop/`.
5. WHEN the Standalone_Page loads, THE Console SHALL open with the Ghost_Hop_Cartridge already inserted, as in console-shell Requirement 16.
6. THE Ghost_Hop_Logic SHALL implement the Game_Logic interface of the Cartridge_Contract.
7. THE Ghost_Hop_Scene SHALL implement the Game_Scene constructor of the Cartridge_Contract.

### Requirement 2: The autumn night and the row of pumpkins

**User Story:** As a child, I want a friendly autumn night with a row of big pumpkins to hop along, so that I can see where my ghost will go.

#### Acceptance Criteria

1. WHEN a Ghost_Hop_State is created, THE Ghost_Hop_Logic SHALL set the Step_Count to the `repetitionTarget` of the GameSettings, rounded and clamped to the whole numbers 1 to 100.
2. WHEN a Ghost_Hop_State is created, THE Ghost_Hop_Logic SHALL set the Position to 0 (the Start_Stump), the Hop_Clock, the Idle_Time and the Celebration_Clock to 0 ms, and Ready_For_Summary to false.
3. THE Ghost_Hop_Scene SHALL draw on the 320x240 TV grid a night sky with stars, a big friendly moon at least 32 art px across, at least 4 Parallax_Layers, the Start_Stump at the left end of the Row, and the Step_Pumpkins from left to right.
4. THE Ghost_Hop_Scene SHALL choose the variant of each Step_Pumpkin from at least 3 Step_Pumpkin variants by the step index alone, so that the same Step_Count always gives the same Row.
5. THE Ghost_Hop_Scene SHALL draw the ghost with the HD_Ghost, floating above the step at its Position.
6. THE Ghost_Hop_Scene SHALL set its own camera background from the Game_Palette and SHALL draw every sprite at whole art-pixel positions.
7. THE Ghost_Hop_Scene SHALL show the progress as a Pumpkin icon with the count "reached / total" in the Pixel_Font at glyph scale 2 or more, and as the pixel progress meter of the design system.
8. WHEN the Console creates a new Ghost_Hop_State for a running Ghost_Hop_Scene (play again), THE Ghost_Hop_Scene SHALL draw the new state at once from the Start_Stump, with every Step_Pumpkin unlit, no Reveal_Cloud, no Hop, no Boing and no Jingle.

### Requirement 3: Hop on every accepted press

**User Story:** As a child with one reliable action, I want my ghost to hop the moment I press, so that I learn that my action makes something happen.

#### Acceptance Criteria

1. WHEN the Ghost_Hop_Logic receives a `press` Signal_Event while the Position is below the Step_Count, THE Ghost_Hop_Logic SHALL increase the Position by exactly 1 and set the Hop_Clock to 0 ms in the returned state.
2. WHEN the Ghost_Hop_Logic receives several `press` Signal_Events in one update, THE Ghost_Hop_Logic SHALL increase the Position by 1 for each `press` Signal_Event, up to the Step_Count.
3. WHEN the Ghost_Hop_Scene renders a Ghost_Hop_State whose Position is larger than the Position it rendered before, THE Ghost_Hop_Scene SHALL start the Hop and the Boing in that same render, which is within 100 ms of the press event at a frame rate of 30 frames per second or more.
4. WHILE Reduced_Motion_Mode is off, THE Ghost_Hop_Scene SHALL draw the Hop as an arc from the ghost's drawn position to the new step over HOP_MS, with a take-off stretch, an in-air pose and a landing squash.
5. WHEN a Hop lands, THE Ghost_Hop_Scene SHALL light the reached Step_Pumpkin.
6. WHEN a Hop lands while Reduced_Motion_Mode is off, THE Ghost_Hop_Scene SHALL show a Star_Puff of 4 to 8 star particles that ends within 600 ms.
7. WHEN a `press` Signal_Event moves the ghost during a running Hop, THE Ghost_Hop_Scene SHALL light the Step_Pumpkin that the running Hop was heading to and SHALL start the next Hop from the ghost's current drawn position.
8. FOR ALL sequences of press timings within one run, THE Hop_Path SHALL give a horizontal drawn ghost position that does not decrease.
9. THE Ghost_Hop_Logic SHALL contain no fail state, no penalty and no timer that ends a run before the last Step_Pumpkin is reached.

### Requirement 4: Release and hold

**User Story:** As a therapist, I want only the press to count in GHOST HOP, so that the exercise trains one clear cause and effect.

#### Acceptance Criteria

1. WHEN the Ghost_Hop_Logic receives a `release` or a `hold` Signal_Event, THE Ghost_Hop_Logic SHALL return the state that the same update returns with that event left out.
2. FOR ALL Ghost_Hop_States, all elapsed times and all lists of `release` and `hold` Signal_Events, `update(state, events, elapsedMs)` SHALL equal `update(state, [], elapsedMs)`.

### Requirement 5: Idle wave

**User Story:** As a child who has paused, I want the ghost to wave at me gently, so that I am invited to try again without pressure.

#### Acceptance Criteria

1. THE Ghost_Hop_Logic SHALL keep the Idle_Time in the Ghost_Hop_State and SHALL increase the Idle_Time by the elapsed time of each update.
2. WHEN a `press` Signal_Event moves the ghost, THE Ghost_Hop_Logic SHALL set the Idle_Time to 0 ms and report the Idle_Wave as inactive in the returned state.
3. WHILE the Position is below the Step_Count, THE Ghost_Hop_Logic SHALL report the Idle_Wave as active for an Idle_Time of at least 10,000 ms with (Idle_Time − 10,000 ms) modulo 10,000 ms below WAVE_MS, and as inactive for every other Idle_Time.
4. WHILE the Position equals the Step_Count, THE Ghost_Hop_Logic SHALL report the Idle_Wave as inactive.
5. WHILE the Idle_Wave is active and Reduced_Motion_Mode is off, THE Ghost_Hop_Scene SHALL play the HD_Ghost wave animation at 3 frame changes per second or fewer.
6. WHILE the Idle_Wave is active and Reduced_Motion_Mode is on, THE Ghost_Hop_Scene SHALL hold one static wave pose.
7. THE Ghost_Hop_Scene SHALL draw the Idle_Wave with pose changes only, with no change of colour or brightness.
8. FOR ALL sequences of elapsed times with no `press` Signal_Event from the creation of a Ghost_Hop_State, THE Ghost_Hop_Logic SHALL first report the Idle_Wave as active in the first update whose Idle_Time reaches 10,000 ms.

### Requirement 6: Scrolling view

**User Story:** As a child, I want to always see my ghost and the next pumpkin, so that I know where the next hop goes.

#### Acceptance Criteria

1. THE Row_Layout SHALL return whole art-pixel positions for the Start_Stump, every Step_Pumpkin, every Reveal_Cloud and the World_Bounds, as a pure function of the Step_Count.
2. WHERE the World_Bounds are 320 art px wide or less, THE Row_Layout SHALL centre the Row in the TV and THE Camera_Function SHALL return a View_Offset of 0 for every Position.
3. FOR ALL Step_Counts from 1 to 100 and all Positions from 0 to the Step_Count, THE Camera_Function SHALL return a whole-pixel View_Offset that keeps the 320 px view inside the World_Bounds.
4. FOR ALL Step_Counts from 1 to 100 and all Positions below the Step_Count, THE Camera_Function SHALL return a View_Offset that shows the ghost at rest at the Position and the next Step_Pumpkin with its Reveal_Cloud fully inside the 320 px view.
5. WHEN the target View_Offset changes while Reduced_Motion_Mode is off, THE Ghost_Hop_Scene SHALL move the View_Offset to the new target within 600 ms, in whole pixels on every frame, with no overshoot.
6. WHEN the target View_Offset changes while Reduced_Motion_Mode is on, THE Ghost_Hop_Scene SHALL set the View_Offset to the new target in one frame.
7. THE Ghost_Hop_Scene SHALL move each Parallax_Layer by its own fixed fraction from 0 to 1 of the View_Offset, rounded to whole pixels, with the ground and the Row at fraction 1.
8. THE Ghost_Hop_Scene SHALL cover the whole World_Bounds with every Parallax_Layer for every Step_Count from 1 to 100, with no visible seam where a layer tile repeats.
9. THE Ghost_Hop_Scene SHALL scroll by its own View_Offset and SHALL leave the camera viewport, zoom and bounds set by the Phaser_Host unchanged.

### Requirement 7: Step reveals

**User Story:** As a therapist, I want a number or a letter to appear over each step the ghost reaches, so that the exercise can also practise counting or the alphabet.

#### Acceptance Criteria

1. THE Reveal_Sequence SHALL be a pure function that returns a Reveal for every Step_Reveal kind, both languages and every step index from 1 to 100.
2. WHERE the Step_Reveal is `none`, THE Reveal_Sequence SHALL return an empty Reveal for every step index.
3. WHERE the Step_Reveal is `numbers`, THE Reveal_Sequence SHALL return the decimal digits of the step index.
4. WHERE the Step_Reveal is `letters` and the language is `en`, THE Reveal_Sequence SHALL return the letter at place ((index − 1) modulo 26) of the EN_Alphabet, counting from 0.
5. WHERE the Step_Reveal is `letters` and the language is `pl`, THE Reveal_Sequence SHALL return the letter at place ((index − 1) modulo 32) of the PL_Alphabet, counting from 0.
6. WHEN a Ghost_Hop_State is created, THE Ghost_Hop_Logic SHALL take the Step_Reveal kind and the language from the GameSettings and SHALL keep both for the whole run.
7. WHEN a Hop to a Step_Pumpkin lands, THE Ghost_Hop_Scene SHALL show the Reveal of that step on a Reveal_Cloud directly above it (above the ghost resting there) and SHALL keep the Reveal shown until the run ends.
8. WHILE a Step_Pumpkin is not a Reached_Step, THE Ghost_Hop_Scene SHALL show no Reveal_Cloud over that Step_Pumpkin.
9. THE Ghost_Hop_Scene SHALL draw each Reveal in the Pixel_Font at glyph scale 2 or more, in `ink` on its `cream` Reveal_Cloud (the TEXT_PAIRS colour pair, at least 7:1) in normal mode, and black on a white cloud in High_Contrast_Mode.
10. THE Row_Layout SHALL place every Reveal_Cloud so that no Reveal_Cloud overlaps another Reveal_Cloud, the ghost at rest, a Step_Pumpkin, the Start_Stump or the progress display.
11. THE Ghost_Hop_Scene SHALL show Reveals as text only, with no speech.
12. FOR ALL Step_Reveal kinds, both languages and all step indices from 1 to 100, THE Reveal_Sequence SHALL return only characters that the Pixel_Font covers, and SHALL return the same Reveal for the same input.

### Requirement 8: Step reveal setting

**User Story:** As a therapist, I want to choose the reveal in the panel and send it in the parent link, so that the child gets the same exercise at home.

#### Acceptance Criteria

1. THE Console_Settings SHALL add the field `stepReveal` with the values `none`, `numbers` and `letters` and the default `none`.
2. THE Settings_Codec SHALL encode `stepReveal` as the query parameter `reveal`, placed after `sens` in the fixed parameter order, and SHALL write `reveal` only for a value other than `none`.
3. IF the `reveal` parameter is missing or has a value other than `none`, `numbers` or `letters`, THEN THE Settings_Codec SHALL decode `stepReveal` as `none`.
4. THE Settings_Codec SHALL keep the Link_Version `v=1`, so that a Settings_Link made before this feature decodes to `stepReveal` `none` with all other settings unchanged.
5. FOR ALL valid Console_Settings with every `stepReveal` value, decoding the encoding of the settings SHALL produce settings equal to the input (round trip).
6. FOR ALL valid Console_Settings with every `stepReveal` value, encoding the decoding of the encoding SHALL produce the same query string (idempotence).
7. FOR ALL query strings, THE Settings_Codec SHALL decode a `stepReveal` that is one of `none`, `numbers` and `letters`, without throwing an error.
8. THE Cartridge_Contract SHALL add `stepReveal` to the GameSettings, and THE Console_Controller SHALL pass the current `stepReveal` to every `Game_Logic.create` call.
9. THE Therapist_Panel SHALL provide a control for `stepReveal` with three localized choices (none, numbers, letters) and a localized one-sentence description.
10. WHEN the therapist changes `stepReveal` while a game runs, THE Console_Controller SHALL apply the new value at the next Game_Logic state creation, and THE running Ghost_Hop_State SHALL keep its Step_Reveal kind.
11. THE Settings_Store SHALL keep `stepReveal` only as part of the stored settings query string.
12. THE I18n SHALL provide every new string key of this feature in `en` and `pl`, non-empty and with the same placeholder names in both.

### Requirement 9: End celebration

**User Story:** As a child, I want a happy ending when my ghost reaches the last pumpkin, so that I feel proud of finishing.

#### Acceptance Criteria

1. WHEN the Ghost_Hop_Logic receives the `press` Signal_Event that makes the Position equal the Step_Count, THE Ghost_Hop_Logic SHALL report `isComplete` as true, report `progress` as 1 and set the Celebration_Clock to 0 ms.
2. WHILE `isComplete` is true and Ready_For_Summary is false, THE Ghost_Hop_Logic SHALL increase the Celebration_Clock by the elapsed time of each update.
3. WHEN the Celebration_Clock reaches CELEBRATION_MS, THE Ghost_Hop_Logic SHALL report Ready_For_Summary as true.
4. WHEN the final Hop lands, THE Ghost_Hop_Scene SHALL switch every Step_Pumpkin to the Glow once and SHALL keep the Glow steady until the run ends.
5. WHEN the final Hop lands while Reduced_Motion_Mode is off, THE Ghost_Hop_Scene SHALL fly the ghost along one Happy_Loop of 1,200 ms or less that stays fully inside the 320x240 TV, and SHALL then rest the ghost above the last Step_Pumpkin.
6. WHILE the Celebration runs and Reduced_Motion_Mode is on, THE Ghost_Hop_Scene SHALL show the ghost in one static happy pose above the last Step_Pumpkin, with no loop and no particles.
7. WHEN the final Hop lands, THE Ghost_Hop_Scene SHALL play the Jingle once.
8. WHILE the Completion_View is shown, THE Ghost_Hop_Scene SHALL keep drawing the resting ghost and the glowing Step_Pumpkins under the Completion_View.

### Requirement 10: Ready for summary in the cartridge contract

**User Story:** As a developer, I want a game to say when its ending is done, so that the summary does not cover a celebration that is still playing.

#### Acceptance Criteria

1. THE Cartridge_Contract SHALL add to the Game_Logic interface an optional function `isReadyForSummary(state)` that returns a boolean.
2. WHILE the Shell_Flow is in the Playing state, WHEN `isReadyForSummary(state)` becomes true, THE Console_Controller SHALL show the Completion_View and start the Completion_Scanner.
3. IF a Game_Logic has no `isReadyForSummary` function, THEN THE Console_Controller SHALL use `isComplete(state)` in its place, so that the game keeps the behaviour of therapist-panel Requirement 4.11.
4. WHILE `isComplete(state)` is true and `isReadyForSummary(state)` is false, THE Console_Controller SHALL keep stepping the Game_Logic with the elapsed time and the Signal_Events of each frame.
5. WHILE the Therapist_Panel is open, THE Console_Controller SHALL give the Game_Logic no elapsed time, so that the Celebration_Clock pauses.
6. WHEN the Eject_Button is activated while `isComplete(state)` is true, THE Console SHALL show the Summary with the target marked as reached.
7. FOR ALL Ghost_Hop_States with `isReadyForSummary(state)` true, `isComplete(state)` SHALL be true.
8. FOR ALL Ghost_Hop_States with `isComplete` true, THE Ghost_Hop_Logic SHALL report Ready_For_Summary after at most CELEBRATION_MS of total elapsed time with no further Signal_Event.
9. FOR ALL sequences of Signal_Events and elapsed times, Ready_For_Summary SHALL stay true once it is true.

### Requirement 11: Press during the celebration and the session summary

**User Story:** As a therapist, I want the repetition count to match the hops the child made, so that the summary is a true record of the exercise.

#### Acceptance Criteria

1. WHEN the Ghost_Hop_Logic receives a `press` Signal_Event while `isComplete` is true and Ready_For_Summary is false, THE Ghost_Hop_Logic SHALL report Ready_For_Summary as true in the returned state.
2. WHEN the Ghost_Hop_Logic receives a `press` Signal_Event while `isComplete` is true, THE Ghost_Hop_Logic SHALL keep the Position, the Reached_Steps and the Step_Reveal unchanged.
3. THE Console_Controller SHALL count as a repetition in the Session_Tracker each `press` Signal_Event that reaches the Game_Logic while `isComplete` is false for the receiving state, and no other `press` Signal_Event.
4. WHILE `isComplete(state)` is true, THE Console_Controller SHALL still pass the elapsed time and the `release` and `hold` Signal_Events to the Session_Tracker.
5. WHEN a `press` Signal_Event ends the Celebration, THE Console_Controller SHALL start the Completion_Scanner with no choice performed by that `press` Signal_Event.
6. FOR ALL Timelines and all Filter_Settings in the allowed ranges, THE Session_Summary repetition count of a Ghost Hop run SHALL equal the number of `press` Signal_Events that moved the ghost, which equals the final Position.

### Requirement 12: View settings for game scenes

**User Story:** As a therapist, I want high contrast and reduced motion to reach the game itself, so that the whole TV picture fits the child.

#### Acceptance Criteria

1. THE Cartridge_Contract SHALL add to the Game_Scene constructor arguments a function `getViewSettings()` that returns the current `highContrast` and `reducedMotion` values of the Console_Settings.
2. WHEN the therapist changes `highContrast` or `reducedMotion` while a Game_Scene runs, THE Phaser_Host SHALL return the new values from `getViewSettings()` from the next frame on.
3. WHEN `getViewSettings()` returns a changed value, THE Ghost_Hop_Scene SHALL draw the next frame in the new mode without restarting the run and without changing the Ghost_Hop_State.
4. THE Cartridge_Contract SHALL keep the Game_Scene constructor arguments `getState` and `soundVolume`, so that the CANDLE KEEPER and MUSIC BOX scenes build and run unchanged.
5. THE Cartridge_Contract SHALL stay importable without loading Phaser.

### Requirement 13: Reduced motion

**User Story:** As a therapist of a child who is sensitive to motion, I want the game to keep its feedback with little movement, so that the child can play calmly.

#### Acceptance Criteria

1. WHILE Reduced_Motion_Mode is on, THE Ghost_Hop_Scene SHALL draw the resting ghost with no idle float.
2. WHILE Reduced_Motion_Mode is on, THE Ghost_Hop_Scene SHALL show each Hop as a move to the new step in one frame or as a fade of 200 ms or less, with no arc.
3. WHILE Reduced_Motion_Mode is on, THE Ghost_Hop_Scene SHALL move no Parallax_Layer, star or cloud other than with a View_Offset change, and SHALL show no Star_Puff.
4. WHILE Reduced_Motion_Mode is on, THE Ghost_Hop_Scene SHALL keep the Boing, the Step_Pumpkin lighting, the Glow, the Reveal_Clouds and the Jingle.

### Requirement 14: High contrast

**User Story:** As a therapist of a child with low vision, I want a clear high-contrast picture, so that the child sees the ghost and the pumpkins.

#### Acceptance Criteria

1. WHILE High_Contrast_Mode is on, THE Ghost_Hop_Scene SHALL draw every sprite with the high-contrast mapping of the Game_Palette.
2. WHILE High_Contrast_Mode is on, THE Ghost_Hop_Scene SHALL draw no Light_Pool, no dithered glow, no sky dither and no CRT-like effect.
3. WHILE High_Contrast_Mode is on, THE Ghost_Hop_Scene SHALL draw the face of an unlit Step_Pumpkin in hcBg and the face of a lit or glowing Step_Pumpkin in hcAccent.
4. WHILE High_Contrast_Mode is on, THE Ghost_Hop_Scene SHALL draw the Reveals and the count in hcInk or hcAccent on hcBg.
5. FOR ALL Prop_Sprites of the Shared_Art_Module, at least half of the opaque pixels inside the 1-px outline SHALL map to a high-contrast colour other than hcBg.

### Requirement 15: Sound

**User Story:** As a child, I want a soft boing for each hop and a little tune at the end, so that I hear what my action did.

#### Acceptance Criteria

1. THE Ghost_Hop_Scene SHALL play every sound through the Shared_Beep_Player and SHALL create no AudioContext.
2. THE Shared_Beep_Player SHALL accept an optional end frequency for a beep and SHALL glide the pitch from the start frequency to the end frequency over the beep's duration.
3. THE Shared_Beep_Player SHALL provide a phrase function that schedules a list of notes on the audio clock and reports one sound interval from the start of the first note to the end of the last note.
4. WHEN the Ghost_Hop_Scene starts a Hop, THE Ghost_Hop_Scene SHALL play one Boing: a triangle or sine tone of 100 to 160 ms that starts at 440 + 40 × (Position modulo 8) Hz and glides in pitch, with a peak gain of 0.25 or less before the limiter.
5. THE Jingle SHALL be an original music-box phrase of 8 notes or fewer and 2,500 ms or less in total, with triangle or sine tones and a peak gain of 0.25 or less before the limiter.
6. WHILE `signalSource` is `sound`, THE Console SHALL ignore the microphone from the start of each Boing and of the Jingle until 150 ms after its end.
7. THE Ghost_Hop_Scene SHALL play no background music.
8. WHILE the volume setting is 0, THE Shared_Beep_Player SHALL play no Boing and no Jingle.
9. THE Sound_Cues function SHALL return one Boing cue for an update that moved the ghost, and one Jingle cue for the update in which the Celebration_Clock first reaches HOP_MS.
10. FOR ALL sequences of Signal_Events and elapsed times, THE Sound_Cues function SHALL return a Boing cue exactly for the updates that moved the ghost, and at most one Jingle cue per run.

### Requirement 16: Shared art module

**User Story:** As a developer, I want the ghost and the autumn night in one shared module, so that CANDLE KEEPER can reuse them without importing another app.

#### Acceptance Criteria

1. THE Shared_Art_Module SHALL live in `skeleton/src/art/`, SHALL import no Phaser and no DOM module, and SHALL be exported through `skeleton/src/index.ts`.
2. THE Game_Palette SHALL hold 32 colours: the 16 console PALETTE tokens and 16 game tokens in four 4-tone ramps named moss, stone, night sky and warm light.
3. THE Game_Palette SHALL map each of its 32 colours to exactly one of the high-contrast colours hcBg, hcInk, hcAccent and hcWarn, and SHALL map the 16 console tokens as HIGH_CONTRAST does.
4. THE Shared_Art_Module SHALL give each Game_Palette colour one unique sprite character, and SHALL keep the 16 SPRITE_PALETTE characters for the 16 console tokens.
5. THE Shared_Art_Module SHALL provide a texture-data function that returns the rows and the character-to-colour map of a game sprite for normal mode or for High_Contrast_Mode.
6. THE Shared_Art_Module SHALL provide the HD_Ghost in frames of 32 by 32 art px with these animations: idle float, hop (take-off and in air), land squash, wave, happy loop, and carry with a candle for CANDLE KEEPER.
7. THE HD_Ghost SHALL keep the look of the console ghost: a round dome head, a wide body, three scalloped bumps at the hem, two big `ink` eyes, one `pumpkin` cheek mark under the left eye, the ghost ramp `dusk` to `mint` to `cream`, and no mouth with teeth.
8. THE HD_Ghost SHALL show a small round hand nub only in the wave and carry animations.
9. THE Shared_Art_Module SHALL provide the Night_World_Tiles: sky layers with stars, the moon, far hills with a cottage, near hills, round trees, a pumpkin patch, a picket fence, the ground with grass, grass tufts, the Start_Stump, at least 3 Step_Pumpkin variants in the unlit, lit and Glow states, the small pumpkin in the unlit, lit and Glow states, the Reveal_Cloud and star particles.
10. THE Shared_Art_Module SHALL list every game animation as an AnimSpec in one exported list, with 2 to 6 frames per animation and frame 0 as the calm resting look.
11. THE Ghost_Hop timing constants (HOP_MS, the 10,000 ms idle time, WAVE_MS, CELEBRATION_MS, the scroll time, the Star_Puff time and the Happy_Loop time) SHALL be named constants in the Ghost_Hop_Logic or the Shared_Art_Module.
12. THE console art in `skeleton/src/console/art/` SHALL keep its 16-colour PALETTE, its sprites and the 16x16 GHOST for the console screens.
13. FOR ALL sprites of the Shared_Art_Module, every character SHALL be transparent or a Game_Palette sprite character, and all frames of one animation SHALL have the same width and height.
14. FOR ALL looping AnimSpecs of the Shared_Art_Module, `withinFlashLimit` SHALL be true.

### Requirement 17: Art quality and style

**User Story:** As a child, I want rich, warm and cute pixel art, so that the game is a joy to look at.

#### Acceptance Criteria

1. FOR ALL Prop_Sprites of the Shared_Art_Module, every opaque pixel next to a transparent pixel SHALL be `ink` (one 1-px outline).
2. THE Shared_Art_Module SHALL shade every Prop_Sprite for one light source, the moonlight from the top-left.
3. THE Shared_Art_Module SHALL draw glows, Light_Pools and the night sky with ordered (Bayer) dithering, and SHALL use no gradient, no alpha edge, no blur and no anti-aliasing.
4. WHILE High_Contrast_Mode is off, THE Ghost_Hop_Scene SHALL draw a steady Light_Pool around the moon and around each lit or glowing Step_Pumpkin.
5. THE Night_World_Tiles SHALL show a friendly autumn night with no grave, gravestone, cross, skull, bones, coffin, cemetery fence, church or dead tree.
6. THE Night_World_Tiles SHALL give every Step_Pumpkin and small pumpkin a smiling face with round or happy eyes and no sharp teeth.
7. THE Shared_Art_Module art SHALL be original, and SHALL copy no character, sprite, tile or trademark of an existing game, including the games that inspired the art style.

### Requirement 18: Cartridge label art

**User Story:** As a child choosing a cartridge, I want the GHOST HOP label to show the ghost and a gravestone, so that I recognise the game on the shelf.

#### Acceptance Criteria

1. THE Sprite_Kit SHALL redraw the `ghost` cartridge-spine sprite to show the ghost above a gravestone in an icon area of at least 8 by 10 art px.
2. THE `ghost` cartridge-spine sprite SHALL keep the 12x28 size of the other cartridge spines and SHALL use only the 16 console sprite characters.
3. THE `ghost` cartridge-spine sprite SHALL draw the ghost, with both eyes visible, and the gravestone as two separate shapes, each with an `ink` outline.
4. THE Sprite_Kit SHALL keep the other cartridge-spine sprites and the default spine unchanged.

### Requirement 19: Steering documents

**User Story:** As a developer, I want the steering files to describe the new game art rules, so that later games follow the same rules.

#### Acceptance Criteria

1. THE Design_System_Steering SHALL state that the console keeps its 16 colours and that Game_Scenes and the Shared_Art_Module may use the 32-colour Game_Palette, and SHALL list the 16 game tokens with their hex values and high-contrast values.
2. THE Design_System_Steering SHALL allow for games: layered parallax, dithered Light_Pools, small particle effects, the HD_Ghost of 32x32 art px with 2 to 6 frames per animation, and Pose_Sequences.
3. THE Design_System_Steering SHALL state that looping animations change at most 3 times per second, and that a Pose_Sequence started by a signal may change pose faster because its frames keep the same colours and do not flash.
4. THE Design_System_Steering SHALL allow one Jingle at the end of a game (8 notes or fewer, 2,500 ms or less) and the Boing with a pitch glide (100 to 160 ms), in addition to the existing blip and two-note chime rules.
5. THE Design_System_Steering SHALL name `skeleton/src/art/` as the source of truth for game art and SHALL add `skeleton/src/art/**` to its fileMatch patterns.
6. THE Structure_Steering SHALL list `skeleton/src/art/` as the pure shared game-art module exported through `skeleton/src/index.ts`, and SHALL keep `skeleton/src/console/art/` for console art.
7. THE design-system steering unit test SHALL check the new fileMatch pattern list and every Game_Palette hex value.

### Requirement 20: Accessibility and safety

**User Story:** As a therapist, I want GHOST HOP to be safe, readable and playable with one signal, so that every child in my care can use it.

#### Acceptance Criteria

1. THE Ghost_Hop_Scene SHALL change the brightness of any element at most 3 times per second, including the Step_Pumpkins, the Light_Pools, the stars, the Glow and the particles.
2. THE Ghost_Hop_Scene SHALL show the Glow as a steady light that switches on once per run.
3. THE Ghost_Hop_Cartridge SHALL contain no losing, no penalty, no failure wording and no fail state.
4. FOR ALL repetition targets from 1 to 100 and all Filter_Settings in the allowed ranges, THE Ghost_Hop_Logic fed by the Signal_Engine SHALL report `isComplete` after exactly `repetitionTarget` Accepted_Signals, and SHALL report Ready_For_Summary within CELEBRATION_MS after that with no further signal.
5. THE Ghost_Hop_Scene SHALL draw all game text at glyph scale 2 or more, readable under the CRT_Overlay.
6. THE Ghost_Hop_Scene SHALL read no keyboard, pointer, microphone or motion input.
7. THE Ghost_Hop_Cartridge SHALL use only cute, friendly imagery that is not frightening for small children.
8. THE Ghost_Hop_Cartridge SHALL store no data, send no data off the device, and use no AI or LLM at runtime.
9. THE Ghost_Hop_Cartridge text, the I18n strings of this feature and the README SHALL contain no medical claim.

### Requirement 21: Purity, boundaries and tests

**User Story:** As a developer, I want the game rules in pure code with property tests, so that regressions are caught without a browser.

#### Acceptance Criteria

1. THE Ghost_Hop_Logic SHALL import no Phaser and no DOM module, and SHALL change its state only through `create`, Signal_Events and elapsed time.
2. THE Ghost_Hop_Logic `update` function SHALL leave its input state unchanged.
3. THE Row_Layout, the Camera_Function, the Hop_Path, the Reveal_Sequence and the Sound_Cues function SHALL be pure and importable without Phaser.
4. THE tests of this feature SHALL be in `tests/unit`, `tests/property` (fast-check) and `tests/invariants`, and SHALL import no Phaser.
5. THE art-boundary invariant test SHALL check `skeleton/src/art/` and `apps/ghost-hop/logic.ts` for Phaser imports and DOM use.
6. THE public-API invariant test SHALL check that `skeleton/src/index.ts` exports the Shared_Art_Module and has no static Phaser import.
7. THE placeholder-logic property test SHALL cover only the apps that still ship the Placeholder_Game, and every other existing test SHALL keep passing.
8. FOR ALL Ghost_Hop_States with `isComplete` false, all lists of Signal_Events and all elapsed times, the Position after `update` SHALL equal the lower of the Step_Count and the Position before plus the number of `press` Signal_Events (progress grows by exactly one step per accepted press).
9. FOR ALL sequences of Signal_Events and elapsed times, the Position, the set of Reached_Steps, `progress`, `isComplete` and Ready_For_Summary SHALL not decrease (progress never goes down).
10. FOR ALL Ghost_Hop_States, `progress` SHALL equal the Position divided by the Step_Count, within 0 and 1 inclusive.
11. FOR ALL Timelines and all Filter_Settings in the allowed ranges, a Ghost Hop run driven through the Console_Controller with a fake clock SHALL end with a Session_Summary repetition count equal to the final Position.

### Requirement 22: Pumpkin steps and reveal clouds, no graves

**User Story:** As a parent of a small child, I want the ghost to hop along big friendly pumpkins in a cosy autumn night, with the numbers and letters on little clouds, so that nothing in the game makes my child think of graves.

#### Acceptance Criteria

1. THE Ghost_Hop_Scene SHALL show no grave, gravestone, cross, skull, coffin, cemetery fence, church or dead tree, and SHALL draw its backdrop as a friendly autumn night: the smiling moon, stars, fireflies, hills, a cottage with lit windows, round trees, a picket fence and a pumpkin patch.
2. THE Ghost_Hop_Scene SHALL draw each step of the Row as a big Step_Pumpkin that is dark and moonlit while it is not a Reached_Step, lit from inside with a warm, steady glow and a Light_Pool from the moment the Hop to it lands, and in the brighter Glow from the final landing on; lighting up SHALL change the colours of a Step_Pumpkin only, never its shape.
3. WHEN a Hop to a Step_Pumpkin lands and the Step_Reveal is not `none`, THE Ghost_Hop_Scene SHALL show the Reveal on a Reveal_Cloud floating over that step, above the ghost resting there, in two steps REVEAL_STEP_MS apart (the empty cloud, then its text), or at once WHILE Reduced_Motion_Mode is on.
4. THE Reveal_Cloud SHALL fit every Reveal of every step index from 1 to 100 in both languages, the acute, the dot and the ogonek of the PL letters included, with every glyph pixel at least one cloud pixel inside the cloud's outline, and SHALL be at most 44 art px wide, so that the clouds of neighbouring steps never touch.
5. THE Ghost_Hop_Scene SHALL draw Position 0 as the Start_Stump, a low friendly tree stump that is not a step.
6. WHILE High_Contrast_Mode is on, THE Ghost_Hop_Scene SHALL draw the Start_Stump white with black lines, the Step_Pumpkins orange with black seams and their faces as in Requirement 14.3, and the Reveal_Clouds white with black text, and SHALL leave out the cottage, the trees, the pumpkin patch and the glow round a lit step.

### Requirement 23: A sunny day look

**User Story:** As a parent or a therapist, I want the games to follow the day or night look chosen on the console, so that a child who is afraid of the dark, or who plays in the morning, gets a bright and friendly day, and a child who loves Halloween keeps the night.

#### Acceptance Criteria

1. THE shared game art SHALL have a Day_Palette (`GAME_DAY_PALETTE`): a day colour for each of the 32 game tokens, the 16 console tokens unchanged (the ghost, the pumpkins, the wood, the flames and every text pair look the same) and the 16 ramp tokens sunlit (a blue sky with a pale haze, sunlit greens, whitewashed stone, the same warm light); every game text pair SHALL stay at least 7:1 by day and every prop's `ink` outline at least 4.5:1 on the day sky, hills, path and wall.
2. WHILE High_Contrast_Mode is on, THE Ghost_Hop_Scene SHALL draw its high-contrast art whatever the time of day: high contrast wins over the day.
3. WHILE the console's `theme` is `day`, THE Ghost_Hop_Scene SHALL draw the row in a sunny autumn day: a blue sky with a soft ordered dither and no stars, a warm sun with a gentle, wide-awake face and steady rays where the moon and its halo are, white clouds, hazy far hills, the cottage with sky in its windows, sunlit trees and butterflies where the fireflies are; a Step_Pumpkin SHALL be pale and sun-washed until it is a Reached_Step, then lit as at night (a bright body, its face aglow, its steady glow ring and Light_Pool), so lighting up still reads in full sun.
4. THE Ghost_Hop_Scene SHALL read the `theme` from `getViewSettings()` every frame; WHEN it changes while a run goes on, THE scene SHALL change its look in the next frame without restarting the run or changing the Game_Logic state, the Position, the reveals, the view or the sound; THE Game_Logic SHALL never read the theme.
5. THE butterflies SHALL beat their wings no faster than the fireflies pulse (2 frames, 2 changes a second, `BUTTERFLY_ANIM` in `GAME_ANIMATIONS`), resting on frame 0 with their wings raised; the sun and its rays SHALL never move or pulse.

### Requirement 24: Big, clear reveals

**User Story:** As a child with poor sight, I want the letter or number over each step to be big and clear, so that I can read it from where I sit.

#### Acceptance Criteria

1. THE Ghost_Hop_Scene SHALL draw every Reveal in the Pixel_Font at glyph scale 4 (a capital 20 x 24 art px), and a Reveal too wide for the widest cloud at that scale ("100") at glyph scale 3, in `ink` on its `cream` Reveal_Cloud (at least 7:1) at night and by day, and black on a white cloud in High_Contrast_Mode.
2. THE Reveal_Cloud SHALL be 50 art px tall and as wide as its Reveal needs: 42 px for every letter or digit, the ink plus 7 px on each side for a longer number, never wider than 60 px, so that two clouds one row spacing (64 px) apart keep at least 4 px of sky between them; its outline SHALL billow with round lumps on top and at the sides.
3. THE Row_Layout SHALL keep every Reveal_Cloud inside the 320 x 240 view with its step, above the resting ghost and clear of the progress display, the moon and its halo at every View_Offset the camera shows (the cloud band is y 79..129).
4. THE kiro8 acute of Ć, Ń, Ó, Ś and Ź SHALL be drawn at glyph scale 4 as a slanted stroke rising to the right, lifted 2 art px off the capital, so that the letter reads as Polish; the dot of Ż SHALL be lifted the same way and the ogonek of Ą and Ę SHALL stay on the cloud with at least one cloud pixel round it.

### Requirement 25: The reveal appears with its cloud

**User Story:** As a child, I want the letter to be there as soon as my ghost lands, so that I can say it at once.

#### Acceptance Criteria

1. WHEN a Hop to a Step_Pumpkin lands and the Step_Reveal is not `none`, THE Ghost_Hop_Scene SHALL show the Reveal_Cloud with its Reveal in that render, and SHALL keep both shown until the run ends (this replaces the two steps of Requirement 22.3).
2. WHILE Reduced_Motion_Mode is off, THE Ghost_Hop_Scene MAY let a new Reveal_Cloud settle up into its place from 3 art px lower within 200 ms, in whole pixels, with its Reveal readable all the way; WHILE Reduced_Motion_Mode is on, THE cloud SHALL appear in its place.

### Requirement 26: The sun and the moon on top of the sky

**User Story:** As a child, I want the friendly moon (or the sun) to stay in front of the sky, so that a cloud never hides its face, its glow or its rays.

#### Acceptance Criteria

1. THE Ghost_Hop_Scene SHALL draw the night clouds (the white clouds by day) behind the moon's halo (the sun's rays) and the halo behind the moon's (the sun's) face (`SKY_DEPTH`: clouds, then halo, then face), so that no cloud, star or framing piece ever covers the moon, the sun, the halo or the rays.

### Requirement 27: The whole alphabet by default

**User Story:** As a therapist, I want the letter run to cover the whole alphabet unless I set a length, so that a child meets every letter.

#### Acceptance Criteria

1. WHEN the console gives the Ghost_Hop_Logic a repetition target of 26 (the EN alphabet) or 32 (the PL alphabet), THE Row_Layout SHALL lay out that many Step_Pumpkins and THE Ghost_Hop_Scene SHALL scroll the row as in Requirement 6, with every Reveal_Cloud placed as in Requirement 24.3.
2. THE screenshot harness SHALL put a scenario's own length into the settings link (`reps`), so that the default alphabet length applies only to the scenarios that set none.

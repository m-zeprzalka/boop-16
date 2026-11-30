# Requirements Document

## Introduction

CANDLE KEEPER is game 2 of Skeleton Key, in `apps/candle-keeper/`. It replaces the Placeholder_Game there. Therapy goal: holding a signal (a long press, a long voice sound, a long breath out). Best signals: sound and press.

The game shares the world and the ghost with GHOST HOP. A windy path runs through the cosy autumn night to a friendly Old_House, with one unlit Lantern per repetition along the way. The ghost starts at the beginning of the path, by the first Lantern, holding a candle. While the signal is on, the ghost lifts the candle and shields it from the wind, the flame grows and a Glow_Ring over the ghost's head fills up. When the hold threshold is reached (a hold event), the ghost floats to the next Lantern and lights it: one repetition. If the signal goes off earlier, the ghost lowers the candle and rests; the ring empties slowly and the flame gets smaller but never goes out. Progress never goes back. There is no losing and no timer, and the wind is only visual. When every Lantern is lit, the windows of the Old_House light up, a warm Jingle plays, and the console shows the session summary with the longest hold.

The art is original pixel art in the detailed 16-bit to 32-bit style of GHOST HOP. It reuses the HD_Ghost and the Night_World_Tiles of `skeleton/src/art/` and adds the new shared pieces there (Lanterns, the Old_House, Wind_Leaves, Grass_Sway, Candle_Flames, the Glow_Ring, new candle poses), so both games can use them. Apps never import each other.

The feature also adds an optional repetition count to the cartridge contract, turns a Direct_Press into a tap, redraws the Candle Keeper cartridge label, moves three tests off the Candle Keeper placeholder, and updates the steering files.

This feature supports exercises set by a therapist. It is not a medical device.

Out of scope: MUSIC BOX, PUMPKIN CATCH, changes to the Signal_Engine, new console settings, an idle invitation animation, spoken reveals, wind sound or any other ambient sound, and the motion adapter.

## Decisions

These decisions settle the open points of the feature description. Later documents follow them.

1. **Repetition count.** The Game_Logic interface gains an optional `repetitions(state)`. When a Game_Logic has it, the Console_Controller takes the summary's repetition count from it in every summary it shows (completion view, eject summary, `gameSummary`). Active time and longest hold still come from the Session_Tracker. Candle Keeper returns the Lit_Count, the number of Lanterns lit by hold events. A Game_Logic without the function keeps today's press count, so Ghost Hop and Music Box are unchanged. In Candle Keeper the accepted signal of the exercise is the hold event (a press shorter than the hold threshold is a rest), so the count still equals the number of accepted signals. Proposed steering wording for `tech.md` property 6 and `one-signal-rules.md`: "The repetition count in the summary equals the number of accepted signals: accepted presses, or accepted holds in a hold game."
2. **No sound while the signal is on.** In sound mode every sound of the app opens a Mute_Window. A Mute_Window that starts while an accepted signal is on releases that signal at the window's start (signal-engine Requirement 6.4) and then treats the raw signal as off until the next change to on (6.6). A chime during a breath or a voice sound would cut the child's hold. A game never knows the source, so Candle Keeper applies the rule in every mode: it plays no sound while a press is open (between a press and its release). The Lantern_Chime of a hold event waits and plays in the first update after the release; the Jingle plays after the last release. Sound_Cues is a pure function of the previous and the returned state, like Ghost Hop's `soundCues`. The Lantern_Chime lasts at most 250 ms, so the microphone is ignored for at most 400 ms right after the child stops, while the child breathes in. A sound that starts in that time is not heard and has to start again; this follows from the existing audio rule.
3. **One Lantern per on-period.** The Signal_Engine gives at most one hold event per on-period, so the child releases and presses again for the next Lantern. After a hold event the Glow_Ring shows full while the ghost floats to the next Lantern (FLOAT_MS), then resets to empty. A press that starts during the Float begins a new ring at once, so no input is lost. If the child keeps holding after the Float, the ghost rests the candle at the new Lantern and the ring stays empty until the next press, which shows the child that the hold is done.
4. **Ring timing.** The Candle_Keeper_Logic takes `holdThresholdMs` from the GameSettings at create. The Hold_Clock is the game time since the open press. While the press is open, Ring_Fill = Ring_Start + (1 − Ring_Start) × min(1, Hold_Clock / Hold_Threshold), where Ring_Start is the ring left from the last rest (0 after a Lantern or after a full drain). This equals the recommended Hold_Clock / Hold_Threshold whenever the ring starts empty, and it reaches 1 at the same moment. It differs only for a press during a rest: the ring continues instead of dropping to 0, because a drop at every quick tap would make the ring and the flame blink faster than 3 times per second. After an early release the ring stays still for RING_REST_MS (500 ms), then empties at a rate that drains a full ring in RING_DRAIN_MS (1,500 ms); the pause keeps quick taps from turning the ring up and down. The Lantern lights on the hold event, never on the ring value, and the ring snaps to 1 on the hold event. A live change of the hold threshold reaches the Signal_Engine but not the running state, so the ring may wait at full or jump to full, and progress is never affected. The Flame_Size follows the ring in 4 sizes and is never 0. The ghost lifts the candle at the press event, which comes after the acceptance delay; during the acceptance delay the game sees nothing, as in every game.
5. **Same as Ghost Hop.** Celebration gating (`isReadyForSummary`), view settings (`getViewSettings()` for high contrast and reduced motion), the Shared_Beep_Player (one limiter, `onSound`, `playPhrase`) and the completion flow work as in the ghost-hop spec. The Celebration runs from the final hold event to Ready_For_Summary. A press during the Celebration ends it at once and is not a repetition; the house windows then light at once with no Jingle. The Finale (house windows and Jingle) starts when the final Float has ended and no press is open, and CELEBRATION_MS (3,000 ms) counts from the Finale start. If the child keeps holding after the last Lantern, the ghost waits by the house; EJECT still shows the summary with the target marked as reached.
6. **Start.** The ghost starts at the Start_Stop, the beginning of the path, with Lantern 1 at the next Stop to its right. The path has exactly `repetitionTarget` Lanterns, one at each Stop 1 to N. A hold event floats the ghost from Stop p to Stop p + 1 and lights Lantern p + 1. This mirrors the ghost-hop Start_Stump; the ghost-hop Start_Stump also stands at the Start_Stop.
7. **Shared art.** The new pieces go to `skeleton/src/art/`: path Lanterns (unlit and lit, with a Lantern_Tag for reveals), the Old_House (windows unlit and lit), Wind_Leaves, Grass_Sway frames, Candle_Flame sizes, Glow_Ring segments, a Lantern icon for the progress display, and two new HD_Ghost animations (`lift`, `shield`). The `carry` frames, which only Candle Keeper uses, lose their drawn flame, and every candle frame gives a Wick_Anchor where the scene draws the Candle_Flame. The Path_Layout and its Camera_Function also live there. The Night_World_Tiles and the HD_Ghost are reused, never redrawn. `design-system.md` gets a short Candle Keeper note; `structure.md` needs no change.
8. **Reduced motion and high contrast.** Reduced motion: no wind animation, no leaf drift, no grass sway, no flame sway, the Float is a one-frame move or a fade of 200 ms or less, the view jumps, no particles, one static happy pose. The ring still fills and empties, because it is information, but it never pulses. High contrast: the game's high-contrast palette, the ring as solid segments in hcAccent on hcBg (at least 7:1), no Light_Pools, no dither, no glow.
9. **Step reveals.** When `stepReveal` is `numbers` or `letters`, the Reveal of Lantern k (`revealAt`, kind and language fixed at create) appears on the Lantern_Tag of Lantern k when that Lantern is lit, and stays until the run ends.
10. **A direct press is a tap.** In sound mode a click outside every button reaches the game as a Direct_Press with no release. In Candle Keeper that would leave a press open for the rest of the run, which would block every sound cue and keep the candle lifted. The Console_Controller therefore queues a release with the same timestamp after each Direct_Press. Ghost Hop and the Scanners ignore the release, and the Session_Tracker records a 0 ms hold, which changes neither the longest hold nor the active time.
11. **Tests.** Three existing tests use `apps/candle-keeper/logic.ts` as a placeholder logic: `tests/property/console-flow.property.test.ts`, `tests/unit/console-controller.test.ts` and `tests/property/placeholder-logic.property.test.ts`. They switch to the Music Box placeholder logic or a test-local placeholder, and the placeholder-logic property test drops `candle-keeper`.
12. **Owner feedback: big letters and short sounds.** Some children have poor sight, and the default sound was still too long for a child. The reveals become big and clear: kiro8 at glyph scale 4 (a capital 20 x 24 art px), on bigger tags nailed to taller lamp posts, which stand half way between two Stops on a wider path (spacing 92). A tag is as wide as its reveal needs. The required hold is only the therapist's Hold_Threshold (default now 300 ms): the Lantern lights in the render of the hold event, so the child sees at once that the sound was long enough, and the ghost floats over to it afterwards. The Lantern_Chime gets shorter (160 ms), so in sound mode the microphone is ignored for 310 ms after the release instead of 400 ms (Decision 2). The level length defaults to the alphabet of the console language when the run shows letters (26 EN, 32 PL), set by the console.
13. **The sun and the moon on top.** In the sky the clouds drift behind the moon's halo (the sun's rays by day), and the moon's (the sun's) face is drawn over both, so nothing in the sky ever covers them.

## Glossary

- **Console**: The whole browser shell of the console-shell spec: console body, TV, shelf, EJECT button and hatch.
- **Console_Controller**: The pure orchestration module `skeleton/src/console/console-controller.ts` that steps the Shell_Flow, the Scanners, the Game_Logic and the Session_Tracker.
- **Phaser_Host**: The module `skeleton/src/console/phaser-host.ts` that mounts the Game_Scene on the TV viewport.
- **Shell_Flow**: The pure state machine with the screens Home, Inserting, Playing and Summary.
- **Scanner**: The pure highlight scanner of the shelf and of the Completion_View choices.
- **Cartridge_Contract**: The TypeScript interfaces in `skeleton/src/cartridge.ts` (Manifest, GameSettings, Game_Logic, Game_Scene constructor, ViewSettings).
- **Game_Logic**: The pure `logic.ts` module of a cartridge, as defined by the Cartridge_Contract.
- **Game_Scene**: The render-only Phaser `scene.ts` module of a cartridge.
- **GameSettings**: The settings record passed to `Game_Logic.create`: `repetitionTarget`, the three filters, `language` and `stepReveal`.
- **Session_Tracker**: The pure module `skeleton/src/session/session-tracker.ts` that builds the Session_Summary from Signal_Events and elapsed time.
- **Session_Summary**: Repetition count, active time and longest hold of one game run.
- **Completion_View**: The summary and the choices "play again" and "EJECT" drawn on the TV when a game is ready for the summary.
- **Eject_Button**: The EJECT button on the console body.
- **Signal_Engine**: The pure engine that turns an on/off Timeline into press, release and hold events with the Filter_Settings.
- **Signal_Event**: One event of type `press`, `release` or `hold` from the Signal_Engine or the Console_Controller.
- **Filter_Settings**: Acceptance delay 0-2000 ms, ignore-repeat window 0-3000 ms, hold threshold 300-5000 ms.
- **Timeline**: A sequence of timestamped raw on/off changes fed to the Signal_Engine.
- **Mute_Window**: A time interval in which the Signal_Engine ignores the raw signal (signal-engine Requirement 6).
- **Direct_Press**: A press that the Console_Controller receives through `directPress` (a click outside every button in sound mode), not from the Signal_Engine.
- **Standalone_Page**: `apps/candle-keeper/index.html`, which opens the Console with the Candle Keeper cartridge inserted.
- **Placeholder_Game**: The temporary game of the console-shell spec that this feature replaces in `apps/candle-keeper/`.
- **Candle_Keeper_Cartridge**: The files in `apps/candle-keeper/`: `cartridge.json`, `logic.ts`, `scene.ts`, `index.html`, `main.ts`.
- **Candle_Keeper_Logic**: The pure Game_Logic in `apps/candle-keeper/logic.ts`.
- **Candle_Keeper_State**: The state value of the Candle_Keeper_Logic: Lantern_Count, Hold_Threshold, Lit_Count, the open press, Ring_Start, the clocks, Spent_Hold, the pending cues, Finale_Started, Ready_For_Summary, the Step_Reveal kind and the language.
- **Candle_Keeper_Scene**: The render-only Game_Scene in `apps/candle-keeper/scene.ts`.
- **Path**: The way from the Start_Stop through the Stops to the Old_House, from left to right.
- **Stop**: A resting place of the ghost on the Path: Stop 0 is the Start_Stop, Stops 1 to Lantern_Count each have one Lantern.
- **Start_Stop**: Stop 0, the beginning of the Path, where the ghost starts. No Lantern stands there.
- **Lantern**: A lantern on a post beside a Stop, unlit or lit.
- **Lantern_Count**: The number of Lanterns, equal to `repetitionTarget` rounded and clamped to 1-100.
- **Lit_Count**: The number of Lanterns lit by hold events in the current run. The ghost's Stop equals the Lit_Count.
- **Lantern_Tag**: The small wooden tag on a Lantern post that shows the Reveal of that Lantern.
- **Old_House**: The friendly old house at the end of the Path, right of the last Lantern, with windows unlit or lit.
- **Hold_Threshold**: The `holdThresholdMs` of the GameSettings at create, clamped to 300-5000 ms, kept for the whole run.
- **Open_Press**: The time from a `press` Signal_Event received by the Candle_Keeper_Logic to the next `release` Signal_Event it receives.
- **Hold_Clock**: The game time since the press that started the current Open_Press.
- **Spent_Hold**: The condition from a hold event that lit a Lantern until the next `press` Signal_Event received while `isComplete` is false. After the last Lantern the Spent_Hold lasts until the run ends.
- **Glow_Ring**: The ring of RING_SEGMENTS segments of light, round a little flame, that floats over the ghost's head and shows the current hold against the Hold_Threshold.
- **Ring_Fill**: The fill of the Glow_Ring, a number from 0 to 1, given by the Candle_Keeper_Logic for a Candle_Keeper_State.
- **Ring_Start**: The Ring_Fill at the press that started the current Open_Press, or 0 when that press came during a Spent_Hold.
- **Rest**: The condition after a release that ended an Open_Press with no hold event, until the next press.
- **Rest_Clock**: The game time since the release that started the current Rest.
- **RING_SEGMENTS**: The number of Glow_Ring segments, 12.
- **RING_REST_MS**: The time the Ring_Fill stays still at the start of a Rest, 500 ms.
- **RING_DRAIN_MS**: The time a full Glow_Ring takes to empty during a Rest, 1,500 ms.
- **Candle_Flame**: The flame of the ghost's candle, drawn at the Wick_Anchor in one of 4 sizes.
- **Flame_Size**: The size of the Candle_Flame, a whole number from 1 to 4: 1 + floor(3 × Ring_Fill), clamped to 1-4.
- **Wick_Anchor**: The whole-pixel point of the candle wick in a candle frame of the HD_Ghost, relative to the frame.
- **Candle_Pose**: The ghost's pose given by the Candle_Keeper_Logic: `resting`, `lifted`, `floating` or `celebrating`.
- **Float**: The move of the ghost from one Stop to the next after a hold event that lit a Lantern.
- **Float_Clock**: The game time since the last hold event that lit a Lantern.
- **FLOAT_MS**: The Float duration, 800 ms.
- **Float_Path**: The pure function that gives the ghost's drawn position for the Float_Clock and the Float's start and end.
- **Spark_Puff**: The small burst of 4 to 8 warm spark particles when a Lantern lights.
- **Wind**: The visual wind of the scene: Wind_Leaves, Grass_Sway and the flame sway. The Wind has no effect on the Candle_Keeper_State.
- **Wind_Leaves**: Small leaf sprites that drift across the scene with the Wind.
- **Grass_Sway**: The frames of grass bending in the Wind.
- **Celebration**: The end of a run, from the hold event that lights the last Lantern until Ready_For_Summary.
- **Finale**: The part of the Celebration in which the Old_House windows light up, the Jingle plays and the ghost does its Happy_Loop.
- **Finale_Started**: The flag of the Candle_Keeper_State that is true from the start of the Finale.
- **Celebration_Clock**: The game time since the Finale started.
- **CELEBRATION_MS**: The Finale length before Ready_For_Summary, 3,000 ms.
- **Happy_Loop**: The ghost's loop-the-loop flight during the Finale.
- **Ready_For_Summary**: The value of `isReadyForSummary(state)`.
- **Lantern_Chime**: The short sound for one lit Lantern, played after the release.
- **Jingle**: The short original warm phrase played once at the Finale start.
- **Sound_Cues**: The pure function that gives the sounds to play for one update from the previous and the returned Candle_Keeper_State.
- **Shared_Beep_Player**: The one sound player of the page from `getSharedBeepPlayer()`, with an output limiter, `playPhrase` and the `onSound` interval report.
- **Path_Layout**: The pure function that gives the whole-pixel positions of the Start_Stop, the Stops, the Lanterns, the Lantern_Tags, the Old_House and the World_Bounds for a Lantern_Count.
- **World_Bounds**: The horizontal span from a fixed margin left of the Start_Stop to a fixed margin right of the Old_House.
- **View_Offset**: The horizontal scroll, in whole art px, that the Candle_Keeper_Scene applies to its world layers inside the 320 px wide TV.
- **Camera_Function**: The pure function that gives the target View_Offset for a Path_Layout and a Stop.
- **SCROLL_MS**: The longest scroll of the view to a new target View_Offset, 600 ms.
- **Parallax_Layer**: One background layer that moves by a fixed fraction of the View_Offset.
- **Light_Pool**: A steady area of light drawn with ordered dithering.
- **Step_Reveal**: The GameSettings field `stepReveal`: `none`, `numbers` or `letters`.
- **Reveal**: The text shown on the Lantern_Tag of a lit Lantern: a number, a letter or nothing.
- **Reveal_Sequence**: The pure function `revealAt(kind, language, index)` of the Shared_Art_Module (ghost-hop Requirement 7).
- **Shared_Art_Module**: The pure game-art module in `skeleton/src/art/`, exported through `skeleton/src/index.ts`.
- **Game_Palette**: The 32 colours of the Shared_Art_Module.
- **HD_Ghost**: The shared game ghost of the Shared_Art_Module, in frames of 32 by 32 art px.
- **Night_World_Tiles**: The shared friendly autumn night of the Shared_Art_Module: sky, moon, hills, cottage, trees, pumpkin patch, picket fence, ground, path, grass, the Start_Stump, pumpkins and particles. It has no graves.
- **Candle_Keeper_Tiles**: The new shared sprites of this feature: Lanterns, Lantern_Tags, the Old_House, Wind_Leaves, Grass_Sway, Candle_Flames, Glow_Ring segments and the Lantern icon.
- **Prop_Sprite**: A sprite of a single object with an `ink` outline: a ghost frame, a Lantern, the Old_House, a Candle_Flame or a Night_World_Tiles prop.
- **Pose_Sequence**: A one-shot set of frames started by a signal.
- **AnimSpec**: The animation record of the design system: name, frame count, frames per second and idle flag.
- **Sprite_Kit**: The console sprites in `skeleton/src/console/art/sprites.ts`, including the cartridge spines.
- **Pixel_Font**: The `kiro8` font in `skeleton/src/console/art/font.ts`.
- **TEXT_PAIRS**: The text and background colour pairs of the design system, each at least 7:1 in both modes.
- **I18n**: The pure string module `skeleton/src/i18n/i18n.ts` with EN and PL strings.
- **High_Contrast_Mode**: The mode set by `highContrast`.
- **Reduced_Motion_Mode**: The mode set by `reducedMotion`.
- **CRT_Overlay**: The scanline, curve and glass overlay of the TV, off in High_Contrast_Mode.
- **Design_System_Steering**: The file `.kiro/steering/design-system.md`.
- **Tech_Steering**: The file `.kiro/steering/tech.md`.
- **One_Signal_Steering**: The file `.kiro/steering/one-signal-rules.md`.
- **Structure_Steering**: The file `.kiro/steering/structure.md`.

## Requirements

### Requirement 1: Cartridge files and manifest

**User Story:** As a developer, I want CANDLE KEEPER to be a normal cartridge, so that the console runs it like every other game.

#### Acceptance Criteria

1. THE Candle_Keeper_Cartridge SHALL consist of `cartridge.json`, `logic.ts`, `scene.ts`, `index.html` and `main.ts` in `apps/candle-keeper/`, and SHALL replace the Placeholder_Game code in these files.
2. THE Candle_Keeper_Cartridge manifest SHALL keep the id `candle-keeper`, the title "Candle Keeper" / "Strażnik Świecy", the therapy goal "Holding a signal" / "Podtrzymanie sygnału", the best signals `sound` and `press` in that order, and the `labelArt` key `candle`.
3. THE Candle_Keeper_Cartridge manifest SHALL take its `labelColors` values from the hex values of the console PALETTE.
4. THE Candle_Keeper_Cartridge files SHALL import only from `skeleton/src/index.ts` and from files in `apps/candle-keeper/`.
5. WHEN the Standalone_Page loads, THE Console SHALL open with the Candle_Keeper_Cartridge already inserted, as in console-shell Requirement 16.
6. THE Candle_Keeper_Logic SHALL implement the Game_Logic interface of the Cartridge_Contract, including `isReadyForSummary` and `repetitions`.
7. THE Candle_Keeper_Scene SHALL implement the Game_Scene constructor of the Cartridge_Contract.

### Requirement 2: The path, the lanterns and the old house

**User Story:** As a child, I want a windy path with a row of unlit lanterns leading to a little house, so that I can see where my ghost will carry the candle.

#### Acceptance Criteria

1. WHEN a Candle_Keeper_State is created, THE Candle_Keeper_Logic SHALL set the Lantern_Count to the `repetitionTarget` of the GameSettings, rounded and clamped to the whole numbers 1 to 100.
2. WHEN a Candle_Keeper_State is created, THE Candle_Keeper_Logic SHALL set the Hold_Threshold to the `holdThresholdMs` of the GameSettings clamped to 300-5000 ms, and SHALL keep the Hold_Threshold for the whole run.
3. WHEN a Candle_Keeper_State is created, THE Candle_Keeper_Logic SHALL set the Lit_Count to 0, the Ring_Fill to 0, the Candle_Pose to `resting`, Finale_Started and Ready_For_Summary to false, and SHALL record no Open_Press, no Spent_Hold, no Float and no pending sound cue.
4. THE Candle_Keeper_Scene SHALL draw on the 320x240 TV grid a night sky with stars, the moon, at least 4 Parallax_Layers, the Path from the Start_Stop through every Stop, one Lantern beside each Stop from 1 to the Lantern_Count, and the Old_House right of the last Lantern.
5. THE Candle_Keeper_Scene SHALL draw the ghost with the HD_Ghost candle frames, holding the candle, at the Stop equal to the Lit_Count.
6. THE Path_Layout SHALL give the height of each Stop from the Stop index alone, so that the same Lantern_Count always gives the same Path.
7. THE Candle_Keeper_Scene SHALL set its own camera background from the Game_Palette and SHALL draw every sprite at whole art-pixel positions.
8. THE Candle_Keeper_Scene SHALL show the progress as a Lantern icon with the count "lit / total" in the Pixel_Font at glyph scale 2 or more, and as the pixel progress meter of the design system.
9. WHEN the Console creates a new Candle_Keeper_State for a running Candle_Keeper_Scene (play again), THE Candle_Keeper_Scene SHALL draw the new state at once from the Start_Stop, with every Lantern and every Old_House window unlit, no Reveal, no Float and no sound.

### Requirement 3: Lifting the candle while the signal is on

**User Story:** As a child practising a long hold, I want the ghost to lift the candle and the glow ring to fill while I keep my signal on, so that I can see how long I am holding.

#### Acceptance Criteria

1. WHEN the Candle_Keeper_Logic receives a `press` Signal_Event while `isComplete` is false, THE Candle_Keeper_Logic SHALL start a new Open_Press with a Hold_Clock of 0 ms and SHALL set the Ring_Start to 0 during a Spent_Hold and to the current Ring_Fill otherwise, whether or not an Open_Press was already running.
2. WHILE an Open_Press runs, THE Candle_Keeper_Logic SHALL increase the Hold_Clock by the elapsed time of each update.
3. WHILE an Open_Press runs outside a Spent_Hold, THE Candle_Keeper_Logic SHALL report the Ring_Fill as Ring_Start + (1 − Ring_Start) × min(1, Hold_Clock / Hold_Threshold).
4. WHILE `isComplete` is false, an Open_Press runs outside a Spent_Hold, and the Float_Clock is at least FLOAT_MS or no Float has happened, THE Candle_Keeper_Logic SHALL report the Candle_Pose as `lifted`.
5. WHEN the Candle_Keeper_Scene renders a Candle_Keeper_State whose Candle_Pose changed to `lifted`, THE Candle_Keeper_Scene SHALL start the HD_Ghost `lift` Pose_Sequence in that same render, which is within 100 ms of the press event at a frame rate of 30 frames per second or more, and SHALL then show the `shield` animation, in which the ghost holds the candle up and cups the flame with its hand nub on the windward side.
6. THE Candle_Keeper_Scene SHALL draw the Glow_Ring over the ghost's head (Requirement 22) with floor(Ring_Fill × RING_SEGMENTS) lit segments and the other segments unlit.
7. THE Candle_Keeper_Scene SHALL draw the Candle_Flame in the Flame_Size of the current Ring_Fill at the Wick_Anchor of the drawn HD_Ghost frame.
8. THE Candle_Keeper_Logic SHALL give the Flame_Size as 1 + floor(3 × Ring_Fill), clamped to the whole numbers 1 to 4.

### Requirement 4: Lighting a lantern on a hold event

**User Story:** As a child, I want my ghost to float to the next lantern and light it when I have held long enough, so that I learn that holding makes something happen.

#### Acceptance Criteria

1. WHEN the Candle_Keeper_Logic receives a `hold` Signal_Event while the Lit_Count is below the Lantern_Count, THE Candle_Keeper_Logic SHALL increase the Lit_Count by exactly 1, set the Float_Clock to 0 ms, start a Spent_Hold and set the Ring_Fill to 1, whether or not an Open_Press is running.
2. WHEN the Candle_Keeper_Logic receives several `hold` Signal_Events in one update, THE Candle_Keeper_Logic SHALL increase the Lit_Count by 1 for each `hold` Signal_Event, up to the Lantern_Count.
3. THE Candle_Keeper_Logic SHALL change the Lit_Count only on a `hold` Signal_Event, independent of the Ring_Fill, the Hold_Clock and the Hold_Threshold.
4. WHILE the Float_Clock is below FLOAT_MS after a hold event that lit a Lantern, THE Candle_Keeper_Logic SHALL report the Candle_Pose as `floating` unless Finale_Started is true.
5. WHEN the Candle_Keeper_Scene renders a Candle_Keeper_State whose Lit_Count is larger than the Lit_Count it rendered before, THE Candle_Keeper_Scene SHALL start the Float in that same render, which is within 100 ms of the hold event at a frame rate of 30 frames per second or more.
6. WHILE Reduced_Motion_Mode is off, THE Candle_Keeper_Scene SHALL draw the Float as a smooth arc of whole-pixel steps from the ghost's drawn position to the next Stop over FLOAT_MS, with the candle held up.
7. WHEN a Float ends, THE Candle_Keeper_Scene SHALL light the Lantern of the reached Stop and keep that Lantern lit until the run ends.
8. WHEN a Float ends while Reduced_Motion_Mode is off, THE Candle_Keeper_Scene SHALL show one Spark_Puff at the lit Lantern that ends within 600 ms.
9. WHEN a `hold` Signal_Event lights a Lantern during a running Float, THE Candle_Keeper_Scene SHALL light the Lantern that the running Float was heading to at once and SHALL start the next Float from the ghost's current drawn position.
10. FOR ALL sequences of hold timings within one run, THE Float_Path SHALL give a horizontal drawn ghost position that does not decrease.
11. THE Candle_Keeper_Logic SHALL contain no fail state, no penalty and no timer that ends a run before the last Lantern is lit.

### Requirement 5: Resting after an early release

**User Story:** As a child who stops before the ring is full, I want the ghost to rest calmly and keep the candle burning, so that stopping early feels like a rest and not a failure.

#### Acceptance Criteria

1. WHEN the Candle_Keeper_Logic receives a `release` Signal_Event while an Open_Press runs outside a Spent_Hold, THE Candle_Keeper_Logic SHALL end the Open_Press, start a Rest with a Rest_Clock of 0 ms and keep the Lit_Count unchanged.
2. WHILE a Rest runs and the Rest_Clock is below RING_REST_MS, THE Candle_Keeper_Logic SHALL keep the Ring_Fill at its value at the release.
3. WHILE a Rest runs and the Rest_Clock is at least RING_REST_MS, THE Candle_Keeper_Logic SHALL lower the Ring_Fill by the elapsed time divided by RING_DRAIN_MS in each update, down to 0.
4. WHILE a Spent_Hold runs, THE Candle_Keeper_Logic SHALL report the Ring_Fill as 1 for a Float_Clock below FLOAT_MS and as 0 from FLOAT_MS on, whether or not the Open_Press is still running.
5. WHEN the Candle_Keeper_Logic receives a `release` Signal_Event while an Open_Press runs inside a Spent_Hold, THE Candle_Keeper_Logic SHALL end the Open_Press, keep the Spent_Hold and start no Rest.
6. WHEN the Candle_Keeper_Logic receives a `release` Signal_Event while no Open_Press runs, THE Candle_Keeper_Logic SHALL return the state that the same update returns with that event left out.
7. WHILE Finale_Started is false, the Float_Clock is at least FLOAT_MS or no Float has happened, and no Open_Press runs outside a Spent_Hold, THE Candle_Keeper_Logic SHALL report the Candle_Pose as `resting`.
8. WHEN the Candle_Pose becomes `resting`, THE Candle_Keeper_Scene SHALL show the ghost lowering the candle to the HD_Ghost `carry` rest frame and SHALL then play the `carry` loop.
9. WHILE the Candle_Pose is `resting`, THE Candle_Keeper_Scene SHALL keep the Candle_Flame drawn at Flame_Size 1 or more.
10. THE Candle_Keeper_Cartridge SHALL show a Rest with no failure wording, no failure sound and no change to the lit Lanterns.

### Requirement 6: Wind

**User Story:** As a child, I want a breezy, living autumn night, so that keeping the candle alight feels like a little adventure, without the wind ever taking anything away.

#### Acceptance Criteria

1. WHILE Reduced_Motion_Mode is off, THE Candle_Keeper_Scene SHALL show the Wind with Wind_Leaves that drift across the scene, Grass_Sway on the ground and a sway of the Candle_Flame.
2. THE Candle_Keeper_State SHALL hold no Wind value.
3. THE Candle_Keeper_Logic SHALL compute every state value from `create`, the Signal_Events and the elapsed time only.
4. THE Candle_Keeper_Scene SHALL draw the Wind with changes of position and pose only, with no change of colour or brightness, and SHALL play every Wind loop at 3 frame changes per second or fewer.
5. THE Candle_Keeper_Scene SHALL draw the Wind_Leaves behind the ghost, the Candle_Flame, the Glow_Ring, the Lanterns, the Lantern_Tags, the Old_House windows and the progress display.
6. THE Candle_Keeper_Scene SHALL draw the flame sway with the shape of the Candle_Flame only, keeping the Flame_Size and the colours of the flame.

### Requirement 7: Scrolling view

**User Story:** As a child, I want to always see my ghost and the next lantern, so that I know where the candle goes next.

#### Acceptance Criteria

1. THE Path_Layout SHALL return whole art-pixel positions for the Start_Stop, every Stop, every Lantern, every Lantern_Tag, the Old_House and the World_Bounds, as a pure function of the Lantern_Count.
2. WHERE the World_Bounds are 320 art px wide or less, THE Path_Layout SHALL centre the Path in the TV and THE Camera_Function SHALL return a View_Offset of 0 for every Stop.
3. FOR ALL Lantern_Counts from 1 to 100 and all Stops from 0 to the Lantern_Count, THE Camera_Function SHALL return a whole-pixel View_Offset that keeps the 320 px view inside the World_Bounds.
4. FOR ALL Lantern_Counts from 1 to 100 and all Stops below the Lantern_Count, THE Camera_Function SHALL return a View_Offset that shows the ghost at rest at the Stop, the Glow_Ring, and the next Lantern with its Lantern_Tag fully inside the 320 px view.
5. FOR ALL Lantern_Counts from 1 to 100, THE Camera_Function SHALL return for the last Stop a View_Offset that shows the ghost, the last Lantern and the whole Old_House inside the 320 px view.
6. WHEN the target View_Offset changes while Reduced_Motion_Mode is off, THE Candle_Keeper_Scene SHALL move the View_Offset to the new target within SCROLL_MS, in whole pixels on every frame, with no overshoot.
7. WHEN the target View_Offset changes while Reduced_Motion_Mode is on, THE Candle_Keeper_Scene SHALL set the View_Offset to the new target in one frame.
8. THE Candle_Keeper_Scene SHALL move each Parallax_Layer by its own fixed fraction from 0 to 1 of the View_Offset, rounded to whole pixels, with the ground and the Path at fraction 1, and SHALL cover the whole World_Bounds with every Parallax_Layer with no visible seam.
9. THE Candle_Keeper_Scene SHALL scroll by its own View_Offset and SHALL leave the camera viewport, zoom and bounds set by the Phaser_Host unchanged.

### Requirement 8: Step reveals on the lanterns

**User Story:** As a therapist, I want a number or a letter to appear on each lantern the ghost lights, so that the holding exercise can also practise counting or the alphabet.

#### Acceptance Criteria

1. WHEN a Candle_Keeper_State is created, THE Candle_Keeper_Logic SHALL take the Step_Reveal kind and the language from the GameSettings and SHALL keep both for the whole run.
2. WHEN the Lantern at Stop k is lit, THE Candle_Keeper_Scene SHALL show on its Lantern_Tag the Reveal that the Reveal_Sequence returns for the run's Step_Reveal kind, the run's language and the index k, and SHALL keep that Reveal shown until the run ends.
3. WHILE a Lantern is unlit, THE Candle_Keeper_Scene SHALL show no Reveal on the Lantern_Tag of that Lantern.
4. THE Candle_Keeper_Scene SHALL draw each Reveal in the Pixel_Font at glyph scale 2 or more, with a contrast of at least 4.5:1 between the text and the Lantern_Tag in normal mode, and in a TEXT_PAIRS colour pair of at least 7:1 on a solid backing in High_Contrast_Mode.
5. THE Path_Layout SHALL place every Lantern_Tag so that no Lantern_Tag overlaps another Lantern_Tag, the ghost at rest, the Glow_Ring, the glass of a Lantern, the Old_House or the progress display.
6. THE Candle_Keeper_Scene SHALL show Reveals as text only, with no speech.
7. FOR ALL sequences of Signal_Events and elapsed times within one run, THE Candle_Keeper_Logic SHALL keep the Step_Reveal kind and the language of the Candle_Keeper_State equal to their values at create.

### Requirement 9: End celebration

**User Story:** As a child, I want the little house to light up and a warm tune to play when every lantern is lit, so that I feel proud of finishing.

#### Acceptance Criteria

1. WHEN the Candle_Keeper_Logic receives the `hold` Signal_Event that makes the Lit_Count equal the Lantern_Count, THE Candle_Keeper_Logic SHALL report `isComplete` as true and `progress` as 1, and SHALL start the Celebration.
2. WHEN an update returns a state with `isComplete` true, a Float_Clock of at least FLOAT_MS, no Open_Press, Finale_Started false and Ready_For_Summary false, THE Candle_Keeper_Logic SHALL set Finale_Started to true and the Celebration_Clock to 0 ms in that returned state.
3. WHILE Finale_Started is true and Ready_For_Summary is false, THE Candle_Keeper_Logic SHALL increase the Celebration_Clock by the elapsed time of each update.
4. WHEN the Celebration_Clock reaches CELEBRATION_MS, THE Candle_Keeper_Logic SHALL report Ready_For_Summary as true.
5. WHILE Finale_Started is true, THE Candle_Keeper_Logic SHALL report the Candle_Pose as `celebrating`.
6. WHEN Finale_Started becomes true, or Ready_For_Summary becomes true before Finale_Started, THE Candle_Keeper_Scene SHALL light every Old_House window once and SHALL keep the windows lit until the run ends.
7. WHEN Finale_Started becomes true while Reduced_Motion_Mode is off, THE Candle_Keeper_Scene SHALL fly the ghost along one Happy_Loop of 1,200 ms or less that stays fully inside the 320x240 TV, and SHALL then rest the ghost by the Old_House.
8. WHILE the Candle_Pose is `celebrating` and Reduced_Motion_Mode is on, THE Candle_Keeper_Scene SHALL show the ghost in one static happy pose by the Old_House, with no loop and no particles.
9. WHILE `isComplete` is true and an Open_Press runs, THE Candle_Keeper_Logic SHALL keep Finale_Started false.
10. WHILE the Completion_View is shown, THE Candle_Keeper_Scene SHALL keep drawing the lit Lanterns, the lit Old_House windows and the resting ghost under the Completion_View.

### Requirement 10: Celebration gating and ending early

**User Story:** As a therapist, I want the summary to wait for the ending and a press to skip it, so that the game behaves like GHOST HOP.

#### Acceptance Criteria

1. WHEN the Candle_Keeper_Logic receives a `press` Signal_Event while `isComplete` is true and Ready_For_Summary is false, THE Candle_Keeper_Logic SHALL report Ready_For_Summary as true in the returned state.
2. WHEN the Candle_Keeper_Logic receives any Signal_Event while `isComplete` is true, THE Candle_Keeper_Logic SHALL keep the Lit_Count, the Step_Reveal kind and the language unchanged.
3. WHILE the Shell_Flow is in the Playing state, WHEN `isReadyForSummary(state)` becomes true, THE Console_Controller SHALL show the Completion_View and start the completion Scanner, as in ghost-hop Requirement 10.2.
4. WHEN the Eject_Button is activated while `isComplete(state)` is true, THE Console SHALL show the Summary with the target marked as reached.
5. FOR ALL Candle_Keeper_States with `isReadyForSummary(state)` true, `isComplete(state)` SHALL be true.
6. FOR ALL sequences of Signal_Events and elapsed times, Ready_For_Summary SHALL stay true once it is true.
7. FOR ALL Candle_Keeper_States with `isComplete` true and no Open_Press, THE Candle_Keeper_Logic SHALL report Ready_For_Summary after at most FLOAT_MS + CELEBRATION_MS of total elapsed time with no further Signal_Event.

### Requirement 11: Repetition count in the cartridge contract

**User Story:** As a therapist, I want the repetition count to equal the lanterns the child lit, so that short presses (rests) do not count as holds in the summary.

#### Acceptance Criteria

1. THE Cartridge_Contract SHALL add to the Game_Logic interface an optional function `repetitions(state)` that returns a whole number of 0 or more that does not decrease during a run.
2. WHERE a Game_Logic provides `repetitions`, THE Console_Controller SHALL set the repetition count of the Session_Summary in the Completion_View, in the eject summary and in `gameSummary` to `repetitions(state)` of the current Game_Logic state.
3. WHERE a Game_Logic provides `repetitions`, THE Console_Controller SHALL take the active time and the longest hold of the Session_Summary from the Session_Tracker.
4. IF a Game_Logic has no `repetitions` function, THEN THE Console_Controller SHALL count repetitions as in ghost-hop Requirement 11.3, so that Ghost Hop and Music Box keep their summaries.
5. THE Candle_Keeper_Logic `repetitions(state)` SHALL return the Lit_Count.
6. FOR ALL Timelines, all repetition targets from 1 to 100 and all Filter_Settings in the allowed ranges, a Candle Keeper run driven through the Console_Controller with a fake clock SHALL end with a Session_Summary repetition count equal to the final Lit_Count, which equals the number of `hold` Signal_Events received while `isComplete` was false.
7. FOR ALL Timelines and all Filter_Settings in the allowed ranges, the Session_Summary longest hold of a Candle Keeper run SHALL equal the longest interval from a `press` Signal_Event received while `isComplete` was false to its `release` Signal_Event.

### Requirement 12: A direct press is a tap

**User Story:** As a therapist using sound mode, I want a click on the screen to act as one short tap, so that it never leaves the candle stuck in the air.

#### Acceptance Criteria

1. WHEN the Console_Controller receives a Direct_Press, THE Console_Controller SHALL queue a `press` Signal_Event followed by a `release` Signal_Event with the same timestamp.
2. WHEN the Console_Controller receives a Direct_Press, THE Console_Controller SHALL move Ghost Hop, pick a Scanner choice and count a repetition in the Session_Tracker exactly as before this feature, and SHALL leave the longest hold and the active time unchanged.
3. WHEN the Candle_Keeper_Logic receives a `press` Signal_Event and its `release` Signal_Event in one update, THE Candle_Keeper_Logic SHALL end that update with no Open_Press and the Lit_Count unchanged.

### Requirement 13: Sound

**User Story:** As a child making a long voice sound or breath, I want the game to stay quiet while I hold and to chime when I let go, so that the game's own sound never cuts my hold.

#### Acceptance Criteria

1. THE Candle_Keeper_Scene SHALL play every sound through the Shared_Beep_Player and SHALL create no AudioContext.
2. THE Candle_Keeper_Logic SHALL mark one Lantern_Chime as due in the first returned state that has no Open_Press after a hold event that lit a Lantern other than the last, for the most recently lit Lantern, and at most one Lantern_Chime per update.
3. WHEN the Candle_Keeper_Logic receives the `hold` Signal_Event that lights the last Lantern, THE Candle_Keeper_Logic SHALL drop any Lantern_Chime that is not yet due.
4. THE Sound_Cues function SHALL return one Lantern_Chime cue for each update in which a Lantern_Chime becomes due, and one Jingle cue for the update in which Finale_Started becomes true.
5. IF the returned state of an update has an Open_Press, THEN THE Sound_Cues function SHALL return no cue for that update.
6. THE Lantern_Chime SHALL be at most two soft triangle or sine notes, 250 ms or less in total, the first note at 440 + 40 × (Lantern index modulo 8) Hz, with a peak gain of 0.25 or less before the limiter, played with `playPhrase` so that one sound interval is reported.
7. THE Jingle SHALL be an original warm phrase of 8 notes or fewer and 2,500 ms or less in total, with triangle or sine tones and a peak gain of 0.25 or less before the limiter, played once with `playPhrase`, and different from the Ghost Hop jingle.
8. THE Candle_Keeper_Scene SHALL play no background music, no wind sound and no sound other than the Lantern_Chime and the Jingle.
9. WHILE the volume setting is 0, THE Shared_Beep_Player SHALL play no Lantern_Chime and no Jingle.
10. WHILE `signalSource` is `sound`, THE Console SHALL ignore the microphone from the start of each Lantern_Chime and of the Jingle until 150 ms after its end.
11. FOR ALL sequences of Signal_Events and elapsed times, THE Sound_Cues function SHALL return no cue for an update whose returned state has an Open_Press, at most one Jingle cue per run, and at most Lantern_Count − 1 Lantern_Chime cues per run.
12. FOR ALL Timelines and all Filter_Settings in the allowed ranges, in a run in which the Signal_Engine receives a Mute_Window from the start of each Sound_Cues cue to 150 ms after the cue's end, THE Signal_Engine SHALL emit every `release` Signal_Event at the timestamp of a raw change to off, so that no sound of the game ends an Open_Press.

### Requirement 14: View settings and reduced motion

**User Story:** As a therapist of a child who is sensitive to motion, I want the game to keep its feedback with little movement, so that the child can play calmly.

#### Acceptance Criteria

1. THE Candle_Keeper_Scene SHALL read `getViewSettings()` on every frame.
2. WHEN `getViewSettings()` returns a changed value, THE Candle_Keeper_Scene SHALL draw the next frame in the new mode without restarting the run and without changing the Candle_Keeper_State.
3. WHILE Reduced_Motion_Mode is on, THE Candle_Keeper_Scene SHALL show no Wind_Leaves drift, no Grass_Sway, no flame sway, no idle float, no star twinkle and no Spark_Puff, and SHALL move no Parallax_Layer other than with a View_Offset change.
4. WHILE Reduced_Motion_Mode is on, THE Candle_Keeper_Scene SHALL show each Float as a move to the next Stop in one frame or as a fade of 200 ms or less, with no arc.
5. WHILE Reduced_Motion_Mode is on, THE Candle_Keeper_Scene SHALL show the `lifted` Candle_Pose as one static shield pose and the `resting` Candle_Pose as the static `carry` rest frame.
6. WHILE Reduced_Motion_Mode is on, THE Candle_Keeper_Scene SHALL draw the Glow_Ring and the Candle_Flame from the Ring_Fill and the Flame_Size of the state, with no pulse.
7. WHILE Reduced_Motion_Mode is on, THE Candle_Keeper_Scene SHALL keep the Lantern lighting, the Reveals, the Old_House windows, the Lantern_Chime and the Jingle.

### Requirement 15: High contrast

**User Story:** As a therapist of a child with low vision, I want a clear high-contrast picture, so that the child sees the ghost, the ring and the lanterns.

#### Acceptance Criteria

1. WHILE High_Contrast_Mode is on, THE Candle_Keeper_Scene SHALL draw every sprite with the high-contrast mapping of the Game_Palette, and the HD_Ghost with `hdGhostSprite(frame, true)`.
2. WHILE High_Contrast_Mode is on, THE Candle_Keeper_Scene SHALL draw no Light_Pool, no dithered glow, no sky dither, no Wind_Leaves and no CRT-like effect.
3. WHILE High_Contrast_Mode is on, THE Candle_Keeper_Scene SHALL draw each lit Glow_Ring segment as a solid hcAccent shape on hcBg and each unlit segment as an hcInk outline on hcBg, with a contrast of at least 7:1 between each segment and its background.
4. WHILE High_Contrast_Mode is on, THE Candle_Keeper_Scene SHALL draw the Candle_Flame, the glass of a lit Lantern and a lit Old_House window in hcAccent, and the glass of an unlit Lantern and an unlit Old_House window in hcBg inside an hcInk outline.
5. WHILE High_Contrast_Mode is on, THE Candle_Keeper_Scene SHALL draw the Reveals and the count in hcInk or hcAccent on hcBg.
6. FOR ALL Prop_Sprites of the Candle_Keeper_Tiles, at least half of the opaque pixels inside the 1-px outline SHALL map to a high-contrast colour other than hcBg.

### Requirement 16: Shared art additions

**User Story:** As a developer, I want the lanterns, the house, the wind and the candle pieces in the shared art module, so that both games can use them without importing another app.

#### Acceptance Criteria

1. THE Shared_Art_Module SHALL hold the Candle_Keeper_Tiles, the new HD_Ghost animations and the Path_Layout in `skeleton/src/art/`, SHALL import no Phaser and no DOM module there, and SHALL export them through `skeleton/src/index.ts`.
2. THE Candle_Keeper_Tiles SHALL include a path Lantern on a post in an unlit and a lit version, with a Lantern_Tag wide enough for the widest Reveal ("100") in tight text at glyph scale 2.
3. THE Candle_Keeper_Tiles SHALL include the Old_House as a friendly crooked cottage with at least 2 windows, each in an unlit and a lit version.
4. THE Candle_Keeper_Tiles SHALL include Wind_Leaves with 2 to 4 frames and Grass_Sway with 2 to 3 frames, and the Grass_Sway frames SHALL tile sideways with no seam.
5. THE Candle_Keeper_Tiles SHALL include the Candle_Flame in 4 sizes, each with 2 to 4 sway frames of the same colours, and the size 1 flame SHALL be at least 3 art px tall.
6. THE Candle_Keeper_Tiles SHALL include the Glow_Ring as RING_SEGMENTS segments at whole-pixel positions around a centre, each segment in an unlit and a lit version, and the little flame for the ring's centre in an unlit and a lit version.
7. THE Candle_Keeper_Tiles SHALL include a Lantern icon of the progress display's icon size.
8. THE Shared_Art_Module SHALL add to the HD_Ghost a `lift` Pose_Sequence and a `shield` loop of 32 by 32 art px frames that keep the look of the HD_Ghost, and SHALL show the hand nub only in the `wave`, `carry`, `lift` and `shield` animations.
9. THE Shared_Art_Module SHALL draw the `carry`, `lift` and `shield` frames with the candle and its wick and with no flame, and SHALL provide the Wick_Anchor of each of these frames.
10. THE Shared_Art_Module SHALL list every new animation as an AnimSpec in `GAME_ANIMATIONS`, with 2 to 6 frames per animation and frame 0 as the calm resting look.
11. FOR ALL sprites of the Candle_Keeper_Tiles and the new HD_Ghost frames, every character SHALL be transparent or a Game_Palette sprite character, and all frames of one animation SHALL have the same width and height.
12. FOR ALL looping AnimSpecs added by this feature, `withinFlashLimit` SHALL be true.
13. THE Candle Keeper timing constants (FLOAT_MS, RING_REST_MS, RING_DRAIN_MS, RING_SEGMENTS, CELEBRATION_MS, SCROLL_MS, the Spark_Puff time and the Happy_Loop time) SHALL be named constants in the Candle_Keeper_Logic or the Shared_Art_Module.
14. THE Shared_Art_Module SHALL keep the existing Night_World_Tiles and the HD_Ghost frames other than `carry` unchanged, so that the Ghost Hop scene and its tests keep working.

### Requirement 17: Art quality and style

**User Story:** As a child, I want rich, warm and cute pixel art, so that the game is a joy to look at and asks little effort of me.

#### Acceptance Criteria

1. THE Candle_Keeper_Scene SHALL draw the world from the Night_World_Tiles and the Candle_Keeper_Tiles, with the Game_Palette ramps, layered parallax, steady dithered Light_Pools and small particles, in the detailed 16-bit to 32-bit style of the GHOST HOP scene.
2. WHILE High_Contrast_Mode is off, THE Candle_Keeper_Scene SHALL draw a steady Light_Pool around the moon, each lit Lantern and each lit Old_House window, each switched on once.
3. FOR ALL Prop_Sprites of the Candle_Keeper_Tiles, every opaque pixel next to a transparent pixel SHALL be `ink` (one 1-px outline).
4. THE Candle_Keeper_Tiles SHALL be shaded for one light source, the moonlight from the top-left, with each warm light source lit from inside.
5. THE Candle_Keeper_Tiles SHALL draw glows and Light_Pools with ordered (Bayer) dithering, and SHALL use no gradient, no alpha edge, no blur and no anti-aliasing.
6. THE Old_House SHALL look friendly, with whole windows, a door and a chimney, and with no broken parts, no faces and no scary details.
7. THE Candle_Keeper_Tiles SHALL be original, and SHALL copy no character, sprite, tile or trademark of an existing game, including the games that inspired the art style.

### Requirement 18: Cartridge label art

**User Story:** As a child choosing a cartridge, I want the CANDLE KEEPER label to show a glowing lantern, so that I recognise the game on the shelf.

#### Acceptance Criteria

1. THE Sprite_Kit SHALL redraw the `candle` cartridge-spine sprite to show a lit lantern with its flame in an icon area of at least 8 by 10 art px.
2. THE `candle` cartridge-spine sprite SHALL keep the 12x28 size of the other cartridge spines and SHALL use only the 16 console sprite characters.
3. THE `candle` cartridge-spine sprite SHALL draw the lantern with an `ink` outline, its glass in `gold` and its flame in `pumpkin` or `gold`.
4. THE Sprite_Kit SHALL keep the other cartridge-spine sprites and the default spine unchanged.

### Requirement 19: Steering documents

**User Story:** As a developer, I want the steering files to describe the hold game rules, so that later games follow the same rules.

#### Acceptance Criteria

1. THE Design_System_Steering SHALL add to its "Game art" section a short Candle Keeper note that names the Candle_Keeper_Tiles, the `lift` and `shield` animations and the Wick_Anchor, and states that the Glow_Ring and the Candle_Flame grow only while a press is open, wait RING_REST_MS and then drain during a Rest, and reset once per lit Lantern.
2. THE Design_System_Steering SHALL state in its "Sound" section that a hold game plays no sound while a press is open, and that its cues wait for the release.
3. THE Design_System_Steering SHALL list the Candle_Keeper_Scene as a user of the HD_Ghost and no longer as a user of the 16x16 console GHOST.
4. THE Tech_Steering property 6 SHALL say: "Progress never goes down. The repetition count in the summary equals the number of accepted signals: accepted presses, or accepted holds in a hold game."
5. THE One_Signal_Steering game design rule on the repetition count SHALL say: "Repetition count in the summary equals the number of accepted signals: accepted presses, or accepted holds in a hold game."
6. THE Structure_Steering SHALL stay unchanged.
7. THE design-system steering unit test SHALL keep passing with the updated Design_System_Steering.

### Requirement 20: Accessibility and safety

**User Story:** As a therapist, I want CANDLE KEEPER to be safe, readable and playable with one signal, so that every child in my care can use it.

#### Acceptance Criteria

1. THE Candle_Keeper_Scene SHALL change the brightness of every looping element (stars, fireflies, flame sway, Wind, idle float) at most 3 times per second.
2. THE Candle_Keeper_Scene SHALL change the brightness of the Glow_Ring and the Candle_Flame only by growth during an Open_Press, by the drain during a Rest, and by the one reset after each hold event that lit a Lantern.
3. THE Candle_Keeper_Scene SHALL show the light of each lit Lantern, each Light_Pool and the Old_House windows as a steady light that switches on once per run.
4. THE Candle_Keeper_Cartridge SHALL contain no losing, no penalty, no failure wording and no fail state.
5. FOR ALL repetition targets from 1 to 100 and all Filter_Settings in the allowed ranges, THE Candle_Keeper_Logic fed by the Signal_Engine with a Timeline of `repetitionTarget` on-periods, each longer than the acceptance delay plus the hold threshold, with each on-period starting at least the ignore-repeat window after the previous press and at least 500 ms after the previous change to off, SHALL report `isComplete` after exactly `repetitionTarget` `hold` Signal_Events and SHALL report Ready_For_Summary within FLOAT_MS + CELEBRATION_MS after the last release with no further signal.
6. THE Candle_Keeper_Scene SHALL draw all game text at glyph scale 2 or more, readable under the CRT_Overlay.
7. THE Candle_Keeper_Scene SHALL read no keyboard, pointer, microphone or motion input.
8. THE Candle_Keeper_Cartridge SHALL use only cute, friendly imagery that is not frightening for small children.
9. THE Candle_Keeper_Cartridge SHALL store no data, send no data off the device, and use no AI or LLM at runtime.
10. THE Candle_Keeper_Cartridge text, the I18n strings of this feature and the README SHALL contain no medical claim.
11. THE I18n SHALL provide every new string key of this feature in `en` and `pl`, non-empty and with the same placeholder names in both.

### Requirement 21: Purity, boundaries and tests

**User Story:** As a developer, I want the game rules in pure code with property tests, so that regressions are caught without a browser.

#### Acceptance Criteria

1. THE Candle_Keeper_Logic SHALL import no Phaser and no DOM module, and SHALL change its state only through `create`, Signal_Events and elapsed time.
2. THE Candle_Keeper_Logic `update` function SHALL leave its input state unchanged.
3. THE Path_Layout, the Camera_Function, the Float_Path, the Ring_Fill, the Flame_Size, the Candle_Pose and the Sound_Cues function SHALL be pure and importable without Phaser.
4. THE tests of this feature SHALL be in `tests/unit`, `tests/property` (fast-check) and `tests/invariants`, and SHALL import no Phaser.
5. THE art-boundary invariant test SHALL check the new files of `skeleton/src/art/` and `apps/candle-keeper/logic.ts` for Phaser imports and DOM use.
6. THE tests `tests/property/console-flow.property.test.ts`, `tests/unit/console-controller.test.ts` and `tests/property/placeholder-logic.property.test.ts` SHALL use the Music Box placeholder logic or a test-local placeholder instead of `apps/candle-keeper/logic.ts`, and every other existing test SHALL keep passing.
7. FOR ALL Candle_Keeper_States with `isComplete` false, all lists of Signal_Events and all elapsed times, the Lit_Count after `update` SHALL equal the lower of the Lantern_Count and the Lit_Count before plus the number of `hold` Signal_Events (exactly one Lantern per hold event).
8. FOR ALL Candle_Keeper_States, all lists of `press` and `release` Signal_Events and all elapsed times, `update` SHALL keep the Lit_Count unchanged (a press or release without a hold never lights a Lantern).
9. FOR ALL sequences of Signal_Events and elapsed times, the Lit_Count, the set of lit Lanterns, `progress`, `repetitions`, `isComplete`, Finale_Started and Ready_For_Summary SHALL not decrease (progress never goes down).
10. FOR ALL Candle_Keeper_States, `progress` SHALL equal the Lit_Count divided by the Lantern_Count, within 0 and 1 inclusive.
11. FOR ALL Candle_Keeper_States, the Ring_Fill SHALL be within 0 and 1 inclusive, and the Flame_Size SHALL be a whole number from 1 to 4 (the flame never goes out).
12. FOR ALL sequences of Signal_Events and elapsed times, the Ring_Fill SHALL increase only in an update whose returned state has an Open_Press or whose events include a `hold` Signal_Event, and SHALL equal 1 in the returned state of an update whose last `press` or `hold` Signal_Event is a `hold` Signal_Event that lit a Lantern.
13. FOR ALL sequences of Signal_Events and elapsed times, the Ring_Fill SHALL decrease only during a Rest whose Rest_Clock is at least RING_REST_MS, by at most the elapsed time divided by RING_DRAIN_MS per update, or by the one reset of a Spent_Hold.

### Requirement 22: The Glow_Ring over the ghost's head

**User Story:** As a child, I want to see my ghost clearly while I hold, so that the ring that fills up never hides my ghost.

#### Acceptance Criteria

1. THE Candle_Keeper_Scene SHALL draw the Glow_Ring centred over the ghost's head, with at least one px of sky between every segment and every pixel of the ghost (its body, the candle and the hand nub) and of the Candle_Flame at every Flame_Size, in every `carry`, `lift` and `shield` frame.
2. THE Candle_Keeper_Scene SHALL move the Glow_Ring with the ghost's frame, so that the ring stays over the ghost's head while the ghost rests, holds and floats, and stays steady while the ghost bobs.
3. THE Glow_Ring SHALL have a radius of RING_RADIUS, 14 art px (larger than the 12 px ring that first circled the candle), and a little flame at its centre that is lit while the Ring_Fill shows any lit segment and dim otherwise, so that the ring reads as the candle's light.
4. THE Path_Layout SHALL keep the Glow_Ring, the ghost and the Candle_Flame below the moon and the progress display at every Stop, on every Float and in the Happy_Loop (the Glow_Ring is gone during the Finale).
5. WHILE High_Contrast_Mode is on, THE Candle_Keeper_Scene SHALL draw the lit ring segments and the lit centre flame in hcAccent and the unlit ones as hcInk outlines on hcBg.
6. WHILE Reduced_Motion_Mode is on, THE Candle_Keeper_Scene SHALL draw the Glow_Ring over the ghost's head from the Ring_Fill of the state, with no pulse.

### Requirement 23: A friendly start and backdrop, no graves

**User Story:** As a parent of a small child, I want the candle's path to run through a friendly autumn night, so that nothing in the game makes my child think of graves.

#### Acceptance Criteria

1. THE Candle_Keeper_Scene SHALL draw the Start_Stop with the shared Start_Stump (a low friendly tree stump), not a stone.
2. THE Candle_Keeper_Scene SHALL draw the backdrop from the Night_World_Tiles: the smiling moon, stars, hills, a cottage with lit windows, round trees, a pumpkin patch and the picket fence along the lawn, with no grave, gravestone, cross, skull, cemetery fence, church or dead tree.
3. WHILE High_Contrast_Mode is on, THE Candle_Keeper_Scene SHALL draw the Start_Stump white with black lines and SHALL leave out the cottage, the trees and the pumpkin patch.

### Requirement 24: The day look

**User Story:** As a parent or a therapist, I want CANDLE KEEPER to follow the day or night look chosen on the console, so that the candle walk can be a sunny afternoon as well as a cosy night.

#### Acceptance Criteria

1. WHILE the console's `theme` is `day`, THE Candle_Keeper_Scene SHALL draw the path through GHOST HOP's sunny day (ghost-hop Requirement 23.3): a blue sky with no stars, the sun and its rays, white clouds, hazy far hills, the cottage with sky in its windows and sunlit trees.
2. WHILE the console's `theme` is `day`, an unlit lantern's glass and the house's dark windows SHALL show the sky, and a lit lantern, its halo and pool, the Candle_Flame, the Glow_Ring and the Finale's lit windows SHALL glow as at night, so a lit lantern still reads as lit in the sun.
3. WHILE High_Contrast_Mode is on, THE Candle_Keeper_Scene SHALL draw its high-contrast art whatever the time of day.
4. THE Candle_Keeper_Scene SHALL read the `theme` every frame; WHEN it changes during a hold, a Float or a Rest, THE scene SHALL change its look only, never the logic state, the ring, the lit count, the view or a sound.

### Requirement 25: A short sound lights a lantern

**User Story:** As a child making short sounds, I want a short sound to be enough to light a lantern, and to see at once that it was, so that the game does not ask me for a longer sound than my therapist set.

#### Acceptance Criteria

1. THE Candle_Keeper_Logic SHALL light the next Lantern on the hold event alone, so that the on-time a Lantern needs is the acceptance delay plus the Hold_Threshold of the Filter_Settings and nothing more: the Glow_Ring fills over exactly the Hold_Threshold, a Rest's wait (RING_REST_MS) and drain (RING_DRAIN_MS) only show the ring and never delay a hold, and a press during a Float or a Rest opens a new press that lights a Lantern after the same Hold_Threshold.
2. WHEN a hold event lights a Lantern, THE Candle_Keeper_Scene SHALL draw that Lantern lit, with its Spark_Puff, in the same render, and SHALL then float the ghost to the Lantern's Stop over FLOAT_MS; WHILE Reduced_Motion_Mode is on, THE Candle_Keeper_Scene SHALL move the ghost to the Stop in the same render, with no spark.
3. FOR ALL sequences of 300 to 400 ms signals at the console's default filters (acceptance delay 0 ms, ignore-repeat 0 ms, Hold_Threshold 300 ms), each starting any time after the previous Lantern_Chime's mute window ends (also while the previous Float still runs), and all frame timings, every signal SHALL light exactly one Lantern, with the Glow_Ring full at that moment.
4. THE Lantern_Chime SHALL last at most 160 ms, so that in sound mode the microphone is ignored for at most 310 ms after a release.

### Requirement 26: Big, clear reveals on the lantern tags

**User Story:** As a child with poor sight, I want the letter or number on each lantern to be big and clear, so that I can read it from where I sit.

#### Acceptance Criteria

1. THE Candle_Keeper_Scene SHALL draw every Reveal on its Lantern_Tag in the Pixel_Font at glyph scale 4 (a capital 20 x 24 art px), and a Reveal too wide for the widest tag at that scale ("100") at glyph scale 3, in `ink` branded into the warm plank of a lit Lantern (at least 4.5:1) in normal mode and by day, and white on a black plate in a white frame in High_Contrast_Mode (21:1).
2. THE Lantern_Tag SHALL be 46 art px tall and as wide as its Reveal needs: 36 px for no Reveal and for every letter or digit, the ink plus 6 px on each side for a longer number, never wider than 58 px; an unlit Lantern's tag SHALL be the bare plank, as wide as the tag it becomes, in a quieter moonlit wood than a lit tag, so that lighting changes the colours and the text only.
3. THE Path_Layout SHALL stand each lamp post (17 x 76 art px, its head above its tag) half way between its Stop and the next (Stop spacing 92 px, the post 46 px right of its Stop) and SHALL reserve for every Lantern_Tag the widest tag any Step_Reveal kind and language gives it, so that Requirement 8.5 holds for every tag the scene draws.
4. THE kiro8 acute of Ć, Ń, Ó, Ś and Ź SHALL be drawn at glyph scale 4 as a slanted stroke rising to the right, lifted 2 art px off the capital, so that the letter reads as Polish; the dot of Ż SHALL be lifted the same way and the ogonek of Ą and Ę SHALL stay on the tag.
5. WHERE the run's Step_Reveal is `none`, THE Candle_Keeper_Scene SHALL draw the lamp posts with no tags.

### Requirement 27: The sun and the moon on top of the sky

**User Story:** As a child, I want the friendly moon (or the sun) to stay in front of the sky, so that a cloud never hides its face, its glow or its rays.

#### Acceptance Criteria

1. THE Candle_Keeper_Scene SHALL draw the drifting clouds behind the moon's halo (the sun's rays by day) and the halo behind the moon's (the sun's) face (`SKY_DEPTH`: clouds, then halo, then face), so that no cloud, star, leaf or framing piece ever covers the moon, the sun, the halo or the rays.

### Requirement 28: The whole alphabet by default

**User Story:** As a therapist, I want the letter run to cover the whole alphabet unless I set a length, so that a child meets every letter.

#### Acceptance Criteria

1. WHEN the console gives the Candle_Keeper_Logic a repetition target of 26 (the EN alphabet) or 32 (the PL alphabet), THE Path_Layout SHALL lay out that many Lanterns with every element in view as in Requirement 7, and THE Candle_Keeper_Scene SHALL scroll the path to every Stop within SCROLL_MS, the house in view at the last Stop.
2. THE screenshot harness SHALL put a scenario's own length into the settings link (`reps`), so that the default alphabet length applies only to the scenarios that set none.

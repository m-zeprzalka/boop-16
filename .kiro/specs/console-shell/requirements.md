# Requirements Document

## Introduction

The console shell is the heart of the Skeleton Key template. It shows a 1980s-style console under a CRT TV with a shelf of cartridges, lets one on/off signal choose a cartridge by scanning, runs the chosen game inside the TV screen, and returns the cartridge to the shelf through EJECT after showing a session summary. The shell also defines the Cartridge contract that every game implements, discovers cartridges from the `apps/` folders with no change to console code, lets each app open standalone with its cartridge already inserted, and ships a placeholder game in each of the three existing apps so the whole flow works end to end with press and sound.

This feature supports exercises set by a therapist. It is not a medical device.

Scope notes:
- The full insert animation (2-3 s, static, LED, vibration) is a later change. This feature ships a transition shorter than 0.5 s.
- The therapist panel is a later spec. This feature ships only the hatch and an empty panel placeholder.
- The full therapist settings module, the full session summary module and the full i18n catalogue are later specs. This feature defines only the minimal pieces listed in Requirements 12, 13 and 14.
- The real games (GHOST HOP, CANDLE KEEPER, MUSIC BOX) are later specs. This feature ships placeholders.
- Requirements 29-34 (added after a therapist's test) make the console simple and fool-proof: nothing starts on its own, the TV shows a games menu, the way to play is chosen at the start of every game, each game has a tutorial, EJECT becomes End, and blowing is withdrawn. Where they differ from an earlier requirement (for example the scanning of Requirements 3 and 10, now an Advanced option), Requirements 29-34 apply.
- Requirements 36-42 (added before the first tests with children) polish the console: another game straight after a session, the instructions beside or above the TV and never on the game, settings that never change by accident (steppers and Undo), the games in one order, English first, the voice over the app's own sound, and a clear microphone icon for the voice. Where they differ from an earlier requirement (2.6, 12.7, 15.9, 33.3, 33.4), Requirements 36-42 apply.
- Requirements 43-45 (added after trying the console on phones) put the game first: compact instructions under the TV, a key that reads them aloud, and the parent link as a QR code. Where they differ from Requirement 37 (the band above the TV, the sentence in the largest bold role), Requirements 43-45 apply.

## Glossary

- **Console**: The whole shell: console body, TV, shelf, EJECT button and hatch, running in the browser.
- **Shell_Flow**: The pure state machine that moves the Console between the screens Home, Inserting, Playing and Summary.
- **Shelf**: The row of cartridges shown next to the console body on the Home screen.
- **Cartridge**: One game package. It is described by a Manifest and implemented by a Game_Logic module and a Game_Scene.
- **Manifest**: The `cartridge.json` file of one app. Fields: `id`, `title` {en, pl}, `therapyGoal` {en, pl}, `bestSignals`, `labelColors`, `labelArt`.
- **Manifest_Validator**: The pure module that checks a parsed Manifest and returns either a valid Manifest or a list of errors.
- **Discovery**: The module that collects Manifests with `import.meta.glob` over `apps/*/cartridge.json`, validates them and builds the Shelf entries.
- **Game_Logic**: The pure `logic.ts` module of a Cartridge. It has no Phaser and no DOM imports.
- **Game_Scene**: The Phaser `scene.ts` module of a Cartridge. It renders the state and plays sounds. It never reads input.
- **Cartridge_Contract**: The TypeScript interfaces in `skeleton/src/cartridge.ts` that Game_Logic and Game_Scene implement.
- **Signal_Event**: One of `press`, `release`, `hold`, as defined by the signal engine.
- **Signal_Pipeline**: The chain adapter, signal engine, Signal_Events, as built by the signal-engine spec.
- **Scanner**: The pure module that moves the highlight over the Shelf entries and picks the highlighted entry on a press.
- **Scan_Interval**: The time the highlight stays on one Cartridge. Allowed range 500-5000 ms, default 2000 ms.
- **Highlight**: The visual mark on the Shelf entry that a press would pick.
- **Direct_Pick**: Choosing a Cartridge by mouse click, touch tap, or arrow keys plus Enter.
- **Transition**: The short visual change between two Shell_Flow screens.
- **TV_Screen**: The area of the Console that shows the Game_Scene, with internal resolution 320x240.
- **Eject_Button**: The large button on the console body that ends the current game.
- **Hatch**: The small door on the side of the console body that opens the Therapist_Panel_Placeholder.
- **Therapist_Panel_Placeholder**: An empty panel opened by the Hatch. It holds the later therapist panel.
- **Console_Settings**: The minimal settings record this feature needs: `scanIntervalMs`, `repetitionTarget`, `language`, `highContrast`, `reducedMotion`, `signalSource`, `volume`, `sensitivity`, and the three filters of the signal engine.
- **Settings_Codec**: The pure module that turns Console_Settings into URL query parameters and back.
- **Session_Summary**: The record shown after a game: repetition count, active time, longest hold.
- **Session_Tracker**: The pure module that builds a Session_Summary from Signal_Events and elapsed time.
- **I18n**: The pure module that returns UI strings by key for the language `en` or `pl`.
- **Placeholder_Game**: The temporary game in each app: a square that moves one step per accepted press and completes after the repetition target.
- **Standalone_Page**: The `index.html` inside `apps/<name>/`, which opens the Console with that Cartridge already inserted.
- **High_Contrast_Mode**: The mode, set by `highContrast`, in which the CRT curve and scanlines are off and colours have maximum contrast.
- **Reduced_Motion_Mode**: The mode, set by `reducedMotion`, in which the Transition is a fade of at most 0.5 s and other motion is removed.
- **Accepted_Signal**: A `press` Signal_Event that the signal engine emitted after applying the therapist filters.
- **Games_Menu**: The TV's Home picture since Requirement 30: "Choose a game" and one big labelled cartridge per Shelf entry.
- **Way_To_Play**: How the child gives the signal in a game: tapping (a tap, a key or a switch), the voice, or phone movement. Chosen on the TV at the start of every game (Requirement 31); stored as `signalSource`.
- **Choosing**: The Shell_Flow state between Inserting and Playing that shows "How do you want to play?".
- **Tutorial_Banner**: The sign over the bottom of the TV (or its top, for a game whose action is near the bottom) that tells the child what to do in this game (Requirement 33).

## Requirements

### Requirement 1: Home screen

**User Story:** As a child, I want to see a friendly console and a shelf of cartridges, so that I know what I can choose.

#### Acceptance Criteria

1. WHEN the Console starts without a Standalone_Page cartridge, THE Shell_Flow SHALL enter the Home state.
2. WHILE the Shell_Flow is in the Home state, THE Console SHALL draw the console body, the TV with the brand text, and the Shelf with one cartridge per valid Manifest.
3. THE Console SHALL read the brand text from the single constant `CONSOLE_BRAND`.
4. THE Console SHALL draw all art as original pixel art in a friendly Halloween style with no third-party trademarks and no resemblance to a Nintendo console.
5. THE Console SHALL draw each Shelf cartridge with a label that shows the label art, the localized title and a therapy goal icon, using the Manifest `labelColors`.
6. THE Console SHALL size each Shelf cartridge as a target of at least 96 by 96 CSS pixels at a viewport of 1280 by 720.

### Requirement 2: Cartridge discovery

**User Story:** As a developer, I want new game folders to appear on the shelf automatically, so that adding a game needs no change to the console code.

#### Acceptance Criteria

1. THE Discovery SHALL collect Manifests through `import.meta.glob` over `apps/*/cartridge.json`.
2. WHEN a Manifest passes the Manifest_Validator, THE Discovery SHALL add one Shelf entry for that Manifest.
3. FOR ALL sets of valid Manifests with distinct ids, THE Discovery SHALL produce a Shelf that contains exactly one entry per Manifest (every valid `cartridge.json` appears on the shelf).
4. IF a Manifest fails the Manifest_Validator, THEN THE Discovery SHALL skip that Manifest and write one warning to the browser console that names the folder and lists the validation errors.
5. IF two valid Manifests have the same `id`, THEN THE Discovery SHALL keep the first Manifest in folder-name order and write a warning that names the duplicate folder.
6. THE Discovery SHALL order Shelf entries by folder name, so that the same set of Manifests always gives the same Shelf order (since Requirement 39: by the Manifest's `order` first).
7. THE Manifest_Validator SHALL accept a Manifest only when `id` is a non-empty kebab-case string, `title` and `therapyGoal` each have non-empty `en` and `pl` strings, `bestSignals` is a non-empty list of `press`, `sound`, `motion`, `labelColors` has `background`, `accent` and `text` as `#rrggbb` strings, and `labelArt` is, when present, a string naming a label art key.
8. WHEN the Manifest has no `labelArt` field, THE Discovery SHALL use a default label art for that Shelf entry.
9. THE Discovery SHALL load Game_Logic and Game_Scene of a Cartridge only after the Shell_Flow leaves the Home state for that Cartridge.
10. THE Discovery SHALL resolve each Cartridge implementation from the `logic.ts` and `scene.ts` files in the same folder as its Manifest.

### Requirement 3: Shelf scanning

**User Story:** As a child with one reliable action, I want a highlight to move across the cartridges and a single signal to pick one, so that I can choose a game on my own.

#### Acceptance Criteria

1. WHEN the Shell_Flow enters the Home state with at least one Shelf entry, THE Scanner SHALL place the Highlight on the first Shelf entry.
2. WHILE the Shell_Flow is in the Home state, THE Scanner SHALL move the Highlight to the next Shelf entry after each Scan_Interval of elapsed time, and wrap from the last entry to the first.
3. WHEN an Accepted_Signal of type `press` arrives in the Home state, THE Scanner SHALL pick the highlighted Shelf entry.
4. THE Console SHALL use a Scan_Interval of 2000 ms WHEN Console_Settings has no `scanIntervalMs`.
5. THE Console_Settings SHALL clamp `scanIntervalMs` to the range 500-5000 ms.
6. FOR ALL Shelf sizes from 1 to 12, all Scan_Intervals in 500-5000 ms and all indexes of target entries, THE Scanner SHALL pick the target entry when one press arrives while the Highlight is on that entry (every cartridge can be chosen with one signal at any scanning speed).
7. FOR ALL Shelf sizes from 1 to 12 and all Scan_Intervals in 500-5000 ms, THE Scanner SHALL put the Highlight on every Shelf entry within `size × Scan_Interval` of elapsed time.
8. FOR ALL sequences of elapsed-time steps, THE Scanner SHALL give the same Highlight position as a single step of the summed time (the Highlight depends only on total elapsed time).
9. WHILE the Shelf has zero entries, THE Console SHALL show a localized message that the Shelf is empty and THE Scanner SHALL ignore Accepted_Signals.
10. THE Console SHALL keep a Highlight on one entry for the whole Scan_Interval, so that the Highlight changes at most once per 500 ms.
11. WHEN the Highlight moves, THE Console SHALL mark the highlighted Shelf entry with a thick outline and a raised position, so that the Highlight is visible without colour alone.

### Requirement 4: Direct pick

**User Story:** As a therapist or parent, I want to pick a cartridge with mouse, touch or keyboard, so that I can start a game quickly.

#### Acceptance Criteria

1. WHEN the user clicks or taps a Shelf cartridge in the Home state, THE Shell_Flow SHALL pick that cartridge.
2. WHEN the user presses the ArrowRight key or the ArrowDown key in the Home state, THE Scanner SHALL move the Highlight to the next entry and restart the Scan_Interval.
3. WHEN the user presses the ArrowLeft key or the ArrowUp key in the Home state, THE Scanner SHALL move the Highlight to the previous entry and restart the Scan_Interval.
4. WHEN the user presses the Enter key in the Home state, THE Shell_Flow SHALL pick the highlighted entry.
5. IF the user clicks or taps outside any Shelf cartridge in the Home state, THEN THE Console SHALL send the click or tap to the Signal_Pipeline as a press and THE Scanner SHALL handle the resulting Accepted_Signal as in Requirement 3.
6. THE Console SHALL accept Direct_Pick as an addition to scanning, and every function reachable by Direct_Pick SHALL also be reachable by one signal.

### Requirement 5: Shell flow state machine

**User Story:** As a developer, I want the screen flow as a pure state machine, so that I can test it without Phaser.

#### Acceptance Criteria

1. THE Shell_Flow SHALL be a pure TypeScript module with no Phaser and no DOM imports.
2. THE Shell_Flow SHALL have the states Home, Inserting, Playing and Summary.
3. WHEN a Cartridge is picked in the Home state, THE Shell_Flow SHALL move to the Inserting state with that Cartridge.
4. WHEN the Transition ends in the Inserting state, THE Shell_Flow SHALL move to the Playing state.
5. WHEN any Accepted_Signal of type `press` arrives in the Inserting state, THE Shell_Flow SHALL move to the Playing state without waiting for the Transition to end.
6. WHEN the Game_Logic reports `isComplete` in the Playing state, THE Shell_Flow SHALL stay in the Playing state and the Console SHALL show the Session_Summary on the TV_Screen with a localized completion message and the choices of Requirement 10, so that the child ends the game by the EJECT flow.
7. WHEN the Eject_Button is pressed in the Inserting or Playing state, THE Shell_Flow SHALL move to the Summary state.
8. WHEN the Summary is dismissed in the Summary state, THE Shell_Flow SHALL move to the Home state with the Highlight on the ejected Cartridge.
9. IF an event is not defined for the current state, THEN THE Shell_Flow SHALL return the same state unchanged.
10. FOR ALL sequences of Shell_Flow events, THE Shell_Flow SHALL be in exactly one of the four states, and a Cartridge SHALL be set exactly when the state is Inserting, Playing or Summary.
11. FOR ALL sequences of Shell_Flow events that start in Home, THE Shell_Flow SHALL return to Home after the events pick, end the Transition, eject, and dismiss the Summary, in that order.

### Requirement 6: Insert transition

**User Story:** As a child, I want a quick change from the shelf to the game, so that I do not have to wait.

#### Acceptance Criteria

1. WHEN the Shell_Flow enters the Inserting state, THE Console SHALL play a Transition in which the picked cartridge moves from the Shelf to the console slot. (Changed by Requirement 20: the full insert animation lasts 2 to 3 s.)
2. WHILE Reduced_Motion_Mode is on, THE Console SHALL replace the Transition by a fade that lasts at most 500 ms.
3. THE Console SHALL show no element that changes brightness more than 3 times per second during the Transition.
4. WHEN the Transition ends, THE Console SHALL start the Game_Scene on the TV_Screen.
5. THE Console SHALL keep the Transition as a replaceable module, so that the later full insert animation needs no change to Shell_Flow.

### Requirement 7: Cartridge contract

**User Story:** As a game developer, I want one clear contract, so that my game works in the console with every signal source.

#### Acceptance Criteria

1. THE Cartridge_Contract SHALL be defined in `skeleton/src/cartridge.ts` and exported from `skeleton/src/index.ts`.
2. THE Cartridge_Contract SHALL define the Manifest type with the fields listed in the Glossary.
3. THE Cartridge_Contract SHALL define a Game_Logic interface with `create(settings)` returning a state, `update(state, events, elapsedMs)` returning a new state, `progress(state)` returning a number from 0 to 1, and `isComplete(state)` returning a boolean.
4. THE Cartridge_Contract SHALL define the `settings` argument of `create` as a record with `repetitionTarget`, the three filter values and `language`, and no signal source.
5. THE Cartridge_Contract SHALL define the `events` argument of `update` as a list of Signal_Events of type `press`, `release` and `hold` only.
6. THE Cartridge_Contract SHALL define the Game_Scene as a Phaser scene class that receives the Game_Logic state, a sound volume and a function that returns the current state, and that exposes no input handlers.
7. THE Cartridge_Contract SHALL be importable without loading Phaser, so that Game_Logic tests import no Phaser code.
8. FOR ALL Game_Logic modules and all sequences of Signal_Events and elapsed times, `update` SHALL not change its input state (the function is pure).
9. FOR ALL Game_Logic modules and all sequences of Signal_Events and elapsed times, `progress` SHALL not decrease from one `update` to the next.
10. FOR ALL Game_Logic modules and all states, `progress` SHALL return a value from 0 to 1 inclusive.
11. FOR ALL Game_Logic modules, WHEN `isComplete(state)` is true, THEN `progress(state)` SHALL equal 1.
12. THE Console SHALL pass to `update` only Signal_Events from the Signal_Pipeline, so that a Game_Logic never learns which signal source made the events.

### Requirement 8: Game on the TV screen

**User Story:** As a child, I want the game to appear on the TV, so that the console feels real.

#### Acceptance Criteria

1. WHILE the Shell_Flow is in the Playing state, THE Console SHALL render the Game_Scene inside the TV_Screen at an internal resolution of 320 by 240 pixels with `pixelArt` on.
2. THE Console SHALL scale the TV_Screen to fit the available viewport and keep the 4:3 aspect ratio.
3. THE Console SHALL scale the TV_Screen by a factor that keeps each internal pixel square.
4. WHILE the Shell_Flow is in the Playing state, THE Console SHALL step the Game_Logic with the elapsed time of each frame and the Signal_Events received since the previous frame.
5. WHILE the Shell_Flow is in the Playing state, THE Console SHALL draw the Game_Scene from the current Game_Logic state.
6. WHILE High_Contrast_Mode is off, THE Console SHALL draw a light CRT curve and scanlines over the TV_Screen with game text that remains readable.
7. WHILE High_Contrast_Mode is on, THE Console SHALL draw no CRT curve and no scanlines.
8. THE Console SHALL draw game text on the TV_Screen with a minimum height of 16 internal pixels.
9. WHEN the Shell_Flow leaves the Playing state, THE Console SHALL stop and remove the Game_Scene.

### Requirement 9: EJECT and session summary

**User Story:** As a therapist, I want EJECT to show what the child did and then return the cartridge, so that I can note the session result.

#### Acceptance Criteria

1. WHILE the Shell_Flow is in the Inserting or Playing state, THE Console SHALL show the Eject_Button on the console body as a target of at least 96 by 96 CSS pixels at a viewport of 1280 by 720.
2. WHEN the Eject_Button is clicked, tapped or activated by the Enter key or the Space key while it has focus, THE Shell_Flow SHALL move to the Summary state.
3. WHEN the Shell_Flow enters the Summary state, THE Console SHALL show the Session_Summary with the repetition count, the active time in seconds and the longest hold in seconds, using localized labels.
4. WHILE the Shell_Flow is in the Summary state, THE Console SHALL show a large "back to shelf" button and THE Console SHALL treat an Accepted_Signal of type `press` as a press of that button.
5. WHEN the Summary is dismissed, THE Console SHALL show the cartridge returning to the Shelf and THE Shell_Flow SHALL enter the Home state.
6. WHEN the Game_Logic reports `isComplete`, THE Console SHALL show the Session_Summary and the choices "play again" and "EJECT" on the TV_Screen, as described in Requirement 10.
7. THE Console SHALL show the Summary as a screen with no score comparison, no failure wording and no negative values.

### Requirement 10: Eject by one signal

**User Story:** As a child with one reliable action, I want to end a game with my signal, so that I never need another input.

#### Acceptance Criteria

1. WHEN the Game_Logic reports `isComplete`, THE Console SHALL start a Scanner over the two choices "play again" and "EJECT" with the Scan_Interval from Console_Settings.
2. WHEN an Accepted_Signal of type `press` arrives while this Scanner is active, THE Console SHALL perform the highlighted choice.
3. WHEN the choice "play again" is performed, THE Console SHALL create a new Game_Logic state, start the Session_Tracker from a Session_Summary with zeros, and keep the Shell_Flow in the Playing state.
4. WHEN the choice "EJECT" is performed, THE Console SHALL send the Eject event to the Shell_Flow.
5. FOR ALL Scan_Intervals in 500-5000 ms and all filter settings in the allowed ranges, THE Console SHALL let the child pick a cartridge, finish the Placeholder_Game and reach the Home state again using only Accepted_Signals of type `press`.

### Requirement 11: Therapist hatch

**User Story:** As a therapist, I want a small hatch on the console that opens the panel area, so that the later therapist panel has a place.

#### Acceptance Criteria

1. THE Console SHALL draw the Hatch on the side of the console body as a target of at least 48 by 48 CSS pixels.
2. WHEN the Hatch is clicked, tapped or activated by the Enter key or the Space key while it has focus, THE Console SHALL open the Therapist_Panel_Placeholder.
3. WHILE the Therapist_Panel_Placeholder is open, THE Console SHALL show a localized title and a close button.
4. WHEN the close button is activated, THE Console SHALL close the Therapist_Panel_Placeholder.
5. WHILE the Therapist_Panel_Placeholder is open, THE Scanner SHALL pause the Highlight and THE Game_Logic SHALL receive no elapsed time.
6. THE Hatch SHALL have a localized accessible label.
7. THE Console SHALL not require the Hatch for any child action.

### Requirement 12: Minimal Console_Settings and URL

**User Story:** As a therapist, I want the settings in the link, so that a parent can open the same setup.

#### Acceptance Criteria

1. THE Console_Settings SHALL hold `signalSource` (`press` or `sound`), `scanIntervalMs`, `repetitionTarget`, `language` (`en` or `pl`), `highContrast`, `reducedMotion`, `acceptanceDelayMs`, `ignoreRepeatMs`, `holdThresholdMs`, `volume` and `sensitivity`.
2. THE Console_Settings SHALL use these defaults: `signalSource` press, `scanIntervalMs` 2000, `repetitionTarget` 10, `language` en, `highContrast` false, `reducedMotion` false, `acceptanceDelayMs` 0, `ignoreRepeatMs` 0, `holdThresholdMs` 1000, `volume` 70, `sensitivity` 50.
3. THE Console_Settings SHALL clamp `repetitionTarget` to the range 1-100, clamp `volume` and `sensitivity` to the integer range 0-100, and clamp the three filters with the clamp function of the signal engine.
4. THE Settings_Codec SHALL use the query parameters `v`, `src`, `scan`, `reps`, `lang`, `contrast`, `reducedMotion`, `delay`, `repeat`, `hold`, `vol` and `sens`, in that fixed order. THE Settings_Codec SHALL always write `v=1`, `lang` and `reducedMotion`, and SHALL write each other parameter only WHEN its value differs from the default.
5. WHEN the page loads, THE Settings_Codec SHALL read Console_Settings from the URL query string.
6. IF a query parameter has an unknown name, a value of the wrong type, or a value out of range, THEN THE Settings_Codec SHALL use the clamped value for numbers out of range, use the default for other invalid values, and ignore unknown names.
7. IF the URL has no `lang` parameter, THEN THE Settings_Codec SHALL set `language` to `en` (Requirement 40: the browser language is never read).
8. FOR ALL valid Console_Settings, decoding the encoding of the settings SHALL produce settings equal to the input (round trip).
9. FOR ALL query strings, decoding SHALL produce Console_Settings that are all within the allowed ranges.
10. THE Settings_Codec SHALL be a pure module with no DOM imports, taking the query string as input.
11. THE Settings_Codec and the Console SHALL use no cookies and no local storage. The only place that may use local storage is the Settings_Store defined in the therapist-panel spec.
12. WHERE the system setting `prefers-reduced-motion: reduce` is on and the URL has no `reducedMotion` parameter, THE Console SHALL set `reducedMotion` to true.
13. THE Console SHALL pass `volume` divided by 100 as the sound volume of the Game_Scene.

### Requirement 13: Minimal Session_Tracker

**User Story:** As a therapist, I want a summary of repetitions, active time and longest hold, so that I can see the session result.

#### Acceptance Criteria

1. THE Session_Tracker SHALL be a pure module with no Phaser and no DOM imports.
2. WHEN the Game_Logic starts, THE Session_Tracker SHALL start from a Session_Summary with zero repetitions, zero active time and zero longest hold.
3. WHEN an Accepted_Signal of type `press` is passed to the Game_Logic, THE Session_Tracker SHALL add one to the repetition count.
4. WHILE a signal is on (from a `press` to the next `release`), THE Session_Tracker SHALL add the elapsed time to the active time.
5. WHEN a `release` follows a `press`, THE Session_Tracker SHALL set the longest hold to the larger of the old longest hold and the duration from that `press` to that `release`.
6. FOR ALL sequences of Signal_Events, THE Session_Tracker SHALL give a repetition count equal to the number of `press` events (the summary equals the number of accepted signals).
7. FOR ALL sequences of Signal_Events and elapsed times, THE Session_Tracker SHALL give repetition count, active time and longest hold that never decrease (progress never goes down).
8. FOR ALL sequences of Signal_Events, THE Session_Tracker SHALL give a longest hold that is at most the active time.
9. IF a `release` arrives with no earlier unmatched `press`, THEN THE Session_Tracker SHALL return the Session_Summary unchanged.
10. WHEN the Shell_Flow enters the Summary state, THE Session_Tracker SHALL give the final Session_Summary to the Console and THE Console SHALL discard the Session_Summary after it is dismissed, with no storage and no transmission.

### Requirement 14: Minimal I18n

**User Story:** As a Polish-speaking therapist or parent, I want the console in my language, so that I can use it without help.

#### Acceptance Criteria

1. THE I18n SHALL provide every UI string of the Console in `en` and `pl`, addressed by string key.
2. THE Console SHALL read all UI text, including button labels, the empty-Shelf message, the completion message, the Summary labels, the Therapist_Panel_Placeholder text and accessible labels, through the I18n.
3. WHEN the Manifest is shown, THE Console SHALL use the `title` and `therapyGoal` of the current `language`.
4. FOR ALL string keys, THE I18n SHALL have a non-empty `en` string and a non-empty `pl` string.
5. IF a string key is unknown, THEN THE I18n SHALL return the key itself and write one warning to the browser console.
6. THE I18n SHALL support values in strings through named placeholders, and FOR ALL strings, the `en` and `pl` versions SHALL contain the same placeholder names.
7. WHEN `language` changes, THE Console SHALL redraw all visible text in the new language.
8. THE I18n SHALL be a pure module with no Phaser and no DOM imports.
9. THE Console SHALL use the wording "supports exercises set by a therapist" (and its Polish equivalent) in any text that describes the purpose of the Console, and no UI text SHALL make a medical claim.

### Requirement 15: Signal wiring

**User Story:** As a therapist, I want the console to work with press and with sound, so that I can pick the signal that suits the child.

#### Acceptance Criteria

1. WHILE `signalSource` is `press`, THE Console SHALL feed the Signal_Pipeline from the PressAdapter.
2. WHILE `signalSource` is `sound`, THE Console SHALL feed the Signal_Pipeline from the SoundAdapter with the default gate settings.
3. IF the SoundAdapter reports an error, THEN THE Console SHALL show a localized message and switch `signalSource` to `press` for the current session.
4. WHEN the Console starts the SoundAdapter, THE Console SHALL start it from a user gesture.
5. THE Console SHALL configure the signal engine with the three filters of Console_Settings.
6. THE Console SHALL send the same Signal_Events to the Scanner, the Shell_Flow and the Game_Logic through one dispatch module, with the Scanner active only in the Home state and in the completion choice of Requirement 10.
7. WHILE `signalSource` is `sound`, THE Console SHALL play no background music.
8. THE Console SHALL not record, store or send audio.
9. WHEN the Console plays its own sound, THE Console SHALL tell the signal engine about the sound interval so that the microphone is ignored during the sound plus 150 ms.
10. THE Console SHALL keep Phaser out of the Signal_Pipeline, and Phaser SHALL never read keyboard, pointer, microphone or motion input for games.

### Requirement 16: Standalone apps

**User Story:** As a parent, I want a link that opens a single game, so that I can play the same exercise at home.

#### Acceptance Criteria

1. THE Standalone_Page of each app SHALL open the Console with the Cartridge of that app already inserted.
2. WHEN a Standalone_Page loads, THE Shell_Flow SHALL start in the Inserting state with that Cartridge and skip the Home state.
3. WHEN a Standalone_Page is ejected and the Summary is dismissed, THE Shell_Flow SHALL move to the Home state with the full Shelf.
4. THE Standalone_Page SHALL read Console_Settings from its URL as in Requirement 12.
5. THE Standalone_Page SHALL import only from `skeleton/src/index.ts` and its own folder.
6. THE app folders SHALL import no other app folder.
7. IF the folder of a Standalone_Page has no valid Manifest, THEN THE Console SHALL start at the Home state and write one warning to the browser console.
8. THE build SHALL include the `index.html` of every `apps/<name>/` folder, as the existing Vite configuration does.

### Requirement 17: Placeholder games

**User Story:** As a developer, I want a simple placeholder game in each app, so that I can test the whole flow before the real games exist.

#### Acceptance Criteria

1. THE apps `ghost-hop`, `candle-keeper` and `music-box` SHALL each have `logic.ts`, `scene.ts`, `main.ts` and `index.html` next to the existing `cartridge.json`.
2. THE Placeholder_Game logic SHALL start with a square at step 0 and the repetition target from the `settings`.
3. WHEN a `press` Signal_Event is passed to `update` and the step is below the repetition target, THE Placeholder_Game logic SHALL move the square one step.
4. WHEN the step reaches the repetition target, THE Placeholder_Game logic SHALL report `isComplete` as true.
5. THE Placeholder_Game logic SHALL ignore `release` and `hold` Signal_Events.
6. THE Placeholder_Game logic `progress` SHALL equal step divided by the repetition target.
7. FOR ALL repetition targets from 1 to 100 and all filter settings in the allowed ranges, THE Placeholder_Game SHALL reach `isComplete` after exactly as many Accepted_Signals as the repetition target (every game can be completed with one signal).
8. FOR ALL sequences of Signal_Events, THE Placeholder_Game logic SHALL give a step equal to the lower of the repetition target and the number of `press` events.
9. THE Placeholder_Game scene SHALL render the square at the position for the current step, and a progress bar for `progress`, on the 320 by 240 TV_Screen.
10. THE Placeholder_Game scene SHALL play a short synthesized sound with Web Audio for each step, through an output limiter, and use no audio files.
11. THE Placeholder_Game scene SHALL read no keyboard, pointer, microphone or motion input.
12. THE Placeholder_Game logic SHALL import no Phaser and no DOM modules.

### Requirement 18: Accessibility and safety

**User Story:** As a therapist, I want the console to be safe and readable for every child, so that I can use it in sessions.

#### Acceptance Criteria

1. THE Console SHALL show no element that flashes more than 3 times per second, including the Highlight, the Transition and the TV_Screen.
2. WHILE High_Contrast_Mode is on, THE Console SHALL draw text and interface controls with a contrast ratio of at least 7:1 against their background.
3. WHILE Reduced_Motion_Mode is on, THE Console SHALL remove Highlight motion other than a position change and remove any movement not needed to show the state.
4. THE Console SHALL make every button reachable and operable with the keyboard, with a visible focus outline.
5. THE Console SHALL give each button a localized accessible name.
6. THE Console SHALL use only cute, friendly Halloween imagery with no frightening images.
7. THE Console SHALL contain no account, no network request for user data, and no AI or LLM at runtime.
8. THE Console SHALL contain no medical claim in the UI text, the README or the docs.

### Requirement 19: Testability and module boundaries

**User Story:** As a developer, I want the shell logic in pure modules, so that property tests run without Phaser or a browser.

#### Acceptance Criteria

1. THE Manifest_Validator, Discovery list builder, Scanner, Shell_Flow, Settings_Codec, Session_Tracker and I18n SHALL be pure TypeScript modules with no Phaser and no DOM imports.
2. THE Discovery list builder SHALL take already loaded Manifest data as input, so that tests pass in-memory Manifests instead of calling `import.meta.glob`.
3. THE tests for this feature SHALL be placed in `tests/unit`, `tests/property` and `tests/invariants` and SHALL import no Phaser.
4. THE property tests SHALL cover: every valid Manifest appears on the Shelf (Requirement 2.3), every cartridge is chosen with one signal at any Scan_Interval in 500-5000 ms (Requirement 3.6), the Shell_Flow state invariant (Requirement 5.10), the Settings_Codec round trip (Requirement 12.8), the Session_Tracker count equality (Requirement 13.6), and Placeholder_Game completion (Requirement 17.7).
5. THE Phaser code of the Console SHALL be in `skeleton/src/console/` and the Phaser code of each Cartridge SHALL be in its `scene.ts`.
6. THE Cartridge_Contract, Manifest_Validator, Scanner, Shell_Flow, Settings_Codec, Session_Tracker and I18n SHALL be exported from `skeleton/src/index.ts`.
7. THE `skeleton/src/index.ts` file SHALL stay free of Phaser imports.

### Requirement 20: Full insert and eject animation

**User Story:** As a child, I want to see my cartridge go into the console, click and switch the TV on, so that starting a game feels like a real retro console.

#### Acceptance Criteria

1. WHEN the Shell_Flow enters the Inserting state while Reduced_Motion_Mode is off, THE Console SHALL play the Insert_Animation in 2,000 to 3,000 ms, in these steps: the picked cartridge slides off the Shelf and rises above the console; it moves down into the slot; a "click" plays with a short vibration where `navigator.vibrate` exists; the power LED turns on; the TV warms up (a bright line opens into the full picture with soft static); the game title appears; then the game starts.
2. WHEN any accepted signal (or a click or key on the console) arrives during the Insert_Animation, THE Console SHALL end it at once and start the game.
3. WHILE Reduced_Motion_Mode is on (the setting or `prefers-reduced-motion`), THE Console SHALL replace the Insert_Animation by a fade of at most 500 ms.
4. WHEN EJECT is used, THE Console SHALL play a shorter version of the animation backwards after the summary: the cartridge pops up out of the slot and returns to its place on the Shelf, in at most 1,000 ms (no movement under Reduced_Motion_Mode).
5. THE Insert_Animation SHALL change brightness at most 3 times per second: the LED turns on once, the warm-up line opens once, the static changes its pattern at most 2 times per second and fades out.
6. EVERY sound of the animation (click, warm-up hum, title chime) SHALL be synthesized in Web Audio through the Shared_Beep_Player.
7. THE steps and durations of the full, the reduced and the eject animations SHALL be plain data in `skeleton/src/console/transition.ts`, with pure functions that give the animation's state at any time, so unit tests cover the full version, the reduced version and skipping at any moment.

### Requirement 21: Big screen

**User Story:** As a child with low vision or limited reach, I want the game to fill the screen, so that I can see it well and the room does not distract me; as a therapist, I want to switch it with one key or keep it in the parent's link.

#### Acceptance Criteria

1. WHILE the Big_Screen setting is on and the Shell_Flow is in the Playing state, THE Console SHALL use the big-screen layout: only the TV cabinet, as large as the window allows, and a slim strip beside it (landscape) or below it (portrait) with the big screen key, EJECT and the hatch; the room is dark and the shelf, caption, window and slot are not drawn.
2. THE big-screen layout SHALL keep the TV at exactly 320 x 240 art px, keep every region inside the art canvas, keep its keys apart and at least 44 CSS px wide and tall on a supported window, and show the TV at least as large as the whole-console layout does.
3. THE Console SHALL show a big screen key on the console strip and on the big-screen strip; pressing it SHALL switch the Big_Screen setting, and turning it on SHALL ask the browser for fullscreen where the browser allows it.
4. THE Big_Screen setting SHALL travel in the settings link as `big=1` and SHALL be a toggle in the therapist panel ("Big screen while playing").
5. WHEN the game ends with EJECT, THE Console SHALL return to the whole-console layout before the summary, so the cartridge's way back to the shelf stays visible.

### Requirement 22: OLINEK-16BIT look

**User Story:** As a child, I want the cartridges and the console to look like a real 16-bit game console, so that choosing and inserting a game feels real.

#### Acceptance Criteria

1. THE Shelf SHALL show every cartridge facing the room as a cartridge: a plastic shell with grip ridges, a notch in each side and a narrower connector edge with gold contacts, and a printed label in the manifest's `labelColors` with a picture for its `labelArt` (an unknown key gives a skeleton key).
2. THE console body SHALL be drawn with rounded corners, a lit top deck, vents, the four-colour 16-bit stripe and the brand badge; while a cartridge is in the console, its top end SHALL show in the slot.
3. THE console brand SHALL be "OLINEK-16BIT", written only in `brand.ts`, and the TV's Home picture SHALL show it with the stripe.
4. Empty shelf cells stay empty: the small books, the switch and the pumpkin on top were too small to read as pixel art and are gone (Requirement 25.5).
5. No picture on any cartridge, shelf or game SHALL show graves, gravestones or other frightening things.

### Requirement 23: One switch, one phone, many children

**User Story:** As a child who plays with an assistive switch or a phone on the arm, I want every press to count and the screen to stay on, so that the game never stops working in the middle of an exercise.

#### Acceptance Criteria

1. Space SHALL always be a game signal, even when a console button has focus; console buttons SHALL ignore Space, and Enter SHALL still activate a focused button.
2. A pointer click on a console button SHALL NOT leave focus on it; WHEN the therapist panel closes, focus SHALL return to the hatch only if the panel was opened from the keyboard.
3. WHILE the console page is open and visible, THE Console SHALL keep the screen awake where the browser has the Screen Wake Lock API, and SHALL ask again after the page becomes visible or on the next touch or key.
4. A long touch SHALL NOT open the long-press menu, the magnifier or a text selection, and a double tap SHALL NOT zoom, outside the therapist panel.
5. WHEN a game starts with the motion source, THE Console SHALL make the phone's position the new start position: at once when the signal is off, else when it goes off, or after 3 s if it stays on.
6. Every sound SHALL be soft: one voice peaks at a gain of 0.1 or less at full volume, beeps are not square waves, and the default volume is 50.
7. THE Session_Summary SHALL show the session time (the whole session) next to the repetitions and the longest hold.

### Requirement 24: A real 16-bit console

**User Story:** As a child, I want the console under the TV to look like a real game console, so that putting a cartridge in feels real on a phone, a tablet and a computer.

#### Acceptance Criteria

1. THE three console keys End (EJECT before Requirement 32), big screen and options SHALL be one height and stand in one row on the console (one column on the big-screen strip), each in a recessed well.
2. THE console body SHALL be drawn as a 16-bit console seen a little from above: rounded corners and one ink outline, a lit top deck with the top-loading cartridge slot (and, where the deck is deep enough, a power slider and a vent grille), a lilac front lit on the left and shaded on the right, the power LED beside End, the brand badge (on the deck right of the slot where the key row is too full, as on a narrow phone), two controller ports where they fit, the four-colour stripe along the base and rubber feet where the floor shows.
3. WHILE a cartridge is in the console, its top end SHALL stand up out of the slot mouth; the insert path SHALL end there and the moving cartridge SHALL be cut off at the slot mouth's lower edge, so it goes into the slot.
4. THE options key (the therapist's hatch) SHALL show a gear drawn on the art grid and SHALL have the accessible name `a11y.options` ("Options for the therapist").
5. AT a 1280x720-class window End and the cartridge cells SHALL stay at least 96 CSS px and the options key at least 48 CSS px; every key SHALL stay at least 44 CSS px on every supported window.

### Requirement 25: The room on every screen

**User Story:** As a therapist who works with a tablet, I want the room to fill my tablet and look finished on phones and computers too, so that the console looks good when I show it.

#### Acceptance Criteria

1. THE art grid SHALL keep one side at its minimum and match the other to the window: a 2:1 or wider landscape window stretches the width (640-800 x 320), a 16:9 or 4:3 one the height (640 x 320-480); a tall portrait window stretches the height (360 x 640-800), a tablet held upright the width (360-480 x 640). A tablet (1024x768, 768x1024, 820x1180, 1180x820, 1366x1024) SHALL show the whole room with no letterbox.
2. THE window on the wall SHALL be tall and look real: a curtain rod with finials, two gathered curtains with tie-backs, a wooden casing with the depth of the wall (the reveal), a sash with a meeting rail and a lock, the sky with the moon or the sun over the neighbours' roofs and round trees, a soft dithered reflection on the glass, and a sill with its shadow.
3. ON a phone held upright (the window's short side under 600 CSS px) THE room SHALL show no window and no lamp; the wall above the TV SHALL show a string of little pennants hung between the two wall keys instead.
4. THE lamp SHALL stand only at the right end of a landscape bookcase on a desktop or a tablet, clear of the window, the wall keys and the ghost pointer; a phone shows no lamp.
5. Empty shelf cells SHALL hold nothing; with up to 6 cartridges the bookcase SHALL have one shelf (more need two), and every layout property (regions inside the art, no overlapping keys, 44 CSS) SHALL hold for both.
6. THE caption plaque SHALL keep at least 8 art px between its edge and its text at the sides and 6 at the top and bottom, and SHALL show the title one font scale larger than the therapy goal (the title role, Requirement 35) wherever the title still fits its two lines.

### Requirement 26: Day and night

**User Story:** As a child or a therapist, I want to switch between a cosy Halloween night and a sunny day with one big key, so that the room and the games match the time of the session.

#### Acceptance Criteria

1. THE room, the page letterbox and every TV picture of the console SHALL follow `ConsoleSettings.theme`: night is the cosy Halloween night (indigo wallpaper, the moon, the lamp lit); day is a sunny room (butter wallpaper, a blue sky with the sun and clouds in the window, the lamp off, sunlit floor boards).
2. THE day colours SHALL be a small day palette of the room only (`DAY_PALETTE`); the console, the cartridges, the dialogs and every outline SHALL keep the 16 console colours, and every body-text pair of the day look SHALL be at least 7:1.
3. THE Home screen SHALL show a day/night key (a rocker light switch with a sun and a moon, the current half pressed in and lit) and a small language key ("EN" over "PL", the current language on gold) on the wall. Both SHALL be mirrored by DOM buttons with focus rings, at least 44 CSS px, never overlapping another key, with the accessible names `a11y.theme.toDay` / `a11y.theme.toNight` and `a11y.language.toPl` / `a11y.language.toEn`; they are not drawn on the big screen.
4. WHILE High_Contrast_Mode is on, THE room SHALL have one look (black, white, yellow), the window still showing the moon or the sun.

### Requirement 27: Zoom into the big screen

**User Story:** As a child, I want the TV to grow smoothly until it fills the screen after I put the cartridge in, so that the game starts big without a jump.

#### Acceptance Criteria

1. WHEN the Big_Screen setting is on (the default) and the Shell_Flow enters Playing, THE Console SHALL zoom smoothly from the room into the TV in about 750 ms while the room dims, then show the big-screen layout, whose TV is exactly where the zoom ended; the insert animation before it (lift, drop, click, LED, warm-up, title) and its skipping by any signal SHALL stay as they are.
2. WHEN the game ends with EJECT, or the big screen key turns the setting off, THE Console SHALL zoom back out to the room the same way before the summary; a change of mind half way SHALL turn the zoom round from where it is.
3. WHILE Reduced_Motion_Mode is on, THE Console SHALL replace the zoom by a fade of at most 500 ms (one dimming, one brightening).
4. THE zoom SHALL run on the wall clock, so a slow device does not drag it out, and SHALL change brightness once each way (no flashing).
5. THE big-screen layout SHALL give the TV a slim bezel and narrow margins, so the game is as large as the window allows in both orientations.

### Requirement 28: The animated start screen

**User Story:** As a child, I want the TV to greet me with a friendly flying ghost, so that the console feels alive before I choose a game.

#### Acceptance Criteria

1. THE TV's Home picture SHALL show the HD ghost (`HD_GHOST`, drawn at 2x) gliding across the sky on a slow figure-eight with a gentle bob and a short trail of soft sparkles, the OLINEK-16BIT logo (gold letters, a cream top edge, an ember extrude, one ink outline) with the four-colour stripe, and the purpose line on the dark front hill.
2. THE picture SHALL be painted in both looks: night (a deep sky with stars and a big smiling moon, hills, a cottage, round trees, little pumpkins) and day (a blue sky, clouds, a smiling sun, green hills).
3. NOTHING on the start screen SHALL change brightness more than 3 times per second: the ghost's frames keep their colours, the sparkles keep their size and colour and only move, the ghost moves at most 2 art px a frame.
4. WHILE Reduced_Motion_Mode or High_Contrast_Mode is on, THE ghost SHALL rest in the middle with no trail.
5. THE insert title, the completion and the summary pictures SHALL use the same HD ghost.
6. Since Requirement 30 the TV's Home picture is the games menu: the painted sky and hills and the outlined logo stay (the logo small, at the top); the flying ghost and the purpose line are gone from it, so criteria 1, 3 and 4 apply to the earlier start screen only.

### Requirement 29: Nothing starts on its own

**User Story:** As a therapist, a parent or a jury member opening the console for the first time, I want nothing to move, start or listen until I click, so that I am never surprised and always know what is happening.

#### Acceptance Criteria

1. THE Console_Settings SHALL have a `scanning` setting ("One-switch scanning"), off by default, carried in the settings link as `scanning=1` and shown in the Advanced settings.
2. WHILE `scanning` is off, THE Console SHALL never move a highlight by itself, and no signal (any key, a tap on the background, the voice) SHALL pick a game, a way to play, a completion choice or a summary button.
3. WHILE `scanning` is off, THE Console SHALL start a game only after an explicit click or tap on a game, or the keyboard: the arrow keys move the highlight and the focus over the games, Enter on a focused game (or with a highlight) starts it; keyboard focus on a game moves the highlight to it.
4. WHILE `scanning` is on, THE Console SHALL scan the games, the ways to play, the completion choice and the summary buttons at the Scan_Interval, and a signal SHALL pick the highlighted entry (Requirements 3 and 10).
5. THE microphone SHALL never be on at the games list: it SHALL start only when a game starts with the voice as the way to play, and stop when the game ends (with `scanning` on it stays on for the summary, so its buttons can be chosen with the voice).
6. THE motion sensor SHALL follow the same rule as the microphone.
7. THE settings panel SHALL never open by itself (no calibration prompt on load).
8. WHILE a menu is shown, the arrow keys, Tab and Shift SHALL never count as a signal; inside a running game every key stays a signal and Space stays the child's signal.

### Requirement 30: The games menu on the TV

**User Story:** As a child or a first-time visitor, I want the TV to show me the games with their names, like a many-in-one cartridge, so that I can see at once what I can play and choose with one tap.

#### Acceptance Criteria

1. WHILE the Shell_Flow is in the Home state, THE TV SHALL show the games menu over the painted sky: the console logo small at the top, the localized title "Choose a game" / "Wybierz grę", and one big labelled cartridge per Shelf entry.
2. EACH game on the menu SHALL show its cartridge picture (from `art/cartridge-art.ts`) and its localized name in the heading role (Requirement 35), at least 16 CSS px; all cartridges on the menu SHALL be drawn at one size (twice the shelf size where every cell has room).
3. THE menu SHALL work for 1 to 12 games (one row up to 3, then 2x2, 3x2, 4x2, 3x3, 4x3); every cell SHALL lie inside the TV, apart from the others and the title, and be at least 44 CSS px on both sides on a supported window.
4. EVERY game on the menu SHALL be mirrored by a DOM button with a focus ring and the accessible name `a11y.game` ("Play {title}").
5. WHEN a game on the menu is clicked or tapped, THE Console SHALL insert it with the same insert animation as from the Shelf.
6. THE menu SHALL be drawn in the night and day looks and in high contrast; the highlighted game (keyboard or scanning) SHALL get a plum plate inside a gold frame (a yellow frame in high contrast).
7. THE Shelf SHALL keep working as before; WHILE no game is highlighted, its caption plaque SHALL show the hint `home.hint` ("Choose a game on the TV or on the shelf.").

### Requirement 31: How do you want to play?

**User Story:** As a child, a parent or a therapist, I want to choose at the start of every game whether the child taps or uses the voice, so that the game always listens to the right thing and nothing is hidden in a menu.

#### Acceptance Criteria

1. WHEN the insert ends (or is skipped), THE Shell_Flow SHALL enter a new Choosing state, and THE TV SHALL ask "How do you want to play?" / "Jak chcesz grać?"; THE game SHALL not start until a way to play is chosen.
2. THE TV SHALL show two big buttons: "Tap" / "Klikanie" (a hand, "Tap the screen or press a key") and "Voice" / "Głos" (a face making a sound, "Make a sound"); a third, "Move" / "Ruch" (a tilting phone), SHALL show only WHEN phone movement is turned on in the Advanced settings AND the device has a touch screen and a motion sensor.
3. THE way played last SHALL be preselected and get keyboard focus (with `scanning` off), but nothing SHALL be chosen until the user clicks or taps a button, or presses Enter or Space on the focused button; WHILE `scanning` is on, the buttons SHALL be scanned from the way played last and a signal SHALL pick.
4. WHEN a way to play is chosen, THE Console SHALL keep it as the signal source (in the link and the Settings_Store) and start the game; WHEN it is the voice, THE Console SHALL start the microphone from that click.
5. IF the microphone does not start, THEN THE Console SHALL show the short message `sound.error.short`, go on with tapping, and keep the full reason and the steps to turn the microphone on in the settings panel.
6. "Play again" SHALL keep the way of playing.
7. End on this screen SHALL go straight back to the games (Requirement 32.3).

### Requirement 32: End and back to the games

**User Story:** As anyone holding the device, I want a clear End key and clear buttons at the end of a game, so that I always know how to stop and how to go back.

#### Acceptance Criteria

1. THE EJECT key SHALL become End: the word "End" / "Zakończ" on the console where it fits at the base font scale (the key is at least `EJECT_LABEL_FONT_W` font px wide), a little house (back to the games) on the big-screen strip, the accessible name `a11y.end` ("End the game and go back to the games"); WHILE there is nothing to end, the key SHALL rest dimmed (a lavender cap).
2. WHEN End is pressed during a game, THE Shell_Flow SHALL move to the Summary state.
3. WHEN End is pressed before the game starts (Inserting or Choosing), THE Shell_Flow SHALL go straight back to Home, and the cartridge SHALL return to the Shelf.
4. WHEN the game is complete, THE TV SHALL show the big buttons "Play again" / "Zagraj jeszcze raz" and "Back to the games" / "Wróć do gier" over the session values; "Back to the games" SHALL go straight to Home.
5. THE summary SHALL show the same two buttons; "Play again" SHALL start the same game again with the same way of playing.
6. THESE buttons SHALL be chosen by click, tap or keyboard; WHILE `scanning` is on they SHALL also be scanned, the summary's scan starting on "Back to the games"; no button SHALL get focus by itself, so a child's last presses never choose one.

### Requirement 33: A tutorial for every game

**User Story:** As a child playing a game for the first time, I want a big friendly sign that tells me what to do, so that I can play without an adult explaining.

#### Acceptance Criteria

1. THE Manifest SHALL have `howTo`: one short, friendly sentence for tapping (`press`) and one for the voice (`voice`), each in EN and PL, each at most 80 characters, checked by the Manifest_Validator; every shipped game SHALL have one.
2. ON the first run of a game on this device, THE Console SHALL show the tutorial banner for the first 3 repetitions; the game id SHALL then be remembered in this browser (key `skeleton-key.tutorials-seen`, written by the Settings_Store module only).
3. ON every later run, THE Console SHALL show the banner as a short reminder until the first repetition or for about 4 s, whichever comes first; once hidden it SHALL stay hidden for that run. (Since Requirement 37 the sentence stays for the whole game: these times end its lively look, not the sentence.)
4. THE banner SHALL lie over the bottom of the TV, at most half of it, with the sentence for the way of playing (a general sentence for phone movement or a game without `howTo`) in the heading role (bold) at least 20 CSS px and a calm animated icon: a tapping finger, a sound wave or a tilting phone. (Replaced by Requirement 37: the instructions never lie on the TV picture, and the manifest's `tutorialAt` is withdrawn.)
5. THE banner SHALL have a high-contrast version (black, white border, white text) and SHALL rest on its first icon frame under Reduced_Motion_Mode; its icon SHALL change at most 3 times per second and keep its colours.

### Requirement 34: Blowing withdrawn; phone movement only in Advanced

**User Story:** As a therapist, I want only safe, simple ways to play, so that no child gets dizzy and nobody meets an option they do not need.

#### Acceptance Criteria

1. Blowing SHALL no longer be a signal source, a manifest best signal or a choice anywhere in the UI, because a child blowing hard can get dizzy; an older link with `src=blow` SHALL open with the voice.
2. Phone movement SHALL be turned on only in the Advanced settings (`motionControl`, `motion=1` in the link); an older link with `src=motion` and no `motion` value SHALL turn it on.
3. WHILE phone movement is off, the motion source SHALL never be the way to play.
4. THE "Move" button SHALL be offered only on a touch device with a motion sensor (Requirement 31.2).

### Requirement 35: One type family and one design system

**User Story:** As a child, a parent or a therapist, I want every word in the app to be pretty, readable and set the same way, so that the screens feel calm and I can read them at a glance.

#### Acceptance Criteria

1. THE app SHALL set every word, on the canvas and in the DOM, in one pixel font of its own, Olinek Pixel (`font.ts`): proportional, a regular and a bold cut, cap height 7 and x-height 5 font px, one px between glyphs, `I`/`l`/`1` and `O`/`0` distinct, the Polish letters with their marks clear of the letter; no system font and no text drawn by Phaser.
2. THE font SHALL cover every character of the EN and PL strings, the manifests (titles, goals, how-to sentences) and the song names.
3. THE DOM (the settings panel, the guide, the debug page) SHALL use the same font as real, selectable text, from TrueType files the build makes from the same pixel data, served in dev, emitted and preloaded in the build and precached by the service worker; one font px SHALL be a whole number of CSS px.
4. THE type scale (`typography.ts`) SHALL have the roles display, title, heading, body and caption (a cut, a step over the base font scale, a line advance); the base scale SHALL be the smallest whole number that makes text at least 16 CSS px, and no text SHALL be smaller.
5. Spacing SHALL use one scale (1, 2, 4, 8, 12, 16, 24 art px; twice that in CSS px in the DOM); buttons, keys, tiles, plaques, cards, dialogs, notices and the panel SHALL each have one look, documented in the design-system steering file with do and don't rules.
6. THE big letters and numbers for the children SHALL be bold at font scale 4 (a capital 28 art px tall) wherever they fit their cloud, tag or card, with their marks and ogonek on it.

### Requirement 36: Another game straight after a session

**User Story:** As a child or a therapist at the end of a game, I want a click on another cartridge to start that game, so that I do not have to go back to the games list first and my click is never ignored.

#### Acceptance Criteria

1. WHILE the completion choice or the Summary is shown, a click or a tap on another cartridge on the Shelf (or on the TV's games menu where it is shown) SHALL start that game: the cartridge in the console goes back to the Shelf and the clicked one goes in with the insert animation, then "How do you want to play?" (the Shell_Flow event `switchGame`, from `summary` or `playing` to `inserting`).
2. THE old session's summary SHALL be discarded as on "Back to the games".
3. WHILE a game is running, the insert plays or "How do you want to play?" is shown, a click on a cartridge SHALL do nothing.

### Requirement 37: The instructions beside the game

**User Story:** As a child, I want the sentence that tells me what to do to stand beside the game, never on it, so that I can always see what to pick or where the ghost is.

#### Acceptance Criteria

1. THE game's instructions (the icon of the way to play and the sentence from Requirement 33) SHALL never lie on the 320 x 240 TV picture; the layout SHALL give them a region of their own (`regions.instructions`): on the big screen a band above the TV on portrait phones and tablets and on 4:3 landscape tablets (the TV a little smaller), and a column beside the TV on wider landscape windows (16:9 desktops, landscape phones), whichever leaves the TV larger; in the room (big screen off) the caption plaque, which shows the instructions while a game runs. (Since Requirement 43 the band is a compact strip under the TV.)
2. THE region SHALL lie inside the art, apart from the TV, the keys and every button; the TV SHALL stay 320 x 240 and at least as large as in the room; every key SHALL stay at least 44 CSS px.
3. THE sentence SHALL be set in the largest bold role that fits the region (display, title, heading; body as the last step), never under 20 CSS px, balanced, with no word cut; every shipped sentence SHALL fit with its icon on every supported window. (Since Requirement 43 the strip under the TV and every big-screen region on a phone set it in the body role at the base scale.)
4. THE region SHALL be fixed for the whole game (no layout jump). On the first run of a game the plaque SHALL be lively (cream paper and the calm animated icon) for the first 3 repetitions; on later runs for the reminder of Requirement 33.3; then the same sentence SHALL stay, quieter (lavender paper, a still icon), until the game ends.
5. ON the big screen before the game starts and once it is complete, the region SHALL show the game's name and its therapy goal.
6. THE plaque SHALL have a high-contrast version (black, a white border, white text) and SHALL be at least 7:1 in every look; THE Manifest's `tutorialAt` SHALL be withdrawn (ignored).

### Requirement 38: Settings that never change by accident

**User Story:** As a therapist holding a phone, I want the settings to change only when I mean it, so that scrolling the panel never moves the volume or a timing.

#### Acceptance Criteria

1. EVERY number in the settings panel SHALL be a stepper: a big "−" and "+" button (at least 44 CSS px) round its value, with a sensible step for each setting; the ends SHALL clamp and the button at an end SHALL be disabled. No range slider and no wheel handler SHALL be left in the panel, so dragging or scrolling never changes a value.
2. AFTER any change in the panel (a stepper, a choice, a switch, Reset), THE panel SHALL show "Undo" / "Cofnij" for a few seconds (8 s) in its header; it SHALL restore the settings from before that change (presses in a row on one control are one change); a change on another control replaces it.
3. THE steppers and Undo SHALL have clear accessible names (the setting and the direction; what Undo restores), and the value SHALL be announced when it changes.

### Requirement 39: The games in one order

**User Story:** As a therapist, I want the games always in the same, sensible order, so that I find them at once.

#### Acceptance Criteria

1. THE Manifest SHALL have an optional `order`: a whole number from 1 to 999, checked by the Manifest_Validator.
2. THE Discovery SHALL order the Shelf (and so the TV's games menu) by `order`, lower first, games without one after every numbered game, then by folder name.
3. THE shipped games SHALL stand in this order: Candle Keeper, Pumpkin Catch, Ghost Hop, Ghost Glide, Magic Pot, Music Box.

### Requirement 40: English first

**User Story:** As a contest judge, I want the console to open in English on any computer, so that I can try it at once.

#### Acceptance Criteria

1. THE console SHALL open in English unless the link (`lang=pl`), the stored settings, the EN/PL key or the panel says Polish; THE browser's language SHALL never be read.

### Requirement 41: The voice over the app's own sound

**User Story:** As a child playing the Music Box with my voice, I want to be heard while the music plays, so that I do not have to wait for each phrase to end.

#### Acceptance Criteria

1. WHEN the voice is the way to play, THE Console SHALL ask for the microphone with echo cancellation on (noise suppression and automatic gain control stay off).
2. WHILE the app plays its own sound (plus 150 ms), THE Console SHALL raise the voice gate instead of ignoring the microphone: the voice SHALL count only above `max(gate * 2.5, gate + 0.06)`, with the release threshold raised the same way and never under the normal gate; outside that time the normal gate SHALL apply. The tap and the key SHALL be unchanged.
3. THE default gate (before calibration) SHALL be 0.05 with a margin of 0.018.
4. EVERY sound SHALL be softer: one voice peaks at a gain of 0.065 at full volume; the insert click, the warm-up hum and the title chime are quieter still.

### Requirement 42: A clear icon for the voice

**User Story:** As a child, I want the Voice button to show a microphone, so that I know at once that I play by speaking.

#### Acceptance Criteria

1. THE Voice icon SHALL be a retro microphone (a grille capsule with a gold band in a U yoke on a round stand) with sound waves on both sides that travel outward (3 calm frames, the same colours), in the design system's pixel style.
2. IN high contrast the microphone SHALL be one whole white shape with black grille lines and yellow waves on the black plate.

### Requirement 43: The game first: compact instructions under the TV

**User Story:** As a child playing on a phone held upright, I want the game to be the biggest thing on the screen, so that I can see what to pick; as a parent, I still want to read what to do.

#### Acceptance Criteria

1. ON the big screen of a portrait window (phones and tablets) and of a 4:3 landscape tablet, THE instructions SHALL be a compact strip right under the TV (`instructionsAt` `below`), as wide as the TV, between the TV and the console's keys in portrait; wider landscape windows SHALL keep the column beside the TV, whichever leaves the TV larger; the strip SHALL never grow into free space, so the TV keeps the largest size the window allows.
2. THE strip and every big-screen instruction region on a phone SHALL be compact: the sentence in the body role at the base scale (at least 16 CSS px), balanced, no word cut, over two to four lines, with the icon of the way to play at 1x; the strip SHALL be at most half the TV picture tall. The desktop column and the room's caption plaque SHALL keep the larger roles of Requirement 37.3. A compact column SHALL be only as tall as what it holds.
3. THE lively and quiet looks, the high-contrast version and the day and night looks of Requirement 37 SHALL stay; every text pair SHALL stay at least 7:1.

### Requirement 44: Reading the instructions aloud

**User Story:** As a parent or a child who cannot read yet, I want to hear the instructions, so that I know what to do without reading.

#### Acceptance Criteria

1. THE instruction plaque SHALL have a read-aloud key (at least 44 CSS px, apart from the text and the icon) with a speaker drawn on the art grid; a click or a tap SHALL read the instructions with the browser's built-in speech synthesis in the console's language, using a voice whose language is English or Polish (`en`, `pl`, any region) and that runs on the device; it SHALL read only on that click, never by itself; a second click SHALL stop it, and it SHALL stop when the game ends or the language changes.
2. WHEN the game shows the child a letter or a word to say (the Game_Logic's optional `sayPrompt`, given with the voice as the signal), THE reading SHALL add it after the sentence ("Say: A!" / "Powiedz: A!").
3. WHERE the device has no such voice for the console's language, or the volume is 0, THE key SHALL show a crossed-out speaker and a click SHALL show a short note saying why, for a few seconds.
4. WHILE the app speaks (from the click to the utterance's end or error event), THE voice signal SHALL not hear it: with the voice as the signal the engine SHALL be muted, renewed while it speaks and for the own-sound margin after it; the tap and the key SHALL be unchanged.
5. THE key SHALL be gold while the app reads, with an accessible name for each state (read aloud, stop, why it cannot); the speech volume SHALL follow the console volume (full at the default 50 and above).

### Requirement 45: The parent link as a QR code

**User Story:** As a therapist with a parent in the room, I want to show the link as a QR code, so that the parent opens the same exercise on their phone without typing or messaging.

#### Acceptance Criteria

1. THE "Link for the parent" area in the Advanced settings SHALL show the link (the same text the copy button copies) as a QR code beside the copy button, with a short hint; in a narrow panel it MAY wrap above the button.
2. THE code SHALL be made in the app with no dependency: byte mode (UTF-8), error correction level M, the smallest version (1-40) that holds the link, the mask with the lowest penalty; the encoder SHALL be checked against the standard's test vectors and against symbols from an independent encoder.
3. THE code SHALL be crisp (whole CSS px per module, at least 4, about 240 CSS px wide) with its quiet zone of 4 modules, dark modules in `ink` on `cream` (black on white in high contrast), and an accessible name.


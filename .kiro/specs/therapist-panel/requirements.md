# Requirements Document

## Introduction

This feature turns the empty hatch panel of the console shell into the real therapist panel, completes the settings in the URL, and completes the session summary. It supports exercises set by a therapist. It is not a medical device.

The therapist panel is a normal mouse and touch interface for adults. It opens from the Hatch, sets every therapist option, runs the sound calibration, and has a test area that shows each accepted press so the therapist can tune the filters. All settings travel in the URL, so a therapist can copy a link for a parent. The last settings are also kept on the same device. After a game, the Session_Summary shows repetitions, active time, longest hold and a friendly message. Nothing leaves the device.

This spec EXTENDS the modules of the `console-shell` spec (Console_Settings and Settings_Codec in Requirement 12, Session_Tracker in Requirement 13, I18n in Requirement 14, Hatch in Requirement 11) and uses the signal engine, the Sound_Adapter and the calibration math of the `signal-engine` spec. It does not duplicate them. Every value this spec changes in `console-shell` is listed in Requirement 4 (Changes to console-shell). Conflicts with steering and with other specs are listed in the section "Decisions and conflicts" at the end of this document.

Out of scope: the motion signal source (added later as a third value of `signalSource`), the blow adapter, and the full insert animation.

## Glossary

- **Console**: The whole shell defined in the `console-shell` spec.
- **Hatch**: The small door on the side of the console body, defined in `console-shell`.
- **Therapist_Panel**: The DOM panel opened by the Hatch. It replaces the Therapist_Panel_Placeholder of `console-shell`. The panel view code lives in `skeleton/src/console/`.
- **Panel_State**: The state record of the Therapist_Panel: open or closed, the calibration status, the calibration phase, the latest copy-link result and the Test_Area log.
- **Panel_Reducer**: The pure function that takes a Panel_State and a panel event and returns a new Panel_State. It has no Phaser and no DOM imports.
- **Console_Settings**: The settings record of `console-shell`, extended by this spec in Requirement 4.
- **Settings_Codec**: The pure module of `console-shell` that turns Console_Settings into URL query parameters and back, extended by this spec in Requirement 5.
- **Settings_Link**: A URL whose query string was produced by the Settings_Codec and contains the parameter `v`.
- **Link_Version**: The query parameter `v` with the value `1`. The Settings_Codec always writes it. It marks a URL as a Settings_Link.
- **Settings_Resolver**: The pure function that chooses the initial Console_Settings from the URL query string, the stored settings text and the browser context.
- **Settings_Store**: The module `skeleton/src/settings/settings-store.ts` that reads and writes the stored settings text through an injected Storage_Like object. It has no DOM imports.
- **Storage_Like**: An interface with `getItem(key)` and `setItem(key, value)` that the Console fills with `window.localStorage`.
- **Storage_Key**: The single key `skeleton-key.settings` under which the Settings_Store keeps the stored settings text.
- **Stored_Settings_Text**: The query string produced by the Settings_Codec for the last Console_Settings, kept under the Storage_Key.
- **Signal_Source**: The value of `signalSource`: `press` or `sound`.
- **Filter_Settings**: The triple `acceptanceDelayMs`, `ignoreRepeatMs`, `holdThresholdMs` of the signal engine.
- **Calibration_Wizard**: The part of the Therapist_Panel that runs the Calibration of the signal-engine spec and shows its phase.
- **Calibration_Levels**: The silence level and the sound level measured by one Calibration, and the Gate computed from them.
- **Level_Meter**: The bar in the Calibration_Wizard that shows the live Sound_Level, with the Gate line and the off-threshold line (Gate minus Hysteresis_Margin) on the same scale.
- **Sensitivity_Setting**: The integer `sensitivity` from 0 to 100. A higher value makes the Gate lower, so that quieter sounds count.
- **Test_Area**: The large pad in the Therapist_Panel that shows every Press_Event and Hold_Event of the Signal_Pipeline while the Therapist_Panel is open.
- **Panel_Input**: Any pointer, touch or keyboard event whose target is inside the Therapist_Panel.
- **Game_Signal_Path**: The route of Signal_Events to the Scanner, the Shell_Flow, the Game_Logic and the Session_Tracker.
- **Session_Summary**: The record of repetitions, active time and longest hold, defined in `console-shell`.
- **Summary_View**: The localized screen part that shows the Session_Summary and the friendly message.
- **Summary_Message_Selector**: The pure function that chooses the key of the friendly message from a Session_Summary and a flag that tells whether the repetition target was reached.
- **Accepted_Signal**: A `press` Signal_Event emitted by the signal engine after the Filter_Settings, as defined in `console-shell`.
- **I18n**: The pure string module of `console-shell`.
- **Copy_Link_Button**: The button "Copy link for parent" in the Therapist_Panel.

## Requirements

### Requirement 1: Open and close the therapist panel

**User Story:** As a therapist, I want to open the panel from the hatch and close it again, so that I can set up the console without disturbing the child's game state.

#### Acceptance Criteria

1. WHEN the Hatch is clicked, tapped or activated by the Enter key or the Space key while the Hatch has focus, THE Console SHALL open the Therapist_Panel.
2. WHILE the Therapist_Panel is open, THE Therapist_Panel SHALL show a localized title, a close button and the settings groups of Requirement 3.
3. WHEN the close button is activated or the Escape key is pressed while the Therapist_Panel is open, THE Console SHALL close the Therapist_Panel and move keyboard focus back to the Hatch.
4. WHILE the Therapist_Panel is open, THE Scanner SHALL pause the Highlight and THE Game_Logic SHALL receive no elapsed time.
5. WHEN the Therapist_Panel closes, THE Console SHALL continue the Scanner and the Game_Logic from the state they had when the Therapist_Panel opened.
6. THE Therapist_Panel SHALL be usable with mouse, touch and keyboard, with every control reachable by the Tab key and showing a visible focus outline.
7. THE Therapist_Panel SHALL size each button and each slider handle as a target of at least 44 by 44 CSS pixels.
8. THE Therapist_Panel SHALL use a single-column layout at viewport widths from 320 px upward.
9. WHILE the Therapist_Panel is open, THE Therapist_Panel SHALL keep keyboard focus inside the Therapist_Panel.
10. THE Console SHALL not require the Therapist_Panel for any child action.

### Requirement 2: Child signals ignored while the panel is open

**User Story:** As a therapist, I want the child's signals and my own taps on the panel to be ignored by the game, so that I cannot change the game by accident while I set up.

#### Acceptance Criteria

1. WHILE the Therapist_Panel is open, THE Console SHALL deliver no Signal_Event to the Game_Signal_Path.
2. WHEN the Therapist_Panel opens while an Accepted_Signal is on, THE Console SHALL deliver one `release` Signal_Event to the Game_Signal_Path before blocking the Game_Signal_Path, so that every `press` has a matching `release`.
3. WHEN the Therapist_Panel closes while the raw signal is on, THE Console SHALL treat the raw signal as off until the next change to on.
4. WHEN a Panel_Input occurs, THE Console SHALL not count that Panel_Input as a signal of the Press_Adapter for the Game_Signal_Path.
5. WHEN a Panel_Input occurs on the Test_Area, THE Console SHALL pass that Panel_Input to the Signal_Pipeline for display in the Test_Area only.
6. WHILE the Therapist_Panel is open and `signalSource` is `sound`, THE Console SHALL keep the Sound_Adapter running, so that the Level_Meter and the Test_Area show the live microphone level and the accepted presses.
7. WHILE the Therapist_Panel is open, THE Session_Tracker SHALL receive no Signal_Event and no elapsed time.
8. FOR ALL sequences of Signal_Events and panel open and close events, THE Console SHALL deliver to the Game_Signal_Path exactly the Signal_Events that arrive while the Therapist_Panel is closed, plus the `release` of Acceptance Criterion 2.

### Requirement 3: Settings controls

**User Story:** As a therapist, I want one place to set the signal, the timing and the display options, so that the exercise fits the child.

#### Acceptance Criteria

1. THE Therapist_Panel SHALL provide a control for `signalSource` with the choices press and sound.
2. THE Therapist_Panel SHALL provide a control for `acceptanceDelayMs` from 0 to 2000 ms in steps of 50 ms.
3. THE Therapist_Panel SHALL provide a control for `ignoreRepeatMs` from 0 to 3000 ms in steps of 50 ms.
4. THE Therapist_Panel SHALL provide a control for `holdThresholdMs` from 300 to 5000 ms in steps of 100 ms.
5. THE Therapist_Panel SHALL provide a control for `repetitionTarget` from 1 to 100 in steps of 1.
6. THE Therapist_Panel SHALL provide a control for `scanIntervalMs` from 500 to 5000 ms in steps of 100 ms, shown to the therapist in seconds with one decimal.
7. THE Therapist_Panel SHALL provide a control for `language` with the choices English and Polish.
8. THE Therapist_Panel SHALL provide a toggle for `highContrast`.
9. THE Therapist_Panel SHALL provide a toggle for `reducedMotion`.
10. THE Therapist_Panel SHALL provide a control for `volume` from 0 to 100 in steps of 5.
11. WHERE `signalSource` is `sound`, THE Therapist_Panel SHALL show the Calibration_Wizard and the control for `sensitivity` from 0 to 100 in steps of 1.
12. THE Therapist_Panel SHALL show next to each filter control a localized one-sentence description and the current value with its unit.
13. WHEN the therapist changes a control, THE Console SHALL apply the new value at once and keep the Therapist_Panel open.
14. WHEN `acceptanceDelayMs`, `ignoreRepeatMs` or `holdThresholdMs` changes, THE Console SHALL pass the new Filter_Settings to the signal engine for On_Periods that start after the change.
15. WHEN `scanIntervalMs` changes, THE Scanner SHALL use the new Scan_Interval from the next Highlight move.
16. WHEN `repetitionTarget` changes while a game is running, THE Console SHALL apply the new target when the next Game_Logic state is created, and THE running Game_Logic SHALL keep its current target.
17. WHEN `language` changes, THE Console SHALL redraw the Therapist_Panel and all visible Console text in the new language.
18. WHEN `highContrast` or `reducedMotion` changes, THE Console SHALL apply the High_Contrast_Mode or the Reduced_Motion_Mode at once.
19. WHEN `volume` changes, THE Console SHALL use the new volume for the next sound that the Console or a Game_Scene plays.
20. WHEN `signalSource` changes from `press` to `sound`, THE Console SHALL start the Sound_Adapter from the click or tap on that control and stop the Press_Adapter for the Game_Signal_Path.
21. WHEN `signalSource` changes from `sound` to `press`, THE Console SHALL stop the Sound_Adapter and release the microphone.
22. IF the Sound_Adapter reports a permission or availability error, THEN THE Therapist_Panel SHALL show a localized error message and set `signalSource` to `press`.
23. THE Therapist_Panel SHALL provide a localized note that the Console supports exercises set by a therapist and is not a medical device.
24. WHILE `signalSource` is `sound`, THE Console SHALL play no background music.

### Requirement 4: Changes to console-shell

**User Story:** As a maintainer, I want every value that this spec changes in `console-shell` listed in one place, so that the two specs do not contradict each other.

#### Acceptance Criteria

1. THE Console_Settings SHALL change the range of `repetitionTarget` from 1-50 to 1-100, and the default of `repetitionTarget` from 5 to 10 (this replaces `console-shell` Requirements 12.2 and 12.3).
2. THE Console_Settings SHALL change the repetition target range of the Placeholder_Game from 1-50 to 1-100 (this replaces `console-shell` Requirements 17.7 and the matching Property 13 range).
3. THE Console_Settings SHALL keep `scanIntervalMs` in the range 500-5000 ms with the default 2000 ms, as in `console-shell` Requirements 3.4 and 3.5.
4. THE Console_Settings SHALL keep the defaults `signalSource` press, `language` en (or `pl` by browser language as in `console-shell` Requirement 12.7), `highContrast` false, `acceptanceDelayMs` 0, `ignoreRepeatMs` 0 and `holdThresholdMs` 1000, and `reducedMotion` equal to the system setting `prefers-reduced-motion` WHEN no value is given.
5. THE Console_Settings SHALL add the field `volume`, an integer from 0 to 100 with the default 70.
6. THE Console_Settings SHALL add the field `sensitivity`, an integer from 0 to 100 with the default 50.
7. THE Console SHALL pass `volume` divided by 100 as the `soundVolume` of the Game_Scene of `console-shell` Requirement 7.6.
8. THE Settings_Codec SHALL always write the parameters `v`, `lang` and `reducedMotion`, and write each other parameter only WHEN the value differs from its default (this replaces `console-shell` Requirement 12.4).
9. THE Console SHALL read and write the settings in the URL and in the Settings_Store (this replaces `console-shell` Requirement 12.11, which allowed the URL only).
10. THE Console SHALL replace the Therapist_Panel_Placeholder of `console-shell` Requirement 11 by the Therapist_Panel, and keep `console-shell` Requirements 11.1, 11.2, 11.5, 11.6 and 11.7.
11. WHEN the Game_Logic reports `isComplete`, THE Console SHALL show the Summary_View on the TV_Screen together with the choices "play again" and "EJECT" of `console-shell` Requirement 10, and the Shell_Flow SHALL stay in the Playing state (this extends `console-shell` Requirements 5.6 and 9.6).
12. WHEN the choice "play again" is performed, THE Session_Tracker SHALL start from a new Session_Summary with zeros.
13. WHEN the Calibration_Levels of the current page session exist, THE Console SHALL start the Sound_Adapter with the Gate from the Sensitivity_Setting instead of the default gate settings (this extends `console-shell` Requirement 15.2).
14. THE I18n SHALL add the string keys of this spec in `en` and `pl`, under the existing rules of `console-shell` Requirement 14.

### Requirement 5: Settings in the URL

**User Story:** As a therapist, I want every setting in the link, so that a parent who opens the link gets the same exercise.

#### Acceptance Criteria

1. THE Settings_Codec SHALL encode these parameters: `v`, `src` (`press` or `sound`), `scan` (ms), `reps`, `lang` (`en` or `pl`), `contrast` (`1` or `0`), `reducedMotion` (`1` or `0`), `delay` (ms), `repeat` (ms), `hold` (ms), `vol` and `sens`.
2. THE Settings_Codec SHALL write the Link_Version `v=1` into every encoded query string.
3. THE Settings_Codec SHALL write no Calibration_Levels, no Gate, no audio data and no personal data.
4. WHEN a query string is decoded, THE Settings_Codec SHALL clamp each numeric value to its allowed range, and round a non-integer numeric value to the nearest integer.
5. IF a recognized parameter has a value that is not a number where a number is expected, or a text outside its allowed choices, THEN THE Settings_Codec SHALL use the default for that setting.
6. IF a query string is malformed, THEN THE Settings_Codec SHALL ignore the malformed parameter and decode the remaining parameters.
7. IF a parameter name appears more than once, THEN THE Settings_Codec SHALL use the first occurrence.
8. IF a parameter name is unknown, THEN THE Settings_Codec SHALL ignore that parameter.
9. WHEN a Settings_Link is decoded and `lang` is missing, THE Settings_Codec SHALL use the browser language rule of `console-shell` Requirement 12.7.
10. WHEN a Settings_Link is decoded and `reducedMotion` is missing, THE Settings_Codec SHALL use the system setting `prefers-reduced-motion`.
11. THE Settings_Codec SHALL take the browser language flag and the reduced-motion flag as plain input values, and SHALL import no DOM module.
12. FOR ALL valid Console_Settings and all values of the browser language flag and the reduced-motion flag, decoding the encoding of the settings SHALL produce settings equal to the input (round trip property).
13. FOR ALL strings, decoding the string as a query string SHALL return Console_Settings with every field inside its allowed range and SHALL not throw an error.
14. FOR ALL valid Console_Settings, encoding the decoding of the encoding SHALL produce the same query string (idempotence of the canonical form).
15. THE Settings_Codec SHALL write the parameters in one fixed order, so that equal settings give equal query strings.

### Requirement 6: Copy link for parent

**User Story:** As a therapist, I want to copy a link with all my settings, so that I can send it to a parent.

#### Acceptance Criteria

1. THE Therapist_Panel SHALL show the Copy_Link_Button with a localized label.
2. WHEN the Copy_Link_Button is activated, THE Console SHALL build the Settings_Link from the current page address, with the query string replaced by the encoding of the current Console_Settings and with no hash.
3. WHEN the Settings_Link is built, THE Console SHALL write the Settings_Link to the clipboard and show a localized confirmation message.
4. IF the clipboard is not available or the write is refused, THEN THE Therapist_Panel SHALL show the Settings_Link in a text field with all text selected, together with a localized message that asks the therapist to copy the text.
5. THE Therapist_Panel SHALL show the current Settings_Link in a read-only text field, updated WHEN a setting changes.
6. WHEN a setting changes, THE Console SHALL replace the query string of the address bar with the encoding of the current Console_Settings, without adding a history entry and without reloading the page.
7. WHEN a Settings_Link is opened, THE Console SHALL restore every setting that the Settings_Link contains.
8. THE Console SHALL send no request to any server when building, copying or opening a Settings_Link.
9. THE Console SHALL not include Calibration_Levels in the Settings_Link, and WHEN the Settings_Link is opened with `src=sound`, THE Console SHALL behave as in Requirement 8.1.

### Requirement 7: Last settings on this device

**User Story:** As a therapist, I want the console to remember my last settings on this device, so that I do not have to set them again each time.

#### Acceptance Criteria

1. WHEN a setting changes, THE Settings_Store SHALL write the Stored_Settings_Text of the current Console_Settings under the Storage_Key.
2. THE Settings_Store SHALL keep only the Stored_Settings_Text under the Storage_Key, and SHALL not store audio, Calibration_Levels, the Gate, session results or personal data.
3. WHEN the page loads, THE Settings_Resolver SHALL use the Console_Settings decoded from the URL query string WHEN the query string contains the Link_Version.
4. WHEN the page loads and the query string does not contain the Link_Version, THE Settings_Resolver SHALL use the Console_Settings decoded from the Stored_Settings_Text WHEN that text exists.
5. WHEN the page loads, the query string does not contain the Link_Version, and no Stored_Settings_Text exists, THE Settings_Resolver SHALL use the default Console_Settings with the browser language and the system reduced-motion setting.
6. IF the Storage_Like object throws an error or is missing on read or on write, THEN THE Settings_Store SHALL continue without storage and SHALL not throw an error.
7. IF the Stored_Settings_Text is corrupt, THEN THE Settings_Resolver SHALL decode it with the rules of Requirement 5 and use the resulting valid Console_Settings.
8. THE Settings_Store SHALL be the only module that uses a Storage_Like object, and the Console SHALL pass `window.localStorage` to the Settings_Store from one place in `skeleton/src/console/`.
9. THE signal engine, the Press_Adapter, the Sound_Adapter and the Debug_Page SHALL use no local storage, no session storage and no cookie.
10. THE Console SHALL write no cookie.
11. FOR ALL valid Console_Settings, writing the settings to a Storage_Like fake and then resolving settings from an empty query string with the same flags SHALL produce settings equal to the input.
12. FOR ALL query strings that contain the Link_Version and all Stored_Settings_Text values, THE Settings_Resolver SHALL return the decoding of the query string alone.

### Requirement 8: Sound calibration

**User Story:** As a therapist, I want to calibrate the microphone gate to the room and the child, so that the child's sound is heard and the room noise is not.

#### Acceptance Criteria

1. WHEN the page loads with `signalSource` equal to `sound` and no Calibration_Levels exist in the current page session, THE Console SHALL open the Therapist_Panel on the Calibration_Wizard with a localized message that asks for a quick calibration first.
2. WHEN the Calibration_Wizard start button is activated, THE Calibration_Wizard SHALL start the microphone from that user gesture and run the Calibration of the signal-engine spec: about 2000 ms of silence, then about 3000 ms of the child's sound.
3. WHILE the Calibration runs, THE Calibration_Wizard SHALL show the current phase with a localized instruction, a progress bar for the phase and the live Sound_Level in the Level_Meter.
4. WHILE the Sound_Adapter runs and the Therapist_Panel is open, THE Level_Meter SHALL show the Gate line and the off-threshold line on the same scale as the Sound_Level.
5. WHEN the Calibration finishes with success, THE Calibration_Wizard SHALL keep the Calibration_Levels in memory for the current page session and show a localized success message.
6. IF the Calibration finishes with a failure, THEN THE Calibration_Wizard SHALL keep the previous Gate, show a localized message that explains the failure in plain words, and offer a retry button.
7. WHEN the Sensitivity_Setting changes and Calibration_Levels exist, THE Calibration_Wizard SHALL compute the Gate with `applySensitivity(silenceLevel, soundLevel, 1 - sensitivity / 100)` and apply the Gate and its Hysteresis_Margin to the Sound_Adapter at once.
8. WHEN the Calibration finishes with success, THE Calibration_Wizard SHALL use the Gate at the current Sensitivity_Setting.
9. THE Console SHALL keep the Calibration_Levels and the Gate in memory only, and SHALL discard them when the page unloads.
10. WHILE no Calibration_Levels exist in the current page session and `signalSource` is `sound`, THE Therapist_Panel SHALL show a localized status "not calibrated" and THE Sound_Adapter SHALL use the default gate settings.
11. IF a Calibration is running WHEN the Therapist_Panel closes, THEN THE Calibration_Wizard SHALL cancel the Calibration and keep the previous Gate.
12. THE Console SHALL not record, store or send audio, and SHALL read only the Sound_Level.
13. FOR ALL silence levels and sound levels that satisfy the minimum separation, and all Sensitivity_Setting values from 0 to 100, THE Calibration_Wizard SHALL compute a Gate that lies between the silence level and the sound level, and a higher Sensitivity_Setting SHALL never give a higher Gate.
14. FOR ALL sequences of Sound_Level samples that never exceed the Gate, THE Console SHALL show no accepted press in the Test_Area (correctness property 4 applied to the panel).

### Requirement 9: Filter test area

**User Story:** As a therapist, I want to see every accepted press while I change the filters, so that I can tune the filters to the child.

#### Acceptance Criteria

1. THE Test_Area SHALL show a count of Accepted_Signals since the Therapist_Panel opened or since the therapist activated the localized reset button.
2. WHEN the Signal_Pipeline emits a Press_Event while the Therapist_Panel is open, THE Test_Area SHALL add one entry with the event type and the time since the Test_Area was opened, in seconds with one decimal.
3. WHEN the Signal_Pipeline emits a Hold_Event while the Therapist_Panel is open, THE Test_Area SHALL add one entry of type hold.
4. THE Test_Area SHALL list at most the latest 10 entries, newest first.
5. WHEN a Press_Event arrives, THE Test_Area SHALL show a visual indication that fades smoothly, and THE Test_Area SHALL start a new indication at most 3 times per second.
6. THE Test_Area SHALL show the raw on/off state of the signal separately from the accepted events.
7. WHEN the therapist changes a Filter_Settings control, THE Test_Area SHALL apply the new filters to the next signal, so that the therapist sees the effect without leaving the Therapist_Panel.
8. WHERE `signalSource` is `press`, THE Test_Area SHALL accept pointer and keyboard Panel_Input on the Test_Area, and SHALL feed the Press_Adapter only from the Test_Area.
9. FOR ALL Timelines and Filter_Settings, THE Test_Area press count SHALL equal the number of Press_Events that the signal engine emitted for the Timeline.
10. THE Test_Area SHALL keep its entries in memory only.

### Requirement 10: Panel state reducer

**User Story:** As a developer, I want the panel logic as a pure reducer, so that I can test it without Phaser or a browser.

#### Acceptance Criteria

1. THE Panel_Reducer SHALL be a pure TypeScript module with no Phaser and no DOM imports.
2. THE Panel_Reducer SHALL handle the events open, close, setting changed, calibration started, calibration progress, calibration finished, calibration failed, link copied, link copy failed, test entry added and test reset.
3. WHEN the event open is handled in the closed state, THE Panel_Reducer SHALL return the open state.
4. WHEN the event close is handled, THE Panel_Reducer SHALL return the closed state and cancel a running Calibration.
5. WHEN the event setting changed is handled, THE Panel_Reducer SHALL return Console_Settings with the new value clamped to its allowed range.
6. IF an event is not defined for the current state, THEN THE Panel_Reducer SHALL return the same state unchanged.
7. FOR ALL sequences of panel events, THE Panel_Reducer SHALL return Console_Settings with every field inside its allowed range.
8. FOR ALL sequences of panel events, THE Panel_Reducer SHALL keep the Test_Area log at no more than 10 entries.
9. FOR ALL sequences of panel events, THE Panel_Reducer SHALL report a running Calibration only while the panel is open.
10. THE Panel_Reducer SHALL expose a function `acceptsGameSignals(state)` that returns true exactly WHEN the panel is closed.

### Requirement 11: Session summary

**User Story:** As a therapist, I want a summary of what the child did, so that I can note the session result and the child sees a friendly end.

#### Acceptance Criteria

1. WHEN the repetition target is reached, THE Console SHALL show the Summary_View on the TV_Screen as described in Requirement 4.11.
2. WHEN the Eject_Button is activated, THE Console SHALL show the Summary_View in the Summary state of the Shell_Flow.
3. THE Summary_View SHALL show the repetition count as a whole number, the active time in seconds with one decimal, the longest hold in seconds with one decimal, and one friendly message, all with localized labels.
4. THE Summary_View SHALL show no score comparison, no ranking, no failure wording and no negative value.
5. WHEN the Session_Summary has zero repetitions, THE Summary_Message_Selector SHALL choose a friendly message that invites the child to try again next time.
6. WHEN the Session_Summary has at least one repetition and the repetition target was not reached, THE Summary_Message_Selector SHALL choose a friendly message that praises the repetitions done.
7. WHEN the repetition target was reached, THE Summary_Message_Selector SHALL choose a friendly message that celebrates the finished exercise.
8. THE Summary_Message_Selector SHALL be a pure function that returns the same key for the same input.
9. THE Console SHALL write the repetition count of the Summary_View from the Session_Tracker, which counts the Accepted_Signals of type `press` that the Console passed to the Game_Logic.
10. THE Console SHALL discard the Session_Summary when the Summary is dismissed, with no storage and no transmission.
11. WHERE a Session_Summary is shown, THE Console SHALL show a large "back to shelf" button or the choices of Requirement 4.11, operable with one signal.
12. FOR ALL sequences of Timelines and Filter_Settings, THE repetition count of the Session_Summary SHALL equal the number of Press_Events that the signal engine emitted while the Therapist_Panel was closed and the Game_Logic was receiving events.
13. FOR ALL Session_Summary values, THE Summary_Message_Selector SHALL return a key that exists in `en` and in `pl`.
14. FOR ALL Session_Summary values with non-negative fields, THE Summary_View text SHALL contain no minus sign.

### Requirement 12: Localization

**User Story:** As a Polish-speaking therapist or parent, I want the panel and the summary in my language, so that I can use them without help.

#### Acceptance Criteria

1. THE Therapist_Panel and THE Summary_View SHALL read every text through the I18n, including labels, descriptions, units, messages, accessible names and error messages.
2. THE I18n SHALL provide each new string key in `en` and in `pl`.
3. FOR ALL new string keys, THE I18n SHALL have a non-empty `en` string and a non-empty `pl` string, with the same placeholder names in both.
4. THE I18n SHALL use the wording "supports exercises set by a therapist" and its Polish equivalent in the purpose note of the Therapist_Panel.
5. THE Therapist_Panel and THE Summary_View SHALL contain no medical claim.
6. THE Polish strings SHALL use the Polish plural forms for repetition counts through named placeholders, so that the count text is grammatically correct for 1, 2 to 4 and 5 or more.

### Requirement 13: Privacy and safety

**User Story:** As a parent, I want to be sure that nothing about my child leaves the device, so that I can trust the console.

#### Acceptance Criteria

1. THE Console SHALL send no setting, no Session_Summary and no audio level off the device.
2. THE Console SHALL contain no account, no analytics, and no AI or LLM at runtime.
3. THE Console SHALL not record audio, and SHALL read only the Sound_Level.
4. THE Therapist_Panel SHALL show no element that flashes more than 3 times per second, including the Level_Meter and the Test_Area.
5. THE Level_Meter SHALL update with smooth movement and no blinking colors.
6. WHILE High_Contrast_Mode is on, THE Therapist_Panel and THE Summary_View SHALL draw text and controls with a contrast ratio of at least 7:1 against their background.
7. WHILE Reduced_Motion_Mode is on, THE Therapist_Panel SHALL open and close without movement other than a fade of at most 0.5 s.
8. THE Therapist_Panel SHALL show text that stays readable, with a minimum text size of 16 CSS pixels.
9. THE Summary_View SHALL show text on the TV_Screen with the minimum height of `console-shell` Requirement 8.8.

### Requirement 14: Module boundaries and tests

**User Story:** As a maintainer, I want the new logic in pure modules with property tests, so that regressions are caught.

#### Acceptance Criteria

1. THE Settings_Codec extension, the Settings_Resolver, the Settings_Store, the Panel_Reducer, the Summary_Message_Selector and the Session_Tracker SHALL be pure TypeScript modules with no Phaser and no DOM imports.
2. THE Settings_Store SHALL take a Storage_Like object as an argument, so that tests pass an in-memory fake.
3. THE settings modules SHALL live in `skeleton/src/settings/`, the session modules in `skeleton/src/session/` and the panel view code in `skeleton/src/console/`.
4. THE Console SHALL export the new pure modules from `skeleton/src/index.ts`, and `skeleton/src/index.ts` SHALL stay free of Phaser imports.
5. THE tests SHALL be placed in `tests/unit`, `tests/property` and `tests/invariants` and SHALL import no Phaser and no DOM-only module.
6. THE test suite SHALL include a fast-check property test for the Settings_Codec round trip (Requirement 5.12).
7. THE test suite SHALL include a fast-check property test that decoding any string returns valid Console_Settings and does not throw (Requirement 5.13).
8. THE test suite SHALL include a fast-check property test that the Session_Summary repetition count equals the number of accepted press events (Requirement 11.12).
9. THE test suite SHALL include fast-check property tests for Requirements 2.8, 5.14, 7.11, 7.12, 8.13, 10.7, 10.8 and 11.13.
10. THE test suite SHALL include unit tests for the clamping examples of Requirement 5, the three storage fallbacks of Requirement 7.6, and each Calibration_Wizard message path of Requirement 8.
11. THE test suite SHALL generate Console_Settings across the full allowed ranges, including both bounds.
12. FOR ALL Console_Settings within the allowed ranges, including `repetitionTarget` from 1 to 100, `scanIntervalMs` from 500 to 5000 and the Filter_Settings across their full ranges, every Placeholder_Game SHALL be completed by exactly as many Accepted_Signals as the repetition target (every game can be completed with one signal).
13. THE tests SHALL verify that `localStorage` and `sessionStorage` are referenced in no file under `skeleton/src/engine/`, `skeleton/src/adapters/` or in `debug.ts`.

## Decisions and conflicts

1. **localStorage versus steering.** The steering line in `.kiro/steering/one-signal-rules.md` says "Settings live in the URL only", and the `signal-engine` spec forbids storage in the engine, the adapters and the Debug_Page. You asked for localStorage. This spec allows localStorage ONLY in the Settings_Store (Requirement 7), which keeps only the Stored_Settings_Text (settings, nothing else) and never appears in the engine, the adapters or `debug.ts` (Requirements 7.9 and 14.13). The Settings_Store gets a Storage_Like object, so the settings module stays free of DOM imports as `structure.md` demands. **The steering line needs a wording update, which you must approve.** Proposed text: "Settings live in the URL. The last settings are also kept in localStorage on this device only. Nothing else is stored." The `console-shell` Requirement 12.11 changes in the same way (Requirement 4.9). No steering file is edited by this spec.
2. **Calibration levels are not stored.** The Calibration_Levels and the Gate depend on the microphone, the room and the child. This spec keeps them in memory only, not in the link and not in localStorage (Requirement 8.9). On each page load in sound mode, the app asks for a quick calibration first (Requirement 8.1). This costs about 5 seconds per session. The reason to accept that cost: a stale Gate from another room or a moved microphone can make the app hear nothing or hear noise, and the child would see a broken game. If you want a stored Gate later, it needs a new decision and a steering change. The Sensitivity_Setting is a relative value and is not device dependent, so it travels in the link.
3. **Reconciled values with `console-shell`.** Repetition target changes to 1-100 with default 10. The scan interval keeps 500-5000 ms with default 2000 ms, which already matches your 0.5-5 s and 2 s. Sound volume did not exist in `console-shell` and is new, default 70. The full list is Requirement 4.
4. **Link authority.** Defaults are omitted from the link, so a missing parameter means "default". A stored value must not override that. This spec adds the Link_Version `v=1` to every link. A URL with `v` is authoritative and the stored settings are ignored. A URL without `v` falls back to the stored settings, then to defaults (Requirement 7.3 to 7.5).
5. **Round trip with context defaults.** The default of `language` and `reducedMotion` depends on the browser, so omitting them would break the round trip on another device. This spec always writes `lang` and `reducedMotion` (Requirement 4.8). This changes `console-shell` Requirement 12.4 and its design Property 14.
6. **Summary at the target.** Your text says the summary is shown when the target is reached and on EJECT. `console-shell` keeps the Shell_Flow in Playing at completion and shows "play again" and "EJECT". This spec shows the Summary_View on the TV_Screen at completion together with those choices, and does not add a Shell_Flow state (Requirement 4.11). "Play again" starts a new Session_Summary with zeros (Requirement 4.12).
7. **Panel and the Test_Area.** The panel ignores taps as signals (Requirement 2.4), but a press-source test needs a press. The Test_Area is the one exception, and its input never reaches the Game_Signal_Path (Requirement 2.5).
8. **Repetition target during a game.** A change applies at the next Game_Logic creation, so that progress never goes down (Requirement 3.16).
9. **Sound mode without calibration.** The therapist may close the panel without calibrating. The Console then uses the default gate settings and shows "not calibrated" in the panel (Requirement 8.10). The Console does not force a calibration, so that the child is never blocked.
10. **Motion.** `signalSource` has two values now. The Settings_Codec rejects any other `src` value and uses the default, so adding `motion` later is a change to the codec and the panel only.

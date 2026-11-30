# Requirements Document

## Introduction

The signal engine is the core of the Skeleton Key template. It turns a raw on/off timeline from any adapter into three events: press, release and hold. Games react only to these three events and never know which source produced them.

This spec covers:

- the pure TypeScript signal engine with three therapist filters (acceptance delay, ignore-repeat window, hold threshold) and a mute window,
- the press adapter (any keyboard key, pointer or touch anywhere on the screen),
- the sound adapter (microphone level above a calibrated gate, with hysteresis, and a calibration routine),
- a debug page (`debug.html`) for testing the adapters by hand on a phone.

The motion adapter, the blow adapter, the settings URL encoding and the console UI are out of scope. The engine supports exercises set by a therapist. It is not a medical device.

Design assumptions stated here so the design phase can confirm them:

- All timestamps are integer or fractional milliseconds on a monotonic scale supplied by the caller.
- The hold threshold is measured from the moment the press event is emitted, not from the raw on-edge.
- An on-period whose press is suppressed by the ignore-repeat window stays silent for its whole length, including its release.
- Sound levels are normalized root-mean-square values in the range 0 to 1.

## Glossary

- **Signal_Engine**: The pure TypeScript module in `skeleton/src/engine/` that converts timestamped raw on/off changes into press, release and hold events. It has no DOM, no Phaser and no internal clock.
- **Adapter**: A thin wrapper in `skeleton/src/adapters/` that turns one input source into timestamped raw on/off changes for the Signal_Engine.
- **Press_Adapter**: The Adapter for keyboard keys, pointer and touch.
- **Sound_Adapter**: The Adapter for the microphone level.
- **Raw_Signal**: The unfiltered on/off state delivered by an Adapter, as a sequence of (timestamp, on|off) changes.
- **Timeline**: A finite sequence of Raw_Signal changes with non-decreasing timestamps, starting in the off state.
- **On_Period**: The time between one Raw_Signal change to on and the next change to off.
- **Press_Event**: An event emitted when a Raw_Signal has stayed on for the Acceptance_Delay and is not suppressed.
- **Release_Event**: An event emitted when the Raw_Signal turns off after an emitted Press_Event.
- **Hold_Event**: An event emitted once per accepted On_Period when the time since its Press_Event reaches the Hold_Threshold while the Raw_Signal is still on.
- **Accepted_Signal**: An On_Period that produced a Press_Event.
- **Acceptance_Delay**: Therapist filter, 0 to 2000 ms. The minimum on-time before a press counts.
- **Ignore_Repeat_Window**: Therapist filter, 0 to 3000 ms. The time after a Press_Event in which new presses are ignored.
- **Hold_Threshold**: Therapist filter, 300 to 5000 ms. How long an accepted on-signal must last to count as a hold.
- **Filter_Settings**: The triple of Acceptance_Delay, Ignore_Repeat_Window and Hold_Threshold.
- **Mute_Window**: A time interval during which the Signal_Engine ignores the Raw_Signal.
- **Sound_Level**: A normalized root-mean-square microphone level between 0 and 1, sampled at a fixed rate.
- **Gate**: The calibrated Sound_Level above which the Sound_Adapter treats sound as on.
- **Hysteresis_Margin**: The distance below the Gate at which the Sound_Adapter turns off. The Sound_Adapter turns on at the Gate and turns off at the Gate minus the Hysteresis_Margin.
- **Calibration**: The routine that measures about 2 s of silence, then about 3 s of the child's sound, and places the Gate between the two levels.
- **Own_Sound_Margin**: 150 ms, the extra time added after the app's own sound ends before the microphone is heard again.
- **Debug_Page**: The page `debug.html` at the repository root that shows live adapter state.
- **Base_Path**: The Vite base path `/kiroween-2026/`.

## Requirements

### Requirement 1: Convert raw signal to events

**User Story:** As a game developer, I want the engine to emit only press, release and hold events, so that every game works with every signal source.

#### Acceptance Criteria

1. THE Signal_Engine SHALL expose exactly three event types: press, release and hold.
2. WHEN the Raw_Signal has stayed on for the Acceptance_Delay and the press is not suppressed, THE Signal_Engine SHALL emit one Press_Event stamped with the time at which the Acceptance_Delay elapsed.
3. WHEN the Raw_Signal turns off after an emitted Press_Event, THE Signal_Engine SHALL emit one Release_Event stamped with the time of the change.
4. WHEN the Raw_Signal turns off before the Acceptance_Delay has elapsed, THE Signal_Engine SHALL emit no event for that On_Period.
5. WHILE the Raw_Signal is on after an emitted Press_Event, WHEN the time since the Press_Event reaches the Hold_Threshold, THE Signal_Engine SHALL emit one Hold_Event for that On_Period.
6. WHEN the Acceptance_Delay is 0 ms, THE Signal_Engine SHALL emit the Press_Event at the timestamp of the Raw_Signal change to on.
7. THE Signal_Engine SHALL emit the events of one On_Period in the order press, then hold (at most once), then release.
8. IF an Accepted_Signal is still on when the Hold_Event is due, THEN THE Signal_Engine SHALL emit the Hold_Event even when no later input arrives, as soon as the caller advances time to or past the due timestamp.

### Requirement 2: Pure, replayable engine

**User Story:** As a developer, I want the engine to run without a clock or a browser, so that tests can replay any timeline deterministically.

#### Acceptance Criteria

1. THE Signal_Engine SHALL accept every raw change and every time advance as an explicit timestamp argument.
2. THE Signal_Engine SHALL read no real clock, timer, DOM object or Phaser object.
3. THE Signal_Engine SHALL reside in `skeleton/src/engine/` and import no module from the DOM, from Phaser or from an Adapter.
4. WHEN the same Timeline and the same Filter_Settings are replayed into two new Signal_Engine instances, THE Signal_Engine SHALL emit identical event sequences from both.
5. IF a timestamp earlier than the latest timestamp already received is supplied, THEN THE Signal_Engine SHALL ignore that input and keep its state unchanged.
6. IF a Raw_Signal change repeats the current state (on while on, or off while off), THEN THE Signal_Engine SHALL ignore that change.
7. THE Signal_Engine SHALL export its public types and functions through `skeleton/src/index.ts`.

### Requirement 3: Acceptance delay filter

**User Story:** As a therapist, I want to set a minimum on-time before a press counts, so that accidental touches and short noises do not count as repetitions.

#### Acceptance Criteria

1. THE Signal_Engine SHALL accept an Acceptance_Delay from 0 ms to 2000 ms inclusive.
2. IF an Acceptance_Delay outside 0 to 2000 ms is supplied, THEN THE Signal_Engine SHALL clamp the value to the nearest bound.
3. FOR ALL Timelines and Acceptance_Delay values, THE Signal_Engine SHALL emit no Press_Event for an On_Period shorter than the Acceptance_Delay (correctness property 1).
4. FOR ALL Timelines and Acceptance_Delay values, THE Signal_Engine SHALL emit a Press_Event for an On_Period of at least the Acceptance_Delay that is not suppressed by the Ignore_Repeat_Window or a Mute_Window.
5. WHEN the Acceptance_Delay setting changes, THE Signal_Engine SHALL apply the new value to On_Periods that start after the change.

### Requirement 4: Ignore-repeat filter

**User Story:** As a therapist, I want new presses ignored for a short time after a press, so that tremor or double taps do not count twice.

#### Acceptance Criteria

1. THE Signal_Engine SHALL accept an Ignore_Repeat_Window from 0 ms to 3000 ms inclusive.
2. IF an Ignore_Repeat_Window outside 0 to 3000 ms is supplied, THEN THE Signal_Engine SHALL clamp the value to the nearest bound.
3. FOR ALL Timelines and Filter_Settings, THE Signal_Engine SHALL emit Press_Events whose timestamps differ by at least the Ignore_Repeat_Window (correctness property 2).
4. WHEN an On_Period would produce a Press_Event earlier than the Ignore_Repeat_Window after the previous Press_Event, THE Signal_Engine SHALL suppress that Press_Event and its Hold_Event and Release_Event.
5. WHEN a suppressed On_Period is still on after the Ignore_Repeat_Window has ended, THE Signal_Engine SHALL keep that On_Period silent until the Raw_Signal turns off and a new On_Period starts.
6. WHEN the Ignore_Repeat_Window is 0 ms, THE Signal_Engine SHALL suppress no Press_Event.

### Requirement 5: Hold threshold

**User Story:** As a therapist, I want to set how long a signal must last to count as a hold, so that holding exercises match the child's ability.

#### Acceptance Criteria

1. THE Signal_Engine SHALL accept a Hold_Threshold from 300 ms to 5000 ms inclusive.
2. IF a Hold_Threshold outside 300 to 5000 ms is supplied, THEN THE Signal_Engine SHALL clamp the value to the nearest bound.
3. WHEN a Release_Event occurs before the Hold_Threshold has elapsed since the Press_Event, THE Signal_Engine SHALL emit no Hold_Event for that On_Period.
4. THE Signal_Engine SHALL emit at most one Hold_Event per On_Period.
5. FOR ALL Timelines and Filter_Settings, THE Signal_Engine SHALL emit a Hold_Event only when the interval from its Press_Event to its Release_Event, or to the end of the replay, is at least the Hold_Threshold.

### Requirement 6: Mute window

**User Story:** As a developer, I want to mute the engine for a time window, so that the microphone does not hear the app's own sound.

#### Acceptance Criteria

1. THE Signal_Engine SHALL provide an operation that sets a Mute_Window from a start timestamp to an end timestamp.
2. WHEN a Mute_Window is set for an app sound that ends at time T, THE caller SHALL set the Mute_Window end to T plus the Own_Sound_Margin (150 ms).
3. WHILE a Mute_Window is active, THE Signal_Engine SHALL ignore every Raw_Signal change and emit no Press_Event or Hold_Event.
4. WHEN a Mute_Window starts while an Accepted_Signal is on, THE Signal_Engine SHALL emit one Release_Event at the start timestamp, so that every Press_Event has a matching Release_Event.
5. WHEN a Mute_Window starts while a Raw_Signal is on but has not yet produced a Press_Event, THE Signal_Engine SHALL discard that On_Period.
6. WHEN a Mute_Window ends while the Raw_Signal is on, THE Signal_Engine SHALL treat the Raw_Signal as off until the next change to on after the end of the Mute_Window.
7. WHEN a new Mute_Window is set while another is active, THE Signal_Engine SHALL extend the active window to the later end timestamp and keep the earlier start.
8. IF the end timestamp of a Mute_Window is not later than its start timestamp, THEN THE Signal_Engine SHALL ignore the request.
9. FOR ALL Timelines and Mute_Windows, THE Signal_Engine SHALL emit no Press_Event whose timestamp lies inside a Mute_Window.

### Requirement 7: Press adapter

**User Story:** As a child with one reliable movement, I want any key, tap or click to act as the signal, so that I can use whatever switch I can reach.

#### Acceptance Criteria

1. WHEN any keyboard key goes down, THE Press_Adapter SHALL report the Raw_Signal as on at the event timestamp.
2. WHEN the last held keyboard key goes up, THE Press_Adapter SHALL report the Raw_Signal as off at the event timestamp.
3. WHEN a pointer or touch goes down anywhere on the screen, THE Press_Adapter SHALL report the Raw_Signal as on at the event timestamp.
4. WHEN the last active pointer or touch goes up or is cancelled, THE Press_Adapter SHALL report the Raw_Signal as off at the event timestamp.
5. WHILE a key repeat event arrives for a key that is already down, THE Press_Adapter SHALL report no additional change.
6. WHEN the window loses focus or the page becomes hidden, THE Press_Adapter SHALL release all held keys and pointers and report the Raw_Signal as off.
7. THE Press_Adapter SHALL ignore the position of the pointer and the identity of the key.
8. THE Press_Adapter SHALL contain no filter logic and no timing logic beyond reading the event timestamp.
9. WHEN the Press_Adapter is stopped, THE Press_Adapter SHALL remove every event listener it added.

### Requirement 8: Sound adapter

**User Story:** As a child who can make a sound, I want my voice to act as the signal, so that I can play without pressing anything.

#### Acceptance Criteria

1. WHEN the Sound_Adapter starts, THE Sound_Adapter SHALL request microphone access with `echoCancellation`, `noiseSuppression` and `autoGainControl` all set to false.
2. IF microphone access is denied or unavailable, THEN THE Sound_Adapter SHALL report a permission or availability error to its caller and report the Raw_Signal as off.
3. THE Sound_Adapter SHALL read only a Sound_Level from the audio stream and SHALL keep no audio samples beyond the current analysis frame.
4. THE Sound_Adapter SHALL send no audio data and no Sound_Level off the device.
5. THE Sound_Adapter SHALL sample the Sound_Level at least 30 times per second.
6. WHEN the Sound_Level rises above the Gate while the Raw_Signal is off, THE Sound_Adapter SHALL report the Raw_Signal as on at the sample timestamp.
7. WHEN the Sound_Level falls below the Gate minus the Hysteresis_Margin while the Raw_Signal is on, THE Sound_Adapter SHALL report the Raw_Signal as off at the sample timestamp.
8. WHILE the Sound_Level lies between the Gate minus the Hysteresis_Margin and the Gate, THE Sound_Adapter SHALL keep the previous Raw_Signal state.
9. FOR ALL sequences of Sound_Level samples that never exceed the Gate, THE Sound_Adapter and Signal_Engine together SHALL emit no event (correctness property 4).
10. WHEN the Sound_Adapter stops, THE Sound_Adapter SHALL stop every audio track and close its audio context.
11. THE Sound_Adapter SHALL contain no filter logic and no timing logic beyond reading the sample timestamp.
12. THE Sound_Adapter SHALL separate its pure level-to-on/off conversion (Gate and hysteresis) from its Web Audio access, so that the conversion can be tested without a browser.

### Requirement 9: Sound calibration

**User Story:** As a therapist, I want to calibrate the microphone gate to the room and the child, so that the child's sound is detected and room noise is not.

#### Acceptance Criteria

1. WHEN Calibration starts, THE Sound_Adapter SHALL measure the Sound_Level for 2000 ms of silence, then for 3000 ms of the child's sound.
2. WHEN Calibration finishes, THE Sound_Adapter SHALL compute a silence level from the silence phase and a sound level from the sound phase, both as the same summary statistic over the samples of the phase.
3. WHEN the sound level exceeds the silence level by at least a minimum separation, THE Sound_Adapter SHALL set the Gate to the midpoint between the silence level and the sound level.
4. WHEN the Gate is set, THE Sound_Adapter SHALL set the Hysteresis_Margin to a fixed fraction of the distance between the silence level and the Gate, so that the off threshold stays above the silence level.
5. IF the sound level does not exceed the silence level by the minimum separation, THEN THE Sound_Adapter SHALL keep the previous Gate and report a calibration failure to its caller.
6. IF fewer than 10 samples were collected in either phase, THEN THE Sound_Adapter SHALL keep the previous Gate and report a calibration failure to its caller.
7. FOR ALL silence levels and sound levels that satisfy the minimum separation, THE Sound_Adapter SHALL compute a Gate strictly greater than the silence level and strictly less than the sound level.
8. WHILE Calibration is running, THE Sound_Adapter SHALL report the current phase and the Sound_Level to its caller, so that the caller can show progress.
9. WHERE a therapist sensitivity adjustment is provided, THE Sound_Adapter SHALL move the Gate between the silence level and the sound level in proportion to that adjustment and keep the Gate within that range.

### Requirement 10: Adapter equivalence

**User Story:** As a game developer, I want the same on/off timeline to give the same events through every adapter, so that a game behaves identically for any signal source.

#### Acceptance Criteria

1. FOR ALL Timelines and Filter_Settings, WHEN the Timeline is delivered through the Press_Adapter or through the Sound_Adapter, THE Signal_Engine SHALL emit identical event sequences (correctness property 3).
2. THE Adapter interface SHALL consist only of a start operation, a stop operation and a callback that receives (timestamp, on|off).
3. THE Signal_Engine SHALL receive no information about which Adapter delivered a Raw_Signal change.
4. THE Signal_Engine event types SHALL carry only the event type and a timestamp.

### Requirement 11: Completability with one signal

**User Story:** As a child, I want every game to remain playable for any therapist settings, so that I can always make progress.

#### Acceptance Criteria

1. FOR ALL Filter_Settings within the allowed ranges, THE Signal_Engine SHALL emit at least one Press_Event for a Timeline that contains an On_Period lasting at least the Acceptance_Delay and starting at least the Ignore_Repeat_Window after the previous Press_Event.
2. FOR ALL Filter_Settings within the allowed ranges, THE Signal_Engine SHALL emit a Hold_Event for a Timeline that contains an On_Period lasting at least the Acceptance_Delay plus the Hold_Threshold.
3. THE Signal_Engine SHALL expose a count of emitted Press_Events, so that a session summary can equal the number of Accepted_Signals.
4. THE Signal_Engine SHALL keep the count of emitted Press_Events non-decreasing over any Timeline.

### Requirement 12: Debug page

**User Story:** As a developer or therapist, I want a small debug page that shows live input, so that I can test the adapters by hand on a phone.

#### Acceptance Criteria

1. THE Debug_Page SHALL be a file `debug.html` at the repository root with its script in a TypeScript module.
2. THE Debug_Page SHALL let the user select the Press_Adapter or the Sound_Adapter as the signal source.
3. WHEN the Sound_Adapter is selected, THE Debug_Page SHALL start the microphone only after a user gesture on the page.
4. WHILE the Sound_Adapter is running, THE Debug_Page SHALL display the live Sound_Level as a bar and the Gate as a line on the same scale.
5. THE Debug_Page SHALL display the Gate minus the Hysteresis_Margin as a second line.
6. THE Debug_Page SHALL list every emitted event with its type and its timestamp, newest first, keeping at most 100 entries.
7. THE Debug_Page SHALL provide controls for the Acceptance_Delay, the Ignore_Repeat_Window and the Hold_Threshold, limited to the allowed ranges.
8. THE Debug_Page SHALL provide a button that starts Calibration and displays the current phase and the resulting Gate.
9. THE Debug_Page SHALL provide a control that mutes the Signal_Engine for 1000 ms plus the Own_Sound_Margin, so that the mute behavior can be tried by hand.
10. THE Debug_Page SHALL display the raw on/off state, separate from the filtered events.
11. THE Debug_Page SHALL update the level bar without flashing more than 3 times per second, using smooth movement and no blinking colors.
12. THE Debug_Page SHALL use controls large enough for touch on a phone and a single-column layout at widths down to 320 px.
13. THE Debug_Page SHALL keep audio unrecorded and SHALL send no data off the device.
14. IF microphone access is denied, THEN THE Debug_Page SHALL display a readable error message.
15. THE Debug_Page SHALL contain no medical claims.

### Requirement 13: Build and hosting

**User Story:** As a developer, I want the debug page included in the build, so that I can test on a phone from GitHub Pages.

#### Acceptance Criteria

1. WHEN `vite build` runs, THE build SHALL include `debug.html` as an entry page in addition to the existing pages.
2. THE build SHALL emit `debug.html` in `dist/` with asset URLs that start with the Base_Path `/kiroween-2026/`.
3. WHEN the site is served over HTTPS under the Base_Path, THE Debug_Page SHALL be reachable at `/kiroween-2026/debug.html`.
4. THE Debug_Page SHALL import engine and adapter code only from `skeleton/src/` and SHALL NOT import Phaser.
5. THE build SHALL keep the existing app page discovery in `vite.config.ts` working.

### Requirement 14: Test coverage and layout

**User Story:** As a maintainer, I want the correctness properties proven by tests in the standard folders, so that regressions are caught.

#### Acceptance Criteria

1. THE test suite SHALL include a fast-check property test in `tests/property/` for each of correctness properties 1, 2, 3 and 4.
2. THE test suite SHALL include a fast-check property test for the Gate being strictly between the silence level and the sound level (Requirement 9.7).
3. THE test suite SHALL include a fast-check property test that the Press_Event count is non-decreasing and equals the number of Accepted_Signals (Requirement 11).
4. THE test suite SHALL include unit tests in `tests/unit/` for each Hold_Event, Mute_Window and clamping example in these requirements.
5. THE test suite SHALL import no Phaser module and no DOM-only module, and SHALL replay timelines through plain timestamps.
6. THE engine property tests SHALL generate Filter_Settings across the full allowed ranges, including both bounds.
7. THE test suite SHALL test the Press_Adapter and Sound_Adapter through their pure conversion logic, with browser access replaced by injected fakes.
8. THE Signal_Engine, the Press_Adapter and the Sound_Adapter SHALL use no `any` type under TypeScript strict mode.

### Requirement 15: Privacy and safety

**User Story:** As a parent, I want assurance that the app does not record or send my child's voice, so that I can trust it.

#### Acceptance Criteria

1. THE Sound_Adapter SHALL store no audio buffer, no audio file and no recording.
2. THE Signal_Engine, THE Press_Adapter and THE Sound_Adapter SHALL make no network request.
3. THE Signal_Engine, THE Press_Adapter and THE Sound_Adapter SHALL call no AI or LLM service.
4. THE Debug_Page SHALL keep Filter_Settings and the Gate in memory only and SHALL write no cookie and no local storage entry.
5. THE Signal_Engine, THE Press_Adapter and THE Sound_Adapter SHALL include no account or sign-in function.

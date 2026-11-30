# Requirements Document: motion adapter

## Introduction

A third signal source for the signal engine: the movement of the phone. The child holds the phone (or it is strapped to the arm) and lifts it; the phone's tilt from a start position is the on/off signal. One lift past the target angle and back is one repetition, which suits MUSIC BOX (counting repetitions) and works in every game. Only an angle is read; nothing is stored or sent.

## Glossary

- **Motion_Adapter**: `skeleton/src/adapters/motion-adapter.ts`, a thin wrapper that turns DeviceMotion readings into an on/off timeline.
- **Gravity_Vector**: `accelerationIncludingGravity` of a DeviceMotion event, smoothed with a small low-pass filter.
- **Start_Position**: the Gravity_Vector stored as the rest orientation.
- **Target_Angle**: the therapist setting, 10 to 90 degrees, default 30.
- **Tilt**: the angle between the Start_Position and the current Gravity_Vector.

## Requirements

### Requirement 1: Tilt as a signal

#### Acceptance Criteria

1. THE Motion_Adapter SHALL compute the Tilt from DeviceMotion `accelerationIncludingGravity`.
2. WHEN the Tilt rises above the Target_Angle, THE Motion_Adapter SHALL report the signal on.
3. WHEN the Tilt falls below the Target_Angle minus 5 degrees, THE Motion_Adapter SHALL report the signal off (hysteresis), and SHALL change nothing between the two.
4. WHEN the therapist chooses "Set start position", THE Motion_Adapter SHALL take the next reading as the Start_Position and SHALL report a signal that was on as off.
5. THE first reading after the adapter starts SHALL be the Start_Position.
6. A reading without a usable vector SHALL change nothing.

### Requirement 2: Permission and fallback

#### Acceptance Criteria

1. WHERE the browser needs permission (iOS), THE console SHALL ask for it only from a user gesture: the "Enable motion" button, the click that chose the motion source, or the first click or key on load.
2. WHEN there is no motion sensor (no DeviceMotionEvent, or no reading within 1.5 s) or access is denied, THE panel SHALL say so.
3. WHILE the source is motion, THE press adapter SHALL stay active: the engine hears the signal on while the key (or tap) or the tilt is on.
4. THE Motion_Adapter SHALL carry no source identity: games see only press, release and hold.

### Requirement 3: Therapist panel and link

#### Acceptance Criteria

1. THE therapist panel SHALL offer "Phone movement" as a third signal source.
2. THE Target_Angle SHALL be a panel slider (10 to 90 degrees, step 5) and SHALL travel in the settings link (`src=motion`, `angle=N`), clamped and defaulted like every other setting.
3. WHILE the source is motion, THE panel SHALL show the status, "Enable motion", "Set start position" and a live meter of the Tilt with the target line and the off line.
4. ALL new strings SHALL exist in EN and PL and SHALL have pixel-font glyphs.
5. THE Test_Area SHALL show the motion signal's accepted presses while the source is motion.

### Requirement 4: Correctness properties

1. FOR ALL Target_Angles and sequences of lifts, one pass over the Target_Angle and back SHALL give exactly one on-period, and so one press.
2. FOR ALL on/off timelines and filters, the motion adapter and the press adapter SHALL give the same engine events.

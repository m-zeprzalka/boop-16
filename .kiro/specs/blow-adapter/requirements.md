# Requirements Document: blow adapter

> **Withdrawn (2026-11-30).** Blowing is no longer a way to play: a child blowing hard into the microphone can get dizzy. It is not a signal source, a manifest best signal or a choice in the panel any more, and an older link with `src=blow` opens with the voice (console-shell Requirement 34). `skeleton/src/adapters/blow-detector.ts` and `tests/unit/blow-detector.test.ts` stay in the repo as a documented, unused module: nothing wires it to a source. The Sound_Adapter keeps its generic `frameFilter` option.

## Introduction

A fourth signal source for breathing exercises: blowing into the microphone, like blowing out a candle. It suits CANDLE KEEPER (a long, steady breath out) and works in every game. Only the level and two features of each audio frame are computed; nothing is stored or sent.

## Glossary

- **Blow_Detector**: `skeleton/src/adapters/blow-detector.ts`, pure functions and a small state machine.
- **Low_Band_Share**: the share of a frame's energy below about 500 Hz.
- **Periodicity**: the strongest normalized autocorrelation of a frame in the voice pitch range (90 to 400 Hz).
- **Blow_Frame**: a frame with a Low_Band_Share of at least 0.45 and a Periodicity below 0.5.
- **Blow_Filter**: the frame filter the Sound_Adapter applies when the source is `blow`.

## Requirements

### Requirement 1: Blowing as a signal

#### Acceptance Criteria

1. THE Blow_Detector SHALL count a frame as a Blow_Frame only when most of its energy is at low frequencies and it has no pitch, so voice, humming and hissing ("sss", "shh") are not blowing.
2. THE Blow_Filter SHALL turn the blow on after 100 ms of Blow_Frames without a break and off after 100 ms without one.
3. WHILE the source is `blow`, THE Sound_Adapter SHALL weigh every frame's level by the Blow_Filter (1 while the blow is on, else 0) before the calibrated level gate.
4. Silence SHALL never give a signal.

### Requirement 2: Calibration and settings

#### Acceptance Criteria

1. THE source SHALL use the sound calibration (2 s of quiet, then blowing), the sensitivity and the level gate, with the wording "Now blow into the microphone, like blowing out a candle."
2. WHEN the source changes between `sound` and `blow`, THE Console SHALL drop the measured levels and restart the microphone with the right filter.
3. THE source SHALL be a panel option ("Blowing" / "Dmuchanie") and SHALL travel in the settings link as `src=blow`.

### Requirement 3: Tests

#### Acceptance Criteria

1. Unit tests SHALL show on synthetic frames that wind noise is blowing and that a voiced vowel, humming, hissing and silence are not.
2. A property test SHALL show that frames that are never blow-like never turn the blow on.
3. A test through the Sound_Adapter SHALL show one on and one off for one long blow and none for voice or humming.

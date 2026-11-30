# Design Document: blow adapter

> **Withdrawn (2026-11-30).** Blowing is no longer a way to play: a child blowing hard into the microphone can get dizzy. It is not a signal source, a manifest best signal or a choice in the panel any more, and an older link with `src=blow` opens with the voice (console-shell Requirement 34). `skeleton/src/adapters/blow-detector.ts` and `tests/unit/blow-detector.test.ts` stay in the repo as a documented, unused module: nothing wires it to a source. The Sound_Adapter keeps its generic `frameFilter` option.

## Overview

The blow source is the sound source with one more step: a frame filter. The Sound_Adapter already reads a time-domain frame every 20 ms, computes its RMS level and passes it through the calibrated level gate with hysteresis. With `frameFilter`, the level is first multiplied by the filter's weight. The Blow_Filter returns 1 while a blow is on and 0 otherwise, so the gate (and the calibration meter) only ever see blowing. Everything after the gate is unchanged: the same on/off timeline reaches the signal engine as from any other adapter.

## Features

- **Low_Band_Share**: a one-pole low-pass at 500 Hz over the frame; the energy of the filtered frame over the energy of the frame. Hissing scores near 0, wind noise high.
- **Periodicity**: normalized autocorrelation over the lags of 400 Hz down to 90 Hz, every second sample and lag (cheap enough for a phone at 50 frames a second). Voice and humming score above 0.8, wind noise low.
- **Debounce**: on after 100 ms of Blow_Frames (first 150 ms; shortened so a small child's soft breath counts quickly), off after 100 ms without, so a single noisy frame changes nothing.

## Wiring

- `console-settings.ts`: `SignalSource` gains `blow`; `usesMicrophone(source)` is true for `sound` and `blow`.
- `boot.ts`: every microphone branch uses `usesMicrophone`; the Sound_Adapter gets `createBlowFilter()` for `blow`; a source change between the two drops the levels and restarts the microphone.
- Panel: the fourth radio, the calibration wizard shown for both microphone sources, the blow wording.

## Correctness properties

- Frames that are never blow-like never turn the blow on (Requirement 1.4).
- The blow source changes only the level before the gate, so the adapter-equivalence property of the sound source still holds after it.

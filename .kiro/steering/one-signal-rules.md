---
inclusion: always
---

# One-signal rules

Apply to every feature, game and screen.

## Core
- Everything must be doable with ONE on/off signal. No feature may need a second input, a drag, a swipe, a combo or a precise pointer position.
- Games react only to three events: press, release, hold. Never to keys, pointer, microphone or motion directly.
- A game never knows which source made the signal.
- Every game must be completable with one signal for any filter settings in the allowed ranges (acceptance delay 0-2000 ms, ignore-repeat 0-3000 ms, hold threshold 300-5000 ms).
- Menus work with one signal too: scanning highlight moves at a therapist-set speed, the signal picks. Mouse, touch and arrow keys also work directly.
- The insert animation can be skipped by any signal.

## Game design
- One game = one mechanic = one therapy goal.
- No losing, no penalties, no fail states. Stopping early is a rest, not a failure.
- Progress never goes down.
- Repetition count in the summary equals the number of accepted signals: accepted presses, or accepted holds in a hold game, or catches in a timing game (a press outside the window is a try).
- Timing games use wide, adjustable windows (the therapist's Timing window), judge where the target was when the signal started, and help after misses, so every run can be completed. The window the child sees is exactly the window the game judges: help may widen it a little or make the target wait inside it, never catch from outside it.
- Cute and friendly, never scary for small children. No graves, gravestones, skulls or cemeteries.

## Safety and accessibility
- Nothing flashes more than 3 times per second (includes TV static, warm-up, highlights).
- Reduced motion: replace the insert animation with a 0.5 s fade and cut other motion.
- High contrast: turn off CRT curve and scanlines.
- Game text is always readable, including under the CRT effect.

## Privacy and claims
- Audio is never recorded, stored or sent. Only a level is read.
- Microphone is ignored while the app plays its own sound, plus 150 ms. No background music in sound mode.
- No accounts. No data leaves the device. No LLM or AI at runtime.
- Settings travel in the URL. The last settings may also be kept in localStorage on this device only, by the settings store module alone. Never store audio, calibration levels or personal data.
- Not a medical device. No medical claims. Say "supports exercises set by a therapist".

## Content
- Original art and sound only. No third-party trademarks, characters or music.
- Lullabies: traditional public-domain tunes in our own arrangement.
- No NES look, no Nintendo names or logos.
- Strings exist in EN (default) and PL.

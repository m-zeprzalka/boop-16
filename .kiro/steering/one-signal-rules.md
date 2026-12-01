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
- Menus work with one signal too, through one-switch scanning, an Advanced option: a highlight moves over the games and every button at a therapist-set speed, and the signal picks. Without it (the default) menus never move or choose on their own: a click, a tap or the keyboard (arrows and Enter) chooses. Everything stays doable with one signal when scanning is on.
- Nothing starts on its own: no highlight moves by itself and no signal picks a game unless scanning is on; the microphone, the motion sensor and the camera listen only during a game; the settings never open by themselves.
- The way to play is chosen on the TV at the start of every game ("How do you want to play?"), and each game shows its instructions under or beside the TV, never on the game; reading them aloud happens only on a click, and the app's own speech never counts as the child's voice.
- The insert animation can be skipped by any signal.

## Game design
- One game = one mechanic = one therapy goal.
- No losing, no penalties, no fail states. Stopping early is a rest, not a failure.
- Progress never goes down.
- A reward never becomes a rule: a finished game earns a sticker for the album, but no game needs one, nothing is ever taken away, and a run ended early just earns nothing.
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
- Camera pictures are never recorded, stored or sent. The on-device face model reads only a few numbers (how open the mouth or the eyes are); its files come from the site itself and load only when the face is chosen.
- While the app plays its own sound, plus 150 ms, the voice gate is raised (the music never counts, a child's voice over it does). No background music in sound mode.
- No accounts. No data leaves the device. No LLM and no cloud AI at runtime; the only machine-learning model is the small on-device face model, used only for the face way to play.
- Settings travel in the URL. The last settings, the ids of the games whose tutorial was already shown and the sticker album (the ids of the animal stickers earned) may also be kept in localStorage on this device only, by the settings store module alone. Never store audio, calibration levels or personal data.
- Not a medical device. No medical claims. Say "supports exercises set by a therapist".

## Content
- Original art and sound only. No third-party trademarks, characters or music.
- Lullabies: traditional public-domain tunes in our own arrangement.
- No NES look, no Nintendo names or logos.
- Strings exist in EN (default; the browser's language is never read) and PL.

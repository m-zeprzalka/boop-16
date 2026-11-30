---
inclusion: always
---

# Product: Skeleton Key

Pitch: "One signal opens every game."
A retro game console in the browser with therapy games for children with motor or speech difficulties.
Every game is controlled by ONE on/off signal. The therapist chooses the signal: a button press (any key, a tap, or an assistive switch), the child's voice, blowing (breathing exercises), or a movement of the phone.
Built for the Kiroween 2026 hackathon (Skeleton Crew category: a template plus at least two apps in separate folders).

## Users
- Children in rehabilitation who can do one reliable action: press one big button, make a sound, or lift an arm.
- Therapists at a children's rehabilitation center: pick the game, the signal and the timing.
- Parents: get a link from the therapist and play the same exercise at home.

## Console (main UI, key part of the project)
- Home screen: a retro 16-bit-style console under an old CRT TV, with a shelf of cartridges next to it. The cartridges face the room and look like real cartridges (grip ridges, side notches, contacts, a printed label).
- Own design, inspired by the 80s. Never a copy of a real console: no NES look, no Nintendo names or logos.
- Console brand text: "OLINEK-16BIT", in our own pixel lettering, kept in ONE constant (`brand.ts`) so it can be renamed.
- Every game is a cartridge with its own label: pixel art of the game, title, therapy goal icon.
- Choosing a cartridge works with one signal: a highlight moves from cartridge to cartridge at a speed set by the therapist (scanning). The signal picks the highlighted one. Mouse, touch and arrow keys also work directly.
- Insert animation (2-3 s): cartridge slides off the shelf into the slot, "click" with vibration, power LED turns on, TV warms up with static, game title appears. Any signal skips it. With reduced motion: a 0.5 s fade.
- The game runs on the TV screen. Light CRT curve and scanlines, always readable, off in high-contrast mode.
- Therapist panel: the options key (a gear) on the console.
- The TV greets with an animated start screen: the friendly HD ghost gliding across the sky under the logo.
- Day and night: a sun/moon key on the wall switches the room (and the games) between the cosy Halloween night and a sunny day; a small EN/PL key beside it switches the language.
- EJECT button returns the cartridge to the shelf.
- Big screen (on by default): a key on the console (and a panel setting) makes the TV fill the window while a game is on; after the insert the view zooms smoothly into the TV, and back out on EJECT.

## Games (one game = one mechanic = one therapy goal)
1. GHOST HOP (must have). Every press makes a friendly ghost hop onto the next big pumpkin, which lights up. You cannot lose. Goal: cause and effect. Best signals: press, sound.
2. CANDLE KEEPER (must have). A ghost carries a candle through the wind. Holding the signal long enough (the hold threshold) carries it to the next lantern. Stopping early is a rest, not a failure. Goal: holding a signal (long press, long voice sound, long breath out). Best signals: sound, blow, press.
3. MUSIC BOX (must have). Every repetition winds a haunted music box and plays the next phrase of a lullaby. Goal: counting repetitions of an exercise. Best signals: motion, press. Melodies: traditional public-domain lullabies in our own arrangement, synthesized in Web Audio.
4. PUMPKIN CATCH (should have). Signal when the rolling pumpkin is over the trapdoor above the basket. The trapdoor is the window: wide, adjustable, no penalty; the pumpkin lights up over it and hops at a signal anywhere else. Goal: timing.
5. POTION POT. The ghost wishes for an ingredient (a big picture in a thought bubble); a light moves from cubby to cubby of the ingredient cupboard at the therapist's game speed, and a signal while the wanted one is lit drops it into the cauldron. A wrong one wiggles and stays, no penalty; help after misses until the light waits on the wanted one. Goal: choosing by scanning (the single-switch skill behind communication aids and the console's own menu). Best signals: press, sound, motion.
6. GHOST GLIDE. The ghost glides over the autumn landscape: it rises while the signal is on and drifts down softly when it is off. Lift it to touch the paper lanterns that float in at three heights (with the voice, each shows a letter to say). A missed lantern comes back and waits; landing is a rest. Goal: holding and timing. Best signals: press, sound, blow.

GHOST HOP and CANDLE KEEPER share the same world and the same ghost.

## Therapist settings and session
- Panel contains: signal source (press, sound, blowing, phone movement), microphone calibration and sensitivity, the target angle, the three filters, repetition target, timing window, scanning speed, language, high contrast, reduced motion, big screen, sound volume, the link for the parent and the guide (`guide.html`, EN and PL).
- All settings travel in the URL. The therapist copies a link and sends it to the parent. No accounts.
- Session summary after a game: number of repetitions, session time, longest hold.
- English by default, with a Polish toggle.

## Look and feel
Friendly Halloween: our own pixel-art ghost, pumpkins, candles and lanterns in a cosy autumn night (a smiling moon, round trees, a cottage with lit windows, a picket fence). Cute, never scary for small children. No graves, gravestones, skulls or cemeteries anywhere: this is for children.

## Wording
- Not a medical device. No medical claims anywhere (UI, README, docs, store text).
- Use the phrase: "supports exercises set by a therapist".

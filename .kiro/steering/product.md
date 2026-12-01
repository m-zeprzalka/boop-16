---
inclusion: always
---

# Product: Skeleton Key

Pitch: "One signal opens every game."
A retro game console in the browser with therapy games for children with motor or speech difficulties.
Every game is controlled by ONE on/off signal: a tap (any key, a tap, or an assistive switch), the child's voice, a face gesture seen by the front camera (the mouth opening, or the eyes opening wide; wherever there is a camera), or, on phones and tablets when it is turned on in the Advanced settings, a movement of the phone. The way to play is chosen on the TV at the start of every game. Blowing was withdrawn (blowing hard can make a child dizzy).

Simple and fool-proof: nothing starts on its own. With the defaults, every step is a click or a tap, the screens say plainly what to do ("Choose a game", "How do you want to play?", the tutorial banner), and the settings panel is never needed.
Built for the Kiroween 2026 hackathon (Skeleton Crew category: a template plus at least two apps in separate folders).

## Users
- Children in rehabilitation who can do one reliable action: press one big button, make a sound, lift an arm, or, for a child who can neither tap nor speak, open the mouth or the eyes wide.
- Therapists at a children's rehabilitation center: pick the game, the signal and the timing.
- Parents: get a link from the therapist and play the same exercise at home.

## Console (main UI, key part of the project)
- Home screen: a retro 16-bit-style console under an old CRT TV, with a shelf of cartridges next to it. The TV shows the games menu, like a many-in-one cartridge: "Choose a game" and a grid of big labelled cartridges (the picture and the game's name). The cartridges face the room and look like real cartridges (grip ridges, side notches, contacts, a printed label).
- Own design, inspired by the 80s. Never a copy of a real console: no NES look, no Nintendo names or logos.
- Console brand text: "OLINEK-16BIT", in our own pixel lettering, kept in ONE constant (`brand.ts`) so it can be renamed.
- Every game is a cartridge with its own label: pixel art of the game, title, therapy goal icon.
- Choosing a game: a click or a tap on a game on the TV or on the shelf, or the arrow keys and Enter. Nothing moves or starts on its own: no highlight moves by itself and no signal (a key, a tap on the background, the voice) picks a game.
- One-switch scanning is an Advanced option (off by default): then a highlight moves over the games and every button at the therapist's speed, and the signal picks.
- How do you want to play?: after the insert, at the start of every game, the TV asks with big buttons: Tap (a hand) and Voice (a microphone with sound waves), and Move (a tilting phone) where phone movement is on and the device can tilt, and Face (a friendly face in a camera viewfinder) where there is a camera; four buttons stand in two rows of two. The way played last is preselected; nothing is chosen until a click, a tap, or Enter or Space on the focused button. The microphone and the camera start only from that choice and stop when the game ends; they are never on at the games list. With the face, a small mirrored camera picture with a meter of the gesture stands in the instructions' place next to the read-aloud key, never on the game, and the instructions say "Move into the camera view" until a face is found (on a desktop the picture has its own "Face found" line).
- Instructions: every game tells the child what to do in a friendly sentence next to the TV (a compact strip under it on portrait screens and 4:3 tablets, so the game stays the biggest thing on the screen; a column beside it on wide screens; the caption plaque when the big screen is off), never on the game ("Tap to make the ghost hop!"), from the manifest's `howTo`. A speaker key reads it aloud with the device's own voice, only when tapped (with the voice, also the letter or word to say). It stays for the whole game: lively with a calm animated icon for the first 3 repetitions the first time a game is played on the device (later a short reminder), then quieter.
- Insert animation (2-3 s): cartridge slides off the shelf into the slot, "click" with vibration, power LED turns on, TV warms up with static, game title appears; the same from the TV menu or the shelf. Any signal skips it. With reduced motion: a 0.5 s fade.
- The game runs on the TV screen. Light CRT curve and scanlines, always readable, off in high-contrast mode.
- Settings: the options key (a gear) on the console opens them.
- Day and night: a sun/moon key on the wall switches the room (and the games) between the cosy Halloween night and a sunny day; a small EN/PL key beside it switches the language. English is the default.
- The sticker album: every finished game (its target reached) earns a cute animal sticker (24 animals, drawn in code), shown on the completion ("New sticker!"). A third wall key with a sticker book opens the album on the TV over the games list: a page of places, each with its sticker and name, or the animal's silhouette and "?" while it is missing; page buttons and Close, clicks only. Kept on this device only; "Clear the sticker album" is in Advanced. A sticker is a reward, never a condition: nothing is lost, and a full album simply stays full.
- The games stand in one order on the TV and the shelf (the manifest's `order`): Candle Keeper, Pumpkin Catch, Ghost Hop, Ghost Glide, Magic Pot, Music Box. After a game a click on another cartridge starts it straight away.
- Settings never change by accident: every number is a stepper with big − and + buttons, and every change can be undone for a few seconds.
- The End key ("End" / "Zakończ"; a little house on the big-screen strip) ends the game: the summary shows, with "Play again" and "Back to the games". The game's own completion shows the same two buttons.
- Big screen (on by default): a key on the console (and a setting) makes the TV fill the window from "How do you want to play?" to the end of the game; the view zooms smoothly into the TV, and back out on End.

## Games (one game = one mechanic = one therapy goal)
1. GHOST HOP (must have). Every press makes a friendly ghost hop onto the next big pumpkin, which lights up. You cannot lose. Goal: cause and effect. Best signals: press, sound.
2. CANDLE KEEPER (must have). A ghost carries a candle through the wind. Holding the signal long enough (the hold threshold) carries it to the next lantern. Stopping early is a rest, not a failure. Goal: long holds (a long press or a long voice sound). Best signals: sound, press.
3. MUSIC BOX (must have). Every repetition winds a haunted music box and plays the next phrase of a lullaby. Goal: counting repetitions of an exercise. Best signals: motion, press. Melodies: traditional public-domain lullabies in our own arrangement, synthesized in Web Audio.
4. PUMPKIN CATCH (should have). Signal when the rolling pumpkin is over the trapdoor above the basket. The trapdoor is the window: wide, adjustable, no penalty; the pumpkin lights up over it and hops at a signal anywhere else. Goal: timing.
5. MAGIC POT. The ghost wishes for an ingredient (a big picture in a thought bubble); a light moves from cubby to cubby of the ingredient cupboard at the therapist's game speed, and a signal while the wanted one is lit drops it into the cauldron. A wrong one wiggles and stays, no penalty; help after misses until the light waits on the wanted one. Goal: choosing (by scanning: the single-switch skill behind communication aids). Best signals: press, sound, motion.
6. GHOST GLIDE. The ghost glides over the autumn landscape: it rises while the signal is on and drifts down softly when it is off. Lift it to touch the paper lanterns that float in at three heights (with the voice, each shows a letter to say). A missed lantern comes back and waits; landing is a rest. Goal: holding and timing. Best signals: press, sound.

GHOST HOP and CANDLE KEEPER share the same world and the same ghost.

## Therapist settings and session
- Settings, radically simple: the top shows only language (EN/PL), day or night, volume, high contrast and "Reset to default settings" (with a confirmation). Everything else is in a collapsed "Advanced settings (for therapists)" section: the voice (calibration, sensitivity), the signal timing filters, a test area, repetitions, letters, numbers or animals on the steps (letters by default; with animals every plate shows an animal picture and, with the voice, the card shows the animal to name), the timing window, game speed, the music box song, one-switch scanning and its speed, phone movement and its angle, the face gesture (mouth open or eyes wide) and its sensitivity, less movement on screen, big screen, the sticker album (how many stickers, "Clear the sticker album" with a confirmation), the link for the parent and the guide (`guide.html`, EN and PL).
- All settings travel in the URL. The therapist copies a link and sends it to the parent, or shows it as a QR code to scan. No accounts.
- Session summary after a game: number of repetitions, session time, longest hold.
- English by default, with a Polish toggle.

## Look and feel
Friendly Halloween: our own pixel-art ghost, pumpkins, candles and lanterns in a cosy autumn night (a smiling moon, round trees, a cottage with lit windows, a picket fence). Cute, never scary for small children. No graves, gravestones, skulls or cemeteries anywhere: this is for children.

## Wording
- Not a medical device. No medical claims anywhere (UI, README, docs, store text).
- Use the phrase: "supports exercises set by a therapist".

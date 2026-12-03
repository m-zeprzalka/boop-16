# Testing instructions for the judges

**App:** https://boop-16.vercel.app/
**Repo:** https://github.com/m-zeprzalka/boop-16

Open the link in Chrome on a laptop or a phone. Nothing to install, no account, no login. The console starts in English; the **EN/PL** key on the wall switches to Polish.

**One key is enough.** In a game, every game works with one key: Space or any other key, a tap on the screen, or a click. The adult chooses the game and the way to play with a click or a tap; in a game, the key is always the child's signal and never a menu action.

**Microphone and camera.** The voice needs permission for the microphone, and the face needs permission for the camera. The browser asks only when you choose **Voice** or **Face**, and they are on only during that game. Nothing is recorded or sent: the microphone gives only a sound level, and the face model runs on your device and gives back only how far the mouth or the eyes are open. The face model (about 15 MB) is downloaded only the first time you play with the face.

## What to see in 2 minutes

1. **Choose a game.** Click **Ghost Hop** on the TV (or a cartridge on the shelf; with the keyboard: Tab to it, then Enter). Watch the cartridge rise from the shelf, drop into the console, and the TV warm up. Any key skips the animation.
2. **How do you want to play?** Click **Tap**.
3. **Play with one key.** Press Space (or tap the screen). Every press makes the ghost hop onto the next pumpkin, and a big letter appears on a cloud. The instructions stay under the TV and never cover the game; the speaker key on them reads them aloud.
4. **End.** Press the orange **End** key on the console. The summary shows the repetitions, the session time and the longest hold, with **Play again** and **Back to the games**.
5. **The therapist panel.** Click the **gear** key on the console. The panel shows five simple settings with big − and + buttons and **Undo**. Open **Advanced settings (for therapists)**: the timing filters (wait before it counts, pause after a signal, hold length), repetitions, game speed, the face gesture, and at the end the **Link for the parent** with a **QR code**. All settings travel in that link: open it on another device and the same game settings are there.
6. **A sticker.** Play **Music Box** with **Tap**: it ends after 10 presses and gives a cute animal sticker. The **sticker book** key on the wall opens the album on the TV.

## If you have one more minute

- **Voice:** choose **Candle Keeper**, then **Voice**, and allow the microphone. Say a long "aaaa" in a normal voice, close to the device: the ring over the ghost's head fills and the next lantern lights. Quiet talk from across the room does not count. If your microphone is quiet, raise **Microphone sensitivity** in the Advanced settings.
- **Face:** choose any game, then **Face** (shown when the browser sees a camera), and allow the camera. The hint says "Get ready…" for a moment, then open your mouth and hold it a moment; close it to let go. A small mirrored camera picture with a meter stands next to the instructions.
- **Phone movement:** on a phone or a tablet, turn on **Phone movement as a way to play** in the Advanced settings, then choose **Move** and tilt the phone.
- **Signal test page:** https://boop-16.vercel.app/debug.html shows the live microphone level, the gate and every signal event.
- **Guide for therapists and parents** (EN and PL): https://boop-16.vercel.app/guide.html
- **The template:** a new folder in `apps/` with a `cartridge.json` appears on the shelf by itself. See "Add a new cartridge" in the README.
- The template: each game is its own app in its own folder in apps/ and runs on its own page, e.g. https://boop-16.vercel.app/apps/ghost-hop/ and https://boop-16.vercel.app/apps/music-box/

## Good to know

- The sun/moon key on the wall switches the day and night look. High contrast and less movement on screen are in the settings.
- You cannot lose, and nothing flashes. Stopping is always fine.
- After the first visit the app works offline, and it can be installed to the home screen.
- Not a medical device. It supports exercises set by a therapist.

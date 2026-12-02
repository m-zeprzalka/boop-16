**One boop. Every game.** BOOP-16 is a retro game console in the browser for children with disabilities. Every game is played with one signal.

**Try it:** https://boop-16.vercel.app/ · **Code:** https://github.com/m-zeprzalka/boop-16 · **Category:** Skeleton Crew

## Inspiration

Children with disabilities are often left out when games are made. Most games need two quick, able hands. Many children with disabilities in therapy can make one movement, one sound, or only move their mouth.

Many children with cerebral palsy have weak hands, so hand therapy is part of their life. Tapping the screen or pressing one key supports that therapy and eye–hand work in a fun, engaging way. Children who cannot use their hands well can play with sounds, and children who cannot make sounds easily can play by moving their mouth. Playing with sounds also supports learning to speak and is part of speech therapy. I wanted games these children can play like their friends do: real games, with a ghost, a story and a reward, but played with the one signal a child can give. In Poland I found very few games made for these children.

I also wanted the therapy to go home. A game can carry on the work done in the center: at home, parents can let their child play games that support the same exercises, with the same settings the therapist chose.

## What it does

BOOP-16 is a retro game console in the browser where every game is played with **one signal**. The therapist picks the signal that fits the child:

- **One tap or one key** (a tap on the screen, any key, or an assistive switch that acts as a key): for children with cerebral palsy and weak hands, a fun way to practise hand and eye–hand work.
- **A sound**: for children who cannot use their hands well. A normal voice close to the device is enough, and the therapist can make the microphone more sensitive for a very quiet child.
- **Opening the mouth** (or opening the eyes wide): for children who cannot make sounds easily. A small face model runs on the device; nothing is recorded or sent anywhere.

The way to play is chosen on the TV at the start of every game. The child picks a cartridge, it slides into the console, the TV turns on, and the game begins. There are six games, each for a different skill:

| Game | What the child does | Skill |
| --- | --- | --- |
| Candle Keeper | Holds the signal to light the next lantern | Long holds |
| Pumpkin Catch | Gives the signal when the pumpkin is over the trapdoor | Timing |
| Ghost Hop | Every signal makes the ghost hop to the next pumpkin | Cause and effect |
| Ghost Glide | Holds to rise, lets go to drift down; flies into the glow of the lanterns | Holding and timing |
| Magic Pot | A light moves over the ingredients; a signal picks the one the ghost wants | Choosing by watching and tapping at the right moment |
| Music Box | Every signal turns the key and plays the next part of a lullaby | A simple game for the youngest: cause and effect. Tap, and the music box plays |

Letters, numbers or animals appear on the signs, so the same games also give the child something to say in speech exercises. You cannot lose, and nothing flashes suddenly. Every finished game earns a cute animal sticker for the album on the wall (24 to collect).

**For the therapist:** a settings panel with big − and + buttons sets the timing for each child: a wait before a signal counts (for tremor or accidental touches), a pause after a signal (for double hits), the hold length, the number of repetitions, the game speed, high contrast and less movement on screen. Then the therapist sends **one link** (or shows a QR code) to the parent. At home the child keeps practising with the same settings. There are no accounts: the settings travel in the link.

**For the family:** it is an installable web app that works offline after the first visit. Nothing is recorded or sent; everything runs on the device. The interface is in English and Polish.

## How we built it

I built BOOP-16 as a **template**, for the Skeleton Crew category. The console is the template: the signal engine, the settings panel and the shared art live in `skeleton/`. Every game is a cartridge in its own folder in `apps/`. A new folder with a `cartridge.json` appears on the shelf by itself. The retro console and the friendly Halloween style are design choices that make the template easy to understand for children, parents and therapists.

The Skeleton Crew rules ask for two applications built from the template, each in its own folder. BOOP-16 has six. Every game lives in its own folder in `apps/` and also runs on its own page, for example [Ghost Hop](https://boop-16.vercel.app/apps/ghost-hop/) and [Music Box](https://boop-16.vercel.app/apps/music-box/).

The heart of it is one pure **signal engine**. Every source (a key, the voice, the face, the tilt of a phone) becomes the same on/off timeline, and the engine turns it into `press`, `release` and `hold`, after the therapist's timing filters. So every game works with every source, and a game never knows where the signal came from.

I built it with **Kiro**, in the Kiro CLI, spec-driven:

- **Steering** files hold the product, the tech stack, the repo structure and, above all, the one-signal rules, so every spec and every task saw them.
- **Specs**: Kiro wrote the requirements, the design and an ordered task list for the signal engine, the console, the therapist panel, the retro redesign and the first two games (Ghost Hop and Candle Keeper), then worked through the tasks.
- **Hooks** run the tests when an engine file is saved, block a task when the build is red, and run the invariant tests after every task.
- **Custom agents** review the games against the one-signal rules and check the repo before submission. A `new-cartridge` skill turns a game idea into a spec and a new cartridge.
- **Property-based tests** (fast-check) prove the spec properties. The invariant tests find every cartridge on disk and prove that it can be finished with one signal for any filter settings, that progress never goes down, and that the summary counts every accepted signal.

The stack is TypeScript (strict), Phaser 3 and Vite. All pixel art is drawn in code, including my own pixel font, and all sound is synthesized with the Web Audio API: no image, audio or font files from anywhere else. The face way to play uses MediaPipe Face Landmarker, which runs in the browser and is downloaded only when a child plays with the face.

## Challenges we ran into

- **One signal for everything.** Every screen, not only the games, had to work with one signal. Choosing a game, choosing the way to play and ending a game are clicks or taps; in a game, the Space key from an assistive switch is always the child's signal and never a menu action.
- **Simple enough.** After the first test with a therapist I removed things instead of adding them. Nothing moves, starts or listens until you click. The microphone is on only during a game played with the voice. I withdrew blowing as a signal, because a child blowing hard into the microphone can get dizzy.
- **A quiet voice in a busy room.** Children with small lungs speak quietly, but in a therapy room adults talk too, and the console plays music. At first even a therapist's quiet voice across the room moved the ghost. Now the voice must come from close to the device, and the therapist can make the microphone more sensitive for a very quiet child. The microphone runs with echo cancellation, and while the console plays its own sound the voice must be clearly louder than usual. This still needs more tests and fine-tuning.
- **The camera on real phones.** On one phone the camera turned off after a moment, because the graphics chip could not run the face model on camera frames. The model now moves to the processor and the phone remembers it. In the first game the camera also adjusted its light, which made the first move by itself; now a gesture counts only after the face has been calm for a moment, and the hint says "Get ready…".
- **The game first.** On every screen, from a phone to a computer, the game must be the biggest thing, and the instructions must never cover it.

## Accomplishments that we're proud of

- A console and six games that a child can play with one tap, one sound or one movement of the mouth.
- The project gives children with disabilities a real chance to play educational games made to fit them.
- Therapists and children have already tried it, and their feedback changed the design. The therapists were very happy with it as a way to support therapy and to keep working with children at home. They valued most that every game can be matched to what each child can do, and they want to keep developing it with me.
- More than 1,600 automated tests, including property-based tests and invariants that prove every cartridge can be finished with one signal.
- No accounts, no server, nothing recorded, and it works offline.
- Everything you see and hear is made in code: the pixel art, the font and the sounds.

## What we learned

- Planning first pays off. Kiro's specs and task lists kept the work in order and made progress visible, and the steering kept the one-signal rule in every task.
- With children with disabilities, less is more. The best changes came from watching a therapist and children use it, and most of them removed something.
- Accessibility is not one setting. It is the timing, the size, the sound, the light and the patience of every screen.

## What's next for BOOP-16: A retro console for children with disabilities

In nine days I built a console and six cartridges with Kiro. With longer tests with children and therapists, the same template can grow into a library of games for different needs. Next I want longer tests in the center and at home, a whole series of games for different needs, and more ways to give one signal, for example a hand raised in front of the camera.

**Disclosure.** BOOP-16 (working name "Skeleton Key") was built for Kiroween 2026, starting on 2026-11-25, with Kiro in collaboration with Claude Opus 5.5 (Anthropic). Kiro (CLI) did the larger part of the initial work and gave the project its spec-driven backbone: the specs, steering, hooks, custom agents, the `new-cartridge` skill and the MCP setup in `.kiro/`, and the first versions of the signal engine, the console, the therapist panel, the design system and the first games. Claude Opus 5.5 built on that work, following Kiro's specs and steering: from 2026-11-28, when my Kiro credits ran out, it did the refinements, fixes and later features. No AI runs inside the app except an on-device face model, used only when a child plays with the face.

**Not a medical device.** BOOP-16 supports exercises set by a therapist.

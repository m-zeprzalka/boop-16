---
title: "BOOP-16: one boop, every game, for children who are left out of games"
tags: kiro, kiroween, accessibility, gamedev
---

<!-- Draft for Michał. Read it, change anything into your own words, then publish it yourself. Suggested cover: a screenshot of the console with the TV and the shelf. -->

This post was written as part of the Kiroween 2026 hackathon.

## The children

Children with disabilities are mostly left out of games. Most games need two fast hands. Many children in therapy can make one movement, one sound, or only move their mouth.

Many children with cerebral palsy have weak hands, so hand therapy is part of their life. Tapping a screen or pressing one key is exactly the kind of movement they practise, and it is also good work for the eyes and the hands together. Some children cannot use their hands well, but they can make a sound. Some cannot make sounds easily, but they can open their mouth.

These children want to play like their friends do. But in Poland I found very few games made for them. So for Kiroween I set myself one goal: a real game console where every game is played with one signal, and where the therapist chooses which signal fits the child.

## The idea: one boop

BOOP-16 is a retro game console in the browser. A "boop" is a light tap: the one signal a child plays every game with.

You see a cozy room with a TV, a 16-bit console and a shelf of cartridges. You pick a game on the TV, the cartridge slides into the console, the TV warms up, and the console asks: "How do you want to play?"

- **Tap**: a tap on the screen, any key, or an assistive switch that acts as a key.
- **Voice**: any sound, close to the device. For a very quiet child, the therapist makes the microphone more sensitive.
- **Face**: open your mouth (or open your eyes wide). A small face model runs on the device. Nothing is recorded or sent.
- **Move**: a small tilt of a phone or a tablet.

There are six games, each for one skill. In Ghost Hop every signal makes a friendly ghost hop to the next pumpkin, and a big letter appears on a cloud. In Candle Keeper the child holds the signal to light a lantern. In Magic Pot a light moves over the ingredients, and one signal picks the one the ghost wants, which is the same skill a child needs for a communication aid. You cannot lose, nothing flashes, and every finished game earns a cute animal sticker.

The letters on the steps matter too. With the voice, the child can say the letter on the cloud, so the same game can support speech exercises set by a speech therapist.

## Therapy that goes home

The therapist has a settings panel with big − and + buttons. They can set a wait before a signal counts (for a tremor or an accidental touch), a pause after a signal (for double hits), how long a hold must be, how many repetitions a game has, and how fast it moves.

Then the therapist sends **one link** to the parent, or shows it as a QR code. There are no accounts: all the settings are inside the link. At home the child opens the same game with the same settings and keeps practising, like other kids play games.

BOOP-16 is not a medical device. It supports exercises set by a therapist.

## A template, not just a game

I entered the Skeleton Crew category, because the console is a template. The signal engine, the settings panel and the shared art live in `skeleton/`. Every game is a cartridge in its own folder in `apps/`. A new folder with a `cartridge.json` appears on the shelf by itself.

The core is one pure signal engine. A key, a voice, a face and a tilting phone all become the same on/off timeline, and the engine turns it into three events: `press`, `release` and `hold`. The therapist's timing filters are applied once, in the engine. So every game works with every way to play, and a game never knows where the signal came from.

The retro console and the friendly Halloween style are design choices. "One console, many cartridges" is a picture that children, parents and therapists understand at once.

## How Kiro helped

I used only the Kiro CLI. As a developer I like to work directly in the terminal: I keep full control, and I can fix small things by hand between Kiro's steps.

What helped me most was the order Kiro brought. For every part of the app it first wrote a plan: requirements, a design and a numbered list of tasks. For Ghost Hop, Kiro wrote `requirements.md`, then `design.md`, then `tasks.md`, and then worked through the tasks one by one. The plans were very precise, so every stage was done carefully and kept to the project's rules. I could always see what was done and how much was left, and it let me meet every goal of the MVP and have a working demo in a short time.

The rules lived in **steering** files. The most important one is the one-signal rule: every screen, every game and every setting must work with one on/off signal. Because the steering is always included, every spec and every task saw it.

**Hooks** kept the work honest. When I saved an engine file, the tests ran. Before a task started, the typecheck and the tests had to be green, or the task was blocked. After every task, the invariant tests ran again. These tests find every cartridge on disk and prove, with property-based testing, that it can be finished with one signal for any filter settings. Today there are more than 1,600 tests.

Two read-only **custom agents** review a game against the one-signal rules and check the repo before submission. A `new-cartridge` skill turns a game idea into a spec and a new cartridge folder. The Playwright **MCP** server opened the games at phone and desktop sizes for the design review.

To be open about it: my Kiro credits ran out on 2026-11-28, so from that day I continued with Claude, following the specs, the steering and the hooks that Kiro had set up. The details are in the README.

## What the children taught me

The most useful changes came from a therapist and from children trying it, and most of them removed something.

At first a highlight walked over the cartridges by itself. After a therapist tried it, I made it simpler: now nothing moves, starts or listens until someone clicks. I had added blowing into the microphone as a signal, but a child blowing hard can get dizzy, so blowing is gone. Children with small lungs speak quietly, so at first I made the voice level very low. Then a therapist's quiet voice across the room moved the ghost, so now the voice must come from close to the device, and the therapist can make the microphone more sensitive for a very quiet child. On one phone the camera switched off after a moment, because the graphics chip could not run the face model; now the model moves to the processor by itself. And on the first game the camera adjusts its light, which made the first move on its own; now the console waits for a calm face and says "Get ready…".

## What the therapists said

The therapists who tried it were very happy with it as a way to support therapy and to keep working with children at home. What they valued most is that every game can be matched to what each child can do. They want to keep developing it with me, and they reminded me that new games can always be added: the only limit is our imagination.

## What's next

I built a console and six cartridges in nine days with Kiro. With longer tests with children and therapists, the same template can grow into a library of games for different needs.

Every child should be able to play.

- Play it: https://boop-16.vercel.app/
- Code: https://github.com/m-zeprzalka/boop-16
- Video: https://youtu.be/yuscpShbJCQ

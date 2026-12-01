---
inclusion: always
---

# Repo structure

Required by the Skeleton Crew category: a template plus at least two apps in separate folders.

```
skeleton/                  the template: everything that is not a game
  pwa/                     build time only (Node, never shipped): the Vite plugin for install and offline,
                           PNG encoder, icons drawn from the HD ghost, manifest, service worker generator
  face/                    build time only (Node): the face model (face_landmarker.task, pinned by its SHA-256)
                           and the Vite plugin that serves it and the MediaPipe WebAssembly files from <base>face/
  src/engine/              signal engine (pure)
  src/adapters/            press, sound, motion and face adapters (thin wrappers); the face gate (pure)
  src/settings/            therapist settings and URL encoding
  src/session/             session summary; the sticker album (sticker-album.ts: earned stickers, pages)
  src/console/             console, shelf, insert animation, TV frame (Phaser scenes); console art in src/console/art/;
                           pure flow helpers: shell flow, menus (control-choice.ts), the instructions' policy (tutorial.ts);
                           where the instructions go: art/instruction-layout.ts; reading them aloud (read-aloud.ts);
                           the parent link's QR code (qr-code.ts, no dependency); the album on the TV: art/album-layout.ts
  src/art/                 shared game art (pure): game palette, HD ghost, autumn-night tiles, row layout,
                           Candle Keeper tiles and path, Music Box tiles, Pumpkin Catch tiles, Magic Pot tiles,
                           the 24 animal stickers (stickers.ts)
  src/sound/               game sound levels (pure): every game sound at its own share of the volume
  src/i18n/                EN and PL strings
  src/cartridge.ts         the cartridge contract every game implements
  src/offline.ts           registerServiceWorker(): every page's entry script calls it (production builds only)
  src/index.ts             the public API of the template
apps/ghost-hop/            game 1: cartridge.json, logic.ts, scene.ts, index.html, main.ts
apps/candle-keeper/        game 2: same files
apps/music-box/            game 3: same files, plus melodies.ts (the lullabies as note data)
apps/pumpkin-catch/        game 4: same files
apps/magic-pot/            game 5: same files
apps/ghost-glide/          game 6: same files, plus tiles.ts (its own art: the paper lantern and its glow)
index.html                 the console with the shelf of all cartridges
tests/unit, tests/property, tests/invariants
docs/kiro-log/             our daily evidence log
```

## Rules
- Apps import only from the skeleton's public API (`skeleton/src/index.ts`).
- Apps never import each other.
- Each app also runs on its own: its `index.html` opens the console with that cartridge already inserted.
- A new folder in `apps/` with a valid `cartridge.json` makes a new cartridge appear on the shelf, with no change to the console code.
- Each game folder holds: `cartridge.json`, `logic.ts` (pure), `scene.ts` (Phaser, render only), `index.html`, `main.ts`.
- Every page's entry script (`main.ts`, each `apps/<id>/main.ts`, `debug.ts`) calls `registerServiceWorker()` from the public API.
- Build-time code lives in `skeleton/pwa/`, `skeleton/font/`, `skeleton/face/` and `vite.*.ts`; browser code never imports it, and it never goes into `skeleton/src/index.ts`.
- Only `skeleton/src/console/face-landmarker.ts` imports `@mediapipe/tasks-vision`, and only boot imports it, lazily (`import()`); the camera and the model never load before the child chooses Face.
- `logic.ts`, everything in `skeleton/src/engine/`, `skeleton/src/art/` and `skeleton/src/console/art/`, and the settings, session and i18n modules must not import Phaser or the DOM.
- Game art shared by apps lives in `skeleton/src/art/`; apps reach it only through `skeleton/src/index.ts`. Console art stays in `skeleton/src/console/art/`.
- Phaser code lives only in `scene.ts` files and `skeleton/src/console/`.
- Console brand text "OLINEK-16BIT" lives in one constant (`brand.ts`).
- PUMPKIN CATCH follows the same layout as the fourth app: `apps/pumpkin-catch/`.
- Tests go in `tests/unit`, `tests/property` (fast-check) and `tests/invariants`. They never import Phaser.
- Daily evidence goes in `docs/kiro-log/`.

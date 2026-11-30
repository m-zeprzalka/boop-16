# Design Document: installable and offline

## Overview

A small custom Vite plugin, `pwaPlugin()` in `skeleton/pwa/vite-plugin.ts`, makes the static build an installable web app that works offline. It needs no new dependency. The build-time code lives in `skeleton/pwa/` (Node, type-checked through the `skeleton` include and never imported by browser code). The only runtime piece is `registerServiceWorker()` in `skeleton/src/offline.ts`, exported through the public API.

```
skeleton/pwa/png.ts             tiny PNG encoder (RGBA, filter 0, node:zlib deflate, CRC-32)
skeleton/pwa/icons.ts           Icon_Art: HD ghost + gold key on the night-blue wall colour; renderIcon(size, purpose)
skeleton/pwa/manifest.ts        webAppManifest(), installHeadTags(base); colours from the console palette
skeleton/pwa/service-worker.ts  precacheList(), buildVersion(), serviceWorkerSource()
skeleton/pwa/vite-plugin.ts     pwaPlugin(): head tags, dev middleware, build output
skeleton/src/offline.ts         registerServiceWorker() (production builds only)
```

## Plugin hooks

- `transformIndexHtml` (order `post`): adds the install head tags to every page. The HTML files themselves do not change, so a new `apps/<id>/index.html` gets them too.
- `configureServer`: serves `manifest.webmanifest` and `icons/*.png` from memory under the base path. There is no worker in dev.
- `generateBundle` (order `post`, after Vite has written the HTML into the bundle): emits the manifest and the four icons, then builds the Precache_List from every bundle file plus those assets, hashes them and the worker code into the Build_Version, and emits `sw.js`.

## Icons

`ICON_ART` is a 48x48 grid of game sprite characters: `indigoDeep` background, an `indigo` moon disc, a few stars, `HD_GHOST.idle[0]` and `ICON_KEY` (a 22x9 gold skeleton key with an `ink` outline). `iconScale(size, purpose)` takes the largest whole scale that keeps all non-background pixels inside the icon with one art px to spare. For the maskable icon, the scale must also keep the subject (the ghost and key bounding box) inside the safe circle (radius 40 % of the size). The results are 192 → x4, 512 → x11, maskable 512 → x9 and 180 → x4. `renderIcon` writes opaque RGBA by nearest neighbour, and `encodePng` turns it into a file.

## Service worker

`serviceWorkerSource({ cacheName, precache })` returns a plain classic script:

- `install`: `cache.addAll` of every path resolved against the scope with `cache: 'reload'`, then `skipWaiting()`. If the install fails, it deletes its cache.
- `activate`: deletes every `skeleton-key-*` cache except the current one and the newest older one, then `clients.claim()`. Keeping one older build matters because the console loads Phaser and each game's scene lazily. A page that is still open when a new deploy takes over asks for chunks of its own build, and those files are gone from the server.
- `fetch`: only GET, same origin, inside the scope. A navigation key drops the query and the hash, and maps `/` and `/name` to `index.html`. Lookup: the current cache, then the older build, then the network. On a network error, a navigation gets the cached console. Matching uses `ignoreVary: true`: the files are static, and a server that sends `Vary: Origin` (the Vite preview server does) would otherwise miss every `crossorigin` module script.

Versioning and update: `sw.js` contains the Build_Version. A deploy that changes any file therefore changes the worker bytes. The browser finds this on the next navigation (or on `registration.update()`), installs the new worker into a new cache and activates it at once. The open page keeps running its build with the older cache as a fallback, and the next load runs the new build.

## Registration

`registerServiceWorker()` returns at once unless `import.meta.env.PROD` is true and `navigator.serviceWorker` exists. It registers `${BASE_URL}sw.js` with `scope: BASE_URL` and `updateViaCache: 'none'` after the `load` event. A failure is ignored: the app still runs online. The console `main.ts`, every `apps/*/main.ts` and `debug.ts` call it.

## Correctness Properties

1. For every RGBA image, the PNG round trip gives back the same pixels with valid chunks (`tests/property/pwa-png.property.test.ts`, Property 1).

Unit tests: `tests/unit/pwa-png.test.ts` (signature, IHDR, CRC, IDAT), `tests/unit/pwa-icons.test.ts` (sizes, opacity, whole-number nearest-neighbour scaling, palette-only colours, the ghost pixel for pixel, the maskable safe zone), `tests/unit/pwa-manifest.test.ts` (fields, head tags), `tests/unit/pwa-service-worker.test.ts` (precache list, Build_Version, and the worker script run in a `node:vm` sandbox with a fake Cache Storage that honours `Vary`: install, activate, offline navigation with a query, fallback, out-of-scope requests, failed install). Invariant: `tests/invariants/offline-pages.test.ts` (every page's entry script registers the worker through the public API, and every page is precached).

## Verification (browser)

After `npm run build` and `vite preview`, a headless Chromium (playwright-core, outside the repo) confirmed the following:

- The Manifest parses with no errors, and Chrome reports no installability errors.
- The worker controls the page, with one versioned cache of 28 files.
- The icons decode at 192, 512, 512 and 180 px.
- With the preview server stopped and the context offline, the console reloads with its `?v=1` query, and GHOST HOP opens with a settings link and plays.
- CANDLE KEEPER and `debug.html` open offline.
- A second build served on the same origin takes over (new cache, `controllerchange`), and an offline reload serves it.

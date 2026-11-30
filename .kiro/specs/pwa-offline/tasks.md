# Implementation Plan: installable and offline

- [x] 1. `skeleton/pwa/png.ts`: RGBA PNG encoder with CRC-32 and `node:zlib` deflate
  - _Requirements: 2.6_
- [x] 2. `skeleton/pwa/icons.ts`: Icon_Art from `HD_GHOST.idle[0]` and a gold key, `iconScale` (whole-number scale, maskable safe zone), `renderIcon`; 192, 512, maskable 512 and apple-touch 180
  - _Requirements: 2.1-2.5_
- [x] 3. `skeleton/pwa/manifest.ts`: `webAppManifest()` with palette colours and relative `start_url`/`scope`/`id`; `installHeadTags(base)`
  - _Requirements: 1.1-1.5, 4.1_
- [x] 4. `skeleton/pwa/service-worker.ts`: `precacheList`, `buildVersion`, `serviceWorkerSource` (precache, cache-first, query-free page match, `ignoreVary`, older-cache cleanup keeping the build it replaces, `skipWaiting`, `clients.claim`)
  - _Requirements: 3.1-3.6_
- [x] 5. `skeleton/pwa/vite-plugin.ts`: head tags on every page, dev middleware for the manifest and icons, emit assets and `sw.js` in `generateBundle`; wired in `vite.config.ts`
  - _Requirements: 1.6, 3.1, 3.8, 4.2_
- [x] 6. `skeleton/src/offline.ts`: `registerServiceWorker()` (production only, after load, scope = base), exported through `skeleton/src/index.ts`, called from `main.ts`, every `apps/*/main.ts` and `debug.ts`
  - _Requirements: 3.7, 3.8_
- [x] 7. Tests: PNG unit and property tests, icons, manifest and head tags, precache list and version, the worker script in a `node:vm` sandbox, and the offline-pages invariant
  - _Requirements: 5.1-5.3_
- [x] 8. Checkpoint: `npm run typecheck`, `npm test`, `npm run build`. Browser check after `vite preview`: manifest without errors, worker in control, offline reloads of the console and a game page with a `?v=1` query, icons, update takeover

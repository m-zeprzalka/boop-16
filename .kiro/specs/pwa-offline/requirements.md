# Requirements Document: installable and offline

## Introduction

Therapists use Skeleton Key in rehabilitation centres where the Wi-Fi is often poor, and parents want the game on a phone's home screen. After one online visit the console and every game must open and play with no network, and the app must be installable from the browser. The settings link (`?v=1&...`) keeps working offline. Nothing new leaves the device: the worker only caches the app's own files.

## Glossary

- **Manifest**: `manifest.webmanifest` at the base root (`/kiroween-2026/` on GitHub Pages).
- **Service_Worker**: `sw.js` at the base root, written by the build; its scope is the base.
- **Precache_List**: every file the build writes except source maps, `sw.js` itself and dot files.
- **Build_Version**: a short hash of every precached file and of the worker's own code; the cache name is `skeleton-key-<Build_Version>`.
- **Page**: the console (`index.html`), `debug.html` and every `apps/<id>/index.html`, found by `vite.pages.ts`.
- **Icon_Art**: the app icon picture, composed in code from the HD ghost and a small gold key.

## Requirements

### Requirement 1: Manifest

#### Acceptance Criteria

1. THE build SHALL write the Manifest with `name` and `short_name` "Skeleton Key", the description "One signal opens every game. Therapy games for children, played with one on/off signal.", and `lang` "en".
2. THE Manifest's `start_url`, `scope` and `id` SHALL be relative to the Manifest (`./`), so they resolve to the base path on any host.
3. THE Manifest SHALL ask for `display` "fullscreen" with `display_override` ["fullscreen", "standalone"], and `orientation` "any".
4. THE Manifest's `background_color` and `theme_color` SHALL come from the console palette (`indigoDeep`, the page background).
5. THE Manifest SHALL list a 192 px and a 512 px icon with `purpose` "any" and a 512 px icon with `purpose` "maskable".
6. THE Manifest SHALL be served with the `application/manifest+json` type, in dev and in the build.

### Requirement 2: Icons drawn in code

#### Acceptance Criteria

1. THE icons SHALL be rendered from pixel arrays at build time (and on request in dev); no image file SHALL be committed.
2. THE Icon_Art SHALL show the HD ghost rest frame (`HD_GHOST.idle[0]`) and a gold key on the night-blue background, in game palette colours only.
3. EVERY icon SHALL be scaled by a whole number with nearest-neighbour steps, be opaque, and crop nothing but empty background.
4. THE maskable icon SHALL keep the ghost and the key inside the safe zone (the centred circle of 80 % diameter).
5. THE build SHALL also write a 180 px `apple-touch-icon`.
6. THE PNG files SHALL be written by a small encoder using `node:zlib`, with no new dependency.

### Requirement 3: Service worker

#### Acceptance Criteria

1. THE build SHALL write the Service_Worker with the Precache_List and a cache named from the Build_Version.
2. WHEN the Service_Worker installs, IT SHALL precache every file of the Precache_List, bypassing the HTTP cache, and SHALL then skip waiting.
3. WHEN the Service_Worker activates, IT SHALL delete the caches of older builds, keep the one build it replaces (so a page still open on it can load its lazy game chunks), leave caches of other apps alone, and claim the open pages.
4. WHILE serving a GET request of its own origin inside its scope, THE Service_Worker SHALL answer from the current cache first, then from the kept older build, then from the network.
5. WHEN the request is a page navigation, THE Service_Worker SHALL match the cached page with the query string ignored and a folder mapped to its `index.html`; WHEN the network fails for an unknown page, IT SHALL answer with the console page.
6. WHEN an install fails, THE Service_Worker SHALL leave no cache of its version behind, and the worker in charge SHALL stay.
7. EVERY Page SHALL register the Service_Worker from its entry script, through the public API, only in production builds (`import.meta.env.PROD`), after the page has loaded, with the scope set to the base.
8. THE dev server and the tests SHALL run no Service_Worker.

### Requirement 4: Head tags

#### Acceptance Criteria

1. EVERY Page SHALL carry, in its head, the Manifest link, `theme-color`, the `apple-touch-icon` link, an `icon` link, `mobile-web-app-capable`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style` and `apple-mobile-web-app-title`.
2. THE tags SHALL be added by the build plugin to every Page found by `vite.pages.ts`, so a new cartridge page gets them with no HTML change.

### Requirement 5: Correctness

1. FOR ALL RGBA images, the encoded PNG SHALL have a valid signature, IHDR and chunk CRCs, and inflating its IDAT SHALL give back the same pixels.
2. THE Precache_List SHALL contain every Page and no source map and not `sw.js`.
3. A change to any precached file SHALL change the Build_Version and so the worker script.

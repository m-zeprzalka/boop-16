/**
 * The offline service worker: which built files it precaches, the cache
 * version, and the worker script itself (plain JavaScript, written to `sw.js`
 * at the base root by the build). Build time only (Node).
 *
 * The worker precaches every built file, answers from the cache first and
 * falls back to the network. A page request matches its cached page with the
 * query string ignored, because the therapist's settings travel in the query.
 */
import { createHash } from 'node:crypto';

/** The worker file name, at the base root (so its scope can be the base). */
export const SERVICE_WORKER_FILE = 'sw.js';

/** Every cache this app owns starts with this; other names on the same origin are left alone. */
export const CACHE_PREFIX = 'skeleton-key-';

/** A build output path with forward slashes and no leading `./` or `/`. */
function normalizePath(fileName: string): string {
  return fileName.replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '');
}

/** False for build output that is never precached: source maps, the worker itself and dot files (Vite metadata). */
export function isPrecached(fileName: string): boolean {
  const path = normalizePath(fileName);
  if (path === '' || path === SERVICE_WORKER_FILE || path.endsWith('.map')) return false;
  return !path.split('/').some((segment) => segment.startsWith('.'));
}

/** The files the worker precaches, relative to the base root: sorted, unique, filtered by `isPrecached`. */
export function precacheList(fileNames: Iterable<string>): string[] {
  return [...new Set([...fileNames].map(normalizePath))].filter(isPrecached).sort();
}

/** One built file and its content. */
export interface BuiltFile {
  readonly fileName: string;
  readonly source: string | Uint8Array;
}

/**
 * A short hash of the build: every precached file's name and content, in name
 * order. Any change to any file gives a new version, so a new cache and a new
 * worker script, which is what makes the browser install the update.
 */
export function buildVersion(files: readonly BuiltFile[]): string {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => (a.fileName < b.fileName ? -1 : a.fileName > b.fileName ? 1 : 0))) {
    hash.update(normalizePath(file.fileName));
    hash.update('\0');
    hash.update(file.source);
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 12);
}

/** The cache name of one build version. */
export function cacheName(version: string): string {
  return `${CACHE_PREFIX}${version}`;
}

export interface ServiceWorkerOptions {
  readonly cacheName: string;
  /** Paths relative to the base root, from `precacheList`. */
  readonly precache: readonly string[];
}

/**
 * The worker script.
 *
 * - install: precache every file (bypassing the HTTP cache), then `skipWaiting`
 *   so a new deploy takes over at once. A failed install deletes its cache.
 * - activate: delete the caches of older builds, then `clients.claim`. The one
 *   build just replaced is kept until the next update, so a page that is still
 *   open on it (a session in progress) can load its lazy game chunks.
 * - fetch (GET, same origin, inside the scope): the current cache first, then
 *   the kept older build, then the network; `Vary` is ignored. A page request
 *   drops its query and maps a folder to its `index.html`. Offline, an unknown
 *   page gets the console.
 */
export function serviceWorkerSource(options: ServiceWorkerOptions): string {
  return `/* Skeleton Key offline cache. Written by the build (skeleton/pwa/service-worker.ts); do not edit. */
'use strict';

const CACHE = ${JSON.stringify(options.cacheName)};
const CACHE_PREFIX = ${JSON.stringify(CACHE_PREFIX)};
const PRECACHE = ${JSON.stringify(options.precache, null, 2)};
const SCOPE = new URL('./', self.location.href);
const CONSOLE_PAGE = new URL('index.html', SCOPE).href;

/** A page URL without its query (the settings live there), with index.html for a folder. */
function pageKey(href) {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  if (url.pathname.endsWith('/')) url.pathname += 'index.html';
  else if (!/\\.[^/]+$/.test(url.pathname)) url.pathname += '/index.html';
  return url.href;
}

/**
 * The cached response for a key: this build first, then the older build kept
 * for open pages. Vary is ignored: the files are static, and a server that
 * sends \`Vary: Origin\` would otherwise miss every crossorigin module script.
 */
async function fromCache(key) {
  const older = (await caches.keys()).filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE);
  for (const name of [CACHE, ...older.reverse()]) {
    const hit = await (await caches.open(name)).match(key, { ignoreVary: true });
    if (hit) return hit;
  }
  return undefined;
}

async function respond(request) {
  const navigate = request.mode === 'navigate';
  const hit = await fromCache(navigate ? pageKey(request.url) : request);
  if (hit) return hit;
  try {
    return await fetch(request);
  } catch (error) {
    const page = navigate ? await (await caches.open(CACHE)).match(CONSOLE_PAGE, { ignoreVary: true }) : undefined;
    if (page) return page;
    throw error;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(PRECACHE.map((path) => new Request(new URL(path, SCOPE).href, { cache: 'reload' }))),
      )
      .then(
        () => self.skipWaiting(),
        // A failed install leaves no half-filled cache behind; the worker in charge stays.
        (error) => caches.delete(CACHE).then(() => Promise.reject(error)),
      ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => {
        const older = names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE);
        const previous = older[older.length - 1];
        return Promise.all(older.filter((name) => name !== previous).map((name) => caches.delete(name)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  event.respondWith(respond(request));
});
`;
}

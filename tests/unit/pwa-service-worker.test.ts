import { describe, expect, it, vi } from 'vitest';
import { relative, resolve } from 'node:path';
import vm from 'node:vm';
import {
  CACHE_PREFIX,
  RUNTIME_CACHE_PREFIX,
  SERVICE_WORKER_FILE,
  buildVersion,
  cacheName,
  isPrecached,
  isRuntimeCached,
  precacheList,
  runtimeCacheName,
  runtimeList,
  serviceWorkerSource,
} from '../../skeleton/pwa/service-worker';
import { pwaAssets, serviceWorkerFor } from '../../skeleton/pwa/vite-plugin';
import { findPages } from '../../vite.pages';

// Feature: pwa-offline, Requirement 3: the precache list, the cache version and the worker itself.

const ROOT = resolve('.');
/** Every page as the build writes it: index.html, debug.html, apps/<id>/index.html. */
const PAGES = Object.values(findPages(ROOT)).map((page) => relative(ROOT, page).split('\\').join('/'));

describe('precache list', () => {
  const built = [
    ...PAGES,
    'assets/main-abc123.js',
    'assets/main-abc123.js.map',
    'assets/phaser-def456.js',
    'assets/style-0a1b2c.css',
    'assets/style-0a1b2c.css.map',
    SERVICE_WORKER_FILE,
    '.vite/manifest.json',
    ...pwaAssets().map((a) => a.fileName),
  ];
  const list = precacheList(built);

  it('has every HTML page: the console, debug.html and every app page', () => {
    expect(PAGES).toContain('index.html');
    expect(PAGES).toContain('debug.html');
    expect(PAGES.filter((p) => p.startsWith('apps/')).length).toBeGreaterThanOrEqual(4);
    for (const page of PAGES) expect(list, page).toContain(page);
  });

  it('has the JS, CSS, manifest and icons', () => {
    for (const file of ['assets/main-abc123.js', 'assets/phaser-def456.js', 'assets/style-0a1b2c.css']) {
      expect(list).toContain(file);
    }
    for (const asset of pwaAssets()) expect(list).toContain(asset.fileName);
  });

  it('has no source maps, not sw.js itself and no dot files', () => {
    for (const file of list) {
      expect(file).not.toMatch(/\.map$/);
      expect(file).not.toBe(SERVICE_WORKER_FILE);
      expect(file).not.toMatch(/(^|\/)\./);
    }
    expect(isPrecached('sw.js')).toBe(false);
    expect(isPrecached('./sw.js')).toBe(false);
    expect(isPrecached('assets/a.js.map')).toBe(false);
    expect(isPrecached('apps/sw.js')).toBe(true);
  });

  it('is sorted, unique and relative to the base root', () => {
    const again = precacheList([...built].reverse().concat(['./index.html', '/debug.html']));
    expect(again).toEqual(list);
    expect([...list].sort()).toEqual(list);
    expect(new Set(list).size).toBe(list.length);
    for (const file of list) expect(file).not.toMatch(/^[./]/);
  });
});

describe('files cached on first use (the face model)', () => {
  const built = ['index.html', 'assets/main-abc.js', 'face/vision_wasm_internal.wasm', 'face/face_landmarker.task', 'face/face-landmarker-1a2b.js', './face/vision_wasm_internal.js', 'face/x.js.map'];

  it('are never precached, so a child who never plays with the face never downloads them', () => {
    const list = precacheList(built);
    expect(list).toEqual(['assets/main-abc.js', 'index.html']);
    for (const file of list) expect(file.startsWith('face/')).toBe(false);
    expect(isPrecached('face/face_landmarker.task')).toBe(false);
    expect(isPrecached('apps/face/index.html')).toBe(true);
  });

  it('are listed for the runtime cache instead (no source maps)', () => {
    expect(runtimeList(built)).toEqual(['face/face-landmarker-1a2b.js', 'face/face_landmarker.task', 'face/vision_wasm_internal.js', 'face/vision_wasm_internal.wasm']);
    expect(isRuntimeCached('face/x.js.map')).toBe(false);
    expect(isRuntimeCached('assets/face.js')).toBe(false);
  });

  it('get a runtime cache versioned by their own content, apart from the build caches', () => {
    const sw = (wasm: string, page: string): string =>
      serviceWorkerFor([
        { fileName: 'index.html', source: page },
        { fileName: 'face/vision_wasm_internal.wasm', source: wasm },
      ]);
    const runtimeName = (src: string): string => /const RUNTIME_CACHE = "([^"]+)"/.exec(src)?.[1] ?? '';
    expect(runtimeName(sw('a', 'one'))).toMatch(new RegExp(`^${RUNTIME_CACHE_PREFIX}[0-9a-f]{12}$`));
    // A new page alone keeps the face cache; a new face file gives a new one.
    expect(runtimeName(sw('a', 'two'))).toBe(runtimeName(sw('a', 'one')));
    expect(runtimeName(sw('b', 'one'))).not.toBe(runtimeName(sw('a', 'one')));
    expect(sw('a', 'one')).toContain('"face/vision_wasm_internal.wasm"');
    expect(runtimeCacheName('x')).toBe(`${RUNTIME_CACHE_PREFIX}x`);
  });
});

describe('cache version', () => {
  const files = [
    { fileName: 'index.html', source: '<html>' },
    { fileName: 'assets/a.js', source: new Uint8Array([1, 2, 3]) },
  ];

  it('is a short hex hash that ignores file order', () => {
    const version = buildVersion(files);
    expect(version).toMatch(/^[0-9a-f]{12}$/);
    expect(buildVersion([...files].reverse())).toBe(version);
    expect(cacheName(version)).toBe(`${CACHE_PREFIX}${version}`);
  });

  it('changes when any file content or name changes', () => {
    const version = buildVersion(files);
    expect(buildVersion([files[0]!, { fileName: 'assets/a.js', source: new Uint8Array([1, 2, 4]) }])).not.toBe(version);
    expect(buildVersion([files[0]!, { fileName: 'assets/b.js', source: new Uint8Array([1, 2, 3]) }])).not.toBe(version);
    expect(buildVersion([...files, { fileName: 'debug.html', source: '' }])).not.toBe(version);
  });

  it('gives a worker script that changes with the build, so the browser installs the update', () => {
    const a = serviceWorkerFor([{ fileName: 'index.html', source: 'one' }]);
    const b = serviceWorkerFor([{ fileName: 'index.html', source: 'two' }]);
    expect(a).not.toBe(b);
    expect(serviceWorkerFor([{ fileName: 'index.html', source: 'one' }])).toBe(a);
  });
});

// ---------------------------------------------------------------------------
// The worker script run in a sandbox with a fake Cache Storage and network.
// ---------------------------------------------------------------------------

const ORIGIN = 'https://example.test';
const SCOPE = `${ORIGIN}/kiroween-2026/`;

interface FakeRequest {
  readonly url: string;
  readonly method?: string;
  readonly mode?: string;
  readonly cache?: string;
}
type Key = string | FakeRequest;
const urlOf = (key: Key): string => (typeof key === 'string' ? key : key.url);

/**
 * A cache that, like a real one, misses a response with a `Vary` header unless
 * `ignoreVary` is set (a crossorigin module request carries an Origin header
 * the precache request did not have).
 */
class FakeCache {
  readonly entries = new Map<string, Response>();
  constructor(private readonly network: (request: Key) => Promise<Response>) {}
  async match(key: Key, options: { ignoreVary?: boolean } = {}): Promise<Response | undefined> {
    const hit = this.entries.get(urlOf(key));
    if (hit?.headers.has('vary') && options.ignoreVary !== true) return undefined;
    return hit?.clone();
  }
  async addAll(requests: readonly FakeRequest[]): Promise<void> {
    const responses = await Promise.all(requests.map((r) => this.network(r)));
    requests.forEach((r, i) => this.entries.set(r.url, responses[i] as Response));
  }
  async put(key: Key, response: Response): Promise<void> {
    this.entries.set(urlOf(key), response);
  }
}

class FakeCacheStorage {
  readonly caches = new Map<string, FakeCache>();
  constructor(private readonly network: (request: Key) => Promise<Response>) {}
  async open(name: string): Promise<FakeCache> {
    let cache = this.caches.get(name);
    if (cache === undefined) {
      cache = new FakeCache(this.network);
      this.caches.set(name, cache);
    }
    return cache;
  }
  async keys(): Promise<string[]> {
    return [...this.caches.keys()];
  }
  async delete(name: string): Promise<boolean> {
    return this.caches.delete(name);
  }
}

type Listener = (event: Record<string, unknown>) => void;

const PRECACHE = ['apps/ghost-hop/index.html', 'assets/main-abc.js', 'assets/phaser-def.js', 'index.html', 'manifest.webmanifest'];
const CACHE = cacheName('0123456789ab');
const RUNTIME = ['face/face_landmarker.task', 'face/vision_wasm_internal.wasm'];
const RUNTIME_CACHE = runtimeCacheName('fedcba987654');

/** Load the worker script with a fresh fake network and Cache Storage; `prepare` may fill the storage first. */
async function startWorker(prepare?: (storage: FakeCacheStorage) => Promise<void>) {
  const net = { online: true, requests: [] as FakeRequest[] };
  const network = async (request: Key): Promise<Response> => {
    net.requests.push(typeof request === 'string' ? { url: request } : request);
    if (!net.online) throw new TypeError('Failed to fetch (offline)');
    // Like `vite preview`, which adds CORS headers to every response.
    return new Response(`network ${urlOf(request)}`, { headers: { Vary: 'Origin' } });
  };
  const cacheStorage = new FakeCacheStorage(network);
  await prepare?.(cacheStorage);
  const listeners = new Map<string, Listener>();
  const self = {
    location: new URL(`${SCOPE}${SERVICE_WORKER_FILE}`),
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined) },
  };
  vm.runInNewContext(serviceWorkerSource({ cacheName: CACHE, precache: PRECACHE, runtime: RUNTIME, runtimeCacheName: RUNTIME_CACHE }), {
    self,
    caches: cacheStorage,
    fetch: network,
    URL,
    Request,
    Response,
  });

  const lifecycle = async (type: 'install' | 'activate'): Promise<void> => {
    let done: unknown;
    listeners.get(type)?.({ waitUntil: (p: unknown) => (done = p) });
    await done;
  };
  const request = async (url: string, init: { mode?: string; method?: string } = {}) => {
    let responded: Promise<Response> | undefined;
    listeners.get('fetch')?.({
      request: { url, mode: init.mode ?? 'cors', method: init.method ?? 'GET' },
      respondWith: (p: Promise<Response>) => (responded = p),
    });
    return responded;
  };
  const text = async (url: string, mode?: string): Promise<string> => {
    const response = await request(url, { mode });
    if (response === undefined) throw new Error(`not handled: ${url}`);
    return (await response).text();
  };
  return { self, net, cacheStorage, lifecycle, request, text };
}

describe('service worker script', () => {
  it('compiles as a classic worker script', () => {
    expect(() => new vm.Script(serviceWorkerSource({ cacheName: CACHE, precache: PRECACHE }))).not.toThrow();
  });

  it('install precaches every file under the scope, bypassing the HTTP cache, then skips waiting', async () => {
    const worker = await startWorker();
    await worker.lifecycle('install');
    const cache = worker.cacheStorage.caches.get(CACHE);
    expect([...(cache?.entries.keys() ?? [])].sort()).toEqual(PRECACHE.map((p) => `${SCOPE}${p}`).sort());
    for (const r of worker.net.requests) expect(r.cache).toBe('reload');
    expect(worker.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('serves the console offline for a settings link, ignoring the query string', async () => {
    const worker = await startWorker();
    await worker.lifecycle('install');
    worker.net.online = false;
    const before = worker.net.requests.length;
    expect(await worker.text(`${SCOPE}?v=1&src=press&target=12&lang=pl`, 'navigate')).toBe(`network ${SCOPE}index.html`);
    expect(await worker.text(`${SCOPE}index.html?v=1`, 'navigate')).toBe(`network ${SCOPE}index.html`);
    expect(worker.net.requests.length).toBe(before);
  });

  it('serves a game page offline with its query, with or without the trailing slash', async () => {
    const worker = await startWorker();
    await worker.lifecycle('install');
    worker.net.online = false;
    const page = `network ${SCOPE}apps/ghost-hop/index.html`;
    expect(await worker.text(`${SCOPE}apps/ghost-hop/?v=1&src=sound&hold=800`, 'navigate')).toBe(page);
    expect(await worker.text(`${SCOPE}apps/ghost-hop?v=1`, 'navigate')).toBe(page);
  });

  it('answers precached files from the cache, others from the network', async () => {
    const worker = await startWorker();
    await worker.lifecycle('install');
    const before = worker.net.requests.length;
    expect(await worker.text(`${SCOPE}assets/phaser-def.js`)).toBe(`network ${SCOPE}assets/phaser-def.js`);
    expect(worker.net.requests.length).toBe(before);
    expect(await worker.text(`${SCOPE}assets/extra.js`)).toBe(`network ${SCOPE}assets/extra.js`);
    expect(worker.net.requests.length).toBe(before + 1);
    worker.net.online = false;
    await expect(worker.request(`${SCOPE}assets/extra.js`)).rejects.toThrow(TypeError);
  });

  it('falls back to the console for an unknown page offline', async () => {
    const worker = await startWorker();
    await worker.lifecycle('install');
    worker.net.online = false;
    expect(await worker.text(`${SCOPE}apps/not-a-game/`, 'navigate')).toBe(`network ${SCOPE}index.html`);
  });

  it('leaves other origins, other paths on the same origin and non-GET requests alone', async () => {
    const worker = await startWorker();
    await worker.lifecycle('install');
    expect(await worker.request('https://other.test/kiroween-2026/index.html')).toBeUndefined();
    expect(await worker.request(`${ORIGIN}/another-project/index.html`, { mode: 'navigate' })).toBeUndefined();
    expect(await worker.request(`${SCOPE}index.html`, { method: 'POST' })).toBeUndefined();
  });

  it('activate deletes older builds but the one just replaced, keeps other apps, then claims the pages', async () => {
    const worker = await startWorker(async (storage) => {
      await storage.open(`${CACHE_PREFIX}old-1`);
      const previous = await storage.open(`${CACHE_PREFIX}old-2`);
      previous.entries.set(`${SCOPE}assets/scene-old.js`, new Response('old scene'));
      await storage.open('another-app-cache');
    });
    await worker.lifecycle('install');
    await worker.lifecycle('activate');
    expect(await worker.cacheStorage.keys()).toEqual([`${CACHE_PREFIX}old-2`, 'another-app-cache', CACHE]);
    expect(worker.self.clients.claim).toHaveBeenCalledTimes(1);
    // A page still open on the replaced build can load its lazy chunks offline.
    worker.net.online = false;
    expect(await worker.text(`${SCOPE}assets/scene-old.js`)).toBe('old scene');
  });

  it('never precaches the face files; keeps each one on first use and serves it offline from then on', async () => {
    const worker = await startWorker();
    await worker.lifecycle('install');
    const precached = [...(worker.cacheStorage.caches.get(CACHE)?.entries.keys() ?? [])];
    expect(precached.some((url) => url.includes('/face/'))).toBe(false);
    const model = `${SCOPE}face/face_landmarker.task`;
    expect(await worker.text(model)).toBe(`network ${model}`);
    expect([...(worker.cacheStorage.caches.get(RUNTIME_CACHE)?.entries.keys() ?? [])]).toEqual([model]);
    worker.net.online = false;
    const before = worker.net.requests.length;
    expect(await worker.text(`${model}?x=1`)).toBe(`network ${model}`);
    expect(worker.net.requests.length).toBe(before);
    // A face file never fetched is not there offline.
    await expect(worker.request(`${SCOPE}face/vision_wasm_internal.wasm`)).rejects.toThrow(TypeError);
  });

  it('activate keeps the current face cache, drops older ones, and never counts it as an old build', async () => {
    const worker = await startWorker(async (storage) => {
      await storage.open(`${RUNTIME_CACHE_PREFIX}old`);
      await storage.open(RUNTIME_CACHE);
      await storage.open(`${CACHE_PREFIX}old-1`);
    });
    await worker.lifecycle('install');
    await worker.lifecycle('activate');
    const keys = await worker.cacheStorage.keys();
    expect(keys).toContain(RUNTIME_CACHE);
    expect(keys).not.toContain(`${RUNTIME_CACHE_PREFIX}old`);
    // The one build just replaced is kept (the runtime cache is not mistaken for it).
    expect(keys).toContain(`${CACHE_PREFIX}old-1`);
  });

  it('a failed install leaves no cache behind and does not skip waiting', async () => {
    const worker = await startWorker();
    worker.net.online = false;
    await expect(worker.lifecycle('install')).rejects.toThrow(TypeError);
    expect(await worker.cacheStorage.keys()).not.toContain(CACHE);
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
  });
});

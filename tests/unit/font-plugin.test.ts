import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, type Plugin, type Rolldown } from 'vite';
import { fontFiles } from '../../skeleton/font/font-files';
import { fontPlugin, fontPreloadTags } from '../../skeleton/font/vite-plugin';
import { SERVICE_WORKER_FILE } from '../../skeleton/pwa/service-worker';
import { pwaPlugin } from '../../skeleton/pwa/vite-plugin';
import { FONT_FILES } from '../../skeleton/src/console/font-face';

// Feature: Olinek Pixel in the DOM: the font files in dev, in the build, in every page head and in the offline precache.

type Middleware = (req: { url?: string }, res: FakeResponse, next: () => void) => void;
interface FakeResponse {
  headers: Record<string, string>;
  body?: Uint8Array;
  setHeader(name: string, value: string): void;
  end(body: Uint8Array): void;
}

function fakeResponse(): FakeResponse {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(body) {
      this.body = body;
    },
  };
}

/** The plugin's dev middleware, with `base` resolved. */
function devMiddleware(plugin: Plugin, base: string): Middleware {
  (plugin.configResolved as (config: { base: string }) => void)({ base });
  let middleware: Middleware | undefined;
  (plugin.configureServer as (server: unknown) => void)({ middlewares: { use: (fn: Middleware) => (middleware = fn) } });
  if (middleware === undefined) throw new Error('no middleware');
  return middleware;
}

describe('fontPlugin in dev', () => {
  it('serves both font files from memory under the base, with or without a query', () => {
    const middleware = devMiddleware(fontPlugin(), '/kiroween-2026/');
    for (const file of fontFiles()) {
      const res = fakeResponse();
      const next = vi.fn();
      middleware({ url: `/kiroween-2026/${file.fileName}?v=1` }, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.headers['Content-Type']).toBe('font/ttf');
      expect(res.body).toBe(file.source);
    }
  });

  it('passes every other request on', () => {
    const middleware = devMiddleware(fontPlugin(), '/');
    for (const url of ['/', '/index.html', '/fonts/other.ttf', '/kiroween-2026/fonts/olinek-pixel-regular.ttf']) {
      const next = vi.fn();
      middleware({ url }, fakeResponse(), next);
      expect(next, url).toHaveBeenCalledTimes(1);
    }
  });
});

describe('fontPreloadTags', () => {
  it('preloads both cuts as crossorigin font/ttf from the head', () => {
    expect(fontPreloadTags('/kiroween-2026/')).toEqual([
      {
        tag: 'link',
        attrs: { rel: 'preload', as: 'font', type: 'font/ttf', crossorigin: true, href: `/kiroween-2026/${FONT_FILES.regular}` },
        injectTo: 'head',
      },
      {
        tag: 'link',
        attrs: { rel: 'preload', as: 'font', type: 'font/ttf', crossorigin: true, href: `/kiroween-2026/${FONT_FILES.bold}` },
        injectTo: 'head',
      },
    ]);
  });
});

describe('a real build with the font and PWA plugins', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sk-font-build-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('emits the fonts at their exact paths, preloads them on every page and precaches them in sw.js', async () => {
    writeFileSync(join(dir, 'index.html'), '<!doctype html><html><head><title>t</title></head><body><script type="module" src="./main.js"></script></body></html>');
    writeFileSync(join(dir, 'main.js'), 'document.title = "ok";\n');
    const result = await build({
      configFile: false,
      root: dir,
      base: '/kiroween-2026/',
      logLevel: 'silent',
      plugins: [fontPlugin(), pwaPlugin()],
      build: { write: false },
    });
    const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) => (r as Rolldown.RolldownOutput).output);
    const byName = new Map(outputs.map((o) => [o.fileName, o] as const));

    for (const file of fontFiles()) {
      const asset = byName.get(file.fileName);
      expect(asset?.type, file.fileName).toBe('asset');
      expect(asset?.type === 'asset' ? new Uint8Array(asset.source as Uint8Array) : undefined).toEqual(file.source);
    }
    // Emitted once each, not twice.
    expect(outputs.filter((o) => o.fileName.startsWith('fonts/')).map((o) => o.fileName).sort()).toEqual(
      fontFiles().map((f) => f.fileName).sort(),
    );

    const html = byName.get('index.html');
    const htmlSource = html?.type === 'asset' ? String(html.source) : '';
    for (const file of fontFiles()) {
      expect(htmlSource).toContain(`<link rel="preload" as="font" type="font/ttf" crossorigin href="/kiroween-2026/${file.fileName}">`);
    }

    const sw = byName.get(SERVICE_WORKER_FILE);
    const swSource = sw?.type === 'asset' ? String(sw.source) : '';
    const precache = JSON.parse(/const PRECACHE = (\[[\s\S]*?\]);/.exec(swSource)?.[1] ?? '[]') as string[];
    expect(precache).toContain('fonts/olinek-pixel-regular.ttf');
    expect(precache).toContain('fonts/olinek-pixel-bold.ttf');
    expect(precache).toContain('index.html');
  });
});

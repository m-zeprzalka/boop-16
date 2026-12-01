/**
 * The Vite plugin that makes Skeleton Key an installable, offline web app.
 *
 * - Every HTML page (the console, debug.html and every apps/<id>/index.html,
 *   found by vite.pages.ts) gets the install head tags.
 * - Dev: the manifest and the icons are served from memory; there is no
 *   service worker in dev (pages register it only in production builds).
 * - Build: the manifest and the icon PNGs are rendered from code and emitted
 *   at the base root, then `sw.js` is written with the list of every built
 *   file and a cache name versioned from a hash of the build.
 */
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { ALL_ICONS, renderIcon } from './icons';
import { MANIFEST_FILE, installHeadTags, webAppManifest } from './manifest';
import { encodePng } from './png';
import {
  SERVICE_WORKER_FILE,
  buildVersion,
  cacheName,
  precacheList,
  runtimeCacheName,
  runtimeList,
  serviceWorkerSource,
  type BuiltFile,
} from './service-worker';

/** A file the plugin writes next to the pages, at the base root. */
export interface PwaAsset extends BuiltFile {
  readonly contentType: string;
}

/** The manifest and the icon PNGs, rendered from code. */
export function pwaAssets(): PwaAsset[] {
  return [
    {
      fileName: MANIFEST_FILE,
      source: `${JSON.stringify(webAppManifest(), null, 2)}\n`,
      contentType: 'application/manifest+json',
    },
    ...ALL_ICONS.map((icon) => ({
      fileName: icon.fileName,
      source: encodePng(renderIcon(icon.size, icon.purpose)),
      contentType: 'image/png',
    })),
  ];
}

/** The install head tags as Vite tag descriptors. */
export function installTagDescriptors(base: string): HtmlTagDescriptor[] {
  return installHeadTags(base).map(({ tag, attrs }) => ({ tag, attrs: { ...attrs }, injectTo: 'head' }));
}

/**
 * The service worker for a finished bundle: precache every output file plus
 * the PWA assets, and version the cache with a hash of all of them and of the
 * worker's own code (so a change to the worker alone also gets a fresh cache).
 * The files only some children need (`face/`) are not precached: the worker
 * keeps them on first use, in a runtime cache versioned by their own hash.
 */
export function serviceWorkerFor(files: readonly BuiltFile[]): string {
  const byName = new Map(files.map((file) => [file.fileName, file.source] as const));
  const precache = precacheList(byName.keys());
  const runtime = runtimeList(byName.keys());
  const runtimeVersion = buildVersion(runtime.map((fileName) => ({ fileName, source: byName.get(fileName) ?? '' })));
  const runtimeCache = runtimeCacheName(runtimeVersion);
  const version = buildVersion([
    ...precache.map((fileName) => ({ fileName, source: byName.get(fileName) ?? '' })),
    {
      fileName: SERVICE_WORKER_FILE,
      source: serviceWorkerSource({ cacheName: '', precache, runtime, runtimeCacheName: runtimeCache }),
    },
  ]);
  return serviceWorkerSource({ cacheName: cacheName(version), precache, runtime, runtimeCacheName: runtimeCache });
}

export function pwaPlugin(): Plugin {
  let base = '/';
  let assets: PwaAsset[] | undefined;
  const getAssets = (): PwaAsset[] => (assets ??= pwaAssets());

  return {
    name: 'skeleton-key-pwa',
    enforce: 'post',

    configResolved(config) {
      base = config.base;
    },

    transformIndexHtml: {
      order: 'post',
      handler: () => installTagDescriptors(base),
    },

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0] ?? '';
        const name = path.startsWith(base) ? path.slice(base.length) : path.replace(/^\/+/, '');
        const asset = getAssets().find((a) => a.fileName === name);
        if (asset === undefined) {
          next();
          return;
        }
        res.setHeader('Content-Type', asset.contentType);
        res.setHeader('Cache-Control', 'no-cache');
        res.end(asset.source);
      });
    },

    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        for (const asset of getAssets()) {
          this.emitFile({ type: 'asset', fileName: asset.fileName, source: asset.source });
        }
        const files: BuiltFile[] = Object.values(bundle).map((output) => ({
          fileName: output.fileName,
          source: output.type === 'chunk' ? output.code : output.source,
        }));
        this.emitFile({
          type: 'asset',
          fileName: SERVICE_WORKER_FILE,
          source: serviceWorkerFor([...files, ...getAssets()]),
        });
      },
    },
  };
}

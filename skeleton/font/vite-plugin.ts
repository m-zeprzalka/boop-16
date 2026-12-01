/**
 * The Vite plugin that puts the Olinek Pixel TrueType files on the site.
 *
 * - Dev: the files are served from memory at `<base>fonts/...`.
 * - Build: they are emitted as assets at exactly those paths (no hash in the
 *   name), so the `@font-face` rules (`font-face.ts`) and the service worker
 *   precache (`skeleton/pwa/vite-plugin.ts`) can name them.
 * - Every HTML page preloads both files from its head, so text set in the
 *   font appears without a swap.
 */
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { fontFiles } from './font-files';

/** The preload links for both font files under `base`. */
export function fontPreloadTags(base: string): HtmlTagDescriptor[] {
  return fontFiles().map((file) => ({
    tag: 'link',
    attrs: { rel: 'preload', as: 'font', type: file.contentType, crossorigin: true, href: `${base}${file.fileName}` },
    injectTo: 'head',
  }));
}

export function fontPlugin(): Plugin {
  let base = '/';

  return {
    name: 'skeleton-key-font',

    configResolved(config) {
      base = config.base;
    },

    transformIndexHtml: () => fontPreloadTags(base),

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0] ?? '';
        const name = path.startsWith(base) ? path.slice(base.length) : path.replace(/^\/+/, '');
        const file = fontFiles().find((f) => f.fileName === name);
        if (file === undefined) {
          next();
          return;
        }
        res.setHeader('Content-Type', file.contentType);
        res.setHeader('Cache-Control', 'no-cache');
        res.end(file.source);
      });
    },

    generateBundle() {
      for (const file of fontFiles()) {
        this.emitFile({ type: 'asset', fileName: file.fileName, source: file.source });
      }
    },
  };
}

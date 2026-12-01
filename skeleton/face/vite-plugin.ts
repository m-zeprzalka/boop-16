/**
 * The Vite plugin that serves the face model's files from this site (never a CDN).
 *
 * - Dev: `<base>face/<name>` is served from the installed `@mediapipe/tasks-vision`
 *   package (the WebAssembly runtime) and from this folder (the model), and the
 *   library is pre-bundled at start, so the first Face game never reloads the page.
 * - Build: the same files are emitted as assets at `face/<name>`, unhashed (the
 *   library's fileset resolver needs their own names), and the lazy chunk with the
 *   library is written under `face/` too. The service worker precaches nothing under
 *   `face/`: it keeps those files after their first use (`skeleton/pwa/service-worker.ts`),
 *   so a child who never plays with the face never downloads them.
 * - The build stops if the model file is not the pinned one (`FACE_MODEL_SHA256`).
 */
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { FACE_DIR, FACE_MODEL_FILE, FACE_PACKAGE, faceFiles, isFaceModule, readFaceModel } from './face-files';

type ChunkNames = string | ((chunk: { readonly name: string; readonly moduleIds?: readonly string[]; readonly facadeModuleId?: string | null }) => string);

export function facePlugin(): Plugin {
  let base = '/';

  return {
    name: 'skeleton-key-face',

    config() {
      return { optimizeDeps: { include: [FACE_PACKAGE] } };
    },

    configResolved(config) {
      base = config.base;
    },

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0] ?? '';
        const name = path.startsWith(base) ? path.slice(base.length) : path.replace(/^\/+/, '');
        if (!name.startsWith(`${FACE_DIR}/`)) {
          next();
          return;
        }
        const file = faceFiles().find((f) => f.fileName === name);
        if (file === undefined) {
          next();
          return;
        }
        try {
          const source = file.fileName.endsWith(FACE_MODEL_FILE) ? readFaceModel() : readFileSync(file.path);
          res.setHeader('Content-Type', file.contentType);
          res.setHeader('Cache-Control', 'no-cache');
          res.end(source);
        } catch (error) {
          next(error);
        }
      });
    },

    // The lazy chunk of the face model (the library and the module that loads it) goes under face/.
    outputOptions(options) {
      const original = options.chunkFileNames as ChunkNames | undefined;
      const chunkFileNames: ChunkNames = (chunk) => {
        const ids = [...(chunk.moduleIds ?? []), chunk.facadeModuleId ?? ''];
        if (ids.some((id) => id !== '' && isFaceModule(id))) return `${FACE_DIR}/[name]-[hash].js`;
        if (typeof original === 'function') return original(chunk);
        return original ?? 'assets/[name]-[hash].js';
      };
      return { ...options, chunkFileNames: chunkFileNames as never };
    },

    generateBundle() {
      for (const file of faceFiles()) {
        const source = file.fileName.endsWith(FACE_MODEL_FILE) ? readFaceModel() : readFileSync(file.path);
        this.emitFile({ type: 'asset', fileName: file.fileName, source });
      }
    },
  };
}

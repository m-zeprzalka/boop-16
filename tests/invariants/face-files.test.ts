import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FACE_DIR,
  FACE_MODEL_PATH,
  FACE_MODEL_SHA256,
  FACE_PACKAGE,
  FACE_WASM_FILES,
  faceFiles,
  faceWasmDir,
  sha256,
} from '../../skeleton/face/face-files';
import { isPrecached, isRuntimeCached } from '../../skeleton/pwa/service-worker';

/**
 * The face model stays on the device and is loaded only by a child who plays with the face
 * (face-adapter Requirements 2 and 5): the model is the pinned one, the library is pinned and
 * has no usage logging or other sender, only one module imports it and only lazily, and the
 * service worker never precaches its files.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = join(ROOT, 'skeleton', 'src');

function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...listTs(path));
    else if (path.endsWith('.ts')) out.push(path);
  }
  return out;
}

describe('the face model files', () => {
  it('the model in the repo is the pinned float16 Face Landmarker', () => {
    const bytes = readFileSync(FACE_MODEL_PATH);
    expect(sha256(bytes)).toBe(FACE_MODEL_SHA256);
    expect(bytes.length).toBeGreaterThan(3_000_000);
    expect(bytes.length).toBeLessThan(5_000_000);
  });

  it('the library is pinned to an exact version, and every WebAssembly file the fileset may ask for is installed', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
    expect(pkg.dependencies[FACE_PACKAGE]).toMatch(/^\d+\.\d+\.\d+$/);
    for (const name of FACE_WASM_FILES) expect(existsSync(join(faceWasmDir(), name)), name).toBe(true);
    const files = faceFiles();
    expect(files.map((f) => f.fileName)).toEqual([...FACE_WASM_FILES.map((n) => `${FACE_DIR}/${n}`), `${FACE_DIR}/face_landmarker.task`]);
    for (const file of files) expect(existsSync(file.path), file.path).toBe(true);
  });

  it('the library sends nothing: no usage logging endpoint, no beacon, fetch only for the model', () => {
    const bundle = readFileSync(join(dirname(faceWasmDir()), 'vision_bundle.mjs'), 'utf8');
    expect(bundle).not.toMatch(/odml\.pa\.googleapis\.com/);
    expect(bundle).not.toMatch(/sendBeacon/);
    expect(bundle).not.toMatch(/XMLHttpRequest/);
    expect(bundle).not.toMatch(/new WebSocket/);
    // Every fetch reads the model or a graph file, from the path it is given.
    const fetches = bundle.match(/fetch\(/g) ?? [];
    expect(fetches.length).toBeLessThanOrEqual(2);
    expect(bundle).toMatch(/fetch\(e\.modelAssetPath\.toString\(\)\)/);
  });

  it('only the face landmarker module imports the library, and nothing imports that module but lazily', () => {
    const files = listTs(SRC);
    const importers = files.filter((f) => /from\s+['"]@mediapipe\/tasks-vision['"]/.test(readFileSync(f, 'utf8')));
    expect(importers.map((f) => relative(ROOT, f).split('\\').join('/'))).toEqual(['skeleton/src/console/face-landmarker.ts']);
    for (const file of [...files, join(ROOT, 'main.ts'), join(ROOT, 'debug.ts')]) {
      const src = readFileSync(file, 'utf8');
      expect(src, file).not.toMatch(/from\s+['"][./]*face-landmarker['"]/);
      expect(src, file).not.toMatch(/^import\s+['"][./]*face-landmarker['"]/m);
    }
    expect(readFileSync(join(SRC, 'console', 'boot.ts'), 'utf8')).toMatch(/import\(['"]\.\/face-landmarker['"]\)/);
    expect(readFileSync(join(SRC, 'index.ts'), 'utf8')).not.toMatch(/face-landmarker|face-camera|face-preview['"]/);
  });

  it('the service worker never precaches them; it keeps them on first use', () => {
    for (const file of faceFiles()) {
      expect(isPrecached(file.fileName), file.fileName).toBe(false);
      expect(isRuntimeCached(file.fileName), file.fileName).toBe(true);
    }
    expect(isRuntimeCached(`${FACE_DIR}/face-landmarker-abc123.js`)).toBe(true);
  });
});

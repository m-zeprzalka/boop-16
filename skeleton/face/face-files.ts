/**
 * The face model's files (build time only, Node): the MediaPipe Tasks Vision
 * WebAssembly runtime, copied from the installed `@mediapipe/tasks-vision`
 * package, and the Face Landmarker model, kept in this folder
 * (`face_landmarker.task`, float16, from MediaPipe's model card; Apache-2.0).
 *
 * They are served by the site itself from `<base>face/`, under their own names
 * (the library's fileset resolver needs them unrenamed). The face source loads
 * them only when a child plays with the face; the service worker never
 * precaches them (it keeps them after the first use instead).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The folder of the face files in the build (and in dev), relative to the base. */
export const FACE_DIR = 'face';

/** The model file, as it is named in this folder and in the build. */
export const FACE_MODEL_FILE = 'face_landmarker.task';

/**
 * SHA-256 of the model file: the float16 Face Landmarker (version 1) from
 * https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
 * The build stops if the file in the repo is not this one.
 */
export const FACE_MODEL_SHA256 = '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff';

/** The WebAssembly files the vision fileset may ask for: with SIMD (every current browser) and without. */
export const FACE_WASM_FILES: readonly string[] = Object.freeze([
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_nosimd_internal.js',
  'vision_wasm_nosimd_internal.wasm',
]);

/** The npm package of the face model's runtime. */
export const FACE_PACKAGE = '@mediapipe/tasks-vision';

const HERE = dirname(fileURLToPath(import.meta.url));

/** The model file in the repo. */
export const FACE_MODEL_PATH = resolve(HERE, FACE_MODEL_FILE);

/** One face file: its path in the build (`face/<name>`), where it is read from, and its type. */
export interface FaceFile {
  readonly fileName: string;
  readonly path: string;
  readonly contentType: string;
}

function contentTypeOf(name: string): string {
  if (name.endsWith('.js')) return 'text/javascript';
  if (name.endsWith('.wasm')) return 'application/wasm';
  return 'application/octet-stream';
}

/** The folder of the installed package's WebAssembly files. */
export function faceWasmDir(): string {
  const require = createRequire(import.meta.url);
  return dirname(require.resolve(`${FACE_PACKAGE}/vision_wasm_internal.js`));
}

/** Every face file, in a fixed order: the WebAssembly runtime, then the model. */
export function faceFiles(): FaceFile[] {
  const wasmDir = faceWasmDir();
  return [
    ...FACE_WASM_FILES.map((name) => ({ fileName: `${FACE_DIR}/${name}`, path: resolve(wasmDir, name), contentType: contentTypeOf(name) })),
    { fileName: `${FACE_DIR}/${FACE_MODEL_FILE}`, path: FACE_MODEL_PATH, contentType: contentTypeOf(FACE_MODEL_FILE) },
  ];
}

/** SHA-256 (hex) of some bytes. */
export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** The model file's bytes; throws when it is not the pinned model. */
export function readFaceModel(): Buffer {
  const bytes = readFileSync(FACE_MODEL_PATH);
  const hash = sha256(bytes);
  if (hash !== FACE_MODEL_SHA256) {
    throw new Error(`${FACE_MODEL_FILE} is not the pinned face model (sha256 ${hash}, expected ${FACE_MODEL_SHA256}).`);
  }
  return bytes;
}

/** True for a module of the face model's lazy chunk: the library, or the console module that loads it. */
export function isFaceModule(id: string): boolean {
  const path = id.replace(/\\/g, '/');
  return path.includes(`/node_modules/${FACE_PACKAGE}/`) || path.endsWith('/skeleton/src/console/face-landmarker.ts');
}

import { cpSync, createReadStream, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const WASM = here('./node_modules/@mediapipe/tasks-vision/wasm');
const WASM_FILES = ['vision_wasm_internal', 'vision_wasm_module_internal'].flatMap(name => [`${name}.js`, `${name}.wasm`]);
// Not part of the repository. Without them the demo shows its mascot and takes the model from Google.
const OWN_FILES = ['models/avatar.vrm', 'mediapipe/face_landmarker.task'];

/** Puts what the demo loads while it runs beside it: under `mediapipe/wasm/` MediaPipe's own files, never those of a CDN. */
export function demoAssets(): Plugin {
  return {
    name: 'window-box-demo-assets',
    configureServer({ middlewares }) {
      middlewares.use((request, response, next) => {
        const name = request.url?.match(/\/mediapipe\/wasm\/([\w.]+)(?:\?|$)/)?.[1];
        if (!name || !WASM_FILES.includes(name)) return next();
        response.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : 'application/wasm');
        // Without a version the page would load the binary anew each time.
        const { mtimeMs, size } = statSync(join(WASM, name));
        response.setHeader('ETag', `"${size}-${mtimeMs}"`);
        createReadStream(join(WASM, name)).on('error', next).pipe(response);
      });
    },
    writeBundle({ dir }) {
      for (const name of WASM_FILES) cpSync(join(WASM, name), join(dir!, 'mediapipe/wasm', name));
      for (const name of OWN_FILES) {
        const from = here(`./demo/${name}`);
        if (existsSync(from)) cpSync(from, join(dir!, name));
        else this.warn(`demo/${name} is not there, so the demo goes without it.`);
      }
    },
  };
}

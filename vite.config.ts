import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { demoAssets } from './vite.demo-assets.js';

const ENTRIES = ['index', 'core/index', 'inputs/index', 'components/index', 'three/index'];
const source = (name: string) => fileURLToPath(new URL(`./src/${name}.ts`, import.meta.url));

export default defineConfig({
  // Only for the demo of `npm run dev`; the library has none of it.
  plugins: [{ ...demoAssets(), apply: 'serve' }],
  build: {
    target: 'es2022',
    lib: {
      entry: Object.fromEntries(ENTRIES.map(name => [name, source(name)])),
      formats: ['es'],
    },
    // The chunk that the elements land in has side effects: `sideEffects` in package.json names it.
    rollupOptions: { external: [/^three(\/|$)/, /^@mediapipe\//] },
  },
});

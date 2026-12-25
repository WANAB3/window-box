import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { demoAssets } from './vite.demo-assets.js';

/** The demo as a folder that any server can hand out, at any path. */
export default defineConfig({
  root: fileURLToPath(new URL('./demo', import.meta.url)),
  base: './',
  plugins: [demoAssets()],
  build: {
    target: 'es2022',
    outDir: fileURLToPath(new URL('./dist-demo', import.meta.url)),
    emptyOutDir: true,
  },
});

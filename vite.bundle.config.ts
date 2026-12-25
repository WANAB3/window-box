import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * One file that a page without a bundler can copy and import: its name has no hash, and it needs no other file.
 * `--mode standalone` makes the one with the elements and the camera, and any other mode the headless one.
 */
export default defineConfig(({ mode }) => {
  const name = mode === 'standalone' ? 'standalone' : 'headless';
  return {
    build: {
      target: 'es2022',
      // After the build of the other entries, into the same folder.
      emptyOutDir: false,
      minify: false,
      lib: {
        entry: fileURLToPath(new URL(`./src/${name}.ts`, import.meta.url)),
        formats: ['es'],
        fileName: () => `window-box-${name}.mjs`,
      },
      // Loaded only when the camera starts without a `mediaPipeModuleUrl`.
      rollupOptions: { external: [/^@mediapipe\//] },
    },
  };
});

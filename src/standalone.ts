/**
 * All of `window-box` for pages without a bundler: `npm run build` puts it into the one file
 * `dist/window-box-standalone.mjs`, which also defines `<window-box>` and `<window-box-settings>`. MediaPipe is not in it:
 * the camera loads it from `CameraInputOptions.mediaPipeModuleUrl`, or as `@mediapipe/tasks-vision` with an import map.
 */
export * from './index.js';
export * from './three/gaze.js';

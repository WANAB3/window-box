/**
 * Everything that needs neither a package nor an element, for pages without a bundler: `npm run build` puts it into the
 * one file `dist/window-box-headless.mjs`. `CameraInput` is not in it, since it loads MediaPipe.
 */
export * from './core/index.js';
export * from './inputs/bridge.js';
export * from './inputs/device.js';
export * from './inputs/gyro.js';
export * from './inputs/lag.js';
export * from './inputs/pointer.js';
export * from './three/gaze.js';
export type { ConfigSource } from './inputs/shared.js';

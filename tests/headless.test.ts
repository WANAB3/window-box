import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'vite';
import * as core from '../src/core/index.js';

/** Builds a file for pages without a bundler, and tells what is in it. */
async function bundle(mode: string) {
  const [output] = [await build({ configFile: 'vite.bundle.config.ts', mode, logLevel: 'silent', build: { write: false } })].flat();
  assert.ok(output && 'output' in output);
  const [file, ...others] = output.output;
  assert.ok(file.type === 'chunk');
  assert.equal(others.length, 0);
  return file;
}
const INPUTS = ['AppBridgeInput', 'DeviceInput', 'GlowCalibrator', 'GyroInput', 'LagMonitor', 'PointerInput', 'StreamInput'];

test('the headless bundle is one file with a fixed name that imports nothing', async () => {
  const file = await bundle('production');
  assert.deepEqual([file.fileName, file.imports, file.dynamicImports], ['window-box-headless.mjs', [], []]);
  for (const name of [...Object.keys(core), ...INPUTS, 'CompanionGazeController']) assert.ok(file.exports.includes(name), name);
  assert.ok(!file.exports.includes('CameraInput'));
});

test('the standalone bundle has everything but MediaPipe, which it imports only when the camera starts', async () => {
  const file = await bundle('standalone');
  assert.deepEqual([file.fileName, file.imports, file.dynamicImports], ['window-box-standalone.mjs', [], ['@mediapipe/tasks-vision']]);
  const all = Object.keys(await import('../src/index.js'));
  for (const name of [...all, 'CompanionGazeController']) assert.ok(file.exports.includes(name), name);
  // Without it a bundler would look for the address among its own modules.
  assert.match(file.code, /import\(\s*\/\* @vite-ignore \*\/\s*\/\* webpackIgnore: true \*\//);
});

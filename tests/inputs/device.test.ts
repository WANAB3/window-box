import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { DetectedDeviceProfile } from '../../src/core/index.js';
import { createBrowserSources, detectBrowserDevice, detectBrowserDeviceSync, DeviceInput, readDeviceSignals } from '../../src/inputs/index.js';
import { FakeSink, settle, stub } from './util.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)', ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) Chrome/130.0.0.0 Mobile';
const ipad = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 };

function page(t: TestContext, navigator: object, width: number, height: number, devicePixelRatio = 2, orientation = { type: 'portrait-primary', angle: 0 }): void {
  stub(t, { navigator, screen: { width, height, orientation }, devicePixelRatio });
}

/** Draws with that many pictures a second, or never. */
function display(t: TestContext, hz: number | null) {
  const it = { asked: 0 };
  stub(t, {
    requestAnimationFrame(draw: (nowMs: number) => void) { const n = ++it.asked; if (hz) setImmediate(() => draw(n * 1000 / hz)); return n; },
    cancelAnimationFrame() { },
  });
  return it;
}

test('outside a phone or tablet nothing is found, and nothing is needed for that', async () => {
  assert.equal(detectBrowserDeviceSync(), null);
  assert.equal(await detectBrowserDevice(), null);
  assert.equal(new DeviceInput().profile, null);
});

test('an iPad is known at once, and no picture is waited for', async t => {
  page(t, ipad, 834, 1210);
  const drawn = display(t, 60);
  assert.equal(detectBrowserDeviceSync()!.camera.place, 'right');
  assert.deepEqual([await detectBrowserDevice(), drawn.asked], [detectBrowserDeviceSync(), 0]);
});

test('Chrome tells the model of a phone only when it is asked', async t => {
  const hints: string[][] = [];
  page(t, { userAgent: ANDROID, userAgentData: { async getHighEntropyValues(asked: string[]) { hints.push(asked); return { model: 'Pixel 5' }; } } }, 393, 851, 2.75);
  const device = new DeviceInput(), told: (DetectedDeviceProfile | null)[] = [];
  device.subscribe(profile => told.push(profile));
  assert.deepEqual([device.profile!.confidence, device.profile!.camera.place, hints.length], ['heuristic', 'top', 0]);
  const [found, again] = await Promise.all([device.detect(), device.detect()]);
  assert.deepEqual([found!.name, found!.camera.place, again, hints], ['Pixel 5', 'top-left', found, [['model']]]);
  assert.deepEqual(told, [found]);
});

test('a browser that does not tell the model is no error', async t => {
  const refuse = async () => { throw new DOMException('no', 'NotAllowedError'); };
  for (const userAgentData of [undefined, {}, { getHighEntropyValues: refuse }, { getHighEntropyValues: async () => ({ model: '' }) }]) {
    page(t, { userAgent: ANDROID, userAgentData }, 393, 851, 2.75);
    assert.equal((await detectBrowserDevice())!.id, 'android-phone');
  }
});

test('the natural orientation does not depend on how the device is held', t => {
  for (const [type, angle, natural] of [
    ['portrait-primary', 0, 'portrait'], ['landscape-primary', 90, 'portrait'], ['landscape-secondary', 270, 'portrait'],
    ['landscape-primary', 0, 'landscape'], ['portrait-primary', 270, 'landscape'], ['landscape-secondary', 180, 'landscape'],
  ] as const) {
    page(t, { userAgent: ANDROID }, 1280, 800, 2, { type, angle });
    assert.equal(readDeviceSignals().naturalOrientation, natural, `${type} at ${angle}`);
  }
  stub(t, { screen: { width: 1280, height: 800 } });
  assert.ok(!('naturalOrientation' in readDeviceSignals()));
});

test('only a fast display is evidence for the iPad Pro 12.9", since Safari draws 60 pictures on any', async t => {
  for (const [hz, confidence] of [[120, 'exact'], [60, 'ambiguous'], [30, 'ambiguous']] as const) {
    page(t, ipad, 1024, 1366);
    const drawn = display(t, hz), profile = (await detectBrowserDevice())!;
    assert.deepEqual([profile.camera.place, profile.confidence, drawn.asked], ['top', confidence, 16], `${hz} Hz`);
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  display(t, null);
  const hidden = detectBrowserDevice();
  await settle();
  t.mock.timers.tick(1000);
  assert.equal((await hidden)!.confidence, 'ambiguous', 'a hidden page draws nothing');
});

test('the notch is measured only where it decides, above the page or beside it', t => {
  let probes = 0, left = 0;
  const probe = (width: number, height: number) => ({
    documentElement: { append() { probes++; left++; } },
    createElement: () => ({ style: {}, getBoundingClientRect: () => ({ width, height }), remove() { left--; } }),
  });
  for (const [width, height, id, confidence] of [
    [0, 50, 'iphone-mini', 'exact'], [50, 0, 'iphone-mini', 'exact'], [0, 44, 'iphone-5.8', 'exact'], [0, 0, 'iphone-5.8', 'ambiguous'],
  ] as const) {
    page(t, { userAgent: IPHONE }, 375, 812, 3);
    stub(t, { document: probe(width, height) });
    const profile = detectBrowserDeviceSync()!;
    assert.deepEqual([profile.id, profile.confidence], [id, confidence], `${width}, ${height}`);
  }
  assert.deepEqual([probes, left], [4, 0]);
  page(t, { userAgent: IPHONE }, 393, 852, 3);
  assert.equal(detectBrowserDeviceSync()!.id, 'iphone-6.1');
  assert.equal(probes, 4);
});

test('what a host knows wins over the page, also over what the page learns later', async t => {
  page(t, ipad, 820, 1180);
  const device = new DeviceInput({ appleMachineId: 'iPad13,16' });
  device.learn({ cameraTrackLabel: 'Landscape Ultra Wide Camera' });
  assert.deepEqual([device.profile!.name, device.profile!.camera.place], ['iPad Air (5th gen)', 'top']);
});

test('an engine is told the device at once and when it is better known, until that ends', t => {
  page(t, ipad, 820, 1180);
  const device = new DeviceInput(), sink = new FakeSink(), places = () => sink.take().map(call => call[0] === 'setDetectedDevice' && call[1]!.camera.place);
  const detach = device.attachToEngine(sink);
  assert.deepEqual(places(), ['right']);
  device.learn({ cameraTrackLabel: 'FaceTime HD Camera' });
  device.learn({ cameraTrackLabel: 'FaceTime HD Camera' });
  assert.deepEqual(places(), ['top']);
  detach();
  device.learn({ cameraTrackLabel: 'Landscape Ultra Wide Camera' });
  assert.deepEqual(places(), []);
  stub(t, { navigator: {} });
  new DeviceInput().attachToEngine(sink);
  assert.deepEqual(places(), [], 'nothing that a host has told is taken back');
});

test('the inputs of a browser find the device out, and the camera adds to what it is', async t => {
  page(t, ipad, 820, 1180);
  const track = { label: 'FaceTime HD Camera', stop() { } }, mediaDevices = { getUserMedia: async () => ({ getTracks: () => [track] }) as unknown as MediaStream };
  const suite = createBrowserSources({ bridge: { targetWindow: new EventTarget() }, camera: {
    mediaDevices, detector: () => new Promise(() => { }), createVideo: () => ({ async play() { } }) as unknown as HTMLVideoElement,
  } });
  assert.equal(suite.device.profile!.confidence, 'ambiguous');
  void suite.camera.start(new FakeSink());
  await settle();
  assert.deepEqual([suite.device.profile!.camera.place, suite.device.profile!.confidence], ['top', 'exact'], 'before its model has loaded');
  suite.dispose();
  const device = new DeviceInput();
  assert.equal(createBrowserSources({ device, bridge: { targetWindow: new EventTarget() } }).device, device);
});

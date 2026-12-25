import assert from 'node:assert/strict';
import test from 'node:test';
import { ConfigStore } from '../../src/core/index.js';
import { AppBridgeInput, StreamInput, type AppBridgeOptions, type StreamInputOptions } from '../../src/inputs/index.js';
import { FakeSink, fakeEvent, settle, stub } from './util.js';

function bridged(options: AppBridgeOptions = {}) {
  const page = new EventTarget(), sink = new FakeSink(), bridge = new AppBridgeInput({ targetWindow: page, ...options });
  bridge.start(sink);
  return { page, sink, bridge, send: (data: unknown, from: object = {}) => { page.dispatchEvent(fakeEvent('message', { data, ...from })); } };
}

test('each message of the host reaches the sink', t => {
  t.mock.method(performance, 'now', () => 10000);
  const configStore = new ConfigStore(), { send, sink } = bridged({ configStore });
  const rightEyeCamMm = { x: -30, y: 1, z: 500 }, leftEyeCamMm = { x: 30, y: 1, z: 500 };
  send({ type: 'window-box:eyes', x: 1, y: 2, z: 400, ageMs: 20, tiltDeg: 12, confidence: 0.5, light: 90 });
  send({ type: 'window-box:camera-eyes', rightEyeCamMm, leftEyeCamMm, timestampMs: 9990, gimbalPanDeg: 3, gimbalTiltDeg: 4, screenOrientationAngle: -90, pictureUpright: true });
  send({ type: 'window-box:gyro', alpha: null, beta: 50, gamma: 1, screenOrientationAngle: 90 });
  send({ type: 'window-box:gyro', beta: 50, gamma: 1, screenOrientationAngle: 90 });
  send({ type: 'window-box:lost', source: 'camera' });
  send({ type: 'window-box:lost' });
  send({ type: 'window-box:screen', widthMm: 180, heightMm: 290 });
  send({ type: 'window-box:config', patch: { camera: { place: 'left', fovDeg: 'wide' } } });
  assert.deepEqual(sink.take(), [
    ['pushScreenEyes', { x: 1, y: 2, z: 400, timestampMs: 9980, tiltDeg: 12, confidence: 0.5, light: 90, source: 'external' }],
    ['pushCameraEyes', { rightEyeCamMm, leftEyeCamMm, timestampMs: 9990, gimbalPanDeg: 3, gimbalTiltDeg: 4, screenOrientationAngle: 270, pictureUpright: true }],
    ['pushGyro', { alpha: null, beta: 50, gamma: 1, timestampMs: 10000, screenOrientationAngle: 90 }],
    ['pushGyro', { alpha: null, beta: 50, gamma: 1, timestampMs: 10000, screenOrientationAngle: 90 }],
    ['pushLost', 'camera'], ['pushLost', undefined],
    ['setMeasuredScreenSize', 180, 290],
  ]);
  assert.deepEqual([configStore.get().camera.place, configStore.get().camera.fovDeg], ['left', 67]);
});

test('a host tells the device, by Apple\'s identifier or the model of Android', () => {
  const { send, sink, bridge } = bridged();
  send({ type: 'window-box:device', appleMachineId: 'iPad16,3' });
  send({ type: 'window-box:device', model: 'SM-S928B', screenWidthPt: 384, screenHeightPt: 832 });
  const told = sink.take().map(call => { assert.ok(call[0] === 'setDetectedDevice'); return call[1]!; });
  assert.deepEqual(told.map(({ name, camera }) => [name, camera.place]), [['iPad Pro 11" (M4)', 'right'], ['Galaxy S24 Ultra', 'top']]);
  assert.equal(bridge.receive({ type: 'window-box:device', appleMachineId: 'iPhone99,1' }), false);
  assert.equal(bridge.receive({ type: 'window-box:device', model: 'iPad' }), false);
  assert.equal(bridge.receive({ type: 'window-box:device', appleMachineId: 5, model: {} }), false);
  assert.deepEqual(sink.take(), [], 'what the page knows stays');
});

test('the tilt of the screen goes along with the eyes that do not tell their own', () => {
  const { send, sink } = bridged();
  send({ type: 'window-box:screen', widthMm: 100, heightMm: 100, tiltDeg: 30 });
  send({ type: 'window-box:eyes', x: 0, y: 0, z: 400 });
  send({ type: 'window-box:eyes', x: 0, y: 0, z: 400, tiltDeg: 5 });
  const [tilt, , ...eyes] = sink.take();
  assert.deepEqual(tilt, ['setMeasuredScreenTilt', 30], 'at once, for a sink that takes it alone');
  assert.deepEqual(eyes.map(call => call[0] === 'pushScreenEyes' && call[1].tiltDeg), [30, 5]);
});

test('a stamp of another clock counts as now', t => {
  t.mock.method(performance, 'now', () => 10000);
  const { send, sink } = bridged(), eyes = { type: 'window-box:eyes', x: 0, y: 0, z: 400 };
  for (const stamp of [{ timestampMs: 1.8e12 }, { timestampMs: 3 }, { timestampMs: 'soon' }, { ageMs: -5 }, { ageMs: 1e9 }]) send({ ...eyes, ...stamp });
  assert.deepEqual(sink.take().map(call => call[0] === 'pushScreenEyes' && call[1].timestampMs), [10000, 10000, 10000, 10000, 9500]);
});

test('JSON is read, and what makes no sense is left alone', () => {
  const { send, sink, bridge } = bridged();
  send('{"type":"window-box:lost"}');
  assert.equal(sink.take().length, 1);
  for (const data of [
    'hello', '{', 'null', null, 5, {}, { type: 'webpackOk' }, { type: 'window-box:eyes', x: 1, y: '2', z: 3 }, { type: 'window-box:eyes', x: 1, y: NaN, z: 3 },
    { type: 'window-box:camera-eyes', rightEyeCamMm: { x: 1, y: 1, z: 1 } }, { type: 'window-box:gyro', alpha: 1 },
    { type: 'window-box:lost', source: 'moon' }, { type: 'window-box:screen', widthMm: 5 }, { type: 'window-box:config', patch: { screen: {} } },
  ]) {
    send(data);
    assert.equal(bridge.receive(data), false);
  }
  assert.deepEqual(sink.take(), []);
});

test('scripts may tell it directly while it runs, and it can be started again', () => {
  const { bridge, sink, send } = bridged(), lost = { type: 'window-box:lost' };
  assert.ok(bridge.receive(lost));
  bridge.stop();
  assert.equal(bridge.receive(lost), false);
  send(lost);
  bridge.start(sink);
  send(lost);
  assert.equal(sink.take().length, 2);
});

test('strangers are not heard', () => {
  const parent = {}, frame = {}, page = Object.assign(new EventTarget(), { parent, location: { origin: 'https://box.example' }, document: new EventTarget() });
  const hears = (options: AppBridgeOptions, from: object, target: EventTarget = page) => {
    const sink = new FakeSink(), bridge = new AppBridgeInput({ targetWindow: page, ...options });
    bridge.start(sink);
    target.dispatchEvent(fakeEvent('message', { data: { type: 'window-box:lost' }, ...from }));
    bridge.stop();
    return sink.calls.length === 1;
  };
  assert.ok(hears({}, { source: page, origin: 'https://box.example' }), 'the page itself');
  assert.ok(hears({}, { source: null, origin: '' }), 'a native app');
  assert.ok(hears({}, { source: null, origin: '' }, page.document), 'React Native on Android');
  assert.ok(hears({}, { source: parent, origin: 'https://host.example' }), 'the page around it');
  assert.ok(hears({}, { source: frame, origin: 'https://box.example' }), 'the same origin');
  assert.ok(!hears({}, { source: frame, origin: 'https://ad.example' }), 'a frame in it');
  assert.ok(!hears({}, { source: null, origin: 'https://ad.example' }), 'a frame that is gone');
  assert.ok(!hears({}, { source: frame, origin: 'null' }), 'a sandboxed frame');
  const allowedOrigins = ['https://host.example'];
  assert.ok(hears({ allowedOrigins }, { source: parent, origin: 'https://host.example' }));
  assert.ok(!hears({ allowedOrigins }, { source: parent, origin: 'https://other.example' }));
  assert.ok(hears({ allowedOrigins }, { source: page, origin: 'https://box.example' }));
  assert.ok(hears({ allowedOrigins: ['*'] }, { source: frame, origin: 'https://ad.example' }));
});

test('the host is told through whatever it has put into the page', t => {
  const bridge = new AppBridgeInput({ channelName: 'box' }), message = { type: 'window-box:ready' }, told: unknown[] = [];
  const host = (name: string) => ({ postMessage(data: unknown) { told.push([name, data]); } });
  assert.equal(bridge.notifyHost(message), false);
  stub(t, { ReactNativeWebView: host('react') });
  assert.ok(bridge.notifyHost(message));
  stub(t, { webkit: { messageHandlers: { box: host('webkit') } } });
  assert.ok(bridge.notifyHost(message));
  stub(t, { WindowBoxHost: host('own') });
  assert.ok(bridge.notifyHost(message));
  assert.deepEqual(told, [['react', JSON.stringify(message)], ['webkit', message], ['own', JSON.stringify(message)]]);
});

class FakeEventSource {
  static opened: FakeEventSource[] = [];
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) { FakeEventSource.opened.push(this); }
  close(): void { this.readyState = 2; }
  tell(data: unknown): void { this.onmessage!({ data: JSON.stringify(data) }); }
}

function streamed(options: Partial<StreamInputOptions> = {}) {
  FakeEventSource.opened = [];
  const sink = new FakeSink(), target = new EventTarget();
  const stream = new StreamInput({ url: '/api/eyes', target, EventSource: FakeEventSource as unknown as StreamInputOptions['EventSource'], ...options });
  stream.start(sink);
  return { sink, stream, target, opened: FakeEventSource.opened };
}

test('a stream tells the eyes, their loss and the screen', t => {
  t.mock.method(performance, 'now', () => 10000);
  const { sink, opened } = streamed({ toLocalTime: ms => ms - 1e6 });
  assert.equal(opened[0]!.url, '/api/eyes');
  opened[0]!.tell({ type: 'screen', width: 180, height: 288, tilt: 15 });
  opened[0]!.tell({ type: 'eyes', at_ms: 1009970, x: 1, y: 2, z: 500, light: 80 });
  opened[0]!.tell({ type: 'eyes', x: 1, y: 2 });
  opened[0]!.tell({ type: 'lost' });
  assert.deepEqual(sink.take(), [
    ['setMeasuredScreenTilt', 15], ['setMeasuredScreenSize', 180, 288],
    ['pushScreenEyes', { x: 1, y: 2, z: 500, timestampMs: 9970, tiltDeg: 15, light: 80, source: 'external' }],
    ['pushLost', 'external'],
  ]);
});

test('a stream that the server refuses is opened again, later each time, until the stop', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { sink, stream, opened } = streamed(), refuse = () => { opened.at(-1)!.readyState = 2; opened.at(-1)!.onerror!(); };
  opened[0]!.readyState = 0;
  opened[0]!.onerror!();
  t.mock.timers.tick(60000);
  assert.equal(opened.length, 1, 'the browser does that itself');
  assert.deepEqual(sink.take(), [['pushLost', 'external']]);
  refuse();
  t.mock.timers.tick(1000);
  assert.equal(opened.length, 2);
  refuse();
  t.mock.timers.tick(1999);
  assert.equal(opened.length, 2);
  t.mock.timers.tick(1);
  assert.equal(opened.length, 3);
  opened[2]!.onopen!();
  refuse();
  t.mock.timers.tick(1000);
  assert.equal(opened.length, 4);
  refuse();
  sink.take();
  stream.stop();
  t.mock.timers.tick(60000);
  opened[3]!.tell({ type: 'lost' });
  assert.deepEqual([opened.length, sink.take()], [4, []]);
});

test('a touch asks the camera to look while nobody is seen', async () => {
  const asked: unknown[] = [], errors: unknown[] = [];
  let ok = true;
  const { stream, target, opened } = streamed({
    seekUrl: '/api/eyes/here', onError: error => errors.push(error),
    fetch: (async (url: string, init: RequestInit) => { asked.push([url, init.method]); return { ok, status: 503 }; }) as unknown as typeof fetch,
  });
  const touch = async () => { target.dispatchEvent(new Event('pointerdown')); await settle(); };
  await touch();
  assert.deepEqual(asked, [['/api/eyes/here', 'POST']]);
  opened[0]!.tell({ type: 'eyes', x: 1, y: 2, z: 500 });
  await touch();
  assert.equal(asked.length, 1);
  opened[0]!.tell({ type: 'lost' });
  ok = false;
  await touch();
  assert.deepEqual([asked.length, errors.length], [2, 1]);
  stream.stop();
  await touch();
  assert.equal(asked.length, 2);
});

test('a host with AR tells where the device is, as much of it as it knows', t => {
  t.mock.method(performance, 'now', () => 10000);
  const { send, sink, bridge } = bridged(), positionMm = { x: 1, y: 2, z: 3 }, quaternion = { x: 0, y: 0, z: 0, w: 1 };
  send({ type: 'window-box:world-pose', positionMm, quaternion, tiltDeg: 90, posture: 'table', ambientLight: 1.1, ageMs: 10 });
  send({ type: 'window-box:world-pose', positionMm: { x: 1 }, quaternion: { x: 0, y: 0, z: 0 }, posture: 'floating', tiltDeg: 45 });
  assert.deepEqual(sink.take(), [
    ['pushWorldPose', { positionMm, quaternion, tiltDeg: 90, posture: 'table', ambientLight: 1.1, timestampMs: 9990 }],
    ['pushWorldPose', { tiltDeg: 45, timestampMs: 10000 }],
  ]);
  assert.equal(bridge.receive({ type: 'window-box:world-pose', posture: 5 }), false);
  send({ type: 'window-box:gyro', beta: 1, gamma: 2, screenOrientationAngle: 0, rotationRateDegPerSec: 3, linearAcceleration: 0.1 });
  assert.deepEqual(sink.take(), [['pushGyro', { alpha: null, beta: 1, gamma: 2, timestampMs: 10000, screenOrientationAngle: 0, rotationRateDegPerSec: 3, linearAcceleration: 0.1 }]]);
});

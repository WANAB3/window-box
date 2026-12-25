import assert from 'node:assert/strict';
import test, { afterEach, type TestContext } from 'node:test';
import type { WindowBoxElement } from '../src/index.js';
import type { InputSink } from '../src/core/index.js';
import { drawFrames, fakeDocument, installDom, type FakeHost } from './components/dom.js';
import { close } from './core/util.js';
import { deferred, fakeEvent, FakeSink, settle, stub } from './inputs/util.js';

installDom();
const root = await import('../src/index.js');
const { AppBridgeInput, CameraInput, ConfigStore, StreamInput, WindowBoxEngine } = root;

afterEach(() => { for (const child of [...fakeDocument.childNodes]) child.remove(); });

const refusal = () => new DOMException('no', 'NotAllowedError');

/** A browser with a camera, whose answers a test decides. */
function browser(t: TestContext, state: PermissionState | null) {
  const asked: object[] = [], tracks: { stopped: boolean; stop(): void; onended: null }[] = [];
  const it = { asked, tracks, answer: async () => { } };
  const mediaDevices = {
    async getUserMedia(constraints: object) {
      asked.push(constraints);
      await it.answer();
      const track = { stopped: false, stop() { track.stopped = true; }, onended: null };
      tracks.push(track);
      return { getTracks: () => [track] };
    },
  };
  const permissions = state && {
    async query({ name }: { name: string }) {
      assert.equal(name, 'camera');
      return { state };
    },
  };
  stub(t, { navigator: { mediaDevices, ...permissions && { permissions } } });
  return it;
}

function deferredCamera({ detector, ...options }: ConstructorParameters<typeof CameraInput>[0] = {}) {
  const config = new ConfigStore(), sink = new FakeSink(), errors: unknown[] = [];
  let pictures = 0;
  const camera = new CameraInput({
    config, deferUntilGranted: true, detector: detector ?? { detect: () => null },
    createVideo: () => ({ videoWidth: 1, videoHeight: 1, async play() { } }) as unknown as HTMLVideoElement,
    scheduleFrame() { pictures++; return () => { }; },
    onError: error => errors.push(error), ...options,
  });
  return { config, sink, camera, errors, get streams() { return camera.activeStream !== null && pictures > 0; } };
}

// ---- Entry points ----

test('the root has everything of core, inputs and components, and nothing of Three.js', async () => {
  const parts = await Promise.all([import('../src/core/index.js'), import('../src/inputs/index.js'), import('../src/components/index.js')]);
  for (const part of parts) for (const [name, value] of Object.entries(part)) assert.equal((root as Record<string, unknown>)[name], value, name);
  assert.equal(Object.keys(root).length, parts.reduce((sum, part) => sum + Object.keys(part).length, 0));
  const three = await import('../src/three/index.js');
  assert.deepEqual([typeof three.applyFrameToThreeCamera, typeof three.createThreeWindowRoom], ['function', 'function']);
  assert.ok(!('createThreeWindowRoom' in root));
});

// ---- The element with the inputs of the browser ----

function showBox(attributes: Record<string, string> = {}) {
  const host = fakeDocument.createElement('window-box');
  for (const [name, value] of Object.entries({ 'show-permission-button': '', ...attributes })) host.setAttribute(name, value);
  const box = host as unknown as WindowBoxElement, errors: unknown[] = [];
  box.addEventListener('wb-source-error', event => { event.preventDefault(); errors.push([event.detail.kind, (event.detail.error as Error).name]); });
  fakeDocument.append(host);
  const bar = (host as FakeHost).shadowRoot!.querySelector('.permission-bar')!;
  return { box, errors, bar, tap: () => bar.querySelector('button')!.dispatchEvent(new Event('click', { bubbles: true })) };
}

test('the element asks for the camera at a tap, not before, and shows its button until then', async t => {
  const page = browser(t, 'prompt'), answer = deferred<void>(), { errors, bar, tap } = showBox();
  await settle();
  drawFrames();
  assert.deepEqual([page.asked.length, errors, bar.hidden], [0, [], false]);
  page.answer = async () => { throw refusal(); };
  tap();
  await settle();
  drawFrames();
  assert.deepEqual([page.asked.length, bar.hidden], [1, false]);
  assert.match(bar.textContent, /カメラ: 拒否されています/);
  page.answer = () => answer.promise;
  tap();
  assert.equal(page.asked.length, 2, 'a refusal can be taken back');
});

test('the element starts a camera that was allowed before, without a button', async t => {
  const page = browser(t, 'granted'), opening = deferred<void>();
  page.answer = () => opening.promise;
  const { bar } = showBox();
  assert.ok(bar.hidden);
  await settle();
  drawFrames();
  assert.deepEqual([page.asked.length, bar.hidden], [1, true]);
});

test('the element tells when a camera that waited does not open, and leaves it alone while disabled', async t => {
  const page = browser(t, 'prompt'), { box, errors, bar } = showBox();
  await settle();
  page.answer = async () => { throw refusal(); };
  box.mode = 'camera';
  await settle();
  assert.deepEqual([page.asked.length, errors, bar.hidden], [1, [['camera', 'NotAllowedError']], false]);
  box.disabled = true;
  box.mode = 'camera+gyro';
  await settle();
  assert.equal(page.asked.length, 1);
});

test('the element needs no tap in a mode without a camera', async t => {
  const page = browser(t, 'prompt'), { box, bar } = showBox();
  await settle();
  drawFrames();
  assert.ok(!bar.hidden);
  box.mode = 'pointer';
  drawFrames();
  assert.ok(bar.hidden);
  box.mode = 'auto';
  await settle();
  drawFrames();
  assert.deepEqual([page.asked.length, bar.hidden], [0, false]);
});

// ---- A camera that waits ----

test('a deferred camera waits unless it is allowed already', async t => {
  for (const state of ['prompt', 'denied', null] as const) {
    const page = browser(t, state), { camera, sink } = deferredCamera();
    await camera.start(sink);
    assert.deepEqual([page.asked.length, camera.needsPermission, camera.activeStream], [0, true, null], String(state));
  }
  const page = browser(t, 'granted'), allowed = deferredCamera();
  await allowed.camera.start(allowed.sink);
  assert.deepEqual([page.asked.length, allowed.camera.needsPermission, allowed.streams], [1, false, true]);
});

test('without the option, or with a mode that names the camera, it asks at once', async t => {
  const page = browser(t, 'prompt'), eager = deferredCamera({ deferUntilGranted: false }), named = deferredCamera();
  await eager.camera.start(eager.sink);
  named.config.update({ tracking: { mode: 'camera' } });
  await named.camera.start(named.sink);
  assert.deepEqual([page.asked.length, eager.streams, named.streams], [2, true, true]);
});

test('the request opens the waiting camera once and keeps it', async t => {
  const page = browser(t, 'prompt'), r = deferredCamera();
  await r.camera.start(r.sink);
  assert.equal(await r.camera.requestPermission(), 'granted');
  await settle();
  assert.deepEqual([page.asked.length, page.tracks[0]!.stopped, r.streams, r.camera.needsPermission], [1, false, true, false]);
  r.camera.stop();
  assert.ok(page.tracks[0]!.stopped);
  await r.camera.start(r.sink);
  assert.deepEqual([page.asked.length, r.streams], [2, true], 'asked once, it waits no more');
});

test('a request while the browser is still asked for the state opens the camera only once', async t => {
  const page = browser(t, 'granted'), r = deferredCamera(), started = r.camera.start(r.sink);
  assert.equal(await r.camera.requestPermission(), 'granted');
  await started;
  await settle();
  assert.deepEqual([page.asked.length, page.tracks[0]!.stopped, r.streams], [1, false, true]);
});

test('a refused request leaves the camera waiting, and one without a camera asks no more', async t => {
  const page = browser(t, 'prompt'), r = deferredCamera();
  await r.camera.start(r.sink);
  page.answer = async () => { throw refusal(); };
  assert.equal(await r.camera.requestPermission(), 'denied');
  assert.ok(r.camera.needsPermission);
  page.answer = async () => { throw new DOMException('none', 'NotFoundError'); };
  assert.equal(await r.camera.requestPermission(), 'unsupported');
  assert.ok(!r.camera.needsPermission);
  page.answer = async () => { };
  assert.equal(await r.camera.requestPermission(), 'granted');
  await settle();
  assert.deepEqual([r.streams, r.errors], [true, []]);
});

test('a waiting camera opens when the settings change to a mode that names it, and not when stopped', async t => {
  for (const mode of ['camera', 'camera+gyro'] as const) {
    const page = browser(t, 'prompt'), r = deferredCamera();
    await r.camera.start(r.sink);
    r.config.update({ camera: { fovDeg: 80 } });
    assert.equal(page.asked.length, 0);
    r.config.update({ tracking: { mode } });
    await settle();
    assert.deepEqual([page.asked.length, r.streams], [1, true], mode);
    const stopped = deferredCamera();
    await stopped.camera.start(stopped.sink);
    stopped.camera.stop();
    stopped.config.update({ tracking: { mode } });
    await settle();
    assert.equal(page.asked.length, 1);
  }
});

test('a detector that does not load after the request is told, and the next request tries again', async t => {
  let works = false;
  const page = browser(t, 'prompt');
  const r = deferredCamera({ detector: async () => { if (!works) throw new Error('no model'); return { detect: () => null }; } });
  await r.camera.start(r.sink);
  assert.equal(await r.camera.requestPermission(), 'granted');
  await settle();
  assert.deepEqual([(r.errors[0] as Error).message, page.tracks[0]!.stopped, r.camera.needsPermission], ['no model', true, true]);
  works = true;
  await r.camera.requestPermission();
  await settle();
  assert.deepEqual([r.streams, r.errors.length], [true, 1]);
});

// ---- The app around the page ----

function bridged(options: ConstructorParameters<typeof WindowBoxEngine>[0] = {}) {
  const page = new EventTarget(), engine = new WindowBoxEngine(options);
  const bridge = new AppBridgeInput({ targetWindow: page, configStore: engine.config });
  return { engine, bridge, send: (data: object) => { page.dispatchEvent(fakeEvent('message', { data })); } };
}

test('the tilt of window-box:screen counts at once, without an eye', async () => {
  const { engine, bridge, send } = bridged({ config: { screen: { tiltMode: 'auto', tiltDeg: 10 } } });
  await engine.attachSource(bridge);
  await engine.attachSource({ kind: 'pointer', start() { }, stop() { } });
  await engine.start();
  send({ type: 'window-box:screen', widthMm: 180, heightMm: 290, tiltDeg: 55 });
  const { tiltDeg, seen, screenHeightMm } = engine.frame({ nowMs: 0 });
  assert.deepEqual([tiltDeg, seen, screenHeightMm], [55, false, 290]);
  send({ type: 'window-box:config', patch: { tracking: { mode: 'camera' } } });
  close(engine.frame({ nowMs: 5000 }).tiltDeg, 55, 1e-6, 'it is told once and outlives the pointer');
  (engine as InputSink).setMeasuredScreenTilt!(NaN);
  engine.setMeasuredScreenTilt(400);
  close(engine.frame({ nowMs: 10000 }).tiltDeg, 90, 1e-6);
  engine.dispose();
});

test('the app reaches the settings in every tracking mode, but its eyes only drive where they may', async () => {
  const { engine, bridge, send } = bridged();
  await engine.attachSource(bridge);
  await engine.start();
  send({ type: 'window-box:eyes', x: 10, y: 0, z: 400 });
  assert.equal(engine.frame().activeSource, 'external');
  engine.config.applyPreset('phone-handheld');
  assert.equal(engine.config.get().tracking.mode, 'camera+gyro');
  send({ type: 'window-box:eyes', x: 10, y: 0, z: 400 });
  assert.equal(engine.frame().activeSource, 'idle');
  send({ type: 'window-box:config', patch: { camera: { place: 'left' } } });
  assert.equal(engine.config.get().camera.place, 'left');
  send({ type: 'window-box:config', patch: { tracking: { mode: 'auto' } } });
  send({ type: 'window-box:eyes', x: 10, y: 0, z: 400 });
  assert.equal(engine.frame().activeSource, 'external');
  engine.dispose();
  send({ type: 'window-box:config', patch: { camera: { place: 'right' } } });
  assert.equal(engine.config.get().camera.place, 'left', 'until the end');
});

test('the app reaches a page that starts with such a preset, while a stream stays closed', async () => {
  const { engine, bridge, send } = bridged();
  engine.config.applyPreset('phone-handheld');
  await engine.attachSource(bridge);
  await engine.start();
  send({ type: 'window-box:config', patch: { camera: { place: 'left' } } });
  assert.equal(engine.config.get().camera.place, 'left');
  let opened = 0;
  class Source { constructor() { opened++; } close() { } }
  await engine.attachSource(new StreamInput({ url: '/eyes', EventSource: Source as unknown as typeof EventSource }));
  assert.equal(opened, 0);
  engine.dispose();
});

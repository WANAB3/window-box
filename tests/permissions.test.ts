import assert from 'node:assert/strict';
import test, { afterEach, type TestContext } from 'node:test';
import type { WindowBoxElement, WindowBoxSettingsElement } from '../src/components/index.js';
import type { FaceLandmarkDetector } from '../src/inputs/index.js';
import { drawFrames, fakeDocument, installDom, type FakeHost } from './components/dom.js';
import { deferred, settle, stub } from './inputs/util.js';

installDom();
const { WindowBoxElement: Box } = await import('../src/components/index.js');
const { createBrowserSources } = await import('../src/inputs/index.js');

afterEach(() => { for (const child of [...fakeDocument.childNodes]) child.remove(); });

type Track = { stopped: boolean; onended: (() => void) | null; stop(): void };

/** An iPhone, whose person and camera do what a test says, around a `<window-box>` with the inputs of the browser. */
function phone(t: TestContext, attributes: Record<string, string> = {}, { onError = true } = {}) {
  const page = {
    asked: [] as string[], tracks: [] as Track[], camera: 'granted' as 'granted' | 'NotAllowedError' | 'NotFoundError',
    load: async (): Promise<FaceLandmarkDetector> => ({ detect: () => null }),
  };
  stub(t, { DeviceOrientationEvent: { async requestPermission() { page.asked.push('motion'); return 'granted'; } } });
  Box.registerDefaultSources(({ engine, onSourceError }) => createBrowserSources({
    config: engine.config, bridge: { targetWindow: new EventTarget() }, pointer: { element: new EventTarget() },
    camera: {
      deferUntilGranted: true, onError: onError ? error => onSourceError(error, 'camera') : undefined, detector: () => page.load(),
      createVideo: () => ({ videoWidth: 1, videoHeight: 1, async play() { } }) as unknown as HTMLVideoElement,
      scheduleFrame: () => () => { },
      mediaDevices: {
        async getUserMedia() {
          page.asked.push('camera');
          if (page.camera !== 'granted') throw new DOMException('no', page.camera);
          const track: Track = { stopped: false, onended: null, stop() { track.stopped = true; } };
          page.tracks.push(track);
          return { getTracks: () => [track] } as unknown as MediaStream;
        },
      },
    },
  }));
  t.after(() => Box.registerDefaultSources(null));
  const host = fakeDocument.createElement('window-box');
  for (const [name, value] of Object.entries({ id: 'box', 'show-permission-button': '', ...attributes })) host.setAttribute(name, value);
  const box = host as unknown as WindowBoxElement, errors: string[] = [];
  box.addEventListener('wb-source-error', event => { event.preventDefault(); errors.push((event.detail.error as Error).name); });
  return {
    page, box, errors,
    async show() { fakeDocument.append(host); await this.wait(); },
    async wait() { await settle(); drawFrames(); },
    get bar() { return (host as FakeHost).shadowRoot!.querySelector('.permission-bar')!; },
    get status() { return this.bar.querySelector('[role="status"]')!.textContent; },
    async tap() {
      this.bar.querySelector('button')!.dispatchEvent(new Event('click', { bubbles: true }));
      await this.wait();
    },
  };
}

test('a camera that was refused does not matter to a mode without one', async t => {
  const p = phone(t, { mode: 'camera', 'tilt-mode': 'fixed' });
  p.page.camera = 'NotAllowedError';
  await p.show();
  assert.deepEqual([p.page.asked, p.errors, p.bar.hidden], [['camera'], ['NotAllowedError'], false]);
  p.box.mode = 'gyro';
  await p.wait();
  assert.ok(!p.bar.hidden, 'the motion sensors wait');
  await p.tap();
  assert.deepEqual([p.page.asked, p.bar.hidden], [['camera', 'motion'], true]);
});

test('settings without a sensor show no button', async t => {
  for (const attributes of [{ mode: 'off', 'tilt-mode': 'fixed' }, { mode: 'pointer', 'tilt-mode': 'fixed' }] as Record<string, string>[]) {
    const p = phone(t, attributes);
    await p.show();
    assert.ok(p.bar.hidden);
    assert.deepEqual([await p.box.requestPermissions(), p.page.asked], [{ motion: 'not-needed', camera: 'not-needed' }, []]);
    p.box.remove();
  }
  const laptop = phone(t, { preset: 'laptop' });
  await laptop.show();
  assert.deepEqual([laptop.page.asked, laptop.bar.hidden], [['camera'], true], 'nor for motion, which a laptop does not need');
});

test('one tap opens one camera, whether it waited or was refused before', async t => {
  for (const mode of ['auto', 'camera+gyro']) {
    const p = phone(t, { mode });
    p.page.camera = 'NotAllowedError';
    await p.show();
    p.page.asked.length = 0;
    await p.tap();
    assert.deepEqual([p.page.asked, p.bar.hidden], [['motion', 'camera'], false], `${mode}: a refusal is asked once`);
    p.page.camera = 'granted';
    p.page.asked.length = 0;
    await p.tap();
    // iOS answers for the motion sensors without asking again.
    assert.deepEqual([p.page.asked, p.page.tracks.map(({ stopped }) => stopped), p.bar.hidden], [['motion', 'camera'], [false], true], mode);
    p.box.disabled = true;
    assert.ok(p.page.tracks[0]!.stopped);
    p.box.remove();
  }
});

test('a refusal is asked once per tap also where failed starts are not caught', async t => {
  const p = phone(t, { mode: 'camera', 'tilt-mode': 'fixed' }, { onError: false });
  p.page.camera = 'NotAllowedError';
  await p.show();
  p.page.asked.length = 0;
  await p.tap();
  assert.deepEqual([p.page.asked, p.bar.hidden], [['camera'], false]);
});

test('a camera that is unplugged brings the button back, and a tap starts it again', async t => {
  const p = phone(t, { mode: 'camera', 'tilt-mode': 'fixed' });
  await p.show();
  assert.deepEqual([p.page.tracks.length, p.bar.hidden], [1, true]);
  p.page.tracks[0]!.onended!();
  await p.wait();
  assert.deepEqual([p.errors.length, p.bar.hidden, p.status], [1, false, 'カメラ: 使えません。もう一度お試しください']);
  await p.tap();
  assert.deepEqual([p.page.tracks.map(({ stopped }) => stopped), p.bar.hidden], [[true, false], true]);
});

test('a model that does not load is not told as a permission, in the window or in its settings', async t => {
  for (const slow of [false, true]) {
    const p = phone(t, { 'tilt-mode': 'fixed' }), loading = deferred<FaceLandmarkDetector>();
    p.page.load = slow ? () => loading.promise : async () => { throw new Error('no model'); };
    const settings = fakeDocument.createElement('window-box-settings') as unknown as WindowBoxSettingsElement & FakeHost;
    settings.setAttribute('for', 'box');
    await p.show();
    fakeDocument.append(settings);
    const outcome = () => settings.shadowRoot!.querySelector('.outcome')!.textContent;
    settings.shadowRoot!.querySelector('[data-action="allow"]')!.dispatchEvent(new Event('click', { bubbles: true }));
    await p.wait();
    if (slow) {
      assert.match(outcome(), /カメラ: 許可されました/);
      loading.reject(new Error('no model'));
      await p.wait();
    }
    assert.deepEqual([p.errors, p.bar.hidden], [['Error'], false]);
    for (const told of [p.status, outcome()]) assert.equal(told, 'カメラ: 使えません。もう一度お試しください');
    p.page.load = async () => ({ detect: () => null });
    await p.tap();
    assert.deepEqual([p.page.tracks.at(-1)!.stopped, p.bar.hidden], [false, true]);
    assert.match(p.status, /カメラ: 許可されました/);
    p.box.remove();
    settings.remove();
  }
});

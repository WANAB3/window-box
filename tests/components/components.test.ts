import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import type { WindowBoxElement, WindowBoxSettingsElement, ManagedSourceSuite } from '../../src/components/index.js';
import {
  computeLayerTransformCss, CONFIG_SCHEMA, ConfigStore, configValue, DEFAULT_CONFIG, lensPosition, PRESETS, WindowBoxEngine, type FrameState,
  matchDeviceProfile, type InputSink, type InputSource, type InputSourceKind,
} from '../../src/core/index.js';
import { awaitedTargets, drawFrames, fakeDocument, installDom, media, pendingFrames, resizeObservers, type FakeHost } from './dom.js';
import { stub } from '../inputs/util.js';

installDom();
const kept = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => { kept.set(key, value); },
    removeItem: (key: string) => { kept.delete(key); },
  },
});
const { WindowBoxElement: Box } = await import('../../src/components/index.js');

const fake = (element: unknown) => element as FakeHost;
const shadow = (element: unknown) => fake(element).shadowRoot!;
function make(name: 'window-box', attributes?: Record<string, string>): WindowBoxElement;
function make(name: 'window-box-settings', attributes?: Record<string, string>): WindowBoxSettingsElement;
function make(name: string, attributes?: Record<string, string>): FakeHost;
function make(name: string, attributes: Record<string, string> = {}): unknown {
  const element = fakeDocument.createElement(name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}
const show = <E>(element: E): E => { fakeDocument.append(fake(element)); return element; };
const settled = () => new Promise(resolve => { setTimeout(resolve); });

class FakeSource implements InputSource {
  log: string[] = [];
  sink: InputSink | null = null;
  constructor(readonly kind: InputSourceKind, public error: Error | null = null) { }
  async start(sink: InputSink): Promise<void> {
    this.log.push('start');
    if (this.error) throw this.error;
    this.sink = sink;
  }
  stop(): void { this.log.push('stop'); }
  dispose(): void { this.log.push('dispose'); }
}
const refusal = () => Object.assign(new Error('no'), { name: 'NotAllowedError' });

afterEach(() => {
  Box.registerDefaultSources(null);
  for (const child of [...fakeDocument.childNodes]) child.remove();
  kept.clear();
  media.clear();
  assert.deepEqual([pendingFrames(), resizeObservers.size, awaitedTargets()], [0, 0, 0], 'nothing runs on after an element is gone');
});

// ---- Attributes ----

test('the attributes set the configuration, whatever their order', () => {
  const attributes = {
    'screen-tilt': '35', mode: 'gyro', 'camera-place': 'bottom-left', 'camera-base': 'left', 'camera-mount': 'level',
    'tilt-mode': 'auto', smoothing: 'crisp', preset: 'laptop',
  };
  for (const order of [Object.entries(attributes), Object.entries(attributes).reverse()]) {
    const { camera, screen, tracking } = make('window-box', Object.fromEntries(order)).configStore.get();
    assert.deepEqual([camera.place, camera.base, camera.mountFrame], ['bottom-left', 'left', 'level']);
    assert.deepEqual([screen.tiltDeg, screen.tiltMode, tracking.mode, tracking.smoothing], [35, 'auto', 'gyro', 'crisp']);
    assert.equal(screen.diagonalInches, PRESETS.laptop.screen.diagonalInches);
  }
});

test('a stated size counts, and an attribute that makes no sense or is gone leaves the default', () => {
  const box = make('window-box', { 'screen-diagonal': '27' });
  assert.deepEqual([box.configStore.get().screen.sizeMode, box.screenDiagonal], ['diagonal', 27]);
  fake(box).setAttribute('screen-width-mm', '600');
  assert.equal(box.configStore.get().screen.sizeMode, 'diagonal');
  fake(box).setAttribute('screen-height-mm', '340');
  assert.deepEqual([box.configStore.get().screen.sizeMode, box.screenWidthMm, box.screenHeightMm], ['manual', 600, 340]);
  for (const name of ['screen-diagonal', 'screen-width-mm', 'screen-height-mm']) fake(box).removeAttribute(name);
  assert.deepEqual(box.configStore.get(), DEFAULT_CONFIG);

  for (const [name, value] of [['mode', 'telepathy'], ['screen-tilt', ''], ['screen-tilt', 'steep'], ['preset', 'toString']] as const) {
    assert.deepEqual(make('window-box', { [name]: value }).configStore.get(), DEFAULT_CONFIG, `${name}="${value}"`);
  }
  assert.equal(make('window-box', { 'screen-tilt': '200' }).screenTilt, 90);
});

test('properties write their attributes, and win over a setting that has changed since', () => {
  const box = make('window-box');
  box.mode = 'camera';
  box.room = 'grid';
  box.disabled = true;
  assert.deepEqual(['mode', 'room', 'disabled'].map(name => box.getAttribute(name)), ['camera', 'grid', '']);
  assert.equal(shadow(box).querySelector('.stage')!.dataset.room, 'grid');
  box.configStore.update({ tracking: { mode: 'gyro' } });
  assert.equal(box.mode, 'gyro');
  box.mode = 'camera';
  assert.equal(box.mode, 'camera');
  box.mode = null;
  assert.deepEqual([box.mode, box.hasAttribute('mode')], ['auto', false]);
});

test('resetting goes back to what the markup says', () => {
  const box = make('window-box', { preset: 'laptop', smoothing: 'crisp' }), before = box.configStore.get();
  box.configStore.applyPreset('flat-table');
  assert.deepEqual(box.configStore.reset(), before);
});

test('settings are kept under the persist-key and win over the attributes next time', () => {
  const first = show(make('window-box', { 'persist-key': 'k', 'screen-tilt': '10' }));
  assert.equal(kept.size, 0);
  first.configStore.update({ screen: { tiltDeg: 42 } });
  assert.equal(JSON.parse(kept.get('k')!).screen.tiltDeg, 42);
  const second = make('window-box', { 'persist-key': 'k', 'screen-tilt': '10' });
  assert.equal(kept.size, 1);
  show(second);
  assert.equal(second.screenTilt, 42);
  second.configStore.reset();
  assert.equal(JSON.parse(kept.get('k')!).screen.tiltDeg, 10);

  kept.set('broken', '{');
  assert.equal(show(make('window-box', { 'persist-key': 'broken', 'screen-tilt': '10' })).screenTilt, 10);
});

// ---- Life and pictures ----

test('it draws while it is on the page and enabled', () => {
  const box = make('window-box'), heard: FrameState[] = [];
  box.addEventListener('wb-frame', event => heard.push(event.detail));
  drawFrames();
  assert.equal(heard.length, 0);
  show(box);
  box.connectedCallback();
  assert.equal(pendingFrames(), 1);
  drawFrames(3);
  assert.equal(heard.length, 3);
  const { stage } = { stage: shadow(box).querySelector('.stage')! };
  for (const [name, value] of Object.entries(heard[2]!.cssVars)) assert.equal(stage.styles.get(name), value, name);
  assert.ok(stage.styles.has('--wb-perspective'));

  box.connectedMoveCallback();
  assert.deepEqual([pendingFrames(), resizeObservers.size], [1, 1]);
  box.disabled = true;
  assert.deepEqual([pendingFrames(), resizeObservers.size], [0, 0]);
  box.disabled = false;
  drawFrames();
  fake(box).remove();
  assert.deepEqual([pendingFrames(), resizeObservers.size], [0, 0]);
  show(box);
  drawFrames();
  assert.equal(heard.length, 5);
});

test('an error of a listener costs one picture, not all that follow', () => {
  const box = show(make('window-box'));
  let drawn = 0;
  const stop = box.engine.subscribe(() => { throw new Error('mine'); });
  box.addEventListener('wb-frame', () => { drawn++; });
  assert.throws(() => drawFrames(), /mine/);
  assert.deepEqual([drawn, pendingFrames()], [0, 1]);
  stop();
  drawFrames(2);
  assert.deepEqual([drawn, pendingFrames()], [2, 1]);
  const last = box.engine.subscribe(() => { box.disabled = true; throw new Error('mine'); });
  assert.throws(() => drawFrames(), /mine/);
  assert.equal(pendingFrames(), 0, 'unless it was disabled');
  last();
});

test('the size is estimated from the pixels of the screen until somebody measures it', () => {
  const size = (box: WindowBoxElement) => box.engine.frame().screenHeightMm;
  const box = show(make('window-box'));
  assert.ok(Math.abs(size(box) - 410 / 4.1) < 1e-9);
  media.add('(pointer: coarse)');
  const [observer] = resizeObservers;
  observer!.resize(620, 1240);
  drawFrames();
  assert.ok(Math.abs(size(box) - 200) < 1e-9);
  box.engine.setMeasuredScreenSize(60, 130);
  observer!.resize(620, 1240);
  assert.ok(Math.abs(size(box) - 130) < 1e-9);
});

const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 };

test('on a known device a part of the page has its exact size, whichever way it is held', t => {
  stub(t, { navigator: IPAD, screen: { width: 834, height: 1210 }, devicePixelRatio: 2 });
  const box = show(make('window-box')), near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  const [observer] = resizeObservers, mm = 25.4 / 132;
  for (const [width, height] of [[834, 1210], [1210, 834], [417, 300]] as const) {
    observer!.resize(width, height);
    drawFrames();
    const { screenWidthMm, screenHeightMm } = box.engine.frame();
    near(screenWidthMm, width * mm);
    near(screenHeightMm, height * mm);
  }
  box.engine.setDetectedDevice(matchDeviceProfile({ appleMachineId: 'iPad14,1' }));
  near(box.engine.frame().screenHeightMm, 300 * (2266 * 25.4 / 326) / 1210);
  box.engine.setMeasuredScreenSize(100, 90);
  near(box.engine.frame().screenHeightMm, 90);
});

test('a box that is scrolled down on an iPhone still aims at the camera above the glass', t => {
  const phone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)' };
  stub(t, { navigator: phone, screen: { width: 393, height: 852 }, devicePixelRatio: 3, innerWidth: 393, innerHeight: 852 });
  const box = show(make('window-box', { mode: 'camera', 'tilt-mode': 'fixed' }));
  const { heightMm } = box.engine.detectedDevice!, viewport = shadow(box).querySelector('.viewport')!, density = 852 / heightMm;
  const [observer] = resizeObservers;
  let ms = 1;
  const lensY = (left: number, top: number, width: number, height: number) => {
    // Scrolling tells nothing, so only the next picture can notice it.
    viewport.rect = { left, top, width, height };
    drawFrames();
    const eye = { x: 0, y: 0, z: 400 };
    box.engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: ms += 20, screenOrientationAngle: 0, pictureUpright: true });
    return box.engine.frame({ nowMs: ms }).rawEye!;
  };
  const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);
  near(lensY(0, 0, 393, 852).y, heightMm / 2 - 6, 'full screen');
  observer!.resize(393, 426);
  near(lensY(0, 213, 393, 426).y, heightMm / 2 - 6, 'in the middle');
  near(lensY(0, 213 + 50 * density, 393, 426).y, heightMm / 2 - 6 + 50, '50 mm further down');
  near(lensY(10 * density, 213, 393, 426).x, -10, '10 mm to the right');
  // A host that measures only the size leaves the place to the element; one that tells both is believed.
  box.engine.setMeasuredScreenSize(60, 70);
  near(lensY(0, 213 + 50 * density, 393, 426).y, heightMm / 2 - 6 + 50, 'with a measured size');
  box.engine.setViewportBounds({ boxWidthMm: 60, boxHeightMm: 65, boxOffsetYMm: 20 });
  near(lensY(0, 213, 393, 426).y, heightMm / 2 - 6 - 20, 'where the host says');
  near(box.engine.screenSize().heightMm, 65, 'as large as the host says');
});

test('the inputs share the device of the element, and what a host tells wins over it', t => {
  stub(t, { navigator: IPAD, screen: { width: 820, height: 1180 }, devicePixelRatio: 2 });
  const devices: unknown[] = [];
  Box.registerDefaultSources(({ device }) => {
    devices.push(device);
    device.learn({ cameraTrackLabel: 'FaceTime HD Camera' });
    return { sources: [] };
  });
  const box = show(make('window-box')), place = () => box.engine.detectedDevice?.camera.place;
  assert.deepEqual([place(), box.engine.detectedDevice?.confidence], ['top', 'exact']);
  box.engine.setDetectedDevice(matchDeviceProfile({ appleMachineId: 'iPad13,18' }));
  Box.registerDefaultSources(({ device }) => { device.learn({ cameraTrackLabel: 'Back Camera' }); devices.push(device); return { sources: [] }; });
  assert.deepEqual([place(), devices.length, devices[0] === devices[1]], ['right', 2, true]);
});

test('children with a depth move with the eye, also when they or their depth come later', () => {
  const box = show(make('window-box')), far = make('div', { 'data-depth': '120' }), late = make('div', { 'data-depth': '-30' }), plain = make('p');
  let state!: FrameState;
  box.addEventListener('wb-frame', event => { state = event.detail; });
  const expected = (depth: number) => computeLayerTransformCss(state.eye, depth, state.screenWidthMm, state.screenHeightMm);
  fake(box).append(far, plain);
  box.engine.pushScreenEyes({ x: 90, y: 40, z: 400 });
  drawFrames(2);
  assert.equal(far.styles.get('transform'), expected(120));
  assert.match(expected(120), /scale\(0\.\d+\)/);
  assert.equal(plain.styles.size, 0);
  fake(box).append(late);
  far.dataset.depth = '50';
  drawFrames();
  assert.deepEqual([far, late].map(layer => layer.styles.get('transform')), [expected(50), expected(-30)]);
  far.removeAttribute('data-depth');
  late.remove();
  drawFrames();
  assert.deepEqual([far.styles.size, late.styles.size], [0, 0]);
});

test('states and the event tell who drives the eye', () => {
  const box = show(make('window-box')), heard: unknown[] = [], states = () => [...fake(box).internals!.states].sort();
  box.addEventListener('wb-source-change', event => heard.push([event.detail.activeSource, event.detail.seen, event.bubbles]));
  drawFrames(2);
  assert.deepEqual([heard, states()], [[], ['idle']]);
  box.engine.pushScreenEyes({ x: 0, y: 0, z: 400 });
  drawFrames(2);
  assert.deepEqual([heard, states()], [[['external', true, true]], ['tracking']]);
  box.engine.pushLost();
  // The gyroscope waits whether the viewer comes back.
  box.engine.pushGyro({ alpha: 0, beta: 60, gamma: 0, timestampMs: performance.now() + 2100 });
  drawFrames(2);
  assert.deepEqual([heard.at(-1), states()], [['gyro', true, true], ['gyro', 'tracking']]);
  box.disabled = true;
  assert.deepEqual([heard.at(-1), states()], [['idle', false, true], ['idle']]);
});

// ---- Default sources ----

test('registered sources run in the elements that are there and in those that come', async () => {
  const early = show(make('window-box')), made: { element: WindowBoxElement; source: FakeSource; log: string[] }[] = [];
  Box.registerDefaultSources(({ element, engine }) => {
    assert.equal(engine, element.engine);
    const source = new FakeSource('camera'), log: string[] = [];
    made.push({ element, source, log });
    return { sources: [source], onFrameDrawn: ms => { log.push(typeof ms); return 0; }, dispose: () => { log.push('gone'); } };
  });
  const late = show(make('window-box'));
  await settled();
  assert.deepEqual(made.map(({ element }) => element === early ? 'early' : element === late ? 'late' : ''), ['early', 'late']);
  drawFrames();
  assert.deepEqual(made.map(({ source, log }) => [source.log, log]), [[['start'], ['number']], [['start'], ['number']]]);
  late.mode = 'gyro';
  assert.deepEqual(made[1]!.source.log, ['start', 'stop']);
  fake(early).remove();
  assert.deepEqual([made[0]!.source.log, made[0]!.log], [['start', 'stop', 'dispose'], ['number', 'gone']]);
  Box.registerDefaultSources(null);
  assert.equal(made[1]!.source.log.at(-1), 'dispose');
});

test('the next picture waits for as long as onFrameDrawn says', async () => {
  let pauseMs = 5;
  Box.registerDefaultSources(() => ({ sources: [], onFrameDrawn: () => pauseMs }));
  show(make('window-box'));
  drawFrames();
  assert.equal(pendingFrames(), 0);
  pauseMs = 0;
  await new Promise(resolve => { setTimeout(resolve, 20); });
  assert.equal(pendingFrames(), 1);
});

test('the permission button is there while something waits for it', async () => {
  let motion = true;
  const camera = new FakeSource('camera', refusal());
  const suite: ManagedSourceSuite = {
    sources: [camera], needsPermission: () => motion,
    requestPermissions: async () => { motion = false; camera.error = null; return { motion: 'granted', camera: 'granted' }; },
  };
  Box.registerDefaultSources(() => suite);
  const box = make('window-box', { 'show-permission-button': '', lang: 'en' }), errors: unknown[] = [];
  box.addEventListener('wb-source-error', event => { event.preventDefault(); errors.push([event.detail.kind, (event.detail.error as Error).name]); });
  show(box);
  await settled();
  assert.deepEqual(errors, [['camera', 'NotAllowedError']]);
  const bar = shadow(box).querySelector('.permission-bar')!, button = bar.querySelector('button')!;
  assert.deepEqual([bar.hidden, button.textContent, fake(box).internals!.states.has('permission-needed')], [false, 'Allow camera and motion', true]);
  button.dispatchEvent(new Event('click', { bubbles: true }));
  await settled();
  assert.deepEqual([bar.hidden, fake(box).internals!.states.has('permission-needed'), camera.log], [true, false, ['start', 'start']]);
});

test('without anything to ask, permissions are unsupported', async () => {
  assert.deepEqual(await make('window-box').requestPermissions(), { motion: 'unsupported', camera: 'unsupported' });
});

// ---- Settings ----

const control = (settings: WindowBoxSettingsElement, path: string, value?: string) =>
  shadow(settings).querySelectorAll(`[name="${path}"]`).find(input => value === undefined || input.getAttribute('value') === value)!;
function enter(settings: WindowBoxSettingsElement, path: string, value: string, type = 'change'): void {
  const input = control(settings, path);
  input.value = value;
  input.dispatchEvent(new Event(type, { bubbles: true }));
}
function pick(settings: WindowBoxSettingsElement, path: string, value: string): void {
  control(settings, path, value).dispatchEvent(new Event('change', { bubbles: true }));
}
const click = (settings: WindowBoxSettingsElement, selector: string) =>
  shadow(settings).querySelector(selector)!.dispatchEvent(new Event('click', { bubbles: true }));
const chosen = (settings: WindowBoxSettingsElement, path: string) =>
  shadow(settings).querySelectorAll(`[name="${path}"]`).filter(input => input.checked).map(input => input.value);

test('labels and descriptions name elements of the same tree, and every control has one', () => {
  const root = shadow(make('window-box-settings')), all = root.querySelectorAll('[id]').map(({ id }) => id);
  assert.equal(new Set(all).size, all.length);
  for (const name of ['for', 'aria-describedby', 'aria-labelledby']) for (const element of root.querySelectorAll(`[${name}]`)) {
    for (const id of element.getAttribute(name)!.split(' ')) assert.ok(all.includes(id), `${name}="${id}"`);
  }
  for (const input of root.querySelectorAll('[name]')) assert.ok(root.querySelectorAll('label').some(label => label.getAttribute('for') === input.id), input.id);
  for (const button of root.querySelectorAll('button')) assert.equal(button.type, 'button');
  for (const fieldset of root.querySelectorAll('fieldset')) assert.equal(fieldset.children[0]!.localName, 'legend');
  assert.equal(root.querySelector('[part="monitor-map"]')!.querySelectorAll('input').length, 10);
  assert.equal(root.delegatesFocus, false, 'Safari would scroll away from what is clicked');
});

test('controls change the store, and the store the controls', () => {
  const settings = make('window-box-settings'), store = new ConfigStore();
  settings.store = store;
  show(settings);
  assert.deepEqual([chosen(settings, 'camera.place'), chosen(settings, 'screen.sizeMode')], [['auto'], ['auto']]);
  pick(settings, 'camera.place', 'bottom-right');
  enter(settings, 'tracking.mode', 'gyro');
  enter(settings, 'tracking.gyroSensitivity', '1.5', 'input');
  const { camera, tracking } = store.get();
  assert.deepEqual([camera.place, tracking.mode, tracking.gyroSensitivity], ['bottom-right', 'gyro', 1.5]);
  assert.deepEqual(chosen(settings, 'camera.place'), ['bottom-right']);

  const before = control(settings, 'camera.place', 'left');
  store.update({ camera: { place: 'left', mirror: true }, screen: { tiltDeg: 30 } });
  assert.deepEqual([chosen(settings, 'camera.place'), control(settings, 'camera.mirror').checked, control(settings, 'screen.tiltDeg').value], [['left'], true, '30']);
  assert.equal(control(settings, 'camera.place', 'left'), before);
  assert.equal(shadow(settings).querySelector('output[for="screen-tiltDeg"]')!.textContent, '30°');
});

test('every setting of the schema has a control that works', () => {
  for (const { path, type, options, min, max, special } of CONFIG_SCHEMA) {
    const settings = make('window-box-settings'), store = new ConfigStore(), value = () => configValue(store.get(), path);
    settings.store = store;
    show(settings);
    assert.ok(control(settings, path), path);
    if (special) {
      const box = shadow(settings).querySelector(`[data-special="${path}"]`)!, number = control(settings, path) as FakeHost & { disabled: boolean };
      const tick = (checked: boolean) => { box.checked = checked; box.dispatchEvent(new Event('change', { bubbles: true })); };
      assert.deepEqual([value(), box.checked, number.disabled, number.value], [special.value, true, true, ''], path);
      tick(false);
      assert.deepEqual([typeof value(), box.checked, number.disabled, number.value], ['number', false, false, String(value())], path);
      enter(settings, path, String(max));
      assert.equal(value(), max, path);
      tick(true);
      assert.deepEqual([value(), number.value], [special.value, ''], path);
    } else if (type === 'boolean') {
      const box = control(settings, path);
      box.checked = !value();
      box.dispatchEvent(new Event('change', { bubbles: true }));
      assert.equal(value(), box.checked, path);
    } else if (type === 'number') {
      for (const number of [min!, max!]) {
        enter(settings, path, String(number));
        assert.equal(value(), number, path);
      }
    } else for (const { value: option } of [...options!].reverse()) {
      if (control(settings, path).localName === 'select') enter(settings, path, option);
      else pick(settings, path, option);
      assert.equal(value(), option, path);
    }
    fake(settings).remove();
  }
});

const takeOver = (settings: WindowBoxSettingsElement, path: string) => {
  const box = shadow(settings).querySelector(`[data-special="${path}"]`)!;
  box.checked = false;
  box.dispatchEvent(new Event('change', { bubbles: true }));
};

test('whoever takes over from an automatic value starts with what held', () => {
  const settings = make('window-box-settings'), engine = new WindowBoxEngine({ config: { camera: { besideMm: 6 }, screen: { sizeMode: 'manual', widthMm: 300, heightMm: 200 } } });
  settings.engine = engine;
  show(settings);
  engine.setRenderLagMs(50);
  engine.frame();
  for (const path of ['camera.offsetXMm', 'camera.offsetYMm', 'tracking.predictionMs']) {
    takeOver(settings, path);
  }
  const { camera, tracking } = engine.config.get();
  assert.deepEqual([camera.offsetXMm, camera.offsetYMm, tracking.predictionMs], [0, 106, 50]);
  engine.dispose();
});

test('before the first frame the lag that is known holds', () => {
  const settings = make('window-box-settings'), engine = new WindowBoxEngine(), store = new ConfigStore();
  settings.engine = engine;
  show(settings);
  engine.setRenderLagMs(80);
  engine.frame();
  const other = new WindowBoxEngine();
  settings.engine = other;
  takeOver(settings, 'tracking.predictionMs');
  assert.equal(other.config.get().tracking.predictionMs, 43, 'not that of the engine before');
  settings.engine = null;
  settings.store = store;
  takeOver(settings, 'tracking.predictionMs');
  assert.equal(store.get().tracking.predictionMs, 43);
  engine.dispose();
  other.dispose();
});

test('whoever takes over the place of the camera of a turned device does not move it', t => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'screen');
  t.after(() => { if (was) Object.defineProperty(globalThis, 'screen', was); else delete (globalThis as { screen?: unknown }).screen; });
  for (const base of ['auto', 'down'] as const) for (const angle of [0, 90, 180, 270] as const) for (const by of ['page', 'gyro']) {
    // The gyroscope may be off; the camera then goes by the page.
    Object.defineProperty(globalThis, 'screen', { configurable: true, value: { orientation: { angle: by === 'page' ? angle : 0 } } });
    const [widthMm, heightMm] = angle % 180 ? [240, 160] : [160, 240];
    const engine = new WindowBoxEngine({ config: { camera: { place: 'top-right', base, besideMm: 5 }, screen: { sizeMode: 'manual', widthMm, heightMm } } });
    const settings = make('window-box-settings');
    settings.engine = engine;
    show(settings);
    if (by === 'gyro') engine.pushGyro({ alpha: 0, beta: 60, gamma: 0, screenOrientationAngle: angle });
    const lens = () => lensPosition({ camera: engine.config.get().camera, screenWidthMm: widthMm, screenHeightMm: heightMm, screenTiltDeg: 0, screenOrientationAngle: angle });
    const before = lens();
    for (const path of ['camera.offsetXMm', 'camera.offsetYMm']) {
      takeOver(settings, path);
      assert.deepEqual(lens(), before, `${path}, base ${base}, held at ${angle}, told by the ${by}`);
    }
    engine.dispose();
    fake(settings).remove();
  }
});

test('the settings tell the device and its camera, whichever place is chosen', t => {
  stub(t, { navigator: IPAD, screen: { width: 820, height: 1180 }, devicePixelRatio: 2 });
  let learn = (_: string) => { };
  Box.registerDefaultSources(({ device }) => { learn = cameraTrackLabel => device.learn({ cameraTrackLabel }); return { sources: [] }; });
  show(make('window-box', { id: 'box' }));
  const settings = show(make('window-box-settings', { for: 'box' })), told = shadow(settings).querySelector('[part="detected-device"]')!;
  assert.match(told.textContent, /^自動検出: iPad \(10th gen .* — 右辺カメラ \(同じ画面サイズ/);
  learn('FaceTime HDカメラ');
  drawFrames();
  assert.equal(told.textContent, '自動検出: iPad Air (4th / 5th gen) — 上辺カメラ');
  fake(settings).setAttribute('lang', 'en');
  assert.equal(told.textContent, 'Detected: iPad Air (4th / 5th gen) — camera at the top edge');
  assert.ok(!told.hidden);
  pick(settings, 'camera.place', 'left');
  assert.ok(!told.hidden, 'also while another place is chosen');
  const lonely = make('window-box-settings');
  lonely.store = new ConfigStore();
  show(lonely);
  assert.ok(shadow(lonely).querySelector('[part="detected-device"]')!.hidden);
});

test('whoever takes over the camera of a known device does not move it by more than the rounding', () => {
  const engine = new WindowBoxEngine(), settings = make('window-box-settings'), { widthMm, heightMm } = matchDeviceProfile({ appleMachineId: 'iPad16,3' })!;
  engine.setDetectedDevice(matchDeviceProfile({ appleMachineId: 'iPad16,3' }));
  settings.engine = engine;
  show(settings);
  const lens = () => lensPosition({ camera: engine.config.get().camera, screenWidthMm: widthMm, screenHeightMm: heightMm, screenTiltDeg: 0, detectedDevice: engine.detectedDevice });
  const before = lens();
  for (const path of ['camera.offsetXMm', 'camera.offsetYMm']) {
    takeOver(settings, path);
    assert.ok(Math.abs(lens().x - before.x) <= 0.5 && Math.abs(lens().y - before.y) <= 0.5, path);
  }
  engine.dispose();
});

test('a number is clamped where it was typed, and nonsense goes away', () => {
  const settings = make('window-box-settings'), store = new ConfigStore();
  settings.store = store;
  show(settings);
  for (const [typed, shown] of [['999', '150'], ['9999', '150'], ['', '150'], ['55', '55']] as const) {
    enter(settings, 'camera.fovDeg', typed);
    assert.deepEqual([control(settings, 'camera.fovDeg').value, store.get().camera.fovDeg], [shown, Number(shown)]);
  }
});

test('a half-typed number survives a change of something else', () => {
  const settings = make('window-box-settings'), store = new ConfigStore();
  settings.store = store;
  show(settings);
  control(settings, 'camera.fovDeg').value = '7';
  store.update({ camera: { place: 'left' } });
  assert.equal(control(settings, 'camera.fovDeg').value, '7');
});

test('an angle that is set by hand holds, also where the gyroscope measures another one', () => {
  const settings = make('window-box-settings'), store = new ConfigStore();
  settings.store = store;
  show(settings);
  click(settings, '[data-angle="45"]');
  assert.deepEqual([store.get().screen.tiltDeg, store.get().screen.tiltMode], [45, 'fixed']);
  const pressed = () => shadow(settings).querySelectorAll('[aria-pressed="true"]').map(button => button.dataset.angle);
  assert.deepEqual(pressed(), ['45']);
  store.update({ screen: { tiltMode: 'auto' } });
  assert.deepEqual(pressed(), [], 'the angle that is measured counts');
});

test('only the settings that count are there', () => {
  const settings = make('window-box-settings'), store = new ConfigStore();
  settings.store = store;
  show(settings);
  const seen = () => ['screen.diagonalInches', 'screen.widthMm', 'screen.heightMm', 'tracking.easeSec'].filter(path => !control(settings, path).closest('.field')!.hidden);
  assert.deepEqual(seen(), []);
  pick(settings, 'screen.sizeMode', 'diagonal');
  pick(settings, 'tracking.smoothing', 'custom');
  assert.deepEqual(seen(), ['screen.diagonalInches', 'tracking.easeSec']);
  pick(settings, 'screen.sizeMode', 'manual');
  assert.deepEqual(seen(), ['screen.widthMm', 'screen.heightMm', 'tracking.easeSec']);
});

test('presets are applied and shown, and resetting goes back', () => {
  const settings = make('window-box-settings'), store = new ConfigStore();
  settings.store = store;
  show(settings);
  const pressed = () => shadow(settings).querySelectorAll('[data-preset]').filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.preset);
  assert.deepEqual(pressed(), []);
  click(settings, '[data-preset="tablet-stand"]');
  assert.deepEqual([store.get(), pressed()], [PRESETS['tablet-stand'], ['tablet-stand']]);
  click(settings, '[data-action="reset"]');
  assert.deepEqual([store.get(), pressed()], [DEFAULT_CONFIG, []]);
});

test('`for` finds its element in the same tree, also when that comes later or changes', () => {
  const settings = show(make('window-box-settings', { for: 'late' })), text = () => shadow(settings).querySelector('.source')!.textContent;
  assert.deepEqual([settings.target, awaitedTargets(), text()], [null, 1, '未接続']);
  assert.ok(shadow(settings).querySelectorAll('.section').every(section => (section as unknown as { disabled: boolean }).disabled));
  const box = show(make('window-box', { id: 'late', mode: 'camera' })), other = show(make('window-box', { id: 'other', mode: 'gyro' }));
  assert.deepEqual([settings.target, settings.engine, settings.store, awaitedTargets()], [box, box.engine, box.configStore, 1]);
  assert.equal(control(settings, 'tracking.mode').value, 'camera');
  settings.htmlFor = 'other';
  assert.equal(control(settings, 'tracking.mode').value, 'gyro');
  pick(settings, 'camera.place', 'left');
  assert.deepEqual([box.cameraPlace, other.cameraPlace], ['auto', 'left']);

  fake(settings).remove();
  other.configStore.update({ tracking: { mode: 'off' } });
  assert.equal(control(settings, 'tracking.mode').value, 'gyro');
  show(settings);
  assert.equal(control(settings, 'tracking.mode').value, 'off');
});

test('settings follow a framework that replaces the element of that name', () => {
  const settings = show(make('window-box-settings', { for: 'box' })), first = show(make('window-box', { id: 'box', mode: 'camera' }));
  assert.equal(settings.target, first);
  fake(first).remove();
  assert.equal(shadow(settings).querySelector('.source')!.textContent, '未接続');
  const second = show(make('window-box', { id: 'box', mode: 'gyro' }));
  assert.equal(control(settings, 'tracking.mode').value, 'gyro');
  pick(settings, 'camera.place', 'left');
  assert.deepEqual([first.cameraPlace, second.cameraPlace], ['auto', 'left']);
  settings.target = first;
  assert.equal(awaitedTargets(), 0, 'a target that is set needs no name');
});

test('the status shows the source and the angle, and its buttons reach the target', async () => {
  const box = show(make('window-box', { id: 'box', 'screen-tilt': '34', 'tilt-mode': 'fixed' })), settings = make('window-box-settings');
  settings.target = box;
  show(settings);
  const status = shadow(settings).querySelector('[part="status"]')!, words = () => status.textContent.replace(/\s+/g, ' ').trim();
  box.engine.pushScreenEyes({ x: 0, y: 0, z: 400, source: 'camera' });
  drawFrames();
  assert.equal(status.getAttribute('role'), 'status');
  assert.equal(shadow(settings).querySelector('.source')!.textContent, 'カメラ');
  assert.equal(shadow(settings).querySelector('.degrees')!.textContent, '34°');
  let recentered = 0;
  box.recenter = () => { recentered++; };
  click(settings, '[data-action="recenter"]');
  assert.equal(recentered, 1);
  click(settings, '[data-action="allow"]');
  await settled();
  assert.match(words(), /カメラ: この端末では使えません/);
  box.disabled = true;
  assert.equal(shadow(settings).querySelector('.source')!.textContent, '待機中');
});

test('an engine or a store alone is enough', () => {
  const settings = show(make('window-box-settings')), engine = new WindowBoxEngine({ config: { screen: { tiltDeg: 12, tiltMode: 'fixed' } } });
  const hidden = () => ['allow', 'recenter'].filter(action => shadow(settings).querySelector(`[data-action="${action}"]`)!.hidden);
  settings.engine = engine;
  assert.deepEqual([settings.store, hidden(), control(settings, 'screen.tiltDeg').value], [engine.config, ['allow'], '12']);
  engine.frame({ nowMs: 0 });
  assert.equal(shadow(settings).querySelector('.degrees')!.textContent, '12°');
  settings.engine = null;
  settings.store = new ConfigStore({ initial: { screen: { tiltDeg: 7 } } });
  assert.deepEqual([hidden(), control(settings, 'screen.tiltDeg').value], [['allow', 'recenter'], '7']);
});

test('it speaks Japanese, or English where the page or itself says so', () => {
  const settings = show(make('window-box-settings')), legend = () => shadow(settings).querySelector('[part="monitor-map"]')!.children[0]!.textContent;
  assert.equal(legend(), 'カメラの位置');
  settings.setAttribute('lang', 'en');
  assert.equal(legend(), 'Camera position');
  settings.setAttribute('lang', 'ja-JP');
  assert.equal(legend(), 'カメラの位置');
  const page = make('div', { lang: 'en' }), inside = make('window-box-settings');
  page.append(fake(inside));
  show(page);
  assert.equal(shadow(inside).querySelector('[data-action="reset"]')!.textContent, 'Restore defaults');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BrowserLocalStorageAdapter, CONFIG_SCHEMA, configPatch, ConfigStore, configValue, DEFAULT_CONFIG, dimensionsFromDiagonal,
  MemoryStorageAdapter, normalizeConfig, PRESETS, resolveScreenSize, type ConfigPresetName, type DeepPartial, type WindowBoxConfig,
} from '../../src/core/index.js';
import { close } from './util.js';

test('the schema describes every setting once, in both languages, with a valid default', () => {
  const paths = Object.entries(DEFAULT_CONFIG).flatMap(([group, values]) => Object.keys(values).map(key => `${group}.${key}`));
  assert.deepEqual(CONFIG_SCHEMA.map(field => field.path).sort(), paths.sort());
  for (const field of CONFIG_SCHEMA) {
    assert.equal(field.group, field.path.split('.')[0]);
    assert.equal(field.defaultValue, configValue(DEFAULT_CONFIG, field.path));
    for (const text of [field.labelJa, field.labelEn, field.descriptionJa, field.descriptionEn]) assert.ok(text, field.path);
    assert.match(field.labelJa, /[ぁ-んァ-ヶ一-龠]/, field.path);
    if (field.type === 'enum') {
      assert.ok(field.options!.some(({ value }) => value === field.defaultValue), field.path);
      for (const option of field.options!) assert.ok(option.labelJa && option.labelEn);
    }
    if (field.type === 'number') {
      assert.ok(field.min! < field.max! && field.step! > 0, field.path);
      if (field.defaultValue !== field.special?.value) assert.ok(Number(field.defaultValue) >= field.min! && Number(field.defaultValue) <= field.max!, field.path);
    }
  }
  const options = (path: string) => CONFIG_SCHEMA.find(field => field.path === path)!.options!.map(({ value }) => value);
  assert.deepEqual([options('camera.place').length, options('camera.place')[0]], [10, 'auto']);
  assert.deepEqual(options('camera.base'), ['auto', 'down', 'left', 'up', 'right']);
});

test('presets are complete, valid and say what the device is', () => {
  assert.deepEqual(Object.keys(PRESETS).sort(), ['desktop-monitor', 'flat-table', 'laptop', 'phone-handheld', 'tablet-stand']);
  for (const preset of Object.values(PRESETS)) assert.deepEqual(normalizeConfig(preset), preset);
  const phone = PRESETS['phone-handheld'];
  assert.deepEqual([phone.camera.mountFrame, phone.camera.base, phone.screen.tiltMode, phone.tracking.mode], ['screen', 'auto', 'auto', 'camera+gyro']);
  assert.equal(PRESETS['tablet-stand'].screen.tiltDeg, 45);
  assert.equal(PRESETS['flat-table'].screen.tiltDeg, 90);
  assert.equal(PRESETS['desktop-monitor'].camera.besideMm, 40);
  // A webcam has no device that tells its place; nothing of the others may hide what the device tells.
  assert.deepEqual([PRESETS['desktop-monitor'].camera.place, PRESETS.laptop.camera.place], ['top', 'top']);
  for (const name of ['phone-handheld', 'tablet-stand', 'flat-table'] as const) {
    assert.deepEqual([PRESETS[name].camera.place, PRESETS[name].camera.besideMm], ['auto', 0], name);
  }
});

test('a preset replaces what the one before it said', () => {
  const store = new ConfigStore();
  for (const name of Object.keys(PRESETS) as ConfigPresetName[]) assert.deepEqual(store.applyPreset(name), PRESETS[name]);
});

test('numbers are clamped and nonsense keeps what was there', () => {
  const store = new ConfigStore({ initial: { screen: { tiltDeg: 30 } } });
  const nonsense = {
    camera: { place: 'behind', fovDeg: NaN, besideMm: 1e9, mirror: 'yes' },
    screen: { tiltDeg: '45', widthMm: -5, heightMm: Infinity }, tracking: null, other: 1,
  } as unknown as DeepPartial<WindowBoxConfig>;
  const { camera, screen, tracking } = store.update(nonsense);
  assert.deepEqual([camera.place, camera.fovDeg, camera.besideMm, camera.mirror], ['auto', 67, 500, false]);
  assert.deepEqual([screen.tiltDeg, screen.widthMm, screen.heightMm], [30, 30, 5000]);
  assert.deepEqual(tracking, DEFAULT_CONFIG.tracking);
  for (const input of [null, undefined, 3, 'x', [], { camera: [] }, JSON.parse('{"__proto__":{"camera":{"place":"left"}}}')]) {
    assert.deepEqual(normalizeConfig(input), DEFAULT_CONFIG);
  }
});

test('an automatic value can be replaced by a number and come back', () => {
  const store = new ConfigStore();
  assert.equal(store.update({ camera: { offsetXMm: 12 }, tracking: { predictionMs: 50 } }).camera.offsetXMm, 12);
  assert.equal(store.get().tracking.predictionMs, 50);
  store.update(configPatch('camera.offsetXMm', null));
  store.update(configPatch('tracking.predictionMs', 'auto'));
  assert.equal(store.get().camera.offsetXMm, null);
  assert.equal(store.get().tracking.predictionMs, 'auto');
});

test('listeners hear of changes only, and what they get cannot be changed', () => {
  const store = new ConfigStore(), heard: number[] = [];
  const stop = store.subscribe((config, previous) => heard.push(previous.screen.tiltDeg, config.screen.tiltDeg));
  store.update({ screen: { tiltDeg: 0 } });
  store.update({ screen: { tiltDeg: 20 } });
  stop();
  store.reset();
  assert.deepEqual(heard, [0, 20]);
  assert.deepEqual(store.get(), DEFAULT_CONFIG);
  assert.throws(() => { store.get().screen.tiltDeg = 5; }, TypeError);
});

test('settings survive as JSON and in a storage', () => {
  const storage = new MemoryStorageAdapter(), store = new ConfigStore({ storage, storageKey: 'k' });
  store.update({ camera: { place: 'bottom-left', offsetYMm: -20 } });
  assert.deepEqual(new ConfigStore({ storage, storageKey: 'k' }).get(), store.get());
  assert.deepEqual(new ConfigStore({ storage, storageKey: 'other' }).get(), DEFAULT_CONFIG);
  const copy = new ConfigStore();
  assert.deepEqual(copy.fromJSON(JSON.stringify(store)), store.get());
  assert.deepEqual(copy.fromJSON({ screen: { tiltDeg: 400 } }), normalizeConfig({ screen: { tiltDeg: 90 } }));
  assert.throws(() => copy.fromJSON('{'), SyntaxError);
  storage.setItem('k', '{broken');
  assert.deepEqual(new ConfigStore({ storage, storageKey: 'k' }).get(), DEFAULT_CONFIG);
});

test('the browser storage works without localStorage and where it is denied', t => {
  const known = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => { if (known) Object.defineProperty(globalThis, 'localStorage', known); else Reflect.deleteProperty(globalThis, 'localStorage'); });
  const works = new MemoryStorageAdapter();
  const kinds: PropertyDescriptor[] = [
    { value: undefined }, { get() { throw new Error('denied'); } }, { value: works },
    { value: { getItem: () => 'old', setItem() { throw new Error('full'); }, removeItem() { } } },
  ];
  for (const kind of kinds) {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...kind });
    const storage = new BrowserLocalStorageAdapter();
    storage.setItem('a', '1');
    assert.equal(storage.getItem('a'), '1');
  }
  assert.equal(works.getItem('a'), '1');
});

test('the size of a screen follows from its diagonal', () => {
  const { widthMm, heightMm } = dimensionsFromDiagonal(24, 16, 9);
  close(widthMm, 531.3, 0.1);
  close(heightMm, 298.9, 0.1);
  const phone = dimensionsFromDiagonal(5, 3, 4);
  close(phone.widthMm, 76.2, 1e-9);
  close(phone.heightMm, 101.6, 1e-9);
});

test('the size of the screen follows its mode, the shape of what is drawn and what was measured', () => {
  const { screen } = DEFAULT_CONFIG, aspect = { width: 3, height: 4 }, measured = { widthMm: 60, heightMm: 120 };
  const size = (...args: Parameters<typeof resolveScreenSize>) => Object.values(resolveScreenSize(...args)).map(value => Math.round(value * 10) / 10);
  assert.deepEqual(size(screen), [344, 194]);
  assert.deepEqual(size(screen, { measured }), [60, 120]);
  assert.deepEqual(size(screen, { measured, aspect }), [90, 120]);
  assert.deepEqual(size({ ...screen, sizeMode: 'manual' }, { measured, aspect }), [344, 194]);
  assert.deepEqual(size({ ...screen, sizeMode: 'diagonal', diagonalInches: 10 }, { measured, aspect }), [152.4, 203.2]);
  assert.deepEqual(size({ ...screen, widthMm: 30, heightMm: 40 }, { aspect: { width: 400, height: 300 } }), [40, 30]);
});

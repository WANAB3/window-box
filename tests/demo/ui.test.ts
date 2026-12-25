import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { MOST_ZOOM } from '../../demo/stage.js';
import { DEFAULT_PREFS, keepPrefs, readPrefs } from '../../demo/ui.js';
import { allowsZoom, createZoom, type ZoomMode } from '../../demo/zoom.js';
import type { DevicePosture, StorageAdapter } from '../../src/core/index.js';
import { close } from '../core/util.js';
import { fakeEvent, stub } from '../inputs/util.js';

/** The zoom on a stage that a test can touch. */
function rig(t: TestContext) {
  const page = new EventTarget(), stage = new EventTarget(), attributes: Record<string, string> = {};
  const slider = new class extends EventTarget {
    value = '';
    get valueAsNumber() { return Number(this.value); }
    setAttribute(name: string, value: string) { attributes[name] = value; }
  }();
  stub(t, { addEventListener: page.addEventListener.bind(page), WheelEvent: { DOM_DELTA_PIXEL: 0 } });
  const zoom = createZoom(stage as HTMLElement, slider as unknown as HTMLInputElement);
  const touch = (type: string, pointerId: number, clientX: number) => fakeEvent(type, { pointerType: 'touch', pointerId, clientX, clientY: 0 });
  return {
    zoom, slider, attributes, settled: () => zoom.at(5),
    slide(value: number) { slider.value = String(value); slider.dispatchEvent(new Event('input')); },
    pinch(from: number, to: number) {
      stage.dispatchEvent(touch('pointerdown', 1, 0));
      stage.dispatchEvent(touch('pointerdown', 2, from));
      page.dispatchEvent(touch('pointermove', 2, to));
      for (const id of [1, 2]) page.dispatchEvent(touch('pointerup', id, 0));
    },
    wheel(deltaY: number, ctrlKey = false) {
      const event = Object.assign(new Event('wheel', { cancelable: true }), { deltaY, deltaMode: 0, ctrlKey });
      stage.dispatchEvent(event);
      return event.defaultPrevented;
    },
  };
}

test('by itself the zoom is there on a table, on a stand and without sensors, and not in the hand', () => {
  const allowed = (mode: ZoomMode) => (['table', 'stand', 'unknown', 'handheld'] satisfies DevicePosture[]).map(posture => allowsZoom(mode, posture));
  assert.deepEqual([allowed('auto'), allowed('on'), allowed('off')], [[true, true, true, false], [true, true, true, true], [false, false, false, false]]);
});

test('two fingers, a wheel and the slider all zoom, from 1 to the most', t => {
  const { zoom, slider, attributes, settled, slide, pinch, wheel } = rig(t);
  assert.deepEqual([settled(), attributes['aria-valuetext']], [1, '1.0倍']);
  pinch(100, 200);
  close(settled(), MOST_ZOOM ** 0.75, 1e-9);
  pinch(100, 400);
  assert.deepEqual([settled(), slider.value, attributes['aria-valuetext']], [MOST_ZOOM, '1', '4.5倍']);
  pinch(400, 50);
  assert.equal(settled(), 1);
  assert.equal(wheel(-200), true);
  assert.ok(settled() > 1.5);
  slide(0.5);
  close(settled(), Math.sqrt(MOST_ZOOM), 1e-9);
  zoom.reset();
  assert.deepEqual([settled(), slider.value], [1, '0']);
});

test('a phone that is picked up from the table goes back to its own size within 0.3 s, and stays there', t => {
  const { zoom, slider, settled, slide, pinch, wheel } = rig(t), frame = (posture: DevicePosture) => {
    zoom.enable(allowsZoom('auto', posture));
    return zoom.at(1 / 60);
  };
  slide(1);
  for (let i = 0; i < 60; i++) frame('table');
  assert.ok(frame('table') > 4.4);
  let last = frame('handheld');
  assert.ok(last > 3, 'not at once');
  for (let i = 0; i < 17; i++) {
    const now = frame('handheld');
    assert.ok(now < last && last - now < 1, `from ${last} to ${now}`);
    last = now;
  }
  assert.ok(last < 1.1, `${last} after 0.3 s`);
  pinch(100, 400);
  slider.dispatchEvent(new Event('input'));
  assert.equal(wheel(-500), false, 'the page keeps the wheel');
  assert.equal(settled(), 1);
  // Back on the table it is there again, but not by itself.
  zoom.enable(true);
  assert.deepEqual([settled(), slider.value], [1, '0']);
});

test('what the person has chosen is kept, and what makes no sense is as at first', t => {
  t.mock.method(console, 'warn', () => { });
  const kept = new Map<string, string>(), storage: StorageAdapter = {
    getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value); }, removeItem: key => { kept.delete(key); },
  };
  assert.deepEqual(readPrefs(storage), { faceLock: true, zoom: 'auto', hud: true, tabs: true, slider: true });
  const chosen = { ...DEFAULT_PREFS, faceLock: false, zoom: 'on', slider: false } as const;
  keepPrefs(storage, chosen);
  assert.deepEqual(readPrefs(storage), chosen);
  const [key] = kept.keys();
  for (const [text, expected] of [['{"faceLock":"no","zoom":"most","tabs":false}', { ...DEFAULT_PREFS, tabs: false }], ['null', DEFAULT_PREFS], ['{', DEFAULT_PREFS], ['[1]', DEFAULT_PREFS]] as const) {
    kept.set(key!, text);
    assert.deepEqual(readPrefs(storage), expected, text);
  }
});

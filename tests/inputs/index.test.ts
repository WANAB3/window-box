import assert from 'node:assert/strict';
import test from 'node:test';
import { ConfigStore, PRESETS, WindowBoxEngine, type DeepPartial, type WindowBoxConfig } from '../../src/core/index.js';
import { createBrowserSources } from '../../src/inputs/index.js';
import { fakeEvent, stub } from './util.js';

test('all inputs of a browser drive an engine together', async t => {
  const order: string[] = [], page = new EventTarget();
  stub(t, { DeviceOrientationEvent: { async requestPermission() { order.push('gyro'); return 'granted'; } } });
  const config = new ConfigStore({ initial: { tracking: { mode: 'external' }, screen: { tiltMode: 'fixed' } } }), engine = new WindowBoxEngine({ store: config });
  const suite = createBrowserSources({
    config, bridge: { targetWindow: page },
    camera: { mediaDevices: { async getUserMedia() { order.push('camera'); throw new DOMException('no', 'NotAllowedError'); } } },
  });
  assert.deepEqual(suite.sources.map(({ kind }) => kind), ['camera', 'gyro', 'external', 'pointer']);
  assert.deepEqual([suite.needsMotionPermission(), suite.needsPermission()], [false, false]);
  assert.deepEqual([await suite.requestPermissions(), order], [{ motion: 'not-needed', camera: 'not-needed' }, []]);
  config.update({ tracking: { mode: 'camera+gyro' } });
  assert.ok(suite.needsMotionPermission());
  assert.deepEqual(await suite.requestPermissions(), { motion: 'granted', camera: 'denied' });
  assert.deepEqual(order, ['gyro', 'camera'], 'within the tap');
  assert.ok(!suite.needsMotionPermission());
  config.update({ tracking: { mode: 'external' } });

  suite.lag.attachToEngine(engine);
  for (const source of suite.sources) await engine.attachSource(source);
  await engine.start();
  assert.equal(order.length, 2, 'a camera that is not needed stays off');
  page.dispatchEvent(fakeEvent('message', { data: { type: 'window-box:eyes', x: 10, y: 0, z: 400 } }));
  assert.deepEqual([engine.frame().activeSource, engine.frame().rawEye], ['external', { x: 10, y: 0, z: 400 }]);
  page.dispatchEvent(fakeEvent('message', { data: { type: 'window-box:config', patch: { camera: { place: 'left' } } } }));
  assert.equal(config.get().camera.place, 'left');
  engine.dispose();
  suite.dispose();
});

test('only the sensors that the settings need are asked for', async t => {
  const asked: string[] = [];
  stub(t, { DeviceOrientationEvent: { async requestPermission() { asked.push('motion'); return 'granted'; } } });
  const mediaDevices = { async getUserMedia() { asked.push('camera'); throw new DOMException('no', 'NotAllowedError'); } };
  for (const [settings, needed] of [
    [{ tracking: { mode: 'gyro' } }, ['motion']],
    [{ tracking: { mode: 'off' }, screen: { tiltMode: 'fixed' } }, []],
    [{ tracking: { mode: 'off' }, screen: { tiltMode: 'auto' } }, ['motion']],
    [PRESETS.laptop, ['camera']],
    [PRESETS['phone-handheld'], ['motion', 'camera']],
    [{}, ['motion', 'camera']],
  ] as [DeepPartial<WindowBoxConfig>, string[]][]) {
    const suite = createBrowserSources({ config: new ConfigStore({ initial: settings }), bridge: { targetWindow: new EventTarget() }, camera: { mediaDevices } });
    assert.equal(suite.needsMotionPermission(), needed.includes('motion'));
    assert.equal(suite.needsPermission(), needed.includes('motion'), 'no camera waits before a start');
    const { motion, camera } = await suite.requestPermissions();
    assert.deepEqual(asked.splice(0), needed);
    assert.deepEqual([motion, camera], [needed.includes('motion') ? 'granted' : 'not-needed', needed.includes('camera') ? 'denied' : 'not-needed']);
    suite.dispose();
  }
});

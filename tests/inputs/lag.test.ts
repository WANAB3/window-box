import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { estimateGlowDelayMs, GlowCalibrator, LagMonitor } from '../../src/inputs/index.js';
import { WindowBoxEngine } from '../../src/core/index.js';
import { close, randoms } from '../core/util.js';
import { FakeSink, stub } from './util.js';

test('without the timing of elements the lag is a guess', () => {
  const lag = new LagMonitor(), sink = new FakeSink();
  lag.attachToEngine(sink, 20);
  lag.drawn(0);
  assert.deepEqual([lag.ms, lag.stuck, lag.pause(), sink.take()], [43, false, 0, [['setRenderLagMs', 43, 20]]]);
  lag.dispose();
});

/** A browser that tells when elements were first shown. */
function browser(t: TestContext) {
  const page = { name: '', boxes: 0, observing: false, tell: (_: object[]) => { } };
  class Observer {
    static supportedEntryTypes = ['element'];
    constructor(callback: (list: { getEntries(): object[] }) => void) { page.tell = entries => callback({ getEntries: () => entries }); }
    observe() { page.observing = true; }
    disconnect() { page.observing = false; }
  }
  stub(t, {
    PerformanceObserver: Observer,
    document: {
      createElement: () => ({
        style: {}, replaceChildren() { }, remove() { page.boxes--; },
        setAttribute(key: string, value: string) { if (key === 'elementtiming') page.name = value; },
      }),
      body: { append() { page.boxes++; } },
    },
  });
  return page;
}

test('pictures that wait are let through, less and less often when that does not help', t => {
  let now = 0, late = 49;
  t.mock.method(performance, 'now', () => now);
  const page = browser(t), lag = new LagMonitor(), sink = new FakeSink(), pauses: number[] = [];
  const draw = (until: number) => {
    for (; now < until; now += 1000 / 60) {
      const asked = page.name;
      lag.drawn(now);
      if (page.name !== asked) page.tell([{ identifier: 'other', renderTime: 1 }, { identifier: page.name, renderTime: now + late }]);
      if (!lag.pause()) continue;
      pauses.push(Math.round(now / 1000));
      assert.equal(lag.ms, 43, 'nothing waits any more, as far as is known');
    }
  };
  const detach = lag.attachToEngine(sink, 30);
  assert.deepEqual(sink.take(), [['setRenderLagMs', 43, 30]], 'a guess at first');
  draw(3000);
  assert.deepEqual([lag.ms, pauses.length, sink.take()], [59, 1, [59, 43, 59].map(ms => ['setRenderLagMs', ms, 30])], 'told only when it changes');
  draw(60000);
  assert.ok(pauses.length >= 3 && pauses.length <= 5, `${pauses}`);
  assert.ok(lag.stuck);
  detach();
  sink.take();
  late = 33;
  draw(70000);
  assert.deepEqual([lag.ms, lag.stuck, sink.take()], [43, false, []]);
  const before = pauses.length;
  draw(90000);
  assert.equal(pauses.length, before);
  assert.deepEqual([page.boxes, page.observing], [1, true]);
  lag.dispose();
  assert.deepEqual([page.boxes, page.observing], [0, false]);
});

/** A face before the screen, in the pictures of a camera: `share` of its light is the screen's. */
function meet(t: TestContext, { delay, share, tremble }: { delay: number; share: number; tremble: number }) {
  let now = 5000, largest = 0;
  t.mock.method(performance, 'now', () => now);
  const { uniform } = randoms(3), found: number[] = [], glow = new GlowCalibrator(value => found.push(value)), shown: [number, number][] = [];
  const run = (until: number) => {
    for (; now < until; now += 1000 / 60) {
      const light = glow.multiplierAt(now), at = now - delay;
      largest = Math.max(largest, Math.abs(light - 1));
      shown.push([now, light]);
      const seen = shown.filter(([ms]) => ms <= at && ms > at - 100).at(-1);
      if (!seen) continue;
      // A head that moves a little is lit a little differently.
      const face = 90 + 3 * Math.sin(now / 900) + 1.2 * Math.sin(now / 410);
      glow.onFaceLight(now, face * (1 - share + share * seen[1]) + tremble * (uniform() - 0.5));
    }
  };
  run(90000);
  return { glow, found, largest, run };
}

test('the glow of the picture on a face tells the delay from the drawing to the stamp of the camera', t => {
  for (const delay of [62, 95, 140]) {
    const { glow, found, largest } = meet(t, { delay, share: 0.25, tremble: 0.6 });
    assert.equal(found.length, 1, 'once');
    assert.ok(Math.abs(found[0]! - delay) <= 14, `${found[0]} is not ${delay}`);
    assert.equal(glow.delayMs, found[0]);
    assert.ok(largest > 0.03 && largest < 0.1, 'the light changes by less than a tenth');
    t.mock.restoreAll();
  }
});

test('after a reset it is measured anew, after a dispose never', t => {
  const { glow, found, run } = meet(t, { delay: 80, share: 0.25, tremble: 0.6 });
  glow.reset();
  assert.equal(glow.delayMs, null);
  run(100000);
  assert.equal(found.length, 2);
  glow.reset();
  run(103000);
  glow.dispose();
  assert.equal(glow.multiplierAt(103000), 1);
  run(120000);
  assert.equal(found.length, 2);
});

test('a face that the screen does not light tells nothing', t => {
  const { glow, found } = meet(t, { delay: 90, share: 0, tremble: 1 });
  assert.deepEqual([found, glow.delayMs], [[], null]);
  assert.equal(estimateGlowDelayMs(() => 1, [[0, 1], [16, 1]]), null, 'too few pictures');
});

for (const mode of ['camera', 'external'] as const) test(`attached to an engine it modulates its light and tells it the lag of the source: ${mode}`, t => {
  let now = 5000;
  t.mock.method(performance, 'now', () => now);
  const engine = new WindowBoxEngine({ config: { tracking: { mode }, screen: { tiltMode: 'fixed' } } }), glow = new GlowCalibrator();
  engine.setRenderLagMs(50, 40);
  const detach = glow.attachToEngine(engine), shown: [number, number][] = [], delay = 110;
  let lights = 0, state = engine.frame({ nowMs: now });
  const run = (until: number) => {
    for (; now < until; now += 1000 / 60) {
      state = engine.frame({ nowMs: now });
      shown.push([now, state.lightMultiplier]);
      if (state.lightMultiplier !== 1) lights++;
      const seen = shown.filter(([ms]) => ms <= now - delay && ms > now - delay - 100).at(-1);
      if (!seen) continue;
      const light = 90 + 3 * Math.sin(now / 900) + 20 * (seen[1] - 1);
      if (mode === 'external') engine.pushScreenEyes({ x: 0, y: 0, z: 500, timestampMs: now, light });
      else engine.pushCameraEyes({ rightEyeCamMm: { x: -31, y: 0, z: 500 }, leftEyeCamMm: { x: 31, y: 0, z: 500 }, timestampMs: now, light });
    }
  };
  run(30000);
  assert.ok(lights > 100, 'the pictures glow');
  assert.ok(Math.abs(glow.delayMs! - delay) <= 14, `${glow.delayMs}`);
  assert.equal(engine.renderLagMs, 50, 'the lag of the screen stays');
  close(state.lookaheadMs, glow.delayMs!, 1e-9, 'the source has the rest of the delay');
  assert.equal(state.lightMultiplier, 1);
  // What is known already is told at once, with the lag that a monitor measures.
  const other = new WindowBoxEngine({ config: { tracking: { mode } } });
  glow.attachToEngine(other, () => 200);
  assert.equal(other.renderLagMs, 200);
  detach();
  const before = lights;
  glow.reset();
  run(45000);
  assert.deepEqual([lights, glow.delayMs], [before, null], 'it is told and changes nothing any more');
});

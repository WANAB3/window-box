import assert from 'node:assert/strict';
import test from 'node:test';
import { ConfigStore } from '../../src/core/index.js';
import { PointerInput } from '../../src/inputs/index.js';
import { close } from '../core/util.js';
import { FakeSink, fakeEvent, stub } from './util.js';

const config = new ConfigStore({ initial: { screen: { sizeMode: 'manual', widthMm: 300, heightMm: 200 } } });
const getBounds = () => ({ left: 100, top: 50, width: 600, height: 400 });
const move = (clientX: number, clientY: number, type = 'pointermove') => fakeEvent(type, { clientX, clientY, timeStamp: 7 });

function told(sink: FakeSink) {
  return sink.take().map(call => { assert.ok(call[0] === 'pushScreenEyes'); return call[1]; });
}

test('the eye is straight before the pointer', () => {
  const element = new EventTarget(), sink = new FakeSink(), pointer = new PointerInput({ element, getBounds, config });
  pointer.start(sink);
  element.dispatchEvent(move(400, 250));
  element.dispatchEvent(move(700, 50, 'pointerdown'));
  element.dispatchEvent(move(9999, 9999));
  assert.deepEqual(told(sink), [[0, 0], [150, 100], [150, -100]].map(([x, y]) => ({ x, y, z: 450, timestampMs: 7, source: 'pointer' })));
  pointer.stop();
  element.dispatchEvent(move(400, 250));
  assert.deepEqual(sink.take(), []);
  pointer.start(sink);
  element.dispatchEvent(move(400, 250));
  assert.equal(sink.take().length, 1);
});

test('leaving loses the viewer only if that is wanted', () => {
  for (const loseOnLeave of [undefined, true]) {
    const element = new EventTarget(), sink = new FakeSink(), pointer = new PointerInput({ element, getBounds, config, loseOnLeave });
    pointer.start(sink);
    element.dispatchEvent(new Event('pointerleave'));
    assert.deepEqual(sink.take(), loseOnLeave ? [['pushLost', 'pointer']] : []);
  }
});

test('the box of the element counts, and a size that is not set by hand takes its shape', () => {
  const element = Object.assign(new EventTarget(), { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 400 }) }), sink = new FakeSink();
  let screen = config.get().screen;
  const pointer = new PointerInput({ element, config: () => ({ ...config.get(), screen }) });
  pointer.start(sink);
  screen = { ...screen, sizeMode: 'diagonal', diagonalInches: 10 };
  element.dispatchEvent(move(300, 0));
  const [corner] = told(sink);
  close(corner!.x, 76.2, 1e-6);
  close(corner!.y, 101.6, 1e-6);
});

test('an element that is not laid out tells nothing', () => {
  const element = new EventTarget(), sink = new FakeSink();
  new PointerInput({ element, getBounds: () => ({ left: 0, top: 0, width: 0, height: 0 }) }).start(sink);
  element.dispatchEvent(move(1, 1));
  assert.deepEqual(sink.take(), []);
});

test('without an element it is the whole page', t => {
  const documentElement = new EventTarget(), sink = new FakeSink();
  stub(t, { document: { documentElement }, innerWidth: 200, innerHeight: 100 });
  new PointerInput({ config }).start(sink);
  documentElement.dispatchEvent(move(200, 100));
  assert.deepEqual(told(sink).map(({ x, y }) => [x, y]), [[150, -100]]);
});

test('a finger does not move the eye unless that is wanted', () => {
  for (const allowTouch of [undefined, true]) {
    const element = new EventTarget(), sink = new FakeSink();
    new PointerInput({ element, getBounds, config, loseOnLeave: true, allowTouch }).start(sink);
    const count = (pointerType: string) => {
      for (const type of ['pointerdown', 'pointermove', 'pointerleave']) element.dispatchEvent(fakeEvent(type, { clientX: 1, clientY: 1, timeStamp: 7, pointerType }));
      return sink.take().length;
    };
    assert.deepEqual(['touch', 'mouse', 'pen'].map(count), [allowTouch ? 3 : 0, 3, 3]);
  }
});

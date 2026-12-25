import assert from 'node:assert/strict';
import test from 'node:test';
import type { ScreenOrientationAngle } from '../../src/core/index.js';
import { GyroInput } from '../../src/inputs/index.js';
import { deferred, FakeSink, fakeEvent, stub } from './util.js';

const turn = (alpha: number | null, beta: number | null, gamma: number | null, timeStamp = 5) =>
  fakeEvent('deviceorientation', { alpha, beta, gamma, timeStamp });

test('readings go to the sink with the way the screen is held', () => {
  const target = new EventTarget(), sink = new FakeSink();
  let angle: ScreenOrientationAngle = 0;
  const gyro = new GyroInput({ target, getScreenOrientationAngle: () => angle });
  gyro.start(sink);
  target.dispatchEvent(turn(10, 60, -5));
  assert.deepEqual(sink.take(), [['pushGyro', { alpha: 10, beta: 60, gamma: -5, screenOrientationAngle: 0, timestampMs: 5 }]]);
  target.dispatchEvent(turn(null, 0, 0, 6));
  assert.deepEqual(sink.take(), [['pushGyro', { alpha: null, beta: 0, gamma: 0, screenOrientationAngle: 0, timestampMs: 6 }]], 'no compass');
  angle = 90;
  target.dispatchEvent(fakeEvent('orientationchange'));
  assert.deepEqual(sink.take(), [['pushGyro', { alpha: null, beta: 0, gamma: 0, screenOrientationAngle: 90, timestampMs: 6 }]]);
  target.dispatchEvent(turn(null, null, null));
  target.dispatchEvent(turn(1, Number.NaN, 2));
  assert.deepEqual(sink.take(), [], 'no sensor');
});

test('nothing is told after a stop, and each reading once after another start', () => {
  const target = new EventTarget(), sink = new FakeSink(), gyro = new GyroInput({ target });
  gyro.start(sink);
  gyro.stop();
  target.dispatchEvent(turn(1, 2, 3));
  assert.deepEqual(sink.take(), []);
  gyro.start(sink);
  gyro.start(sink);
  target.dispatchEvent(fakeEvent('orientationchange'));
  assert.deepEqual(sink.take(), [], 'readings from before the stop are forgotten');
  target.dispatchEvent(turn(1, 2, 3));
  assert.equal(sink.take().length, 1);
});

test('the angle comes from the screen, or from the old property of the window', t => {
  const target = new EventTarget(), sink = new FakeSink(), orientation = Object.assign(new EventTarget(), { angle: 270 as number | undefined });
  stub(t, { screen: { orientation }, orientation: -90 });
  const gyro = new GyroInput({ target });
  gyro.start(sink);
  const told = () => sink.take().map(([, sample]) => (sample as { screenOrientationAngle: number }).screenOrientationAngle);
  target.dispatchEvent(turn(1, 2, 3));
  orientation.angle = 180;
  orientation.dispatchEvent(new Event('change'));
  assert.deepEqual(told(), [270, 180]);
  orientation.angle = undefined;
  target.dispatchEvent(turn(1, 2, 3));
  assert.deepEqual(told(), [270], '-90 is 270');
  gyro.stop();
  orientation.dispatchEvent(new Event('change'));
  assert.deepEqual(told(), []);
});

test('without the event there is nothing to ask for', async () => {
  const gyro = new GyroInput();
  assert.deepEqual([GyroInput.isSupported(), GyroInput.needsPermission(), gyro.permissionState], [false, false, 'unsupported']);
  assert.equal(await gyro.requestPermission(), 'unsupported');
  assert.ok(GyroInput.isSupported({ DeviceOrientationEvent: class { } }));
});

test('where nobody has to be asked it is granted', async t => {
  stub(t, { DeviceOrientationEvent: class { } });
  const gyro = new GyroInput({ target: new EventTarget() });
  assert.deepEqual([GyroInput.isSupported(), GyroInput.needsPermission(), gyro.permissionState], [true, false, 'granted']);
  assert.equal(await gyro.requestPermission(), 'granted');
});

test('on iOS a started input listens as soon as the person allows it', async t => {
  const answer = deferred<'granted'>(), target = new EventTarget(), sink = new FakeSink();
  stub(t, { DeviceOrientationEvent: { requestPermission: () => answer.promise } });
  const gyro = new GyroInput({ target });
  assert.equal(gyro.permissionState, 'prompt');
  gyro.start(sink);
  const asked = gyro.requestPermission();
  assert.equal(gyro.permissionState, 'prompt');
  answer.resolve('granted');
  assert.deepEqual([await asked, gyro.permissionState], ['granted', 'granted']);
  target.dispatchEvent(turn(1, 2, 3));
  assert.equal(sink.take().length, 1, 'by one listener');
  gyro.stop();
  gyro.start(sink);
  target.dispatchEvent(turn(1, 2, 3));
  assert.equal(sink.take().length, 1, 'without asking again');
});

test('the listener is added anew once it is allowed, which Safari needs', async t => {
  const added: string[] = [], target = new EventTarget(), add = target.addEventListener.bind(target);
  target.addEventListener = (...args: Parameters<typeof add>) => { added.push(args[0]); add(...args); };
  stub(t, { DeviceOrientationEvent: { requestPermission: async () => 'granted' } });
  const gyro = new GyroInput({ target });
  gyro.start(new FakeSink());
  added.length = 0;
  await gyro.requestPermission();
  assert.ok(added.includes('deviceorientation'));
});

test('readings that come without a question show that it is allowed already', t => {
  const target = new EventTarget(), sink = new FakeSink();
  stub(t, { DeviceOrientationEvent: { requestPermission: async () => 'granted' } });
  const gyro = new GyroInput({ target });
  gyro.start(sink);
  target.dispatchEvent(turn(null, null, null));
  assert.equal(gyro.permissionState, 'prompt');
  target.dispatchEvent(turn(1, 2, 3));
  assert.deepEqual([gyro.permissionState, sink.take().length], ['granted', 1]);
});

test('an input that was stopped while the person was asked stays silent', async t => {
  const answer = deferred<'granted'>(), target = new EventTarget(), sink = new FakeSink();
  stub(t, { DeviceOrientationEvent: { requestPermission: () => answer.promise } });
  const gyro = new GyroInput({ target });
  gyro.start(sink);
  const asked = gyro.requestPermission();
  gyro.stop();
  answer.resolve('granted');
  await asked;
  target.dispatchEvent(turn(1, 2, 3));
  assert.deepEqual(sink.take(), []);
});

test('a refusal is final, a question outside a tap is not, and other errors are told', async t => {
  let ask = async (): Promise<string> => 'denied';
  stub(t, { DeviceOrientationEvent: { requestPermission: () => ask() } });
  const refused = new GyroInput(), early = new GyroInput();
  assert.deepEqual([await refused.requestPermission(), refused.permissionState], ['denied', 'denied']);
  ask = async () => { throw new DOMException('needs a gesture', 'NotAllowedError'); };
  assert.deepEqual([await early.requestPermission(), early.permissionState], ['denied', 'prompt']);
  ask = async () => 'prompt';
  assert.deepEqual([await early.requestPermission(), early.permissionState], ['denied', 'prompt'], 'Chrome');
  ask = async () => { throw new TypeError('broken'); };
  await assert.rejects(early.requestPermission(), /broken/);
});

test('the motion of the device goes along with its next reading, once', () => {
  const target = new EventTarget(), sink = new FakeSink(), gyro = new GyroInput({ target });
  gyro.start(sink);
  const told = () => sink.take().map(([, sample]) => {
    const { rotationRateDegPerSec, linearAcceleration } = sample as { rotationRateDegPerSec?: number; linearAcceleration?: number };
    return [rotationRateDegPerSec, linearAcceleration];
  });
  target.dispatchEvent(fakeEvent('devicemotion', { rotationRate: { alpha: 1, beta: 2, gamma: 2 }, acceleration: { x: 0, y: 0.3, z: 0.4 } }));
  assert.deepEqual(sink.take(), [], 'alone it says nothing of where the screen points');
  target.dispatchEvent(turn(1, 2, 3));
  target.dispatchEvent(turn(1, 2, 3));
  target.dispatchEvent(fakeEvent('devicemotion', { rotationRate: null, acceleration: { x: null, y: null, z: null } }));
  target.dispatchEvent(turn(1, 2, 3));
  assert.deepEqual(told(), [[3, 0.5], [undefined, undefined], [undefined, undefined]]);
});

test('iOS is asked for both within the tap, and without the motion the turn is enough', async t => {
  const asked: string[] = [], answer = deferred<'granted'>();
  t.mock.method(console, 'warn', () => { });
  const motion = { requestPermission: async (): Promise<string> => { asked.push('motion'); return 'granted'; } };
  stub(t, { DeviceOrientationEvent: { requestPermission: () => { asked.push('orientation'); return answer.promise; } }, DeviceMotionEvent: motion });
  const gyro = new GyroInput({ target: new EventTarget() }), request = gyro.requestPermission();
  assert.deepEqual(asked, ['orientation', 'motion'], 'before anything is awaited');
  answer.resolve('granted');
  assert.equal(await request, 'granted');
  motion.requestPermission = async () => 'denied';
  assert.equal(await gyro.requestPermission(), 'granted');
  motion.requestPermission = () => { throw new DOMException('no', 'NotAllowedError'); };
  assert.equal(await gyro.requestPermission(), 'granted');
});

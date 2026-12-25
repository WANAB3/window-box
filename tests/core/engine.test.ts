import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ConfigStore, engineNeedsSource, PRESETS, restOffsetY, WindowBoxEngine, type FrameState, type InputSink, type InputSource, type InputSourceKind,
} from '../../src/core/index.js';
import { close, closeVec, project } from './util.js';

const FRAME = 1000 / 60;
class FakeSource implements InputSource {
  log: string[] = [];
  sink: InputSink | null = null;
  constructor(readonly kind: InputSourceKind, private readonly fails = false) { }
  async start(sink: InputSink): Promise<void> {
    this.log.push('start');
    if (this.fails) throw new Error(`no ${this.kind}`);
    this.sink = sink;
  }
  stop(): void { this.log.push('stop'); this.sink = null; }
  dispose(): void { this.log.push('dispose'); }
}
/** Draws until `until` and hands out the last frame. */
function draw(engine: WindowBoxEngine, from: number, until: number, each: (ms: number) => void = () => { }, options = {}): FrameState {
  let state: FrameState | undefined;
  for (let ms = from; ms <= until; ms += FRAME) {
    each(ms);
    state = engine.frame({ nowMs: ms, ...options });
  }
  return state!;
}
const manual = { screen: { sizeMode: 'manual', widthMm: 344, heightMm: 194, tiltMode: 'fixed' } } as const;

test('from an attached input to the picture and back to idling, without a DOM', async () => {
  const engine = new WindowBoxEngine({ config: manual }), source = new FakeSource('external'), heard: FrameState[] = [];
  const stop = engine.subscribe(state => heard.push(state));
  assert.deepEqual([engine.frame({ nowMs: 0 }).seen, heard[0]!.activeSource, heard[0]!.rawEye], [false, 'idle', null]);
  await engine.attachSource(source);
  assert.deepEqual(source.log, []);
  await engine.start();
  const state = draw(engine, FRAME, 3000, ms => source.sink!.pushScreenEyes({ x: 60, y: -20, z: 450, timestampMs: ms }));
  assert.deepEqual([state.seen, state.activeSource, state.lightMultiplier], [true, 'external', 1]);
  closeVec(state.eye, [60, -20, 450], 0.5, 'eye');
  assert.deepEqual(state.rawEye, { x: 60, y: -20, z: 450 });
  assert.deepEqual([state.screenWidthMm, state.screenHeightMm], [344, 194]);
  // The upper right corner of the glass is that of the picture.
  const corner = project(state.projectionMatrix, project(state.viewMatrix, project(state.glassMatrix, { x: 172, y: 97, z: 0 })));
  close(corner.x, 1, 1e-4);
  close(corner.y, 1, 1e-4);
  close(Number(state.cssVars['--wb-eye-x']), state.eye.x, 1e-3);
  assert.equal(heard.at(-1), state);
  stop();
  engine.stop();
  assert.equal(engine.frame({ nowMs: 3001 }).seen, false);
  close(draw(engine, 3001, 9000).eye.z, 444, 1, 'the distance at rest');
  await engine.start();
  engine.dispose();
  assert.deepEqual(source.log, ['start', 'stop', 'start', 'stop', 'dispose']);
  assert.ok(heard.length < 200);
  await assert.rejects(engine.start(), /disposed/);
});

test('the lag is foreseen as measured or as set', () => {
  const engine = new WindowBoxEngine({ config: manual }), eye = { x: 0, y: 0, z: 400 };
  engine.setRenderLagMs(30, 50);
  engine.pushScreenEyes({ ...eye, timestampMs: 0 });
  assert.equal(engine.frame({ nowMs: 1 }).lookaheadMs, 30);
  engine.pushLost();
  engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: 10 });
  assert.equal(engine.frame({ nowMs: 11 }).lookaheadMs, 80);
  engine.setRenderLagMs(NaN);
  engine.config.update({ tracking: { predictionMs: 0 } });
  assert.equal(engine.frame({ nowMs: 12 }).lookaheadMs, 0);
});

test('a lag that was measured with the samples counts for the camera and for a host, before one that was told', () => {
  const engine = new WindowBoxEngine({ config: manual }), eye = { x: 0, y: 0, z: 400 };
  const external = (ms: number) => { engine.pushScreenEyes({ ...eye, timestampMs: ms }); return engine.frame({ nowMs: ms }).lookaheadMs; };
  const camera = (ms: number) => {
    engine.pushLost();
    engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: ms });
    return engine.frame({ nowMs: ms }).lookaheadMs;
  };
  engine.setRenderLagMs(30, 50);
  engine.setCalibratedSourceLagMs(25);
  assert.equal(engine.frame({ nowMs: 0 }).lookaheadMs, 30, 'nobody is seen');
  assert.deepEqual([external(1), camera(2)], [55, 55]);
  engine.setRenderLagMs(20, 50);
  engine.setCalibratedSourceLagMs(NaN);
  assert.deepEqual([external(3), camera(4)], [45, 45]);
  engine.setCalibratedSourceLagMs(0);
  assert.deepEqual([external(5), camera(6)], [20, 20]);
  engine.setCalibratedSourceLagMs(null);
  assert.deepEqual([external(7), camera(8)], [20, 70]);
  engine.pushLost();
  engine.pushScreenEyes({ ...eye, timestampMs: 9, source: 'pointer' });
  engine.setCalibratedSourceLagMs(25);
  assert.equal(engine.frame({ nowMs: 9 }).lookaheadMs, 20, 'a pointer has none');
});

test('eyes of the camera go through the rig, with the measured tilt', () => {
  const engine = new WindowBoxEngine({ config: { camera: { base: 'down', mountFrame: 'level', place: 'bottom', besideMm: 40 }, screen: { ...manual.screen, tiltMode: 'auto' } } });
  engine.pushGyro({ alpha: 0, beta: 0, gamma: 0, timestampMs: 0 });
  engine.pushCameraEyes({ rightEyeCamMm: { x: -21.5, y: -400, z: 300 }, leftEyeCamMm: { x: 41.5, y: -400, z: 300 }, timestampMs: 10 });
  closeVec(engine.frame({ nowMs: 10 }).rawEye!, [-10, -137 - 300, 400], 1e-9);
});

test('nonsense from an input changes nothing', () => {
  const engine = new WindowBoxEngine({ config: manual });
  for (const bad of [{ x: NaN, y: 0, z: 400 }, { x: 0, y: 0, z: 10 }, { x: 9e9, y: 0, z: 400 }, { x: 0, y: 0, z: 400, confidence: 0 }]) engine.pushScreenEyes(bad);
  engine.pushGyro({ alpha: NaN, beta: 0, gamma: 0 });
  engine.pushCameraEyes({ rightEyeCamMm: { x: NaN, y: 0, z: 1 }, leftEyeCamMm: { x: 0, y: 0, z: 1 } });
  engine.setMeasuredScreenSize(NaN, 3);
  const state = engine.frame();
  assert.equal(state.seen, false);
  assert.ok([state.eye.x, state.eye.y, state.eye.z, ...state.viewMatrix, ...state.projectionMatrix].every(Number.isFinite));
});

test('the tracking mode decides who moves the eye', () => {
  const eye = { x: 50, y: 0, z: 400 };
  const seen = (mode: 'auto' | 'camera' | 'gyro' | 'external' | 'pointer' | 'off' | 'camera+gyro') => {
    const active = (push: (engine: WindowBoxEngine) => void) => {
      const engine = new WindowBoxEngine({ config: { ...manual, tracking: { mode } } });
      push(engine);
      return engine.frame({ nowMs: 1 }).seen;
    };
    return [
      active(engine => engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: 0 })),
      active(engine => engine.pushGyro({ alpha: 0, beta: 90, gamma: 0, timestampMs: 0 })),
      active(engine => engine.pushScreenEyes({ ...eye, timestampMs: 0 })),
      active(engine => engine.pushScreenEyes({ ...eye, timestampMs: 0, source: 'pointer' })),
    ].map(Number).join('');
  };
  assert.deepEqual({
    auto: seen('auto'), both: seen('camera+gyro'), camera: seen('camera'), gyro: seen('gyro'), external: seen('external'), pointer: seen('pointer'), off: seen('off'),
  }, { auto: '1111', both: '1100', camera: '1000', gyro: '0100', external: '0010', pointer: '0001', off: '0000' });
});

test('the best input drives, and a lesser one takes over when it is lost or silent', () => {
  const engine = new WindowBoxEngine({ config: manual }), eye = { x: 0, y: 0, z: 400 };
  const camera = (ms: number) => engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: ms });
  const pointer = (ms: number) => engine.pushScreenEyes({ ...eye, source: 'pointer', timestampMs: ms });
  const active = (ms: number) => engine.frame({ nowMs: ms }).activeSource;
  pointer(0);
  assert.equal(active(0), 'pointer');
  camera(10);
  pointer(20);
  assert.equal(active(20), 'camera');
  engine.pushLost('pointer');
  assert.equal(active(21), 'camera');
  engine.pushLost('camera');
  pointer(30);
  assert.equal(active(30), 'pointer');
  camera(40);
  pointer(600);
  assert.equal(active(600), 'pointer');
  engine.config.update({ tracking: { mode: 'camera' } });
  assert.equal(active(601), 'idle');
});

test('the camera takes over from the gyroscope although its pictures come late', () => {
  const engine = new WindowBoxEngine({ config: PRESETS['phone-handheld'] }), eye = { x: 0, y: 0, z: 400 };
  for (let ms = 0; ms <= 100; ms += 10) engine.pushGyro({ alpha: 0, beta: 60, gamma: 0, timestampMs: ms });
  assert.equal(engine.frame({ nowMs: 100 }).activeSource, 'gyro');
  engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: 50 });
  assert.equal(engine.frame({ nowMs: 101 }).activeSource, 'camera+gyro');
});

test('on a phone a face that is not found for a moment leaves the eye where it is, and then the gyroscope takes over', () => {
  const engine = new WindowBoxEngine({ config: PRESETS['phone-handheld'] }), eye = { x: 100, y: -300, z: 400 };
  const gyro = (ms: number, beta = 60) => engine.pushGyro({ alpha: 0, beta, gamma: 0, timestampMs: ms });
  const camera = (ms: number) => { gyro(ms); engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: ms }); };
  const before = draw(engine, 0, 3000, camera).eye, far = ({ x, y, z }: typeof before) => Math.hypot(x - before.x, y - before.y, z - before.z);
  let furthest = 0;
  const watch = (state: FrameState) => { furthest = Math.max(furthest, far(state.eye)); };
  const stop = engine.subscribe(watch);
  engine.pushLost('camera');
  assert.deepEqual([draw(engine, 3017, 3600, gyro).activeSource, furthest < 0.1], ['idle', true], `held within ${furthest} mm`);
  assert.equal(draw(engine, 3617, 5000, camera).activeSource, 'camera+gyro');
  assert.ok(furthest < 1, `back within ${furthest} mm`);
  stop();
  engine.pushLost('camera');
  assert.equal(draw(engine, 5017, 6900, gyro).activeSource, 'idle');
  assert.equal(draw(engine, 6917, 7100, gyro).activeSource, 'gyro');
  // A camera that is turned off does not come back in a moment.
  draw(engine, 7117, 8000, camera);
  engine.pushLost('camera');
  engine.config.update({ tracking: { mode: 'gyro' } });
  assert.equal(draw(engine, 8017, 8040, gyro).activeSource, 'gyro');
});

test('the eye does not jump when the face is lost while the phone turns', () => {
  const engine = new WindowBoxEngine({ config: PRESETS['phone-handheld'] }), eye = { x: 0, y: -300, z: 400 };
  const gyro = (ms: number, beta: number) => engine.pushGyro({ alpha: 0, beta, gamma: 0, timestampMs: ms });
  draw(engine, 0, 3000, ms => { gyro(ms, 60); engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: ms }); });
  const before = draw(engine, 3017, 3400, ms => gyro(ms, 50)).eye;
  engine.pushLost('camera');
  const after = engine.frame({ nowMs: 3417 }).eye;
  closeVec(after, [before.x, before.y, before.z], 1, 'eye');
});

/** A phone at 60° whose camera has seen the eye for three seconds, and the picture of that. */
function handheld() {
  const engine = new WindowBoxEngine({ config: PRESETS['phone-handheld'] }), eye = { x: 40, y: 10, z: 420 };
  const gyro = (ms: number, beta = 60) => engine.pushGyro({ alpha: 0, beta, gamma: 0, timestampMs: ms });
  const camera = (ms: number, at = eye) => engine.pushScreenEyes({ ...at, source: 'camera', timestampMs: ms });
  const before = draw(engine, 0, 3000, ms => { gyro(ms); camera(ms); }).eye;
  closeVec(before, [40, 10, 420], 0.1, 'seen');
  return { engine, gyro, camera, before };
}
/** Where an eye that stays where it is on earth is before a screen that leans back by 10° less. */
const RAD_10 = Math.PI / 18;
const leaned = ({ x, y, z }: { x: number; y: number; z: number }): [number, number, number] =>
  [x, y * Math.cos(RAD_10) - z * Math.sin(RAD_10), y * Math.sin(RAD_10) + z * Math.cos(RAD_10)];

test('while the face is not found for a moment the eye goes on turning with the phone', () => {
  const { engine, gyro, camera, before } = handheld();
  engine.pushLost('camera');
  gyro(3010);
  closeVec(engine.frame({ nowMs: 3010 }).eye, [before.x, before.y, before.z], 0.005, 'at the loss');
  closeVec(draw(engine, 3017, 3500, gyro).eye, [before.x, before.y, before.z], 0.005, 'held still');

  // 10° within 0.2 s: no picture may go further than the phone has turned since the one before.
  let last = before, furthest = 0;
  const turned = draw(engine, 3517, 3800, ms => {
    gyro(ms, 60 - 10 * Math.min(1, (ms - 3500) / 200));
    const { eye } = engine.frame({ nowMs: ms });
    furthest = Math.max(furthest, Math.hypot(eye.x - last.x, eye.y - last.y, eye.z - last.z));
    last = eye;
  });
  assert.equal(turned.activeSource, 'idle');
  closeVec(turned.eye, leaned(before), 1.5, 'turned');
  closeVec(draw(engine, 3817, 4600, ms => gyro(ms, 50)).eye, leaned(before), 0.1, 'settled');
  assert.ok(furthest > 1 && furthest < 9, `${furthest} mm between two pictures`);

  // The face is found where the gyroscope has told that it is.
  const [x, y, z] = leaned({ x: 40, y: 10, z: 420 });
  gyro(4617, 50);
  camera(4617, { x, y, z });
  const found = engine.frame({ nowMs: 4617 });
  assert.equal(found.activeSource, 'camera+gyro');
  closeVec(found.eye, leaned(before), 0.1, 'found again');
});

test('the turn during a loss is kept when the gyroscope is turned off, and given up to recenter', () => {
  const off = handheld();
  off.engine.pushLost('camera');
  draw(off.engine, 3017, 4400, ms => off.gyro(ms, 50));
  off.engine.config.update({ tracking: { mode: 'camera' }, screen: { tiltMode: 'fixed' } });
  closeVec(off.engine.frame({ nowMs: 4417 }).eye, leaned(off.before), 0.1, 'without the gyroscope');

  const { engine, gyro } = handheld();
  engine.pushLost('camera');
  draw(engine, 3017, 3400, ms => gyro(ms, 50));
  engine.recenter();
  const state = draw(engine, 3417, 4900, ms => gyro(ms, 50));
  assert.equal(state.activeSource, 'gyro');
  closeVec({ ...state.eye, z: 0 }, [0, restOffsetY(40, 391), 0], 2, 'the middle');
});

test('a phone without a camera shows depth by its gyroscope', () => {
  const engine = new WindowBoxEngine({ config: { ...PRESETS['phone-handheld'], tracking: { mode: 'gyro', gyroRecenterSec: 0 } } });
  draw(engine, 0, 1000, ms => engine.pushGyro({ alpha: 0, beta: 60, gamma: 0, timestampMs: ms }));
  const state = draw(engine, 1017, 3000, ms => engine.pushGyro({ alpha: 0, beta: 50, gamma: 0, timestampMs: ms }));
  assert.equal(state.activeSource, 'gyro');
  close(state.tiltDeg, 40, 0.1, 'tilt');
  assert.ok(state.eye.y < -50 && Math.abs(state.eye.x) < 1, `below the middle: ${state.eye.y}`);
  engine.recenter();
  close(draw(engine, 3017, 6000, ms => engine.pushGyro({ alpha: 0, beta: 50, gamma: 0, timestampMs: ms })).eye.y, restOffsetY(40, 391), 1, 'recentered');
});

test('the tilt is measured, told by an input, or set', () => {
  const engine = new WindowBoxEngine({ config: { screen: { tiltMode: 'auto', tiltDeg: 20 } } });
  assert.equal(engine.frame({ nowMs: 0 }).tiltDeg, 20);
  engine.pushScreenEyes({ x: 0, y: 0, z: 400, tiltDeg: 50, timestampMs: 1 });
  const { tiltDeg } = engine.frame({ nowMs: 50 });
  assert.ok(tiltDeg > 20 && tiltDeg < 50, 'it does not jump');
  close(draw(engine, 60, 1500).tiltDeg, 50, 0.01);
  engine.config.update({ screen: { tiltMode: 'fixed' } });
  close(draw(engine, 1500, 3000).tiltDeg, 20, 0.01);
});

test('the size of the screen is measured, from its diagonal, or set, in the shape of the picture', () => {
  const size = (engine: WindowBoxEngine, viewportWidthPx?: number, viewportHeightPx?: number) => {
    const { screenWidthMm, screenHeightMm } = engine.frame({ nowMs: 0, viewportWidthPx, viewportHeightPx });
    return [screenWidthMm, screenHeightMm].map(Math.round);
  };
  const auto = new WindowBoxEngine();
  assert.deepEqual(size(auto), [344, 194]);
  assert.deepEqual(size(auto, 900, 1600), [194, 344]);
  auto.setMeasuredScreenSize(300, 200);
  assert.deepEqual(size(new WindowBoxEngine({ config: { screen: { sizeMode: 'diagonal', diagonalInches: 24 } } }), 1920, 1080), [531, 299]);
  assert.deepEqual(size(auto, 1000, 500), [400, 200]);
  assert.deepEqual(size(new WindowBoxEngine({ config: manual }), 500, 500), [344, 194]);
});

test('without a viewer reduced motion stands still, unless wandering was chosen', () => {
  const engine = new WindowBoxEngine({ config: manual });
  const moves = (reducedMotion: boolean) => engine.frame({ nowMs: 1000, reducedMotion }).eye.x !== engine.frame({ nowMs: 3000, reducedMotion }).eye.x;
  assert.deepEqual([moves(false), moves(true)], [true, false]);
  engine.config.update({ tracking: { idle: 'wander' } });
  assert.equal(moves(true), true);
  engine.config.update({ tracking: { idle: 'still' } });
  assert.equal(moves(false), false);
});

test('only the inputs that the settings need run', async () => {
  const store = new ConfigStore({ initial: { tracking: { mode: 'off' }, screen: { tiltMode: 'auto' } } }), engine = new WindowBoxEngine({ store });
  const camera = new FakeSource('camera'), gyro = new FakeSource('gyro');
  await engine.attachSource(camera);
  await engine.attachSource(gyro);
  await engine.start();
  assert.deepEqual([camera.log, gyro.log], [[], ['start']]);
  store.update({ tracking: { mode: 'camera' }, screen: { tiltMode: 'fixed' } });
  assert.deepEqual([camera.log, gyro.log], [['start'], ['start', 'stop']]);
  store.update({ tracking: { mode: 'off' } });
  assert.deepEqual(camera.log, ['start', 'stop']);
  const other = new FakeSource('camera');
  await engine.attachSource(other);
  assert.deepEqual([camera.log.at(-1), other.log], ['dispose', []]);
  engine.dispose();
  store.update({ tracking: { mode: 'auto' } });
  assert.deepEqual(other.log, ['dispose']);
});

test('an input that does not start is told and does not hold up the others', async () => {
  const errors: unknown[] = [], engine = new WindowBoxEngine({ onSourceError: (error, kind) => errors.push(kind, (error as Error).message) });
  const pointer = new FakeSource('pointer');
  await engine.attachSource(new FakeSource('camera', true));
  await engine.attachSource(pointer);
  await assert.rejects(engine.start(), /no camera/);
  assert.deepEqual(pointer.log, ['start']);
  // Changing a setting tries again.
  engine.config.update({ tracking: { mode: 'camera' } });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(errors, ['camera', 'no camera']);
});

test('a camera or a host that falls silent is gone after a while, a pointer that rests is not', () => {
  const eye = { x: 0, y: 0, z: 400 };
  const seen = (push: (engine: WindowBoxEngine) => void) => {
    const engine = new WindowBoxEngine({ config: manual });
    push(engine);
    return [3000, 3001].map(nowMs => engine.frame({ nowMs }).seen);
  };
  assert.deepEqual(seen(engine => engine.pushScreenEyes({ ...eye, timestampMs: 0 })), [true, false]);
  assert.deepEqual(seen(engine => engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: 0 })), [true, false]);
  assert.deepEqual(seen(engine => engine.pushScreenEyes({ ...eye, timestampMs: 0, source: 'pointer' })), [true, true]);
  assert.deepEqual(seen(engine => engine.pushGyro({ alpha: null, beta: 60, gamma: 0, timestampMs: 0 })), [true, true]);
});

test('the settings tell which inputs they need', () => {
  const needed = (config: typeof PRESETS.laptop) => (['camera', 'gyro', 'camera+gyro', 'external', 'pointer', 'idle'] as const).filter(kind => engineNeedsSource(config, kind));
  assert.deepEqual(needed(PRESETS.laptop), ['camera', 'camera+gyro']);
  assert.deepEqual(needed(PRESETS['phone-handheld']), ['camera', 'gyro', 'camera+gyro']);
  const store = new ConfigStore({ initial: { tracking: { mode: 'off' }, screen: { tiltMode: 'auto' } } });
  assert.deepEqual(needed(store.get()), ['gyro', 'camera+gyro'], 'for the tilt');
  store.update({ screen: { tiltMode: 'fixed' } });
  assert.deepEqual(needed(store.get()), []);
});

test('a light modulator hears of the light of every input and decides on that of the picture', () => {
  const engine = new WindowBoxEngine(), told: number[][] = [], modulator = (factor: number) => ({
    onFaceLight(atMs: number, light: number) { told.push([factor, atMs, light]); }, multiplierAt: (nowMs: number) => factor + nowMs / 1000,
  });
  const first = engine.setLightModulator(modulator(1));
  engine.pushScreenEyes({ x: 0, y: 0, z: 500, timestampMs: 10, light: 80 });
  engine.pushScreenEyes({ x: 0, y: 0, z: 500, timestampMs: 20 });
  engine.pushScreenEyes({ x: 0, y: 0, z: 500, timestampMs: 30, light: NaN });
  engine.pushCameraEyes({ rightEyeCamMm: { x: -31, y: 0, z: 500 }, leftEyeCamMm: { x: 31, y: 0, z: 500 }, timestampMs: 40, light: 90 });
  assert.deepEqual([told, engine.frame({ nowMs: 100 }).lightMultiplier], [[[1, 10, 80], [1, 40, 90]], 1.1]);
  const second = engine.setLightModulator(modulator(2));
  first();
  assert.equal(engine.frame({ nowMs: 0 }).lightMultiplier, 2, 'an old one cannot end a new one');
  second();
  assert.equal(engine.frame({ nowMs: 0 }).lightMultiplier, 1);
});

test('an input whose start failed is stopped too, since it may go on by itself', async () => {
  const log: string[] = [], engine = new WindowBoxEngine();
  await engine.attachSource({ kind: 'camera', async start() { log.push('start'); throw new Error('no'); }, stop() { log.push('stop'); } });
  await assert.rejects(engine.start());
  engine.config.update({ tracking: { mode: 'pointer' } });
  engine.stop();
  assert.deepEqual(log, ['start', 'stop']);
});

const spread = (list: number[]) => Math.max(...list) - Math.min(...list);

test('the hand that holds the phone trembles, and the picture does not, whether the camera sees that or only the sensor tells it', () => {
  const tremble = (ms: number) => 1.2 * Math.sin(2 * Math.PI * 6 * ms / 1000), RAD = Math.PI / 180, viewer = { x: 20, y: -20, z: 350 };
  for (const real of [true, false]) {
    const engine = new WindowBoxEngine({ config: { ...PRESETS['phone-handheld'], camera: { place: 'center' } } }), frames: FrameState[] = [];
    engine.setRenderLagMs(43, 0);
    draw(engine, 0, 6000, ms => {
      engine.pushGyro({ alpha: 0, beta: 45 + tremble(ms), gamma: 0, timestampMs: ms });
      // Before a screen whose upper edge comes nearer by the tremble.
      const turn = real ? tremble(ms) * RAD : 0, sin = Math.sin(turn), cos = Math.cos(turn);
      engine.pushScreenEyes({ x: viewer.x, y: viewer.y * cos + viewer.z * sin, z: viewer.z * cos - viewer.y * sin, source: 'camera', timestampMs: ms });
      if (ms > 3000) frames.push(engine.frame({ nowMs: ms }));
    });
    assert.deepEqual([...new Set(frames.map(({ posture, activeSource }) => `${posture} ${activeSource}`))], ['handheld camera+gyro']);
    assert.ok(spread(frames.map(({ tiltDeg }) => tiltDeg)) < 0.1);
    // As measured it goes to and fro by 14 mm.
    const eye = spread(frames.map(state => state.eye.y));
    assert.ok(eye < 1.2, `${real ? 'seen' : 'told'}: ${eye} mm`);
  }
});

test('a phone that is laid on the table becomes the lid of a box that is looked into from above', () => {
  const engine = new WindowBoxEngine({ config: PRESETS['phone-handheld'] });
  const beta = (ms: number) => ms < 1000 ? 50 + 0.4 * Math.sin(ms / 27) : Math.max(0, 50 * (1 - (ms - 1000) / 500));
  // Chrome tells nothing more once the phone lies still.
  const state = draw(engine, 0, 5000, ms => { if (ms < 1550) engine.pushGyro({ alpha: 0, beta: beta(ms), gamma: 0, timestampMs: ms }); }, { worldWindowHeight: 1 });
  assert.equal(state.posture, 'table');
  close(state.tiltDeg, 90, 0.05);
  // The glass looks up from above the head, and the eye is above it at the lower edge.
  closeVec({ x: state.glassMatrix[8]!, y: state.glassMatrix[9]!, z: state.glassMatrix[10]! }, [0, 1, 0], 2e-3);
  closeVec({ x: state.glassMatrix[12]!, y: state.glassMatrix[13]!, z: state.glassMatrix[14]! }, [0, 1.06, -0.32], 2e-3);
  assert.ok(state.eye.y < -90 && state.eye.y > -140 && state.eye.z > 300, `${state.eye.y} ${state.eye.z}`);
  // Once the camera sees them, also straight above.
  const seen = draw(engine, 5017, 8000, ms => engine.pushScreenEyes({ x: 0, y: 0, z: 420, source: 'camera', timestampMs: ms }));
  closeVec(seen.eye, [0, 0, 420], 0.5);
});

test('AR moves the window through the room, from picture to picture of the camera and without it', () => {
  const still = { tracking: { idle: 'still', gyroRecenterSec: 0 }, screen: manual.screen } as const;
  const engine = new WindowBoxEngine({ config: still }), rest = engine.frame({ nowMs: 0 });
  assert.deepEqual([rest.worldPositionMm, rest.posture, rest.ambientLight], [null, 'unknown', null]);
  engine.pushWorldPose({ positionMm: { x: 500, y: 100, z: 0 }, timestampMs: 1, ambientLight: 0.8 });
  engine.pushWorldPose({ positionMm: { x: 540, y: 100, z: -10 }, timestampMs: 2 });
  const moved = engine.frame({ nowMs: 10 });
  assert.deepEqual([moved.worldPositionMm, moved.ambientLight, moved.seen], [{ x: 40, y: 0, z: -10 }, 0.8, false]);
  closeVec(moved.eye, [rest.eye.x - 40, rest.eye.y, rest.eye.z + 10], 1e-6, 'without a camera');
  assert.equal(rest.screenShiftMm, null);
  closeVec(moved.screenShiftMm!, [40, 0, -10], 1e-6, 'in the screen frame');
  engine.recenter();
  const middle = engine.frame({ nowMs: 20 });
  assert.deepEqual(middle.worldPositionMm, { x: 0, y: 0, z: 0 });
  closeVec(middle.eye, [rest.eye.x, rest.eye.y, rest.eye.z], 1e-6, 'recentered');

  // The viewer stays where they are while the device goes to the right at 100 mm/s; the camera tells it every 100 ms.
  let worst = 0;
  engine.setRenderLagMs(0, 0);
  draw(engine, 100, 4000, ms => {
    const x = Math.max(0, ms - 2000) * 0.1;
    engine.pushWorldPose({ positionMm: { x: 540 + x, y: 100, z: -10 }, timestampMs: ms });
    if (Math.round(ms / FRAME) % 6 === 0) engine.pushScreenEyes({ x: 30 - x, y: 0, z: 400, source: 'camera', timestampMs: ms });
    if (ms > 1500) worst = Math.max(worst, Math.abs(engine.frame({ nowMs: ms }).eye.x - (30 - x)));
  });
  assert.ok(worst < 5, `off by ${worst} mm`);
});

test('the window moves in the screen frame, whatever the heading of the world of AR', () => {
  const engine = new WindowBoxEngine({ config: { tracking: { idle: 'still', gyroRecenterSec: 0 } } });
  // Turned to the left by a quarter, its right is the world's -z.
  const quaternion = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
  engine.pushWorldPose({ positionMm: { x: 0, y: 0, z: 0 }, quaternion, timestampMs: 1 });
  engine.pushWorldPose({ positionMm: { x: 0, y: 5, z: -30 }, quaternion, timestampMs: 2 });
  closeVec(engine.frame({ nowMs: 3 }).screenShiftMm!, [30, 5, 0], 1e-6);
});

test('the glass is level with gravity while the phone is rolled, unless its tilt is set by hand', () => {
  const engine = new WindowBoxEngine({ config: PRESETS['phone-handheld'] }), r = 20 * Math.PI / 180, t = 15 * Math.PI / 180;
  const up = { x: Math.sin(r) * Math.cos(t), y: Math.cos(r) * Math.cos(t), z: Math.sin(t) };
  const beta = Math.asin(up.y) * 180 / Math.PI, gamma = Math.atan2(-up.x, up.z) * 180 / Math.PI;
  const push = (ms: number) => engine.pushGyro({ alpha: 0, beta, gamma, timestampMs: ms });
  const { rollDeg, tiltDeg, glassMatrix: m } = draw(engine, 0, 1000, push);
  close(rollDeg, 20, 0.01);
  close(tiltDeg, 15, 0.01);
  closeVec({ x: m[0]! * up.x + m[4]! * up.y + m[8]! * up.z, y: m[1]! * up.x + m[5]! * up.y + m[9]! * up.z, z: m[2]! * up.x + m[6]! * up.y + m[10]! * up.z }, [0, 1, 0], 1e-3);
  engine.config.update({ screen: { tiltMode: 'fixed' } });
  close(draw(engine, 1017, 2000, push).rollDeg, 0, 0.01);
});

test('without a turn AR counts by the tilt, and with one by that', () => {
  const eyeAfter = (pose: object, tiltDeg: number) => {
    const engine = new WindowBoxEngine({ config: { tracking: { idle: 'still', mode: 'camera' }, screen: { ...manual.screen, tiltDeg } } });
    const before = engine.frame({ nowMs: 0 }).eye;
    engine.pushWorldPose({ positionMm: { x: 0, y: 0, z: 0 }, ...pose, timestampMs: 1 });
    engine.pushWorldPose({ positionMm: { x: 10, y: 20, z: 0 }, ...pose, timestampMs: 2 });
    const { eye } = engine.frame({ nowMs: 3 });
    return { x: eye.x - before.x, y: eye.y - before.y, z: eye.z - before.z };
  };
  // A phone that is lifted off the table comes nearer to the eye.
  closeVec(eyeAfter({}, 90), [-10, 0, -20], 1e-6);
  closeVec(eyeAfter({}, 0), [-10, -20, 0], 1e-6);
  // Turned to the left by a quarter in that world, its right is the world's -z.
  closeVec(eyeAfter({ quaternion: { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 } }, 0), [0, -20, -10], 1e-6);
});

test('what AR tells of the tilt and the posture counts before the gyroscope, for as long as it tells it', () => {
  const engine = new WindowBoxEngine({ config: PRESETS['phone-handheld'] });
  const gyro = (ms: number) => engine.pushGyro({ alpha: 0, beta: 40 + 2 * Math.sin(ms / 25), gamma: 0, timestampMs: ms });
  const told = draw(engine, 0, 2000, ms => { gyro(ms); engine.pushWorldPose({ tiltDeg: 88, posture: 'table', timestampMs: ms }); });
  assert.equal(told.posture, 'table');
  close(told.tiltDeg, 88, 0.1);
  const alone = draw(engine, 2017, 8000, gyro);
  assert.equal(alone.posture, 'handheld');
  close(alone.tiltDeg, 50, 0.6);
  // The turn alone also tells both.
  const world = new WindowBoxEngine({ config: PRESETS['phone-handheld'] }), lying = { x: -Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
  const state = draw(world, 0, 1000, ms => world.pushWorldPose({ quaternion: lying, timestampMs: ms }));
  assert.deepEqual([state.posture, state.activeSource], ['table', 'gyro']);
  close(state.tiltDeg, 90, 1e-3);
  for (const pose of [{ positionMm: { x: NaN, y: 0, z: 0 } }, { quaternion: { x: 0, y: 0, z: 0, w: 0 } }, { tiltDeg: NaN, ambientLight: NaN }]) world.pushWorldPose({ ...pose, timestampMs: 1100 });
  const after = world.frame({ nowMs: 1100 });
  assert.deepEqual([after.worldPositionMm, after.ambientLight, Number.isFinite(after.eye.x), Math.round(after.tiltDeg)], [null, null, true, 90]);
});

test('with a camera alone, a screen that was turned over does not wait for a viewer who was seen before', () => {
  const eye = { x: -200, y: 0, z: 400 }, view = { viewportWidthPx: 400, viewportHeightPx: 800 };
  const lost = (turned: boolean) => {
    const engine = new WindowBoxEngine({ config: { tracking: { mode: 'camera', idle: 'still' }, screen: { tiltMode: 'fixed' }, camera: { place: 'center' } } });
    draw(engine, 0, 1000, ms => engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: ms, screenOrientationAngle: 0 }), view);
    engine.pushLost('camera');
    return { engine, state: draw(engine, 1017, 2500, () => { }, turned ? { viewportWidthPx: 800, viewportHeightPx: 400 } : view) };
  };
  close(lost(false).state.eye.x, 200, 1, 'it waits');
  assert.ok(lost(true).state.eye.x < 60, 'it goes back');
  // Half a turn does not change the shape. The next picture tells it.
  const { engine } = lost(false), other = { x: 200, y: 0, z: 400 };
  engine.pushCameraEyes({ rightEyeCamMm: other, leftEyeCamMm: other, timestampMs: 2600, screenOrientationAngle: 180 });
  assert.equal(engine.frame({ nowMs: 2600, ...view }).seen, true);
});

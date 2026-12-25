import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { ConfigStore, WindowBoxEngine } from '../../src/core/index.js';
import { RIGID_FACE } from '../../src/core/face.js';
import { CameraInput, DeviceInput, type CameraInputOptions, type FaceLandmark, type FaceLandmarkDetector } from '../../src/inputs/index.js';
import { close, closeVec, randoms, turnedAway } from '../core/util.js';
import { deferred, fakeCaches, FakeSink, settle, stub } from './util.js';

const WIDTH = 640, HEIGHT = 480, FOV = 67;

/** A face straight before the camera, 10 times as many millimetres as the canonical face has centimetres. */
function faceAt(distanceMm: number): FaceLandmark[] {
  const focal = WIDTH / 2 / Math.tan(FOV * Math.PI / 360), landmarks: FaceLandmark[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  for (const [index, [x, y, z]] of RIGID_FACE) {
    const depth = distanceMm - z * 10;
    landmarks[index] = { x: 0.5 + x * 10 / depth * focal / WIDTH, y: 0.5 - y * 10 / depth * focal / HEIGHT };
  }
  return landmarks;
}

class FakeTrack {
  label = '';
  stopped = false;
  readyState: MediaStreamTrackState = 'live';
  onended: (() => void) | null = null;
  stop(): void { this.stopped = true; }
}

class FakeDetector implements FaceLandmarkDetector {
  answer: ReturnType<FaceLandmarkDetector['detect']> = null;
  stamps: number[] = [];
  disposed = 0;
  detect(_: unknown, timestampMs: number) { this.stamps.push(timestampMs); return this.answer; }
  dispose(): void { this.disposed++; }
}

/** A camera whose pictures come when `show` is called. */
function rig(options: CameraInputOptions = {}, label = '') {
  const tracks: FakeTrack[] = [], asked: MediaStreamConstraints[] = [], detector = new FakeDetector(), sink = new FakeSink();
  const video = { videoWidth: WIDTH, videoHeight: HEIGHT, srcObject: null, async play() { } };
  let waiting: ((nowMs: number, metadata?: { captureTime?: number }) => void) | null = null;
  const devices: Pick<MediaDevices, 'getUserMedia'> = {
    async getUserMedia(constraints) {
      asked.push(constraints!);
      const track = Object.assign(new FakeTrack(), { label });
      tracks.push(track);
      return { getTracks: () => [track] } as unknown as MediaStream;
    },
  };
  const camera = new CameraInput({
    mediaDevices: devices, detector, createVideo: () => video as unknown as HTMLVideoElement,
    scheduleFrame(_, callback) {
      waiting = callback;
      return () => { waiting = null; };
    },
    ...options,
  });
  return {
    camera, devices, tracks, asked, detector, sink, video,
    get waits() { return waiting !== null; },
    async show(nowMs: number, metadata?: { captureTime?: number }) {
      const callback = waiting;
      waiting = null;
      callback?.(nowMs, metadata);
      await settle();
    },
  };
}

/** One picture that is not understood is no failure yet. */
async function breakDetector(r: ReturnType<typeof rig>): Promise<void> {
  r.detector.answer = Promise.reject(new Error('broken'));
  for (let ms = 1; ms <= 4; ms++) await r.show(ms);
  r.detector.answer = null;
}

test('landmarks become the eyes in the camera frame', async () => {
  const r = rig();
  await r.camera.start(r.sink);
  assert.deepEqual(r.asked, [{ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } } }]);
  assert.ok(r.camera.activeStream);
  r.detector.answer = faceAt(500);
  await r.show(1000);
  const [call, ...others] = r.sink.take();
  assert.equal(others.length, 0);
  assert.ok(call![0] === 'pushCameraEyes');
  const { rightEyeCamMm: right, leftEyeCamMm: left, ...rest } = call![1];
  assert.deepEqual(rest, { timestampMs: 1000, pictureUpright: true });
  close(left.x - right.x, 63, 0.1, 'between the eyes');
  assert.ok(right.x < 0, 'the right eye is on the left of an unmirrored picture');
  // The corners of the eyes are 32 and 38 mm before the middle of the face.
  close(right.z, 465, 1, 'distance');
});

test('a viewer who looks away stays at the same distance, also when the head seems to shrink for a moment', async () => {
  const r = rig();
  await r.camera.start(r.sink);
  const middle = async (ms: number, landmarks: FaceLandmark[]) => {
    r.detector.answer = { landmarks };
    await r.show(ms);
    const [call] = r.sink.take();
    assert.ok(call![0] === 'pushCameraEyes');
    const { rightEyeCamMm: a, leftEyeCamMm: b } = call![1];
    close(b.x - a.x, 63, 45, 'the eyes stay apart');
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
  };
  const smaller = (landmarks: FaceLandmark[]) => landmarks.map(({ x, y, z }) => ({ x: 0.5 + (x - 0.5) * 0.7, y: 0.5 + (y - 0.5) * 0.7, z: z! * 0.7 }));
  let ms = 0;
  for (let yaw = 0; yaw <= 60; yaw += 2) close((await middle(ms += 16, turnedAway(yaw, 0).landmarks)).z, 400, 18, `at ${yaw}°`);
  // It would be 170 mm further away.
  for (let i = 0; i < 6; i++) close((await middle(ms += 16, smaller(turnedAway(60, 0).landmarks))).z, 400, 25, `shrunk, picture ${i}`);
  for (let yaw = 60; yaw >= 0; yaw -= 2) close((await middle(ms += 16, turnedAway(yaw, 0).landmarks)).z, 400, 25, `back at ${yaw}°`);
  closeVec(await middle(ms += 16, turnedAway(0, 0).landmarks), [0, -6.2, 400], 0.5, 'looking here again');
  // Whoever looks here is believed at once.
  close((await middle(ms += 16, smaller(turnedAway(0, 0).landmarks))).z, 400 / 0.7, 15);
});

test('the settings are read at each picture', async () => {
  const config = new ConfigStore(), r = rig({ config });
  await r.camera.start(r.sink);
  r.detector.answer = faceAt(500);
  await r.show(1);
  config.update({ tracking: { ipdMm: 70 }, camera: { base: 'down' } });
  await r.show(2);
  const [before, after] = r.sink.take().map(call => { assert.ok(call[0] === 'pushCameraEyes'); return call[1]; });
  close(after!.rightEyeCamMm.z / before!.rightEyeCamMm.z, 70 / 63, 1e-3);
  assert.deepEqual([before!.pictureUpright, after!.pictureUpright], [true, false]);
});

test('the open camera tells which iPad it is, and a known device its field of view', async () => {
  const known = { userAgent: 'iPad', screenWidthPt: 820, screenHeightPt: 1180, devicePixelRatio: 2 };
  for (const [label, place, confidence] of [
    ['Landscape Ultra Wide Camera', 'right', 'exact'], ['FaceTime HD Camera', 'top', 'exact'],
    ['Front Camera', 'right', 'ambiguous'], ['', 'right', 'ambiguous'],
  ] as const) {
    const device = new DeviceInput(known), r = rig({ device }, label);
    await r.camera.start(r.sink);
    assert.deepEqual([device.profile!.camera.place, device.profile!.confidence], [place, confidence], label);
    r.camera.dispose();
  }
  const distance = async (device?: DeviceInput, config?: ConfigStore) => {
    const r = rig({ device, config });
    await r.camera.start(r.sink);
    r.detector.answer = faceAt(500);
    await r.show(1);
    const [call] = r.sink.take();
    assert.ok(call![0] === 'pushCameraEyes');
    return call![1].rightEyeCamMm.z;
  };
  const focal = (deg: number) => 1 / Math.tan(deg * Math.PI / 360), plain = await distance();
  close(await distance(new DeviceInput(known)) / plain, focal(70) / focal(67), 1e-2, 'that of the device');
  close(await distance(new DeviceInput(known), new ConfigStore({ initial: { camera: { fovDeg: 80 } } })) / plain, focal(80) / focal(67), 1e-2, 'that of the person');
  close(await distance(new DeviceInput(known), new ConfigStore({ initial: { camera: { place: 'left' } } })) / plain, 1, 1e-9, 'another camera');
});

test('options reach the browser and the sink', async t => {
  stub(t, { screen: { orientation: { angle: 90 } } });
  const r = rig({ pictureUpright: false, cameraLagMs: 25, videoConstraints: { deviceId: 'second', frameRate: 30 } });
  const engine = new WindowBoxEngine();
  await r.camera.start(r.sink);
  assert.deepEqual(r.asked[0]!.video, { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: 30, deviceId: 'second' });
  r.detector.answer = faceAt(500);
  await r.show(1);
  const eyes = r.sink.calls[1]!;
  assert.ok(eyes[0] === 'pushCameraEyes');
  assert.deepEqual([eyes[1].pictureUpright, eyes[1].screenOrientationAngle], [false, 90]);
  await engine.attachSource(r.camera);
  await engine.start();
  engine.setRenderLagMs(50);
  await r.camera.start(engine);
  await r.show(10);
  assert.equal(engine.frame({ nowMs: 11 }).lookaheadMs, 75, 'the lag of the screen stays');
});

test('the stamp is the time of the capture if the browser tells one of its own clock', async () => {
  const r = rig();
  await r.camera.start(r.sink);
  await r.show(1000, { captureTime: 980 });
  await r.show(1016, { captureTime: 980 });
  await r.show(1033, { captureTime: 5 });
  await r.show(1050, { captureTime: 99999 });
  await r.show(1066, { captureTime: 1078 });
  assert.deepEqual(r.detector.stamps, [980, 1033, 1050, 1078], 'the same picture is not looked at twice');
});

test('the viewer is lost once, after a while without a face', async () => {
  const r = rig();
  await r.camera.start(r.sink);
  await r.show(0);
  await r.show(1000);
  assert.deepEqual(r.sink.take(), [], 'nobody was there');
  r.detector.answer = faceAt(500);
  await r.show(1100);
  r.sink.take();
  r.detector.answer = [];
  await r.show(1499);
  assert.deepEqual(r.sink.take(), []);
  await r.show(1500);
  await r.show(2500);
  assert.deepEqual(r.sink.take(), [['pushLost', 'camera']]);
});

test('a picture without a size waits for the next', async () => {
  const r = rig();
  await r.camera.start(r.sink);
  r.video.videoWidth = 0;
  await r.show(1);
  assert.deepEqual(r.detector.stamps, []);
  assert.ok(r.waits);
});

test('a stop turns the camera off, and it can be started again', async () => {
  const made: FakeDetector[] = [], r = rig({ detector: async () => { made.push(new FakeDetector()); return made.at(-1)!; } });
  await r.camera.start(r.sink);
  r.camera.stop();
  assert.deepEqual([r.tracks[0]!.stopped, made[0]!.disposed, r.waits, r.camera.activeStream, r.video.srcObject], [true, 1, false, null, null]);
  await r.camera.start(r.sink);
  made[1]!.answer = faceAt(400);
  await r.show(1);
  assert.equal(r.sink.take().length, 1);
  r.camera.dispose();
  assert.ok(r.tracks[1]!.stopped);
});

test('a detector that was handed in is not disposed of', async () => {
  const r = rig();
  await r.camera.start(r.sink);
  r.camera.dispose();
  assert.equal(r.detector.disposed, 0);
});

test('a stop while the person is asked lets go of the camera that comes later', async () => {
  const stream = deferred<MediaStream>(), track = new FakeTrack(), made: FakeDetector[] = [];
  const r = rig({ mediaDevices: { getUserMedia: () => stream.promise }, detector: async () => { made.push(new FakeDetector()); return made.at(-1)!; } });
  const started = r.camera.start(r.sink);
  r.camera.stop();
  stream.resolve({ getTracks: () => [track] } as unknown as MediaStream);
  await started;
  assert.deepEqual([track.stopped, made.length, r.camera.activeStream, r.waits], [true, 0, null, false]);
});

test('a stop while the detector loads turns the camera off at once and disposes of the detector', async () => {
  const loading = deferred<FaceLandmarkDetector>(), r = rig({ detector: () => loading.promise });
  const started = r.camera.start(r.sink);
  await settle();
  assert.equal(r.tracks[0]!.stopped, false);
  r.camera.stop();
  assert.ok(r.tracks[0]!.stopped);
  loading.resolve(r.detector);
  await started;
  assert.deepEqual([r.detector.disposed, r.waits], [1, false]);
});

test('a start that replaces another while the person is asked takes over its question', async () => {
  const stream = deferred<MediaStream>(), track = new FakeTrack();
  let asked = 0;
  const r = rig({ mediaDevices: { getUserMedia: () => { asked++; return stream.promise; } } });
  const first = r.camera.start(r.sink);
  r.camera.stop();
  const second = r.camera.start(r.sink);
  stream.resolve({ getTracks: () => [track] } as unknown as MediaStream);
  await Promise.all([first, second]);
  assert.deepEqual([asked, track.stopped, r.waits, r.camera.state], [1, false, true, 'running']);
});

test('a start that fails turns the camera off and says why, unless it was cancelled', async () => {
  const r = rig({ detector: async () => { throw new Error('no model'); } });
  await assert.rejects(r.camera.start(r.sink), /no model/);
  assert.deepEqual([r.tracks[0]!.stopped, r.camera.activeStream], [true, null]);
  const answer = deferred<MediaStream>(), cancelled = rig({ mediaDevices: { getUserMedia: () => answer.promise } });
  const started = cancelled.camera.start(cancelled.sink);
  cancelled.camera.stop();
  answer.reject(new DOMException('no', 'NotAllowedError'));
  await started;
});

test('a detector at work is disposed of when it has answered, and its answer is dropped', async () => {
  const answer = deferred<FaceLandmark[] | null>(), detector = new FakeDetector(), r = rig({ detector: async () => detector });
  await r.camera.start(r.sink);
  detector.answer = answer.promise;
  await r.show(1);
  r.camera.stop();
  assert.equal(detector.disposed, 0);
  answer.resolve(faceAt(500));
  await settle();
  assert.deepEqual([detector.disposed, r.sink.take(), r.waits], [1, [], false]);
});

test('a few pictures that the detector fails at are passed over, unless the camera is gone', async t => {
  t.mock.method(console, 'warn', () => { });
  const errors: unknown[] = [], r = rig({ onError: error => errors.push(error) });
  await r.camera.start(r.sink);
  let ms = 0;
  for (let round = 0; round < 3; round++) {
    r.detector.answer = Promise.reject(new Error('hiccup'));
    for (let i = 0; i < 3; i++) await r.show(++ms);
    r.detector.answer = faceAt(500);
    await r.show(++ms);
  }
  assert.deepEqual([errors, r.sink.take().map(([call]) => call), r.camera.state], [[], Array(3).fill('pushCameraEyes'), 'running']);
  r.tracks[0]!.readyState = 'ended';
  r.detector.answer = Promise.reject(new Error('gone'));
  await r.show(++ms);
  assert.deepEqual([errors.length, r.camera.state], [1, 'failed']);
});

test('the detector is told whole milliseconds that always grow, and the sink the exact time', async () => {
  const r = rig();
  await r.camera.start(r.sink);
  r.detector.answer = faceAt(500);
  for (const ms of [1000.9, 1001.2, 1001.6, 1001.9, 1030.5]) await r.show(ms);
  assert.deepEqual(r.detector.stamps, [1000, 1001, 1002, 1003, 1030]);
  assert.deepEqual(r.sink.take().map(call => call[0] === 'pushCameraEyes' && call[1].timestampMs), [1000.9, 1001.2, 1001.6, 1001.9, 1030.5]);
});

test('the landmarks are told for a preview', async () => {
  const told: (number | null)[] = [], r = rig({ onLandmarks: landmarks => told.push(landmarks && landmarks.length) });
  await r.camera.start(r.sink);
  for (const [ms, answer] of [[1, faceAt(500)], [2, []], [3, null]] as const) {
    r.detector.answer = answer as FaceLandmark[] | null;
    await r.show(ms);
  }
  assert.deepEqual(told, [478, null, null]);
});

test('the video plays while the detector still loads, and pictures are looked at once it has a size', async () => {
  const loading = deferred<FaceLandmarkDetector>(), heard = new Map<string, () => void>();
  let played = 0;
  const video = { videoWidth: 0, videoHeight: 0, srcObject: null, async play() { played++; }, addEventListener(type: string, listener: () => void) { heard.set(type, listener); } };
  const r = rig({ detector: () => loading.promise, createVideo: () => video as unknown as HTMLVideoElement }), started = r.camera.start(r.sink);
  await settle();
  assert.deepEqual([played, video.srcObject === r.camera.activeStream, r.camera.state], [1, true, 'opening']);
  loading.resolve(r.detector);
  await settle();
  assert.deepEqual([r.camera.state, r.waits], ['opening', false]);
  video.videoWidth = WIDTH;
  heard.get('loadeddata')!();
  await started;
  assert.deepEqual([r.camera.state, r.waits], ['running', true]);
  r.camera.stop();
  video.videoWidth = 0;
  const again = r.camera.start(r.sink);
  await settle();
  r.camera.stop();
  await again;
  assert.equal(r.camera.state, 'stopped', 'a stop does not wait for a picture');
});

test('a detector that loads after its video was stopped is disposed of', async () => {
  const loading = deferred<FaceLandmarkDetector>(), playing = deferred<void>();
  const r = rig({ detector: () => loading.promise, createVideo: () => ({ videoWidth: WIDTH, play: () => playing.promise }) as unknown as HTMLVideoElement });
  const started = r.camera.start(r.sink);
  await settle();
  r.camera.stop();
  playing.reject(new DOMException('interrupted', 'AbortError'));
  await started;
  loading.resolve(r.detector);
  await settle();
  assert.equal(r.detector.disposed, 1);
});

test('its own video is in the page as long as the camera is on', async t => {
  const inPage: object[] = [], attributes: string[] = [];
  const video = {
    videoWidth: WIDTH, videoHeight: HEIGHT, style: { cssText: '' }, async play() { },
    setAttribute(name: string) { attributes.push(name); }, remove() { inPage.splice(inPage.indexOf(video), 1); },
  };
  stub(t, { document: { createElement: () => video, body: { append: (element: object) => inPage.push(element) } } });
  const r = rig({ createVideo: undefined });
  await r.camera.start(r.sink);
  assert.deepEqual(inPage, [video]);
  assert.ok(attributes.includes('playsinline') && attributes.includes('muted'));
  r.camera.stop();
  assert.deepEqual(inPage, []);
});

test('a detector that breaks and a camera that is unplugged end the input', async () => {
  for (const breaks of [
    breakDetector,
    async (r: ReturnType<typeof rig>) => { r.tracks[0]!.onended!(); },
  ]) {
    const errors: unknown[] = [], r = rig({ onError: error => errors.push(error) });
    await r.camera.start(r.sink);
    await breaks(r);
    assert.deepEqual([errors.length, r.sink.take(), r.tracks[0]!.stopped, r.waits], [1, [['pushLost', 'camera']], true, false]);
  }
});

test('asking for permission does not keep the camera', async () => {
  const r = rig();
  assert.equal(await r.camera.requestPermission(), 'granted');
  assert.ok(r.tracks[0]!.stopped);
  await r.camera.start(r.sink);
  assert.equal(await r.camera.requestPermission(), 'granted');
  assert.equal(r.asked.length, 2, 'a running camera needs no question');
  const failing = (name: string) => rig({ mediaDevices: { getUserMedia: async () => { throw new DOMException('no', name); } } }).camera.requestPermission();
  assert.equal(await failing('NotAllowedError'), 'denied');
  assert.equal(await failing('NotFoundError'), 'unsupported');
  await assert.rejects(failing('NotReadableError'));
});

test('without camera access it is unsupported, and a start says so', async t => {
  stub(t, { navigator: {} });
  const camera = new CameraInput();
  assert.equal(await camera.requestPermission(), 'unsupported');
  await assert.rejects(camera.start(new FakeSink()), /HTTPS/);
});

test('without another scheduler it follows the pictures of the video, or the frames of the page', async t => {
  const detector = new FakeDetector();
  const start = async (video: object) => {
    const playing = Object.assign(video, { videoWidth: 1, videoHeight: 1, async play() { } }) as unknown as HTMLVideoElement;
    const { camera } = rig({ scheduleFrame: undefined, detector, createVideo: () => playing });
    await camera.start(new FakeSink());
    return camera;
  };
  const cancelled: number[] = [];
  let waiting!: (nowMs: number) => void;
  const own = await start({ requestVideoFrameCallback(callback: typeof waiting) { waiting = callback; return 7; }, cancelVideoFrameCallback(id: number) { cancelled.push(id); } });
  waiting(5);
  await settle();
  own.stop();
  assert.deepEqual([detector.stamps, cancelled], [[5], [7]]);

  stub(t, { requestAnimationFrame(callback: typeof waiting) { waiting = callback; return 9; }, cancelAnimationFrame(id: number) { cancelled.push(id); } });
  const video = { currentTime: 1 }, shared = await start(video);
  waiting(20);
  await settle();
  assert.deepEqual(detector.stamps, [5], 'still the same picture');
  video.currentTime = 2;
  waiting(36);
  await settle();
  assert.deepEqual(detector.stamps, [5, 36]);
  shared.stop();
  assert.deepEqual(cancelled, [7, 9]);
});

test('the brightness of the face goes along when it is asked for', async t => {
  const drawn: number[][] = [];
  class Canvas {
    getContext() {
      return {
        drawImage: (_: unknown, ...box: number[]) => { drawn.push(box); },
        getImageData: () => ({ data: new Uint8ClampedArray(16 * 16 * 4).fill(100) }),
      };
    }
  }
  stub(t, { OffscreenCanvas: Canvas });
  const r = rig({ measureLight: true });
  await r.camera.start(r.sink);
  r.detector.answer = faceAt(500);
  await r.show(1);
  const [call] = r.sink.take();
  assert.ok(call![0] === 'pushCameraEyes');
  close(call![1].light!, 100, 1e-6);
  const [left, top, width, height] = drawn[0]!;
  assert.ok(left! > 0 && top! > 0 && left! + width! < WIDTH && top! + height! < HEIGHT);
});

test('a camera that fails while it runs waits for the next request, which starts it again', async () => {
  for (const breaks of [
    breakDetector,
    async (r: ReturnType<typeof rig>) => { r.tracks[0]!.onended!(); },
  ]) {
    const errors: unknown[] = [], r = rig({ onError: error => errors.push([error, r.camera.needsPermission]) });
    await r.camera.start(r.sink);
    await breaks(r);
    assert.deepEqual([errors.length, r.camera.needsPermission, r.camera.activeStream], [1, true, null]);
    assert.equal((errors[0] as unknown[])[1], true, 'already when it is told');
    assert.equal(await r.camera.requestPermission(), 'granted');
    await settle();
    assert.deepEqual([r.asked.length, r.tracks[1]!.stopped, r.waits, r.camera.needsPermission], [2, false, true, false]);
    r.camera.stop();
    assert.ok(r.tracks[1]!.stopped);
  }
});

test('a start that is refused waits with `onError`, and the request hands it the camera that it opened', async () => {
  const errors: unknown[] = [], r = rig({ onError: error => errors.push((error as Error).name) }), devices = r.devices, open = devices.getUserMedia;
  devices.getUserMedia = async constraints => { r.asked.push(constraints!); throw new DOMException('no', 'NotAllowedError'); };
  await r.camera.start(r.sink);
  assert.deepEqual([errors, r.asked.length, r.camera.needsPermission], [['NotAllowedError'], 1, true]);
  devices.getUserMedia = open;
  assert.equal(await r.camera.requestPermission(), 'granted');
  await settle();
  assert.deepEqual([r.asked.length, r.tracks.map(track => track.stopped), r.waits], [2, [false], true]);
  r.camera.stop();
  devices.getUserMedia = async () => { throw new DOMException('none', 'NotFoundError'); };
  await r.camera.start(r.sink);
  assert.deepEqual([errors, r.camera.needsPermission], [['NotAllowedError', 'NotFoundError'], false], 'a tap brings no camera');
});

test('one question at a time: a start and requests that overlap share one camera', { timeout: 5000 }, async () => {
  const answers: ReturnType<typeof deferred<MediaStream>>[] = [], tracks: FakeTrack[] = [];
  const make = () => rig({ mediaDevices: { getUserMedia: () => { answers.push(deferred()); return answers.at(-1)!.promise; } } });
  const allow = () => {
    const track = new FakeTrack();
    tracks.push(track);
    answers.at(-1)!.resolve({ getTracks: () => [track] } as unknown as MediaStream);
  };
  // The tap comes while the start is asking.
  const first = make(), started = first.camera.start(first.sink), asked = first.camera.requestPermission();
  allow();
  assert.equal(await asked, 'granted');
  await started;
  assert.deepEqual([answers.length, tracks[0]!.stopped, first.waits], [1, false, true]);
  // The start comes while the tap is asking.
  const second = make(), taps = [second.camera.requestPermission(), second.camera.requestPermission()], later = second.camera.start(second.sink);
  allow();
  assert.deepEqual(await Promise.all(taps), ['granted', 'granted']);
  await later;
  assert.deepEqual([answers.length, tracks[1]!.stopped, second.waits], [2, false, true]);
  // Nobody is left who wants it.
  const third = make(), tap = third.camera.requestPermission(), cancelled = third.camera.start(third.sink);
  third.camera.stop();
  allow();
  await Promise.all([tap, cancelled]);
  assert.deepEqual([answers.length, tracks[2]!.stopped, third.waits], [3, true, false]);
});

test('a camera that is unplugged while the detector loads is noticed', async () => {
  for (const early of [true, false]) {
    const loading = deferred<FaceLandmarkDetector>(), errors: unknown[] = [];
    const r = rig({ detector: () => loading.promise, onError: error => errors.push((error as Error).message) }), started = r.camera.start(r.sink);
    await settle();
    r.tracks[0]!.readyState = 'ended';
    if (early) r.tracks[0]!.onended!();
    assert.equal(errors.length, early ? 1 : 0, 'at once');
    loading.resolve(r.detector);
    await started;
    assert.deepEqual([errors, r.detector.disposed, r.waits, r.camera.needsPermission], [['The camera was taken away.'], 1, false, true]);
  }
});

/** A camera that counts how many of its streams are live at once. */
function counted(options: CameraInputOptions = {}) {
  const seen = { asked: 0, live: 0, most: 0, refusal: null as string | null };
  const r = rig({
    mediaDevices: {
      async getUserMedia() {
        seen.asked++;
        await settle();
        if (seen.refusal) throw new DOMException('no', seen.refusal);
        seen.most = Math.max(seen.most, ++seen.live);
        const track = { readyState: 'live', onended: null, stop() { if (track.readyState === 'live') seen.live--; track.readyState = 'ended'; } };
        return { getTracks: () => [track] } as unknown as MediaStream;
      },
    },
    ...options,
  });
  return { ...r, seen };
}

test('without `onError` a refused start is rejected, and a tap and the start that follows open one camera', async () => {
  const { camera, sink, seen } = counted();
  seen.refusal = 'NotAllowedError';
  await assert.rejects(camera.start(sink), { name: 'NotAllowedError' });
  assert.deepEqual([camera.state, camera.needsPermission], ['failed', true]);
  assert.equal(await camera.requestPermission(), 'denied');
  assert.deepEqual([camera.state, camera.needsPermission, seen.asked], ['failed', true, 2]);
  seen.refusal = null;
  // As `<window-box>` does it: the tap, and then a start of whatever does not run.
  const tap = camera.requestPermission(), start = camera.start(sink);
  assert.equal(camera.state, 'opening');
  assert.equal(await tap, 'granted');
  await start;
  await camera.start(sink);
  assert.deepEqual([camera.state, seen], ['running', { asked: 3, live: 1, most: 1, refusal: null }]);
  camera.stop();
  assert.deepEqual([camera.state, seen.live], ['stopped', 0]);
});

test('without `onError` a detector that does not load rejects the start, and one more tap recovers', async () => {
  let works = false;
  const { camera, sink, seen } = counted({ detector: async () => { if (!works) throw new Error('no model'); return new FakeDetector(); } });
  await assert.rejects(camera.start(sink), /no model/);
  assert.deepEqual([camera.state, seen.live], ['failed', 0]);
  works = true;
  assert.equal(await camera.requestPermission(), 'granted');
  await camera.start(sink);
  assert.deepEqual([camera.state, seen.live, seen.most], ['running', 1, 1]);
});

test('a request that fails before any start leaves nothing behind', async () => {
  const { camera, sink, seen } = counted();
  seen.refusal = 'NotAllowedError';
  assert.equal(await camera.requestPermission(), 'denied');
  assert.equal(camera.state, 'stopped');
  seen.refusal = null;
  const taps = [camera.requestPermission(), camera.requestPermission()];
  await Promise.all([...taps, camera.start(sink)]);
  assert.deepEqual([camera.state, seen], ['running', { asked: 2, live: 1, most: 1, refusal: null }]);
});

test('no order of starts, stops, taps and failures opens two cameras at once', async () => {
  const { uniform } = randoms(11);
  for (let round = 0; round < 150; round++) {
    let works = true;
    const onError = round % 2 ? () => { } : undefined;
    const { camera, sink, seen } = counted({ onError, detector: async () => { if (!works) throw new Error('no model'); return new FakeDetector(); } });
    const pending: Promise<unknown>[] = [], others = [sink, new FakeSink()];
    for (let step = 0; step < 10; step++) {
      seen.refusal = uniform() < 0.3 ? 'NotAllowedError' : null;
      works = uniform() < 0.8;
      const move = uniform();
      if (move < 0.4) pending.push(camera.start(others[uniform() < 0.8 ? 0 : 1]!).catch(() => { }));
      else if (move < 0.8) {
        const waited = camera.needsPermission;
        pending.push(camera.requestPermission());
        // Whoever taps an input whose start has failed starts it too, or its later failures are uncaught.
        if (waited && !onError) pending.push(camera.start(sink).catch(() => { }));
      } else camera.stop();
      if (uniform() < 0.6) await settle();
      assert.ok(seen.live <= 1);
    }
    await Promise.all(pending);
    await settle();
    seen.refusal = null;
    works = true;
    await camera.requestPermission();
    await camera.start(sink);
    assert.deepEqual([camera.state, seen.live, seen.most <= 1], ['running', 1, true], `round ${round}`);
    camera.dispose();
    assert.equal(seen.live, 0);
  }
});

const WASM = 'https://example.com/wasm/vision_wasm_internal.wasm', MODEL = 'https://example.com/face.task';

/** A server with MediaPipe's files, and a module in place of MediaPipe that writes down what it is made from. */
function selfHosted(t: TestContext) {
  const asked: string[] = [], made: { wasmBinaryPath: string; body: string; delegate: string }[] = [], realFetch = fetch;
  const server = { wasm: 'wasm one', headers: { etag: '"1"' } as Record<string, string>, refuses: '', answersWithPage: false, brokenGpu: false };
  stub(t, {
    caches: fakeCaches().caches,
    async fetch(url: string, init: RequestInit = {}) {
      if (server.refuses && url.startsWith(server.refuses)) throw new TypeError('refused');
      if (url.startsWith('blob:')) return realFetch(url);
      asked.push(`${init.method ?? 'GET'} ${url}`);
      const headers = url === WASM && server.answersWithPage ? { 'content-type': 'text/html' } : server.headers;
      return new Response(init.method === 'HEAD' ? null : url === WASM ? server.wasm : 'model', { headers });
    },
    async fakeMediaPipe({ wasmBinaryPath }: { wasmBinaryPath: string }, { baseOptions: { delegate } }: { baseOptions: { delegate: string } }) {
      made.push({ wasmBinaryPath, delegate, body: wasmBinaryPath.startsWith('blob:') ? await (await realFetch(wasmBinaryPath)).text() : '' });
      if (server.brokenGpu && delegate === 'GPU') throw new Error('no GPU');
      return { detectForVideo: () => ({ faceLandmarks: [] }), close() { } };
    },
  });
  const module = `
    export const FilesetResolver = { forVisionTasks: async base => ({ wasmLoaderPath: base + '/loader.js', wasmBinaryPath: base + '/vision_wasm_internal.wasm' }) };
    export const FaceLandmarker = { createFromOptions: (...args) => globalThis.fakeMediaPipe(...args) };`;
  const { camera, sink } = rig({
    detector: undefined, mediaPipeModuleUrl: `data:text/javascript,${encodeURIComponent(module)}`, wasmBaseUrl: 'https://example.com/wasm', modelAssetUrl: MODEL,
  });
  return {
    server,
    /** What the server was asked for the binary, and what MediaPipe was made from. */
    async start() {
      await camera.start(sink);
      assert.equal(camera.state, 'running');
      camera.stop();
      return { asked: asked.splice(0).filter(line => line.endsWith(WASM)).map(line => line.split(' ')[0]), made: made.splice(0) };
    },
  };
}

test("MediaPipe's own binary is loaded once, and again when the server has another", async t => {
  const { server, start } = selfHosted(t);
  for (const [asked, body] of [[['GET'], 'wasm one'], [['HEAD'], 'wasm one']] as const) {
    const now = await start();
    assert.deepEqual([now.asked, now.made.map(({ body }) => body)], [asked, [body]]);
    assert.match(now.made[0]!.wasmBinaryPath, /^blob:/);
    await assert.rejects(fetch(now.made[0]!.wasmBinaryPath), 'the blob URL is let go of');
  }
  Object.assign(server, { wasm: 'wasm two', headers: { etag: '"2"' } });
  const { asked, made } = await start();
  assert.deepEqual([asked, made[0]!.body], [['HEAD', 'GET'], 'wasm two']);
});

test('the binary is still there when the GPU fails and the CPU has its turn', async t => {
  const { server, start } = selfHosted(t);
  server.brokenGpu = true;
  const { asked, made } = await start();
  assert.deepEqual([asked, made.map(({ delegate, body }) => [delegate, body])], [['GET'], [['GPU', 'wasm one'], ['CPU', 'wasm one']]]);
});

test('MediaPipe loads its binary by itself where the page may not', async t => {
  t.mock.method(console, 'warn', () => { });
  const { server, start } = selfHosted(t);
  for (const trouble of [{ refuses: WASM }, { refuses: 'blob:' }, { refuses: '', answersWithPage: true, headers: { etag: '"2"' } }]) {
    Object.assign(server, trouble);
    assert.deepEqual((await start()).made.map(({ wasmBinaryPath }) => wasmBinaryPath), [WASM], JSON.stringify(trouble));
  }
});

test('the address of the MediaPipe module is relative to the page', async t => {
  stub(t, { document: { baseURI: new URL('./', import.meta.url).href } });
  const { camera, sink } = rig({ detector: undefined, mediaPipeModuleUrl: './missing/vision_bundle.mjs', modelAssetUrl: 'data:,model' });
  await assert.rejects(camera.start(sink), /tests\/inputs\/missing\/vision_bundle\.mjs/);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, Quaternion as ThreeQuaternion, Vector3 } from 'three';
import { CANONICAL_EYES, RIGID_FACE } from '../../src/core/face.js';
import {
  cameraToScreen, computeScreenTiltFromOrientation, DEFAULT_CONFIG, deviceOrientationToQuaternion, GyroTracker, invertQuaternion,
  lensPosition, mountRollDegrees, multiplyQuaternions, restOffsetY, restViewingDistanceMm, rollFromUp, rotateVector, sensorToUpright, slerpQuaternions,
  solveEyesFromLandmarks, toBaseFrame, uprightToSensor, WindowBoxEngine, WORLD_TO_EARTH,
  type CameraPlace, type CameraRigConfig, type Quaternion, type ScreenOrientationAngle, type Vec3,
} from '../../src/core/index.js';
import { close, closeVec, EYE_MIDDLE, RAD, randoms, SKULL, turnedAway } from './util.js';

const BASES = ['down', 'right', 'up', 'left'] as const;
const ANGLES = [0, 90, 180, 270] as const;
const W = 180, H = 288;
const rig = (camera: Partial<CameraRigConfig>): CameraRigConfig => ({ ...DEFAULT_CONFIG.camera, base: 'down', ...camera });
const pose = (camera: Partial<CameraRigConfig>, screenTiltDeg = 0) => ({ camera: rig(camera), screenWidthMm: W, screenHeightMm: H, screenTiltDeg });

test('the distance at rest follows the screen within limits', () => {
  assert.deepEqual([20, 100, 288, 900].map(restViewingDistanceMm), [300, 350, 538, 600]);
});

test('eyes before the lens are beside the screen where the camera stands, in all nine places', () => {
  const places: [CameraPlace, number, number][] = [
    ['top', 0, 184], ['bottom', 0, -184], ['left', -130, 0], ['right', 130, 0], ['center', 0, 0],
    ['top-left', -130, 144], ['top-right', 130, 144], ['bottom-left', -130, -144], ['bottom-right', 130, -144],
  ];
  for (const [place, x, y] of places) for (const mountFrame of ['screen', 'level'] as const) {
    const at = pose({ place, mountFrame, besideMm: 40 });
    closeVec(cameraToScreen({ x: 0, y: 0, z: 500 }, at), [x, y, 500], 1e-9, place);
    // In the picture of a camera that looks at them, right and down are their left and down.
    closeVec(cameraToScreen({ x: 30, y: 20, z: 500 }, at), [x - 30, y - 20, 500], 1e-9, place);
  }
});

test('a given offset counts more than the place, each for itself, and a mirrored picture is turned back', () => {
  closeVec(cameraToScreen({ x: 0, y: 0, z: 500 }, pose({ offsetXMm: 25, besideMm: 40 })), [25, 184, 500]);
  closeVec(cameraToScreen({ x: 0, y: 0, z: 500 }, pose({ offsetXMm: 25, offsetYMm: 0 })), [25, 0, 500]);
  closeVec(cameraToScreen({ x: 30, y: 0, z: 500 }, pose({ place: 'center', mirror: true })), [30, 0, 500]);
});

test('a rolled camera sees the same as an upright one', () => {
  assert.deepEqual(BASES.map(mountRollDegrees), [0, 90, 180, 270]);
  // As in mount.rs, about the middle of the picture instead of its corner.
  const sensor = [[-0.25, 0.25], [0.25, 0.25], [0.25, -0.25], [-0.25, -0.25]];
  BASES.forEach((base, i) => {
    const point = uprightToSensor(base, { x: -0.25, y: 0.25 });
    assert.deepEqual([point.x, point.y], sensor[i]);
    assert.deepEqual(sensorToUpright(base, point), { x: -0.25, y: 0.25 });
    const viewer = { x: 30, y: 20, z: 500 };
    closeVec(cameraToScreen(uprightToSensor(base, viewer), pose({ base, place: 'center' })), [-30, -20, 500], 1e-9, base);
  });
  // The base of the camera points to the right of the viewer, so up on the sensor is their left.
  closeVec(cameraToScreen({ x: 0, y: -50, z: 500 }, pose({ base: 'right', place: 'center' })), [-50, 0, 500]);
});

test('what the gimbal turned is turned back', () => {
  for (const base of BASES) for (const [x, y, z] of [[0, 0, 500], [120, -300, 400], [-450, 80, 90]] as const) {
    // What aims the lens at the point, as in geometry.rs.
    const s = uprightToSensor(base, { x, y, z }), pan = Math.atan2(-s.x, z) / RAD, tilt = Math.atan2(-s.y, Math.hypot(s.x, z)) / RAD;
    const ahead = { x: 0, y: 0, z: Math.hypot(x, y, z) };
    closeVec(toBaseFrame(base, pan, tilt, ahead), [x, y, z], 1e-9, base);
    closeVec(cameraToScreen(ahead, { ...pose({ base, place: 'center' }), gimbalPanDeg: pan, gimbalTiltDeg: tilt }), [-x, -y, z], 1e-9, base);
  }
});

test('a level camera sees a leaning screen from below, one that is fixed to it does not', () => {
  const on = (tilt: number, eye: Vec3, mountFrame: 'level' | 'screen' = 'level') => {
    const { x, y, z } = cameraToScreen(eye, pose({ place: 'bottom', mountFrame, besideMm: 40 }, tilt));
    return { x, y: y + 184, z };
  };
  const half = 500 / Math.SQRT2;
  closeVec(on(45, { x: 0, y: 0, z: 500 }), [0, -half, half]);
  // Over a screen that lies on the table: up is out of the glass, towards the viewer is down.
  closeVec(on(90, { x: 10, y: -400, z: 300 }), [-10, -300, 400]);
  closeVec(on(45, { x: 0, y: 0, z: 500 }, 'screen'), [0, 0, 500]);
});

test('a built-in camera follows how the device is held', () => {
  // A phone of 65 by 141 mm whose lens is 10 mm to the right of the middle and 65 mm above it.
  const camera = rig({ base: 'auto', offsetXMm: 10, offsetYMm: 65 });
  // Panel.eyes of eyes.dart.
  const lens: Record<ScreenOrientationAngle, [number, number]> = { 0: [10, 65], 90: [-65, 10], 180: [-10, -65], 270: [65, -10] };
  // Somebody who is 20 mm to the viewer's right of the lens and 30 mm above it, in the picture of the turned sensor.
  const sensor = { 0: [-20, -30], 90: [-30, 20], 180: [20, 30], 270: [30, -20] } as const;
  for (const angle of ANGLES) {
    const turned = angle % 180 !== 0, [x, y] = lens[angle], [sx, sy] = sensor[angle];
    const held = { camera, screenWidthMm: turned ? 141 : 65, screenHeightMm: turned ? 65 : 141, screenTiltDeg: 0, screenOrientationAngle: angle };
    closeVec(cameraToScreen({ x: 0, y: 0, z: 350 }, held), [x, y, 350], 1e-9, `${angle}`);
    closeVec(cameraToScreen({ x: sx, y: sy, z: 350 }, held), [x + 20, y + 30, 350], 1e-9, `${angle} sensor`);
    // Browsers and ARKit turn the picture themselves.
    closeVec(cameraToScreen({ x: -20, y: -30, z: 350 }, { ...held, pictureUpright: true }), [x + 20, y + 30, 350], 1e-9, `${angle} upright`);
    // From the place alone: always at the short edge that is the top of the upright phone.
    const top = lensPosition({ ...held, camera: rig({ base: 'auto', place: 'top', besideMm: 2 }) });
    closeVec({ ...top, z: 0 }, ({ 0: [0, 72.5, 0], 90: [-72.5, 0, 0], 180: [0, -72.5, 0], 270: [72.5, 0, 0] } as const)[angle], 1e-9, `${angle} top`);
    // One that is said to stand somewhere does not turn with the screen.
    assert.deepEqual(lensPosition({ ...held, camera: rig({ base: 'down', place: 'top' }) }), { x: 0, y: held.screenHeightMm / 2 });
  }
});

test('the tilt is the same in every orientation', () => {
  const cases: [number, number, number][] = [
    [90, 0, 0], [-90, 0, 0], [0, 90, 0], [0, -90, 0], // upright: portrait, upside down, both landscapes
    [0, 0, 90], [60, 0, 30], [120, 0, -30], [0, 60, 30], [0, -60, 30], [-60, 0, 30], [180, 0, -90],
    [180, 60, -30], // landscape beyond the vertical, as the browser tells it
  ];
  for (const [beta, gamma, tilt] of cases) close(computeScreenTiltFromOrientation(beta, gamma), tilt, 1e-9, `${beta} ${gamma}`);
});

const same = (a: Quaternion, b: Quaternion) => close(Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w), 1, 1e-12, 'the same turn');

test('the orientation is the intrinsic Z-X\'-Y\'\' turn of the W3C, seen from the turned screen', () => {
  const { uniform } = randoms();
  for (let i = 0; i < 50; i++) {
    const alpha = uniform() * 360, beta = uniform() * 360 - 180, gamma = uniform() * 180 - 90;
    for (const angle of ANGLES) {
      const expected = new ThreeQuaternion().setFromEuler(new Euler(beta * RAD, gamma * RAD, alpha * RAD, 'ZXY'))
        .multiply(new ThreeQuaternion().setFromAxisAngle(new Vector3(0, 0, 1), -angle * RAD));
      const q = deviceOrientationToQuaternion(alpha, beta, gamma, angle);
      same(q, expected);
      // Both ways to know the tilt agree: how far the normal of the glass points up.
      close(Math.asin(Math.min(1, Math.max(-1, rotateVector(q, { x: 0, y: 0, z: 1 }).z))) / RAD, computeScreenTiltFromOrientation(beta, gamma), 1e-5);
    }
  }
  // Held in landscape with its top to the left, the way up is up on the screen.
  closeVec(rotateVector(invertQuaternion(deviceOrientationToQuaternion(0, 0, -90, 90)), { x: 0, y: 0, z: 1 }), [0, 1, 0]);
  closeVec(rotateVector(invertQuaternion(deviceOrientationToQuaternion(0, 0, 90, 270)), { x: 0, y: 0, z: 1 }), [0, 1, 0]);
});

test('quaternions: product, inverse, and the shorter way between two', () => {
  const a = deviceOrientationToQuaternion(20, 70, 10), b = deviceOrientationToQuaternion(40, 80, -5);
  same(multiplyQuaternions(a, invertQuaternion(a)), { x: 0, y: 0, z: 0, w: 1 });
  same(slerpQuaternions(a, b, 0), a);
  same(slerpQuaternions(a, { x: -b.x, y: -b.y, z: -b.z, w: -b.w }, 1), b);
  same(slerpQuaternions(deviceOrientationToQuaternion(0, 0, 0), deviceOrientationToQuaternion(90, 0, 0), 1 / 3), deviceOrientationToQuaternion(30, 0, 0));
});

const D = 400;
const tracker = (...samples: [number, number, number, ScreenOrientationAngle?][]) => {
  const gyro = new GyroTracker();
  samples.forEach(([alpha, beta, gamma, screenOrientationAngle], i) => gyro.update({ alpha, beta, gamma, screenOrientationAngle }, i * 16));
  return gyro;
};

test('a viewer who stays is seen aside of a device that turns', () => {
  const sin = D * Math.sin(10 * RAD), cos = D * Math.cos(10 * RAD);
  closeVec(tracker([0, 90, 0]).parallaxEye(D), [0, 0, D]);
  // Counterclockwise from above turns the glass to the viewer's right: they are left of it.
  closeVec(tracker([0, 90, 0], [10, 90, 0]).parallaxEye(D), [-sin, 0, cos], 1e-6, 'yaw');
  // The upper edge goes away from the viewer: they are below.
  closeVec(tracker([0, 90, 0], [0, 80, 0]).parallaxEye(D), [0, -sin, cos], 0.1, 'pitch');
  // Turned in its own plane nothing changes. On a table the viewer sits at the lower edge.
  closeVec(tracker([0, 0, 0], [30, 0, 0]).parallaxEye(D), [0, -0.3 * D, D], 1e-6, 'roll');
  // The same in landscape, where the browser tells quite other angles.
  closeVec(tracker([0, 0, -90, 90], [0, 0, -80, 90]).parallaxEye(D), [0, -sin, cos], 0.1, 'landscape');
});

test('nothing jumps where an upright phone passes beta = 90° and its Euler angles flip', () => {
  // The same turn of the device about its upper edge, told as browsers do: past 90° alpha and gamma jump by 180°.
  const gyro = new GyroTracker();
  gyro.update({ alpha: 0, beta: 90, gamma: 0 }, 0);
  let last = gyro.parallaxEye(D), largest = 0;
  for (let i = 0; i <= 200; i++) {
    const beta = 80 + i * 0.1, yaw = 0.1 * Math.sin(i), gamma = 0.05;
    gyro.update(beta <= 90 ? { alpha: yaw, beta, gamma } : { alpha: yaw + 180, beta: 180 - beta, gamma: gamma > 0 ? gamma - 180 : gamma + 180 }, 16 + i * 16);
    const eye = gyro.parallaxEye(D);
    // So slow a turn is at first taken for the hand's: the steady one comes after it by 2.5° at most.
    closeVec(eye, [eye.x, D * Math.sin((beta - 90) * RAD), D * Math.cos((beta - 90) * RAD)], D * 2.6 * RAD, `beta ${beta}`);
    if (i) largest = Math.max(largest, Math.hypot(eye.x - last.x, eye.y - last.y, eye.z - last.z));
    last = eye;
  }
  assert.ok(largest < 3, `a step of ${largest} mm`);
});

/** What a device tells whose upper edge is turned back by 90° - pitch, and which is then turned in its own plane by roll. */
function gravityAngles(pitch: number, roll: number): { alpha: null; beta: number; gamma: number } {
  const x = Math.sin(roll * RAD) * Math.sin(pitch * RAD), y = Math.cos(roll * RAD) * Math.sin(pitch * RAD), z = Math.cos(pitch * RAD);
  return { alpha: null, beta: Math.asin(y) / RAD, gamma: Math.atan2(-x, z) / RAD };
}

test('without a compass the way up is right in every pose, also upside down', () => {
  for (const angle of ANGLES) for (let beta = -180; beta <= 180; beta += 15) for (let gamma = -90; gamma <= 90; gamma += 15) {
    const q = deviceOrientationToQuaternion(null, beta, gamma, angle);
    close(Math.hypot(q.x, q.y, q.z, q.w), 1, 1e-9, 'a unit quaternion');
    // The tilt and the way up do not depend on the heading.
    const up = rotateVector(invertQuaternion(q), { x: 0, y: 0, z: 1 }), known = rotateVector(invertQuaternion(deviceOrientationToQuaternion(0, beta, gamma, angle)), { x: 0, y: 0, z: 1 });
    closeVec(up, [known.x, known.y, known.z], 1e-6, `${beta} ${gamma} at ${angle}`);
  }
});

test('without a compass nothing jumps near the vertical', () => {
  const poses = Array.from({ length: 400 }, (_, i) => ({ pitch: 90 + 2 * Math.sin(i / 23), roll: 3 * Math.sin(i / 17) }));
  const told = poses.map(({ pitch, roll }) => gravityAngles(pitch, roll));
  assert.ok(told.some(({ gamma }, i) => i > 0 && Math.abs(gamma - told[i - 1]!.gamma) > 60), 'gamma itself does');
  // As browsers tell a steady gamma, and as gravity alone gives it.
  for (const samples of [told, poses.map(({ pitch, roll }) => ({ alpha: null, beta: pitch, gamma: roll }))]) {
    const gyro = new GyroTracker(), engine = new WindowBoxEngine({ config: { tracking: { mode: 'camera+gyro', gyroRecenterSec: 0 }, camera: { place: 'center' }, screen: { sizeMode: 'manual', widthMm: 65, heightMm: 141 } } });
    let last: Vec3 | null = null, shown: Vec3 | null = null;
    samples.forEach((sample, i) => {
      const nowMs = i * 16;
      gyro.update(sample, nowMs);
      const eye = gyro.parallaxEye(D);
      assert.ok(eye.z > 0.98 * D, `z falls to ${eye.z}`);
      if (last) assert.ok(Math.hypot(eye.x - last.x, eye.y - last.y, eye.z - last.z) < 4, `a step from ${last.x} to ${eye.x}`);
      last = eye;

      engine.pushGyro({ ...sample, timestampMs: nowMs });
      const seen = { x: 0, y: 0, z: D };
      if (i % 4 === 0) engine.pushCameraEyes({ rightEyeCamMm: seen, leftEyeCamMm: seen, timestampMs: nowMs });
      const { eye: fused, activeSource } = engine.frame({ nowMs });
      if (i < 60) return;
      assert.equal(activeSource, 'camera+gyro');
      assert.ok(Math.hypot(fused.x, fused.y) < 25 && Math.abs(fused.z - D) < 5, `${fused.x} ${fused.y} ${fused.z}`);
      if (shown) assert.ok(Math.hypot(fused.x - shown.x, fused.y - shown.y, fused.z - shown.z) < 4, `a step from ${shown.x} to ${fused.x}`);
      shown = fused;
    });
  }
});

test('the parallax is scaled, limited and recentered', () => {
  const once = tracker([0, 90, 0], [5, 90, 0]).parallaxEye(D), twice = tracker([0, 90, 0], [5, 90, 0]).parallaxEye(D, 2);
  closeVec(twice, [once.x * 2, 0, once.z]);
  closeVec(tracker([0, 90, 0], [5, 90, 0]).parallaxEye(D, 0), [0, 0, once.z]);
  for (let yaw = 0; yaw <= 360; yaw += 5) for (const sensitivity of [1, 3]) {
    const { x, y, z } = tracker([0, 90, 0], [yaw, 90, 0]).parallaxEye(D, sensitivity);
    assert.ok(z >= 120 && Math.hypot(x, y) <= z * Math.tan(55 * RAD) + 1e-9, `${yaw}: ${x} ${z}`);
  }
  const gyro = tracker([0, 90, 0], [20, 90, 0]);
  gyro.recenter();
  closeVec(gyro.parallaxEye(D), [0, 0, D]);
  const slow = new GyroTracker();
  slow.update({ alpha: 0, beta: 90, gamma: 0 }, 0, 4);
  for (let ms = 20; ms <= 4000; ms += 20) slow.update({ alpha: 20, beta: 90, gamma: 0 }, ms, 4);
  close(Math.asin(-slow.parallaxEye(D).x / D) / RAD, 20 / Math.E, 0.1, 'a third is left after one time constant');
});

test('the tilt follows without the trembling, and an older sample is dropped', () => {
  const gyro = tracker([0, 90, 0]);
  let last = 0;
  for (let i = 1; i < 300; i++) {
    gyro.update({ alpha: 0, beta: 60 + (i % 2 ? 1 : -1), gamma: 0 }, i * 16);
    if (i === 30) close(gyro.tiltDeg, 30, 3, 'what is meant comes at once');
    if (i > 200) close(gyro.tiltDeg, last, 0.03, 'from reading to reading');
    last = gyro.tiltDeg;
  }
  close(gyro.tiltDeg, 30, 0.5);
  close(Math.abs(gyro.rawTiltDeg - 30), 1, 1e-6);
  const before = gyro.quaternion;
  gyro.update({ alpha: 90, beta: 0, gamma: 0 }, 100);
  assert.equal(gyro.quaternion, before);
});

test('between two pictures of the camera the gyroscope moves the eye', () => {
  const gyro = tracker([0, 60, 0]), eye = { x: 30, y: 40, z: 380 };
  gyro.anchorToCamera(eye);
  closeVec(gyro.predictShift(), [0, 0, 0]);
  gyro.update({ alpha: 0, beta: 50, gamma: 0 }, 20);
  // The upper edge has gone back by 10°, so the eye has turned downwards about the middle of the screen.
  const sin = Math.sin(10 * RAD), cos = Math.cos(10 * RAD), shift = gyro.predictShift();
  closeVec({ x: eye.x + shift.x, y: eye.y + shift.y, z: eye.z + shift.z }, [30, 40 * cos - 380 * sin, 380 * cos + 40 * sin]);
  closeVec(rotateVector(gyro.turnSinceAnchor(), eye), [eye.x + shift.x, eye.y + shift.y, eye.z + shift.z]);
  // A picture that is told late belongs to how the device was turned then.
  gyro.anchorToCamera(eye, gyro.quaternionAt(10));
  close(Math.hypot(gyro.predictShift().y, gyro.predictShift().z), 2 * Math.hypot(40, 380) * Math.sin(2.5 * RAD), 1e-6);
});

test('camera and gyroscope: the eye of a still viewer stays put on earth while a hand turns the phone', () => {
  // The phone swings by ±12°; the camera tells it 15 times a second and 90 ms late, the gyroscope at once.
  const run = (mode: 'camera' | 'camera+gyro') => {
    const engine = new WindowBoxEngine({ config: { tracking: { mode, predictionMs: 'auto' }, camera: { place: 'center' }, screen: { sizeMode: 'manual', widthMm: 65, heightMm: 141 } } });
    engine.setRenderLagMs(0, 40);
    const swing = (ms: number) => ({ alpha: 12 * Math.sin(ms / 300), beta: 60 + 8 * Math.sin(ms / 410), gamma: 0 });
    const viewer = rotateVector(deviceOrientationToQuaternion(0, 60, 0), { x: 20, y: 30, z: 350 });
    const seen = (ms: number) => {
      const { alpha, beta, gamma } = swing(ms);
      return rotateVector(invertQuaternion(deviceOrientationToQuaternion(alpha, beta, gamma)), viewer);
    };
    let worst = 0, next = 0;
    for (let ms = 0; ms < 6000; ms += 1000 / 60) {
      engine.pushGyro({ ...swing(ms), timestampMs: ms });
      for (; next + 90 <= ms; next += 1000 / 15) {
        // The stamp is 40 ms after the light.
        const { x, y, z } = seen(next), eye = { x: -x, y: -y, z };
        engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: next + 40 });
      }
      const { eye, activeSource } = engine.frame({ nowMs: ms }), real = seen(ms);
      if (ms < 2000) continue;
      assert.equal(activeSource, mode);
      worst = Math.max(worst, Math.hypot(eye.x - real.x, eye.y - real.y, eye.z - real.z));
    }
    return worst;
  };
  const fused = run('camera+gyro'), alone = run('camera');
  assert.ok(fused < 3 && fused < alone / 4, `off by ${fused} mm, by the camera alone ${alone} mm`);
});

// ---- Landmarks ----

/** The canonical face, turned (yaw, pitch, roll in degrees) and seen by a pinhole camera. The rest of the face is noise. */
function face({ yaw = 0, pitch = 0, roll = 0, at, ipdMm = 63, width = 640, height = 480, fov = 67, noisePx = 0, seed = 7 }:
  { yaw?: number; pitch?: number; roll?: number; at: [number, number, number]; ipdMm?: number; width?: number; height?: number; fov?: number; noisePx?: number; seed?: number }) {
  const focal = Math.max(width, height) / 2 / Math.tan(fov * RAD / 2), { normal, uniform } = randoms(seed);
  const across = CANONICAL_EYES.left[0] - CANONICAL_EYES.right[0], scale = ipdMm / across;
  const turn = new Euler(pitch * RAD, yaw * RAD, roll * RAD);
  // The face looks at the camera: its up is down in the picture, out of the face is toward the lens.
  const seen = (point: readonly number[]) => {
    const p = new Vector3(point[0], point[1], point[2]).multiplyScalar(scale).applyEuler(turn);
    return { x: p.x + at[0], y: -p.y + at[1], z: -p.z + at[2] };
  };
  const landmarks = Array.from({ length: 478 }, () => ({ x: uniform(), y: uniform() }));
  for (const [index, point] of RIGID_FACE) {
    const { x, y, z } = seen(point);
    landmarks[index] = { x: 0.5 + (focal * x / z + noisePx * normal()) / width, y: 0.5 + (focal * y / z + noisePx * normal()) / height };
  }
  return { landmarks, right: seen(CANONICAL_EYES.right), left: seen(CANONICAL_EYES.left), picture: { widthPx: width, heightPx: height, fovDeg: fov, ipdMm } };
}

test('the eyes are found from the landmarks, however the head is turned', () => {
  for (const at of [[0, 0, 500], [150, -80, 350], [-250, 100, 900], [0, 0, 3000]] as [number, number, number][])
    for (const [yaw, pitch, roll] of [[0, 0, 0], [30, 0, 0], [-45, 10, 0], [0, -25, 0], [20, 15, 30], [0, 0, 80]] as const) {
      const { landmarks, right, left, picture } = face({ at, yaw, pitch, roll });
      const solved = solveEyesFromLandmarks(landmarks, picture);
      assert.ok(solved, `${at} ${yaw}`);
      closeVec(solved.rightEyeCamMm, [right.x, right.y, right.z], 0.01, 'right eye');
      closeVec(solved.leftEyeCamMm, [left.x, left.y, left.z], 0.01, 'left eye');
      close(solved.errorPx, 0, 0.01, 'error');
    }
});

test('turning the head does not push the eyes away, also when the landmarks tremble', () => {
  const distance = (yaw: number) => {
    let off = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { landmarks, right, left, picture } = face({ at: [0, 0, 550], yaw, noisePx: 0.5, seed: seed * 101 });
      const solved = solveEyesFromLandmarks(landmarks, picture)!;
      off += (solved.rightEyeCamMm.z + solved.leftEyeCamMm.z - right.z - left.z) / 2 / 20;
    }
    return off;
  };
  // The distance between the eyes in the picture alone would be off by 85 mm at 30°.
  for (const yaw of [0, 15, 30, 45]) close(distance(yaw), 0, 6, `${yaw}°`);
});

test('the scale follows the distance between the eyes and the angle of the camera, in either shape of the picture', () => {
  const { landmarks, picture } = face({ at: [0, 0, 500] });
  const z = solveEyesFromLandmarks(landmarks, picture)!.leftEyeCamMm.z;
  close(solveEyesFromLandmarks(landmarks, { ...picture, ipdMm: 31.5 })!.leftEyeCamMm.z, z / 2, 0.01);
  const tall = face({ at: [20, 30, 400], width: 480, height: 640 });
  close(solveEyesFromLandmarks(tall.landmarks, tall.picture)!.leftEyeCamMm.z, tall.left.z, 0.01);
});

test('what is no face gives null', () => {
  const { landmarks, picture } = face({ at: [0, 0, 500] });
  assert.equal(solveEyesFromLandmarks([], picture), null);
  assert.equal(solveEyesFromLandmarks(landmarks.map(() => ({ x: 0.5, y: 0.5 })), picture), null);
  assert.equal(solveEyesFromLandmarks(landmarks.map((p, i) => i === 33 ? { x: NaN, y: 0 } : p), picture), null);
});

/** The face fitted to all landmarks alike, as if the skull hid nothing: the middle between its eyes. */
function fitAlike({ landmarks, picture: { widthPx, heightPx, fovDeg, ipdMm } }: ReturnType<typeof turnedAway>): Vec3 {
  const focal = widthPx / 2 / Math.tan(fovDeg * RAD / 2), scale = ipdMm / (CANONICAL_EYES.left[0] - CANONICAL_EYES.right[0]);
  const at = (pose: number[], point: readonly number[]) => {
    const p = new Vector3(...point.map(value => value * scale)).applyEuler(new Euler(pose[0]!, pose[1]!, pose[2]!, 'YXZ'));
    return { x: p.x + pose[3]!, y: pose[4]! - p.y, z: pose[5]! - p.z };
  };
  const errors = (pose: number[]) => [...RIGID_FACE].flatMap(([index, point]) => {
    const { x, y, z } = at(pose, point), { x: u, y: v } = landmarks[index]!;
    return [focal * x / z - (u - 0.5) * widthPx, focal * y / z - (v - 0.5) * heightPx];
  });
  let pose = [0, 0, 0, 0, 0, 450];
  const steps = [1e-5, 1e-5, 1e-5, 1e-3, 1e-3, 1e-3];
  for (let round = 0; round < 60; round++) {
    const off = errors(pose), slopes = steps.map((step, k) => errors(pose.map((value, i) => i === k ? value + step : value)).map((value, i) => (value - off[i]!) / step));
    const rows = slopes.map(a => [...slopes.map(b => a.reduce((sum, value, i) => sum + value * b[i]!, 0)), -a.reduce((sum, value, i) => sum + value * off[i]!, 0)]);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) if (k !== i) {
      const share = rows[k]![i]! / rows[i]![i]!;
      for (let m = i; m <= 6; m++) rows[k]![m]! -= share * rows[i]![m]!;
    }
    pose = pose.map((value, i) => value + rows[i]![6]! / rows[i]![i]!);
  }
  return at(pose, EYE_MIDDLE);
}

test('a head that looks away stays where it is, though half of its face is hidden', () => {
  const ways = [(deg: number) => [deg, 0], (deg: number) => [-deg, 0], (deg: number) => [0, deg * 5 / 7], (deg: number) => [0, -deg * 5 / 7]] as const;
  for (const [index, way] of ways.entries()) {
    const path = Array.from({ length: 71 }, (_, deg) => {
      const [yaw, pitch] = way(deg) as [number, number], { landmarks, eye, picture } = turnedAway(yaw, pitch), solved = solveEyesFromLandmarks(landmarks, picture)!, what = `yaw ${yaw}, pitch ${pitch}`;
      const { stabilizedEyeCamMm: at, headCenterCamMm: { x, y, z }, rightEyeCamMm: right, leftEyeCamMm: left, facingShare } = solved;
      closeVec({ x, y, z }, SKULL, 5, `${what}: the skull`);
      close(solved.headYawDeg, yaw, 3, `${what}: the yaw`);
      close(solved.headPitchDeg, pitch, 3, `${what}: the pitch`);
      close(at.z, 400, 18, `${what}: the distance`);
      if (deg <= 20) {
        assert.equal(facingShare, 1, what);
        closeVec(at, [(right.x + left.x) / 2, (right.y + left.y) / 2, (right.z + left.z) / 2], 1e-9, `${what}: between the eyes`);
        closeVec(at, [eye.x, eye.y, eye.z], 1, `${what}: the eyes`);
      }
      return { ...at, facingShare };
    });
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!, b = path[i]!;
      assert.ok(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < 2, `way ${index} at ${i}: a step of ${Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)} mm`);
      assert.ok(b.facingShare <= a.facingShare + 1e-9, `way ${index} at ${i}: looks further away`);
    }
    // The eyes go aside with the face and come back once it is lost: one way out and one way back, without a swing.
    const aside = path.map(({ x, y }) => index < 2 ? Math.abs(x) : Math.abs(y - path[0]!.y)), furthest = aside.indexOf(Math.max(...aside));
    assert.ok(aside.every((value, i) => i === 0 || (i <= furthest ? value >= aside[i - 1]! - 0.3 : value <= aside[i - 1]! + 0.3)), `way ${index}: ${aside.map(Math.round)}`);
    assert.ok(aside[70]! < 15 || index > 1, `way ${index} ends at ${aside[70]}`);
  }
});

test('all landmarks alike would throw the eyes about while the head only turns', () => {
  const away = turnedAway(70, 0), alike = fitAlike(away), { stabilizedEyeCamMm: at } = solveEyesFromLandmarks(away.landmarks, away.picture)!;
  const { x, y, z } = fitAlike(turnedAway(0, 0));
  closeVec({ x, y, z }, [0, -6.2, 400], 0.5, 'straight ahead');
  assert.ok(alike.z - 400 > 55 && alike.x > 70, `${alike.x}, ${alike.z}`);
  assert.ok(Math.hypot(at.x, at.z - 400) < Math.hypot(alike.x, alike.z - 400) / 5, `${at.x}, ${at.z}`);
});

test('how the head is turned may also be told by MediaPipe, and without either it is a guess that looks to the camera', () => {
  const { landmarks, picture } = turnedAway(60, 0, { depth: false }), sin = Math.sin(60 * RAD), cos = Math.cos(60 * RAD);
  const told = solveEyesFromLandmarks(landmarks, { ...picture, headTransform: [cos, 0, -sin, 0, 0, 1, 0, 0, sin, 0, cos, 0, 0, 0, -46, 1] })!;
  close(told.headYawDeg, 60, 3);
  closeVec(told.headCenterCamMm, SKULL, 5);
  // One that is a hollow mask is not believed.
  for (const headTransform of [undefined, [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1]]) {
    const guessed = solveEyesFromLandmarks(landmarks, { ...picture, headTransform });
    assert.ok(guessed === null || Math.abs(guessed.headYawDeg) < 95);
  }
  const { stabilizedEyeCamMm: { x, y, z } } = solveEyesFromLandmarks(turnedAway(0, 0, { depth: false }).landmarks, picture)!;
  closeVec({ x, y, z }, [0, -6.2, 400], 0.5);
});

/** Feeds a tracker 60 times a second, and hands out what it tells after each reading. */
function follow(gyro: GyroTracker, from: number, until: number, sample: (ms: number) => Omit<Parameters<GyroTracker['update']>[0], 'alpha' | 'gamma'>, each: (ms: number) => void = () => { }): void {
  for (let ms = from; ms < until; ms += 1000 / 60) {
    gyro.update({ alpha: 0, gamma: 0, ...sample(ms) }, ms);
    each(ms);
  }
}
const tremble = (ms: number, size: number, hz = 6) => size * Math.sin(2 * Math.PI * hz * ms / 1000);
const spread = (list: number[]) => Math.max(...list) - Math.min(...list);

test('a device that lies still is on a table or a stand, and one that trembles is in a hand', () => {
  const gyro = new GyroTracker();
  assert.equal(gyro.posture, 'unknown');
  follow(gyro, 0, 1000, ms => ({ beta: 45 + tremble(ms, 0.4) }));
  assert.equal(gyro.posture, 'handheld');
  // It is laid down within half a second, and touches the table without a tremble.
  follow(gyro, 1000, 1500, ms => ({ beta: 45 * (1 - (ms - 1000) / 500) }));
  assert.equal(gyro.posture, 'handheld');
  let known = Infinity;
  follow(gyro, 1500, 4000, ms => ({ beta: 0.02 * Math.sin(ms) }), ms => { if (gyro.posture === 'table') known = Math.min(known, ms); });
  assert.ok(known < 2400, `known ${known - 1500} ms after it lies there`);
  close(gyro.tiltDeg, 90, 0.1, 'all the way');
  const tilts: number[] = [];
  follow(gyro, 4000, 6000, ms => ({ beta: tremble(ms, 0.06, 2) }), () => tilts.push(gyro.tiltDeg));
  assert.ok(gyro.posture === 'table' && spread(tilts.slice(60)) < 0.01, `it wobbles by ${spread(tilts.slice(60))}°`);
  follow(gyro, 6000, 6300, ms => ({ beta: 40 * (ms - 6000) / 300 }));
  assert.equal(gyro.posture, 'handheld', 'taken up again');
  follow(gyro, 6300, 8000, () => ({ beta: 40 }));
  assert.equal(gyro.posture, 'stand');
  close(gyro.tiltDeg, 50, 0.3);
});

test('the posture is known also where the browser tells nothing of a device that lies still', () => {
  const gyro = new GyroTracker();
  follow(gyro, 0, 500, ms => ({ beta: 40 * (1 - ms / 500) }));
  gyro.update({ alpha: 0, beta: 0, gamma: 0 }, 500);
  for (let ms = 516; ms < 3500; ms += 16) gyro.advance(ms);
  assert.equal(gyro.posture, 'table');
  close(gyro.tiltDeg, 90, 0.05);
});

test('devicemotion tells a tremble that the orientation does not show, and a noisy sensor only delays the table', () => {
  const at = (motion: { rotationRateDegPerSec?: number; linearAcceleration?: number }, sec: number) => {
    const gyro = new GyroTracker();
    follow(gyro, 0, sec * 1000, () => ({ beta: 0, ...motion }));
    return gyro.posture;
  };
  assert.deepEqual([at({}, 0.5), at({ rotationRateDegPerSec: 0.2, linearAcceleration: 0.05 }, 0.5)], ['table', 'table']);
  assert.equal(at({ rotationRateDegPerSec: 5 }, 3), 'handheld');
  assert.deepEqual([at({ linearAcceleration: 0.4 }, 1), at({ linearAcceleration: 0.4 }, 1.7)], ['handheld', 'table']);
  // One that has fallen silent says nothing about now.
  const gyro = new GyroTracker();
  follow(gyro, 0, 500, () => ({ beta: 0, rotationRateDegPerSec: 20 }));
  follow(gyro, 500, 1500, () => ({ beta: 0 }));
  assert.equal(gyro.posture, 'table');
});

test('whoever knows better tells the posture', () => {
  const gyro = new GyroTracker();
  gyro.tellPosture('table');
  assert.equal(gyro.posture, 'table');
  gyro.tellPosture('handheld');
  follow(gyro, 0, 2000, () => ({ beta: 0 }));
  assert.equal(gyro.posture, 'handheld');
  gyro.tellPosture('unknown');
  follow(gyro, 2000, 3000, () => ({ beta: 0 }));
  assert.equal(gyro.posture, 'table');
});

test('the trembling of a hand moves neither the tilt nor the eye, and a turn that is meant does at once', () => {
  for (const hz of [4, 6, 10]) {
    const gyro = new GyroTracker(), tilts: number[] = [], eyes: Vec3[] = [];
    follow(gyro, 0, 6000, ms => ({ beta: 45 + tremble(ms, 1.2, hz) }), ms => {
      if (ms < 2000) return;
      tilts.push(gyro.tiltDeg);
      eyes.push(gyro.parallaxEye(D));
    });
    // Without the filters 2.4° and 17 mm.
    assert.ok(spread(tilts) < 0.1, `${hz} Hz: the tilt by ${spread(tilts)}°`);
    assert.ok(spread(eyes.map(({ y }) => y)) < 1.5, `${hz} Hz: the eye by ${spread(eyes.map(({ y }) => y))} mm`);
  }
  // 30° within 0.4 s, by a hand that trembles all the while.
  const gyro = new GyroTracker(), beta = (ms: number) => 60 - 30 * Math.max(0, Math.min(1, (ms - 2000) / 400)) + tremble(ms, 0.4);
  let behind = 0;
  follow(gyro, 0, 2600, ms => ({ beta: beta(ms) }), ms => {
    const off = 2 * Math.acos(Math.min(1, Math.abs(multiplyQuaternions(invertQuaternion(gyro.quaternion), gyro.steadyQuaternion).w))) / RAD;
    if (ms > 2000) behind = Math.max(behind, off);
  });
  assert.ok(behind < 2.6, `the eye is behind by ${behind}°`);
  close(gyro.tiltDeg, 60, 4, 'the tilt 0.2 s later');
});

test('a phone that is laid down is soon seen from the place of whoever sits at the table', () => {
  const gyro = new GyroTracker(), rest = 390;
  for (let ms = 0; ms <= 3500; ms += 16) gyro.update({ alpha: 0, beta: Math.max(0, 50 * (1 - ms / 500)), gamma: 0 }, ms, 8);
  const { x, y, z } = gyro.parallaxEye(rest);
  closeVec({ x, y, z }, [0, -0.3 * rest, rest], 15);
  assert.deepEqual([restOffsetY(0, rest), restOffsetY(-90, rest), restOffsetY(90, rest)].map(y => Math.round(y) || 0), [0, 0, -117]);
});

test('AR tells the same turn as the gyroscope, in its own world, and nothing moves when it takes over', () => {
  const earthToWorld = invertQuaternion(WORLD_TO_EARTH), gyro = new GyroTracker(), ar = new GyroTracker();
  for (const [ms, alpha, beta] of [[0, 30, 60], [500, 42, 50]] as const) {
    gyro.update({ alpha, beta, gamma: 5 }, ms);
    ar.updateFromWorld(multiplyQuaternions(earthToWorld, deviceOrientationToQuaternion(alpha, beta, 5)), ms);
  }
  close(ar.rawTiltDeg, gyro.rawTiltDeg, 1e-6);
  const told = gyro.parallaxEye(D), { x, y, z } = ar.parallaxEye(D);
  closeVec({ x, y, z }, [told.x, told.y, told.z], 1e-3);
  // Another heading: that of the world is wherever the session began.
  gyro.anchorToCamera({ x: 10, y: 20, z: 300 });
  gyro.rebase(deviceOrientationToQuaternion(200, 50, 5));
  gyro.update({ alpha: 200, beta: 50, gamma: 5 }, 516);
  const after = gyro.parallaxEye(D);
  closeVec(after, [told.x, told.y, told.z], 0.5);
  closeVec(gyro.predictShift(), [0, 0, 0], 1e-6);
});

test('the roll is how the way up is turned in the screen, and fades where that says nothing', () => {
  const up = (tiltDeg: number, rollDeg: number): Vec3 =>
    ({ x: Math.sin(rollDeg * RAD) * Math.cos(tiltDeg * RAD), y: Math.cos(rollDeg * RAD) * Math.cos(tiltDeg * RAD), z: Math.sin(tiltDeg * RAD) });
  for (const tilt of [-24, 0, 15, 45, 75]) for (const roll of [-40, -15, 0, 20, 45]) close(rollFromUp(up(tilt, roll)), roll, 1e-6, `${roll}° at ${tilt}°`);
  assert.deepEqual([up(90, 30), up(89, 40), up(-50, 20), up(-90, 0), up(0, 180), up(10, -120)].map(way => Math.round(rollFromUp(way)) || 0), [0, 0, 0, 0, 0, 0]);
  // Without a step, whichever way the device is turned over.
  for (const path of [(i: number) => up(i, 40), (i: number) => up(20, 2 * i), (i: number) => up(i, 2 * i)]) {
    for (let i = -90; i < 90; i += 0.25) {
      const step = Math.abs(rollFromUp(path(i + 0.25)) - rollFromUp(path(i)));
      assert.ok(step < 2, `${step}° at ${i}`);
    }
  }
  // From the sensor, held across as well: the way up is that of the screen as it is seen.
  const gyro = new GyroTracker();
  gyro.update({ alpha: 0, beta: 0, gamma: -80, screenOrientationAngle: 90 }, 0);
  close(gyro.rollDeg, 0, 1e-6);
  const rolled = new GyroTracker();
  rolled.update({ alpha: 200, beta: 60, gamma: -90 }, 0);
  close(rolled.rollDeg, 30, 1e-6);
});

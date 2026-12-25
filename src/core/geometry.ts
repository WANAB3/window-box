import { DEFAULT_CONFIG } from './config.js';
import type { DetectedDeviceProfile, ResolvedCameraPlace } from './devices.js';
import { CANONICAL_EYES, CANONICAL_HEAD_CENTER, RIGID_FACE, RIGID_FACE_NORMALS } from './face.js';
import type { CameraBase, CameraRigConfig, DevicePosture, GyroSample, Quaternion, ScreenOrientationAngle, Vec3 } from './types.js';

const RAD = Math.PI / 180;

/** How far away a screen of this height is looked at. */
export function restViewingDistanceMm(screenHeightMm: number): number {
  return Math.max(300, Math.min(600, 250 + screenHeightMm));
}

// ---- Quaternions ----

export const IDENTITY: Readonly<Quaternion> = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });

/** The turn `b` followed by the turn `a`. */
export function multiplyQuaternions(a: Quaternion, b: Quaternion): Quaternion {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

/** The inverse of a unit quaternion. */
export function invertQuaternion({ x, y, z, w }: Quaternion): Quaternion {
  return { x: -x, y: -y, z: -z, w };
}

export function rotateVector({ x, y, z, w }: Quaternion, v: Vec3): Vec3 {
  const tx = 2 * (y * v.z - z * v.y), ty = 2 * (z * v.x - x * v.z), tz = 2 * (x * v.y - y * v.x);
  return {
    x: v.x + w * tx + y * tz - z * ty,
    y: v.y + w * ty + z * tx - x * tz,
    z: v.z + w * tz + x * ty - y * tx,
  };
}

/** From `a` toward `b` along the shorter way. */
export function slerpQuaternions(a: Quaternion, b: Quaternion, share: number): Quaternion {
  const dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w, sign = dot < 0 ? -1 : 1;
  const angle = Math.acos(Math.min(1, Math.abs(dot))), sin = Math.sin(angle);
  const [from, to] = sin < 1e-6 ? [1 - share, share] : [Math.sin((1 - share) * angle) / sin, Math.sin(share * angle) / sin];
  const mix = (p: number, q: number) => p * from + q * to * sign;
  const x = mix(a.x, b.x), y = mix(a.y, b.y), z = mix(a.z, b.z), w = mix(a.w, b.w), size = Math.hypot(x, y, z, w);
  return { x: x / size, y: y / size, z: z / size, w: w / size };
}

const aboutZ = (degrees: number): Quaternion => ({ x: 0, y: 0, z: Math.sin(degrees * RAD / 2), w: Math.cos(degrees * RAD / 2) });

// ---- The camera rig ----

type FixedBase = Exclude<CameraBase, 'auto'>;

/** How far the camera is rolled around its lens, clockwise as seen from behind it. */
export function mountRollDegrees(base: FixedBase): 0 | 90 | 180 | 270 {
  return ({ down: 0, right: 90, up: 180, left: 270 } as const)[base];
}

/** From the upright picture to the picture of the rolled sensor, about the middle of both. */
export function uprightToSensor<T extends { x: number; y: number }>(base: FixedBase, point: T): T {
  const { x, y } = point;
  switch (base) {
    case 'down': return { ...point };
    case 'right': return { ...point, x: y, y: -x };
    case 'up': return { ...point, x: -x, y: -y };
    case 'left': return { ...point, x: -y, y: x };
  }
}

/** The inverse of `uprightToSensor`. */
export function sensorToUpright<T extends { x: number; y: number }>(base: FixedBase, point: T): T {
  return uprightToSensor(base === 'left' ? 'right' : base === 'right' ? 'left' : base, point);
}

function undoGimbal(panDeg: number, tiltDeg: number, { x, y, z }: Vec3): Vec3 {
  const sinTilt = Math.sin(tiltDeg * RAD), cosTilt = Math.cos(tiltDeg * RAD);
  const sinPan = Math.sin(panDeg * RAD), cosPan = Math.cos(panDeg * RAD);
  const up = y * cosTilt - z * sinTilt, along = y * sinTilt + z * cosTilt;
  return { x: x * cosPan - along * sinPan, y: up, z: x * sinPan + along * cosPan };
}

/**
 * Undoes the turn of a gimbal for a point of the upright picture: pan is positive to the camera's left, tilt upwards.
 * They turn the sensor, not the picture that was turned upright.
 */
export function toBaseFrame(base: FixedBase, panDeg: number, tiltDeg: number, point: Vec3): Vec3 {
  return sensorToUpright(base, undoGimbal(panDeg, tiltDeg, uprightToSensor(base, point)));
}

/** To the right and upwards from the middle of the screen, in halves of its size. */
const TOWARD: Record<ResolvedCameraPlace, readonly [number, number]> = {
  'top-left': [-1, 1], top: [0, 1], 'top-right': [1, 1],
  left: [-1, 0], center: [0, 0], right: [1, 0],
  'bottom-left': [-1, -1], bottom: [0, -1], 'bottom-right': [1, -1],
};

/** Where the bottom of a built-in camera points when the device is held at that angle. */
const HELD_BASE: Record<ScreenOrientationAngle, FixedBase> = { 0: 'down', 90: 'right', 180: 'up', 270: 'left' };

/** A place on the device in its natural orientation, as the viewer sees it when the device is held at that angle. */
function turnWithDevice(angle: ScreenOrientationAngle, [right, up]: readonly [number, number]): readonly [number, number] {
  switch (angle) {
    case 0: return [right, up];
    case 90: return [-up, right];
    case 180: return [-right, -up];
    case 270: return [up, -right];
  }
}

/**
 * The rig with the place `'auto'` replaced by that of the device. What was set by hand counts more than what the device
 * tells, each setting for itself, so that nothing else moves when somebody takes over one of them.
 */
export function resolveCameraRig(camera: CameraRigConfig, device?: DetectedDeviceProfile | null): CameraRigConfig & { place: ResolvedCameraPlace } {
  if (camera.place !== 'auto') return { ...camera, place: camera.place };
  const built = device?.camera;
  if (!built) return { ...camera, place: 'top' };
  return {
    ...camera, place: built.place,
    besideMm: camera.besideMm === DEFAULT_CONFIG.camera.besideMm ? built.besideMm : camera.besideMm,
    offsetXMm: camera.offsetXMm ?? built.offsetXMm, offsetYMm: camera.offsetYMm ?? built.offsetYMm,
    fovDeg: camera.fovDeg === DEFAULT_CONFIG.camera.fovDeg ? built.fovDeg : camera.fovDeg,
  };
}

export type CameraPose = {
  camera: CameraRigConfig;
  screenWidthMm: number;
  screenHeightMm: number;
  /** How far the screen leans back; only a `'level'` camera needs it. */
  screenTiltDeg: number;
  screenOrientationAngle?: ScreenOrientationAngle;
  gimbalPanDeg?: number;
  gimbalTiltDeg?: number;
  /** See `CameraEyeMeasurement.pictureUpright`. */
  pictureUpright?: boolean;
  /** What the place `'auto'` stands for. */
  detectedDevice?: DetectedDeviceProfile | null;
  /** See `ViewportBounds`. They count for the camera of the detected device; any other is placed around the drawn area. */
  boxOffsetXMm?: number;
  boxOffsetYMm?: number;
};

/** Where the lens is, to the right of and above the middle of the drawn area as the viewer sees it. */
export function lensPosition(pose: CameraPose): { x: number; y: number } {
  const { camera: rig, screenWidthMm, screenHeightMm, screenOrientationAngle = 0, detectedDevice, boxOffsetXMm = 0, boxOffsetYMm = 0 } = pose;
  const camera = resolveCameraRig(rig, detectedDevice);
  // It stays where it is on the device, however little of the screen is drawn on.
  const builtInto = rig.place === 'auto' && detectedDevice || null;
  const angle = builtInto || camera.base === 'auto' ? screenOrientationAngle : 0, turned = angle % 180 !== 0;
  const width = builtInto?.widthMm ?? (turned ? screenHeightMm : screenWidthMm), height = builtInto?.heightMm ?? (turned ? screenWidthMm : screenHeightMm);
  const [right, up] = TOWARD[camera.place];
  // Beside a corner the camera stands at the side of the screen.
  const [x, y] = turnWithDevice(angle, [
    camera.offsetXMm ?? right * (width / 2 + camera.besideMm),
    camera.offsetYMm ?? up * (height / 2 + (right === 0 ? camera.besideMm : 0)),
  ]);
  return builtInto ? { x: x - boxOffsetXMm, y: y - boxOffsetYMm } : { x, y };
}

/** A point of the camera frame in the screen frame. */
export function cameraToScreen(eyeCamMm: Vec3, pose: CameraPose): Vec3 {
  const { camera, screenTiltDeg, screenOrientationAngle = 0, gimbalPanDeg = 0, gimbalTiltDeg = 0, pictureUpright = false } = pose;
  const base = camera.base !== 'auto' ? camera.base : pictureUpright ? 'down' : HELD_BASE[screenOrientationAngle];
  const seen = camera.mirror ? { ...eyeCamMm, x: -eyeCamMm.x } : eyeCamMm;
  const { x, y, z } = sensorToUpright(base, undoGimbal(gimbalPanDeg, gimbalTiltDeg, seen));
  const lens = lensPosition(pose);
  // The camera looks at the viewer: what is on its right is on their left.
  if (camera.mountFrame === 'screen') return { x: lens.x - x, y: lens.y - y, z };
  const sin = Math.sin(screenTiltDeg * RAD), cos = Math.cos(screenTiltDeg * RAD);
  return { x: lens.x - x, y: lens.y - y * cos - z * sin, z: z * cos - y * sin };
}

// ---- The gyroscope ----

/**
 * How far the way up, a unit vector of the screen frame, is turned to the right in the screen: positive for a device that
 * is turned to the left. Where that says nothing it goes to 0 without a step: on a table every device is turned somehow,
 * and whoever lies under one takes the screen's own way up for theirs.
 */
export function rollFromUp({ x, y, z }: Vec3): number {
  const level = Math.hypot(x, y);
  if (level < 1e-6) return 0;
  const lying = ramp(level, 0.04, 0.22), overturned = ramp(y / level, 0.05, 0.35), supine = ramp(Math.asin(Math.max(-1, Math.min(1, z))) / RAD, -45, -25);
  return Math.max(-MOST_ROLL_DEG, Math.min(MOST_ROLL_DEG, Math.atan2(x, y) / RAD)) * lying * overturned * supine;
}

/**
 * How far the glass leans back from upright: 0 when it is vertical in any orientation, 90 when it lies on its back,
 * negative when it leans toward the viewer.
 */
export function computeScreenTiltFromOrientation(betaDeg: number, gammaDeg: number): number {
  const { x, y, z } = upInDevice(betaDeg, gammaDeg);
  return Math.atan2(z, Math.hypot(x, y)) / RAD;
}

/** The way up in the frame of the device. */
function upInDevice(betaDeg: number, gammaDeg: number): Vec3 {
  const beta = betaDeg * RAD, gamma = gammaDeg * RAD;
  return { x: -Math.cos(beta) * Math.sin(gamma), y: Math.sin(beta), z: Math.cos(beta) * Math.cos(gamma) };
}

/** The shortest turn that takes a unit vector to `+z`. */
function turnToZ({ x, y, z }: Vec3): Quaternion {
  const size = Math.hypot(x, y, 1 + z);
  // Upside down every half turn about a level axis is as short.
  return size < 1e-6 ? { x: 1, y: 0, z: 0, w: 0 } : { x: y / size, y: -x / size, z: 0, w: (1 + z) / size };
}

/**
 * From the current screen frame to the earth's (x east, y north, z up). Without `alphaDeg` north is unknown. Near the
 * vertical `gammaDeg` then jumps by up to 180° while the device hardly moves, so only the way up counts.
 */
export function deviceOrientationToQuaternion(alphaDeg: number | null, betaDeg: number, gammaDeg: number, screenOrientationAngle: ScreenOrientationAngle = 0): Quaternion {
  if (alphaDeg === null) return multiplyQuaternions(turnToZ(upInDevice(betaDeg, gammaDeg)), aboutZ(-screenOrientationAngle));
  const beta = betaDeg * RAD / 2, gamma = gammaDeg * RAD / 2;
  const aboutX = { x: Math.sin(beta), y: 0, z: 0, w: Math.cos(beta) }, aboutY = { x: 0, y: Math.sin(gamma), z: 0, w: Math.cos(gamma) };
  return multiplyQuaternions(multiplyQuaternions(multiplyQuaternions(aboutZ(alphaDeg), aboutX), aboutY), aboutZ(-screenOrientationAngle));
}

/** From the world of ARKit and ARCore, where `+y` is up, to the earth's of `deviceOrientationToQuaternion`. */
export const WORLD_TO_EARTH: Readonly<Quaternion> = Object.freeze({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 });
export const worldToEarth = (quaternion: Quaternion): Quaternion => multiplyQuaternions(WORLD_TO_EARTH, quaternion);

/** The way that a turn goes, as an axis whose length is its angle in degrees. */
function turnVector({ x, y, z, w }: Quaternion): Vec3 {
  const sin = Math.hypot(x, y, z), scale = sin < 1e-9 ? 2 : 2 * Math.atan2(sin, Math.abs(w)) / sin, sign = w < 0 ? -1 : 1;
  return { x: x * scale * sign / RAD, y: y * scale * sign / RAD, z: z * scale * sign / RAD };
}
const length = ({ x, y, z }: Vec3) => Math.hypot(x, y, z);
const angleBetween = (a: Quaternion, b: Quaternion) => length(turnVector(multiplyQuaternions(invertQuaternion(a), b)));
const covered = (seconds: number, timeSec: number) => timeSec > 0 ? 1 - Math.exp(-seconds / timeSec) : 1;
/** From 0 at `low` to 1 at `high`, without a corner. */
const ramp = (value: number, low: number, high: number) => {
  const share = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return share * share * (3 - 2 * share);
};

const HISTORY_MS = 600;
const NEAREST_MM = 120;
// Further aside the glass is seen too flat to show anything.
const WIDEST = Math.tan(55 * RAD);

// Whether the device lies or stands still. A hand trembles by tens of degrees a second.
const CALM_DEG_PER_SEC = 1.3, STIRRED_DEG_PER_SEC = 3, STIRRED_DEG = 2.5;
const CALM_M_PER_SEC2 = 0.18, CALM_SEC = 0.35;
// Some sensors never tell less than the tremble of a hand. No hand holds the angle as still for that long.
const CALM_WITHOUT_PROOF_SEC = 1.5;
/** From this tilt on a device that lies still is on a table. */
const TABLE_DEG = 72;
// `devicemotion` that has not been told for this long says nothing about now.
const MOTION_STALE_MS = 250;

// The tilt that is shown. What is less than the tremble of a hand is followed slowly, and what is more at once.
const TILT_TREMBLE_DEG = 1.6, TILT_MEANT_DEG = 6, TILT_SLOW_SEC = 1.1, TILT_QUICK_SEC = 0.14, TILT_IGNORED_DEG = 0.5;
const LOCKED_SLOW_SEC = 1.5, LOCKED_QUICK_SEC = 0.4;

const MOST_ROLL_DEG = 45;

// The turn that is shown. A tremble goes to and fro, so its mean speed is small however fast it is, and a turn that is
// meant has one. The leash is how far the steady turn may be behind in the meantime.
const REST_SEC = 0.6, LEASH_DEG = 2.5, TREND_SEC = 0.15, DRIFTS_DEG_PER_SEC = 3.5, TURNS_DEG_PER_SEC = 10, IGNORED_DEG = 0.25;
const SET_OUT_SEC = 0.1, SETTLE_SEC = 0.9;
// No hand turns so far between two readings: there was a gap.
const JUMP_DEG = 4.5;

// Whoever has laid the device down sits before it already, so that pose is the middle sooner than one in the hand.
const RECENTER_ON_TABLE_SEC = 0.6;

// On a table the person sits at the lower edge instead of hanging over the middle: that share of the distance at rest.
const SITS_BELOW = 0.3;

/** How far below the middle of a screen that leans back like that its viewer is, while nothing has seen them. */
export function restOffsetY(tiltDeg: number, restDistanceMm: number): number {
  const flat = Math.max(0, Math.sin(tiltDeg * RAD));
  return -SITS_BELOW * restDistanceMm * flat * flat;
}

/** Keeps an eye before the glass and out of where the glass is seen too flat. */
export function limitAside(eye: Vec3): Vec3 {
  const z = Math.max(NEAREST_MM, eye.z), aside = Math.hypot(eye.x, eye.y), share = aside > WIDEST * z ? WIDEST * z / aside : 1;
  return { x: eye.x * share, y: eye.y * share, z };
}

/**
 * Follows how the device is turned, and what that means for an eye that stays where it is. Next to the turn as it is
 * measured there is a steady one without the trembling of the hand, which is what pictures are drawn with.
 *
 * Browsers may tell nothing while nothing changes, so the time has to be told as well, with `advance`.
 */
export class GyroTracker {
  private now: Quaternion | null = null;
  private steady: Quaternion = IDENTITY;
  private reference: Quaternion = IDENTITY;
  private anchor: { at: Quaternion; eye: Vec3; earth: Vec3 } | null = null;
  private history: { ms: number; q: Quaternion; steady: Quaternion }[] = [];
  private angle: ScreenOrientationAngle = 0;
  private tilt = 0;
  private measured = 0;
  /** Until when the filters have been run. */
  private clockMs = -Infinity;
  /** The turn without the steps of the sensor, whose speed tells whether the device moves. */
  private smooth: Quaternion = IDENTITY;
  private speed = 0;
  /** The mean speed about each axis, and the mean of that, in which no tremble is left. */
  private means: [Vec3, Vec3] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
  /** From 0, a hand that holds still, to 1, one that turns the device. */
  private turning = 0;
  private motion: { ms: number; speed: number; force: number } | null = null;
  /** Since when the device has not moved, and its mean tilt since. */
  private calm: { sec: number; tilt: number } | null = null;
  /** The tilt of a device that lies or stands still. `reached`: it is the one that is shown. */
  private lock: { tilt: number; mean: number; reached: boolean } | null = null;
  private told: DevicePosture = 'unknown';
  private recenterSec = 0;

  /** Whether the gyroscope has told anything yet. */
  get active(): boolean { return this.now !== null; }
  /** How far the screen leans back, without the trembling of the hand. */
  get tiltDeg(): number { return this.tilt; }
  /** How far the way up is turned to the right in the screen, at most 45° and without the trembling of the hand. */
  get rollDeg(): number { return this.now ? rollFromUp(rotateVector(invertQuaternion(this.steady), { x: 0, y: 0, z: 1 })) : 0; }
  /** The tilt as it was last measured. */
  get rawTiltDeg(): number { return this.measured; }
  get screenOrientationAngle(): ScreenOrientationAngle { return this.angle; }
  get quaternion(): Quaternion { return this.now ?? IDENTITY; }
  /** The same without the trembling of the hand. */
  get steadyQuaternion(): Quaternion { return this.now ? this.steady : IDENTITY; }
  /** What the device is turned from, in `parallaxEye`. */
  get referenceQuaternion(): Quaternion { return this.reference; }
  get posture(): DevicePosture {
    if (this.told !== 'unknown') return this.told;
    if (!this.now) return 'unknown';
    if (!this.lock) return 'handheld';
    return this.lock.tilt >= TABLE_DEG ? 'table' : 'stand';
  }

  /** Somebody knows better than the sensors how the device is kept; `'unknown'` leaves it to them again. */
  tellPosture(posture: DevicePosture): void {
    this.told = posture;
    if (posture === 'handheld') this.lock = this.calm = null;
  }

  /** `recenterSec` is how fast the present pose becomes the middle; 0 is never. A sample that is older than the last is dropped. */
  update({ alpha, beta, gamma, screenOrientationAngle = this.angle, rotationRateDegPerSec, linearAcceleration }: GyroSample, nowMs: number, recenterSec = 0): void {
    if (!this.take(deviceOrientationToQuaternion(alpha, beta, gamma, screenOrientationAngle), computeScreenTiltFromOrientation(beta, gamma), screenOrientationAngle, nowMs, recenterSec)) return;
    if (rotationRateDegPerSec !== undefined || linearAcceleration !== undefined) {
      const share = this.motion ? covered((nowMs - this.motion.ms) / 1000, 0.1) : 1, last = this.motion ?? { speed: 0, force: 0 };
      this.motion = {
        ms: nowMs, speed: last.speed + ((rotationRateDegPerSec ?? 0) - last.speed) * share, force: last.force + ((linearAcceleration ?? 0) - last.force) * share,
      };
    }
  }

  /** The same from AR: how the screen frame is turned in a world whose `+y` is up. */
  updateFromWorld(quaternion: Quaternion, nowMs: number, recenterSec = 0): void {
    const q = worldToEarth(quaternion), out = rotateVector(q, { x: 0, y: 0, z: 1 });
    this.take(q, Math.asin(Math.max(-1, Math.min(1, out.z))) / RAD, this.angle, nowMs, recenterSec);
  }

  /** Another source tells the turn from now on, whose heading is another: what was measured last is `now` for it. */
  rebase(now: Quaternion): void {
    if (!this.now) return;
    const change = multiplyQuaternions(now, invertQuaternion(this.now)), moved = (q: Quaternion) => multiplyQuaternions(change, q);
    this.now = now;
    [this.steady, this.smooth, this.reference] = [moved(this.steady), moved(this.smooth), moved(this.reference)];
    this.history = this.history.map(entry => ({ ms: entry.ms, q: moved(entry.q), steady: moved(entry.steady) }));
    if (this.anchor) this.anchorToCamera(this.anchor.eye, moved(this.anchor.at));
  }

  private take(q: Quaternion, tilt: number, angle: ScreenOrientationAngle, nowMs: number, recenterSec: number): boolean {
    const lastMs = this.history.at(-1)?.ms ?? nowMs;
    if (nowMs < lastMs) return false;
    if (this.now === null) {
      this.steady = this.smooth = this.reference = q;
      this.tilt = tilt;
      this.clockMs = nowMs;
    } else if (angle !== this.angle) {
      // The screen frame itself has turned: what was known in the old one no longer holds.
      const turned = aboutZ(this.angle - angle);
      this.reference = multiplyQuaternions(this.reference, turned);
      this.steady = this.smooth = q;
      this.means = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
      this.history = [];
      this.anchor = null;
    }
    this.now = q;
    this.measured = tilt;
    this.angle = angle;
    this.recenterSec = recenterSec;
    this.advance(nowMs);
    this.history.push({ ms: nowMs, q, steady: this.steady });
    while (this.history.length > 2 && this.history[0]!.ms < nowMs - HISTORY_MS) this.history.shift();
    return true;
  }

  /** Lets the time pass in which nothing new is told. To be called for each picture. */
  advance(nowMs: number): void {
    const seconds = (nowMs - this.clockMs) / 1000;
    if (!this.now || !(seconds > 0)) return;
    this.clockMs = nowMs;
    this.watch(this.now, seconds, nowMs);
    this.steadyTurn(this.now, seconds);
    this.steadyTilt(seconds);
    if (this.recenterSec > 0) {
      const timeSec = this.posture === 'table' ? Math.min(RECENTER_ON_TABLE_SEC, this.recenterSec) : this.recenterSec;
      this.reference = slerpQuaternions(this.reference, this.steady, covered(seconds, timeSec));
    }
  }

  /** Tells whether the device is held or lies still. */
  private watch(now: Quaternion, seconds: number, nowMs: number): void {
    const next = slerpQuaternions(this.smooth, now, covered(seconds, 0.05)), turn = turnVector(multiplyQuaternions(next, invertQuaternion(this.smooth)));
    this.smooth = next;
    this.speed += (length(turn) / seconds - this.speed) * covered(seconds, 0.08);
    const [mean, trend] = this.means, share = covered(seconds, TREND_SEC);
    for (const axis of ['x', 'y', 'z'] as const) {
      mean[axis] += (turn[axis] / seconds - mean[axis]) * share;
      trend[axis] += (mean[axis] - trend[axis]) * share;
    }

    const motion = this.motion && nowMs - this.motion.ms < MOTION_STALE_MS ? this.motion : null, speed = Math.max(this.speed, motion?.speed ?? 0);
    if (this.lock) {
      const { lock } = this;
      if (this.told !== 'table' && this.told !== 'stand' && (speed > STIRRED_DEG_PER_SEC || Math.abs(this.measured - lock.tilt) > STIRRED_DEG)) {
        this.lock = this.calm = null;
        return;
      }
      lock.mean += (this.measured - lock.mean) * covered(seconds, 1);
      if (Math.abs(lock.mean - lock.tilt) > TILT_IGNORED_DEG) lock.tilt = lock.mean;
      return;
    }
    if (this.told === 'handheld' || !(speed < CALM_DEG_PER_SEC)) {
      this.calm = null;
      return;
    }
    this.calm ??= { sec: 0, tilt: this.measured };
    this.calm.sec += seconds;
    this.calm.tilt += (this.measured - this.calm.tilt) * Math.min(1, seconds / this.calm.sec);
    if (this.calm.sec >= ((motion?.force ?? 0) < CALM_M_PER_SEC2 ? CALM_SEC : CALM_WITHOUT_PROOF_SEC)) {
      this.lock = { tilt: this.calm.tilt, mean: this.calm.tilt, reached: false };
    }
  }

  private steadyTurn(now: Quaternion, seconds: number): void {
    const off = angleBetween(this.steady, now);
    if (off > JUMP_DEG) {
      this.steady = now;
      this.turning = 1;
      return;
    }
    const meant = ramp(length(this.means[1]), DRIFTS_DEG_PER_SEC, TURNS_DEG_PER_SEC);
    this.turning += (meant - this.turning) * covered(seconds, meant > this.turning ? SET_OUT_SEC : SETTLE_SEC);
    const ignores = this.lock ? 1 : Math.min(1, (off / IGNORED_DEG) ** 2);
    const share = covered(seconds, REST_SEC * (1 - this.turning) ** 2) * (this.turning + (1 - this.turning) * ignores), leash = LEASH_DEG * (1 - this.turning);
    this.steady = slerpQuaternions(this.steady, now, off * (1 - share) > leash ? 1 - leash / off : share);
  }

  private steadyTilt(seconds: number): void {
    const { lock } = this, off = (lock?.tilt ?? this.measured) - this.tilt, far = Math.abs(off);
    let timeSec = TILT_SLOW_SEC * (TILT_QUICK_SEC / TILT_SLOW_SEC) ** ramp(far, TILT_TREMBLE_DEG, TILT_MEANT_DEG);
    if (lock) {
      lock.reached ||= far < 0.02;
      timeSec = lock.reached ? LOCKED_SLOW_SEC : Math.min(LOCKED_QUICK_SEC, timeSec);
    }
    this.tilt += off * covered(seconds, timeSec) * (lock ? 1 : Math.min(1, (far / TILT_IGNORED_DEG) ** 2));
  }

  /** Forgets everything, as before the first sample. */
  reset(): void { Object.assign(this, new GyroTracker()); }

  /** How the device was turned at that time, as far as it is remembered. */
  quaternionAt(ms: number): Quaternion { return this.recall(ms, 'q', this.quaternion); }
  /** The same without the trembling of the hand. */
  steadyQuaternionAt(ms: number): Quaternion { return this.recall(ms, 'steady', this.steadyQuaternion); }

  private recall(ms: number, which: 'q' | 'steady', latest: Quaternion): Quaternion {
    const after = this.history.findIndex(entry => entry.ms >= ms);
    if (after < 0) return latest;
    const b = this.history[after]!, a = this.history[after - 1];
    return a ? slerpQuaternions(a[which], b[which], (ms - a.ms) / (b.ms - a.ms)) : b[which];
  }

  /** The way the device is held now becomes the middle. */
  recenter(): void { this.reference = this.steadyQuaternion; }

  /**
   * Where a viewer who was at the place of rest and has not moved is now. `sensitivity` enlarges how far aside that is,
   * not the distance. The place of rest is before the middle, and toward the lower edge of a screen on a table.
   */
  parallaxEye(restDistanceMm: number, sensitivity = 1): Vec3 {
    const turn = multiplyQuaternions(invertQuaternion(this.steadyQuaternion), this.reference);
    const { x, y, z } = rotateVector(turn, { x: 0, y: 0, z: restDistanceMm });
    return limitAside({ x: x * sensitivity, y: y * sensitivity + restOffsetY(this.tilt, restDistanceMm), z });
  }

  /** Remembers where on earth the camera saw the eye while the device was turned like `atQuaternion`. */
  anchorToCamera(cameraEyeMm: Vec3, atQuaternion: Quaternion = this.steadyQuaternion): void {
    this.anchor = { at: atQuaternion, eye: { ...cameraEyeMm }, earth: rotateVector(atQuaternion, cameraEyeMm) };
  }

  releaseAnchor(): void { this.anchor = null; }

  /** Takes a point of the screen frame of the anchor to that of `to`; to that of the steady turn if left out. */
  turnSinceAnchor(to: Quaternion = this.steadyQuaternion): Quaternion {
    return this.anchor ? multiplyQuaternions(invertQuaternion(to), this.anchor.at) : IDENTITY;
  }

  /** How far the anchored eye has moved in the screen frame only because the device has turned since. */
  predictShift(): Vec3 {
    if (!this.anchor) return { x: 0, y: 0, z: 0 };
    const { eye, earth } = this.anchor, now = rotateVector(invertQuaternion(this.steadyQuaternion), earth);
    return { x: now.x - eye.x, y: now.y - eye.y, z: now.z - eye.z };
  }
}

// ---- The eyes from the landmarks of a face ----

export type LandmarkPicture = {
  widthPx: number;
  heightPx: number;
  /** What the longer side of the picture sees. */
  fovDeg: number;
  ipdMm: number;
  /**
   * How the head is turned as MediaPipe tells it, in the first three columns of `facialTransformationMatrixes[0].data`. The
   * fit only starts from it, so it need not be exact.
   */
  headTransform?: ArrayLike<number>;
};

export type SolvedEyes = {
  rightEyeCamMm: Vec3;
  leftEyeCamMm: Vec3;
  /** The middle of the skull. It stays where it is while the head turns. */
  headCenterCamMm: Vec3;
  /** How far the face is turned from the axis of the camera: positive to the person's left, and upwards. */
  headYawDeg: number;
  headPitchDeg: number;
  /** From 1, a face that looks within 25° of the camera, to 0, one that looks 75° or more past it. */
  facingShare: number;
  /**
   * The place to draw for: between the eyes of a face that looks to the camera. Of one that looks away the eyes swing around
   * the skull and are half hidden, so it nears where they would be if that head looked to the camera.
   */
  stabilizedEyeCamMm: Vec3;
  /** How far the landmarks are from the fitted face, as the root of the mean square in which those that count less do so. */
  errorPx: number;
};

type Row = [number, number, number];
/** Of the canonical face, in its centimetres: half its width, and how far the middle between the eyes is from that of the skull. */
const HALF_WIDTH = Math.max(...[...RIGID_FACE.values()].map(([x]) => x));
const EYES_FROM_CENTER = Math.hypot(...CANONICAL_HEAD_CENTER.map((value, i) => (CANONICAL_EYES.right[i]! + CANONICAL_EYES.left[i]!) / 2 - value));

const dot = (a: Row, b: Row) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Row, b: Row): Row => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const within1 = (cosine: number) => Math.max(-1, Math.min(1, cosine));
const unit = (a: Row): Row => {
  const size = Math.sqrt(dot(a, a));
  return [a[0] / size, a[1] / size, a[2] / size];
};

/** Solves a small linear system in place, or gives null when it has no single solution. */
function solve(rows: number[][]): number[] | null {
  const n = rows.length;
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(rows[k]![i]!) > Math.abs(rows[pivot]![i]!)) pivot = k;
    [rows[i], rows[pivot]] = [rows[pivot]!, rows[i]!];
    const row = rows[i]!;
    if (!(Math.abs(row[i]!) > 1e-30)) return null;
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const share = rows[k]![i]! / row[i]!;
      for (let m = i; m <= n; m++) rows[k]![m]! -= share * row[m]!;
    }
  }
  return rows.map((row, i) => row[n]! / row[i]!);
}

type Rows = [Row, Row, Row];
type Pose = { rows: Rows; t: Row };
/** A landmark: where it is on the face, which way the skin faces there, and where the picture has it. */
type Mark = { point: Row; normal: Row; u: number; v: number; depth: number };

const turned = ([a, b, c]: Rows, v: Row): Row => [dot(a, v), dot(b, v), dot(c, v)];
const place = ({ rows, t }: Pose, point: Row): Row => {
  const [x, y, z] = turned(rows, point);
  return [x + t[0], y + t[1], z + t[2]];
};

/** Beyond it, at 95° from the camera, no face is seen: what fits there is a hollow mask, whose nose points away. */
const TURNED_AWAY = 0.1;
const looksHere = (rows: Rows) => rows[2][2] < TURNED_AWAY && rows.every(row => row.every(Number.isFinite));
/** A face that looks straight into the camera. */
const FRONTAL: Rows = [[1, 0, 0], [0, -1, 0], [0, 0, -1]];

/**
 * How the head is about turned, for a camera that is far away: the picture is then a linear function of the face. A flat
 * picture fits nearly as well to a head that is turned the other way. The depth of the landmarks tells the two apart.
 */
function roughTurn(marks: Mark[], hint: ArrayLike<number> | undefined): { rows: Rows; told: boolean } {
  const fit = (value: (mark: Mark) => number): Row | null => {
    const normal = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]);
    for (const mark of marks) {
      const row = [...mark.point, 1, value(mark)];
      for (let a = 0; a < 4; a++) for (let b = 0; b < 5; b++) normal[a]![b]! += row[a]! * row[b]!;
    }
    return solve(normal)?.slice(0, 3) as Row | undefined ?? null;
  };
  const down = fit(({ v }) => v), away = fit(({ depth }) => depth);
  // Landmarks without a depth all have the same.
  if (down && away && dot(away, away) > 0.1 * dot(down, down)) {
    const z = unit(away), x = unit(cross(down, z)), rows: Rows = [x, cross(z, x), z];
    if (looksHere(rows)) return { rows, told: true };
  }
  if (hint) {
    // By columns, and with `y` up and `z` toward the viewer.
    const x = unit([hint[0]!, hint[4]!, hint[8]!]), y = unit([-hint[1]!, -hint[5]!, -hint[9]!]), rows: Rows = [x, y, cross(x, y)];
    if (looksHere(rows)) return { rows, told: true };
  }
  const across = fit(({ u }) => u);
  if (!across || !down) return { rows: FRONTAL, told: false };
  const x = unit(across), z = unit(cross(x, down)), rows: Rows = [x, cross(z, x), z];
  return { rows: looksHere(rows) ? rows : FRONTAL, told: false };
}

/** Where the skull hides the skin, MediaPipe puts the landmark on the outline, and the head would seem narrower and further away. */
const HIDDEN = { from: 0.4, to: -0.05, share: 0.05 } as const;
/** An error up to that share of the half width of the head is one of the shape or a tremble. A turned head has hidden landmarks, which are further off. */
const FITS = { frontal: 0.2, turned: 0.1 } as const, HIDES_FROM_DEG = 20, HIDES_DEG = 42;

/** How much each landmark counts for a head that is about there: its place alone, and how far it is off. */
function weighing({ rows, t }: Pose, halfWidth: number): { hides: number; weigh: (mark: Mark, off: number) => number } {
  const hides = ramp(Math.acos(within1((rows[0][2] * t[0] + rows[1][2] * t[1] + rows[2][2] * t[2]) / -Math.hypot(...t))) / RAD, HIDES_FROM_DEG, HIDES_DEG);
  const fits = (FITS.frontal + (FITS.turned - FITS.frontal) * hides) * halfWidth / t[2];
  const weigh = ({ normal, u, v }: Mark, off: number) => {
    const [x, y, z] = turned(rows, normal), seen = ramp(-(x * u + y * v + z) / Math.hypot(u, v, 1), HIDDEN.to, HIDDEN.from);
    return (1 - hides * (1 - HIDDEN.share) * (1 - seen)) * (off > fits ? (fits / off) ** 2 : 1);
  };
  return { hides, weigh };
}

/** Where a head that is turned like that is, from the landmarks that are not hidden. */
function placeTurned(rows: Rows, marks: Mark[], halfWidth: number): Pose | null {
  const normal = Array.from({ length: 3 }, () => [0, 0, 0, 0]), { weigh } = weighing({ rows, t: [0, 0, 1] }, halfWidth);
  for (const mark of marks) {
    const [x, y, z] = turned(rows, mark.point), weight = weigh(mark, 0);
    for (const [row, on] of [[[1, 0, -mark.u], mark.u * z - x], [[0, 1, -mark.v], mark.v * z - y]] as const) {
      const equation = [...row, on];
      for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) normal[a]![b]! += weight * equation[a]! * equation[b]!;
    }
  }
  const t = solve(normal) as Row | null;
  return t && t[2] > halfWidth ? { rows, t } : null;
}

/** One step of Gauss and Newton toward the pose in which the face is seen like that, with a small turn and a shift. */
function refine(pose: Pose, marks: Mark[], halfWidth: number, told: Rows | null): { pose: Pose; error: number; moved: number } | null {
  const normal = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0, 0, 0]), { hides, weigh } = weighing(pose, halfWidth);
  let error = 0, sum = 0;
  for (const mark of marks) {
    const [x, y, z] = place(pose, mark.point), u = x / z, v = y / z, inverse = 1 / z, offU = mark.u - u, offV = mark.v - v;
    const rx = x - pose.t[0], ry = y - pose.t[1], rz = z - pose.t[2], weight = weigh(mark, Math.hypot(offU, offV));
    // How the point in the picture moves with the shift, and with the turn about the middle of the face.
    for (const [du, dv, dw, off] of [[inverse, 0, -u * inverse, offU], [0, inverse, -v * inverse, offV]] as const) {
      const row = [dw * ry - dv * rz, du * rz - dw * rx, dv * rx - du * ry, du, dv, dw, off];
      for (let a = 0; a < 6; a++) for (let b = 0; b < 7; b++) normal[a]![b]! += weight * row[a]! * row[b]!;
      error += weight * off * off;
    }
    sum += weight;
  }
  if (told) {
    // The turn from here to the one that was told, about each axis of the camera.
    const columns = (rows: Rows, k: number): Row => [rows[0][k]!, rows[1][k]!, rows[2][k]!], trust = TOLD_COUNTS * hides * (halfWidth / pose.t[2]) ** 2;
    for (const k of [0, 1, 2]) cross(columns(pose.rows, k), columns(told, k)).forEach((off, axis) => { normal[axis]![6]! += trust * off / 2; });
    for (const axis of [0, 1, 2]) normal[axis]![axis]! += trust;
  }
  const step = solve(normal);
  if (!step) return null;
  const [a, b, c, dx, dy, dz] = step as [number, number, number, number, number, number], angle = Math.hypot(a, b, c);
  const share = angle > 0 ? Math.sin(angle / 2) / angle : 0.5, turn = { x: a * share, y: b * share, z: c * share, w: Math.cos(angle / 2) };
  const columns = [0, 1, 2].map(k => rotateVector(turn, { x: pose.rows[0][k]!, y: pose.rows[1][k]!, z: pose.rows[2][k]! }));
  const row = (axis: 'x' | 'y' | 'z'): Row => [columns[0]![axis], columns[1]![axis], columns[2]![axis]];
  return {
    pose: { rows: [row('x'), row('y'), row('z')], t: [pose.t[0] + dx, pose.t[1] + dy, pose.t[2] + dz] },
    error: Math.sqrt(error / sum), moved: angle + Math.hypot(dx, dy, dz) / Math.abs(pose.t[2]),
  };
}

/** With half of the face hidden the picture hardly tells how the head is turned. What MediaPipe has made of that then counts as so many landmarks. */
const TOLD_COUNTS = 5;
const STEPS = 30;
/** What is further off than this share of the half width of the head is no face. */
const NO_FACE_SHARE = 0.22;
// How far a face may look past the camera until its eyes count less, and from where on only its skull does.
const FACES_DEG = 25, LOOKS_AWAY_DEG = 75;

/**
 * Both eyes and the skull in the camera frame from the 468 or 478 landmarks of MediaPipe, given in shares of the picture.
 * The rigid part of the canonical face is fitted to them in perspective, so neither speech nor a turned head changes the
 * distance. Null when the landmarks are not those of a face before the camera.
 */
export function solveEyesFromLandmarks(landmarks: ReadonlyArray<{ x: number; y: number; z?: number }>, { widthPx, heightPx, fovDeg, ipdMm, headTransform }: LandmarkPicture): SolvedEyes | null {
  const focal = Math.max(widthPx, heightPx) / 2 / Math.tan(fovDeg * RAD / 2);
  const scale = ipdMm / Math.hypot(...CANONICAL_EYES.right.map((value, i) => value - CANONICAL_EYES.left[i]!));
  const sized = ([x, y, z]: Readonly<Row>): Row => [x * scale, y * scale, z * scale], halfWidth = HALF_WIDTH * scale;
  const marks: Mark[] = [];
  for (const [index, point] of RIGID_FACE) {
    const landmark = landmarks[index];
    if (!landmark || !Number.isFinite(landmark.x) || !Number.isFinite(landmark.y)) return null;
    const { x, y, z = 0 } = landmark;
    // The depth is in the scale of `x`.
    marks.push({
      point: sized(point), normal: RIGID_FACE_NORMALS.get(index)!, u: (x - 0.5) * widthPx / focal, v: (y - 0.5) * heightPx / focal,
      depth: Number.isFinite(z) ? z * widthPx / focal : 0,
    });
  }
  const rough = roughTurn(marks, headTransform);
  let pose = placeTurned(rough.rows, marks, halfWidth), error = Infinity;
  for (let i = 0; pose && i < STEPS; i++) {
    const next = refine(pose, marks, halfWidth, rough.told ? rough.rows : null);
    if (!next) return null;
    ({ pose, error } = next);
    if (next.moved < 1e-7) break;
  }
  if (!pose || !looksHere(pose.rows) || !(error * pose.t[2] < NO_FACE_SHARE * halfWidth)) return null;
  const { rows } = pose, at = (point: Readonly<Row>): Vec3 => {
    const [x, y, z] = place(pose, sized(point));
    return { x, y, z };
  };
  const right = at(CANONICAL_EYES.right), left = at(CANONICAL_EYES.left), head = at(CANONICAL_HEAD_CENTER), away = length(head);
  if (!(right.z > 0 && left.z > 0 && away > EYES_FROM_CENTER * scale)) return null;
  const past = Math.acos(within1(-(rows[0][2] * head.x + rows[1][2] * head.y + rows[2][2] * head.z) / away)) / RAD;
  const facingShare = 1 - ramp(past, FACES_DEG, LOOKS_AWAY_DEG), nearer = 1 - EYES_FROM_CENTER * scale / away;
  const stabilized = (axis: 'x' | 'y' | 'z') => head[axis] * nearer + ((right[axis] + left[axis]) / 2 - head[axis] * nearer) * facingShare;
  return {
    rightEyeCamMm: right, leftEyeCamMm: left, headCenterCamMm: head,
    headYawDeg: Math.atan2(rows[0][2], -rows[2][2]) / RAD, headPitchDeg: Math.asin(within1(-rows[1][2])) / RAD,
    facingShare, stabilizedEyeCamMm: { x: stabilized('x'), y: stabilized('y'), z: stabilized('z') }, errorPx: error * focal,
  };
}

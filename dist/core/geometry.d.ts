import type { DetectedDeviceProfile, ResolvedCameraPlace } from './devices.js';
import type { CameraBase, CameraRigConfig, DevicePosture, GyroSample, Quaternion, ScreenOrientationAngle, Vec3 } from './types.js';
/** How far away a screen of this height is looked at. */
export declare function restViewingDistanceMm(screenHeightMm: number): number;
export declare const IDENTITY: Readonly<Quaternion>;
/** The turn `b` followed by the turn `a`. */
export declare function multiplyQuaternions(a: Quaternion, b: Quaternion): Quaternion;
/** The inverse of a unit quaternion. */
export declare function invertQuaternion({ x, y, z, w }: Quaternion): Quaternion;
export declare function rotateVector({ x, y, z, w }: Quaternion, v: Vec3): Vec3;
/** From `a` toward `b` along the shorter way. */
export declare function slerpQuaternions(a: Quaternion, b: Quaternion, share: number): Quaternion;
type FixedBase = Exclude<CameraBase, 'auto'>;
/** How far the camera is rolled around its lens, clockwise as seen from behind it. */
export declare function mountRollDegrees(base: FixedBase): 0 | 90 | 180 | 270;
/** From the upright picture to the picture of the rolled sensor, about the middle of both. */
export declare function uprightToSensor<T extends {
    x: number;
    y: number;
}>(base: FixedBase, point: T): T;
/** The inverse of `uprightToSensor`. */
export declare function sensorToUpright<T extends {
    x: number;
    y: number;
}>(base: FixedBase, point: T): T;
/**
 * Undoes the turn of a gimbal for a point of the upright picture: pan is positive to the camera's left, tilt upwards.
 * They turn the sensor, not the picture that was turned upright.
 */
export declare function toBaseFrame(base: FixedBase, panDeg: number, tiltDeg: number, point: Vec3): Vec3;
/**
 * The rig with the place `'auto'` replaced by that of the device. What was set by hand counts more than what the device
 * tells, each setting for itself, so that nothing else moves when somebody takes over one of them.
 */
export declare function resolveCameraRig(camera: CameraRigConfig, device?: DetectedDeviceProfile | null): CameraRigConfig & {
    place: ResolvedCameraPlace;
};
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
export declare function lensPosition(pose: CameraPose): {
    x: number;
    y: number;
};
/** A point of the camera frame in the screen frame. */
export declare function cameraToScreen(eyeCamMm: Vec3, pose: CameraPose): Vec3;
/**
 * How far the way up, a unit vector of the screen frame, is turned to the right in the screen: positive for a device that
 * is turned to the left. Where that says nothing it goes to 0 without a step: on a table every device is turned somehow,
 * and whoever lies under one takes the screen's own way up for theirs.
 */
export declare function rollFromUp({ x, y, z }: Vec3): number;
/**
 * How far the glass leans back from upright: 0 when it is vertical in any orientation, 90 when it lies on its back,
 * negative when it leans toward the viewer.
 */
export declare function computeScreenTiltFromOrientation(betaDeg: number, gammaDeg: number): number;
/**
 * From the current screen frame to the earth's (x east, y north, z up). Without `alphaDeg` north is unknown. Near the
 * vertical `gammaDeg` then jumps by up to 180° while the device hardly moves, so only the way up counts.
 */
export declare function deviceOrientationToQuaternion(alphaDeg: number | null, betaDeg: number, gammaDeg: number, screenOrientationAngle?: ScreenOrientationAngle): Quaternion;
/** From the world of ARKit and ARCore, where `+y` is up, to the earth's of `deviceOrientationToQuaternion`. */
export declare const WORLD_TO_EARTH: Readonly<Quaternion>;
export declare const worldToEarth: (quaternion: Quaternion) => Quaternion;
/** How far below the middle of a screen that leans back like that its viewer is, while nothing has seen them. */
export declare function restOffsetY(tiltDeg: number, restDistanceMm: number): number;
/** Keeps an eye before the glass and out of where the glass is seen too flat. */
export declare function limitAside(eye: Vec3): Vec3;
/**
 * Follows how the device is turned, and what that means for an eye that stays where it is. Next to the turn as it is
 * measured there is a steady one without the trembling of the hand, which is what pictures are drawn with.
 *
 * Browsers may tell nothing while nothing changes, so the time has to be told as well, with `advance`.
 */
export declare class GyroTracker {
    private now;
    private steady;
    private reference;
    private anchor;
    private history;
    private angle;
    private tilt;
    private measured;
    /** Until when the filters have been run. */
    private clockMs;
    /** The turn without the steps of the sensor, whose speed tells whether the device moves. */
    private smooth;
    private speed;
    /** The mean speed about each axis, and the mean of that, in which no tremble is left. */
    private means;
    /** From 0, a hand that holds still, to 1, one that turns the device. */
    private turning;
    private motion;
    /** Since when the device has not moved, and its mean tilt since. */
    private calm;
    /** The tilt of a device that lies or stands still. `reached`: it is the one that is shown. */
    private lock;
    private told;
    private recenterSec;
    /** Whether the gyroscope has told anything yet. */
    get active(): boolean;
    /** How far the screen leans back, without the trembling of the hand. */
    get tiltDeg(): number;
    /** How far the way up is turned to the right in the screen, at most 45° and without the trembling of the hand. */
    get rollDeg(): number;
    /** The tilt as it was last measured. */
    get rawTiltDeg(): number;
    get screenOrientationAngle(): ScreenOrientationAngle;
    get quaternion(): Quaternion;
    /** The same without the trembling of the hand. */
    get steadyQuaternion(): Quaternion;
    /** What the device is turned from, in `parallaxEye`. */
    get referenceQuaternion(): Quaternion;
    get posture(): DevicePosture;
    /** Somebody knows better than the sensors how the device is kept; `'unknown'` leaves it to them again. */
    tellPosture(posture: DevicePosture): void;
    /** `recenterSec` is how fast the present pose becomes the middle; 0 is never. A sample that is older than the last is dropped. */
    update({ alpha, beta, gamma, screenOrientationAngle, rotationRateDegPerSec, linearAcceleration }: GyroSample, nowMs: number, recenterSec?: number): void;
    /** The same from AR: how the screen frame is turned in a world whose `+y` is up. */
    updateFromWorld(quaternion: Quaternion, nowMs: number, recenterSec?: number): void;
    /** Another source tells the turn from now on, whose heading is another: what was measured last is `now` for it. */
    rebase(now: Quaternion): void;
    private take;
    /** Lets the time pass in which nothing new is told. To be called for each picture. */
    advance(nowMs: number): void;
    /** Tells whether the device is held or lies still. */
    private watch;
    private steadyTurn;
    private steadyTilt;
    /** Forgets everything, as before the first sample. */
    reset(): void;
    /** How the device was turned at that time, as far as it is remembered. */
    quaternionAt(ms: number): Quaternion;
    /** The same without the trembling of the hand. */
    steadyQuaternionAt(ms: number): Quaternion;
    private recall;
    /** The way the device is held now becomes the middle. */
    recenter(): void;
    /**
     * Where a viewer who was at the place of rest and has not moved is now. `sensitivity` enlarges how far aside that is,
     * not the distance. The place of rest is before the middle, and toward the lower edge of a screen on a table.
     */
    parallaxEye(restDistanceMm: number, sensitivity?: number): Vec3;
    /** Remembers where on earth the camera saw the eye while the device was turned like `atQuaternion`. */
    anchorToCamera(cameraEyeMm: Vec3, atQuaternion?: Quaternion): void;
    releaseAnchor(): void;
    /** Takes a point of the screen frame of the anchor to that of `to`; to that of the steady turn if left out. */
    turnSinceAnchor(to?: Quaternion): Quaternion;
    /** How far the anchored eye has moved in the screen frame only because the device has turned since. */
    predictShift(): Vec3;
}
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
/**
 * Both eyes and the skull in the camera frame from the 468 or 478 landmarks of MediaPipe, given in shares of the picture.
 * The rigid part of the canonical face is fitted to them in perspective, so neither speech nor a turned head changes the
 * distance. Null when the landmarks are not those of a face before the camera.
 */
export declare function solveEyesFromLandmarks(landmarks: ReadonlyArray<{
    x: number;
    y: number;
    z?: number;
}>, { widthPx, heightPx, fovDeg, ipdMm, headTransform }: LandmarkPicture): SolvedEyes | null;
export {};

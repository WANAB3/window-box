import type { DetectedDeviceProfile } from './devices.js';
/**
 * The contracts that every module of window-box shares.
 *
 * Lengths are millimetres, angles degrees and times milliseconds of `performance.now()` unless a name says otherwise.
 *
 * - **Screen frame**: from the middle of the drawn area `+x` right, `+y` up along the glass, `+z` out of the glass
 *   toward the viewer, all as the viewer sees it in the current orientation.
 * - **Camera frame**: `+x` right in the unmirrored picture, `+y` down, `+z` away from the lens. The camera looks at the
 *   viewer, so what is on the right of its picture is on the viewer's left.
 */
export type Vec3 = {
    x: number;
    y: number;
    z: number;
};
export type Quaternion = {
    x: number;
    y: number;
    z: number;
    w: number;
};
/**
 * Where the lens is around the drawn area, as the viewer sees it. `'auto'` is where the detected device has its front
 * camera, around its whole screen, and `'top'` while none is known.
 */
export type CameraPlace = 'auto' | 'top-left' | 'top' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';
/**
 * Where the physical bottom of the camera points as the viewer sees it. With `'auto'` the camera is built into the
 * device: its place and its axes follow the `ScreenOrientationAngle`, and `CameraRigConfig.place` and the offsets say
 * where it is in the device's natural orientation.
 */
export type CameraBase = 'auto' | 'down' | 'left' | 'up' | 'right';
/**
 * - `'screen'`: built in or clipped to the bezel, so it tilts with the screen.
 * - `'level'`: on a desk, a tripod or a gimbal, level with gravity while the screen tilts.
 */
export type CameraMountFrame = 'screen' | 'level';
/** `screen.orientation.angle`: at 90 the top of the upright device is on the viewer's left, at 270 on the right. */
export type ScreenOrientationAngle = 0 | 90 | 180 | 270;
/** `'auto'` measures the tilt with the gyroscope and uses `ScreenConfig.tiltDeg` while nothing measures it. */
export type TiltMode = 'auto' | 'fixed';
/** `'auto'` takes the best input that is there. */
export type TrackingMode = 'auto' | 'camera+gyro' | 'camera' | 'gyro' | 'external' | 'pointer' | 'off';
/** Only `'custom'` reads `easeSec`, `briskMmPerSec` and `goingMmPerSec`. */
export type SmoothingPreset = 'crisp' | 'balanced' | 'smooth' | 'custom';
/**
 * How the device is kept. `'table'`: it lies still and nearly flat, so the glass is the lid of a box that is looked into
 * from above. `'stand'`: it stands still at any other angle. `'unknown'`: nothing has told yet.
 */
export type DevicePosture = 'handheld' | 'table' | 'stand' | 'unknown';
/** What the eye does without a viewer. `'auto'` wanders unless reduced motion is asked for. */
export type IdleMode = 'auto' | 'wander' | 'still';
export type CameraRigConfig = {
    place: CameraPlace;
    base: CameraBase;
    mountFrame: CameraMountFrame;
    /** From the edge of the drawn area outwards to the lens. With `place` `'auto'`, 0 leaves it to the device. */
    besideMm: number;
    /**
     * The lens to the right of the middle of the drawn area, or of the whole screen of the detected device with `place`
     * `'auto'`; `null` follows from `place` and `besideMm`.
     */
    offsetXMm: number | null;
    /** The same above the middle. */
    offsetYMm: number | null;
    /**
     * What the longer side of the picture sees, so that it stays the same when the picture is turned. With `place`
     * `'auto'`, the default leaves it to the device.
     */
    fovDeg: number;
    /** The camera delivers a mirrored picture. */
    mirror: boolean;
};
export type ScreenConfig = {
    /**
     * - `'auto'`: the measured size, or that of the detected device, or else `widthMm` × `heightMm` in the shape of the
     *   viewport.
     * - `'diagonal'`: `diagonalInches` in the shape of the viewport.
     * - `'manual'`: exactly `widthMm` × `heightMm`.
     */
    sizeMode: 'auto' | 'diagonal' | 'manual';
    widthMm: number;
    heightMm: number;
    diagonalInches: number;
    tiltMode: TiltMode;
    /** How far the screen leans back: 0 is upright, 90 lies on a table. */
    tiltDeg: number;
    /** The room stays level up to this tilt and leans with the glass beyond it. */
    maxRoomLeanDeg: number;
};
export type TrackingConfig = {
    mode: TrackingMode;
    smoothing: SmoothingPreset;
    /** How long the picture takes to follow a head at rest. */
    easeSec: number;
    /** The speed that halves `easeSec`. */
    briskMmPerSec: number;
    /** A slower head is drawn where it is, a faster one where it is going. */
    goingMmPerSec: number;
    /** How far ahead the eye is predicted; `'auto'` is the lag of the screen and of the camera. */
    predictionMs: 'auto' | number;
    /** Between the viewer's pupils: the ruler for the distance. */
    ipdMm: number;
    /** How far the eye moves aside per turn of the device, in `'gyro'` tracking. */
    gyroSensitivity: number;
    /** How fast the present pose of the device becomes the middle again; 0 is never. */
    gyroRecenterSec: number;
    idle: IdleMode;
};
export type WindowBoxConfig = {
    camera: CameraRigConfig;
    screen: ScreenConfig;
    tracking: TrackingConfig;
};
export type DeepPartial<T> = T extends object ? {
    [K in keyof T]?: DeepPartial<T[K]>;
} : T;
/** The synchronous part of `Storage` that settings are kept in. */
export interface StorageAdapter {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
export type ConfigPresetName = 'desktop-monitor' | 'laptop' | 'phone-handheld' | 'tablet-stand' | 'flat-table';
export type ConfigGroup = keyof WindowBoxConfig;
/** `'camera.place'`, `'screen.tiltDeg'`, … */
export type ConfigPath = {
    [G in ConfigGroup]: `${G}.${keyof WindowBoxConfig[G] & string}`;
}[ConfigGroup];
export type ConfigValue = string | number | boolean | null;
export type ConfigOption = {
    value: string;
    labelJa: string;
    labelEn: string;
};
/** Describes one setting well enough to draw and check a control for it. */
export type ConfigFieldDescriptor = {
    path: ConfigPath;
    group: ConfigGroup;
    type: 'enum' | 'number' | 'boolean';
    labelJa: string;
    labelEn: string;
    descriptionJa: string;
    descriptionEn: string;
    /** Of an enum. */
    options?: readonly ConfigOption[];
    /** Of a number. */
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    /** What a number may be instead of a number, such as "automatic". */
    special?: {
        value: null | 'auto';
        labelJa: string;
        labelEn: string;
    };
    defaultValue: ConfigValue;
};
/** `'idle'` is what the engine reports while no input drives the eye. */
export type InputSourceKind = 'camera' | 'gyro' | 'camera+gyro' | 'external' | 'pointer' | 'idle';
/** The middle between the eyes in the screen frame. */
export type EyeSample = {
    x: number;
    y: number;
    z: number;
    /** When it was so; now if left out. */
    timestampMs?: number;
    /** How bright the face is. */
    light?: number;
    /** How far the screen leans back, if the source knows it. */
    tiltDeg?: number;
    /** 0 to 1; a sample without any confidence is dropped. */
    confidence?: number;
    /** `'external'` if left out. */
    source?: InputSourceKind;
};
/** Both eyes in the camera frame, before the rig is taken into account. */
export type CameraEyeMeasurement = {
    /** The person's right eye. */
    rightEyeCamMm: Vec3;
    leftEyeCamMm: Vec3;
    /** The stamp of the picture. */
    timestampMs?: number;
    /** How far a gimbal has turned the camera to its left. */
    gimbalPanDeg?: number;
    /** How far a gimbal has turned the camera upwards. */
    gimbalTiltDeg?: number;
    light?: number;
    /** How the device is held, for `CameraBase` `'auto'`; the last `GyroSample` tells it if left out. */
    screenOrientationAngle?: ScreenOrientationAngle;
    /**
     * The picture was already turned upright for the way the device is held, as `getUserMedia` on phones and ARKit do.
     * With `CameraBase` `'auto'` only the place of the lens then follows the orientation, not the axes of the picture.
     */
    pictureUpright?: boolean;
};
/** A W3C `deviceorientation` event. */
export type GyroSample = {
    /** Null without a compass: then only the way up is known, not where the device points. 0 would mean north. */
    alpha: number | null;
    beta: number;
    gamma: number;
    screenOrientationAngle?: ScreenOrientationAngle;
    timestampMs?: number;
    /** How fast the device turns about any axis, from `devicemotion`. The orientation alone tells it too, less exactly. */
    rotationRateDegPerSec?: number;
    /** How hard the device is moved, in m/s² without gravity. */
    linearAcceleration?: number;
};
/**
 * Where the device is in the room, as the AR of a native app knows it from the rear camera and the motion sensors while
 * the front camera sees the eyes. Everything is optional: what is told counts before what the gyroscope measures, until
 * nothing has been told for three seconds.
 *
 * The world is that of ARKit and ARCore: right-handed, `+y` up against gravity, with any origin and heading.
 */
export type DeviceWorldPose = {
    /** Where the middle of the screen is. */
    positionMm?: Vec3;
    /** From the screen frame, as the device is held now, to the world. */
    quaternion?: Quaternion;
    /** How far the screen leans back; follows from `quaternion` if left out. */
    tiltDeg?: number;
    /** For an app that sees the surface which the device lies on. */
    posture?: DevicePosture;
    /** The light of the room; 1 is neutral, which is 1000 in ARKit's `ambientIntensity`. */
    ambientLight?: number;
    timestampMs?: number;
};
/** Where the drawn area is on the screen of the device. */
export type ViewportBounds = {
    boxWidthMm: number;
    boxHeightMm: number;
    /** From the middle of the whole screen to the middle of the drawn area, to the right; 0 if left out. */
    boxOffsetXMm?: number;
    /** The same upwards. */
    boxOffsetYMm?: number;
};
/** Where inputs deliver to. The engine is one. */
export interface InputSink {
    pushScreenEyes(sample: EyeSample): void;
    pushCameraEyes(sample: CameraEyeMeasurement): void;
    pushGyro(sample: GyroSample): void;
    /** Nobody is seen any more; without `source`, by any input. */
    pushLost(source?: InputSourceKind): void;
    /** The physical size of the drawn area. */
    setMeasuredScreenSize(widthMm: number, heightMm: number): void;
    /**
     * The same with where that area is on the screen, for a camera that is built into the detected device. Until it is told,
     * the area counts as being in the middle.
     */
    setViewportBounds?(bounds: ViewportBounds): void;
    /**
     * `lagMs`: from the drawing of a picture until it is seen. `cameraLagMs`: from the light on the camera to the stamp of
     * its picture.
     */
    setRenderLagMs(lagMs: number, cameraLagMs?: number): void;
    /** How far the screen leans back, for a source that knows it without an eye. */
    setMeasuredScreenTilt?(tiltDeg: number): void;
    /** Which device shows the picture, for `CameraPlace` `'auto'` and `ScreenConfig.sizeMode` `'auto'`. */
    setDetectedDevice?(profile: DetectedDeviceProfile | null): void;
    /** Where the device itself is in the room. */
    pushWorldPose?(pose: DeviceWorldPose): void;
}
/** Changes the light of the pictures and watches how the face answers, as `GlowCalibrator` does to measure a delay. */
export interface LightModulator {
    /** How bright the face was at `timestampMs`, the stamp of the sample that told it. */
    onFaceLight(timestampMs: number, light: number): void;
    /** What the exposure of a picture that is drawn at `nowMs` is multiplied by. */
    multiplierAt(nowMs: number): number;
}
/** `stop()` also cancels a `start()` that is still waiting, and a source can be started again after it. */
export interface InputSource {
    readonly kind: InputSourceKind;
    /** It tells more than eyes, so it runs whenever the engine does, whatever the tracking mode. */
    readonly alwaysOn?: boolean;
    start(engine: InputSink): void | Promise<void>;
    stop(): void;
    dispose?(): void;
}
/** Everything that one picture is drawn with. Matrices are column-major, as WebGL and Three.js have them. */
export type FrameState = {
    /** Where the eye will be when the picture is seen, in the screen frame. */
    eye: Vec3;
    /** The last measurement as it came, in the screen frame, or null without a viewer. */
    rawEye: Vec3 | null;
    tiltDeg: number;
    /** See `TiltedGlassOptions.rollDeg`; 0 where no gyroscope tells it. */
    rollDeg: number;
    posture: DevicePosture;
    /** How far the device has moved in the world since the first `DeviceWorldPose` or `recenter()`, or null without one. */
    worldPositionMm: Vec3 | null;
    /** The same in the screen frame, whatever the heading of that world: `glassMatrix` turns it into the room. */
    screenShiftMm: Vec3 | null;
    /** As `DeviceWorldPose` told it last, or null. */
    ambientLight: number | null;
    screenWidthMm: number;
    screenHeightMm: number;
    /** An input drives the eye; otherwise it idles. */
    seen: boolean;
    activeSource: InputSourceKind;
    lookaheadMs: number;
    /** What the exposure of the picture is multiplied by. 1 without a `LightModulator`. */
    lightMultiplier: number;
    projectionMatrix: Float32Array;
    viewMatrix: Float32Array;
    glassMatrix: Float32Array;
    cssVars: Record<string, string>;
};

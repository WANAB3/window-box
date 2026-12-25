import { ConfigStore } from './config.js';
import type { DetectedDeviceProfile } from './devices.js';
import { GyroTracker } from './geometry.js';
import type { CameraEyeMeasurement, DeepPartial, DeviceWorldPose, EyeSample, FrameState, GyroSample, InputSink, InputSource, InputSourceKind, LightModulator, ViewportBounds, WindowBoxConfig } from './types.js';
export declare const USUAL_RENDER_LAG_MS = 43;
/** Whether the settings need an input of that kind. The gyroscope also measures the tilt of the screen. */
export declare function engineNeedsSource(config: WindowBoxConfig, kind: InputSourceKind): boolean;
export type FrameOptions = {
    nowMs?: number;
    /** The shape of the drawn area, of which the screen's size takes the shape unless it was set by hand. */
    viewportWidthPx?: number;
    viewportHeightPx?: number;
    /** See `TiltedGlassOptions.worldWindowHeight`. */
    worldWindowHeight?: number;
    /** The person wants less motion: the eye stands still without a viewer, if `idle` is `'auto'`. */
    reducedMotion?: boolean;
};
export type EngineOptions = {
    /** Settings that are shared with others or kept. */
    store?: ConfigStore;
    /** What the engine's own settings start with, when no `store` is given. */
    config?: DeepPartial<WindowBoxConfig>;
    /**
     * Told when an input that a change of the settings called for does not start. Without it that is an unhandled
     * rejection.
     */
    onSourceError?: (error: unknown, kind: InputSourceKind) => void;
};
/** Turns what the inputs tell into what each picture is drawn with. It needs no DOM and draws nothing itself. */
export declare class WindowBoxEngine implements InputSink {
    readonly config: ConfigStore;
    readonly gyro: GyroTracker;
    private readonly filter;
    private readonly onSourceError;
    private readonly sources;
    private readonly listeners;
    private readonly unsubscribe;
    private running;
    private disposed;
    private driver;
    /** Whose viewer is not seen just now, and may be back in a moment. */
    private missing;
    private heardMs;
    private raw;
    /** As an input has told it; `'gyro'` is as the gyroscope measures it from picture to picture. */
    private tiltTarget;
    private tiltShown;
    private rollShown;
    private drawnMs;
    private measured;
    private boxOffset;
    private aspect;
    private device;
    private lagMs;
    private cameraLagMs;
    private calibratedSourceLagMs;
    private lightModulator;
    /** How the device was held for the last picture of the camera, where no gyroscope tells it. */
    private cameraAngle;
    private worldMs;
    private worldTiltMs;
    private worldTurnMs;
    /** When the device told last how it is turned. */
    private turnedMs;
    private places;
    private origin;
    /** Where the device was for the last picture of the camera. */
    private anchorPlace;
    private ambientLight;
    constructor({ store, config, onSourceError }?: EngineOptions);
    /** Adds an input in place of the one of its kind. It runs while the engine does and the settings need it. */
    attachSource(source: InputSource): Promise<void>;
    detachSource(kind: InputSourceKind): void;
    /** Starts the inputs. When some do not start, the others still run and the first error is thrown. */
    start(): Promise<void>;
    stop(): void;
    /** Stops for good. A store that was handed in stays usable. */
    dispose(): void;
    private wants;
    private launch;
    private halt;
    /** Starts and stops inputs as the settings now need them: a camera that nobody needs must not see. */
    private sync;
    pushScreenEyes({ x, y, z, timestampMs, tiltDeg, light, confidence, source }: EyeSample): void;
    pushCameraEyes(measurement: CameraEyeMeasurement): void;
    pushGyro(sample: GyroSample): void;
    /** The device has turned: so has its tilt, and an eye that nothing sees is aside of it. */
    private useTurn;
    private seeByTurn;
    pushWorldPose({ positionMm, quaternion, tiltDeg, posture, ambientLight, timestampMs }: DeviceWorldPose): void;
    private turnInWorld;
    private forgetWorld;
    /** Where the device was at that time, as far as it is remembered. */
    private placeAt;
    /**
     * How far an eye that stays where it is in the room has moved in the screen frame while the device went from `from` to
     * `to`. Without the turn of the device in that room it faces along its `-z`.
     */
    private shiftSince;
    pushLost(source?: InputSourceKind): void;
    private eyeIsFrom;
    setMeasuredScreenSize(widthMm: number, heightMm: number): void;
    setViewportBounds({ boxWidthMm, boxHeightMm, boxOffsetXMm, boxOffsetYMm }: ViewportBounds): void;
    protected setBoxOffset(boxOffsetXMm: number, boxOffsetYMm: number): void;
    setDetectedDevice(profile: DetectedDeviceProfile | null): void;
    /** The device that shows the picture, or null while it is not known. */
    get detectedDevice(): DetectedDeviceProfile | null;
    setMeasuredScreenTilt(tiltDeg: number): void;
    setRenderLagMs(lagMs: number, cameraLagMs?: number): void;
    /**
     * From the light on the camera to the stamp of its sample, as measured with the samples themselves, by whichever input
     * tells them. It counts for `'camera'` and `'external'` before every `cameraLagMs`; `null` forgets it.
     */
    setCalibratedSourceLagMs(lagMs: number | null): void;
    /** A host that was not measured is taken at its word: its stamps are the time of the light. */
    private sourceLagMs;
    /** From the drawing of a picture until it is seen, as `setRenderLagMs` told it last. */
    get renderLagMs(): number;
    /** Lets it decide on `FrameState.lightMultiplier`, in place of the one before; returns what ends that. */
    setLightModulator(modulator: LightModulator | null): () => void;
    private tellLight;
    /** The way the device is held now becomes the middle. */
    recenter(): void;
    private lose;
    /** The same where the eye that was held is of the screen as it was before. */
    private giveUp;
    /** The eye stays where the way of the device since the last picture of the camera has brought it. */
    private leaveAnchor;
    private accept;
    /**
     * How the device was turned when the camera saw the eye there. A hand that trembles moves the eye in the picture, and
     * the turn as it was measured undoes that. But the sensor also takes the jerks of a hand for turns that no picture
     * shows. So that one counts, the measured or the steady one, with which the viewer has moved less.
     */
    private poseAt;
    /** Told of every frame; returns what ends that. */
    subscribe(listener: (state: FrameState) => void): () => void;
    /** The tilt that is measured or set, before easing. */
    private tilt;
    /** Only what measures the tilt also knows how the device is rolled. */
    private roll;
    private worldPosition;
    /** The physical size of the drawn area, as far as it is known. */
    screenSize(): {
        widthMm: number;
        heightMm: number;
    };
    /** The largest area of the drawn shape on the screen of the device, as it is held. What is drawn smaller has to be measured. */
    private deviceScreenSize;
    /** To be called once for each picture, when its drawing begins. */
    frame({ nowMs, viewportWidthPx, viewportHeightPx, worldWindowHeight, reducedMotion }?: FrameOptions): FrameState;
}

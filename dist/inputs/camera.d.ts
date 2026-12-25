import { type InputSink, type InputSource } from '../core/index.js';
import type { DeviceInput } from './device.js';
import { type ConfigSource } from './shared.js';
/** In shares of the picture, from its top left. */
export type FaceLandmark = {
    x: number;
    y: number;
    z?: number;
};
/** Landmarks together with how the head is turned: see `LandmarkPicture.headTransform`. */
export type DetectedFace = {
    landmarks: FaceLandmark[];
    headTransform?: ArrayLike<number>;
};
export interface FaceLandmarkDetector {
    /**
     * The 468 or 478 landmarks of MediaPipe's face mesh, or null when there is no face. The timestamps are whole numbers
     * that grow from call to call, and the next call waits until this one has answered.
     */
    detect(source: HTMLVideoElement | ImageBitmap | OffscreenCanvas | unknown, timestampMs: number): FaceLandmark[] | DetectedFace | null | Promise<FaceLandmark[] | DetectedFace | null>;
    dispose?(): void;
}
type FrameMetadata = {
    captureTime?: number;
};
/** Calls back once at the next new picture of the video; returns what cancels that. */
export type VideoFrameScheduler = (video: HTMLVideoElement, callback: (nowMs: number, metadata?: FrameMetadata) => void) => () => void;
export type CameraInputOptions = {
    /** Tells the field of view, the distance between the pupils and how the camera is mounted. */
    config?: ConfigSource;
    /** Tells the field of view of the front camera, and is told the name of the camera, which some iPads differ in. */
    device?: DeviceInput;
    /**
     * A detector that is handed in stays the caller's to dispose of; one that the function makes is made at each start and
     * disposed of at each stop. If left out, `@mediapipe/tasks-vision` is loaded. It works on the device and sends no
     * pictures, but MediaPipe reports metrics of its use to Google and leaves it to the app to ask people for consent.
     */
    detector?: FaceLandmarkDetector | (() => Promise<FaceLandmarkDetector>);
    /**
     * The folder with MediaPipe's Wasm files, of the installed version. If left out, MediaPipe takes them from its own CDN.
     * The binary of such a folder is kept as the face model is, for as long as the server has the same version of it.
     */
    wasmBaseUrl?: string;
    /**
     * The address of MediaPipe's `vision_bundle.mjs`, relative to the page, for pages without a bundler or an import map. If
     * left out, `@mediapipe/tasks-vision` is imported by its name.
     */
    mediaPipeModuleUrl?: string;
    /**
     * The face model, which the browser keeps between visits in the `CacheStorage` `window-box-assets-v1`. Of several the
     * first that is there is taken.
     */
    modelAssetUrl?: string | readonly string[];
    mediaDevices?: Pick<MediaDevices, 'getUserMedia'>;
    videoConstraints?: MediaTrackConstraints;
    /** How long no face is seen until the viewer counts as gone. */
    lostTimeoutMs?: number;
    /** See `CameraEyeMeasurement.pictureUpright`. If left out, true for a camera whose base is `'auto'`. */
    pictureUpright?: boolean;
    /** Told what was found in each picture, for instance to draw it into a preview of `activeStream`. */
    onLandmarks?: (landmarks: FaceLandmark[] | null) => void;
    /** From the light on the camera to the stamp of its picture, if it is known. */
    cameraLagMs?: number;
    /** Also measures how bright the face is, which `GlowCalibrator` needs. */
    measureLight?: boolean;
    /**
     * Told when the camera or the detector fails, at the start or later. Without it a failed `start()` is rejected, and a
     * later failure is an uncaught error. In both cases the input then waits for `requestPermission()` or another
     * `start()`, which tries again.
     */
    onError?: (error: unknown) => void;
    /**
     * In the tracking mode `'auto'`, a start does not ask for the camera unless the browser has already allowed it. The
     * camera opens at `requestPermission()`, or when a `ConfigStore` in `config` changes to a mode that names the camera.
     */
    deferUntilGranted?: boolean;
    createVideo?: () => HTMLVideoElement;
    scheduleFrame?: VideoFrameScheduler;
};
export declare const DEFAULT_FACE_MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
/**
 * - `'stopped'`: not started, or stopped.
 * - `'deferred'`: started, but the person was not asked yet: see `CameraInputOptions.deferUntilGranted`.
 * - `'opening'`: the browser is asked for the camera, or the detector loads.
 * - `'running'`: pictures are looked at.
 * - `'failed'`: it did not open or broke, and waits for the next try.
 */
export type CameraInputState = 'stopped' | 'deferred' | 'opening' | 'running' | 'failed';
/**
 * Finds the viewer's eyes in the pictures of a webcam, or of the front camera of a phone.
 *
 * There is one session and one question to the browser at a time. Whoever wants the camera while it is asked for, be it
 * a start, a tap or a change of the settings, waits for the same answer, and the session that is there then gets the stream.
 */
export declare class CameraInput implements InputSource {
    readonly kind: 'camera';
    private readonly options;
    private readonly config;
    private readonly meter;
    /** Null while stopped. */
    private session;
    private question;
    private allowed;
    constructor(options?: CameraInputOptions);
    get state(): CameraInputState;
    get activeStream(): MediaStream | null;
    /**
     * Whether the input waits for `requestPermission()`: for the first time, or after a failure. False while the browser is
     * asked, and without a camera.
     */
    get needsPermission(): boolean;
    /**
     * Asks for the camera. An input that waits for it goes on with the camera that this has opened; one that is not started
     * lets go of it at once. Throws when it is allowed but does not open.
     */
    requestPermission(): Promise<'granted' | 'denied' | 'unsupported'>;
    /** A start for the sink that it already opens or runs for joins that. */
    start(sink: InputSink): Promise<void>;
    stop(): void;
    dispose(): void;
    private waits;
    /** A new session that opens when the person is asked for the camera, or when the settings name it. */
    private wait;
    /** The one question to the browser, which everybody shares who asks before it is answered. */
    private ask;
    /**
     * Opens a session that waits. A failure leaves another one waiting, and goes to `onError`, or else rejects the promise.
     * Only a refused tap is told to nobody here: `requestPermission()` answers it.
     */
    private begin;
    private run;
    /** Loads the detector of a session, which may be over by then. */
    private equip;
    /** Waits until the video has a size, or the session ends. */
    private firstPicture;
    /** Breaks a session that has its stream. */
    private fail;
    private waitAgain;
    private report;
    private release;
    private mediaDevices;
    private open;
    private loadDetector;
    private dropDetector;
    private next;
    private look;
    private tell;
}
export {};

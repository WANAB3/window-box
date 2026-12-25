import type { InputSink, LightModulator, WindowBoxEngine } from '../core/index.js';
/**
 * Measures how late what the page draws is seen, and helps to keep that short. A browser lets finished pictures wait in
 * a queue that never empties by itself while one picture follows another: a single late one makes all that follow a
 * frame later.
 */
export declare class LagMonitor {
    private readonly box;
    private readonly observer;
    private readonly sinks;
    private count;
    private asked;
    private nextMs;
    private late;
    private pausedMs;
    private patienceMs;
    private vain;
    constructor();
    /** From the beginning of the drawing until the picture is seen. */
    get ms(): number;
    /** Pausing does not help: the pictures take too long to draw. */
    get stuck(): boolean;
    /** To be called after each picture, with the time at which its drawing began. */
    drawn(beganMs: number): void;
    /** How long to draw nothing now, so that the waiting pictures get through; mostly 0. */
    pause(): number;
    /** Tells the sink the lag, now and whenever it changes; returns what ends that. */
    attachToEngine(sink: InputSink, cameraLagMs?: number): () => void;
    dispose(): void;
    private told;
    private remember;
}
/** The stamp of a picture of the camera, and how bright the face is in it. */
export type FaceLightSample = readonly [timestampMs: number, light: number];
/**
 * How long after a picture is drawn the camera's stamp says that its light fell on the face: the lag of the screen and
 * that of the camera in one number. `drawnLightAt(ms)` is the light of what was drawn at that time. `null` when the face
 * does not follow the screen clearly.
 */
export declare function estimateGlowDelayMs(drawnLightAt: (ms: number) => number, faceSamples: readonly FaceLightSample[]): number | null;
/**
 * Measures that delay with the viewer's face, once it has been there quietly for a moment. It tries three times.
 *
 * Nothing uses it by itself. `attachToEngine()` connects it: the pictures then have to be drawn
 * `FrameState.lightMultiplier` times as bright, and an input has to tell the `light` of the face, as `CameraInput` does
 * with `measureLight`.
 */
export declare class GlowCalibrator implements LightModulator {
    private readonly listeners;
    private found;
    private faces;
    private beganMs;
    private sinceMs;
    private lastMs;
    private triesLeft;
    constructor(onDelay?: (delayMs: number) => void);
    /** See `estimateGlowDelayMs`; null until it is found. Without `LagMonitor.ms` it is the lag of the camera. */
    get delayMs(): number | null;
    /**
     * Modulates the light of the engine's pictures, and once the delay is found tells the engine what of it is the
     * camera's, also where a host tells the eyes: all but `getRenderLagMs()`, which is what the engine was told last if
     * left out. With a `LagMonitor` that is `() => lag.ms`. Returns what ends that; the engine keeps the lag.
     */
    attachToEngine(engine: WindowBoxEngine, getRenderLagMs?: () => number): () => void;
    multiplierAt(nowMs: number): number;
    onFaceLight(timestampMs: number, light: number): void;
    /** Measures anew. */
    reset(): void;
    /** Leaves the light alone from now on. */
    dispose(): void;
}

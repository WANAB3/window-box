import type { Quaternion, SmoothingPreset, TrackingConfig, Vec3 } from './types.js';
/** How long the eye stays where it was when the viewer is not seen: trackers lose a face that is still there. */
export declare const HOLD_LOST_SEC = 2;
export type Smoothing = Pick<TrackingConfig, 'easeSec' | 'briskMmPerSec' | 'goingMmPerSec'>;
/** `balanced` was tuned on the heads of people who talk, with the tremble that a face tracker has on real faces. */
export declare const SMOOTHING_PRESETS: Readonly<Record<Exclude<SmoothingPreset, 'custom'>, Readonly<Smoothing>>>;
export declare function resolveSmoothing({ smoothing, easeSec, briskMmPerSec, goingMmPerSec }: Smoothing & {
    smoothing: SmoothingPreset;
}): Smoothing;
/** The share of the way that an exponential approach covers in `seconds`. */
export declare const approach: (seconds: number, timeSec: number) => number;
export type EyeFilterView = {
    screenHeightMm: number;
    /** Without a viewer the eye stands still instead of wandering. */
    still?: boolean;
    /** From the screen frame of the last sample to the present one, for a screen that has turned since. */
    turn?: Quaternion;
    /** How far the eye has moved in the present screen frame since the last sample only because the screen has moved. */
    shift?: Vec3;
    /** The same for the eye without a viewer. */
    idleShift?: Vec3;
    /** How far the screen leans back: one that lies on a table is looked at from its lower edge. */
    tiltDeg?: number;
};
/**
 * The eye at any time, from samples that come late and tremble. A still head gets a still picture and a moving one is
 * met where it will be; its speed decides between them without a step. How much the measurement trembles is learnt from
 * it. When the viewer is lost the eye waits for `HOLD_LOST_SEC`, and then goes back to the middle and wanders slowly,
 * which shows that there is depth.
 */
export declare class EyeFilter {
    smoothing: Smoothing;
    private readonly heads;
    private last;
    private drawn;
    private tracked;
    /** The time of the first picture without the viewer. */
    private lostMs;
    private weight;
    private speed;
    /** How fast the head comes nearer or goes away, and how much of that is believed. */
    private leaning;
    private samples;
    constructor(smoothing?: Smoothing);
    get seen(): boolean;
    /** Nobody is seen any more. */
    lost(): void;
    /** The same without waiting for them: where they were says nothing any more. */
    giveUp(): void;
    /**
     * `fresh`: the sample comes from another input, whose clock may be behind, and has nothing to do with those before it.
     * Any other that is older than the last is dropped.
     */
    sample(point: Vec3, atMs: number, { fresh }?: {
        fresh?: boolean;
    }): boolean;
    private distanceShare;
    /** How far `point` is from the last place that is known, after a turn and a shift of the screen frame. */
    distanceTo(point: Vec3, turn: Quaternion, shift: Vec3): number;
    /** Moves all that is known, for a screen that has itself moved. */
    shift(by: Vec3): void;
    /**
     * Turns all that is known into another screen frame. How sure each axis is stays with the axis: between two samples a
     * device turns by little.
     */
    rotate(turn: Quaternion): void;
    /** Where the eye is at that time, usually when the picture drawn now is seen. To be asked once for each picture. */
    at(atMs: number, { screenHeightMm, still, turn, shift, idleShift, tiltDeg }: EyeFilterView): Vec3;
}
/**
 * The distance of a head whose face may look away. Its size in the picture is then a guess that jumps, while a head that
 * turns hardly comes nearer, so the distance from before the turn is held and follows slowly.
 */
export declare class HeadRange {
    private range;
    private last;
    /** `facingShare` is that of `solveEyesFromLandmarks`. */
    hold(rangeMm: number, facingShare: number, atMs: number): number;
}

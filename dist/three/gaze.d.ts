import type { Vec3 } from '../core/index.js';
export type CompanionGazeOptions = {
    /** How much of the way to the viewer the head turns; the eyes do the rest. */
    headYawShare?: number;
    maxHeadYawDeg?: number;
    headPitchShare?: number;
    /** Downwards. */
    maxHeadPitchDeg?: number;
    /** Upwards, where the viewer of a screen on a table is. The head then goes at least 0.65 of the way. */
    maxHeadPitchUpDeg?: number;
    /** How fast they follow: after `1 / rate` seconds about a third of the way is left. */
    eyeRatePerSec?: number;
    headRatePerSec?: number;
    /** The angle between the eyes and the head at which a pupil has moved by 1. It moves by 0.5 and 0.4 at most. */
    eyeYawRangeDeg?: number;
    eyePitchRangeDeg?: number;
    /** How far the eyes are above `headWorldPos`, in the units of the positions. The default is for metres. */
    eyeLineOffset?: number;
};
/** Yaw is positive toward `+x` and pitch upward, for a companion that faces `+z`. */
export type CompanionGazeState = {
    /** Where the viewer is, at once and without limits. The yaw of a viewer overhead is less than it is on the map. */
    targetYawDeg: number;
    targetPitchDeg: number;
    /** In the range of `ParamAngleX` and `ParamAngleY` of Live2D. */
    headYawDeg: number;
    headPitchDeg: number;
    /** For a bone that faces `+z`: `rotation.y = headYawRad` and `rotation.x = -headPitchRad`, in the order `'YXZ'`. */
    headYawRad: number;
    headPitchRad: number;
    /**
     * What the eyes do beyond the head, from -0.5 to 0.5 and from -0.4 to 0.4. To be added to `ParamEyeBallX` and
     * `ParamEyeBallY` of Live2D; times `eyeYawRangeDeg` and `eyePitchRangeDeg` it is the angle of an eye bone.
     */
    pupilX: number;
    pupilY: number;
};
/**
 * Lets a companion look the viewer in the eye: the eyes go there at once, the head comes after them and not all the way.
 * It needs neither Three.js nor a VRM, only the two places in the same world, whose `+z` is the way out of the window.
 */
export declare class CompanionGazeController {
    private readonly options;
    private eyeYaw;
    private eyePitch;
    private headYaw;
    private headPitch;
    constructor({ headYawShare, maxHeadYawDeg, headPitchShare, maxHeadPitchDeg, maxHeadPitchUpDeg, eyeRatePerSec, headRatePerSec, eyeYawRangeDeg, eyePitchRangeDeg, eyeLineOffset, }?: CompanionGazeOptions);
    /** To be called for each frame, with the time since the last one. */
    update(headWorldPos: Vec3, viewerEyeWorldPos: Vec3, dtSec: number): CompanionGazeState;
    /** Looks straight ahead again, for instance when another companion takes its place. */
    reset(): void;
}

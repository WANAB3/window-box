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

const MAX_PUPIL_X = 0.5, MAX_PUPIL_Y = 0.4;
const UPWARD_SHARE = 0.65;
// From straight above every direction is as near. Of a viewer up there so much of the height counts as distance ahead.
const OVERHEAD_SHARE = 0.4;
const DEG = 180 / Math.PI;
const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));

/**
 * Lets a companion look the viewer in the eye: the eyes go there at once, the head comes after them and not all the way.
 * It needs neither Three.js nor a VRM, only the two places in the same world, whose `+z` is the way out of the window.
 */
export class CompanionGazeController {
  private readonly options: Required<CompanionGazeOptions>;
  // Where the eyes look and the head points, in degrees.
  private eyeYaw = 0;
  private eyePitch = 0;
  private headYaw = 0;
  private headPitch = 0;

  constructor({
    headYawShare = 0.62, maxHeadYawDeg = 28, headPitchShare = 0.5, maxHeadPitchDeg = 16, maxHeadPitchUpDeg = 38, eyeRatePerSec = 16, headRatePerSec = 4.5,
    eyeYawRangeDeg = 65, eyePitchRangeDeg = 55, eyeLineOffset = 0.05,
  }: CompanionGazeOptions = {}) {
    this.options = {
      headYawShare, maxHeadYawDeg, headPitchShare, maxHeadPitchDeg, maxHeadPitchUpDeg, eyeRatePerSec, headRatePerSec,
      eyeYawRangeDeg, eyePitchRangeDeg, eyeLineOffset,
    };
  }

  /** To be called for each frame, with the time since the last one. */
  update(headWorldPos: Vec3, viewerEyeWorldPos: Vec3, dtSec: number): CompanionGazeState {
    const { options } = this, aside = viewerEyeWorldPos.x - headWorldPos.x;
    // Nobody turns to a viewer behind them.
    const ahead = Math.max(0, viewerEyeWorldPos.z - headWorldPos.z);
    const up = viewerEyeWorldPos.y - headWorldPos.y - options.eyeLineOffset;
    const targetYawDeg = Math.atan2(aside, Math.max(ahead, Math.abs(up) * OVERHEAD_SHARE, 1e-3)) * DEG;
    const targetPitchDeg = Math.atan2(up, Math.hypot(ahead, aside)) * DEG;
    const headPitchDeg = targetPitchDeg > 0
      ? Math.min(options.maxHeadPitchUpDeg, targetPitchDeg * Math.max(options.headPitchShare, UPWARD_SHARE))
      : Math.max(-options.maxHeadPitchDeg, targetPitchDeg * options.headPitchShare);

    const seconds = Math.max(0, dtSec), quick = 1 - Math.exp(-options.eyeRatePerSec * seconds), slow = 1 - Math.exp(-options.headRatePerSec * seconds);
    this.eyeYaw += (targetYawDeg - this.eyeYaw) * quick;
    this.eyePitch += (targetPitchDeg - this.eyePitch) * quick;
    this.headYaw += (clamp(targetYawDeg * options.headYawShare, options.maxHeadYawDeg) - this.headYaw) * slow;
    this.headPitch += (headPitchDeg - this.headPitch) * slow;
    return {
      targetYawDeg, targetPitchDeg,
      headYawDeg: this.headYaw, headPitchDeg: this.headPitch,
      headYawRad: this.headYaw / DEG, headPitchRad: this.headPitch / DEG,
      pupilX: clamp((this.eyeYaw - this.headYaw) / options.eyeYawRangeDeg, MAX_PUPIL_X),
      pupilY: clamp((this.eyePitch - this.headPitch) / options.eyePitchRangeDeg, MAX_PUPIL_Y),
    };
  }

  /** Looks straight ahead again, for instance when another companion takes its place. */
  reset(): void {
    this.eyeYaw = this.eyePitch = this.headYaw = this.headPitch = 0;
  }
}

import type { Vec3 } from './types.js';

const RAD = Math.PI / 180;

// Shares of the height of the window: how far the back wall is behind the plane `z = 0`, and how far somebody stands who is
// at most 0.85 of the window tall. The glass keeps clear of them because it goes up before it goes back.
const DEEP = 1.06, STANDS = 0.26;
// Where the middle of the glass is: that high when it is upright, and that high and that far back when it lies flat.
const MIDDLE = 0.51, MIDDLE_FLAT = { up: 1.06, back: 0.32 } as const;
// How soon it goes up, as a power of the sine of the lean, and how late to the back, as one of 1 - cosine.
const SOON_UP = 1.25, LATE_BACK = 1.5;
// The height of the room, and how far its front wall is before `z = 0`: `share` of half the glass and `more` of its height.
// Lines close above what the way of the glass needs at every shape, which the tests check.
const HIGH = { share: 1.62, more: 0.4 } as const, FRONT = { share: 0.9, more: -0.13 } as const;
// Between the walls and the glass at the lean and the roll at which it is nearest to them.
const MARGIN = 0.008;
// Up to the first the roll is followed as it is. From there it nears the second, for which the room has space.
const ROLL_FOLLOWED_DEG = 25, MOST_ROLL_DEG = 30;

/**
 * The projection of an eye that looks through a window whose middle is the origin of the screen frame. The camera is at
 * the eye and looks straight at the plane of the window, so the view matrix is the shift by `-eye`. `eye.z` must be
 * positive.
 */
export function computeOffAxisPerspective(out: Float32Array, eye: Vec3, windowWidth: number, windowHeight: number, near: number, far: number): Float32Array {
  out.fill(0);
  out[0] = 2 * eye.z / windowWidth;
  out[5] = 2 * eye.z / windowHeight;
  out[8] = -2 * eye.x / windowWidth;
  out[9] = -2 * eye.y / windowHeight;
  out[10] = -(far + near) / (far - near);
  out[11] = -1;
  out[14] = -2 * far * near / (far - near);
  return out;
}

export type TiltedGlassOptions = {
  /** In the screen frame. */
  eyeMm: Vec3;
  screenWidthMm: number;
  screenHeightMm: number;
  /** How far the screen leans back from upright. */
  tiltDeg: number;
  /**
   * How far the way up is turned to the right in the screen, as `GyroTracker.rollDeg` tells it; 0 if left out. The room has
   * space for 30°, so beyond 25° the glass follows less and less.
   */
  rollDeg?: number;
  /** Beyond it the room leans with the glass, as it does with one that leans toward the viewer. */
  maxRoomLeanDeg: number;
  /** The height of the window in units of the world; without it a unit is a millimetre. */
  worldWindowHeight?: number;
  near?: number;
  far?: number;
};

/** The room behind the glass, in the units of the window. It is a rigid box: only the size of the window decides on it. */
export type RoomSize = {
  roomWidth: number;
  roomHeight: number;
  /** How far the front wall is before the plane `z = 0`, and the back wall behind it. */
  roomFront: number;
  roomDepth: number;
  /** How far behind that plane somebody stands. They are behind the glass at every lean. */
  standingDepth: number;
};

/**
 * The world is an upright room behind the glass, in the units of `worldWindowHeight`: its floor is `y = 0` and level
 * whatever the screen does, an upright glass lies in the plane `z = 0` and the viewer is at `z > 0`. The room and whoever
 * stands in it stay as they are; only the glass and the eye move.
 */
export type TiltedGlass = RoomSize & {
  projectionMatrix: Float32Array;
  /** From the world to the camera. */
  viewMatrix: Float32Array;
  /** From the glass, whose middle is its origin and `+z` its way out, to the world. */
  glassMatrix: Float32Array;
  /** By how much the glass leans in the world, never toward the viewer. */
  leanDeg: number;
};

/** How far a rectangle reaches along its side `along` at the roll at which it reaches furthest. */
function reach(along: number, across: number): number {
  const most = MOST_ROLL_DEG * RAD;
  return Math.atan2(across, along) <= most ? Math.hypot(along, across) : along * Math.cos(most) + across * Math.sin(most);
}

/** The room for a window of that size. It encloses the glass at every lean from 0° to 90° and at every roll. */
export function computeRoomSize(windowWidth: number, windowHeight: number): RoomSize {
  const h = windowHeight, half = reach(h, windowWidth) / 2 + MARGIN * h;
  return {
    roomWidth: reach(windowWidth, h) + 2 * MARGIN * h, roomHeight: Math.max(HIGH.share * half + HIGH.more * h, 2 * half),
    roomFront: FRONT.share * half + FRONT.more * h, roomDepth: Math.max(DEEP * h, half + MIDDLE_FLAT.back * h), standingDepth: STANDS * h,
  };
}

function followedRoll(rollDeg: number): number {
  const over = Math.abs(rollDeg) - ROLL_FOLLOWED_DEG, left = MOST_ROLL_DEG - ROLL_FOLLOWED_DEG;
  return over <= 0 ? rollDeg : Math.sign(rollDeg) * (MOST_ROLL_DEG - left * Math.exp(-over / left));
}

/**
 * While the glass leans back it goes up and then to the back through a room that stays as it is: at 0° it is a window before
 * it and at 90° a skylight, through which somebody looks down on the floor. A screen that leans toward the viewer is held
 * over somebody who lies: the room leans back with both, so it is seen as through an upright one.
 */
export function computeTiltedGlassMatrices(options: TiltedGlassOptions): TiltedGlass {
  const { eyeMm, screenWidthMm, screenHeightMm, tiltDeg, rollDeg = 0, maxRoomLeanDeg, worldWindowHeight: h = screenHeightMm } = options;
  const unit = h / screenHeightMm, w = screenWidthMm * unit, roll = followedRoll(rollDeg) * RAD;
  const leanDeg = Math.max(0, Math.min(maxRoomLeanDeg, tiltDeg));
  const cos = Math.cos(leanDeg * RAD), sin = Math.sin(leanDeg * RAD), cosRoll = Math.cos(roll), sinRoll = Math.sin(roll);
  // A wide glass goes up as it is rolled, or its lower corner would be under the floor.
  const upright = Math.max(MIDDLE * h, (h * cosRoll + w * Math.abs(sinRoll)) / 2 + MARGIN * h);
  const up = upright + (MIDDLE_FLAT.up * h - upright) * sin ** SOON_UP, back = -MIDDLE_FLAT.back * h * (1 - cos) ** LATE_BACK;
  const eye = { x: eyeMm.x * unit, y: eyeMm.y * unit, z: Math.max(h * 0.14, eyeMm.z * unit) };
  // The turn of the glass, Rx(-lean) · Rz(roll), by columns. It takes the way up in the screen to that of the world.
  const [xx, xy, xz, yx, yy, yz, zy, zz] = [cosRoll, sinRoll * cos, -sinRoll * sin, -sinRoll, cosRoll * cos, -cosRoll * sin, sin, cos];
  // The picture lies in the glass, so the camera leans and rolls with it.
  const { near = Math.min(eye.z * 0.25, h * 0.03), far = eye.z + h * 8 } = options;
  return {
    projectionMatrix: computeOffAxisPerspective(new Float32Array(16), eye, w, h, near, far),
    glassMatrix: new Float32Array([xx, xy, xz, 0, yx, yy, yz, 0, 0, zy, zz, 0, 0, up, back, 1]),
    viewMatrix: new Float32Array([
      xx, yx, 0, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xy * up + xz * back) - eye.x, -(yy * up + yz * back) - eye.y, -(zy * up + zz * back) - eye.z, 1,
    ]),
    leanDeg, ...computeRoomSize(w, h),
  };
}

/**
 * Where a point is seen on the glass, and how large, that is straight behind the middle by `depthMm` (negative: before
 * the glass). The line from the eye to `(x, y, -depth)` meets the glass at `scale * (x, y) + (shiftX, shiftY)`: what is
 * behind the glass goes to the same side as the eye.
 */
export function computeLayerShift(eye: Vec3, depthMm: number): { shiftXMm: number; shiftYMm: number; scale: number } {
  // What floats up to the eye would be infinitely large.
  const depth = Math.max(-0.9 * eye.z, depthMm), scale = eye.z / (eye.z + depth);
  return { shiftXMm: (1 - scale) * eye.x, shiftYMm: (1 - scale) * eye.y, scale };
}

const text = (value: number, digits = 4) => String(Number(value.toFixed(digits)) || 0);

/**
 * The CSS `transform` of a layer at that depth. The layer has the size of the window and turns about its middle: its
 * percentages are those of the window, so no pixel density is needed.
 */
export function computeLayerTransformCss(eye: Vec3, depthMm: number, screenWidthMm: number, screenHeightMm: number): string {
  const { shiftXMm, shiftYMm, scale } = computeLayerShift(eye, depthMm);
  return `translate(${text(100 * shiftXMm / screenWidthMm)}%, ${text(-100 * shiftYMm / screenHeightMm)}%) scale(${text(scale, 5)})`;
}

/**
 * What a stylesheet needs. CSS perspective is the same window as `computeOffAxisPerspective`, so in a size container
 * `perspective: calc(var(--wb-perspective) * 100cqh); perspective-origin: var(--wb-origin-x) var(--wb-origin-y)` puts
 * children with `translateZ()` in their place behind the glass.
 *
 * - `--wb-eye-x`, `--wb-eye-y`, `--wb-eye-z`, `--wb-screen-width`, `--wb-screen-height`: millimetres without a unit
 * - `--wb-tilt`: an angle
 * - `--wb-origin-x`, `--wb-origin-y`: the point of the window straight before the eye
 * - `--wb-perspective`: the distance of the eye in heights of the window
 */
export function computeCssParallaxVars({ eye, tiltDeg, screenWidthMm, screenHeightMm }: { eye: Vec3; tiltDeg: number; screenWidthMm: number; screenHeightMm: number }): Record<string, string> {
  return {
    '--wb-eye-x': text(eye.x, 3),
    '--wb-eye-y': text(eye.y, 3),
    '--wb-eye-z': text(eye.z, 3),
    '--wb-screen-width': text(screenWidthMm, 3),
    '--wb-screen-height': text(screenHeightMm, 3),
    '--wb-tilt': `${text(tiltDeg, 3)}deg`,
    '--wb-origin-x': `${text(50 + 100 * eye.x / screenWidthMm)}%`,
    '--wb-origin-y': `${text(50 - 100 * eye.y / screenHeightMm)}%`,
    '--wb-perspective': text(eye.z / screenHeightMm, 5),
  };
}

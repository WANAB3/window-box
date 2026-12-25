import type { Vec3 } from './types.js';
/**
 * The projection of an eye that looks through a window whose middle is the origin of the screen frame. The camera is at
 * the eye and looks straight at the plane of the window, so the view matrix is the shift by `-eye`. `eye.z` must be
 * positive.
 */
export declare function computeOffAxisPerspective(out: Float32Array, eye: Vec3, windowWidth: number, windowHeight: number, near: number, far: number): Float32Array;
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
/** The room for a window of that size. It encloses the glass at every lean from 0° to 90° and at every roll. */
export declare function computeRoomSize(windowWidth: number, windowHeight: number): RoomSize;
/**
 * While the glass leans back it goes up and then to the back through a room that stays as it is: at 0° it is a window before
 * it and at 90° a skylight, through which somebody looks down on the floor. A screen that leans toward the viewer is held
 * over somebody who lies: the room leans back with both, so it is seen as through an upright one.
 */
export declare function computeTiltedGlassMatrices(options: TiltedGlassOptions): TiltedGlass;
/**
 * Where a point is seen on the glass, and how large, that is straight behind the middle by `depthMm` (negative: before
 * the glass). The line from the eye to `(x, y, -depth)` meets the glass at `scale * (x, y) + (shiftX, shiftY)`: what is
 * behind the glass goes to the same side as the eye.
 */
export declare function computeLayerShift(eye: Vec3, depthMm: number): {
    shiftXMm: number;
    shiftYMm: number;
    scale: number;
};
/**
 * The CSS `transform` of a layer at that depth. The layer has the size of the window and turns about its middle: its
 * percentages are those of the window, so no pixel density is needed.
 */
export declare function computeLayerTransformCss(eye: Vec3, depthMm: number, screenWidthMm: number, screenHeightMm: number): string;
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
export declare function computeCssParallaxVars({ eye, tiltDeg, screenWidthMm, screenHeightMm }: {
    eye: Vec3;
    tiltDeg: number;
    screenWidthMm: number;
    screenHeightMm: number;
}): Record<string, string>;

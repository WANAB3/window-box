import { Group, Plane, type Object3D, type PerspectiveCamera } from 'three';
import { type FrameState } from '../core/index.js';
/**
 * Makes the camera look through the window as the eye does. The matrices are those of WebGL's clip space. Do not call
 * `camera.updateProjectionMatrix()` between this and the rendering, for instance on a resize: it knows no off-axis view.
 *
 * `glassObject` is put into the glass: its children at `z = 0` lie on the screen, those at `z > 0` float before it. Its
 * `scale` is kept, so its children may have other units than the frame, as those of `ThreeWindowRoom.glassGroup` do.
 */
export declare function applyFrameToThreeCamera(camera: PerspectiveCamera, state: FrameState, glassObject?: Object3D): void;
export type ThreeWindowRoomOptions = {
    /** Both in the units of `windowHeight`; those of `computeRoomSize` if left out. The depth is that behind the plane `z = 0`. */
    width?: number;
    depth?: number;
    /** The height of the window in the units that the room is furnished in; millimetres if left out. */
    windowHeight?: number;
    wallColor?: number;
    floorColor?: number;
    gridColor?: number;
};
export type ThreeWindowRoom = {
    /** To be added to the scene. Holds the two others. */
    group: Group;
    /**
     * Upright whatever the screen does, and always of the same size: the floor is `y = 0`, an upright glass at `z = 0`, the
     * back at `z < 0`. Over a table the glass lies above its four walls.
     */
    roomGroup: Group;
    /** The middle of the glass is its origin and `+z` its way out to the viewer, in the units of the room. */
    glassGroup: Group;
    /**
     * The glass, in the world. It cuts off what a leaning screen would show of the room before the glass. The walls use
     * it already; your own materials need it in `clippingPlanes`. The renderer needs `localClippingEnabled = true`.
     */
    clippingPlane: Plane;
    /** To be called for each frame. `aspect` is width / height of the picture. */
    update(state: FrameState, aspect?: number): void;
    dispose(): void;
};
/** A lit room behind the glass, which moves through it, to go with `applyFrameToThreeCamera`. */
export declare function createThreeWindowRoom(options?: ThreeWindowRoomOptions): ThreeWindowRoom;

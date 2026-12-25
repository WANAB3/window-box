type Point = [number, number, number];
/**
 * The landmarks that neither speech nor a smile moves, on MediaPipe's canonical face: centimetres, x to the person's
 * left, y up, z out of the face.
 */
export declare const RIGID_FACE: ReadonlyMap<number, Point>;
/** The middle between the corners of each of the person's eyes. */
export declare const CANONICAL_EYES: {
    readonly right: Point;
    readonly left: Point;
};
/** The middle of the skull, about which a head turns. */
export declare const CANONICAL_HEAD_CENTER: Readonly<Point>;
/** The way out of the skull at each landmark, as a unit vector: where it points away from the camera, the skull hides the skin. */
export declare const RIGID_FACE_NORMALS: ReadonlyMap<number, Point>;
export {};

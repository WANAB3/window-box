type Point = [number, number, number];

/**
 * The landmarks that neither speech nor a smile moves, on MediaPipe's canonical face: centimetres, x to the person's
 * left, y up, z out of the face.
 */
export const RIGID_FACE: ReadonlyMap<number, Point> = new Map<number, Point>([
  [10, [0, 8.262, 4.482]], [151, [0, 6.545, 5.027]], [9, [0, 4.886, 5.385]], [8, [0, 4.019, 5.285]],
  [67, [-3.524, 8.006, 3.729]], [297, [3.524, 8.006, 3.729]], [109, [-1.891, 8.236, 4.275]], [338, [1.891, 8.236, 4.275]],
  [54, [-6.279, 6.615, 1.426]], [284, [6.279, 6.615, 1.426]], [21, [-7.088, 5.435, 0.1]], [251, [7.088, 5.435, 0.1]],
  [103, [-5.133, 7.486, 2.66]], [332, [5.133, 7.486, 2.66]], [162, [-7.556, 4.107, -0.992]], [389, [7.556, 4.107, -0.992]],
  [127, [-7.743, 2.365, -2.005]], [356, [7.743, 2.365, -2.005]], [234, [-7.664, 0.673, -2.436]], [454, [7.664, 0.673, -2.436]],
  [93, [-7.542, -1.049, -2.431]], [323, [7.542, -1.049, -2.431]], [168, [0, 3.271, 5.236]], [6, [0, 2.473, 5.789]],
  [197, [0, 1.728, 6.317]], [195, [0, 1.059, 6.775]], [5, [0, 0.366, 7.243]], [4, [0, -0.463, 7.587]],
  [1, [0, -1.127, 7.476]], [122, [-0.563, 2.308, 5.567]], [351, [0.563, 2.308, 5.567]], [196, [-0.517, 1.584, 6.148]],
  [419, [0.517, 1.584, 6.148]], [3, [-0.464, 0.955, 6.634]], [248, [0.464, 0.955, 6.634]], [236, [-0.885, 0.659, 6.233]],
  [456, [0.885, 0.659, 6.233]], [33, [-4.446, 2.664, 3.173]], [133, [-1.856, 2.585, 3.758]], [362, [1.856, 2.585, 3.758]],
  [263, [4.446, 2.664, 3.173]],
]);

const between = (a: number, b: number): Point => {
  const p = RIGID_FACE.get(a)!, q = RIGID_FACE.get(b)!;
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
};

/** The middle between the corners of each of the person's eyes. */
export const CANONICAL_EYES = { right: between(33, 133), left: between(362, 263) } as const;

/** The middle of the skull, about which a head turns. */
export const CANONICAL_HEAD_CENTER: Readonly<Point> = [0, 2, -3.2];

/** The way out of the skull at each landmark, as a unit vector: where it points away from the camera, the skull hides the skin. */
export const RIGID_FACE_NORMALS: ReadonlyMap<number, Point> = new Map([...RIGID_FACE].map(([index, point]) => {
  const [x, y, z] = point.map((value, i) => value - CANONICAL_HEAD_CENTER[i]!) as Point, size = Math.hypot(x, y, z);
  return [index, [x / size, y / size, z / size]];
}));

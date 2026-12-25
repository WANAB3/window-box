import assert from 'node:assert/strict';
import { Euler, Vector3 } from 'three';
import { CANONICAL_EYES, CANONICAL_HEAD_CENTER, RIGID_FACE } from '../../src/core/face.js';
import type { Vec3 } from '../../src/core/index.js';

export const RAD = Math.PI / 180;

export function close(actual: number, expected: number, tolerance: number, what = 'value'): void {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} is not ${expected} ± ${tolerance}`);
}

export function closeVec(actual: Vec3, [x, y, z]: readonly [number, number, number], tolerance = 1e-6, what = 'point'): void {
  close(actual.x, x, tolerance, `${what} x`);
  close(actual.y, y, tolerance, `${what} y`);
  close(actual.z, z, tolerance, `${what} z`);
}

/** Column-major 4×4 times a point, with the division by w. */
export function project(matrix: ArrayLike<number>, { x, y, z }: Vec3): Vec3 {
  const row = (i: number) => matrix[i]! * x + matrix[i + 4]! * y + matrix[i + 8]! * z + matrix[i + 12]!, w = row(3);
  return { x: row(0) / w, y: row(1) / w, z: row(2) / w };
}

export function randoms(seed = 7): { uniform: () => number; normal: () => number } {
  const uniform = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return { uniform, normal: () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform()) };
}

/** Where the skull of `turnedAway` is: its eyes are 400 mm from the camera while it looks there. */
export const SKULL = [0, 0, 466.7] as const;
/** The middle between the eyes, on the canonical face. */
export const EYE_MIDDLE = CANONICAL_EYES.right.map((value, i) => (value + CANONICAL_EYES.left[i]!) / 2);

/**
 * A head that turns about its skull, as MediaPipe tells it: what is hidden behind the nose it puts on the outline of the
 * nose. The depth of each landmark goes along, or not.
 */
export function turnedAway(yaw: number, pitch: number, { depth = true } = {}) {
  const width = 640, height = 480, fov = 67, focal = width / 2 / Math.tan(fov * RAD / 2), scale = 63 / (CANONICAL_EYES.left[0] - CANONICAL_EYES.right[0]);
  const turn = new Euler(-pitch * RAD, yaw * RAD, 0, 'YXZ');
  const seen = (point: readonly number[]) => {
    const p = new Vector3(...point.map((value, i) => (value - CANONICAL_HEAD_CENTER[i]!) * scale)).applyEuler(turn);
    return { x: SKULL[0] + p.x, y: SKULL[1] - p.y, z: SKULL[2] - p.z };
  };
  const nose = seen(RIGID_FACE.get(4)!), side = Math.sign(yaw), landmarks = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  for (const [index, point] of RIGID_FACE) {
    const { x, y, z } = seen(point), hidden = point[0] * side > 1.5 && x / z * side < nose.x / nose.z * side;
    landmarks[index] = { x: 0.5 + focal * (hidden ? nose.x / nose.z : x / z) / width, y: 0.5 + focal * y / z / height, z: depth ? (z - SKULL[2]) * focal / SKULL[2] / width : 0 };
  }
  return { landmarks, eye: seen(EYE_MIDDLE), picture: { widthPx: width, heightPx: height, fovDeg: fov, ipdMm: 63 } };
}

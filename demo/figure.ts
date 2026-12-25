import type { Object3D, Vector3 } from 'three';
import type { Vec3 } from '../src/index.js';

/** Whoever lives in the room. */
export type Figure = {
  /** Stands on `y = 0` and faces `+z`. */
  object: Object3D;
  /** In the units of the figure, which become those of the room. */
  tall: number;
  wide: number;
  /** The height of the chin. */
  chin: number;
  /** Where the middle of the head is now: it goes back as it looks up. */
  readonly head: Vec3;
  /** Looks at a point of the world. `driftSec` stands still when motion is not wanted. */
  update(target: Vector3, seconds: number, driftSec: number): void;
};

export const BLINK_SEC = 0.16;

/** How far the eyes are closed, from 0 to 1, for a blink that began that long ago. */
export const lidsAt = (sec: number): number => Math.max(0, 1 - Math.abs(2 * sec / BLINK_SEC - 1));

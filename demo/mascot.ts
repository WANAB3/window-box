import * as THREE from 'three';
import { lidsAt, type Figure } from './figure.js';

const COLORS = { fur: 0xfff6ea, inner: 0xf2a08c, scarf: 0xf3a63a, ink: 0x24303a, white: 0xffffff };
const HEAD_LAMBDA = 7, EYE_LAMBDA = 18;
// How far the head and the eyes turn: the eyes do what the head leaves.
const HEAD_YAW = 1.1, HEAD_PITCH = 0.6, HEAD_SHARE = 0.75, EYE_REACH = 0.5;
const BLINK_EVERY_SEC = 4.3;

/** A round cat with a scarf, for whoever has no avatar. */
export function createMascot(): Figure {
  const material = (color: number, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness });
  const fur = material(COLORS.fur), inner = material(COLORS.inner), scarf = material(COLORS.scarf), ink = material(COLORS.ink, 0.25);
  const white = material(COLORS.white, 0.3), glint = new THREE.MeshBasicMaterial({ color: COLORS.white });
  const ball = new THREE.SphereGeometry(1, 40, 28);

  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, look: THREE.Material, [x, y, z]: readonly [number, number, number], scale: readonly [number, number, number] = [1, 1, 1]) => {
    const mesh = new THREE.Mesh(geometry, look);
    mesh.position.set(x, y, z);
    mesh.scale.set(...scale);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const group = new THREE.Group();
  add(group, ball, fur, [0, 0.27, 0], [0.21, 0.26, 0.18]);
  for (const side of [-1, 1]) add(group, ball, fur, [side * 0.11, 0.045, 0.06], [0.085, 0.045, 0.11]);
  add(group, new THREE.TorusGeometry(0.135, 0.045, 16, 48), scarf, [0, 0.475, 0]).rotation.x = Math.PI / 2;
  add(group, new THREE.CapsuleGeometry(0.036, 0.11, 6, 16), scarf, [0.09, 0.39, 0.165], [1, 1, 0.6]).rotation.set(-0.15, 0, 0.2);
  const tail = new THREE.CatmullRomCurve3([[0, 0.1, -0.14], [0.2, 0.08, -0.22], [0.33, 0.2, -0.2], [0.31, 0.36, -0.17]].map(point => new THREE.Vector3(...point)));
  add(group, new THREE.TubeGeometry(tail, 40, 0.035, 14), fur, [0, 0, 0]);
  add(group, ball, fur, [0.31, 0.36, -0.17], [0.035, 0.035, 0.035]);

  const arms = [-1, 1].map(side => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.17, 0.4, 0.03);
    shoulder.rotation.z = side * 0.45;
    add(shoulder, new THREE.CapsuleGeometry(0.043, 0.13, 8, 20), fur, [0, -0.09, 0]);
    group.add(shoulder);
    return shoulder;
  });
  const waving = arms[0]!;

  const head = new THREE.Group();
  head.position.y = 0.69;
  head.rotation.order = 'YXZ';
  group.add(head);
  add(head, ball, fur, [0, 0, 0], [0.27, 0.225, 0.23]);
  const ear = new THREE.ConeGeometry(0.085, 0.16, 32);
  for (const side of [-1, 1]) {
    add(head, ear, fur, [side * 0.165, 0.215, 0], [1, 1, 0.6]).rotation.z = -side * 0.35;
    add(head, ear, inner, [side * 0.163, 0.208, 0.026], [0.62, 0.72, 0.5]).rotation.z = -side * 0.35;
    add(head, ball, inner, [side * 0.165, -0.065, 0.166], [0.034, 0.019, 0.02]);
    add(head, ball, fur, [side * 0.028, -0.07, 0.207], [0.04, 0.031, 0.03]);
  }
  add(head, ball, inner, [0, -0.045, 0.235], [0.018, 0.012, 0.012]);

  const eyes = [-1, 1].map(side => {
    const eye = new THREE.Group();
    eye.position.set(side * 0.1, 0.02, 0.168);
    eye.rotation.order = 'YXZ';
    head.add(eye);
    add(eye, ball, white, [0, 0, 0], [0.066, 0.066, 0.066]).castShadow = false;
    add(eye, ball, ink, [0, 0, 0.03], [0.044, 0.05, 0.042]).castShadow = false;
    add(eye, ball, glint, [0.016, 0.02, 0.068], [0.011, 0.011, 0.006]).castShadow = false;
    return eye;
  });

  const seen = new THREE.Vector3(), { clamp, damp } = THREE.MathUtils;
  /** Turns `joint` so that its `+z` comes closer to the target, as far as it may. */
  const turn = (joint: THREE.Object3D, target: THREE.Vector3, share: number, yaw: number, pitch: number, lambda: number, seconds: number) => {
    joint.parent!.worldToLocal(seen.copy(target)).sub(joint.position);
    const toYaw = clamp(Math.atan2(seen.x, seen.z) * share, -yaw, yaw);
    const toPitch = clamp(-Math.atan2(seen.y, Math.hypot(seen.x, seen.z)) * share, -pitch, pitch);
    joint.rotation.y = damp(joint.rotation.y, toYaw, lambda, seconds);
    joint.rotation.x = damp(joint.rotation.x, toPitch, lambda, seconds);
  };

  return {
    object: group, tall: 1, wide: 0.72, chin: 0.465, head: { x: 0, y: 0.7325, z: 0 },
    update(target, seconds, driftSec) {
      waving.rotation.z = -2.5 + Math.sin(driftSec * 3) * 0.22;
      turn(head, target, HEAD_SHARE, HEAD_YAW, HEAD_PITCH, HEAD_LAMBDA, seconds);
      const closed = driftSec > BLINK_EVERY_SEC ? lidsAt(driftSec % BLINK_EVERY_SEC) : 0;
      for (const eye of eyes) {
        turn(eye, target, 1, EYE_REACH, EYE_REACH, EYE_LAMBDA, seconds);
        eye.scale.y = 1 - 0.92 * closed;
      }
    },
  };
}

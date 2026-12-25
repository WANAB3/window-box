import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fetchCachedBytes, type AssetProgress } from '../src/inputs/asset-cache.js';
import { CompanionGazeController } from '../src/three/index.js';
import { BLINK_SEC, lidsAt, type Figure } from './figure.js';

const { DEG2RAD, randFloat } = THREE.MathUtils;
const NECK_SHARE = 0.35, CHEST_UP_SHARE = 0.22, EYE_RANGE = { eyeYawRangeDeg: 65, eyePitchRangeDeg: 55 };
const BREATH_SEC = 4.2, ARMS_DOWN = 72 * DEG2RAD;

/** The first bytes of every binary glTF, which a VRM is. */
const isGlb = (data: ArrayBuffer) => data.byteLength > 12 && new TextDecoder().decode(new Uint8Array(data, 0, 4)) === 'glTF';

/** The file at `url`, or null when there is none. The browser keeps it until the server has another. */
export async function fetchAvatar(url: string, onProgress: (progress: AssetProgress) => void): Promise<ArrayBuffer | null> {
  const data = (await fetchCachedBytes(url, { revalidate: true, onProgress }))?.buffer;
  return data && isGlb(data) ? data : null;
}

/** Throws when that is no VRM. */
export async function createAvatar(data: ArrayBuffer): Promise<Figure> {
  if (!isGlb(data)) throw new Error('VRM ファイルではありません');
  const manager = new THREE.LoadingManager();
  // A VRM holds all that it needs. One that names an address must not make the page call there.
  manager.setURLModifier(url => {
    if (/^(blob|data):/.test(url)) return url;
    throw new Error('外部のファイルを参照する VRM は開けません');
  });
  const gltf = await new GLTFLoader(manager).register(parser => new VRMLoaderPlugin(parser)).parseAsync(data, '');
  const vrm = gltf.userData.vrm as VRM | undefined;
  if (!vrm) throw new Error('VRM の人型データがありません');
  VRMUtils.removeUnnecessaryVertices(vrm.scene);
  VRMUtils.combineSkeletons(vrm.scene);
  VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse(object => {
    // What the pose moves out of the box that the file states would vanish.
    object.frustumCulled = false;
    object.castShadow = object instanceof THREE.Mesh;
  });
  return figureOf(vrm);
}

/** The lowest that a face reaches: of what turns with the head, the part before its joint. Hair that hangs lower has joints of its own. */
function chinOf(scene: THREE.Object3D, head: THREE.Object3D): number {
  const joint = head.getWorldPosition(new THREE.Vector3()), at = new THREE.Vector3();
  let chin = joint.y;
  scene.traverse(mesh => {
    if (!(mesh instanceof THREE.SkinnedMesh)) return;
    const own = mesh.skeleton.bones.indexOf(head as THREE.Bone), { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    if (own < 0 || !position || !skinIndex || !skinWeight) return;
    for (let i = 0; i < position.count; i++) {
      let share = 0;
      for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === own) share += skinWeight.getComponent(i, k);
      if (share > 0.9 && mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld).z > joint.z) chin = Math.min(chin, at.y);
    }
  });
  return chin;
}

function figureOf(vrm: VRM): Figure {
  const { humanoid, expressionManager, lookAt } = vrm, bone = (name: VRMHumanBoneName) => humanoid.getNormalizedBoneNode(name);
  // A VRM 0 faces the other way in its own frame, which turns x and z around.
  const front = vrm.meta.metaVersion === '0' ? -1 : 1;
  const hips = bone('hips')!, spine = bone('spine')!, chest = bone('chest'), neck = bone('neck'), skull = bone('head')!;
  for (const joint of [neck, skull]) if (joint) joint.rotation.order = 'YXZ';

  // From the T to arms that hang, with elbows and fingers a little bent.
  const arms = (['left', 'right'] as const).map(side => {
    const sign = side === 'left' ? 1 : -1, upper = bone(`${side}UpperArm`)!, lower = bone(`${side}LowerArm`)!;
    lower.rotation.y = -sign * 0.22;
    for (const finger of ['Index', 'Middle', 'Ring', 'Little'] as const) {
      for (const [part, bend] of [['Proximal', 0.3], ['Intermediate', 0.35], ['Distal', 0.2]] as const) {
        const joint = bone(`${side}${finger}${part}`);
        if (joint) joint.rotation.z = -sign * front * bend;
      }
    }
    return (raise: number) => { upper.rotation.z = -sign * front * (ARMS_DOWN - raise); };
  });
  for (const pose of arms) pose(0);
  vrm.update(0);
  vrm.scene.updateMatrixWorld(true);
  // Hair and cloth come to rest in this pose before anybody sees them.
  vrm.springBoneManager?.reset();
  for (let i = 0; i < 40; i++) vrm.update(1 / 30);
  vrm.scene.updateMatrixWorld(true);

  // Some models have no mesh below the waist; their feet are at floor level all the same.
  const bounds = new THREE.Box3().setFromObject(vrm.scene, true), rawHead = humanoid.getRawBoneNode('head')!;
  const foot = humanoid.getRawBoneNode('leftFoot')!.getWorldPosition(new THREE.Vector3());
  const bottom = Math.min(bounds.min.y, foot.y), tall = bounds.max.y - bottom;
  const chin = chinOf(vrm.scene, rawHead) - bottom;
  vrm.scene.position.y -= bottom;
  const object = new THREE.Group().add(vrm.scene);
  // The middle of the head as its joint has it, and as the figure has it once that has turned.
  const middle = rawHead.worldToLocal(rawHead.getWorldPosition(new THREE.Vector3()).setY((chin + tall) / 2)), head = new THREE.Vector3();
  const findHead = () => object.worldToLocal(rawHead.localToWorld(head.copy(middle)));
  findHead();

  // The point that the eyes are on, in the world as that of the room is.
  const gaze = new THREE.Object3D(), seen = new THREE.Vector3(), aim = new THREE.Vector3(), restY = hips.position.y;
  if (lookAt) lookAt.target = gaze;
  const controller = new CompanionGazeController({ ...EYE_RANGE, eyeLineOffset: 0 }), eyesAbove = lookAt?.offsetFromHeadBone.y ?? 0.06;
  const outward = new THREE.Euler(0, 0, 0, 'YXZ');
  let blinkSec = randFloat(1, 3);

  return {
    object, tall, wide: 0.42 * tall, chin, head,
    update(target, seconds, driftSec) {
      rawHead.getWorldPosition(seen).y += eyesAbove;
      // As the figure has both, which may lean back.
      const from = object.worldToLocal(seen), to = object.worldToLocal(aim.copy(target)), look = controller.update(from, to, seconds), { headYawRad: yaw, headPitchRad: pitch } = look;
      // The eyes aim at a point, so that they meet the viewer's whatever the body does meanwhile.
      outward.x = -pitch - look.pupilY * EYE_RANGE.eyePitchRangeDeg * DEG2RAD;
      outward.y = yaw + look.pupilX * EYE_RANGE.eyeYawRangeDeg * DEG2RAD;
      object.localToWorld(gaze.position.set(0, 0, from.distanceTo(to)).applyEuler(outward).add(from));
      gaze.updateMatrixWorld();

      const breath = Math.sin(driftSec * 2 * Math.PI / BREATH_SEC), sway = Math.sin(driftSec * 0.55);
      hips.position.y = restY + 0.0016 * breath;
      // Whoever looks up to a viewer over the table also straightens the back.
      const upward = -front * Math.max(0, pitch) * CHEST_UP_SHARE;
      spine.rotation.set(chest ? 0 : upward, yaw * 0.12, front * sway * 0.012);
      chest?.rotation.set(upward - front * breath * 0.011, 0, 0);
      const roll = -front * sway * 0.012 + front * Math.sin(driftSec * 0.37) * 0.02;
      const share = neck ? 1 - NECK_SHARE : 1;
      neck?.rotation.set(-front * pitch * NECK_SHARE, yaw * NECK_SHARE, 0);
      skull.rotation.set(-front * pitch * share, yaw * (share - 0.12), roll);
      for (const pose of arms) pose(0.012 * breath + 0.012);

      if (driftSec > blinkSec + BLINK_SEC) blinkSec = driftSec + (Math.random() < 0.15 ? 0.12 : randFloat(2, 6));
      expressionManager?.setValue('blink', driftSec > blinkSec ? lidsAt(driftSec - blinkSec) : 0);
      vrm.update(seconds);
      findHead();
    },
  };
}

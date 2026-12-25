import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Mesh, Object3D, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3 } from 'three';
import { computeRoomSize, computeTiltedGlassMatrices, WindowBoxEngine, type FrameState, type Vec3 } from '../../src/core/index.js';
import { applyFrameToThreeCamera, CompanionGazeController, createThreeWindowRoom, type ThreeWindowRoom } from '../../src/three/index.js';
import { close } from '../core/util.js';

const W = 344, H = 194;
const EYES: Vec3[] = [{ x: 0, y: 0, z: 500 }, { x: 180, y: -90, z: 350 }, { x: -260, y: 220, z: 610 }];
const TILTS = [0, 15, 28, 60, 90];
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

function frameFor(eye: Vec3, tiltDeg: number, worldWindowHeight?: number): FrameState {
  const engine = new WindowBoxEngine({
    config: { screen: { sizeMode: 'manual', widthMm: W, heightMm: H, tiltMode: 'fixed', tiltDeg }, tracking: { predictionMs: 0 } },
  });
  let state = engine.frame({ nowMs: 0, worldWindowHeight });
  for (let nowMs = 16; nowMs < 6000; nowMs += 16) {
    engine.pushScreenEyes({ ...eye, timestampMs: nowMs });
    state = engine.frame({ nowMs, worldWindowHeight });
  }
  return state;
}

function closeTo(actual: Vector3, expected: Vector3, tolerance: number, what: string): void {
  assert.ok(actual.distanceTo(expected) <= tolerance, `${what}: ${actual.toArray()} is not ${expected.toArray()} ± ${tolerance}`);
}

function eachView(check: (state: FrameState, unit: number, what: string) => void): void {
  for (const eye of EYES) for (const tilt of TILTS) for (const height of [undefined, 1.8]) {
    check(frameFor(eye, tilt, height), (height ?? H) / H, `eye ${eye.x},${eye.y},${eye.z} at ${tilt}° in ${height ?? 'mm'}`);
  }
}

test('the corners of the glass are the corners of the picture, and stay so when the renderer updates the camera', () => {
  eachView((state, unit, what) => {
    const camera = new PerspectiveCamera(), glass = new Object3D();
    applyFrameToThreeCamera(camera, state, glass);
    assert.ok(Math.abs(state.eye.z) > 100, what);
    for (let pass = 0; pass < 2; pass++) {
      for (const [x, y] of CORNERS) {
        const seen = new Vector3(x * W / 2 * unit, y * H / 2 * unit, 0).applyMatrix4(glass.matrixWorld).project(camera);
        close(seen.x, x, 1e-3, `${what}: x`);
        close(seen.y, y, 1e-3, `${what}: y`);
      }
      // What WebGLRenderer.render() does first.
      new Scene().updateMatrixWorld();
      camera.updateMatrixWorld();
    }
  });
});

test('the camera stands at the eye, whatever is asked for its place', () => {
  eachView((state, unit, what) => {
    const camera = new PerspectiveCamera();
    applyFrameToThreeCamera(camera, state);
    const eye = new Vector3(state.eye.x, state.eye.y, state.eye.z).multiplyScalar(unit).applyMatrix4(new Matrix4().fromArray(state.glassMatrix));
    closeTo(camera.position, eye, 0.01 * unit, `${what}: position`);
    closeTo(camera.getWorldPosition(new Vector3()), eye, 0.01 * unit, `${what}: world position`);
    const both = camera.matrixWorld.clone().multiply(camera.matrixWorldInverse).elements;
    new Matrix4().elements.forEach((value, i) => close(both[i]!, value, 1e-2, `${what}: inverse ${i}`));
  });
});

test('a raycaster hits what is seen at that point of the screen', () => {
  const camera = new PerspectiveCamera(), glass = new Object3D(), state = frameFor(EYES[1]!, 15);
  applyFrameToThreeCamera(camera, state, glass);
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(0.4, -0.6), camera);
  const point = new Vector3(0.4 * W / 2, -0.6 * H / 2, 0).applyMatrix4(glass.matrixWorld);
  assert.ok(ray.ray.distanceToPoint(point) < 0.05);
});

function corners(room: ThreeWindowRoom, name: string): Vector3[] {
  const mesh = room.roomGroup.getObjectByName(name) as Mesh, at = mesh.geometry.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld));
}

function closeRange(values: number[], low: number, high: number, what: string): void {
  close(Math.min(...values), low, 1e-5, `${what} from`);
  close(Math.max(...values), high, 1e-5, `${what} to`);
}

test('the floor of the room stays level at y = 0 and its walls stay where they are however the glass leans, in the units of the room or not', () => {
  const { roomWidth, roomHeight, roomFront, roomDepth } = computeRoomSize(W / H, 1);
  for (const windowHeight of [undefined, 1.8, 10]) eachView((state, unit, what) => {
    const room = createThreeWindowRoom({ windowHeight }), h = H * unit;
    room.update(state, W / H);
    const at = (name: string, axis: 'x' | 'y' | 'z') => corners(room, name).map(point => point[axis] / h);
    for (const [name, axis, place] of [
      ['floor', 'y', 0], ['ceiling', 'y', roomHeight], ['left', 'x', -roomWidth / 2], ['right', 'x', roomWidth / 2], ['front', 'z', roomFront], ['back', 'z', -roomDepth],
    ] as const) for (const value of at(name, axis)) close(value, place, 1e-5, `${what}: ${name}`);
    for (const name of ['left', 'right', 'front', 'back']) closeRange(at(name, 'y'), 0, roomHeight, `${what}: ${name}`);
    for (const name of ['left', 'right', 'floor', 'ceiling']) closeRange(at(name, 'z'), -roomDepth, roomFront, `${what}: ${name}`);
    for (const name of ['front', 'back', 'floor', 'ceiling']) closeRange(at(name, 'x'), -roomWidth / 2, roomWidth / 2, `${what}: ${name}`);
    // Over a glass that lies flat there is no ceiling.
    const front = room.roomGroup.getObjectByName('front')!, ceiling = room.roomGroup.getObjectByName('ceiling')!, lean = Math.atan2(state.glassMatrix[9]!, state.glassMatrix[10]!);
    assert.deepEqual([front.visible, ceiling.visible], [true, lean < 1.5], what);
    close(front.getWorldDirection(new Vector3()).z, -1, 1e-6, `${what}: it faces into the room`);
    room.dispose();
  });
});

test('one room keeps the scale and the place of every wall in all poses', () => {
  for (const [w, h] of [[65, 141], [W, H]] as const) {
    const room = createThreeWindowRoom({ windowHeight: 1.8 }), frame = frameFor(EYES[0]!, 0), walls = ['floor', 'ceiling', 'front', 'back', 'left', 'right'];
    const measured = () => walls.map(name => {
      const { scale, position } = room.roomGroup.getObjectByName(name)!;
      return [name, scale.toArray(), position.toArray()];
    });
    let first: ReturnType<typeof measured> | undefined;
    for (const tiltDeg of [-90, 0, 30, 60, 90]) for (const rollDeg of [-30, 0, 30]) for (const eyeMm of EYES) {
      const glass = computeTiltedGlassMatrices({ eyeMm, screenWidthMm: w, screenHeightMm: h, tiltDeg, rollDeg, maxRoomLeanDeg: 90 }), what = `${tiltDeg}°, rolled by ${rollDeg}°`;
      room.update({ ...frame, screenWidthMm: w, screenHeightMm: h, eye: eyeMm, tiltDeg, rollDeg, ...glass });
      assert.deepEqual(measured(), first ??= measured(), what);
      close(room.roomGroup.scale.x / (h / 1.8), 1, 1e-6, `${what}: the scale of the room`);
    }
    room.dispose();
  }
});

test('the clipping plane is the glass and keeps what is behind it', () => {
  eachView((state, unit, what) => {
    const room = createThreeWindowRoom();
    room.update(state);
    const at = (z: number) => room.clippingPlane.distanceToPoint(new Vector3(20, 30, z).applyMatrix4(room.glassGroup.matrixWorld));
    close(at(0), 0, 1e-2 * unit, `${what}: glass`);
    close(at(-50), 50 * unit, 1e-2 * unit, `${what}: behind`);
    close(at(50), -50 * unit, 1e-2 * unit, `${what}: before`);
  });
});

test('a room of a given size keeps it', () => {
  const room = createThreeWindowRoom({ windowHeight: 2, width: 5, depth: 7 });
  room.update(frameFor(EYES[0]!, 0, 2), W / H);
  const floor = corners(room, 'floor');
  close(Math.max(...floor.map(({ x }) => x)), 2.5, 1e-4);
  close(Math.min(...floor.map(({ z }) => z)), -7, 1e-4);
});

test('a room in metres fits a frame in millimetres, before and after the camera is set', () => {
  for (const eye of EYES) for (const tilt of TILTS) {
    const state = frameFor(eye, tilt), what = `eye ${eye.x},${eye.y},${eye.z} at ${tilt}°`, aspect = W / H, unit = H / 2;
    const room = createThreeWindowRoom({ windowHeight: 2, depth: 3 }), camera = new PerspectiveCamera(), inGlass = new Object3D(), inRoom = new Object3D();
    room.glassGroup.add(inGlass);
    room.roomGroup.add(inRoom);
    inRoom.position.set(0.5, 0.25, -1);
    room.update(state, aspect);
    for (let pass = 0; pass < 2; pass++) {
      for (const [x, y] of CORNERS) {
        inGlass.position.set(x * aspect, y, 0);
        applyFrameToThreeCamera(camera, state, room.glassGroup);
        const seen = inGlass.getWorldPosition(new Vector3()).project(camera);
        close(seen.x, x, 1e-3, `${what}: x`);
        close(seen.y, y, 1e-3, `${what}: y`);
      }
      // Half a metre before the glass.
      inGlass.position.set(0, 0, 0.5);
      room.glassGroup.updateMatrixWorld(true);
      const middle = new Vector3().setFromMatrixPosition(room.glassGroup.matrixWorld);
      close(inGlass.getWorldPosition(new Vector3()).distanceTo(middle), 0.5 * unit, 1e-2, `${what}: before the glass`);
      room.update(state, aspect);
    }
    closeTo(inRoom.getWorldPosition(new Vector3()), new Vector3(0.5, 0.25, -1).multiplyScalar(unit), 1e-2, `${what}: in the room`);
    const floor = corners(room, 'floor');
    close(Math.max(...floor.map(({ x }) => x)), computeRoomSize(W, H).roomWidth / 2, 1e-2, `${what}: side of the floor`);
    close(Math.min(...floor.map(({ z }) => z)), -3 * unit, 1e-2, `${what}: back of the floor`);
    room.dispose();
  }
});

test('the walls go around a glass that is rolled', () => {
  for (const tilt of TILTS) for (const rollDeg of [-30, 20]) {
    const eye = EYES[1]!, frame = frameFor(eye, tilt), what = `${tilt}°, rolled by ${rollDeg}°`;
    const state = { ...frame, ...computeTiltedGlassMatrices({ eyeMm: eye, screenWidthMm: W, screenHeightMm: H, tiltDeg: tilt, rollDeg, maxRoomLeanDeg: 90 }) };
    const room = createThreeWindowRoom();
    room.update(state);
    const glass = CORNERS.map(([x, y]) => new Vector3(x * W / 2, y * H / 2, 0).applyMatrix4(room.glassGroup.matrixWorld));
    const [side, high, front, back] = [['right', 'x'], ['ceiling', 'y'], ['front', 'z'], ['back', 'z']].map(([name, axis]) => corners(room, name!)[0]![axis as 'x']) as [number, number, number, number];
    for (const { x, y, z } of glass) assert.ok(Math.abs(x) < side && y > 0 && y < high && z > back && z < front, `${what}: a corner at ${x}, ${y}, ${z}`);
    room.dispose();
  }
});

test('the scale of the room is that of the window, for a rolled one whose picture has another shape too', () => {
  for (const tilt of TILTS) for (const worldHeight of [H, 1.8]) for (const share of [0.75, 1, 1.25]) {
    const eye = EYES[1]!, windowHeight = 2, aspect = share * W / H, what = `${tilt}°, ${worldHeight} high, ${share} of the width`;
    const glass = computeTiltedGlassMatrices({ eyeMm: eye, screenWidthMm: W, screenHeightMm: H, tiltDeg: tilt, rollDeg: 45, maxRoomLeanDeg: 90, worldWindowHeight: worldHeight });
    const room = createThreeWindowRoom({ windowHeight }), unit = worldHeight / windowHeight;
    room.update({ ...frameFor(eye, tilt), ...glass }, aspect);
    close(room.roomGroup.scale.x / unit, 1, 1e-5, `${what}: room`);
    close(room.glassGroup.scale.x / unit, 1, 1e-5, `${what}: glass`);
    close(Math.max(...corners(room, 'floor').map(({ x }) => x)) / worldHeight, computeRoomSize(Math.max(1, share) * W / H, 1).roomWidth / 2, 1e-5, `${what}: side of the floor`);
    room.dispose();
  }
});

const HEAD: Vec3 = { x: 0.2, y: 1.4, z: -0.5 }, EYE_LINE = 0.05;
/** The place that far away in that direction from the eyes of `HEAD`. */
const viewerAt = (yawDeg: number, pitchDeg: number, distance = 1.3): Vec3 => {
  const yaw = yawDeg * Math.PI / 180, pitch = pitchDeg * Math.PI / 180, level = distance * Math.cos(pitch);
  return { x: HEAD.x + level * Math.sin(yaw), y: HEAD.y + EYE_LINE + distance * Math.sin(pitch), z: HEAD.z + level * Math.cos(yaw) };
};
const settled = (controller: CompanionGazeController, viewer: Vec3) => {
  for (let i = 0; i < 300; i++) controller.update(HEAD, viewer, 1 / 60);
  return controller.update(HEAD, viewer, 1 / 60);
};

test('the head and the eyes together meet the viewer, and the head goes its share', () => {
  for (const [yaw, pitch] of [[0, 0], [30, 0], [-30, 12], [20, -25]] as const) {
    const state = settled(new CompanionGazeController(), viewerAt(yaw, pitch)), what = `${yaw}°, ${pitch}°`;
    close(state.targetYawDeg, yaw, 1e-6, what);
    close(state.targetPitchDeg, pitch, 1e-6, what);
    close(state.headYawDeg, yaw * 0.62, 1e-3, what);
    close(state.headPitchDeg, pitch * (pitch > 0 ? 0.65 : 0.5), 1e-3, what);
    close(state.headYawDeg + state.pupilX * 65, yaw, 1e-3, what);
    close(state.headPitchDeg + state.pupilY * 55, pitch, 1e-3, what);
    close(state.headYawRad, state.headYawDeg * Math.PI / 180, 1e-9, what);
    close(state.headPitchRad, state.headPitchDeg * Math.PI / 180, 1e-9, what);
  }
});

test('a head bone that is turned as documented faces the viewer', () => {
  const { headYawRad, headPitchRad } = settled(new CompanionGazeController({ headYawShare: 1, headPitchShare: 1, maxHeadYawDeg: 90, maxHeadPitchUpDeg: 90 }), viewerAt(40, 25));
  const bone = new Object3D();
  bone.rotation.set(-headPitchRad, headYawRad, 0, 'YXZ');
  const { x, y, z } = viewerAt(40, 25);
  closeTo(bone.getWorldDirection(new Vector3()), new Vector3(x - HEAD.x, y - HEAD.y - EYE_LINE, z - HEAD.z).normalize(), 1e-3, 'facing');
});

test('neither the head nor the eyes turn too far, nor to a viewer behind them', () => {
  for (const side of [-1, 1]) {
    const far = settled(new CompanionGazeController(), viewerAt(side * 85, side * 60));
    close(far.headPitchDeg, side > 0 ? 38 : -16, 1e-3);
    close(far.pupilY, side * 0.4, 1e-9);
    const wide = settled(new CompanionGazeController(), viewerAt(side * 80, 0));
    close(wide.headYawDeg, side * 28, 1e-3);
    close(wide.pupilX, side * 0.5, 1e-9);
    const { targetYawDeg } = new CompanionGazeController().update(HEAD, { ...HEAD, x: HEAD.x + side, z: HEAD.z - 3 }, 0);
    close(targetYawDeg, side * 90, 1.5);
  }
});

test('the eyes are there before the head, at any frame rate, and look ahead after a reset', () => {
  const controller = new CompanionGazeController(), viewer = viewerAt(20, 0);
  const soon = controller.update(HEAD, viewer, 0.1);
  close(soon.headYawDeg, 20 * 0.62 * (1 - Math.exp(-0.45)), 1e-6);
  close(soon.headYawDeg + soon.pupilX * 65, 20 * (1 - Math.exp(-1.6)), 1e-6);
  assert.ok(soon.pupilX > settled(controller, viewer).pupilX, 'the eyes go back in the head as it follows');

  controller.reset();
  const { headYawDeg, headPitchDeg, pupilX, pupilY } = controller.update(HEAD, viewer, 0);
  assert.deepEqual([headYawDeg, headPitchDeg, pupilX, pupilY], [0, 0, 0, 0]);
  let state = soon;
  for (let i = 0; i < 10; i++) state = controller.update(HEAD, viewer, 0.01);
  close(state.headYawDeg, soon.headYawDeg, 1e-6);
  close(state.pupilX, soon.pupilX, 1e-6);
});

test('a viewer over the table is looked up to, and the head does not snap from side to side under them', () => {
  const controller = new CompanionGazeController(), above = { x: HEAD.x, y: HEAD.y + 2, z: HEAD.z - 0.1 };
  const state = settled(controller, above);
  assert.deepEqual([Math.round(state.targetPitchDeg), Math.round(state.headPitchDeg), state.pupilY, Math.abs(state.targetYawDeg)], [90, 38, 0.4, 0]);
  for (const aside of [-0.03, 0.03]) {
    const { targetYawDeg } = controller.update(HEAD, { ...above, x: HEAD.x + aside }, 0);
    assert.ok(Math.sign(targetYawDeg) === Math.sign(aside) && Math.abs(targetYawDeg) < 3, `${targetYawDeg}° for 3 cm`);
  }
  const { targetYawDeg, targetPitchDeg } = controller.update(HEAD, { ...HEAD, y: HEAD.y + EYE_LINE }, 0);
  assert.ok(Number.isFinite(targetYawDeg) && Number.isFinite(targetPitchDeg));
});

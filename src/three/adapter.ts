import {
  AmbientLight, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments,
  Mesh, MeshStandardMaterial, PlaneGeometry, Plane, Vector3, type Object3D, type PerspectiveCamera,
} from 'three';
import { computeRoomSize, type FrameState } from '../core/index.js';

/**
 * Makes the camera look through the window as the eye does. The matrices are those of WebGL's clip space. Do not call
 * `camera.updateProjectionMatrix()` between this and the rendering, for instance on a resize: it knows no off-axis view.
 *
 * `glassObject` is put into the glass: its children at `z = 0` lie on the screen, those at `z > 0` float before it. Its
 * `scale` is kept, so its children may have other units than the frame, as those of `ThreeWindowRoom.glassGroup` do.
 */
export function applyFrameToThreeCamera(camera: PerspectiveCamera, state: FrameState, glassObject?: Object3D): void {
  camera.projectionMatrix.fromArray(state.projectionMatrix);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  // The renderer derives the world matrix from `matrix`, and the inverse from that.
  camera.matrixAutoUpdate = false;
  camera.matrixWorldInverse.fromArray(state.viewMatrix);
  camera.matrix.copy(camera.matrixWorldInverse).invert();
  camera.matrix.decompose(camera.position, camera.quaternion, camera.scale);
  camera.matrixWorld.copy(camera.matrix);
  if (!glassObject) return;
  glassObject.matrixAutoUpdate = false;
  glassObject.matrix.fromArray(state.glassMatrix).scale(glassObject.scale);
  glassObject.updateMatrixWorld(true);
}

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

const CELLS = 8;
const RIGHT_ANGLE = Math.PI / 2;

/** Lines that divide a unit square. */
function gridGeometry(cells: number): BufferGeometry {
  const points: number[] = [];
  for (let i = 0; i <= cells; i++) {
    const at = i / cells - 0.5;
    points.push(at, -0.5, 0, at, 0.5, 0, -0.5, at, 0, 0.5, at, 0);
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
}

/** A lit room behind the glass, which moves through it, to go with `applyFrameToThreeCamera`. */
export function createThreeWindowRoom(options: ThreeWindowRoomOptions = {}): ThreeWindowRoom {
  const { wallColor = 0xd9d3c7, floorColor = 0xa98a68, gridColor = 0x6b6256 } = options;
  const group = new Group(), roomGroup = new Group(), glassGroup = new Group(), clippingPlane = new Plane();
  group.add(roomGroup, glassGroup);
  glassGroup.matrixAutoUpdate = false;

  // Behind their lines, which lie in the same plane.
  const surface = (color: number) => new MeshStandardMaterial({
    color, roughness: 0.95, clippingPlanes: [clippingPlane], polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  const wallMaterial = surface(wallColor), floorMaterial = surface(floorColor);
  const lineMaterial = new LineBasicMaterial({ color: gridColor, transparent: true, opacity: 0.35, clippingPlanes: [clippingPlane] });
  const square = new PlaneGeometry(), lines = gridGeometry(CELLS);
  const wall = (name: string, material = wallMaterial, turnX = 0, turnY = 0): Mesh => {
    const mesh = new Mesh(square, material);
    mesh.name = name;
    mesh.rotation.set(turnX, turnY, 0);
    mesh.add(new LineSegments(lines, lineMaterial));
    roomGroup.add(mesh);
    return mesh;
  };
  const floor = wall('floor', floorMaterial, -RIGHT_ANGLE), ceiling = wall('ceiling', wallMaterial, RIGHT_ANGLE);
  // Its inner side is seen from above, through a glass that leans back.
  const front = wall('front', wallMaterial, 0, Math.PI);
  const back = wall('back'), left = wall('left', wallMaterial, 0, RIGHT_ANGLE), right = wall('right', wallMaterial, 0, -RIGHT_ANGLE);

  const sun = new DirectionalLight(new Color(0xfff4e0), 2);
  sun.position.set(-0.4, 1, 0.9);
  sun.target.position.set(0, 0, 0);
  roomGroup.add(new AmbientLight(0xffffff, 1.1), sun, sun.target);

  const normal = new Vector3(), middle = new Vector3();
  return {
    group, roomGroup, glassGroup, clippingPlane,
    update(state, aspect = state.screenWidthMm / state.screenHeightMm) {
      const { glassMatrix: glass, viewMatrix: view, projectionMatrix } = state;
      const height = options.windowHeight ?? state.screenHeightMm;
      // A picture of another shape than the window is stretched over it, and the room has space for both.
      const { roomWidth, roomHeight: high, roomFront, roomDepth } = computeRoomSize(height * Math.max(aspect, state.screenWidthMm / state.screenHeightMm), height);
      const width = options.width ?? roomWidth, depth = options.depth ?? roomDepth, long = roomFront + depth, middleZ = (roomFront - depth) / 2;
      floor.scale.set(width, long, 1);
      floor.position.set(0, 0, middleZ);
      ceiling.scale.set(width, long, 1);
      ceiling.position.set(0, high, middleZ);
      // A glass that lies flat may be in its plane, and nobody sees it from below.
      ceiling.visible = glass[10]! > 0.03;
      front.scale.set(width, high, 1);
      front.position.set(0, high / 2, roomFront);
      back.scale.set(width, high, 1);
      back.position.set(0, high / 2, -depth);
      left.scale.set(long, high, 1);
      left.position.set(-width / 2, high / 2, middleZ);
      right.scale.set(long, high, 1);
      right.position.set(width / 2, high / 2, middleZ);

      // From the units of the room to those that the frame was computed in, by how high the window is there: the projection has
      // that against the distance of the eye.
      const eyeZ = -(view[2]! * glass[12]! + view[6]! * glass[13]! + view[10]! * glass[14]! + view[14]!);
      const unit = 2 * eyeZ / projectionMatrix[5]! / height;
      roomGroup.scale.setScalar(unit);
      // `applyFrameToThreeCamera` keeps it.
      glassGroup.scale.setScalar(unit);
      glassGroup.matrix.fromArray(glass).scale(glassGroup.scale);
      group.updateMatrixWorld(true);

      clippingPlane.setFromNormalAndCoplanarPoint(
        normal.setFromMatrixColumn(glassGroup.matrixWorld, 2).normalize().negate(), middle.setFromMatrixPosition(glassGroup.matrixWorld),
      );
    },
    dispose() {
      for (const resource of [square, lines, wallMaterial, floorMaterial, lineMaterial]) resource.dispose();
      sun.dispose();
    },
  };
}

import * as THREE from 'three';
import type { RoomSize, TiltedGlass, Vec3 } from '../src/index.js';

const QUARTER = Math.PI / 2;
// How many, and how far before the figure the first of them are, in heights of the glass.
const PETALS = 18, PETALS_BEFORE = 0.36;
// The window in the back wall, in heights of the glass: its middle, its height and how wide it may be.
const WINDOW = { y: 0.67, h: 0.45, w: 0.47 } as const;
// The view out of it: how far behind it the picture is, how high that is and where its middle, which is about the treetops.
const VIEW = { behind: 0.25, h: 2.4, y: 0.65 } as const;
// How large one repeat of the wallpaper and of the planks is, in heights of the glass.
const PAPER = { w: 0.9, h: 1.12 } as const, PLANKS = 0.55;
// The front wall stands so much further off than the window goes, in heights of the glass: from right above, its foot would look like a frame along the lower edge.
const FRONT_BEYOND = 0.2;
// Of the rug and of the shadow on it, in heights of the figure.
const RUG = 0.23, CONTACT = 0.15;
// So far from the rug, in heights of the glass, the figure throws no shadow on it.
const CONTACT_FADES = 0.25;

type Paint = (context: CanvasRenderingContext2D, width: number, height: number) => void;
/** From one point to another, both in shares of the picture, and how dark it begins. */
type Shade = readonly [x0: number, y0: number, x1: number, y1: number, strength: number];

function painted(width: number, height: number, paint: Paint): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The corners of a room are darker than its middle. Painted, that costs little in a frame. */
const shading = (shades: readonly Shade[]): Paint => (context, width, height) => {
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  for (const [x0, y0, x1, y1, strength] of shades) {
    const gradient = context.createLinearGradient(x0 * width, y0 * height, x1 * width, y1 * height);
    gradient.addColorStop(0, `rgb(0 0 0 / ${strength})`);
    gradient.addColorStop(1, 'rgb(0 0 0 / 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  }
};

/** Woven in rings, with a border. */
const rug: Paint = (context, width) => {
  const middle = width / 2, ring = (share: number, color: string) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(middle, middle, middle * share, 0, 2 * Math.PI);
    context.fill();
  };
  for (const [share, color] of [[0.99, '#a8566a'], [0.93, '#f6e3d3'], [0.86, '#c98392'], [0.6, '#f0d3c6'], [0.55, '#d79aa3']] as const) ring(share, color);
  context.lineWidth = width / 256;
  for (let i = 4; i < 62; i++) {
    context.strokeStyle = i % 2 ? 'rgb(90 40 50 / 0.16)' : 'rgb(255 250 240 / 0.16)';
    context.beginPath();
    context.arc(middle, middle, middle * i / 63, 0, 2 * Math.PI);
    context.stroke();
  }
};

const contact: Paint = (context, width) => {
  const middle = width / 2, shadow = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
  for (const [share, strength] of [[0, 0.62], [0.4, 0.42], [0.75, 0.12], [1, 0]] as const) shadow.addColorStop(share, `rgb(52 22 24 / ${strength})`);
  context.fillStyle = shadow;
  context.fillRect(0, 0, width, width);
};

const wallpaper: Paint = (context, width, height) => {
  context.fillStyle = '#fbeef1';
  context.fillRect(0, 0, width, height);
  context.fillStyle = 'rgb(255 255 255 / 0.55)';
  for (let i = 0; i < 12; i++) context.fillRect(i * width / 12, 0, width / 24, height);
  // Wainscot and rails: lines that run into the depth.
  context.fillStyle = '#fffafa';
  context.fillRect(0, height * 0.7, width, height * 0.3);
  context.fillStyle = '#e3c9d0';
  for (const y of [0.695, 0.735, 0.955]) context.fillRect(0, height * y, width, Math.max(2, height * 0.006));
  context.strokeStyle = '#ecd9de';
  context.lineWidth = 3;
  for (let i = 0; i < 6; i++) context.strokeRect((i + 0.14) * width / 6, height * 0.765, width / 6 * 0.72, height * 0.16);
};

const planks: Paint = (context, width, height) => {
  const tones = ['#c99b78', '#c18f6b', '#d0a581', '#bb8864', '#c79774'], across = 9, wide = width / across;
  for (let i = 0; i < across; i++) {
    const x = i * wide;
    context.fillStyle = tones[i * 3 % tones.length]!;
    context.fillRect(x, 0, wide, height);
    context.strokeStyle = 'rgb(96 58 38 / 0.18)';
    context.lineWidth = 1;
    for (let k = 1; k < 5; k++) {
      const grain = x + k * wide / 5;
      context.beginPath();
      context.moveTo(grain, 0);
      context.bezierCurveTo(grain + wide * 0.08, height * 0.3, grain - wide * 0.08, height * 0.7, grain, height);
      context.stroke();
    }
    context.fillStyle = 'rgb(70 40 28 / 0.5)';
    context.fillRect(x, 0, 2, height);
    context.fillRect(x, i * 0.37 % 1 * height, wide, 2);
  }
};

const daylight: Paint = (context, width, height) => {
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#a9d4f2');
  sky.addColorStop(0.5, '#e4f1fa');
  sky.addColorStop(1, '#fde6ee');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  // Trees in blossom, too far away to be sharp. The golden ratio scatters them without a pattern.
  for (let i = 0; i < 700; i++) {
    const x = (i * 0.618034) % 1, high = (i * 0.381966 + i / 700) % 1, radius = width * (0.012 + 0.022 * ((i * 0.754878) % 1));
    // Two rows of crowns: the further one is paler and stands higher.
    const far = i < 300, crown = 0.05 * Math.abs(Math.sin(x * (far ? 23 : 31))), top = (far ? 0.49 : 0.55) - crown;
    const y = top + high * (far ? 0.12 : 0.4), [r, g, b] = far ? [250, 222, 232] : [[255, 205, 220], [246, 182, 203], [255, 232, 240]][i % 3]!;
    const blossom = context.createRadialGradient(x * width, y * height, 0, x * width, y * height, radius);
    blossom.addColorStop(0, `rgb(${r} ${g} ${b} / 0.85)`);
    blossom.addColorStop(1, `rgb(${r} ${g} ${b} / 0)`);
    context.fillStyle = blossom;
    context.fillRect(x * width - radius, y * height - radius, 2 * radius, 2 * radius);
  }
};

const ceiling: Paint = (context, width, height) => {
  context.fillStyle = '#fff8f8';
  context.fillRect(0, 0, width, height);
};

function petalGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.7, 0.25, 0.6, 0.9, 0.12, 1);
  shape.lineTo(0, 0.88);
  shape.lineTo(-0.12, 1);
  shape.bezierCurveTo(-0.6, 0.9, -0.7, 0.25, 0, 0);
  return new THREE.ShapeGeometry(shape, 4);
}

/** Petals at every depth, a few of them before the glass: nothing shows the depth of a room as well as what floats in it. */
function createPetals(): { mesh: THREE.InstancedMesh; drift(seconds: number, w: number, h: number, depth: number, stands: number): void } {
  const material = new THREE.MeshLambertMaterial({ color: 0xffc9d8, side: THREE.DoubleSide, emissive: 0x5a2f3d });
  const mesh = new THREE.InstancedMesh(petalGeometry(), material, PETALS);
  mesh.frustumCulled = false;
  const { randFloat } = THREE.MathUtils;
  const petals = Array.from({ length: PETALS }, (_, i) => ({
    x: randFloat(-0.5, 0.5), z: Math.random(), from: Math.random(), fall: randFloat(0.035, 0.065),
    turn: randFloat(0.4, 1.4), phase: i * 2.4, size: randFloat(0.75, 1.25),
  }));
  const matrix = new THREE.Matrix4(), place = new THREE.Vector3(), scale = new THREE.Vector3(), spin = new THREE.Quaternion(), angles = new THREE.Euler();
  return {
    mesh,
    drift(seconds, w, h, depth, stands) {
      petals.forEach(({ x, z, from, fall, turn, phase, size }, i) => {
        const down = (from + seconds * fall) % 1.1, swing = Math.sin(seconds * turn + phase);
        // Around whoever stands there, from a little before the glass to the back wall.
        place.set((x + swing * 0.05) * w, (1.05 - down) * h, h * PETALS_BEFORE - stands - z * (depth - stands + h * (PETALS_BEFORE - 0.04)));
        angles.set(seconds * turn + phase, swing * 0.9, seconds * 0.6 * turn);
        mesh.setMatrixAt(i, matrix.compose(place, spin.setFromEuler(angles), scale.setScalar(h * 0.013 * size)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** A square of size 1 with a hole, whose width, height and middle `cut` changes. */
function piercedSquare(): { geometry: THREE.BufferGeometry; cut(w: number, h: number, middle: number): void } {
  const corners = (half: number) => [[-half, -half], [half, -half], [half, half], [-half, half]].map(([x, y]) => new THREE.Vector2(x, y));
  const outline = new THREE.Shape(corners(0.5));
  outline.holes.push(new THREE.Path(corners(0.25)));
  const geometry = new THREE.ShapeGeometry(outline), at = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  // The corners of the hole, as the side of its middle that each is on.
  const hole = Array.from({ length: at.count }, (_, i) => ({ i, x: Math.sign(at.getX(i)), y: Math.sign(at.getY(i)) })).filter(({ i }) => Math.abs(at.getX(i)) < 0.4);
  return {
    geometry,
    cut(w, h, middle) {
      for (const { i, x, y } of hole) at.setXY(i, x * w / 2, middle + y * h / 2);
      for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) + 0.5, at.getY(i) + 0.5);
      at.needsUpdate = uv.needsUpdate = true;
    },
  };
}

export type Room = {
  group: THREE.Group;
  /** To be put into the glass, as `applyFrameToThreeCamera` does. */
  glass: THREE.Group;
  /** To be called for each frame, with the window of `w` by `h`, the height of the figure, where its rug is and how far it has come out from there, in the units of the room. */
  update(w: number, h: number, tall: number, frame: TiltedGlass, stands: { x: number; z: number }, out: Vec3, driftSec: number): void;
};

/** A warm room behind the glass, with a window on trees in blossom. The renderer needs `localClippingEnabled`. */
export function createRoom(): Room {
  const group = new THREE.Group(), walls = new THREE.Group(), glass = new THREE.Group(), behind = new THREE.Plane();
  const petals = createPetals();
  const sun = new THREE.DirectionalLight(0xfff4e8, Math.PI * 0.6), sky = new THREE.HemisphereLight(0xffffff, 0xffe6e2, Math.PI * 0.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0006;
  group.add(walls, glass, petals.mesh, sun, sun.target, sky);

  /** Nothing of it is seen before the glass. */
  const inside = <M extends THREE.Material>(material: M): M => {
    material.clippingPlanes = [behind];
    return material;
  };
  // Brighter than white paper, as a room in daylight is, without more light on whoever stands in it.
  const sunny = new THREE.Color(1.2, 1.14, 1.08);
  // Above the picture of a wall its upper edge goes on.
  const lit = (paint: Paint, shades: readonly Shade[], wrapT: THREE.Wrapping = THREE.ClampToEdgeWrapping) => {
    const map = painted(512, 512, paint), aoMap = painted(64, 64, shading(shades));
    aoMap.colorSpace = THREE.NoColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = wrapT;
    return inside(new THREE.MeshLambertMaterial({ map, aoMap, aoMapIntensity: 1.3, color: sunny }));
  };
  const laid = (paint: Paint) => inside(new THREE.MeshLambertMaterial({ map: painted(512, 512, paint), color: sunny, transparent: true, depthWrite: false }));
  const paint = {
    back: lit(wallpaper, [[0, 0, 0.25, 0, 0.3], [1, 0, 0.75, 0, 0.3], [0, 0, 0, 0.2, 0.25], [0, 1, 0, 0.85, 0.3]]),
    front: lit(wallpaper, [[0, 0, 0.25, 0, 0.3], [1, 0, 0.75, 0, 0.3], [0, 1, 0, 0.6, 0.35]]),
    // u runs from the glass to the back.
    side: lit(wallpaper, [[1, 0, 0.6, 0, 0.42], [0, 0, 0, 0.2, 0.25], [0, 1, 0, 0.86, 0.3]]),
    floor: lit(planks, [[0, 0, 0.2, 0, 0.4], [1, 0, 0.8, 0, 0.4], [0, 0, 0, 0.35, 0.45]], THREE.RepeatWrapping),
    ceiling: lit(ceiling, [[0, 1, 0, 0.3, 0.4]]),
    rug: laid(rug), contact: laid(contact),
    wood: new THREE.MeshLambertMaterial({ color: 0xfaf4f1 }),
    // Of what stands along the walls and would reach out of a leaning glass.
    trim: inside(new THREE.MeshLambertMaterial({ color: 0xf6e7e2 })),
    outside: new THREE.MeshBasicMaterial({ map: painted(1024, 1024, daylight) }),
  };

  // Everything is of size 1 and is scaled to the size of the window and of the figure.
  const square = new THREE.PlaneGeometry(), cube = new THREE.BoxGeometry(), mirrored = square.clone();
  // So that the glass is at the same end of the picture on both sides.
  const across = mirrored.getAttribute('uv');
  for (let i = 0; i < across.count; i++) across.setX(i, 1 - across.getX(i));
  const wall = (geometry: THREE.BufferGeometry, material: THREE.Material, turnX = 0, turnY = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.set(turnX, turnY, 0);
    walls.add(mesh);
    return mesh;
  };
  const floor = wall(square, paint.floor, -QUARTER), top = wall(square, paint.ceiling, QUARTER);
  const left = wall(mirrored, paint.side, 0, QUARTER), right = wall(square, paint.side, 0, -QUARTER);
  // Before the glass until it leans back: seen from above, once the phone lies on a table.
  const front = wall(square, paint.front, 0, Math.PI);
  const { geometry: pierced, cut } = piercedSquare(), back = wall(pierced, paint.back), outside = wall(square, paint.outside);
  const mat = wall(new THREE.CircleGeometry(0.5, 64), paint.rug, -QUARTER), touch = wall(square, paint.contact, -QUARTER);
  touch.renderOrder = 1;
  floor.receiveShadow = back.receiveShadow = mat.receiveShadow = true;

  type Beam = (w: number, h: number, d: number, x: number, y: number, z: number) => void;
  const beam = (material: THREE.Material = paint.wood): Beam => {
    const mesh = new THREE.Mesh(cube, material);
    mesh.castShadow = material === paint.wood;
    mesh.receiveShadow = true;
    walls.add(mesh);
    return (w, h, d, x, y, z) => {
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
    };
  };
  const [board, lintel, jambLeft, jambRight, mullion, bar] = Array.from({ length: 6 }, () => beam()) as [Beam, Beam, Beam, Beam, Beam, Beam];
  const posts = Array.from({ length: 4 }, () => beam(paint.trim)), skirting = Array.from({ length: 4 }, () => beam(paint.trim));

  // The glass is there, but nothing of it is seen, and no frame is around it.
  const pane = new THREE.Mesh(square, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  glass.add(pane);

  const put = (mesh: THREE.Mesh, w: number, h: number, x: number, y: number, z: number) => {
    mesh.scale.set(w, h, 1);
    mesh.position.set(x, y, z);
  };
  /** Papers a wall that is `across` times as wide as a picture and `up` times as high, with the middle of one at the share `at` of its width. */
  const paper = ({ map }: THREE.MeshLambertMaterial, across: number, up: number, at: number) => {
    map!.repeat.set(across, up);
    map!.offset.x = 0.5 - at * across;
  };

  /** The walls reach before the glass, which cuts them. */
  function furnish(h: number, tall: number, { roomWidth: w, roomHeight: high, roomFront: reach, roomDepth }: RoomSize): void {
    const roomFront = reach + FRONT_BEYOND * h, long = roomFront + roomDepth, z = (roomFront - roomDepth) / 2, side = w / 2;
    put(floor, w, long, 0, 0, z);
    put(top, w, long, 0, high, z);
    put(left, long, high, -side, high / 2, z);
    put(right, long, high, side, high / 2, z);
    put(front, w, high, 0, high / 2, roomFront);
    put(back, w, high, 0, high / 2, -roomDepth);
    const up = high / (PAPER.h * h);
    paper(paint.back, w / (PAPER.w * h), up, 0.5);
    paper(paint.front, w / (PAPER.w * h), up, 0.5);
    paper(paint.side, long / (PAPER.w * h), up, roomFront / long);
    // From the back to the front, as the picture of a floor goes.
    paper(paint.floor, w / (PLANKS * h), long / (2 * PLANKS * h), 0.5);
    paint.floor.map!.offset.y = -roomFront / (2 * PLANKS * h);

    mat.scale.setScalar(2 * RUG * tall);
    touch.scale.setScalar(2 * CONTACT * tall);
    const post = 0.03 * h, foot = 0.05 * h, thin = 0.014 * h, ends = [-roomDepth, roomFront];
    ends.flatMap(pz => [-side, side].map(px => [px, pz] as const)).forEach(([px, pz], i) => posts[i]!(post, high, post, px, high / 2, pz));
    ends.forEach((pz, i) => skirting[i]!(w, foot, thin, 0, foot / 2, pz));
    [-side, side].forEach((px, i) => skirting[i + 2]!(thin, foot, long, px, foot / 2, z));

    const ow = Math.min(0.6 * w, h * WINDOW.w), oh = h * WINDOW.h, oy = h * WINDOW.y, thick = h * 0.02, on = thick / 2 - roomDepth;
    cut(ow / w, oh / high, oy / high - 0.5);
    board(ow + 3 * thick, 1.6 * thick, 2.4 * thick, 0, oy - oh / 2 - thick, on);
    lintel(ow + 2 * thick, thick, thick, 0, oy + oh / 2 + thick / 2, on);
    jambLeft(thick, oh, thick, -(ow + thick) / 2, oy, on);
    jambRight(thick, oh, thick, (ow + thick) / 2, oy, on);
    mullion(thick * 0.6, oh, thick * 0.6, 0, oy, on);
    bar(ow, thick * 0.6, thick * 0.6, 0, oy + oh * 0.12, on);
    // Behind the window, so that it shifts against that as a view does, and near enough to fill it from above.
    put(outside, VIEW.h * h, VIEW.h * h, 0, VIEW.y * h, -roomDepth - VIEW.behind * h);
  }

  /** The light falls on whoever stands there. */
  function light(h: number): void {
    const view = sun.shadow.camera;
    sun.shadow.normalBias = h * 0.004;
    Object.assign(view, { left: -h, right: h, top: h * 0.8, bottom: -h * 0.8, near: h * 0.2, far: h * 3.2 });
    view.updateProjectionMatrix();
  }

  let fitted: readonly number[] = [];
  const normal = new THREE.Vector3(), point = new THREE.Vector3();
  return {
    group, glass,
    update(w, h, tall, frame, stands, out, driftSec) {
      const { glassMatrix: m, roomWidth, roomDepth, standingDepth } = frame, size = [w, h, tall];
      // No pose of the device changes anything of this.
      if (size.some((value, i) => value !== fitted[i])) {
        fitted = size;
        pane.scale.set(w, h, 1);
        furnish(h, tall, frame);
        light(h);
      }
      // The rug goes with whoever steps aside.
      mat.position.set(stands.x, 0.002 * h, stands.z);
      touch.position.set(stands.x, 0.004 * h, stands.z);
      paint.contact.opacity = Math.max(0, 1 - Math.hypot(out.x, out.y, out.z) / (CONTACT_FADES * h));
      sun.position.set(out.x - h * 0.35, out.y + h * 1.5, out.z - standingDepth + h * 0.72);
      sun.target.position.set(out.x, out.y + h * 0.3, out.z - standingDepth);
      // Nobody sees it from below through a glass that lies flat.
      top.visible = m[10]! > 0.03;
      behind.setFromNormalAndCoplanarPoint(normal.set(-m[8]!, -m[9]!, -m[10]!), point.set(m[12]!, m[13]!, m[14]!));
      petals.drift(driftSec, roomWidth, h, roomDepth, standingDepth);
    },
  };
}

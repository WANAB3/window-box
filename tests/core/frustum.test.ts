import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import {
  computeCssParallaxVars, computeLayerShift, computeLayerTransformCss, computeOffAxisPerspective, computeRoomSize, computeTiltedGlassMatrices, type RoomSize, type Vec3,
} from '../../src/core/index.js';
import { close, closeVec, project, RAD } from './util.js';

const EYES: Vec3[] = [{ x: 0, y: 0, z: 500 }, { x: 180, y: -90, z: 350 }, { x: -400, y: 220, z: 610 }];
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

test('the corners of the window are the corners of the picture, wherever the eye is', () => {
  const w = 344, h = 194, near = 20, far = 3000;
  for (const eye of EYES) {
    const matrix = computeOffAxisPerspective(new Float32Array(16), eye, w, h, near, far);
    const seen = (point: Vec3) => project(matrix, { x: point.x - eye.x, y: point.y - eye.y, z: point.z - eye.z });
    for (const [x, y] of CORNERS) {
      const ndc = seen({ x: x * w / 2, y: y * h / 2, z: 0 });
      close(ndc.x, x, 1e-5, 'x');
      close(ndc.y, y, 1e-5, 'y');
    }
    close(seen({ x: 0, y: 0, z: eye.z - near }).z, -1, 1e-4, 'near');
    close(seen({ x: 0, y: 0, z: eye.z - far }).z, 1, 1e-4, 'far');
    // The same as throughWindow() of the reference, which asks Three.js.
    const share = near / eye.z;
    const three = new Matrix4().makePerspective((-w / 2 - eye.x) * share, (w / 2 - eye.x) * share, (h / 2 - eye.y) * share, (-h / 2 - eye.y) * share, near, far);
    three.elements.forEach((value, i) => close(matrix[i]!, value, Math.abs(value) * 1e-5 + 1e-6, `element ${i}`));
  }
});

test('a point behind the glass goes to the side of the eye and shrinks', () => {
  const eye = { x: 100, y: 50, z: 400 };
  // Meets the glass at a fifth of the way back from the point: 100 / (400 + 100).
  assert.deepEqual(computeLayerShift(eye, 100), { shiftXMm: 100 * (1 - 0.8), shiftYMm: 50 * (1 - 0.8), scale: 0.8 });
  assert.equal(computeLayerTransformCss(eye, 100, 200, 100), 'translate(10%, -10%) scale(0.8)');
  assert.equal(computeLayerTransformCss(eye, 0, 200, 100), 'translate(0%, 0%) scale(1)');
  // Before the glass it is the other way round, and never at the eye or behind it.
  const before = computeLayerShift(eye, -100);
  assert.ok(before.scale > 1 && before.shiftXMm < 0);
  assert.ok(computeLayerShift(eye, -1000).scale <= 10 + 1e-9);
});

test('CSS and WebGL show the same window', () => {
  const w = 344, h = 194;
  for (const eye of EYES) for (const depth of [-50, 0, 80, 700]) for (const [x, y] of [[0, 0], [60, -40]] as const) {
    const ndc = project(computeOffAxisPerspective(new Float32Array(16), eye, w, h, 10, 5000), { x: x - eye.x, y: y - eye.y, z: -depth - eye.z });
    const { shiftXMm, shiftYMm, scale } = computeLayerShift(eye, depth);
    close(scale * x + shiftXMm, ndc.x * w / 2, 1e-3, 'x of the layer');
    close(scale * y + shiftYMm, ndc.y * h / 2, 1e-3, 'y of the layer');
    // What `perspective` and `perspective-origin` do with translateZ(-depth), in millimetres from the upper left corner.
    const vars = computeCssParallaxVars({ eye, tiltDeg: 0, screenWidthMm: w, screenHeightMm: h });
    const distance = Number(vars['--wb-perspective']) * h, share = distance / (distance + depth);
    const ox = parseFloat(vars['--wb-origin-x']!) / 100 * w, oy = parseFloat(vars['--wb-origin-y']!) / 100 * h;
    close(ox + (w / 2 + x - ox) * share, w / 2 + ndc.x * w / 2, 0.02, 'x in CSS perspective');
    close(oy + (h / 2 - y - oy) * share, h / 2 - ndc.y * h / 2, 0.02, 'y in CSS perspective');
  }
});

test('the CSS variables are plain numbers with the units they need', () => {
  assert.deepEqual(computeCssParallaxVars({ eye: { x: -0.00001, y: 25, z: 400 }, tiltDeg: 12.5, screenWidthMm: 200, screenHeightMm: 100 }), {
    '--wb-eye-x': '0', '--wb-eye-y': '25', '--wb-eye-z': '400', '--wb-screen-width': '200', '--wb-screen-height': '100',
    '--wb-tilt': '12.5deg', '--wb-origin-x': '50%', '--wb-origin-y': '25%', '--wb-perspective': '4',
  });
});

const base = { screenWidthMm: 344, screenHeightMm: 194, maxRoomLeanDeg: 28 };

test('the glass leans in a level room and its corners stay the corners of the picture', () => {
  for (const eyeMm of EYES) for (const tiltDeg of [-20, 0, 15, 28, 60]) for (const worldWindowHeight of [undefined, 1.8]) {
    const glass = computeTiltedGlassMatrices({ ...base, eyeMm, tiltDeg, worldWindowHeight });
    const h = worldWindowHeight ?? 194, w = h * 344 / 194, lean = Math.max(0, Math.min(tiltDeg, 28)) * RAD;
    close(glass.leanDeg, Math.max(0, Math.min(tiltDeg, 28)), 1e-9);
    // It goes up at once and to the back later; its upper edge is behind the lower one.
    const up = h * (0.51 + 0.55 * Math.sin(lean) ** 1.25), back = -0.32 * h * (1 - Math.cos(lean)) ** 1.5;
    for (const [side, what] of [[-1, 'lower edge'], [1, 'upper edge']] as const) {
      closeVec(project(glass.glassMatrix, { x: 0, y: side * h / 2, z: 0 }), [0, up + side * h / 2 * Math.cos(lean), back - side * h / 2 * Math.sin(lean)], h * 1e-5, what);
    }
    for (const [x, y] of CORNERS) {
      const seen = project(glass.projectionMatrix, project(glass.viewMatrix, project(glass.glassMatrix, { x: x * w / 2, y: y * h / 2, z: 0 })));
      close(seen.x, x, 1e-4, 'x');
      close(seen.y, y, 1e-4, 'y');
    }
    // The view is the inverse of where the camera stands: at the eye, leaning with the glass.
    const unit = h / 194, camera = new Matrix4().fromArray(glass.glassMatrix).multiply(new Matrix4().makeTranslation(eyeMm.x * unit, eyeMm.y * unit, eyeMm.z * unit));
    camera.clone().invert().elements.forEach((value, i) => close(glass.viewMatrix[i]!, value, h * 2e-5 + 1e-6, `view ${i}`));
  }
});

test('who stands in the room is seen about the middle of the glass, from upright to flat on a table', () => {
  const h = 194, middle = 0.85 * h / 2;
  const height = (tiltDeg: number) => {
    const { projectionMatrix, viewMatrix, standingDepth } = computeTiltedGlassMatrices({ ...base, maxRoomLeanDeg: 90, tiltDeg, eyeMm: { x: 0, y: 0, z: 1e6 }, near: 9e5, far: 1.1e6 });
    // From far away, straight before the glass.
    const point = new Vector3(0, middle, -standingDepth).applyMatrix4(new Matrix4().fromArray(viewMatrix));
    return project(projectionMatrix, point).y;
  };
  for (let tilt = 0; tilt <= 90; tilt += 5) assert.ok(Math.abs(height(tilt)) < 0.4, `${tilt}°: ${height(tilt)}`);
});

const SHAPES = [[65, 141], [141, 65], [150, 200], [344, 194]] as const;
const roomOf = ({ roomWidth, roomHeight, roomFront, roomDepth, standingDepth }: RoomSize): RoomSize => ({ roomWidth, roomHeight, roomFront, roomDepth, standingDepth });

test('no pose of the device and no place of the eye changes the size of the room, nor where somebody stands in it', () => {
  for (const [screenWidthMm, screenHeightMm] of SHAPES) for (const worldWindowHeight of [undefined, 1.8]) {
    const h = worldWindowHeight ?? screenHeightMm, room = computeRoomSize(screenWidthMm * (h / screenHeightMm), h);
    for (const tiltDeg of [-90, -45, 0, 30, 45, 60, 75, 90]) for (const rollDeg of [-45, -30, 0, 12, 30]) for (const eyeMm of EYES) for (const maxRoomLeanDeg of [28, 90]) {
      assert.deepEqual(roomOf(computeTiltedGlassMatrices({ eyeMm, screenWidthMm, screenHeightMm, tiltDeg, rollDeg, maxRoomLeanDeg, worldWindowHeight })), room, `${tiltDeg}°, rolled by ${rollDeg}°`);
    }
  }
  // It grows with the window, and only with that.
  const small = computeRoomSize(65, 141), large = computeRoomSize(130, 282);
  for (const size of Object.keys(small) as (keyof RoomSize)[]) close(large[size], 2 * small[size], 1e-9, size);
});

test('a phone goes from before the room to above the head of whoever stands there, close before them all the way', () => {
  const h = 141, at = (tiltDeg: number, rollDeg = 0) => computeTiltedGlassMatrices({ eyeMm: EYES[0]!, screenWidthMm: 65, screenHeightMm: h, tiltDeg, rollDeg, maxRoomLeanDeg: 90 });
  const middle = (glass: ReturnType<typeof at>) => project(glass.glassMatrix, { x: 0, y: 0, z: 0 }), { roomHeight, roomFront, roomDepth, standingDepth } = at(0);
  closeVec({ x: roomHeight / h, y: roomFront / h, z: roomDepth / h }, [1.305, 0.373, 1.06], 1e-3, 'the size of the room');
  close(standingDepth, 0.26 * h, 1e-9);
  closeVec(middle(at(0)), [0, 0.51 * h, 0], 1e-3);
  closeVec(middle(at(90)), [0, 1.06 * h, -0.32 * h], 1e-3);
  for (let tilt = 0; tilt <= 90; tilt += 5) for (const roll of [-30, 10, 30]) {
    const { x, y, z } = middle(at(tilt));
    const rolled = middle(at(tilt, roll));
    closeVec(rolled, [x, rolled.y, z], 1e-3, `at ${tilt}°, rolled by ${roll}°`);
    // Only by as much as its lower corner needs to stay above the floor.
    assert.ok(rolled.y > y - 1e-3 && rolled.y < y + 0.05 * h, `at ${tilt}°, rolled by ${roll}°: ${(rolled.y - y) / h}`);
  }
});

test('nothing jumps at any lean or roll', () => {
  const h = 194, at = (tiltDeg: number, rollDeg = 0) => computeTiltedGlassMatrices({ ...base, eyeMm: EYES[1]!, tiltDeg, rollDeg, maxRoomLeanDeg: 90 });
  const near = (glass: ReturnType<typeof at>, last: ReturnType<typeof at>, what: string) => {
    for (const matrix of ['projectionMatrix', 'viewMatrix', 'glassMatrix'] as const) glass[matrix].forEach((value, i) => {
      close(value, last[matrix][i]!, 0.012 * h * 3, `${matrix} ${i} ${what}`);
    });
  };
  for (let tilt = -90; tilt < 90; tilt += 0.5) near(at(tilt + 0.5), at(tilt), `at ${tilt}°`);
  for (const tilt of [0, 45, 90]) for (let roll = -60; roll < 60; roll += 0.5) near(at(tilt, roll + 0.5), at(tilt, roll), `at ${tilt}°, rolled by ${roll}°`);
});

/** Every way to hold a phone or a tablet, upright and across. */
function eachPose(check: (glass: ReturnType<typeof computeTiltedGlassMatrices>, w: number, h: number, what: string) => void): void {
  for (const [screenWidthMm, screenHeightMm] of SHAPES) for (const rollDeg of [-90, -30, -20, 0, 5, 30]) {
    for (let tiltDeg = -90; tiltDeg <= 90; tiltDeg++) {
      check(computeTiltedGlassMatrices({ eyeMm: EYES[1]!, screenWidthMm, screenHeightMm, tiltDeg, rollDeg, maxRoomLeanDeg: 90 }), screenWidthMm, screenHeightMm, `${screenWidthMm} × ${screenHeightMm} at ${tiltDeg}°, rolled by ${rollDeg}°`);
    }
  }
}

test('whoever stands in the room is behind the glass at every angle', () => {
  eachPose(({ glassMatrix, standingDepth }, w, h, what) => {
    const toGlass = new Matrix4().fromArray(glassMatrix).invert(), tall = 0.85 * h, girth = 0.18 * tall;
    for (let y = 0; y <= 1; y += 0.1) for (let turn = 0; turn < 8; turn++) for (const share of [0, 1]) {
      const angle = turn * Math.PI / 4;
      const { z } = new Vector3(share * girth * Math.sin(angle), y * tall, -standingDepth + share * girth * Math.cos(angle)).applyMatrix4(toGlass);
      assert.ok(z <= -0.02 * h, `${what}: ${z / h} at the height ${y}`);
    }
  });
});

test('the walls enclose the glass in every pose, and the picture lies in it', () => {
  eachPose((glass, w, h, what) => {
    const matrix = new Matrix4().fromArray(glass.glassMatrix), both = new Matrix4().fromArray(glass.viewMatrix).multiply(matrix);
    const unshifted = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -EYES[1]!.x, -EYES[1]!.y, -EYES[1]!.z, 1];
    both.elements.forEach((value, i) => close(value, unshifted[i]!, i < 12 ? 1e-6 : 1e-3 * h, `${what}: view ${i}`));
    const places = CORNERS.map(([x, y]) => new Vector3(x * w / 2, y * h / 2, 0).applyMatrix4(matrix));
    for (const { x, y, z } of places) {
      assert.ok(Math.abs(x) < glass.roomWidth / 2 && y > 0 && y < glass.roomHeight && z > -glass.roomDepth && z < glass.roomFront, `${what}: a corner at ${x / w}, ${y / h}, ${z / h}`);
    }
  });
});

test('a rolled glass is seen upright as far as the room has space for it', () => {
  for (let tilt = 0; tilt <= 90; tilt += 5) for (const rollDeg of [-25, -10, 0, 15, 25]) {
    const { glassMatrix } = computeTiltedGlassMatrices({ ...base, eyeMm: EYES[0]!, tiltDeg: tilt, rollDeg, maxRoomLeanDeg: 90 }), t = tilt * RAD, r = rollDeg * RAD;
    // How the device feels gravity when it is held like that.
    const up = new Vector3(Math.sin(r) * Math.cos(t), Math.cos(r) * Math.cos(t), Math.sin(t)).applyMatrix4(new Matrix4().fromArray(glassMatrix).setPosition(0, 0, 0));
    closeVec(up, [0, 1, 0], 1e-6, `up at ${tilt}°, rolled by ${rollDeg}°`);
  }
  // Beyond that it follows less and less, and never by more than 30°.
  let last = 25;
  for (let roll = 26; roll <= 90; roll++) {
    const { glassMatrix } = computeTiltedGlassMatrices({ ...base, eyeMm: EYES[0]!, tiltDeg: 0, rollDeg: roll }), shown = Math.atan2(-glassMatrix[4]!, glassMatrix[0]!) / RAD;
    assert.ok(shown > last - 1e-5 && shown < 30 + 1e-5, `${shown}° for ${roll}°`);
    last = shown;
  }
});

test('a phone over somebody who lies shows the room as an upright one does', () => {
  const at = (tiltDeg: number) => computeTiltedGlassMatrices({ ...base, eyeMm: EYES[1]!, tiltDeg, maxRoomLeanDeg: 90 });
  for (const tilt of [-1, -20, -60, -90]) assert.deepEqual(at(tilt), at(0));
});

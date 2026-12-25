import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { EYE_GAP, frameFigure, GIRTH, MOST_ZOOM, moveWindow, type Aids, type Body } from '../../demo/stage.js';
import { describePosture } from '../../demo/tracking.js';
import { computeRoomSize, computeTiltedGlassMatrices, type Vec3 } from '../../src/core/index.js';
import { close, closeVec, project } from '../core/util.js';

const W = 65, H = 141, TALL = 0.85 * H;
/** What the diorama makes of a pose, in millimetres. */
function stand(eyeMm: Vec3, tiltDeg: number, rollDeg = 0, shift?: Vec3) {
  const still = computeTiltedGlassMatrices({ eyeMm, screenWidthMm: W, screenHeightMm: H, tiltDeg, rollDeg, maxRoomLeanDeg: 90 });
  return shift ? moveWindow(still, W, H, TALL, shift) : still;
}
const NO_AIDS: Aids = { faceLock: 0, zoom: 1 };
/** As the avatar is. */
const bodyOf = (h: number, tall = 0.85, chin = 0.72): Body => ({ tall: tall * h, chin: chin * h, head: { x: 0, y: (tall + chin) / 2 * h, z: 0.02 * h } });
/** What the eye sees of the figure. */
function look(eyeMm: Vec3, tiltDeg: number, rollDeg: number, aids: Aids, [w, h, body]: readonly [number, number, Body] = [W, H, bodyOf(H)]) {
  const still = computeTiltedGlassMatrices({ eyeMm, screenWidthMm: w, screenHeightMm: h, tiltDeg, rollDeg, maxRoomLeanDeg: 90 });
  const framing = frameFigure(still, w, h, body, aids), { frame, feet, lean } = framing, sin = Math.sin(lean), cos = Math.cos(lean);
  const head = { x: feet.x + body.head.x, y: feet.y + body.head.y * cos + body.head.z * sin, z: feet.z + body.head.z * cos - body.head.y * sin };
  const camera = project(frame.viewMatrix, head), glass = new Vector3(head.x, head.y, head.z).applyMatrix4(new Matrix4().fromArray(frame.glassMatrix).invert());
  return { still, framing, seen: project(frame.projectionMatrix, camera), away: -camera.z, behind: -glass.z / h, size: (body.tall - body.chin) * eyeMm.z / -camera.z / h };
}
const EYES: Vec3[] = [{ x: 0, y: 0, z: 380 }, { x: 65, y: -320, z: 280 }, { x: -150, y: 40, z: 300 }, { x: 0, y: 200, z: 300 }, { x: 200, y: -200, z: 200 }];
const SHIFTS: (Vec3 | undefined)[] = [undefined, { x: 60, y: -50, z: -90 }, { x: -400, y: 400, z: 400 }, { x: 0, y: -400, z: -400 }];

test('in every pose, and wherever AR moves the window, the room keeps its size and encloses the glass, and the figure is behind it', () => {
  const room = computeRoomSize(W, H);
  for (const eye of EYES) for (const shift of SHIFTS) for (const roll of [-45, -30, -15, 0, 30]) for (let tilt = -90; tilt <= 90; tilt += 2) {
    const frame = stand(eye, tilt, roll, shift), what = `eye ${eye.x},${eye.y},${eye.z} at ${tilt}°, rolled by ${roll}°, moved by ${JSON.stringify(shift)}`;
    for (const size of ['roomWidth', 'roomHeight', 'roomFront', 'roomDepth', 'standingDepth'] as const) assert.equal(frame[size], room[size], `${what}: ${size}`);
    const glass = new Matrix4().fromArray(frame.glassMatrix), toGlass = glass.clone().invert(), girth = GIRTH * TALL;
    for (const y of [0, 0.5, 1]) for (let turn = 0; turn < 8; turn++) {
      const at = new Vector3(girth * Math.sin(turn * Math.PI / 4), y * TALL, girth * Math.cos(turn * Math.PI / 4) - room.standingDepth), { z } = at.clone().applyMatrix4(toGlass);
      assert.ok(z <= -0.0199 * H, `${what}: ${z / H} at the height ${y}`);
      assert.ok(Math.abs(at.x) < room.roomWidth / 2 && at.z > -room.roomDepth, `${what}: within the walls`);
    }
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const at = new Vector3(x * W / 2, y * H / 2, 0).applyMatrix4(glass), off = 1e-5 * H;
      assert.ok(Math.abs(at.x) < room.roomWidth / 2 + off && at.y > -off && at.y < room.roomHeight + off && at.z > -room.roomDepth - off && at.z < room.roomFront + off, `${what}: around the glass`);
    }
  }
});

test('with the face lock the figure is seen in the middle of the picture, however the phone is held', () => {
  const upright: Vec3 = { x: 0, y: 0, z: 380 };
  // The feet are in the picture too, unless the viewer looks in slantwise from below.
  const poses: [Vec3, number, number, boolean][] = [
    [upright, 0, 0, true], [{ x: 0, y: 30, z: 320 }, -70, 0, true], [{ x: 0, y: -140, z: 350 }, 90, 0, true], [{ x: 0, y: -20, z: 340 }, 90, 0, true],
    [{ x: 60, y: -260, z: 300 }, 75, 0, false], [{ x: -60, y: -250, z: 300 }, 60, -10, false], [{ x: 0, y: -60, z: 360 }, 45, 0, true],
  ];
  for (const [eye, tilt, roll, whole] of poses) {
    const { frame, feet: { x, z } } = look(eye, tilt, roll, { faceLock: 1, zoom: 1 }).framing, what = `eye ${eye.x},${eye.y},${eye.z} at ${tilt}°, rolled by ${roll}°`;
    const seen = (height: number) => project(frame.projectionMatrix, project(frame.viewMatrix, { x, y: height * TALL, z }));
    const feet = seen(0), chest = seen(0.72), head = seen(1);
    assert.ok(Math.abs(chest.x) < 0.5 && Math.abs(chest.y) < 0.56, `${what}: the chest at ${chest.x}, ${chest.y}`);
    assert.ok(Math.abs(head.x) < 0.5 && Math.abs(head.y) < 0.8, `${what}: the head at ${head.x}, ${head.y}`);
    if (whole) assert.ok(Math.abs(feet.y) < 0.95, `${what}: the feet at ${feet.y}`);
  }
});

test('AR moves the window by as much as the phone, up to the walls and the figure', () => {
  const eye = { x: 0, y: -140, z: 350 }, middle = ({ glassMatrix: m }: ReturnType<typeof stand>) => ({ x: m[12]!, y: m[13]!, z: m[14]! });
  const before = middle(stand(eye, 90)), after = stand(eye, 90, 0, { x: 20, y: -15, z: -10 });
  closeVec(middle(after), [before.x + 20, before.y - 15, before.z - 10], 1e-3);
  const both = new Matrix4().fromArray(after.viewMatrix).multiply(new Matrix4().fromArray(after.glassMatrix));
  closeVec(new Vector3().setFromMatrixPosition(both), [-eye.x, -eye.y, -eye.z], 1e-3, 'the eye is where it was before the glass');
  const { roomWidth, roomHeight, roomFront } = after;
  closeVec(middle(stand(eye, 90, 0, { x: 400, y: 400, z: 400 })), [(roomWidth - W) / 2, roomHeight, roomFront - H / 2], 1e-3, 'at the walls');
  // Lowered onto the figure it stops there.
  close(middle(stand(eye, 90, 0, { x: 0, y: -400, z: 0 })).y, TALL + 0.02 * H, 1e-3);
});

test('without any aid the figure and the window are where the room has them, right behind the glass', () => {
  for (const [tilt, eye] of [[0, EYES[0]!], [35, { x: 0, y: -60, z: 370 }], [75, { x: 0, y: -120, z: 350 }], [90, { x: 0, y: -140, z: 350 }]] as const) {
    const { still, framing: { frame, feet, out, lean }, behind } = look(eye, tilt, 0, NO_AIDS);
    for (const matrix of ['glassMatrix', 'viewMatrix'] as const) frame[matrix].forEach((value, i) => close(value, still[matrix][i]!, 1e-4, `${matrix} ${i}`));
    closeVec(feet, [0, 0, -0.26 * H], 1e-9, 'the feet');
    closeVec(out, [0, 0, 0], 1e-9);
    assert.equal(Math.abs(lean), 0);
    assert.ok(behind > 0.1 && behind < 0.3, `at ${tilt}°: ${behind} heights behind`);
    // The face lock does not send it to the back either.
    const kept = look(eye, tilt, 0, { faceLock: 1, zoom: 1 });
    close(kept.behind, behind, 0.02, `at ${tilt}° with the face lock`);
    assert.ok(kept.framing.stands.x === 0 && Math.abs(kept.framing.stands.z + 0.26 * H) < 0.02 * H, `at ${tilt}°: it stands at ${kept.framing.stands.z / H}`);
  }
  // From the side it passes behind the frame of the window.
  assert.ok(look({ x: 380, y: 0, z: 380 }, 0, 0, NO_AIDS).seen.x > 0.9);
});

test('a face that comes near changes nothing but the way through the window', () => {
  for (const faceLock of [0, 1]) for (const tilt of [0, 35, 75]) {
    const far = look({ x: 0, y: 0, z: 400 }, tilt, 0, { faceLock, zoom: 1 });
    for (let z = 390; z >= 140; z -= 10) {
      const near = look({ x: 0, y: 0, z }, tilt, 0, { faceLock, zoom: 1 });
      close(near.behind, far.behind, 0.035, `${z} mm at ${tilt}°, lock ${faceLock}`);
      assert.ok(near.size <= far.size, `${z} mm at ${tilt}°, lock ${faceLock}: it is not enlarged`);
    }
  }
});

test('the zoom is by as much as it says, until the head fills the picture', () => {
  for (const faceLock of [0, 1]) for (const eye of [{ x: 0, y: 0, z: 380 }, { x: 40, y: -60, z: 300 }]) {
    const { size } = look(eye, 20, 0, { faceLock, zoom: 1 });
    for (const zoom of [1.1, 1.5, 2, 3]) close(look(eye, 20, 0, { faceLock, zoom }).size / size, zoom, 1e-3, `${zoom} with lock ${faceLock}`);
  }
  close(look(EYES[0]!, 0, 0, { faceLock: 1, zoom: MOST_ZOOM }).size, 0.44, 0.03);
  const { seen } = look(EYES[0]!, 0, 0, { faceLock: 1, zoom: MOST_ZOOM });
  close(seen.x, 0, 1e-3);
  close(seen.y, 0.12, 0.08);
  // Without the lock it comes straight to the eye.
  const aside = { x: 150, y: 40, z: 380 }, before = look(aside, 10, 0, NO_AIDS).seen, after = look(aside, 10, 0, { faceLock: 0, zoom: 3 }).seen;
  close(after.x, before.x, 1e-3);
  close(after.y, before.y, 1e-3);
});

const SIZES = ['roomWidth', 'roomHeight', 'roomFront', 'roomDepth', 'standingDepth'] as const;

test('with the face lock the face is in the picture in every pose, from every side and at every zoom, in a box that keeps its size', () => {
  // The phone upright and across, a tablet, a monitor, and a phone with a short figure, all in millimetres.
  for (const [w, h, tall, chin] of [[65, 141, 0.85, 0.72], [141, 65, 0.85, 0.72], [150, 200, 0.85, 0.72], [344, 194, 0.85, 0.72], [65, 141, 0.59, 0.27]] as const) {
    const room = computeRoomSize(w, h), body = bodyOf(h, tall, chin), girth = GIRTH * body.tall, radius = (body.tall - body.chin) / 2;
    for (const tiltDeg of [-90, -45, 0, 15, 25, 50, 75, 90]) for (const rollDeg of [-30, 0, 30]) for (const x of [-240, -100, 0, 100, 240]) for (const y of [-340, -160, 0, 140, 240]) for (const z of [120, 180, 320, 500]) for (const zoom of [1, 2, MOST_ZOOM]) {
      const what = `${w} × ${h}, eye ${x},${y},${z} at ${tiltDeg}°, rolled by ${rollDeg}°, zoom ${zoom}`;
      const { framing: { frame, stands, out }, seen, away } = look({ x, y, z }, tiltDeg, rollDeg, { faceLock: 1, zoom }, [w, h, body]);
      for (const size of SIZES) assert.equal(frame[size], room[size], `${what}: ${size}`);
      assert.ok(Math.abs(seen.x) <= 0.67 && seen.y >= -0.46 && seen.y <= 0.65, `${what}: the head at ${seen.x}, ${seen.y}`);
      const near = frame.projectionMatrix[14]! / (frame.projectionMatrix[10]! - 1);
      assert.ok(away - radius >= near + EYE_GAP * h - 1e-3, `${what}: ${away / h} from the eye`);
      assert.ok(Math.abs(stands.x) <= room.roomWidth / 2 - girth + 1e-6 && stands.z >= girth - room.roomDepth - 1e-6 && stands.z <= room.roomFront - girth + 1e-6, `${what}: within the walls`);
      if (zoom === 1) assert.deepEqual(out, { x: 0, y: 0, z: 0 }, what);
      const glass = new Matrix4().fromArray(frame.glassMatrix), off = 1e-5 * h;
      for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const at = new Vector3(cx * w / 2, cy * h / 2, 0).applyMatrix4(glass);
        assert.ok(Math.abs(at.x) < room.roomWidth / 2 + off && at.y > -off && at.y < room.roomHeight + off && at.z > -room.roomDepth - off && at.z < room.roomFront + off, `${what}: around the glass`);
      }
    }
  }
});

test('seen from straight above the figure leans back a little on its feet, and shows its face', () => {
  const { framing: { lean, feet } } = look({ x: 0, y: 0, z: 380 }, 90, 0, { faceLock: 1, zoom: 1 });
  assert.ok(lean > 0.15 && lean < 0.3 && feet.y === 0, `${lean}`);
  assert.equal(look({ x: 0, y: 0, z: 380 }, 90, 0, NO_AIDS).framing.lean, 0);
  assert.equal(look({ x: 0, y: 0, z: 380 }, 0, 0, { faceLock: 1, zoom: 1 }).framing.lean, 0);
});

test('nothing jumps while the eye, the phone and the aids go anywhere', () => {
  type Pose = [x: number, y: number, z: number, tilt: number, roll: number, faceLock: number, zoom: number];
  const at = ([x, y, z, tilt, roll, faceLock, zoom]: Pose) => {
    const { framing: { frame: { glassMatrix: m }, feet } } = look({ x, y, z }, tilt, roll, { faceLock, zoom });
    return [m[12]!, m[13]!, m[14]!, feet.x, feet.y, feet.z];
  };
  const ways: [Pose, Pose][] = [
    [[-240, 0, 280, 0, 0, 1, 1], [240, 0, 280, 0, 0, 1, 1]], [[0, -340, 180, 0, 0, 1, 1], [0, 240, 180, 0, 0, 1, 1]], [[0, 150, 500, 15, 0, 1, 1], [0, 150, 120, 15, 0, 1, 1]],
    [[65, -300, 280, 0, 10, 1, 1], [65, -300, 280, 90, 10, 1, 1]], [[-240, -340, 120, 0, 30, 1, 1], [240, 240, 120, 90, -30, 1, 4.5]], [[60, 100, 380, 40, 0, 1, 1], [60, 100, 380, 40, 0, 1, 4.5]],
    [[240, 0, 300, 0, 0, 0, 1], [240, 0, 300, 0, 0, 1, 1]], [[100, -200, 300, 80, 10, 0, 3], [100, -200, 300, 80, 10, 1, 3]], [[0, 0, 380, 90, 0, 1, 4.5], [0, 0, 380, 90, 0, 1, 1]],
  ];
  const STEPS = 2000;
  for (const [from, to] of ways) {
    let last = at(from);
    for (let i = 1; i <= STEPS; i++) {
      const now = at(from.map((value, k) => value + (to[k]! - value) * i / STEPS) as Pose);
      now.forEach((value, k) => close(value, last[k]!, 0.012 * H, `${k} from ${from} to ${to}, step ${i}`));
      last = now;
    }
  }
});

test('a phone that is held screen up is told from one that is held upright', () => {
  assert.deepEqual([describePosture('handheld', 75), describePosture('handheld', 40), describePosture('table', 90), describePosture('unknown', 90)],
    ['手持ち・上向き覗き込み（手ブレ補正）', '手持ち（手ブレ補正）', 'テーブル置き（上から覗き込み）', '']);
});

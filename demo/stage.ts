import type { TiltedGlass, Vec3 } from '../src/index.js';

/** How thick whoever stands there is, with hair and clothes, in shares of their height. */
export const GIRTH = 0.18;
/** What the glass keeps from them, in heights of the window. */
const CLEARANCE = 0.02;
/** What the eye keeps from whoever comes to the glass, beyond the near plane, in heights of the window. */
export const EYE_GAP = 0.16;
/** So many times as large as without it the head is seen at most. */
export const MOST_ZOOM = 4.5;
/**
 * Where on the glass the head is seen, in halves of its width and height from its middle: up to `free` as the eye sees it,
 * and from there it nears `most`. The walls may keep the window from that, but the head never comes to `edge`, which is
 * clear of the bezel, of the badges above and of the buttons below.
 */
const FACE_X = { free: 0.25, most: 0.55, edge: 0.66 } as const, FACE_UP = { free: 0.46, most: 0.6, edge: 0.64 } as const, FACE_DOWN = { free: 0.05, most: 0.3, edge: 0.45 } as const;
/**
 * The head at its nearest. It is at most `fill` of the window high, and the eye is no less than `gap` heights of the window
 * from it. Its middle is seen at `up`. What comes out moves against the eye, and more than the screen is wide: that is
 * followed for a small movement and never goes beyond `aside` and `along`. Of a head that is seen slantwise, which is
 * stretched, no more than `x` and `y` is to each side of its middle, and its chin and its crown are no more than `ends` to
 * the left or right of that. All but `fill` and `gap` are in halves of the window.
 */
const CLOSE_UP = { fill: 0.44, gap: 0.2, up: 0.12, aside: 0.16, along: 0.2, x: 1, y: 0.6, ends: 0.66 } as const;
/**
 * So steeply somebody can look up by the neck alone. For more the whole body leans back, by up to `gentle` of what the
 * glass does while it stands on the floor and up to `most` once it is near.
 */
const NECK_UP = 55 * Math.PI / 180, LEANS = { gentle: 0.16, most: 0.5 } as const;
const HALVINGS = 24, EXACT = 1e-6;

/** In the units of the room. `chin` is a height, and `head` where the middle of the head is now, before the feet. */
export type Body = { tall: number; chin: number; head: Vec3 };
/** What helps the viewer: from 0 to 1 how much the face is kept in the picture, and from 1 how many times as large it is. */
export type Aids = { faceLock: number; zoom: number };
/**
 * The window, the place on the floor of whoever looks out of it, how far they have come `out` from over there, where their
 * feet are then, and by how much they lean back, in radians.
 */
export type Framing = { frame: TiltedGlass; stands: { x: number; z: number }; out: Vec3; feet: Vec3; lean: number };

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** Follows `value` up to `free` and then nears `most`, without a kink. */
const soften = (value: number, { free, most }: { free: number; most: number }) =>
  value <= free ? value : most - (most - free) * Math.exp((free - value) / (most - free));

/** Follows `value` for a little and then nears `most`, but still moves a little far out. */
const yielding = (value: number, most: number) => value / (1 + Math.abs(value) / most);

/** Turns a vector of the screen frame into the world. */
export function turnToWorld({ glassMatrix: m }: TiltedGlass, { x, y, z }: Vec3): Vec3 {
  return { x: m[0]! * x + m[4]! * y + m[8]! * z, y: m[1]! * x + m[5]! * y + m[9]! * z, z: m[2]! * x + m[6]! * y + m[10]! * z };
}

function turnToGlass({ glassMatrix: m }: TiltedGlass, { x, y, z }: Vec3): Vec3 {
  return { x: m[0]! * x + m[1]! * y + m[2]! * z, y: m[4]! * x + m[5]! * y + m[6]! * z, z: m[8]! * x + m[9]! * y + m[10]! * z };
}

/** A point of the world as seen from the middle of the glass. */
const beforeGlass = (frame: TiltedGlass, { x, y, z }: Vec3): Vec3 =>
  turnToGlass(frame, { x: x - frame.glassMatrix[12]!, y: y - frame.glassMatrix[13]!, z: z - frame.glassMatrix[14]! });

/** The same place, but no further than the walls let the middle of the glass go. */
function withinWalls({ glassMatrix: m, roomWidth, roomHeight, roomFront, roomDepth }: TiltedGlass, w: number, h: number, { x, y, z }: Vec3): Vec3 {
  // The glass is not wider than that to each side of its middle, along an axis of the world.
  const half = (axis: number) => (Math.abs(m[axis]!) * w + Math.abs(m[4 + axis]!) * h) / 2;
  return {
    x: clamp(x, half(0) - roomWidth / 2, roomWidth / 2 - half(0)), y: clamp(y, half(1), roomHeight - half(1)), z: clamp(z, half(2) - roomDepth, roomFront - half(2)),
  };
}

/** The frame with the middle of its glass there. The eye goes with the glass. */
function withGlassAt(frame: TiltedGlass, { x, y, z }: Vec3): TiltedGlass {
  const { glassMatrix: m } = frame, glassMatrix = m.slice(), viewMatrix = frame.viewMatrix.slice(), by = [x - m[12]!, y - m[13]!, z - m[14]!] as const;
  glassMatrix.set([x, y, z], 12);
  for (const i of [0, 1, 2]) viewMatrix[12 + i]! -= viewMatrix[i]! * by[0] + viewMatrix[4 + i]! * by[1] + viewMatrix[8 + i]! * by[2];
  return { ...frame, glassMatrix, viewMatrix };
}

/**
 * The window of `w` by `h` after it was moved by `shift` in the world, by AR for instance. The room and whoever stands in
 * it, at `standsZ`, stay as they are, so the window stops at the walls and before the figure, which is `tall`.
 */
export function moveWindow(frame: TiltedGlass, w: number, h: number, tall: number, shift: Vec3, standsZ = -frame.standingDepth): TiltedGlass {
  const { glassMatrix: m } = frame, sin = m[9]!, cos = m[10]!;
  const to = withinWalls(frame, w, h, { x: m[12]! + shift.x, y: m[13]! + shift.y, z: m[14]! + shift.z });
  // How far the figure reaches out of a glass whose middle is there. Where it was before, nothing does.
  const out = (y: number, z: number) => (tall - y) * sin + (GIRTH * tall + standsZ - z) * cos + CLEARANCE * h;
  const reaches = out(to.y, to.z);
  if (reaches > 0) {
    const share = reaches / (reaches - Math.min(0, out(m[13]!, m[14]!)));
    to.y += (m[13]! - to.y) * share;
    to.z += (m[14]! - to.z) * share;
  }
  return withGlassAt(frame, to);
}

/** The eye, in the screen frame. */
const eyeOf = ({ projectionMatrix: p }: TiltedGlass, w: number, h: number): Vec3 => ({ x: -p[8]! * w / 2, y: -p[9]! * h / 2, z: p[0]! * w / 2 });

/**
 * Shows the figure in its room, whose size and whose own never change. Without any aid it stands still and is seen as
 * through a real window. With the face lock the window slides through the room so that the head stays in the picture. The
 * zoom brings the window to the figure, and from there the figure out to the eye, while its rug stays behind. Neither
 * depends on how near the eye is.
 */
export function frameFigure(frame: TiltedGlass, w: number, h: number, body: Body, { faceLock, zoom }: Aids): Framing {
  const { glassMatrix: m } = frame, eye = eyeOf(frame, w, h), over = turnToWorld(frame, eye), wanted = Math.log(zoom) / Math.log(MOST_ZOOM);
  // From the head to the eye, as both are without any aid.
  const up = m[13]! + over.y - body.head.y, before = m[14]! + over.z + frame.standingDepth - body.head.z;
  const lean = faceLock * clamp(Math.atan2(up, before) - NECK_UP, 0, mix(LEANS.gentle, LEANS.most, wanted) * frame.leanDeg * Math.PI / 180);
  const sin = Math.sin(lean), cos = Math.cos(lean), head = { x: body.head.x, y: body.head.y * cos + body.head.z * sin, z: body.head.z * cos - body.head.y * sin };

  const kept = keepFace(frame, w, h, body.tall, head), at = (axis: 12 | 13 | 14, to: number) => mix(m[axis]!, to, faceLock);
  const stands = { x: kept.stands.x * faceLock, z: mix(-frame.standingDepth, kept.stands.z, faceLock) };
  const framed = withGlassAt(frame, { x: at(12, kept.glass.x), y: at(13, kept.glass.y), z: at(14, kept.glass.z) });
  const headAt = { x: stands.x + head.x, y: head.y, z: stands.z + head.z };
  if (zoom <= 1) return { frame: framed, stands, out: { x: 0, y: 0, z: 0 }, feet: { x: stands.x, y: 0, z: stands.z }, lean };

  const from = beforeGlass(framed, headAt), to = closeUp(framed, w, h, (body.tall - body.chin) / 2, eye, from, zoom, faceLock);
  const moved = moveWindow(framed, w, h, body.tall, turnToWorld(framed, { x: from.x - to.x, y: from.y - to.y, z: from.z - to.z }), stands.z), now = beforeGlass(moved, headAt);
  // What the window cannot go the figure comes.
  const out = turnToWorld(moved, { x: to.x - now.x, y: to.y - now.y, z: to.z - now.z });
  return { frame: moved, stands, out, feet: { x: stands.x + out.x, y: out.y, z: stands.z + out.z }, lean };
}

/** Where the middle of the head, a ball of that `radius` at `from`, has to be for the eye to see it `zoom` times as large. */
function closeUp({ glassMatrix: m }: TiltedGlass, w: number, h: number, radius: number, eye: Vec3, from: Vec3, zoom: number, faceLock: number): Vec3 {
  const away = eye.z - from.z;
  // So that it fits in whichever way it is turned to the eye, and across the narrow window its height as well.
  const fits = Math.max(
    2 * radius * eye.z / (CLOSE_UP.fill * h), radius * Math.hypot(eye.x, eye.z) / (CLOSE_UP.x * w / 2),
    radius * Math.abs(m[9]!) + radius * (Math.hypot(m[1]!, m[2]!) * eye.z + Math.abs(m[9]!) * (Math.abs(eye.x) + CLOSE_UP.aside * w / 2)) / (CLOSE_UP.ends * w / 2),
    radius + radius * Math.hypot(Math.abs(eye.y) + (CLOSE_UP.up + CLOSE_UP.along) * h / 2, eye.z) / (CLOSE_UP.y * h / 2),
  );
  const distance = Math.min(away, Math.max(away / zoom, radius + CLOSE_UP.gap * h, fits * faceLock)), larger = eye.z / distance;
  // Without the lock it comes straight to the eye, and is seen where it was.
  const centred = faceLock * Math.log(away / distance) / Math.log(MOST_ZOOM);
  const seen = (at: number, eyeAt: number) => eyeAt + (at - eyeAt) * eye.z / away;
  const x = mix(seen(from.x, eye.x), yielding((1 - larger) * eye.x * 2 / w, CLOSE_UP.aside) * w / 2, centred);
  const y = mix(seen(from.y, eye.y), (CLOSE_UP.up + yielding((1 - larger) * eye.y * 2 / h, CLOSE_UP.along)) * h / 2, centred);
  return { x: eye.x + (x - eye.x) / larger, y: eye.y + (y - eye.y) / larger, z: eye.z - distance };
}

/**
 * Where the glass and the figure have to be for the eye to see the head, whose middle is at `head` before the feet. The
 * window slides through the room, and only where a wall stops it does the figure step aside. Where that is not enough for
 * an eye that looks in slantwise, the window comes nearer, as what is right behind it is seen from everywhere.
 */
function keepFace(frame: TiltedGlass, w: number, h: number, tall: number, head: Vec3): { glass: Vec3; stands: { x: number; z: number } } {
  const { glassMatrix: m, projectionMatrix: p, roomWidth, roomFront, roomDepth, standingDepth } = frame, sin = m[9]!, cos = m[10]!;
  const eye = eyeOf(frame, w, h), near = p[14]! / (p[10]! - 1), girth = GIRTH * tall;
  // What of the figure is before the middle of its head, on the way out of the glass.
  const body = (tall - head.y) * sin + (girth - head.z) * cos, mostBefore = eye.z - near - EYE_GAP * h - body;
  const behind = Math.min(-CLEARANCE * h - body, mostBefore), flush = Math.min(0, mostBefore);

  const home = { x: head.x, y: head.y, z: head.z - standingDepth }, rest = beforeGlass(frame, home), start = Math.min(rest.z, behind);
  const seen = (at: number, z: number, from: number) => (at * eye.z - from * z) / (eye.z - z);
  const seenAt = (on: number, z: number, from: number) => (on * (eye.z - z) + from * z) / eye.z;

  /** From 0, where the window is without this, by 1, where it stops before a figure that is behind it, to 2, where the head is in the glass: there it is seen at the same place from everywhere. */
  const place = (nearer: number) => {
    const z = nearer < 1 ? mix(start, behind, nearer) : mix(behind, flush, nearer - 1), x = 2 * seen(rest.x, z, eye.x) / w, y = 2 * seen(rest.y, z, eye.y) / h;
    const wanted = turnToWorld(frame, {
      x: seenAt(Math.sign(x) * soften(Math.abs(x), FACE_X) * w / 2, z, eye.x), y: seenAt((y > 0 ? soften(y, FACE_UP) : -soften(-y, FACE_DOWN)) * h / 2, z, eye.y), z,
    });
    const glass = withinWalls(frame, w, h, { x: home.x - wanted.x, y: home.y - wanted.y, z: home.z - wanted.z });
    // Nobody leaves the floor. Where the height of a leaning glass is not to be had, its distance from the head still is.
    wanted.z -= (home.y - glass.y - wanted.y) * sin / Math.max(cos, 0.1);
    glass.z = withinWalls(frame, w, h, { ...glass, z: home.z - wanted.z }).z;
    const stands = { x: clamp(glass.x + wanted.x - head.x, girth - roomWidth / 2, roomWidth / 2 - girth), z: clamp(glass.z + wanted.z - head.z, girth - roomDepth, roomFront - girth) };
    const got = turnToGlass(frame, { x: stands.x + head.x - glass.x, y: head.y - glass.y, z: stands.z + head.z - glass.z });
    const gotX = 2 * seen(got.x, got.z, eye.x) / w, gotY = 2 * seen(got.y, got.z, eye.y) / h;
    return { glass, stands, outside: Math.max(Math.abs(gotX) - FACE_X.edge, gotY - FACE_UP.edge, -gotY - FACE_DOWN.edge) };
  };
  let placed = place(0);
  if (placed.outside > EXACT) {
    let low = 0, high = 2;
    placed = place(high);
    if (placed.outside <= EXACT) for (let i = 0; i < HALVINGS; i++) {
      const middle = (low + high) / 2, tried = place(middle);
      if (tried.outside > EXACT) low = middle;
      else [high, placed] = [middle, tried];
    }
  }
  return placed;
}

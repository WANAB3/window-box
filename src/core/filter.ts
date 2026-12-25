import { limitAside, restOffsetY, restViewingDistanceMm, rotateVector } from './geometry.js';
import type { Quaternion, SmoothingPreset, TrackingConfig, Vec3 } from './types.js';

const AXES = ['x', 'y', 'z'] as const;
const FURTHEST_MS = 200;
// After a gap the old speed says nothing about the new one.
const GAP_SEC = 0.5;
/** How long the eye stays where it was when the viewer is not seen: trackers lose a face that is still there. */
export const HOLD_LOST_SEC = 2;
const TO_IDLE_SEC = 1;
// Talking and blinking move the eyes this fast.
const RESTING_MM_PER_SEC = 30;
// The distance trembles most by far, so less of its speed is believed, until it is one that no tremble has.
const DISTANCE_SHARE = 0.35, LEANING_SHARE = 0.85, DRIFTS_MM_PER_SEC = 40, LEANS_MM_PER_SEC = 140;
// So many samples after a start tell the tremble rather than a speed.
const WARMUP_SAMPLES = 4;

export type Smoothing = Pick<TrackingConfig, 'easeSec' | 'briskMmPerSec' | 'goingMmPerSec'>;

/** `balanced` was tuned on the heads of people who talk, with the tremble that a face tracker has on real faces. */
export const SMOOTHING_PRESETS: Readonly<Record<Exclude<SmoothingPreset, 'custom'>, Readonly<Smoothing>>> = {
  crisp: { easeSec: 0.14, briskMmPerSec: 40, goingMmPerSec: 70 },
  balanced: { easeSec: 0.3, briskMmPerSec: 60, goingMmPerSec: 110 },
  smooth: { easeSec: 0.55, briskMmPerSec: 90, goingMmPerSec: 160 },
};

export function resolveSmoothing({ smoothing, easeSec, briskMmPerSec, goingMmPerSec }: Smoothing & { smoothing: SmoothingPreset }): Smoothing {
  return smoothing === 'custom' ? { easeSec, briskMmPerSec, goingMmPerSec } : SMOOTHING_PRESETS[smoothing];
}

/** The share of the way that an exponential approach covers in `seconds`. */
export const approach = (seconds: number, timeSec: number): number => 1 - Math.exp(-seconds / timeSec);

const FADE = 0.25;
const drift = (h: number) => FADE * FADE * (h / FADE - 1 + Math.exp(-h / FADE));

// Of a head that has just been found, 2 mm off and hardly moving. Were its speed taken as unknown, tremble would pass for one.
const UNSURE = [4, 0, 0, 2500, 0, 25000] as const;

/**
 * One coordinate of a head: a Kalman filter for a place, a speed and an acceleration that fades within `FADE` seconds
 * (Singer's model of a target that manoeuvres). `drive` is how suddenly the acceleration changes.
 */
class Track {
  place = 0;
  speed = 0;
  acceleration = 0;
  // The upper half of the covariance of the three.
  private p: [number, number, number, number, number, number] = [...UNSURE];

  constructor(private readonly drive: number) { }

  start(place: number): void {
    this.place = place;
    this.speed = this.acceleration = 0;
    this.p = [...UNSURE];
  }

  sample(place: number, h: number, noise: number): void {
    const { drive } = this, keep = Math.exp(-h / FADE), xa = drift(h), va = FADE * (1 - keep);
    this.place += this.speed * h + this.acceleration * xa;
    this.speed += this.acceleration * va;
    this.acceleration *= keep;
    const [xx, xv, ax, vv, av, aa] = this.p;
    const bx = xx + h * xv + xa * ax, bv = xv + h * vv + xa * av, ba = ax + h * av + xa * aa, cv = vv + va * av, ca = av + va * aa;
    const q0 = bx + h * bv + xa * ba + drive * h ** 5 / 20, q1 = bv + va * ba + drive * h ** 4 / 8, q2 = keep * ba + drive * h ** 3 / 6;
    const q3 = cv + va * ca + drive * h ** 3 / 3, q4 = keep * ca + drive * h * h / 2, q5 = keep * keep * aa + drive * h;
    const sum = q0 + noise, k0 = q0 / sum, k1 = q1 / sum, k2 = q2 / sum, off = place - this.place;
    this.place += k0 * off;
    this.speed += k1 * off;
    this.acceleration += k2 * off;
    this.p = [q0 - k0 * q0, q1 - k0 * q1, q2 - k0 * q2, q3 - k1 * q1, q4 - k1 * q2, q5 - k2 * q2];
  }

  after(h: number): number { return this.place + this.speed * h + this.acceleration * drift(h); }
}

// How far a head goes across is seen best and in the distance worst.
const DRIVE: Vec3 = { x: 2e7, y: 2e7, z: 2e4 };
// What one picture gets wrong the next one does too, so the tremble weighs more than its size says.
const TREMBLE = 15;

type Head = { axis: 'x' | 'y' | 'z'; path: Track; noise: number; before: number[]; shown: number };

export type EyeFilterView = {
  screenHeightMm: number;
  /** Without a viewer the eye stands still instead of wandering. */
  still?: boolean;
  /** From the screen frame of the last sample to the present one, for a screen that has turned since. */
  turn?: Quaternion;
  /** How far the eye has moved in the present screen frame since the last sample only because the screen has moved. */
  shift?: Vec3;
  /** The same for the eye without a viewer. */
  idleShift?: Vec3;
  /** How far the screen leans back: one that lies on a table is looked at from its lower edge. */
  tiltDeg?: number;
};

/**
 * The eye at any time, from samples that come late and tremble. A still head gets a still picture and a moving one is
 * met where it will be; its speed decides between them without a step. How much the measurement trembles is learnt from
 * it. When the viewer is lost the eye waits for `HOLD_LOST_SEC`, and then goes back to the middle and wanders slowly,
 * which shows that there is depth.
 */
export class EyeFilter {
  smoothing: Smoothing;
  private readonly heads: Head[] = AXES.map(axis => ({ axis, path: new Track(DRIVE[axis]), noise: axis === 'z' ? 1 : 0.04, before: [], shown: 0 }));
  private last: number | null = null;
  private drawn: number | null = null;
  private tracked = false;
  /** The time of the first picture without the viewer. */
  private lostMs: number | null = null;
  private weight = 0;
  private speed = 0;
  /** How fast the head comes nearer or goes away, and how much of that is believed. */
  private leaning = 0;
  private samples = 0;

  constructor(smoothing: Smoothing = SMOOTHING_PRESETS.balanced) { this.smoothing = smoothing; }

  get seen(): boolean { return this.tracked; }

  /** Nobody is seen any more. */
  lost(): void { this.tracked = false; }

  /** The same without waiting for them: where they were says nothing any more. */
  giveUp(): void {
    this.tracked = false;
    this.lostMs = -Infinity;
  }

  /**
   * `fresh`: the sample comes from another input, whose clock may be behind, and has nothing to do with those before it.
   * Any other that is older than the last is dropped.
   */
  sample(point: Vec3, atMs: number, { fresh = false }: { fresh?: boolean } = {}): boolean {
    // One that is not a number would stay in the filter for good.
    if (![point.x, point.y, point.z, atMs].every(Number.isFinite)) return false;
    const seconds = this.last === null ? Infinity : (atMs - this.last) / 1000;
    if (!fresh && seconds <= 0) return false;
    const starts = fresh || !this.tracked || seconds > GAP_SEC;
    for (const head of this.heads) {
      const place = point[head.axis];
      if (starts) {
        head.path.start(place);
        head.before = [place];
        continue;
      }
      // What a head cannot do between four pictures is the tremble of the measurement.
      head.before.push(place);
      if (head.before.length > 4) {
        head.before.shift();
        const [a, b, c, d] = head.before as [number, number, number, number], tremble = (d - 3 * c + 3 * b - a) ** 2 / 20;
        head.noise += (Math.min(tremble, 9 * head.noise) - head.noise) * Math.min(1, seconds / 0.7);
        head.noise = Math.max(0.0016, Math.min(100, head.noise));
      }
      head.path.sample(place, seconds, TREMBLE * head.noise);
    }
    this.samples = starts ? 1 : this.samples + 1;
    const [vx, vy, vz] = this.heads.map(head => head.path.speed) as [number, number, number];
    const follow = (from: number, to: number) => this.samples <= WARMUP_SAMPLES ? 0 : from + (to - from) * approach(seconds, to > from ? 0.03 : 0.8);
    this.leaning = follow(this.leaning, Math.abs(vz));
    this.speed = follow(this.speed, Math.hypot(vx, vy, vz * this.distanceShare()));
    this.last = atMs;
    this.tracked = true;
    this.lostMs = null;
    return true;
  }

  private distanceShare(): number {
    const share = Math.max(0, Math.min(1, (this.leaning - DRIFTS_MM_PER_SEC) / (LEANS_MM_PER_SEC - DRIFTS_MM_PER_SEC)));
    return DISTANCE_SHARE + (LEANING_SHARE - DISTANCE_SHARE) * share;
  }

  /** How far `point` is from the last place that is known, after a turn and a shift of the screen frame. */
  distanceTo(point: Vec3, turn: Quaternion, shift: Vec3): number {
    const [x, y, z] = this.heads.map(head => head.path.place) as [number, number, number], at = rotateVector(turn, { x, y, z });
    return Math.hypot(point.x - at.x - shift.x, point.y - at.y - shift.y, point.z - at.z - shift.z);
  }

  /** Moves all that is known, for a screen that has itself moved. */
  shift(by: Vec3): void {
    for (const head of this.heads) {
      head.path.place += by[head.axis];
      head.shown += by[head.axis];
      head.before = head.before.map(place => place + by[head.axis]);
    }
  }

  /**
   * Turns all that is known into another screen frame. How sure each axis is stays with the axis: between two samples a
   * device turns by little.
   */
  rotate(turn: Quaternion): void {
    const vectors: [(head: Head) => number, (head: Head, value: number) => void][] = [
      [head => head.path.place, (head, value) => { head.path.place = value; }],
      [head => head.path.speed, (head, value) => { head.path.speed = value; }],
      [head => head.path.acceleration, (head, value) => { head.path.acceleration = value; }],
      [head => head.shown, (head, value) => { head.shown = value; }],
      ...this.heads[0]!.before.map((_, i): [(head: Head) => number, (head: Head, value: number) => void] =>
        [head => head.before[i]!, (head, value) => { head.before[i] = value; }]),
    ];
    for (const [get, set] of vectors) {
      const [x, y, z] = this.heads.map(get) as [number, number, number], turned = rotateVector(turn, { x, y, z });
      for (const head of this.heads) set(head, turned[head.axis]);
    }
  }

  /** Where the eye is at that time, usually when the picture drawn now is seen. To be asked once for each picture. */
  at(atMs: number, { screenHeightMm, still = false, turn, shift, idleShift, tiltDeg = 0 }: EyeFilterView): Vec3 {
    const { easeSec, briskMmPerSec, goingMmPerSec } = this.smoothing;
    const rest = restViewingDistanceMm(screenHeightMm), clock = atMs / 1000;
    const wander = still ? { x: 0, y: 0 } : { x: rest * 0.16 * Math.sin(clock * 0.45), y: rest * 0.04 * Math.sin(clock * 0.31) };
    const middle = { x: wander.x, y: screenHeightMm * 0.12 + wander.y + restOffsetY(tiltDeg, rest), z: rest };
    const idle = idleShift ? limitAside({ x: middle.x + idleShift.x, y: middle.y + idleShift.y, z: middle.z + idleShift.z }) : middle;
    const dt = this.drawn === null ? 0 : Math.max(0, Math.min(0.1, (atMs - this.drawn) / 1000));
    this.drawn = atMs;
    const unseen = this.weight < 0.001;
    if (!this.tracked) this.lostMs ??= atMs;
    const here = this.tracked || !unseen && atMs - this.lostMs! < HOLD_LOST_SEC * 1000;
    this.weight += ((here ? 1 : 0) - this.weight) * approach(dt, here ? 0.14 : TO_IDLE_SEC);
    if (this.last === null || this.weight < 0.001 && !this.tracked) return idle;
    const share = this.weight * this.weight * (3 - 2 * this.weight);
    const ease = easeSec / (1 + this.speed / briskMmPerSec), moves = Math.max(0, Math.min(1, this.speed / RESTING_MM_PER_SEC - 1));
    // Nothing is foreseen of a head at rest, and all of one that is twice as fast.
    const going = moves * this.speed ** 2 / (this.speed ** 2 + goingMmPerSec ** 2);
    // What easing takes longer is foreseen as well.
    const ahead = Math.max(0, Math.min(FURTHEST_MS, atMs - this.last)) / 1000 + ease;
    if (this.tracked) for (const head of this.heads) {
      const { axis, path } = head, place = path.place + (path.after(ahead) - path.place) * going * (axis === 'z' ? this.distanceShare() : 1);
      head.shown = unseen ? place : head.shown + (place - head.shown) * approach(dt, ease);
    }
    const [x, y, z] = this.heads.map(head => head.shown) as [number, number, number];
    const eye = turn ? rotateVector(turn, { x, y, z }) : { x, y, z };
    if (shift) for (const axis of AXES) eye[axis] += shift[axis];
    return { x: idle.x + (eye.x - idle.x) * share, y: idle.y + (eye.y - idle.y) * share, z: idle.z + (eye.z - idle.z) * share };
  }
}

/** From this facing share on, at about 30°, the distance of a head is believed at once, and below the second hardly at all. */
const RANGE_SURE = 0.95, RANGE_UNSURE = 0.5, RANGE_HELD_SEC = 1.5;

/**
 * The distance of a head whose face may look away. Its size in the picture is then a guess that jumps, while a head that
 * turns hardly comes nearer, so the distance from before the turn is held and follows slowly.
 */
export class HeadRange {
  private range = 0;
  private last = -Infinity;

  /** `facingShare` is that of `solveEyesFromLandmarks`. */
  hold(rangeMm: number, facingShare: number, atMs: number): number {
    const seconds = (atMs - this.last) / 1000, unsure = Math.max(0, Math.min(1, (RANGE_SURE - facingShare) / (RANGE_SURE - RANGE_UNSURE)));
    this.last = atMs;
    this.range += (rangeMm - this.range) * (unsure > 0 && seconds < GAP_SEC ? approach(Math.max(0, seconds), RANGE_HELD_SEC * unsure) : 1);
    return this.range;
  }
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { deviceOrientationToQuaternion, EyeFilter, HeadRange, resolveSmoothing, restViewingDistanceMm, rotateVector, SMOOTHING_PRESETS, type Vec3 } from '../../src/core/index.js';
import { close, closeVec, randoms } from './util.js';

const FRAME = 1000 / 60, VIEW = { screenHeightMm: 288 };
const AXES = ['x', 'y', 'z'] as const;
const rms = (list: number[]) => Math.sqrt(list.reduce((sum, value) => sum + value * value, 0) / list.length);
const shake = (places: number[]) => rms(places.slice(2).map((place, i) => place - 2 * places[i + 1]! + places[i]!));

type Run = { from?: number; until: number; late?: number; ahead?: number; noise?: () => Vec3; drawn?: (now: number, eye: Vec3) => void };
/** Feeds what `path(ms)` does, seen 60 times a second and told `late` ms afterwards, and draws what is seen `ahead` ms later. */
function run(eyes: EyeFilter, path: (ms: number) => Vec3, { from = 0, until, late = 45, ahead = 45, noise = () => ({ x: 0, y: 0, z: 0 }), drawn }: Run): void {
  let next = from;
  for (let now = from; now < until; now += FRAME) {
    for (; next + late <= now; next += FRAME) {
      const point = path(next), off = noise();
      eyes.sample({ x: point.x + off.x, y: point.y + off.y, z: point.z + off.z }, next);
    }
    const eye = eyes.at(now + ahead, VIEW);
    drawn?.(now + ahead, eye);
  }
}
/** What a face tracker gets wrong on real faces: one part anew in each picture, one that stays for a few. */
function trembling(size = 1): () => Vec3 {
  const { normal } = randoms(), stays = Math.exp(-1 / 60 / 0.07), slow = [0, 0, 0];
  const one = (i: number, quick: number, slower: number) => {
    slow[i] = stays * slow[i]! + Math.sqrt(1 - stays * stays) * normal();
    return size * (quick * normal() + slower * slow[i]!);
  };
  return () => ({ x: one(0, 0.2, 0.15), y: one(1, 0.35, 0.2), z: one(2, 1.5, 1.2) });
}
// Nobody stands quite still.
const rest = (now: number) => ({ x: 80 + 2 * Math.sin(now / 900), y: -30 + Math.sin(now / 1300), z: 520 + 3 * Math.sin(now / 1100) });
/** The trembling of the drawn eye per axis, as a share of that of the measurement. */
function passed(eyes: EyeFilter, size = 1): Record<'x' | 'y' | 'z', number> {
  const seen: Vec3[] = [], raw: Vec3[] = [], noise = trembling(size);
  run(eyes, rest, {
    until: 12000, noise: () => { const off = noise(); raw.push(off); return off; },
    drawn(now, eye) {
      if (now < 3000) return;
      seen.push(eye);
      close(eye.x, rest(now).x, 2.5, 'x');
    },
  });
  return Object.fromEntries(AXES.map(axis => [axis, shake(seen.map(eye => eye[axis])) / shake(raw.map(off => off[axis]))])) as Record<'x' | 'y' | 'z', number>;
}

test('a head at rest is held still although the measurement trembles, in a dark room as well', () => {
  for (const dark of [1, 2.5]) for (const [axis, share] of Object.entries(passed(new EyeFilter(), dark))) {
    assert.ok(share < 0.06, `${axis} lets ${share} of the trembling through`);
  }
});

const sway = (now: number) => ({ x: 90 * Math.sin(now / 380) + 25 * Math.sin(now / 177), y: 20, z: 500 });
const lean = (now: number) => {
  const t = now % 4000, s = Math.min(1, (t < 2000 ? t : t - 2000) / 700), way = s ** 3 * (10 - 15 * s + 6 * s * s);
  return { x: 150 * (t < 2000 ? way : 1 - way), y: 20, z: 500 };
};
function errors(eyes: EyeFilter, path: (ms: number) => Vec3): { off: number; late: number } {
  const off: number[] = [], late: number[] = [];
  run(eyes, path, { until: 20000, noise: trembling(), drawn(now, eye) {
    if (now < 3000) return;
    off.push(eye.x - path(now).x);
    late.push(path(now - 90).x - path(now).x);
  } });
  return { off: rms(off), late: rms(late) };
}

test('a moving head is drawn where it will be when the picture is seen', () => {
  for (const path of [sway, lean]) {
    const { off, late } = errors(new EyeFilter(), path);
    assert.ok(off < 7 && off < late * 0.5, `off by ${off} mm, without foresight ${late} mm`);
  }
});

test('crisp follows closest, smooth holds stillest, and custom takes the given numbers', () => {
  const [crisp, balanced, smooth] = (['crisp', 'balanced', 'smooth'] as const).map(name => new EyeFilter(SMOOTHING_PRESETS[name]));
  const still = [crisp!, balanced!, smooth!].map(eyes => passed(eyes).x);
  assert.ok(still[0]! > still[1]! && still[1]! > still[2]!, `trembling ${still}`);
  const off = (['crisp', 'balanced', 'smooth'] as const).map(name => errors(new EyeFilter(SMOOTHING_PRESETS[name]), lean).off);
  assert.ok(off[0]! < off[1]! && off[1]! < off[2]! && off[2]! < 14, `off ${off}`);
  const own = { easeSec: 0.2, briskMmPerSec: 33, goingMmPerSec: 44 };
  assert.deepEqual(resolveSmoothing({ smoothing: 'custom', ...own }), own);
  assert.equal(resolveSmoothing({ smoothing: 'smooth', ...own }), SMOOTHING_PRESETS.smooth);
});

test('nothing is foreseen of the distance of a head at rest, which trembles most', () => {
  const eyes = new EyeFilter(), off: number[] = [];
  run(eyes, () => ({ x: 0, y: 20, z: 500 }), { until: 20000, noise: trembling(), drawn(now, eye) { if (now > 3000) off.push(eye.z - 500); } });
  assert.ok(rms(off) < 0.75, `off by ${rms(off)} mm`);
});

test('whoever leans toward the glass is followed closely', () => {
  const eyes = new EyeFilter(), path = (ms: number) => ({ x: 0, y: 20, z: 700 - 200 * Math.max(0, ms - 3000) / 1000 });
  let late = 0;
  run(eyes, path, { until: 4500, drawn(now, eye) { if (now > 3800) late = Math.max(late, eye.z - path(now).z); } });
  assert.ok(late < 12, `${late} mm behind`);
});

test('what is not a number does not stay in the filter', () => {
  const eyes = new EyeFilter(), at = { x: 50, y: 20, z: 500 };
  run(eyes, () => at, { until: 2000 });
  for (const bad of [NaN, Infinity]) {
    for (const axis of AXES) assert.equal(eyes.sample({ ...at, [axis]: bad }, 2010), false);
    assert.equal(eyes.sample(at, bad), false);
    assert.equal(eyes.sample(at, bad, { fresh: true }), false);
  }
  closeVec(eyes.at(2045, VIEW), [50, 20, 500], 0.5);
});

test('without a viewer a screen on a table is looked at from its lower edge', () => {
  const at = (tiltDeg?: number) => new EyeFilter().at(0, { ...VIEW, still: true, tiltDeg }).y, rest = restViewingDistanceMm(288);
  assert.equal(at(0), at());
  close(at(90) - at(0), -0.3 * rest, 1e-9);
  assert.ok(at(30) - at(0) > -0.08 * rest && at(-90) === at(0));
});

test('the tremble of the first samples after a gap does not pass for a movement', () => {
  const { normal } = randoms(3), at = { x: 40, y: 20, z: 500 }, furthest: number[] = [];
  for (let round = 0; round < 100; round++) {
    const eyes = new EyeFilter(), noise = (size: number) => () => ({ x: size * normal(), y: size * normal(), z: 2 * size * normal() });
    let most = 0;
    run(eyes, () => at, { until: 3000, noise: noise(0.2) });
    run(eyes, () => at, { from: 3600, until: 4100, noise: noise(2), drawn(_, eye) { most = Math.max(most, Math.hypot(eye.x - at.x, eye.y - at.y)); } });
    furthest.push(most);
  }
  const median = furthest.sort((a, b) => a - b)[50]!;
  assert.ok(median < 5, `${median} mm away`);
});

test('a face that is not found for a moment does not move the eye', () => {
  const eyes = new EyeFilter(), places: Vec3[] = [], noise = trembling(), drawn = (_: number, eye: Vec3) => { places.push(eye); };
  run(eyes, () => ({ x: 120, y: 40, z: 420 }), { until: 4000, noise });
  const before = eyes.at(4045, VIEW), away = (eye: Vec3) => Math.hypot(eye.x - before.x, eye.y - before.y, eye.z - before.z);
  eyes.lost();
  for (let now = 4000; now < 4600; now += FRAME) drawn(now, eyes.at(now + 45, VIEW));
  const held = Math.max(...places.map(away));
  assert.ok(held < 0.01, `it moves by ${held} mm while the face is away`);
  run(eyes, () => ({ x: 121, y: 40, z: 420 }), { from: 4600, until: 7000, noise, drawn });
  const furthest = Math.max(...places.map(away));
  assert.ok(furthest < 3, `it moves by ${furthest} mm in all`);
});

test('a viewer who was lost before a picture was drawn leaves no place behind', () => {
  const eyes = new EyeFilter();
  eyes.sample({ x: 300, y: 0, z: 400 }, 0);
  eyes.lost();
  for (let now = 10; now < 1000; now += FRAME) close(eyes.at(now, { ...VIEW, still: true }).z, restViewingDistanceMm(288), 1e-9);
});

test('when the viewer goes the eye glides back to the middle, and to them when they return', () => {
  const eyes = new EyeFilter();
  const largest = { step: 0 };
  let last: Vec3 | null = null;
  const watch = (_: number, eye: Vec3) => {
    if (last) largest.step = Math.max(largest.step, Math.hypot(eye.x - last.x, eye.y - last.y));
    last = eye;
  };
  run(eyes, () => ({ x: 200, y: 100, z: 400 }), { until: 3000 });
  last = eyes.at(3045, VIEW);
  close(last.x, 200, 1, 'x while seen');
  eyes.lost();
  assert.equal(eyes.seen, false);
  for (let now = 3045; now < 9000; now += FRAME) watch(now, eyes.at(now, VIEW));
  close(last.z, restViewingDistanceMm(288), 1, 'the distance at rest');
  assert.ok(largest.step < 8, `no jump when the face is lost: ${largest.step} mm`);
  largest.step = 0;
  run(eyes, () => ({ x: -200, y: 0, z: 450 }), { from: 9000, until: 12000, drawn: watch });
  close(last.x, -200, 1, 'x after the return');
  assert.ok(largest.step < 40, `no jump when it is found: ${largest.step} mm`);
});

test('without a viewer the eye wanders, or stands still when asked to', () => {
  const eyes = new EyeFilter(), places = [0, 2000, 4000].map(now => eyes.at(now, VIEW));
  assert.ok(new Set(places.map(({ x }) => x)).size === 3 && places.every(({ x }) => Math.abs(x) < 100));
  assert.deepEqual(eyes.at(5000, { ...VIEW, still: true }), eyes.at(9000, { ...VIEW, still: true }));
});

test('an older sample changes nothing, and after a gap the eye goes to the new place', () => {
  const eyes = new EyeFilter();
  run(eyes, () => ({ x: 50, y: 0, z: 500 }), { until: 2000 });
  assert.equal(eyes.sample({ x: -300, y: 0, z: 500 }, 100), false);
  close(eyes.at(2045, VIEW).x, 50, 0.5);
  run(eyes, () => ({ x: -100, y: 0, z: 500 }), { from: 4000, until: 6000 });
  close(eyes.at(6000, VIEW).x, -100, 1);
});

test('what is known turns with the screen', () => {
  const eyes = new EyeFilter(), turn = deviceOrientationToQuaternion(0, 20, 10), at = { x: 50, y: 20, z: 500 };
  run(eyes, () => at, { until: 4000 });
  const { x, y, z } = rotateVector(turn, at);
  closeVec(eyes.at(4045, { ...VIEW, turn }), [x, y, z], 0.1, 'only for the picture');
  eyes.rotate(turn);
  closeVec(eyes.at(4045, VIEW), [x, y, z], 0.1, 'for good');
});

test('the distance of a head is followed at once while it looks here, and held while it looks away', () => {
  const range = new HeadRange();
  assert.equal(range.hold(400, 1, 0), 400);
  assert.equal(range.hold(450, 0.96, 16), 450);
  // It seems to be much further away for a moment.
  for (let ms = 32; ms < 132; ms += 16) close(range.hold(650, 0.2, ms), 450, 20);
  // Whoever really goes away is believed in the end.
  let held = 0;
  for (let ms = 132; ms < 8000; ms += 16) held = range.hold(650, 0.2, ms);
  close(held, 650, 2);
  assert.equal(range.hold(500, 0.1, 9000), 500, 'nothing is known of a face that was not seen for a while');
});

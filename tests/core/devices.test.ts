import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cameraToScreen, ConfigStore, DEFAULT_CONFIG, lensPosition, matchDeviceProfile, PRESETS, pxPerMmOf, resolveCameraRig, WindowBoxEngine,
  type CameraRigConfig, type DetectedDeviceProfile, type DeviceSignals, type ScreenOrientationAngle,
} from '../../src/core/index.js';
import { close, closeVec } from './util.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const android = (device: string) => `Mozilla/5.0 (Linux; Android 14; ${device}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36`;

const match = (signals: DeviceSignals): DetectedDeviceProfile => {
  const profile = matchDeviceProfile(signals);
  assert.ok(profile, JSON.stringify(signals));
  return profile;
};
const iphone = (w: number, h: number, dpr = 3, more: DeviceSignals = {}) =>
  match({ userAgent: IPHONE, maxTouchPoints: 5, screenWidthPt: w, screenHeightPt: h, devicePixelRatio: dpr, ...more });
const ipad = (w: number, h: number, more: DeviceSignals = {}) =>
  match({ userAgent: MAC, maxTouchPoints: 5, screenWidthPt: w, screenHeightPt: h, devicePixelRatio: 2, ...more });
function sized({ widthMm, heightMm, name }: DetectedDeviceProfile, width: number, height: number, tolerance = 0.1): void {
  close(widthMm, width, tolerance, `${name}, width`);
  close(heightMm, height, tolerance, `${name}, height`);
}

// ---- Apple ----

test('every iPhone is known by its screen, turned or not', () => {
  for (const [w, h, dpr, name, width, height, besideMm] of [
    [375, 667, 2, /SE/, 58.4, 103.9, 7], [414, 736, 3, /8 Plus/, 68.4, 121.6, 8],
    [414, 896, 2, /XR \/ 11/, 64.5, 139.6, -5], [414, 896, 3, /11 Pro Max/, 68.9, 149.1, -5],
    [390, 844, 3, /12 \/ 13 \/ 14 \/ 16e/, 64.6, 139.8, -5], [428, 926, 3, /14 Plus/, 71.2, 154.1, -5],
    [393, 852, 3, /15 Pro \/ 16/, 65.1, 141.1, -6], [430, 932, 3, /16 Plus/, 71.2, 154.4, -6],
    [402, 874, 3, /16 Pro \/ 17/, 66.6, 144.8, -6], [440, 956, 3, /17 Pro Max/, 72.9, 158.4, -6], [420, 912, 3, /Air/, 69.6, 151.1, -6],
  ] as const) {
    const profile = iphone(w, h, dpr);
    assert.match(profile.name, name);
    assert.deepEqual([profile.kind, profile.confidence, profile.camera.place, profile.camera.besideMm], ['phone', 'exact', 'top', besideMm], profile.name);
    sized(profile, width, height);
    assert.deepEqual(iphone(h, w, dpr), profile, 'in landscape');
  }
});

test('the iPhones with 375 by 812 points differ in the height of their notch', () => {
  const mini = iphone(375, 812, 3, { safeAreaTopPx: 50 }), x = iphone(375, 812, 3, { safeAreaTopPx: 44 }), either = iphone(375, 812);
  assert.deepEqual([mini, x, either].map(({ id, confidence }) => [id, confidence]), [['iphone-mini', 'exact'], ['iphone-5.8', 'exact'], ['iphone-5.8', 'ambiguous']]);
  // Its panel has 1080 by 2340 pixels, fewer than the picture that is drawn for it.
  sized(mini, 57.6, 124.9);
  sized(x, 62.4, 135.1);
  assert.ok(either.noteJa && either.noteEn);
});

test('an iPhone that came later counts as a usual one', () => {
  const later = iphone(410, 890);
  assert.deepEqual([later.confidence, later.camera.place, later.camera.besideMm], ['heuristic', 'top', -5]);
  sized(later, 410 * 3 * 25.4 / 460, 890 * 3 * 25.4 / 460, 1e-9);
  sized(iphone(320, 568, 2), 49.9, 88.5);
});

test('an iPad has its camera at the short or at the long edge', () => {
  for (const [w, h, name, width, height, place, besideMm] of [
    [744, 1133, /mini/, 115.9, 176.5, 'top', 5], [810, 1080, /7th–9th/, 155.8, 207.8, 'top', 9], [834, 1112, /10\.5/, 160.5, 214, 'top', 8],
    [834, 1194, /1st–4th/, 160.5, 229.7, 'top', 5], [834, 1210, /11" \(M4/, 160.5, 232.8, 'right', 4], [1032, 1376, /13" \(M4/, 198.6, 264.8, 'right', 4],
  ] as const) {
    const profile = ipad(w, h);
    assert.match(profile.name, name);
    assert.deepEqual([profile.kind, profile.confidence, profile.camera.place, profile.camera.besideMm], ['tablet', 'exact', place, besideMm], profile.name);
    sized(profile, width, height);
    assert.deepEqual([ipad(h, w), ipad(w, h, { userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X)' })], [profile, profile]);
  }
  const old = ipad(768, 1024);
  assert.deepEqual([old.camera.place, old.confidence], ['top', 'ambiguous'], 'an old iPad mini has as many points on a smaller screen');
  sized(old, 147.8, 197);
  const later = ipad(900, 1300);
  assert.deepEqual([later.confidence, later.camera.place], ['heuristic', 'right']);
});

test('an iPad with "More Space" has more points on a panel of the same size', () => {
  for (const [w, h, width, height] of [[954, 1373, 160, 230], [970, 1389, 160, 230], [1192, 1590, 198, 264]] as const) {
    const profile = ipad(w, h);
    assert.deepEqual([profile.kind, profile.confidence], ['tablet', 'heuristic'], `${w} by ${h}`);
    sized(profile, width, height, 1e-9);
    assert.deepEqual(ipad(h, w), profile, 'in landscape');
  }
  sized(ipad(760, 1100), 760 * 25.4 / 132, 1100 * 25.4 / 132, 1e-9);
  const dense = ipad(1000, 1100, { devicePixelRatio: 3 });
  assert.ok(dense.widthMm <= 199 && dense.heightMm <= 265, 'no iPad is larger than 13 inches');
  close(dense.widthMm / dense.heightMm, 1000 / 1100, 1e-9);
});

test('the camera of an iPad with 820 by 1180 points tells its edge once it is open', () => {
  const told = (cameraTrackLabel?: string) => {
    const { camera, confidence, noteJa, noteEn } = ipad(820, 1180, { cameraTrackLabel });
    return [camera.place, confidence, Boolean(noteJa && noteEn)];
  };
  assert.deepEqual(told(), ['right', 'ambiguous', true]);
  assert.deepEqual(told(''), ['right', 'ambiguous', true]);
  for (const label of ['Landscape Ultra Wide Camera', '横向き超広角カメラ']) assert.deepEqual(told(label), ['right', 'exact', false], label);
  for (const label of ['FaceTime HD Camera', 'FaceTime HDカメラ']) assert.deepEqual(told(label), ['top', 'exact', false], label);
  for (const label of ['Front Camera', '前面カメラ', 'Front Ultra Wide Camera', '前面超広角カメラ']) {
    assert.deepEqual(told(label), ['right', 'ambiguous', true], `any iPad may call it ${label}`);
  }
  sized(ipad(820, 1180), 157.8, 227.1);
});

test('an iPad with 1024 by 1366 points is told by its camera, or else by its display', () => {
  for (const [signals, place, confidence] of [
    [{}, 'top', 'ambiguous'], [{ refreshHz: 120 }, 'top', 'exact'], [{ refreshHz: 60 }, 'right', 'exact'], [{ refreshHz: 80 }, 'top', 'ambiguous'],
    [{ cameraTrackLabel: 'Landscape Ultra Wide Camera' }, 'right', 'exact'], [{ cameraTrackLabel: 'Front Camera' }, 'top', 'ambiguous'],
    [{ cameraTrackLabel: '前面カメラ' }, 'top', 'ambiguous'], [{ cameraTrackLabel: 'Front Ultra Wide Camera' }, 'top', 'ambiguous'],
    [{ cameraTrackLabel: 'FaceTime HD Camera' }, 'top', 'ambiguous'], [{ cameraTrackLabel: 'Front Camera', refreshHz: 120 }, 'top', 'exact'],
  ] as const) {
    const profile = ipad(1024, 1366, signals);
    assert.deepEqual([profile.camera.place, profile.confidence], [place, confidence], JSON.stringify(signals));
    sized(profile, 197, 262.8);
  }
});

test('the identifier of Apple needs nothing else, and wins over what a page can see', () => {
  for (const [id, name, width, height, place, offsetYMm] of [
    ['iPhone17,3', 'iPhone 16', 65.1, 141.1, 'top', null], ['iPhone14,4', 'iPhone 13 mini', 57.6, 124.9, 'top', null],
    ['iPhone17,1', 'iPhone 16 Pro', 66.6, 144.8, 'top', null], ['iPhone14,6', 'iPhone SE (3rd gen)', 58.4, 103.9, 'top', null],
    ['iPad16,3', 'iPad Pro 11" (M4)', 160.5, 232.8, 'right', 9], ['iPad16,1', 'iPad mini (A17 Pro)', 115.9, 176.5, 'top', null],
    ['iPad13,16', 'iPad Air (5th gen)', 157.8, 227.1, 'top', null], ['iPad13,18', 'iPad (10th gen)', 157.8, 227.1, 'right', null],
    ['iPad14,5', 'iPad Pro 12.9" (M2)', 197, 262.8, 'top', null], ['iPad14,10', 'iPad Air 13" (M2)', 197, 262.8, 'right', 9],
    ['iPad11,1', 'iPad mini (5th gen)', 119.7, 159.6, 'top', null],
  ] as const) {
    const profile = match({ appleMachineId: id });
    assert.deepEqual([profile.name, profile.confidence, profile.camera.place, profile.camera.offsetYMm], [name, 'exact', place, offsetYMm], id);
    sized(profile, width, height);
  }
  assert.equal(ipad(820, 1180, { appleMachineId: 'iPad13,16', cameraTrackLabel: 'Landscape' }).camera.place, 'top');
  assert.equal(matchDeviceProfile({ appleMachineId: 'iPad99,1' }), null, 'nothing tells its size');
  assert.equal(match({ appleMachineId: 'iPad99,1', screenWidthPt: 834, screenHeightPt: 1210 }).camera.place, 'right');
  assert.equal(matchDeviceProfile({ appleMachineId: 'arm64' }), null);
});

test('what an iOS host tells as its model is never taken for Android', () => {
  for (const id of ['iPhone17,3', 'iPad16,3']) assert.deepEqual(match({ model: id }), match({ appleMachineId: id }));
  assert.deepEqual(match({ model: ' ipad16,3 ' }), match({ appleMachineId: 'iPad16,3' }));
  assert.equal(match({ appleMachineId: 'iPad13,16', model: 'iPad16,3' }).name, 'iPad Air (5th gen)', 'the identifier counts first');
  assert.equal(match({ model: 'iPad', screenWidthPt: 834, screenHeightPt: 1210 }).id, 'ipad-pro-11-long-edge');
  assert.equal(match({ model: 'iPhone', screenWidthPt: 393, screenHeightPt: 852 }).id, 'iphone-6.1');
  assert.equal(match({ model: 'iPad99,1', screenWidthPt: 900, screenHeightPt: 1300 }).id, 'ipad');
  for (const model of ['iPad', 'iPhone', 'iPod touch', 'iPad99,1']) assert.equal(matchDeviceProfile({ model }), null, `nothing tells the size of ${model}`);
});

// ---- Android ----

test('a phone with Android is known by its model, from the client hints or the user agent', () => {
  const screen = { screenWidthPt: 412, screenHeightPt: 919, naturalOrientation: 'portrait' } as const;
  const known = (signals: DeviceSignals) => {
    const { name, kind, confidence, camera } = match({ ...screen, ...signals });
    return [name, kind, confidence, camera.place, camera.besideMm];
  };
  assert.deepEqual(known({ userAgent: android('K'), model: 'Pixel 9 Pro' }), ['Pixel 9 Pro', 'phone', 'exact', 'top', -4]);
  assert.deepEqual(known({ userAgent: android('K'), model: 'SM-S928B' }), ['Galaxy S24 Ultra', 'phone', 'exact', 'top', -4]);
  assert.deepEqual(known({ userAgent: android('Pixel 5 Build/RQ3A.210805.001') }), ['Pixel 5', 'phone', 'exact', 'top-left', -6]);
  assert.deepEqual(known({ userAgent: android('Pixel 4a (5G)') }).slice(3), ['top-left', -6]);
  assert.deepEqual(known({ userAgent: android('SAMSUNG SM-S918B') })[0], 'Galaxy S23 Ultra');
  assert.deepEqual(known({ model: 'A063' }), ['Nothing Phone (1)', 'phone', 'exact', 'top-left', -6]);
  assert.deepEqual(known({ model: 'A065' }), ['Nothing Phone A065', 'phone', 'heuristic', 'top', -4]);
  assert.deepEqual(known({ model: 'XQ-DQ54' }), ['Xperia XQ-DQ54', 'phone', 'heuristic', 'top', 3]);
  for (const userAgent of [android('K'), 'Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0']) {
    assert.deepEqual(known({ userAgent }), ['Android phone', 'phone', 'heuristic', 'top', -4]);
  }
  sized(match({ ...screen, userAgent: android('K') }), 412 / 6.3, 919 / 6.3, 1e-9);
});

test('the size of a known model does not depend on how the person has scaled the screen', () => {
  for (const scale of [0.8, 1, 1.25]) {
    const { widthMm, heightMm } = match({ model: 'Pixel 9 Pro', screenWidthPt: 410 * scale, screenHeightPt: 914 * scale });
    close(Math.hypot(widthMm, heightMm), 6.3 * 25.4, 1e-9);
  }
  close(match({ model: 'SM-S928B' }).heightMm, 157.5, 2, 'a host that tells only the model');
});

test('a tablet with Android has its camera at the long edge, whichever way it is made to be held', () => {
  const tab = (naturalOrientation: 'portrait' | 'landscape', model = 'SM-X910') =>
    match({ userAgent: android('K'), model, naturalOrientation, screenWidthPt: 1480, screenHeightPt: 924 });
  const portrait = tab('portrait'), landscape = tab('landscape');
  assert.deepEqual([portrait.name, portrait.kind, portrait.camera.place, landscape.camera.place], ['Galaxy Tab S9 Ultra', 'tablet', 'right', 'top']);
  assert.ok(portrait.widthMm < portrait.heightMm);
  sized(portrait, landscape.heightMm, landscape.widthMm, 1e-9);
  const pixel = match({ model: 'Pixel Tablet' });
  assert.deepEqual([pixel.kind, pixel.camera.place], ['tablet', 'top']);
  sized(pixel, 235.9, 147.4);
  const unknown = tab('landscape', 'TB-X606F');
  assert.deepEqual([unknown.kind, unknown.confidence, unknown.camera.place], ['tablet', 'heuristic', 'top']);
  sized(unknown, 1480 / 5.2, 924 / 5.2, 1e-9);
  assert.equal(tab('portrait', 'TB-X606F').camera.place, 'top');
});

test('a computer is no known device', () => {
  const screen = { screenWidthPt: 1512, screenHeightPt: 982, devicePixelRatio: 2 };
  for (const signals of [
    {}, screen, { ...screen, userAgent: MAC, maxTouchPoints: 0 }, { ...screen, userAgent: 'Node.js/24', platform: 'darwin' },
    { ...screen, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0', maxTouchPoints: 10, model: '' },
    { ...screen, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0.0.0', maxTouchPoints: 10 },
  ]) assert.equal(matchDeviceProfile(signals), null, JSON.stringify(signals));
  assert.equal(matchDeviceProfile({ userAgent: IPHONE }), null, 'nothing tells its size');
});

test('a page gets the density of the whole screen from it, whichever way it is held', () => {
  const profile = ipad(834, 1210);
  close(pxPerMmOf(profile, 834, 1210), 132 / 25.4, 1e-9);
  assert.equal(pxPerMmOf(profile, 1210, 834), pxPerMmOf(profile, 834, 1210));
});

// ---- The lens ----

const AUTO = DEFAULT_CONFIG.camera;

/** A device as it is held at that angle, in full screen. */
const held = (detectedDevice: DetectedDeviceProfile, angle: ScreenOrientationAngle, camera: CameraRigConfig = AUTO) => {
  const { widthMm, heightMm } = detectedDevice, turned = angle % 180 !== 0;
  return {
    camera, detectedDevice, screenOrientationAngle: angle, screenTiltDeg: 0,
    screenWidthMm: turned ? heightMm : widthMm, screenHeightMm: turned ? widthMm : heightMm,
  };
};

test('the camera at the long edge of an iPad is above the screen in landscape', () => {
  for (const [profile, along] of [[ipad(834, 1210), 9], [ipad(1032, 1376), 9], [match({ appleMachineId: 'iPad13,18' }), 0]] as const) {
    const out = profile.widthMm / 2 + profile.camera.besideMm;
    // Beside the right edge; a turn to the left (90) brings that edge up, as in Panel.eyes of eyes.dart.
    for (const [angle, x, y] of [[0, out, along], [90, -along, out], [180, -out, -along], [270, along, -out]] as const) {
      const pose = held(profile, angle), lens = lensPosition(pose);
      closeVec({ ...lens, z: 0 }, [x, y, 0], 1e-9, `${profile.name} at ${angle}`);
      // Browsers and ARKit turn the picture themselves; an eye right of the lens and above it stays so.
      closeVec(cameraToScreen({ x: 0, y: 0, z: 400 }, { ...pose, pictureUpright: true }), [x, y, 400], 1e-9);
      closeVec(cameraToScreen({ x: -20, y: -30, z: 400 }, { ...pose, pictureUpright: true }), [x + 20, y + 30, 400], 1e-9);
    }
    const { y } = lensPosition(held(profile, 90));
    assert.ok(y > held(profile, 90).screenHeightMm / 2, 'above the glass in landscape');
  }
});

test('the camera at the short edge goes to the side in landscape', () => {
  for (const profile of [ipad(810, 1080), ipad(744, 1133), iphone(393, 852)]) {
    const out = profile.heightMm / 2 + profile.camera.besideMm;
    for (const [angle, x, y] of [[0, 0, out], [90, -out, 0], [180, 0, -out], [270, out, 0]] as const) {
      closeVec({ ...lensPosition(held(profile, angle)), z: 0 }, [x, y, 0], 1e-9, `${profile.name} at ${angle}`);
    }
  }
});

test('a part of the screen aims at the camera of the device, wherever it is on the glass', () => {
  for (const [profile, angle] of [[iphone(393, 852), 0], [iphone(393, 852), 90], [ipad(834, 1210), 0], [ipad(834, 1210), 270]] as const) {
    const full = held(profile, angle), lens = lensPosition(full);
    const card = { ...full, screenWidthMm: full.screenWidthMm * 0.8, screenHeightMm: full.screenHeightMm / 2 };
    assert.deepEqual(lensPosition({ ...full, boxOffsetXMm: 0, boxOffsetYMm: 0 }), lens, 'nothing changes in full screen');
    assert.deepEqual(lensPosition(card), lens, 'in the middle its size does not matter');
    closeVec({ ...lensPosition({ ...card, boxOffsetXMm: 12, boxOffsetYMm: -50 }), z: 0 }, [lens.x - 12, lens.y + 50, 0], 1e-9, `${profile.name} at ${angle}`);
  }
  // A camera that was placed by hand, or one of an unknown device, is around the drawn area.
  const full = held(iphone(393, 852), 0), placed = { ...full, camera: { ...AUTO, place: 'top' as const } }, unknown = { ...full, detectedDevice: null };
  for (const pose of [placed, unknown]) assert.deepEqual(lensPosition({ ...pose, boxOffsetYMm: -50 }), { x: 0, y: full.screenHeightMm / 2 });
});

test('the engine moves the eyes up by what a box is moved down on an iPhone', () => {
  const engine = new WindowBoxEngine({ config: { tracking: { mode: 'camera' }, screen: { tiltMode: 'fixed' } } }), device = iphone(393, 852);
  engine.setDetectedDevice(device);
  let ms = 0;
  const seen = () => {
    const eye = { x: 0, y: 0, z: 400 };
    engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: ms += 20, screenOrientationAngle: 0, pictureUpright: true });
    return engine.frame({ nowMs: ms }).rawEye!;
  };
  const box = { boxWidthMm: device.widthMm, boxHeightMm: device.heightMm / 2 }, top = device.heightMm / 2 - 6;
  engine.setMeasuredScreenSize(device.widthMm, device.heightMm);
  closeVec(seen(), [0, top, 400], 1e-9, 'full screen');
  engine.setViewportBounds(box);
  assert.deepEqual(engine.screenSize(), { widthMm: box.boxWidthMm, heightMm: box.boxHeightMm });
  closeVec(seen(), [0, top, 400], 1e-9, 'in the middle');
  engine.setViewportBounds({ ...box, boxOffsetYMm: -50 });
  closeVec(seen(), [0, top + 50, 400], 1e-9, 'moved down');
  engine.setViewportBounds({ ...box, boxOffsetXMm: NaN, boxOffsetYMm: 0 });
  closeVec(seen(), [0, top + 50, 400], 1e-9, 'nonsense changes nothing');
  engine.dispose();
});

test('what is set by hand counts more than the device, each setting for itself', () => {
  const device = ipad(834, 1210), rig = (camera: Partial<CameraRigConfig>) => {
    const { place, besideMm, offsetXMm, offsetYMm, fovDeg } = resolveCameraRig({ ...AUTO, ...camera }, device);
    return [place, besideMm, offsetXMm, offsetYMm, fovDeg];
  };
  assert.deepEqual(rig({}), ['right', 4, null, 9, 70]);
  assert.deepEqual(rig({ besideMm: 12 }), ['right', 12, null, 9, 70]);
  assert.deepEqual(rig({ offsetXMm: 50, fovDeg: 80 }), ['right', 4, 50, 9, 80]);
  assert.deepEqual(rig({ offsetYMm: 0 }), ['right', 4, null, 0, 70]);
  assert.deepEqual(rig({ place: 'left' }), ['left', 0, null, null, 67], 'another camera than the one of the device');
  assert.deepEqual(resolveCameraRig(AUTO), { ...AUTO, place: 'top' });
  assert.deepEqual(resolveCameraRig(PRESETS['tablet-stand'].camera, device).besideMm, 4);
});

test('the engine puts the eyes where the camera of its device is, on a screen of its size', () => {
  const engine = new WindowBoxEngine({ store: new ConfigStore({ initial: { tracking: { mode: 'camera' }, screen: { tiltMode: 'fixed' } } }) });
  const device = ipad(834, 1210), eye = { x: 0, y: 0, z: 400 };
  engine.setDetectedDevice(device);
  assert.equal(engine.detectedDevice, device);
  assert.deepEqual(engine.screenSize(), { widthMm: device.widthMm, heightMm: device.heightMm }, 'before the first picture');
  engine.frame({ nowMs: 0, viewportWidthPx: 1210, viewportHeightPx: 834 });
  close(engine.screenSize().widthMm, device.heightMm, 1e-9, 'in landscape');
  engine.pushCameraEyes({ rightEyeCamMm: eye, leftEyeCamMm: eye, timestampMs: 1, screenOrientationAngle: 90, pictureUpright: true });
  closeVec(engine.frame({ nowMs: 2 }).rawEye!, [-9, device.widthMm / 2 + 4, 400], 1e-9);
  // The bars of a browser take from the height and leave the width as it is.
  engine.frame({ nowMs: 3, viewportWidthPx: 834, viewportHeightPx: 1110 });
  close(engine.screenSize().widthMm, device.widthMm, 1e-9);
  close(engine.screenSize().heightMm, device.heightMm * 1110 / 1210, 1e-9);
  engine.setMeasuredScreenSize(100, 120);
  assert.equal(engine.screenSize().heightMm, 120);
  engine.config.update({ screen: { sizeMode: 'manual', widthMm: 200, heightMm: 300 } });
  assert.deepEqual(engine.screenSize(), { widthMm: 200, heightMm: 300 });
  engine.dispose();
});

test('a wide strip on an upright device is as wide as its screen once the gyroscope tells how it is held', () => {
  const engine = new WindowBoxEngine(), device = iphone(393, 852), strip = { viewportWidthPx: 393, viewportHeightPx: 200 };
  engine.setDetectedDevice(device);
  engine.pushGyro({ alpha: 0, beta: 60, gamma: 0, timestampMs: 0, screenOrientationAngle: 0 });
  engine.frame({ nowMs: 1, ...strip });
  close(engine.screenSize().widthMm, device.widthMm, 1e-9, 'upright');
  engine.pushGyro({ alpha: 0, beta: 0, gamma: -60, timestampMs: 20, screenOrientationAngle: 90 });
  engine.frame({ nowMs: 21, viewportWidthPx: 852, viewportHeightPx: 200 });
  close(engine.screenSize().widthMm, device.heightMm, 1e-9, 'in landscape');
  engine.dispose();
});

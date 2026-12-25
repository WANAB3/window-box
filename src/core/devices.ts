import { dimensionsFromDiagonal, MM_PER_INCH } from './config.js';
import type { CameraPlace } from './types.js';

/** A place that is known, not left to the device. */
export type ResolvedCameraPlace = Exclude<CameraPlace, 'auto'>;

/** A device whose screen and front camera are known. Lengths hold in its natural orientation (`ScreenOrientationAngle` 0). */
export type DetectedDeviceProfile = {
  id: string;
  name: string;
  kind: 'phone' | 'tablet' | 'desktop' | 'unknown';
  /**
   * - `'exact'`: the signals fit one device, or several with the same screen and camera.
   * - `'ambiguous'`: they also fit devices with another screen or camera; the notes say which.
   * - `'heuristic'`: an unknown device, taken for a usual one of its kind.
   */
  confidence: 'exact' | 'ambiguous' | 'heuristic';
  /** Of the whole screen. */
  widthMm: number;
  heightMm: number;
  /** As in `CameraRigConfig`, around the whole screen. */
  camera: {
    place: ResolvedCameraPlace;
    besideMm: number;
    offsetXMm: number | null;
    offsetYMm: number | null;
    fovDeg: number;
  };
  noteJa?: string;
  noteEn?: string;
};

/** What tells one device from another. All of it is optional; a browser and a native app know different parts. */
export type DeviceSignals = {
  /** Apple's hardware identifier, which only a native host knows, such as `'iPhone17,1'`. */
  appleMachineId?: string;
  /** Android's `Build.MODEL` or the model of the UA client hints, such as `'Pixel 9 Pro'` or `'SM-S928B'`. */
  model?: string;
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  /** The whole screen in CSS pixels, points or dp, in any orientation. */
  screenWidthPt?: number;
  screenHeightPt?: number;
  devicePixelRatio?: number;
  /** The safe area above the page of the upright device: about 59 to 62 with a Dynamic Island, 44 to 50 with a notch. */
  safeAreaTopPx?: number;
  naturalOrientation?: 'portrait' | 'landscape';
  /** `MediaStreamTrack.label` of the open front camera. */
  cameraTrackLabel?: string;
  /** What the display can do. Safari draws 60 pictures a second on faster ones too, so 60 from there says nothing. */
  refreshHz?: number;
};

type Camera = DetectedDeviceProfile['camera'];

// Usual for the 4:3 video of front cameras; the presets for phones and tablets say the same.
const FRONT_FOV_DEG = 70;
// From this many dp on, Android calls a device a tablet. No iPhone is as wide, and no iPad narrower.
const TABLET_FROM_PT = 600;

const camera = (place: ResolvedCameraPlace, besideMm: number, offsetYMm: number | null = null): Camera =>
  ({ place, besideMm, offsetXMm: null, offsetYMm, fovDeg: FRONT_FOV_DEG });

// ---- Apple ----

type AppleScreen = {
  id: string;
  name: string;
  /** `screen.width` and `screen.height` in portrait. */
  points: readonly [number, number];
  dpr: number;
  /** Of the panel, on which the mini and the 8 Plus draw their larger picture smaller. */
  pixels: readonly [number, number];
  ppi: number;
  camera: Camera;
  /** The numbers behind `iPhone` or `iPad` in the hardware identifier, by the name of the model. */
  machines: Readonly<Record<string, string>>;
};

// Densities from Apple's technical specifications, places of the lens from its dimensional drawings
// (developer.apple.com/accessories), within a centimetre.
const ISLAND = camera('top', -6), NOTCH = camera('top', -5), SMALL_NOTCH = camera('top', -4.5);
// Beside the long edge that is on the right in portrait, 9 mm above its middle.
const LONG_EDGE = camera('right', 4, 9);

const IPHONES: readonly AppleScreen[] = [
  {
    id: 'iphone-4.7', name: 'iPhone SE (2nd / 3rd gen) / 8', points: [375, 667], dpr: 2, pixels: [750, 1334], ppi: 326, camera: camera('top', 7),
    machines: { 'iPhone 6s': '8,1', 'iPhone 7': '9,1 9,3', 'iPhone 8': '10,1 10,4', 'iPhone SE (2nd gen)': '12,8', 'iPhone SE (3rd gen)': '14,6' },
  },
  {
    id: 'iphone-5.5', name: 'iPhone 8 Plus', points: [414, 736], dpr: 3, pixels: [1080, 1920], ppi: 401, camera: camera('top', 8),
    machines: { 'iPhone 6s Plus': '8,2', 'iPhone 7 Plus': '9,2 9,4', 'iPhone 8 Plus': '10,2 10,5' },
  },
  {
    id: 'iphone-5.8', name: 'iPhone X / XS / 11 Pro', points: [375, 812], dpr: 3, pixels: [1125, 2436], ppi: 458, camera: SMALL_NOTCH,
    machines: { 'iPhone X': '10,3 10,6', 'iPhone XS': '11,2', 'iPhone 11 Pro': '12,3' },
  },
  {
    id: 'iphone-mini', name: 'iPhone 12 mini / 13 mini', points: [375, 812], dpr: 3, pixels: [1080, 2340], ppi: 476, camera: SMALL_NOTCH,
    machines: { 'iPhone 12 mini': '13,1', 'iPhone 13 mini': '14,4' },
  },
  {
    id: 'iphone-6.1-lcd', name: 'iPhone XR / 11', points: [414, 896], dpr: 2, pixels: [828, 1792], ppi: 326, camera: NOTCH,
    machines: { 'iPhone XR': '11,8', 'iPhone 11': '12,1' },
  },
  {
    id: 'iphone-6.5', name: 'iPhone XS Max / 11 Pro Max', points: [414, 896], dpr: 3, pixels: [1242, 2688], ppi: 458, camera: NOTCH,
    machines: { 'iPhone XS Max': '11,4 11,6', 'iPhone 11 Pro Max': '12,5' },
  },
  {
    id: 'iphone-6.1-notch', name: 'iPhone 12 / 13 / 14 / 16e', points: [390, 844], dpr: 3, pixels: [1170, 2532], ppi: 460, camera: NOTCH,
    machines: { 'iPhone 12': '13,2', 'iPhone 12 Pro': '13,3', 'iPhone 13': '14,5', 'iPhone 13 Pro': '14,2', 'iPhone 14': '14,7', 'iPhone 16e': '17,5' },
  },
  {
    id: 'iphone-6.7-notch', name: 'iPhone 12 Pro Max / 13 Pro Max / 14 Plus', points: [428, 926], dpr: 3, pixels: [1284, 2778], ppi: 458, camera: NOTCH,
    machines: { 'iPhone 12 Pro Max': '13,4', 'iPhone 13 Pro Max': '14,3', 'iPhone 14 Plus': '14,8' },
  },
  {
    id: 'iphone-6.1', name: 'iPhone 14 Pro / 15 / 15 Pro / 16', points: [393, 852], dpr: 3, pixels: [1179, 2556], ppi: 460, camera: ISLAND,
    machines: { 'iPhone 14 Pro': '15,2', 'iPhone 15': '15,4', 'iPhone 15 Pro': '16,1', 'iPhone 16': '17,3' },
  },
  {
    id: 'iphone-6.7', name: 'iPhone 14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus', points: [430, 932], dpr: 3, pixels: [1290, 2796], ppi: 460, camera: ISLAND,
    machines: { 'iPhone 14 Pro Max': '15,3', 'iPhone 15 Plus': '15,5', 'iPhone 15 Pro Max': '16,2', 'iPhone 16 Plus': '17,4' },
  },
  {
    id: 'iphone-6.3', name: 'iPhone 16 Pro / 17 / 17 Pro', points: [402, 874], dpr: 3, pixels: [1206, 2622], ppi: 460, camera: ISLAND,
    machines: { 'iPhone 16 Pro': '17,1', 'iPhone 17 Pro': '18,1', 'iPhone 17': '18,3' },
  },
  {
    id: 'iphone-6.9', name: 'iPhone 16 Pro Max / 17 Pro Max', points: [440, 956], dpr: 3, pixels: [1320, 2868], ppi: 460, camera: ISLAND,
    machines: { 'iPhone 16 Pro Max': '17,2', 'iPhone 17 Pro Max': '18,2' },
  },
  {
    id: 'iphone-air', name: 'iPhone Air', points: [420, 912], dpr: 3, pixels: [1260, 2736], ppi: 460, camera: ISLAND,
    machines: { 'iPhone Air': '18,4' },
  },
];

const IPADS: readonly AppleScreen[] = [
  {
    id: 'ipad-mini-8.3', name: 'iPad mini (6th gen / A17 Pro)', points: [744, 1133], dpr: 2, pixels: [1488, 2266], ppi: 326, camera: camera('top', 5),
    machines: { 'iPad mini (6th gen)': '14,1 14,2', 'iPad mini (A17 Pro)': '16,1 16,2' },
  },
  {
    id: 'ipad-9.7', name: 'iPad (up to 6th gen)', points: [768, 1024], dpr: 2, pixels: [1536, 2048], ppi: 264, camera: camera('top', 9),
    machines: { 'iPad Air 2': '5,3 5,4', 'iPad Pro 9.7"': '6,3 6,4', 'iPad (5th gen)': '6,11 6,12', 'iPad (6th gen)': '7,5 7,6' },
  },
  {
    id: 'ipad-mini-7.9', name: 'iPad mini (5th gen)', points: [768, 1024], dpr: 2, pixels: [1536, 2048], ppi: 326, camera: camera('top', 9),
    machines: { 'iPad mini 4': '5,1 5,2', 'iPad mini (5th gen)': '11,1 11,2' },
  },
  {
    id: 'ipad-10.2', name: 'iPad (7th–9th gen)', points: [810, 1080], dpr: 2, pixels: [1620, 2160], ppi: 264, camera: camera('top', 9),
    machines: { 'iPad (7th gen)': '7,11 7,12', 'iPad (8th gen)': '11,6 11,7', 'iPad (9th gen)': '12,1 12,2' },
  },
  {
    id: 'ipad-10.5', name: 'iPad Air (3rd gen) / iPad Pro 10.5"', points: [834, 1112], dpr: 2, pixels: [1668, 2224], ppi: 264, camera: camera('top', 8),
    machines: { 'iPad Pro 10.5"': '7,3 7,4', 'iPad Air (3rd gen)': '11,3 11,4' },
  },
  {
    id: 'ipad-pro-11', name: 'iPad Pro 11" (1st–4th gen)', points: [834, 1194], dpr: 2, pixels: [1668, 2388], ppi: 264, camera: camera('top', 5),
    machines: {
      'iPad Pro 11" (1st gen)': '8,1 8,2 8,3 8,4', 'iPad Pro 11" (2nd gen)': '8,9 8,10', 'iPad Pro 11" (M1)': '13,4 13,5 13,6 13,7', 'iPad Pro 11" (M2)': '14,3 14,4',
    },
  },
  {
    id: 'ipad-pro-11-long-edge', name: 'iPad Pro 11" (M4 / M5)', points: [834, 1210], dpr: 2, pixels: [1668, 2420], ppi: 264, camera: LONG_EDGE,
    machines: { 'iPad Pro 11" (M4)': '16,3 16,4', 'iPad Pro 11" (M5)': '17,1 17,2' },
  },
  {
    id: 'ipad-pro-13-long-edge', name: 'iPad Pro 13" (M4 / M5)', points: [1032, 1376], dpr: 2, pixels: [2064, 2752], ppi: 264, camera: LONG_EDGE,
    machines: { 'iPad Pro 13" (M4)': '16,5 16,6', 'iPad Pro 13" (M5)': '17,3 17,4' },
  },
  {
    id: 'ipad-10.9', name: 'iPad (10th gen / A16)', points: [820, 1180], dpr: 2, pixels: [1640, 2360], ppi: 264, camera: camera('right', 5),
    machines: { 'iPad (10th gen)': '13,18 13,19', 'iPad (A16)': '15,7 15,8' },
  },
  {
    id: 'ipad-air-11-long-edge', name: 'iPad Air 11" (M2 / M3)', points: [820, 1180], dpr: 2, pixels: [1640, 2360], ppi: 264, camera: LONG_EDGE,
    machines: { 'iPad Air 11" (M2)': '14,8 14,9', 'iPad Air 11" (M3)': '15,3 15,4' },
  },
  {
    id: 'ipad-air-10.9', name: 'iPad Air (4th / 5th gen)', points: [820, 1180], dpr: 2, pixels: [1640, 2360], ppi: 264, camera: camera('top', 5),
    machines: { 'iPad Air (4th gen)': '13,1 13,2', 'iPad Air (5th gen)': '13,16 13,17' },
  },
  {
    id: 'ipad-pro-12.9', name: 'iPad Pro 12.9"', points: [1024, 1366], dpr: 2, pixels: [2048, 2732], ppi: 264, camera: camera('top', 5),
    machines: {
      'iPad Pro 12.9" (1st gen)': '6,7 6,8', 'iPad Pro 12.9" (2nd gen)': '7,1 7,2', 'iPad Pro 12.9" (3rd gen)': '8,5 8,6 8,7 8,8',
      'iPad Pro 12.9" (4th gen)': '8,11 8,12', 'iPad Pro 12.9" (M1)': '13,8 13,9 13,10 13,11', 'iPad Pro 12.9" (M2)': '14,5 14,6',
    },
  },
  {
    id: 'ipad-air-13-long-edge', name: 'iPad Air 13" (M2 / M3)', points: [1024, 1366], dpr: 2, pixels: [2048, 2732], ppi: 264, camera: LONG_EDGE,
    machines: { 'iPad Air 13" (M2)': '14,10 14,11', 'iPad Air 13" (M3)': '15,5 15,6' },
  },
];

function appleProfile({ id, name, pixels: [width, height], ppi, camera }: AppleScreen, changes: Partial<DetectedDeviceProfile> = {}): DetectedDeviceProfile {
  const kind = id.startsWith('ipad') ? 'tablet' : 'phone';
  return { id, name, kind, confidence: 'exact', widthMm: width * MM_PER_INCH / ppi, heightMm: height * MM_PER_INCH / ppi, camera: { ...camera }, ...changes };
}

const APPLE_MACHINE = /^(iPhone|iPad)(\d+,\d+)$/i;

function matchAppleMachine(machineId: string): DetectedDeviceProfile | null {
  const [, family, number] = machineId.trim().match(APPLE_MACHINE) ?? [];
  if (!family || !number) return null;
  for (const screen of family.toLowerCase() === 'ipad' ? IPADS : IPHONES) {
    const name = Object.keys(screen.machines).find(model => screen.machines[model]!.split(' ').includes(number));
    if (name) return appleProfile(screen, { name });
  }
  return null;
}

type Note = Pick<DetectedDeviceProfile, 'confidence' | 'noteJa' | 'noteEn'>;
const ambiguous = (noteJa: string, noteEn: string): Note => ({ confidence: 'ambiguous', noteJa, noteEn });
const EDGE_NOTE = ambiguous(
  '同じ画面サイズに、カメラが短辺の機種と長辺の機種があります。違っていたら位置を選んでください。',
  'Devices with this screen have the camera at the short or at the long edge. Choose the position if this one is wrong.',
);

/**
 * The edge that the open camera tells: `'long'`, `'short'`, or null without a label or with one that any iPad may give,
 * such as "Front Camera" and "Front Ultra Wide Camera".
 */
function edgeFromLabel(label = ''): 'long' | 'short' | null {
  if (/landscape|横向き/i.test(label)) return 'long';
  return /facetime\s*hd/i.test(label) ? 'short' : null;
}

/** Chooses among devices whose screens look the same to a page. */
function settle(screens: readonly AppleScreen[], { safeAreaTopPx = 0, cameraTrackLabel, refreshHz = 0 }: DeviceSignals): DetectedDeviceProfile {
  const [first] = screens, named = (id: string) => screens.find(screen => screen.id === id)!, edge = edgeFromLabel(cameraTrackLabel);
  switch (screens.length > 1 && `${first!.points}@${first!.dpr}`) {
    case '375,812@3':
      if (safeAreaTopPx >= 48) return appleProfile(named('iphone-mini'));
      return appleProfile(named('iphone-5.8'), safeAreaTopPx > 0 ? {} : ambiguous(
        'iPhone 12 mini / 13 mini の可能性もあります。その場合、画面は約 8% 小さくなります。',
        'It may also be an iPhone 12 mini or 13 mini, whose screen is about 8% smaller.',
      ));
    case '768,1024@2':
      return appleProfile(named('ipad-9.7'), ambiguous(
        'iPad mini（第5世代まで）の可能性もあります。その場合、画面は対角 7.9 インチです。',
        'It may also be an iPad mini (up to the 5th gen), whose screen measures 7.9 inches.',
      ));
    case '820,1180@2': {
      // The Air 4 is the only one with the older camera of 7 megapixels.
      if (edge === 'short') return appleProfile(named('ipad-air-10.9'));
      const plain = named('ipad-10.9'), air = named('ipad-air-11-long-edge');
      // Half-way between the two, which are 9 mm apart along the edge.
      return appleProfile(plain, { name: `${plain.name} / ${air.name}`, camera: camera('right', 4.5, 4.5), ...edge ? {} : EDGE_NOTE });
    }
    case '1024,1366@2': {
      const long = edge === 'long' || refreshHz > 0 && refreshHz < 75;
      return appleProfile(named(long ? 'ipad-air-13-long-edge' : 'ipad-pro-12.9'), long || refreshHz >= 90 ? {} : EDGE_NOTE);
    }
    default: return appleProfile(first!);
  }
}

// Of the panels that "More Space" draws more points on, and of the largest iPad there is.
const IPAD_11_MM = { widthMm: 160, heightMm: 230 }, IPAD_13_MM = { widthMm: 198, heightMm: 264 }, LARGEST_IPAD_MM = { widthMm: 199, heightMm: 265 };

/**
 * The size of an iPad whose points are in no table. "More Space" shows up to 1192 by 1590 of them on the panel of
 * 12.9 inches and up to 970 by 1389 on that of 11, so that many do not tell the size at the usual density, but their shape does.
 */
function unknownIpadSize(short: number, long: number, mmPerPt: number): { widthMm: number; heightMm: number } {
  if (short / long > 0.72 && long > 1400) return IPAD_13_MM;
  if (long > 1150) return IPAD_11_MM;
  const scale = Math.min(mmPerPt, LARGEST_IPAD_MM.widthMm / short, LARGEST_IPAD_MM.heightMm / long);
  return { widthMm: short * scale, heightMm: long * scale };
}

function matchAppleScreen(signals: DeviceSignals, [short, long]: readonly [number, number]): DetectedDeviceProfile {
  const { userAgent = '', appleMachineId = '', devicePixelRatio: dpr } = signals;
  const phone = /iPhone|iPod/.test(userAgent + appleMachineId) || short < TABLET_FROM_PT;
  const screens = (phone ? IPHONES : IPADS).filter(screen => screen.points[0] === short && screen.points[1] === long && (dpr ?? screen.dpr) === screen.dpr);
  if (screens.length) return settle(screens, signals);
  // Every iPhone with two pixels to a point has had an LCD of 326 ppi.
  const density = dpr ?? (phone ? 3 : 2), mm = density * MM_PER_INCH / (!phone ? 264 : density === 2 ? 326 : 460);
  return {
    id: phone ? 'iphone' : 'ipad', name: phone ? 'iPhone' : 'iPad', kind: phone ? 'phone' : 'tablet', confidence: 'heuristic',
    ...phone ? { widthMm: short * mm, heightMm: long * mm } : unknownIpadSize(short, long, mm),
    // Every iPad since 2024 but the mini has the camera at the long edge.
    camera: { ...phone ? NOTCH : LONG_EDGE },
  };
}

// ---- Android ----

type AndroidFamily = {
  model: RegExp;
  id: string;
  /** Goes before the model. */
  maker?: string;
  kind?: 'phone' | 'tablet';
  /** Of phones; tablets have it at the long edge. */
  camera?: Camera;
  /** The names and diagonals of its models, by the beginning of their numbers. */
  sizes?: Readonly<Record<string, readonly [name: string, inches: number]>>;
};

const PUNCH_HOLE = camera('top', -4), CORNER_HOLE = camera('top-left', -6);

const ANDROID_FAMILIES: readonly AndroidFamily[] = [
  { model: /^Pixel Tablet/, id: 'pixel-tablet', kind: 'tablet', sizes: { 'Pixel Tablet': ['Pixel Tablet', 10.95] } },
  {
    model: /^Pixel (4a|5)/, id: 'pixel-corner', camera: CORNER_HOLE,
    sizes: { 'Pixel 4a (5G)': ['Pixel 4a (5G)', 6.2], 'Pixel 4a': ['Pixel 4a', 5.8], 'Pixel 5a': ['Pixel 5a', 6.34], 'Pixel 5': ['Pixel 5', 6] },
  },
  // The first that fits counts, so a longer name comes before its beginning. The inner screens of the Folds are left out.
  { model: /^Pixel.*Fold/, id: 'pixel-fold' },
  {
    model: /^Pixel ([6-9]|10)/, id: 'pixel', camera: PUNCH_HOLE,
    sizes: {
      'Pixel 6a': ['Pixel 6a', 6.1], 'Pixel 6 Pro': ['Pixel 6 Pro', 6.7], 'Pixel 6': ['Pixel 6', 6.4],
      'Pixel 7a': ['Pixel 7a', 6.1], 'Pixel 7 Pro': ['Pixel 7 Pro', 6.7], 'Pixel 7': ['Pixel 7', 6.3],
      'Pixel 8a': ['Pixel 8a', 6.1], 'Pixel 8 Pro': ['Pixel 8 Pro', 6.7], 'Pixel 8': ['Pixel 8', 6.2],
      'Pixel 9a': ['Pixel 9a', 6.3], 'Pixel 9 Pro XL': ['Pixel 9 Pro XL', 6.8], 'Pixel 9 Pro': ['Pixel 9 Pro', 6.3], 'Pixel 9': ['Pixel 9', 6.3],
      'Pixel 10 Pro XL': ['Pixel 10 Pro XL', 6.8], 'Pixel 10 Pro': ['Pixel 10 Pro', 6.3], 'Pixel 10': ['Pixel 10', 6.3],
    },
  },
  {
    model: /^SM-(S[79]\d|G99|A5)/, id: 'galaxy', maker: 'Galaxy', camera: PUNCH_HOLE,
    sizes: {
      'SM-G990': ['Galaxy S21 FE', 6.4], 'SM-G991': ['Galaxy S21', 6.2], 'SM-G996': ['Galaxy S21+', 6.7], 'SM-G998': ['Galaxy S21 Ultra', 6.8],
      'SM-S901': ['Galaxy S22', 6.1], 'SM-S906': ['Galaxy S22+', 6.6], 'SM-S908': ['Galaxy S22 Ultra', 6.8],
      'SM-S911': ['Galaxy S23', 6.1], 'SM-S916': ['Galaxy S23+', 6.6], 'SM-S918': ['Galaxy S23 Ultra', 6.8], 'SM-S711': ['Galaxy S23 FE', 6.4],
      'SM-S921': ['Galaxy S24', 6.2], 'SM-S926': ['Galaxy S24+', 6.7], 'SM-S928': ['Galaxy S24 Ultra', 6.8], 'SM-S721': ['Galaxy S24 FE', 6.7],
      'SM-S931': ['Galaxy S25', 6.2], 'SM-S936': ['Galaxy S25+', 6.7], 'SM-S937': ['Galaxy S25 Edge', 6.7], 'SM-S938': ['Galaxy S25 Ultra', 6.9],
    },
  },
  {
    model: /^SM-(X[25789]|T)/, id: 'galaxy-tab', maker: 'Galaxy Tab', kind: 'tablet',
    sizes: {
      'SM-T87': ['Galaxy Tab S7', 11], 'SM-T97': ['Galaxy Tab S7+', 12.4],
      'SM-X70': ['Galaxy Tab S8', 11], 'SM-X80': ['Galaxy Tab S8+', 12.4], 'SM-X90': ['Galaxy Tab S8 Ultra', 14.6],
      'SM-X71': ['Galaxy Tab S9', 11], 'SM-X81': ['Galaxy Tab S9+', 12.4], 'SM-X91': ['Galaxy Tab S9 Ultra', 14.6],
      'SM-X82': ['Galaxy Tab S10+', 12.4], 'SM-X92': ['Galaxy Tab S10 Ultra', 14.6],
    },
  },
  {
    model: /^(A063|Nothing Phone \(1\))/, id: 'nothing-phone-1', camera: CORNER_HOLE,
    sizes: { A063: ['Nothing Phone (1)', 6.55], Nothing: ['Nothing Phone (1)', 6.55] },
  },
  { model: /^(A065|A142|A024|A059|Nothing)/, id: 'nothing-phone', maker: 'Nothing Phone', camera: PUNCH_HOLE },
  { model: /^(XQ-|SO-|SOG|Xperia)/, id: 'xperia', maker: 'Xperia', camera: camera('top', 3) },
  { model: /^(SH-|SHG|AQUOS)/, id: 'aquos', maker: 'AQUOS', camera: PUNCH_HOLE },
  // OnePlus 8, 8T, 9 and 10 Pro.
  { model: /^(IN20|KB20|LE21|NE22)/, id: 'oneplus-corner', maker: 'OnePlus', camera: CORNER_HOLE },
];

/** What the user agent calls the device. Newer browsers write "K" for all of them. */
function modelFromUserAgent(userAgent = ''): string {
  const model = userAgent.match(/Android [^;)]*;\s*(?:[a-z]{2}-[A-Za-z]{2};\s*)?([^;)]+?)(?:\s+Build\/[^;)]*)?(?:;\s*wv)?\)/)?.[1] ?? '';
  return model === 'K' ? '' : model;
}

function matchAndroid(signals: DeviceSignals, model: string, screen: readonly [number, number] | null): DetectedDeviceProfile | null {
  const family = ANDROID_FAMILIES.find(({ model: pattern }) => pattern.test(model));
  const landscape = signals.naturalOrientation ? signals.naturalOrientation === 'landscape' : family?.id === 'pixel-tablet';
  const kind = family?.kind ?? (landscape || screen && screen[0] >= TABLET_FROM_PT ? 'tablet' : 'phone');
  const known = Object.entries(family?.sizes ?? {}).find(([prefix]) => model.startsWith(prefix))?.[1];
  if (!known && !screen) return null;
  // The person may scale the screen, which changes how many dp it has but not their shape.
  const [short, long] = screen ?? (kind === 'tablet' ? [10, 16] : [9, 20]), pxPerMm = kind === 'tablet' ? 5.2 : 6.3;
  const upright = known ? dimensionsFromDiagonal(known[1], short, long) : { widthMm: short / pxPerMm, heightMm: long / pxPerMm };
  const maker = family?.maker && !model.startsWith(family.maker) ? `${family.maker} ` : '';
  return {
    id: family?.id ?? `android-${kind}`,
    name: known?.[0] ?? (model ? maker + model : kind === 'tablet' ? 'Android tablet' : 'Android phone'),
    kind, confidence: known ? 'exact' : 'heuristic',
    widthMm: landscape ? upright.heightMm : upright.widthMm, heightMm: landscape ? upright.widthMm : upright.heightMm,
    camera: kind === 'phone' ? { ...family?.camera ?? PUNCH_HOLE }
      // The long edge is the upper one of a device that is made to lie on its side, and on the right of any other.
      : camera(family?.kind === 'tablet' && !landscape ? 'right' : 'top', 5),
  };
}

// ---- All of them ----

/** The device that the signals fit, or null for one that is neither a phone nor a tablet, or of which too little is known. */
export function matchDeviceProfile(signals: DeviceSignals): DetectedDeviceProfile | null {
  const { userAgent = '', maxTouchPoints = 0, screenWidthPt = 0, screenHeightPt = 0 } = signals;
  const screen = screenWidthPt > 0 && screenHeightPt > 0
    ? [Math.min(screenWidthPt, screenHeightPt), Math.max(screenWidthPt, screenHeightPt)] as const : null;
  // Hosts on iOS may put the identifier, or the "iPad" of `UIDevice.model`, where Android has its model.
  const told = signals.model?.trim() ?? '', appleMachineId = signals.appleMachineId || (APPLE_MACHINE.test(told) ? told : '');
  const machine = matchAppleMachine(appleMachineId);
  if (machine) return machine;
  // An iPad says that it is a Mac, which has no touch screen.
  if (/^(iPhone|iPad)/.test(appleMachineId) || /^(iPhone|iPad|iPod)/i.test(told) || /iPhone|iPad|iPod/.test(userAgent) || /Macintosh/.test(userAgent) && maxTouchPoints >= 5) {
    return screen && matchAppleScreen(signals, screen);
  }
  const model = (told || modelFromUserAgent(userAgent)).replace(/^SAMSUNG /, '');
  return model || /Android/.test(userAgent) || signals.platform === 'Android' ? matchAndroid(signals, model, screen) : null;
}

/** How many CSS pixels, points or dp of its whole screen make a millimetre on that device. */
export function pxPerMmOf({ widthMm, heightMm }: DetectedDeviceProfile, screenWidthPt: number, screenHeightPt: number): number {
  return Math.max(screenWidthPt, screenHeightPt) / Math.max(widthMm, heightMm);
}

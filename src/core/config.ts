import type {
  ConfigFieldDescriptor, ConfigOption, ConfigPath, ConfigPresetName, ConfigValue, DeepPartial, StorageAdapter,
  ScreenConfig, WindowBoxConfig,
} from './types.js';

export const MM_PER_INCH = 25.4;

export const DEFAULT_CONFIG: WindowBoxConfig = freeze({
  camera: { place: 'auto', base: 'auto', mountFrame: 'screen', besideMm: 0, offsetXMm: null, offsetYMm: null, fovDeg: 67, mirror: false },
  screen: { sizeMode: 'auto', widthMm: 344, heightMm: 194, diagonalInches: 15.6, tiltMode: 'auto', tiltDeg: 0, maxRoomLeanDeg: 90 },
  tracking: {
    mode: 'auto', smoothing: 'balanced', easeSec: 0.3, briskMmPerSec: 60, goingMmPerSec: 110, predictionMs: 'auto',
    ipdMm: 63, gyroSensitivity: 1, gyroRecenterSec: 8, idle: 'auto',
  },
});

const option = (value: string, labelJa: string, labelEn: string): ConfigOption => ({ value, labelJa, labelEn });

/** Every setting, in the order in which a settings page shows them. Validation follows it too. */
export const CONFIG_SCHEMA: readonly ConfigFieldDescriptor[] = freeze((<Omit<ConfigFieldDescriptor, 'group' | 'defaultValue'>[]>[
  {
    path: 'camera.place', type: 'enum',
    labelJa: 'カメラの位置', labelEn: 'Camera position',
    descriptionJa: '画面から見てカメラがどこにあるか。自動ではスマートフォンやタブレットの機種から決めます。',
    descriptionEn: 'Where the camera is around the screen. Automatic knows it from the model of the phone or tablet.',
    options: [
      option('auto', '自動（機種から特定）', 'Automatic (from the device)'),
      option('top-left', '左上', 'Top left'), option('top', '上', 'Top'), option('top-right', '右上', 'Top right'),
      option('left', '左', 'Left'), option('center', '中央', 'Centre'), option('right', '右', 'Right'),
      option('bottom-left', '左下', 'Bottom left'), option('bottom', '下', 'Bottom'), option('bottom-right', '右下', 'Bottom right'),
    ],
  },
  {
    path: 'camera.base', type: 'enum',
    labelJa: 'カメラの底の向き', labelEn: 'Camera base points',
    descriptionJa: '見る人から見て、カメラの底がどちらを向いているか。自動では端末の持ち方に合わせます。',
    descriptionEn: 'Where the bottom of the camera points as you see it. Automatic follows how the device is held.',
    options: [
      option('auto', '自動', 'Automatic'), option('down', '下', 'Down'), option('left', '左', 'Left'),
      option('up', '上', 'Up'), option('right', '右', 'Right'),
    ],
  },
  {
    path: 'camera.mountFrame', type: 'enum',
    labelJa: 'カメラの固定先', labelEn: 'Camera is fixed to',
    descriptionJa: '画面を傾けたとき、カメラも一緒に傾くか、机に水平なままか。',
    descriptionEn: 'Whether the camera tilts with the screen or stays level on the desk.',
    options: [option('screen', '画面と一体', 'The screen'), option('level', '机に水平', 'The desk (level)')],
  },
  {
    path: 'camera.besideMm', type: 'number', min: -50, max: 500, step: 1, unit: 'mm',
    labelJa: '画面の端からカメラまで', labelEn: 'Distance from the screen edge',
    descriptionJa: '画面の端からレンズまでの距離。画面の内側にあるときはマイナス。',
    descriptionEn: 'From the edge of the screen to the lens. Negative when the lens is inside the screen.',
  },
  {
    path: 'camera.offsetXMm', type: 'number', min: -2000, max: 2000, step: 1, unit: 'mm',
    special: { value: null, labelJa: '位置から計算', labelEn: 'From the position' },
    labelJa: 'カメラの横位置', labelEn: 'Camera offset, sideways',
    descriptionJa: '画面の中心から右へ何 mm か。', descriptionEn: 'Millimetres to the right of the middle of the screen.',
  },
  {
    path: 'camera.offsetYMm', type: 'number', min: -2000, max: 2000, step: 1, unit: 'mm',
    special: { value: null, labelJa: '位置から計算', labelEn: 'From the position' },
    labelJa: 'カメラの縦位置', labelEn: 'Camera offset, upwards',
    descriptionJa: '画面の中心から上へ何 mm か。', descriptionEn: 'Millimetres above the middle of the screen.',
  },
  {
    path: 'camera.fovDeg', type: 'number', min: 20, max: 150, step: 0.5, unit: '°',
    labelJa: 'カメラの画角', labelEn: 'Camera field of view',
    descriptionJa: '映像の長い辺の画角。顔までの距離の計算に使います。',
    descriptionEn: 'What the longer side of the picture sees. The distance of the face depends on it.',
  },
  {
    path: 'camera.mirror', type: 'boolean',
    labelJa: '左右反転したカメラ', labelEn: 'Mirrored camera',
    descriptionJa: 'カメラの映像が鏡のように左右反転しているときにオン。',
    descriptionEn: 'Turn on when the camera delivers a mirrored picture.',
  },
  {
    path: 'screen.sizeMode', type: 'enum',
    labelJa: '画面サイズの決め方', labelEn: 'Screen size from',
    descriptionJa: '画面の実際の大きさをどう決めるか。', descriptionEn: 'How the physical size of the screen is known.',
    options: [option('auto', '自動', 'Automatic'), option('diagonal', 'インチで指定', 'Diagonal'), option('manual', '幅と高さで指定', 'Width and height')],
  },
  {
    path: 'screen.widthMm', type: 'number', min: 30, max: 5000, step: 1, unit: 'mm',
    labelJa: '画面の幅', labelEn: 'Screen width',
    descriptionJa: '表示部分の実際の幅。', descriptionEn: 'The physical width of the drawn area.',
  },
  {
    path: 'screen.heightMm', type: 'number', min: 30, max: 5000, step: 1, unit: 'mm',
    labelJa: '画面の高さ', labelEn: 'Screen height',
    descriptionJa: '表示部分の実際の高さ。', descriptionEn: 'The physical height of the drawn area.',
  },
  {
    path: 'screen.diagonalInches', type: 'number', min: 2, max: 200, step: 0.1, unit: 'inch',
    labelJa: '画面サイズ（対角）', labelEn: 'Screen diagonal',
    descriptionJa: '表示部分の対角の長さ。', descriptionEn: 'The diagonal of the drawn area.',
  },
  {
    path: 'screen.tiltMode', type: 'enum',
    labelJa: '画面の角度モード', labelEn: 'Screen angle from',
    descriptionJa: '自動ではジャイロで測り、測れないときは下の角度を使います。',
    descriptionEn: 'Automatic measures it with the gyroscope and uses the angle below when it cannot.',
    options: [option('auto', '自動（ジャイロ）', 'Automatic (gyroscope)'), option('fixed', '固定', 'Fixed')],
  },
  {
    path: 'screen.tiltDeg', type: 'number', min: 0, max: 90, step: 1, unit: '°',
    labelJa: '画面の角度', labelEn: 'Screen angle',
    descriptionJa: '0° は垂直、90° は机に水平に寝かせた状態。', descriptionEn: '0° is upright, 90° lies flat on a table.',
  },
  {
    path: 'screen.maxRoomLeanDeg', type: 'number', min: 0, max: 90, step: 1, unit: '°',
    labelJa: '部屋を水平に保つ角度', labelEn: 'Keep the room level up to',
    descriptionJa: '90° ならテーブルに寝かせても部屋は水平のままで、上から箱を覗き込む見え方になります。画面の傾きがこの角度を超えると、部屋も画面と一緒に傾きます。',
    descriptionEn: 'At 90° the room stays level even on a table, where you look into the box from above. When the screen leans further than this, the room leans with it.',
  },
  {
    path: 'tracking.mode', type: 'enum',
    labelJa: 'トラッキング方式', labelEn: 'Tracking',
    descriptionJa: '目の位置を何で知るか。', descriptionEn: 'What tells where your eyes are.',
    options: [
      option('auto', '自動', 'Automatic'), option('camera+gyro', 'カメラ＋ジャイロ', 'Camera and gyroscope'),
      option('camera', 'カメラ', 'Camera'), option('gyro', 'ジャイロ', 'Gyroscope'),
      option('external', '外部入力', 'External'), option('pointer', 'マウス・ペン', 'Mouse or pen'), option('off', 'オフ', 'Off'),
    ],
  },
  {
    path: 'tracking.smoothing', type: 'enum',
    labelJa: 'ブレ補正', labelEn: 'Smoothing',
    descriptionJa: 'くっきりは素早く追従し、なめらかは揺れを強く抑えます。',
    descriptionEn: 'Crisp follows quickly, smooth holds the picture still.',
    options: [option('crisp', 'くっきり', 'Crisp'), option('balanced', '標準', 'Balanced'), option('smooth', 'なめらか', 'Smooth'), option('custom', 'カスタム', 'Custom')],
  },
  {
    path: 'tracking.easeSec', type: 'number', min: 0.01, max: 2, step: 0.01, unit: 's',
    labelJa: '追従にかける時間', labelEn: 'Easing time',
    descriptionJa: '静止しているときに追従する時間。カスタムのときだけ使います。',
    descriptionEn: 'How long the picture takes to follow a head at rest. Custom smoothing only.',
  },
  {
    path: 'tracking.briskMmPerSec', type: 'number', min: 1, max: 1000, step: 1, unit: 'mm/s',
    labelJa: '追従を速める速さ', labelEn: 'Brisk speed',
    descriptionJa: '頭がこの速さで動くと追従時間が半分になります。カスタムのときだけ使います。',
    descriptionEn: 'The head speed that halves the easing time. Custom smoothing only.',
  },
  {
    path: 'tracking.goingMmPerSec', type: 'number', min: 1, max: 1000, step: 1, unit: 'mm/s',
    labelJa: '先読みを始める速さ', labelEn: 'Foresight speed',
    descriptionJa: 'これより速い動きは行き先を予測して描きます。カスタムのときだけ使います。',
    descriptionEn: 'A faster head is drawn where it is going. Custom smoothing only.',
  },
  {
    path: 'tracking.predictionMs', type: 'number', min: 0, max: 200, step: 1, unit: 'ms',
    special: { value: 'auto', labelJa: '自動', labelEn: 'Automatic' },
    labelJa: '先読み時間', labelEn: 'Prediction',
    descriptionJa: '表示とカメラの遅れをどれだけ先読みで補うか。',
    descriptionEn: 'How much of the lag of the screen and the camera is foreseen.',
  },
  {
    path: 'tracking.ipdMm', type: 'number', min: 40, max: 80, step: 0.5, unit: 'mm',
    labelJa: '左右の目の間隔', labelEn: 'Distance between the eyes',
    descriptionJa: '顔までの距離を測る物差しになります。平均は 63 mm。',
    descriptionEn: 'The ruler for the distance of the face. 63 mm on average.',
  },
  {
    path: 'tracking.gyroSensitivity', type: 'number', min: 0, max: 3, step: 0.1, unit: '×',
    labelJa: 'ジャイロの感度', labelEn: 'Gyroscope sensitivity',
    descriptionJa: '端末を傾けたときに景色がどれだけ動くか。', descriptionEn: 'How far the view moves when the device turns.',
  },
  {
    path: 'tracking.gyroRecenterSec', type: 'number', min: 0, max: 120, step: 0.5, unit: 's',
    labelJa: '正面に戻る時間', labelEn: 'Recentering time',
    descriptionJa: '今の持ち方が正面になるまでの時間。0 で戻りません。',
    descriptionEn: 'How long until the way the device is held becomes the middle. 0 is never.',
  },
  {
    path: 'tracking.idle', type: 'enum',
    labelJa: '誰もいないとき', labelEn: 'Without a viewer',
    descriptionJa: '見ている人がいないときの視点の動き。', descriptionEn: 'What the view does when nobody is seen.',
    options: [option('auto', '自動', 'Automatic'), option('wander', 'ゆっくり動く', 'Wander'), option('still', '止まる', 'Stand still')],
  },
]).map(field => ({
  ...field,
  group: field.path.split('.')[0] as ConfigFieldDescriptor['group'],
  defaultValue: configValue(DEFAULT_CONFIG, field.path),
})));

/** Whole configurations for usual devices. */
export const PRESETS: Readonly<Record<ConfigPresetName, WindowBoxConfig>> = freeze({
  'desktop-monitor': normalizeConfig({
    camera: { place: 'top', base: 'down', besideMm: 40 },
    screen: { widthMm: 531, heightMm: 299, diagonalInches: 24, tiltMode: 'fixed' },
    tracking: { mode: 'camera' },
  }),
  laptop: normalizeConfig({
    camera: { place: 'top', base: 'down', besideMm: 6 },
    screen: { widthMm: 302, heightMm: 189, diagonalInches: 14, tiltMode: 'fixed', tiltDeg: 20 },
    tracking: { mode: 'camera' },
  }),
  'phone-handheld': normalizeConfig({
    camera: { place: 'auto', base: 'auto', mountFrame: 'screen', fovDeg: 70 },
    screen: { widthMm: 65, heightMm: 141, diagonalInches: 6.1, tiltMode: 'auto', tiltDeg: 30 },
    tracking: { mode: 'camera+gyro' },
  }),
  'tablet-stand': normalizeConfig({
    camera: { place: 'auto', base: 'auto', fovDeg: 70 },
    screen: { widthMm: 163, heightMm: 227, diagonalInches: 11, tiltMode: 'auto', tiltDeg: 45 },
    tracking: { mode: 'camera+gyro' },
  }),
  'flat-table': normalizeConfig({
    camera: { place: 'auto', base: 'auto', fovDeg: 70 },
    screen: { widthMm: 163, heightMm: 227, diagonalInches: 11, tiltMode: 'fixed', tiltDeg: 90 },
    tracking: { mode: 'camera+gyro' },
  }),
});

function freeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) Object.values(value).forEach(freeze);
  return Object.freeze(value);
}

/** The size of a screen from its diagonal and the shape of its picture (16 and 9, or its pixels). */
export function dimensionsFromDiagonal(diagonalInches: number, aspectWidth: number, aspectHeight: number): { widthMm: number; heightMm: number } {
  const unit = diagonalInches * MM_PER_INCH / Math.hypot(aspectWidth, aspectHeight);
  return { widthMm: aspectWidth * unit, heightMm: aspectHeight * unit };
}

export type ScreenSizeContext = {
  /** The shape of what is drawn, in any unit. */
  aspect?: { width: number; height: number } | null;
  /** The size that a host or an input has measured. */
  measured?: { widthMm: number; heightMm: number } | null;
};

/** The physical size of the drawn area, as far as it is known. */
export function resolveScreenSize({ sizeMode, widthMm, heightMm, diagonalInches }: ScreenConfig, { aspect, measured }: ScreenSizeContext = {}): { widthMm: number; heightMm: number } {
  if (sizeMode === 'manual') return { widthMm, heightMm };
  // The window keeps the shape of what is drawn, whatever the measured size says.
  if (sizeMode === 'auto' && measured) return aspect ? { widthMm: measured.heightMm * aspect.width / aspect.height, heightMm: measured.heightMm } : { ...measured };
  const { width, height } = aspect ?? { width: widthMm, height: heightMm };
  return dimensionsFromDiagonal(sizeMode === 'diagonal' ? diagonalInches : Math.hypot(widthMm, heightMm) / MM_PER_INCH, width, height);
}

function isObject(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null; }

/** What a configuration, or anything of its shape, has at `path`. */
export function configValue(config: WindowBoxConfig, path: ConfigPath): ConfigValue;
export function configValue(config: unknown, path: ConfigPath): unknown;
export function configValue(config: unknown, path: ConfigPath): unknown {
  const [group, key] = path.split('.') as [string, string];
  const values = isObject(config) && Object.hasOwn(config, group) ? config[group] : undefined;
  return isObject(values) && Object.hasOwn(values, key) ? values[key] : undefined;
}

/** The patch that sets one setting, for a control that was drawn from the schema. */
export function configPatch(path: ConfigPath, value: ConfigValue): DeepPartial<WindowBoxConfig> {
  const [group, key] = path.split('.') as [string, string];
  return { [group]: { [key]: value } };
}

function checked(field: ConfigFieldDescriptor, value: unknown): ConfigValue | undefined {
  if (field.special && value === field.special.value) return field.special.value;
  switch (field.type) {
    case 'enum': return field.options!.find(({ value: known }) => known === value)?.value;
    case 'boolean': return typeof value === 'boolean' ? value : undefined;
    case 'number': return typeof value === 'number' && !Number.isNaN(value) ? Math.max(field.min!, Math.min(field.max!, value)) : undefined;
  }
}

/** A complete and valid configuration: numbers are clamped, and what makes no sense or is missing comes from `base`. */
export function normalizeConfig(input: unknown, base: WindowBoxConfig = DEFAULT_CONFIG): WindowBoxConfig {
  const config: Record<string, Record<string, ConfigValue>> = { camera: {}, screen: {}, tracking: {} };
  for (const field of CONFIG_SCHEMA) {
    const [group, key] = field.path.split('.') as [string, string];
    const value = checked(field, configValue(input, field.path));
    // Null is a value: "automatic".
    config[group]![key] = value === undefined ? configValue(base, field.path) : value;
  }
  return freeze(config) as unknown as WindowBoxConfig;
}

export class MemoryStorageAdapter implements StorageAdapter {
  private readonly items = new Map<string, string>();
  getItem(key: string): string | null { return this.items.get(key) ?? null; }
  setItem(key: string, value: string): void { this.items.set(key, value); }
  removeItem(key: string): void { this.items.delete(key); }
}

/** `localStorage`, or the memory of this page where it is missing, denied or full. */
export class BrowserLocalStorageAdapter implements StorageAdapter {
  private readonly memory = new MemoryStorageAdapter();
  // Reading the property alone throws where storage is denied.
  private attempt<T>(use: (storage: StorageAdapter) => T): T {
    try {
      const { localStorage } = globalThis as { localStorage?: StorageAdapter };
      if (localStorage) return use(localStorage);
    } catch { /* The memory takes over. */ }
    return use(this.memory);
  }
  getItem(key: string): string | null { return this.memory.getItem(key) ?? this.attempt(storage => storage.getItem(key)); }
  setItem(key: string, value: string): void {
    this.memory.removeItem(key);
    this.attempt(storage => storage.setItem(key, value));
  }
  removeItem(key: string): void {
    this.memory.removeItem(key);
    this.attempt(storage => storage.removeItem(key));
  }
}

export type ConfigListener = (config: WindowBoxConfig, previous: WindowBoxConfig) => void;

export type ConfigStoreOptions = {
  /** What `reset()` goes back to, on top of the defaults. */
  initial?: DeepPartial<WindowBoxConfig>;
  /** Keeps every change and restores it in the next store with the same key. */
  storage?: StorageAdapter;
  storageKey?: string;
};

/** The settings. What `get()` returns is frozen and is replaced as a whole when something changes. */
export class ConfigStore {
  private config: WindowBoxConfig;
  private readonly initial: WindowBoxConfig;
  private readonly listeners = new Set<ConfigListener>();
  private readonly storage: StorageAdapter | undefined;
  private readonly storageKey: string;

  constructor({ initial, storage, storageKey = 'window-box.config' }: ConfigStoreOptions = {}) {
    this.initial = normalizeConfig(initial);
    this.storage = storage;
    this.storageKey = storageKey;
    this.config = this.restored();
  }

  private restored(): WindowBoxConfig {
    const kept = this.storage?.getItem(this.storageKey);
    if (!kept) return this.initial;
    try {
      return normalizeConfig(JSON.parse(kept), this.initial);
    } catch (error) {
      // Somebody else wrote there. The next change replaces it.
      if (error instanceof SyntaxError) return this.initial;
      throw error;
    }
  }

  get(): WindowBoxConfig { return this.config; }

  /** Changes what `patch` names. Numbers are clamped; a value that makes no sense changes nothing. */
  update(patch: DeepPartial<WindowBoxConfig>): WindowBoxConfig { return this.replace(normalizeConfig(patch, this.config)); }

  /** Replaces every setting by those of the preset. */
  applyPreset(name: ConfigPresetName): WindowBoxConfig { return this.replace(PRESETS[name]); }

  reset(): WindowBoxConfig { return this.replace(this.initial); }

  /** Told after each change; returns what ends that. */
  subscribe(listener: ConfigListener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** What `JSON.stringify(store)` writes. */
  toJSON(): WindowBoxConfig { return this.config; }

  /** Replaces every setting by those of a JSON text or its value. Throws a `SyntaxError` when the text is not JSON. */
  fromJSON(json: unknown): WindowBoxConfig {
    return this.replace(normalizeConfig(typeof json === 'string' ? JSON.parse(json) : json, this.initial));
  }

  private replace(config: WindowBoxConfig): WindowBoxConfig {
    const previous = this.config;
    if (CONFIG_SCHEMA.every(({ path }) => configValue(previous, path) === configValue(config, path))) return previous;
    this.config = config;
    this.storage?.setItem(this.storageKey, JSON.stringify(config));
    for (const listener of [...this.listeners]) listener(config, previous);
    return config;
  }
}

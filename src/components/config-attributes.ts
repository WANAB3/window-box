import {
  CONFIG_SCHEMA, configPatch, configValue, DEFAULT_CONFIG, normalizeConfig, PRESETS, type ConfigPath, type ConfigPresetName,
  type ConfigValue, type DeepPartial, type WindowBoxConfig,
} from '../core/index.js';

const ALL_PATHS = CONFIG_SCHEMA.map(({ path }) => path);

/** The settings that each attribute decides on. The first is the one whose value it holds. */
const CONFIG_ATTRIBUTES = {
  preset: ALL_PATHS,
  mode: ['tracking.mode'],
  'camera-place': ['camera.place'],
  'camera-base': ['camera.base'],
  'camera-mount': ['camera.mountFrame'],
  'tilt-mode': ['screen.tiltMode'],
  'screen-tilt': ['screen.tiltDeg'],
  // Whoever states a size wants it to count.
  'screen-diagonal': ['screen.diagonalInches', 'screen.sizeMode'],
  'screen-width-mm': ['screen.widthMm', 'screen.sizeMode'],
  'screen-height-mm': ['screen.heightMm', 'screen.sizeMode'],
  smoothing: ['tracking.smoothing'],
} as const satisfies Record<string, readonly ConfigPath[]>;

export type ConfigAttribute = keyof typeof CONFIG_ATTRIBUTES;

export const CONFIG_ATTRIBUTE_NAMES = Object.keys(CONFIG_ATTRIBUTES) as ConfigAttribute[];

export const isConfigAttribute = (name: string): name is ConfigAttribute => Object.hasOwn(CONFIG_ATTRIBUTES, name);
export const isPresetName = (name: string | null): name is ConfigPresetName => name !== null && Object.hasOwn(PRESETS, name);

type ReadAttribute = (name: ConfigAttribute) => string | null;

function parsed(path: ConfigPath, text: string): ConfigValue {
  // `Number('')` is 0.
  return CONFIG_SCHEMA.find(field => field.path === path)!.type === 'number' ? text.trim() ? Number(text) : NaN : text;
}

/** What the attributes say, whatever order they are written in: the preset, and the others on top of it. */
export function configFromAttributes(read: ReadAttribute): WindowBoxConfig {
  const preset = read('preset');
  let config = isPresetName(preset) ? PRESETS[preset] : DEFAULT_CONFIG;
  const set = (path: ConfigPath, value: ConfigValue) => { config = normalizeConfig(configPatch(path, value), config); };
  for (const name of CONFIG_ATTRIBUTE_NAMES) {
    const text = read(name);
    if (name !== 'preset' && text !== null) set(CONFIG_ATTRIBUTES[name][0], parsed(CONFIG_ATTRIBUTES[name][0], text));
  }
  if (read('screen-width-mm') !== null && read('screen-height-mm') !== null) set('screen.sizeMode', 'manual');
  else if (read('screen-diagonal') !== null) set('screen.sizeMode', 'diagonal');
  return config;
}

/** What a change of the attribute `name` changes; settings that it says nothing about stay as they are. */
export function patchFromAttribute(name: ConfigAttribute, read: ReadAttribute): DeepPartial<WindowBoxConfig> {
  const config = configFromAttributes(read), patch: Record<string, Record<string, ConfigValue>> = {};
  for (const path of CONFIG_ATTRIBUTES[name]) {
    const [group, key] = path.split('.') as [string, string];
    (patch[group] ??= {})[key] = configValue(config, path);
  }
  return patch;
}

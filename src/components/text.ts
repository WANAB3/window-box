import { CONFIG_SCHEMA, type ConfigPath, type ConfigPresetName, type DetectedDeviceProfile, type InputSourceKind, type ResolvedCameraPlace } from '../core/index.js';
import type { Language } from './dom.js';
import type { PermissionResults, SourceError } from './window-box.js';

type Text = { ja: string; en: string };

const OWN = {
  allow: { ja: 'カメラ・ジャイロを許可', en: 'Allow camera and motion' },
  recenter: { ja: '正面をリセット', en: 'Recentre' },
  reset: { ja: '既定に戻す', en: 'Restore defaults' },
  angle: { ja: '現在の画面角度', en: 'Screen angle now' },
  idle: { ja: '待機中', en: 'Idle' },
  unbound: { ja: '未接続', en: 'Not connected' },
  failed: { ja: '許可を求められませんでした', en: 'Could not ask for permission' },
  camera: { ja: 'カメラ', en: 'Camera' },
  motion: { ja: 'ジャイロ', en: 'Motion' },
  granted: { ja: '許可されました', en: 'allowed' },
  denied: { ja: '拒否されています', en: 'denied' },
  unsupported: { ja: 'この端末では使えません', en: 'not available here' },
  'not-needed': { ja: 'いまの設定では許可は不要です', en: 'These settings need no permission' },
  input: { ja: '入力', en: 'Input' },
  detected: { ja: '自動検出', en: 'Detected' },
  broken: { ja: '使えません。もう一度お試しください', en: 'not working, please try again' },
  presets: { ja: '端末', en: 'Device' },
  'section.camera': { ja: 'カメラの位置と向き', en: 'Camera position and direction' },
  'section.screen': { ja: '画面の角度とサイズ', en: 'Screen angle and size' },
  'section.tracking': { ja: 'トラッキングとブレ補正', en: 'Tracking and smoothing' },
  advanced: { ja: '詳細設定', en: 'Advanced' },
  'preset.desktop-monitor': { ja: 'デスクトップ', en: 'Desktop' },
  'preset.laptop': { ja: 'ノートPC', en: 'Laptop' },
  'preset.phone-handheld': { ja: 'スマホ手持ち', en: 'Phone in hand' },
  'preset.tablet-stand': { ja: 'タブレット台', en: 'Tablet on a stand' },
  'preset.flat-table': { ja: '机に水平', en: 'Flat on a table' },
} satisfies Record<string, Text> & Record<`preset.${ConfigPresetName}`, Text>;

const EDGES: Record<ResolvedCameraPlace, Text> = {
  'top-left': { ja: '左上カメラ', en: 'camera at the top left' },
  top: { ja: '上辺カメラ', en: 'camera at the top edge' },
  'top-right': { ja: '右上カメラ', en: 'camera at the top right' },
  left: { ja: '左辺カメラ', en: 'camera at the left edge' },
  center: { ja: '中央カメラ', en: 'camera in the middle' },
  right: { ja: '右辺カメラ', en: 'camera at the right edge' },
  'bottom-left': { ja: '左下カメラ', en: 'camera at the bottom left' },
  bottom: { ja: '下辺カメラ', en: 'camera at the bottom edge' },
  'bottom-right': { ja: '右下カメラ', en: 'camera at the bottom right' },
};

/** One of the texts above, or of a setting its label, `path?` its description and `path=value` one of its options or its special value. */
export type TextKey = keyof typeof OWN | ConfigPath | `${ConfigPath}?` | `${ConfigPath}=${string}`;

const TEXTS = new Map<string, Text>(Object.entries(OWN));
for (const { path, labelJa, labelEn, descriptionJa, descriptionEn, options = [], special } of CONFIG_SCHEMA) {
  TEXTS.set(path, { ja: labelJa, en: labelEn });
  TEXTS.set(`${path}?`, { ja: descriptionJa, en: descriptionEn });
  if (special) TEXTS.set(`${path}=${special.value}`, { ja: special.labelJa, en: special.labelEn });
  for (const option of options) TEXTS.set(`${path}=${option.value}`, { ja: option.labelJa, en: option.labelEn });
}

export function text(key: TextKey, language: Language): string {
  const found = TEXTS.get(key);
  if (!found) throw new Error(`No text for ${key}.`);
  return found[language];
}

export const sourceText = (source: InputSourceKind, language: Language): string =>
  text(source === 'idle' ? 'idle' : `tracking.mode=${source}`, language);

/** The device and where its camera is when it is held upright. */
export function deviceText({ name, camera, noteJa, noteEn }: DetectedDeviceProfile, language: Language): string {
  const note = language === 'ja' ? noteJa : noteEn;
  return `${text('detected', language)}: ${name} — ${EDGES[camera.place][language]}${note ? ` (${note})` : ''}`;
}

/** Only what was asked for. */
export const permissionText = (results: PermissionResults, language: Language): string =>
  (['camera', 'motion'] as const).filter(sensor => results[sensor] !== 'not-needed')
    .map(sensor => `${text(sensor, language)}: ${text(results[sensor], language)}`).join(' / ') || text('not-needed', language);

export const isRefusal = (error: unknown): boolean => error instanceof Error && error.name === 'NotAllowedError';

export const failureText = ({ error, kind }: SourceError, language: Language): string =>
  `${kind ? sourceText(kind, language) : text('input', language)}: ${text(isRefusal(error) ? 'denied' : 'broken', language)}`;

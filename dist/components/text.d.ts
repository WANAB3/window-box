import { type ConfigPath, type DetectedDeviceProfile, type InputSourceKind } from '../core/index.js';
import type { Language } from './dom.js';
import type { PermissionResults, SourceError } from './window-box.js';
declare const OWN: {
    allow: {
        ja: string;
        en: string;
    };
    recenter: {
        ja: string;
        en: string;
    };
    reset: {
        ja: string;
        en: string;
    };
    angle: {
        ja: string;
        en: string;
    };
    idle: {
        ja: string;
        en: string;
    };
    unbound: {
        ja: string;
        en: string;
    };
    failed: {
        ja: string;
        en: string;
    };
    camera: {
        ja: string;
        en: string;
    };
    motion: {
        ja: string;
        en: string;
    };
    granted: {
        ja: string;
        en: string;
    };
    denied: {
        ja: string;
        en: string;
    };
    unsupported: {
        ja: string;
        en: string;
    };
    'not-needed': {
        ja: string;
        en: string;
    };
    input: {
        ja: string;
        en: string;
    };
    detected: {
        ja: string;
        en: string;
    };
    broken: {
        ja: string;
        en: string;
    };
    presets: {
        ja: string;
        en: string;
    };
    'section.camera': {
        ja: string;
        en: string;
    };
    'section.screen': {
        ja: string;
        en: string;
    };
    'section.tracking': {
        ja: string;
        en: string;
    };
    advanced: {
        ja: string;
        en: string;
    };
    'preset.desktop-monitor': {
        ja: string;
        en: string;
    };
    'preset.laptop': {
        ja: string;
        en: string;
    };
    'preset.phone-handheld': {
        ja: string;
        en: string;
    };
    'preset.tablet-stand': {
        ja: string;
        en: string;
    };
    'preset.flat-table': {
        ja: string;
        en: string;
    };
};
/** One of the texts above, or of a setting its label, `path?` its description and `path=value` one of its options or its special value. */
export type TextKey = keyof typeof OWN | ConfigPath | `${ConfigPath}?` | `${ConfigPath}=${string}`;
export declare function text(key: TextKey, language: Language): string;
export declare const sourceText: (source: InputSourceKind, language: Language) => string;
/** The device and where its camera is when it is held upright. */
export declare function deviceText({ name, camera, noteJa, noteEn }: DetectedDeviceProfile, language: Language): string;
/** Only what was asked for. */
export declare const permissionText: (results: PermissionResults, language: Language) => string;
export declare const isRefusal: (error: unknown) => boolean;
export declare const failureText: ({ error, kind }: SourceError, language: Language) => string;
export {};

import { type ConfigPath, type ConfigPresetName, type DeepPartial, type WindowBoxConfig } from '../core/index.js';
/** The settings that each attribute decides on. The first is the one whose value it holds. */
declare const CONFIG_ATTRIBUTES: {
    readonly preset: ConfigPath[];
    readonly mode: readonly ["tracking.mode"];
    readonly 'camera-place': readonly ["camera.place"];
    readonly 'camera-base': readonly ["camera.base"];
    readonly 'camera-mount': readonly ["camera.mountFrame"];
    readonly 'tilt-mode': readonly ["screen.tiltMode"];
    readonly 'screen-tilt': readonly ["screen.tiltDeg"];
    readonly 'screen-diagonal': readonly ["screen.diagonalInches", "screen.sizeMode"];
    readonly 'screen-width-mm': readonly ["screen.widthMm", "screen.sizeMode"];
    readonly 'screen-height-mm': readonly ["screen.heightMm", "screen.sizeMode"];
    readonly smoothing: readonly ["tracking.smoothing"];
};
export type ConfigAttribute = keyof typeof CONFIG_ATTRIBUTES;
export declare const CONFIG_ATTRIBUTE_NAMES: ConfigAttribute[];
export declare const isConfigAttribute: (name: string) => name is ConfigAttribute;
export declare const isPresetName: (name: string | null) => name is ConfigPresetName;
type ReadAttribute = (name: ConfigAttribute) => string | null;
/** What the attributes say, whatever order they are written in: the preset, and the others on top of it. */
export declare function configFromAttributes(read: ReadAttribute): WindowBoxConfig;
/** What a change of the attribute `name` changes; settings that it says nothing about stay as they are. */
export declare function patchFromAttribute(name: ConfigAttribute, read: ReadAttribute): DeepPartial<WindowBoxConfig>;
export {};

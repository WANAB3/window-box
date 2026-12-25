import type { ConfigFieldDescriptor, ConfigPath, ConfigPresetName, ConfigValue, DeepPartial, StorageAdapter, ScreenConfig, WindowBoxConfig } from './types.js';
export declare const MM_PER_INCH = 25.4;
export declare const DEFAULT_CONFIG: WindowBoxConfig;
/** Every setting, in the order in which a settings page shows them. Validation follows it too. */
export declare const CONFIG_SCHEMA: readonly ConfigFieldDescriptor[];
/** Whole configurations for usual devices. */
export declare const PRESETS: Readonly<Record<ConfigPresetName, WindowBoxConfig>>;
/** The size of a screen from its diagonal and the shape of its picture (16 and 9, or its pixels). */
export declare function dimensionsFromDiagonal(diagonalInches: number, aspectWidth: number, aspectHeight: number): {
    widthMm: number;
    heightMm: number;
};
export type ScreenSizeContext = {
    /** The shape of what is drawn, in any unit. */
    aspect?: {
        width: number;
        height: number;
    } | null;
    /** The size that a host or an input has measured. */
    measured?: {
        widthMm: number;
        heightMm: number;
    } | null;
};
/** The physical size of the drawn area, as far as it is known. */
export declare function resolveScreenSize({ sizeMode, widthMm, heightMm, diagonalInches }: ScreenConfig, { aspect, measured }?: ScreenSizeContext): {
    widthMm: number;
    heightMm: number;
};
/** What a configuration, or anything of its shape, has at `path`. */
export declare function configValue(config: WindowBoxConfig, path: ConfigPath): ConfigValue;
export declare function configValue(config: unknown, path: ConfigPath): unknown;
/** The patch that sets one setting, for a control that was drawn from the schema. */
export declare function configPatch(path: ConfigPath, value: ConfigValue): DeepPartial<WindowBoxConfig>;
/** A complete and valid configuration: numbers are clamped, and what makes no sense or is missing comes from `base`. */
export declare function normalizeConfig(input: unknown, base?: WindowBoxConfig): WindowBoxConfig;
export declare class MemoryStorageAdapter implements StorageAdapter {
    private readonly items;
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
/** `localStorage`, or the memory of this page where it is missing, denied or full. */
export declare class BrowserLocalStorageAdapter implements StorageAdapter {
    private readonly memory;
    private attempt;
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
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
export declare class ConfigStore {
    private config;
    private readonly initial;
    private readonly listeners;
    private readonly storage;
    private readonly storageKey;
    constructor({ initial, storage, storageKey }?: ConfigStoreOptions);
    private restored;
    get(): WindowBoxConfig;
    /** Changes what `patch` names. Numbers are clamped; a value that makes no sense changes nothing. */
    update(patch: DeepPartial<WindowBoxConfig>): WindowBoxConfig;
    /** Replaces every setting by those of the preset. */
    applyPreset(name: ConfigPresetName): WindowBoxConfig;
    reset(): WindowBoxConfig;
    /** Told after each change; returns what ends that. */
    subscribe(listener: ConfigListener): () => void;
    /** What `JSON.stringify(store)` writes. */
    toJSON(): WindowBoxConfig;
    /** Replaces every setting by those of a JSON text or its value. Throws a `SyntaxError` when the text is not JSON. */
    fromJSON(json: unknown): WindowBoxConfig;
    private replace;
}

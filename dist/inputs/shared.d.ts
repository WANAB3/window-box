import { type ConfigStore, type ScreenOrientationAngle, type WindowBoxConfig } from '../core/index.js';
/** Settings that may change while an input runs. */
export type ConfigSource = ConfigStore | (() => WindowBoxConfig);
export declare function configReader(config?: ConfigSource): () => WindowBoxConfig;
/** Any multiple of a quarter turn as the angle of a screen; -90 is 270. */
export declare function toScreenOrientationAngle(degrees: unknown): ScreenOrientationAngle | undefined;
/** How the page is held, where the browser tells it. */
export declare function readScreenOrientationAngle(): ScreenOrientationAngle | undefined;
/** The same object without the fields that are undefined. */
export declare function defined<T extends object>(fields: T): T;

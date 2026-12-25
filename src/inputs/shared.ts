import { DEFAULT_CONFIG, type ConfigStore, type ScreenOrientationAngle, type WindowBoxConfig } from '../core/index.js';

/** Settings that may change while an input runs. */
export type ConfigSource = ConfigStore | (() => WindowBoxConfig);

export function configReader(config?: ConfigSource): () => WindowBoxConfig {
  if (!config) return () => DEFAULT_CONFIG;
  return typeof config === 'function' ? config : () => config.get();
}

/** Any multiple of a quarter turn as the angle of a screen; -90 is 270. */
export function toScreenOrientationAngle(degrees: unknown): ScreenOrientationAngle | undefined {
  if (typeof degrees !== 'number' || !Number.isFinite(degrees) || degrees % 90 !== 0) return undefined;
  return ((degrees % 360 + 360) % 360) as ScreenOrientationAngle;
}

/** How the page is held, where the browser tells it. */
export function readScreenOrientationAngle(): ScreenOrientationAngle | undefined {
  const { screen, orientation } = globalThis as { screen?: { orientation?: { angle?: number } }; orientation?: number };
  return toScreenOrientationAngle(screen?.orientation?.angle) ?? toScreenOrientationAngle(orientation);
}

/** The same object without the fields that are undefined. */
export function defined<T extends object>(fields: T): T {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as T;
}

import type { StorageAdapter } from '../src/core/index.js';
import type { ZoomMode } from './zoom.js';

/** What the person wants to see and use of this page. The settings of the window itself are in its `ConfigStore`. */
export type UiPrefs = {
  faceLock: boolean;
  zoom: ZoomMode;
  /** Whether these are shown. */
  hud: boolean;
  tabs: boolean;
  slider: boolean;
};

export const DEFAULT_PREFS: Readonly<UiPrefs> = { faceLock: true, zoom: 'auto', hud: true, tabs: true, slider: true };
const PREFS_KEY = 'window-box.demo.ui.v1';
const ZOOM_MODES: readonly unknown[] = ['auto', 'on', 'off'] satisfies ZoomMode[];

/** What is missing or makes no sense is as at first. */
export function readPrefs(storage: StorageAdapter): UiPrefs {
  let kept: unknown;
  try {
    kept = JSON.parse(storage.getItem(PREFS_KEY) ?? 'null');
  } catch (error) {
    console.warn('window-box: the kept choices of this page are not readable.', error);
  }
  const from = (kept && typeof kept === 'object' ? kept : {}) as Partial<Record<keyof UiPrefs, unknown>>;
  const flag = (name: Exclude<keyof UiPrefs, 'zoom'>) => typeof from[name] === 'boolean' ? from[name] : DEFAULT_PREFS[name];
  return {
    faceLock: flag('faceLock'), zoom: ZOOM_MODES.includes(from.zoom) ? from.zoom as ZoomMode : DEFAULT_PREFS.zoom,
    hud: flag('hud'), tabs: flag('tabs'), slider: flag('slider'),
  };
}

export const keepPrefs = (storage: StorageAdapter, prefs: UiPrefs): void => storage.setItem(PREFS_KEY, JSON.stringify(prefs));

/** Follows the switches in `form`, each of which has the name of what it is for. */
export function bindPrefs(form: HTMLFormElement, storage: StorageAdapter, changed: (prefs: UiPrefs) => void): void {
  const prefs = readPrefs(storage), controls = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[name]')];
  for (const control of controls) {
    const value = prefs[control.name as keyof UiPrefs];
    if (control instanceof HTMLInputElement) control.checked = value === true;
    else control.value = String(value);
  }
  const tell = () => {
    form.querySelector<HTMLInputElement>('[name="slider"]')!.disabled = prefs.zoom === 'off';
    changed({ ...prefs });
  };
  form.addEventListener('change', ({ target }) => {
    const control = target as HTMLInputElement | HTMLSelectElement;
    Object.assign(prefs, { [control.name]: control instanceof HTMLInputElement ? control.checked : control.value });
    keepPrefs(storage, prefs);
    tell();
  });
  tell();
}

/** Hides all that floats before the window, but for the one button that brings it back. */
export function createHiding({ hide, show, settings }: { hide: HTMLButtonElement; show: HTMLButtonElement; settings: HTMLElement }): void {
  const root = document.documentElement;
  const set = (bare: boolean, byKeys: boolean) => {
    if (bare) settings.hidePopover();
    root.classList.toggle('bare', bare);
    show.hidden = !bare;
    // Whoever taps needs no focus, whose ring would lie before the window.
    if (byKeys) (bare ? show : hide).focus({ preventScroll: true });
  };
  hide.addEventListener('click', ({ detail }) => set(true, detail === 0));
  show.addEventListener('click', ({ detail }) => set(false, detail === 0));
  addEventListener('keydown', event => {
    if (event.key !== 'Escape' && event.key !== 'h' || event.repeat || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    // The first Escape closes the settings, and a letter may be meant for a field.
    if (settings.matches(':popover-open') || event.composedPath().some(at => at instanceof HTMLElement && at.matches('input, select, textarea'))) return;
    set(!root.classList.contains('bare'), true);
  });
}

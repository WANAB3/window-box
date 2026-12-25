import {
  CONFIG_SCHEMA, configPatch, configValue, lensPosition, PRESETS, resolveScreenSize, USUAL_RENDER_LAG_MS, type ConfigPath, type ConfigPresetName, type ConfigStore,
  type ConfigValue, type DeepPartial, type DetectedDeviceProfile, type FrameState, type WindowBoxConfig, type WindowBoxEngine,
} from '../core/index.js';
import { readScreenOrientationAngle } from '../inputs/shared.js';
import { isPresetName } from './config-attributes.js';
import { HTMLElementBase, languageOf, shadowTree, upgradeProperties } from './dom.js';
import { SETTINGS_CSS, SETTINGS_HTML } from './settings-markup.js';
import { deviceText, failureText, permissionText, sourceText, text, type TextKey } from './text.js';
import type { PermissionResults, SourceChange, SourceError, WindowBoxElement } from './window-box.js';

type Control = HTMLInputElement | HTMLSelectElement;
type Bound = { target: WindowBoxElement | null; engine: WindowBoxEngine | null; store: ConfigStore | null };

const attachShadowTree = shadowTree(SETTINGS_HTML, SETTINGS_CSS);

/** The preset that every setting agrees with. */
export function matchingPreset(config: WindowBoxConfig): ConfigPresetName | null {
  return (Object.keys(PRESETS) as ConfigPresetName[]).find(name =>
    CONFIG_SCHEMA.every(({ path }) => configValue(config, path) === configValue(PRESETS[name], path))) ?? null;
}

/** Whoever sets an angle by hand wants to see it, also on a device that would measure another one. */
export const anglePatch = (tiltDeg: number): DeepPartial<WindowBoxConfig> => ({ screen: { tiltDeg, tiltMode: 'fixed' } });

function valueOf(control: Control): ConfigValue {
  if (control.type === 'checkbox') return (control as HTMLInputElement).checked;
  if (control.type !== 'number' && control.type !== 'range') return control.value;
  // `Number('')` is 0.
  return control.value === '' ? NaN : Number(control.value);
}

const specialOf = (path: ConfigPath): ConfigValue | undefined => CONFIG_SCHEMA.find(field => field.path === path)?.special?.value;

/**
 * `<window-box-settings>`: the settings of the `<window-box>` that `for` names in the same tree, or of a `target`,
 * `engine` or `store` that a script sets.
 */
export class WindowBoxSettingsElement extends HTMLElementBase {
  static readonly observedAttributes = ['for', 'lang'];

  private readonly root: ShadowRoot;
  private readonly controls: readonly Control[];
  private readonly source: HTMLElement;
  private readonly angle: HTMLElement;
  private readonly degrees: HTMLElement;
  private readonly outcome: HTMLElement;
  private readonly device: HTMLElement;

  private ownTarget: WindowBoxElement | null = null;
  private ownEngine: WindowBoxEngine | null = null;
  private ownStore: ConfigStore | null = null;
  private bound: Bound = { target: null, engine: null, store: null };
  private release: (() => void)[] = [];
  private awaited: MutationObserver | null = null;
  /** `null` before the first frame. */
  private lookaheadMs: number | null = null;
  private shownSource: SourceChange['activeSource'] = 'idle';
  private permissions: PermissionResults | 'failed' | null = null;
  private failure: SourceError | null = null;
  private shownDevice: DetectedDeviceProfile | null = null;

  constructor() {
    super();
    this.root = attachShadowTree(this);
    const find = (selector: string) => this.root.querySelector<HTMLElement>(selector)!;
    this.controls = [...this.root.querySelectorAll<Control>('[name]')];
    this.source = find('.source');
    this.angle = find('.angle');
    this.degrees = find('.degrees');
    this.outcome = find('.outcome');
    this.device = find('.device');
    const form = find('form');
    form.addEventListener('submit', event => event.preventDefault());
    form.addEventListener('input', event => { if ((event.target as Control).type === 'range') this.edit(event.target as Control); });
    form.addEventListener('change', event => this.edit(event.target as Control));
    this.root.addEventListener('click', event => {
      const button = (event.target as Element).closest<HTMLElement>('button');
      if (button) this.press(button.dataset);
    });
  }

  // ---- What it belongs to ----

  get htmlFor(): string { return this.getAttribute('for') ?? ''; }
  set htmlFor(value: string) { this.setAttribute('for', value); }

  get target(): WindowBoxElement | null { return this.ownTarget ?? this.lookUp(); }
  set target(value: WindowBoxElement | null) { this.ownTarget = value; this.bind(); }

  get engine(): WindowBoxEngine | null { return this.ownEngine ?? this.target?.engine ?? null; }
  set engine(value: WindowBoxEngine | null) { this.ownEngine = value; this.bind(); }

  get store(): ConfigStore | null { return this.ownStore ?? this.engine?.config ?? null; }
  set store(value: ConfigStore | null) { this.ownStore = value; this.bind(); }

  private lookUp(): WindowBoxElement | null {
    const root = this.getRootNode(), found = this.htmlFor && 'getElementById' in root ? (root as Document).getElementById(this.htmlFor) : null;
    return found && 'configStore' in found ? found as WindowBoxElement : null;
  }

  connectedCallback(): void {
    if (!this.isConnected) return;
    upgradeProperties(this, ['htmlFor', 'target', 'engine', 'store']);
    this.localize();
    this.bind();
  }

  /** `moveBefore()` keeps the bindings, unless `for` now names another element. */
  connectedMoveCallback(): void { this.bind(); }

  disconnectedCallback(): void { this.bind(); }

  attributeChangedCallback(name: string, before: string | null, value: string | null): void {
    if (before === value) return;
    if (name === 'for') this.bind();
    else this.localize();
  }

  /** Listens to what it belongs to now, while it is on the page. */
  private bind(): void {
    const { target, engine, store } = this.isConnected ? this : { target: null, engine: null, store: null };
    this.awaitTarget();
    if (this.isConnected && target === this.bound.target && engine === this.bound.engine && store === this.bound.store) return this.showBound();
    for (const release of this.release.splice(0)) release();
    this.bound = { target, engine, store };
    this.lookaheadMs = null;
    if (!this.isConnected) return;
    if (store) this.release.push(store.subscribe((config, previous) => this.showConfig(config, previous)));
    if (engine) this.release.push(engine.subscribe(state => this.showFrame(state)));
    if (target) {
      // A disabled <window-box> draws no frame that would tell it.
      const changed = ({ detail: { activeSource } }: CustomEvent<SourceChange>) => {
        this.showSource(activeSource);
        if (!this.failure || activeSource !== 'camera' && activeSource !== 'camera+gyro') return;
        this.failure = null;
        this.showOutcome();
      };
      target.addEventListener('wb-source-change', changed);
      const failed = (event: CustomEvent<SourceError>) => { this.failure = event.detail; this.showOutcome(); };
      target.addEventListener('wb-source-error', failed);
      this.release.push(() => {
        target.removeEventListener('wb-source-change', changed);
        target.removeEventListener('wb-source-error', failed);
      });
    }
    this.permissions = this.failure = null;
    this.angle.hidden = true;
    this.showBound();
    this.showOutcome();
    this.showSource('idle');
    if (store) this.showConfig(store.get());
  }

  /** The element that `for` names may come later, go, or be replaced by another of that name, as frameworks do. */
  private awaitTarget(): void {
    this.awaited?.disconnect();
    this.awaited = null;
    if (!this.isConnected || this.ownTarget || !this.htmlFor) return;
    this.awaited = new MutationObserver(() => { if (this.lookUp() !== this.bound.target) this.bind(); });
    this.awaited.observe(this.getRootNode(), { childList: true, subtree: true, attributes: true, attributeFilter: ['id'] });
  }

  // ---- What the visitor does ----

  private edit(control: Control): void {
    const { store } = this.bound, special = control.dataset.special as ConfigPath | undefined;
    if (store && special) store.update(configPatch(special, (control as HTMLInputElement).checked ? specialOf(special)! : this.inEffect(special, store.get())));
    const path = control.name as ConfigPath;
    if (!store || !path) return;
    const value = valueOf(control);
    store.update(path === 'screen.tiltDeg' ? anglePatch(value as number) : configPatch(path, value));
    // It may have been clamped or refused, which changes nothing in the store.
    this.showControl(control, store.get());
  }

  /** The number that a special value stands for now, so that nothing jumps when somebody takes over from it. */
  private inEffect(path: ConfigPath, config: WindowBoxConfig): number {
    const { engine } = this.bound;
    if (path === 'tracking.predictionMs') return Math.round(this.lookaheadMs ?? engine?.renderLagMs ?? USUAL_RENDER_LAG_MS);
    const { widthMm, heightMm } = engine?.screenSize() ?? resolveScreenSize(config.screen);
    // The offsets of a built-in camera turn with the device, so they are those of its natural orientation.
    const angle = engine?.gyro.active ? engine.gyro.screenOrientationAngle : readScreenOrientationAngle() ?? 0;
    const turned = config.camera.base === 'auto' && angle % 180 !== 0;
    const lens = lensPosition({
      camera: config.camera, screenWidthMm: turned ? heightMm : widthMm, screenHeightMm: turned ? widthMm : heightMm, screenTiltDeg: 0,
      detectedDevice: engine?.detectedDevice,
    });
    return Math.round(path === 'camera.offsetXMm' ? lens.x : lens.y);
  }

  private press({ action, preset, angle }: DOMStringMap): void {
    const { target, engine, store } = this.bound;
    if (preset !== undefined && isPresetName(preset)) store?.applyPreset(preset);
    if (angle !== undefined) store?.update(anglePatch(Number(angle)));
    if (action === 'reset') store?.reset();
    if (action === 'recenter') (target ?? engine)?.recenter();
    if (action !== 'allow' || !target) return;
    this.failure = null;
    target.requestPermissions().then(
      results => { this.permissions = results; this.showOutcome(); },
      (error: unknown) => {
        this.permissions = 'failed';
        this.showOutcome();
        console.warn('<window-box-settings>: asking for permission failed.', error);
      },
    );
  }

  // ---- What it shows. Only what differs is touched, so that nobody loses the focus or a half-typed number. ----

  private localize(): void {
    const language = languageOf(this);
    for (const element of this.root.querySelectorAll<HTMLElement>('[data-text]')) element.textContent = text(element.dataset.text as TextKey, language);
    this.showSourceText();
    this.showOutcome();
    this.showDevice();
  }

  private showBound(): void {
    const { target, engine, store } = this.bound;
    for (const fieldset of this.root.querySelectorAll<HTMLFieldSetElement>('.section')) fieldset.disabled = !store;
    for (const button of this.root.querySelectorAll<HTMLElement>('.bar button')) button.hidden = !(button.dataset.action === 'allow' ? target : engine);
  }

  private showConfig(config: WindowBoxConfig, previous?: WindowBoxConfig): void {
    for (const control of this.controls) {
      const path = control.name as ConfigPath;
      if (!previous || configValue(config, path) !== configValue(previous, path)) this.showControl(control, config);
    }
    for (const field of this.root.querySelectorAll<HTMLElement>('[data-when]')) {
      const [path, value] = field.dataset.when!.split('=') as [ConfigPath, string];
      field.hidden = configValue(config, path) !== value;
    }
    this.showDevice();
    // While the angle is measured, the one that is set does not hold.
    const preset = matchingPreset(config), angle = config.screen.tiltMode === 'fixed' ? String(config.screen.tiltDeg) : null;
    for (const button of this.root.querySelectorAll<HTMLElement>('[aria-pressed]')) {
      button.setAttribute('aria-pressed', String(button.dataset.preset ? button.dataset.preset === preset : button.dataset.angle === angle));
    }
  }

  private showControl(control: Control, config: WindowBoxConfig): void {
    const path = control.name as ConfigPath, value = configValue(config, path), special = specialOf(path);
    if (special !== undefined) {
      const automatic = value === special;
      this.root.querySelector<HTMLInputElement>(`[data-special="${path}"]`)!.checked = automatic;
      control.disabled = automatic;
      control.value = automatic ? '' : String(value);
      return;
    }
    if (control.type === 'radio') (control as HTMLInputElement).checked = control.value === value;
    else if (control.type === 'checkbox') (control as HTMLInputElement).checked = value === true;
    else if (control.value !== String(value)) control.value = String(value);
    if (control.type !== 'range') return;
    const output = this.root.querySelector<HTMLElement>(`output[for="${control.id}"]`)!;
    output.textContent = output.dataset.unit === '×' ? `×${value}` : `${value}${output.dataset.unit}`;
    control.setAttribute('aria-valuetext', output.textContent);
  }

  private showFrame({ activeSource, tiltDeg, lookaheadMs }: FrameState): void {
    this.lookaheadMs = lookaheadMs;
    this.showSource(activeSource);
    // It becomes known, or better known, while the page is open.
    if (this.bound.engine?.detectedDevice !== this.shownDevice) this.showDevice();
    // Never "-0°".
    const degrees = `${Math.round(tiltDeg) || 0}°`;
    if (this.degrees.textContent !== degrees) this.degrees.textContent = degrees;
    this.angle.hidden = false;
  }

  /** What "automatic" stands for, also while another place is chosen, so that it can be compared. */
  private showDevice(): void {
    const device = this.shownDevice = this.bound.engine?.detectedDevice ?? null;
    this.device.hidden = !device;
    this.device.textContent = device ? deviceText(device, languageOf(this)) : '';
  }

  private showSource(source: SourceChange['activeSource']): void {
    this.shownSource = source;
    this.showSourceText();
  }

  private showSourceText(): void {
    const language = languageOf(this);
    const shown = this.bound.engine ? sourceText(this.shownSource, language) : this.bound.store ? '' : text('unbound', language);
    if (this.source.textContent !== shown) this.source.textContent = shown;
  }

  private showOutcome(): void {
    const { permissions, failure } = this, language = languageOf(this);
    this.outcome.textContent = failure ? failureText(failure, language) : permissions === null ? '' : permissions === 'failed' ? text('failed', language) : permissionText(permissions, language);
  }
}

declare global {
  interface HTMLElementTagNameMap { 'window-box-settings': WindowBoxSettingsElement }
}

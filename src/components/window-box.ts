import {
  BrowserLocalStorageAdapter, computeLayerTransformCss, ConfigStore, engineNeedsSource, pxPerMmOf, WindowBoxEngine, type CameraBase,
  type CameraMountFrame, type CameraPlace, type ConfigPresetName, type DetectedDeviceProfile, type FrameState, type InputSource, type InputSourceKind, type SmoothingPreset,
  type TiltMode, type TrackingMode, type ViewportBounds, type WindowBoxConfig,
} from '../core/index.js';
import { DeviceInput } from '../inputs/device.js';
import {
  CONFIG_ATTRIBUTE_NAMES, configFromAttributes, isConfigAttribute, isPresetName, patchFromAttribute, type ConfigAttribute,
} from './config-attributes.js';
import { CustomStates, HTMLElementBase, languageOf, shadowTree, upgradeProperties } from './dom.js';
import { failureText, isRefusal, permissionText, text } from './text.js';

export type DefaultSourcesContext = {
  element: WindowBoxElement;
  engine: WindowBoxEngine;
  /** What the element knows about the phone or tablet; `CameraInput` adds to it. */
  device: DeviceInput;
  /** To be told when an input fails after it has started; dispatches `wb-source-error`. */
  onSourceError: (error: unknown, kind?: InputSourceKind) => void;
};
/** `'not-needed'`: the settings do not use it now, so nobody was asked. */
export type PermissionResult = 'granted' | 'denied' | 'unsupported' | 'not-needed';
export type PermissionResults = { motion: PermissionResult; camera: PermissionResult };
export type ManagedSourceSuite = {
  sources: InputSource[];
  /** Whether an input waits for a tap that calls `requestPermissions`. Asked at every picture. */
  needsPermission?: () => boolean;
  /** Called within the user's gesture. */
  requestPermissions?: () => Promise<PermissionResults>;
  /** Told when each picture is drawn; returns for how long the next one should wait. */
  onFrameDrawn?: (beganMs: number) => number;
  dispose?: () => void;
};
export type DefaultSourcesFactory = (ctx: DefaultSourcesContext) => ManagedSourceSuite;

export type WindowBoxRoom = 'box' | 'grid' | 'none';
export type SourceChange = { activeSource: InputSourceKind; seen: boolean };
export type SourceError = { error: unknown; kind?: InputSourceKind };

// CSS pixels are far from physical ones. Where no device is known: usual densities of phones and tablets, and of monitors.
const PX_PER_MM_HANDHELD = 6.2, PX_PER_MM_DESK = 4.1;

const PROPERTIES = [
  'preset', 'mode', 'cameraPlace', 'cameraBase', 'cameraMount', 'tiltMode', 'screenTilt', 'screenDiagonal', 'screenWidthMm',
  'screenHeightMm', 'smoothing', 'room', 'persistKey', 'disabled', 'showPermissionButton',
] as const;

const attachShadowTree = shadowTree(`
<div class="viewport" part="viewport">
  <div class="stage" part="stage" data-room="box">
    <div class="room" part="room" aria-hidden="true">
      <div class="wall back"></div>
      <div class="wall ceiling"></div>
      <div class="wall floor"></div>
      <div class="wall left"></div>
      <div class="wall right"></div>
    </div>
    <slot></slot>
  </div>
  <div class="permission-bar" part="permission-bar" hidden>
    <button type="button" part="permission-button"></button>
    <p role="status"></p>
  </div>
</div>`, `
:host {
  --_wb-bg: var(--wb-bg, Canvas);
  --_wb-text: var(--wb-text, CanvasText);
  --_wb-accent: var(--wb-accent, #3b82f6);
  --_wb-radius: var(--wb-radius, 0.75rem);
  --_wb-room-bg: var(--wb-room-bg, transparent);
  --_wb-room-wall: var(--wb-room-wall, #d9d3c7);
  --_wb-room-floor: var(--wb-room-floor, #a98a68);
  --_wb-room-ceiling: var(--wb-room-ceiling, #efebe3);
  --_wb-room-back: var(--wb-room-back, #c8c1b3);
  --_wb-room-line: var(--wb-room-line, #4fd1ff);
  --_wb-room-grid-bg: var(--wb-room-grid-bg, #0b1220);
  /* In heights of the window. */
  --_wb-room-depth: var(--wb-room-depth, 0.95);
  display: block;
  position: relative;
  container-type: inline-size;
  /* Safari may make a size container in a grid as wide as the whole grid. */
  max-inline-size: 100%;
  min-block-size: var(--wb-min-height, 15rem);
}
:host([hidden]), [hidden] { display: none !important; }
.viewport { position: absolute; inset: 0; overflow: clip; container-type: size; background: var(--_wb-room-bg); }
.stage { position: absolute; inset: 0; }
.room {
  --depth: calc(var(--_wb-room-depth) * 100cqh);
  position: absolute; inset: 0; pointer-events: none;
  perspective: calc(var(--wb-perspective, 2.5) * 100cqh);
  perspective-origin: var(--wb-origin-x, 50%) var(--wb-origin-y, 50%);
  /* Without it Firefox leaves out walls that are seen edge-on in what overflow: clip cuts. */
  transform-style: preserve-3d;
}
.stage[data-room="none"] .room { display: none; }
.wall { position: absolute; inset: 0; background: var(--shade), var(--paint); }
.back { --paint: var(--_wb-room-back); --shade: radial-gradient(rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.38)); transform: translateZ(calc(-1 * var(--depth))); }
.floor, .ceiling { block-size: var(--depth); }
.left, .right { inline-size: var(--depth); }
.floor { --paint: var(--_wb-room-floor); --shade: linear-gradient(to top, transparent, rgb(0 0 0 / 0.5)); inset-block-start: auto; transform-origin: bottom; transform: rotateX(90deg); }
.ceiling { --paint: var(--_wb-room-ceiling); --shade: linear-gradient(to bottom, transparent, rgb(0 0 0 / 0.36)); inset-block-end: auto; transform-origin: top; transform: rotateX(-90deg); }
.left { --paint: var(--_wb-room-wall); --shade: linear-gradient(to right, rgb(0 0 0 / 0.06), rgb(0 0 0 / 0.42)); left: 0; right: auto; transform-origin: left; transform: rotateY(90deg); }
.right { --paint: var(--_wb-room-wall); --shade: linear-gradient(to left, rgb(0 0 0 / 0.02), rgb(0 0 0 / 0.36)); left: auto; right: 0; transform-origin: right; transform: rotateY(-90deg); }
.stage[data-room="grid"] .wall {
  --line: max(1px, 0.3cqh);
  background:
    linear-gradient(to right, var(--_wb-room-line) var(--line), transparent 0) 0 0 / calc((100% - var(--line)) / var(--columns, 8)) 100%,
    linear-gradient(to bottom, var(--_wb-room-line) var(--line), transparent 0) 0 0 / 100% calc((100% - var(--line)) / var(--rows, 5)),
    var(--_wb-room-grid-bg);
}
.stage[data-room="grid"] :is(.left, .right) { --columns: 5; }
/* A layer has the size of the window, which computeLayerTransformCss() asks for. */
::slotted([data-depth]), ::slotted(canvas) { position: absolute; inset: 0; box-sizing: border-box; }
::slotted([data-depth]) { transform-origin: center; will-change: transform; }
::slotted(canvas) { display: block; inline-size: 100%; block-size: 100%; }
.permission-bar {
  position: absolute; inset-inline: 0; inset-block-end: 0; box-sizing: border-box;
  display: flex; flex-direction: column; align-items: stretch; gap: 0.5rem;
  padding: 1rem max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));
}
.permission-bar > * {
  margin: 0; box-sizing: border-box; padding: 0.5rem 1.25rem; border-radius: var(--_wb-radius);
  background: var(--_wb-bg); color: var(--_wb-text); font: inherit; font-size: max(1rem, 1em);
}
/* Without display: none, or a screen reader would not hear of the first message. */
.permission-bar > p:empty { position: absolute; padding: 0; }
button { min-block-size: 48px; border: 2px solid var(--_wb-accent); cursor: pointer; }
button:focus-visible { outline: 3px solid var(--_wb-accent); outline-offset: 3px; }
@media (pointer: coarse) { button { min-block-size: 52px; } }
@container (min-width: 32rem) { .permission-bar { flex-direction: row; align-items: center; justify-content: center; } }
`);

/** Lets what a host or an input has measured or told win over what the element finds out by itself. */
class ElementEngine extends WindowBoxEngine {
  private known = false;
  private placed = false;
  private told = false;
  /** Told when the device has changed. */
  onDevice = (): void => { };
  override setDetectedDevice(profile: DetectedDeviceProfile | null): void {
    this.told = true;
    super.setDetectedDevice(profile);
    this.onDevice();
  }
  guessDevice(profile: DetectedDeviceProfile | null): void {
    if (this.told) return;
    super.setDetectedDevice(profile);
    this.onDevice();
  }
  override setMeasuredScreenSize(widthMm: number, heightMm: number): void {
    this.known = true;
    super.setMeasuredScreenSize(widthMm, heightMm);
  }
  override setViewportBounds(bounds: ViewportBounds): void {
    this.placed = true;
    super.setViewportBounds(bounds);
  }
  estimateBounds({ boxWidthMm, boxHeightMm, boxOffsetXMm, boxOffsetYMm }: Required<ViewportBounds>): void {
    if (!this.known) super.setMeasuredScreenSize(boxWidthMm, boxHeightMm);
    if (!this.placed) this.setBoxOffset(boxOffsetXMm, boxOffsetYMm);
  }
}

/** As a form does with its inputs, `reset()` goes back to what the markup says. */
class ElementConfigStore extends ConfigStore {
  constructor(private readonly authored: () => WindowBoxConfig) { super(); }
  override reset(): WindowBoxConfig { return this.fromJSON(this.authored()); }
}

const storage = new BrowserLocalStorageAdapter();
const active = new Set<WindowBoxElement>();
let defaultSources: DefaultSourcesFactory | null = null;

/**
 * `<window-box>`: a window with depth behind it.
 *
 * Children with `data-depth="<mm>"` are layers that far behind the glass, or before it when negative. Attributes hold
 * what the page asks for and properties what is set now, as with the `value` of an `<input>`.
 *
 * Events: `wb-frame`, `wb-source-change` and, when an input does not start, the cancelable `wb-source-error`.
 */
export class WindowBoxElement extends HTMLElementBase {
  static readonly observedAttributes = [...CONFIG_ATTRIBUTE_NAMES, 'room', 'persist-key', 'disabled', 'show-permission-button', 'lang'];

  /** What makes the inputs of every `<window-box>`, also of those that are on the page already. */
  static registerDefaultSources(factory: DefaultSourcesFactory | null): void {
    defaultSources = factory;
    for (const element of active) {
      element.removeSources();
      element.addSources();
    }
  }

  readonly configStore: ConfigStore;
  readonly engine: WindowBoxEngine;
  private readonly elementEngine: ElementEngine;
  private readonly states: CustomStates;
  private readonly viewport: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly slotElement: HTMLSlotElement;
  private readonly permissionBar: HTMLElement;
  private readonly permissionButton: HTMLButtonElement;
  private readonly permissionStatus: HTMLElement;

  /** Made when the element is first shown. */
  private device: DeviceInput | null = null;
  private suite: ManagedSourceSuite | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private reducedMotion: MediaQueryList | null = null;
  private animationFrame = 0;
  private pause: ReturnType<typeof setTimeout> | undefined;
  private width = 0;
  private height = 0;
  /** The key that settings are kept under, once those that were kept there are restored. */
  private keptUnder: string | null = null;
  private refused = false;
  private permissionShown = false;
  /** What the status tells: the last failure, or else the last answers. */
  private failure: SourceError | null = null;
  private answers: PermissionResults | null = null;
  private shown: SourceChange = { activeSource: 'idle', seen: false };
  private readonly shownVars = new Map<string, string>();
  private layers: HTMLElement[] = [];
  private readonly transforms = new Map<HTMLElement, string>();

  constructor() {
    super();
    this.configStore = new ElementConfigStore(() => configFromAttributes(this.read));
    this.configStore.subscribe(config => {
      if (this.keptUnder) storage.setItem(this.keptUnder, JSON.stringify(config));
    });
    this.engine = this.elementEngine = new ElementEngine({
      store: this.configStore, onSourceError: (error, kind) => this.sourceFailed(error, kind),
    });
    this.elementEngine.onDevice = () => { if (active.has(this)) this.estimateBounds(); };
    this.states = new CustomStates(this);
    this.states.toggle('idle', true);

    const root = attachShadowTree(this), find = <E extends Element>(selector: string) => root.querySelector<E>(selector)!;
    this.viewport = find('.viewport');
    this.stage = find('.stage');
    this.slotElement = find('slot');
    this.permissionBar = find('.permission-bar');
    this.permissionButton = find('button');
    this.permissionStatus = find('[role="status"]');
    this.slotElement.addEventListener('slotchange', () => this.collectLayers());
    this.permissionButton.addEventListener('click', () => {
      this.requestPermissions().catch((error: unknown) => this.sourceFailed(error));
    });
  }

  // ---- Attributes and properties ----

  private readonly read = (name: ConfigAttribute): string | null => this.getAttribute(name);

  private write(name: string, value: string | number | null): void {
    if (value === null) this.removeAttribute(name);
    // The setting may have changed since the attribute was written.
    else if (this.getAttribute(name) === String(value) && isConfigAttribute(name)) this.applyAttribute(name);
    else this.setAttribute(name, String(value));
  }

  private applyAttribute(name: ConfigAttribute): void { this.configStore.update(patchFromAttribute(name, this.read)); }

  /** The preset that the markup names. Settings may have changed since. */
  get preset(): ConfigPresetName | null { const name = this.getAttribute('preset'); return isPresetName(name) ? name : null; }
  set preset(value: ConfigPresetName | null) { this.write('preset', value); }
  get mode(): TrackingMode { return this.configStore.get().tracking.mode; }
  set mode(value: TrackingMode | null) { this.write('mode', value); }
  get cameraPlace(): CameraPlace { return this.configStore.get().camera.place; }
  set cameraPlace(value: CameraPlace | null) { this.write('camera-place', value); }
  get cameraBase(): CameraBase { return this.configStore.get().camera.base; }
  set cameraBase(value: CameraBase | null) { this.write('camera-base', value); }
  get cameraMount(): CameraMountFrame { return this.configStore.get().camera.mountFrame; }
  set cameraMount(value: CameraMountFrame | null) { this.write('camera-mount', value); }
  get tiltMode(): TiltMode { return this.configStore.get().screen.tiltMode; }
  set tiltMode(value: TiltMode | null) { this.write('tilt-mode', value); }
  get screenTilt(): number { return this.configStore.get().screen.tiltDeg; }
  set screenTilt(value: number | null) { this.write('screen-tilt', value); }
  get screenDiagonal(): number { return this.configStore.get().screen.diagonalInches; }
  set screenDiagonal(value: number | null) { this.write('screen-diagonal', value); }
  get screenWidthMm(): number { return this.configStore.get().screen.widthMm; }
  set screenWidthMm(value: number | null) { this.write('screen-width-mm', value); }
  get screenHeightMm(): number { return this.configStore.get().screen.heightMm; }
  set screenHeightMm(value: number | null) { this.write('screen-height-mm', value); }
  get smoothing(): SmoothingPreset { return this.configStore.get().tracking.smoothing; }
  set smoothing(value: SmoothingPreset | null) { this.write('smoothing', value); }
  get room(): WindowBoxRoom { const room = this.getAttribute('room'); return room === 'grid' || room === 'none' ? room : 'box'; }
  set room(value: WindowBoxRoom | null) { this.write('room', value); }
  get persistKey(): string | null { return this.getAttribute('persist-key') || null; }
  set persistKey(value: string | null) { this.write('persist-key', value); }
  get disabled(): boolean { return this.hasAttribute('disabled'); }
  set disabled(value: boolean) { this.toggleAttribute('disabled', Boolean(value)); }
  get showPermissionButton(): boolean { return this.hasAttribute('show-permission-button'); }
  set showPermissionButton(value: boolean) { this.toggleAttribute('show-permission-button', Boolean(value)); }

  attributeChangedCallback(name: string, before: string | null, value: string | null): void {
    if (before === value) return;
    if (isConfigAttribute(name)) return this.applyAttribute(name);
    switch (name) {
      case 'room': this.stage.dataset.room = this.room; break;
      case 'persist-key': if (this.isConnected) this.restore(); break;
      case 'disabled': if (this.isConnected) this.toggle(); break;
      case 'show-permission-button': case 'lang': this.showPermission(); break;
    }
  }

  /** What the visitor chose last time wins over the attributes, so it waits until all of them are there. */
  private restore(): void {
    const key = this.persistKey;
    if (key === this.keptUnder) return;
    this.keptUnder = null;
    if (key) this.configStore.fromJSON(new ConfigStore({ initial: this.configStore.get(), storage, storageKey: key }).get());
    this.keptUnder = key;
  }

  // ---- Life on the page ----

  connectedCallback(): void {
    if (!this.isConnected) return;
    upgradeProperties(this, PROPERTIES);
    this.restore();
    this.toggle();
  }

  /** `moveBefore()` keeps everything running; without this method it would be a removal and an insertion. */
  connectedMoveCallback(): void { }

  disconnectedCallback(): void {
    // It may be back already, when it was moved by a script that ran before this.
    if (!this.isConnected) this.toggle();
  }

  private toggle(): void {
    const wanted = this.isConnected && !this.disabled;
    if (wanted === active.has(this)) return;
    if (wanted) this.activate();
    else this.deactivate();
  }

  private activate(): void {
    active.add(this);
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.resizeObserver = new ResizeObserver(([entry]) => { if (entry) this.measure(entry.contentRect.width, entry.contentRect.height); });
    this.resizeObserver.observe(this.viewport);
    this.findDevice();
    this.measure(this.viewport.clientWidth, this.viewport.clientHeight);
    this.collectLayers();
    this.startSources();
    this.addSources();
    this.scheduleFrame();
  }

  private deactivate(): void {
    active.delete(this);
    cancelAnimationFrame(this.animationFrame);
    clearTimeout(this.pause);
    this.resizeObserver?.disconnect();
    this.resizeObserver = this.reducedMotion = null;
    this.engine.stop();
    this.removeSources();
    this.showSource({ activeSource: 'idle', seen: false });
  }

  private measure(widthPx: number, heightPx: number): void {
    this.width = widthPx;
    this.height = heightPx;
    this.estimateBounds();
  }

  /**
   * The element may be a part of the page, but its pixels are as large as those of the whole screen. No browser tells
   * where the page is on the screen, so its middle counts as that of the screen.
   */
  private estimateBounds(): void {
    const { detectedDevice } = this.engine;
    const density = detectedDevice ? pxPerMmOf(detectedDevice, screen.width, screen.height)
      : matchMedia('(pointer: coarse)').matches ? PX_PER_MM_HANDHELD : PX_PER_MM_DESK;
    const { left, top, width, height } = this.viewport.getBoundingClientRect();
    this.elementEngine.estimateBounds({
      boxWidthMm: this.width / density, boxHeightMm: this.height / density,
      boxOffsetXMm: (left + width / 2 - innerWidth / 2) / density, boxOffsetYMm: (innerHeight / 2 - top - height / 2) / density,
    });
  }

  private findDevice(): DeviceInput {
    if (this.device) return this.device;
    const device = this.device = new DeviceInput();
    device.subscribe(profile => this.elementEngine.guessDevice(profile));
    this.elementEngine.guessDevice(device.profile);
    void device.detect();
    return device;
  }

  // ---- Inputs ----

  private startSources(): void { this.engine.start().catch((error: unknown) => this.sourceFailed(error)); }

  private addSources(): void {
    this.refused = false;
    this.failure = this.answers = null;
    this.suite = defaultSources?.({
      element: this, engine: this.engine, device: this.findDevice(), onSourceError: (error, kind) => this.sourceFailed(error, kind),
    }) ?? null;
    this.attach(this.suite?.sources ?? []);
    this.showPermission();
  }

  /** Starts those that do not run yet. */
  private attach(sources: readonly InputSource[]): void {
    for (const source of sources) this.engine.attachSource(source).catch((error: unknown) => this.sourceFailed(error, source.kind));
  }

  private removeSources(): void {
    const { suite } = this;
    this.suite = null;
    for (const { kind } of suite?.sources ?? []) this.engine.detachSource(kind);
    suite?.dispose?.();
    this.showPermission();
  }

  private sourceFailed(error: unknown, kind?: InputSourceKind): void {
    if (!active.has(this)) return;
    if (isRefusal(error)) this.refused = true;
    this.failure = { error, kind };
    this.showPermission();
    const event = new CustomEvent<SourceError>('wb-source-error', { detail: { error, kind }, bubbles: true, cancelable: true });
    if (this.dispatchEvent(event)) console.warn(`<window-box>: ${kind ?? 'an input'} did not start.`, error);
  }

  /** The way the device is held now becomes the middle. */
  recenter(): void { this.engine.recenter(); }

  /** Asks for the camera and the motion sensors, as far as the settings need them. Call it from a click: iOS only asks then. */
  async requestPermissions(): Promise<PermissionResults> {
    this.failure = null;
    // Nothing may be awaited before this, or the gesture is over.
    const results = await (this.suite?.requestPermissions?.() ?? { motion: 'unsupported', camera: 'unsupported' } as const);
    this.answers = results;
    if (results.camera !== 'not-needed') this.refused = results.camera === 'denied';
    this.showPermission();
    if (!active.has(this)) return results;
    // Starting a camera that was just refused would ask once more at the same tap.
    if (results.camera === 'denied') this.attach(this.suite?.sources.filter(({ kind }) => kind !== 'camera') ?? []);
    else this.startSources();
    return results;
  }

  private permissionNeeded(): boolean {
    return this.refused && engineNeedsSource(this.configStore.get(), 'camera') || (this.suite?.needsPermission?.() ?? false);
  }

  private showPermission(): void {
    const needed = this.permissionShown = this.permissionNeeded();
    this.states.toggle('permission-needed', needed);
    const language = languageOf(this);
    this.permissionButton.textContent = text('allow', language);
    const status = this.failure ? failureText(this.failure, language) : this.answers ? permissionText(this.answers, language) : '';
    if (this.permissionStatus.textContent !== status) this.permissionStatus.textContent = status;
    this.permissionBar.hidden = !(needed && this.showPermissionButton);
  }

  // ---- Pictures ----

  private scheduleFrame(pauseMs = 0): void {
    if (pauseMs > 0) this.pause = setTimeout(() => this.scheduleFrame(), pauseMs);
    else this.animationFrame = requestAnimationFrame(this.drawFrame);
  }

  private readonly drawFrame = (): void => {
    const beganMs = performance.now();
    let pauseMs: number | undefined;
    try {
      // Nothing tells when the page is scrolled or laid out anew and the element moves away from the camera.
      if (this.engine.detectedDevice) this.estimateBounds();
      const state = this.engine.frame({
        nowMs: beganMs, viewportWidthPx: this.width, viewportHeightPx: this.height, reducedMotion: this.reducedMotion?.matches,
      });
      this.showVars(state.cssVars);
      this.showLayers(state);
      this.showSource(state);
      // A browser that remembers a permission tells so only after a while.
      if (this.permissionNeeded() !== this.permissionShown) this.showPermission();
      this.dispatchEvent(new CustomEvent<FrameState>('wb-frame', { detail: state }));
      pauseMs = this.suite?.onFrameDrawn?.(beganMs);
    } finally {
      // An error of a subscriber is told, but the next picture comes all the same. A listener may have disabled or removed it.
      if (active.has(this)) this.scheduleFrame(pauseMs);
    }
  };

  private showVars(vars: Record<string, string>): void {
    for (const [name, value] of Object.entries(vars)) {
      if (this.shownVars.get(name) === value) continue;
      this.shownVars.set(name, value);
      this.stage.style.setProperty(name, value);
    }
  }

  private collectLayers(): void {
    this.layers = this.slotElement.assignedElements().filter((child): child is HTMLElement => 'dataset' in child);
    for (const layer of this.transforms.keys()) if (!this.layers.includes(layer)) this.releaseLayer(layer);
  }

  private releaseLayer(layer: HTMLElement): void {
    if (this.transforms.delete(layer)) layer.style.removeProperty('transform');
  }

  private showLayers({ eye, screenWidthMm, screenHeightMm }: FrameState): void {
    for (const layer of this.layers) {
      const depthMm = Number.parseFloat(layer.dataset.depth ?? '');
      if (Number.isNaN(depthMm)) {
        this.releaseLayer(layer);
        continue;
      }
      const transform = computeLayerTransformCss(eye, depthMm, screenWidthMm, screenHeightMm);
      if (this.transforms.get(layer) === transform) continue;
      this.transforms.set(layer, transform);
      layer.style.transform = transform;
    }
  }

  private showSource({ activeSource, seen }: SourceChange): void {
    if (activeSource === this.shown.activeSource && seen === this.shown.seen) return;
    this.shown = { activeSource, seen };
    // It works after all, for instance since the settings of the browser were changed.
    if (activeSource === 'camera' || activeSource === 'camera+gyro') {
      this.refused = false;
      this.failure = null;
    }
    this.states.toggle('tracking', seen);
    this.states.toggle('idle', !seen);
    this.states.toggle('gyro', activeSource === 'gyro' || activeSource === 'camera+gyro');
    this.dispatchEvent(new CustomEvent<SourceChange>('wb-source-change', { detail: { activeSource, seen }, bubbles: true }));
  }
}

declare global {
  interface HTMLElementTagNameMap { 'window-box': WindowBoxElement }
  interface HTMLElementEventMap {
    'wb-frame': CustomEvent<FrameState>;
    'wb-source-change': CustomEvent<SourceChange>;
    'wb-source-error': CustomEvent<SourceError>;
  }
}

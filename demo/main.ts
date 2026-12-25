import { WindowBoxElement, type PermissionResults } from '../src/components/index.js';
import { BrowserLocalStorageAdapter, type FrameState, type InputSourceKind } from '../src/core/index.js';
import { clearAssetCache, type AssetProgress } from '../src/inputs/asset-cache.js';
import { createBrowserSources, DEFAULT_FACE_MODEL_URL, type CameraInput } from '../src/inputs/index.js';
import { createAvatar, fetchAvatar } from './avatar.js';
import { bleedBehindBars } from './bleed.js';
import { createDiorama, type Diorama } from './diorama.js';
import type { Figure } from './figure.js';
import { createMascot } from './mascot.js';
import { createTrackingHud, describePosture } from './tracking.js';
import { bindPrefs, createHiding, DEFAULT_PREFS, type UiPrefs } from './ui.js';
import { allowsZoom, createZoom, ease } from './zoom.js';

const TELEMETRY_MS = 200, TONE_MS = 500, FIRST_READING_MS = 300, NOTE_MS = 6000;
// Not part of the repository: put your own there, or see the mascot.
const AVATAR_URL = './models/avatar.vrm';
// Beside the page too: see vite.demo-assets.ts.
const WASM_URL = new URL('./mediapipe/wasm', location.href).href;
const FACE_MODEL_URLS = [new URL('./mediapipe/face_landmarker.task', location.href).href, DEFAULT_FACE_MODEL_URL];
// Where the settings stand beside the window; the same query is in style.css.
const WIDE = '(min-width: 1000px)';
// Behind the furthest layer of the page without WebGL.
const CARD_ROOM_DEPTH_MM = 200;

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} is missing.`);
  return found as T;
}

const views = [
  { tab: element<HTMLButtonElement>('tab-3d'), panel: element('panel-3d'), box: element<WindowBoxElement>('main-box') },
  { tab: element<HTMLButtonElement>('tab-html'), panel: element('panel-html'), box: element<WindowBoxElement>('card-box') },
] as const;
const [main, card] = views;
const settings = document.querySelector('window-box-settings')!, settingsPanel = element('settings');
const start = element<HTMLButtonElement>('start'), outcome = element('outcome'), figureStatus = element('figure-status');
let active: typeof views[number] = main, asked = false;
// What the status tells. The camera has `tracked` once it has seen a face, and until then its model may still load.
let answers: PermissionResults | null = null, failure: { error: unknown } | null = null, tracked = false;
let asking: WindowBoxElement | null = null;

// ---- The inputs of the library, with MediaPipe from beside the page ----

const hud = createTrackingHud(element('hud')), cameras = new WeakMap<WindowBoxElement, CameraInput>();
WindowBoxElement.registerDefaultSources(({ element: box, engine, device, onSourceError }) => {
  const suite = createBrowserSources({
    config: box.configStore, device, pointer: { element: box },
    camera: {
      deferUntilGranted: true, wasmBaseUrl: WASM_URL, modelAssetUrl: FACE_MODEL_URLS,
      onLandmarks: hud.mark, onError: error => onSourceError(error, 'camera'),
    },
  });
  cameras.set(box, suite.camera);
  suite.lag.attachToEngine(engine);
  return {
    ...suite,
    onFrameDrawn(beganMs) {
      suite.lag.drawn(beganMs);
      return suite.lag.pause();
    },
  };
});

// ---- Both windows have the same settings; a change that changes nothing is not told, so this ends ----

card.box.configStore.update(main.box.configStore.get());
main.box.configStore.subscribe(config => { card.box.configStore.update(config); });
card.box.configStore.subscribe(config => { main.box.configStore.update(config); });

// ---- Views ----

/** What Safari colours its bars with where the page is not seen behind them. */
function tint(tone: string): void {
  document.documentElement.style.setProperty('--ground', tone);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = tone;
}
let roomTone = getComputedStyle(document.documentElement).getPropertyValue('--ground').trim();

function show(view: typeof views[number]): void {
  active = view;
  tint(view === main ? roomTone : getComputedStyle(card.box).getPropertyValue('--wb-room-ceiling').trim());
  for (const { tab, panel, box } of views) {
    const chosen = tab === view.tab;
    tab.setAttribute('aria-selected', String(chosen));
    tab.tabIndex = chosen ? 0 : -1;
    panel.hidden = !chosen;
    // Only the window that is seen may hold the camera.
    if (!chosen) box.toggleAttribute('disabled', true);
  }
  // The one that needs WebGL is hidden where there is none, and must not hold the camera either.
  view.box.disabled = view.box === main.box && !element('no-webgl').hidden;
  start.disabled = view.box.disabled;
  start.hidden = false;
  settings.htmlFor = view.box.id;
  answers = failure = asking = null;
  // The inputs of this window are new: iOS wants to be asked again, and this is still a tap.
  if (asked && !view.box.disabled) void ask();
  else tellOutcome();
}

views.forEach(({ tab }, index) => {
  tab.addEventListener('click', () => show(views[index]!));
  tab.addEventListener('keydown', event => {
    const to = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: views.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = views[(to + views.length) % views.length]!;
    show(next);
    next.tab.focus();
  });
});

// ---- The diorama ----

/** Tells it in one of the notes over the window, for a while or until something else is told. */
const noteTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
function note(place: HTMLElement, message: string, { passes = false } = {}): void {
  if (place.textContent === message) return;
  clearTimeout(noteTimers.get(place));
  place.textContent = message;
  if (passes) noteTimers.set(place, setTimeout(() => { place.textContent = ''; }, NOTE_MS));
}

// ---- What the person wants to see and use ----

const root = document.documentElement, zoomBar = element('zoom-bar'), zoom = createZoom(element('diorama'), element<HTMLInputElement>('zoom'));
let prefs: Readonly<UiPrefs> = DEFAULT_PREFS, faceLock: number | null = null;
bindPrefs(element<HTMLFormElement>('display'), new BrowserLocalStorageAdapter(), chosen => {
  prefs = chosen;
  root.classList.toggle('no-hud', !prefs.hud);
  root.classList.toggle('no-tabs', !prefs.tabs);
});
createHiding({ hide: element<HTMLButtonElement>('hide-ui'), show: element<HTMLButtonElement>('show-ui'), settings: settingsPanel });

bleedBehindBars(root);

/** Whether the upper edge of the picture may have another colour by now. Reading it back halts the GPU, so rarely. */
let toneOf = '', toneMs = -Infinity;
function toneChanged({ tiltDeg, lightMultiplier, ambientLight }: FrameState): boolean {
  const nowMs = performance.now(), of = [tiltDeg / 3, lightMultiplier * 20, (ambientLight ?? 1) * 10].map(Math.round).join();
  if (of === toneOf || nowMs - toneMs < TONE_MS) return false;
  toneOf = of;
  toneMs = nowMs;
  return true;
}

let diorama: Diorama | null = null, loads = 0, shown = 0;
try {
  const made = diorama = createDiorama(element<HTMLCanvasElement>('diorama'), main.box, seconds => {
    const wanted = prefs.faceLock ? 1 : 0;
    faceLock = ease(faceLock ?? wanted, wanted, seconds);
    return { faceLock, zoom: zoom.at(seconds) };
  });
  main.box.addEventListener('wb-frame', ({ detail }) => {
    const zooms = allowsZoom(prefs.zoom, detail.posture);
    zoom.enable(zooms);
    zoomBar.hidden = !zooms || !prefs.slider;
    made.render(detail);
    if (toneChanged(detail)) tint(roomTone = made.upperTone());
  });
  void loadOwnAvatar(made);
} catch (error) {
  console.error(error);
  main.box.hidden = main.box.disabled = true;
  element('no-webgl').hidden = false;
  zoomBar.hidden = true;
}

const reason = (error: unknown) => error instanceof Error ? error.message : String(error);

/** Shows what a load has brought, unless a later one was sooner. A later one that fails does not count. */
function place(load: number, figure: Figure, into: Diorama): void {
  if (load < shown) return;
  shown = load;
  into.show(figure);
}

const megabytes = (bytes: number) => (bytes / 1e6).toFixed(1);
const describeLoad = ({ cameBytes, totalBytes, cached }: AssetProgress) => cached ? `キャッシュから読込（${megabytes(cameBytes)} MB）`
  : `読み込んでいます ${megabytes(cameBytes)}${totalBytes ? ` / ${megabytes(totalBytes)}` : ''} MB`;

/** The avatar that lies beside the page, or the mascot. */
async function loadOwnAvatar(into: Diorama): Promise<void> {
  const load = ++loads;
  try {
    note(figureStatus, '読み込んでいます');
    const data = await fetchAvatar(AVATAR_URL, progress => { if (load === loads) note(figureStatus, describeLoad(progress)); });
    const figure = data ? await createAvatar(data) : createMascot();
    place(load, figure, into);
    // The person may have chosen another meanwhile.
    if (load === loads) note(figureStatus, '');
  } catch (error) {
    console.error(error);
    place(load, createMascot(), into);
    if (load === loads) note(figureStatus, `アバターを読み込めませんでした（${reason(error)}）`, { passes: true });
  }
}

/** The one that is there stays when the file is no VRM. */
async function openAvatar(file: File): Promise<void> {
  if (!diorama) return;
  const load = ++loads;
  settingsPanel.hidePopover();
  if (active !== main) show(main);
  note(figureStatus, `${file.name} を読み込んでいます`);
  try {
    const figure = await createAvatar(await file.arrayBuffer());
    place(load, figure, diorama);
    if (load === loads) note(figureStatus, '');
  } catch (error) {
    console.error(error);
    if (load === loads) note(figureStatus, `${file.name} を開けませんでした（${reason(error)}）`, { passes: true });
  }
}

const clearing = element<HTMLButtonElement>('clear-cache');
clearing.addEventListener('click', async () => {
  clearing.disabled = true;
  try {
    await clearAssetCache();
    if (diorama) await loadOwnAvatar(diorama);
  } catch (error) {
    console.error(error);
    note(figureStatus, `キャッシュを消せませんでした（${reason(error)}）`, { passes: true });
  } finally {
    clearing.disabled = false;
  }
});

const chooser = element<HTMLInputElement>('vrm-file');
element('choose-vrm').addEventListener('click', () => chooser.click());
chooser.addEventListener('change', () => {
  const file = chooser.files?.[0];
  // Or the same file could not be chosen again.
  chooser.value = '';
  if (file) void openAvatar(file);
});

const holdsFile = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
const dropping = (on: boolean) => document.documentElement.classList.toggle('dropping', on);
document.addEventListener('dragover', event => {
  if (!holdsFile(event)) return;
  // Without it the browser would open the file in place of the page.
  event.preventDefault();
  dropping(true);
});
document.addEventListener('dragleave', event => { if (!event.relatedTarget) dropping(false); });
document.addEventListener('drop', event => {
  if (!holdsFile(event)) return;
  event.preventDefault();
  dropping(false);
  const file = event.dataTransfer?.files[0];
  if (file) void openAvatar(file);
});

// The room of the page without WebGL is measured in heights of the window.
card.box.addEventListener('wb-frame', ({ detail }) => {
  card.box.style.setProperty('--wb-room-depth', (CARD_ROOM_DEPTH_MM / detail.screenHeightMm).toFixed(3));
});

// ---- Telemetry ----

const readouts = {
  eye: element('t-eye'), device: element('t-device'), tilt: element('t-tilt'), posture: element('t-posture'), source: element('t-source'), lookahead: element('t-lookahead'), fps: element('t-fps'),
};
let frames = 0, sinceMs = performance.now();

function tell({ eye, tiltDeg, posture, activeSource, lookaheadMs, screenWidthMm, screenHeightMm }: FrameState): void {
  frames++;
  const nowMs = performance.now(), passedMs = nowMs - sinceMs;
  if (passedMs < TELEMETRY_MS) return;
  readouts.eye.textContent = `${[eye.x, eye.y, eye.z].map(value => Math.round(value) || 0).join(', ')} mm`;
  const device = active.box.engine.detectedDevice?.name ?? '特定できません';
  readouts.device.textContent = `${device}（窓 ${Math.round(screenWidthMm)} × ${Math.round(screenHeightMm)} mm）`;
  readouts.tilt.textContent = `${tiltDeg.toFixed(1)}°`;
  const kept = describePosture(posture, tiltDeg);
  readouts.posture.textContent = kept || '–';
  readouts.source.textContent = activeSource;
  readouts.lookahead.textContent = `${lookaheadMs.toFixed(0)} ms`;
  hud.update(active.box, cameras.get(active.box), activeSource, kept);
  readouts.fps.textContent = (frames * 1000 / passedMs).toFixed(0);
  frames = 0;
  sinceMs = nowMs;
}
for (const { box } of views) box.addEventListener('wb-frame', ({ detail }) => tell(detail));

// ---- Actions ----

function describe({ camera }: PermissionResults, turns: boolean, tracks: boolean): string {
  if (camera === 'granted') {
    if (!tracks) return 'カメラを準備しています。最初は顔認識モデルの読み込みに時間がかかります。画面の正面に顔を向けてください。';
    return turns ? 'カメラとジャイロで動いています。' : 'カメラで動いています。';
  }
  if (camera === 'not-needed') return 'いまのトラッキング方式ではカメラを使いません。';
  if (!window.isSecureContext) return 'カメラとジャイロには HTTPS か localhost が必要です。';
  if (turns) return 'カメラを使えないため、ジャイロで動かします。';
  return 'カメラもジャイロも使えません。マウスで動かせます。';
}

function describeFailure(error: unknown): string {
  if (error instanceof Error && error.name === 'NotAllowedError') return 'カメラの使用が拒否されています。ブラウザーの設定で許可してください。';
  return `カメラを使えません（${reason(error)}）。もう一度「開始」を押してください。`;
}

function tellOutcome(): void {
  const message = failure ? describeFailure(failure.error)
    : answers ? describe(answers, active.box.engine.gyro.active, tracked)
    : asking === active.box ? '許可を確認しています。' : '';
  // Once it runs there is nothing left to start. What waits or went wrong stays to be read.
  start.hidden = tracked && !failure;
  note(outcome, message, { passes: !failure && answers !== null && (tracked || answers.camera !== 'granted') });
}

const usesCamera = (source: InputSourceKind) => source === 'camera' || source === 'camera+gyro';
for (const { box } of views) {
  box.addEventListener('wb-source-change', ({ detail }) => {
    tracked = usesCamera(detail.activeSource) || tracked && box === active.box;
    if (usesCamera(detail.activeSource)) failure = null;
    tellOutcome();
  });
  box.addEventListener('wb-source-error', ({ detail }) => {
    failure = detail;
    tracked = false;
    tellOutcome();
  });
}

async function ask(): Promise<void> {
  const { box } = active;
  asked = start.disabled = true;
  asking = box;
  answers = failure = null;
  tellOutcome();
  try {
    const results = await box.requestPermissions();
    // A computer without the sensor grants it too. Only a reading tells that it is there.
    await new Promise(resolve => setTimeout(resolve, FIRST_READING_MS));
    if (asking === box) answers = results;
  } catch (error) {
    console.error(error);
    if (asking === box) failure = { error };
  }
  // The other window may be asking by now.
  if (asking !== box) return;
  asking = null;
  start.disabled = box.disabled;
  tellOutcome();
}
start.disabled = active.box.disabled;
start.addEventListener('click', () => void ask());
element('recenter').addEventListener('click', () => {
  active.box.recenter();
  zoom.reset();
});

// ---- Settings ----

// The panel stands beside a wide window. If it was open as a sheet before, it would cover that.
matchMedia(WIDE).addEventListener('change', () => { settingsPanel.hidePopover(); });

const json = element('json'), copied = element('copied');
const showJson = () => {
  json.textContent = JSON.stringify(main.box.configStore, null, 2);
  copied.textContent = '';
};
main.box.configStore.subscribe(showJson);
showJson();

element('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(json.textContent ?? '');
    copied.textContent = 'コピーしました。';
  } catch {
    // Without HTTPS or the permission there is no clipboard, but the person can still copy what is selected.
    getSelection()?.selectAllChildren(json);
    copied.textContent = 'JSON を選択しました。コピー操作をしてください。';
  }
});

import { matchDeviceProfile } from '../core/index.js';
import type {
  CameraEyeMeasurement, ConfigStore, DeepPartial, DevicePosture, DeviceSignals, DeviceWorldPose, EyeSample, GyroSample, InputSink, InputSource, InputSourceKind,
  Quaternion, ScreenOrientationAngle, Vec3, WindowBoxConfig,
} from '../core/index.js';
import { defined, readScreenOrientationAngle, toScreenOrientationAngle } from './shared.js';

/** `ageMs` is how old the sample is; `timestampMs` is for a host that knows this page's `performance.now()`. */
type Stamp = { ageMs?: number; timestampMs?: number };

/** What a host may send. Without `screenOrientationAngle` the page's own counts. */
export type BridgeMessage =
  | { type: 'window-box:eyes'; x: number; y: number; z: number; tiltDeg?: number; confidence?: number; light?: number } & Stamp
  | {
    type: 'window-box:camera-eyes'; rightEyeCamMm: Vec3; leftEyeCamMm: Vec3; gimbalPanDeg?: number; gimbalTiltDeg?: number;
    screenOrientationAngle?: ScreenOrientationAngle; pictureUpright?: boolean; light?: number;
  } & Stamp
  | { type: 'window-box:gyro'; alpha?: number | null } & Omit<GyroSample, 'alpha' | 'timestampMs'> & Stamp
  | { type: 'window-box:world-pose' } & Omit<DeviceWorldPose, 'timestampMs'> & Stamp
  | { type: 'window-box:lost'; source?: InputSourceKind }
  | { type: 'window-box:screen'; widthMm: number; heightMm: number; tiltDeg?: number }
  | { type: 'window-box:device' } & Pick<DeviceSignals, 'appleMachineId' | 'model' | 'naturalOrientation' | 'screenWidthPt' | 'screenHeightPt'>
  | { type: 'window-box:config'; patch: DeepPartial<WindowBoxConfig> };

type Fields = Record<string, unknown>;

const KINDS: readonly unknown[] = ['camera', 'gyro', 'camera+gyro', 'external', 'pointer', 'idle'] satisfies InputSourceKind[];
const POSTURES: readonly unknown[] = ['handheld', 'table', 'stand', 'unknown'] satisfies DevicePosture[];
const OLDEST_MS = 500;

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null;
const string = (value: unknown) => typeof value === 'string' ? value : undefined;
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** When it was so. A stamp that cannot be of this page's clock counts as now: one in the future would shut out all others. */
function stampOf(ageMs: unknown, timestampMs?: unknown): number {
  const now = performance.now(), age = number(ageMs), stamp = number(timestampMs);
  if (age !== undefined) return now - Math.max(0, Math.min(OLDEST_MS, age));
  return stamp !== undefined && stamp <= now && stamp >= now - OLDEST_MS ? stamp : now;
}

function point(value: unknown): Vec3 | null {
  if (!isObject(value)) return null;
  const x = number(value.x), y = number(value.y), z = number(value.z);
  return x === undefined || y === undefined || z === undefined ? null : { x, y, z };
}

function quaternion(value: unknown): Quaternion | undefined {
  const axes = point(value), w = isObject(value) ? number(value.w) : undefined;
  return axes && w !== undefined ? { ...axes, w } : undefined;
}

/** Hands on eyes, their loss and the screen in the way that both inputs of this file need. */
class ExternalSink {
  // Goes along with the eyes that do not tell their own.
  private tiltDeg: number | undefined;
  constructor(readonly sink: InputSink) { }

  eyes(data: Fields, timestampMs: number, tiltDeg: unknown): boolean {
    const eye = point(data);
    if (!eye) return false;
    this.sink.pushScreenEyes(defined<EyeSample>({
      ...eye, timestampMs, tiltDeg: number(tiltDeg) ?? this.tiltDeg, confidence: number(data.confidence), light: number(data.light), source: 'external',
    }));
    return true;
  }

  screen(widthMm: unknown, heightMm: unknown, tiltDeg?: unknown): boolean {
    const tilt = number(tiltDeg);
    if (tilt !== undefined) {
      this.tiltDeg = tilt;
      this.sink.setMeasuredScreenTilt?.(tilt);
    }
    const width = number(widthMm), height = number(heightMm);
    if (width === undefined || height === undefined) return false;
    this.sink.setMeasuredScreenSize(width, height);
    return true;
  }
}

export type AppBridgeOptions = {
  /** Whose `message` events are heard; the window of the page if left out. */
  targetWindow?: Window | EventTarget;
  /** What `window-box:config` changes; without it that message is ignored. */
  configStore?: ConfigStore;
  /** The name of the `WKScriptMessageHandler` that `notifyHost` calls. */
  channelName?: string;
  /**
   * Which origins are heard besides the page itself; `'*'` is any. If left out: the native host, the page around this
   * one, and pages of the same origin.
   */
  allowedOrigins?: readonly string[];
};

type NativeHosts = {
  WindowBoxHost?: { postMessage?(message: string): void };
  webkit?: { messageHandlers?: Record<string, { postMessage(message: unknown): unknown } | undefined> };
  ReactNativeWebView?: { postMessage?(message: string): void };
};

/**
 * Lets the app around the page drive it: Flutter, WKWebView, Android's WebView and React Native send a `BridgeMessage`,
 * or its JSON, with `window.postMessage`; a page around an iframe does the same, and scripts may call `receive`.
 */
export class AppBridgeInput implements InputSource {
  readonly kind = 'external' as const;
  /** The settings and the size of the screen reach the page in every tracking mode. */
  readonly alwaysOn = true;
  private readonly host: EventTarget | undefined;
  private readonly options: AppBridgeOptions;
  private out: ExternalSink | null = null;
  private listening: AbortController | null = null;

  constructor(options: AppBridgeOptions = {}) {
    this.options = options;
    this.host = options.targetWindow ?? (typeof window === 'undefined' ? undefined : window);
  }

  start(sink: InputSink): void {
    this.stop();
    this.out = new ExternalSink(sink);
    this.listening = new AbortController();
    const { signal } = this.listening, hear = (event: Event) => {
      if (this.trusts(event as MessageEvent)) this.receive((event as MessageEvent).data);
    };
    this.host?.addEventListener('message', hear, { signal });
    // On Android, React Native tells the document instead, and that event does not reach the window.
    (this.host as Partial<Window> | undefined)?.document?.addEventListener('message', hear, { signal });
  }

  stop(): void {
    this.listening?.abort();
    this.listening = this.out = null;
  }

  dispose(): void { this.stop(); }

  /** Takes a message without the detour over the window. False if it is not understood or the input does not run. */
  receive(message: unknown): boolean {
    const data = typeof message === 'string' ? parsed(message) : message;
    if (!this.out || !isObject(data)) return false;
    const { sink } = this.out;
    switch (data.type) {
      case 'window-box:eyes':
        return this.out.eyes(data, stampOf(data.ageMs, data.timestampMs), data.tiltDeg);
      case 'window-box:camera-eyes': {
        const rightEyeCamMm = point(data.rightEyeCamMm), leftEyeCamMm = point(data.leftEyeCamMm);
        if (!rightEyeCamMm || !leftEyeCamMm) return false;
        sink.pushCameraEyes(defined<CameraEyeMeasurement>({
          rightEyeCamMm, leftEyeCamMm, timestampMs: stampOf(data.ageMs, data.timestampMs),
          gimbalPanDeg: number(data.gimbalPanDeg), gimbalTiltDeg: number(data.gimbalTiltDeg), light: number(data.light),
          screenOrientationAngle: toScreenOrientationAngle(data.screenOrientationAngle) ?? readScreenOrientationAngle(),
          pictureUpright: typeof data.pictureUpright === 'boolean' ? data.pictureUpright : undefined,
        }));
        return true;
      }
      case 'window-box:gyro': {
        const beta = number(data.beta), gamma = number(data.gamma);
        if (beta === undefined || gamma === undefined) return false;
        sink.pushGyro(defined<GyroSample>({
          alpha: number(data.alpha) ?? null, beta, gamma, timestampMs: stampOf(data.ageMs, data.timestampMs),
          screenOrientationAngle: toScreenOrientationAngle(data.screenOrientationAngle) ?? readScreenOrientationAngle(),
          rotationRateDegPerSec: number(data.rotationRateDegPerSec), linearAcceleration: number(data.linearAcceleration),
        }));
        return true;
      }
      case 'window-box:world-pose': {
        const pose = defined<DeviceWorldPose>({
          positionMm: point(data.positionMm) ?? undefined, quaternion: quaternion(data.quaternion), tiltDeg: number(data.tiltDeg),
          posture: POSTURES.includes(data.posture) ? data.posture as DevicePosture : undefined, ambientLight: number(data.ambientLight),
        });
        if (Object.keys(pose).length === 0) return false;
        sink.pushWorldPose?.({ ...pose, timestampMs: stampOf(data.ageMs, data.timestampMs) });
        return true;
      }
      case 'window-box:lost':
        if (data.source !== undefined && !KINDS.includes(data.source)) return false;
        sink.pushLost(data.source as InputSourceKind | undefined);
        return true;
      case 'window-box:screen':
        return this.out.screen(data.widthMm, data.heightMm, data.tiltDeg);
      case 'window-box:device': {
        const { naturalOrientation } = data, profile = matchDeviceProfile({
          appleMachineId: string(data.appleMachineId), model: string(data.model),
          naturalOrientation: naturalOrientation === 'portrait' || naturalOrientation === 'landscape' ? naturalOrientation : undefined,
          screenWidthPt: number(data.screenWidthPt), screenHeightPt: number(data.screenHeightPt),
        });
        // What the page found out by itself is better than nothing.
        if (!profile) return false;
        sink.setDetectedDevice?.(profile);
        return true;
      }
      case 'window-box:config':
        if (!this.options.configStore || !isObject(data.patch)) return false;
        this.options.configStore.update(data.patch);
        return true;
    }
    return false;
  }

  /**
   * Tells the native app something: through a `WindowBoxHost` that it has added to the page, its WebKit message handler
   * or React Native, whichever is there first. WebKit gets the object, the others its JSON. False without such an app.
   */
  notifyHost(message: Record<string, unknown>): boolean {
    const { WindowBoxHost, webkit, ReactNativeWebView } = globalThis as NativeHosts;
    const handler = webkit?.messageHandlers?.[this.options.channelName ?? 'WindowBoxHost'];
    if (WindowBoxHost?.postMessage) WindowBoxHost.postMessage(JSON.stringify(message));
    else if (handler) handler.postMessage(message);
    else if (ReactNativeWebView?.postMessage) ReactNativeWebView.postMessage(JSON.stringify(message));
    else return false;
    return true;
  }

  private trusts({ source, origin }: MessageEvent): boolean {
    const { allowedOrigins } = this.options, page = this.host as Partial<Window>;
    if (source && source === this.host) return true;
    if (allowedOrigins) return allowedOrigins.includes('*') || allowedOrigins.includes(origin);
    // Native apps have neither. A frame that is gone already has no source, but still an origin.
    if (!source && !origin) return true;
    return !!source && source === page.parent || origin !== 'null' && origin === page.location?.origin;
  }
}

/** The value of a JSON text, or null for the strings that others send around. */
function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

export type StreamInputOptions = {
  /** Server-sent events, each the JSON of `eyes`, `lost` or `screen`. */
  url: string;
  /** Gets a POST when somebody touches the screen while nobody is seen, so that the camera looks for them. */
  seekUrl?: string;
  withCredentials?: boolean;
  /** Turns the server's `at_ms` into a time of `performance.now()`, or gives null while the clocks do not agree. */
  toLocalTime?: (serverMs: number) => number | null;
  /** Told when a request to `seekUrl` fails; a console warning if left out. The stream itself is opened again. */
  onError?: (error: unknown) => void;
  /** Where `pointerdown` is heard; the window if left out. */
  target?: EventTarget;
  EventSource?: new (url: string, init?: EventSourceInit) => EventSource;
  fetch?: typeof globalThis.fetch;
};

const RETRY_MS = 1000, LONGEST_RETRY_MS = 30000, CLOSED = 2;

/** Listens to a server that tracks the viewer with a camera of its own. */
export class StreamInput implements InputSource {
  readonly kind = 'external' as const;
  private readonly options: StreamInputOptions;
  private out: ExternalSink | null = null;
  private stream: EventSource | null = null;
  private listening: AbortController | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private retryMs = RETRY_MS;
  private seen = false;

  constructor(options: StreamInputOptions) { this.options = options; }

  start(sink: InputSink): void {
    this.stop();
    this.out = new ExternalSink(sink);
    this.retryMs = RETRY_MS;
    this.connect();
    const { seekUrl, target = typeof window === 'undefined' ? undefined : window } = this.options;
    if (!seekUrl) return;
    this.listening = new AbortController();
    target?.addEventListener('pointerdown', () => { if (!this.seen) void this.seek(seekUrl); }, { capture: true, passive: true, signal: this.listening.signal });
  }

  stop(): void {
    clearTimeout(this.retry);
    this.stream?.close();
    this.listening?.abort();
    this.stream = this.listening = this.out = null;
    this.seen = false;
  }

  dispose(): void { this.stop(); }

  private connect(): void {
    const Source = this.options.EventSource ?? EventSource;
    const stream = this.stream = new Source(this.options.url, { withCredentials: this.options.withCredentials ?? false });
    stream.onopen = () => { this.retryMs = RETRY_MS; };
    stream.onmessage = ({ data }) => { if (stream === this.stream) this.receive(JSON.parse(data)); };
    stream.onerror = () => {
      if (stream !== this.stream) return;
      this.lose();
      // The browser opens a dropped stream again by itself, but not one that the server refused.
      if (stream.readyState !== CLOSED) return;
      clearTimeout(this.retry);
      this.retry = setTimeout(() => this.connect(), this.retryMs);
      this.retryMs = Math.min(LONGEST_RETRY_MS, this.retryMs * 2);
    };
  }

  private receive(data: unknown): void {
    if (!this.out || !isObject(data)) return;
    if (data.type === 'eyes') {
      const serverMs = number(data.at_ms), local = serverMs === undefined ? undefined : this.options.toLocalTime?.(serverMs);
      if (this.out.eyes(data, stampOf(data.ageMs ?? data.age, local), data.tiltDeg ?? data.tilt)) this.seen = true;
    } else if (data.type === 'lost') this.lose();
    else if (data.type === 'screen') this.out.screen(data.widthMm ?? data.width, data.heightMm ?? data.height, data.tiltDeg ?? data.tilt);
  }

  private lose(): void {
    this.seen = false;
    this.out?.sink.pushLost('external');
  }

  private async seek(url: string): Promise<void> {
    const { fetch = globalThis.fetch, onError = (error: unknown) => console.warn('window-box: the camera was not asked to look.', error) } = this.options;
    try {
      const response = await fetch(url, { method: 'POST', credentials: this.options.withCredentials ? 'include' : 'same-origin' });
      if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
    } catch (error) {
      onError(error);
    }
  }
}

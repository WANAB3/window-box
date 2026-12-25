import { matchDeviceProfile, type DetectedDeviceProfile, type DeviceSignals, type InputSink } from '../core/index.js';
import { defined } from './shared.js';

type UserAgentData = { platform?: string; getHighEntropyValues?(hints: string[]): Promise<{ model?: string }> };
type BrowserNavigator = Partial<Navigator> & { userAgentData?: UserAgentData };

const REFRESH_FRAMES = 15, REFRESH_WITHIN_MS = 1000;
// Safari draws 60 pictures a second on faster displays too, unless a person has changed that, so only more is evidence.
const FAST_HZ = 90;

const browser = () => (globalThis as { navigator?: BrowserNavigator }).navigator;

/** Which way up the device is made to be held, whichever way it is held now. */
function readNaturalOrientation(): 'portrait' | 'landscape' | undefined {
  const { type, angle } = globalThis.screen?.orientation ?? {};
  if (!type || typeof angle !== 'number') return undefined;
  return type.startsWith('landscape') === (angle % 180 === 0) ? 'landscape' : 'portrait';
}

/**
 * The inset of the notch: above an upright page and beside a turned one. Undefined where it is 0, which only says that
 * the page does not reach under it.
 */
function measureNotchInset(): number | undefined {
  if (typeof document === 'undefined' || !document.documentElement) return undefined;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;'
    + 'width:max(env(safe-area-inset-left,0px),env(safe-area-inset-right,0px));height:env(safe-area-inset-top,0px)';
  document.documentElement.append(probe);
  const { width, height } = probe.getBoundingClientRect();
  probe.remove();
  return Math.max(width, height) || undefined;
}

const hasShape = ({ screenWidthPt = 0, screenHeightPt = 0 }: DeviceSignals, short: number, long: number) =>
  Math.min(screenWidthPt, screenHeightPt) === short && Math.max(screenWidthPt, screenHeightPt) === long;

/** What a page can tell at once about the device that shows it. Empty outside a browser. */
export function readDeviceSignals(): DeviceSignals {
  const { userAgent, platform, maxTouchPoints, userAgentData } = browser() ?? {}, { screen, devicePixelRatio } = globalThis;
  const signals: DeviceSignals = defined({
    userAgent, platform: userAgentData?.platform || platform, maxTouchPoints, devicePixelRatio,
    screenWidthPt: screen?.width, screenHeightPt: screen?.height, naturalOrientation: readNaturalOrientation(),
  });
  // Only these iPhones differ in nothing else, and measuring makes the browser lay out the page.
  const safeAreaTopPx = /iPhone/.test(userAgent ?? '') && hasShape(signals, 375, 812) ? measureNotchInset() : undefined;
  return defined({ ...signals, safeAreaTopPx });
}

/** The model that Chrome tells only when it is asked. */
async function askModel(): Promise<string | undefined> {
  try {
    return (await browser()?.userAgentData?.getHighEntropyValues?.(['model']))?.model || undefined;
  } catch {
    // Not allowed here, such as in a frame: then the user agent is all there is.
    return undefined;
  }
}

/** The rate at which the browser draws, or undefined when it does not draw now, as in a hidden tab. */
function measureRefreshHz(): Promise<number | undefined> {
  if (typeof requestAnimationFrame !== 'function') return Promise.resolve(undefined);
  return new Promise(resolve => {
    const stamps: number[] = [];
    const finish = (hz?: number) => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      resolve(hz);
    };
    const timer = setTimeout(finish, REFRESH_WITHIN_MS);
    const step = (nowMs: number) => {
      stamps.push(nowMs);
      if (stamps.length <= REFRESH_FRAMES) frame = requestAnimationFrame(step);
      else {
        // The one in the middle, since a busy page leaves out frames.
        const gaps = stamps.slice(1).map((stamp, i) => stamp - stamps[i]!).sort((a, b) => a - b);
        finish(1000 / gaps[REFRESH_FRAMES >> 1]!);
      }
    };
    let frame = requestAnimationFrame(step);
  });
}

/**
 * Finds out which phone or tablet shows the page, and with it where the front camera is and how large the screen is.
 * `profile` holds what is known at once. `detect()` asks for the rest, and `learn()` takes what turns up later, such as
 * the label of the open camera, which `CameraInput` tells.
 */
export class DeviceInput {
  private signals: DeviceSignals;
  private found: DetectedDeviceProfile | null;
  private asked: Promise<DetectedDeviceProfile | null> | null = null;
  private readonly listeners = new Set<(profile: DetectedDeviceProfile | null) => void>();

  /** `known` is what a host knows better than the browser. */
  constructor(private readonly known: DeviceSignals = {}) {
    this.signals = { ...readDeviceSignals(), ...known };
    this.found = matchDeviceProfile(this.signals);
  }

  get profile(): DetectedDeviceProfile | null { return this.found; }

  /** Asks the browser once for what it does not tell at once. It asks the person nothing, and does not fail. */
  detect(): Promise<DetectedDeviceProfile | null> { return this.asked ??= this.ask(); }

  private async ask(): Promise<DetectedDeviceProfile | null> {
    const model = await askModel();
    if (model) this.learn({ model });
    if (this.found?.confidence === 'ambiguous' && hasShape(this.signals, 1024, 1366)) {
      const refreshHz = await measureRefreshHz();
      if (refreshHz !== undefined && refreshHz >= FAST_HZ) this.learn({ refreshHz });
    }
    return this.found;
  }

  /** Adds what has become known. */
  learn(signals: DeviceSignals): void {
    this.signals = { ...this.signals, ...signals, ...this.known };
    const profile = matchDeviceProfile(this.signals);
    if (JSON.stringify(profile) === JSON.stringify(this.found)) return;
    this.found = profile;
    for (const listener of [...this.listeners]) listener(profile);
  }

  /** Told after each change; returns what ends that. */
  subscribe(listener: (profile: DetectedDeviceProfile | null) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Tells the engine the device, now if it is known and at each change; returns what ends that. */
  attachToEngine(engine: Pick<InputSink, 'setDetectedDevice'>): () => void {
    if (this.found) engine.setDetectedDevice?.(this.found);
    return this.subscribe(profile => engine.setDetectedDevice?.(profile));
  }
}

/** What is known at once about the device that shows the page; null for a computer. */
export function detectBrowserDeviceSync(known?: DeviceSignals): DetectedDeviceProfile | null { return new DeviceInput(known).profile; }

/** The same with what the browser tells only when it is asked. */
export function detectBrowserDevice(known?: DeviceSignals): Promise<DetectedDeviceProfile | null> { return new DeviceInput(known).detect(); }

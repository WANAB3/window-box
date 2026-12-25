import type { GyroSample, InputSink, InputSource, ScreenOrientationAngle } from '../core/index.js';
import { defined, readScreenOrientationAngle } from './shared.js';

export type GyroPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export type GyroInputOptions = {
  /** Where `deviceorientation` and `devicemotion` are heard; the window if left out. */
  target?: EventTarget;
  getScreenOrientationAngle?: () => ScreenOrientationAngle;
};

type OrientationEventClass = { requestPermission?: () => Promise<PermissionState> };
type OrientationScope = { DeviceOrientationEvent?: OrientationEventClass; DeviceMotionEvent?: OrientationEventClass };

const orientationEvent = () => (globalThis as OrientationScope).DeviceOrientationEvent;

/** How long an axis is; undefined for a sensor that is not there. */
function magnitude(...axes: (number | null | undefined)[]): number | undefined {
  return axes.every(Number.isFinite) && axes.length > 0 ? Math.hypot(...axes as number[]) : undefined;
}

/** Without `devicemotion` a little less is known of whether the device lies still. That is no reason to go without the turn. */
async function askForMotion(): Promise<void> {
  try {
    await (globalThis as OrientationScope).DeviceMotionEvent?.requestPermission?.();
  } catch (error) {
    console.warn('window-box: the motion of the device is not told.', error);
  }
}

/** The gyroscope of the device that shows the page. */
export class GyroInput implements InputSource {
  readonly kind = 'gyro' as const;
  private readonly target: EventTarget | undefined;
  private readonly angle: () => ScreenOrientationAngle;
  private answer: 'granted' | 'denied' | null = null;
  private sink: InputSink | null = null;
  private listening: AbortController | null = null;
  private last: GyroSample | null = null;
  private motion: Pick<GyroSample, 'rotationRateDegPerSec' | 'linearAcceleration'> = {};

  constructor({ target, getScreenOrientationAngle }: GyroInputOptions = {}) {
    this.target = target ?? (typeof window === 'undefined' ? undefined : window);
    this.angle = getScreenOrientationAngle ?? (() => readScreenOrientationAngle() ?? 0);
  }

  /** Whether the browser knows the event. A computer without the sensor may know it too and never tell anything. */
  static isSupported(target: unknown = globalThis): boolean {
    return typeof (target as OrientationScope | null)?.DeviceOrientationEvent !== 'undefined';
  }

  /** Whether the person may have to be asked first, as on iOS and in newer versions of Chrome. */
  static needsPermission(): boolean {
    return typeof orientationEvent()?.requestPermission === 'function';
  }

  get permissionState(): GyroPermissionState {
    if (!GyroInput.isSupported()) return 'unsupported';
    return GyroInput.needsPermission() ? this.answer ?? 'prompt' : 'granted';
  }

  /**
   * Asks where that is needed; to be called while a tap is handled. An input that was started before listens from then
   * on. Outside a tap the browser does not ask: that gives `'denied'`, and `permissionState` stays `'prompt'`.
   */
  async requestPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
    if (!GyroInput.isSupported()) return 'unsupported';
    if (GyroInput.needsPermission()) {
      try {
        // Both at once: after an `await` it is no longer the tap that asks.
        const [answer] = await Promise.all([orientationEvent()!.requestPermission!(), askForMotion()]);
        if (answer === 'prompt') return 'denied';
        this.answer = answer;
      } catch (error) {
        if ((error as Error | null)?.name !== 'NotAllowedError') throw error;
        return 'denied';
      }
      if (this.answer !== 'granted') return 'denied';
    }
    // Safari looks at the permission only when a listener is added.
    this.listen();
    return 'granted';
  }

  /**
   * Without permission no readings come until `requestPermission()`. A browser that remembers it from an earlier visit
   * sends them at once.
   */
  start(sink: InputSink): void {
    this.stop();
    this.sink = sink;
    this.listen();
  }

  stop(): void {
    this.listening?.abort();
    this.listening = this.sink = this.last = null;
    this.motion = {};
  }

  dispose(): void { this.stop(); }

  private listen(): void {
    this.listening?.abort();
    if (!this.sink || !this.target) return;
    this.listening = new AbortController();
    const { signal } = this.listening;
    this.target.addEventListener('deviceorientation', event => this.receive(event as DeviceOrientationEvent), { signal });
    this.target.addEventListener('devicemotion', event => {
      const { rotationRate: turn, acceleration: push } = event as DeviceMotionEvent;
      this.motion = { rotationRateDegPerSec: magnitude(turn?.alpha, turn?.beta, turn?.gamma), linearAcceleration: magnitude(push?.x, push?.y, push?.z) };
    }, { signal });
    // The last reading holds in the turned screen too, so the picture does not wait for the next one.
    const turned = () => { if (this.last) this.push(this.last); };
    this.target.addEventListener('orientationchange', turned, { signal });
    if (typeof screen !== 'undefined') screen.orientation?.addEventListener?.('change', turned, { signal });
  }

  private receive({ alpha, beta, gamma, timeStamp }: DeviceOrientationEvent): void {
    // A device without the sensor tells nulls. Without a compass only alpha is missing.
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    this.answer = 'granted';
    this.push(defined({ alpha, beta: beta!, gamma: gamma!, timestampMs: timeStamp, ...this.motion }));
    // Each is told once, so that nothing old passes for the present.
    this.motion = {};
  }

  private push(sample: GyroSample): void {
    this.last = sample;
    this.sink?.pushGyro({ ...sample, screenOrientationAngle: this.angle() });
  }
}

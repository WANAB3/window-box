import { resolveScreenSize, restViewingDistanceMm, type InputSink, type InputSource } from '../core/index.js';
import { configReader, type ConfigSource } from './shared.js';

export type PointerBounds = { left: number; top: number; width: number; height: number };

export type PointerInputOptions = {
  /** What the pointer moves over; the whole page if left out. */
  element?: HTMLElement | EventTarget;
  /** The drawn area in the coordinates of `clientX` and `clientY`; the box of the element if left out. */
  getBounds?: () => PointerBounds;
  config?: ConfigSource;
  /** The eye idles once the pointer has left. Otherwise it stays where the pointer was. */
  loseOnLeave?: boolean;
  /** A finger moves the eye too. If left out it does not: it is there to press and scroll, and it covers what it touches. */
  allowTouch?: boolean;
};

const share = (value: number) => Math.max(0, Math.min(1, value));

/** Puts the eye straight before the pointer, for a screen without any sensor. */
export class PointerInput implements InputSource {
  readonly kind = 'pointer' as const;
  private readonly target: EventTarget | undefined;
  private readonly bounds: () => PointerBounds;
  private readonly config: ReturnType<typeof configReader>;
  private readonly loseOnLeave: boolean;
  private readonly allowTouch: boolean;
  private listening: AbortController | null = null;

  constructor({ element, getBounds, config, loseOnLeave = false, allowTouch = false }: PointerInputOptions = {}) {
    // The window never tells that the pointer has left, its root element does.
    this.target = element ?? (typeof document === 'undefined' ? undefined : document.documentElement);
    this.bounds = getBounds ?? (element && 'getBoundingClientRect' in element
      ? () => element.getBoundingClientRect()
      : () => ({ left: 0, top: 0, width: innerWidth, height: innerHeight }));
    this.config = configReader(config);
    this.loseOnLeave = loseOnLeave;
    this.allowTouch = allowTouch;
  }

  start(sink: InputSink): void {
    this.stop();
    this.listening = new AbortController();
    const options = { passive: true, signal: this.listening.signal };
    const listen = (type: string, told: (event: PointerEvent) => void) => this.target?.addEventListener(type, event => {
      if (this.allowTouch || (event as PointerEvent).pointerType !== 'touch') told(event as PointerEvent);
    }, options);
    listen('pointermove', event => this.follow(sink, event));
    listen('pointerdown', event => this.follow(sink, event));
    if (this.loseOnLeave) listen('pointerleave', () => sink.pushLost('pointer'));
  }

  stop(): void {
    this.listening?.abort();
    this.listening = null;
  }

  dispose(): void { this.stop(); }

  private follow(sink: InputSink, { clientX, clientY, timeStamp }: PointerEvent): void {
    const bounds = this.bounds();
    if (!(bounds.width > 0 && bounds.height > 0)) return;
    const { widthMm, heightMm } = resolveScreenSize(this.config().screen, { aspect: bounds });
    sink.pushScreenEyes({
      x: (share((clientX - bounds.left) / bounds.width) - 0.5) * widthMm,
      y: (0.5 - share((clientY - bounds.top) / bounds.height)) * heightMm,
      z: restViewingDistanceMm(heightMm),
      timestampMs: timeStamp, source: 'pointer',
    });
  }
}

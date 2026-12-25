import type { DevicePosture } from '../src/core/index.js';
import { MOST_ZOOM } from './stage.js';

/** `'auto'`: a phone in the hand is brought nearer by the hand, so there is no zoom. */
export type ZoomMode = 'auto' | 'on' | 'off';

export const allowsZoom = (mode: ZoomMode, posture: DevicePosture): boolean => mode === 'on' || mode === 'auto' && posture !== 'handheld';

/** What is left after this many seconds is a third, so that it has settled within 0.3 s. */
const EASE_SEC = 0.1;
export const ease = (from: number, to: number, seconds: number): number => to + (from - to) * Math.exp(-seconds / EASE_SEC);

/** Fingers that go twice as far apart, and a pixel of a wheel; browsers tell a pinch on a trackpad as a wheel with small steps. */
const PER_DOUBLING = 0.75, PER_WHEEL_PX = 0.0015, PER_PINCH_PX = 0.01, LINE_PX = 16;

export type Zoom = {
  /** Without it the figure goes back to its own size, and neither fingers nor a wheel do anything. */
  enable(on: boolean): void;
  /** How many times as large the figure is, `seconds` after the last frame. */
  at(seconds: number): number;
  reset(): void;
};

/** Two fingers or a wheel on `surface`, or `slider`, whose value is from 0 to 1. Each step on it is the same factor. */
export function createZoom(surface: HTMLElement, slider: HTMLInputElement): Zoom {
  const fingers = new Map<number, PointerEvent>();
  let wanted = 0, shown = 0, enabled = true;
  const want = (value: number) => {
    wanted = Math.max(0, Math.min(1, value));
    slider.value = String(wanted);
    slider.setAttribute('aria-valuetext', `${(MOST_ZOOM ** wanted).toFixed(1)}倍`);
  };
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return a && b && fingers.size === 2 ? Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) : null;
  };

  surface.addEventListener('pointerdown', event => { if (event.pointerType === 'touch') fingers.set(event.pointerId, event); });
  // A finger may leave the surface, or lift over something else.
  addEventListener('pointermove', event => {
    if (!fingers.has(event.pointerId)) return;
    const before = spread();
    fingers.set(event.pointerId, event);
    const after = spread();
    if (enabled && before && after) want(wanted + PER_DOUBLING * Math.log2(after / before));
  });
  for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, ({ pointerId }) => { fingers.delete(pointerId); });
  surface.addEventListener('wheel', event => {
    if (!enabled) return;
    // Or a pinch would zoom the page.
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : LINE_PX);
    want(wanted - pixels * (event.ctrlKey ? PER_PINCH_PX : PER_WHEEL_PX));
  }, { passive: false });
  slider.addEventListener('input', () => { if (enabled) want(slider.valueAsNumber); });
  want(0);

  return {
    enable(on) {
      if (on === enabled) return;
      enabled = on;
      if (!on) want(0);
    },
    at(seconds) {
      shown = ease(shown, wanted, seconds);
      if (Math.abs(shown - wanted) < 1e-4) shown = wanted;
      return MOST_ZOOM ** shown;
    },
    reset() { want(0); },
  };
}

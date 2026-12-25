import type { InputSink, LightModulator, WindowBoxEngine } from '../core/index.js';

// From the first line of a picture on the screen to the light of its middle.
const PANEL_MS = 10;
// Where the browser does not tell: two frames.
const USUAL_MS = 33;
const LONGEST_MS = 100;
// Two frames and a little. Longer means that pictures wait.
const QUEUE_MS = 41;
// The queue empties when nothing is drawn for this long.
const PAUSE_MS = 60;
const PATIENCE_MS = 4000, LONGEST_PATIENCE_MS = 120000;

const median = (list: readonly number[]) => [...list].sort((a, b) => a - b)[list.length >> 1]!;

type ElementTiming = PerformanceEntry & { identifier: string; renderTime: number };

/**
 * Measures how late what the page draws is seen, and helps to keep that short. A browser lets finished pictures wait in
 * a queue that never empties by itself while one picture follows another: a single late one makes all that follow a
 * frame later.
 */
export class LagMonitor {
  private readonly box: HTMLElement | null = null;
  private readonly observer: PerformanceObserver | null = null;
  private readonly sinks = new Map<InputSink, number | undefined>();
  private count = 0;
  private asked: { name: string; beganMs: number } | null = null;
  private nextMs = 0;
  private late: number[] = [];
  private pausedMs = -Infinity;
  private patienceMs = PATIENCE_MS;
  private vain = 0;

  constructor() {
    if (typeof document === 'undefined' || typeof PerformanceObserver === 'undefined') return;
    if (!PerformanceObserver.supportedEntryTypes?.includes('element')) return;
    // The browser tells when it first showed an element that is marked for it.
    this.box = document.createElement('div');
    this.box.setAttribute('aria-hidden', 'true');
    this.box.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:1;pointer-events:none;font:12px sans-serif;color:#888;opacity:.02';
    (document.body ?? document.documentElement).append(this.box);
    this.observer = new PerformanceObserver(list => this.told(list.getEntries() as ElementTiming[]));
    this.observer.observe({ type: 'element' });
  }

  /** From the beginning of the drawing until the picture is seen. */
  get ms(): number { return (this.late.length ? Math.min(LONGEST_MS, median(this.late)) : USUAL_MS) + PANEL_MS; }

  /** Pausing does not help: the pictures take too long to draw. */
  get stuck(): boolean { return this.vain >= 3; }

  /** To be called after each picture, with the time at which its drawing began. */
  drawn(beganMs: number): void {
    if (!this.box || beganMs < this.nextMs) return;
    // More often until it is known, and while it is not as it should be.
    this.nextMs = beganMs + (this.late.length > 2 && median(this.late) < QUEUE_MS ? 2500 : 300);
    this.asked = { name: `window-box-lag-${++this.count}`, beganMs };
    // A block: only one counts as the element of its text.
    const mark = document.createElement('div');
    mark.setAttribute('elementtiming', this.asked.name);
    mark.textContent = '.';
    this.box.replaceChildren(mark);
  }

  /** How long to draw nothing now, so that the waiting pictures get through; mostly 0. */
  pause(): number {
    if (this.late.length < 3) return 0;
    if (median(this.late) < QUEUE_MS) {
      this.vain = 0;
      this.patienceMs = PATIENCE_MS;
      return 0;
    }
    const now = performance.now();
    if (now - this.pausedMs < this.patienceMs) return 0;
    this.pausedMs = now;
    this.vain++;
    this.patienceMs = Math.min(LONGEST_PATIENCE_MS, this.patienceMs * 2);
    // What was measured holds no longer once the queue is empty.
    this.remember([]);
    return PAUSE_MS;
  }

  /** Tells the sink the lag, now and whenever it changes; returns what ends that. */
  attachToEngine(sink: InputSink, cameraLagMs?: number): () => void {
    this.sinks.set(sink, cameraLagMs);
    sink.setRenderLagMs(this.ms, cameraLagMs);
    return () => { this.sinks.delete(sink); };
  }

  dispose(): void {
    this.observer?.disconnect();
    this.box?.remove();
    this.sinks.clear();
  }

  private told(entries: ElementTiming[]): void {
    for (const { identifier, renderTime } of entries) {
      if (!this.asked || identifier !== this.asked.name) continue;
      const lateMs = renderTime - this.asked.beganMs;
      this.asked = null;
      this.remember([...this.late.slice(-4), lateMs]);
    }
  }

  private remember(late: number[]): void {
    const before = this.ms;
    this.late = late;
    if (this.ms !== before) for (const [sink, cameraLagMs] of this.sinks) sink.setRenderLagMs(this.ms, cameraLagMs);
  }
}

// The light of the picture swells and fades by a few hundredths for this long, in this mixture of slow waves.
const GLOW_MS = 3600, GLOW_EDGE_MS = 300, GLOW = 0.032;
const WAVES = [[2.1, 0], [3.3, 1], [4.9, 2]] as const;
const LONGEST_CAMERA_MS = 120;
const TRIES = 3, REST_MS = 20000;
// How long a face has to be there first, and the gap after which it counts as another one.
const QUIET_MS = 1500, GAP_MS = 200;

function glowAt(ms: number): number {
  if (ms < 0 || ms > GLOW_MS) return 1;
  const wave = WAVES.reduce((sum, [hertz, phase]) => sum + Math.sin(2 * Math.PI * hertz * ms / 1000 + phase), 0);
  return 1 + GLOW * wave * Math.min(1, ms / GLOW_EDGE_MS, (GLOW_MS - ms) / GLOW_EDGE_MS);
}

/** The stamp of a picture of the camera, and how bright the face is in it. */
export type FaceLightSample = readonly [timestampMs: number, light: number];

/**
 * How long after a picture is drawn the camera's stamp says that its light fell on the face: the lag of the screen and
 * that of the camera in one number. `drawnLightAt(ms)` is the light of what was drawn at that time. `null` when the face
 * does not follow the screen clearly.
 */
export function estimateGlowDelayMs(drawnLightAt: (ms: number) => number, faceSamples: readonly FaceLightSample[]): number | null {
  if (faceSamples.length < 60) return null;
  const half = faceSamples.length >> 1;
  const [all, first, second] = [faceSamples, faceSamples.slice(0, half), faceSamples.slice(half)].map(samples => bestDelay(drawnLightAt, samples));
  return all != null && first != null && second != null && Math.abs(first - second) <= 16 ? all : null;
}

function bestDelay(drawnLightAt: (ms: number) => number, samples: readonly FaceLightSample[]): number | null {
  const from = samples[0]![0], lights = samples.map(([, light]) => light);
  // The head moves too: that changes its light slowly, as a cubic does.
  const drift = samples.map(([at]) => {
    const t = (at - from) / 1000;
    return [1, t, t * t, t * t * t];
  });
  const without = fit(drift, lights).error;
  let found: { delay: number; error: number } | null = null;
  for (let delay = 20; delay <= 260; delay += 2) {
    const { error, values } = fit(drift.map((row, i) => [...row, drawnLightAt(samples[i]![0] - delay)]), lights);
    if (values[4]! > 0 && (!found || error < found.error)) found = { delay, error };
  }
  return found && found.error < without * 0.7 ? found.delay : null;
}

/** Least squares by the normal equations. */
function fit(rows: number[][], targets: number[]): { values: number[]; error: number } {
  const n = rows[0]!.length;
  const a = Array.from({ length: n }, (_, i) => [
    ...Array.from({ length: n }, (_, k) => rows.reduce((sum, row) => sum + row[i]! * row[k]!, i === k ? 1e-9 : 0)),
    rows.reduce((sum, row, r) => sum + row[i]! * targets[r]!, 0),
  ]);
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(a[k]![i]!) > Math.abs(a[pivot]![i]!)) pivot = k;
    [a[i], a[pivot]] = [a[pivot]!, a[i]!];
    for (let k = 0; k < n; k++) {
      if (k === i || !a[i]![i]) continue;
      const share = a[k]![i]! / a[i]![i]!;
      for (let m = i; m <= n; m++) a[k]![m]! -= share * a[i]![m]!;
    }
  }
  const values = a.map((row, i) => row[i] ? row[n]! / row[i]! : 0);
  const error = rows.reduce((sum, row, r) => sum + (targets[r]! - row.reduce((s, value, k) => s + value * values[k]!, 0)) ** 2, 0);
  return { values, error };
}

/**
 * Measures that delay with the viewer's face, once it has been there quietly for a moment. It tries three times.
 *
 * Nothing uses it by itself. `attachToEngine()` connects it: the pictures then have to be drawn
 * `FrameState.lightMultiplier` times as bright, and an input has to tell the `light` of the face, as `CameraInput` does
 * with `measureLight`.
 */
export class GlowCalibrator implements LightModulator {
  private readonly listeners = new Set<(delayMs: number) => void>();
  private found: number | null = null;
  private faces: FaceLightSample[] = [];
  private beganMs: number | null = null;
  private sinceMs = 0;
  private lastMs = -Infinity;
  private triesLeft = TRIES;

  constructor(onDelay?: (delayMs: number) => void) { if (onDelay) this.listeners.add(onDelay); }

  /** See `estimateGlowDelayMs`; null until it is found. Without `LagMonitor.ms` it is the lag of the camera. */
  get delayMs(): number | null { return this.found; }

  /**
   * Modulates the light of the engine's pictures, and once the delay is found tells the engine what of it is the
   * camera's, also where a host tells the eyes: all but `getRenderLagMs()`, which is what the engine was told last if
   * left out. With a `LagMonitor` that is `() => lag.ms`. Returns what ends that; the engine keeps the lag.
   */
  attachToEngine(engine: WindowBoxEngine, getRenderLagMs = () => engine.renderLagMs): () => void {
    const tell = (delayMs: number) => {
      const renderLagMs = getRenderLagMs();
      engine.setRenderLagMs(renderLagMs);
      engine.setCalibratedSourceLagMs(Math.max(0, Math.min(LONGEST_CAMERA_MS, delayMs - renderLagMs)));
    };
    const release = engine.setLightModulator(this);
    this.listeners.add(tell);
    if (this.found !== null) tell(this.found);
    return () => {
      release();
      this.listeners.delete(tell);
    };
  }

  multiplierAt(nowMs: number): number { return this.beganMs === null ? 1 : glowAt(nowMs - this.beganMs); }

  onFaceLight(timestampMs: number, light: number): void {
    if (this.triesLeft <= 0 || !Number.isFinite(light)) return;
    if (timestampMs - this.lastMs > GAP_MS) this.sinceMs = timestampMs;
    this.lastMs = timestampMs;
    if (this.beganMs === null) {
      if (timestampMs - this.sinceMs < QUIET_MS) return;
      this.beganMs = performance.now();
      this.faces = [];
      return;
    }
    const began = this.beganMs;
    if (timestampMs > began + 200) this.faces.push([timestampMs, light]);
    if (timestampMs < began + GLOW_MS + 250 && this.sinceMs < began) return;
    this.beganMs = null;
    this.sinceMs = timestampMs + REST_MS;
    this.triesLeft--;
    const delay = estimateGlowDelayMs(ms => glowAt(ms - began), this.faces);
    if (delay === null) return;
    this.triesLeft = 0;
    this.found = delay;
    for (const listener of [...this.listeners]) listener(delay);
  }

  /** Measures anew. */
  reset(): void {
    this.found = this.beganMs = null;
    this.faces = [];
    this.lastMs = -Infinity;
    this.triesLeft = TRIES;
  }

  /** Leaves the light alone from now on. */
  dispose(): void {
    this.reset();
    this.triesLeft = 0;
  }
}

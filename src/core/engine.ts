import { ConfigStore, resolveScreenSize } from './config.js';
import type { DetectedDeviceProfile } from './devices.js';
import { approach, EyeFilter, HOLD_LOST_SEC, resolveSmoothing } from './filter.js';
import { computeCssParallaxVars, computeTiltedGlassMatrices } from './frustum.js';
import { cameraToScreen, deviceOrientationToQuaternion, GyroTracker, invertQuaternion, limitAside, restViewingDistanceMm, rotateVector, WORLD_TO_EARTH, worldToEarth } from './geometry.js';
import type {
  CameraEyeMeasurement, DeepPartial, DeviceWorldPose, EyeSample, FrameState, GyroSample, InputSink, InputSource, InputSourceKind, LightModulator,
  Quaternion, ScreenOrientationAngle, Vec3, ViewportBounds, WindowBoxConfig,
} from './types.js';

// Two frames until a picture is on the screen and the light of its middle, and a webcam at 60 pictures a second.
export const USUAL_RENDER_LAG_MS = 43;
const USUAL_CAMERA_LAG_MS = 40;
const FURTHEST_LAG_MS = 200;
// An input that has been silent for this long gives way to a lesser one.
const SILENT_MS = 500;
// So long after the last reading of the gyroscope there will be none until the device moves.
const SENSOR_QUIET_MS = 100;
// A camera or a host that has been silent for this long is gone without having said so.
const STALE_DRIVER_MS = 3000;
const TILT_EASE_SEC = 0.09;
// The gyroscope's tilt is steady already, and only its beginning must not be a step.
const STEADY_TILT_EASE_SEC = 0.03;
// How long the places of the device are remembered, for pictures of the camera that come late.
const PLACES_MS = 600;
const NEAREST_MM = 50, FURTHEST_MM = 5000;

type Driver = Exclude<InputSourceKind, 'idle' | 'camera+gyro'>;
const RANK: Record<Driver, number> = { external: 3, camera: 2, pointer: 1, gyro: 0 };

const now = (): number => (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now();
const finite = (...values: number[]) => values.every(Number.isFinite);
const within = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const driverOf = (kind: InputSourceKind): Driver | null => kind === 'idle' ? null : kind === 'camera+gyro' ? 'camera' : kind;

/** `'failed'`: its start was rejected, but it may go on by itself later, as a camera does at a tap. */
type SourceEntry = { source: InputSource; state: 'idle' | 'started' | 'failed' };

/** Whether the tracking mode lets that input move the eye. */
function drives({ tracking: { mode } }: WindowBoxConfig, driver: Driver): boolean {
  return mode === 'auto' || mode === driver || mode === 'camera+gyro' && (driver === 'camera' || driver === 'gyro');
}

/** Whether the settings need an input of that kind. The gyroscope also measures the tilt of the screen. */
export function engineNeedsSource(config: WindowBoxConfig, kind: InputSourceKind): boolean {
  if (kind === 'idle') return false;
  if (kind === 'camera+gyro') return engineNeedsSource(config, 'camera') || engineNeedsSource(config, 'gyro');
  return drives(config, kind) || kind === 'gyro' && config.screen.tiltMode === 'auto';
}

export type FrameOptions = {
  nowMs?: number;
  /** The shape of the drawn area, of which the screen's size takes the shape unless it was set by hand. */
  viewportWidthPx?: number;
  viewportHeightPx?: number;
  /** See `TiltedGlassOptions.worldWindowHeight`. */
  worldWindowHeight?: number;
  /** The person wants less motion: the eye stands still without a viewer, if `idle` is `'auto'`. */
  reducedMotion?: boolean;
};

export type EngineOptions = {
  /** Settings that are shared with others or kept. */
  store?: ConfigStore;
  /** What the engine's own settings start with, when no `store` is given. */
  config?: DeepPartial<WindowBoxConfig>;
  /**
   * Told when an input that a change of the settings called for does not start. Without it that is an unhandled
   * rejection.
   */
  onSourceError?: (error: unknown, kind: InputSourceKind) => void;
};

/** Turns what the inputs tell into what each picture is drawn with. It needs no DOM and draws nothing itself. */
export class WindowBoxEngine implements InputSink {
  readonly config: ConfigStore;
  readonly gyro = new GyroTracker();
  private readonly filter: EyeFilter;
  private readonly onSourceError: EngineOptions['onSourceError'];
  private readonly sources = new Map<InputSourceKind, SourceEntry>();
  private readonly listeners = new Set<(state: FrameState) => void>();
  private readonly unsubscribe: () => void;
  private running = false;
  private disposed = false;

  private driver: Driver | null = null;
  /** Whose viewer is not seen just now, and may be back in a moment. */
  private missing: Driver | null = null;
  private heardMs = -Infinity;
  private raw: Vec3 | null = null;
  /** As an input has told it; `'gyro'` is as the gyroscope measures it from picture to picture. */
  private tiltTarget: number | 'gyro' | null = null;
  private tiltShown: number | null = null;
  private rollShown: number | null = null;
  private drawnMs: number | null = null;
  private measured: { widthMm: number; heightMm: number } | null = null;
  private boxOffset = { boxOffsetXMm: 0, boxOffsetYMm: 0 };
  private aspect: { width: number; height: number } | null = null;
  private device: DetectedDeviceProfile | null = null;
  private lagMs = USUAL_RENDER_LAG_MS;
  private cameraLagMs = USUAL_CAMERA_LAG_MS;
  private calibratedSourceLagMs: number | null = null;
  private lightModulator: LightModulator | null = null;
  /** How the device was held for the last picture of the camera, where no gyroscope tells it. */
  private cameraAngle: ScreenOrientationAngle | undefined;

  // What AR tells of the device: when at all, its tilt and its turn, and where it was lately, the newest last.
  private worldMs = -Infinity;
  private worldTiltMs = -Infinity;
  private worldTurnMs = -Infinity;
  /** When the device told last how it is turned. */
  private turnedMs = -Infinity;
  private places: { ms: number; at: Vec3 }[] = [];
  private origin: Vec3 | null = null;
  /** Where the device was for the last picture of the camera. */
  private anchorPlace: Vec3 | null = null;
  private ambientLight: number | null = null;

  constructor({ store, config, onSourceError }: EngineOptions = {}) {
    this.config = store ?? new ConfigStore({ initial: config });
    this.onSourceError = onSourceError;
    this.filter = new EyeFilter(resolveSmoothing(this.config.get().tracking));
    this.unsubscribe = this.config.subscribe(changed => {
      this.filter.smoothing = resolveSmoothing(changed.tracking);
      const from = this.driver ?? this.missing;
      if (from && !drives(changed, from)) this.lose();
      void this.sync();
    });
  }

  // ---- Inputs ----

  /** Adds an input in place of the one of its kind. It runs while the engine does and the settings need it. */
  async attachSource(source: InputSource): Promise<void> {
    if (this.sources.get(source.kind)?.source !== source) {
      this.detachSource(source.kind);
      this.sources.set(source.kind, { source, state: 'idle' });
    }
    await this.launch(source.kind);
  }

  detachSource(kind: InputSourceKind): void {
    const entry = this.sources.get(kind);
    if (!entry) return;
    this.sources.delete(kind);
    this.halt(kind, entry);
    entry.source.dispose?.();
  }

  /** Starts the inputs. When some do not start, the others still run and the first error is thrown. */
  async start(): Promise<void> {
    if (this.disposed) throw new Error('This WindowBoxEngine is disposed.');
    this.running = true;
    const failed = (await Promise.allSettled([...this.sources.keys()].map(kind => this.launch(kind)))).find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
  }

  stop(): void {
    this.running = false;
    for (const [kind, entry] of this.sources) this.halt(kind, entry);
    this.lose();
  }

  /** Stops for good. A store that was handed in stays usable. */
  dispose(): void {
    this.stop();
    for (const kind of [...this.sources.keys()]) this.detachSource(kind);
    this.disposed = true;
    this.lightModulator = null;
    this.unsubscribe();
    this.listeners.clear();
  }

  private wants(kind: InputSourceKind, source: InputSource): boolean {
    return source.alwaysOn === true || engineNeedsSource(this.config.get(), kind);
  }

  private async launch(kind: InputSourceKind): Promise<void> {
    const entry = this.sources.get(kind);
    if (!entry || entry.state === 'started' || !this.running || !this.wants(kind, entry.source)) return;
    entry.state = 'started';
    try {
      await entry.source.start(this);
    } catch (error) {
      entry.state = 'failed';
      throw error;
    }
  }

  private halt(kind: InputSourceKind, entry: SourceEntry): void {
    if (entry.state === 'idle') return;
    entry.state = 'idle';
    entry.source.stop();
    if (this.eyeIsFrom(kind)) this.lose();
    // What a stopped input measured no longer holds. These two never measure the tilt, and a host tells it only once.
    if (kind !== 'camera' && kind !== 'pointer' && !(kind === 'external' && this.tiltTarget === 'gyro')) this.tiltTarget = null;
    if (kind === 'gyro' || kind === 'camera+gyro') {
      this.leaveAnchor();
      this.gyro.reset();
    }
    if (kind === 'external') this.forgetWorld();
  }

  /** Starts and stops inputs as the settings now need them: a camera that nobody needs must not see. */
  private async sync(): Promise<void> {
    await Promise.all([...this.sources].map(async ([kind, entry]) => {
      if (!this.wants(kind, entry.source)) return this.halt(kind, entry);
      try {
        await this.launch(kind);
      } catch (error) {
        if (!this.onSourceError) throw error;
        this.onSourceError(error, kind);
      }
    }));
  }

  // ---- What the inputs tell ----

  pushScreenEyes({ x, y, z, timestampMs = now(), tiltDeg, light, confidence = 1, source = 'external' }: EyeSample): void {
    const driver = driverOf(source);
    if (this.disposed || !driver || !(confidence > 0)) return;
    if (tiltDeg !== undefined) this.setMeasuredScreenTilt(tiltDeg);
    this.tellLight(timestampMs, light);
    this.accept(driver, { x, y, z }, timestampMs);
  }

  pushCameraEyes(measurement: CameraEyeMeasurement): void {
    const { rightEyeCamMm: a, leftEyeCamMm: b, timestampMs = now(), gimbalPanDeg = 0, gimbalTiltDeg = 0, pictureUpright, light } = measurement;
    if (this.disposed || !finite(gimbalPanDeg, gimbalTiltDeg)) return;
    this.tellLight(timestampMs, light);
    // The screen frame has turned with the device, which a gyroscope would have told.
    if (!this.gyro.active && this.cameraAngle !== undefined && measurement.screenOrientationAngle !== undefined && measurement.screenOrientationAngle !== this.cameraAngle) this.giveUp();
    this.cameraAngle = measurement.screenOrientationAngle;
    const { widthMm, heightMm } = this.screenSize();
    const eye = cameraToScreen({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, {
      camera: this.config.get().camera, screenWidthMm: widthMm, screenHeightMm: heightMm, screenTiltDeg: this.tilt(),
      screenOrientationAngle: measurement.screenOrientationAngle ?? this.gyro.screenOrientationAngle,
      gimbalPanDeg, gimbalTiltDeg, pictureUpright, detectedDevice: this.device, ...this.boxOffset,
    });
    this.accept('camera', eye, timestampMs);
  }

  pushGyro(sample: GyroSample): void {
    const { alpha, beta, gamma, timestampMs = now() } = sample;
    if (this.disposed || !finite(beta, gamma, timestampMs) || alpha !== null && !finite(alpha)) return;
    const before = this.gyro.screenOrientationAngle, { screenOrientationAngle: angle = before } = sample;
    // AR knows the turn better, and its heading is another.
    if (timestampMs - this.worldTurnMs < STALE_DRIVER_MS && angle === before) return;
    if (this.worldTurnMs > -Infinity && angle === before) this.gyro.rebase(deviceOrientationToQuaternion(alpha, beta, gamma, angle));
    this.worldTurnMs = -Infinity;
    this.gyro.update(sample, timestampMs, this.config.get().tracking.gyroRecenterSec);
    // The device was turned to its other side, and the screen frame with it: old samples are of no use.
    if (angle !== before) this.lose();
    this.useTurn(timestampMs);
  }

  /** The device has turned: so has its tilt, and an eye that nothing sees is aside of it. */
  private useTurn(atMs: number): void {
    if (atMs - this.worldTiltMs >= STALE_DRIVER_MS) this.tiltTarget = 'gyro';
    this.turnedMs = atMs;
    this.seeByTurn(atMs);
  }

  private seeByTurn(atMs: number): void {
    const { x, y, z } = this.gyro.parallaxEye(restViewingDistanceMm(this.screenSize().heightMm), this.config.get().tracking.gyroSensitivity);
    const shift = this.shiftSince(this.origin) ?? { x: 0, y: 0, z: 0 };
    this.accept('gyro', limitAside({ x: x + shift.x, y: y + shift.y, z: z + shift.z }), atMs);
  }

  pushWorldPose({ positionMm, quaternion, tiltDeg, posture, ambientLight, timestampMs = now() }: DeviceWorldPose): void {
    if (this.disposed || !finite(timestampMs) || timestampMs < this.worldMs) return;
    this.worldMs = timestampMs;
    if (posture) this.gyro.tellPosture(posture);
    if (ambientLight !== undefined && Number.isFinite(ambientLight)) this.ambientLight = Math.max(0, ambientLight);
    if (positionMm && finite(positionMm.x, positionMm.y, positionMm.z)) {
      const at = { x: positionMm.x, y: positionMm.y, z: positionMm.z };
      this.origin ??= at;
      this.places.push({ ms: timestampMs, at });
      while (this.places.length > 2 && this.places[0]!.ms < timestampMs - PLACES_MS) this.places.shift();
    }
    if (quaternion) this.turnInWorld(quaternion, timestampMs);
    if (tiltDeg !== undefined && Number.isFinite(tiltDeg)) {
      this.worldTiltMs = timestampMs;
      this.setMeasuredScreenTilt(tiltDeg);
    }
    if (this.gyro.active) this.useTurn(timestampMs);
  }

  private turnInWorld({ x, y, z, w }: Quaternion, atMs: number): void {
    const size = Math.hypot(x, y, z, w);
    if (!(size > 1e-6 && size < Infinity)) return;
    const turn = { x: x / size, y: y / size, z: z / size, w: w / size };
    if (atMs - this.worldTurnMs >= STALE_DRIVER_MS) this.gyro.rebase(worldToEarth(turn));
    this.worldTurnMs = atMs;
    this.gyro.updateFromWorld(turn, atMs, this.config.get().tracking.gyroRecenterSec);
  }

  private forgetWorld(): void {
    this.anchorPlace = this.origin = this.ambientLight = null;
    this.places = [];
    this.worldMs = this.worldTiltMs = this.worldTurnMs = -Infinity;
    this.gyro.tellPosture('unknown');
  }

  /** Where the device was at that time, as far as it is remembered. */
  private placeAt(ms: number): Vec3 | null {
    const { places } = this, after = places.findIndex(place => place.ms >= ms), b = places.at(after), a = places[after - 1];
    if (!b || after <= 0 || !a) return b?.at ?? null;
    const share = (ms - a.ms) / (b.ms - a.ms), mix = (axis: 'x' | 'y' | 'z') => a.at[axis] + (b.at[axis] - a.at[axis]) * share;
    return { x: mix('x'), y: mix('y'), z: mix('z') };
  }

  /**
   * How far an eye that stays where it is in the room has moved in the screen frame while the device went from `from` to
   * `to`. Without the turn of the device in that room it faces along its `-z`.
   */
  private shiftSince(from: Vec3 | null, to: Vec3 | null = this.places.at(-1)?.at ?? null, turn: Quaternion = this.gyro.steadyQuaternion): Vec3 | null {
    if (!from || !to) return null;
    const back = { x: from.x - to.x, y: from.y - to.y, z: from.z - to.z };
    if (this.worldTurnMs > -Infinity) return rotateVector(invertQuaternion(turn), rotateVector(WORLD_TO_EARTH, back));
    const lean = (this.tiltShown ?? this.tilt()) * Math.PI / 180, sin = Math.sin(lean), cos = Math.cos(lean);
    return { x: back.x, y: back.y * cos - back.z * sin, z: back.y * sin + back.z * cos };
  }

  pushLost(source?: InputSourceKind): void {
    if (!this.driver || source !== undefined && !this.eyeIsFrom(source)) return;
    this.filter.lost();
    // The anchor stays: whoever is still there is seen from where the device has turned to since.
    this.missing = this.driver;
    this.driver = this.raw = null;
  }

  private eyeIsFrom(source: InputSourceKind): boolean {
    const from = this.driver ?? this.missing;
    return from !== null && (driverOf(source) === from || source === 'camera+gyro' && from === 'gyro');
  }

  setMeasuredScreenSize(widthMm: number, heightMm: number): void {
    if (finite(widthMm, heightMm) && widthMm > 10 && heightMm > 10) this.measured = { widthMm, heightMm };
  }

  setViewportBounds({ boxWidthMm, boxHeightMm, boxOffsetXMm = 0, boxOffsetYMm = 0 }: ViewportBounds): void {
    this.setMeasuredScreenSize(boxWidthMm, boxHeightMm);
    this.setBoxOffset(boxOffsetXMm, boxOffsetYMm);
  }

  protected setBoxOffset(boxOffsetXMm: number, boxOffsetYMm: number): void {
    if (finite(boxOffsetXMm, boxOffsetYMm)) this.boxOffset = { boxOffsetXMm, boxOffsetYMm };
  }

  setDetectedDevice(profile: DetectedDeviceProfile | null): void { this.device = profile; }

  /** The device that shows the picture, or null while it is not known. */
  get detectedDevice(): DetectedDeviceProfile | null { return this.device; }

  setMeasuredScreenTilt(tiltDeg: number): void {
    if (Number.isFinite(tiltDeg)) this.tiltTarget = within(tiltDeg, -90, 90);
  }

  setRenderLagMs(lagMs: number, cameraLagMs?: number): void {
    if (Number.isFinite(lagMs)) this.lagMs = within(lagMs, 0, FURTHEST_LAG_MS);
    if (cameraLagMs !== undefined && Number.isFinite(cameraLagMs)) this.cameraLagMs = within(cameraLagMs, 0, FURTHEST_LAG_MS);
  }

  /**
   * From the light on the camera to the stamp of its sample, as measured with the samples themselves, by whichever input
   * tells them. It counts for `'camera'` and `'external'` before every `cameraLagMs`; `null` forgets it.
   */
  setCalibratedSourceLagMs(lagMs: number | null): void {
    if (lagMs === null || Number.isFinite(lagMs)) this.calibratedSourceLagMs = lagMs === null ? null : within(lagMs, 0, FURTHEST_LAG_MS);
  }

  /** A host that was not measured is taken at its word: its stamps are the time of the light. */
  private sourceLagMs(driver: Driver | null): number {
    if (driver !== 'camera' && driver !== 'external') return 0;
    return this.calibratedSourceLagMs ?? (driver === 'camera' ? this.cameraLagMs : 0);
  }

  /** From the drawing of a picture until it is seen, as `setRenderLagMs` told it last. */
  get renderLagMs(): number { return this.lagMs; }

  /** Lets it decide on `FrameState.lightMultiplier`, in place of the one before; returns what ends that. */
  setLightModulator(modulator: LightModulator | null): () => void {
    this.lightModulator = modulator;
    return () => { if (this.lightModulator === modulator) this.lightModulator = null; };
  }

  private tellLight(atMs: number, light: number | undefined): void {
    if (light !== undefined && finite(atMs, light)) this.lightModulator?.onFaceLight(atMs, light);
  }

  /** The way the device is held now becomes the middle. */
  recenter(): void {
    // Nobody waits for a face that is not seen after having asked for the middle.
    if (this.missing) this.lose();
    this.gyro.recenter();
    this.origin = this.places.at(-1)?.at ?? null;
  }

  private lose(): void {
    this.filter.lost();
    this.leaveAnchor();
    this.driver = this.missing = this.raw = null;
    this.heardMs = -Infinity;
  }

  /** The same where the eye that was held is of the screen as it was before. */
  private giveUp(): void {
    this.lose();
    this.filter.giveUp();
  }

  /** The eye stays where the way of the device since the last picture of the camera has brought it. */
  private leaveAnchor(): void {
    const shift = this.shiftSince(this.anchorPlace);
    this.filter.rotate(this.gyro.turnSinceAnchor());
    if (shift) this.filter.shift(shift);
    this.gyro.releaseAnchor();
    this.anchorPlace = null;
  }

  private accept(driver: Driver, eye: Vec3, atMs: number): void {
    const config = this.config.get();
    if (!drives(config, driver) || !finite(eye.x, eye.y, eye.z, atMs)) return;
    if (!(eye.z > NEAREST_MM && Math.max(Math.abs(eye.x), Math.abs(eye.y), eye.z) < FURTHEST_MM)) return;
    // The best input drives; a lesser one waits until it is lost or silent.
    if (this.driver && RANK[driver] < RANK[this.driver] && atMs - this.heardMs < SILENT_MS) return;
    const before = this.driver ?? this.missing;
    // A gyroscope always tells something. Were it let in each time a face is not found, the eye would go to and fro.
    if (driver === 'gyro' && (before === 'camera' || before === 'external') && atMs - this.heardMs < HOLD_LOST_SEC * 1000) return;
    const changes = driver !== before;
    const fuses = driver === 'camera' && drives(config, 'gyro') && this.gyro.active;
    if (!changes && atMs <= this.heardMs) return;
    // What the picture shows was before its stamp.
    const lightMs = atMs - this.sourceLagMs(driver), place = driver === 'camera' ? this.placeAt(lightMs) : null;
    const pose = fuses ? this.poseAt(lightMs, eye, place) : undefined;
    if (changes) this.leaveAnchor();
    else {
      this.filter.rotate(this.gyro.turnSinceAnchor(pose));
      const shift = this.shiftSince(this.anchorPlace, place, pose);
      if (shift) this.filter.shift(shift);
    }
    if (!this.filter.sample(eye, atMs, { fresh: changes })) return;
    if (pose) this.gyro.anchorToCamera(eye, pose);
    else this.gyro.releaseAnchor();
    this.anchorPlace = place;
    this.driver = driver;
    this.missing = null;
    this.heardMs = atMs;
    this.raw = eye;
  }

  /**
   * How the device was turned when the camera saw the eye there. A hand that trembles moves the eye in the picture, and
   * the turn as it was measured undoes that. But the sensor also takes the jerks of a hand for turns that no picture
   * shows. So that one counts, the measured or the steady one, with which the viewer has moved less.
   */
  private poseAt(ms: number, eye: Vec3, place: Vec3 | null): Quaternion {
    const measured = this.gyro.quaternionAt(ms), steady = this.gyro.steadyQuaternionAt(ms);
    const far = (pose: Quaternion) => this.filter.distanceTo(eye, this.gyro.turnSinceAnchor(pose), this.shiftSince(this.anchorPlace, place, pose) ?? { x: 0, y: 0, z: 0 });
    return far(measured) < far(steady) ? measured : steady;
  }

  // ---- What a picture is drawn with ----

  /** Told of every frame; returns what ends that. */
  subscribe(listener: (state: FrameState) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** The tilt that is measured or set, before easing. */
  private tilt(): number {
    const { tiltMode, tiltDeg } = this.config.get().screen;
    if (tiltMode !== 'auto' || this.tiltTarget === null) return tiltDeg;
    return this.tiltTarget === 'gyro' ? this.gyro.tiltDeg : this.tiltTarget;
  }

  /** Only what measures the tilt also knows how the device is rolled. */
  private roll(): number {
    return this.config.get().screen.tiltMode === 'auto' ? this.gyro.rollDeg : 0;
  }

  private worldPosition(): Vec3 | null {
    const at = this.places.at(-1)?.at, { origin } = this;
    return at && origin ? { x: at.x - origin.x, y: at.y - origin.y, z: at.z - origin.z } : null;
  }

  /** The physical size of the drawn area, as far as it is known. */
  screenSize(): { widthMm: number; heightMm: number } {
    return resolveScreenSize(this.config.get().screen, { aspect: this.aspect, measured: this.measured ?? this.deviceScreenSize() });
  }

  /** The largest area of the drawn shape on the screen of the device, as it is held. What is drawn smaller has to be measured. */
  private deviceScreenSize(): { widthMm: number; heightMm: number } | null {
    if (!this.device) return null;
    const { widthMm, heightMm } = this.device, { aspect } = this;
    // The shape of what is drawn is only a guess: a wide strip may be on an upright screen.
    const turned = this.gyro.active || !aspect ? this.gyro.screenOrientationAngle % 180 !== 0 : (aspect.width > aspect.height) !== (widthMm > heightMm);
    const screen = turned ? { widthMm: heightMm, heightMm: widthMm } : { widthMm, heightMm };
    if (!aspect) return screen;
    const scale = Math.min(screen.widthMm / aspect.width, screen.heightMm / aspect.height);
    return { widthMm: aspect.width * scale, heightMm: aspect.height * scale };
  }

  /** To be called once for each picture, when its drawing begins. */
  frame({ nowMs = now(), viewportWidthPx = 0, viewportHeightPx = 0, worldWindowHeight, reducedMotion = false }: FrameOptions = {}): FrameState {
    const { screen, tracking } = this.config.get();
    if (viewportWidthPx > 0 && viewportHeightPx > 0) {
      const turned = this.aspect && (this.aspect.width > this.aspect.height) !== (viewportWidthPx > viewportHeightPx);
      this.aspect = { width: viewportWidthPx, height: viewportHeightPx };
      // Without a gyroscope nothing else tells that the screen on which the viewer was last seen has turned.
      if (turned && this.missing) this.giveUp();
    }
    const { widthMm: screenWidthMm, heightMm: screenHeightMm } = this.screenSize();
    if ((this.driver === 'camera' || this.driver === 'external') && nowMs - this.heardMs > STALE_DRIVER_MS) this.lose();

    if (nowMs - this.worldMs > STALE_DRIVER_MS && this.gyro.active) this.gyro.tellPosture('unknown');
    this.gyro.advance(nowMs);
    // Browsers tell nothing while the device lies still, but the steady turn and its middle still settle.
    if (this.gyro.active && nowMs - this.turnedMs > SENSOR_QUIET_MS) this.seeByTurn(nowMs);
    const seconds = this.drawnMs === null ? 0 : Math.max(0, nowMs - this.drawnMs) / 1000, target = this.tilt();
    this.drawnMs = nowMs;
    const easeSec = screen.tiltMode === 'auto' && this.tiltTarget === 'gyro' ? STEADY_TILT_EASE_SEC : TILT_EASE_SEC;
    this.tiltShown = this.tiltShown === null ? target : this.tiltShown + (target - this.tiltShown) * approach(seconds, easeSec);
    const tiltDeg = this.tiltShown, roll = this.roll();
    const rollDeg = this.rollShown = this.rollShown === null ? roll : this.rollShown + (roll - this.rollShown) * approach(seconds, STEADY_TILT_EASE_SEC);

    const lookaheadMs = tracking.predictionMs === 'auto' ? this.lagMs + this.sourceLagMs(this.driver) : tracking.predictionMs;
    const byCamera = this.driver === 'camera' || this.missing === 'camera';
    const turn = byCamera && this.gyro.active ? this.gyro.turnSinceAnchor() : undefined;
    const sinceOrigin = this.shiftSince(this.origin);
    const eye = this.filter.at(nowMs + lookaheadMs, {
      screenHeightMm, tiltDeg, turn, shift: byCamera && this.shiftSince(this.anchorPlace) || undefined, idleShift: sinceOrigin ?? undefined,
      still: tracking.idle === 'still' || tracking.idle === 'auto' && reducedMotion,
    });
    eye.z = Math.max(NEAREST_MM, eye.z);

    const { projectionMatrix, viewMatrix, glassMatrix } = computeTiltedGlassMatrices({
      eyeMm: eye, screenWidthMm, screenHeightMm, tiltDeg, rollDeg, maxRoomLeanDeg: screen.maxRoomLeanDeg, worldWindowHeight,
    });
    const fused = this.driver === 'camera' && this.gyro.active && drives(this.config.get(), 'gyro');
    const state: FrameState = {
      eye, rawEye: this.raw && { ...this.raw }, tiltDeg, rollDeg, posture: this.gyro.posture, worldPositionMm: this.worldPosition(),
      screenShiftMm: sinceOrigin && { x: -sinceOrigin.x, y: -sinceOrigin.y, z: -sinceOrigin.z }, ambientLight: this.ambientLight,
      screenWidthMm, screenHeightMm,
      seen: this.driver !== null, activeSource: fused ? 'camera+gyro' : this.driver ?? 'idle',
      lookaheadMs, lightMultiplier: this.lightModulator?.multiplierAt(nowMs) ?? 1, projectionMatrix, viewMatrix, glassMatrix,
      cssVars: computeCssParallaxVars({ eye, tiltDeg, screenWidthMm, screenHeightMm }),
    };
    for (const listener of [...this.listeners]) listener(state);
    return state;
  }
}

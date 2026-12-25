import { HeadRange, resolveCameraRig, solveEyesFromLandmarks, type InputSink, type InputSource, type Vec3, type WindowBoxConfig } from '../core/index.js';
import { fetchCachedBytes } from './asset-cache.js';
import type { DeviceInput } from './device.js';
import { configReader, defined, readScreenOrientationAngle, type ConfigSource } from './shared.js';

/** In shares of the picture, from its top left. */
export type FaceLandmark = { x: number; y: number; z?: number };

/** Landmarks together with how the head is turned: see `LandmarkPicture.headTransform`. */
export type DetectedFace = { landmarks: FaceLandmark[]; headTransform?: ArrayLike<number> };

export interface FaceLandmarkDetector {
  /**
   * The 468 or 478 landmarks of MediaPipe's face mesh, or null when there is no face. The timestamps are whole numbers
   * that grow from call to call, and the next call waits until this one has answered.
   */
  detect(source: HTMLVideoElement | ImageBitmap | OffscreenCanvas | unknown, timestampMs: number): FaceLandmark[] | DetectedFace | null | Promise<FaceLandmark[] | DetectedFace | null>;
  dispose?(): void;
}

type FrameMetadata = { captureTime?: number };

/** Calls back once at the next new picture of the video; returns what cancels that. */
export type VideoFrameScheduler = (video: HTMLVideoElement, callback: (nowMs: number, metadata?: FrameMetadata) => void) => () => void;

export type CameraInputOptions = {
  /** Tells the field of view, the distance between the pupils and how the camera is mounted. */
  config?: ConfigSource;
  /** Tells the field of view of the front camera, and is told the name of the camera, which some iPads differ in. */
  device?: DeviceInput;
  /**
   * A detector that is handed in stays the caller's to dispose of; one that the function makes is made at each start and
   * disposed of at each stop. If left out, `@mediapipe/tasks-vision` is loaded. It works on the device and sends no
   * pictures, but MediaPipe reports metrics of its use to Google and leaves it to the app to ask people for consent.
   */
  detector?: FaceLandmarkDetector | (() => Promise<FaceLandmarkDetector>);
  /**
   * The folder with MediaPipe's Wasm files, of the installed version. If left out, MediaPipe takes them from its own CDN.
   * The binary of such a folder is kept as the face model is, for as long as the server has the same version of it.
   */
  wasmBaseUrl?: string;
  /**
   * The address of MediaPipe's `vision_bundle.mjs`, relative to the page, for pages without a bundler or an import map. If
   * left out, `@mediapipe/tasks-vision` is imported by its name.
   */
  mediaPipeModuleUrl?: string;
  /**
   * The face model, which the browser keeps between visits in the `CacheStorage` `window-box-assets-v1`. Of several the
   * first that is there is taken.
   */
  modelAssetUrl?: string | readonly string[];
  mediaDevices?: Pick<MediaDevices, 'getUserMedia'>;
  videoConstraints?: MediaTrackConstraints;
  /** How long no face is seen until the viewer counts as gone. */
  lostTimeoutMs?: number;
  /** See `CameraEyeMeasurement.pictureUpright`. If left out, true for a camera whose base is `'auto'`. */
  pictureUpright?: boolean;
  /** Told what was found in each picture, for instance to draw it into a preview of `activeStream`. */
  onLandmarks?: (landmarks: FaceLandmark[] | null) => void;
  /** From the light on the camera to the stamp of its picture, if it is known. */
  cameraLagMs?: number;
  /** Also measures how bright the face is, which `GlowCalibrator` needs. */
  measureLight?: boolean;
  /**
   * Told when the camera or the detector fails, at the start or later. Without it a failed `start()` is rejected, and a
   * later failure is an uncaught error. In both cases the input then waits for `requestPermission()` or another
   * `start()`, which tries again.
   */
  onError?: (error: unknown) => void;
  /**
   * In the tracking mode `'auto'`, a start does not ask for the camera unless the browser has already allowed it. The
   * camera opens at `requestPermission()`, or when a `ConfigStore` in `config` changes to a mode that names the camera.
   */
  deferUntilGranted?: boolean;
  createVideo?: () => HTMLVideoElement;
  scheduleFrame?: VideoFrameScheduler;
};

export const DEFAULT_FACE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const LOST_MS = 400;
// A capture time further from the frame than this is of another clock. It may be a little later than the frame's own time.
const CAPTURE_WITHIN_MS = 500;
// So many pictures in a row may fail before the detector counts as broken.
const FAILURES_IN_A_ROW = 3;

const stopTracks = (stream: MediaStream) => stream.getTracks().forEach(track => track.stop());
const cameraGone = () => new Error('The camera was taken away.');

async function loadModel(urls: readonly string[]): Promise<Uint8Array> {
  for (const url of urls) {
    const bytes = await fetchCachedBytes(url);
    if (bytes) return bytes;
  }
  throw new Error(`There is no face model at ${urls.join(' or ')}.`);
}

function importMediaPipe(moduleUrl: string | undefined): Promise<typeof import('@mediapipe/tasks-vision')> {
  if (moduleUrl === undefined) return import('@mediapipe/tasks-vision');
  // An import is relative to this file otherwise, and not to the page as the other addresses are.
  const url = new URL(moduleUrl, globalThis.document?.baseURI).href;
  return import(/* @vite-ignore */ /* webpackIgnore: true */ url);
}

/** MediaPipe's binary from the cache, or null where MediaPipe has to load it by itself. */
async function loadWasm(url: string): Promise<Blob | null> {
  try {
    // One of another version than its loader, which is not kept, would break.
    const bytes = await fetchCachedBytes(url, { revalidate: true, strict: true });
    return bytes && new Blob([bytes], { type: 'application/wasm' });
  } catch (error) {
    // Another server may let scripts in but not this.
    console.warn(`window-box: ${url} is not kept between visits.`, error);
    return null;
  }
}

/** Whether the policy of the page lets it load from a blob URL. */
const isReadable = (blobUrl: string) => fetch(blobUrl).then(({ body }) => body?.cancel()).then(() => true, () => false);

async function loadMediaPipe({ mediaPipeModuleUrl, wasmBaseUrl, modelAssetUrl = DEFAULT_FACE_MODEL_URL }: CameraInputOptions): Promise<FaceLandmarkDetector> {
  const loadFiles = async () => {
    const { FaceLandmarker, FilesetResolver } = await importMediaPipe(mediaPipeModuleUrl);
    const files = await FilesetResolver.forVisionTasks(wasmBaseUrl);
    return { FaceLandmarker, files, wasm: wasmBaseUrl === undefined ? null : await loadWasm(files.wasmBinaryPath) };
  };
  const [{ FaceLandmarker, files, wasm }, modelAssetBuffer] = await Promise.all([
    loadFiles(), loadModel(typeof modelAssetUrl === 'string' ? [modelAssetUrl] : modelAssetUrl),
  ]);
  const wasmUrl = wasm && URL.createObjectURL(wasm);
  let landmarker: Awaited<ReturnType<typeof FaceLandmarker.createFromOptions>>;
  try {
    const fileset = wasmUrl && await isReadable(wasmUrl) ? { ...files, wasmBinaryPath: wasmUrl } : files;
    const create = (delegate: 'GPU' | 'CPU') => FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer, delegate }, runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true,
    });
    // Whatever is not the fault of the GPU fails again on the CPU, and is told then.
    landmarker = await create('GPU').catch(() => create('CPU'));
  } finally {
    if (wasmUrl) URL.revokeObjectURL(wasmUrl);
  }
  return {
    detect(source, timestampMs) {
      const { faceLandmarks: [landmarks], facialTransformationMatrixes } = landmarker.detectForVideo(source as HTMLVideoElement, timestampMs);
      return landmarks ? { landmarks, headTransform: facialTransformationMatrixes?.[0]?.data } : null;
    },
    dispose: () => landmarker.close(),
  };
}

function createHiddenVideo(): HTMLVideoElement {
  const video = document.createElement('video');
  // Without these iOS shows it full screen or does not play it.
  video.muted = video.playsInline = video.autoplay = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  // Outside of the page, or wholly invisible in it, iOS may stop its pictures. At the top Safari may colour the status bar by it.
  video.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0.001;pointer-events:none;z-index:-1';
  video.setAttribute('aria-hidden', 'true');
  document.body?.append(video);
  return video;
}

const scheduleVideoFrame: VideoFrameScheduler = (video, callback) => {
  if (typeof video.requestVideoFrameCallback === 'function') {
    const id = video.requestVideoFrameCallback(callback);
    return () => video.cancelVideoFrameCallback(id);
  }
  const shown = video.currentTime;
  const look = (nowMs: number) => {
    if (video.currentTime !== shown) callback(nowMs);
    else id = requestAnimationFrame(look);
  };
  let id = requestAnimationFrame(look);
  return () => cancelAnimationFrame(id);
};

async function isCameraGranted(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'camera' as PermissionName })).state === 'granted';
  } catch {
    // Some browsers have no such query, or do not know the camera in it. Then only asking tells.
    return false;
  }
}

/** The mean brightness of the face, of 255. */
class LightMeter {
  private static readonly SIDE = 16;
  private readonly context = typeof OffscreenCanvas === 'undefined' ? null
    : new OffscreenCanvas(LightMeter.SIDE, LightMeter.SIDE).getContext('2d', { willReadFrequently: true });

  measure(video: HTMLVideoElement, landmarks: FaceLandmark[]): number | undefined {
    if (!this.context) return undefined;
    const range = (values: number[], size: number) => {
      const from = Math.max(0, Math.min(...values)) * size;
      return [from, Math.min(1, Math.max(...values)) * size - from] as const;
    };
    const [left, width] = range(landmarks.map(({ x }) => x), video.videoWidth);
    const [top, height] = range(landmarks.map(({ y }) => y), video.videoHeight);
    if (!(width >= 1 && height >= 1)) return undefined;
    const side = LightMeter.SIDE;
    this.context.drawImage(video, left, top, width, height, 0, 0, side, side);
    const { data } = this.context.getImageData(0, 0, side, side);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    return sum / (side * side);
  }
}

/**
 * - `'stopped'`: not started, or stopped.
 * - `'deferred'`: started, but the person was not asked yet: see `CameraInputOptions.deferUntilGranted`.
 * - `'opening'`: the browser is asked for the camera, or the detector loads.
 * - `'running'`: pictures are looked at.
 * - `'failed'`: it did not open or broke, and waits for the next try.
 */
export type CameraInputState = 'stopped' | 'deferred' | 'opening' | 'running' | 'failed';

/** One way from a start to a stop or a failure. It opens at most once: after a failure a new one waits in its place. */
type Session = {
  readonly sink: InputSink;
  state: Exclude<CameraInputState, 'stopped'>;
  /** Whether asking the person can bring a camera. */
  canAsk: boolean;
  /** Ends when it runs, was stopped or has failed; see `begin`. */
  opened: Promise<void> | null;
  unwatch: () => void;
  stream: MediaStream | null;
  video: HTMLVideoElement | null;
  detector: FaceLandmarkDetector | null;
  detecting: boolean;
  /** How many pictures in a row the detector has failed at. */
  failures: number;
  cancelFrame: () => void;
  /** The stamp of the last picture that was looked at. */
  lookedMs: number;
  /** The same in whole milliseconds, as the detector was told. */
  lastDetectorMs: number;
  /** The stamp of the last picture with a face, or null without a viewer. */
  seenMs: number | null;
  readonly range: HeadRange;
};

const newSession = (sink: InputSink, state: Session['state'], canAsk = false): Session => ({
  sink, state, canAsk, opened: null, unwatch() { }, stream: null, video: null, detector: null, detecting: false, failures: 0, cancelFrame() { },
  lookedMs: -Infinity, lastDetectorMs: -Infinity, seenMs: null, range: new HeadRange(),
});

/**
 * Finds the viewer's eyes in the pictures of a webcam, or of the front camera of a phone.
 *
 * There is one session and one question to the browser at a time. Whoever wants the camera while it is asked for, be it
 * a start, a tap or a change of the settings, waits for the same answer, and the session that is there then gets the stream.
 */
export class CameraInput implements InputSource {
  readonly kind = 'camera' as const;
  private readonly options: CameraInputOptions;
  private readonly config: () => WindowBoxConfig;
  private readonly meter: LightMeter | null;
  /** Null while stopped. */
  private session: Session | null = null;
  private question: Promise<void> | null = null;
  private allowed = false;

  constructor(options: CameraInputOptions = {}) {
    this.options = options;
    this.config = configReader(options.config);
    this.meter = options.measureLight ? new LightMeter() : null;
  }

  get state(): CameraInputState { return this.session?.state ?? 'stopped'; }

  get activeStream(): MediaStream | null { return this.session?.stream ?? null; }

  /**
   * Whether the input waits for `requestPermission()`: for the first time, or after a failure. False while the browser is
   * asked, and without a camera.
   */
  get needsPermission(): boolean { return this.waits(this.session) && this.session!.canAsk; }

  /**
   * Asks for the camera. An input that waits for it goes on with the camera that this has opened; one that is not started
   * lets go of it at once. Throws when it is allowed but does not open.
   */
  async requestPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
    if (this.activeStream) return 'granted';
    if (!this.mediaDevices()) return 'unsupported';
    if (this.waits(this.session)) void this.begin(this.session!, { asker: 'tap' });
    try {
      await this.ask();
      return 'granted';
    } catch (error) {
      const name = (error as Error | null)?.name;
      if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
      if (name === 'NotFoundError') return 'unsupported';
      throw error;
    }
  }

  /** A start for the sink that it already opens or runs for joins that. */
  async start(sink: InputSink): Promise<void> {
    if (this.session?.sink === sink && !this.waits(this.session)) return this.session.opened!;
    this.stop();
    // When the person is being asked anyway, there is nothing left to wait for.
    const defers = this.options.deferUntilGranted && !this.allowed && !this.question && this.config().tracking.mode === 'auto';
    const session = this.wait(sink, 'deferred');
    if (defers) {
      const granted = await isCameraGranted();
      if (this.session !== session || session.state !== 'deferred') return;
      if (!granted) {
        session.canAsk = this.mediaDevices() !== undefined;
        return;
      }
    }
    await this.begin(session);
  }

  stop(): void {
    const { session } = this;
    if (!session) return;
    this.session = null;
    this.release(session);
  }

  dispose(): void { this.stop(); }

  private waits(session: Session | null): boolean { return session?.state === 'deferred' || session?.state === 'failed'; }

  /** A new session that opens when the person is asked for the camera, or when the settings name it. */
  private wait(sink: InputSink, state: 'deferred' | 'failed', canAsk = false): Session {
    const session = this.session = newSession(sink, state, canAsk), { config } = this.options;
    if (config && typeof config !== 'function') {
      session.unwatch = config.subscribe(({ tracking: { mode } }, before) => {
        if (this.session !== session || !this.waits(session)) return;
        if (mode !== before.tracking.mode && (mode === 'camera' || mode === 'camera+gyro')) void this.begin(session);
      });
    }
    return session;
  }

  /** The one question to the browser, which everybody shares who asks before it is answered. */
  private ask(): Promise<void> {
    return this.question ??= this.open().then(stream => {
      this.question = null;
      this.allowed = true;
      if (this.session?.state === 'opening') this.session.stream = stream;
      // Stopped while the person was asked, or never started: the light of the camera must go out again.
      else stopTracks(stream);
    }, (error: unknown) => {
      this.question = null;
      throw error;
    });
  }

  /**
   * Opens a session that waits. A failure leaves another one waiting, and goes to `onError`, or else rejects the promise.
   * Only a refused tap is told to nobody here: `requestPermission()` answers it.
   */
  private begin(session: Session, { asker }: { asker?: 'tap' } = {}): Promise<void> {
    session.state = 'opening';
    session.unwatch();
    return session.opened = this.run(session).catch((error: unknown) => {
      // Nobody waits for a start that was cancelled.
      if (this.session !== session) return;
      const answered = asker === 'tap' && !session.stream;
      this.waitAgain(session, error);
      if (!answered) this.report(error);
    });
  }

  private async run(session: Session): Promise<void> {
    await this.ask();
    const { stream } = session;
    if (this.session !== session || !stream) return;
    const cameraTrackLabel = stream.getTracks()[0]?.label;
    if (cameraTrackLabel) this.options.device?.learn({ cameraTrackLabel });
    // It may be unplugged while the detector loads, which takes seconds.
    for (const track of stream.getTracks()) track.onended = () => this.fail(session, cameraGone());
    const video = session.video = (this.options.createVideo ?? createHiddenVideo)();
    video.srcObject = stream;
    // It plays while the detector loads: iOS lets it start only shortly after the tap.
    await Promise.all([video.play(), this.equip(session)]);
    if (this.session !== session) return;
    // Before somebody listened.
    if (stream.getTracks().some(({ readyState }) => readyState === 'ended')) throw cameraGone();
    if (video.videoWidth === 0) await this.firstPicture(session, video);
    if (this.session !== session) return;
    session.state = 'running';
    // The engine keeps the lag of the screen when it is told none.
    if (this.options.cameraLagMs !== undefined) session.sink.setRenderLagMs(NaN, this.options.cameraLagMs);
    this.next(session);
  }

  /** Loads the detector of a session, which may be over by then. */
  private async equip(session: Session): Promise<void> {
    session.detector = await this.loadDetector();
    if (this.session !== session) this.dropDetector(session);
  }

  /** Waits until the video has a size, or the session ends. */
  private firstPicture(session: Session, video: HTMLVideoElement): Promise<void> {
    return new Promise(resolve => {
      session.cancelFrame = resolve;
      for (const type of ['loadeddata', 'resize']) video.addEventListener(type, () => { if (video.videoWidth > 0) resolve(); });
    });
  }

  /** Breaks a session that has its stream. */
  private fail(session: Session, error: unknown): void {
    if (this.session !== session) return;
    session.sink.pushLost('camera');
    this.waitAgain(session, error);
    this.report(error);
  }

  private waitAgain(session: Session, error: unknown): void {
    this.stop();
    this.wait(session.sink, 'failed', this.mediaDevices() !== undefined && (error as Error | null)?.name !== 'NotFoundError');
  }

  private report(error: unknown): void {
    if (!this.options.onError) throw error;
    this.options.onError(error);
  }

  private release(session: Session): void {
    session.unwatch();
    session.cancelFrame();
    if (session.stream) stopTracks(session.stream);
    session.stream = null;
    if (session.video) session.video.srcObject = null;
    // One that was handed in stays where the page has put it.
    if (!this.options.createVideo) session.video?.remove();
    // A detector that is at work is released once it has answered.
    if (!session.detecting) this.dropDetector(session);
  }

  private mediaDevices(): Pick<MediaDevices, 'getUserMedia'> | undefined {
    return this.options.mediaDevices ?? (typeof navigator === 'undefined' ? undefined : navigator.mediaDevices);
  }

  private async open(): Promise<MediaStream> {
    const devices = this.mediaDevices();
    if (!devices) throw new Error('There is no camera access here. Browsers give it to pages served over HTTPS only.');
    return devices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 }, ...this.options.videoConstraints },
    });
  }

  private async loadDetector(): Promise<FaceLandmarkDetector> {
    const { detector } = this.options;
    if (!detector) return loadMediaPipe(this.options);
    return typeof detector === 'function' ? detector() : detector;
  }

  private dropDetector(session: Session): void {
    if (session.detector !== this.options.detector) session.detector?.dispose?.();
    session.detector = null;
  }

  private next(session: Session): void {
    session.cancelFrame = (this.options.scheduleFrame ?? scheduleVideoFrame)(session.video!, (nowMs, metadata) => {
      void this.look(session, nowMs, metadata).catch(error => this.fail(session, error));
    });
  }

  private async look(session: Session, nowMs: number, { captureTime = nowMs }: FrameMetadata = {}): Promise<void> {
    const stampMs = Math.abs(captureTime - nowMs) < CAPTURE_WITHIN_MS ? captureTime : nowMs, video = session.video!;
    if (video.videoWidth > 0 && stampMs > session.lookedMs) {
      session.lookedMs = stampMs;
      session.detecting = true;
      // MediaPipe drops the fraction, and breaks for good at a time that does not grow.
      session.lastDetectorMs = Math.max(session.lastDetectorMs + 1, Math.floor(stampMs));
      let face: FaceLandmark[] | DetectedFace | null | undefined;
      try {
        face = await session.detector!.detect(video, session.lastDetectorMs);
        session.failures = 0;
      } catch (error) {
        if (this.session !== session) return;
        const live = session.stream!.getTracks().every(({ readyState }) => readyState !== 'ended');
        if (!live || ++session.failures > FAILURES_IN_A_ROW) throw error;
        console.warn('window-box: a picture of the camera was not understood.', error);
      } finally {
        session.detecting = false;
        if (this.session !== session) this.dropDetector(session);
      }
      if (this.session !== session) return;
      if (face !== undefined) this.tell(session, face && 'landmarks' in face ? face : { landmarks: face ?? [] }, stampMs);
    }
    this.next(session);
  }

  private tell(session: Session, { landmarks, headTransform }: DetectedFace, timestampMs: number): void {
    this.options.onLandmarks?.(landmarks.length ? landmarks : null);
    const { camera, tracking } = this.config(), video = session.video!;
    const eyes = solveEyesFromLandmarks(landmarks, {
      widthPx: video.videoWidth, heightPx: video.videoHeight, fovDeg: resolveCameraRig(camera, this.options.device?.profile).fovDeg,
      ipdMm: tracking.ipdMm, headTransform,
    });
    if (eyes) {
      session.seenMs = timestampMs;
      const { rightEyeCamMm: right, leftEyeCamMm: left, stabilizedEyeCamMm: eye, headCenterCamMm: head, facingShare } = eyes;
      const range = Math.hypot(head.x, head.y, head.z), nearer = 1 - session.range.hold(range, facingShare, timestampMs) / range;
      // Both eyes go along, so that the middle between them is the place to draw for.
      const moved = (point: Vec3): Vec3 => {
        const along = (axis: 'x' | 'y' | 'z') => point[axis] + eye[axis] - head[axis] * nearer - (right[axis] + left[axis]) / 2;
        return { x: along('x'), y: along('y'), z: along('z') };
      };
      session.sink.pushCameraEyes(defined({
        rightEyeCamMm: moved(right), leftEyeCamMm: moved(left), timestampMs,
        pictureUpright: this.options.pictureUpright ?? camera.base === 'auto',
        screenOrientationAngle: readScreenOrientationAngle(), light: this.meter?.measure(video, landmarks),
      }));
    } else if (session.seenMs !== null && timestampMs - session.seenMs >= (this.options.lostTimeoutMs ?? LOST_MS)) {
      session.seenMs = null;
      session.sink.pushLost('camera');
    }
  }
}

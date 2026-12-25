import type { ConfigStore, DeepPartial, DeviceSignals, DeviceWorldPose, GyroSample, InputSink, InputSource, InputSourceKind, ScreenOrientationAngle, Vec3, WindowBoxConfig } from '../core/index.js';
/** `ageMs` is how old the sample is; `timestampMs` is for a host that knows this page's `performance.now()`. */
type Stamp = {
    ageMs?: number;
    timestampMs?: number;
};
/** What a host may send. Without `screenOrientationAngle` the page's own counts. */
export type BridgeMessage = ({
    type: 'window-box:eyes';
    x: number;
    y: number;
    z: number;
    tiltDeg?: number;
    confidence?: number;
    light?: number;
} & Stamp) | ({
    type: 'window-box:camera-eyes';
    rightEyeCamMm: Vec3;
    leftEyeCamMm: Vec3;
    gimbalPanDeg?: number;
    gimbalTiltDeg?: number;
    screenOrientationAngle?: ScreenOrientationAngle;
    pictureUpright?: boolean;
    light?: number;
} & Stamp) | ({
    type: 'window-box:gyro';
    alpha?: number | null;
} & Omit<GyroSample, 'alpha' | 'timestampMs'> & Stamp) | ({
    type: 'window-box:world-pose';
} & Omit<DeviceWorldPose, 'timestampMs'> & Stamp) | {
    type: 'window-box:lost';
    source?: InputSourceKind;
} | {
    type: 'window-box:screen';
    widthMm: number;
    heightMm: number;
    tiltDeg?: number;
} | ({
    type: 'window-box:device';
} & Pick<DeviceSignals, 'appleMachineId' | 'model' | 'naturalOrientation' | 'screenWidthPt' | 'screenHeightPt'>) | {
    type: 'window-box:config';
    patch: DeepPartial<WindowBoxConfig>;
};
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
/**
 * Lets the app around the page drive it: Flutter, WKWebView, Android's WebView and React Native send a `BridgeMessage`,
 * or its JSON, with `window.postMessage`; a page around an iframe does the same, and scripts may call `receive`.
 */
export declare class AppBridgeInput implements InputSource {
    readonly kind: 'external';
    /** The settings and the size of the screen reach the page in every tracking mode. */
    readonly alwaysOn = true;
    private readonly host;
    private readonly options;
    private out;
    private listening;
    constructor(options?: AppBridgeOptions);
    start(sink: InputSink): void;
    stop(): void;
    dispose(): void;
    /** Takes a message without the detour over the window. False if it is not understood or the input does not run. */
    receive(message: unknown): boolean;
    /**
     * Tells the native app something: through a `WindowBoxHost` that it has added to the page, its WebKit message handler
     * or React Native, whichever is there first. WebKit gets the object, the others its JSON. False without such an app.
     */
    notifyHost(message: Record<string, unknown>): boolean;
    private trusts;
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
/** Listens to a server that tracks the viewer with a camera of its own. */
export declare class StreamInput implements InputSource {
    readonly kind: 'external';
    private readonly options;
    private out;
    private stream;
    private listening;
    private retry;
    private retryMs;
    private seen;
    constructor(options: StreamInputOptions);
    start(sink: InputSink): void;
    stop(): void;
    dispose(): void;
    private connect;
    private receive;
    private lose;
    private seek;
}
export {};

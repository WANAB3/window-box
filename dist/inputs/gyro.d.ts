import type { InputSink, InputSource, ScreenOrientationAngle } from '../core/index.js';
export type GyroPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';
export type GyroInputOptions = {
    /** Where `deviceorientation` and `devicemotion` are heard; the window if left out. */
    target?: EventTarget;
    getScreenOrientationAngle?: () => ScreenOrientationAngle;
};
/** The gyroscope of the device that shows the page. */
export declare class GyroInput implements InputSource {
    readonly kind: 'gyro';
    private readonly target;
    private readonly angle;
    private answer;
    private sink;
    private listening;
    private last;
    private motion;
    constructor({ target, getScreenOrientationAngle }?: GyroInputOptions);
    /** Whether the browser knows the event. A computer without the sensor may know it too and never tell anything. */
    static isSupported(target?: unknown): boolean;
    /** Whether the person may have to be asked first, as on iOS and in newer versions of Chrome. */
    static needsPermission(): boolean;
    get permissionState(): GyroPermissionState;
    /**
     * Asks where that is needed; to be called while a tap is handled. An input that was started before listens from then
     * on. Outside a tap the browser does not ask: that gives `'denied'`, and `permissionState` stays `'prompt'`.
     */
    requestPermission(): Promise<'granted' | 'denied' | 'unsupported'>;
    /**
     * Without permission no readings come until `requestPermission()`. A browser that remembers it from an earlier visit
     * sends them at once.
     */
    start(sink: InputSink): void;
    stop(): void;
    dispose(): void;
    private listen;
    private receive;
    private push;
}

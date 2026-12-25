import { type DetectedDeviceProfile, type DeviceSignals, type InputSink } from '../core/index.js';
/** What a page can tell at once about the device that shows it. Empty outside a browser. */
export declare function readDeviceSignals(): DeviceSignals;
/**
 * Finds out which phone or tablet shows the page, and with it where the front camera is and how large the screen is.
 * `profile` holds what is known at once. `detect()` asks for the rest, and `learn()` takes what turns up later, such as
 * the label of the open camera, which `CameraInput` tells.
 */
export declare class DeviceInput {
    private readonly known;
    private signals;
    private found;
    private asked;
    private readonly listeners;
    /** `known` is what a host knows better than the browser. */
    constructor(known?: DeviceSignals);
    get profile(): DetectedDeviceProfile | null;
    /** Asks the browser once for what it does not tell at once. It asks the person nothing, and does not fail. */
    detect(): Promise<DetectedDeviceProfile | null>;
    private ask;
    /** Adds what has become known. */
    learn(signals: DeviceSignals): void;
    /** Told after each change; returns what ends that. */
    subscribe(listener: (profile: DetectedDeviceProfile | null) => void): () => void;
    /** Tells the engine the device, now if it is known and at each change; returns what ends that. */
    attachToEngine(engine: Pick<InputSink, 'setDetectedDevice'>): () => void;
}
/** What is known at once about the device that shows the page; null for a computer. */
export declare function detectBrowserDeviceSync(known?: DeviceSignals): DetectedDeviceProfile | null;
/** The same with what the browser tells only when it is asked. */
export declare function detectBrowserDevice(known?: DeviceSignals): Promise<DetectedDeviceProfile | null>;

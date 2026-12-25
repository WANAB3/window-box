import { type ConfigStore, type InputSource } from '../core/index.js';
import { AppBridgeInput, type AppBridgeOptions } from './bridge.js';
import { CameraInput, type CameraInputOptions } from './camera.js';
import { DeviceInput } from './device.js';
import { GyroInput, type GyroInputOptions } from './gyro.js';
import { LagMonitor } from './lag.js';
import { PointerInput, type PointerInputOptions } from './pointer.js';
export * from './gyro.js';
export * from './camera.js';
export * from './bridge.js';
export * from './device.js';
export * from './pointer.js';
export * from './lag.js';
export type { ConfigSource } from './shared.js';
export type BrowserSourcesOptions = {
    /** The settings of the engine, for every input that needs them. */
    config?: ConfigStore;
    /** The detection that is shared with others, such as that of a `<window-box>`; a new one if left out. */
    device?: DeviceInput;
    camera?: CameraInputOptions;
    gyro?: GyroInputOptions;
    bridge?: AppBridgeOptions;
    pointer?: PointerInputOptions;
};
type PermissionResult = 'granted' | 'denied' | 'unsupported' | 'not-needed';
export type BrowserSourceSuite = {
    camera: CameraInput;
    gyro: GyroInput;
    bridge: AppBridgeInput;
    pointer: PointerInput;
    /** Has to be told of each picture, and of the engine with `attachToEngine`. */
    lag: LagMonitor;
    /** Which phone or tablet this is. An engine is told with `attachToEngine`; a `<window-box>` knows its own. */
    device: DeviceInput;
    /** For `WindowBoxEngine.attachSource`. */
    sources: InputSource[];
    /**
     * Asks for the camera and the motion sensors, as far as the settings need them now; to be called while a tap is
     * handled.
     */
    requestPermissions(): Promise<{
        motion: PermissionResult;
        camera: PermissionResult;
    }>;
    /** Whether motion sensors that the settings need wait for a tap that calls `requestPermissions`. */
    needsMotionPermission(): boolean;
    /** Whether those or a camera that the settings need do. */
    needsPermission(): boolean;
    dispose(): void;
};
/** Everything in a browser that can tell where the viewer is. */
export declare function createBrowserSources({ config, device, ...options }?: BrowserSourcesOptions): BrowserSourceSuite;

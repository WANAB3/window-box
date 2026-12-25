import { engineNeedsSource, type ConfigStore, type InputSource } from '../core/index.js';
import { AppBridgeInput, type AppBridgeOptions } from './bridge.js';
import { CameraInput, type CameraInputOptions } from './camera.js';
import { DeviceInput } from './device.js';
import { GyroInput, type GyroInputOptions } from './gyro.js';
import { LagMonitor } from './lag.js';
import { PointerInput, type PointerInputOptions } from './pointer.js';
import { configReader } from './shared.js';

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
  requestPermissions(): Promise<{ motion: PermissionResult; camera: PermissionResult }>;
  /** Whether motion sensors that the settings need wait for a tap that calls `requestPermissions`. */
  needsMotionPermission(): boolean;
  /** Whether those or a camera that the settings need do. */
  needsPermission(): boolean;
  dispose(): void;
};

/** Everything in a browser that can tell where the viewer is. */
export function createBrowserSources({ config, device = new DeviceInput(), ...options }: BrowserSourcesOptions = {}): BrowserSourceSuite {
  const camera = new CameraInput({ config, device, ...options.camera }), gyro = new GyroInput(options.gyro);
  const bridge = new AppBridgeInput({ configStore: config, ...options.bridge }), pointer = new PointerInput({ config, ...options.pointer });
  const lag = new LagMonitor(), sources = [camera, gyro, bridge, pointer];
  const settings = configReader(config), needs = (kind: 'camera' | 'gyro') => engineNeedsSource(settings(), kind);
  const needsMotionPermission = () => needs('gyro') && gyro.permissionState === 'prompt';
  void device.detect();
  return {
    camera, gyro, bridge, pointer, lag, device, sources,
    async requestPermissions() {
      // The motion sensors first: iOS asks for them only while the tap is handled.
      const [motion, seen] = await Promise.all([
        needs('gyro') ? gyro.requestPermission() : 'not-needed' as const,
        needs('camera') ? camera.requestPermission() : 'not-needed' as const,
      ]);
      return { motion, camera: seen };
    },
    needsMotionPermission,
    needsPermission: () => needsMotionPermission() || needs('camera') && camera.needsPermission,
    dispose() {
      for (const source of sources) source.dispose();
      lag.dispose();
    },
  };
}
